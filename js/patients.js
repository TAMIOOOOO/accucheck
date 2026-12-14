document.addEventListener('DOMContentLoaded', function () {

    const patientList = document.getElementById('patientList');
    if (!patientList) return;

    const registerOverlay = document.getElementById('registerOverlay');
    const registerForm = document.getElementById('registerForm');
    const patientIdInput = document.getElementById('patientId');
    const openRegisterBtn = document.getElementById('openRegisterBtn');
    const closeRegisterBtn = document.getElementById('closeRegisterBtn');
    const avatarCircle = document.getElementById('avatarCircle');
    const avatarVideo = document.getElementById('avatarVideo');
    const avatarPreview = document.getElementById('avatarPreview');
    const avatarPlaceholder = document.getElementById('avatarPlaceholder');
    const avatarCanvas = document.getElementById('avatarCanvas');
    const cameraBtn = document.getElementById('cameraBtn');
    const uploadBtn = document.getElementById('uploadBtn');
    const fileInput = document.getElementById('fileInput');
    const captureBtn = document.getElementById('captureBtn');
    const cancelCameraBtn = document.getElementById('cancelCameraBtn');
    const editProfileBtn = document.getElementById('editProfileBtn');
    const editOverlay = document.getElementById('editOverlay');
    const closeEditBtn = document.getElementById('closeEditBtn');
    const editForm = document.getElementById('editForm');
    const editPatientId = document.getElementById('editPatientId');
    const editAvatarPreview = document.getElementById('editAvatarPreview');
    const editAvatarPlaceholder = document.getElementById('editAvatarPlaceholder');
    const editAvatarRemoveBtn = document.getElementById('editAvatarRemoveBtn');
    const editCameraBtn = document.getElementById('editCameraBtn');
    const editUploadBtn = document.getElementById('editUploadBtn');
    const editFileInput = document.getElementById('editFileInput');

    const deletePatientConfirmOverlay =
        document.getElementById(
            'deletePatientConfirmOverlay'
        );

    const deletePatientConfirmName =
        document.getElementById(
            'deletePatientConfirmName'
        );

    const cancelDeletePatientBtn =
        document.getElementById(
            'cancelDeletePatientBtn'
        );

    const confirmDeletePatientBtn =
        document.getElementById(
            'confirmDeletePatientBtn'
        );
    
    const deleteLabConfirmOverlay =
    document.getElementById(
        'deleteLabConfirmOverlay'
    );

    const deleteLabConfirmName =
        document.getElementById(
            'deleteLabConfirmName'
        );

    const cancelDeleteLabBtn =
        document.getElementById(
            'cancelDeleteLabBtn'
        );

    const confirmDeleteLabBtn =
        document.getElementById(
            'confirmDeleteLabBtn'
        );

    const editConfirmOverlay =
        document.getElementById(
            'editConfirmOverlay'
        );

    const cancelEditConfirmBtn =
        document.getElementById(
            'cancelEditConfirmBtn'
        );

    const confirmEditSaveBtn =
        document.getElementById(
            'confirmEditSaveBtn'
        );

    let currentEditPatient = null;
    let editPhotoDataUrl = '';

    let pendingDeletePatient = null;
    let pendingDeleteCard = null;

    let pendingDeleteLabResult = null;
    let pendingDeleteLabItem = null;

    /*
    Temporarily stores the edited information
    while waiting for confirmation.
    */
    let pendingUpdatedPatient = null;

    let currentPhotoDataUrl = '';
    let cameraStream = null;
    let activeAvatarTarget = 'register'; // 'register' or 'edit' — tracks which avatar circle to update

    const viewOverlay =
    document.getElementById('viewOverlay');

    const closeViewBtn =
        document.getElementById('closeViewBtn');

    const laboratoryResultsList =
        document.getElementById(
            'laboratoryResultsList'
        );

    const laboratoryResultsEmpty =
        document.getElementById(
            'laboratoryResultsEmpty'
        );

    const consultationHistoryList =
        document.getElementById('consultationHistoryList');

    const consultationHistoryEmpty =
        document.getElementById('consultationHistoryEmpty');

    let consultationHistoryRequestId = 0;
    let consultationHistorySignature = '';
    const consultationHistoryRecords = new Map();
    let activeConsultationHistoryRecord = null;
    let pendingDeleteConsultationHistory = null;
    let pendingDeleteConsultationHistoryItem = null;

    const deleteConsultationHistoryConfirmOverlay =
        document.getElementById('deleteConsultationHistoryConfirmOverlay');

    const deleteConsultationHistoryConfirmName =
        document.getElementById('deleteConsultationHistoryConfirmName');

    const cancelDeleteConsultationHistoryBtn =
        document.getElementById('cancelDeleteConsultationHistoryBtn');

    const confirmDeleteConsultationHistoryBtn =
        document.getElementById('confirmDeleteConsultationHistoryBtn');

    const consultationRecordOverlay =
        document.getElementById('consultationRecordOverlay');
    const closeConsultationRecordBtn =
        document.getElementById('closeConsultationRecordBtn');
    const printConsultationRxBtn =
        document.getElementById('printConsultationRxBtn');
    const consultationRecordTitle =
        document.getElementById('consultationRecordTitle');
    const consultationRecordSubtitle =
        document.getElementById('consultationRecordSubtitle');
    const consultationRecordBody =
        document.getElementById('consultationRecordBody');
    const rxPreviewOverlay =
        document.getElementById('rxPreviewOverlay');
    const rxPreviewBody =
        document.getElementById('rxPreviewBody');
    const cancelRxPreviewBtn =
        document.getElementById('cancelRxPreviewBtn');
    const confirmPrintRxBtn =
        document.getElementById('confirmPrintRxBtn');

    const labPdfOverlay =
        document.getElementById('labPdfOverlay');

    const closeLabPdfBtn =
        document.getElementById('closeLabPdfBtn');

    const labPdfTitle =
        document.getElementById('labPdfTitle');

    const labPdfFrame =
        document.getElementById('labPdfFrame');
    
    const avatarLightboxOverlay =
        document.getElementById('avatarLightboxOverlay');

    const avatarLightboxImage =
        document.getElementById('avatarLightboxImage');

    const viewAvatarTrigger =
        document.getElementById('viewAvatarTrigger');

    const closeAvatarLightboxBtn =
        document.getElementById('closeAvatarLightboxBtn');

    const ANIMATION_MS = 250;
    // Kept for older call sites that reset it; the list is now refreshed by
    // ETag (unchanged list = 304) and live events instead of a snapshot diff.
    let lastPatientsSnapshot = '';

    /* Pagination state (allPatientsCache always holds ALL patients). */
    const PATIENT_PAGE_SIZES = [10, 25, 50];
    let patientPageSize = PATIENT_PAGE_SIZES[0];
    let patientCurrentPage = 1;
    let patientsLoadedOnce = false;

    function showToast(message) {
        const toast = document.getElementById('toast');
        if (!toast) return;

        toast.textContent = message;
        toast.classList.add('is-visible');

        clearTimeout(showToast._timer);
        showToast._timer = setTimeout(function () {
            toast.classList.remove('is-visible');
        }, 2500);
    }

    function openModal(overlay) {

    if (!overlay) {
        return;
    }

    const modalBox =
        overlay.querySelector(
            '.modal-box'
        );

    if (modalBox) {
        modalBox.scrollTop = 0;
    }

    /*
       The patient profile uses an inner scroll area,
       so reset that area too.
    */
    const profileLayout =
        overlay.querySelector(
            '.profile-layout'
        );

    if (profileLayout) {
        profileLayout.scrollTop = 0;
    }

    overlay.classList.remove(
        'is-closing'
    );

    overlay.classList.add(
        'is-open'
    );
}

    function closeModal(overlay) {
        overlay.classList.add('is-closing');
        overlay.classList.remove('is-open');
        setTimeout(function () {
            overlay.classList.remove('is-closing');
        }, ANIMATION_MS);
    }

    function generatePatientId(existingIds) {
        existingIds = existingIds || [];
        let digits = 4;

        while (true) {
            const maxValue = Math.pow(10, digits);
            const attemptsPerLength = 200;

            for (let attempt = 0; attempt < attemptsPerLength; attempt++) {
                const num = Math.floor(Math.random() * maxValue);
                const id = 'ACPT-' + num.toString().padStart(digits, '0');
                if (existingIds.indexOf(id) === -1) return id;
            }
            digits++;
        }
    }

    if (openRegisterBtn) {
        openRegisterBtn.addEventListener('click', function () {
            registerForm.reset();
            resetAvatarUI();

            // The complete list is already in memory; fetch it only if the
            // first load has not finished yet. (The server still rejects a
            // duplicate ID, and a new one is then generated.)
            (patientsLoadedOnce
                ? Promise.resolve(allPatientsCache)
                : fetch('/api/patients', { cache: 'no-store' })
                    .then(function (res) { return res.json(); }))
                .then(function (patients) {
                    const existingIds = patients.map(function (p) { return p.id; });
                    patientIdInput.value =
                        generatePatientId(existingIds);

                    const registerModal =
                        document.getElementById(
                            'registerModal'
                        );

                    if (registerModal) {
                        registerModal.scrollTop = 0;
                    }

                    openModal(registerOverlay);
                })
                .catch(function () {
                    patientIdInput.value =
                        generatePatientId([]);

                    const registerModal =
                        document.getElementById(
                            'registerModal'
                        );

                    if (registerModal) {
                        registerModal.scrollTop = 0;
                    }

                    openModal(registerOverlay);
                });
        });
    }

    if (closeRegisterBtn) {
    closeRegisterBtn.addEventListener(
        'click',
        function () {

            stopCamera();
            closeModal(registerOverlay);

            showToast(
                'Patient registration cancelled.'
            );
        }
    );
}

    if (registerForm) {
        registerForm.addEventListener('submit', function (e) {
            e.preventDefault();

            const patient = {
                id:patientIdInput.value,

                name:
                    document
                        .getElementById('fullName')
                        .value
                        .trim(),

                birthday:
                    document
                        .getElementById('birthday')
                        .value,

                sex:
                    document
                        .getElementById('sex')
                        .value,

                contact:
                    document
                        .getElementById('contact')
                        .value
                        .trim(),

                address:
                    document
                        .getElementById('address')
                        .value
                        .trim(),

                allergies:
                    document
                        .getElementById('allergies')
                        .value
                        .trim(),

                existingConditions:
                    document
                        .getElementById('existingConditions')
                        .value
                        .trim(),

                familyHistory:
                    document
                        .getElementById('familyHistory')
                        .value
                        .trim(),

                pastMedicalHistory:
                    document
                        .getElementById('pastMedicalHistory')
                        .value
                        .trim(),

                socialHistory:{
                    smoker:
                        document
                            .getElementById('isSmoker')
                            .checked,

                    alcoholicBeverageDrinker:
                        document
                            .getElementById('drinksAlcohol')
                            .checked
                },

                photo:currentPhotoDataUrl || ''
            };

            const requiredFields = [
                {
                    input:document.getElementById('fullName'),
                    value:patient.name
                },
                {
                    input:document.getElementById('birthday'),
                    value:patient.birthday
                },
                {
                    input:document.getElementById('sex'),
                    value:patient.sex
                },
                {
                    input:document.getElementById('contact'),
                    value:patient.contact
                },                {
                    input:document.getElementById('address'),
                    value:patient.address
                }
            ];

            let firstMissingInput = null;

            requiredFields.forEach(function (field) {

                const fieldContainer =
                    field.input.closest('.field');

                const isMissing =
                    !String(field.value || '').trim();

                if (fieldContainer) {
                    fieldContainer.classList.toggle(
                        'has-error',
                        isMissing
                    );
                }

                if (
                    isMissing &&
                    !firstMissingInput
                ) {
                    firstMissingInput =
                        field.input;
                }
            });

            if (firstMissingInput) {

                showToast(
                    'Please fill out all required patient information fields.'
                );

                firstMissingInput.focus();

                return;
            }

            const normalizedNewPatientName =
                    patient.name
                        .replace(/\s+/g, ' ')
                        .trim()
                        .toLowerCase();

                const duplicateRegisteredPatient =
                    allPatientsCache.some(
                        function (existingPatient) {

                            const existingName =
                                String(
                                    existingPatient.name || ''
                                )
                                    .replace(/\s+/g, ' ')
                                    .trim()
                                    .toLowerCase();

                            return (
                                existingName ===
                                normalizedNewPatientName
                            );
                        }
                    );

                if (duplicateRegisteredPatient) {

                    const fullNameField =
                        document
                            .getElementById('fullName')
                            .closest('.field');

                    if (fullNameField) {
                        fullNameField.classList.add(
                            'has-error'
                        );
                    }

                    showToast(
                        'A patient with this full name is already registered.'
                    );

                    document
                        .getElementById('fullName')
                        .focus();

                    return;
                }

            fetch('/api/patients', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(patient)
            })
                .then(function (response) {

    return response
        .json()
        .catch(function () {
            return {};
        })
        .then(function (data) {

            if (response.ok) {
                return data;
            }

            if (
                response.status === 409 &&
                data.code ===
                    'duplicate_patient_name'
            ) {
                throw new Error(
                    'A patient with this full name is already registered.'
                );
            }

            if (
                response.status === 409 &&
                data.code ===
                    'duplicate_patient_id'
            ) {
                patientIdInput.value =
                    generatePatientId([]);

                throw new Error(
                    'The generated Patient ID was already used. A new ID has been generated; please register again.'
                );
            }

            throw new Error(
                data.error ||
                'The patient profile could not be created.'
            );
        });
})
                .then(function (result) {

                    if (!result) {
                        return;
                    }

                    closeModal(registerOverlay);

                    // Show the new patient at once, on the page that holds it.
                    if (result.patient && result.patient.id) {
                        upsertPatientInCache(result.patient, { focusId: String(result.patient.id) });
                    } else {
                        loadPatients();
                    }

                    showToast(
                        'Patient profile created successfully.'
                    );
                })
                .catch(function (error) {

    console.error(
        'Failed to register patient:',
        error
    );

    showToast(
        error.message ||
        'The patient profile could not be created.'
    );
});
        });
    }

            [
            'fullName',
            'birthday',
            'contact',
            'address',
            'editFullName',
            'editBirthday',
            'editContact',
            'editAddress',
            'chiefComplaint'
        ].forEach(function (inputId) {

            const input =
                document.getElementById(inputId);

            if (!input) {
                return;
            }

            input.addEventListener(
                'input',
                function () {

                    if (!input.value.trim()) {
                        return;
                    }

                    const field =
                        input.closest('.field');

                    if (field) {
                        field.classList.remove(
                            'has-error'
                        );
                    }
                }
            );
        });

    if (closeViewBtn) {
        closeViewBtn.addEventListener('click', function () {
            closeModal(viewOverlay);
        });
    }

    function formatLaboratoryUploadDate(
        isoDate
    ) {
        if (!isoDate) return '';

        const date = new Date(isoDate);

        if (Number.isNaN(date.getTime())) {
            return '';
        }

        return date.toLocaleDateString(
            'en-US',
            {
                year: 'numeric',
                month: 'long',
                day: 'numeric'
            }
        );
    }

    function formatLaboratoryFileSize(
        sizeBytes
    ) {
        const bytes = Number(sizeBytes) || 0;

        if (bytes <= 0) {
            return 'PDF document';
        }

        if (bytes < 1024 * 1024) {
            return (
                Math.max(
                    1,
                    Math.round(bytes / 1024)
                ) +
                ' KB'
            );
        }

        return (
            (
                bytes /
                (1024 * 1024)
            ).toFixed(1) +
            ' MB'
        );
    }

    function openLaboratoryPdf(result) {
        if (
            !result ||
            !result.url ||
            !labPdfOverlay ||
            !labPdfFrame
        ) {
            return;
        }

        labPdfTitle.textContent =
            result.title ||
            result.fileName ||
            'Laboratory Result';

        const cacheVersion =
            result.uploadedAt ||
            Date.now().toString();

        const separator =
            result.url.indexOf('?') === -1
                ? '?'
                : '&';

        labPdfFrame.src =
            result.url +
            separator +
            'v=' +
            encodeURIComponent(cacheVersion);

        closeModal(viewOverlay);

        setTimeout(function () {
            openModal(labPdfOverlay);
        }, ANIMATION_MS);
    }

    function deleteLaboratoryResult(
    result,
    item
) {
    if (
        !currentEditPatient ||
        !result ||
        !result.id
    ) {
        return;
    }

    pendingDeleteLabResult = result;
    pendingDeleteLabItem = item;

    if (deleteLabConfirmName) {
        deleteLabConfirmName.textContent =
            result.title ||
            result.fileName ||
            'Laboratory Result';
    }

    openModal(
        deleteLabConfirmOverlay
    );
}

function cancelLaboratoryDeletion() {
    pendingDeleteLabResult = null;
    pendingDeleteLabItem = null;

    closeModal(
        deleteLabConfirmOverlay
    );
}

function confirmLaboratoryDeletion() {
    if (
        !currentEditPatient ||
        !pendingDeleteLabResult ||
        !pendingDeleteLabItem
    ) {
        return;
    }

    const result =
        pendingDeleteLabResult;

    const item =
        pendingDeleteLabItem;

    const patientId =
        currentEditPatient.id;

    const deleteButton =
        item.querySelector(
            '.laboratory-result-delete'
        );

    confirmDeleteLabBtn.disabled = true;
    confirmDeleteLabBtn.textContent =
        'Deleting...';

    item.classList.add(
        'is-removing'
    );

    if (deleteButton) {
        deleteButton.disabled = true;
    }

    const deleteUrl =
        '/api/patients/' +
        encodeURIComponent(patientId) +
        '/laboratory-results/' +
        encodeURIComponent(result.id);

    fetch(deleteUrl, {
        method: 'DELETE',
        cache: 'no-store'
    })
        .then(function (response) {
            return response
                .json()
                .catch(function () {
                    return {};
                })
                .then(function (data) {
                    return {
                        ok: response.ok,
                        data: data
                    };
                });
        })
        .then(function (responseResult) {
            if (!responseResult.ok) {
                throw new Error(
                    responseResult.data.error ||
                    'The laboratory result could not be deleted.'
                );
            }

            const updatedPatient =
                responseResult.data.patient;

            if (updatedPatient) {
                currentEditPatient =
                    updatedPatient;
            }

            closeModal(
                deleteLabConfirmOverlay
            );

            pendingDeleteLabResult = null;
            pendingDeleteLabItem = null;

            lastPatientsSnapshot = '';

            setTimeout(function () {
                if (item.isConnected) {
                    item.remove();
                }

                renderLaboratoryResults(
                    currentEditPatient &&
                    Array.isArray(
                        currentEditPatient
                            .laboratoryResults
                    )
                        ? currentEditPatient
                            .laboratoryResults
                        : []
                );

                refreshPatientsAfterLocalChange(
                    currentEditPatient && currentEditPatient.id,
                    updatedPatient
                );
            }, 300);

            showToast(
                'Laboratory result deleted.'
            );

            /* Immediately notify any open dashboard/queue page in this
               browser. Other LAN devices also receive the updated data
               through their live queue polling. */
            const laboratorySyncPayload = {
                patientId: patientId,
                laboratoryResultId: result.id,
                changedAt: Date.now()
            };

            window.dispatchEvent(
                new CustomEvent('accucheck:laboratory-results-changed', {
                    detail: laboratorySyncPayload
                })
            );

            try {
                localStorage.setItem(
                    'accucheck:laboratory-results-changed',
                    JSON.stringify(laboratorySyncPayload)
                );
            } catch (storageError) {
                /* Storage may be unavailable in private browsing. */
            }

            if ('BroadcastChannel' in window) {
                const laboratoryChannel = new BroadcastChannel(
                    'accucheck-laboratory-sync'
                );
                laboratoryChannel.postMessage(laboratorySyncPayload);
                laboratoryChannel.close();
            }
        })
        .catch(function (error) {
            console.error(
                'Failed to delete laboratory result:',
                error
            );

            item.classList.remove(
                'is-removing'
            );

            if (deleteButton) {
                deleteButton.disabled = false;
            }

            showToast(
                error.message ||
                'The laboratory result could not be deleted.'
            );
        })
        .finally(function () {
            confirmDeleteLabBtn.disabled =
                false;

            confirmDeleteLabBtn.textContent =
                'Yes, Delete Result';
        });
}

function createLaboratoryResultItem(
    result,
    isNewResult
) {
    const item =
        document.createElement('div');

    item.className =
        'laboratory-result-item';

    item.dataset.resultId =
        result.id || '';

    item.dataset.snapshot =
        JSON.stringify(result);

    item.setAttribute(
        'role',
        'button'
    );

    item.setAttribute(
        'tabindex',
        '0'
    );

    item.setAttribute(
        'aria-label',
        'Open ' +
        (
            result.title ||
            result.fileName ||
            'laboratory result'
        )
    );

    if (isNewResult) {
        item.classList.add(
            'is-entering'
        );
    }

    const iconWrap =
        document.createElement('span');

    iconWrap.className =
        'laboratory-result-item__icon';

    iconWrap.setAttribute(
        'aria-hidden',
        'true'
    );

    const icon =
        document.createElement('span');

    icon.className =
        'icon icon--laboratory';

    iconWrap.appendChild(icon);

    const content =
        document.createElement('span');

    content.className =
        'laboratory-result-item__content';

    const title =
        document.createElement('span');

    title.className =
        'laboratory-result-item__title';

    title.textContent =
        result.title ||
        result.fileName ||
        'Laboratory Result';

    const details =
        document.createElement('span');

    details.className =
        'laboratory-result-item__details';

    const uploadedDate =
        formatLaboratoryUploadDate(
            result.uploadedAt
        );

    const fileSize =
        formatLaboratoryFileSize(
            result.sizeBytes
        );

    details.textContent =
        uploadedDate
            ? uploadedDate + ' • ' + fileSize
            : fileSize;

    content.appendChild(title);
    content.appendChild(details);

    const openLabel =
        document.createElement('span');

    openLabel.className =
        'laboratory-result-item__open';

    openLabel.textContent = 'View';

    const deleteButton =
        document.createElement('button');

    deleteButton.type = 'button';

    deleteButton.className =
        'laboratory-result-delete';

    deleteButton.setAttribute(
        'aria-label',
        'Delete ' + title.textContent
    );

    deleteButton.setAttribute(
        'title',
        'Delete laboratory result'
    );

    const deleteIcon =
        document.createElement('span');

    deleteIcon.className =
        'icon icon--delete';

    deleteIcon.setAttribute(
        'aria-hidden',
        'true'
    );

    deleteButton.appendChild(
        deleteIcon
    );

    deleteButton.addEventListener(
        'click',
        function (event) {
            event.stopPropagation();

            deleteLaboratoryResult(
                result,
                item
            );
        }
    );

    item.addEventListener(
        'click',
        function () {
            if (
                !item.classList.contains(
                    'is-removing'
                )
            ) {
                openLaboratoryPdf(result);
            }
        }
    );

    item.addEventListener(
        'keydown',
        function (event) {
            if (event.target !== item) {
                return;
            }

            if (
                event.key === 'Enter' ||
                event.key === ' '
            ) {
                event.preventDefault();

                openLaboratoryPdf(result);
            }
        }
    );

    item.appendChild(iconWrap);
    item.appendChild(content);
    item.appendChild(openLabel);
    item.appendChild(deleteButton);

    return item;
}

function formatConsultationHistoryDate(value) {
    const parsed = new Date(value || '');

    if (Number.isNaN(parsed.getTime())) {
        return 'Date unavailable';
    }

    return parsed.toLocaleString('en-PH', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
    });
}

function formatConsultationHistoryCardDate(value) {
    const parsed = new Date(value);

    if (Number.isNaN(parsed.getTime())) {
        return 'Date unavailable';
    }

    return parsed.toLocaleDateString('en-PH', {
        month: 'long',
        day: 'numeric',
        year: 'numeric'
    });
}


function formatConsultationFollowUpDate(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';

    const exactDate = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (exactDate) {
        const year = Number(exactDate[1]);
        const month = Number(exactDate[2]) - 1;
        const day = Number(exactDate[3]);
        return new Date(year, month, day).toLocaleDateString('en-PH', {
            month: 'long',
            day: 'numeric',
            year: 'numeric'
        });
    }

    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return raw;
    return parsed.toLocaleDateString('en-PH', {
        month: 'long',
        day: 'numeric',
        year: 'numeric'
    });
}

function consultationHistoryDataSignature(entries, patientName) {
    return JSON.stringify((Array.isArray(entries) ? entries : []).map(function (entry) {
        return [
            entry.id || '',
            entry.actionAt || entry.queuedAt || '',
            entry.historyDeleted === true,
            entry.vitals || {},
            patientName || entry.patientName || ''
        ];
    }));
}

function renderConsultationHistory(entries, patientName, forceRender) {
    if (!consultationHistoryList || !consultationHistoryEmpty) return;

    const history = Array.isArray(entries)
        ? entries.slice().sort(function (a, b) {
            return new Date(b.actionAt || b.queuedAt || 0) -
                new Date(a.actionAt || a.queuedAt || 0);
        })
        : [];

    const nextSignature = consultationHistoryDataSignature(history, patientName);

    // Silent polling must not rebuild identical cards. Keeping the existing
    // DOM prevents the consultation date and card contents from flickering.
    if (!forceRender && nextSignature === consultationHistorySignature) {
        return;
    }

    consultationHistorySignature = nextSignature;
    consultationHistoryList.innerHTML = '';
    consultationHistoryRecords.clear();

    if (!history.length) {
        consultationHistoryEmpty.hidden = false;
        return;
    }

    consultationHistoryEmpty.hidden = true;

    history.forEach(function (entry) {
        const item = document.createElement('article');
        item.className = 'consultation-history-item';
        item.dataset.consultationHistoryId = String(entry.id || '');
        item.tabIndex = 0;
        item.setAttribute('role', 'button');
        item.setAttribute('aria-label', 'Open consultation record');
        consultationHistoryRecords.set(String(entry.id || ''), entry);

        const top = document.createElement('div');
        top.className = 'consultation-history-item__top';

        const title = document.createElement('div');
        title.className = 'consultation-history-item__date';
        title.textContent =
            String(patientName || entry.patientName || 'Patient').trim() +
            ' Consultation ' +
            formatConsultationHistoryCardDate(entry.actionAt || entry.queuedAt);

        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.className = 'consultation-history-item__delete';
        deleteButton.dataset.deleteConsultationHistory = String(entry.id || '');
        deleteButton.setAttribute('aria-label', 'Delete consultation history');
        deleteButton.innerHTML = '<span class="icon icon--delete" aria-hidden="true"></span>';

        top.appendChild(title);
        top.appendChild(deleteButton);
        item.appendChild(top);

        consultationHistoryList.appendChild(item);
    });
}

async function loadConsultationHistory(patientId, patientName, silent, forceRender) {
    if (!consultationHistoryList || !consultationHistoryEmpty) return;

    const requestId = ++consultationHistoryRequestId;

    if (!silent && !consultationHistorySignature) {
        consultationHistoryEmpty.hidden = true;
        consultationHistoryList.innerHTML =
            '<div class="consultation-history-loading">Loading consultation history...</div>';
    }

    try {
        // Only this patient's visits; an unchanged list is answered with 304.
        const historyUrl = '/api/queue?patientId=' + encodeURIComponent(patientId);
        const queueEntries = window.AccucheckLive
            ? (await AccucheckLive.getJson(historyUrl, { liveCache: ['queue_changed'] })).data
            : await fetch(historyUrl, { cache: 'no-store' }).then(function (response) {
                if (!response.ok) throw new Error('Could not load consultation history.');
                return response.json();
            });
        if (requestId !== consultationHistoryRequestId) return;

        const matchingEntries = (Array.isArray(queueEntries)
            ? queueEntries
            : []
        ).filter(function (entry) {
            return String(entry.patientId || '') === String(patientId || '') &&
                entry.status === 'completed' &&
                entry.historyDeleted !== true;
        });

        renderConsultationHistory(matchingEntries, patientName, forceRender === true);
    } catch (error) {
        if (requestId !== consultationHistoryRequestId || silent) return;
        consultationHistoryList.innerHTML = '';
        consultationHistoryEmpty.hidden = false;
        consultationHistorySignature = '';
    }
}

function consultationValue(record, keys, fallback) {
    const sources = [
        record || {},
        (record && record.consultationDetails) || {},
        (record && record.consultation) || {},
        (record && record.clinicalAssessment) || {},
        (record && record.treatmentPlan) || {}
    ];

    for (const source of sources) {
        for (const key of keys) {
            const value = source && source[key];
            if (value !== undefined && value !== null && String(value).trim() !== '') {
                return value;
            }
        }
    }
    return fallback || '';
}

function consultationDetailBlock(label, value, extraClass) {
    const safeValue = String(value || '').trim();
    return '<section class="consultation-record-section' + (extraClass ? ' ' + extraClass : '') + '">' +
        '<h3>' + escapeHtml(label) + '</h3>' +
        '<div class="consultation-record-section__content">' +
            (safeValue ? escapeHtml(safeValue).replace(/\n/g, '<br>') : '<span class="consultation-record-empty-value">Not recorded</span>') +
        '</div>' +
    '</section>';
}

function getConsultationMedicines(record) {
    const raw = consultationValue(record, ['medicines', 'prescriptions', 'prescription'], []);
    if (Array.isArray(raw)) return raw;
    return [];
}

function renderConsultationRecord(record) {
    if (!consultationRecordBody || !record) return;

    activeConsultationHistoryRecord = record;
    const patientName = String(record.patientName || currentEditPatient?.name || 'Patient').trim();
    const consultationDate = formatConsultationHistoryCardDate(record.actionAt || record.queuedAt);
    const vitals = record.vitals || {};
    const vitalItems = [
        ['Weight', vitals.weight || record.weight],
        ['Blood Pressure', vitals.bloodPressure || record.bloodPressure || record.bp],
        ['Pulse Rate', vitals.pulseRate || record.pulseRate || record.pulse],
        ['Temperature', vitals.temperature || record.temperature || record.temp]
    ];
    const medicines = getConsultationMedicines(record);

    if (consultationRecordTitle) consultationRecordTitle.textContent = patientName + ' Consultation';
    if (consultationRecordSubtitle) consultationRecordSubtitle.textContent = consultationDate;

    let medicinesHtml = '<section class="consultation-record-section consultation-record-section--wide">' +
        '<h3>Prescription</h3>';
    if (medicines.length) {
        medicinesHtml += '<div class="consultation-record-medicines">' + medicines.map(function (medicine) {
            const name = medicine.name || medicine.medicineName || medicine.medicine || 'Medicine';
            const dosage = medicine.dosage || medicine.dose || 'Not specified';
            const quantity = medicine.quantity || medicine.qty || 'Not specified';
            return '<div class="consultation-record-medicine">' +
                '<strong>' + escapeHtml(name) + '</strong>' +
                '<span>Dosage: ' + escapeHtml(dosage) + '</span>' +
                '<span>Quantity: ' + escapeHtml(quantity) + '</span>' +
            '</div>';
        }).join('') + '</div>';
    } else {
        medicinesHtml += '<div class="consultation-record-section__content"><span class="consultation-record-empty-value">No medicines prescribed</span></div>';
    }
    medicinesHtml += '</section>';

    consultationRecordBody.innerHTML =
        '<div class="consultation-record-summary">' +
            '<div><span>Patient</span><strong>' + escapeHtml(patientName) + '</strong></div>' +
            '<div><span>Date of Consultation</span><strong>' + escapeHtml(consultationDate) + '</strong></div>' +
        '</div>' +
        '<div class="consultation-record-chief-vitals">' +
            consultationDetailBlock('Symptoms / Chief Complaint', consultationValue(record, ['symptoms', 'chiefComplaint'], record.chiefComplaint), 'consultation-record-section--wide consultation-record-chief-complaint') +
            '<section class="consultation-record-section consultation-record-section--wide consultation-record-vital-section">' +
                '<h3>Vital Signs</h3>' +
                '<div class="consultation-record-vitals">' + vitalItems.map(function (item) {
                    return '<div><span>' + escapeHtml(item[0]) + '</span><strong>' + escapeHtml(item[1] || 'Not recorded') + '</strong></div>';
                }).join('') + '</div>' +
            '</section>' +
        '</div>' +
        '<div class="consultation-record-grid">' +
            consultationDetailBlock('History of Present Illness', consultationValue(record, ['historyOfPresentIllness', 'historyPresentIllness', 'hpi'])) +
            consultationDetailBlock('Diagnosis', consultationValue(record, ['diagnosis', 'primaryDiagnosis'])) +
            medicinesHtml +
            consultationDetailBlock('Additional Notes', consultationValue(record, ['additionalNotes', 'notes', 'privateNotes'])) +
            consultationDetailBlock('Follow-up Date', formatConsultationFollowUpDate(consultationValue(record, ['followUpDate', 'followupDate']))) +
        '</div>';
}

function showConsultationRecordOverlay(record) {
    if (!consultationRecordOverlay || !record) return;
    renderConsultationRecord(record);
    consultationRecordOverlay.classList.remove('is-closing');
    consultationRecordOverlay.classList.add('is-open');
    consultationRecordOverlay.setAttribute('aria-hidden', 'false');
    document.body.classList.add('consultation-record-open');
    if (consultationRecordBody) consultationRecordBody.scrollTop = 0;
}

function openConsultationRecord(record) {
    if (!consultationRecordOverlay || !record) return;
    activeConsultationHistoryRecord = record;

    if (viewOverlay && viewOverlay.classList.contains('is-open')) {
        closeModal(viewOverlay);
        window.setTimeout(function () {
            showConsultationRecordOverlay(record);
        }, ANIMATION_MS);
        return;
    }

    showConsultationRecordOverlay(record);
}

function hideConsultationRecordOverlay(callback, preserveRecord) {
    if (!consultationRecordOverlay || !consultationRecordOverlay.classList.contains('is-open')) {
        if (typeof callback === 'function') callback();
        return;
    }
    consultationRecordOverlay.classList.add('is-closing');
    window.setTimeout(function () {
        consultationRecordOverlay.classList.remove('is-open', 'is-closing');
        consultationRecordOverlay.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('consultation-record-open');
        if (!preserveRecord) activeConsultationHistoryRecord = null;
        if (typeof callback === 'function') callback();
    }, 240);
}

function closeConsultationRecord() {
    hideConsultationRecordOverlay(function () {
        if (viewOverlay && currentEditPatient) openModal(viewOverlay);
    }, false);
}

function buildRxPreviewMarkup(record) {
    const patient = currentEditPatient || {};
    const patientName = String(record.patientName || patient.name || 'Patient').trim();
    const consultationDate = formatConsultationHistoryCardDate(record.actionAt || record.queuedAt);
    const medicines = getConsultationMedicines(record);
    const followUp = formatConsultationFollowUpDate(
        consultationValue(record, ['followUpDate', 'followupDate'])
    );

    const savedAge = consultationValue(record, ['patientAge', 'age'], patient.age || '');
    const patientBirthday = consultationValue(
        record,
        ['patientBirthday', 'birthday', 'birthdate', 'dateOfBirth'],
        patient.birthday || patient.birthdate || patient.dateOfBirth || ''
    );
    const age = String(
        savedAge || calculateAge(patientBirthday) || ''
    ).replace(/\s*years?\s*old\s*/gi, '').trim();
    const sex = String(
        consultationValue(record, ['patientSex', 'sex'], patient.sex || patient.gender || '')
    ).trim();
    const address = String(
        consultationValue(record, ['patientAddress', 'address'], patient.address || '')
    ).trim();

    const rowsPerPage = 7;
    const pageCount = Math.max(1, Math.ceil(medicines.length / rowsPerPage));
    const pages = [];

    function rxHeader() {
        return '<header class="rx-a5-header">' +
            '<h1>ACCUCHECK DIAGNOSTIC CLINIC</h1>' +
            '<h2>Angelita San Gabriel-Soberano, M.D.</h2>' +
            '<h3>INTERNAL MEDICINE</h3>' +
            '<div class="rx-a5-clinic-info">' +
                '<p>41 General Trias Street, Barangay Bagumbayan, General Trias City, Cavite</p>' +
                '<p><strong>CLINIC SCHEDULE</strong></p>' +
                '<p>Monday to Friday: 10:00 AM - 12:00 NN</p>' +
                '<p>Tel. No.: (046) 437-7880 ; CP Nos.: 09257814492 / 09437087373 / 09285022957</p>' +
            '</div>' +
        '</header>';
    }

    function patientDetails() {
        return '<section class="rx-a5-patient">' +
            '<div class="rx-a5-patient-row">' +
                '<span class="rx-a5-field rx-a5-field--patient"><b>Patient:</b><em>' + escapeHtml(patientName) + '</em></span>' +
                '<span class="rx-a5-field rx-a5-field--age"><b>Age:</b><em>' + escapeHtml(age) + '</em></span>' +
                '<span class="rx-a5-field rx-a5-field--sex"><b>Sex:</b><em>' + escapeHtml(sex) + '</em></span>' +
            '</div>' +
            '<div class="rx-a5-patient-row">' +
                '<span class="rx-a5-field rx-a5-field--address"><b>Address:</b><em>' + escapeHtml(address) + '</em></span>' +
                '<span class="rx-a5-field rx-a5-field--date"><b>Date:</b><em>' + escapeHtml(consultationDate) + '</em></span>' +
            '</div>' +
        '</section>';
    }

    function medicineTable(pageMedicines) {
        const filled = pageMedicines.slice();
        while (filled.length < rowsPerPage) filled.push(null);
        return '<section class="rx-a5-prescription">' +
            '<img class="rx-a5-logo" src="images/rx.svg" alt="Rx">' +
            '<table class="rx-a5-table">' +
                '<colgroup><col class="rx-a5-col-medicine"><col class="rx-a5-col-dosage"><col class="rx-a5-col-qty"></colgroup>' +
                '<thead><tr><th></th><th>Dosage</th><th>QTY</th></tr></thead>' +
                '<tbody>' + filled.map(function (medicine) {
                    if (!medicine) return '<tr><td>&nbsp;</td><td></td><td></td></tr>';
                    return '<tr>' +
                        '<td>' + escapeHtml(medicine.name || medicine.medicineName || medicine.medicine || '') + '</td>' +
                        '<td>' + escapeHtml(medicine.dosage || medicine.dose || '') + '</td>' +
                        '<td>' + escapeHtml(medicine.quantity || medicine.qty || '') + '</td>' +
                    '</tr>';
                }).join('') + '</tbody>' +
            '</table>' +
        '</section>';
    }

    function rxFooter(showFollowUp, pageNumber) {
        return '<footer class="rx-a5-footer">' +
            '<div class="rx-a5-followup">' +
                '<span>Follow up on:</span><span class="rx-a5-followup-line">' +
                    (showFollowUp ? escapeHtml(followUp || '') : '') +
                '</span>' +
            '</div>' +
            '<div class="rx-a5-doctor">' +
                '<p class="rx-a5-signature-name"><strong>____________________________ M.D.</strong></p>' +
                '<p><span>Lic No.</span><b>73885</b></p>' +
                '<p><span>PTR:</span><b></b></p>' +
            '</div>' +
            (pageCount > 1 ? '<span class="rx-a5-page-number">Page ' + pageNumber + ' of ' + pageCount + '</span>' : '') +
        '</footer>';
    }

    for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
        const pageMedicines = medicines.slice(
            pageIndex * rowsPerPage,
            (pageIndex + 1) * rowsPerPage
        );
        const isLastPage = pageIndex === pageCount - 1;
        pages.push(
            '<article class="rx-a5-page">' +
                rxHeader() +
                patientDetails() +
                medicineTable(pageMedicines) +
                rxFooter(isLastPage, pageIndex + 1) +
            '</article>'
        );
    }

    return '<div class="rx-a5-document" id="rxPrintableSheet">' + pages.join('') + '</div>';
}
function openRxPreview() {
    const record = activeConsultationHistoryRecord;
    if (!record || !rxPreviewOverlay || !rxPreviewBody) return;
    rxPreviewBody.innerHTML = buildRxPreviewMarkup(record);
    hideConsultationRecordOverlay(function () {
        rxPreviewOverlay.classList.remove('is-closing');
        rxPreviewOverlay.classList.add('is-open');
        rxPreviewOverlay.setAttribute('aria-hidden', 'false');
        document.body.classList.add('rx-preview-open');
    }, true);
}

function closeRxPreview(reopenHistory) {
    if (!rxPreviewOverlay || !rxPreviewOverlay.classList.contains('is-open')) return;
    rxPreviewOverlay.classList.add('is-closing');
    window.setTimeout(function () {
        rxPreviewOverlay.classList.remove('is-open', 'is-closing');
        rxPreviewOverlay.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('rx-preview-open');
        if (rxPreviewBody) rxPreviewBody.innerHTML = '';
        if (reopenHistory && activeConsultationHistoryRecord) {
            showConsultationRecordOverlay(activeConsultationHistoryRecord);
        }
    }, 240);
}

/* ==========================================
   CROSS-BROWSER PRINT FRAME
   A hidden iframe holding a print-only document. Safari can print a
   blank page for a 0x0 frame, so it gets a real size, off screen.
   Firefox and Safari/iOS return from print() at once (Chrome blocks),
   so the frame is removed only after 'afterprint', never on a short timer.
========================================== */
function createPrintFrame(title) {
    document.querySelectorAll('iframe[data-print-frame]').forEach(function (old) {
        old.remove();
    });
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.setAttribute('tabindex', '-1');
    frame.setAttribute('title', title || 'Print document');
    frame.setAttribute('data-print-frame', '');
    frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:900px;height:1200px;border:0;opacity:0;pointer-events:none;';
    document.body.appendChild(frame);
    return frame;
}

function printFrameWhenReady(frame) {
    let started = false;
    let removed = false;
    const startedAt = Date.now();

    function remove() {
        if (removed) return;
        removed = true;
        if (frame.parentNode) frame.parentNode.removeChild(frame);
    }

    function ready() {
        let doc;
        try { doc = frame.contentDocument; } catch (error) { return true; }
        if (!doc || doc.readyState !== 'complete') return false;
        const images = doc.images || [];
        for (let i = 0; i < images.length; i += 1) {
            if (!images[i].complete) return false;
        }
        return true;
    }

    function start() {
        if (started || !frame.parentNode) return;
        if (!ready() && Date.now() - startedAt < 4000) {
            window.setTimeout(start, 60);
            return;
        }
        started = true;
        const win = frame.contentWindow;
        try {
            win.addEventListener('afterprint', function () { window.setTimeout(remove, 300); });
        } catch (error) { /* frame gone */ }
        try {
            win.focus();
            win.print();
        } catch (error) {
            console.error('Unable to open print preview:', error);
            remove();
            return;
        }
        // Safety net only: browsers without afterprint, or a dialog left open.
        window.setTimeout(remove, 10 * 60 * 1000);
    }

    // Let the written document lay out (fonts, images) before printing.
    window.setTimeout(start, 120);
}

function printConsultationRx() {
    const sheet = rxPreviewBody && rxPreviewBody.querySelector('#rxPrintableSheet');
    if (!sheet) return;

    const frame = createPrintFrame('Prescription print document');

    const doc = frame.contentDocument;
    doc.open();
    doc.write('<!doctype html><html><head><title>Prescription</title><base href="' +
        escapeHtml(document.baseURI) + '"><style>' +
        '@page{size:A5 portrait;margin:0}' +
        '*{box-sizing:border-box}' +
        'html,body{margin:0;padding:0;background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
        '.rx-a5-document{display:block;margin:0;padding:0}' +
        '.rx-a5-page{position:relative;width:148mm;height:210mm;margin:0;padding:8mm 8mm 7mm;background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif;page-break-after:always;break-after:page;overflow:hidden;box-shadow:none}' +
        '.rx-a5-page:last-child{page-break-after:auto;break-after:auto}' +
        '.rx-a5-header{text-align:center;border-bottom:1.35px solid #000;padding-bottom:2.1mm}' +
        '.rx-a5-header h1{margin:0;font-family:"Times New Roman",Times,serif;font-size:14pt;line-height:1.05;letter-spacing:.15pt;color:#000}' +
        '.rx-a5-header h2{margin:1.1mm 0 .4mm;font-family:"Times New Roman",Times,serif;font-size:10.5pt;line-height:1.05;color:#000}' +
        '.rx-a5-header h3{margin:0 0 1.7mm;font-family:"Times New Roman",Times,serif;font-size:9.5pt;line-height:1.05;color:#000}' +
        '.rx-a5-clinic-info{text-align:left;font-family:Arial,Helvetica,sans-serif;font-size:6.7pt;line-height:1.34;margin-top:1.2mm;color:#000}' +
        '.rx-a5-clinic-info p{margin:.45mm 0;color:#000}' +
        '.rx-a5-clinic-info p:nth-child(2){margin-top:.8mm;font-size:6.9pt;letter-spacing:.08pt}' +
        '.rx-a5-patient{padding-top:2mm;font-family:Arial,Helvetica,sans-serif;font-size:8.4pt;color:#000}' +
        '.rx-a5-patient-row{display:flex;gap:2.2mm;margin-bottom:1.2mm}' +
        '.rx-a5-field{display:flex;align-items:flex-end;gap:1mm;white-space:nowrap;color:#000}' +
        '.rx-a5-field b{color:#000}.rx-a5-field em{display:block;min-height:4mm;border-bottom:1px solid #000;padding:0 .8mm .3mm;font-style:normal;color:#000;overflow:hidden;text-overflow:ellipsis}' +
        '.rx-a5-field--patient{flex:1}.rx-a5-field--patient em{flex:1}.rx-a5-field--age{width:24mm}.rx-a5-field--age em{width:11mm}.rx-a5-field--sex{width:27mm}.rx-a5-field--sex em{width:15mm}.rx-a5-field--address{flex:1}.rx-a5-field--address em{flex:1}.rx-a5-field--date{width:39mm}.rx-a5-field--date em{width:26mm}' +
        '.rx-a5-prescription{position:relative;margin-top:1.5mm}.rx-a5-logo{display:block;width:12mm;height:12mm;object-fit:contain;margin:0 0 1.5mm .5mm}' +
        '.rx-a5-table{width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed;font-family:Arial,Helvetica,sans-serif;font-size:8.4pt;color:#000;border:1.45px solid #000;border-radius:2.4mm;overflow:hidden}' +
        '.rx-a5-table th,.rx-a5-table td{border:0;border-right:1.35px solid #000;border-bottom:1.35px solid #000;height:9.2mm;padding:1.1mm 1.6mm;text-align:center;vertical-align:middle;color:#000}' +
        '.rx-a5-table tr>*:last-child{border-right:0}.rx-a5-table tbody tr:last-child td{border-bottom:0}.rx-a5-table th{height:6.5mm;font-size:8pt;font-weight:700}.rx-a5-table td:first-child{text-align:left;font-size:9pt}.rx-a5-col-medicine{width:55%}.rx-a5-col-dosage{width:30%}.rx-a5-col-qty{width:15%}' +
        '.rx-a5-footer{position:absolute;left:8mm;right:8mm;bottom:7mm;display:flex;align-items:flex-end;justify-content:space-between;font-family:Arial,Helvetica,sans-serif;font-size:7.5pt;color:#000}' +
        '.rx-a5-followup{display:flex;align-items:flex-end;gap:1.5mm}.rx-a5-followup-line{display:block;width:28mm;min-height:4mm;border-bottom:1px solid #000;text-align:center;padding-bottom:.4mm;color:#000}' +
        '.rx-a5-doctor{width:51mm;text-align:left;color:#000}.rx-a5-signature-line{display:none}.rx-a5-doctor>p{margin:.9mm 0;display:flex;justify-content:space-between;gap:2mm;color:#000}.rx-a5-doctor>p:first-of-type{justify-content:flex-end;font-size:7.4pt;white-space:nowrap;letter-spacing:.08pt;margin-bottom:1.4mm}.rx-a5-doctor>p span{min-width:14mm}.rx-a5-doctor>p b{width:27mm;border-bottom:1px solid #000;text-align:center;font-weight:normal;padding-bottom:.4mm}.rx-a5-signature-name{justify-content:flex-end;margin-bottom:1.4mm;font-size:7.4pt;white-space:nowrap;letter-spacing:.08pt}' +
        '.rx-a5-page-number{position:absolute;left:50%;bottom:2.2mm;transform:translateX(-50%);font-size:5.5pt;color:#444}' +
        '</style></head><body>' + sheet.outerHTML + '</body></html>');
    doc.close();

    printFrameWhenReady(frame);
    closeRxPreview(true);
}
function closeDeleteConsultationHistoryConfirm() {
    pendingDeleteConsultationHistory = null;
    pendingDeleteConsultationHistoryItem = null;

    if (deleteConsultationHistoryConfirmOverlay) {
        deleteConsultationHistoryConfirmOverlay.classList.remove('is-open');
        deleteConsultationHistoryConfirmOverlay.setAttribute('aria-hidden', 'true');
    }
}

if (consultationHistoryList) {
    consultationHistoryList.addEventListener('click', function (event) {
        const button = event.target.closest('[data-delete-consultation-history]');
        const item = event.target.closest('.consultation-history-item');
        if (!item) return;

        if (button) {
            event.stopPropagation();
            const historyId = button.dataset.deleteConsultationHistory;
            if (!historyId) return;
            pendingDeleteConsultationHistory = {
                id: historyId,
                title: item.querySelector('.consultation-history-item__date')?.textContent || 'Consultation History'
            };
            pendingDeleteConsultationHistoryItem = item;
            if (deleteConsultationHistoryConfirmName) {
                deleteConsultationHistoryConfirmName.textContent = pendingDeleteConsultationHistory.title;
            }
            if (deleteConsultationHistoryConfirmOverlay) {
                deleteConsultationHistoryConfirmOverlay.classList.add('is-open');
                deleteConsultationHistoryConfirmOverlay.setAttribute('aria-hidden', 'false');
            }
            return;
        }

        const record = consultationHistoryRecords.get(String(item.dataset.consultationHistoryId || ''));
        if (record) openConsultationRecord(record);
    });

    consultationHistoryList.addEventListener('keydown', function (event) {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        if (event.target.closest('[data-delete-consultation-history]')) return;
        const item = event.target.closest('.consultation-history-item');
        if (!item) return;
        event.preventDefault();
        const record = consultationHistoryRecords.get(String(item.dataset.consultationHistoryId || ''));
        if (record) openConsultationRecord(record);
    });
}

if (closeConsultationRecordBtn) closeConsultationRecordBtn.addEventListener('click', closeConsultationRecord);
if (printConsultationRxBtn) printConsultationRxBtn.addEventListener('click', openRxPreview);
if (cancelRxPreviewBtn) cancelRxPreviewBtn.addEventListener('click', function () { closeRxPreview(true); });
if (confirmPrintRxBtn) confirmPrintRxBtn.addEventListener('click', printConsultationRx);
if (rxPreviewOverlay) rxPreviewOverlay.addEventListener('click', function (event) { if (event.target === rxPreviewOverlay) closeRxPreview(true); });
if (consultationRecordOverlay) {
    consultationRecordOverlay.addEventListener('click', function (event) {
        if (event.target === consultationRecordOverlay) closeConsultationRecord();
    });
}
document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && rxPreviewOverlay?.classList.contains('is-open')) { closeRxPreview(true); return; }
    if (event.key === 'Escape' && consultationRecordOverlay?.classList.contains('is-open')) {
        closeConsultationRecord();
    }
});

if (cancelDeleteConsultationHistoryBtn) {
    cancelDeleteConsultationHistoryBtn.addEventListener(
        'click',
        closeDeleteConsultationHistoryConfirm
    );
}

if (deleteConsultationHistoryConfirmOverlay) {
    deleteConsultationHistoryConfirmOverlay.addEventListener('click', function (event) {
        if (event.target === deleteConsultationHistoryConfirmOverlay) {
            closeDeleteConsultationHistoryConfirm();
        }
    });
}

if (confirmDeleteConsultationHistoryBtn) {
    confirmDeleteConsultationHistoryBtn.addEventListener('click', async function () {
        if (!pendingDeleteConsultationHistory) return;

        const record = pendingDeleteConsultationHistory;
        const item = pendingDeleteConsultationHistoryItem;

        confirmDeleteConsultationHistoryBtn.disabled = true;
        confirmDeleteConsultationHistoryBtn.textContent = 'Deleting...';

        try {
            const response = await fetch(
                '/api/consultation-history/' + encodeURIComponent(record.id),
                { method: 'DELETE' }
            );

            const result = await response.json().catch(function () { return {}; });

            if (!response.ok) {
                throw new Error(result.error || 'Could not delete consultation history.');
            }

            if (item) {
                item.classList.add('is-removing');
                await new Promise(function (resolve) {
                    window.setTimeout(resolve, 260);
                });
                item.remove();
            }

            consultationHistorySignature = '';
            closeDeleteConsultationHistoryConfirm();

            if (consultationHistoryList && !consultationHistoryList.children.length) {
                consultationHistoryEmpty.hidden = false;
            }

            showToast('Consultation history deleted successfully.');

            if (currentEditPatient) {
                loadConsultationHistory(
                    currentEditPatient.id,
                    currentEditPatient.name,
                    true,
                    true
                );
            }
        } catch (error) {
            showToast(error.message || 'Could not delete consultation history.');
        } finally {
            confirmDeleteConsultationHistoryBtn.disabled = false;
            confirmDeleteConsultationHistoryBtn.textContent = 'Yes, Delete History';
        }
    });
}

function renderLaboratoryResults(
    laboratoryResults
) {
    if (
        !laboratoryResultsList ||
        !laboratoryResultsEmpty
    ) {
        return;
    }

    const results = Array.isArray(
        laboratoryResults
    )
        ? laboratoryResults.slice().sort(function (a, b) {
            function laboratoryTime(item) {
                const direct = Date.parse(item.uploadedAt || item.date || '');
                if (!Number.isNaN(direct)) return direct;
                const text = item.fileName || item.title || '';
                const match = text.match(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s+(\d{4})/i);
                return match ? Date.parse(match[1] + ' ' + match[2] + ', ' + match[3]) : 0;
            }
            return laboratoryTime(b) - laboratoryTime(a);
        })
        : [];

    results.sort(function (
        first,
        second
    ) {
        return (
            new Date(
                second.uploadedAt || 0
            ) -
            new Date(
                first.uploadedAt || 0
            )
        );
    });

    const incomingIds =
        results.map(function (result) {
            return result.id;
        });

    const existingItems =
        Array.prototype.slice.call(
            laboratoryResultsList.querySelectorAll(
                '.laboratory-result-item'
            )
        );

    /*
       Animate results removed from another device
       instead of making them disappear instantly.
    */
    existingItems.forEach(
        function (existingItem) {
            const existingId =
                existingItem.dataset.resultId;

            if (
                incomingIds.indexOf(
                    existingId
                ) === -1 &&
                !existingItem.classList.contains(
                    'is-removing'
                )
            ) {
                existingItem.classList.add(
                    'is-removing'
                );

                setTimeout(function () {
                    existingItem.remove();

                    if (
                        laboratoryResultsList
                            .querySelectorAll(
                                '.laboratory-result-item'
                            ).length === 0
                    ) {
                        laboratoryResultsEmpty.hidden =
                            false;
                    }
                }, 300);
            }
        }
    );

    if (results.length === 0) {
        if (existingItems.length === 0) {
            laboratoryResultsEmpty.hidden =
                false;
        }

        return;
    }

    laboratoryResultsEmpty.hidden = true;

    results.forEach(function (result) {
        const existingItem =
            existingItems.find(
                function (item) {
                    return (
                        item.dataset.resultId ===
                        result.id
                    );
                }
            );

        const incomingSnapshot =
            JSON.stringify(result);

        if (!existingItem) {
            const newItem =
                createLaboratoryResultItem(
                    result,
                    true
                );

            laboratoryResultsList.appendChild(
                newItem
            );

            return;
        }

        if (
            existingItem.dataset.snapshot !==
            incomingSnapshot
        ) {
            const updatedItem =
                createLaboratoryResultItem(
                    result,
                    false
                );

            existingItem.replaceWith(
                updatedItem
            );

            laboratoryResultsList.appendChild(
                updatedItem
            );

            return;
        }

        laboratoryResultsList.appendChild(
            existingItem
        );
    });
}

    function closeLaboratoryPdfAndReturn() {
        closeModal(labPdfOverlay);

        setTimeout(function () {
            labPdfFrame.src = 'about:blank';

            if (currentEditPatient) {
                openViewModal(
                    currentEditPatient
                );
            }
        }, ANIMATION_MS);
    }

    if (closeLabPdfBtn) {
        closeLabPdfBtn.addEventListener(
            'click',
            function () {
                closeLaboratoryPdfAndReturn();
            }
        );
    }

    if (labPdfOverlay) {
        labPdfOverlay.addEventListener(
            'click',
            function (event) {
                if (
                    event.target ===
                    labPdfOverlay
                ) {
                    closeLaboratoryPdfAndReturn();
                }
            }
        );
    }

    function getSexIconInfo(sexValue) {
        const normalized =
            (sexValue || '')
                .toString()
                .trim()
                .toLowerCase();

        if (normalized === 'male') {
            return { iconClass: 'icon--sex-male', label: 'Male' };
        }

        if (normalized === 'female') {
            return { iconClass: 'icon--sex-female', label: 'Female' };
        }

        return { iconClass: 'icon--sex-unspecified', label: 'Unspecified' };
    }

    function openViewModal(patient) {
        currentEditPatient = patient;

        document.getElementById('viewName').textContent =
            patient.name;

        document.getElementById('viewId').textContent =
            patient.id;

        document.getElementById('viewAge').textContent =
            calculateAge(patient.birthday);

        document.getElementById('viewBirthday').textContent =
            formatDate(patient.birthday);

        document.getElementById('viewContact').textContent =
            patient.contact;

        document.getElementById(
            'viewAddress'
        ).textContent =
            patient.address ||
            'No address recorded';

        // Feature #5: Last Check-Up display only.
        // The date itself is written by queue.js/server.py when the
        // doctor clicks "Check" — that logic is a later phase.
        const lastCheckupElement =
            document.getElementById('viewLastCheckup');

        if (lastCheckupElement) {
            lastCheckupElement.textContent =
                patient.lastCheckupDate
                    ? formatDate(patient.lastCheckupDate)
                    : 'No check-up recorded yet';
        }

        const sexElement =
            document.getElementById('viewSex');

        const sexIconElement =
            document.getElementById('viewSexIcon');

        const sexInfo =
            getSexIconInfo(patient.sex);

        if (sexElement) {
            sexElement.textContent = sexInfo.label;
        }

        if (sexIconElement) {
            sexIconElement.classList.remove(
                'icon--sex-male',
                'icon--sex-female',
                'icon--sex-unspecified'
            );
            sexIconElement.classList.add(sexInfo.iconClass);
        }

        document.getElementById(
            'viewAllergies'
        ).textContent =
            patient.allergies ||
            'None reported';

        document.getElementById(
            'viewExistingConditions'
        ).textContent =
            patient.existingConditions ||
            'None reported';

        document.getElementById(
            'viewFamilyHistory'
        ).textContent =
            patient.familyHistory ||
            'None reported';

        document.getElementById(
            'viewPastMedicalHistory'
        ).textContent =
            patient.pastMedicalHistory ||
            'None reported';

        const socialHistory =
            patient.socialHistory || {};

        const socialHistoryItems = [];

        if (socialHistory.smoker) {
            socialHistoryItems.push('Smoker');
        }

        if (
            socialHistory
                .alcoholicBeverageDrinker
        ) {
            socialHistoryItems.push(
                'Alcoholic beverage drinker'
            );
        }

        const socialHistoryContainer =
            document.getElementById(
                'viewSocialHistory'
            );

        if (socialHistoryItems.length === 0) {

            socialHistoryContainer.className =
                'social-history-display';

            socialHistoryContainer.textContent =
                'None reported';

        } else {

            socialHistoryContainer.className =
                'social-history-display social-history-tags';

            socialHistoryContainer.innerHTML =
                socialHistoryItems
                    .map(function (item) {
                        return (
                            '<span class="social-history-tag">' +
                                escapeHtml(item) +
                            '</span>'
                        );
                    })
                    .join('');
        }

                renderLaboratoryResults(
                    patient.laboratoryResults || []
                );

                loadConsultationHistory(patient.id, patient.name, false);

        const viewAvatar = document.getElementById('viewAvatar');
        const viewAvatarPlaceholder = document.getElementById('viewAvatarPlaceholder');

        if (patient.photo) {
            viewAvatar.src = patient.photo;
            viewAvatar.hidden = false;
            viewAvatarPlaceholder.hidden = true;
        } else {
            viewAvatar.hidden = true;
            viewAvatarPlaceholder.hidden = false;
        }

        openModal(viewOverlay);
    }

    /* ==========================================
       AVATAR LIGHTBOX (Feature #4)
    ========================================== */
    function openAvatarLightbox() {
        if (!currentEditPatient || !currentEditPatient.photo) return;

        avatarLightboxImage.src = currentEditPatient.photo;
        openModal(avatarLightboxOverlay);
    }

    function closeAvatarLightbox() {
        closeModal(avatarLightboxOverlay);

        setTimeout(function () {
            avatarLightboxImage.src = '';
        }, ANIMATION_MS);
    }

    if (viewAvatarTrigger) {
        viewAvatarTrigger.addEventListener('click', function () {
            openAvatarLightbox();
        });
    }

    if (closeAvatarLightboxBtn) {
        closeAvatarLightboxBtn.addEventListener('click', function () {
            closeAvatarLightbox();
        });
    }

    if (avatarLightboxOverlay) {
        avatarLightboxOverlay.addEventListener('click', function (event) {
            if (event.target === avatarLightboxOverlay) {
                closeAvatarLightbox();
            }
        });
    }

    document.addEventListener('keydown', function (event) {
        if (
            event.key === 'Escape' &&
            avatarLightboxOverlay &&
            avatarLightboxOverlay.classList.contains('is-open')
        ) {
            closeAvatarLightbox();
        }
    });

    function formatDate(isoDate) {
        if (!isoDate) return '';
        const options = { year: 'numeric', month: 'long', day: 'numeric' };
        return new Date(isoDate + 'T00:00:00').toLocaleDateString('en-US', options);
    }

    if (registerOverlay) {
    registerOverlay.addEventListener(
        'click',
        function (event) {

            if (
                event.target ===
                registerOverlay
            ) {
                stopCamera();
                closeModal(registerOverlay);

                showToast(
                    'Patient registration cancelled.'
                );
            }
        }
    );
}

if (viewOverlay) {
    viewOverlay.addEventListener(
        'click',
        function (event) {

            if (
                event.target ===
                viewOverlay
            ) {
                closeModal(viewOverlay);
            }
        }
    );
}

    function calculateAge(isoBirthdate) {

        if (!isoBirthdate) {
            return '';
        }

        const today = new Date();
        const birthDate = new Date(
            isoBirthdate + 'T00:00:00'
        );

        if (Number.isNaN(birthDate.getTime())) {
            return '';
        }

        if (birthDate > today) {
            return 'Invalid Birth Date';
        }

        let age =
            today.getFullYear() -
            birthDate.getFullYear();

        const monthDiff =
            today.getMonth() -
            birthDate.getMonth();

        if (
            monthDiff < 0 ||
            (
                monthDiff === 0 &&
                today.getDate() <
                birthDate.getDate()
            )
        ) {
            age--;
        }

        return age + ' Years Old';
    }

    function createPatientCard(patient) {
        const card = document.createElement('div');
        card.className = 'patient-card';
        card.dataset.id = patient.id;
        card.dataset.snapshot = JSON.stringify(patient);

        // No photo on the card: the list is loaded without photos, and the
        // photo is fetched only when the card is opened.
        const age = calculateAge(patient.birthday);
        const sexInfo = getSexIconInfo(patient.sex);

        card.innerHTML =
            '<div class="patient-card__info">' +
            '<div class="patient-card__header">' +
            '<span class="patient-card__name">' + escapeHtml(patient.name) + '</span>' +
            '<span class="patient-card__id">' + escapeHtml(patient.id) + '</span>' +
            '</div>' +
            '<div class="patient-card__meta">' +
            '<span class="meta-item"><span class="icon icon--contact icon--sm"></span>' + escapeHtml(patient.contact) + '</span>' +
            '<span class="meta-item"><span class="icon icon--birthday icon--sm"></span>' + escapeHtml(age) + '</span>' +
            '<span class="meta-item"><span class="icon ' + sexInfo.iconClass + ' icon--sm"></span>' + escapeHtml(sexInfo.label) + '</span>' +
            '</div>' +
            '</div>' +
            '<button class="patient-delete" type="button" aria-label="Delete patient">' +
            '<span class="icon icon--delete"></span>' +
            '</button>';

        card.addEventListener('click', function () {
            openPatientProfile(patient.id, card);
        });

        const deleteBtn =
            card.querySelector(
                '.patient-delete'
            );

        deleteBtn.addEventListener(
            'click',
            function (event) {

                event.stopPropagation();

                deletePatient(
                    patient,
                    card
                );
            }
        );

        return card;
    }

if (cancelDeletePatientBtn) {
    cancelDeletePatientBtn.addEventListener(
        'click',
        function () {
            cancelPatientDeletion();
        }
    );
}

if (confirmDeletePatientBtn) {
    confirmDeletePatientBtn.addEventListener(
        'click',
        function () {
            confirmPatientDeletion();
        }
    );
}

if (deletePatientConfirmOverlay) {
    deletePatientConfirmOverlay.addEventListener(
        'click',
        function (event) {

            if (
                event.target ===
                deletePatientConfirmOverlay
            ) {
                cancelPatientDeletion();
            }
        }
    );
}

if (cancelDeleteLabBtn) {
    cancelDeleteLabBtn.addEventListener(
        'click',
        function () {
            cancelLaboratoryDeletion();
        }
    );
}

if (confirmDeleteLabBtn) {
    confirmDeleteLabBtn.addEventListener(
        'click',
        function () {
            confirmLaboratoryDeletion();
        }
    );
}

if (deleteLabConfirmOverlay) {
    deleteLabConfirmOverlay.addEventListener(
        'click',
        function (event) {
            if (
                event.target ===
                deleteLabConfirmOverlay
            ) {
                cancelLaboratoryDeletion();
            }
        }
    );
}

// Alphabetical by name (case-insensitive), the same order as before.
    // One shared Collator is many times faster than localeCompare with
    // options, and the sorted list is reused until the patient list changes
    // (page changes do not sort 5,000 names again).
    const patientNameCollator = new Intl.Collator(undefined, { sensitivity: 'base' });
    let sortedPatientsSource = null;
    let sortedPatientsResult = [];

    function sortPatientsByName(patients) {
        if (patients === sortedPatientsSource) return sortedPatientsResult;
        sortedPatientsSource = patients;
        sortedPatientsResult = patients.slice().sort(function (a, b) {
            return patientNameCollator.compare(a.name || '', b.name || '');
        });
        return sortedPatientsResult;
    }

    function removePatientCard(card, animate) {
        if (card.dataset.removalScheduled === '1') return;
        card.dataset.removalScheduled = '1';
        if (!animate) {
            card.remove();
            return;
        }
        card.classList.add('is-removing');
        setTimeout(function () {
            card.remove();
        }, 300);
    }

    /*
       Renders ONE page of the alphabetical patient list.
       patients: the complete list (allPatientsCache). It is never truncated.
       options.focusId: jump to the page holding this patient (after registering).
       options.instant: no enter/leave animation (page or page-size change).
    */
    function renderPatients(patients, options) {
        options = options || {};

        const sortedPatients = sortPatientsByName(patients || []);
        const total = sortedPatients.length;
        const totalPages = Math.max(1, Math.ceil(total / patientPageSize));

        if (options.focusId) {
            const focusIndex = sortedPatients.findIndex(function (patient) {
                return String(patient.id) === String(options.focusId);
            });
            if (focusIndex !== -1) {
                patientCurrentPage = Math.floor(focusIndex / patientPageSize) + 1;
            }
        }

        // Keep the current page; only move back if it no longer exists.
        patientCurrentPage = Math.min(Math.max(1, patientCurrentPage), totalPages);

        const startIndex = (patientCurrentPage - 1) * patientPageSize;
        const pagePatients = sortedPatients.slice(startIndex, startIndex + patientPageSize);
        const pageIds = {};
        pagePatients.forEach(function (patient) { pageIds[String(patient.id)] = true; });

        // Remove cards that are not on this page any more (deleted patients,
        // or patients that moved to another page).
        Array.prototype.slice.call(patientList.querySelectorAll('.patient-card')).forEach(function (card) {
            if (!pageIds[card.dataset.id]) {
                removePatientCard(card, !options.instant);
            }
        });

        // Build/update each card, then append in sorted order.
        // appendChild on an already-existing node just moves it to the end,
        // so this both updates content AND re-sorts the DOM order in one pass.
        pagePatients.forEach(function (patient) {
            const existingCard = Array.prototype.find.call(
                patientList.querySelectorAll('.patient-card'),
                function (card) {
                    return card.dataset.id === String(patient.id) && card.dataset.removalScheduled !== '1';
                }
            );

            if (!existingCard) {
                const card = createPatientCard(patient);
                if (!options.instant) card.classList.add('is-entering');
                patientList.appendChild(card);
            } else if (existingCard.dataset.snapshot !== JSON.stringify(patient)) {
                const newCard = createPatientCard(patient);
                existingCard.replaceWith(newCard);
                patientList.appendChild(newCard);
            } else {
                patientList.appendChild(existingCard);
            }
        });

        if (patientListEmpty) {
            patientListEmpty.hidden = !(patientsLoadedOnce && total === 0);
        }

        renderPatientPagination(total, startIndex, pagePatients.length, totalPages);

        // If the open profile's patient changed, reload that full record
        // (with photo) — the list itself has no photos.
        if (currentEditPatient && viewOverlay.classList.contains('is-open')) {
            const refreshedPatient = sortedPatients.find(function (patient) {
                return patient.id === currentEditPatient.id;
            });
            if (
                refreshedPatient &&
                summaryKey(refreshedPatient) !== summaryKey(currentEditPatient)
            ) {
                refreshOpenProfile(currentEditPatient.id);
            }
        }
    }

    /* The list (allPatientsCache) holds records WITHOUT photos. */
    function toSummaryPatient(patient) {
        const summary = Object.assign({}, patient);
        delete summary.photo;
        summary.photoOmitted = true;
        return summary;
    }

    // Comparable form of a record, ignoring the photo.
    function summaryKey(patient) {
        return JSON.stringify(toSummaryPatient(patient || {}));
    }

    /*
       Opens a patient's profile. The card has no photo, so the full record
       (with photo) is fetched now — one small request for one patient.
    */
    let openingPatientId = null;

    function openPatientProfile(patientId, cardElement) {
        const id = String(patientId);
        if (openingPatientId === id) return; // ignore double clicks
        openingPatientId = id;
        if (cardElement) cardElement.classList.add('is-loading');

        getFullPatient(id)
            .then(function (fullPatient) {
                openViewModal(fullPatient);
            })
            .catch(function (error) {
                console.error('Failed to open patient profile:', error);
                showToast(error.message || 'The patient profile could not be loaded.');
            })
            .finally(function () {
                openingPatientId = null;
                if (cardElement) cardElement.classList.remove('is-loading');
            });
    }

    const PROFILE_FETCH_TIMEOUT_MS = 10000;
    const PROFILE_FETCH_ATTEMPTS = 2;

    function fetchWithTimeout(url, timeoutMs) {
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs) : null;
        return fetch(url, { cache: 'no-store', signal: controller ? controller.signal : undefined })
            .finally(function () { clearTimeout(timer); });
    }

    /*
       Recently used full records (with photo), newest last. A record stays
       valid while live updates are connected and no change event named this
       patient; any patient_changed for it, or a reconnect, drops it.
    */
    const FULL_PATIENT_CACHE_SIZE = 30;
    const fullPatientCache = new Map();     // id -> patient
    const fullPatientRequests = {};         // id -> Promise (one request per patient)

    function rememberFullPatient(patient) {
        if (!isValidPatientRecord(patient) || patient.photoOmitted) return;
        const id = String(patient.id);
        fullPatientCache.delete(id);
        fullPatientCache.set(id, patient);
        while (fullPatientCache.size > FULL_PATIENT_CACHE_SIZE) {
            fullPatientCache.delete(fullPatientCache.keys().next().value);
        }
    }

    function forgetFullPatient(patientId) {
        const id = String(patientId);
        fullPatientCache.delete(id);
        delete fullPatientRequests[id];
    }

    function forgetAllFullPatients() {
        fullPatientCache.clear();
        Object.keys(fullPatientRequests).forEach(function (id) { delete fullPatientRequests[id]; });
    }

    function cachedFullPatient(patientId) {
        const id = String(patientId);
        // Without live updates we cannot know it is current: ask the server.
        if (!window.AccucheckLive || !AccucheckLive.isConnected()) return null;
        const patient = fullPatientCache.get(id);
        if (!patient) return null;
        fullPatientCache.delete(id);        // mark as recently used
        fullPatientCache.set(id, patient);
        return patient;
    }

    // Full record, from the recent cache when it is still current.
    function getFullPatient(patientId, options) {
        const id = String(patientId);
        if (!(options && options.force)) {
            const cached = cachedFullPatient(id);
            if (cached) return Promise.resolve(cached);
            if (fullPatientRequests[id]) return fullPatientRequests[id];
        }
        const request = fetchFullPatient(id).then(function (patient) {
            // Only keep it if nothing changed this patient meanwhile.
            if (fullPatientRequests[id] === request) rememberFullPatient(patient);
            return patient;
        });
        fullPatientRequests[id] = request;
        request.catch(function () {}).then(function () {
            if (fullPatientRequests[id] === request) delete fullPatientRequests[id];
        });
        return request;
    }

    /*
       Prefetch only what is about to be opened: the card under the pointer
       (or touched / focused) and the top search result — never the whole list.
    */
    function prefetchPatientProfile(patientId) {
        if (!patientId || !window.AccucheckLive || !AccucheckLive.isConnected()) return;
        const id = String(patientId);
        getFullPatient(id).catch(function () {});
        AccucheckLive.getJson('/api/queue?patientId=' + encodeURIComponent(id), { liveCache: ['queue_changed'] })
            .catch(function () {});
    }

    // The full record (with photo) of one patient. Gives up on a request
    // after 10 s and tries once more before reporting an error.
    function fetchFullPatient(patientId, attempt) {
        attempt = attempt || 1;
        return fetchWithTimeout('/api/patients/' + encodeURIComponent(patientId), PROFILE_FETCH_TIMEOUT_MS)
            .then(function (res) {
                if (res.status === 404) {
                    removePatientFromCache(patientId);
                    const notFound = new Error('This patient profile no longer exists.');
                    notFound.final = true;
                    throw notFound;
                }
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return res.json();
            })
            .then(function (patient) {
                if (!isValidPatientRecord(patient, patientId)) {
                    throw new Error('Unexpected patient record.');
                }
                return patient;
            })
            .catch(function (error) {
                if (error.final) throw error;
                if (attempt < PROFILE_FETCH_ATTEMPTS) {
                    return new Promise(function (resolve) { setTimeout(resolve, 400); })
                        .then(function () { return fetchFullPatient(patientId, attempt + 1); });
                }
                const friendly = new Error(
                    error.name === 'AbortError'
                        ? 'The patient profile is taking too long to load. Please check the connection and try again.'
                        : 'The patient profile could not be loaded. Please try again.'
                );
                friendly.final = true;
                throw friendly;
            });
    }

    // Re-open the profile with fresh data if it is still showing this patient.
    function refreshOpenProfile(patientId) {
        const id = String(patientId);
        getFullPatient(id, { force: true })
            .then(function (fullPatient) {
                if (
                    currentEditPatient &&
                    String(currentEditPatient.id) === id &&
                    viewOverlay.classList.contains('is-open') &&
                    JSON.stringify(fullPatient) !== JSON.stringify(currentEditPatient)
                ) {
                    openViewModal(fullPatient);
                }
            })
            .catch(function (error) {
                console.warn('Could not refresh the open profile:', error);
            });
    }

    /* ==========================================
       PAGINATION CONTROLS
    ========================================== */
    const patientPagination = document.getElementById('patientPagination');
    const patientPaginationSummary = document.getElementById('patientPaginationSummary');
    const patientPaginationPages = document.getElementById('patientPaginationPages');
    const patientPageSizeSelect = document.getElementById('patientPageSizeSelect');
    const patientListEmpty = document.getElementById('patientListEmpty');

    // Page numbers to show: first, last, and the pages around the current one.
    function paginationItems(current, totalPages) {
        const pages = [];
        const wanted = {};
        [1, totalPages, current - 1, current, current + 1].forEach(function (page) {
            if (page >= 1 && page <= totalPages) wanted[page] = true;
        });
        // Avoid a lone "…" that hides just one page.
        if (current <= 4) { for (let page = 1; page <= Math.min(5, totalPages); page++) wanted[page] = true; }
        if (current >= totalPages - 3) { for (let page = Math.max(1, totalPages - 4); page <= totalPages; page++) wanted[page] = true; }

        let previous = 0;
        Object.keys(wanted).map(Number).sort(function (a, b) { return a - b; }).forEach(function (page) {
            if (page - previous > 1) pages.push('gap');
            pages.push(page);
            previous = page;
        });
        return pages;
    }

    function renderPatientPagination(total, startIndex, shownCount, totalPages) {
        if (!patientPagination) return;

        // Hidden until there is more than one page's worth at the smallest size.
        patientPagination.hidden = total <= PATIENT_PAGE_SIZES[0];
        if (patientPagination.hidden) return;

        if (patientPaginationSummary) {
            patientPaginationSummary.textContent = shownCount
                ? 'Showing ' + (startIndex + 1) + '–' + (startIndex + shownCount) + ' of ' + total + ' patients'
                : 'No patients on this page';
        }

        if (patientPageSizeSelect && Number(patientPageSizeSelect.value) !== patientPageSize) {
            patientPageSizeSelect.value = String(patientPageSize);
        }

        if (!patientPaginationPages) return;

        let html =
            '<button type="button" class="patient-pagination__btn patient-pagination__btn--nav" data-page="' +
            (patientCurrentPage - 1) + '"' + (patientCurrentPage <= 1 ? ' disabled' : '') +
            ' aria-label="Previous page">‹ Previous</button>';

        paginationItems(patientCurrentPage, totalPages).forEach(function (item) {
            if (item === 'gap') {
                html += '<span class="patient-pagination__gap" aria-hidden="true">…</span>';
                return;
            }
            const isCurrent = item === patientCurrentPage;
            html +=
                '<button type="button" class="patient-pagination__btn' + (isCurrent ? ' is-current' : '') +
                '" data-page="' + item + '"' + (isCurrent ? ' aria-current="page"' : '') +
                ' aria-label="Page ' + item + '">' + item + '</button>';
        });

        html +=
            '<button type="button" class="patient-pagination__btn patient-pagination__btn--nav" data-page="' +
            (patientCurrentPage + 1) + '"' + (patientCurrentPage >= totalPages ? ' disabled' : '') +
            ' aria-label="Next page">Next ›</button>';

        patientPaginationPages.innerHTML = html;
    }

    function goToPatientPage(page) {
        const totalPages = Math.max(1, Math.ceil(allPatientsCache.length / patientPageSize));
        const target = Math.min(Math.max(1, page), totalPages);
        if (target === patientCurrentPage) return;
        patientCurrentPage = target;
        renderPatients(allPatientsCache, { instant: true });

        const scroller = document.querySelector('.content');
        if (scroller) scroller.scrollTop = 0;
    }

    if (patientPaginationPages) {
        patientPaginationPages.addEventListener('click', function (event) {
            const button = event.target.closest('button[data-page]');
            if (!button || button.disabled) return;
            goToPatientPage(Number(button.dataset.page));
        });
    }

    if (patientPageSizeSelect) {
        patientPageSizeSelect.addEventListener('change', function () {
            const size = Number(patientPageSizeSelect.value);
            if (PATIENT_PAGE_SIZES.indexOf(size) === -1) return;
            patientPageSize = size;
            patientCurrentPage = 1;
            renderPatients(allPatientsCache, { instant: true });
        });
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    function deletePatient(
    patient,
    cardElement
) {
    pendingDeletePatient =
        patient;

    pendingDeleteCard =
        cardElement;

    if (deletePatientConfirmName) {
        deletePatientConfirmName.textContent =
            patient.name || '';
    }

    openModal(
        deletePatientConfirmOverlay
    );
}

function cancelPatientDeletion() {

    pendingDeletePatient = null;
    pendingDeleteCard = null;

    closeModal(
        deletePatientConfirmOverlay
    );

    showToast(
        'Patient deletion cancelled.'
    );
}

function confirmPatientDeletion() {

    if (
        !pendingDeletePatient ||
        !pendingDeleteCard
    ) {
        return;
    }

    const patient =
        pendingDeletePatient;

    const cardElement =
        pendingDeleteCard;

    confirmDeletePatientBtn.disabled =
        true;

    confirmDeletePatientBtn.textContent =
        'Deleting...';

    fetch(
        '/api/patients/' +
        encodeURIComponent(patient.id),
        {
            method:'DELETE'
        }
    )
        .then(function (response) {

            if (!response.ok) {
                throw new Error(
                    'The patient profile could not be deleted.'
                );
            }

            return response.json();
        })
        .then(function (result) {

            if (
                !result ||
                !result.success
            ) {
                throw new Error(
                    'The patient profile could not be deleted.'
                );
            }

            closeModal(
                deletePatientConfirmOverlay
            );

            cardElement.classList.add(
                'is-removing'
            );

            pendingDeletePatient = null;
            pendingDeleteCard = null;

            removePatientFromCache(String(patient.id));

            // Notify an open Schedule page in another browser tab immediately.
            // Other devices still receive the same change through the Schedule
            // page's existing two-second server polling.
            try {
                localStorage.setItem(
                    'accucheck:schedules-changed',
                    JSON.stringify({
                        patientId: String(patient.id || ''),
                        action: 'patient-deleted',
                        timestamp: Date.now()
                    })
                );
            } catch (storageError) {
                console.warn(
                    'Could not broadcast schedule deletion:',
                    storageError
                );
            }

            showToast(
                result.removedSchedules > 0
                    ? 'Patient profile and schedule deleted successfully.'
                    : 'Patient profile deleted successfully.'
            );
        })
        .catch(function (error) {

            console.error(
                'Failed to delete patient:',
                error
            );

            showToast(
                error.message ||
                'The patient profile could not be deleted.'
            );
        })
        .finally(function () {

            confirmDeletePatientBtn.disabled =
                false;

            confirmDeletePatientBtn.textContent =
                'Yes, Delete Patient';
        });
}

    /* ==========================================
       PATIENT DATA SYNC
       - loadPatients(): full list. Sends the last ETag, so an unchanged list
         costs a tiny 304 instead of every record. Never overlaps itself.
       - Live events (/api/events) name the one patient that changed; only that
         record is fetched (GET /api/patients/<id>).
    ========================================== */
    let patientsEtag = '';
    let patientsLoadInFlight = null;      // the running full-load promise
    let patientsReloadQueued = false;
    let patientsLoadGeneration = 0;       // +1 whenever a full load starts
    let patientRenderTimer = null;
    const patientFetchTokens = {};        // patient id -> latest request token

    /*
       Saved copy of the photo-less list on this device (IndexedDB via
       AccucheckLive.store), so the Patients page shows immediately on the
       next visit; the server is then asked with its ETag (usually 304).
    */
    let savedListChecked = false;
    let saveListTimer = null;

    function readSavedPatientList() {
        if (savedListChecked || !window.AccucheckLive) return Promise.resolve();
        savedListChecked = true;
        return AccucheckLive.store.get(AccucheckLive.patientListKey).then(function (saved) {
            if (patientsLoadedOnce || !saved || !Array.isArray(saved.data)) return;
            allPatientsCache = saved.data;
            patientsEtag = saved.etag || '';
            patientsLoadedOnce = true;
            renderPatients(allPatientsCache);
        });
    }

    function savePatientListSoon() {
        if (!window.AccucheckLive) return;
        clearTimeout(saveListTimer);
        saveListTimer = setTimeout(function () {
            AccucheckLive.store.set(AccucheckLive.patientListKey, {
                etag: patientsEtag,
                data: allPatientsCache,
                savedAt: Date.now()
            });
        }, 1500);
    }

    function loadPatients(options) {
        if (!savedListChecked && window.AccucheckLive) {
            // First load: show the saved list, then check it with the server.
            return readSavedPatientList()
                .catch(function () {})
                .then(function () { return loadPatients(options); });
        }

        if (patientsLoadInFlight) {
            // Another load is running: run once more after it, so a change
            // made in the meantime is not missed.
            patientsReloadQueued = true;
            return patientsLoadInFlight;
        }

        patientsLoadGeneration++;
        const headers = {};
        if (patientsEtag && patientsLoadedOnce) {
            headers['If-None-Match'] = patientsEtag;
        }

        patientsLoadInFlight = fetch('/api/patients?summary=1', { cache: 'no-store', headers: headers })
            .then(function (res) {
                if (res.status === 304) return null;             // nothing changed
                if (!res.ok) throw new Error('HTTP ' + res.status);
                const etag = res.headers.get('ETag') || '';
                return res.json().then(function (patients) {
                    if (!Array.isArray(patients)) throw new Error('Unexpected patient list.');
                    patientsEtag = etag;
                    return patients;
                });
            })
            .then(function (patients) {
                if (patients) {
                    allPatientsCache = patients; // keep search results current too
                    patientsLoadedOnce = true;
                    renderPatients(patients, options);
                    savePatientListSoon();
                } else if (options && options.focusId) {
                    renderPatients(allPatientsCache, options);
                }
            })
            .catch(function (err) {
                console.error('Failed to load patients:', err);
            })
            .finally(function () {
                patientsLoadInFlight = null;
                if (patientsReloadQueued) {
                    patientsReloadQueued = false;
                    loadPatients();
                }
            });

        return patientsLoadInFlight;
    }

    // Coalesce bursts of changes into one render.
    function schedulePatientRender() {
        if (patientRenderTimer) return;
        patientRenderTimer = setTimeout(function () {
            patientRenderTimer = null;
            renderPatients(allPatientsCache);
        }, 30);
    }

    function isValidPatientRecord(patient, expectedId) {
        return !!patient &&
            typeof patient === 'object' &&
            !Array.isArray(patient) &&
            patient.id !== undefined && patient.id !== null &&
            (expectedId === undefined || String(patient.id) === String(expectedId));
    }

    function upsertPatientInCache(patient, options) {
        if (!isValidPatientRecord(patient)) return;
        patient = toSummaryPatient(patient); // the list never keeps photos
        const id = String(patient.id);
        const index = allPatientsCache.findIndex(function (p) { return String(p.id) === id; });
        if (index === -1) {
            allPatientsCache = allPatientsCache.concat([patient]);
        } else if (JSON.stringify(allPatientsCache[index]) === JSON.stringify(patient)) {
            if (options && options.focusId) renderPatients(allPatientsCache, options);
            return; // already current: no re-render, no duplicate card
        } else {
            allPatientsCache = allPatientsCache.slice();
            allPatientsCache[index] = patient;
        }
        // Our cache is now newer than the stored ETag describes.
        patientsEtag = '';
        forgetFullPatient(id);
        savePatientListSoon();
        if (options && options.focusId) {
            renderPatients(allPatientsCache, options);
        } else {
            schedulePatientRender();
        }
    }

    function removePatientFromCache(patientId) {
        const id = String(patientId);
        // Any single-patient request still running for it is now stale.
        patientFetchTokens[id] = (patientFetchTokens[id] || 0) + 1;
        const remaining = allPatientsCache.filter(function (p) { return String(p.id) !== id; });
        if (remaining.length === allPatientsCache.length) return;
        allPatientsCache = remaining;
        patientsEtag = '';
        forgetFullPatient(id);
        savePatientListSoon();
        schedulePatientRender();
    }

    function refreshSinglePatient(patientId) {
        const id = String(patientId);
        if (!patientsLoadedOnce || patientsLoadInFlight) {
            // The full load (running or queued) will include this change.
            loadPatients();
            return;
        }

        const token = (patientFetchTokens[id] || 0) + 1;
        patientFetchTokens[id] = token;
        const generation = patientsLoadGeneration;

        fetch('/api/patients/' + encodeURIComponent(id) + '?summary=1', { cache: 'no-store' })
            .then(function (res) {
                if (res.status === 404) return { deleted: true };
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return res.json().then(function (patient) { return { patient: patient }; });
            })
            .then(function (result) {
                // A newer request for this patient, or a full load, superseded us.
                if (patientFetchTokens[id] !== token || generation !== patientsLoadGeneration) return;
                if (result.deleted) {
                    removePatientFromCache(id);
                } else if (isValidPatientRecord(result.patient, id)) {
                    upsertPatientInCache(result.patient);
                }
            })
            .catch(function (err) {
                console.warn('Could not refresh patient ' + id + '; reloading the list.', err);
                loadPatients();
            });
    }

    /*
       After a change made on THIS device: use the record the server returned
       if there is one; otherwise fetch just that patient. (The live event for
       the same change then finds the cache already current and does nothing.)
    */
    function refreshPatientsAfterLocalChange(patientId, returnedPatient) {
        if (patientId && isValidPatientRecord(returnedPatient, patientId)) {
            upsertPatientInCache(returnedPatient);
        } else if (patientId) {
            refreshSinglePatient(patientId);
        } else {
            loadPatients();
        }
    }

    /* ==========================================
       SHARED CLINIC PDF HEADER
       Visually matches the Medical Certificate header
       (images/logo.png, clinic name, address, phone).
       Used by the Patient List PDF and the Medical
       Record PDF. Does NOT touch the Medical
       Certificate's own window.print() flow.
    ========================================== */
    let cachedClinicLogoDataUrl = null;
    let clinicLogoLoadAttempted = false;

    function loadClinicLogoDataUrl() {
        if (clinicLogoLoadAttempted) {
            return Promise.resolve(cachedClinicLogoDataUrl);
        }

        clinicLogoLoadAttempted = true;

        return new Promise(function (resolve) {
            const image = new Image();

            image.onload = function () {
                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = image.naturalWidth || image.width;
                    canvas.height = image.naturalHeight || image.height;

                    const context = canvas.getContext('2d');
                    context.drawImage(image, 0, 0);

                    cachedClinicLogoDataUrl = canvas.toDataURL('image/png');
                } catch (error) {
                    console.error('Could not read clinic logo for PDF:', error);
                    cachedClinicLogoDataUrl = null;
                }

                resolve(cachedClinicLogoDataUrl);
            };

            image.onerror = function () {
                cachedClinicLogoDataUrl = null;
                resolve(null);
            };

            image.src = 'images/logo.png';
        });
    }

    function addClinicPdfHeader(doc, documentTitle, logoDataUrl) {
        const marginLeft = 48;
        const marginRight = 48;
        const pageWidth = doc.internal.pageSize.getWidth();

        let y = 50;
        let textLeft = marginLeft;

        if (logoDataUrl) {
            try {
                doc.addImage(logoDataUrl, 'PNG', marginLeft, y - 30, 40, 40);
                textLeft = marginLeft + 52;
            } catch (error) {
                console.error('Could not place clinic logo in PDF:', error);
            }
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(16);
        doc.text('ACCUCHECK DIAGNOSTIC CLINIC', textLeft, y);

        y += 15;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(90, 90, 90);
        doc.text('#41 Gen. Trias St, Brgy. Bagumbayan, General Trias City, Cavite', textLeft, y);

        y += 13;
        doc.text('Tel. No. 046-4377880 / Mobile No. 09257814492', textLeft, y);
        doc.setTextColor(0, 0, 0);

        y += 16;
        doc.setDrawColor(200, 200, 200);
        doc.line(marginLeft, y, pageWidth - marginRight, y);

        y += 22;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.text(documentTitle, marginLeft, y);

        y += 10;
        doc.setDrawColor(75, 149, 80);
        doc.setLineWidth(1.2);
        doc.line(marginLeft, y, marginLeft + 60, y);
        doc.setLineWidth(0.2);

        return y + 20;
    }

    function sanitizeFilenamePart(value) {
        return (value || '')
            .toString()
            .replace(/[\\/:*?"<>|]/g, '')
            .trim();
    }

    function getPatientListFilename() {
        const formatted = new Date().toLocaleDateString(
            'en-US',
            { year: 'numeric', month: 'long', day: 'numeric' }
        );

        return 'Accucheck Patients ' + formatted.replace(',', '') + '.pdf';
    }

    function getMedicalRecordFilename(patient) {
        const safeName = sanitizeFilenamePart(patient && patient.name);
        return (safeName || 'Unknown Patient') + ' Medical Record.pdf';
    }

    /* ==========================================
       DOWNLOAD PATIENT LIST (Feature #1)
       Client-side PDF via the jsPDF CDN script already
       loaded in patients.html — no server changes needed.
       Uses allPatientsCache, which loadPatients() keeps
       fresh every 2 seconds, so it reflects the shared
       LAN data at click time.
    ========================================== */
    const downloadPatientListBtn =
        document.getElementById('downloadPatientListBtn');

    if (downloadPatientListBtn) {
        downloadPatientListBtn.addEventListener('click', async function () {

            try {
                if (window.AccucheckPdf) await AccucheckPdf.ensure('jspdf');
            } catch (error) { /* reported below */ }

            if (!window.jspdf || !window.jspdf.jsPDF) {
                showToast('PDF library failed to load. Please try again.');
                return;
            }

            if (!allPatientsCache.length) {
                showToast('There are no registered patients to download.');
                return;
            }

            downloadPatientListBtn.disabled = true;

            const jsPDF = window.jspdf.jsPDF;
            const doc = new jsPDF({ unit: 'pt', format: 'a4' });

            const marginLeft = 48;
            const marginRight = 48;
            const pageWidth = doc.internal.pageSize.getWidth();
            const pageHeight = doc.internal.pageSize.getHeight();
            const usableWidth = pageWidth - marginLeft - marginRight;

            const logoDataUrl = await loadClinicLogoDataUrl();

            let y = addClinicPdfHeader(doc, 'PATIENT LIST', logoDataUrl);

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(9);
            doc.setTextColor(110, 110, 110);
            doc.text(
                'Generated on ' +
                new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
                marginLeft,
                y
            );
            doc.setTextColor(0, 0, 0);
            y += 18;

            const sortedPatients = allPatientsCache.slice().sort(function (a, b) {
                return (a.name || '').localeCompare(b.name || '');
            });

            function ensureSpace(neededHeight) {
                if (y + neededHeight > pageHeight - 56) {
                    doc.addPage();
                    y = 56;
                }
            }

            sortedPatients.forEach(function (patient, index) {

                ensureSpace(78);

                doc.setFont('helvetica', 'bold');
                doc.setFontSize(11);
                doc.text(
                    (index + 1) + '. ' + (patient.name || 'Unnamed Patient'),
                    marginLeft,
                    y
                );
                y += 15;

                doc.setFont('helvetica', 'normal');
                doc.setFontSize(9.5);

                const lines = [
                    'Patient ID: ' + (patient.id || 'N/A'),
                    'Birthdate: ' + (patient.birthday ? formatDate(patient.birthday) : 'N/A'),
                    'Age: ' + (calculateAge(patient.birthday) || 'N/A'),
                    'Sex: ' + (patient.sex || 'N/A'),
                    'Address: ' + (patient.address || 'N/A'),
                    'Contact Number: ' + (patient.contact || 'N/A')
                ];

                lines.forEach(function (line) {
                    const wrapped = doc.splitTextToSize(line, usableWidth - 14);
                    doc.text(wrapped, marginLeft + 14, y);
                    y += 13 * wrapped.length;
                });

                y += 10;
            });

            doc.save(getPatientListFilename());

            downloadPatientListBtn.disabled = false;
            showToast('Patient list downloaded.');
        });
    }

    /* ==========================================
       DOWNLOAD MEDICAL RECORD
       - Refetches /api/patients so LAN devices always
         generate the PDF from the latest saved data,
         never a stale cached patient object.
       - Builds a jsPDF cover (header + basic info +
         lab summary), then uses pdf-lib to merge in
         the *actual* PDF pages of every laboratory
         report already stored for this patient.
    ========================================== */
    const downloadMedicalRecordBtn =
        document.getElementById('downloadMedicalRecordBtn');

    if (downloadMedicalRecordBtn) {
        downloadMedicalRecordBtn.addEventListener('click', async function () {

            if (!currentEditPatient) return;

            try {
                if (window.AccucheckPdf) await AccucheckPdf.ensure(['jspdf', 'pdflib']);
            } catch (error) { /* reported below */ }

            if (!window.jspdf || !window.jspdf.jsPDF) {
                showToast('PDF library failed to load. Please try again.');
                return;
            }

            if (!window.PDFLib) {
                showToast('PDF merge library failed to load. Please try again.');
                return;
            }

            downloadMedicalRecordBtn.disabled = true;
            showToast('Preparing medical record...');

            try {
                // Fetch fresh data — never trust the in-memory cache for this.
                let patient = currentEditPatient;

                try {
                    const response = await fetch(
                        '/api/patients/' + encodeURIComponent(currentEditPatient.id),
                        { cache: 'no-store' }
                    );
                    const matched = response.ok ? await response.json() : null;

                    if (matched) {
                        patient = matched;
                    } else {
                        showToast('Could not refresh patient data — using last loaded copy.');
                    }
                } catch (fetchError) {
                    console.error('Could not refresh patient data:', fetchError);
                    showToast('Could not refresh patient data — using last loaded copy.');
                }

                const jsPDF = window.jspdf.jsPDF;
                const doc = new jsPDF({ unit: 'pt', format: 'a4' });

                const marginLeft = 48;
                const marginRight = 48;
                const pageWidth = doc.internal.pageSize.getWidth();
                const pageHeight = doc.internal.pageSize.getHeight();
                const usableWidth = pageWidth - marginLeft - marginRight;

                const logoDataUrl = await loadClinicLogoDataUrl();

                let y = addClinicPdfHeader(doc, 'PATIENT MEDICAL RECORD', logoDataUrl);

                function ensureSpace(neededHeight) {
                    if (y + neededHeight > pageHeight - 56) {
                        doc.addPage();
                        y = 56;
                    }
                }

                function writeLine(label, value) {
                    ensureSpace(16);
                    doc.setFont('helvetica', 'bold');
                    doc.setFontSize(10);
                    doc.text(label + ':', marginLeft, y);

                    doc.setFont('helvetica', 'normal');
                    const wrapped = doc.splitTextToSize(
                        value || 'N/A',
                        usableWidth - 110
                    );
                    doc.text(wrapped, marginLeft + 110, y);
                    y += 14 * wrapped.length;
                }

                const sexInfo = getSexIconInfo(patient.sex);

                doc.setFontSize(10);
                writeLine('Patient ID', patient.id);
                writeLine('Full Name', patient.name);
                writeLine('Sex', sexInfo.label);
                writeLine('Birthdate', patient.birthday ? formatDate(patient.birthday) : 'N/A');
                writeLine('Age', calculateAge(patient.birthday));
                writeLine('Address', patient.address);
                writeLine('Contact Number', patient.contact);
                writeLine(
                    'Last Check-Up',
                    patient.lastCheckupDate ? formatDate(patient.lastCheckupDate) : 'No check-up recorded yet'
                );

                y += 6;
                writeLine('Allergies', patient.allergies || 'None reported');
                writeLine('Existing Conditions', patient.existingConditions || 'None reported');
                writeLine('Family History', patient.familyHistory || 'None reported');
                writeLine('Past Medical History', patient.pastMedicalHistory || 'None reported');

                const socialHistory = patient.socialHistory || {};
                const socialHistoryItems = [];
                if (socialHistory.smoker) socialHistoryItems.push('Smoker');
                if (socialHistory.alcoholicBeverageDrinker) socialHistoryItems.push('Alcoholic beverage drinker');
                writeLine('Social History', socialHistoryItems.join(', ') || 'None reported');

                y += 14;
                ensureSpace(30);
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(12);
                doc.text('Laboratory Records', marginLeft, y);
                y += 10;
                doc.setDrawColor(200, 200, 200);
                doc.line(marginLeft, y, pageWidth - marginRight, y);
                y += 18;

                const laboratoryResults =
                    (patient.laboratoryResults || [])
                        .slice()
                        .sort(function (a, b) {
                            return (b.uploadedAt || 0) - (a.uploadedAt || 0); // latest first
                        });

                if (!laboratoryResults.length) {
                    doc.setFont('helvetica', 'normal');
                    doc.setFontSize(10);
                    doc.text('No laboratory records found for this patient.', marginLeft, y);
                    y += 16;
                } else {
                    doc.setFont('helvetica', 'normal');
                    doc.setFontSize(9.5);

                    laboratoryResults.forEach(function (result, index) {
                        ensureSpace(16);
                        const label =
                            (index + 1) + '. ' +
                            (result.title || result.fileName || 'Laboratory Result') +
                            ' — ' +
                            (result.uploadedAt ? formatDate(result.uploadedAt.slice(0, 10)) : 'Date unavailable');

                        const wrapped = doc.splitTextToSize(label, usableWidth);
                        doc.text(wrapped, marginLeft, y);
                        y += 14 * wrapped.length;
                    });

                    y += 6;
                    doc.setFont('helvetica', 'italic');
                    doc.setFontSize(8.5);
                    doc.setTextColor(110, 110, 110);
                    doc.text(
                        'Full laboratory report pages follow this cover page, in the order listed above.',
                        marginLeft,
                        y
                    );
                    doc.setTextColor(0, 0, 0);
                }

                // Merge the cover pages with every lab result's real PDF pages.
                const { PDFDocument } = window.PDFLib;
                const mergedPdf = await PDFDocument.create();

                const coverBytes = doc.output('arraybuffer');
                const coverDoc = await PDFDocument.load(coverBytes);
                const coverPages = await mergedPdf.copyPages(coverDoc, coverDoc.getPageIndices());
                coverPages.forEach(function (page) { mergedPdf.addPage(page); });

                for (const result of laboratoryResults) {
                    if (!result.url) continue;

                    try {
                        const response = await fetch(result.url);
                        if (!response.ok) throw new Error('Fetch failed: ' + response.status);

                        const bytes = await response.arrayBuffer();
                        const resultDoc = await PDFDocument.load(bytes);
                        const resultPages = await mergedPdf.copyPages(resultDoc, resultDoc.getPageIndices());
                        resultPages.forEach(function (page) { mergedPdf.addPage(page); });
                    } catch (mergeError) {
                        console.error('Could not merge laboratory report "' + (result.title || result.fileName) + '":', mergeError);
                        // Skip this one report rather than failing the whole download.
                    }
                }

                const mergedBytes = await mergedPdf.save();
                const blob = new Blob([mergedBytes], { type: 'application/pdf' });
                const blobUrl = URL.createObjectURL(blob);

                const link = document.createElement('a');
                link.href = blobUrl;
                link.download = getMedicalRecordFilename(patient);
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(blobUrl);

                showToast('Medical record downloaded.');
            } catch (error) {
                console.error('Medical record generation failed:', error);
                showToast('Could not generate the medical record. Please try again.');
            } finally {
                downloadMedicalRecordBtn.disabled = false;
            }
        });
    }

    /* ==========================================
       LIVE SEARCH (Name or ID)
    ========================================== */

    const patientSearchInput = document.getElementById('patientSearchInput');
    const searchResults = document.getElementById('searchResults');
    let allPatientsCache = [];

    let searchPrefetchTimer = null;

    function prefetchSearchResult(patientId) {
        clearTimeout(searchPrefetchTimer);
        // Wait until typing pauses, so each keystroke does not fetch.
        searchPrefetchTimer = setTimeout(function () {
            prefetchPatientProfile(patientId);
        }, 300);
    }

    function renderSearchResults(matches, query) {
        if (!query) {
            searchResults.classList.remove('is-open'); // triggers the CSS transition to slide/fade closed
            setTimeout(function () {
                // Only clear the content AFTER the closing animation finishes,
                // so the panel visibly slides up instead of vanishing instantly
                if (!searchResults.classList.contains('is-open')) {
                    searchResults.innerHTML = '';
                }
            }, 250); // matches the CSS transition duration below
            return;
        }

        if (matches.length === 0) {
            searchResults.innerHTML = '<div class="search-no-results">No matching patient found</div>';
            searchResults.classList.add('is-open');
            return;
        }

        searchResults.innerHTML = matches.map(function (patient) {
            const avatarHtml = patient.photo && !patient.photoOmitted
                ? '<img class="search-result-avatar" src="' + patient.photo + '" alt="">'
                : '<div class="search-result-avatar search-result-avatar--placeholder">' +
                  escapeHtml((patient.name || '?').charAt(0).toUpperCase()) + '</div>';

            return (
                '<div class="search-result-item" data-id="' + patient.id + '">' +
                avatarHtml +
                '<div class="search-result-info">' +
                '<div class="search-result-name">' + escapeHtml(patient.name) + '</div>' +
                '<div class="search-result-id">' + escapeHtml(patient.id) + '</div>' +
                '</div>' +
                '</div>'
            );
        }).join('');

        searchResults.classList.add('is-open');

        // The top result is the likely pick: load its profile in advance.
        if (matches.length) prefetchSearchResult(matches[0].id);

        // Wire up click on each result
        searchResults.querySelectorAll('.search-result-item').forEach(function (item) {
            item.addEventListener('click', function () {
                const patientId = item.dataset.id;
                const patient = allPatientsCache.find(function (p) { return p.id === patientId; });
                if (patient) {
                    openPatientProfile(patient.id);
                    patientSearchInput.value = '';
                    searchResults.classList.remove('is-open');
                    searchResults.innerHTML = '';
                }
            });
        });
    }

    if (patientSearchInput) {
        patientSearchInput.addEventListener('input', function () {
            const query = patientSearchInput.value.trim().toLowerCase();

            if (!query) {
                renderSearchResults([], '');
                return;
            }

            const matches = allPatientsCache.filter(function (p) {
                const nameMatch = (p.name || '').toLowerCase().indexOf(query) !== -1;
                const idMatch = (p.id || '').toLowerCase().indexOf(query) !== -1;
                return nameMatch || idMatch;
            });

            renderSearchResults(matches, query);
        });

        // Close the dropdown when clicking anywhere outside it
        document.addEventListener('click', function (e) {
            if (!patientSearchInput.contains(e.target) && !searchResults.contains(e.target)) {
                searchResults.classList.remove('is-open');
            }
        });
    }

    /* ==========================================
       FADE SEARCH/REGISTER ROW ON SCROLL
    ========================================== */

    const contentHeader = document.querySelector('.content-header');
    const contentArea = document.querySelector('.content');

    if (contentHeader && contentArea) {
        contentArea.addEventListener('scroll', function () {
            if (contentArea.scrollTop > 20) {
                contentHeader.classList.add('is-scrolled');
            } else {
                contentHeader.classList.remove('is-scrolled');
            }
        });
    }

    /* ==========================================
       LIVE PATIENT UPDATES
       Uses the shared live-update connection (js/live-sync.js) instead of
       the old 2-second polling of the full list. Each event names the one
       patient that changed; only that record is fetched.
    ========================================== */
    const PATIENT_EVENT_BATCH_LIMIT = 25;    // more changes at once = one full load
    const patientSyncStatus = document.getElementById('patientSyncStatus');
    let pendingPatientIds = {};
    let pendingPatientTimer = null;

    function showPatientSyncStatus(status) {
        if (!patientSyncStatus) return;
        if (status === 'live') {
            patientSyncStatus.hidden = true;
            patientSyncStatus.dataset.state = 'live';
            return;
        }
        const messages = {
            reconnecting: 'Reconnecting to live updates…',
            offline: 'Offline — the list will update when the connection returns.',
            fallback: 'Live updates unavailable — refreshing every 30 seconds.'
        };
        patientSyncStatus.textContent = messages[status] || messages.reconnecting;
        patientSyncStatus.dataset.state = status;
        patientSyncStatus.hidden = false;
    }

    function parsePatientChange(data) {
        if (!data || typeof data !== 'object') return null;
        if (data.type !== 'patient_changed') return null;
        if (['created', 'updated', 'deleted'].indexOf(data.action) === -1) return null;
        if (typeof data.patientId !== 'string' || !data.patientId || data.patientId.length > 100) return null;
        return data;
    }

    function handlePatientChanged(data) {
        const change = parsePatientChange(data);
        if (!change) {
            console.warn('Ignored an invalid patient change event.');
            return;
        }

        // A remembered full record of this patient is out of date now.
        forgetFullPatient(change.patientId);

        if (change.action === 'deleted') {
            delete pendingPatientIds[change.patientId];
            removePatientFromCache(change.patientId);
            return;
        }

        if (
            change.action === 'updated' &&
            currentEditPatient &&
            String(currentEditPatient.id) === change.patientId &&
            viewOverlay.classList.contains('is-open')
        ) {
            refreshOpenProfile(change.patientId);
        }

        // created/updated: fetch only that record, batching bursts.
        pendingPatientIds[change.patientId] = true;
        if (pendingPatientTimer) return;
        pendingPatientTimer = setTimeout(function () {
            const ids = Object.keys(pendingPatientIds);
            pendingPatientIds = {};
            pendingPatientTimer = null;
            if (ids.length > PATIENT_EVENT_BATCH_LIMIT) {
                loadPatients();
            } else {
                ids.forEach(refreshSinglePatient);
            }
        }, 60);
    }

    /*
       Prefetch on intent: when the pointer rests on a card (~120 ms), or a
       card is touched or focused, its profile is loaded in the background so
       a click opens it at once. Only that one patient is fetched.
    */
    let prefetchHoverTimer = null;
    let prefetchHoverId = null;

    function cardIdFromEvent(event) {
        const card = event.target && event.target.closest
            ? event.target.closest('.patient-card')
            : null;
        return card && card.dataset.removalScheduled !== '1' ? card.dataset.id : null;
    }

    // Driven by mousemove: only a pointer that really moves onto a card
    // counts. Cards appearing under a still mouse (after a page change)
    // do not trigger a fetch.
    patientList.addEventListener('mousemove', function (event) {
        const id = cardIdFromEvent(event);
        if (!id || id === prefetchHoverId) return;
        prefetchHoverId = id;
        clearTimeout(prefetchHoverTimer);
        prefetchHoverTimer = setTimeout(function () { prefetchPatientProfile(id); }, 120);
    });
    patientList.addEventListener('mouseleave', function () {
        clearTimeout(prefetchHoverTimer);
        prefetchHoverId = null;
    });
    patientList.addEventListener('touchstart', function (event) {
        const id = cardIdFromEvent(event);
        if (id) prefetchPatientProfile(id);
    }, { passive: true });
    patientList.addEventListener('focusin', function (event) {
        const id = cardIdFromEvent(event);
        if (id) prefetchPatientProfile(id);
    });

    // The initial fetch still happens on page load.
    loadPatients();

    if (window.AccucheckLive) {
        AccucheckLive.onStatus(showPatientSyncStatus);
        AccucheckLive.on('patient_changed', handlePatientChanged);
        AccucheckLive.on('resync', function () { loadPatients(); });
        // Every (re)connect, and every 30 s while live updates are down.
        // Changes may have been missed: remembered profiles are dropped.
        AccucheckLive.onSync(function () {
            forgetAllFullPatients();
            loadPatients();
        });
    } else {
        setInterval(loadPatients, 30000);
    }

    // Refresh the open patient's completed consultation history when the
    // queue changes (live event) instead of every second.
    // Waiting, no-show, cancelled, and midnight-voided queue entries are filtered out.
    function refreshOpenConsultationHistory() {
        if (
            currentEditPatient &&
            viewOverlay &&
            viewOverlay.classList.contains('is-open')
        ) {
            loadConsultationHistory(
                currentEditPatient.id,
                currentEditPatient.name,
                true
            );
        }
    }

    if (window.AccucheckLive) {
        AccucheckLive.on('queue_changed', refreshOpenConsultationHistory, { debounce: 100 });
        AccucheckLive.onSync(refreshOpenConsultationHistory);
    } else {
        window.setInterval(refreshOpenConsultationHistory, 30000);
    }

    /* ==========================================
       AVATAR: CAMERA (modal) + UPLOAD + RESIZE
    ========================================== */

    const cameraOverlay = document.getElementById('cameraOverlay');
    const avatarRemoveBtn = document.getElementById('avatarRemoveBtn');
    // Camera (getUserMedia) only works in secure contexts: https:// or localhost.
    // On phones accessing over plain LAN http://, hide the Camera option entirely
    // rather than showing a button that will just silently fail.
    const cameraAvailable = window.isSecureContext === true;

    if (!cameraAvailable) {
        if (cameraBtn) cameraBtn.style.display = 'none';
        if (editCameraBtn) editCameraBtn.style.display = 'none';
    }

    function resetAvatarUI() {
        currentPhotoDataUrl = '';
        avatarPreview.hidden = true;
        avatarPreview.src = '';
        avatarPlaceholder.hidden = false;
        avatarRemoveBtn.hidden = true;
    }

    function showPhotoPreview(dataUrl) {
        currentPhotoDataUrl = dataUrl;
        avatarPreview.src = dataUrl;
        avatarPreview.hidden = false;
        avatarPlaceholder.hidden = true;
        avatarRemoveBtn.hidden = false;
    }

    // Resize any image (camera frame or uploaded file) down to a small square
    // before storing — keeps patients.json small and LAN sync fast
    function resizeImageToDataUrl(source, callback) {
        const targetSize = 300;
        avatarCanvas.width = targetSize;
        avatarCanvas.height = targetSize;
        const ctx = avatarCanvas.getContext('2d');

        const sw = source.videoWidth || source.width;
        const sh = source.videoHeight || source.height;
        const minSide = Math.min(sw, sh);

        const sx = (sw - minSide) / 2;
        const sy = (sh - minSide) / 2;

        ctx.drawImage(source, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);

        const dataUrl = avatarCanvas.toDataURL('image/jpeg', 0.75);
        callback(dataUrl);
    }

    function stopCamera() {
        if (cameraStream) {
            cameraStream.getTracks().forEach(function (track) { track.stop(); });
            cameraStream = null;
        }
    }

    function openCameraModal() {
        navigator.mediaDevices.getUserMedia({ video: true })
            .then(function (stream) {
                cameraStream = stream;
                avatarVideo.srcObject = stream;
                openModal(cameraOverlay);
            })
            .catch(function (err) {
                console.error('Camera access failed:', err);
                alert('Could not access the camera. Please check permissions or use Upload instead.');
            });
    }

    /* ==========================================
       MEDICAL CERTIFICATE MODAL
    ========================================== */

    const medCertBtn = document.getElementById('medCertBtn');
    const medCertOverlay = document.getElementById('medCertOverlay');
    const cancelMedCertBtn = document.getElementById('cancelMedCertBtn');
    const printMedCertBtn = document.getElementById('printMedCertBtn');

    function formatCertDate() {
        const today = new Date();
        const options = { year: 'numeric', month: 'long', day: 'numeric' };
        return today.toLocaleDateString('en-US', options);
    }

    if (medCertBtn) {
        medCertBtn.addEventListener('click', function () {
            if (!currentEditPatient) return;

            document.getElementById('medCertName').textContent = currentEditPatient.name;
            document.getElementById('medCertAge').textContent = calculateAge(currentEditPatient.birthday).replace(' Years Old', '');
            document.getElementById('medCertDate').textContent = formatCertDate();

            closeModal(viewOverlay);
            setTimeout(function () {
                openModal(medCertOverlay);
            }, ANIMATION_MS);
        });
    }

    if (cancelMedCertBtn) {
        cancelMedCertBtn.addEventListener('click', function () {
            closeModal(medCertOverlay);
            setTimeout(function () {
                if (currentEditPatient) openViewModal(currentEditPatient);
            }, ANIMATION_MS);
        });
    }

    medCertOverlay.addEventListener('click', function (e) {
        if (e.target === medCertOverlay) {
            closeModal(medCertOverlay);
            setTimeout(function () {
                if (currentEditPatient) openViewModal(currentEditPatient);
            }, ANIMATION_MS);
        }
    });

    if (printMedCertBtn) {
        printMedCertBtn.addEventListener('click', function () {
            window.print();
        });
    }

    /* ==========================================
       V81 CP CLEARANCE — NON-HOST A4 PREVIEW
    ========================================== */

    const cpClearanceBtn = document.getElementById('cpClearanceBtn');
    const cpClearanceOverlay = document.getElementById('cpClearanceOverlay');
    const cancelCpClearanceBtn = document.getElementById('cancelCpClearanceBtn');
    const printCpClearanceBtn = document.getElementById('printCpClearanceBtn');

    const cpHostWorkstation = ['localhost', '127.0.0.1', '::1'].includes(
        window.location.hostname
    );

    if (cpClearanceBtn) {
        if (cpHostWorkstation) {
            cpClearanceBtn.hidden = true;
            cpClearanceBtn.style.setProperty('display', 'none', 'important');
            cpClearanceBtn.setAttribute('aria-hidden', 'true');
        } else {
            cpClearanceBtn.hidden = false;
            cpClearanceBtn.style.removeProperty('display');
            cpClearanceBtn.setAttribute('aria-hidden', 'false');
        }
    }

    function cpClearanceAge(patient) {
        if (!patient) return '';

        const directAge = String(patient.age || '').match(/\d+/);
        if (directAge) return directAge[0];

        if (patient.birthday) {
            return calculateAge(patient.birthday).replace(/\D+/g, '');
        }

        return '';
    }

    function fillCpClearancePatient(patient) {
        const nameNode = document.getElementById('cpClearanceName');
        const ageNode = document.getElementById('cpClearanceAge');
        const sexNode = document.getElementById('cpClearanceSex');

        if (nameNode) nameNode.textContent = patient && patient.name ? patient.name : '';
        if (ageNode) ageNode.textContent = cpClearanceAge(patient);
        if (sexNode) sexNode.textContent = patient && patient.sex ? patient.sex : '';
    }

    function reopenPatientAfterCpClearance() {
        window.setTimeout(function () {
            if (currentEditPatient) openViewModal(currentEditPatient);
        }, ANIMATION_MS);
    }

    function closeCpClearancePreview(reopenProfile) {
        if (!cpClearanceOverlay) return;
        closeModal(cpClearanceOverlay);
        if (reopenProfile) reopenPatientAfterCpClearance();
    }

    function cpClearancePrintCss() {
        return `
            @page {
                size: A4 portrait;
                margin: 0;
            }

            * {
                box-sizing: border-box;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
            }

            html,
            body {
                width: 210mm;
                min-height: 297mm;
                margin: 0;
                padding: 0;
                background: #FFFFFF;
            }

            body {
                font-family: Arial, Helvetica, sans-serif;
                color: #111111;
            }

            .cp-clearance-paper {
                width: 210mm;
                min-height: 297mm;
                margin: 0;
                padding: 13mm 15mm 12mm;
                display: flex;
                flex-direction: column;
                background: #FFFFFF;
                color: #111111;
                font-family: Arial, Helvetica, sans-serif;
                font-size: 10.2pt;
                line-height: 1.22;
                box-shadow: none;
            }

            .cp-clearance-header {
                display: flex;
                align-items: center;
                gap: 12px;
                padding-bottom: 10px;
                margin-bottom: 9mm;
                border-bottom: 2px solid #4F8F63;
            }

            .cp-clearance-logo {
                width: 50px;
                height: 50px;
                object-fit: contain;
                flex: 0 0 auto;
            }

            .cp-clearance-header-text { min-width: 0; }

            .cp-clearance-clinic-name {
                margin: 0 0 3px;
                color: #245B36;
                font-size: 15pt;
                line-height: 1.05;
                font-weight: 700;
            }

            .cp-clearance-clinic-line {
                margin: 1px 0;
                color: #36483B;
                font-size: 9pt;
                line-height: 1.25;
            }

            .cp-clearance-title {
                margin: 0 0 7mm;
                text-align: center;
                color: #1E452B;
                font-size: 15pt;
                line-height: 1.1;
                font-weight: 700;
                letter-spacing: .6px;
            }

            .cp-clearance-identification { margin-bottom: 6mm; }

            .cp-clearance-row {
                display: flex;
                align-items: flex-end;
                gap: 8mm;
                margin-bottom: 2.5mm;
            }

            .cp-clearance-row--procedure { gap: 5mm; }

            .cp-clearance-field {
                display: flex;
                align-items: flex-end;
                gap: 2mm;
                min-width: 0;
            }

            .cp-clearance-field--grow { flex: 1 1 auto; }
            .cp-clearance-field--age { flex: 0 0 40mm; }
            .cp-clearance-field--sex { width: 72mm; }
            .cp-clearance-field--medium { width: 105mm; }
            .cp-clearance-field--anesthesia { flex: 0 0 65mm; }

            .cp-clearance-label,
            .cp-clearance-section-title {
                color: #171717;
                font-weight: 700;
                letter-spacing: .15px;
            }

            .cp-clearance-value-line,
            .cp-clearance-write-line,
            .cp-clearance-short-line,
            .cp-clearance-footer-write-line,
            .cp-clearance-signature-line {
                display: inline-block;
                min-height: 1.15em;
                border-bottom: 1.2px solid #222222;
            }

            .cp-clearance-value-line {
                flex: 1 1 auto;
                padding: 0 2mm .8mm;
                color: #111111;
                font-weight: 600;
            }

            .cp-clearance-write-line { flex: 1 1 auto; }

            .cp-clearance-section { margin-bottom: 5.5mm; }

            .cp-clearance-section-title {
                margin: 0 0 2.4mm;
                font-size: 10.2pt;
            }

            .cp-clearance-writing-space { width: 100%; }
            .cp-clearance-writing-space--problem { height: 23mm; }
            .cp-clearance-writing-space--small { height: 8mm; }
            .cp-clearance-writing-space--medium { height: 18mm; }
            .cp-clearance-writing-space--plans { height: 25mm; }

            .cp-clearance-vitals-line {
                display: flex;
                align-items: flex-end;
                gap: 2mm;
                margin-bottom: 2.5mm;
            }

            .cp-clearance-short-line {
                width: 21mm;
                margin-right: 2mm;
            }

            .cp-clearance-exam-item { margin-bottom: 1.3mm; }

            .cp-clearance-exam-item > .cp-clearance-label {
                display: block;
                margin-bottom: .4mm;
            }

            .cp-clearance-footer {
                margin-top: auto;
                padding-top: 8mm;
                align-self: flex-end;
                width: 105mm;
            }

            .cp-clearance-clearance-line,
            .cp-clearance-date-line {
                display: flex;
                align-items: flex-end;
                gap: 2mm;
                margin-bottom: 2.5mm;
            }

            .cp-clearance-signature-line {
                flex: 1 1 auto;
                min-width: 55mm;
            }

            .cp-clearance-footer-write-line { width: 52mm; }

            .cp-clearance-paper {
                width: 210mm;
                height: 297mm;
                min-height: 297mm;
                max-height: 297mm;
                padding: 8mm 12mm 8mm;
                overflow: hidden;
                font-size: 9.25pt;
                line-height: 1.12;
            }

            .cp-clearance-header {
                gap: 14px;
                padding-bottom: 8px;
                margin-bottom: 4mm;
            }

            .cp-clearance-logo {
                width: 58px;
                height: 58px;
            }

            .cp-clearance-clinic-name {
                font-size: 17pt;
                margin-bottom: 4px;
            }

            .cp-clearance-clinic-line {
                font-size: 9.4pt;
                line-height: 1.2;
            }

            .cp-clearance-title {
                margin-bottom: 4mm;
                font-size: 16pt;
            }

            .cp-clearance-identification {
                margin-bottom: 3.2mm;
            }

            .cp-clearance-row {
                margin-bottom: 1.7mm;
            }

            .cp-clearance-section {
                margin-bottom: 2.7mm;
            }

            .cp-clearance-section-title {
                margin-bottom: 1.2mm;
                font-size: 9.4pt;
            }

            .cp-clearance-writing-space--problem {
                height: 13mm;
            }

            .cp-clearance-writing-space--small {
                height: 4.5mm;
            }

            .cp-clearance-writing-space--medium {
                height: 10.5mm;
            }

            .cp-clearance-writing-space--plans {
                height: 14mm;
            }

            .cp-clearance-vitals-line {
                margin-bottom: 1.2mm;
            }

            .cp-clearance-exam-item {
                margin-bottom: .55mm;
            }

            .cp-clearance-footer {
                width: 100mm;
                padding-top: 2mm;
            }

            .cp-clearance-clearance-line,
            .cp-clearance-date-line {
                margin-bottom: 1.2mm;
            }

            .cp-clearance-section--expanded {
                margin-bottom: 1.45mm !important;
            }

            .cp-clearance-section--expanded .cp-clearance-section-title {
                margin-bottom: .65mm !important;
            }

            .cp-clearance-section--expanded
            .cp-clearance-writing-space--medium {
                height: 13.5mm !important;
            }

            .cp-clearance-section--expanded
            .cp-clearance-writing-space--plans {
                height: 18mm !important;
            }

            .cp-clearance-footer {
                padding-top: 1mm !important;
            }

            .cp-clearance-section--expanded {
                margin-bottom: .8mm !important;
            }

            .cp-clearance-section--expanded .cp-clearance-section-title {
                margin-bottom: .35mm !important;
            }

            .cp-clearance-section--expanded
            .cp-clearance-writing-space--medium {
                height: 18mm !important;
            }

            .cp-clearance-section--expanded
            .cp-clearance-writing-space--plans {
                height: 22.5mm !important;
            }

            .cp-clearance-footer {
                padding-top: 0 !important;
            }

            .cp-clearance-clearance-line,
            .cp-clearance-date-line {
                margin-bottom: .7mm !important;
            }

            @media print {
                html,
                body {
                    width: 210mm;
                    height: 297mm;
                    min-height: 297mm;
                    max-height: 297mm;
                    overflow: hidden;
                }

                .cp-clearance-paper {
                    page-break-before: avoid;
                    page-break-after: avoid;
                    break-before: avoid-page;
                    break-after: avoid-page;
                }
            }
        `;
    }

    function printCpClearance() {
        const source = document.getElementById('cpClearancePrintArea');
        if (!source) return;

        const frame = createPrintFrame('CP Clearance print document');

        const frameDocument = frame.contentDocument || frame.contentWindow.document;
        frameDocument.open();
        frameDocument.write(`
            <!doctype html>
            <html>
                <head>
                    <meta charset="utf-8">
                    <title>CP Clearance</title>
                    <style>${cpClearancePrintCss()}</style>
                </head>
                <body>${source.outerHTML}</body>
            </html>
        `);
        frameDocument.close();

        printFrameWhenReady(frame);
    }

    if (cpClearanceBtn) {
        cpClearanceBtn.addEventListener('click', function () {
            if (!currentEditPatient || cpHostWorkstation) return;

            fillCpClearancePatient(currentEditPatient);
            closeModal(viewOverlay);

            window.setTimeout(function () {
                openModal(cpClearanceOverlay);
            }, ANIMATION_MS);
        });
    }

    if (cancelCpClearanceBtn) {
        cancelCpClearanceBtn.addEventListener('click', function () {
            closeCpClearancePreview(true);
        });
    }

    if (cpClearanceOverlay) {
        cpClearanceOverlay.addEventListener('click', function (event) {
            if (event.target === cpClearanceOverlay) {
                closeCpClearancePreview(true);
            }
        });
    }

    if (printCpClearanceBtn) {
        printCpClearanceBtn.addEventListener('click', function () {
            printCpClearance();
        });
    }

    /* ==========================================
       EDIT PROFILE MODAL
    ========================================== */

    function openEditModal(patient) {
        currentEditPatient = patient;
        editPhotoDataUrl = patient.photo || '';

        editPatientId.value = patient.id;
        document.getElementById('editFullName').value = patient.name || '';
        document.getElementById('editBirthday').value = patient.birthday || '';
        document.getElementById('editSex').value = patient.sex || '';
        document.getElementById('editContact').value = patient.contact || '';
        document.getElementById(
                'editAddress'
            ).value =
                patient.address || '';

            document.getElementById(
                'editAllergies'
            ).value =
                patient.allergies || '';

            document.getElementById(
                'editExistingConditions'
            ).value =
                patient.existingConditions || '';

            document.getElementById(
                'editFamilyHistory'
            ).value =
                patient.familyHistory || '';

            document.getElementById(
                'editPastMedicalHistory'
            ).value =
                patient.pastMedicalHistory || '';

            const editSocialHistory =
                patient.socialHistory || {};

            document.getElementById(
                'editIsSmoker'
            ).checked =
                Boolean(
                    editSocialHistory.smoker
                );

            document.getElementById(
                'editDrinksAlcohol'
            ).checked =
                Boolean(
                    editSocialHistory
                        .alcoholicBeverageDrinker
                );

        if (editPhotoDataUrl) {
            editAvatarPreview.src = editPhotoDataUrl;
            editAvatarPreview.hidden = false;
            editAvatarPlaceholder.hidden = true;
            editAvatarRemoveBtn.hidden = false;
        } else {
            editAvatarPreview.hidden = true;
            editAvatarPlaceholder.hidden = false;
            editAvatarRemoveBtn.hidden = true;
        }

        closeModal(viewOverlay);

            setTimeout(function () {

                const editModal =
                    document.getElementById(
                        'editModal'
                    );

                if (editModal) {
                    editModal.scrollTop = 0;
                }

                openModal(editOverlay);

            }, ANIMATION_MS);
    }

    if (editProfileBtn) {
        editProfileBtn.addEventListener('click', function () {
            if (!currentEditPatient) return;
            if (!currentEditPatient.photoOmitted) {
                openEditModal(currentEditPatient);
                return;
            }
            // Safety net: load the full record first so the photo is kept.
            fetchFullPatient(currentEditPatient.id)
                .then(function (fullPatient) {
                    currentEditPatient = fullPatient;
                    openEditModal(fullPatient);
                })
                .catch(function (error) { showToast(error.message); });
        });
    }

        /* ==========================================
       SCHEDULE APPOINTMENT — MULTIPLE LABORATORIES (v17)
    ========================================== */

    const scheduleBtn = document.getElementById('scheduleBtn');
    const scheduleOverlay = document.getElementById('scheduleOverlay');
    const closeScheduleBtn = document.getElementById('closeScheduleBtn');
    const scheduleForm = document.getElementById('scheduleForm');
    const scheduleSubtitle = document.getElementById('scheduleSubtitle');
    const appointmentDateInput = document.getElementById('appointmentDate');
    const scheduleLabInput = document.getElementById('scheduleLabInput');
    const scheduleAddLabBtn = document.getElementById('scheduleAddLabBtn');
    const scheduleLabEmpty = document.getElementById('scheduleLabEmpty');
    const scheduleLabPending = document.getElementById('scheduleLabPending');
    const scheduleStatusMessage = document.getElementById('scheduleStatusMessage');
    const scheduleSubmitBtn = scheduleForm ? scheduleForm.querySelector('.schedule-submit-btn') : null;
    const MAX_SCHEDULE_LAB_BYTES = 15 * 1024 * 1024;

    let schedulePatient = null;
    let scheduleSubmitting = false;
    let scheduleLaboratoryFiles = [];

    function localDateKey() {
        const now = new Date();
        return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    }

    function formatScheduleLaboratoryDate(dateValue) {
        const value = String(dateValue || '').trim();
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

        if (!match) {
            return new Date().toLocaleDateString('en-US', {
                month: 'long',
                day: 'numeric',
                year: 'numeric'
            });
        }

        const localDate = new Date(
            Number(match[1]),
            Number(match[2]) - 1,
            Number(match[3])
        );

        return localDate.toLocaleDateString('en-US', {
            month: 'long',
            day: 'numeric',
            year: 'numeric'
        });
    }

    function scheduleLaboratoryName(dateValue) {
        const patientName =
            schedulePatient && schedulePatient.name
                ? schedulePatient.name
                : 'Patient';

        const scheduledDate =
            dateValue ||
            (appointmentDateInput ? appointmentDateInput.value : '') ||
            localDateKey();

        return (
            patientName +
            ' Laboratory ' +
            formatScheduleLaboratoryDate(scheduledDate) +
            '.pdf'
        );
    }

    function refreshScheduleLaboratoryNames() {
        scheduleLaboratoryFiles.forEach(function (item) {
            item.displayName = scheduleLaboratoryName();
        });

        renderScheduleLabs();
    }

    function showScheduleStatus(message, type) {
        if (!scheduleStatusMessage) return;
        scheduleStatusMessage.textContent = message || '';
        scheduleStatusMessage.hidden = !message;
        scheduleStatusMessage.classList.toggle('is-error', type === 'error');
        scheduleStatusMessage.classList.toggle('is-success', type === 'success');
    }

    function renderScheduleLabs() {
        if (!scheduleLabPending || !scheduleLabEmpty) return;
        scheduleLabEmpty.hidden = scheduleLaboratoryFiles.length > 0;
        scheduleLabPending.innerHTML = scheduleLaboratoryFiles.map(function (item, index) {
            const status = item.status === 'processing' ? 'Preparing PDF...' : item.status === 'error' ? item.errorMessage : 'Ready to save';
            return '<div class="schedule-lab-pending">' +
                '<span class="schedule-lab-pending__name">' + escapeHtml(item.displayName) + '</span>' +
                '<span class="schedule-lab-pending__status' + (item.status === 'processing' ? ' is-processing' : item.status === 'error' ? ' is-error' : '') + '">' + escapeHtml(status) + '</span>' +
                '<button type="button" class="schedule-lab-action schedule-lab-action--cancel" data-remove-schedule-lab="' + index + '">Remove</button>' +
            '</div>';
        }).join('');
    }

    function resetScheduleForm() {
        if (scheduleForm) scheduleForm.reset();
        if (appointmentDateInput) {
            appointmentDateInput.min = localDateKey();
            appointmentDateInput.value = '';
        }
        scheduleLaboratoryFiles = [];
        if (scheduleLabInput) scheduleLabInput.value = '';
        renderScheduleLabs();
        showScheduleStatus('', '');
    }

    function fileToSchedulePdf(file) {
        return new Promise(function (resolve, reject) {
            if (file.size > MAX_SCHEDULE_LAB_BYTES) return reject(new Error('The laboratory file must not exceed 15 MB.'));
            if (file.type === 'application/pdf') {
                const reader = new FileReader();
                reader.onload = function () { resolve(reader.result); };
                reader.onerror = function () { reject(new Error('Could not read the PDF.')); };
                reader.readAsDataURL(file);
                return;
            }
            if (!file.type.startsWith('image/')) return reject(new Error('Please select an image or PDF file.'));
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
                    const jsPDF = window.jspdf && window.jspdf.jsPDF;
                    if (!jsPDF) throw new Error('PDF converter unavailable.');
                    const pdf = new jsPDF({orientation: canvas.width > canvas.height ? 'landscape' : 'portrait', unit:'mm', format:'a4'});
                    const pageWidth = pdf.internal.pageSize.getWidth();
                    const pageHeight = pdf.internal.pageSize.getHeight();
                    const margin = 8;
                    const ratio = canvas.width / canvas.height;
                    let width = pageWidth - margin * 2;
                    let height = width / ratio;
                    if (height > pageHeight - margin * 2) {
                        height = pageHeight - margin * 2;
                        width = height * ratio;
                    }
                    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', (pageWidth - width) / 2, (pageHeight - height) / 2, width, height);
                    resolve(pdf.output('datauristring'));
                } catch (error) {
                    reject(error);
                } finally {
                    URL.revokeObjectURL(imageUrl);
                }
            };
            image.onerror = function () {
                URL.revokeObjectURL(imageUrl);
                reject(new Error('Could not read the image.'));
            };
            image.src = imageUrl;
        });
    }

    if (scheduleBtn) {
        scheduleBtn.addEventListener('click', function () {
            if (!currentEditPatient) return;
            schedulePatient = currentEditPatient;
            resetScheduleForm();
            if (scheduleSubtitle) scheduleSubtitle.textContent = 'Schedule a consultation for ' + schedulePatient.name + '.';
            closeModal(viewOverlay);
            setTimeout(function () { openModal(scheduleOverlay); }, ANIMATION_MS);
        });
    }

    function closeScheduleAndReturn(showCancellationToast) {
        closeModal(scheduleOverlay);

        if (showCancellationToast) {
            showToast('Scheduling cancelled.');
        }

        setTimeout(function () {
            if (currentEditPatient) openViewModal(currentEditPatient);
        }, ANIMATION_MS);
    }

    if (closeScheduleBtn) {
        closeScheduleBtn.addEventListener('click', function () {
            closeScheduleAndReturn(true);
        });
    }

    if (scheduleOverlay) {
        scheduleOverlay.addEventListener('click', function (event) {
            if (event.target === scheduleOverlay) {
                closeScheduleAndReturn(true);
            }
        });
    }
    if (scheduleAddLabBtn && scheduleLabInput) scheduleAddLabBtn.addEventListener('click', function () { scheduleLabInput.click(); });

    if (appointmentDateInput) {
        appointmentDateInput.addEventListener(
            'change',
            refreshScheduleLaboratoryNames
        );

        appointmentDateInput.addEventListener(
            'input',
            refreshScheduleLaboratoryNames
        );
    }

    if (scheduleLabInput) {
        scheduleLabInput.addEventListener('change', function () {
            const files = Array.from(scheduleLabInput.files || []);
            scheduleLabInput.value = '';
            files.forEach(function (file) {
                const item = {originalName:file.name, displayName:scheduleLaboratoryName(), status:'processing', pdfDataUrl:'', errorMessage:''};
                scheduleLaboratoryFiles.push(item);
                renderScheduleLabs();
                fileToSchedulePdf(file).then(function (dataUrl) {
                    item.status = 'ready';
                    item.pdfDataUrl = dataUrl;
                    renderScheduleLabs();
                }).catch(function (error) {
                    item.status = 'error';
                    item.errorMessage = error.message || 'Could not prepare the laboratory result.';
                    renderScheduleLabs();
                });
            });
        });
    }

    if (scheduleLabPending) {
        scheduleLabPending.addEventListener('click', function (event) {
            const button = event.target.closest('[data-remove-schedule-lab]');
            if (!button) return;
            scheduleLaboratoryFiles.splice(Number(button.dataset.removeScheduleLab), 1);
            renderScheduleLabs();
        });
    }

    if (scheduleForm) {
        scheduleForm.addEventListener('submit', function (event) {
            event.preventDefault();
            if (scheduleSubmitting || !schedulePatient) return;
            const appointmentDate = appointmentDateInput.value;
            const chiefComplaintInput = document.getElementById('scheduleChiefComplaint');
            const chiefComplaint = chiefComplaintInput.value.trim();
            const bloodPressure = document.getElementById('scheduleBP').value.trim();
            if (!appointmentDate || appointmentDate < localDateKey()) { showToast('Please select today or a future appointment date.'); appointmentDateInput.focus(); return; }
            if (!chiefComplaint) { showToast('Please enter the chief complaint.'); chiefComplaintInput.focus(); return; }
            if (bloodPressure && !/^\d{2,3}\s*\/\s*\d{2,3}$/.test(bloodPressure)) { showToast('Blood Pressure must be in the format 120/80.'); return; }
            if (scheduleLaboratoryFiles.some(function (item) { return item.status === 'processing'; })) { showToast('Please wait while the laboratory files are prepared.'); return; }
            if (scheduleLaboratoryFiles.some(function (item) { return item.status === 'error'; })) { showToast('Remove invalid laboratory files before saving.'); return; }
            scheduleSubmitting = true;
            if (scheduleSubmitBtn) { scheduleSubmitBtn.disabled = true; scheduleSubmitBtn.textContent = 'Saving Appointment...'; }
            const payload = {
                patientId:schedulePatient.id,
                patientName:schedulePatient.name,
                patientPhoto:schedulePatient.photo || '',
                appointmentDate:appointmentDate,
                chiefComplaint:chiefComplaint,
                weight:document.getElementById('scheduleWeight').value.trim(),
                bloodPressure:bloodPressure,
                pulseRate:document.getElementById('schedulePulse').value.trim(),
                temperature:document.getElementById('scheduleTemp').value.trim(),
                labResultPdfs:scheduleLaboratoryFiles.map(function (item) { return item.pdfDataUrl; }),
                status:'scheduled'
            };
            fetch('/api/schedules', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify(payload),
                cache: 'no-store'
            })
                .then(function (response) {
                    return response.json().then(function (data) {
                        return {
                            ok: response.ok,
                            status: response.status,
                            data: data
                        };
                    });
                })
                .then(function (result) {
                    if (!result.ok) {
                        const requestError = new Error(
                            result.data.error ||
                            'Could not save the appointment.'
                        );
                        requestError.code = result.data.code || '';
                        requestError.status = result.status;
                        throw requestError;
                    }

                    closeModal(scheduleOverlay);
                    showToast('Appointment saved successfully.');
                    resetScheduleForm();
                    refreshPatientsAfterLocalChange(
                        currentEditPatient && currentEditPatient.id
                    );
                })
                .catch(function (error) {
                    if (error.code === 'duplicate_same_date') {
                        showToast(
                            'This patient already has an appointment on ' +
                            formatScheduleLaboratoryDate(appointmentDate) +
                            '.'
                        );
                        return;
                    }

                    showScheduleStatus(
                        error.message ||
                        'Could not save the appointment.',
                        'error'
                    );
                })
                .finally(function () {
                    scheduleSubmitting = false;

                    if (scheduleSubmitBtn) {
                        scheduleSubmitBtn.disabled = false;
                        scheduleSubmitBtn.textContent = 'Save Appointment';
                    }
                });
        });
    }

    const addToQueueBtn = document.getElementById('addToQueueBtn');
    const queueOverlay = document.getElementById('queueOverlay');
    const closeQueueBtn = document.getElementById('closeQueueBtn');
    const queueForm = document.getElementById('queueForm');
    const queueSubtitle = document.getElementById('queueSubtitle');
    const attachLabBtn = document.getElementById('attachLabBtn');
    const labFileInput = document.getElementById('labFileInput');
    const queueLabList = document.getElementById('queueLabList');
    const queueLabPending = document.getElementById('queueLabPending');
    const labStatusMessage = document.getElementById('labStatusMessage');

    const removeCurrentLabOverlay = document.getElementById('removeCurrentLabOverlay');
    const cancelRemoveCurrentLabBtn = document.getElementById('cancelRemoveCurrentLabBtn');
    const confirmRemoveCurrentLabBtn = document.getElementById('confirmRemoveCurrentLabBtn');
    let attachedLabs = [];
    let pendingLabFiles = [];
    let pendingCurrentLabRemovalIndex = -1;
    let queuePatient = null;

    const MAX_LAB_FILE_BYTES =
        15 * 1024 * 1024;

    const queueSubmitBtn =
        queueForm
            ? queueForm.querySelector(
                '.queue-submit-btn'
            )
            : null;

    function isSameDay(isoString) {
        if (!isoString) return false;
        const date = new Date(isoString);
        const today = new Date();
        return date.toDateString() === today.toDateString();
    }

    /* ==========================================
       VITALS VALIDATION (matches Queue → Edit Queue Details)
    ========================================== */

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

    if (addToQueueBtn) {
        addToQueueBtn.addEventListener('click', function () {
            if (!currentEditPatient) return;

            fetch('/api/queue', {
                cache: 'no-store'
            })
                .then(function (res) { return res.json(); })
                .then(function (queue) {
                    const alreadyListed = queue.some(function (entry) {
                        if (entry.patientId !== currentEditPatient.id) return false;
                        if (entry.status === 'waiting') return true;
                        if ((entry.status === 'completed' || entry.status === 'noshow') && isSameDay(entry.actionAt)) return true;
                        return false;
                    });

                    if (alreadyListed) {
                        showToast(currentEditPatient.name + ' is already in today\'s queue.');
                        return;
                    }

                    queuePatient = currentEditPatient;
queueSubtitle.textContent =
    'Place ' +
    currentEditPatient.name +
    ' in the waiting queue.';

queueForm.reset();

/*
   Remove the previous red error effect whenever
   the Add to Queue modal is opened again.
*/
const chiefComplaintField =
    document
        .getElementById('chiefComplaint')
        .closest('.field');

if (chiefComplaintField) {
    chiefComplaintField.classList.remove(
        'has-error'
    );
}

['vitalWeight', 'vitalBP', 'vitalPulse', 'vitalTemp'].forEach(
    function (fieldId) {
        const input = document.getElementById(fieldId);
        const field = input ? input.closest('.field') : null;
        if (field) {
            field.classList.remove('has-error');
        }
    }
);

attachedLabs = [];
pendingLabFiles = [];
renderLabList();
renderLabPending();
hideLabStatusMessage();

closeModal(viewOverlay);
                    setTimeout(function () {
                        openModal(queueOverlay);
                    }, ANIMATION_MS);
                })
                .catch(function (err) {
                    console.error('Failed to check queue status:', err);
                });
        });
    }

    function closeQueueAndReturnToProfile() {
        closeModal(queueOverlay);

        setTimeout(function () {
            if (currentEditPatient) {
                openViewModal(currentEditPatient);
            }
        }, ANIMATION_MS);
    }

    if (closeQueueBtn) {
    closeQueueBtn.addEventListener(
        'click',
        function () {

            closeQueueAndReturnToProfile();

            showToast(
                'Adding patient to queue cancelled.'
            );
        }
    );
}

    queueOverlay.addEventListener(
    'click',
    function (event) {

        if (
            event.target ===
            queueOverlay
        ) {
            closeQueueAndReturnToProfile();

            showToast(
                'Adding patient to queue cancelled.'
            );
        }
    }
);

    /* ==========================================
   LAB RESULT ATTACHMENT → CONVERT TO PDF
    ========================================== */

    function getLaboratoryOutputName() {
        const patientName =
            queuePatient &&
            queuePatient.name
                ? queuePatient.name
                : 'Patient';

        const uploadDate =
            new Date().toLocaleDateString(
                'en-US',
                {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric'
                }
            );

        return (
            patientName +
            ' Laboratory ' +
            uploadDate +
            '.pdf'
        );
    }

    function showLabStatus(message, status) {
        if (!labStatusMessage) return;

        labStatusMessage.textContent = message || '';
        labStatusMessage.hidden = false;

        labStatusMessage.className =
            'queue-edit__status queue-edit__status--' +
            (status || 'success');
    }

    function hideLabStatusMessage() {
        if (!labStatusMessage) return;
        labStatusMessage.hidden = true;
    }

    function renderLabList() {
        if (!queueLabList) return;
        if (!attachedLabs.length) {
            queueLabList.innerHTML = '<p class="queue-details-lab-empty">No laboratory result uploaded for this consultation.</p>';
            return;
        }
        queueLabList.innerHTML = attachedLabs.map(function (item, index) {
            return '<div class="queue-edit-lab-item"><span class="queue-edit-lab-item__title">' + escapeHtml(item.outputName) + '</span><button type="button" class="queue-edit-lab-item__remove" data-remove-attached-lab="' + index + '" aria-label="Remove this laboratory result"><span class="icon icon--delete"></span></button></div>';
        }).join('');
    }

    function renderLabPending() {
        if (!queueLabPending) return;
        queueLabPending.innerHTML = pendingLabFiles.map(function (item, index) {
            const statusText = item.status === 'processing' ? 'Preparing PDF...' : item.status === 'error' ? (item.errorMessage || 'Could not process this file.') : 'Ready to save';
            return '<div class="queue-edit-lab-pending"><span class="queue-edit-lab-pending__name">' + escapeHtml(item.outputName || item.name) + '</span><span class="queue-edit-lab-pending__status queue-edit-lab-pending__status--' + item.status + '">' + escapeHtml(statusText) + '</span><span class="queue-edit-lab-pending__actions"><button type="button" class="queue-edit-lab-pending__cancel" data-remove-pending-lab="' + index + '">Remove</button></span></div>';
        }).join('');
    }

    if (attachLabBtn) {
        attachLabBtn.addEventListener(
            'click',
            function () {
                if (
                    pendingLabFiles.some(function(item){ return item.status === 'processing'; })
                ) {
                    return;
                }

                labFileInput.click();
            }
        );
    }

    function convertQueueLabFile(file) {
        return new Promise(function (resolve, reject) {
            if (file.size > MAX_LAB_FILE_BYTES) return reject(new Error('File exceeds the 15 MB limit.'));
            if (file.type === 'application/pdf') {
                const reader = new FileReader(); reader.onload = function(){ resolve(reader.result); }; reader.onerror = function(){ reject(new Error('Could not read the PDF.')); }; reader.readAsDataURL(file); return;
            }
            if (!file.type.startsWith('image/')) return reject(new Error('Unsupported file type.'));
            const image = new Image(); const imageUrl = URL.createObjectURL(file);
            image.onload = function(){ try {
                const canvas=document.createElement('canvas'); canvas.width=image.naturalWidth||image.width; canvas.height=image.naturalHeight||image.height; const context=canvas.getContext('2d'); context.fillStyle='#fff'; context.fillRect(0,0,canvas.width,canvas.height); context.drawImage(image,0,0);
                const jsPDF=window.jspdf&&window.jspdf.jsPDF; if(!jsPDF) throw new Error('PDF converter unavailable.'); const orientation=canvas.width>canvas.height?'landscape':'portrait'; const pdf=new jsPDF({orientation:orientation,unit:'mm',format:'a4'}); const pw=pdf.internal.pageSize.getWidth(), ph=pdf.internal.pageSize.getHeight(), margin=8, aw=pw-margin*2, ah=ph-margin*2, ratio=canvas.width/canvas.height; let rw=aw,rh=rw/ratio; if(rh>ah){rh=ah;rw=rh*ratio;} pdf.addImage(canvas.toDataURL('image/jpeg',.92),'JPEG',(pw-rw)/2,(ph-rh)/2,rw,rh); resolve(pdf.output('datauristring'));
            } catch(e){reject(e);} finally{URL.revokeObjectURL(imageUrl);} }; image.onerror=function(){URL.revokeObjectURL(imageUrl);reject(new Error('Could not read the image.'));}; image.src=imageUrl;
        });
    }

    if (labFileInput) {
        labFileInput.addEventListener('change', function () {
            const files = Array.from(labFileInput.files || []); labFileInput.value='';
            files.forEach(function(file){
                const item={name:file.name,outputName:getLaboratoryOutputName(),status:'processing',dataUrl:'',errorMessage:''}; pendingLabFiles.push(item); renderLabPending();
                convertQueueLabFile(file).then(function(dataUrl){item.status='ready';item.dataUrl=dataUrl;renderLabPending();}).catch(function(error){item.status='error';item.errorMessage=error.message;renderLabPending();});
            });
        });
    }

    if (queueLabPending) {
        queueLabPending.addEventListener('click', function(event){
            const btn=event.target.closest('[data-remove-pending-lab]'); if(!btn)return; const index=Number(btn.dataset.removePendingLab); pendingLabFiles.splice(index,1); renderLabPending();
        });
    }
    if (queueLabList) {
        queueLabList.addEventListener('click', function(event){
            const btn=event.target.closest('[data-remove-attached-lab]'); if(!btn)return; pendingCurrentLabRemovalIndex=Number(btn.dataset.removeAttachedLab); openModal(removeCurrentLabOverlay);
        });
    }
    if(cancelRemoveCurrentLabBtn) cancelRemoveCurrentLabBtn.addEventListener('click',function(){pendingCurrentLabRemovalIndex=-1;closeModal(removeCurrentLabOverlay);});
    if(confirmRemoveCurrentLabBtn) confirmRemoveCurrentLabBtn.addEventListener('click',function(){if(pendingCurrentLabRemovalIndex>=0) attachedLabs.splice(pendingCurrentLabRemovalIndex,1);pendingCurrentLabRemovalIndex=-1;closeModal(removeCurrentLabOverlay);renderLabList();showLabStatus('Laboratory result removed.','success');});

    if (queueForm) {
        queueForm.addEventListener(
            'submit',
            function (event) {
                event.preventDefault();

                if (!queuePatient) {
                    return;
                }

                if (
                    pendingLabFiles.some(function(item){ return item.status === 'processing'; })
                ) {
                    showToast(
                        'Please wait while the laboratory file is converted to PDF.'
                    );

                    return;
                }

                if (
                    false
                ) {
                    showToast(
                        'Please click "Upload" on the pending laboratory file, or Cancel it, before adding to the queue.'
                    );

                    return;
                }

                const chiefComplaintInput =
    document.getElementById(
        'chiefComplaint'
    );

const chiefComplaint =
    chiefComplaintInput
        .value
        .trim();

const chiefComplaintField =
    chiefComplaintInput.closest(
        '.field'
    );

if (!chiefComplaint) {

    if (chiefComplaintField) {
        chiefComplaintField.classList.add(
            'has-error'
        );
    }

    showToast(
        'Please enter the chief complaint.'
    );

    chiefComplaintInput.focus();

    return;
}

if (chiefComplaintField) {
    chiefComplaintField.classList.remove(
        'has-error'
    );
}

                const vitalWeightInput =
                    document.getElementById('vitalWeight');
                const vitalBPInput =
                    document.getElementById('vitalBP');
                const vitalPulseInput =
                    document.getElementById('vitalPulse');
                const vitalTempInput =
                    document.getElementById('vitalTemp');

                const vitalFields = [
                    vitalWeightInput,
                    vitalBPInput,
                    vitalPulseInput,
                    vitalTempInput
                ];

                vitalFields.forEach(function (input) {
                    if (!input) return;
                    const field = input.closest('.field');
                    if (field) {
                        field.classList.remove('has-error');
                    }
                });

                const weightValue =
                    vitalWeightInput ? vitalWeightInput.value.trim() : '';
                const bpValue =
                    vitalBPInput ? vitalBPInput.value.trim() : '';
                const pulseValue =
                    vitalPulseInput ? vitalPulseInput.value.trim() : '';
                const tempValue =
                    vitalTempInput ? vitalTempInput.value.trim() : '';

                if (!isReasonableNumericVital(weightValue, 1, 300)) {
                    const field = vitalWeightInput.closest('.field');
                    if (field) field.classList.add('has-error');

                    showToast(
                        'Weight must be a reasonable numeric value (e.g. 65 kg).'
                    );

                    vitalWeightInput.focus();
                    return;
                }

                if (!isValidBloodPressure(bpValue)) {
                    const field = vitalBPInput.closest('.field');
                    if (field) field.classList.add('has-error');

                    showToast(
                        'Blood Pressure must be in the format 120/80.'
                    );

                    vitalBPInput.focus();
                    return;
                }

                if (!isReasonableNumericVital(pulseValue, 20, 250)) {
                    const field = vitalPulseInput.closest('.field');
                    if (field) field.classList.add('has-error');

                    showToast(
                        'Pulse Rate must be a reasonable numeric value (e.g. 72 bpm).'
                    );

                    vitalPulseInput.focus();
                    return;
                }

                if (!isReasonableNumericVital(tempValue, 25, 45)) {
                    const field = vitalTempInput.closest('.field');
                    if (field) field.classList.add('has-error');

                    showToast(
                        'Temperature must be a reasonable numeric value (e.g. 36.5 °C).'
                    );

                    vitalTempInput.focus();
                    return;
                }

                const originalButtonText =
                    queueSubmitBtn
                        ? queueSubmitBtn.textContent
                        : '';

                if (queueSubmitBtn) {
                    queueSubmitBtn.disabled = true;

                    queueSubmitBtn.textContent =
                        attachedLabs.length
                            ? 'Saving Laboratories...'
                            : 'Adding to Queue...';
                }

                const readyPendingLabs = pendingLabFiles.filter(function(item){ return item.status === 'ready'; });
                attachedLabs = attachedLabs.concat(readyPendingLabs.map(function(item){ return {outputName:item.outputName,dataUrl:item.dataUrl}; }));
                pendingLabFiles = pendingLabFiles.filter(function(item){ return item.status === 'error'; });
                renderLabList(); renderLabPending();

                const entry = {
                    patientId:
                        queuePatient.id,

                    patientName:
                        queuePatient.name,

                    patientPhoto:
                        queuePatient.photo || '',

                    chiefComplaint:
                        chiefComplaint,

                    vitals: {
                        weight: weightValue,
                        bloodPressure: bpValue,
                        pulseRate: pulseValue,
                        temperature: tempValue
                    },

                    labResultPdfs:
                        attachedLabs.map(function(item){ return item.dataUrl; })
                };

                fetch('/api/queue', {
                    method: 'POST',

                    headers: {
                        'Content-Type':
                            'application/json'
                    },

                    body: JSON.stringify(entry)
                })
                    .then(function (response) {
                        return response
                            .json()
                            .then(function (data) {
                                return {
                                    ok: response.ok,
                                    data: data
                                };
                            });
                    })
                    .then(function (responseResult) {
                        if (!responseResult.ok) {
                            throw new Error(
                                responseResult.data.error ||
                                'Could not add the patient to the queue.'
                            );
                        }

                        const result =
                            responseResult.data;

                        const updatedPatient =
                            result.patient ||
                            currentEditPatient;

                        currentEditPatient =
                            updatedPatient;

                        closeModal(queueOverlay);

                        refreshPatientsAfterLocalChange(
                            updatedPatient && updatedPatient.id,
                            result.patient
                        );
                        
                        currentEditPatient = null;
                        queuePatient = null;

                        if (
                            result.laboratoryResult
                        ) {
                            showToast(
                                'Patient added to queue and laboratory results saved.'
                            );
                        } else {
                            showToast(
                                'Patient added to queue.'
                            );
                        }

                        queueForm.reset();

                        attachedLabs = [];
                        pendingLabFiles = [];

                        renderLabList();
                        renderLabPending();
                        hideLabStatusMessage();
                    })
                    .catch(function (error) {
                        console.error(
                            'Failed to add to queue:',
                            error
                        );

                        showToast(
                            error.message ||
                            'Could not add the patient to the queue.'
                        );
                    })
                    .finally(function () {
                        if (queueSubmitBtn) {
                            queueSubmitBtn.disabled =
                                false;

                            queueSubmitBtn.textContent =
                                originalButtonText ||
                                'Add to Queue';
                        }
                    });
            }
        );
    }

    /* ==========================================
   EDIT PROFILE CONFIRMATION
========================================== */

function openEditConfirmation(
    updatedPatient
) {
    pendingUpdatedPatient =
        updatedPatient;

    /*
       Close the Edit Profile panel first,
       then show the confirmation panel.
    */
    closeModal(editOverlay);

    setTimeout(function () {
        openModal(editConfirmOverlay);
    }, ANIMATION_MS);
}

function cancelProfileUpdate() {

    pendingUpdatedPatient = null;

    closeModal(editConfirmOverlay);

    showToast(
        'Profile update cancelled.'
    );

    /*
       Return to the patient's profile after
       the confirmation panel closes.
    */
    setTimeout(function () {

        if (currentEditPatient) {
            openViewModal(
                currentEditPatient
            );
        }

    }, ANIMATION_MS);
}

function confirmProfileUpdate() {

    if (!pendingUpdatedPatient) {
        return;
    }

    const updatedPatient =
        pendingUpdatedPatient;

    confirmEditSaveBtn.disabled = true;
    confirmEditSaveBtn.textContent =
        'Saving...';

    fetch(
        '/api/patients/' +
        encodeURIComponent(
            updatedPatient.id
        ),
        {
            method:'PUT',

            headers:{
                'Content-Type':
                    'application/json'
            },

            body:JSON.stringify(
                updatedPatient
            )
        }
    )
        .then(function (response) {

            if (!response.ok) {
                throw new Error(
                    'The patient profile could not be updated.'
                );
            }

            return response.json();
        })
        .then(function (result) {

            if (
                !result ||
                !result.success
            ) {
                throw new Error(
                    'The patient profile could not be updated.'
                );
            }

            /*
               Prefer the patient returned by Python.
               Fall back to the submitted object if the
               response does not include one.
            */
            currentEditPatient =
                result.patient ||
                updatedPatient;

            pendingUpdatedPatient = null;

            closeModal(
                editConfirmOverlay
            );

            refreshPatientsAfterLocalChange(
                currentEditPatient && currentEditPatient.id,
                result.patient
            );

            showToast(
                'Patient profile updated successfully.'
            );

            setTimeout(function () {

                openViewModal(
                    currentEditPatient
                );

            }, ANIMATION_MS);
        })
        .catch(function (error) {

            console.error(
                'Failed to update patient:',
                error
            );

            showToast(
                error.message ||
                'The patient profile could not be updated.'
            );
        })
        .finally(function () {

            confirmEditSaveBtn.disabled =
                false;

            confirmEditSaveBtn.textContent =
                'Yes, Save Changes';
        });
}

if (cancelEditConfirmBtn) {

    cancelEditConfirmBtn.addEventListener(
        'click',
        function () {
            cancelProfileUpdate();
        }
    );
}

if (confirmEditSaveBtn) {

    confirmEditSaveBtn.addEventListener(
        'click',
        function () {
            confirmProfileUpdate();
        }
    );
}

/*
   Clicking outside the confirmation panel
   is treated as cancelling the operation.
*/
if (editConfirmOverlay) {

    editConfirmOverlay.addEventListener(
        'click',
        function (event) {

            if (
                event.target ===
                editConfirmOverlay
            ) {
                cancelProfileUpdate();
            }
        }
    );
}

    function closeEditAndReturnToProfile() {
        closeModal(editOverlay);

        setTimeout(function () {
            if (currentEditPatient) {
                openViewModal(currentEditPatient);
            }
        }, ANIMATION_MS);
    }

    if (closeEditBtn) {
    closeEditBtn.addEventListener(
        'click',
        function () {

            closeEditAndReturnToProfile();

            showToast(
                'Profile editing cancelled.'
            );
        }
    );
}

editOverlay.addEventListener(
    'click',
    function (event) {

        if (
            event.target ===
            editOverlay
        ) {
            closeEditAndReturnToProfile();

            showToast(
                'Profile editing cancelled.'
            );
        }
    }
);

    if (editCameraBtn) {
        editCameraBtn.addEventListener('click', function () {
            navigator.mediaDevices.getUserMedia({ video: true })
                .then(function (stream) {
                    cameraStream = stream;
                    avatarVideo.srcObject = stream;
                    activeAvatarTarget = 'edit';
                    openModal(cameraOverlay);
                })
                .catch(function (err) {
                    console.error('Camera access failed:', err);
                    alert('Could not access the camera. Please check permissions or use Upload instead.');
                });
        });
    }

    if (editUploadBtn) {
        editUploadBtn.addEventListener('click', function () {
            editFileInput.click();
        });
    }

    if (editFileInput) {
        editFileInput.addEventListener('change', function () {
            const file = editFileInput.files[0];
            if (!file) return;

            const img = new Image();
            img.onload = function () {
                resizeImageToDataUrl(img, function (dataUrl) {
                    editPhotoDataUrl = dataUrl;
                    editAvatarPreview.src = dataUrl;
                    editAvatarPreview.hidden = false;
                    editAvatarPlaceholder.hidden = true;
                    editAvatarRemoveBtn.hidden = false;
                });
            };
            img.src = URL.createObjectURL(file);
        });
    }

    if (editAvatarRemoveBtn) {
        editAvatarRemoveBtn.addEventListener('click', function () {
            editPhotoDataUrl = '';
            editAvatarPreview.hidden = true;
            editAvatarPreview.src = '';
            editAvatarPlaceholder.hidden = false;
            editAvatarRemoveBtn.hidden = true;
        });
    }

    if (editForm) {
        editForm.addEventListener('submit', function (e) {
            e.preventDefault();

            const updatedPatient = {
    id:editPatientId.value,

    name:
        document
            .getElementById('editFullName')
            .value
            .trim(),

    birthday:
        document
            .getElementById('editBirthday')
            .value,

    sex:
        document
            .getElementById('editSex')
            .value,

    contact:
        document
            .getElementById('editContact')
            .value
            .trim(),

    address:
        document
            .getElementById('editAddress')
            .value
            .trim(),

    allergies:
        document
            .getElementById('editAllergies')
            .value
            .trim(),

    existingConditions:
        document
            .getElementById('editExistingConditions')
            .value
            .trim(),

    familyHistory:
        document
            .getElementById('editFamilyHistory')
            .value
            .trim(),

    pastMedicalHistory:
        document
            .getElementById('editPastMedicalHistory')
            .value
            .trim(),

    socialHistory:{
        smoker:
            document
                .getElementById('editIsSmoker')
                .checked,

        alcoholicBeverageDrinker:
            document
                .getElementById('editDrinksAlcohol')
                .checked
    },

    photo:editPhotoDataUrl || ''
};

            const requiredEditFields = [
    {
        input:document.getElementById('editFullName'),
        value:updatedPatient.name
    },
    {
        input:document.getElementById('editBirthday'),
        value:updatedPatient.birthday
    },
    {
        input:document.getElementById('editSex'),
        value:updatedPatient.sex
    },
    {
        input:document.getElementById('editContact'),
        value:updatedPatient.contact
    },
    {
        input:document.getElementById('editAddress'),
        value:updatedPatient.address
    }
];

let firstMissingEditInput = null;

requiredEditFields.forEach(function (field) {

    const container =
        field.input.closest('.field');

    const isMissing =
        !String(field.value || '').trim();

    if (container) {
        container.classList.toggle(
            'has-error',
            isMissing
        );
    }

    if (
        isMissing &&
        !firstMissingEditInput
    ) {
        firstMissingEditInput =
            field.input;
    }
});

if (firstMissingEditInput) {

    showToast(
        'Please fill out all required patient information fields.'
    );

    firstMissingEditInput.focus();

    return;
}

const normalizedEditedName =
    updatedPatient.name
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

const duplicateEditedPatient =
    allPatientsCache.some(
        function (existingPatient) {

            if (
                existingPatient.id ===
                updatedPatient.id
            ) {
                return false;
            }

            const existingName =
                String(
                    existingPatient.name || ''
                )
                    .replace(/\s+/g, ' ')
                    .trim()
                    .toLowerCase();

            return (
                existingName ===
                normalizedEditedName
            );
        }
    );

if (duplicateEditedPatient) {

    const editNameField =
        document
            .getElementById(
                'editFullName'
            )
            .closest('.field');

    if (editNameField) {
        editNameField.classList.add(
            'has-error'
        );
    }

    showToast(
        'Another patient already uses this full name.'
    );

    document
        .getElementById(
            'editFullName'
        )
        .focus();

    return;
}

            openEditConfirmation(
                updatedPatient
            );
        });
    }

    function closeCameraModal() {
        stopCamera();
        closeModal(cameraOverlay);
    }

    if (cameraBtn) {
        cameraBtn.addEventListener('click', function () {
            activeAvatarTarget = 'register';
            openCameraModal();
        });
    }

    if (captureBtn) {
        captureBtn.addEventListener('click', function () {
            resizeImageToDataUrl(avatarVideo, function (dataUrl) {
                if (activeAvatarTarget === 'edit') {
                    editPhotoDataUrl = dataUrl;
                    editAvatarPreview.src = dataUrl;
                    editAvatarPreview.hidden = false;
                    editAvatarPlaceholder.hidden = true;
                    editAvatarRemoveBtn.hidden = false;
                } else {
                    showPhotoPreview(dataUrl);
                }
                closeCameraModal();
            });
        });
    }

    if (cancelCameraBtn) {
        cancelCameraBtn.addEventListener('click', closeCameraModal);
    }

    // Close camera modal on background click too, same as other modals
    cameraOverlay.addEventListener('click', function (e) {
        if (e.target === cameraOverlay) closeCameraModal();
    });

    if (uploadBtn) {
        uploadBtn.addEventListener('click', function () {
            fileInput.click();
        });
    }

    if (fileInput) {
        fileInput.addEventListener('change', function () {
            const file = fileInput.files[0];
            if (!file) return;

            const img = new Image();
            img.onload = function () {
                resizeImageToDataUrl(img, function (dataUrl) {
                    showPhotoPreview(dataUrl);
                });
            };
            img.src = URL.createObjectURL(file);
        });
    }

    if (avatarRemoveBtn) {
        avatarRemoveBtn.addEventListener('click', function () {
            resetAvatarUI();
            fileInput.value = ''; // allow re-selecting the same file if needed
        });
    }

});

/* ==========================================
   V22 LAB READING — SEAMLESS PROFILE FETCHING
========================================== */
document.addEventListener('DOMContentLoaded', function () {
    const host = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
    const openBtn = document.getElementById('openLabReadingUploadBtn');
    if (openBtn) {
        openBtn.hidden = true;
        openBtn.classList.add('host-only-lab-reading');
        openBtn.style.setProperty('display', 'none', 'important');
    }
    const overlay = document.getElementById('labReadingUploadOverlay');
    const closeBtn = document.getElementById('closeLabReadingUploadBtn');
    const cancelBtn = document.getElementById('cancelLabReadingUploadBtn');
    const submitBtn = document.getElementById('submitLabReadingUploadBtn');
    const input = document.getElementById('labReadingFileInput');
    const addBtn = document.getElementById('labReadingAddBtn');
    const pendingList = document.getElementById('labReadingPendingList');
    const emptyMessage = document.getElementById('labReadingEmptyMessage');
    const profileList = document.getElementById('profileLabReadingList');
    const info = document.getElementById('labReadingPatientInfo');
    const message = document.getElementById('labReadingUploadMessage');

    const deleteReadingConfirmOverlay = document.getElementById('deleteLabReadingConfirmOverlay');
    const deleteReadingConfirmName = document.getElementById('deleteLabReadingConfirmName');
    const cancelDeleteReadingBtn = document.getElementById('cancelDeleteLabReadingBtn');
    const confirmDeleteReadingBtn = document.getElementById('confirmDeleteLabReadingBtn');

    const MAX_LAB_READING_BYTES = 15 * 1024 * 1024;

    let files = [];
    let lastPatientId = '';
    let lastReadingSnapshot = '';
    let requestRunning = false;
    let renderedReadingIds = new Set();
    let readingListInitialized = false;
    let latestRows = [];
    let blocked = false;
    let pendingDeleteReading = null;
    let pendingDeleteReadingItem = null;

    /* Serializes every file-picker change event. Without this queue, two
       overlapping change events can both finish hashing before either one
       is added to `files`, allowing the same source file to be prepared
       twice. */
    let labReadingSelectionQueue = Promise.resolve();

    function labReadingToast(text) {
        const toast = document.getElementById('toast');
        if (!toast) return;

        toast.textContent = text;
        toast.classList.add('is-visible');

        clearTimeout(labReadingToast._timer);
        labReadingToast._timer = setTimeout(function () {
            toast.classList.remove('is-visible');
        }, 2500);
    }

    if (openBtn) {
        if (host) {
            openBtn.hidden = false;
            openBtn.classList.remove('host-only-lab-reading');
            openBtn.style.removeProperty('display');
            openBtn.setAttribute('aria-hidden', 'false');
        } else {
            openBtn.hidden = true;
            openBtn.classList.add('host-only-lab-reading');
            openBtn.style.setProperty('display', 'none', 'important');
            openBtn.setAttribute('aria-hidden', 'true');
        }
    }

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function localDateKey(date) {
        return date.getFullYear() + '-' +
            String(date.getMonth() + 1).padStart(2, '0') + '-' +
            String(date.getDate()).padStart(2, '0');
    }

    function currentPatient() {
        const idNode = document.getElementById('viewId');
        const nameNode = document.getElementById('viewName');
        const id = idNode ? idNode.textContent.trim() : '';
        const name = nameNode ? nameNode.textContent.trim() : '';
        return id ? { id: id, name: name } : null;
    }

    /* Same conversion logic used by the Add to Queue and Schedule
       panels: PDFs pass through as-is, images are drawn onto an
       A4 canvas and exported through jsPDF. Any other file type
       is rejected, matching those panels. */
    function convertLabReadingFile(file) {
        return new Promise(function (resolve, reject) {
            if (file.size > MAX_LAB_READING_BYTES) return reject(new Error('File exceeds the 15 MB limit.'));

            if (file.type === 'application/pdf') {
                const reader = new FileReader();
                reader.onload = function () { resolve(reader.result); };
                reader.onerror = function () { reject(new Error('Could not read the PDF.')); };
                reader.readAsDataURL(file);
                return;
            }

            if (!file.type.startsWith('image/')) return reject(new Error('Please select an image or PDF file.'));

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

                    const jsPDF = window.jspdf && window.jspdf.jsPDF;
                    if (!jsPDF) throw new Error('PDF converter unavailable.');

                    const orientation = canvas.width > canvas.height ? 'landscape' : 'portrait';
                    const pdf = new jsPDF({ orientation: orientation, unit: 'mm', format: 'a4' });
                    const pageWidth = pdf.internal.pageSize.getWidth();
                    const pageHeight = pdf.internal.pageSize.getHeight();
                    const margin = 8;
                    const ratio = canvas.width / canvas.height;
                    let width = pageWidth - margin * 2;
                    let height = width / ratio;
                    if (height > pageHeight - margin * 2) {
                        height = pageHeight - margin * 2;
                        width = height * ratio;
                    }

                    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', (pageWidth - width) / 2, (pageHeight - height) / 2, width, height);
                    resolve(pdf.output('datauristring'));
                } catch (error) {
                    reject(error);
                } finally {
                    URL.revokeObjectURL(imageUrl);
                }
            };

            image.onerror = function () {
                URL.revokeObjectURL(imageUrl);
                reject(new Error('Could not read the image.'));
            };

            image.src = imageUrl;
        });
    }

    /* Creates a stable SHA-256 fingerprint from bytes. This is used instead
       of relying only on filename, size, or modified date, because duplicate
       copies of the same file can have different names or timestamps. */
    async function laboratoryReadingHash(bytes) {
        if (window.crypto && window.crypto.subtle) {
            const source = bytes instanceof ArrayBuffer
                ? bytes
                : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
            const digest = await window.crypto.subtle.digest('SHA-256', source);
            return Array.from(new Uint8Array(digest)).map(function (value) {
                return value.toString(16).padStart(2, '0');
            }).join('');
        }

        /* Fallback for older browsers. This is not cryptographic, but it is
           stable enough to stop the same file from being added twice. */
        const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
        let hash = 2166136261;
        for (let index = 0; index < view.length; index += 1) {
            hash ^= view[index];
            hash = Math.imul(hash, 16777619);
        }
        return 'fallback-' + (hash >>> 0).toString(16) + '-' + view.length;
    }

    async function laboratoryReadingFileHash(file) {
        return laboratoryReadingHash(await file.arrayBuffer());
    }

    /* Merge every prepared Laboratory Reading PDF into one PDF.
       Each selected image is already converted to a one-page PDF by
       convertLabReadingFile(), so PDFs and images can be combined in
       their selected order. Only the merged PDF is sent to the server. */
    async function mergeLabReadingFiles(preparedFiles) {
        if (!window.PDFLib || !window.PDFLib.PDFDocument) {
            throw new Error('PDF merger unavailable. Please reload the page and try again.');
        }

        const PDFDocument = window.PDFLib.PDFDocument;
        const mergedDocument = await PDFDocument.create();

        /* A second duplicate guard runs on the actual prepared PDF bytes.
           This catches repeated input events and duplicate copies even when
           their filenames, timestamps, or browser File objects differ. */
        const seenPreparedHashes = new Set();
        const seenSourceHashes = new Set();

        for (const item of preparedFiles.slice()) {
            /* Prefer the fingerprint of the original selected file. This is
               important for images because converting the same image twice
               can produce PDFs with different metadata bytes even though the
               visible page is identical. */
            if (item.contentHash) {
                if (seenSourceHashes.has(item.contentHash)) continue;
                seenSourceHashes.add(item.contentHash);
            }
            if (!item.dataUrl || typeof item.dataUrl !== 'string') {
                throw new Error('One of the laboratory files is incomplete.');
            }

            const commaIndex = item.dataUrl.indexOf(',');
            if (commaIndex === -1) {
                throw new Error('One of the laboratory files could not be prepared.');
            }

            const encoded = item.dataUrl.slice(commaIndex + 1);
            const binary = atob(encoded);
            const bytes = new Uint8Array(binary.length);
            for (let index = 0; index < binary.length; index += 1) {
                bytes[index] = binary.charCodeAt(index);
            }

            const preparedHash = await laboratoryReadingHash(bytes);
            if (seenPreparedHashes.has(preparedHash)) {
                continue;
            }
            seenPreparedHashes.add(preparedHash);

            let sourceDocument;
            try {
                sourceDocument = await PDFDocument.load(bytes, { ignoreEncryption: false });
            } catch (error) {
                throw new Error('One of the selected PDFs is protected, damaged, or unreadable.');
            }

            const pageIndexes = sourceDocument.getPageIndices();
            const copiedPages = await mergedDocument.copyPages(sourceDocument, pageIndexes);
            copiedPages.forEach(function (page) {
                mergedDocument.addPage(page);
            });
        }

        if (mergedDocument.getPageCount() === 0) {
            throw new Error('The merged laboratory PDF has no pages.');
        }

        const mergedBytes = await mergedDocument.save();
        if (mergedBytes.byteLength > MAX_LAB_READING_BYTES) {
            throw new Error('The merged laboratory PDF exceeds the 15 MB limit.');
        }

        let binaryOutput = '';
        const chunkSize = 0x8000;
        for (let offset = 0; offset < mergedBytes.length; offset += chunkSize) {
            binaryOutput += String.fromCharCode.apply(
                null,
                mergedBytes.subarray(offset, offset + chunkSize)
            );
        }

        return 'data:application/pdf;base64,' + btoa(binaryOutput);
    }

    function isBlockedToday(rows) {
        const todayKey = localDateKey(new Date());
        return rows.some(function (row) {
            if (!row.uploadedAt) return false;
            return localDateKey(new Date(row.uploadedAt)) === todayKey;
        });
    }

    function updateUploadState() {
        if (addBtn) addBtn.disabled = blocked || files.some(function (item) { return item.status === 'processing'; });
        if (emptyMessage) emptyMessage.hidden = blocked || files.length > 0;
    }

    function open() {
        const patient = currentPatient();
        if (!patient) return;
        info.textContent = patient.name + ' — ' + patient.id;
        files = [];
        message.textContent = '';
        renderPending();
        overlay.classList.add('is-open');
        overlay.setAttribute('aria-hidden', 'false');
        load(true);
    }

    /* Checks whether the patient already has a pending or reviewed
       laboratory result for today BEFORE the panel opens. If so, the
       Lab Reading button shows a toast notice instead of opening the
       panel — the same pattern used when adding a patient who is
       already in today's queue. */
    async function openLabReading() {
        const patient = currentPatient();
        if (!patient) return;
        if (openBtn) openBtn.disabled = true;

        try {
            const response = await fetch('/api/laboratory-readings', { cache: 'no-store' });
            if (!response.ok) throw new Error('Unable to load laboratory readings.');
            const data = await response.json();
            const rows = (Array.isArray(data.records) ? data.records : [])
                .filter(function (record) {
                    return record.patientId === patient.id && record.status !== 'removed';
                });

            latestRows = rows;
            blocked = isBlockedToday(rows);

            if (blocked) {
                labReadingToast(patient.name + ' already has a laboratory reading for today.');
                return;
            }

            open();
        } catch (error) {
            /* If the check itself fails, fall back to opening the panel
               so the existing in-panel load()/error handling can take over. */
            open();
        } finally {
            if (openBtn) openBtn.disabled = false;
        }
    }

    function close(showCancellationToast) {
        overlay.classList.remove('is-open');
        overlay.setAttribute('aria-hidden', 'true');

        if (showCancellationToast) {
            labReadingToast('Laboratory reading process cancelled.');
        }
    }

    function renderPending() {
        if (!pendingList) return;

        pendingList.innerHTML = files.map(function (item, index) {
            const statusText =
                item.status === 'processing' ? 'Preparing PDF...' :
                item.status === 'error' ? (item.errorMessage || 'Could not process this file.') :
                'Ready to upload';

            const statusClass =
                item.status === 'processing' ? 'is-processing' :
                item.status === 'error' ? 'is-error' :
                'is-ready';

            return '<div class="lab-reading-pending-item">' +
                '<span class="lab-reading-pending-item__name">' + escapeHtml(item.name) + '</span>' +
                '<span class="lab-reading-pending-item__status ' + statusClass + '">' + escapeHtml(statusText) + '</span>' +
                '<button type="button" class="lab-reading-pending-item__remove" data-reading-remove="' + index + '">Remove</button>' +
            '</div>';
        }).join('');

        updateUploadState();
    }

    function snapshotRows(rows) {
        return JSON.stringify(rows.map(function (row) {
            return {
                readingId: row.readingId,
                displayName: row.displayName,
                fileUrl: row.fileUrl,
                uploadedAt: row.uploadedAt,
                reviewedAt: row.reviewedAt,
                doctorFindings: row.doctorFindings,
                status: row.status
            };
        }));
    }

    function renderRows(rows, patientChanged) {
        if (patientChanged) {
            renderedReadingIds = new Set();
            readingListInitialized = false;
        }

        if (!rows.length) {
            profileList.innerHTML =
                '<div class="profile-reading-empty">' +
                    '<span class="icon icon--laboratory-reading profile-reading-empty__icon" aria-hidden="true"></span>' +
                    '<p class="profile-reading-empty__title">No laboratory reading yet</p>' +
                    '<p class="profile-reading-empty__message">Laboratory readings added for this patient will appear here.</p>' +
                '</div>';
            renderedReadingIds = new Set();
            readingListInitialized = true;
            return;
        }

        profileList.innerHTML = rows.map(function (row) {
            const findings = String(row.doctorFindings || '').trim();
            const rowId = String(row.readingId || '');
            const isNewReading = readingListInitialized && !renderedReadingIds.has(rowId);

            return '<article class="profile-reading-item' +
                (isNewReading ? ' is-new-reading' : '') + '" data-reading-id="' + escapeHtml(rowId) +
                '" data-view-reading="' + escapeHtml(rowId) + '" role="button" tabindex="0" ' +
                'aria-label="Open ' + escapeHtml(row.displayName || 'laboratory reading') +
                '" title="Open ' + escapeHtml(row.displayName || 'laboratory reading') + '">' +
                '<button type="button" class="profile-reading-item__delete" data-delete-reading="' + escapeHtml(rowId) + '" ' +
                    'aria-label="Delete ' + escapeHtml(row.displayName || 'laboratory reading') + '" title="Delete laboratory reading">' +
                    '<span class="icon icon--delete" aria-hidden="true"></span>' +
                '</button>' +
                '<div class="profile-reading-item__name">' +
                    escapeHtml(row.displayName) +
                '</div>' +
                '<div class="profile-reading-item__findings"><strong>Doctor’s Findings:</strong><br>' +
                    (findings ? escapeHtml(findings).replace(/\n/g, '<br>') : 'No findings have been entered yet.') +
                '</div>' +
            '</article>';
        }).join('');

        renderedReadingIds = new Set(rows.map(function (row) {
            return String(row.readingId || '');
        }));
        readingListInitialized = true;
    }

    async function load(forceRender) {
        const patient = currentPatient();
        if (!patient || !profileList || requestRunning) return;
        requestRunning = true;

        try {
            // Unchanged readings are answered with 304 (cached copy reused);
            // the rows are still filtered for the patient now shown.
            const data = window.AccucheckLive
                ? (await AccucheckLive.getJson('/api/laboratory-readings', { liveCache: ['readings_changed'] })).data
                : await fetch('/api/laboratory-readings', { cache: 'no-store' }).then(function (response) {
                    if (!response.ok) throw new Error('Unable to load laboratory readings.');
                    return response.json();
                });
            const rows = (Array.isArray(data.records) ? data.records : [])
                .filter(function (record) {
                    if (record.patientId !== patient.id || record.status === 'removed') {
                        return false;
                    }

                    const findings = String(record.doctorFindings || '').trim();
                    const isUnread = record.status === 'pending' && !findings;
                    if (!isUnread) return true;

                    if (!record.uploadedAt) return false;
                    return localDateKey(new Date(record.uploadedAt)) === localDateKey(new Date());
                })
                .sort(function (a, b) {
                    return Date.parse(b.uploadedAt || 0) - Date.parse(a.uploadedAt || 0);
                });

            latestRows = rows;
            blocked = isBlockedToday(rows);
            updateUploadState();

            const newSnapshot = snapshotRows(rows);
            const patientChanged = lastPatientId !== patient.id;
            if (forceRender || patientChanged || newSnapshot !== lastReadingSnapshot) {
                lastPatientId = patient.id;
                lastReadingSnapshot = newSnapshot;
                renderRows(rows, patientChanged);
            }
        } catch (error) {
            if (!lastReadingSnapshot) {
                profileList.innerHTML = '<p class="profile-reading-empty">Unable to load laboratory readings.</p>';
            }
        } finally {
            requestRunning = false;
        }
    }

    if (openBtn) openBtn.addEventListener('click', openLabReading);

    /* The close icon quietly returns to the patient profile. The explicit
       Cancel button keeps the cancellation toast. */
    if (closeBtn) closeBtn.addEventListener('click', function () {
        close(false);
    });

    if (cancelBtn) cancelBtn.addEventListener('click', function () {
        close(true);
    });

    if (addBtn) addBtn.addEventListener('click', function () {
        if (blocked) {
            const patient = currentPatient();
            labReadingToast((patient ? patient.name + ' already' : 'This patient already') + ' has a laboratory reading for today.');
            return;
        }
        if (files.some(function (item) { return item.status === 'processing'; })) return;
        input.click();
    });

    async function processLabReadingSelection(selected) {
        for (const file of selected) {
            let contentHash;
            try {
                contentHash = await laboratoryReadingFileHash(file);
            } catch (error) {
                contentHash = [file.name, file.size, file.lastModified].join('::');
            }

            const alreadyAdded = files.some(function (item) {
                return item.contentHash === contentHash;
            });

            if (alreadyAdded) {
                labReadingToast('A duplicate laboratory file was skipped.');
                continue;
            }

            /* Register the fingerprint before conversion starts. This closes
               the race window where another selection event could add the
               same file while the first copy is still being converted. */
            const item = {
                name: file.name,
                contentHash: contentHash,
                status: 'processing',
                dataUrl: '',
                errorMessage: ''
            };
            files.push(item);
            renderPending();

            try {
                item.dataUrl = await convertLabReadingFile(file);
                item.status = 'ready';
            } catch (error) {
                item.status = 'error';
                item.errorMessage = error.message || 'Could not process this file.';
            }
            renderPending();
        }
    }

    if (input) input.addEventListener('change', function () {
        if (blocked) { input.value = ''; return; }

        const selected = Array.from(input.files || []);
        input.value = '';
        if (!selected.length) return;

        /* Queue the entire selection behind any earlier selection event.
           The rejection handler keeps the queue usable after an unexpected
           processing error. */
        labReadingSelectionQueue = labReadingSelectionQueue
            .then(function () {
                return processLabReadingSelection(selected);
            })
            .catch(function (error) {
                console.error('Laboratory Reading selection failed:', error);
                if (message) message.textContent = error.message || 'Could not prepare the selected files.';
            });
    });

    if (pendingList) pendingList.addEventListener('click', function (event) {
        const button = event.target.closest('[data-reading-remove]');
        if (!button) return;
        files.splice(Number(button.dataset.readingRemove), 1);
        renderPending();
    });

    /* Opens the dedicated pastel-violet PDF viewer popup
       (labReadingPdfOverlay / labReadingPdfFrame / labReadingPdfTitle,
       with its closeico.png × button) for a Laboratory Reading file.
       This is a separate themed popup from the teal one used by
       Laboratory Results, so changing its look never affects that
       one. */
    function openReadingPdf(record) {
        if (!record || !record.fileUrl) return;

        const pdfOverlay = document.getElementById('labReadingPdfOverlay');
        const pdfFrame = document.getElementById('labReadingPdfFrame');
        const pdfTitle = document.getElementById('labReadingPdfTitle');
        const profileOverlay = document.getElementById('viewOverlay');
        if (!pdfOverlay || !pdfFrame) return;

        if (pdfTitle) pdfTitle.textContent = record.displayName || 'Laboratory Reading';

        const cacheVersion = record.reviewedAt || record.uploadedAt || Date.now().toString();
        const separator = record.fileUrl.indexOf('?') === -1 ? '?' : '&';
        pdfFrame.src = record.fileUrl + separator + 'v=' + encodeURIComponent(cacheVersion);

        const ANIMATION_MS = 250;

        if (profileOverlay) {
            profileOverlay.classList.add('is-closing');
            profileOverlay.classList.remove('is-open');
            setTimeout(function () {
                profileOverlay.classList.remove('is-closing');
            }, ANIMATION_MS);
        }

        setTimeout(function () {
            const modalBox = pdfOverlay.querySelector('.modal-box');
            if (modalBox) modalBox.scrollTop = 0;
            pdfOverlay.classList.remove('is-closing');
            pdfOverlay.classList.add('is-open');
        }, profileOverlay ? ANIMATION_MS : 0);
    }

    /* Closing the Lab Reading PDF viewer (× button or a click outside
       the popup) reopens the patient profile the same way it was left,
       mirroring the Laboratory Results viewer's close/return flow. */
    function closeReadingPdfAndReturn() {
        const pdfOverlay = document.getElementById('labReadingPdfOverlay');
        const pdfFrame = document.getElementById('labReadingPdfFrame');
        const profileOverlay = document.getElementById('viewOverlay');
        if (!pdfOverlay) return;

        const ANIMATION_MS = 250;

        pdfOverlay.classList.add('is-closing');
        pdfOverlay.classList.remove('is-open');

        setTimeout(function () {
            pdfOverlay.classList.remove('is-closing');
            if (pdfFrame) pdfFrame.src = 'about:blank';

            if (profileOverlay) {
                const modalBox = profileOverlay.querySelector('.modal-box');
                if (modalBox) modalBox.scrollTop = 0;
                profileOverlay.classList.remove('is-closing');
                profileOverlay.classList.add('is-open');
            }
        }, ANIMATION_MS);
    }

    const closeLabReadingPdfBtn = document.getElementById('closeLabReadingPdfBtn');
    if (closeLabReadingPdfBtn) {
        closeLabReadingPdfBtn.addEventListener('click', function () {
            closeReadingPdfAndReturn();
        });
    }

    const labReadingPdfOverlayEl = document.getElementById('labReadingPdfOverlay');
    if (labReadingPdfOverlayEl) labReadingPdfOverlayEl.addEventListener('click', function (event) {
        if (event.target === labReadingPdfOverlayEl) closeReadingPdfAndReturn();
    });

    /* Hovering (or focusing, on touch) a reading in the patient profile
       reveals a delete button — same pattern as the Laboratory Results
       card. Clicking it opens a confirmation popup before anything is
       removed. */
    if (profileList) profileList.addEventListener('click', function (event) {
        const button = event.target.closest('[data-delete-reading]');
        if (button) {
            event.stopPropagation();

            const readingId = button.dataset.deleteReading;
            const record = latestRows.find(function (row) {
                return String(row.readingId || '') === readingId;
            });
            if (!record) return;

            const item = profileList.querySelector('[data-reading-id="' + CSS.escape(readingId) + '"]');

            pendingDeleteReading = record;
            pendingDeleteReadingItem = item;

            if (deleteReadingConfirmName) {
                deleteReadingConfirmName.textContent = record.displayName || 'Laboratory Reading';
            }

            if (deleteReadingConfirmOverlay) {
                deleteReadingConfirmOverlay.classList.add('is-open');
                deleteReadingConfirmOverlay.setAttribute('aria-hidden', 'false');
            }
            return;
        }

        const readingCard = event.target.closest('[data-view-reading]');
        if (!readingCard) return;

        const record = latestRows.find(function (row) {
            return String(row.readingId || '') === readingCard.dataset.viewReading;
        });
        if (record) openReadingPdf(record);
    });

    if (profileList) profileList.addEventListener('keydown', function (event) {
        if (event.target.closest('[data-delete-reading]')) return;
        if (event.key !== 'Enter' && event.key !== ' ') return;

        const readingCard = event.target.closest('[data-view-reading]');
        if (!readingCard) return;

        event.preventDefault();
        const record = latestRows.find(function (row) {
            return String(row.readingId || '') === readingCard.dataset.viewReading;
        });
        if (record) openReadingPdf(record);
    });

    /* Delete confirmation state is prepared by the card click handler above. */

    function closeDeleteReadingConfirm() {
        pendingDeleteReading = null;
        pendingDeleteReadingItem = null;

        if (deleteReadingConfirmOverlay) {
            deleteReadingConfirmOverlay.classList.remove('is-open');
            deleteReadingConfirmOverlay.setAttribute('aria-hidden', 'true');
        }
    }

    if (cancelDeleteReadingBtn) cancelDeleteReadingBtn.addEventListener('click', closeDeleteReadingConfirm);

    if (deleteReadingConfirmOverlay) deleteReadingConfirmOverlay.addEventListener('click', function (event) {
        if (event.target === deleteReadingConfirmOverlay) closeDeleteReadingConfirm();
    });

    if (confirmDeleteReadingBtn) confirmDeleteReadingBtn.addEventListener('click', async function () {
        if (!pendingDeleteReading) return;

        const record = pendingDeleteReading;
        const item = pendingDeleteReadingItem;

        confirmDeleteReadingBtn.disabled = true;
        confirmDeleteReadingBtn.textContent = 'Deleting...';

        if (item) item.classList.add('is-removing');

        try {
            const response = await fetch('/api/laboratory-readings/' + encodeURIComponent(record.readingId), {
                method: 'DELETE'
            });

            if (!response.ok) {
                const data = await response.json().catch(function () { return {}; });
                throw new Error(data.error || 'The laboratory reading could not be deleted.');
            }

            closeDeleteReadingConfirm();

            setTimeout(function () {
                if (item && item.isConnected) item.remove();

                latestRows = latestRows.filter(function (row) {
                    return row.readingId !== record.readingId;
                });
                renderedReadingIds.delete(String(record.readingId || ''));

                // Deleting today's reading may have been the thing blocking
                // a new upload — recheck so the Lab Reading button and this
                // panel immediately reflect that, and so the change also
                // propagates to the Lab For Reading listing.
                blocked = isBlockedToday(latestRows);
                updateUploadState();
                lastReadingSnapshot = snapshotRows(latestRows);

                if (!latestRows.length) {
                    renderRows(latestRows, true);
                }
            }, 300);

            labReadingToast('Laboratory reading deleted.');
        } catch (error) {
            if (item) item.classList.remove('is-removing');
            labReadingToast(error.message || 'The laboratory reading could not be deleted.');
        } finally {
            confirmDeleteReadingBtn.disabled = false;
            confirmDeleteReadingBtn.textContent = 'Yes, Delete Reading';
        }
    });

    if (submitBtn) submitBtn.addEventListener('click', async function () {
        const patient = currentPatient();
        if (!patient) return;

        if (blocked) {
            labReadingToast(patient.name + ' already has a laboratory reading for today.');
            close();
            return;
        }

        if (!files.length) return;

        if (files.some(function (item) { return item.status === 'processing'; })) {
            message.textContent = 'Please wait while the laboratory files are prepared.';
            return;
        }

        if (files.some(function (item) { return item.status === 'error'; })) {
            message.textContent = 'Remove invalid laboratory files before uploading.';
            return;
        }

        submitBtn.disabled = true;
        message.textContent = '';

        try {
            /* Finish any file-selection event that is still hashing or
               converting before taking the upload snapshot. */
            await labReadingSelectionQueue;

            const uniqueFiles = [];
            const seenSourceHashes = new Set();
            files.forEach(function (item) {
                const key = item.contentHash || [item.name, item.dataUrl.length].join('::');
                if (seenSourceHashes.has(key)) return;
                seenSourceHashes.add(key);
                uniqueFiles.push(item);
            });

            if (!uniqueFiles.length) throw new Error('Please select at least one laboratory file.');
            if (uniqueFiles.some(function (item) { return item.status === 'processing'; })) {
                throw new Error('Please wait while the laboratory files are prepared.');
            }
            if (uniqueFiles.some(function (item) { return item.status === 'error'; })) {
                throw new Error('Remove invalid laboratory files before uploading.');
            }

            message.textContent = uniqueFiles.length > 1
                ? 'Merging laboratory files into one PDF...'
                : 'Preparing laboratory PDF...';

            const mergedDataUrl = await mergeLabReadingFiles(uniqueFiles);
            const sourceNames = uniqueFiles.map(function (item) { return item.name; }).join(', ');
            const mergedFile = {
                originalFilename: sourceNames,
                dataUrl: mergedDataUrl
            };

            const response = await fetch('/api/laboratory-readings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ patientId: patient.id, files: [mergedFile] })
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Upload failed');

            close();
            lastReadingSnapshot = '';
            await load(true);
        } catch (error) {
            message.textContent = error.message;
        } finally {
            submitBtn.disabled = false;
        }
    });

    document.addEventListener('click', function (event) {
        if (event.target.closest('[data-patient-id], .patient-card')) {
            window.setTimeout(function () {
                lastReadingSnapshot = '';
                load(true);
            }, 100);
        }
    });

    // Real-time LAN updates through live events (no 2-second polling);
    // the DOM is still rebuilt only when the data changes.
    function refreshVisibleReadings() {
        if (profileList && !profileList.hidden) load(false);
    }

    if (window.AccucheckLive) {
        AccucheckLive.on('readings_changed', refreshVisibleReadings, { debounce: 100 });
        AccucheckLive.onSync(refreshVisibleReadings);
    } else {
        window.setInterval(refreshVisibleReadings, 30000);
    }

    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') load(false);
    });

    /*
       Patients that may match a requested ID: first just that one record
       (GET /api/patients/<id>); only if it is not found that way (another
       spelling or field) fall back to the complete list. Returns an array.
    */
    async function fetchRequestedPatientCandidates(requestedId) {
        const trimmedId = String(requestedId || '').trim();

        if (/^[A-Za-z0-9\-]+$/.test(trimmedId)) {
            const single = await fetch('/api/patients/' + encodeURIComponent(trimmedId), {
                cache: 'no-store'
            });
            if (single.ok) {
                return [await single.json()];
            }
            if (single.status !== 404) {
                throw new Error('The selected patient profile could not be loaded.');
            }
        }

        const response = await fetch('/api/patients', { cache: 'no-store' });
        if (!response.ok) {
            throw new Error('The selected patient profile could not be loaded.');
        }
        return response.json();
    }

    /* ==========================================
       DIRECT PATIENT PROFILE ROUTE
       Opens the exact patient after consultation.
    ========================================== */
    (function initialiseDirectPatientProfileRoute() {
        const params = new URLSearchParams(window.location.search);
        const storedProfileId = window.sessionStorage.getItem('openPatientProfileAfterConsult');
        const requestedProfileId = params.get('viewPatient') || storedProfileId;

        if (!requestedProfileId) return;

        const requestedKey = String(requestedProfileId).trim().toLowerCase();

        async function openRequestedPatientProfile() {
            try {
                const patients = await fetchRequestedPatientCandidates(requestedProfileId);
                const patient = Array.isArray(patients)
                    ? patients.find(function (item) {
                        if (!item) return false;
                        return [item.id, item.patientId, item.patientCode]
                            .filter(function (value) {
                                return value !== undefined && value !== null;
                            })
                            .some(function (value) {
                                return String(value).trim().toLowerCase() === requestedKey;
                            });
                    })
                    : null;

                if (!patient || !patient.name) {
                    throw new Error('The selected patient profile could not be found.');
                }

                /* Remove the consultation state before opening the normal
                   Patient Information panel. */
                document.body.classList.remove('consultation-is-open');

                const consultationOverlay = document.getElementById('consultationOverlay');
                if (consultationOverlay) {
                    consultationOverlay.classList.remove('is-open');
                    consultationOverlay.setAttribute('aria-hidden', 'true');
                }

                openViewModal(patient);

                /* Re-assert the open state after the browser has painted.
                   This prevents an old closing animation from hiding it. */
                window.requestAnimationFrame(function () {
                    window.requestAnimationFrame(function () {
                        if (viewOverlay) {
                            viewOverlay.classList.remove('is-closing');
                            viewOverlay.classList.add('is-open');
                            viewOverlay.setAttribute('aria-hidden', 'false');
                        }
                    });
                });

                window.sessionStorage.removeItem('openPatientProfileAfterConsult');

                const cleanParams = new URLSearchParams(window.location.search);
                cleanParams.delete('viewPatient');
                cleanParams.delete('consult');
                cleanParams.delete('patientId');
                const cleanQuery = cleanParams.toString();
                window.history.replaceState(
                    {},
                    '',
                    'patients.html' + (cleanQuery ? '?' + cleanQuery : '')
                );
            } catch (error) {
                if (typeof showToast === 'function') {
                    showToast(error.message || 'The selected patient profile could not be opened.');
                }
            }
        }

        /* Run after the current DOMContentLoaded stack so every profile
           element and listener is ready. */
        window.setTimeout(openRequestedPatientProfile, 80);
    }());

    /* ==========================================
       CONSULTATION ROUTE FROM QUEUE / DASHBOARD
    ========================================== */
    (function initialiseConsultationRoute() {
        const params = new URLSearchParams(window.location.search);
        const requestedPatientId = params.get('patientId');
        const consultationQueueId = params.get('consult');

        if (!requestedPatientId || !consultationQueueId) return;

        const hostWorkstation = ['localhost', '127.0.0.1', '::1'].includes(
            window.location.hostname
        );

        if (hostWorkstation) {
            params.delete('consult');
            window.history.replaceState({}, '', 'patients.html?' + params.toString());
            return;
        }

        const overlay = document.getElementById('consultationOverlay');
        const finishButton = document.getElementById('finishConsultationBtn');
        const closeButton = document.getElementById('closeConsultationBtn');
        const patientName = document.getElementById('consultationPatientName');
        const message = document.getElementById('consultationMessage');
        const profileOverlay = document.getElementById('viewOverlay');
        let activePatient = null;

        function cleanConsultationUrl() {
            const cleanParams = new URLSearchParams(window.location.search);
            cleanParams.delete('consult');
            cleanParams.delete('patientId');
            const query = cleanParams.toString();
            window.history.replaceState({}, '', 'patients.html' + (query ? '?' + query : ''));
        }


        function closeConsultationPanel() {
            if (overlay) {
                overlay.classList.remove('is-open');
                overlay.setAttribute('aria-hidden', 'true');
            }
            document.body.classList.remove('consultation-is-open');
            cleanConsultationUrl();
            if (message) message.textContent = '';
            /* Intentionally do not change the queue status. The patient
               remains in consultation and can be resumed from the queue. */
        }

        if (closeButton) {
            closeButton.addEventListener('click', closeConsultationPanel);
        }

        async function findRequestedPatient() {
            const requestedKey = String(requestedPatientId).trim().toLowerCase();
            const matchesRequestedPatient = function (item) {
                if (!item) return false;
                return [item.id, item.patientId, item.patientCode]
                    .filter(function (value) { return value !== undefined && value !== null; })
                    .some(function (value) {
                        return String(value).trim().toLowerCase() === requestedKey;
                    });
            };

            /* Always load the complete patient record from the server. The
               local cache can contain a lightweight/search version and was
               the reason a blank Patient Information panel could appear. */
            const patients = await fetchRequestedPatientCandidates(requestedPatientId);
            const patient = Array.isArray(patients)
                ? patients.find(matchesRequestedPatient)
                : null;

            if (!patient || !patient.name) {
                throw new Error('The selected patient profile could not be found.');
            }
            return patient;
        }

        async function openConsultationWithProfile() {
            try {
                activePatient = await findRequestedPatient();

                /* Open the actual Patient Information panel first. It stays
                   visible beneath the consultation workspace. */
                openViewModal(activePatient);

                requestAnimationFrame(function () {
                    requestAnimationFrame(function () {
                        if (profileOverlay) profileOverlay.classList.add('is-open');
                        if (patientName) patientName.textContent = activePatient.name || 'Patient';
                        if (message) message.textContent = '';
                        if (overlay) {
                            overlay.classList.add('is-open');
                            overlay.setAttribute('aria-hidden', 'false');
                        }
                        document.body.classList.add('consultation-is-open');
                    });
                });
            } catch (error) {
                if (message) message.textContent = error.message;
                if (overlay) {
                    overlay.classList.add('is-open');
                    overlay.setAttribute('aria-hidden', 'false');
                }
            }
        }

        if (finishButton) {
            finishButton.addEventListener('click', async function () {
                if (finishButton.disabled) return;
                finishButton.disabled = true;
                if (message) message.textContent = 'Finishing consultation...';

                try {
                    const response = await fetch(
                        '/api/queue/' + encodeURIComponent(consultationQueueId),
                        {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ status: 'completed' })
                        }
                    );

                    const result = await response.json().catch(function () { return {}; });
                    if (!response.ok) {
                        throw new Error(result.error || 'Could not finish the consultation.');
                    }

                    /* Persist the exact patient ID, then reload the Patients
                       page in normal profile mode. Reloading cleanly removes the
                       consultation overlay and guarantees the real Patient
                       Information panel opens for the consulted patient. */
                    const completedPatient = activePatient || await findRequestedPatient();
                    const completedPatientId = completedPatient && (
                        completedPatient.id ||
                        completedPatient.patientId ||
                        completedPatient.patientCode
                    );

                    if (!completedPatientId) {
                        throw new Error('The consulted patient profile could not be identified.');
                    }

                    window.sessionStorage.setItem(
                        'openPatientProfileAfterConsult',
                        String(completedPatientId)
                    );

                    window.location.replace(
                        'patients.html?viewPatient=' + encodeURIComponent(completedPatientId)
                    );
                    return;
                } catch (error) {
                    if (message) message.textContent = error.message || 'Could not finish the consultation.';
                } finally {
                    finishButton.disabled = false;
                }
            });
        }

        openConsultationWithProfile();
    }());

});