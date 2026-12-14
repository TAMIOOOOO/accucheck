import http.server
import socketserver
import json
import os
import re
import sys
import functools
import uuid
import datetime
import base64
import binascii
import threading
import traceback
import urllib.parse
import shutil
import queue
import gzip
import io
import email.utils
import hashlib
import time

import db
from db import (
    PATIENTS,
    ARCHIVED_PATIENTS,
    QUEUE,
    SCHEDULES,
    LAB_READINGS,
    normalize_patient_name,
)

PORT = int(os.environ.get('ACCUCHECK_PORT') or 8001)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, 'data')

# All clinic records live in one SQLite database. Set ACCUCHECK_DB_PATH to
# keep it somewhere else (for example outside a OneDrive-synced folder).
DB_PATH = os.environ.get('ACCUCHECK_DB_PATH') or os.path.join(DATA_DIR, 'clinic.db')
BACKUP_DIR = os.path.join(os.path.dirname(DB_PATH), 'backups')
BACKUPS_TO_KEEP = 14

LAB_RESULTS_DIR = os.path.join(BASE_DIR, 'assets', 'laboratory_results')
LAB_READING_DIR = os.path.join(BASE_DIR, 'assets', 'laboratory_readings')

MAX_LAB_PDF_BYTES = 15 * 1024 * 1024
MAX_QUEUE_REQUEST_BYTES = 22 * 1024 * 1024

ARCHIVE_AFTER_YEARS = 10
MAX_NOTIFICATION_EVENTS = 200
ACTIVE_QUEUE_STATUSES = ('waiting', 'in_consultation')

STOP_EVENT = threading.Event()

# Live updates (Server-Sent Events, GET /api/events)
SSE_HEARTBEAT_SECONDS = 15        # keeps the connection alive, detects dead clients
SSE_RETRY_MILLISECONDS = 3000     # how soon the browser reconnects after a drop
SSE_MAX_CLIENTS = 60              # each open stream holds one server thread
SSE_CLIENT_QUEUE_SIZE = 200       # events buffered per slow client before resync


class ApiError(Exception):
    """Raised by a handler to answer with a JSON error (and roll back)."""

    def __init__(self, status, error, code=None):
        super().__init__(error)
        self.status = status
        self.payload = {'error': error}
        if code:
            self.payload['code'] = code


# ==========================================================================
# One-time import of the old JSON files
# ==========================================================================

LEGACY_JSON_FILES = (
    ('patients.json', PATIENTS),
    ('archived_patients.json', ARCHIVED_PATIENTS),
    ('queue.json', QUEUE),
    ('schedules.json', SCHEDULES),
    ('laboratory_readings.json', LAB_READINGS),
)
LEGACY_NOTIFICATIONS_FILE = 'notifications.json'
LEGACY_LAB_MIGRATION_MARKER = '.lab_visit_migration_done'


def _load_legacy_json(path):
    with open(path, 'rb') as file:
        raw = file.read()
    try:
        text = raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        text = raw.decode('cp1252')
    data = json.loads(text) if text.strip() else []
    if not isinstance(data, list):
        raise ValueError(os.path.basename(path) + ' does not contain a list of records.')
    return data


def import_legacy_json_files():
    """
    Copy the records from the old data/*.json files into the database once.
    Afterwards the JSON files are moved to data/legacy-json-<time>/ so nobody
    mistakes them for current data. If anything fails, nothing is imported
    and the server refuses to start (the JSON files stay untouched).
    """
    if db.get_meta('legacy_json_imported'):
        return

    imported = {}
    moved = []

    with db.transaction():
        for filename, table in LEGACY_JSON_FILES:
            path = os.path.join(DATA_DIR, filename)
            if not os.path.exists(path):
                continue
            count = 0
            for record in _load_legacy_json(path):
                if isinstance(record, dict):
                    table.insert(record)
                    count += 1
            imported[filename] = count
            moved.append(filename)

        notifications_path = os.path.join(DATA_DIR, LEGACY_NOTIFICATIONS_FILE)
        if os.path.exists(notifications_path):
            valid, needs_number, seen = [], [], set()
            for item in _load_legacy_json(notifications_path):
                if not isinstance(item, dict):
                    continue
                try:
                    sequence = int(item.get('sequence'))
                except (TypeError, ValueError):
                    sequence = 0
                if sequence > 0 and sequence not in seen:
                    seen.add(sequence)
                    valid.append(item)
                else:
                    needs_number.append(item)
            top = max(seen, default=0)
            for item in needs_number:
                top += 1
                item['sequence'] = top
            for item in sorted(valid + needs_number, key=lambda n: int(n['sequence'])):
                item['sequence'] = int(item['sequence'])
                db.insert_notification(item)
            imported[LEGACY_NOTIFICATIONS_FILE] = len(valid) + len(needs_number)
            moved.append(LEGACY_NOTIFICATIONS_FILE)

        marker_path = os.path.join(DATA_DIR, LEGACY_LAB_MIGRATION_MARKER)
        if os.path.exists(marker_path):
            db.set_meta('lab_visit_migration_done', 'imported from legacy marker')
            moved.append(LEGACY_LAB_MIGRATION_MARKER)

        db.set_meta('legacy_json_imported', datetime.datetime.now().isoformat())

    if imported:
        print('Imported old JSON data into the database:',
              ', '.join(f'{name} ({count})' for name, count in imported.items()))

    if moved:
        archive_dir = os.path.join(
            DATA_DIR, 'legacy-json-' + datetime.datetime.now().strftime('%Y%m%d-%H%M%S')
        )
        os.makedirs(archive_dir, exist_ok=True)
        for filename in moved:
            try:
                shutil.move(os.path.join(DATA_DIR, filename), os.path.join(archive_dir, filename))
            except OSError as error:
                print('Could not move', filename, 'to', archive_dir, '-', error)
        print('Old JSON files kept as a backup in', os.path.relpath(archive_dir, BASE_DIR))


_last_backup_failure = [0.0]


def backup_database():
    # After a failed backup, try again an hour later (not every 30 s).
    if time.time() - _last_backup_failure[0] < 3600:
        return
    try:
        path = db.backup_to(BACKUP_DIR, keep=BACKUPS_TO_KEEP)
    except Exception as error:
        _last_backup_failure[0] = time.time()
        print('WARNING: the daily database backup FAILED:', error)
        return
    if path:
        print('Database backup written and checked:', os.path.relpath(path, BASE_DIR))


# ==========================================================================
# Laboratory files
# ==========================================================================

def ensure_lab_results_dir():
    os.makedirs(LAB_RESULTS_DIR, exist_ok=True)


def sanitize_filename_part(value):
    value = str(value or '')
    value = re.sub(r'[<>:"/\\|?*\x00-\x1F]', '', value)
    value = re.sub(r'\s+', ' ', value)
    value = value.strip().rstrip('.')
    if not value:
        return 'Patient'
    return value[:120]


def create_unique_pdf_path(directory, title):
    filename = title + '.pdf'
    file_path = os.path.join(directory, filename)
    duplicate_number = 2
    while os.path.exists(file_path):
        filename = title + ' (' + str(duplicate_number) + ').pdf'
        file_path = os.path.join(directory, filename)
        duplicate_number += 1
    return filename, file_path


def _safe_lab_file_path(root, patient_id, filename):
    """Resolve a lab PDF path, refusing anything outside the patient's folder."""
    filename = os.path.basename(filename or '')
    if not filename:
        return None
    directory = os.path.realpath(os.path.join(root, sanitize_filename_part(patient_id)))
    path = os.path.realpath(os.path.join(directory, filename))
    try:
        inside = os.path.commonpath([path, directory]) == directory
    except ValueError:
        inside = False
    return path if inside else None


def _remove_file(path, label):
    try:
        if os.path.isfile(path):
            os.remove(path)
    except OSError as error:
        print('Failed to delete ' + label + ':', error)


def delete_laboratory_file(patient_id, filename):
    """Delete a Laboratory Result PDF once the current change is saved."""
    path = _safe_lab_file_path(LAB_RESULTS_DIR, patient_id, filename)
    if path:
        db.after_commit(lambda: _remove_file(path, 'laboratory PDF'))


def delete_laboratory_reading_file(patient_id, filename):
    """
    Delete a Laboratory Reading PDF once the current change is saved.
    Removing the file (not just the record) keeps future uploads for the same
    patient/date from being suffixed with "(2)", "(3)", ...
    """
    path = _safe_lab_file_path(LAB_READING_DIR, patient_id, filename)
    if path:
        db.after_commit(lambda: _remove_file(path, 'laboratory reading PDF'))


def decode_pdf_data_url(pdf_data_url):
    if not isinstance(pdf_data_url, str) or ',' not in pdf_data_url:
        raise ValueError('The laboratory PDF data is incomplete.')
    header, encoded_data = pdf_data_url.split(',', 1)
    normalized_header = header.lower()
    if not normalized_header.startswith('data:application/pdf') or ';base64' not in normalized_header:
        raise ValueError('The laboratory file must be a PDF.')
    try:
        pdf_bytes = base64.b64decode(re.sub(r'\s+', '', encoded_data), validate=True)
    except (binascii.Error, ValueError):
        raise ValueError('The laboratory PDF could not be decoded.')
    if not pdf_bytes.startswith(b'%PDF-'):
        raise ValueError('The uploaded file is not a valid PDF.')
    if len(pdf_bytes) > MAX_LAB_PDF_BYTES:
        raise ValueError('The laboratory PDF must not exceed 15 MB.')
    return pdf_bytes


def _date_label(value):
    return value.strftime('%B') + ' ' + str(value.day) + ', ' + str(value.year)


def _write_new_pdf(directory, title, pdf_bytes):
    os.makedirs(directory, exist_ok=True)
    filename, file_path = create_unique_pdf_path(directory, title)
    with open(file_path, 'xb') as pdf_file:
        pdf_file.write(pdf_bytes)
    # Removed again automatically if the request fails before it is saved.
    db.track_created_file(file_path)
    return filename, file_path


def _file_url(file_path):
    relative_path = os.path.relpath(file_path, BASE_DIR).replace(os.sep, '/')
    return '/' + urllib.parse.quote(relative_path, safe='/')


def save_laboratory_pdf(patient_id, patient_name, pdf_data_url, visit_id=None):
    if not isinstance(pdf_data_url, str):
        raise ValueError('Invalid laboratory PDF data.')
    pdf_bytes = decode_pdf_data_url(pdf_data_url)

    ensure_lab_results_dir()
    uploaded_at = datetime.datetime.now()
    laboratory_title = (
        sanitize_filename_part(patient_name) + ' Laboratory ' + _date_label(uploaded_at)
    )
    filename, file_path = _write_new_pdf(
        os.path.join(LAB_RESULTS_DIR, sanitize_filename_part(patient_id)),
        laboratory_title,
        pdf_bytes
    )
    return {
        'id': str(uuid.uuid4()),
        'title': laboratory_title,
        'fileName': filename,
        'url': _file_url(file_path),
        'uploadedAt': uploaded_at.isoformat(),
        'sizeBytes': len(pdf_bytes),
        'visitId': visit_id
    }


def save_named_laboratory_pdf(patient_id, patient_name, pdf_data_url, label, date_value,
                              original_filename='', visit_id=None):
    pdf_bytes = decode_pdf_data_url(pdf_data_url)
    target_root = LAB_READING_DIR if label == 'Laboratory Reading' else LAB_RESULTS_DIR
    try:
        date_object = datetime.date.fromisoformat(str(date_value)[:10])
    except ValueError:
        date_object = datetime.date.today()
    laboratory_title = sanitize_filename_part(patient_name) + ' ' + label + ' ' + _date_label(date_object)
    filename, file_path = _write_new_pdf(
        os.path.join(target_root, sanitize_filename_part(patient_id)),
        laboratory_title,
        pdf_bytes
    )
    return {
        'id': str(uuid.uuid4()), 'title': laboratory_title, 'displayName': filename,
        'fileName': filename, 'url': _file_url(file_path),
        'originalFilename': original_filename or '', 'uploadedAt': datetime.datetime.now().isoformat(),
        'sizeBytes': len(pdf_bytes), 'visitId': visit_id
    }


# ==========================================================================
# Shared record helpers
# ==========================================================================

def find_patient(patient_id):
    """(pk, patient) for a patient id, or (None, None)."""
    if patient_id is None or str(patient_id) == '':
        return None, None
    return PATIENTS.first('id = ?', (str(patient_id),))


def find_linked_queue_entry(appointment, appointment_id):
    """The queue entry created from (or linked to) a scheduled appointment."""
    conditions, params = ['appointment_id = ?'], [str(appointment_id)]
    queue_entry_id = appointment.get('queueEntryId')
    if queue_entry_id:
        conditions.append('id = ?')
        params.append(str(queue_entry_id))
    return QUEUE.first(' OR '.join(conditions), params)


def _queue_sort_key(entry):
    sort_order = entry.get('sortOrder')
    return (
        sort_order if isinstance(sort_order, (int, float)) and not isinstance(sort_order, bool) else 10 ** 9,
        entry.get('queuedAt') or ''
    )


def expire_stale_queue_entries():
    """
    Close waiting / in-consultation entries left over from a previous day.

    They used to be deleted outright, which silently destroyed the visit
    record whenever staff forgot to close a patient out before midnight
    (and left its lab PDFs orphaned on disk). Now they are kept and marked
    No Show on the day they were queued, so they leave today's queue but
    stay in the patient's history. Their lab files are kept.
    Must run inside a transaction.
    """
    closed = 0
    for pk, entry in QUEUE.rows(
        "status IN ('waiting', 'in_consultation') AND queued_date IS NOT NULL AND queued_date < ?",
        (datetime.date.today().isoformat(),)
    ):
        queued_day = db._queued_date(entry)
        entry['autoClosedFrom'] = entry.get('status')
        entry['autoClosedAt'] = datetime.datetime.now().isoformat()
        entry['status'] = 'noshow'
        entry['actionAt'] = queued_day + 'T23:59:59'
        QUEUE.update(pk, entry)
        closed += 1
    return closed


def _stale_queue_entries_exist(today_key):
    return db.connection().execute(
        "SELECT 1 FROM queue WHERE status IN ('waiting', 'in_consultation') "
        "AND queued_date IS NOT NULL AND queued_date < ? LIMIT 1",
        (today_key,)
    ).fetchone() is not None


# ==========================================================================
# Background maintenance
# ==========================================================================

def archive_old_patients():
    """
    A patient is archived (moved from patients into archived_patients —
    never permanently deleted) only when:
      - lastCheckupDate IS present, AND
      - lastCheckupDate is 10+ years in the past.

    Patients with no lastCheckupDate are left untouched. Since a No Show
    never sets lastCheckupDate, No-Show-only patients are excluded too.
    """
    today = datetime.date.today()
    try:
        cutoff_date = today.replace(year=today.year - ARCHIVE_AFTER_YEARS)
    except ValueError:
        # today is Feb 29 on a leap year — step back a day
        cutoff_date = today.replace(year=today.year - ARCHIVE_AFTER_YEARS, day=28)

    def due_patient_keys():
        keys = []
        for pk, value in db.connection().execute(
            'SELECT pk, last_checkup FROM patients WHERE last_checkup IS NOT NULL'
        ):
            try:
                if datetime.date.fromisoformat(value) <= cutoff_date:
                    keys.append(pk)
            except (TypeError, ValueError):
                continue
        return keys

    # Cheap check first so the regular page polling never takes the write lock.
    if not due_patient_keys():
        return 0

    with db.transaction():
        keys = due_patient_keys()
        for pk in keys:
            _, patient = PATIENTS.first('pk = ?', (pk,))
            patient['archivedAt'] = datetime.datetime.now().isoformat()
            patient['archivedReason'] = (
                'No check-up recorded for ' + str(ARCHIVE_AFTER_YEARS) + '+ years'
            )
            ARCHIVED_PATIENTS.insert(patient)
            PATIENTS.delete(pk)

    if keys:
        print(f"Archived {len(keys)} patient(s) with no check-up in {ARCHIVE_AFTER_YEARS}+ years.")
    return len(keys)


def transfer_due_appointments_to_queue():
    """Atomically transfer today's scheduled appointments exactly once."""
    today_key = datetime.date.today().isoformat()

    # Cheap check first so the 750 ms queue polling never takes the write lock.
    due_exists = db.connection().execute(
        "SELECT 1 FROM schedules WHERE appointment_date = ? AND status = 'scheduled' LIMIT 1",
        (today_key,)
    ).fetchone() is not None
    if not due_exists and not _stale_queue_entries_exist(today_key):
        return []

    transferred = []
    with db.transaction():
        expire_stale_queue_entries()
        now_iso = datetime.datetime.now().isoformat()

        for appointment_pk, appointment in SCHEDULES.rows(
            "appointment_date = ? AND status = 'scheduled'", (today_key,)
        ):
            appointment_id = str(appointment.get('id', ''))
            appointment_vitals = appointment.get('vitals') or {}
            normalized_vitals = {
                'weight': appointment.get('weight') or appointment_vitals.get('weight') or '',
                'bloodPressure': appointment.get('bloodPressure') or appointment_vitals.get('bloodPressure') or '',
                'pulseRate': appointment.get('pulseRate') or appointment_vitals.get('pulseRate') or '',
                'temperature': appointment.get('temperature') or appointment_vitals.get('temperature') or ''
            }

            existing_pk, existing = (
                QUEUE.first('appointment_id = ?', (appointment_id,), order='pk DESC')
                if appointment_id else (None, None)
            )
            if existing:
                # Keep queue information synchronized with the schedule. This also
                # repairs queue entries created by older versions that lost vitals.
                existing['chiefComplaint'] = appointment.get('chiefComplaint', existing.get('chiefComplaint', ''))
                existing['vitals'] = dict(normalized_vitals)
                for vital_key, vital_value in normalized_vitals.items():
                    existing[vital_key] = vital_value
                existing['laboratoryResults'] = [dict(item) for item in (appointment.get('laboratoryResults') or [])]
                existing['updatedAt'] = now_iso
                QUEUE.update(existing_pk, existing)
                appointment['status'] = 'queued'
                appointment['queueEntryId'] = existing.get('id')
                appointment['queuedAt'] = existing.get('queuedAt') or now_iso
                SCHEDULES.update(appointment_pk, appointment)
                continue

            patient_id = str(appointment.get('patientId', ''))
            _, patient = find_patient(patient_id)
            patient = patient or {}
            queue_id = 'ACQ-' + uuid.uuid4().hex[:10].upper()
            labs = [dict(item) for item in (appointment.get('laboratoryResults') or [])]
            entry = {
                'id': queue_id, 'queueId': queue_id, 'appointmentId': appointment_id,
                'patientId': patient_id, 'patientName': patient.get('name') or appointment.get('patientName') or '',
                'patientPhoto': patient.get('photo') or patient.get('avatar') or appointment.get('patientPhoto') or '',
                'chiefComplaint': appointment.get('chiefComplaint', ''),
                'weight': normalized_vitals['weight'],
                'bloodPressure': normalized_vitals['bloodPressure'],
                'pulseRate': normalized_vitals['pulseRate'],
                'temperature': normalized_vitals['temperature'],
                'vitals': dict(normalized_vitals), 'laboratoryResults': labs,
                'status': 'waiting', 'queuedAt': now_iso, 'source': 'schedule'
            }
            QUEUE.insert(entry)
            appointment['status'] = 'queued'
            appointment['queueEntryId'] = queue_id
            appointment['queuedAt'] = now_iso
            appointment['updatedAt'] = now_iso
            SCHEDULES.update(appointment_pk, appointment)
            transferred.append(entry)
    return transferred


def delete_expired_unread_laboratory_readings():
    """
    Permanently remove unread Lab Reading uploads from a previous day.

    A reading is considered unread while its status is still ``pending``
    and it has no doctor findings. Reviewed readings are retained. The PDF
    file is deleted together with its record so an expired upload cannot
    reappear later.
    """
    today_key = datetime.date.today().isoformat()
    where = "status = 'pending' AND uploaded_date IS NOT NULL AND uploaded_date < ?"
    if LAB_READINGS.count(where, (today_key,)) == 0:
        return 0

    removed_count = 0
    with db.transaction():
        for pk, record in LAB_READINGS.rows(where, (today_key,)):
            if str(record.get('doctorFindings', '')).strip():
                continue
            delete_laboratory_reading_file(record.get('patientId', ''), record.get('displayName', ''))
            LAB_READINGS.delete(pk)
            removed_count += 1

    if removed_count:
        print('Removed', removed_count, 'unread laboratory reading(s) left past midnight.')
    return removed_count


def maintenance_worker():
    """Every 30 s: move due appointments to the queue, expire unread readings, daily backup."""
    while not STOP_EVENT.is_set():
        for task in (transfer_due_appointments_to_queue,
                     delete_expired_unread_laboratory_readings,
                     backup_database):
            try:
                task()
            except Exception as error:
                print('Background task', task.__name__, 'failed:', error)
        STOP_EVENT.wait(30)
    db.close_connection()


def migrate_laboratory_visit_ids():
    """
    One-time migration: tags every existing laboratory record on every
    patient with the queue-entry visitId it belongs to, where that can be
    determined from the queue. Records that can't be matched are left with
    visitId: None rather than guessed at or deleted. Runs once; the startup
    database backup is taken before it.
    """
    if db.get_meta('lab_visit_migration_done'):
        return

    with db.transaction():
        lab_id_to_visit_id = {}

        for pk, entry in QUEUE.rows():
            entry_id = entry.get('id')
            legacy_lab = entry.get('laboratoryResult')
            changed = False

            if isinstance(legacy_lab, dict) and legacy_lab.get('id'):
                lab_id_to_visit_id[legacy_lab['id']] = entry_id
                existing_array = entry.get('laboratoryResults') or []
                if not any(item.get('id') == legacy_lab.get('id') for item in existing_array):
                    existing_array = existing_array + [{
                        'id': legacy_lab.get('id'),
                        'title': legacy_lab.get('title'),
                        'url': legacy_lab.get('url')
                    }]
                entry['laboratoryResults'] = existing_array
                entry.pop('laboratoryResult', None)
                changed = True

            for lab_item in entry.get('laboratoryResults') or []:
                if lab_item.get('id'):
                    lab_id_to_visit_id[lab_item['id']] = entry_id

            if changed:
                QUEUE.update(pk, entry)

        for pk, patient in PATIENTS.rows():
            changed = False
            for lab_record in patient.get('laboratoryResults', []):
                if 'visitId' not in lab_record:
                    lab_record['visitId'] = lab_id_to_visit_id.get(lab_record.get('id'))
                    changed = True
            if changed:
                PATIENTS.update(pk, patient)

        db.set_meta('lab_visit_migration_done', datetime.datetime.now().isoformat())


# ==========================================================================
# Read models
# ==========================================================================

def calculate_patient_age(patient):
    """Return a stored age, or calculate it from common birth-date fields."""
    stored_age = patient.get('age')
    if stored_age not in (None, ''):
        return stored_age

    birth_value = patient.get('birthDate') or patient.get('birthday') or patient.get('dateOfBirth')
    if not birth_value:
        return ''

    try:
        birth_date = datetime.date.fromisoformat(str(birth_value)[:10])
    except (TypeError, ValueError):
        return ''

    today = datetime.date.today()
    return (
        today.year
        - birth_date.year
        - ((today.month, today.day) < (birth_date.month, birth_date.day))
    )


def schedule_api_record(schedule, patient, today_key=None):
    """Join one schedule with the latest patient profile (storage is not changed).

    Past appointments are sent without the photo (it was re-sent on every
    refresh forever); their detail view loads it from /api/patients/<id>.
    """
    record = dict(schedule)
    patient = patient or {}
    vitals = schedule.get('vitals') or {}
    today_key = today_key or datetime.date.today().isoformat()
    is_past = str(schedule.get('appointmentDate') or '') < today_key

    record['patientName'] = patient.get('name') or schedule.get('patientName') or ''
    record['patientPhoto'] = '' if is_past else (
        patient.get('photo')
        or patient.get('avatar')
        or patient.get('avatarData')
        or schedule.get('patientPhoto')
        or ''
    )
    if is_past:
        record['photoOmitted'] = True
    record['sex'] = patient.get('sex') or patient.get('gender') or schedule.get('sex') or ''
    record['age'] = calculate_patient_age(patient) or schedule.get('age') or ''
    record['contactNumber'] = (
        patient.get('contactNumber')
        or patient.get('contact')
        or patient.get('phone')
        or schedule.get('contactNumber')
        or ''
    )
    record['weight'] = schedule.get('weight') or vitals.get('weight') or ''
    record['bloodPressure'] = schedule.get('bloodPressure') or vitals.get('bloodPressure') or ''
    record['pulseRate'] = schedule.get('pulseRate') or vitals.get('pulseRate') or ''
    record['temperature'] = schedule.get('temperature') or vitals.get('temperature') or ''
    record['laboratoryResults'] = schedule.get('laboratoryResults') or []
    return record


def schedule_api_records():
    with db.snapshot():
        schedules = SCHEDULES.docs()
        patient_lookup = {
            str(patient.get('id', '')): patient
            for patient in PATIENTS.docs(
                'id IN (SELECT DISTINCT patient_id FROM schedules WHERE patient_id IS NOT NULL)'
            )
        }
    today_key = datetime.date.today().isoformat()
    return [
        schedule_api_record(schedule, patient_lookup.get(str(schedule.get('patientId', ''))), today_key)
        for schedule in schedules
    ]


# ==========================================================================
# Notifications
# ==========================================================================

def append_notification(notification_type, message='', metadata=None):
    """
    Add one shared LAN notification event.

    Types used by the clinic:
    - assistant_call
    - consultation_finished
    """
    with db.transaction():
        notification = {
            'id': str(uuid.uuid4()),
            'sequence': db.next_notification_sequence(),
            'type': notification_type,
            'message': str(message or ''),
            'createdAt': datetime.datetime.now().isoformat(),
            'metadata': metadata if isinstance(metadata, dict) else {}
        }
        db.insert_notification(notification)
        db.prune_notifications(MAX_NOTIFICATION_EVENTS)
        sequence = notification['sequence']
        db.after_commit(lambda: EVENT_BUS.publish('notification', {
            'type': 'notification',
            'sequence': sequence,
        }))
    return notification


# ==========================================================================
# Live updates: patient change broadcast (Server-Sent Events)
# ==========================================================================

SERVER_INSTANCE_ID = uuid.uuid4().hex[:12]


class EventBus:
    """Fan-out of change events to every connected /api/events stream."""

    def __init__(self):
        self._lock = threading.Lock()
        self._subscribers = set()
        # Every event gets the next number. A page that sees a number skipped
        # (or a ping carrying a newer number) knows it missed something and
        # resynchronises, instead of trusting its cached data.
        self._sequence = 0

    def current_sequence(self):
        with self._lock:
            return self._sequence

    def subscribe(self):
        subscriber = queue.Queue(maxsize=SSE_CLIENT_QUEUE_SIZE)
        with self._lock:
            if len(self._subscribers) >= SSE_MAX_CLIENTS:
                return None
            self._subscribers.add(subscriber)
        return subscriber

    def unsubscribe(self, subscriber):
        with self._lock:
            self._subscribers.discard(subscriber)

    def client_count(self):
        with self._lock:
            return len(self._subscribers)

    def publish(self, event_name, payload):
        data = json.dumps(payload, separators=(',', ':'))
        # Numbering and queueing under one lock: every stream receives the
        # events in number order.
        with self._lock:
            self._sequence += 1
            message = (event_name, data, self._sequence)
            subscribers = list(self._subscribers)
            self._deliver(subscribers, message)

    def _deliver(self, subscribers, message):
        for subscriber in subscribers:
            try:
                subscriber.put_nowait(message)
            except queue.Full:
                # The client is not keeping up: drop its backlog and make it
                # do one full resynchronisation instead.
                try:
                    while True:
                        subscriber.get_nowait()
                except queue.Empty:
                    pass
                try:
                    subscriber.put_nowait(('resync', '{}', None))
                except queue.Full:
                    pass


EVENT_BUS = EventBus()

# Each table's version increases with every committed change. They make the
# ETags of the list endpoints, so an unchanged list costs a 304 instead of
# the full body.
_versions_lock = threading.Lock()
_table_versions = {'patients': 0, 'queue': 0, 'schedules': 0, 'lab_readings': 0}


def table_version(name):
    with _versions_lock:
        return _table_versions[name]


def _bump_version(name):
    with _versions_lock:
        _table_versions[name] += 1


def patients_version():
    return table_version('patients')


def make_etag(*parts):
    return '"' + '-'.join([SERVER_INSTANCE_ID] + [str(part) for part in parts]) + '"'


def patients_etag(version=None, summary=False):
    return '"%s-%s-%d"' % ('s' if summary else 'p', SERVER_INSTANCE_ID,
                          patients_version() if version is None else version)


# Patient list for the Patients page cards: every field except the photo
# (photos are ~98% of the data). photoOmitted marks such a record so it is
# never mistaken for, or saved back as, a full record.
PATIENT_SUMMARY_SQL = "json_set(json_remove(data, '$.photo'), '$.photoOmitted', json('true'))"


# --- Response compression -------------------------------------------------
# JSON, scripts, styles and pages shrink to ~10-25% with gzip, which matters
# over Wi-Fi. Photos/PDFs (already compressed) are not touched.
KEEP_ALIVE_IDLE_SECONDS = 30
# Unread request bodies up to this size are read and discarded so the
# connection can be reused; bigger ones close the connection instead.
DRAIN_BODY_MAX_BYTES = 2 * 1024 * 1024

GZIP_MIN_BYTES = 1024
GZIP_MAX_BYTES = 8 * 1024 * 1024      # the 87 MB full list (photos) is not worth it
GZIP_LEVEL = 5
COMPRESSIBLE_STATIC = ('.js', '.css', '.html', '.svg', '.json', '.txt')

_static_gzip_lock = threading.Lock()
_static_gzip_cache = {}               # path -> (mtime, size, gzipped bytes)


def client_accepts_gzip(handler):
    return 'gzip' in (handler.headers.get('Accept-Encoding') or '').lower()


def gzip_bytes(body):
    return gzip.compress(body, compresslevel=GZIP_LEVEL)


def gzipped_static_file(path, mtime, size):
    with _static_gzip_lock:
        cached = _static_gzip_cache.get(path)
        if cached and cached[0] == mtime and cached[1] == size:
            return cached[2]
    with open(path, 'rb') as file:
        compressed = gzip_bytes(file.read())
    with _static_gzip_lock:
        _static_gzip_cache[path] = (mtime, size, compressed)
    return compressed


# --- Automatic ?v= for scripts and styles ------------------------------------
# Pages are sent with every css/js reference stamped with a short fingerprint
# of that file's current content (src="js/queue.js?v=3f9a1c2b7e"). Editing a
# file changes its fingerprint, so browsers fetch the new copy at once and
# nobody has to remember to bump ?v= by hand.
ASSET_REF_RE = re.compile(r'((?:src|href)=")((?:js|css)/[^"?#]+\.(?:js|css))(?:\?v=[^"#]*)?"')
_fingerprint_lock = threading.Lock()
_fingerprint_cache = {}     # path -> (mtime, size, fingerprint)
_page_cache = {}            # html path -> (key, rendered bytes, gzipped bytes)


def asset_fingerprint(relative_path):
    path = os.path.join(BASE_DIR, *relative_path.split('/'))
    try:
        stat = os.stat(path)
    except OSError:
        return None
    with _fingerprint_lock:
        cached = _fingerprint_cache.get(path)
        if cached and cached[0] == stat.st_mtime and cached[1] == stat.st_size:
            return cached[2]
    try:
        with open(path, 'rb') as file:
            fingerprint = hashlib.md5(file.read()).hexdigest()[:10]
    except OSError:
        return None
    with _fingerprint_lock:
        _fingerprint_cache[path] = (stat.st_mtime, stat.st_size, fingerprint)
    return fingerprint


def render_page(path):
    """(html bytes, gzipped bytes) of a page with fingerprinted asset links."""
    stat = os.stat(path)
    with open(path, 'r', encoding='utf-8') as file:
        text = file.read()
    refs = sorted(set(match.group(2) for match in ASSET_REF_RE.finditer(text)))
    versions = {ref: asset_fingerprint(ref) for ref in refs}
    key = (stat.st_mtime, stat.st_size, tuple(sorted(versions.items(), key=lambda item: item[0])))
    with _fingerprint_lock:
        cached = _page_cache.get(path)
        if cached and cached[0] == key:
            return cached[1], cached[2]

    def stamp(match):
        version = versions.get(match.group(2))
        if not version:
            return match.group(0)
        return '%s%s?v=%s"' % (match.group(1), match.group(2), version)

    body = ASSET_REF_RE.sub(stamp, text).encode('utf-8')
    compressed = gzip_bytes(body)
    with _fingerprint_lock:
        _page_cache[path] = (key, body, compressed)
    return body, compressed


# --- Photo-less patient list, kept ready in memory ---------------------------
# Building it takes ~0.25 s for 5,000 patients; it is rebuilt only after a
# patient changes (keyed by the patients table version).
_summary_cache_lock = threading.Lock()
_summary_cache = {'version': None, 'raw': None, 'gzip': None}


def patients_summary_body(version):
    """(raw JSON bytes, gzipped bytes or None) of the photo-less list."""
    with _summary_cache_lock:
        if _summary_cache['version'] == version:
            return _summary_cache['raw'], _summary_cache['gzip']
    raw = PATIENTS.json_array(select=PATIENT_SUMMARY_SQL)
    compressed = gzip_bytes(raw) if len(raw) <= GZIP_MAX_BYTES else None
    with _summary_cache_lock:
        # Data read after `version`, so it is at least that new.
        _summary_cache.update(version=version, raw=raw, gzip=compressed)
    return raw, compressed


def wants_summary(handler):
    query = urllib.parse.parse_qs(urllib.parse.urlparse(handler.path).query)
    return query.get('summary', ['0'])[0] in ('1', 'true')


def strip_client_only_fields(patient_doc):
    """A record that came from the photo-less list must not erase the photo."""
    if patient_doc.pop('photoOmitted', None) and not patient_doc.get('photo'):
        patient_doc.pop('photo', None)
    return patient_doc


def on_patient_changed(action, patient_id):
    """Called by db after a transaction that changed a patient has COMMITTED."""
    _bump_version('patients')
    EVENT_BUS.publish('patient_changed', {
        'type': 'patient_changed',
        'action': action,
        'patientId': patient_id,
        'timestamp': datetime.datetime.now().astimezone().isoformat(),
    })


PATIENTS.add_listener(on_patient_changed)


def _table_change_listener(table_name, event_name):
    def listener(action, _record_id):
        _bump_version(table_name)
        EVENT_BUS.publish(event_name, {
            'type': event_name,
            'timestamp': datetime.datetime.now().astimezone().isoformat(),
        })
    return listener


QUEUE.add_listener(_table_change_listener('queue', 'queue_changed'))
SCHEDULES.add_listener(_table_change_listener('schedules', 'schedules_changed'))
LAB_READINGS.add_listener(_table_change_listener('lab_readings', 'readings_changed'))


def is_host_request(handler):
    return handler.client_address[0] in ('127.0.0.1', '::1')


# ==========================================================================
# HTTP handler
# ==========================================================================

ID = r'([A-Za-z0-9\-]+)'
ROUTE_SCHEDULE_LAB_UPLOAD = re.compile(r'^/api/schedules/' + ID + r'/laboratory$')
ROUTE_QUEUE_LAB_UPLOAD = re.compile(r'^/api/queue/' + ID + r'/laboratory$')
ROUTE_LAB_READING = re.compile(r'^/api/laboratory-readings/' + ID + r'$')
ROUTE_SCHEDULE = re.compile(r'^/api/schedules/' + ID + r'$')
ROUTE_QUEUE_ENTRY = re.compile(r'^/api/queue/' + ID + r'$')
ROUTE_CONSULTATION_HISTORY = re.compile(r'^/api/consultation-history/' + ID + r'$')
ROUTE_SCHEDULE_LAB = re.compile(r'^/api/schedules/' + ID + r'/laboratory/' + ID + r'$')
ROUTE_PATIENT_LAB = re.compile(r'^/api/patients/' + ID + r'/laboratory-results/' + ID + r'$')
ROUTE_PATIENT = re.compile(r'^/api/patients/' + ID + r'$')


class Handler(http.server.SimpleHTTPRequestHandler):

    # HTTP/1.1 keep-alive: a browser reuses one connection for many requests
    # instead of opening a new one for every file and API call. Every
    # response therefore carries Content-Length (or closes the connection).
    protocol_version = 'HTTP/1.1'
    # An idle kept-alive connection is closed after this many seconds
    # (also the longest wait for a slow client while reading a request).
    timeout = KEEP_ALIVE_IDLE_SECONDS

    # HTML pages that must never be cached (login/logout/back-button security)
    NO_CACHE_PAGES = ('index.html', 'dashboard.html', 'patients.html',
                      'queue.html', 'schedule.html', '/')

    # Only these folders (plus top-level .html pages) may be served as
    # static files. Everything else — data/, the database, backups,
    # server code, dotfiles — is answered with 404 so patient records can
    # never be downloaded directly over the LAN.
    PUBLIC_STATIC_DIRS = ('css', 'js', 'images', 'sound', 'assets')
    PUBLIC_ROOT_EXTENSIONS = ('.html', '.ico')

    # ---------------------------------------------------------------- infra

    def handle(self):
        try:
            super().handle()
        finally:
            db.close_connection()

    def address_string(self):
        # Skip slow reverse-DNS lookups (multi-second delays over LAN).
        return self.client_address[0]

    def _is_public_static_path(self):
        try:
            resolved = os.path.realpath(self.translate_path(self.path))
            relative = os.path.relpath(resolved, os.path.realpath(BASE_DIR))
        except ValueError:
            return False  # different drive on Windows — outside BASE_DIR

        if relative == '.':
            return True  # site root: serves index.html

        parts = relative.split(os.sep)
        if parts[0] == '..' or any(part.startswith('.') for part in parts):
            return False

        # Never expose directory listings (e.g. patient lab folders).
        if os.path.isdir(resolved):
            return False

        if len(parts) == 1:
            return parts[0].lower().endswith(self.PUBLIC_ROOT_EXTENSIONS)

        return parts[0] in self.PUBLIC_STATIC_DIRS

    def send_head(self):
        # send_head() backs both GET and HEAD for static files.
        if not self._is_public_static_path():
            self.send_error(404, 'File not found')
            return None
        path = self.translate_path(self.path)
        if os.path.isdir(path):
            path = os.path.join(path, 'index.html')
        if path.lower().endswith('.html') and os.path.isfile(path):
            return self._send_page(path)
        if (
            client_accepts_gzip(self)
            and path.lower().endswith(COMPRESSIBLE_STATIC)
            and os.path.isfile(path)
        ):
            return self._send_gzipped_static(path)
        return super().send_head()

    def _send_page(self, path):
        try:
            body, compressed = render_page(path)
        except (OSError, UnicodeDecodeError):
            self.send_error(404, 'File not found')
            return None
        encoding = None
        if client_accepts_gzip(self):
            body, encoding = compressed, 'gzip'
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        if encoding:
            self.send_header('Content-Encoding', encoding)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Vary', 'Accept-Encoding')
        self.end_headers()
        return io.BytesIO(body)

    def _send_gzipped_static(self, path):
        """Scripts, styles and pages, gzipped (compressed once, kept in memory)."""
        try:
            stat = os.stat(path)
        except OSError:
            self.send_error(404, 'File not found')
            return None

        # Same revalidation as the standard handler (304 if not modified).
        since = self.headers.get('If-Modified-Since')
        if since and not self.headers.get('If-None-Match'):
            try:
                since_time = email.utils.parsedate_to_datetime(since)
                modified = datetime.datetime.fromtimestamp(int(stat.st_mtime), datetime.timezone.utc)
                if since_time.tzinfo is not None and modified <= since_time:
                    self.send_response(304)
                    self.send_header('Vary', 'Accept-Encoding')
                    self.end_headers()
                    return None
            except (TypeError, ValueError, IndexError, OverflowError):
                pass

        try:
            body = gzipped_static_file(path, stat.st_mtime, stat.st_size)
        except OSError:
            self.send_error(404, 'File not found')
            return None

        self.send_response(200)
        self.send_header('Content-Type', self.guess_type(path))
        self.send_header('Content-Encoding', 'gzip')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Last-Modified', self.date_time_string(stat.st_mtime))
        self.send_header('Vary', 'Accept-Encoding')
        self.end_headers()
        return io.BytesIO(body)

    def send_error(self, code, message=None, explain=None):
        # A missing file is common (old links, probes) and needs no new
        # connection: answer 404 with a length and keep the connection.
        if code == 404 and self.command != 'HEAD':
            body = b'File not found'
            self.log_error('code %d, message %s', code, message or 'File not found')
            self.send_response(404, message)
            self.send_header('Content-Type', 'text/plain; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().send_error(code, message, explain)

    def log_error(self, format, *args):
        # An idle kept-alive connection timing out is normal, not an error.
        if format.startswith('Request timed out'):
            return
        super().log_error(format, *args)

    def log_message(self, format, *args):
        method = getattr(self, 'command', '')
        path = urllib.parse.urlparse(getattr(self, 'path', '')).path
        status = 0
        try:
            status = int(args[1])
        except (IndexError, TypeError, ValueError):
            pass
        routine_get = method == 'GET' and (
            path in ('/api/queue', '/api/patients', '/api/patients/count', '/api/schedules',
                     '/api/notifications', '/api/events', '/api/laboratory-readings')
            or bool(ROUTE_PATIENT.match(path))
        )
        if routine_get and status in (200, 304):
            return
        super().log_message(format, *args)

    def end_headers(self):
        path = self.path.split('?')[0]
        is_html_page = path.endswith(self.NO_CACHE_PAGES) or path == '' or path == '/'
        is_api = path.startswith('/api/')
        is_laboratory_pdf = path.startswith('/assets/laboratory_results/')

        is_versioned = 'v=' in urllib.parse.urlparse(self.path).query

        if is_html_page or is_api or is_laboratory_pdf:
            # Never cache HTML pages OR live data endpoints
            self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate')
        elif is_versioned:
            # file.js?v=N: a new version gets a new address, so the browser
            # may keep this one without asking again. (Bump ?v= on every edit.)
            self.send_header('Cache-Control', 'public, max-age=31536000, immutable')
        elif path.endswith(('.js', '.css')):
            # A script/style without ?v= (e.g. the live-update worker):
            # always check it is current (a tiny 304 when unchanged).
            self.send_header('Cache-Control', 'no-cache')
        else:
            # Images, sounds: keep a day, then check (304 if unchanged).
            self.send_header('Cache-Control', 'public, max-age=86400')

        super().end_headers()

    def _send_raw_json(self, body, status=200, extra_headers=None, gzipped=None):
        """Send JSON; gzip it when the browser accepts it and it is worth it.
        gzipped: an already compressed copy of body (from a cache)."""
        self._responded = True
        encoding = None
        if client_accepts_gzip(self) and GZIP_MIN_BYTES <= len(body) <= GZIP_MAX_BYTES:
            body = gzipped if gzipped is not None else gzip_bytes(body)
            encoding = 'gzip'
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Vary', 'Accept-Encoding')
        if encoding:
            self.send_header('Content-Encoding', encoding)
        for name, value in (extra_headers or {}).items():
            self.send_header(name, value)
        self.end_headers()
        # In pieces: the socket timeout applies to each write as a whole, so
        # one 87 MB write could time out on slow Wi-Fi.
        view = memoryview(body)
        for start in range(0, len(view), 256 * 1024):
            self.wfile.write(view[start:start + 256 * 1024])

    def _stream_events(self):
        """
        GET /api/events — a Server-Sent Events stream.

        Sends 'hello' first, then one 'patient_changed' event per committed
        patient change, a comment line every SSE_HEARTBEAT_SECONDS (so dead
        connections are noticed and cleaned up), and 'resync' if this client
        fell too far behind. Runs until the browser disconnects or the server
        stops.
        """
        subscriber = EVENT_BUS.subscribe()
        if subscriber is None:
            raise ApiError(503, 'Too many live connections.', 'too_many_event_streams')

        self._responded = True
        self.close_connection = True
        try:
            self.send_response(200)
            self.send_header('Content-Type', 'text/event-stream; charset=utf-8')
            self.send_header('Connection', 'close')
            self.send_header('X-Accel-Buffering', 'no')
            self.end_headers()

            def write(text):
                self.wfile.write(text.encode('utf-8'))
                self.wfile.flush()

            write('retry: %d\n\n' % SSE_RETRY_MILLISECONDS)
            write('event: hello\ndata: %s\n\n' % json.dumps({
                'serverId': SERVER_INSTANCE_ID,
                'patientsVersion': patients_version(),
                'seq': EVENT_BUS.current_sequence(),
            }, separators=(',', ':')))

            while not STOP_EVENT.is_set():
                try:
                    event_name, data, sequence = subscriber.get(timeout=SSE_HEARTBEAT_SECONDS)
                except queue.Empty:
                    # A real event (not a comment) so the page can tell the
                    # stream is still alive and reconnect if these stop. It
                    # carries the latest event number, so a page that missed
                    # an event notices.
                    write('event: ping\ndata: {"seq":%d}\n\n' % EVENT_BUS.current_sequence())
                    continue
                if sequence is None:
                    write('event: %s\ndata: %s\n\n' % (event_name, data))
                else:
                    write('event: %s\nid: %d\ndata: %s\n\n' % (event_name, sequence, data))
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
            pass  # the browser closed the page or lost the network
        finally:
            EVENT_BUS.unsubscribe(subscriber)

    def _send_json(self, data, status=200):
        self._send_raw_json(json.dumps(data).encode('utf-8'), status)

    def _send_json_with_etag(self, data, etag):
        self._send_raw_json(json.dumps(data).encode('utf-8'), extra_headers={'ETag': etag})

    def _not_modified(self, etag):
        """Answer 304 (and return True) if the browser already has this version."""
        sent = [tag.strip() for tag in (self.headers.get('If-None-Match') or '').split(',')]
        if etag not in sent:
            return False
        self._responded = True
        self.send_response(304)
        self.send_header('ETag', etag)
        self.end_headers()
        return True

    def _read_json(self, max_bytes=MAX_QUEUE_REQUEST_BYTES,
                   too_large_message='The request is too large.', allow_empty=True):
        try:
            length = int(self.headers.get('Content-Length', 0) or 0)
        except ValueError:
            raise ApiError(400, 'Invalid Content-Length header.')
        if length < 0:
            raise ApiError(400, 'Invalid Content-Length header.')
        if length > max_bytes:
            raise ApiError(413, too_large_message)

        body = self.rfile.read(length)
        self._body_consumed = True
        if not body and allow_empty:
            return {}
        try:
            data = json.loads(body)
        except (json.JSONDecodeError, UnicodeDecodeError):
            raise ApiError(400, 'Invalid JSON')
        if not isinstance(data, dict):
            raise ApiError(400, 'Invalid JSON')
        return data

    def _finish_request_body(self):
        """With keep-alive the next request follows on the same connection,
        so any request body the route did not read must be skipped first."""
        if getattr(self, '_body_consumed', False):
            return
        self._body_consumed = True
        if self.headers.get('Transfer-Encoding'):
            self.close_connection = True
            return
        try:
            length = int(self.headers.get('Content-Length', 0) or 0)
        except ValueError:
            self.close_connection = True
            return
        if length <= 0:
            return
        if length > DRAIN_BODY_MAX_BYTES:
            self.close_connection = True
            return
        try:
            while length > 0:
                chunk = self.rfile.read(min(length, 65536))
                if not chunk:
                    break
                length -= len(chunk)
        except OSError:
            pass
        if length > 0:
            self.close_connection = True

    def _handle_api(self, method):
        """Run an API route; every failure becomes a JSON error response."""
        self._responded = False
        self._body_consumed = False
        path = urllib.parse.urlparse(self.path).path
        try:
            return method(path)
        except ApiError as error:
            if not self._responded:
                self._finish_request_body()
                self._send_json(error.payload, error.status)
            return True
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            return True  # the browser went away; the change itself was handled
        except Exception:
            traceback.print_exc()
            if not self._responded:
                try:
                    self._send_json({'error': 'Internal server error.'}, 500)
                except OSError:
                    pass
            return True

    def do_GET(self):
        if not self._handle_api(self._api_get):
            super().do_GET()
        self._finish_request_body()

    def do_POST(self):
        if not self._handle_api(self._api_post):
            self._finish_request_body()
            self._send_json({'error': 'Endpoint not found.'}, 404)
        self._finish_request_body()

    def do_PATCH(self):
        if not self._handle_api(self._api_patch):
            self._finish_request_body()
            self._send_json({'error': 'Endpoint not found.'}, 404)
        self._finish_request_body()

    def do_DELETE(self):
        if not self._handle_api(self._api_delete):
            self._finish_request_body()
            self._send_json({'error': 'Endpoint not found.'}, 404)
        self._finish_request_body()

    def do_PUT(self):
        if not self._handle_api(self._api_put):
            self._finish_request_body()
            self._send_json({'error': 'Endpoint not found.'}, 404)
        self._finish_request_body()

    # ------------------------------------------------------------------ GET

    def _api_get(self, path):
        if path == '/api/patients':
            archive_old_patients()
            # Read the version BEFORE the data, so the data is never older
            # than the ETag that describes it.
            summary = wants_summary(self)
            version = patients_version()
            etag = patients_etag(version=version, summary=summary)
            if etag in [tag.strip() for tag in (self.headers.get('If-None-Match') or '').split(',')]:
                self._responded = True
                self.send_response(304)
                self.send_header('ETag', etag)
                self.end_headers()
                return True
            if summary:
                raw, compressed = patients_summary_body(version)
                self._send_raw_json(raw, extra_headers={'ETag': etag}, gzipped=compressed)
            else:
                self._send_raw_json(PATIENTS.json_array(), extra_headers={'ETag': etag})
            return True

        if path == '/api/patients/count':
            archive_old_patients()
            etag = make_etag('pc', table_version('patients'))
            if not self._not_modified(etag):
                self._send_json_with_etag({'count': PATIENTS.count()}, etag)
            return True

        if path == '/api/events':
            self._stream_events()
            return True

        patient_match = ROUTE_PATIENT.match(path)
        if patient_match:
            if wants_summary(self):
                body = PATIENTS.json_array('id = ?', (patient_match.group(1),), order='pk LIMIT 1',
                                          select=PATIENT_SUMMARY_SQL)
                if body == b'[]':
                    raise ApiError(404, 'Patient not found.', 'patient_not_found')
                self._send_raw_json(body[1:-1])
                return True
            _, patient = find_patient(patient_match.group(1))
            if patient is None:
                raise ApiError(404, 'Patient not found.', 'patient_not_found')
            self._send_json(patient)
            return True

        if path == '/api/queue':
            transfer_due_appointments_to_queue()
            query = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            patient_id = query.get('patientId', [''])[0]
            scope = query.get('scope', [''])[0]
            today = datetime.date.today()
            today_key = today.isoformat()
            # Version first, data second: data is never older than its ETag.
            version = table_version('queue')

            if patient_id:
                # One patient's visits (consultation history).
                etag = make_etag('q', version, 'p', patient_id)
                where, params = 'patient_id = ?', (patient_id,)
            elif scope == 'today':
                # The live boards: today's entries and anyone still active.
                yesterday_key = (today - datetime.timedelta(days=1)).isoformat()
                etag = make_etag('q', version, 'today', today_key)
                where = (
                    "queued_date = ? OR status IN ('waiting', 'in_consultation') "
                    "OR (queued_date >= ? AND substr(json_extract(data, '$.actionAt'), 1, 10) = ?)"
                )
                params = (today_key, yesterday_key, today_key)
            else:
                etag = make_etag('q', version, 'all')
                where, params = '1', ()

            if not self._not_modified(etag):
                self._send_raw_json(QUEUE.json_array(where, params), extra_headers={'ETag': etag})
            return True

        if path == '/api/schedules':
            transfer_due_appointments_to_queue()
            # Joined with patient names/photos, and photos depend on the date.
            etag = make_etag('s', table_version('schedules'), table_version('patients'),
                             datetime.date.today().isoformat())
            if not self._not_modified(etag):
                self._send_json_with_etag(schedule_api_records(), etag)
            return True

        if path == '/api/laboratory-readings':
            delete_expired_unread_laboratory_readings()
            role = 'host' if is_host_request(self) else 'doctor'
            etag = make_etag('r', table_version('lab_readings'), role)
            if not self._not_modified(etag):
                records = LAB_READINGS.docs("status IS NULL OR status != 'removed'")
                records.sort(key=lambda item: str(item.get('uploadedAt') or ''), reverse=True)
                self._send_json_with_etag({'records': records, 'role': role}, etag)
            return True

        if path == '/api/notifications':
            query = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            try:
                after_sequence = int(query.get('after', ['0'])[0])
            except (TypeError, ValueError):
                after_sequence = 0
            with db.snapshot():
                events = db.notifications_after(after_sequence)
                latest = db.latest_notification_sequence()
            self._send_json({'events': events, 'latestSequence': latest})
            return True

        return False

    # ----------------------------------------------------------------- POST

    def _api_post(self, path):
        if path == '/api/patients':
            self._create_patient()
        elif path == '/api/laboratory-readings':
            self._upload_laboratory_readings()
        elif path == '/api/notifications':
            self._create_notification()
        elif ROUTE_SCHEDULE_LAB_UPLOAD.match(path):
            self._upload_schedule_laboratory(ROUTE_SCHEDULE_LAB_UPLOAD.match(path).group(1))
        elif path == '/api/schedules':
            self._create_schedule()
        elif path == '/api/queue':
            self._create_queue_entry()
        elif ROUTE_QUEUE_LAB_UPLOAD.match(path):
            self._upload_queue_laboratory(ROUTE_QUEUE_LAB_UPLOAD.match(path).group(1))
        else:
            return False
        return True

    def _create_patient(self):
        new_patient = strip_client_only_fields(self._read_json(allow_empty=False))
        new_patient_name = normalize_patient_name(new_patient.get('name'))
        if not new_patient_name:
            raise ApiError(400, 'The patient full name is required.')

        new_id = new_patient.get('id')
        with db.transaction():
            # Reject duplicate IDs.
            duplicate_id = (
                PATIENTS.first('id IS NULL') if new_id is None or new_id == ''
                else PATIENTS.first('id = ?', (str(new_id),))
            )[0] is not None
            if duplicate_id:
                raise ApiError(409, 'Duplicate patient ID', 'duplicate_patient_id')

            # Reject duplicate patient names.
            if PATIENTS.first('name_key = ?', (new_patient_name,))[0] is not None:
                raise ApiError(409, 'A patient with this full name is already registered.',
                               'duplicate_patient_name')

            PATIENTS.insert(new_patient)

        self._send_json({'success': True, 'patient': new_patient})

    def _upload_laboratory_readings(self):
        if not is_host_request(self):
            raise ApiError(403, 'Laboratory reading uploads are allowed only from the host computer.')
        payload = self._read_json(MAX_QUEUE_REQUEST_BYTES * 4)
        patient_id = str(payload.get('patientId', '')).strip()
        files = payload.get('files') or []
        if not patient_id or not isinstance(files, list) or not files:
            raise ApiError(400, 'Patient and laboratory files are required.')

        delete_expired_unread_laboratory_readings()

        with db.transaction():
            _, patient = find_patient(patient_id)
            if patient is None:
                raise ApiError(404, 'Patient not found.')

            today_key = datetime.date.today().isoformat()
            already_has_today = any(
                record.get('patientId') == patient_id
                and record.get('status') != 'removed'
                and str(record.get('uploadedAt', ''))[:10] == today_key
                for record in LAB_READINGS.docs('patient_id = ?', (patient_id,))
            )
            if already_has_today:
                raise ApiError(409, 'This patient already has a pending or reviewed laboratory result '
                                    'for today. Remove it before uploading another.')

            saved_records = []
            for file_item in files:
                if not isinstance(file_item, dict):
                    raise ApiError(400, 'The laboratory PDF data is incomplete.')
                try:
                    saved = save_named_laboratory_pdf(
                        patient_id, patient.get('name', 'Patient'), file_item.get('dataUrl', ''),
                        'Laboratory Reading', datetime.date.today().isoformat(),
                        file_item.get('originalFilename', '')
                    )
                except ValueError as error:
                    raise ApiError(400, str(error))
                saved_records.append({
                    'readingId': 'READ-' + datetime.datetime.now().strftime('%Y%m%d') + '-' + uuid.uuid4().hex[:6].upper(),
                    'patientId': patient_id, 'patientName': patient.get('name', ''),
                    'displayName': saved['displayName'], 'fileUrl': saved['url'],
                    'originalFilename': saved.get('originalFilename', ''), 'uploadedAt': saved['uploadedAt'],
                    'status': 'pending', 'doctorFindings': '', 'reviewedAt': None, 'removedAt': None
                })

            for record in saved_records:
                LAB_READINGS.insert(record)

        self._send_json({'success': True, 'records': saved_records}, 201)

    def _create_notification(self):
        request_data = self._read_json()
        if request_data.get('type') != 'assistant_call':
            raise ApiError(400, 'Unsupported notification type.')
        notification = append_notification(
            'assistant_call',
            request_data.get('message') or 'Doctor Needs Assistance',
            {'source': request_data.get('source') or 'dashboard'}
        )
        self._send_json({'success': True, 'event': notification}, 201)

    def _upload_schedule_laboratory(self, appointment_id):
        request_data = self._read_json(MAX_QUEUE_REQUEST_BYTES)
        laboratory_pdf_data = request_data.get('labResultPdf', '')
        if not laboratory_pdf_data:
            raise ApiError(400, 'A laboratory PDF is required.')

        with db.transaction():
            appointment_pk, appointment = SCHEDULES.first('id = ?', (appointment_id,))
            if appointment is None:
                raise ApiError(404, 'Appointment not found.')

            patient_id = str(appointment.get('patientId', '')).strip()
            patient_pk, patient = find_patient(patient_id)
            if patient is None:
                raise ApiError(404, 'Patient not found.')

            try:
                laboratory_result = save_named_laboratory_pdf(
                    patient_id,
                    patient.get('name', appointment.get('patientName', 'Patient')),
                    laboratory_pdf_data,
                    'Laboratory',
                    appointment.get('appointmentDate', ''),
                    '',
                    appointment_id
                )
            except ValueError as error:
                raise ApiError(400, str(error))

            patient.setdefault('laboratoryResults', []).append(laboratory_result)
            PATIENTS.update(patient_pk, patient)

            appointment.setdefault('laboratoryResults', []).append({
                'id': laboratory_result['id'],
                'title': laboratory_result['title'],
                'url': laboratory_result['url']
            })
            appointment['updatedAt'] = datetime.datetime.now().isoformat()
            SCHEDULES.update(appointment_pk, appointment)

            linked_pk, linked = find_linked_queue_entry(appointment, appointment_id)
            if linked and linked.get('status') not in ('completed', 'done'):
                linked['laboratoryResults'] = [dict(item) for item in appointment.get('laboratoryResults', [])]
                QUEUE.update(linked_pk, linked)

        self._send_json({
            'success': True,
            'appointment': appointment,
            'patient': patient,
            'laboratoryResult': laboratory_result
        }, 201)

    def _create_schedule(self):
        appointment = self._read_json(MAX_QUEUE_REQUEST_BYTES)
        patient_id = str(appointment.get('patientId', '')).strip()
        appointment_date = str(appointment.get('appointmentDate', '')).strip()
        chief_complaint = str(appointment.get('chiefComplaint', '')).strip()
        try:
            parsed_date = datetime.date.fromisoformat(appointment_date)
        except ValueError:
            raise ApiError(400, 'Appointment date must use YYYY-MM-DD.')
        if parsed_date < datetime.date.today():
            raise ApiError(400, 'Past appointment dates are not allowed.')
        if not patient_id or not chief_complaint:
            raise ApiError(400, 'Patient and chief complaint are required.')
        blood_pressure = str(appointment.get('bloodPressure', '')).strip()
        if blood_pressure and not re.fullmatch(r'\d{2,3}\s*/\s*\d{2,3}', blood_pressure):
            raise ApiError(400, 'Blood Pressure must be in the format 120/80.')

        laboratory_pdf_data = appointment.pop('labResultPdf', '')
        laboratory_pdf_data_list = appointment.pop('labResultPdfs', [])
        if laboratory_pdf_data and not laboratory_pdf_data_list:
            laboratory_pdf_data_list = [laboratory_pdf_data]
        if not isinstance(laboratory_pdf_data_list, list):
            laboratory_pdf_data_list = []

        with db.transaction():
            patient_pk, patient = find_patient(patient_id)
            if patient is None:
                raise ApiError(404, 'Patient not found.')

            duplicate = any(
                item.get('appointmentDate') == appointment_date
                and str(item.get('status', 'scheduled')).strip().lower() != 'cancelled'
                for item in SCHEDULES.docs('patient_id = ?', (patient_id,))
            )
            if duplicate:
                raise ApiError(409, 'This patient already has an appointment on that date.', 'duplicate_same_date')

            appointment_id = 'ACSC-' + uuid.uuid4().hex[:10].upper()
            laboratory_results_saved = []
            for laboratory_pdf_item in laboratory_pdf_data_list:
                if not laboratory_pdf_item:
                    continue
                try:
                    saved = save_named_laboratory_pdf(
                        patient_id, patient.get('name', appointment.get('patientName', 'Patient')),
                        laboratory_pdf_item, 'Laboratory', appointment_date,
                        appointment.get('originalFilename', ''), appointment_id
                    )
                except ValueError as error:
                    raise ApiError(400, str(error))
                patient.setdefault('laboratoryResults', []).append(saved)
                laboratory_results_saved.append(saved)
            if laboratory_results_saved:
                PATIENTS.update(patient_pk, patient)

            appointment.update({
                'id': appointment_id,
                'patientName': patient.get('name', appointment.get('patientName', '')),
                'appointmentDate': appointment_date,
                'chiefComplaint': chief_complaint,
                'status': 'scheduled',
                'createdAt': datetime.datetime.now().isoformat(),
                'laboratoryResults': [
                    {'id': saved['id'], 'title': saved['title'], 'url': saved['url']}
                    for saved in laboratory_results_saved
                ]
            })
            SCHEDULES.insert(appointment)

        self._send_json({
            'success': True,
            'appointment': appointment,
            'patient': patient,
            'laboratoryResult': laboratory_results_saved[0] if laboratory_results_saved else None
        }, 201)

    def _create_queue_entry(self):
        entry = self._read_json(
            MAX_QUEUE_REQUEST_BYTES,
            'The request is too large. Laboratory PDFs must not exceed 15 MB.',
            allow_empty=False
        )
        patient_id = entry.get('patientId')
        patient_name = entry.get('patientName')
        if not patient_id or not patient_name:
            raise ApiError(400, 'Patient information is missing.')

        laboratory_pdf_data = entry.pop('labResultPdf', '')
        laboratory_pdf_data_list = entry.pop('labResultPdfs', [])
        if laboratory_pdf_data and not laboratory_pdf_data_list:
            laboratory_pdf_data_list = [laboratory_pdf_data]
        if not isinstance(laboratory_pdf_data_list, list):
            laboratory_pdf_data_list = []

        new_entry_id = str(uuid.uuid4())

        with db.transaction():
            expire_stale_queue_entries()
            patient_pk, patient = find_patient(patient_id)
            if patient is None:
                raise ApiError(404, 'Patient not found.')

            laboratory_results_saved = []
            for laboratory_pdf_item in laboratory_pdf_data_list:
                if not laboratory_pdf_item:
                    continue
                try:
                    saved = save_laboratory_pdf(patient_id, patient.get('name', patient_name),
                                                laboratory_pdf_item, new_entry_id)
                except ValueError as error:
                    raise ApiError(400, str(error))
                except OSError:
                    raise ApiError(500, 'The laboratory PDF could not be saved.')
                patient.setdefault('laboratoryResults', []).append(saved)
                laboratory_results_saved.append(saved)
            if laboratory_results_saved:
                PATIENTS.update(patient_pk, patient)

            existing_sort_orders = [
                item.get('sortOrder', 0)
                for item in QUEUE.docs("status = 'waiting'")
            ]
            existing_sort_orders = [
                value for value in existing_sort_orders
                if isinstance(value, (int, float)) and not isinstance(value, bool)
            ]
            next_sort_order = max(existing_sort_orders) + 1 if existing_sort_orders else 0

            entry['id'] = new_entry_id
            entry['queuedAt'] = datetime.datetime.now().isoformat()
            entry['status'] = 'waiting'
            entry['actionAt'] = None
            entry['sortOrder'] = next_sort_order
            entry['laboratoryResults'] = [
                {
                    'id': item['id'],
                    'title': item['title'],
                    'fileName': item.get('fileName', ''),
                    'url': item['url'],
                    'uploadedAt': item.get('uploadedAt'),
                    'originalFilename': item.get('originalFilename', '')
                }
                for item in laboratory_results_saved
            ]
            QUEUE.insert(entry)

        self._send_json({
            'success': True,
            'entry': entry,
            'patient': patient,
            'laboratoryResult': laboratory_results_saved[0] if laboratory_results_saved else None
        })

    def _upload_queue_laboratory(self, target_entry_id):
        upload_data = self._read_json(
            MAX_QUEUE_REQUEST_BYTES,
            'The request is too large. Laboratory PDFs must not exceed 15 MB.',
            allow_empty=False
        )
        pdf_data_url = upload_data.get('labResultPdf', '')
        if not pdf_data_url:
            raise ApiError(400, 'No laboratory file was provided.')

        with db.transaction():
            expire_stale_queue_entries()
            entry_pk, target_entry = QUEUE.first('id = ?', (target_entry_id,))
            if target_entry is None:
                raise ApiError(404, 'Queue entry not found.')
            if target_entry.get('status') != 'waiting':
                raise ApiError(409, 'Laboratory files can only be added while the patient is '
                                    'still active in the queue.')

            patient_pk, target_patient = find_patient(target_entry.get('patientId'))
            if target_patient is None:
                raise ApiError(404, 'Patient not found.')

            try:
                new_laboratory_result = save_laboratory_pdf(
                    target_patient.get('id'), target_patient.get('name', ''), pdf_data_url, target_entry_id
                )
            except ValueError as error:
                raise ApiError(400, str(error))
            except OSError:
                raise ApiError(500, 'The laboratory PDF could not be saved.')

            target_patient.setdefault('laboratoryResults', []).append(new_laboratory_result)
            PATIENTS.update(patient_pk, target_patient)

            link = {
                'id': new_laboratory_result['id'],
                'title': new_laboratory_result['title'],
                'url': new_laboratory_result['url']
            }
            target_entry.setdefault('laboratoryResults', []).append(dict(link))
            QUEUE.update(entry_pk, target_entry)

            # A laboratory file added from today's queue must also appear in
            # Edit Schedule Details for the linked appointment.
            appointment_id = str(target_entry.get('appointmentId') or '').strip()
            if appointment_id:
                appointment_pk, linked_appointment = SCHEDULES.first('id = ?', (appointment_id,))
                if (
                    linked_appointment
                    and linked_appointment.get('appointmentDate') == datetime.date.today().isoformat()
                ):
                    linked_appointment.setdefault('laboratoryResults', []).append(dict(link))
                    linked_appointment['updatedAt'] = datetime.datetime.now().isoformat()
                    SCHEDULES.update(appointment_pk, linked_appointment)

        self._send_json({
            'success': True,
            'entry': target_entry,
            'patient': target_patient,
            'laboratoryResult': new_laboratory_result
        })

    # ---------------------------------------------------------------- PATCH

    def _api_patch(self, path):
        match = ROUTE_LAB_READING.match(path)
        if match:
            self._review_laboratory_reading(match.group(1))
            return True
        match = ROUTE_SCHEDULE.match(path)
        if match:
            self._update_schedule(match.group(1))
            return True
        match = ROUTE_QUEUE_ENTRY.match(path)
        if match:
            self._update_queue_entry(match.group(1))
            return True
        return False

    def _review_laboratory_reading(self, reading_id):
        if is_host_request(self):
            raise ApiError(403, 'Doctor findings can only be entered from a LAN workstation.')
        updates = self._read_json()
        with db.transaction():
            pk, record = LAB_READINGS.first('reading_id = ?', (reading_id,))
            if record is None:
                raise ApiError(404, 'Laboratory reading not found.')
            findings = str(updates.get('doctorFindings', '')).strip()
            record['doctorFindings'] = findings
            record['status'] = 'reviewed' if findings else 'pending'
            record['reviewedAt'] = datetime.datetime.now().isoformat() if findings else None
            LAB_READINGS.update(pk, record)
        self._send_json({'success': True, 'record': record})

    def _update_schedule(self, appointment_id):
        updates = self._read_json()

        with db.transaction():
            expire_stale_queue_entries()
            appointment_pk, appointment = SCHEDULES.first('id = ?', (appointment_id,))
            if appointment is None:
                raise ApiError(404, 'Appointment not found.')
            linked_pk, linked = find_linked_queue_entry(appointment, appointment_id)

            requested_status = str(updates.get('status', '')).strip().lower()
            if requested_status == 'cancelled':
                try:
                    appointment_day = datetime.date.fromisoformat(str(appointment.get('appointmentDate', '')))
                except ValueError:
                    appointment_day = datetime.date.min
                if appointment_day < datetime.date.today():
                    raise ApiError(409, 'Past appointments are read-only and cannot be cancelled.')
                if appointment.get('status') == 'completed':
                    raise ApiError(409, 'Completed consultations require a separate correction process.')
                if linked and linked.get('status') in ('completed', 'done'):
                    raise ApiError(409, 'Completed consultations require a separate correction process.')
                # The queue uses 'in_consultation' (the old check looked for
                # 'in-progress', which never exists, so the appointment was
                # cancelled while the doctor was still seeing the patient).
                if linked and linked.get('status') == 'in_consultation':
                    raise ApiError(409, 'This patient is in consultation right now. Finish or cancel '
                                        'the consultation before cancelling the appointment.')
                appointment['status'] = 'cancelled'
                appointment['cancelledAt'] = datetime.datetime.now().isoformat()
                appointment['updatedAt'] = appointment['cancelledAt']
                if linked and linked.get('status') == 'waiting':
                    linked['status'] = 'cancelled'
                    linked['cancelledAt'] = appointment['cancelledAt']
                    QUEUE.update(linked_pk, linked)
                SCHEDULES.update(appointment_pk, appointment)
                response = {'success': True, 'appointment': appointment}
            else:
                chief_complaint = str(updates.get('chiefComplaint', appointment.get('chiefComplaint', ''))).strip()
                appointment_date = str(updates.get('appointmentDate', appointment.get('appointmentDate', ''))).strip()
                if not chief_complaint:
                    raise ApiError(400, 'Chief Complaint is required.')
                try:
                    parsed_date = datetime.date.fromisoformat(appointment_date)
                except ValueError:
                    raise ApiError(400, 'Appointment date must use YYYY-MM-DD.')
                if parsed_date < datetime.date.today():
                    raise ApiError(400, 'Past appointment dates are not allowed.')

                patient_key = db._text_or_none(appointment.get('patientId'))
                duplicate = any(
                    str(item.get('id')) != appointment_id
                    and item.get('appointmentDate') == appointment_date
                    and str(item.get('status', 'scheduled')).strip().lower() != 'cancelled'
                    for item in (SCHEDULES.docs('patient_id = ?', (patient_key,)) if patient_key else [])
                )
                if duplicate:
                    raise ApiError(409, 'This patient already has an appointment on that date.', 'duplicate_same_date')

                blood_pressure = str(updates.get('bloodPressure', '')).strip()
                if blood_pressure and not re.fullmatch(r'\d{2,3}\s*/\s*\d{2,3}', blood_pressure):
                    raise ApiError(400, 'Blood Pressure must be in the format 120/80.')

                if linked and linked.get('status') in ('completed', 'done'):
                    raise ApiError(409, 'Completed consultations require a separate correction process.')

                appointment.update({
                    'appointmentDate': appointment_date,
                    'chiefComplaint': chief_complaint,
                    'weight': str(updates.get('weight', '')).strip(),
                    'bloodPressure': blood_pressure,
                    'pulseRate': str(updates.get('pulseRate', '')).strip(),
                    'temperature': str(updates.get('temperature', '')).strip(),
                    'updatedAt': datetime.datetime.now().isoformat()
                })
                appointment['vitals'] = {
                    key: appointment[key] for key in ('weight', 'bloodPressure', 'pulseRate', 'temperature')
                }
                if linked and appointment.get('status') == 'queued':
                    for key in ('chiefComplaint', 'weight', 'bloodPressure', 'pulseRate', 'temperature'):
                        linked[key] = appointment[key]
                    linked['vitals'] = dict(appointment['vitals'])
                    linked['laboratoryResults'] = [dict(item) for item in (appointment.get('laboratoryResults') or [])]
                    linked['updatedAt'] = appointment['updatedAt']
                    QUEUE.update(linked_pk, linked)
                SCHEDULES.update(appointment_pk, appointment)

                _, patient = find_patient(str(appointment.get('patientId', '')))
                response = {'success': True, 'appointment': schedule_api_record(appointment, patient)}

        self._send_json(response)

    def _update_queue_entry(self, entry_id):
        updates = self._read_json(allow_empty=False)
        finish_notification = None

        with db.transaction():
            expire_stale_queue_entries()
            action = updates.get('action')

            if action == 'reorder':
                direction = updates.get('direction')
                if direction not in ('up', 'down'):
                    raise ApiError(400, 'Invalid reorder direction.')

                waiting = sorted(QUEUE.rows("status = 'waiting'"), key=lambda row: _queue_sort_key(row[1]))
                original_orders = {pk: entry.get('sortOrder') for pk, entry in waiting}

                # Normalize the active waiting order before swapping. This
                # repairs entries with missing or duplicate sortOrder values.
                for position, (_, waiting_entry) in enumerate(waiting):
                    waiting_entry['sortOrder'] = position

                index = next(
                    (position for position, (_, entry) in enumerate(waiting) if entry.get('id') == entry_id),
                    None
                )
                if index is None:
                    raise ApiError(404, 'Entry not found in the waiting list.')

                swap_index = index - 1 if direction == 'up' else index + 1
                if 0 <= swap_index < len(waiting):
                    first, second = waiting[index][1], waiting[swap_index][1]
                    first['sortOrder'], second['sortOrder'] = second['sortOrder'], first['sortOrder']
                    for pk, entry in waiting:
                        if entry.get('sortOrder') != original_orders[pk]:
                            QUEUE.update(pk, entry)
                response = {'success': True}

            elif action == 'updateDetails':
                entry_pk, target_entry = QUEUE.first('id = ?', (entry_id,))
                if target_entry is None:
                    raise ApiError(404, 'Queue entry not found.')
                if target_entry.get('status') != 'waiting':
                    raise ApiError(409, 'Only an active (waiting) queue entry can be edited.')

                new_chief_complaint = str(updates.get('chiefComplaint', '')).strip()
                if not new_chief_complaint:
                    raise ApiError(400, 'Chief Complaint is required.')

                incoming_vitals = updates.get('vitals') or {}

                def clean_vital_value(value):
                    return str(value or '').strip()

                target_entry['chiefComplaint'] = new_chief_complaint
                target_entry['vitals'] = {
                    'weight': clean_vital_value(incoming_vitals.get('weight')),
                    'bloodPressure': clean_vital_value(incoming_vitals.get('bloodPressure')),
                    'pulseRate': clean_vital_value(incoming_vitals.get('pulseRate')),
                    'temperature': clean_vital_value(incoming_vitals.get('temperature'))
                }
                QUEUE.update(entry_pk, target_entry)

                # Keep today's linked schedule record synchronized with edits
                # made from queue.html or the Dashboard queue panel.
                appointment_id = str(target_entry.get('appointmentId') or '').strip()
                if appointment_id:
                    appointment_pk, linked_appointment = SCHEDULES.first('id = ?', (appointment_id,))
                    if (
                        linked_appointment
                        and linked_appointment.get('appointmentDate') == datetime.date.today().isoformat()
                    ):
                        linked_appointment['chiefComplaint'] = new_chief_complaint
                        linked_appointment['vitals'] = dict(target_entry['vitals'])
                        for vital_key, vital_value in target_entry['vitals'].items():
                            linked_appointment[vital_key] = vital_value
                        linked_appointment['updatedAt'] = datetime.datetime.now().isoformat()
                        SCHEDULES.update(appointment_pk, linked_appointment)

                response = {'success': True, 'entry': target_entry}

            else:
                requested_status = updates.get('status')
                if requested_status not in ('waiting', 'in_consultation', 'completed', 'noshow'):
                    raise ApiError(400, 'Invalid queue status.')

                selected_pk, selected_entry = QUEUE.first('id = ?', (entry_id,))
                if selected_entry is None:
                    raise ApiError(404, 'Queue entry not found.')

                previous_status = selected_entry.get('status')

                if requested_status == 'in_consultation':
                    active_entries = sorted(
                        QUEUE.docs("status IN ('waiting', 'in_consultation')"), key=_queue_sort_key
                    )
                    active_consultation = next(
                        (entry for entry in active_entries if entry.get('status') == 'in_consultation'), None
                    )
                    if active_consultation and active_consultation.get('id') != entry_id:
                        raise ApiError(409, 'Another patient is already in consultation.')
                    if not active_entries or active_entries[0].get('id') != entry_id:
                        raise ApiError(409, 'Only the first patient in the queue can start consultation.')
                    if previous_status not in ('waiting', 'in_consultation'):
                        raise ApiError(409, 'This patient is no longer active in the queue.')

                if requested_status == 'waiting' and previous_status != 'in_consultation':
                    raise ApiError(409, 'Only an active consultation can be cancelled.')

                if requested_status == 'completed' and previous_status != 'in_consultation':
                    raise ApiError(409, 'The patient must be in consultation before completion.')

                # No Show is only for a patient still waiting. A completed
                # visit must never become No Show: that would delete the lab
                # PDFs of a real consultation. Re-sending No Show is harmless.
                if requested_status == 'noshow' and previous_status not in ('waiting', 'noshow'):
                    raise ApiError(409, 'Only a waiting patient can be marked as No Show.')

                if requested_status == 'completed':
                    selected_entry['symptoms'] = str(updates.get('symptoms', selected_entry.get('chiefComplaint', ''))).strip()
                    selected_entry['historyPresentIllness'] = str(updates.get('historyPresentIllness', '')).strip()
                    selected_entry['diagnosis'] = str(updates.get('diagnosis', '')).strip()
                    prescription = updates.get('prescription', [])
                    selected_entry['prescription'] = prescription if isinstance(prescription, list) else []
                    selected_entry['additionalNotes'] = str(updates.get('additionalNotes', '')).strip()
                    selected_entry['followUpDate'] = str(updates.get('followUpDate', '')).strip()
                    selected_entry['followUpTime'] = str(updates.get('followUpTime', '')).strip()

                selected_entry['status'] = requested_status
                selected_entry['actionAt'] = datetime.datetime.now().isoformat()

                # No Show laboratory cleanup: a lab uploaded while the patient
                # was waiting was never part of a real consultation if the
                # visit ends in No Show — delete the file and the record.
                if requested_status == 'noshow' and previous_status != 'noshow':
                    pending_lab_ids = [
                        item.get('id')
                        for item in (selected_entry.get('laboratoryResults') or [])
                        if item.get('id')
                    ]
                    legacy_pending_lab = selected_entry.get('laboratoryResult')
                    if isinstance(legacy_pending_lab, dict) and legacy_pending_lab.get('id'):
                        pending_lab_ids.append(legacy_pending_lab['id'])

                    if pending_lab_ids:
                        no_show_patient_id = selected_entry.get('patientId')
                        patient_pk, no_show_patient = find_patient(no_show_patient_id)
                        if no_show_patient:
                            remaining_results = []
                            for result in no_show_patient.get('laboratoryResults', []):
                                if result.get('id') in pending_lab_ids:
                                    delete_laboratory_file(no_show_patient_id, result.get('fileName', ''))
                                else:
                                    remaining_results.append(result)
                            no_show_patient['laboratoryResults'] = remaining_results
                            PATIENTS.update(patient_pk, no_show_patient)

                    selected_entry['laboratoryResults'] = []
                    selected_entry.pop('laboratoryResult', None)

                QUEUE.update(selected_pk, selected_entry)

                # Last Check-Up date: ONLY when a consultation is successfully
                # completed (not No Show, removal, cancellation or queuing).
                if requested_status == 'completed' and previous_status != 'completed':
                    checked_up_patient_id = selected_entry.get('patientId')
                    if checked_up_patient_id:
                        patient_pk, patient = find_patient(checked_up_patient_id)
                        if patient:
                            patient['lastCheckupDate'] = datetime.date.today().isoformat()
                            PATIENTS.update(patient_pk, patient)

                    patient_name = selected_entry.get('patientName', 'Patient')
                    finish_notification = append_notification(
                        'consultation_finished',
                        'Consultation finished for ' + str(patient_name) + '.',
                        {
                            'entryId': entry_id,
                            'patientId': selected_entry.get('patientId'),
                            'patientName': patient_name
                        }
                    )

                response = {'success': True, 'entry': selected_entry, 'notification': finish_notification}

        self._send_json(response)

    # --------------------------------------------------------------- DELETE

    def _api_delete(self, path):
        match = ROUTE_CONSULTATION_HISTORY.match(path)
        if match:
            self._delete_consultation_history(match.group(1))
            return True
        match = ROUTE_LAB_READING.match(path)
        if match:
            self._delete_laboratory_reading(match.group(1))
            return True
        match = ROUTE_SCHEDULE_LAB.match(path)
        if match:
            self._delete_schedule_laboratory(match.group(1), match.group(2))
            return True
        match = ROUTE_PATIENT_LAB.match(path)
        if match:
            self._delete_patient_laboratory(match.group(1), match.group(2))
            return True
        match = ROUTE_PATIENT.match(path)
        if match:
            self._delete_patient(match.group(1))
            return True
        # DELETE /api/queue used to erase the ENTIRE queue, including every
        # completed consultation (diagnoses, prescriptions). No page uses it
        # and it needed no login, so it has been removed on purpose.
        if path == '/api/queue':
            raise ApiError(405, 'Clearing the whole queue is not allowed. It would delete all '
                                'consultation history.')
        return False

    def _delete_consultation_history(self, history_entry_id):
        with db.transaction():
            pk, history_entry = QUEUE.first('id = ?', (history_entry_id,))
            if history_entry is None:
                raise ApiError(404, 'Consultation history not found.')
            if history_entry.get('status') != 'completed':
                raise ApiError(409, 'Only completed consultations can be removed from medical history.')
            history_entry['historyDeleted'] = True
            history_entry['historyDeletedAt'] = datetime.datetime.now().isoformat()
            QUEUE.update(pk, history_entry)
        self._send_json({'success': True, 'entryId': history_entry_id})

    def _delete_laboratory_reading(self, reading_id):
        if not is_host_request(self):
            raise ApiError(403, 'Removal is available only from the host computer.')
        with db.transaction():
            _, record = LAB_READINGS.first('reading_id = ?', (reading_id,))
            if record is None:
                raise ApiError(404, 'Laboratory reading not found.')
            # Hard delete: the record and the PDF, so the next upload for the
            # same patient/day is not renamed with a " (2)" suffix.
            delete_laboratory_reading_file(record.get('patientId', ''), record.get('displayName', ''))
            LAB_READINGS.delete_where('reading_id = ?', (reading_id,))
        self._send_json({'success': True, 'record': record})

    def _delete_schedule_laboratory(self, appointment_id, laboratory_result_id):
        with db.transaction():
            appointment_pk, appointment = SCHEDULES.first('id = ?', (appointment_id,))
            if appointment is None:
                raise ApiError(404, 'Appointment not found.')

            laboratory_results = appointment.get('laboratoryResults') or []
            if not any(result.get('id') == laboratory_result_id for result in laboratory_results):
                raise ApiError(404, 'Laboratory result not found.')

            patient_id = str(appointment.get('patientId', ''))
            patient_pk, patient = find_patient(patient_id)
            patient_laboratory = next(
                (result for result in (patient or {}).get('laboratoryResults', [])
                 if result.get('id') == laboratory_result_id),
                None
            )
            if patient_laboratory:
                delete_laboratory_file(patient_id, patient_laboratory.get('fileName', ''))
                patient['laboratoryResults'] = [
                    result for result in patient.get('laboratoryResults', [])
                    if result.get('id') != laboratory_result_id
                ]
                PATIENTS.update(patient_pk, patient)

            appointment['laboratoryResults'] = [
                result for result in laboratory_results if result.get('id') != laboratory_result_id
            ]
            appointment['updatedAt'] = datetime.datetime.now().isoformat()
            SCHEDULES.update(appointment_pk, appointment)

            linked_pk, linked = find_linked_queue_entry(appointment, appointment_id)
            if linked and linked.get('status') not in ('completed', 'done'):
                linked['laboratoryResults'] = [dict(item) for item in appointment.get('laboratoryResults', [])]
                QUEUE.update(linked_pk, linked)

        self._send_json({'success': True, 'appointment': appointment})

    def _delete_patient_laboratory(self, patient_id, laboratory_result_id):
        with db.transaction():
            patient_pk, patient = find_patient(patient_id)
            if patient is None:
                raise ApiError(404, 'Patient not found.')

            laboratory_results = patient.get('laboratoryResults', [])
            laboratory_result = next(
                (result for result in laboratory_results if result.get('id') == laboratory_result_id), None
            )
            if laboratory_result is None:
                raise ApiError(404, 'Laboratory result not found.')

            delete_laboratory_file(patient_id, laboratory_result.get('fileName', ''))
            patient['laboratoryResults'] = [
                result for result in laboratory_results if result.get('id') != laboratory_result_id
            ]
            PATIENTS.update(patient_pk, patient)

            # Remove the link from every queue entry and appointment that
            # mentions this lab (the LIKE pre-filter keeps this fast).
            mentions = ("data LIKE '%' || ? || '%'", (laboratory_result_id,))
            now_iso = datetime.datetime.now().isoformat()

            for table, touch in ((QUEUE, False), (SCHEDULES, True)):
                for pk, record in table.rows(*mentions):
                    changed = False
                    legacy = record.get('laboratoryResult')
                    if isinstance(legacy, dict) and legacy.get('id') == laboratory_result_id:
                        record.pop('laboratoryResult', None)
                        changed = True
                    links = record.get('laboratoryResults')
                    if isinstance(links, list):
                        filtered = [item for item in links if item.get('id') != laboratory_result_id]
                        if len(filtered) != len(links):
                            record['laboratoryResults'] = filtered
                            changed = True
                    if changed:
                        if touch:
                            record['updatedAt'] = now_iso
                        table.update(pk, record)

            patient_lab_directory = os.path.realpath(
                os.path.join(LAB_RESULTS_DIR, sanitize_filename_part(patient_id))
            )

            def remove_folder_if_empty():
                try:
                    if os.path.isdir(patient_lab_directory) and not os.listdir(patient_lab_directory):
                        os.rmdir(patient_lab_directory)
                except OSError:
                    pass

            db.after_commit(remove_folder_if_empty)

        self._send_json({
            'success': True,
            'patient': patient,
            'deletedLaboratoryResultId': laboratory_result_id
        })

    def _delete_patient(self, patient_id):
        with db.transaction():
            PATIENTS.delete_where('id = ?', (patient_id,))
            QUEUE.delete_where('patient_id = ?', (patient_id,))
            removed_schedule_count = SCHEDULES.delete_where('patient_id = ?', (patient_id,))
            removed_reading_count = LAB_READINGS.delete_where('patient_id = ?', (patient_id,))
            db.remove_tree_after_commit(os.path.join(LAB_RESULTS_DIR, sanitize_filename_part(patient_id)))
            db.remove_tree_after_commit(os.path.join(LAB_READING_DIR, sanitize_filename_part(patient_id)))

        self._send_json({
            'success': True,
            'removedLaboratoryReadings': removed_reading_count,
            'removedSchedules': removed_schedule_count
        })

    # ------------------------------------------------------------------ PUT

    def _api_put(self, path):
        match = ROUTE_PATIENT.match(path)
        if not match:
            return False
        patient_id = match.group(1)

        updated_data = strip_client_only_fields(self._read_json(allow_empty=False))
        updated_name = normalize_patient_name(updated_data.get('name'))
        if not updated_name:
            raise ApiError(400, 'The patient full name is required.')

        with db.transaction():
            duplicate_name_exists = PATIENTS.first(
                'name_key = ? AND (id IS NULL OR id != ?)', (updated_name, patient_id)
            )[0] is not None
            if duplicate_name_exists:
                raise ApiError(409, 'Another patient already uses this full name.', 'duplicate_patient_name')

            patient_pk, existing_patient = find_patient(patient_id)
            if existing_patient is None:
                raise ApiError(404, 'Patient not found.')

            merged_patient = dict(existing_patient)
            merged_patient.update(updated_data)
            # The ID from the URL remains authoritative.
            merged_patient['id'] = patient_id
            PATIENTS.update(patient_pk, merged_patient)

            # Propagate name and photo changes into all existing queue entries.
            for pk, entry in QUEUE.rows('patient_id = ?', (patient_id,)):
                entry['patientName'] = merged_patient.get('name', entry.get('patientName'))
                entry['patientPhoto'] = merged_patient.get('photo', entry.get('patientPhoto'))
                QUEUE.update(pk, entry)

        self._send_json({'success': True, 'patient': merged_patient})
        return True


class ClinicServer(socketserver.ThreadingTCPServer):
    daemon_threads = True
    # On Windows SO_REUSEADDR lets a SECOND copy of the server bind the same
    # port and silently split requests between the two — never allow that.
    allow_reuse_address = os.name != 'nt'


def main():
    db.init(DB_PATH)
    import_legacy_json_files()
    backup_database()
    migrate_laboratory_visit_ids()
    ensure_lab_results_dir()
    os.makedirs(LAB_READING_DIR, exist_ok=True)
    archive_old_patients()
    transfer_due_appointments_to_queue()
    delete_expired_unread_laboratory_readings()

    threading.Thread(target=maintenance_worker, daemon=True, name='maintenance').start()

    handler = functools.partial(Handler, directory=BASE_DIR)
    try:
        httpd = ClinicServer(("0.0.0.0", PORT), handler)
    except OSError as error:
        print(f'Could not start on port {PORT}: {error}')
        print('Is another copy of the Accucheck server already running?')
        sys.exit(1)

    with httpd:
        print(f"Accucheck server running — open http://localhost:{PORT} in your browser")
        print("Other devices on the same LAN can reach it via this computer's local IP address.")
        print('Database:', DB_PATH)
        httpd.serve_forever()


if __name__ == '__main__':
    main()
