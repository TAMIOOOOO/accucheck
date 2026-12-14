document.addEventListener('DOMContentLoaded', function () {
    const calendarGrid = document.getElementById('calendarGrid');
    if (!calendarGrid) return;

    const calendarMonthTitle = document.getElementById('calendarMonthTitle');
    const calendarMonthSummary = document.getElementById('calendarMonthSummary');
    const calendarPreviousBtn = document.getElementById('calendarPreviousBtn');
    const calendarNextBtn = document.getElementById('calendarNextBtn');
    const calendarTodayBtn = document.getElementById('calendarTodayBtn');
    const scheduledSidebar = document.getElementById('scheduledSidebar');
    const scheduleDrawerOverlay = document.getElementById('scheduleDrawerOverlay');
    const openScheduleDrawerBtn = document.getElementById('openScheduleDrawerBtn');
    const closeScheduleDrawerBtn = document.getElementById('closeScheduleDrawerBtn');
    const selectedScheduleDate = document.getElementById('selectedScheduleDate');
    const selectedScheduleCount = document.getElementById('selectedScheduleCount');
    const scheduledPatientList = document.getElementById('scheduledPatientList');

    const appointmentOverlay = document.getElementById('appointmentOverlay');
    const appointmentEditOverlay = document.getElementById('appointmentEditOverlay');
    const closeAppointmentBtn = document.getElementById('closeAppointmentBtn');
    const closeAppointmentEditBtn = document.getElementById('closeAppointmentEditBtn');
    const editAppointmentBtn = document.getElementById('editAppointmentBtn');
    const appointmentEditForm = document.getElementById('appointmentEditForm');
    const cancelAppointmentEditBtn = document.getElementById('cancelAppointmentEditBtn');
    const cancelAppointmentBtn = document.getElementById('cancelAppointmentBtn');
    const cancelAppointmentOverlay = document.getElementById('cancelAppointmentOverlay');
    const keepAppointmentBtn = document.getElementById('keepAppointmentBtn');
    const confirmCancelAppointmentBtn = document.getElementById('confirmCancelAppointmentBtn');
    const appointmentEditMessage = document.getElementById('appointmentEditMessage');

    const appointmentEditLaboratoryList =
        document.getElementById('appointmentEditLaboratoryList');
    const appointmentEditLaboratoryPending =
        document.getElementById('appointmentEditLaboratoryPending');
    const scheduleToast = document.getElementById('toast');
    const appointmentLabFileInput =
        document.getElementById('appointmentLabFileInput');
    const appointmentLabAddBtn =
        document.getElementById('appointmentLabAddBtn');

    const scheduleLabDeleteOverlay =
        document.getElementById('scheduleLabDeleteOverlay');
    const cancelScheduleLabDeleteBtn =
        document.getElementById('cancelScheduleLabDeleteBtn');
    const confirmScheduleLabDeleteBtn =
        document.getElementById('confirmScheduleLabDeleteBtn');

    const scheduleLabPdfOverlay =
        document.getElementById('scheduleLabPdfOverlay');
    const closeScheduleLabPdfBtn =
        document.getElementById('closeScheduleLabPdfBtn');
    const scheduleLabPdfTitle =
        document.getElementById('scheduleLabPdfTitle');
    const scheduleLabPdfFrame =
        document.getElementById('scheduleLabPdfFrame');

    const monthFormatter =
        new Intl.DateTimeFormat('en-US', {
            month: 'long',
            year: 'numeric'
        });

    const fullDateFormatter =
        new Intl.DateTimeFormat('en-US', {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            year: 'numeric'
        });

    const dateTimeFormatter =
        new Intl.DateTimeFormat('en-US', {
            month: 'long',
            day: 'numeric',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
        });

    let visibleMonth = new Date();
    visibleMonth = new Date(
        visibleMonth.getFullYear(),
        visibleMonth.getMonth(),
        1
    );

    let selectedDateKey = localDateKey(new Date());
    let schedules = [];
    let lastScheduleSnapshot = '';
    let scheduleRequestRunning = false;
    let selectedAppointmentId = '';
    let pendingLaboratoryFiles = [];
    let deleteLaboratoryId = '';
    let editSubmitting = false;

    const MAX_LAB_FILE_BYTES = 15 * 1024 * 1024;

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function displayValue(value) {
        if (
            value === undefined ||
            value === null ||
            String(value).trim() === '' ||
            String(value).toLowerCase() === 'undefined' ||
            String(value).toLowerCase() === 'null'
        ) {
            return 'Not provided';
        }

        return String(value);
    }

    function localDateKey(date) {
        return (
            date.getFullYear() +
            '-' +
            String(date.getMonth() + 1).padStart(2, '0') +
            '-' +
            String(date.getDate()).padStart(2, '0')
        );
    }

    function parseLocalDate(value) {
        if (!value) return null;

        const parts = String(value).split('-').map(Number);

        if (
            parts.length !== 3 ||
            parts.some(function (part) {
                return Number.isNaN(part);
            })
        ) {
            return null;
        }

        return new Date(parts[0], parts[1] - 1, parts[2]);
    }

    function formatDate(value) {
        const date = parseLocalDate(value);
        return date ? fullDateFormatter.format(date) : 'Not provided';
    }

    function formatCreatedDate(value) {
        if (!value) return 'Not provided';

        const date = new Date(value);

        return Number.isNaN(date.getTime())
            ? 'Not provided'
            : dateTimeFormatter.format(date);
    }

    function setText(id, value) {
        const element = document.getElementById(id);
        if (element) element.textContent = displayValue(value);
    }

    function getActiveSchedules() {
        return schedules.filter(function (schedule) {
            return schedule && schedule.status !== 'cancelled';
        });
    }

    function schedulesForDate(dateKey) {
        return getActiveSchedules()
            .filter(function (schedule) {
                return schedule.appointmentDate === dateKey;
            })
            .sort(function (first, second) {
                return String(first.createdAt || '')
                    .localeCompare(String(second.createdAt || ''));
            });
    }

    function appointmentById(appointmentId) {
        return schedules.find(function (appointment) {
            return appointment.id === appointmentId;
        });
    }

    const isDashboardSchedule = document.body.classList.contains('dashboard-page');

    function isMobileLayout() {
        return window.matchMedia('(max-width: 980px)').matches;
    }

    function shouldUseSlideDrawer() {
        return isDashboardSchedule || isMobileLayout();
    }

    function resetDrawerScroll() {
        if (scheduledPatientList) {
            scheduledPatientList.scrollTop = 0;
        }

        if (scheduledSidebar) {
            scheduledSidebar.scrollTop = 0;
        }
    }

    function openDrawer() {
        if (!scheduledSidebar || !scheduleDrawerOverlay) return;

        resetDrawerScroll();
        scheduledSidebar.classList.add('is-open');
        scheduleDrawerOverlay.classList.add('is-open');
        document.body.style.overflow = 'hidden';
    }

    function closeDrawer() {
        if (!scheduledSidebar || !scheduleDrawerOverlay) return;

        scheduledSidebar.classList.remove('is-open');
        scheduleDrawerOverlay.classList.remove('is-open');
        resetDrawerScroll();

        if (
            !appointmentOverlay.classList.contains('is-open') &&
            !appointmentEditOverlay.classList.contains('is-open')
        ) {
            document.body.style.overflow = '';
        }
    }

    function statusLabel(status) {
        const normalized = String(status || 'scheduled').toLowerCase();

        if (normalized === 'completed') return 'Completed';
        if (normalized === 'cancelled') return 'Cancelled';
        if (normalized === 'noshow') return 'No Show';

        return 'Scheduled';
    }

    function renderSidebar(dateKey) {
        const date = parseLocalDate(dateKey);
        const appointments = schedulesForDate(dateKey);

        selectedScheduleDate.textContent =
            date ? fullDateFormatter.format(date) : 'Select a date';

        selectedScheduleCount.textContent =
            appointments.length === 1
                ? '1 scheduled patient'
                : appointments.length + ' scheduled patients';

        resetDrawerScroll();

        if (!appointments.length) {
            scheduledPatientList.innerHTML =
                '<div class="scheduled-empty">' +
                    '<span class="scheduled-empty__icon">' +
                        '<img src="images/scheduleico.png" alt="">' +
                    '</span>' +
                    '<strong>No scheduled patients</strong>' +
                    '<p>No appointments are listed for this date.</p>' +
                '</div>';
            return;
        }

        scheduledPatientList.innerHTML =
            appointments.map(function (appointment) {
                const name =
                    displayValue(appointment.patientName);

                const avatar =
                    appointment.patientPhoto
                        ? (
                            '<img src="' +
                            escapeHtml(appointment.patientPhoto) +
                            '" alt="">'
                        )
                        : escapeHtml(name.charAt(0).toUpperCase());

                return (
                    '<article class="scheduled-patient-card" ' +
                        'data-appointment-id="' +
                        escapeHtml(appointment.id) +
                        '" tabindex="0">' +

                        '<div class="scheduled-patient-avatar">' +
                            avatar +
                        '</div>' +

                        '<div class="scheduled-patient-main">' +
                            '<div class="scheduled-patient-heading">' +
                                '<strong>' +
                                    escapeHtml(name) +
                                '</strong>' +
                                '<span class="scheduled-status">' +
                                    escapeHtml(
                                        statusLabel(appointment.status)
                                    ) +
                                '</span>' +
                            '</div>' +

                            '<p class="scheduled-complaint-summary">' +
                                '<strong>Chief Complaint:</strong> ' +
                                escapeHtml(
                                    displayValue(
                                        appointment.chiefComplaint
                                    )
                                ) +
                            '</p>' +
                        '</div>' +
                    '</article>'
                );
            }).join('');
    }

    function buildLaboratoryHtml(appointment) {
        const labs =
            Array.isArray(appointment.laboratoryResults)
                ? appointment.laboratoryResults.filter(function (lab) {
                    return lab && lab.url;
                })
                : [];

        if (!labs.length) {
            return (
                '<p class="appointment-lab-empty">' +
                    'No laboratory result uploaded for this appointment.' +
                '</p>'
            );
        }

        return labs.map(function (lab) {
            const title =
                lab.title || 'Laboratory Result';

            const url =
                lab.url +
                (
                    lab.url.indexOf('?') === -1
                        ? '?v='
                        : '&v='
                ) +
                encodeURIComponent(
                    appointment.updatedAt ||
                    appointment.createdAt ||
                    Date.now()
                );

            return (
                '<button type="button" ' +
                    'class="appointment-lab-row" ' +
                    'data-lab-url="' +
                    escapeHtml(url) +
                    '" data-lab-title="' +
                    escapeHtml(title) +
                    '" aria-label="View ' +
                    escapeHtml(title) +
                    '">' +

                    '<span class="appointment-lab-row__icon" aria-hidden="true">' +
                        '<span class="appointment-lab-row__flask"></span>' +
                    '</span>' +

                    '<span class="appointment-lab-row__title">' +
                        escapeHtml(title) +
                    '</span>' +

                    '<span class="appointment-lab-row__open" aria-hidden="true">›</span>' +
                '</button>'
            );
        }).join('');
    }

    function isPastClinicAppointment(appointment) {
        const dateKey = String((appointment && appointment.appointmentDate) || '');
        return Boolean(dateKey && dateKey < localDateKey(new Date()));
    }

    function applyAppointmentReadOnlyState(appointment) {
        const appointmentDateKey = String(
            (appointment && appointment.appointmentDate) || ''
        );
        const todayKey = localDateKey(new Date());
        const isPast = isPastClinicAppointment(appointment);
        const isToday = appointmentDateKey === todayKey;
        const isLocked = isPast || isToday;
        const panel = appointmentOverlay
            ? appointmentOverlay.querySelector('.appointment-panel')
            : null;

        if (panel) {
            panel.classList.toggle('is-read-only', isLocked);
            panel.classList.toggle('is-today-locked', isToday);
        }

        [cancelAppointmentBtn, editAppointmentBtn].forEach(function (button) {
            if (!button) return;
            button.hidden = isPast;
            button.disabled = isLocked;
            button.setAttribute('aria-disabled', isLocked ? 'true' : 'false');
            button.title = isToday
                ? "Today's appointment is already in the queue and can no longer be changed."
                : '';
        });
    }

    function fillAppointmentPanel(appointment) {
        selectedAppointmentId = appointment.id;
        applyAppointmentReadOnlyState(appointment);

        const appointmentTitle =
            appointment.patientName || 'Patient Appointment';

        setText('appointmentPanelTitle', appointmentTitle);
        setText('appointmentPatientId', appointment.patientId);
        setText('appointmentDate', formatDate(appointment.appointmentDate));
        setText(
            'appointmentCreatedDate',
            formatCreatedDate(appointment.createdAt)
        );
        setText(
            'appointmentPatientContact',
            appointment.contactNumber
        );
        setText('appointmentPatientName', appointment.patientName);
        setText('appointmentPatientSex', appointment.sex);
        setText('appointmentPatientAge', appointment.age);
        setText(
            'appointmentComplaint',
            appointment.chiefComplaint
        );
        setText('appointmentWeight', appointment.weight);
        setText(
            'appointmentBloodPressure',
            appointment.bloodPressure
        );
        setText(
            'appointmentPulseRate',
            appointment.pulseRate
        );
        setText(
            'appointmentTemperature',
            appointment.temperature
        );

        const statusElement =
            document.getElementById('appointmentStatus');

        if (statusElement) {
            statusElement.textContent =
                statusLabel(appointment.status);

            statusElement.className =
                'appointment-profile-status ' +
                'appointment-profile-status--' +
                String(
                    appointment.status || 'scheduled'
                ).toLowerCase();
        }

        const avatarImage =
            document.getElementById('appointmentAvatarImage');

        const avatarFallback =
            document.getElementById('appointmentAvatarFallback');

        avatarImage.dataset.appointmentId = String(appointment.id || '');

        if (appointment.patientPhoto) {
            avatarImage.src = appointment.patientPhoto;
            avatarImage.hidden = false;
            avatarFallback.hidden = true;
        } else {
            avatarImage.src = '';
            avatarImage.hidden = true;
            avatarFallback.hidden = false;
            avatarFallback.textContent =
                String(
                    appointment.patientName || 'P'
                ).charAt(0).toUpperCase();

            // Past appointments are listed without the photo; load it once
            // now from the patient record.
            if (appointment.photoOmitted && appointment.patientId) {
                const appointmentId = String(appointment.id || '');
                fetch('/api/patients/' + encodeURIComponent(appointment.patientId), { cache: 'no-store' })
                    .then(function (response) { return response.ok ? response.json() : null; })
                    .then(function (patient) {
                        const photo = patient && (patient.photo || patient.avatar || patient.avatarData);
                        if (photo && avatarImage.dataset.appointmentId === appointmentId) {
                            avatarImage.src = photo;
                            avatarImage.hidden = false;
                            avatarFallback.hidden = true;
                        }
                    })
                    .catch(function () { /* keep the initial */ });
            }
        }

        const laboratoryContainer =
            document.getElementById('appointmentLaboratory');

        if (laboratoryContainer) {
            laboratoryContainer.innerHTML =
                buildLaboratoryHtml(appointment);
        }
    }

    function openAppointmentPanel(
        appointmentId,
        openEditor
    ) {
        const appointment =
            appointmentById(appointmentId);

        if (!appointment) return;

        fillAppointmentPanel(appointment);

        appointmentOverlay.classList.remove('is-closing');
        appointmentOverlay.classList.add('is-open');
        appointmentOverlay.setAttribute('aria-hidden', 'false');

        document.body.style.overflow = 'hidden';

        if (openEditor) {
            openAppointmentEditPanel();
        }
    }

    function closeAppointmentPanel() {
        appointmentOverlay.classList.add('is-closing');
        appointmentOverlay.classList.remove('is-open');
        appointmentOverlay.setAttribute('aria-hidden', 'true');

        setTimeout(function () {
            appointmentOverlay.classList.remove('is-closing');
        }, 250);

        if (
            !appointmentEditOverlay.classList.contains('is-open') &&
            !scheduledSidebar.classList.contains('is-open')
        ) {
            document.body.style.overflow = '';
        }
    }

    function fillAppointmentEditForm() {
        const appointment =
            appointmentById(selectedAppointmentId);

        if (!appointment) return false;

        document.getElementById('editAppointmentDate').value = appointment.appointmentDate || '';
        document.getElementById('editAppointmentDate').min = localDateKey(new Date());

        document.getElementById(
            'editAppointmentComplaint'
        ).value = appointment.chiefComplaint || '';

        document.getElementById(
            'editAppointmentWeight'
        ).value = appointment.weight || '';

        document.getElementById(
            'editAppointmentBloodPressure'
        ).value = appointment.bloodPressure || '';

        document.getElementById(
            'editAppointmentPulseRate'
        ).value = appointment.pulseRate || '';

        document.getElementById(
            'editAppointmentTemperature'
        ).value = appointment.temperature || '';

        pendingLaboratoryFiles = [];
        appointmentEditMessage.textContent = '';

        renderEditLaboratoryList();
        renderPendingLaboratoryFiles();

        return true;
    }

    function openAppointmentEditPanel() {
        const selected = appointmentById(selectedAppointmentId);
        if (selected && isPastClinicAppointment(selected)) {
            appointmentEditMessage.textContent = 'Past appointments are read-only.';
            return;
        }
        if (!fillAppointmentEditForm()) return;

        /*
         * The detail panel is closed first. The edit form is a separate
         * popup and is never rendered inside the patient-details panel.
         */
        closeAppointmentPanel();

        appointmentEditOverlay.classList.remove('is-closing');
        appointmentEditOverlay.classList.add('is-open');
        appointmentEditOverlay.setAttribute('aria-hidden', 'false');

        document.body.style.overflow = 'hidden';

        setTimeout(function () {
            document.getElementById(
                'editAppointmentComplaint'
            ).focus();
        }, 80);
    }

    function showScheduleToast(message, type) {
        if (!scheduleToast) return;

        scheduleToast.textContent = message || '';
        scheduleToast.className =
            'toast toast--' + (type || 'success');

        scheduleToast.classList.remove('is-visible');
        void scheduleToast.offsetWidth;
        scheduleToast.classList.add('is-visible');

        clearTimeout(showScheduleToast.hideTimer);
        showScheduleToast.hideTimer = setTimeout(function () {
            scheduleToast.classList.remove('is-visible');
        }, 3200);
    }

    function cancelAppointmentEditWithToast() {
        const discardedFileCount = pendingLaboratoryFiles.length;

        closeAppointmentEditPanel(true);

        showScheduleToast(
            discardedFileCount === 0
                ? 'Editing canceled. No changes were saved.'
                : discardedFileCount === 1
                    ? 'Editing canceled. The selected laboratory file was not uploaded.'
                    : 'Editing canceled. The selected laboratory files were not uploaded.',
            'warning'
        );
    }

    function closeAppointmentEditPanel(
        reopenDetails
    ) {
        appointmentEditOverlay.classList.add('is-closing');
        appointmentEditOverlay.classList.remove('is-open');
        appointmentEditOverlay.setAttribute('aria-hidden', 'true');

        pendingLaboratoryFiles = [];
        deleteLaboratoryId = '';

        setTimeout(function () {
            appointmentEditOverlay.classList.remove('is-closing');
        }, 250);

        if (reopenDetails) {
            const appointment =
                appointmentById(selectedAppointmentId);

            if (appointment) {
                fillAppointmentPanel(appointment);

                setTimeout(function () {
                    appointmentOverlay.classList.add('is-open');
                    appointmentOverlay.setAttribute(
                        'aria-hidden',
                        'false'
                    );
                }, 80);
            }
        } else if (
            !scheduledSidebar.classList.contains('is-open')
        ) {
            document.body.style.overflow = '';
        }
    }

    function showEditMessage(message, isError) {
        appointmentEditMessage.textContent = message || '';
        appointmentEditMessage.className =
            'appointment-edit-message' +
            (
                isError
                    ? ' is-error'
                    : message
                        ? ' is-success'
                        : ''
            );
    }

    function validateAppointmentForm() {
        const appointmentDate = document.getElementById('editAppointmentDate').value;
        const complaint =
            document.getElementById(
                'editAppointmentComplaint'
            ).value.trim();

        const bloodPressure =
            document.getElementById(
                'editAppointmentBloodPressure'
            ).value.trim();

        if (!appointmentDate) return 'Appointment Date is required.';
        if (appointmentDate < localDateKey(new Date())) return 'Past appointment dates are not allowed.';

        if (!complaint) {
            return 'Chief Complaint is required.';
        }

        if (
            bloodPressure &&
            !/^\d{2,3}\s*\/\s*\d{2,3}$/.test(
                bloodPressure
            )
        ) {
            return (
                'Blood Pressure must use the format 120/80.'
            );
        }

        return '';
    }

    function saveAppointment(event) {
        event.preventDefault();

        if (!selectedAppointmentId || editSubmitting) {
            return;
        }

        const validationError =
            validateAppointmentForm();

        if (validationError) {
            showEditMessage(validationError, true);
            return;
        }

        const unfinishedLaboratoryFile =
            pendingLaboratoryFiles.find(function (item) {
                return item.status === 'processing' || item.status === 'error';
            });

        if (unfinishedLaboratoryFile) {
            showEditMessage(
                unfinishedLaboratoryFile.status === 'processing'
                    ? 'Please wait while the laboratory file is being prepared.'
                    : (
                        unfinishedLaboratoryFile.errorMessage ||
                        'A laboratory file could not be prepared.'
                    ),
                true
            );
            return;
        }

        const payload = {
            appointmentDate: document.getElementById('editAppointmentDate').value,
            chiefComplaint:
                document.getElementById(
                    'editAppointmentComplaint'
                ).value.trim(),

            weight:
                document.getElementById(
                    'editAppointmentWeight'
                ).value.trim(),

            bloodPressure:
                document.getElementById(
                    'editAppointmentBloodPressure'
                ).value.trim(),

            pulseRate:
                document.getElementById(
                    'editAppointmentPulseRate'
                ).value.trim(),

            temperature:
                document.getElementById(
                    'editAppointmentTemperature'
                ).value.trim()
        };

        editSubmitting = true;
        showEditMessage('Saving changes...', false);

        fetch(
            '/api/schedules/' +
            encodeURIComponent(selectedAppointmentId),
            {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload),
                cache: 'no-store'
            }
        )
            .then(function (response) {
                return response.json().then(function (data) {
                    if (!response.ok) {
                        throw new Error(
                            data.error ||
                            'Could not update appointment.'
                        );
                    }

                    return data;
                });
            })
            .then(function () {
                return uploadPendingLaboratoryFiles(
                    selectedAppointmentId
                );
            })
            .then(function () {
                lastScheduleSnapshot = '';

                return loadSchedules(false, true);
            })
            .then(function () {
                const updated =
                    appointmentById(selectedAppointmentId);

                if (updated) {
                    fillAppointmentPanel(updated);
                }

                closeAppointmentEditPanel(true);
            })
            .catch(function (error) {
                showEditMessage(
                    error.message ||
                    'Could not update appointment.',
                    true
                );
            })
            .finally(function () {
                editSubmitting = false;
            });
    }

    function openCancelAppointmentModal() {
        const appointment = appointmentById(selectedAppointmentId);
        if (!appointment || appointment.status === 'cancelled' || appointment.status === 'completed') return;
        cancelAppointmentOverlay.classList.add('is-open');
        cancelAppointmentOverlay.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
    }

    function closeCancelAppointmentModal() {
        cancelAppointmentOverlay.classList.remove('is-open');
        cancelAppointmentOverlay.setAttribute('aria-hidden', 'true');
    }

    function cancelSelectedAppointment() {
        if (!selectedAppointmentId) return;
        confirmCancelAppointmentBtn.disabled = true;
        fetch('/api/schedules/' + encodeURIComponent(selectedAppointmentId), {
            method: 'PATCH',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({status: 'cancelled'}),
            cache: 'no-store'
        }).then(function(response){
            return response.json().then(function(data){ if(!response.ok) throw new Error(data.error || 'Could not cancel appointment.'); return data; });
        }).then(function(){
            closeCancelAppointmentModal();
            closeAppointmentPanel();
            lastScheduleSnapshot = '';
            return loadSchedules(false, true);
        }).catch(function(error){
            window.showClinicNotification ? window.showClinicNotification('Cancellation Failed', error.message, 'error') : alert(error.message);
        }).finally(function(){ confirmCancelAppointmentBtn.disabled = false; });
    }

    function renderEditLaboratoryList() {
        if (!appointmentEditLaboratoryList) return;

        const appointment =
            appointmentById(selectedAppointmentId);

        const labs =
            appointment &&
            Array.isArray(appointment.laboratoryResults)
                ? appointment.laboratoryResults
                : [];

        if (!labs.length) {
            appointmentEditLaboratoryList.innerHTML =
                '<p class="appointment-lab-empty">' +
                    'No laboratory result uploaded for this appointment.' +
                '</p>';
            return;
        }

        appointmentEditLaboratoryList.innerHTML =
            labs.map(function (lab) {
                return (
                    '<div class="appointment-edit-lab-item">' +
                        '<span class="appointment-edit-lab-item__title">' +
                            escapeHtml(
                                lab.title ||
                                'Laboratory Result'
                            ) +
                        '</span>' +

                        '<span class="appointment-edit-lab-item__actions">' +
                            '<button type="button" ' +
                                'class="appointment-edit-lab-delete" ' +
                                'data-lab-id="' +
                                escapeHtml(lab.id || '') +
                                '" aria-label="Delete laboratory result" title="Delete laboratory result">' +
                                '<img src="images/deleteico.png" alt="">' +
                            '</button>' +
                        '</span>' +
                    '</div>'
                );
            }).join('');
    }

    function renderPendingLaboratoryFiles() {
        if (!appointmentEditLaboratoryPending) return;

        if (!pendingLaboratoryFiles.length) {
            appointmentEditLaboratoryPending.innerHTML = '';
            return;
        }

        appointmentEditLaboratoryPending.innerHTML =
            pendingLaboratoryFiles.map(function (item) {
                let statusText = 'Preparing PDF...';

                if (item.status === 'ready') {
                    statusText = 'Ready — uploads automatically when changes are saved';
                } else if (item.status === 'uploading') {
                    statusText = 'Uploading...';
                } else if (item.status === 'error') {
                    statusText =
                        item.errorMessage || 'File preparation failed';
                }

                return (
                    '<div class="appointment-pending-lab">' +
                        '<span class="appointment-pending-lab__name">' +
                            escapeHtml(item.name) +
                        '</span>' +

                        '<span class="appointment-pending-lab__status ' +
                            'appointment-pending-lab__status--' +
                            escapeHtml(item.status) +
                        '">' +
                            escapeHtml(statusText) +
                        '</span>' +
                    '</div>'
                );
            }).join('');
    }

    function convertFileToPdfDataUrl(
        file,
        callback
    ) {
        if (file.type === 'application/pdf') {
            const reader = new FileReader();

            reader.onload = function () {
                callback(null, reader.result);
            };

            reader.onerror = function () {
                callback(
                    'Could not read the PDF file.',
                    ''
                );
            };

            reader.readAsDataURL(file);
            return;
        }

        if (file.type.startsWith('image/')) {
            const image = new Image();
            const imageUrl = URL.createObjectURL(file);

            image.onload = function () {
                try {
                    const canvas =
                        document.createElement('canvas');

                    canvas.width =
                        image.naturalWidth || image.width;

                    canvas.height =
                        image.naturalHeight || image.height;

                    const context =
                        canvas.getContext('2d');

                    context.fillStyle = '#FFFFFF';
                    context.fillRect(
                        0,
                        0,
                        canvas.width,
                        canvas.height
                    );
                    context.drawImage(image, 0, 0);

                    const imageData =
                        canvas.toDataURL(
                            'image/jpeg',
                            0.92
                        );

                    const jsPDF =
                        window.jspdf &&
                        window.jspdf.jsPDF;

                    if (!jsPDF) {
                        throw new Error(
                            'PDF converter unavailable.'
                        );
                    }

                    const pdf =
                        new jsPDF({
                            orientation:
                                canvas.width > canvas.height
                                    ? 'landscape'
                                    : 'portrait',
                            unit: 'mm',
                            format: 'a4'
                        });

                    const pageWidth =
                        pdf.internal.pageSize.getWidth();

                    const pageHeight =
                        pdf.internal.pageSize.getHeight();

                    const margin = 8;
                    const availableWidth =
                        pageWidth - margin * 2;

                    const availableHeight =
                        pageHeight - margin * 2;

                    const imageRatio =
                        canvas.width / canvas.height;

                    let renderedWidth =
                        availableWidth;

                    let renderedHeight =
                        renderedWidth / imageRatio;

                    if (
                        renderedHeight >
                        availableHeight
                    ) {
                        renderedHeight =
                            availableHeight;

                        renderedWidth =
                            renderedHeight * imageRatio;
                    }

                    pdf.addImage(
                        imageData,
                        'JPEG',
                        (pageWidth - renderedWidth) / 2,
                        (pageHeight - renderedHeight) / 2,
                        renderedWidth,
                        renderedHeight
                    );

                    callback(
                        null,
                        pdf.output('datauristring')
                    );
                } catch (error) {
                    console.error(
                        'Image-to-PDF conversion failed:',
                        error
                    );

                    callback(
                        'Could not convert the image to PDF.',
                        ''
                    );
                } finally {
                    URL.revokeObjectURL(imageUrl);
                }
            };

            image.onerror = function () {
                URL.revokeObjectURL(imageUrl);

                callback(
                    'Could not read the image file.',
                    ''
                );
            };

            image.src = imageUrl;
            return;
        }

        callback(
            'Unsupported file type. Select a PDF or image.',
            ''
        );
    }

    function uploadPendingLaboratoryFiles(appointmentId) {
        const invalidFile = pendingLaboratoryFiles.find(function (item) {
            return item.status === 'processing' || item.status === 'error';
        });

        if (invalidFile) {
            return Promise.reject(
                new Error(
                    invalidFile.status === 'processing'
                        ? 'Please wait while the laboratory file is being prepared.'
                        : (
                            invalidFile.errorMessage ||
                            'A laboratory file could not be prepared.'
                        )
                )
            );
        }

        const filesToUpload = pendingLaboratoryFiles.filter(function (item) {
            return item.status === 'ready' && item.dataUrl;
        });

        return filesToUpload.reduce(function (promise, item) {
            return promise.then(function () {
                item.status = 'uploading';
                renderPendingLaboratoryFiles();

                return fetch(
                    '/api/schedules/' +
                    encodeURIComponent(appointmentId) +
                    '/laboratory',
                    {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            labResultPdf: item.dataUrl
                        }),
                        cache: 'no-store'
                    }
                )
                    .then(function (response) {
                        return response.json().then(function (data) {
                            if (!response.ok) {
                                throw new Error(
                                    data.error ||
                                    'Could not upload the laboratory file.'
                                );
                            }

                            return data;
                        });
                    })
                    .then(function () {
                        pendingLaboratoryFiles =
                            pendingLaboratoryFiles.filter(
                                function (pending) {
                                    return pending.localId !== item.localId;
                                }
                            );

                        renderPendingLaboratoryFiles();
                    });
            });
        }, Promise.resolve());
    }

    function openDeleteLaboratoryModal(labId) {
        deleteLaboratoryId = labId || '';

        if (!deleteLaboratoryId) return;

        scheduleLabDeleteOverlay.classList.add(
            'is-open'
        );

        scheduleLabDeleteOverlay.setAttribute(
            'aria-hidden',
            'false'
        );
    }

    function closeDeleteLaboratoryModal() {
        scheduleLabDeleteOverlay.classList.remove(
            'is-open'
        );

        scheduleLabDeleteOverlay.setAttribute(
            'aria-hidden',
            'true'
        );

        deleteLaboratoryId = '';
    }

    function deleteLaboratoryFile() {
        if (
            !deleteLaboratoryId ||
            !selectedAppointmentId
        ) {
            closeDeleteLaboratoryModal();
            return;
        }

        const targetLabId = deleteLaboratoryId;

        confirmScheduleLabDeleteBtn.disabled = true;

        fetch(
            '/api/schedules/' +
            encodeURIComponent(selectedAppointmentId) +
            '/laboratory/' +
            encodeURIComponent(targetLabId),
            {
                method: 'DELETE',
                cache: 'no-store'
            }
        )
            .then(function (response) {
                return response.json().then(function (data) {
                    if (!response.ok) {
                        throw new Error(
                            data.error ||
                            'Could not delete the laboratory file.'
                        );
                    }

                    return data;
                });
            })
            .then(function () {
                closeDeleteLaboratoryModal();
                lastScheduleSnapshot = '';

                return loadSchedules(false, true);
            })
            .then(function () {
                renderEditLaboratoryList();

                const updated =
                    appointmentById(selectedAppointmentId);

                if (updated) {
                    fillAppointmentPanel(updated);
                }

                showEditMessage(
                    'Laboratory PDF deleted.',
                    false
                );
            })
            .catch(function (error) {
                showEditMessage(
                    error.message ||
                    'Could not delete the laboratory file.',
                    true
                );

                closeDeleteLaboratoryModal();
            })
            .finally(function () {
                confirmScheduleLabDeleteBtn.disabled =
                    false;
            });
    }

    function openLaboratoryPdf(url, title) {
        if (!url) return;

        scheduleLabPdfTitle.textContent =
            title || 'Laboratory Result';

        scheduleLabPdfFrame.src = url;

        scheduleLabPdfOverlay.classList.add('is-open');
        scheduleLabPdfOverlay.setAttribute(
            'aria-hidden',
            'false'
        );
    }

    function closeLaboratoryPdf() {
        scheduleLabPdfOverlay.classList.remove(
            'is-open'
        );

        scheduleLabPdfOverlay.setAttribute(
            'aria-hidden',
            'true'
        );

        scheduleLabPdfFrame.src = 'about:blank';
    }

    function renderCalendar() {
        const year = visibleMonth.getFullYear();
        const month = visibleMonth.getMonth();
        const firstDay = new Date(year, month, 1);

        const gridStart =
            new Date(
                year,
                month,
                1 - firstDay.getDay()
            );

        const todayKey =
            localDateKey(new Date());

        const activeSchedules =
            getActiveSchedules();

        const visibleMonthCount =
            activeSchedules.filter(function (schedule) {
                const date =
                    parseLocalDate(
                        schedule.appointmentDate
                    );

                return (
                    date &&
                    date.getFullYear() === year &&
                    date.getMonth() === month
                );
            }).length;

        calendarMonthTitle.textContent =
            monthFormatter.format(visibleMonth);

        calendarMonthSummary.textContent =
            visibleMonthCount === 1
                ? '1 scheduled appointment'
                : (
                    visibleMonthCount +
                    ' scheduled appointments'
                );

        let html = '';

        for (let index = 0; index < 42; index += 1) {
            const cellDate =
                new Date(
                    gridStart.getFullYear(),
                    gridStart.getMonth(),
                    gridStart.getDate() + index
                );

            const dateKey =
                localDateKey(cellDate);

            const outside =
                cellDate.getMonth() !== month;

            const past =
                dateKey < todayKey;

            const appointments =
                schedulesForDate(dateKey);

            const classes = ['calendar-day'];

            if (outside) {
                classes.push('is-outside');

                if (cellDate < visibleMonth) {
                    classes.push('is-previous-month');
                } else {
                    classes.push('is-next-month');
                }
            }
            if (past) classes.push('is-past');
            if (dateKey === todayKey) {
                classes.push('is-today');
            }
            if (
                dateKey === selectedDateKey &&
                !outside
            ) {
                classes.push('is-selected');
            }

            const previews =
                appointments.slice(0, 3)
                    .map(function (appointment) {
                        return (
                            '<span class="calendar-appointment-preview">' +
                                escapeHtml(
                                    appointment.patientName ||
                                    'Unknown Patient'
                                ) +
                            '</span>'
                        );
                    }).join('');

            const hidden =
                appointments.length -
                Math.min(appointments.length, 3);

            html +=
                '<button type="button" class="' +
                    classes.join(' ') +
                    '" data-date="' +
                    dateKey +
                    '" ' +
                    (outside ? 'disabled' : '') +
                '>' +

                    '<span class="calendar-day__header">' +
                        '<span class="calendar-day__number">' +
                            cellDate.getDate() +
                        '</span>' +

                        (
                            appointments.length
                                ? (
                                    '<span class="calendar-day__count">' +
                                        appointments.length +
                                        (
                                            appointments.length === 1
                                                ? ' appt'
                                                : ' appts'
                                        ) +
                                    '</span>'
                                )
                                : ''
                        ) +
                    '</span>' +

                    '<span class="calendar-day__appointments">' +
                        previews +
                        (
                            hidden > 0
                                ? (
                                    '<span class="calendar-more">+' +
                                        hidden +
                                        ' more</span>'
                                )
                                : ''
                        ) +
                    '</span>' +
                '</button>';
        }

        calendarGrid.innerHTML = html;

        calendarGrid
            .querySelectorAll(
                '.calendar-day:not(:disabled)'
            )
            .forEach(function (button) {
                button.addEventListener(
                    'click',
                    function () {
                        selectedDateKey =
                            this.dataset.date;

                        renderCalendar();
                        renderSidebar(
                            selectedDateKey
                        );

                        if (shouldUseSlideDrawer()) {
                            openDrawer();
                        }
                    }
                );
            });

        renderSidebar(selectedDateKey);
    }

    function loadSchedules(
        showLoading,
        forceRender
    ) {
        if (scheduleRequestRunning) {
            return Promise.resolve();
        }

        scheduleRequestRunning = true;

        if (showLoading) {
            calendarGrid.innerHTML =
                '<div class="calendar-loading">' +
                    'Loading scheduled appointments...' +
                '</div>';
        }

        // Unchanged appointments are answered with 304 (cached copy reused).
        const request = window.AccucheckLive
            ? AccucheckLive.getJson('/api/schedules').then(function (result) {
                // A copy: the page may edit appointments in place.
                return JSON.parse(JSON.stringify(result.data));
            })
            : fetch('/api/schedules', { cache: 'no-store' }).then(function (response) {
                if (!response.ok) {
                    throw new Error('Could not load scheduled appointments.');
                }
                return response.json();
            });

        return request
            .then(function (data) {
                const normalized =
                    Array.isArray(data) ? data : [];

                const snapshot =
                    JSON.stringify(normalized);

                if (
                    snapshot === lastScheduleSnapshot &&
                    !showLoading &&
                    !forceRender
                ) {
                    return;
                }

                lastScheduleSnapshot = snapshot;
                schedules = normalized;
                renderCalendar();
            })
            .catch(function (error) {
                console.error(
                    'Schedule loading failed:',
                    error
                );

                if (showLoading) {
                    calendarGrid.innerHTML =
                        '<div class="calendar-error">' +
                            'The schedule could not be loaded. ' +
                            'Check the Python server and try again.' +
                        '</div>';
                }
            })
            .finally(function () {
                scheduleRequestRunning = false;
            });
    }

    scheduledPatientList.addEventListener(
        'click',
        function (event) {
            const actionButton =
                event.target.closest('[data-action]');

            if (actionButton) {
                event.preventDefault();
                event.stopPropagation();

                openAppointmentPanel(
                    actionButton.dataset.appointmentId,
                    actionButton.dataset.action === 'edit'
                );
                return;
            }

            const card =
                event.target.closest(
                    '.scheduled-patient-card'
                );

            if (card) {
                openAppointmentPanel(
                    card.dataset.appointmentId,
                    false
                );
            }
        }
    );

    scheduledPatientList.addEventListener(
        'keydown',
        function (event) {
            if (
                event.key !== 'Enter' &&
                event.key !== ' '
            ) {
                return;
            }

            const card =
                event.target.closest(
                    '.scheduled-patient-card'
                );

            if (
                card &&
                !event.target.closest('[data-action]')
            ) {
                event.preventDefault();

                openAppointmentPanel(
                    card.dataset.appointmentId,
                    false
                );
            }
        }
    );

    document.addEventListener(
        'click',
        function (event) {
            const previewButton =
                event.target.closest(
                    '.appointment-lab-row[data-lab-url], ' +
                    '.appointment-edit-lab-preview'
                );

            if (previewButton) {
                event.preventDefault();
                event.stopPropagation();

                openLaboratoryPdf(
                    previewButton.dataset.labUrl,
                    previewButton.dataset.labTitle
                );
            }
        }
    );

    if (appointmentEditLaboratoryList) {
        appointmentEditLaboratoryList.addEventListener(
            'click',
            function (event) {
                const deleteButton =
                    event.target.closest(
                        '.appointment-edit-lab-delete'
                    );

                if (!deleteButton) return;

                event.preventDefault();

                openDeleteLaboratoryModal(
                    deleteButton.dataset.labId
                );
            }
        );
    }

    if (appointmentLabAddBtn) {
        appointmentLabAddBtn.addEventListener(
            'click',
            function () {
                appointmentLabFileInput.click();
            }
        );
    }

    if (appointmentLabFileInput) {
        appointmentLabFileInput.addEventListener(
            'change',
            function () {
                const selectedFiles =
                    Array.prototype.slice.call(
                        appointmentLabFileInput.files ||
                        []
                    );

                appointmentLabFileInput.value = '';

                selectedFiles.forEach(function (file) {
                    const pendingItem = {
                        localId:
                            'schedule-lab-' +
                            Date.now() +
                            '-' +
                            Math.random()
                                .toString(16)
                                .slice(2),

                        name: file.name,
                        status: 'processing',
                        dataUrl: '',
                        errorMessage: ''
                    };

                    pendingLaboratoryFiles.push(
                        pendingItem
                    );

                    renderPendingLaboratoryFiles();

                    if (
                        file.size >
                        MAX_LAB_FILE_BYTES
                    ) {
                        pendingItem.status = 'error';
                        pendingItem.errorMessage =
                            'File exceeds the 15 MB limit.';

                        renderPendingLaboratoryFiles();
                        return;
                    }

                    convertFileToPdfDataUrl(
                        file,
                        function (error, dataUrl) {
                            if (error) {
                                pendingItem.status =
                                    'error';

                                pendingItem.errorMessage =
                                    error;
                            } else {
                                pendingItem.status =
                                    'ready';

                                pendingItem.dataUrl =
                                    dataUrl;
                            }

                            renderPendingLaboratoryFiles();
                        }
                    );
                });
            }
        );
    }


    if (calendarPreviousBtn) {
        calendarPreviousBtn.addEventListener(
            'click',
            function () {
                visibleMonth =
                    new Date(
                        visibleMonth.getFullYear(),
                        visibleMonth.getMonth() - 1,
                        1
                    );

                renderCalendar();
            }
        );
    }

    if (calendarNextBtn) {
        calendarNextBtn.addEventListener(
            'click',
            function () {
                visibleMonth =
                    new Date(
                        visibleMonth.getFullYear(),
                        visibleMonth.getMonth() + 1,
                        1
                    );

                renderCalendar();
            }
        );
    }

    if (calendarTodayBtn) {
        calendarTodayBtn.addEventListener(
            'click',
            function () {
                const today = new Date();

                visibleMonth =
                    new Date(
                        today.getFullYear(),
                        today.getMonth(),
                        1
                    );

                selectedDateKey =
                    localDateKey(today);

                renderCalendar();

                if (isMobileLayout()) {
                    openDrawer();
                }
            }
        );
    }

    if (openScheduleDrawerBtn) {
        openScheduleDrawerBtn.addEventListener(
            'click',
            openDrawer
        );
    }

    if (closeScheduleDrawerBtn) {
        closeScheduleDrawerBtn.addEventListener(
            'click',
            closeDrawer
        );
    }

    if (scheduleDrawerOverlay) {
        scheduleDrawerOverlay.addEventListener(
            'click',
            closeDrawer
        );
    }

    if (closeAppointmentBtn) {
        closeAppointmentBtn.addEventListener(
            'click',
            function (event) {
                event.stopPropagation();
                closeAppointmentPanel();
            }
        );
    }

    if (editAppointmentBtn) {
        editAppointmentBtn.addEventListener(
            'click',
            function (event) {
                event.stopPropagation();
                openAppointmentEditPanel();
            }
        );
    }

    if (closeAppointmentEditBtn) {
        closeAppointmentEditBtn.addEventListener(
            'click',
            function (event) {
                event.stopPropagation();
                cancelAppointmentEditWithToast();
            }
        );
    }

    if (cancelAppointmentEditBtn) {
        cancelAppointmentEditBtn.addEventListener(
            'click',
            cancelAppointmentEditWithToast
        );
    }

    if (cancelAppointmentBtn) cancelAppointmentBtn.addEventListener('click', function () {
        const selected = appointmentById(selectedAppointmentId);
        if (selected && isPastClinicAppointment(selected)) return;
        openCancelAppointmentModal();
    });
    if (keepAppointmentBtn) keepAppointmentBtn.addEventListener('click', closeCancelAppointmentModal);
    if (confirmCancelAppointmentBtn) confirmCancelAppointmentBtn.addEventListener('click', cancelSelectedAppointment);
    if (cancelAppointmentOverlay) cancelAppointmentOverlay.addEventListener('click', function(event){ if(event.target === cancelAppointmentOverlay) closeCancelAppointmentModal(); });

    if (appointmentEditForm) {
        appointmentEditForm.addEventListener(
            'submit',
            saveAppointment
        );
    }

    if (cancelScheduleLabDeleteBtn) {
        cancelScheduleLabDeleteBtn.addEventListener(
            'click',
            closeDeleteLaboratoryModal
        );
    }

    if (confirmScheduleLabDeleteBtn) {
        confirmScheduleLabDeleteBtn.addEventListener(
            'click',
            deleteLaboratoryFile
        );
    }

    if (closeScheduleLabPdfBtn) {
        closeScheduleLabPdfBtn.addEventListener(
            'click',
            closeLaboratoryPdf
        );
    }

    appointmentOverlay.addEventListener(
        'click',
        function (event) {
            if (event.target === appointmentOverlay) {
                closeAppointmentPanel();
            }
        }
    );

    appointmentEditOverlay.addEventListener(
        'click',
        function (event) {
            if (
                event.target ===
                appointmentEditOverlay
            ) {
                closeAppointmentEditPanel(true);
            }
        }
    );

    scheduleLabDeleteOverlay.addEventListener(
        'click',
        function (event) {
            if (
                event.target ===
                scheduleLabDeleteOverlay
            ) {
                closeDeleteLaboratoryModal();
            }
        }
    );

    scheduleLabPdfOverlay.addEventListener(
        'click',
        function (event) {
            if (
                event.target ===
                scheduleLabPdfOverlay
            ) {
                closeLaboratoryPdf();
            }
        }
    );

    document.addEventListener(
        'keydown',
        function (event) {
            if (event.key !== 'Escape') return;

            if (
                scheduleLabPdfOverlay.classList.contains(
                    'is-open'
                )
            ) {
                closeLaboratoryPdf();
                return;
            }

            if (
                scheduleLabDeleteOverlay.classList.contains(
                    'is-open'
                )
            ) {
                closeDeleteLaboratoryModal();
                return;
            }

            if (
                appointmentEditOverlay.classList.contains(
                    'is-open'
                )
            ) {
                closeAppointmentEditPanel(true);
                return;
            }

            if (
                appointmentOverlay.classList.contains(
                    'is-open'
                )
            ) {
                closeAppointmentPanel();
            }
        }
    );

    window.addEventListener(
        'resize',
        function () {
            if (!isMobileLayout()) {
                closeDrawer();
            }
        }
    );

    // Refresh immediately when a patient is deleted from another tab.
    // The regular polling below keeps separate devices synchronized too.
    window.addEventListener(
        'storage',
        function (event) {
            if (
                event.key === 'accucheck:schedules-changed' &&
                event.newValue
            ) {
                lastScheduleSnapshot = '';
                loadSchedules(false, true);
            }
        }
    );

    document.addEventListener('dashboard:schedule-tab-opened', function () {
        loadSchedules(false, true);
    });

    loadSchedules(true);

    // Changes from another LAN device arrive as live events
    // (js/live-sync.js) instead of polling every 2 seconds. Patient changes
    // matter too: appointments show the patient's current name and photo.
    if (window.AccucheckLive) {
        AccucheckLive.on('schedules_changed', function () { loadSchedules(false); }, { debounce: 50 });
        AccucheckLive.on('patient_changed', function () { loadSchedules(false); }, { debounce: 300 });
        AccucheckLive.onSync(function () { loadSchedules(false); });
    } else {
        setInterval(function () { loadSchedules(false); }, 30000);
    }
});



/* Patient image full-size preview. */
document.addEventListener('DOMContentLoaded', function () {
    let lightbox = document.getElementById('patientPhotoLightbox');

    if (!lightbox) {
        lightbox = document.createElement('div');
        lightbox.id = 'patientPhotoLightbox';
        lightbox.className = 'patient-photo-lightbox';
        lightbox.setAttribute('aria-hidden', 'true');
        lightbox.innerHTML =
            '<div class="patient-photo-lightbox__dialog" role="dialog" aria-modal="true" aria-label="Patient photo preview">' +
                '<button type="button" class="patient-photo-lightbox__close" aria-label="Close patient photo">&times;</button>' +
                '<img class="patient-photo-lightbox__image" src="" alt="Patient photo">' +
            '</div>';
        document.body.appendChild(lightbox);
    }

    const previewImage = lightbox.querySelector('.patient-photo-lightbox__image');
    const closeButton = lightbox.querySelector('.patient-photo-lightbox__close');

    function closePatientPhoto() {
        lightbox.classList.remove('is-open');
        lightbox.setAttribute('aria-hidden', 'true');
        window.setTimeout(function () {
            if (!lightbox.classList.contains('is-open')) {
                previewImage.src = '';
            }
        }, 220);
    }

    function openPatientPhoto(sourceImage) {
        if (!sourceImage || !sourceImage.src) return;
        previewImage.src = sourceImage.currentSrc || sourceImage.src;
        previewImage.alt = sourceImage.alt || 'Patient photo';
        lightbox.classList.add('is-open');
        lightbox.setAttribute('aria-hidden', 'false');
        closeButton.focus();
    }

    document.addEventListener('click', function (event) {
        const image = event.target.closest(
            '.appointment-profile-avatar img, ' +
            '.queue-details__avatar img, ' +
            '.queue-card__avatar'
        );

        if (!image || image.tagName !== 'IMG') return;

        event.preventDefault();
        event.stopPropagation();
        image.classList.add('patient-photo-zoom-target');
        openPatientPhoto(image);
    }, true);

    document.addEventListener('mouseover', function (event) {
        const image = event.target.closest(
            '.appointment-profile-avatar img, ' +
            '.queue-details__avatar img, ' +
            '.queue-card__avatar'
        );
        if (image && image.tagName === 'IMG') {
            image.classList.add('patient-photo-zoom-target');
            image.title = 'Click to enlarge patient photo';
        }
    });

    closeButton.addEventListener('click', closePatientPhoto);
    lightbox.addEventListener('click', function (event) {
        if (event.target === lightbox) closePatientPhoto();
    });
    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && lightbox.classList.contains('is-open')) {
            closePatientPhoto();
        }
    });
});
