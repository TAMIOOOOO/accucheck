
# Accucheck Clinic Server

Accucheck is a web-based clinic management system that runs on a local network (LAN). It allows multiple computers, tablets, and phones connected to the same Wi-Fi network to access the clinic system through a browser.

## 1. System Overview

The system provides the following features:

- Patient registration and records
- Daily patient queue
- Appointment scheduling
- Laboratory results and readings
- Consultation history
- Doctor Needs Assistance notification bell

One computer acts as the **host**, running the Python server and SQLite database. Other devices connect to it through their browsers.

> **Moving Accucheck to another computer?** Follow [Section 14: Setting Up on a New Computer](#14-setting-up-on-a-new-computer).

## 2. Starting and Stopping the Server

### Starting the Server

There are two ways to start the server.

**Option 1: Using the command line**

Open the project folder and run:

```bash
python server.py
```

**Option 2: Using the launcher**

Double-click:

```text
start-accucheck.cmd
```

The launcher automatically restarts the server if it crashes.

When the server starts successfully, you should see:

```text
Accucheck server running
Open http://localhost:8001
```

### Stopping the Server

- Press `Ctrl + C` in the terminal.
- Alternatively, close the server window.

Keep the server running while the clinic is using the system. Closing it disconnects other devices.

Only one server instance can use port `8001` at a time.

## 3. Accessing the System on Other Devices

The host computer and other devices must be connected to the same Wi-Fi network.

### Step 1: Find the Host Computer's IP Address

Open Command Prompt and run:

```cmd
ipconfig
```

Look for the IPv4 Address under the Wi-Fi adapter.

Example:

```text
192.168.1.38
```

### Step 2: Open the System on Another Device

Enter the following address in the browser:

```text
http://192.168.1.38:8001
```

Replace the example IP address with the host computer's actual address.

### Troubleshooting Connection Issues

If other devices cannot connect:

1. Check whether the server is running.
2. Verify the host computer's current IP address.
3. Make sure both devices are connected to the same Wi-Fi network.
4. Allow Python through Windows Firewall for private networks.

The router may assign a different IP address to the host computer. To prevent this, configure a DHCP reservation in the router settings.

## 4. Database and File Storage

Accucheck uses SQLite to store clinic records.

### Important Files and Folders

| Location | Description |
|---|---|
| `data/clinic.db` | Main database containing clinic records |
| `data/clinic.db-wal` | Database transaction log |
| `data/clinic.db-shm` | Database shared-memory file |
| `data/backups/` | Automatic database backups |
| `assets/laboratory_results/` | Laboratory Result PDFs |
| `assets/laboratory_readings/` | Laboratory Reading PDFs |
| `data/legacy-json-*/` | Old JSON backups |
| `data-pre-sqlite-snapshot/` | Database migration snapshot |

**Important:** Never manually delete `clinic.db-wal` or `clinic.db-shm` while the server is running.

### Automatic Backups

The system automatically:

- Creates a backup when the server starts.
- Creates another backup once per day.
- Keeps the latest 14 daily backups (about two weeks), so a mistake noticed days later can still be undone. Older backups are deleted automatically. The number is set by `BACKUPS_TO_KEEP` in `server.py`. Each backup is a full copy of the database, so total backup space is about 14 times the database size.
- Checks whether each backup is valid before keeping it.

Laboratory PDFs are stored separately from the database. Therefore, the `assets/` folder must also be included in backups.

For additional protection, regularly copy the backup files and `assets/` folder to an external drive or another computer.

### Restoring a Database Backup

If the database becomes corrupted:

1. Stop the server.
2. Move the current database files to another folder:
   - `clinic.db`
   - `clinic.db-wal`
   - `clinic.db-shm`
3. Copy the desired backup from `data/backups/`.
4. Rename the copied file to `clinic.db`.
5. Start the server again.

**Note:** Records entered after the selected backup was created will not be included.

### Replacing the Database with Old JSON Data (from Another Computer)

Use this to load the JSON files from an older Accucheck computer (the version before SQLite) into this one.

**How it works:** when the server starts and finds **no database**, it creates a new one and copies the JSON files from `C:\Accucheck\data\` into it. If a database already exists, the JSON files are ignored.

**Warning:** this **replaces** everything currently on this computer. It does not merge. Anything entered only on this computer will no longer appear. The steps below move the current data into a safe folder instead of deleting it, so you can undo the swap.

Do this when the clinic is closed.

#### Summary: what gets replaced

| On this computer (`C:\Accucheck\`) | What to do | Replace with (from the old computer) |
|---|---|---|
| `data\clinic.db` | Move out to `data\replaced-<date>\` | Nothing. The server creates a new one. |
| `data\clinic.db-wal` (if present) | Move out to `data\replaced-<date>\` | Nothing |
| `data\clinic.db-shm` (if present) | Move out to `data\replaced-<date>\` | Nothing |
| `assets\laboratory_results\` (folder) | Move out to `data\replaced-<date>\` | `assets\laboratory_results\` (whole folder) |
| `assets\laboratory_readings\` (folder) | Move out to `data\replaced-<date>\` | `assets\laboratory_readings\` (whole folder) |
| `data\patients.json` | Copy in | `data\patients.json` |
| `data\archived_patients.json` | Copy in | `data\archived_patients.json` |
| `data\queue.json` | Copy in | `data\queue.json` |
| `data\schedules.json` | Copy in | `data\schedules.json` |
| `data\laboratory_readings.json` | Copy in | `data\laboratory_readings.json` |
| `data\notifications.json` | Copy in (optional) | `data\notifications.json`, if the old computer has it |
| `data\.lab_visit_migration_done` | Copy in (optional) | `data\.lab_visit_migration_done`, if the old computer has it (hidden file) |

**Do not touch:** `data\backups\`, the program files (`server.py`, `db.py`, `*.html`, `js\`, `css\`), or anything else.

**The file names must be exact.** A file such as `patients.backup-20260719204859.json` is **not** imported. Only the names in the table above are read.

To see hidden files in File Explorer: *View → Show → Hidden items*.

#### Step 1: Copy the files from the old computer

On the **old** computer, open its Accucheck folder and copy these to a USB drive (for example into `E:\AccucheckImport\`):

- From `data\`: `patients.json`, `archived_patients.json`, `queue.json`, `schedules.json`, `laboratory_readings.json`
- From `data\`, if present: `notifications.json` and `.lab_visit_migration_done`
- From `assets\`: the whole `laboratory_results` folder and the whole `laboratory_readings` folder

The JSON records only point to the PDFs. Without the two `assets` folders, the laboratory links will be broken.

#### Step 2: Stop the server on this computer

1. Close the *Accucheck server* window. Closing the window matters: if only Python is stopped, the launcher starts it again after 5 seconds.
2. Open `http://localhost:8001` in the browser. It should **not** load. If it still loads, the server is still running.

#### Step 3: Move the current data into a safe folder

1. Create the folder `C:\Accucheck\data\replaced-<today's date>\`, for example `C:\Accucheck\data\replaced-2026-12-13\`.
2. **Move** (cut and paste, not copy) these into that folder:
   - `C:\Accucheck\data\clinic.db`
   - `C:\Accucheck\data\clinic.db-wal` (if present)
   - `C:\Accucheck\data\clinic.db-shm` (if present)
   - `C:\Accucheck\assets\laboratory_results\` (whole folder)
   - `C:\Accucheck\assets\laboratory_readings\` (whole folder)
3. Check: `C:\Accucheck\data\` should no longer contain any `clinic.db` file.

If you set `ACCUCHECK_DB_PATH` (see *Database Location*), the database is in that folder instead, for example `C:\AccucheckData\clinic.db`. Move `clinic.db`, `clinic.db-wal` and `clinic.db-shm` from **there**. The JSON files still go in `C:\Accucheck\data\`.

#### Step 4: Put the old computer's files in place

1. Copy the JSON files from the USB drive into `C:\Accucheck\data\`:
   - `patients.json`
   - `archived_patients.json`
   - `queue.json`
   - `schedules.json`
   - `laboratory_readings.json`
   - `notifications.json` and `.lab_visit_migration_done`, if you have them
2. Copy the two folders from the USB drive into `C:\Accucheck\assets\`:
   - `laboratory_results`
   - `laboratory_readings`
3. Check: you should now have `C:\Accucheck\data\patients.json` and `C:\Accucheck\assets\laboratory_results\`, with no `clinic.db` yet.

#### Step 5: Start the server

Double-click `C:\Accucheck\start-accucheck.cmd`. The window (and `data\server.log`) should show something like:

```text
Imported old JSON data into the database: patients.json (N), archived_patients.json (N), queue.json (N), schedules.json (N), laboratory_readings.json (N)
Old JSON files kept as a backup in data\legacy-json-<date-time>
Database backup written and checked: ...
Database: C:\Accucheck\data\clinic.db
```

`N` is the number of records imported from each file. After the import, the server moves the JSON files into `data\legacy-json-<date-time>\` by itself. This is normal. They are kept as a backup and are not read again.

#### Step 6: Check the result

Open `http://localhost:8001` and check:

- The number of patients matches the old computer.
- The queue, consultation history, and appointments are there.
- A few laboratory PDFs open.

#### What happens automatically on that first start

- The import is **all or nothing**. If a JSON file is damaged, nothing is imported, the JSON files stay where they are, and the server refuses to start. The launcher keeps retrying every 5 seconds, so if the page does not open, read the error at the end of `data\server.log`.
- Patients with no check-up in 10 years or more are moved to the archive.
- Old queue entries still marked Waiting or In Consultation from past days become No Show.
- Appointments due today are moved into today's queue.

#### To undo the swap

1. Stop the server (close its window).
2. Delete the new `data\clinic.db`, `clinic.db-wal` and `clinic.db-shm`.
3. Delete the `assets\laboratory_results\` and `assets\laboratory_readings\` folders that came from the old computer.
4. Move everything from `data\replaced-<date>\` back to where it was (see Step 3).
5. Start the server.

**Note:** merging old JSON into an existing database is not supported. It would create duplicate patients and could mix up patients that share the same ID.

### Database Location

The database can be stored in another location using the `ACCUCHECK_DB_PATH` environment variable.

Example using PowerShell:

```powershell
$env:ACCUCHECK_DB_PATH = 'C:\AccucheckData\clinic.db'
python server.py
```

Backups will be stored in the corresponding `backups/` folder.

**OneDrive Warning:** Since 13 Dec 2026 the project lives in `C:\Accucheck`, outside OneDrive (it was moved there with Option A below). Keep it out of cloud-synced folders: synchronizing an active database through cloud storage can cause problems.

It is recommended to move the project or database to a normal local folder, such as:

```text
C:\Accucheck
```

### Moving the Database Out of OneDrive

OneDrive syncs files while they are being written. For a live database this can create half-copied files, "conflict" copies (`clinic-DESKTOP-XXXX.db`), or a corrupted database. It also keeps a copy of patient records in the cloud. Pausing OneDrive is **not** enough, because it resumes on its own.

Choose **one** of the two options below. Option A is recommended because it also takes the laboratory PDFs (`assets/`) out of OneDrive.

Do this when the clinic is closed.

#### Option A (recommended): Move the Whole Project

1. **Stop the server.** Close the *Accucheck server* window. (Closing the window matters: if only Python is stopped, the launcher starts it again after 5 seconds.)
2. Check it is stopped. Opening `http://localhost:8001` should fail.
3. In File Explorer, create the folder `C:\Accucheck`.
4. Open the project folder (for example the old location `C:\Users\tamio\OneDrive\Desktop\ADC CP CLEARANCE`), select **everything** inside it (`Ctrl + A`), and **Cut** (`Ctrl + X`).
5. Open `C:\Accucheck` and **Paste** (`Ctrl + V`). Wait until the copy finishes completely. `data\clinic.db` and, if present, `clinic.db-wal` and `clinic.db-shm` must all be in `C:\Accucheck\data\`.
6. **Update the Startup shortcut** so Windows starts the new copy. Run in PowerShell:

```powershell
$project  = 'C:\Accucheck'
$shell    = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut("$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup\Accucheck server.lnk")
$shortcut.TargetPath       = "$project\start-accucheck.cmd"
$shortcut.WorkingDirectory = $project
$shortcut.WindowStyle      = 7
$shortcut.Save()
```

7. Double-click `C:\Accucheck\start-accucheck.cmd`.
8. In the server window (or `data\server.log`), check the line:

```text
Database: C:\Accucheck\data\clinic.db
```

9. Open `http://localhost:8001` and confirm all patients, the queue, appointments, and laboratory PDFs are there.
10. Delete the now-empty old folder from the OneDrive Desktop.

Nothing else changes: the address for other devices stays the same (`http://<host-IP>:8001`).

#### Option B: Move Only the Database

Use this if the program files must stay where they are. Laboratory PDFs in `assets/` remain inside OneDrive with this option.

1. **Stop the server** by closing the *Accucheck server* window, and check `http://localhost:8001` no longer opens.
2. Create the folder `C:\AccucheckData`.
3. **Move** (cut and paste) these from the project's `data\` folder into `C:\AccucheckData\`:
   - `clinic.db`
   - `clinic.db-wal` and `clinic.db-shm` (if they exist; always move them together with `clinic.db`)
   - the `backups` folder
4. Tell the server where the database is now. Run in PowerShell (this setting is permanent for this Windows user):

```powershell
[Environment]::SetEnvironmentVariable('ACCUCHECK_DB_PATH', 'C:\AccucheckData\clinic.db', 'User')
```

5. Start the server with `start-accucheck.cmd`. If a PowerShell or Command Prompt window was already open before step 4, close it first, because old windows do not see the new setting. Signing out and back in also works.
6. Check the server window shows:

```text
Database: C:\AccucheckData\clinic.db
```

and that new backups appear in `C:\AccucheckData\backups\`.

7. Confirm all records are present at `http://localhost:8001`.

**Important:** If the log still shows the old path inside OneDrive, the server has created a **new, empty** database there. Stop the server, and check the environment variable was set (step 4) before continuing to use the system.

To undo Option B: stop the server, move the files back into the project's `data\` folder, and remove the setting:

```powershell
[Environment]::SetEnvironmentVariable('ACCUCHECK_DB_PATH', $null, 'User')
```

#### After Either Option: Remove the Copies Left in OneDrive

Patient records may still exist in OneDrive in the old folder or older snapshots:

- Old copies such as `data-pre-sqlite-snapshot/`, `data/legacy-json-*/`, and old backup `.db` files, if any were left behind.
- The **OneDrive recycle bin** online (onedrive.live.com → *Recycle bin*), which keeps deleted files for about 30 days. Empty it once the move is confirmed working.

Keep at least one external copy (USB drive) of the database and `assets/` before deleting anything.

## 5. Clinic Workflow

### A. Patient Queue

Patients follow this workflow:

```text
Waiting
   |
   v
In Consultation
   |
   v
Completed
```

Queue rules:

- Patients are initially added with Waiting status.
- Only the first patient in the queue can start a consultation.
- Only one consultation can run at a time.
- A patient must be In Consultation before being marked as Completed.
- Completing a consultation updates the patient's Last Check-Up date.
- The system rings the consultation-finished notification bell.

**No Show Rules:**

- Only patients with Waiting status can be marked as No Show.
- Laboratory files uploaded for that waiting visit are removed.
- Completed consultations cannot be changed to No Show.

**Automatic Midnight Close-Out:**

Patients who remain Waiting or In Consultation when the day ends are automatically marked as No Show.

Their visit records and laboratory files are retained, but they are removed from the current day's queue.

The system does not allow clearing the entire queue because doing so would remove consultation history.

### B. Appointments

Appointment rules:

- Appointments cannot be scheduled in the past.
- A patient can only have one non-cancelled appointment per day.
- On the appointment date, the patient automatically enters the queue.
- The system checks appointments every 30 seconds and whenever a page refreshes.

Appointments cannot be cancelled if the patient is already In Consultation or has completed the consultation.

Cancelling an appointment while the patient is Waiting also removes them from the queue.

### C. Patient Records

- Full patient names must be unique.
- Name comparison ignores capitalization and extra spaces.
- Patients without a check-up for 10 years or more are automatically archived.
- Patients who have never completed a check-up are not automatically archived.

Deleting a patient also removes their:

- Queue entries
- Appointments
- Laboratory readings
- Laboratory PDF files

**Warning:** Patient deletion cannot be undone except by restoring a database backup.

### D. Laboratory Readings

- Laboratory readings can only be uploaded from the host computer.
- Doctors enter their findings from other workstations.
- Only one reading per patient per day is allowed.
- Unread laboratory readings are automatically deleted the following day, including their associated PDF.

### E. Notifications

The system keeps the latest 200 notification events.

## 6. Security

### Protected Server Files

The server only makes the following folders accessible through the browser:

- Web pages
- `css/`
- `js/`
- `images/`
- `sound/`
- `assets/`

The database, backups, and server-side Python files cannot be directly downloaded through the browser.

### Current Login Limitation

**Important: The current login system is browser-only.**

This means:

- Usernames and passwords are stored in `js/script.js`.
- Anyone on the network can access that JavaScript file.
- `js/auth-guard.js` only hides pages.
- The Python server does not verify whether someone is logged in.
- Anyone who can access the server can directly access its API endpoints and modify records.

### Recommended Security Improvements

1. Implement server-side authentication.
2. Store passwords as secure hashes on the server.
3. Create login sessions using secure session cookies.
4. Require valid authentication for every API request.
5. Protect laboratory PDF access.
6. Keep clinic devices on a separate Wi-Fi network.

Until server-side authentication is implemented, the system should only be accessible through a trusted network.

## 7. Live Data Synchronization

Accucheck uses a live-update mechanism instead of constantly reloading every page.

The main component responsible for this is:

```text
js/live-sync.js
```

It allows pages to receive notifications whenever relevant data changes.

Examples include:

- A new patient is registered.
- A patient record is updated.
- A patient is deleted.
- The queue changes.
- An appointment is modified.
- A laboratory reading is uploaded.

### How Live Updates Work

```text
1. A user changes data
          |
          v
2. Server saves the change
          |
          v
3. Server sends a live event
          |
          v
4. Other connected pages receive the event
          |
          v
5. Relevant pages update their data
```

This allows users to see updated information without manually refreshing their pages.

### Live Synchronization Components

| Component | Purpose |
|---|---|
| `js/live-sync.js` | Handles live updates across pages |
| `js/patient-events-worker.js` | Shares one live connection between Patients tabs |
| Server-Sent Events (SSE) | Sends notifications from the server to browsers |
| ETags | Avoids downloading unchanged data |
| IndexedDB | Stores a local copy of the patient list |

Additional behavior:

- Live events are numbered.
- Pages detect missing events.
- A missed event triggers data synchronization.
- A 15-second ping helps detect connection issues.
- A 30-second safety refresh is used while disconnected.
- Browsers without SharedWorker support use separate connections per tab.

## 8. API Endpoints

The frontend communicates with the Python server through REST API endpoints.

All endpoints are under:

```text
/api/
```

The API uses JSON for requests and responses.

### A. Patient API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/patients` | Get all patients |
| GET | `/api/patients?summary=1` | Get patients without photos |
| GET | `/api/patients/{id}` | Get one patient |
| POST | `/api/patients` | Register a patient |
| PUT | `/api/patients/{id}` | Update patient details |
| DELETE | `/api/patients/{id}` | Delete a patient |
| GET | `/api/patients/count` | Get total patient count |
| DELETE | `/api/patients/{id}/laboratory-results/{labId}` | Remove a laboratory result |

### B. Queue API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/queue` | Get queue records |
| POST | `/api/queue` | Add a patient to the queue |
| PATCH | `/api/queue/{id}` | Update status, reorder, or edit details |
| POST | `/api/queue/{id}/laboratory` | Upload laboratory PDF |
| DELETE | `/api/consultation-history/{id}` | Hide a completed visit from history |

### C. Appointment API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/schedules` | Get appointments |
| POST | `/api/schedules` | Create an appointment |
| PATCH | `/api/schedules/{id}` | Edit or cancel an appointment |
| POST | `/api/schedules/{id}/laboratory` | Add an appointment laboratory PDF |
| DELETE | `/api/schedules/{id}/laboratory/{labId}` | Remove a laboratory PDF |

### D. Laboratory API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/laboratory-readings` | Get laboratory readings |
| POST | `/api/laboratory-readings` | Upload a laboratory reading |
| PATCH | `/api/laboratory-readings/{id}` | Add doctor findings |
| DELETE | `/api/laboratory-readings/{id}` | Delete a laboratory reading |

### E. Notification API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/notifications?after={n}` | Get notifications after a sequence number |
| POST | `/api/notifications` | Trigger a notification bell |

### F. Live Update API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/events` | Establish a live-update connection |

Supported live events include:

- `patient_changed`
- `queue_changed`
- `schedules_changed`
- `readings_changed`
- `notification`
- `ping`
- `resync`

### API Error Responses

Errors are returned in JSON format:

```json
{
  "error": "Error description",
  "code": "ERROR_CODE"
}
```

The server also returns an appropriate HTTP status code.

## 9. Database Reliability

The system uses database transactions to ensure that changes are saved completely or not saved at all.

For example, when uploading a laboratory PDF:

1. The server receives the PDF.
2. The database operation is performed.
3. If the operation succeeds, the change is saved.
4. If the operation fails, the uploaded PDF is removed.

This prevents incomplete operations from leaving unwanted files or inconsistent records.

## 10. Performance Optimization

Accucheck includes several optimizations to reduce loading times and unnecessary network requests.

| Optimization | Description |
|---|---|
| Automatic file versioning | CSS and JavaScript files receive fingerprints when changed |
| Browser caching | Reuses previously downloaded static files |
| Gzip compression | Reduces the amount of data transferred |
| ETag validation | Returns HTTP 304 when data has not changed |
| Patient list caching | Shows previously loaded patients immediately |
| Profile preloading | Loads frequently accessed patient profiles in advance |
| Keep-alive connections | Reuses existing network connections |
| Local PDF libraries | Avoids downloading PDF tools from the internet |

### Automatic File Versioning

The server automatically adds a fingerprint to JavaScript and CSS file URLs.

Example:

```text
js/queue.js?v=3f9a1c2b7e
```

When a file changes, its fingerprint also changes. This ensures that browsers load the updated version instead of using an outdated cached copy.

### Patient List Caching

The photo-less patient list is stored locally using IndexedDB.

This allows the Patients page to display previously loaded data immediately.

The system then checks the server for updates using ETags.

The cached patient list is cleared when the user logs out.

### Profile Preloading

The system preloads patient profiles to reduce waiting time.

- The patient card under the pointer or touched is loaded in advance.
- The top search result is also loaded in advance.
- The 30 most recently opened profiles are kept in memory.
- Cached profiles are reused until a live event indicates that the patient has changed.

### Data Compression

The server compresses scripts, stylesheets, pages, and JSON responses using gzip.

For example:

```text
Patient list before compression: 1.3 MB
Patient list after compression:  130 KB
```

## 11. Automatic Server Management

Accucheck includes additional Windows automation.

### Automatic Startup

A shortcut named `Accucheck server` in the Windows Startup folder automatically starts the server when Windows signs in.

To manage this shortcut:

1. Press `Win + R`.
2. Enter:

```text
shell:startup
```

3. Delete the shortcut to disable automatic startup.

### Automatic Restart

The `start-accucheck.cmd` launcher:

- Starts the Python server.
- Saves logs to `data/server.log`.
- Automatically restarts the server if it stops.

Closing the launcher window stops the server.

### Sleep Prevention

The host computer is configured not to sleep or hibernate while plugged in.

To restore the previous 60-minute standby timeout:

```cmd
powercfg /change standby-timeout-ac 60
```

Battery settings remain unchanged.

## 12. Safely Updating the System

Since Accucheck manages actual clinic records, new features should never be tested directly on the live system.

Follow this process:

1. Copy the entire project folder.
2. Place the copy outside the original project folder.
3. Copy the database into the test project.
4. Change the server port from `8001` to another port, such as `8011`.
5. Start the copied server.
6. Test the new features using the copied database.
7. Verify that everything works.
8. Transfer the tested changes to the original project.
9. Restart the live server when the clinic is not using it.

For command-line testing, you can also use:

```powershell
$env:ACCUCHECK_PORT = "8002"
python server.py
```

Never test operations that modify actual clinic records on the live server.

## 13. Known Limitations and Planned Improvements

The following limitations have been identified:

| Issue | Current Situation | Planned Improvement |
|---|---|---|
| Queue performance | Returns all past visits, including patient photos; pages poll every 0.75 seconds | Return only today's queue and store photos separately |
| Authentication | Login is browser-only | Implement server-side authentication |
| Database storage | Done: moved to `C:\Accucheck` (13 Dec 2026) | Keep it out of cloud-synced folders |

### Recommended Priorities

1. **Server-side authentication** - Prevent unauthorized access to patient records and API endpoints.
2. **Database outside OneDrive** - Done (13 Dec 2026): the project now lives in `C:\Accucheck`.
3. **Queue performance optimization** - Avoid unnecessary loading as consultation history grows.
4. **External backups** - Protect clinic records if the host computer fails.
5. **Testing and deployment separation** - Ensure new changes do not damage actual clinic records.

## 14. Setting Up on a New Computer

Use this checklist when moving Accucheck to a different host computer (or rebuilding the current one).

### A. Requirements and Dependencies

| Requirement | Details |
|---|---|
| Operating system | Windows 10 or 11 (the launcher and auto-start are Windows-specific; `server.py` itself also runs on macOS/Linux) |
| Python | Python 3, tested on **3.13**. Any current Python 3 release (3.10 or newer) is recommended |
| Python packages | **None.** The server uses only Python's built-in standard library |
| SQLite | **Nothing to install.** SQLite is built into Python (`sqlite3` module). The database is the single file `data/clinic.db` and travels with the folder |
| PDF tools (browser) | Included locally in `js/vendor/` (`jspdf-2.5.1`, `pdf-lib-1.17.1`). The internet (cdnjs) is only used as a fallback if those files are missing |
| Internet | **Not required.** Everything runs on the host and the local Wi-Fi. Only the embedded Google Map on the login page needs internet (offline it shows a blank box; login still works). The Wi-Fi router must be powered on for other devices to connect, even with no internet |
| Network | A Wi-Fi/LAN router that the host and the other devices share |
| Browsers (other devices) | Any current Chrome, Edge, Brave, Firefox or Safari (including iPhone/iPad) |

There is no `npm install`, `pip install`, or database server to set up.

### B. On the Old Computer: Prepare the Copy

1. Make sure nobody is using the system.
2. **Stop the server** by closing the *Accucheck server* window (or `Ctrl + C`). Stopping it makes SQLite write all pending changes into `clinic.db`.
3. Copy the **whole project folder** to a USB drive or the new computer. It must include:

| Must copy | Why |
|---|---|
| `data/clinic.db` | All clinic records |
| `data/clinic.db-wal`, `data/clinic.db-shm` (if they exist) | Changes not yet merged into `clinic.db`. Always copy them together with `clinic.db` |
| `data/backups/` | Automatic backups |
| `assets/` | Laboratory result and reading PDFs (these are **not** inside the database) |
| `server.py`, `db.py`, all `.html`, `css/`, `js/`, `images/`, `sound/` | The application |
| `start-accucheck.cmd`, `start-accucheck.ps1` | Launcher with automatic restart |

Optional (safe to leave behind): `*.bak` files, `__pycache__/`, `data-pre-sqlite-snapshot/`, `data/legacy-json-*/`, `data/server.log`, and the large `data/backups/clinic-before-loadtest-removal-*.db`.

If you used `ACCUCHECK_DB_PATH` to keep the database in another folder, copy that folder (database **and** its `backups/` folder) too.

### C. On the New Computer: Install and Place the Files

**Step 1: Install Python**

1. Download Python 3 from <https://www.python.org/downloads/windows/>.
2. In the installer, tick **"Add python.exe to PATH"**, then click *Install Now*.
3. Check it in Command Prompt:

```cmd
python --version
```

It should print `Python 3.x.x`.

**Step 2: Put the project in a normal local folder**

Paste the folder at:

```text
C:\Accucheck
```

Do **not** put it inside OneDrive, Google Drive, Dropbox or the Desktop if the Desktop is synced by OneDrive. Cloud sync can damage a database that is in use.

**Step 3: Point the launcher at Python**

`start-accucheck.ps1` first tries this fixed path (from the original computer):

```powershell
$python = 'C:\Users\tamio\anaconda3\python.exe'
```

If that file does not exist, it automatically uses `python` from the PATH, so with Step 1 done nothing needs to change. To be explicit, edit that line to the new Python location (find it with `where python` in Command Prompt).

**Step 4: First start and check**

1. Double-click `start-accucheck.cmd`.
2. The window should show `Accucheck server running — open http://localhost:8001 in your browser` and `Database backup written and checked`.
3. On the host, open <http://localhost:8001>, log in, and confirm the patients, queue and appointments are all there.

### D. Allow Other Devices Through Windows Firewall

The first time the server starts, Windows may ask whether Python can use the network. Tick **Private networks** and click *Allow*.

If the prompt did not appear, or devices cannot connect, add the rule manually. Open **Command Prompt as Administrator** and run:

```cmd
netsh advfirewall firewall add rule name="Accucheck server" dir=in action=allow protocol=TCP localport=8001 profile=private
```

Also make sure Windows treats the clinic Wi-Fi as a **Private** network: *Settings → Network & internet → Wi-Fi → (your network) → Network profile type → Private*.

### E. Start Automatically When Windows Signs In

Create the Startup shortcut by running this in PowerShell (change the path if the project is not in `C:\Accucheck`):

```powershell
$project  = 'C:\Accucheck'
$shell    = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut("$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup\Accucheck server.lnk")
$shortcut.TargetPath       = "$project\start-accucheck.cmd"
$shortcut.WorkingDirectory = $project
$shortcut.WindowStyle      = 7   # start minimized
$shortcut.Save()
```

Or do it by hand: press `Win + R`, type `shell:startup`, and place a shortcut to `start-accucheck.cmd` in the folder that opens.

The server only starts after someone **signs in** to Windows. For a dedicated host PC, consider enabling automatic sign-in, or make it a habit to sign in when the PC is turned on.

### F. Keep the Host Awake

If the host sleeps, every other device loses the system. Turn off sleep and hibernate while plugged in (Command Prompt):

```cmd
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
```

The screen may still turn off; that does not affect the server. Also:

- Keep a laptop host plugged in.
- Set Windows Update *active hours* to cover clinic hours so it does not restart during the day (*Settings → Windows Update → Advanced options → Active hours*).

### G. Give the Host a Fixed Address

Every device opens Accucheck through the host's IP address (for example `http://192.168.1.38:8001`). The new computer will have a **different** address.

1. Find it with `ipconfig` (IPv4 Address under the Wi-Fi or Ethernet adapter).
2. In the router's admin page, create a **DHCP reservation** for the host so the address never changes.
3. Update the bookmark / home-screen shortcut on every phone, tablet and computer to `http://<new-address>:8001`.

On the host itself, always use **`http://localhost:8001`**. Laboratory reading uploads and removals are only allowed from the host, and the server recognizes the host by the `localhost` address.

### H. Optional: Keep the Database in a Separate Folder

To keep records apart from the program files (for example, to back them up separately), set a permanent environment variable in PowerShell, then restart the launcher:

```powershell
[Environment]::SetEnvironmentVariable('ACCUCHECK_DB_PATH', 'C:\AccucheckData\clinic.db', 'User')
```

Move `clinic.db` (with any `-wal`/`-shm` files) and the `backups/` folder into `C:\AccucheckData\` **while the server is stopped**. Laboratory PDFs stay in the project's `assets/` folder.

To use a port other than `8001`, set `ACCUCHECK_PORT` the same way and change `$port` in `start-accucheck.ps1` to match.

### I. Set Up External Backups

Automatic backups are written next to the database, on the same disk. Protect against disk failure or theft by copying these regularly to a USB drive or another computer:

- `data/backups/` (or the `backups/` folder next to `ACCUCHECK_DB_PATH`)
- `assets/`

Example (Command Prompt, USB drive `E:`):

```cmd
robocopy "C:\Accucheck\data\backups" "E:\AccucheckBackup\backups" /E
robocopy "C:\Accucheck\assets" "E:\AccucheckBackup\assets" /E
```

This can be scheduled daily with Windows **Task Scheduler**. Test a restore once (see *Restoring a Database Backup*) so you know it works.

### J. Final Checklist

- [ ] Python installed and `python --version` works
- [ ] Project in `C:\Accucheck` (not a cloud-synced folder)
- [ ] `start-accucheck.cmd` starts the server and the log shows a backup was written
- [ ] All patients, queue, appointments and lab PDFs visible at `http://localhost:8001`
- [ ] Firewall allows port 8001 on Private networks; Wi-Fi set to Private
- [ ] Startup shortcut created; server comes back after a restart and sign-in
- [ ] Sleep/hibernate off while plugged in
- [ ] DHCP reservation set; all devices updated to the new address
- [ ] A phone or tablet can open the system and sees live updates
- [ ] External backup copy set up
- [ ] Old computer's server stopped and its Startup shortcut removed, so two copies never run with different data

---

## Quick Reference

| Item | Value |
|---|---|
| Project folder | `C:\Accucheck` |
| Server file | `server.py` |
| Server launcher | `start-accucheck.cmd` |
| Default port | `8001` |
| Local address | `http://localhost:8001` |
| Main database | `data/clinic.db` |
| Backup folder | `data/backups/` |
| Laboratory files | `assets/` |
| Live synchronization | `js/live-sync.js` |
| Patient events worker | `js/patient-events-worker.js` |
| Server logs | `data/server.log` |
| API base path | `/api/` |
| Requirements | Python 3 only (no packages; SQLite built in) |
| New computer setup | Section 14 |
