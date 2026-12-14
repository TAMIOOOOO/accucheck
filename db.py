"""
SQLite storage layer for the Accucheck clinic server.

Every record is stored as its original JSON document (so API responses keep
exactly the same shape the pages expect) plus a few indexed columns that are
extracted from the document for fast lookups.

Why SQLite instead of the old JSON files:
  * Each change is a transaction: it is saved completely or not at all, even
    if the computer loses power mid-write.
  * Concurrent requests can no longer overwrite each other's changes.
  * Changing one patient updates one row instead of rewriting every record.

Transactions also manage files on disk:
  * PDFs written during a transaction that is rolled back are deleted again
    (no orphaned uploads after a failed request).
  * Files scheduled for deletion are only removed after the transaction
    commits (a failed request never deletes a file that is still referenced).
"""
import contextlib
import datetime
import json
import os
import re
import shutil
import sqlite3
import threading

_local = threading.local()
_db_path = None


# --------------------------------------------------------------------------
# Value helpers used for the indexed columns
# --------------------------------------------------------------------------

def normalize_patient_name(name):
    """
    Normalize names for duplicate checking.

    Examples treated as equal:
    - Juan Dela Cruz
    - juan dela cruz
    - Juan   Dela   Cruz
    """
    return ' '.join(str(name or '').strip().casefold().split())


def _text_or_none(value):
    if value is None or value == '':
        return None
    return str(value)


def _iso_date_of(value):
    """Calendar date (YYYY-MM-DD) of an ISO timestamp, or None if unreadable."""
    if not value:
        return None
    text = str(value).strip()
    try:
        return datetime.datetime.fromisoformat(text.replace('Z', '+00:00')).date().isoformat()
    except (TypeError, ValueError):
        try:
            return datetime.date.fromisoformat(text[:10]).isoformat()
        except (TypeError, ValueError):
            return None


def _queued_date(doc):
    # Mirrors the old read_queue(): only a fully parseable queuedAt counts.
    value = doc.get('queuedAt')
    if not value:
        return None
    try:
        return datetime.datetime.fromisoformat(str(value).replace('Z', '+00:00')).date().isoformat()
    except (TypeError, ValueError):
        return None


# --------------------------------------------------------------------------
# Connections and transactions
# --------------------------------------------------------------------------

SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (
    key   TEXT PRIMARY KEY,
    value TEXT
);

CREATE TABLE IF NOT EXISTS patients (
    pk           INTEGER PRIMARY KEY AUTOINCREMENT,
    id           TEXT,
    name_key     TEXT,
    last_checkup TEXT,
    data         TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS patients_id ON patients(id);
CREATE INDEX IF NOT EXISTS patients_name_key ON patients(name_key);
CREATE INDEX IF NOT EXISTS patients_last_checkup ON patients(last_checkup);

CREATE TABLE IF NOT EXISTS archived_patients (
    pk   INTEGER PRIMARY KEY AUTOINCREMENT,
    id   TEXT,
    data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS archived_patients_id ON archived_patients(id);

CREATE TABLE IF NOT EXISTS queue (
    pk             INTEGER PRIMARY KEY AUTOINCREMENT,
    id             TEXT,
    patient_id     TEXT,
    appointment_id TEXT,
    status         TEXT,
    queued_date    TEXT,
    data           TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS queue_id ON queue(id);
CREATE INDEX IF NOT EXISTS queue_patient_id ON queue(patient_id);
CREATE INDEX IF NOT EXISTS queue_appointment_id ON queue(appointment_id);
CREATE INDEX IF NOT EXISTS queue_status ON queue(status);

CREATE TABLE IF NOT EXISTS schedules (
    pk               INTEGER PRIMARY KEY AUTOINCREMENT,
    id               TEXT,
    patient_id       TEXT,
    appointment_date TEXT,
    status           TEXT,
    data             TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS schedules_id ON schedules(id);
CREATE INDEX IF NOT EXISTS schedules_patient_id ON schedules(patient_id);
CREATE INDEX IF NOT EXISTS schedules_due ON schedules(appointment_date, status);

CREATE TABLE IF NOT EXISTS lab_readings (
    pk            INTEGER PRIMARY KEY AUTOINCREMENT,
    reading_id    TEXT,
    patient_id    TEXT,
    status        TEXT,
    uploaded_date TEXT,
    data          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS lab_readings_reading_id ON lab_readings(reading_id);
CREATE INDEX IF NOT EXISTS lab_readings_patient_id ON lab_readings(patient_id);

CREATE TABLE IF NOT EXISTS notifications (
    sequence INTEGER PRIMARY KEY,
    data     TEXT NOT NULL
);
"""


def init(path):
    """Open (or create) the database file and make sure every table exists."""
    global _db_path
    _db_path = path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    connection().executescript(SCHEMA)


def database_path():
    return _db_path


def connection():
    """One connection per thread (sqlite3 connections are not thread-safe)."""
    conn = getattr(_local, 'conn', None)
    if conn is None:
        if _db_path is None:
            raise RuntimeError('db.init() has not been called.')
        conn = sqlite3.connect(_db_path, timeout=30, isolation_level=None)
        conn.execute('PRAGMA journal_mode=WAL')     # readers never block the writer
        conn.execute('PRAGMA synchronous=FULL')     # a commit survives power loss
        conn.execute('PRAGMA busy_timeout=30000')
        _local.conn = conn
    return conn


def close_connection():
    conn = getattr(_local, 'conn', None)
    if conn is not None:
        try:
            conn.close()
        finally:
            _local.conn = None


def _file_journal():
    journal = getattr(_local, 'files', None)
    if journal is None:
        journal = _local.files = {'created': [], 'after_commit': []}
    return journal


def reset_file_journal():
    _local.files = {'created': [], 'after_commit': []}


# Record changes collected during the current transaction:
# (table name, record id) -> 'created' | 'updated' | 'deleted'.
_TABLES = {}


def _pending_changes():
    changes = getattr(_local, 'changes', None)
    if changes is None:
        changes = _local.changes = {}
    return changes


def _discard_changes():
    _local.changes = {}


def _flush_changes():
    """Tell the listeners about committed changes (never before COMMIT)."""
    changes = _pending_changes()
    _discard_changes()
    for (table_name, record_id), action in changes.items():
        table = _TABLES.get(table_name)
        if table is None:
            continue
        for listener in table.listeners:
            try:
                listener(action, record_id)
            except Exception as error:  # a listener must not fail a saved change
                print('Change listener failed:', error)


def track_created_file(path):
    """Delete this file again if the current transaction is rolled back."""
    if connection().in_transaction:
        _file_journal()['created'].append(path)


def after_commit(action):
    """Run action() once the current transaction commits (now, if none is open)."""
    if connection().in_transaction:
        _file_journal()['after_commit'].append(action)
    else:
        action()


@contextlib.contextmanager
def transaction():
    """
    A write transaction. Nested use joins the outer transaction.

    BEGIN IMMEDIATE takes the write lock up front, so two requests that both
    read-modify-write the same data are processed one after the other.
    """
    conn = connection()
    if conn.in_transaction:
        yield conn
        return

    reset_file_journal()
    _discard_changes()
    conn.execute('BEGIN IMMEDIATE')
    try:
        yield conn
    except BaseException:
        conn.execute('ROLLBACK')
        _discard_changes()
        for path in _file_journal()['created']:
            try:
                os.remove(path)
            except OSError:
                pass
        reset_file_journal()
        raise
    else:
        conn.execute('COMMIT')
        actions = _file_journal()['after_commit']
        reset_file_journal()
        for action in actions:
            try:
                action()
            except Exception as error:  # a stuck file must not fail a saved change
                print('Post-commit file cleanup failed:', error)
        _flush_changes()


@contextlib.contextmanager
def snapshot():
    """A consistent read across several tables (no write lock taken)."""
    conn = connection()
    if conn.in_transaction:
        yield conn
        return
    conn.execute('BEGIN')
    try:
        yield conn
    finally:
        conn.execute('COMMIT')


def get_meta(key):
    row = connection().execute('SELECT value FROM meta WHERE key = ?', (key,)).fetchone()
    return row[0] if row else None


def set_meta(key, value):
    connection().execute(
        'INSERT INTO meta (key, value) VALUES (?, ?) '
        'ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        (key, str(value))
    )


# --------------------------------------------------------------------------
# Document tables
# --------------------------------------------------------------------------

def _dumps(doc):
    return json.dumps(doc, ensure_ascii=False, separators=(',', ':'))


class Table:
    """A table of JSON documents with a few extracted, indexed columns."""

    def __init__(self, name, columns, id_column=None):
        self.name = name
        self.columns = columns          # column name -> function(doc) -> value
        # When set, every insert/update/delete reports the affected record id
        # to the change listeners, but only after the transaction commits.
        self.id_column = id_column
        self.listeners = []
        names = list(columns) + ['data']
        self._insert_sql = (
            f'INSERT INTO {name} ({", ".join(names)}) '
            f'VALUES ({", ".join("?" for _ in names)})'
        )
        self._update_sql = (
            f'UPDATE {name} SET {", ".join(n + " = ?" for n in names)} WHERE pk = ?'
        )

    def _values(self, doc):
        return [extract(doc) for extract in self.columns.values()] + [_dumps(doc)]

    def add_listener(self, listener):
        """listener(action, record_id) runs after a committed change."""
        self.listeners.append(listener)

    def _report(self, action, record_ids):
        """Collect a change; listeners run after COMMIT. Tables without an
        id_column report one '*' change per transaction."""
        if not self.listeners or not record_ids:
            return
        changes = _pending_changes()
        for record_id in record_ids:
            if record_id is None:
                continue
            key = (self.name, str(record_id))
            previous = changes.get(key)
            # created+updated stays created; created+deleted stays deleted.
            if previous == 'created' and action == 'updated':
                continue
            changes[key] = action
        if not connection().in_transaction:
            _flush_changes()

    def _ids_where(self, where, params):
        if not self.id_column or not self.listeners:
            return []
        cursor = connection().execute(
            f'SELECT {self.id_column} FROM {self.name} WHERE {where}', params
        )
        return [row[0] for row in cursor]

    def _doc_ids(self, doc):
        return [self.columns[self.id_column](doc)] if self.id_column else ['*']

    def insert(self, doc):
        pk = connection().execute(self._insert_sql, self._values(doc)).lastrowid
        self._report('created', self._doc_ids(doc))
        return pk

    def update(self, pk, doc):
        connection().execute(self._update_sql, self._values(doc) + [pk])
        self._report('updated', self._doc_ids(doc))

    def delete(self, pk):
        ids = self._ids_where('pk = ?', (pk,))
        count = connection().execute(f'DELETE FROM {self.name} WHERE pk = ?', (pk,)).rowcount
        if count:
            self._report('deleted', ids if self.id_column else ['*'])

    def delete_where(self, where, params=()):
        ids = self._ids_where(where, params)
        count = connection().execute(f'DELETE FROM {self.name} WHERE {where}', params).rowcount
        if count:
            self._report('deleted', ids if self.id_column else ['*'])
        return count

    def rows(self, where='1', params=(), order='pk'):
        cursor = connection().execute(
            f'SELECT pk, data FROM {self.name} WHERE {where} ORDER BY {order}', params
        )
        return [(pk, json.loads(data)) for pk, data in cursor]

    def docs(self, where='1', params=(), order='pk'):
        return [doc for _, doc in self.rows(where, params, order)]

    def first(self, where, params=(), order='pk'):
        cursor = connection().execute(
            f'SELECT pk, data FROM {self.name} WHERE {where} ORDER BY {order} LIMIT 1', params
        )
        row = cursor.fetchone()
        return (row[0], json.loads(row[1])) if row else (None, None)

    def count(self, where='1', params=()):
        return connection().execute(
            f'SELECT COUNT(*) FROM {self.name} WHERE {where}', params
        ).fetchone()[0]

    def json_array(self, where='1', params=(), order='pk', select='data'):
        """The matching documents as a JSON array, without parsing each one.
        select may be an SQL expression over `data` (e.g. to drop a field)."""
        cursor = connection().execute(
            f'SELECT {select} FROM {self.name} WHERE {where} ORDER BY {order}', params
        )
        return ('[' + ','.join(row[0] for row in cursor) + ']').encode('utf-8')


PATIENTS = Table('patients', {
    'id': lambda d: _text_or_none(d.get('id')),
    'name_key': lambda d: normalize_patient_name(d.get('name')),
    'last_checkup': lambda d: _text_or_none(d.get('lastCheckupDate')),
}, id_column='id')

ARCHIVED_PATIENTS = Table('archived_patients', {
    'id': lambda d: _text_or_none(d.get('id')),
})

QUEUE = Table('queue', {
    'id': lambda d: _text_or_none(d.get('id')),
    'patient_id': lambda d: _text_or_none(d.get('patientId')),
    'appointment_id': lambda d: _text_or_none(d.get('appointmentId')),
    'status': lambda d: d.get('status') if isinstance(d.get('status'), str) else None,
    'queued_date': _queued_date,
})

SCHEDULES = Table('schedules', {
    'id': lambda d: _text_or_none(d.get('id')),
    'patient_id': lambda d: _text_or_none(d.get('patientId')),
    'appointment_date': lambda d: _text_or_none(d.get('appointmentDate')),
    'status': lambda d: d.get('status') if isinstance(d.get('status'), str) else None,
})

LAB_READINGS = Table('lab_readings', {
    'reading_id': lambda d: _text_or_none(d.get('readingId')),
    'patient_id': lambda d: _text_or_none(d.get('patientId')),
    'status': lambda d: d.get('status') if isinstance(d.get('status'), str) else None,
    'uploaded_date': lambda d: _iso_date_of(d.get('uploadedAt')),
})


for _table in (PATIENTS, QUEUE, SCHEDULES, LAB_READINGS):
    _TABLES[_table.name] = _table


# --------------------------------------------------------------------------
# Notifications (keyed by their increasing sequence number)
# --------------------------------------------------------------------------

def next_notification_sequence():
    row = connection().execute('SELECT MAX(sequence) FROM notifications').fetchone()
    return (row[0] or 0) + 1


def insert_notification(doc):
    connection().execute(
        'INSERT INTO notifications (sequence, data) VALUES (?, ?)',
        (int(doc['sequence']), _dumps(doc))
    )


def prune_notifications(keep):
    connection().execute(
        'DELETE FROM notifications WHERE sequence <= '
        '(SELECT MAX(sequence) FROM notifications) - ?',
        (keep,)
    )


def notifications_after(sequence):
    cursor = connection().execute(
        'SELECT data FROM notifications WHERE sequence > ? ORDER BY sequence', (sequence,)
    )
    return [json.loads(row[0]) for row in cursor]


def latest_notification_sequence():
    row = connection().execute('SELECT MAX(sequence) FROM notifications').fetchone()
    return row[0] or 0


# --------------------------------------------------------------------------
# Backups
# --------------------------------------------------------------------------

def verify_backup(path):
    """None if the backup at path is usable, otherwise what is wrong."""
    try:
        check = sqlite3.connect('file:' + path.replace('\\', '/') + '?mode=ro', uri=True)
        try:
            result = check.execute('PRAGMA quick_check').fetchone()
            if not result or result[0] != 'ok':
                return 'integrity check: %s' % (result[0] if result else 'no result')
            check.execute('SELECT COUNT(*) FROM patients').fetchone()
        finally:
            check.close()
    except sqlite3.Error as error:
        return str(error)
    return None


DAILY_BACKUP_NAME = re.compile(r'clinic-\d{4}-\d{2}-\d{2}\.db')


def backup_to(directory, keep=14):
    """
    Write a consistent copy of the database to directory/clinic-YYYY-MM-DD.db
    (once per day) and keep only the newest `keep` copies.
    Returns the path written, or None if today's backup already exists.
    """
    os.makedirs(directory, exist_ok=True)
    target = os.path.join(directory, 'clinic-' + datetime.date.today().isoformat() + '.db')
    if os.path.exists(target):
        return None

    temporary = target + '.tmp'
    destination = sqlite3.connect(temporary)
    try:
        connection().backup(destination)
    finally:
        destination.close()

    # A backup is only kept if it can actually be restored: it must open,
    # pass SQLite's integrity check and contain the patients table.
    problem = verify_backup(temporary)
    if problem:
        bad = target + '.bad'
        try:
            os.replace(temporary, bad)
        except OSError:
            pass
        raise RuntimeError('Backup failed its check (%s); kept as %s' % (problem, bad))
    os.replace(temporary, target)
    # The check above can leave empty SQLite side files named after the
    # temporary file; they belong to no database any more.
    for suffix in ('-wal', '-shm'):
        leftover = temporary + suffix
        try:
            if suffix == '-shm' or os.path.getsize(leftover) == 0:
                os.remove(leftover)
        except OSError:
            pass

    # Only the dated daily files (clinic-YYYY-MM-DD.db) take part in the
    # rotation. Manual safety copies (e.g. clinic-before-....db) are never
    # counted or deleted here.
    backups = sorted(
        name for name in os.listdir(directory)
        if DAILY_BACKUP_NAME.fullmatch(name)
    )
    for old in backups[:-keep]:
        try:
            os.remove(os.path.join(directory, old))
        except OSError:
            pass
    return target


def remove_tree_after_commit(path):
    after_commit(lambda: shutil.rmtree(path, ignore_errors=True))
