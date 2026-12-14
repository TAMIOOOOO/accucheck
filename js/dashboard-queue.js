document.addEventListener('DOMContentLoaded', function () {

    const queueTab =
        document.getElementById(
            'dashboardQueueTab'
        );

    const scheduleTab =
        document.getElementById(
            'dashboardScheduleTab'
        );

    const queuePanel =
        document.getElementById(
            'dashboardQueuePanel'
        );

    const schedulePanel =
        document.getElementById(
            'dashboardSchedulePanel'
        );

    const dashboardWorkspace =
        document.querySelector(
            '.dashboard-workspace'
        );

    let dashboardTabTransitionTimer = null;
    let activeDashboardTabName = '';

    const dashboardQueueList =
        document.getElementById(
            'dashboardQueueList'
        );

    const noShowConfirmOverlay =
        document.getElementById(
            'noShowConfirmOverlay'
        );

    const cancelNoShowBtn =
        document.getElementById(
            'cancelNoShowBtn'
        );

    const confirmNoShowBtn =
        document.getElementById(
            'confirmNoShowBtn'
        );

    const queueDetailsOverlay =
        document.getElementById(
            'queueDetailsOverlay'
        );

    const closeQueueDetailsBtn =
        document.getElementById(
            'closeQueueDetailsBtn'
        );

    const queueEditOverlay =
        document.getElementById(
            'queueEditOverlay'
        );

    const closeQueueEditBtn =
        document.getElementById(
            'closeQueueEditBtn'
        );

    const queueDetailsEditMode =
        document.getElementById(
            'queueDetailsEditMode'
        );

    const editQueueDetailsBtn =
        document.getElementById(
            'editQueueDetailsBtn'
        );

    const cancelEditQueueBtn =
        document.getElementById(
            'cancelEditQueueBtn'
        );

    const saveEditQueueBtn =
        document.getElementById(
            'saveEditQueueBtn'
        );

    const editChiefComplaintInput =
        document.getElementById(
            'editChiefComplaint'
        );

    const editWeightInput =
        document.getElementById(
            'editWeight'
        );

    const editBPInput =
        document.getElementById(
            'editBP'
        );

    const editPulseInput =
        document.getElementById(
            'editPulse'
        );

    const editTempInput =
        document.getElementById(
            'editTemp'
        );

    const queueEditStatusMessage =
        document.getElementById(
            'queueEditStatusMessage'
        );

    const queueEditLabList =
        document.getElementById(
            'queueEditLabList'
        );

    const queueEditLabPending =
        document.getElementById(
            'queueEditLabPending'
        );

    const editLabAddBtn =
        document.getElementById(
            'editLabAddBtn'
        );

    const editLabFileInput =
        document.getElementById(
            'editLabFileInput'
        );

    const labPdfOverlay =
        document.getElementById(
            'labPdfOverlay'
        );

    const closeLabPdfBtn =
        document.getElementById(
            'closeLabPdfBtn'
        );

    const labPdfTitle =
        document.getElementById(
            'labPdfTitle'
        );

    const labPdfFrame =
        document.getElementById(
            'labPdfFrame'
        );

    const removeLabConfirmOverlay =
        document.getElementById(
            'removeLabConfirmOverlay'
        );

    const cancelRemoveLabBtn =
        document.getElementById(
            'cancelRemoveLabBtn'
        );

    const confirmRemoveLabBtn =
        document.getElementById(
            'confirmRemoveLabBtn'
        );

    const nurseWorkstation =
        (
            window.location.hostname ===
                'localhost' ||
            window.location.hostname ===
                '127.0.0.1' ||
            window.location.hostname ===
                '::1'
        );

    if (
        !queueTab ||
        !scheduleTab ||
        !queuePanel ||
        !schedulePanel ||
        !dashboardQueueList
    ) {
        return;
    }

    let lastQueueSnapshot = '';
    let pendingRemovalId = null;
    let queueRequestRunning = false;

    let noShowTargetId = null;
    let noShowTargetCard = null;
    let noShowSubmitting = false;

    let latestQueueEntries = [];
    let currentPanelEntryId = null;

    let editModeEntry = null;
    let editSubmitting = false;
    let pendingEditLabFiles = [];

    let removeLabTargetId = null;
    let removeLabSubmitting = false;

    const MAX_EDIT_LAB_FILE_BYTES = 15 * 1024 * 1024;

    /* ==========================================
       DASHBOARD TABS
    ========================================== */

    function activateDashboardTab(tabName) {
        const queueIsActive = tabName === 'queue';
        const incomingPanel = queueIsActive
            ? queuePanel
            : schedulePanel;
        const outgoingPanel = queueIsActive
            ? schedulePanel
            : queuePanel;

        if (activeDashboardTabName === tabName) {
            return;
        }

        if (dashboardTabTransitionTimer) {
            window.clearTimeout(dashboardTabTransitionTimer);
            dashboardTabTransitionTimer = null;
        }

        queueTab.classList.toggle('is-active', queueIsActive);
        scheduleTab.classList.toggle('is-active', !queueIsActive);

        queueTab.setAttribute(
            'aria-selected',
            queueIsActive ? 'true' : 'false'
        );

        scheduleTab.setAttribute(
            'aria-selected',
            queueIsActive ? 'false' : 'true'
        );

        if (dashboardWorkspace) {
            dashboardWorkspace.classList.toggle(
                'is-queue-theme',
                queueIsActive
            );

            dashboardWorkspace.classList.toggle(
                'is-schedule-theme',
                !queueIsActive
            );
        }

        const firstActivation = !activeDashboardTabName;
        activeDashboardTabName = tabName;

        if (firstActivation) {
            queuePanel.hidden = !queueIsActive;
            schedulePanel.hidden = queueIsActive;

            queuePanel.classList.toggle('is-active', queueIsActive);
            schedulePanel.classList.toggle('is-active', !queueIsActive);

            incomingPanel.classList.remove('is-entering', 'is-leaving');

            if (queueIsActive) {
                lastQueueSnapshot = '';
                loadDashboardQueue();
            }

            return;
        }

        incomingPanel.hidden = false;
        incomingPanel.classList.remove('is-leaving', 'is-entering');
        void incomingPanel.offsetWidth;
        incomingPanel.classList.add('is-entering');

        outgoingPanel.classList.remove('is-entering');
        outgoingPanel.classList.add('is-leaving');

        window.requestAnimationFrame(function () {
            incomingPanel.classList.add('is-active');
            outgoingPanel.classList.remove('is-active');
        });

        dashboardTabTransitionTimer = window.setTimeout(function () {
            outgoingPanel.hidden = true;
            outgoingPanel.classList.remove('is-leaving');

            incomingPanel.classList.remove('is-entering');
            dashboardTabTransitionTimer = null;
        }, 320);

        if (queueIsActive) {
            lastQueueSnapshot = '';
            loadDashboardQueue();
        } else {
            document.dispatchEvent(
                new CustomEvent('dashboard:schedule-tab-opened')
            );
        }
    }

    queueTab.addEventListener(
        'click',
        function () {
            activateDashboardTab(
                'queue'
            );
        }
    );

    scheduleTab.addEventListener(
        'click',
        function () {
            activateDashboardTab(
                'schedule'
            );
        }
    );

    /*
       Queue is selected by default whenever
       dashboard.html is opened.
    */
    activateDashboardTab(
        'queue'
    );

    /* ==========================================
       HELPER FUNCTIONS
    ========================================== */

    function escapeHtml(
        value
    ) {

        const div =
            document.createElement(
                'div'
            );

        div.textContent =
            value === null ||
            value === undefined
                ? ''
                : String(value);

        return div.innerHTML;
    }

    function formatTime(
        isoString
    ) {

        if (!isoString) {
            return '';
        }

        const date =
            new Date(isoString);

        if (
            Number.isNaN(
                date.getTime()
            )
        ) {
            return '';
        }

        return date.toLocaleTimeString(
            'en-US',
            {
                hour:'numeric',
                minute:'2-digit'
            }
        );
    }

    function formatDate(
        isoString
    ) {

        if (!isoString) {
            return '';
        }

        const date =
            new Date(isoString);

        if (
            Number.isNaN(
                date.getTime()
            )
        ) {
            return '';
        }

        return date.toLocaleDateString(
            'en-US',
            {
                month:'long',
                day:'numeric',
                year:'numeric'
            }
        );
    }

    function formatVitalValue(
        rawValue
    ) {

        if (
            rawValue === null ||
            rawValue === undefined
        ) {
            return '';
        }

        const value =
            String(rawValue).trim();

        if (
            !value ||
            value.toLowerCase() === 'undefined' ||
            value.toLowerCase() === 'null' ||
            value.toLowerCase() === 'nan'
        ) {
            return '';
        }

        return value;
    }

    function getQueueNumber(
        entryId
    ) {

        const waiting =
            latestQueueEntries
                .filter(function (entry) {
                    return entry.status === 'waiting';
                })
                .sort(function (first, second) {
                    return (
                        Number(first.sortOrder || 0) -
                        Number(second.sortOrder || 0)
                    );
                });

        const index =
            waiting.findIndex(function (entry) {
                return entry.id === entryId;
            });

        return index === -1 ? null : index + 1;
    }

    /* ==========================================
       CHANGE QUEUE STATUS
    ========================================== */

    function updateStatus(
        entryId,
        status,
        cardElement
    ) {

        if (pendingRemovalId) {
            return;
        }

        /*
           The nurse workstation may mark No-Show,
           but only the doctor may complete a
           consultation.
        */
        if (
            nurseWorkstation &&
            status === 'completed'
        ) {
            return;
        }

        pendingRemovalId =
            entryId;

        cardElement.classList.add(
            'is-removing'
        );

        /*
           Wait for the pop-out animation before
           changing the entry on the server.
        */
        setTimeout(
            function () {

                fetch(
                    '/api/queue/' +
                    encodeURIComponent(
                        entryId
                    ),
                    {
                        method:'PATCH',

                        headers:{
                            'Content-Type':
                                'application/json'
                        },

                        body:JSON.stringify({
                            status:status
                        }),

                        cache:'no-store'
                    }
                )
                    .then(
                        function (
                            response
                        ) {

                            if (
                                !response.ok
                            ) {
                                throw new Error(
                                    'Queue update failed with status ' +
                                    response.status
                                );
                            }

                            pendingRemovalId =
                                null;

                            lastQueueSnapshot =
                                '';

                            loadDashboardQueue();
                        }
                    )
                    .catch(
                        function (
                            error
                        ) {

                            console.error(
                                'Failed to update dashboard queue:',
                                error
                            );

                            pendingRemovalId =
                                null;

                            cardElement
                                .classList
                                .remove(
                                    'is-removing'
                                );
                        }
                    );

            },
            300
        );
    }

    /* ==========================================
       NO SHOW CONFIRMATION MODAL
    ========================================== */

    function openNoShowModal(entryId, cardElement) {

        if (!noShowConfirmOverlay) {
            return;
        }

        noShowTargetId = entryId;
        noShowTargetCard = cardElement;

        noShowConfirmOverlay.classList.remove('is-closing');
        noShowConfirmOverlay.classList.add('is-open');
    }

    function closeNoShowModal() {

        if (!noShowConfirmOverlay) {
            return;
        }

        noShowConfirmOverlay.classList.add('is-closing');
        noShowConfirmOverlay.classList.remove('is-open');

        setTimeout(function () {
            noShowConfirmOverlay.classList.remove('is-closing');
        }, 250);

        noShowTargetId = null;
        noShowTargetCard = null;
    }

    if (cancelNoShowBtn) {
        cancelNoShowBtn.addEventListener('click', function () {
            closeNoShowModal();
        });
    }

    if (noShowConfirmOverlay) {
        noShowConfirmOverlay.addEventListener('click', function (event) {
            if (event.target === noShowConfirmOverlay) {
                closeNoShowModal();
            }
        });
    }

    document.addEventListener('keydown', function (event) {
        if (
            event.key === 'Escape' &&
            noShowConfirmOverlay &&
            noShowConfirmOverlay.classList.contains('is-open')
        ) {
            closeNoShowModal();
        }
    });

    if (confirmNoShowBtn) {
        confirmNoShowBtn.addEventListener('click', function () {

            if (noShowSubmitting) {
                return;
            }

            if (!noShowTargetId || !noShowTargetCard) {
                closeNoShowModal();
                return;
            }

            noShowSubmitting = true;
            confirmNoShowBtn.disabled = true;

            const targetId = noShowTargetId;
            const targetCard = noShowTargetCard;

closeNoShowModal();

            updateStatus(targetId, 'noshow', targetCard);

            setTimeout(function () {
                noShowSubmitting = false;
                confirmNoShowBtn.disabled = false;
            }, 350);
        });
    }

    /* ==========================================
       QUEUE DETAILS PANEL
    ========================================== */

    function buildLabResultsHtml(entry) {

        const labs =
            Array.isArray(entry.laboratoryResults)
                ? entry.laboratoryResults
                : (
                    entry.laboratoryResult
                        ? [entry.laboratoryResult]
                        : []
                );

        const validLabs =
            labs.filter(function (lab) {
                return lab && lab.url;
            });

        if (validLabs.length === 0) {
            return (
                '<p class="queue-details-lab-empty">' +
                    'No laboratory result uploaded for this consultation.' +
                '</p>'
            );
        }

        return validLabs.map(function (lab) {

            const cacheBustedUrl =
                lab.url +
                (
                    lab.url.indexOf('?') === -1
                        ? '?v='
                        : '&v='
                ) +
                encodeURIComponent(
                    entry.actionAt ||
                    entry.queuedAt ||
                    ''
                );

            return (
                '<button type="button" ' +
                    'class="queue-details-lab" ' +
                    'data-lab-url="' +
                    escapeHtml(cacheBustedUrl) +
                    '" data-lab-title="' +
                    escapeHtml(
                        lab.title ||
                        'Laboratory Result'
                    ) +
                    '" aria-label="Open ' +
                    escapeHtml(
                        lab.title ||
                        'Laboratory Result'
                    ) +
                    '">' +
                    '<span class="queue-details-lab__icon" aria-hidden="true">' +
                        '<span class="icon icon--laboratory"></span>' +
                    '</span>' +
                    '<span class="queue-details-lab__title">' +
                        escapeHtml(
                            lab.title ||
                            'Laboratory Result'
                        ) +
                    '</span>' +
                    '<span class="queue-details-lab__open" aria-hidden="true">›</span>' +
                '</button>'
            );
        }).join('');
    }

    function setText(elementId, value) {
        const el = document.getElementById(elementId);
        if (el) {
            el.textContent = value;
        }
    }

    function setVital(elementId, value) {
        const el = document.getElementById(elementId);
        if (!el) {
            return;
        }
        if (value) {
            el.textContent = value;
            el.classList.remove('is-empty');
        } else {
            el.textContent = 'Not provided';
            el.classList.add('is-empty');
        }
    }

    function fillQueueDetailsPanel(entry) {

        const storedVitals = entry.vitals || {};
        const vitals = {
            weight: storedVitals.weight || entry.weight || '',
            bloodPressure: storedVitals.bloodPressure || entry.bloodPressure || '',
            pulseRate: storedVitals.pulseRate || entry.pulseRate || '',
            temperature: storedVitals.temperature || entry.temperature || ''
        };

        const statusLabel =
            entry.status === 'completed'
                ? 'Completed'
                : entry.status === 'noshow'
                    ? 'No Show'
                    : entry.status === 'in_consultation'
                        ? 'In Consultation'
                        : 'Waiting';

        const statusClass =
            entry.status === 'completed'
                ? 'queue-details__status--completed'
                : entry.status === 'noshow'
                    ? 'queue-details__status--noshow'
                    : entry.status === 'in_consultation'
                        ? 'queue-details__status--consulting'
                        : 'queue-details__status--waiting';

        setText(
            'queueDetailsPatientName',
            entry.patientName || 'Unknown Patient'
        );

        const statusEl =
            document.getElementById(
                'queueDetailsStatus'
            );

        if (statusEl) {
            statusEl.textContent = statusLabel;
            statusEl.className =
                'queue-details__status ' + statusClass;
        }

        if (editQueueDetailsBtn) {
            const canEditQueueDetails = entry.status === 'waiting';
            editQueueDetailsBtn.disabled = !canEditQueueDetails;
            editQueueDetailsBtn.setAttribute(
                'aria-disabled',
                canEditQueueDetails ? 'false' : 'true'
            );
            editQueueDetailsBtn.title = canEditQueueDetails
                ? 'Edit Queue Details'
                : 'Queue details cannot be edited during consultation';
        }

        setText(
            'queueDetailsPatientId',
            entry.patientId || 'Not provided'
        );

        const queueNumber = getQueueNumber(entry.id);

        setText(
            'queueDetailsQueueNumber',
            queueNumber
                ? ('#' + queueNumber)
                : 'Not applicable'
        );

        setText(
            'queueDetailsDateAdded',
            formatDate(entry.queuedAt) || 'Not provided'
        );

        setText(
            'queueDetailsTimeAdded',
            formatTime(entry.queuedAt) || 'Not provided'
        );

        setText(
            'queueDetailsChiefComplaint',
            entry.chiefComplaint &&
            entry.chiefComplaint.trim()
                ? entry.chiefComplaint
                : 'No chief complaint provided.'
        );

        setVital('queueDetailsWeight', formatVitalValue(vitals.weight));
        setVital('queueDetailsBP', formatVitalValue(vitals.bloodPressure));
        setVital('queueDetailsPulse', formatVitalValue(vitals.pulseRate));
        setVital('queueDetailsTemp', formatVitalValue(vitals.temperature));

        const labContainer =
            document.getElementById(
                'queueDetailsLabResults'
            );

        if (labContainer) {
            labContainer.innerHTML =
                buildLabResultsHtml(entry);
        }
    }

    function buildAvatarHtml(entry) {

        if (entry.patientPhoto) {
            return (
                '<img src="' +
                    escapeHtml(entry.patientPhoto) +
                    '" alt="">'
            );
        }

        const initial =
            (entry.patientName || '?')
                .charAt(0)
                .toUpperCase();

        return escapeHtml(initial);
    }

    function openQueueEditPanel() {
        if (!queueEditOverlay) {
            return;
        }

        queueDetailsOverlay.classList.add('is-closing');
        queueDetailsOverlay.classList.remove('is-open');

        setTimeout(function () {
            queueDetailsOverlay.classList.remove('is-closing');
        }, 250);

        queueEditOverlay.classList.remove('is-open', 'is-closing');
        void queueEditOverlay.offsetWidth;
        queueEditOverlay.classList.add('is-open');

        document.body.style.overflow = 'hidden';
    }

    function closeQueueEditPanel(reopenDetails) {
        if (!queueEditOverlay) {
            return;
        }

        queueEditOverlay.classList.add('is-closing');
        queueEditOverlay.classList.remove('is-open');

        setTimeout(function () {
            queueEditOverlay.classList.remove('is-closing');
        }, 250);

        pendingEditLabFiles = [];

        if (reopenDetails && currentPanelEntryId) {
            const entry =
                latestQueueEntries.find(function (item) {
                    return item.id === currentPanelEntryId;
                });

            if (entry) {
                fillQueueDetailsPanel(entry);

                setTimeout(function () {
                    queueDetailsOverlay.classList.remove('is-closing');
                    queueDetailsOverlay.classList.add('is-open');
        document.body.style.overflow = 'hidden';
                }, 80);

                return;
            }
        }

        document.body.style.overflow = '';
    }

    function openQueueDetailsPanel(entryId) {

        if (!queueDetailsOverlay) {
            return;
        }

        const entry =
            latestQueueEntries.find(
                function (item) {
                    return item.id === entryId;
                }
            );

        if (!entry) {
            return;
        }

        currentPanelEntryId = entryId;

        fillQueueDetailsPanel(entry);

        const avatarEl =
            document.getElementById(
                'queueDetailsAvatar'
            );

        if (avatarEl) {
            avatarEl.innerHTML =
                buildAvatarHtml(entry);
        }

        queueDetailsOverlay.classList.remove('is-open', 'is-closing');
        void queueDetailsOverlay.offsetWidth;
        queueDetailsOverlay.classList.add('is-open');
        document.body.style.overflow = 'hidden';
    }

    function closeQueueDetailsPanel() {

        if (!queueDetailsOverlay) {
            return;
        }

        queueDetailsOverlay.classList.add('is-closing');
        queueDetailsOverlay.classList.remove('is-open');

        setTimeout(function () {
            queueDetailsOverlay.classList.remove('is-closing');
        }, 250);

        currentPanelEntryId = null;
        pendingEditLabFiles = [];
        document.body.style.overflow = '';
    }

    /* ==========================================
       EDIT QUEUE DETAILS
    ========================================== */

    function showEditError(message) {
        if (!queueEditStatusMessage) return;
        queueEditStatusMessage.textContent = message;
        queueEditStatusMessage.hidden = false;
        queueEditStatusMessage.className =
            'queue-edit__status queue-edit__status--error';
    }

    function showEditSuccess(message) {
        if (!queueEditStatusMessage) return;
        queueEditStatusMessage.textContent = message;
        queueEditStatusMessage.hidden = false;
        queueEditStatusMessage.className =
            'queue-edit__status queue-edit__status--success';
    }

    function hideEditMessages() {
        if (!queueEditStatusMessage) return;
        queueEditStatusMessage.hidden = true;
    }

    function isReasonableNumericVital(value, min, max) {

        if (!value) {
            return true;
        }

        const match =
            String(value)
                .trim()
                .match(/^(\d{1,3}(?:\.\d{1,2})?)/);

        if (!match) {
            return false;
        }

        const number = parseFloat(match[1]);

        return (
            !Number.isNaN(number) &&
            number >= min &&
            number <= max
        );
    }

    function isValidBloodPressure(value) {

        if (!value) {
            return true;
        }

        return /^\d{2,3}\s*\/\s*\d{2,3}$/.test(
            String(value).trim()
        );
    }

    function validateEditForm() {

        const chiefComplaint =
            editChiefComplaintInput
                ? editChiefComplaintInput.value.trim()
                : '';

        if (!chiefComplaint) {
            return 'Chief Complaint is required.';
        }

        const weight = editWeightInput ? editWeightInput.value.trim() : '';
        const bp = editBPInput ? editBPInput.value.trim() : '';
        const pulse = editPulseInput ? editPulseInput.value.trim() : '';
        const temp = editTempInput ? editTempInput.value.trim() : '';

        if (!isReasonableNumericVital(weight, 1, 300)) {
            return 'Weight must be a reasonable numeric value (e.g. 65 kg).';
        }

        if (!isValidBloodPressure(bp)) {
            return 'Blood Pressure must be in the format 120/80.';
        }

        if (!isReasonableNumericVital(pulse, 20, 250)) {
            return 'Pulse Rate must be a reasonable numeric value (e.g. 72 bpm).';
        }

        if (!isReasonableNumericVital(temp, 25, 45)) {
            return 'Temperature must be a reasonable numeric value (e.g. 36.5 °C).';
        }

        return '';
    }

    function renderEditLabList() {

        if (!queueEditLabList || !editModeEntry) {
            return;
        }

        const labs =
            Array.isArray(editModeEntry.laboratoryResults)
                ? editModeEntry.laboratoryResults
                : [];

        if (labs.length === 0) {
            queueEditLabList.innerHTML =
                '<p class="queue-details-lab-empty">' +
                    'No laboratory result uploaded for this consultation.' +
                '</p>';
            return;
        }

        queueEditLabList.innerHTML =
            labs.map(function (lab) {
                return (
                    '<div class="queue-edit-lab-item">' +
                        '<span class="queue-edit-lab-item__title">' +
                            escapeHtml(
                                lab.title ||
                                'Laboratory Result'
                            ) +
                        '</span>' +
                        '<button type="button" ' +
                            'class="queue-edit-lab-item__remove" ' +
                            'data-lab-id="' +
                            escapeHtml(lab.id) +
                            '" aria-label="Remove this laboratory result">' +
                            '<span class="icon icon--delete"></span>' +
                        '</button>' +
                    '</div>'
                );
            }).join('');
    }

    function renderPendingEditLabFiles() {

        if (!queueEditLabPending) {
            return;
        }

        if (pendingEditLabFiles.length === 0) {
            queueEditLabPending.innerHTML = '';
            return;
        }

        queueEditLabPending.innerHTML =
            pendingEditLabFiles.map(function (item) {

                const statusText =
                    item.status === 'processing'
                        ? 'Preparing PDF...'
                        : item.status === 'uploading'
                            ? 'Uploading...'
                            : item.status === 'error'
                                ? (item.errorMessage || 'Could not process this file.')
                                : 'Ready — saves automatically';

                return (
                    '<div class="queue-edit-lab-pending">' +
                        '<span class="queue-edit-lab-pending__name">' +
                            escapeHtml(item.name) +
                        '</span>' +
                        '<span class="queue-edit-lab-pending__status ' +
                            'queue-edit-lab-pending__status--' +
                            item.status +
                        '">' +
                            escapeHtml(statusText) +
                        '</span>' +
                    '</div>'
                );
            }).join('');
    }

    function convertFileToPdfDataUrl(file, callback) {

        if (file.type === 'application/pdf') {

            const reader = new FileReader();

            reader.onload = function () {
                callback(null, reader.result);
            };

            reader.onerror = function () {
                callback('Could not read the PDF.', '');
            };

            reader.readAsDataURL(file);
            return;
        }

        if (file.type.startsWith('image/')) {

            const image = new Image();
            const imageUrl = URL.createObjectURL(file);

            image.onload = function () {
                try {
                    const canvas = document.createElement('canvas');

                    canvas.width = image.naturalWidth || image.width;
                    canvas.height = image.naturalHeight || image.height;

                    const context = canvas.getContext('2d');

                    context.fillStyle = '#FFFFFF';
                    context.fillRect(0, 0, canvas.width, canvas.height);
                    context.drawImage(image, 0, 0);

                    const imageData = canvas.toDataURL('image/jpeg', 0.92);

                    const jsPDF = window.jspdf && window.jspdf.jsPDF;

                    if (!jsPDF) {
                        throw new Error('PDF converter unavailable.');
                    }

                    const orientation =
                        canvas.width > canvas.height
                            ? 'landscape'
                            : 'portrait';

                    const pdf = new jsPDF({
                        orientation: orientation,
                        unit: 'mm',
                        format: 'a4'
                    });

                    const pageWidth = pdf.internal.pageSize.getWidth();
                    const pageHeight = pdf.internal.pageSize.getHeight();
                    const margin = 8;

                    const availableWidth = pageWidth - margin * 2;
                    const availableHeight = pageHeight - margin * 2;
                    const imageRatio = canvas.width / canvas.height;

                    let renderedWidth = availableWidth;
                    let renderedHeight = renderedWidth / imageRatio;

                    if (renderedHeight > availableHeight) {
                        renderedHeight = availableHeight;
                        renderedWidth = renderedHeight * imageRatio;
                    }

                    const positionX = (pageWidth - renderedWidth) / 2;
                    const positionY = (pageHeight - renderedHeight) / 2;

                    pdf.addImage(
                        imageData,
                        'JPEG',
                        positionX,
                        positionY,
                        renderedWidth,
                        renderedHeight
                    );

                    callback(null, pdf.output('datauristring'));

                } catch (error) {
                    console.error('Image-to-PDF conversion failed:', error);
                    callback('Could not convert the image.', '');
                } finally {
                    URL.revokeObjectURL(imageUrl);
                }
            };

            image.onerror = function () {
                URL.revokeObjectURL(imageUrl);
                callback('Could not read the image.', '');
            };

            image.src = imageUrl;
            return;
        }

        callback('Unsupported file type.', '');
    }

    function showQueueToast(message, type) {
        let toast = document.getElementById('queueActionToast');

        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'queueActionToast';
            toast.className = 'queue-action-toast';
            toast.setAttribute('role', 'status');
            toast.setAttribute('aria-live', 'polite');
            document.body.appendChild(toast);
        }

        toast.textContent = message;
        toast.className =
            'queue-action-toast queue-action-toast--' + (type || 'success');

        toast.classList.remove('is-visible');
        void toast.offsetWidth;
        toast.classList.add('is-visible');

        clearTimeout(showQueueToast.hideTimer);
        showQueueToast.hideTimer = setTimeout(function () {
            toast.classList.remove('is-visible');
        }, 3200);
    }

    function uploadPendingEditLaboratories(entryId) {
        const filesToUpload = pendingEditLabFiles.filter(function (item) {
            return item.status === 'ready' && item.dataUrl;
        });

        const invalidFile = pendingEditLabFiles.find(function (item) {
            return item.status === 'processing' || item.status === 'error';
        });

        if (invalidFile) {
            return Promise.reject(
                new Error(
                    invalidFile.status === 'processing'
                        ? 'Please wait while the laboratory file is being prepared.'
                        : (invalidFile.errorMessage || 'A laboratory file could not be prepared.')
                )
            );
        }

        return filesToUpload.reduce(function (promise, item) {
            return promise.then(function () {
                item.status = 'uploading';
                renderPendingEditLabFiles();

                return fetch(
                    '/api/queue/' + encodeURIComponent(entryId) + '/laboratory',
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ labResultPdf: item.dataUrl })
                    }
                )
                    .then(function (response) {
                        return response.json().then(function (data) {
                            if (!response.ok) {
                                throw new Error(
                                    data.error || 'Could not upload the laboratory file.'
                                );
                            }
                            return data;
                        });
                    })
                    .then(function (data) {
                        pendingEditLabFiles = pendingEditLabFiles.filter(
                            function (pending) {
                                return pending.localId !== item.localId;
                            }
                        );

                        if (data.entry) {
                            editModeEntry = data.entry;

                            const index = latestQueueEntries.findIndex(
                                function (queued) {
                                    return queued.id === data.entry.id;
                                }
                            );

                            if (index !== -1) {
                                latestQueueEntries[index] = data.entry;
                            }
                        }

                        renderPendingEditLabFiles();
                    });
            });
        }, Promise.resolve()).then(function () {
            return editModeEntry;
        });
    }

    function fillEditForm(entry) {

        editModeEntry = entry;
        pendingEditLabFiles = [];

        if (editChiefComplaintInput) {
            editChiefComplaintInput.value = entry.chiefComplaint || '';
        }

        const storedVitals = entry.vitals || {};
        const vitals = {
            weight: storedVitals.weight || entry.weight || '',
            bloodPressure: storedVitals.bloodPressure || entry.bloodPressure || '',
            pulseRate: storedVitals.pulseRate || entry.pulseRate || '',
            temperature: storedVitals.temperature || entry.temperature || ''
        };

        if (editWeightInput) { editWeightInput.value = vitals.weight || ''; }
        if (editBPInput) { editBPInput.value = vitals.bloodPressure || ''; }
        if (editPulseInput) { editPulseInput.value = vitals.pulseRate || ''; }
        if (editTempInput) { editTempInput.value = vitals.temperature || ''; }

        hideEditMessages();
        renderEditLabList();
        renderPendingEditLabFiles();
    }

    if (editQueueDetailsBtn) {
        editQueueDetailsBtn.addEventListener('click', function () {

            const entry =
                latestQueueEntries.find(function (item) {
                    return item.id === currentPanelEntryId;
                });

            if (!entry || entry.status !== 'waiting') {
                return;
            }

            fillEditForm(entry);
            openQueueEditPanel();
        });
    }

    function cancelQueueEditWithToast() {

        const discardedFileCount = pendingEditLabFiles.length;

        closeQueueEditPanel(true);

        showQueueToast(
            discardedFileCount === 0
                ? 'Editing canceled. No changes were saved.'
                : discardedFileCount === 1
                    ? 'Editing canceled. The selected laboratory file was not uploaded.'
                    : 'Editing canceled. The selected laboratory files were not uploaded.',
            'warning'
        );
    }

    if (cancelEditQueueBtn) {
        cancelEditQueueBtn.addEventListener('click', function () {
            cancelQueueEditWithToast();
        });
    }

    if (saveEditQueueBtn) {
        saveEditQueueBtn.addEventListener('click', function () {

            if (editSubmitting || !editModeEntry) {
                return;
            }

            const validationError = validateEditForm();

            const unfinishedLabFile = pendingEditLabFiles.find(function (item) {
                return item.status === 'processing' || item.status === 'error';
            });

            if (unfinishedLabFile) {
                showEditError(
                    unfinishedLabFile.status === 'processing'
                        ? 'Please wait while the laboratory file is being prepared.'
                        : (unfinishedLabFile.errorMessage || 'A laboratory file could not be prepared.')
                );
                return;
            }

            if (validationError) {
                showEditError(validationError);
                return;
            }

            editSubmitting = true;
            saveEditQueueBtn.disabled = true;

            fetch(
                '/api/queue/' +
                encodeURIComponent(editModeEntry.id),
                {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'updateDetails',
                        chiefComplaint:
                            editChiefComplaintInput.value.trim(),
                        vitals: {
                            weight: editWeightInput.value.trim(),
                            bloodPressure: editBPInput.value.trim(),
                            pulseRate: editPulseInput.value.trim(),
                            temperature: editTempInput.value.trim()
                        }
                    })
                }
            )
                .then(function (response) {
                    return response.json().then(function (data) {
                        if (!response.ok) {
                            throw new Error(
                                data.error || 'Could not save changes.'
                            );
                        }
                        return data;
                    });
                })
                .then(function (data) {
                    return uploadPendingEditLaboratories(editModeEntry.id)
                        .then(function (uploadedEntry) {
                            return {
                                entry: uploadedEntry || data.entry || null
                            };
                        });
                })
                .then(function (data) {

                    showEditSuccess('Queue details and laboratory files updated.');

                    if (data.entry) {
                        editModeEntry = data.entry;

                        const index =
                            latestQueueEntries.findIndex(function (item) {
                                return item.id === data.entry.id;
                            });

                        if (index !== -1) {
                            latestQueueEntries[index] = data.entry;
                        }

                        fillQueueDetailsPanel(data.entry);
                    }

                    closeQueueEditPanel(true);
                    loadQueue();
                })
                .catch(function (error) {
                    console.error('Failed to save queue details:', error);
                    showEditError(
                        error.message || 'Could not save changes.'
                    );
                })
                .finally(function () {
                    editSubmitting = false;
                    saveEditQueueBtn.disabled = false;
                });
        });
    }

    if (queueEditLabList) {
        queueEditLabList.addEventListener('click', function (event) {

            const button =
                event.target.closest('.queue-edit-lab-item__remove');

            if (!button) {
                return;
            }

            openRemoveLabModal(button.dataset.labId);
        });
    }

    if (editLabAddBtn) {
        editLabAddBtn.addEventListener('click', function () {
            if (editLabFileInput) {
                editLabFileInput.click();
            }
        });
    }

    if (editLabFileInput) {
        editLabFileInput.addEventListener('change', function () {

            const files =
                Array.prototype.slice.call(
                    editLabFileInput.files || []
                );

            editLabFileInput.value = '';

            files.forEach(function (file) {

                const localId =
                    'pendinglab-' +
                    Date.now() +
                    '-' +
                    Math.random().toString(16).slice(2);

                const pendingItem = {
                    localId: localId,
                    name: file.name,
                    status: 'processing',
                    dataUrl: '',
                    errorMessage: ''
                };

                pendingEditLabFiles.push(pendingItem);
                renderPendingEditLabFiles();

                if (file.size > MAX_EDIT_LAB_FILE_BYTES) {
                    pendingItem.status = 'error';
                    pendingItem.errorMessage =
                        'File exceeds the 15 MB limit.';
                    renderPendingEditLabFiles();
                    return;
                }

                convertFileToPdfDataUrl(
                    file,
                    function (error, dataUrl) {
                        if (error) {
                            pendingItem.status = 'error';
                            pendingItem.errorMessage = error;
                        } else {
                            pendingItem.status = 'ready';
                            pendingItem.dataUrl = dataUrl;
                        }
                        renderPendingEditLabFiles();
                    }
                );
            });
        });
    }


    function openRemoveLabModal(labId) {

        if (!removeLabConfirmOverlay || !labId) {
            return;
        }

        removeLabTargetId = labId;
        removeLabConfirmOverlay.classList.remove('is-closing');
        void removeLabConfirmOverlay.offsetWidth;
        removeLabConfirmOverlay.classList.add('is-open');
    }

    function closeRemoveLabModal() {

        if (!removeLabConfirmOverlay) {
            removeLabTargetId = null;
            return;
        }

        removeLabConfirmOverlay.classList.add('is-closing');
        removeLabConfirmOverlay.classList.remove('is-open');

        setTimeout(function () {
            removeLabConfirmOverlay.classList.remove('is-closing');
            removeLabTargetId = null;
        }, 250);
    }

    if (cancelRemoveLabBtn) {
        cancelRemoveLabBtn.addEventListener('click', function () {
            closeRemoveLabModal();
        });
    }

    if (removeLabConfirmOverlay) {
        removeLabConfirmOverlay.addEventListener('click', function (event) {
            if (event.target === removeLabConfirmOverlay) {
                closeRemoveLabModal();
            }
        });
    }

    /* ==========================================
       LABORATORY PDF VIEWER (pop-up panel)
    ========================================== */

    let labPdfReturnEntryId = null;

    function openLabPdfModal(url, title, returnEntryId) {

        if (!labPdfOverlay || !labPdfFrame || !url) {
            return;
        }

        if (labPdfTitle) {
            labPdfTitle.textContent =
                title || 'Laboratory Result';
        }

        labPdfFrame.src = url;

        labPdfReturnEntryId =
            returnEntryId || null;

        labPdfOverlay.classList.remove('is-closing');
        labPdfOverlay.classList.add('is-open');
    }

    function closeLabPdfModal() {

        if (!labPdfOverlay) {
            return;
        }

        const returnEntryId = labPdfReturnEntryId;
        labPdfReturnEntryId = null;

        labPdfOverlay.classList.add('is-closing');
        labPdfOverlay.classList.remove('is-open');

        setTimeout(function () {
            labPdfOverlay.classList.remove('is-closing');

            if (labPdfFrame) {
                labPdfFrame.src = 'about:blank';
            }
            if (labPdfOverlay) {
                labPdfOverlay.classList.remove('consultation-lab-theme');
            }

            if (returnEntryId) {
                openQueueDetailsPanel(returnEntryId);
            }
        }, 250);
    }

    document.addEventListener('click', function (event) {

        const labCard =
            event.target.closest(
                '.queue-details-lab'
            );

        if (!labCard) {
            return;
        }

        const returnEntryId = currentPanelEntryId;

        closeQueueDetailsPanel();

        setTimeout(function () {
            openLabPdfModal(
                labCard.dataset.labUrl,
                labCard.dataset.labTitle,
                returnEntryId
            );
        }, 250);
    });

    if (closeLabPdfBtn) {
        closeLabPdfBtn.addEventListener('click', function () {
            closeLabPdfModal();
        });
    }

    if (labPdfOverlay) {
        labPdfOverlay.addEventListener('click', function (event) {
            if (event.target === labPdfOverlay) {
                closeLabPdfModal();
            }
        });
    }

    document.addEventListener('keydown', function (event) {
        if (
            event.key === 'Escape' &&
            labPdfOverlay &&
            labPdfOverlay.classList.contains('is-open')
        ) {
            closeLabPdfModal();
        }
    });

    if (confirmRemoveLabBtn) {
        confirmRemoveLabBtn.addEventListener('click', function () {

            if (removeLabSubmitting || !removeLabTargetId || !editModeEntry) {
                return;
            }

            removeLabSubmitting = true;
            confirmRemoveLabBtn.disabled = true;

            const labId = removeLabTargetId;
            const patientId = editModeEntry.patientId;

            fetch(
                '/api/patients/' +
                encodeURIComponent(patientId) +
                '/laboratory-results/' +
                encodeURIComponent(labId),
                { method: 'DELETE' }
            )
                .then(function (response) {
                    return response.json().then(function (data) {
                        if (!response.ok) {
                            throw new Error(
                                data.error ||
                                'Could not remove the laboratory result.'
                            );
                        }
                        return data;
                    });
                })
                .then(function () {
                    editModeEntry.laboratoryResults =
                        (editModeEntry.laboratoryResults || []).filter(
                            function (lab) {
                                return lab.id !== labId;
                            }
                        );

                    latestQueueEntries.forEach(function (entry) {
                        if (entry.patientId === patientId) {
                            entry.laboratoryResults =
                                (entry.laboratoryResults || []).filter(
                                    function (lab) {
                                        return lab.id !== labId;
                                    }
                                );
                        }
                    });

                    renderEditLabList();
                    showQueueToast(
                        'Laboratory result deleted from the queue and patient record.',
                        'success'
                    );
                    loadQueue();
                })
                .catch(function (error) {
                    console.error('Failed to remove laboratory result:', error);
                    showEditError(
                        error.message ||
                        'Could not remove the laboratory result.'
                    );
                })
                .finally(function () {
                    removeLabSubmitting = false;
                    confirmRemoveLabBtn.disabled = false;
                    closeRemoveLabModal();
                });
        });
    }

    if (closeQueueEditBtn) {
        closeQueueEditBtn.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            cancelQueueEditWithToast();
        });
    }

    if (queueEditOverlay) {
        queueEditOverlay.addEventListener('click', function (event) {
            if (event.target === queueEditOverlay) {
                cancelQueueEditWithToast();
            }
        });
    }

    if (closeQueueDetailsBtn) {
        closeQueueDetailsBtn.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            closeQueueDetailsPanel();
        });
    }

    if (queueDetailsOverlay) {
        queueDetailsOverlay.addEventListener('click', function (event) {
            if (event.target === queueDetailsOverlay) {
                closeQueueDetailsPanel();
            }
        });
    }

    function handleQueueListClick(event) {

        if (
            event.target.closest(
                '.queue-action-btn, .reorder-btn'
            )
        ) {
            return;
        }

        const card =
            event.target.closest('.queue-card');

        if (!card) {
            return;
        }

        openQueueDetailsPanel(
            card.dataset.entryId
        );
    }

    if (dashboardQueueList) {
        dashboardQueueList.addEventListener(
            'click',
            handleQueueListClick
        );
    }

    if (dashboardQueueList) {
        dashboardQueueList.addEventListener('click', function (event) {
            const reorderButton = event.target.closest('.reorder-btn');

            if (!reorderButton || !dashboardQueueList.contains(reorderButton)) {
                return;
            }

            event.preventDefault();
            event.stopPropagation();

            if (reorderButton.disabled || reorderButton.dataset.busy === 'true') {
                return;
            }

            const card = reorderButton.closest('.queue-card');
            if (!card) return;

            reorderButton.dataset.busy = 'true';
            reorderButton.disabled = true;

            reorderEntry(card.dataset.entryId, reorderButton.dataset.action)
                .finally(function () {
                    reorderButton.dataset.busy = 'false';
                });
        });
    }


        function reorderEntry(
        entryId,
        direction
    ) {

        return fetch(
            '/api/queue/' +
            encodeURIComponent(entryId),
            {
                method:'PATCH',

                headers:{
                    'Content-Type':
                        'application/json'
                },

                body:JSON.stringify({
                    action:'reorder',
                    direction:direction
                }),

                cache:'no-store'
            }
        )
            .then(function (response) {

                if (!response.ok) {
                    throw new Error(
                        'Queue reorder failed with status ' +
                        response.status
                    );
                }

                lastQueueSnapshot = '';

                loadDashboardQueue();
            })
            .catch(function (error) {

                console.error(
                    'Failed to reorder dashboard queue:',
                    error
                );

                if (typeof showToast === 'function') {
                    showToast('Unable to change the queue order. Please try again.', 'error');
                }

                throw error;
            });
    }

    /* ==========================================
       CREATE QUEUE CARD CONTENT
    ========================================== */

    function buildCardHtml(
        entry,
        isFirst,
        isLast,
        queueIndex,
        firstEntryIsConsulting
    ) {

        const storedVitals = entry.vitals || {};
        const vitals = {
            weight: storedVitals.weight || entry.weight || '',
            bloodPressure: storedVitals.bloodPressure || entry.bloodPressure || entry.bp || '',
            pulseRate: storedVitals.pulseRate || entry.pulseRate || entry.pulse || '',
            temperature: storedVitals.temperature || entry.temperature || entry.temp || ''
        };

        const chips = [];

        if (vitals.weight) {
            chips.push(
                '<span class="vital-chip">' +
                    'Weight: ' +
                    escapeHtml(
                        vitals.weight
                    ) +
                '</span>'
            );
        }

        if (vitals.bloodPressure) {
            chips.push(
                '<span class="vital-chip">' +
                    'BP: ' +
                    escapeHtml(
                        vitals.bloodPressure
                    ) +
                '</span>'
            );
        }

        if (vitals.pulseRate) {
            chips.push(
                '<span class="vital-chip">' +
                    'Pulse: ' +
                    escapeHtml(
                        vitals.pulseRate
                    ) +
                '</span>'
            );
        }

        if (vitals.temperature) {
            chips.push(
                '<span class="vital-chip">' +
                    'Temp: ' +
                    escapeHtml(
                        vitals.temperature
                    ) +
                '</span>'
            );
        }

        let avatarHtml = '';

        if (entry.patientPhoto) {

            avatarHtml =
                '<img ' +
                    'class="queue-card__avatar" ' +
                    'src="' +
                    escapeHtml(
                        entry.patientPhoto
                    ) +
                    '" ' +
                    'alt="' +
                    escapeHtml(
                        entry.patientName ||
                        'Patient'
                    ) +
                    '">';

        } else {

            const initial =
                (
                    entry.patientName ||
                    '?'
                )
                    .charAt(0)
                    .toUpperCase();

            avatarHtml =
                '<div ' +
                    'class="queue-card__avatar ' +
                    'queue-card__avatar--placeholder">' +
                    escapeHtml(initial) +
                '</div>';
        }

        return (
            '<div class="queue-reorder">' +

                '<button ' +
                    'type="button" ' +
                    'class="reorder-btn" ' +
                    'data-action="up" ' +
                    (
                        (
                            isFirst ||
                            entry.status === 'in_consultation' ||
                            (queueIndex === 1 && firstEntryIsConsulting)
                        )
                            ? 'disabled '
                            : ''
                    ) +
                    'title="Move up">' +

                    '<span class="icon icon--up"></span>' +

                '</button>' +

                '<button ' +
                    'type="button" ' +
                    'class="reorder-btn" ' +
                    'data-action="down" ' +
                    (
                        (isLast || entry.status === 'in_consultation')
                            ? 'disabled '
                            : ''
                    ) +
                    'title="Move down">' +

                    '<span class="icon icon--down"></span>' +

                '</button>' +

            '</div>' +

            avatarHtml +

            '<div class="queue-card__body">' +

                '<div class="queue-card__header">' +

                    '<div class="queue-card__identity">' +

                        '<div class="queue-card__name-row">' +

                            '<span class="queue-card__name">' +
                                escapeHtml(
                                    entry.patientName
                                ) +
                            '</span>' +

                            '<span class="queue-status queue-status--' +
                                (entry.status === 'in_consultation' ? 'consulting' : 'waiting') +
                                '">' +
                                (entry.status === 'in_consultation' ? 'In Consultation' : 'Waiting') +
                            '</span>' +

                        '</div>' +

                        '<span class="queue-card__id">' +
                            escapeHtml(
                                entry.patientId
                            ) +
                        '</span>' +

                    '</div>' +

                    '<span class="queue-card__time">' +
                        formatTime(
                            entry.queuedAt
                        ) +
                    '</span>' +

                '</div>' +

                '<div class="queue-card__complaint">' +

                    '<strong>Chief Complaint:</strong> ' +

                    escapeHtml(
                        entry.chiefComplaint ||
                        'Not specified'
                    ) +

                '</div>' +

                (
                    chips.length
                        ? (
                            '<div class="queue-card__vitals">' +
                                chips.join('') +
                            '</div>'
                        )
                        : ''
                ) +

                '<div class="queue-card__actions">' +

                    '<button ' +
                        'type="button" ' +
                        'class="queue-action-btn ' +
                        'queue-action-btn--noshow" ' +
                        'data-action="noshow" ' +
                        'title="Mark No-Show" ' +
                        'aria-label="Mark No-Show" ' +
                        (entry.status === 'in_consultation' ? 'disabled aria-disabled="true" ' : '') +
                        '>' +

                        '<span class="icon icon--noshow"></span>' +

                    '</button>' +

                    (
                        nurseWorkstation
                            ? ''
                            : (
                                '<button ' +
                                    'type="button" ' +
                                    'class="queue-action-btn ' +
                                    'queue-action-btn--consult" ' +
                                    'data-action="consult" ' +
                                    'title="Start Consultation" ' +
                                    'aria-label="Start Consultation" ' +
                                    (!isFirst ? 'disabled aria-disabled="true" ' : '') +
                                    '>' +

                                    '<img class="queue-action-btn__consult-icon" src="images/consultico.png" alt="">' +
                                    '<span class="queue-action-btn__label">' +
                                        (entry.status === 'in_consultation' ? 'Resume' : 'Consult') +
                                    '</span>' +

                                '</button>'
                            )
                    ) +

                '</div>' +

            '</div>'
        );
    }

    /* ==========================================
       ATTACH CARD BUTTON EVENTS
    ========================================== */

    function attachCardEvents() {

        dashboardQueueList
            .querySelectorAll(
                '.queue-action-btn'
            )
            .forEach(function (button) {

                button.addEventListener(
                    'click',
                    function () {

                        const card =
                            button.closest(
                                '.queue-card'
                            );

                        if (!card) {
                            return;
                        }

                        const entryId =
                            card.dataset.entryId;

                        if (button.disabled) {
                            return;
                        }

                        if (
                            button.dataset.action ===
                            'consult'
                        ) {
                            const entry = latestQueueEntries.find(function (queueEntry) {
                                return queueEntry.id === entryId;
                            });

                            if (!entry || !entry.patientId) {
                                showToast('Patient profile could not be found.');
                                return;
                            }
                            const openConsultation = function () {
                                openConsultationPanel(entry);
                            };

                            if (entry.status === 'in_consultation') {
                                openConsultation();
                                return;
                            }

                            button.disabled = true;
                            fetch('/api/queue/' + encodeURIComponent(entry.id), {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ status: 'in_consultation' })
                            })
                                .then(function (response) {
                                    if (!response.ok) {
                                        return response.json().catch(function () { return {}; }).then(function (result) {
                                            throw new Error(result.error || 'Could not start consultation.');
                                        });
                                    }
                                    openConsultation();
                                })
                                .catch(function (error) {
                                    button.disabled = false;
                                    showToast(error.message || 'Could not start consultation.');
                                });
                            return;
                        }

                        openNoShowModal(
                            entryId,
                            card
                        );
                    }
                );
            });
    }

    /* Reorder buttons use one delegated listener below. This keeps
       the arrows working after dashboard queue refreshes. */


    /* ==========================================
       IN-PAGE CONSULTATION PANEL
    ========================================== */

    let activeConsultationEntry = null;
    let consultationSubmitting = false;

    function ensureConsultationPanel() {
        let overlay = document.getElementById('queueConsultationOverlay');
        if (overlay) return overlay;

        overlay = document.createElement('div');
        overlay.id = 'queueConsultationOverlay';
        overlay.className = 'queue-consultation-overlay';
        overlay.setAttribute('aria-hidden', 'true');
        overlay.innerHTML =
            '<section class="queue-consultation-panel" role="dialog" aria-modal="true" aria-labelledby="queueConsultationTitle">' +
                '<button class="queue-consultation-close" id="queueConsultationClose" type="button" aria-label="Close consultation">' +
                    '<img src="images/closeico.png" alt="">' +
                '</button>' +
                '<div class="queue-consultation-header">' +
                    '<div class="queue-consultation-avatar-wrap" aria-hidden="true">' +
                        '<span class="queue-consultation-avatar-initial" id="queueConsultationAvatarInitial">P</span>' +
                    '</div>' +
                    '<div class="queue-consultation-header__text">' +
                        '<h2 id="queueConsultationPatientName">Patient</h2>' +
                        '<p id="queueConsultationPatientId"></p>' +
                    '</div>' +
                '</div>' +
                '<div class="queue-consultation-content">' +
                    '<div class="queue-consultation-profile">' +
                        '<div class="queue-consultation-grid" id="queueConsultationGrid"></div>' +
                        '<div class="queue-consultation-labs" id="queueConsultationLabs"></div>' +
                    '</div>' +
                    '<div class="queue-consultation-workspace" aria-label="Doctor consultation workspace">' +
                        '<div class="doctor-workspace-scroll">' +
                            '<section class="doctor-work-card">' +
                                '<h3><span class="doctor-section-icon doctor-section-icon--consult" aria-hidden="true"></span> Clinical Assessment</h3>' +
                                '<div class="doctor-work-card__body">' +
                                    '<label>Symptoms / Chief Complaint *</label>' +
                                    '<textarea id="consultSymptoms" placeholder="Enter the patient’s symptoms or chief complaint" required aria-required="true"></textarea>' +
                                    '<label>History of Present Illness</label>' +
                                    '<textarea id="consultHistoryPresentIllness" placeholder="Describe the onset, duration, character, associated symptoms, and relieving or aggravating factors"></textarea>' +
                                    '<label>Diagnosis *</label>' +
                                    '<input id="consultDiagnosis" type="text" placeholder="Enter the primary diagnosis" required aria-required="true">' +
                                '</div>' +
                            '</section>' +
                            '<section class="doctor-work-card">' +
                                '<h3><span class="doctor-section-icon doctor-section-icon--medicine" aria-hidden="true"></span> Treatment &amp; Plan</h3>' +
                                '<div class="doctor-work-card__body">' +
                                    '<div class="doctor-prescription-head"><label>Prescription <em>(Optional)</em></label><button type="button" id="addConsultMedicineBtn">＋ Add Medicine</button></div>' +
                                    '<div class="doctor-medicine-table">' +
                                        '<div class="doctor-medicine-row doctor-medicine-row--head"><span>Medicine Name</span><span>Dosage</span><span>QTY</span><span></span></div>' +
                                        '<div id="consultMedicineRows"></div>' +
                                        '<p id="consultMedicineEmpty">No medicines — click “Add Medicine” to add one</p>' +
                                    '</div>' +
                                    '<div class="doctor-plan-grid">' +
                                        '<div><label>Additional Notes (Private)</label><textarea id="consultAdditionalNotes" placeholder="Enter additional notes"></textarea></div>' +
                                        '<div class="doctor-followup-fields"><label>Follow-up Date (Optional)</label><input id="consultFollowupDate" type="date"><small>Will be printed at the bottom of the Rx.</small></div>' +
                                    '</div>' +
                                '</div>' +
                            '</section>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
                '<div class="queue-consultation-actions">' +
                    '<button type="button" id="cancelQueueConsultationBtn" class="queue-consultation-cancel">' +
                        '<img src="images/closeico.png" alt="">' +
                        '<span>Cancel Consultation</span>' +
                    '</button>' +
                    '<button type="button" id="finishQueueConsultationBtn" class="queue-consultation-finish">' +
                        '<img src="images/consultico.png" alt="" class="queue-consultation-finish__icon">' +
                        '<span>Finish Consultation</span>' +
                    '</button>' +
                '</div>' +
            '</section>';
        document.body.appendChild(overlay);

        const closeButton = overlay.querySelector('#queueConsultationClose');
        const cancelButton = overlay.querySelector('#cancelQueueConsultationBtn');
        const finishButton = overlay.querySelector('#finishQueueConsultationBtn');

        closeButton.addEventListener('click', closeConsultationPanel);
        cancelButton.addEventListener('click', openCancelConsultationConfirmation);
        overlay.addEventListener('click', function (event) {
            if (event.target === overlay) closeConsultationPanel();
        });
        finishButton.addEventListener('click', finishConsultation);
        overlay.addEventListener('input', function (event) {
            if (event.target && event.target.matches('#consultSymptoms, #consultDiagnosis') && event.target.value.trim()) {
                event.target.classList.remove('doctor-required-missing');
            }
        });
        const addMedicineButton = overlay.querySelector('#addConsultMedicineBtn');
        if (addMedicineButton) addMedicineButton.addEventListener('click', function () { addConsultMedicineRow(overlay); });
        overlay.addEventListener('click', function (event) {
            const remove = event.target.closest('.doctor-medicine-remove');
            if (!remove) return;
            const row = remove.closest('.doctor-medicine-row');
            if (row) row.remove();
            updateConsultMedicineEmpty(overlay);
        });
        overlay.addEventListener('click', function (event) {
            const labCard = event.target.closest('.queue-consultation-lab-card');
            if (!labCard) return;
            const labUrl = labCard.dataset.labUrl;
            const labTitle = labCard.dataset.labTitle || 'Laboratory Result';
            if (!labUrl) return;
            if (labPdfOverlay) labPdfOverlay.classList.add('consultation-lab-theme');
            openLabPdfModal(labUrl, labTitle, null);
        });
        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && overlay.classList.contains('is-open')) {
                closeConsultationPanel();
            }
        });
        return overlay;
    }


    function updateConsultMedicineEmpty(overlay) {
        const rows = overlay.querySelectorAll('#consultMedicineRows .doctor-medicine-row');
        const empty = overlay.querySelector('#consultMedicineEmpty');
        if (empty) empty.hidden = rows.length > 0;
    }

    function addConsultMedicineRow(overlay, medicine) {
        const rows = overlay.querySelector('#consultMedicineRows');
        if (!rows) return;
        const item = medicine || {};
        const row = document.createElement('div');
        row.className = 'doctor-medicine-row';
        row.innerHTML = '<input class="medicine-name" type="text" placeholder="Medicine name" value="' + escapeHtml(item.name || '') + '">' +
            '<input class="medicine-dosage" type="text" placeholder="Dosage" value="' + escapeHtml(item.dosage || '') + '">' +
            '<input class="medicine-qty" type="number" min="1" placeholder="QTY" value="' + escapeHtml(item.quantity || '') + '">' +
            '<button type="button" class="doctor-medicine-remove" aria-label="Remove medicine">×</button>';
        rows.appendChild(row);
        updateConsultMedicineEmpty(overlay);
    }

    function collectConsultationWorkspace(overlay) {
        const medicines = Array.from(overlay.querySelectorAll('#consultMedicineRows .doctor-medicine-row')).map(function (row) {
            return {
                name: row.querySelector('.medicine-name').value.trim(),
                dosage: row.querySelector('.medicine-dosage').value.trim(),
                quantity: row.querySelector('.medicine-qty').value.trim()
            };
        }).filter(function (item) { return item.name || item.dosage || item.quantity; });
        return {
            symptoms: overlay.querySelector('#consultSymptoms').value.trim(),
            historyPresentIllness: overlay.querySelector('#consultHistoryPresentIllness').value.trim(),
            diagnosis: overlay.querySelector('#consultDiagnosis').value.trim(),
            prescription: medicines,
            additionalNotes: overlay.querySelector('#consultAdditionalNotes').value.trim(),
            followUpDate: overlay.querySelector('#consultFollowupDate').value
        };
    }

    function patientField(label, value, extraClass) {
        return '<div class="queue-consultation-field' + (extraClass ? ' ' + extraClass : '') + '"><span>' + escapeHtml(label) + '</span><strong>' + escapeHtml(value || 'Not specified') + '</strong></div>';
    }

    function buildConsultationLabs(entry) {
        const labs = Array.isArray(entry.laboratoryResults)
            ? entry.laboratoryResults
            : (entry.laboratoryResult ? [entry.laboratoryResult] : []);
        const validLabs = labs.filter(function (lab) { return lab && lab.url; });
        if (!validLabs.length) {
            return '<div class="queue-consultation-lab-empty"><img src="images/labico.png" alt=""><span>No laboratory result uploaded</span></div>';
        }
        return '<div class="queue-consultation-lab-heading"><img src="images/labico.png" alt=""><span>Laboratory Results</span></div>' +
            validLabs.map(function (lab) {
                const title = lab.title || 'Laboratory Result';
                const url = lab.url + (lab.url.indexOf('?') === -1 ? '?v=' : '&v=') + encodeURIComponent(entry.actionAt || entry.queuedAt || '');
                return '<button type="button" class="queue-consultation-lab-card" data-lab-url="' + escapeHtml(url) + '" data-lab-title="' + escapeHtml(title) + '">' +
                    '<span class="queue-consultation-lab-card__icon"><img src="images/labico.png" alt=""></span>' +
                    '<span class="queue-consultation-lab-card__text">' + escapeHtml(title) + '</span>' +
                    '<span class="queue-consultation-lab-card__arrow" aria-hidden="true">›</span>' +
                '</button>';
            }).join('');
    }

    function updateConsultationProfileOverflow(overlay, entry) {
        if (!overlay) return;
        const profile = overlay.querySelector('.queue-consultation-profile');
        if (!profile) return;

        const labs = Array.isArray(entry && entry.laboratoryResults)
            ? entry.laboratoryResults.filter(function (lab) { return lab && lab.url; })
            : ((entry && entry.laboratoryResult && entry.laboratoryResult.url) ? [entry.laboratoryResult] : []);
        const complaint = String((entry && entry.chiefComplaint) || '').trim();

        profile.classList.remove('is-scrollable');
        requestAnimationFrame(function () {
            const complaintValue = profile.querySelector('.queue-consultation-field--complaint strong');
            const longComplaint = complaint.length > 180 || Boolean(
                complaintValue && complaintValue.scrollHeight > complaintValue.clientHeight + 2
            );
            const realOverflow = profile.scrollHeight > profile.clientHeight + 2;
            profile.classList.toggle('is-scrollable', labs.length >= 2 || longComplaint || realOverflow);
            if (!profile.classList.contains('is-scrollable')) profile.scrollTop = 0;
        });
    }

    function fillConsultationPanel(entry, patient) {
        const overlay = ensureConsultationPanel();
        const safePatient = patient || {};
        const name = safePatient.name || entry.patientName || entry.name || 'Patient';
        overlay.querySelector('#queueConsultationPatientName').textContent = name;
        overlay.querySelector('#queueConsultationPatientId').textContent = safePatient.id || entry.patientId || '';
        const avatarInitial = overlay.querySelector('#queueConsultationAvatarInitial');
        if (avatarInitial) {
            const firstLetter = String(name || 'P').trim().charAt(0).toUpperCase() || 'P';
            avatarInitial.textContent = firstLetter;
        }
        const storedVitals = entry.vitals || {};
        const vitals = {
            weight: storedVitals.weight || entry.weight || '',
            bloodPressure: storedVitals.bloodPressure || entry.bloodPressure || entry.bp || '',
            pulseRate: storedVitals.pulseRate || entry.pulseRate || entry.pulse || '',
            temperature: storedVitals.temperature || entry.temperature || entry.temp || ''
        };

        overlay.querySelector('#queueConsultationGrid').innerHTML =
            patientField('Chief Complaint', entry.chiefComplaint, 'queue-consultation-field--complaint') +
            patientField('Weight', vitals.weight) +
            patientField('Blood Pressure', vitals.bloodPressure) +
            patientField('Pulse Rate', vitals.pulseRate) +
            patientField('Temperature', vitals.temperature);
        overlay.querySelector('#queueConsultationLabs').innerHTML = buildConsultationLabs(entry);
        overlay.querySelector('#consultSymptoms').value = entry.symptoms || entry.chiefComplaint || '';
        overlay.querySelector('#consultHistoryPresentIllness').value = entry.historyPresentIllness || '';
        overlay.querySelector('#consultDiagnosis').value = entry.diagnosis || '';
        overlay.querySelector('#consultAdditionalNotes').value = entry.additionalNotes || '';
        overlay.querySelector('#consultFollowupDate').value = entry.followUpDate || '';
        const medicineRows = overlay.querySelector('#consultMedicineRows');
        if (medicineRows) medicineRows.innerHTML = '';
        (Array.isArray(entry.prescription) ? entry.prescription : []).forEach(function (medicine) { addConsultMedicineRow(overlay, medicine); });
        updateConsultMedicineEmpty(overlay);
        updateConsultationProfileOverflow(overlay, entry);
    }

    function openConsultationPanel(entry) {
        if (!entry || nurseWorkstation) return;
        activeConsultationEntry = entry;
        const overlay = ensureConsultationPanel();
        fillConsultationPanel(entry, null);
        fetch('/api/patients/' + encodeURIComponent(entry.patientId))
            .then(function (response) {
                if (!response.ok) throw new Error('Patient could not be loaded.');
                return response.json();
            })
            .then(function (data) {
                const patient = data.patient || data;
                if (activeConsultationEntry && activeConsultationEntry.id === entry.id) {
                    fillConsultationPanel(entry, patient);
                }
            })
            .catch(function () {
                /* Queue information remains visible even if profile fetch fails. */
            });
        document.body.classList.add('queue-consultation-open');
        overlay.classList.add('is-open');
        overlay.setAttribute('aria-hidden', 'false');
        const panel = overlay.querySelector('.queue-consultation-panel');
        if (panel) panel.scrollTop = 0;
    }

    function closeConsultationPanel() {
        const overlay = document.getElementById('queueConsultationOverlay');
        if (!overlay || consultationSubmitting) return;
        overlay.classList.remove('is-open');
        overlay.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('queue-consultation-open');
        activeConsultationEntry = null;
        showQueueToast('Consultation paused. Click Resume to continue.', 'info');
    }

    function ensureCancelConsultationConfirmation() {
        let confirmation = document.getElementById('cancelConsultationConfirmOverlay');
        if (confirmation) return confirmation;

        confirmation = document.createElement('div');
        confirmation.id = 'cancelConsultationConfirmOverlay';
        confirmation.className = 'consultation-confirm-overlay';
        confirmation.setAttribute('aria-hidden', 'true');
        confirmation.innerHTML =
            '<section class="consultation-confirm-panel" role="alertdialog" aria-modal="true" aria-labelledby="cancelConsultationTitle">' +
                '<div class="consultation-confirm-icon">×</div>' +
                '<h3 id="cancelConsultationTitle">Cancel Consultation?</h3>' +
                '<p>The patient will return to Waiting and can be consulted again later.</p>' +
                '<div class="consultation-confirm-actions">' +
                    '<button type="button" class="consultation-confirm-back">Keep Consulting</button>' +
                    '<button type="button" class="consultation-confirm-cancel">Cancel Consultation</button>' +
                '</div>' +
            '</section>';
        document.body.appendChild(confirmation);

        const closeConfirmation = function () {
            confirmation.classList.remove('is-open');
            confirmation.setAttribute('aria-hidden', 'true');
        };
        confirmation.querySelector('.consultation-confirm-back').addEventListener('click', closeConfirmation);
        confirmation.addEventListener('click', function (event) {
            if (event.target === confirmation) closeConfirmation();
        });
        confirmation.querySelector('.consultation-confirm-cancel').addEventListener('click', cancelConsultation);
        return confirmation;
    }

    function openCancelConsultationConfirmation() {
        if (!activeConsultationEntry || consultationSubmitting || nurseWorkstation) return;
        const confirmation = ensureCancelConsultationConfirmation();
        confirmation.classList.add('is-open');
        confirmation.setAttribute('aria-hidden', 'false');
    }

    function cancelConsultation() {
        if (!activeConsultationEntry || consultationSubmitting || nurseWorkstation) return;
        const confirmation = ensureCancelConsultationConfirmation();
        const confirmButton = confirmation.querySelector('.consultation-confirm-cancel');
        consultationSubmitting = true;
        confirmButton.disabled = true;
        confirmButton.textContent = 'Cancelling...';

        fetch('/api/queue/' + encodeURIComponent(activeConsultationEntry.id), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'waiting' })
        })
            .then(function (response) {
                return response.json().catch(function () { return {}; }).then(function (data) {
                    if (!response.ok) throw new Error(data.error || 'Could not cancel consultation.');
                    return data;
                });
            })
            .then(function () {
                consultationSubmitting = false;
                confirmButton.disabled = false;
                confirmButton.textContent = 'Cancel Consultation';
                confirmation.classList.remove('is-open');
                confirmation.setAttribute('aria-hidden', 'true');
                const overlay = document.getElementById('queueConsultationOverlay');
                if (overlay) {
                    overlay.classList.remove('is-open');
                    overlay.setAttribute('aria-hidden', 'true');
                }
                document.body.classList.remove('queue-consultation-open');
                activeConsultationEntry = null;
                if (typeof loadQueue === 'function') loadQueue(true);
                if (typeof loadDashboardQueue === 'function') loadDashboardQueue(true);
                showQueueToast('Consultation cancelled. Patient returned to Waiting.', 'info');
            })
            .catch(function (error) {
                consultationSubmitting = false;
                confirmButton.disabled = false;
                confirmButton.textContent = 'Cancel Consultation';
                showQueueToast(error.message || 'Could not cancel consultation.', 'warning');
            });
    }

    function finishConsultation() {
        if (!activeConsultationEntry || consultationSubmitting || nurseWorkstation) return;
        const overlay = ensureConsultationPanel();
        const finishButton = overlay.querySelector('#finishQueueConsultationBtn');
        const symptomsInput = overlay.querySelector('#consultSymptoms');
        const diagnosisInput = overlay.querySelector('#consultDiagnosis');
        const missingInput = [symptomsInput, diagnosisInput].find(function (input) {
            return !input || !input.value.trim();
        });
        overlay.querySelectorAll('.doctor-required-missing').forEach(function (input) {
            input.classList.remove('doctor-required-missing');
        });
        if (missingInput) {
            missingInput.classList.add('doctor-required-missing');
            missingInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
            window.setTimeout(function () { missingInput.focus(); }, 180);
            const missingLabel = missingInput === symptomsInput
                ? 'Symptoms / Chief Complaint'
                : 'Diagnosis';
            showQueueToast(missingLabel + ' is required before finishing the consultation.', 'warning');
            return;
        }
        consultationSubmitting = true;
        finishButton.disabled = true;
        finishButton.innerHTML = '<img src="images/consultico.png" alt="" class="queue-consultation-finish__icon"><span>Finishing...</span>';

        fetch('/api/queue/' + encodeURIComponent(activeConsultationEntry.id), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(Object.assign({ status: 'completed' }, collectConsultationWorkspace(overlay)))
        })
            .then(function (response) {
                return response.json().catch(function () { return {}; }).then(function (data) {
                    if (!response.ok) throw new Error(data.error || 'Could not finish consultation.');
                    return data;
                });
            })
            .then(function () {
                consultationSubmitting = false;
                finishButton.disabled = false;
                finishButton.innerHTML = '<img src="images/consultico.png" alt="" class="queue-consultation-finish__icon"><span>Finish Consultation</span>';
                overlay.classList.remove('is-open');
                overlay.setAttribute('aria-hidden', 'true');
                document.body.classList.remove('queue-consultation-open');
                activeConsultationEntry = null;
                if (typeof loadQueue === 'function') loadQueue(true);
                if (typeof loadDashboardQueue === 'function') loadDashboardQueue(true);
                showQueueToast('Consultation finished. Patient moved to Completed.', 'success');
            })
            .catch(function (error) {
                consultationSubmitting = false;
                finishButton.disabled = false;
                finishButton.innerHTML = '<img src="images/consultico.png" alt="" class="queue-consultation-finish__icon"><span>Finish Consultation</span>';
                showQueueToast(error.message || 'Could not finish consultation.', 'warning');
            });
    }

    /* ==========================================
       RENDER LIVE WAITING QUEUE
    ========================================== */

    function renderDashboardQueue(
        entries
    ) {

        const waitingEntries =
            entries
                .filter(function (entry) {

                    return (
                        (entry.status ===
                        'waiting' || entry.status === 'in_consultation')
                    );
                })
                .sort(function (
                    firstEntry,
                    secondEntry
                ) {

                    return (
                        Number(
                            firstEntry.sortOrder ||
                            0
                        ) -
                        Number(
                            secondEntry.sortOrder ||
                            0
                        )
                    );
                });

        const incomingIds =
            waitingEntries.map(
                function (entry) {
                    return entry.id;
                }
            );

        const existingCards =
            Array.prototype.slice.call(
                dashboardQueueList
                    .querySelectorAll(
                        '.queue-card'
                    )
            );

        /*
           If a patient disappears because another
           device completed, marked no-show, or
           deleted them, animate the card first.
        */
        const cardsToRemove =
            existingCards.filter(
                function (card) {

                    return (
                        incomingIds.indexOf(
                            card.dataset.entryId
                        ) === -1 &&
                        card.dataset.entryId !==
                            pendingRemovalId &&
                        !card.classList.contains(
                            'is-removing'
                        )
                    );
                }
            );

        if (
            cardsToRemove.length >
            0
        ) {

            cardsToRemove.forEach(
                function (card) {

                    card.classList.add(
                        'is-removing'
                    );
                }
            );

            setTimeout(
                function () {

                    renderDashboardQueue(
                        entries
                    );

                },
                300
            );

            return;
        }

                if (
            waitingEntries.length ===
            0
        ) {

            dashboardQueueList.innerHTML =
                '<div class="queue-empty">' +
                    'No patients currently in queue.' +
                '</div>';

            return;
        }

        const previousPositions = {};

        dashboardQueueList
            .querySelectorAll(
                '.queue-card'
            )
            .forEach(function (card) {

                previousPositions[
                    card.dataset.entryId
                ] =
                    card.getBoundingClientRect();
            });

        dashboardQueueList.innerHTML =
            waitingEntries
                .map(function (
                    entry,
                    index
                ) {

                    const isFirst =
                        index === 0;

                    const isLast =
                        index ===
                        waitingEntries.length -
                        1;

                    const isNew =
                        !previousPositions[
                            entry.id
                        ];

                    return (
                        '<div ' +
                            'class="queue-card' +
                            (
                                isNew
                                    ? ' is-entering'
                                    : ''
                            ) +
                            (
                                entry.status === 'in_consultation'
                                    ? ' queue-card--consulting'
                                    : ''
                            ) +
                            '" ' +
                            'data-entry-id="' +
                            escapeHtml(
                                entry.id
                            ) +
                            '">' +

                            buildCardHtml(
                                entry,
                                isFirst,
                                isLast,
                                index,
                                Boolean(
                                    waitingEntries[0] &&
                                    waitingEntries[0].status === 'in_consultation'
                                )
                            ) +

                        '</div>'
                    );
                })
                .join('');

        dashboardQueueList
            .querySelectorAll(
                '.queue-card'
            )
            .forEach(function (card) {

                const previousPosition =
                    previousPositions[
                        card.dataset.entryId
                    ];

                if (!previousPosition) {
                    return;
                }

                const currentPosition =
                    card.getBoundingClientRect();

                const movement =
                    previousPosition.top -
                    currentPosition.top;

                if (movement === 0) {
                    return;
                }

                card.style.transform =
                    'translateY(' +
                    movement +
                    'px)';

                card.style.transition =
                    'none';

                requestAnimationFrame(
                    function () {

                        card.style.transform =
                            '';

                        card.style.transition =
                            'transform 0.3s ease';
                    }
                );
            });

        attachCardEvents();
    }

    /* ==========================================
       FETCH QUEUE DATA
    ========================================== */

    /*
       Today's queue (and anyone still waiting) — not every past visit.
       Unchanged data is answered with 304; a copy is returned because the
       page edits entries in place.
    */
    function fetchTodayQueue() {
        const url = '/api/queue?scope=today';
        const request = window.AccucheckLive
            ? AccucheckLive.getJson(url).then(function (result) { return result.data; })
            : fetch(url, { method: 'GET', cache: 'no-store' }).then(function (response) {
                if (!response.ok) {
                    throw new Error('Queue request failed with status ' + response.status);
                }
                return response.json();
            });
        return request.then(function (entries) {
            return JSON.parse(JSON.stringify(Array.isArray(entries) ? entries : []));
        });
    }

    function loadDashboardQueue() {

        if (
            pendingRemovalId ||
            queueRequestRunning
        ) {
            return;
        }

        queueRequestRunning = true;

        fetchTodayQueue()
            .then(function (entries) {

                if (
                    !Array.isArray(
                        entries
                    )
                ) {
                    entries = [];
                }

                latestQueueEntries = entries;

                /* Keep an already-open queue details popup synchronized
                   without closing it. This immediately removes only the
                   laboratory card deleted from Laboratory Results. */
                if (
                    currentPanelEntryId &&
                    queueDetailsOverlay &&
                    queueDetailsOverlay.classList.contains('is-open')
                ) {
                    const refreshedPanelEntry = entries.find(function (item) {
                        return item.id === currentPanelEntryId;
                    });

                    if (refreshedPanelEntry) {
                        fillQueueDetailsPanel(refreshedPanelEntry);
                    }
                }

                const snapshot =
                    JSON.stringify(
                        entries
                    );

                if (
                    snapshot !==
                    lastQueueSnapshot
                ) {
                    lastQueueSnapshot =
                        snapshot;

                    renderDashboardQueue(
                        entries
                    );
                }
            })
            .catch(function (error) {

                console.error(
                    'Failed to load dashboard queue:',
                    error
                );

                dashboardQueueList.innerHTML =
                    '<div class="queue-empty">' +
                        'The queue could not be loaded.' +
                    '</div>';
            })
            .finally(function () {

                queueRequestRunning =
                    false;
            });
    }

    /*
       Load immediately when the dashboard opens.
    */
    loadDashboardQueue();

    /*
       Changes from another LAN device arrive as live events
       (js/live-sync.js) instead of polling every 0.75 s.
    */
    if (window.AccucheckLive) {
        AccucheckLive.on('queue_changed', loadDashboardQueue, { debounce: 50 });
        AccucheckLive.onSync(loadDashboardQueue);
    } else {
        setInterval(loadDashboardQueue, 30000);
    }

    document.addEventListener(
        'visibilitychange',
        function () {

            if (
                document.visibilityState ===
                'visible'
            ) {
                lastQueueSnapshot = '';

                loadDashboardQueue();
            }
        }
    );

    window.addEventListener(
        'pageshow',
        function () {

            lastQueueSnapshot = '';

            loadDashboardQueue();
        }
    );


    /* Refresh immediately when Laboratory Results changes in another
       open Accucheck tab. BroadcastChannel covers same-browser tabs;
       the storage event provides a broad fallback. */
    function refreshQueueAfterLaboratoryChange() {
        lastQueueSnapshot = '';
        loadDashboardQueue();
    }

    window.addEventListener(
        'accucheck:laboratory-results-changed',
        refreshQueueAfterLaboratoryChange
    );

    window.addEventListener('storage', function (event) {
        if (event.key === 'accucheck:laboratory-results-changed') {
            refreshQueueAfterLaboratoryChange();
        }
    });

    if ('BroadcastChannel' in window) {
        const laboratorySyncChannel = new BroadcastChannel(
            'accucheck-laboratory-sync'
        );
        laboratorySyncChannel.addEventListener(
            'message',
            refreshQueueAfterLaboratoryChange
        );
    }

});


/* V21 DASHBOARD LAB READING — seamless live findings and smooth modals */
document.addEventListener('DOMContentLoaded', function () {
    const list = document.getElementById('dashboardLabReadingList');
    if (!list) return;

    const pendingCountNode = document.getElementById('dashboardLabPendingCount');
    const reviewedCountNode = document.getElementById('dashboardLabReviewedCount');
    const hostWorkstation = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
    const reviewOverlay = document.getElementById('readingReviewOverlay');
    const removeOverlay = document.getElementById('removeReadingOverlay');
    const pdfOverlay = document.getElementById('readingPdfOverlay');
    const pdfFrame = document.getElementById('readingPdfFrame');
    const pdfTitle = document.getElementById('readingPdfTitle');
    const closePdfButton = document.getElementById('closeReadingPdfBtn');

    let readingRecords = [];
    let activeReading = null;

    const readingFindingsInput =
        document.getElementById('readingFindings');

    function resizeReadingFindings() {
        if (!readingFindingsInput) return;

        readingFindingsInput.style.height = 'auto';

        const minimumHeight =
            window.matchMedia('(max-width: 680px)').matches
                ? 118
                : 160;

        readingFindingsInput.style.height =
            Math.max(
                minimumHeight,
                readingFindingsInput.scrollHeight
            ) + 'px';
    }

    if (readingFindingsInput) {
        readingFindingsInput.addEventListener(
            'input',
            resizeReadingFindings
        );
    }

    window.addEventListener('resize', function () {
        if (
            reviewOverlay &&
            reviewOverlay.classList.contains('is-open')
        ) {
            resizeReadingFindings();
        }
    });
    let lastReadingSnapshot = '';
    let readingRequestRunning = false;

    function animateReadingCount(element, targetValue) {
        if (!element) return;

        const target = Math.max(0, Number(targetValue) || 0);
        const storedValue = Number(element.dataset.countValue);
        const displayedValue = Number(String(element.textContent || '').trim());

        const startValue = Number.isFinite(storedValue)
            ? storedValue
            : (Number.isFinite(displayedValue) ? displayedValue : 0);

        if (element._countAnimationFrame) {
            window.cancelAnimationFrame(element._countAnimationFrame);
        }

        element.dataset.countValue = String(target);

        if (startValue === target) {
            element.textContent = String(target);
            element.classList.remove('is-counting');
            return;
        }

        const difference = target - startValue;
        const duration = 700;
        const startedAt = performance.now();

        element.classList.remove('is-counting');
        void element.offsetWidth;
        element.classList.add('is-counting');

        function updateCounter(now) {
            const elapsed = now - startedAt;
            const progress = Math.min(1, elapsed / duration);
            const eased = progress < 0.5
                ? 4 * progress * progress * progress
                : 1 - Math.pow(-2 * progress + 2, 3) / 2;

            const current = Math.round(startValue + (difference * eased));
            element.textContent = String(current);

            if (progress < 1) {
                element._countAnimationFrame =
                    window.requestAnimationFrame(updateCounter);
                return;
            }

            element.textContent = String(target);
            element.classList.remove('is-counting');
            element._countAnimationFrame = null;
        }

        element._countAnimationFrame =
            window.requestAnimationFrame(updateCounter);
    }

    function escapeReadingText(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function setReadingModal(overlay, shouldOpen) {
        if (!overlay) return;

        const panel = overlay.querySelector(
            '.modal-box, .confirmation-box'
        );

        if (overlay._closeTimer) {
            window.clearTimeout(overlay._closeTimer);
            overlay._closeTimer = null;
        }

        if (shouldOpen) {
            overlay.classList.remove('is-closing');
            if (panel) {
                panel.classList.remove('is-closing');
            }

            overlay.setAttribute('aria-hidden', 'false');

            if (panel) {
                panel.classList.remove('desktop-animation-restart');
                void panel.offsetWidth;
                panel.classList.add('desktop-animation-restart');
            }

            window.requestAnimationFrame(function () {
                overlay.classList.add('is-open');
            });

            window.setTimeout(function () {
                if (panel) {
                    panel.classList.remove('desktop-animation-restart');
                }
            }, 520);

            return;
        }

        if (!overlay.classList.contains('is-open')) {
            overlay.setAttribute('aria-hidden', 'true');
            return;
        }

        overlay.classList.add('is-closing');

        if (panel) {
            panel.classList.add('is-closing');
        }

        overlay._closeTimer = window.setTimeout(function () {
            overlay.classList.remove('is-open', 'is-closing');

            if (panel) {
                panel.classList.remove('is-closing');
            }

            overlay.setAttribute('aria-hidden', 'true');
            overlay.scrollTop = 0;

            if (panel) {
                panel.scrollTop = 0;
            }

            overlay._closeTimer = null;
        }, 360);
    }

    function formatReadingDate(value) {
        const parsed = new Date(value);
        if (Number.isNaN(parsed.getTime())) return 'Date unavailable';
        return parsed.toLocaleString('en-US', {
            month: 'short', day: 'numeric', year: 'numeric',
            hour: 'numeric', minute: '2-digit'
        });
    }

    function createReadingSnapshot(records) {
        return JSON.stringify(records.map(function (record) {
            return {
                readingId: record.readingId,
                status: record.status,
                reviewedAt: record.reviewedAt,
                doctorFindings: record.doctorFindings,
                displayName: record.displayName,
                fileUrl: record.fileUrl,
                uploadedAt: record.uploadedAt,
                patientName: record.patientName
            };
        }));
    }

    function localDateKey(value) {
        const parsed = value instanceof Date ? value : new Date(value);
        if (Number.isNaN(parsed.getTime())) return '';

        const year = parsed.getFullYear();
        const month = String(parsed.getMonth() + 1).padStart(2, '0');
        const day = String(parsed.getDate()).padStart(2, '0');
        return year + '-' + month + '-' + day;
    }

    function isReadingFromToday(record) {
        return localDateKey(record.uploadedAt) === localDateKey(new Date());
    }

    function scheduleMidnightReadingReset() {
        const now = new Date();
        const nextMidnight = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate() + 1,
            0, 0, 0, 80
        );

        window.setTimeout(function () {
            lastReadingSnapshot = '';
            renderReadingRecords();
            loadReadingRecords(true);
            scheduleMidnightReadingReset();
        }, Math.max(1000, nextMidnight.getTime() - now.getTime()));
    }

    function renderReadingRecords(options) {
        const settings = options || {};
        const enteringIds = Array.isArray(settings.enteringIds)
            ? settings.enteringIds
            : [];
        const visibleRecords = readingRecords
            .filter(function (record) {
                return record.status !== 'removed' && isReadingFromToday(record);
            })
            .sort(function (a, b) {
                return Date.parse(b.uploadedAt || 0) - Date.parse(a.uploadedAt || 0);
            });

        const pendingTotal = visibleRecords.filter(function (record) {
            return record.status !== 'reviewed';
        }).length;

        const reviewedTotal = visibleRecords.filter(function (record) {
            return record.status === 'reviewed';
        }).length;

        animateReadingCount(pendingCountNode, pendingTotal);
        animateReadingCount(reviewedCountNode, reviewedTotal);

        if (!visibleRecords.length) {
            list.innerHTML = '<div class="dashboard-reading-empty">No laboratory readings for today.</div>';
            return;
        }

        list.innerHTML = visibleRecords.map(function (record) {
            const status = record.status === 'reviewed' ? 'reviewed' : 'pending';
            const findings = String(record.doctorFindings || '').trim();
            const findingsHtml = findings
                ? '<div class="dashboard-reading-findings is-reviewed">' +
                    '<strong>Doctor’s Findings</strong>' +
                    '<p>' + escapeReadingText(findings).replace(/\n/g, '<br>') + '</p>' +
                  '</div>'
                : '<div class="dashboard-reading-findings is-pending">' +
                    '<strong>Doctor’s Findings</strong>' +
                    '<p>No findings have been entered yet.</p>' +
                  '</div>';

            const filenameControl = record.fileUrl
                ? '<button class="dashboard-reading-item__filename-btn" type="button" ' +
                    'data-view-reading-pdf="' + escapeReadingText(record.readingId) + '" ' +
                    'aria-label="Open ' + escapeReadingText(record.displayName || 'laboratory reading PDF') + '">' +
                    '<span class="dashboard-reading-filename-icon" aria-hidden="true"></span>' +
                    '<span>' + escapeReadingText(record.displayName || 'Laboratory file') + '</span>' +
                  '</button>'
                : '<p class="dashboard-reading-item__filename">' +
                    escapeReadingText(record.displayName || 'Laboratory file') +
                  '</p>';

            const reviewButtonLabel =
                status === 'reviewed' || findings
                    ? 'Edit Findings'
                    : 'Read';

            /*
               Host/secretary:
               - may remove a Lab Reading
               - cannot open Read/Edit Findings

               Connected doctor device:
               - may open Read/Edit Findings
               - cannot remove the record
            */
            const actionButtons = hostWorkstation
                ? (
                    '<div class="dashboard-reading-actions dashboard-reading-actions--host">' +
                        '<button class="dashboard-reading-action dashboard-reading-action--remove" ' +
                            'type="button" data-remove-reading="' +
                            escapeReadingText(record.readingId) +
                            '" aria-label="Remove laboratory reading">×</button>' +
                    '</div>'
                )
                : (
                    '<div class="dashboard-reading-actions dashboard-reading-actions--doctor">' +
                        '<button class="dashboard-reading-action dashboard-reading-action--read" ' +
                            'type="button" data-read="' +
                            escapeReadingText(record.readingId) +
                        '">' +
                            escapeReadingText(reviewButtonLabel) +
                        '</button>' +
                    '</div>'
                );

            const animationClass =
                enteringIds.indexOf(record.readingId) !== -1
                    ? ' is-entering'
                    : (
                        settings.highlightId === record.readingId
                            ? ' is-live-updated'
                            : ''
                    );

            return '<article class="dashboard-reading-item' +
                    animationClass +
                    '" data-reading-id="' + escapeReadingText(record.readingId) +
                    '" data-status="' + status + '">' +
                '<div class="dashboard-reading-item__top">' +
                    '<strong class="dashboard-reading-item__patient">' +
                        escapeReadingText(record.patientName || 'Unknown Patient') +
                    '</strong>' +
                    '<span class="dashboard-reading-item__status dashboard-reading-item__status--' + status + '">' +
                        escapeReadingText(status) +
                    '</span>' +
                '</div>' +
                filenameControl +
                (actionButtons
                    ? '<div class="dashboard-reading-card__controls">' + actionButtons + '</div>'
                    : '') +
                findingsHtml +
                '<span class="dashboard-reading-item__date">' +
                    escapeReadingText(formatReadingDate(record.uploadedAt)) +
                '</span>' +
            '</article>';
        }).join('');

        const enteringCards = list.querySelectorAll(
            '.dashboard-reading-item.is-entering'
        );

        enteringCards.forEach(function (card, index) {
            card.style.animationDelay = (index * 55) + 'ms';

            window.requestAnimationFrame(function () {
                card.classList.remove('is-entering');
                void card.offsetWidth;
                card.classList.add('is-entering');
            });

            window.setTimeout(function () {
                card.classList.remove('is-entering');
                card.style.animationDelay = '';
            }, 900 + (index * 55));
        });
    }

    async function loadReadingRecords(forceRender) {
        if (readingRequestRunning) return;
        readingRequestRunning = true;

        try {
            // Unchanged readings are answered with 304 (cached copy reused).
            const data = window.AccucheckLive
                ? (await AccucheckLive.getJson('/api/laboratory-readings')).data
                : await fetch('/api/laboratory-readings', { cache: 'no-store' }).then(function (response) {
                    if (!response.ok) throw new Error('Unable to load laboratory files.');
                    return response.json();
                });
            const newRecords = Array.isArray(data.records)
                ? data.records
                : [];

            const newSnapshot = createReadingSnapshot(newRecords);

            if (!forceRender && newSnapshot === lastReadingSnapshot) {
                return;
            }

            const oldVisibleIds = readingRecords
                .filter(function (record) {
                    return record.status !== 'removed' &&
                        isReadingFromToday(record);
                })
                .map(function (record) {
                    return record.readingId;
                });

            const newVisibleIds = newRecords
                .filter(function (record) {
                    return record.status !== 'removed' &&
                        isReadingFromToday(record);
                })
                .map(function (record) {
                    return record.readingId;
                });

            const enteringIds = newVisibleIds.filter(function (readingId) {
                return oldVisibleIds.indexOf(readingId) === -1;
            });

            const leavingIds = oldVisibleIds.filter(function (readingId) {
                return newVisibleIds.indexOf(readingId) === -1;
            });

            const applyNewRecords = function () {
                readingRecords = newRecords;
                lastReadingSnapshot = newSnapshot;
                renderReadingRecords({
                    enteringIds: enteringIds
                });
            };

            if (leavingIds.length) {
                leavingIds.forEach(function (readingId) {
                    const selector =
                        '[data-reading-id="' +
                        CSS.escape(readingId) +
                        '"]';

                    const card = list.querySelector(selector);

                    if (card) {
                        card.classList.add('is-removing');
                    }
                });

                window.setTimeout(applyNewRecords, 360);
                return;
            }

            applyNewRecords();
        } catch (error) {
            if (!lastReadingSnapshot) {
                list.innerHTML =
                    '<div class="dashboard-reading-empty">' +
                    escapeReadingText(
                        error.message ||
                        'Unable to load laboratory files.'
                    ) +
                    '</div>';
            }
        } finally {
            readingRequestRunning = false;
        }
    }

    list.addEventListener('click', function (event) {
        const button = event.target.closest('[data-read], [data-remove-reading], [data-view-reading-pdf]');
        if (!button) return;
        event.preventDefault();
        event.stopPropagation();

        if (
            hostWorkstation &&
            button.matches('[data-read]')
        ) {
            return;
        }

        if (
            !hostWorkstation &&
            button.matches('[data-remove-reading]')
        ) {
            return;
        }

        const readingId = button.dataset.read || button.dataset.removeReading || button.dataset.viewReadingPdf;
        activeReading = readingRecords.find(function (record) {
            return record.readingId === readingId;
        }) || null;
        if (!activeReading) return;

        if (button.dataset.viewReadingPdf) {
            if (!activeReading.fileUrl || !pdfOverlay || !pdfFrame) return;
            if (pdfTitle) pdfTitle.textContent = activeReading.displayName || 'Laboratory Reading PDF';
            pdfFrame.src = activeReading.fileUrl +
                '?v=' + encodeURIComponent(activeReading.reviewedAt || activeReading.uploadedAt || Date.now());
            setReadingModal(pdfOverlay, true);
            return;
        }

        if (button.dataset.read) {
            document.getElementById('readingReviewPatient').textContent =
                activeReading.patientName || 'Unknown Patient';
const findingsInput =
                document.getElementById('readingFindings');

            findingsInput.value =
                activeReading.doctorFindings || '';

            resizeReadingFindings();

            if (reviewOverlay) {
                reviewOverlay.scrollTop = 0;
            }

            const reviewModal =
                reviewOverlay
                    ? reviewOverlay.querySelector('.reading-review-modal')
                    : null;

            if (reviewModal) {
                reviewModal.scrollTop = 0;
            }

            setReadingModal(reviewOverlay, true);

            window.setTimeout(function () {
                if (reviewOverlay) {
                    reviewOverlay.scrollTop = 0;
                }

                if (reviewModal) {
                    reviewModal.scrollTop = 0;
                }

                resizeReadingFindings();
                findingsInput.focus({
                    preventScroll: true
                });
            }, 180);

            return;
        }

        setReadingModal(removeOverlay, true);
    });

    const saveFindingsButton = document.getElementById('saveReadingFindingsBtn');
    if (saveFindingsButton) {
        saveFindingsButton.addEventListener('click', async function () {
            if (!activeReading) return;
            saveFindingsButton.disabled = true;
            const findings = document.getElementById('readingFindings').value.trim();

            try {
                const response = await fetch(
                    '/api/laboratory-readings/' + encodeURIComponent(activeReading.readingId),
                    {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ doctorFindings: findings })
                    }
                );
                if (!response.ok) {
                    const data = await response.json().catch(function () { return {}; });
                    throw new Error(data.error || 'Unable to save findings.');
                }

                const updatedId = activeReading.readingId;
                const reviewedAt = new Date().toISOString();
                readingRecords = readingRecords.map(function (record) {
                    return record.readingId === updatedId
                        ? Object.assign({}, record, {
                            doctorFindings: findings,
                            status: 'reviewed',
                            reviewedAt: reviewedAt
                        })
                        : record;
                });
                lastReadingSnapshot = createReadingSnapshot(readingRecords);

                setReadingModal(reviewOverlay, false);
                renderReadingRecords({ highlightId: updatedId });
                window.setTimeout(function () { loadReadingRecords(false); }, 350);
            } catch (error) {
                window.alert(error.message || 'Unable to save findings.');
            } finally {
                saveFindingsButton.disabled = false;
            }
        });
    }

    const confirmRemoveButton = document.getElementById('confirmRemoveReadingBtn');
    if (confirmRemoveButton) {
        confirmRemoveButton.addEventListener('click', async function () {
            if (!activeReading) return;
            confirmRemoveButton.disabled = true;
            const removedId = activeReading.readingId;
            const card = list.querySelector('[data-reading-id="' + CSS.escape(removedId) + '"]');

            try {
                const response = await fetch(
                    '/api/laboratory-readings/' + encodeURIComponent(removedId),
                    { method: 'DELETE' }
                );
                if (!response.ok) {
                    const data = await response.json().catch(function () { return {}; });
                    throw new Error(data.error || 'Unable to remove laboratory file.');
                }

                setReadingModal(removeOverlay, false);
                if (card) card.classList.add('is-removing');

                window.setTimeout(function () {
                    readingRecords = readingRecords.filter(function (record) {
                        return record.readingId !== removedId;
                    });
                    lastReadingSnapshot = createReadingSnapshot(readingRecords);
                    renderReadingRecords();
                    loadReadingRecords(false);
                }, 340);
            } catch (error) {
                window.alert(error.message || 'Unable to remove laboratory file.');
            } finally {
                confirmRemoveButton.disabled = false;
            }
        });
    }

    ['closeReadingReviewBtn', 'cancelReadingReviewBtn'].forEach(function (buttonId) {
        const button = document.getElementById(buttonId);
        if (button) button.addEventListener('click', function () {
            setReadingModal(reviewOverlay, false);
        });
    });

    const cancelRemoveButton = document.getElementById('cancelRemoveReadingBtn');
    if (cancelRemoveButton) cancelRemoveButton.addEventListener('click', function () {
        setReadingModal(removeOverlay, false);
    });

    [reviewOverlay, removeOverlay].forEach(function (overlay) {
        if (!overlay) return;
        overlay.addEventListener('click', function (event) {
            if (event.target === overlay) setReadingModal(overlay, false);
        });
    });

    function closeReadingPdfViewer() {
        setReadingModal(pdfOverlay, false);
        window.setTimeout(function () {
            if (pdfFrame) pdfFrame.src = 'about:blank';
        }, 320);
    }

    if (closePdfButton) closePdfButton.addEventListener('click', closeReadingPdfViewer);
    if (pdfOverlay) pdfOverlay.addEventListener('click', function (event) {
        if (event.target === pdfOverlay) closeReadingPdfViewer();
    });

    loadReadingRecords(true);
    scheduleMidnightReadingReset();
    // Live events instead of polling every 2 seconds.
    if (window.AccucheckLive) {
        AccucheckLive.on('readings_changed', function () { loadReadingRecords(false); }, { debounce: 100 });
        AccucheckLive.onSync(function () { loadReadingRecords(false); });
    } else {
        window.setInterval(function () { loadReadingRecords(false); }, 30000);
    }
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') loadReadingRecords(false);
    });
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
