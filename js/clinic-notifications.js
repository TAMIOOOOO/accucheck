document.addEventListener(
    'DOMContentLoaded',
    function () {

        /* ==========================================
           CREATE NOTIFICATION UI ON EVERY PAGE
        ========================================== */

        function createNotificationInterface() {

            let notification =
                document.getElementById(
                    'clinicNotification'
                );

            if (!notification) {

                notification =
                    document.createElement(
                        'div'
                    );

                notification.id =
                    'clinicNotification';

                notification.className =
                    'clinic-notification';

                notification.setAttribute(
                    'role',
                    'status'
                );

                notification.setAttribute(
                    'aria-live',
                    'assertive'
                );

                notification.setAttribute(
                    'aria-atomic',
                    'true'
                );

                notification.innerHTML =
                    '<img ' +
                        'src="images/bellico.png" ' +
                        'alt="" ' +
                        'class="clinic-notification__icon">' +

                    '<div class="clinic-notification__content">' +

                        '<strong ' +
                            'class="clinic-notification__title" ' +
                            'id="clinicNotificationTitle">' +
                            'Clinic Notification' +
                        '</strong>' +

                        '<span ' +
                            'class="clinic-notification__message" ' +
                            'id="clinicNotificationMessage">' +
                        '</span>' +

                    '</div>';

                document.body.appendChild(
                    notification
                );
            }

            let assistantAudio =
                document.getElementById(
                    'assistantBellAudio'
                );

            if (!assistantAudio) {

                assistantAudio =
                    document.createElement(
                        'audio'
                    );

                assistantAudio.id =
                    'assistantBellAudio';

                assistantAudio.src =
                    'sound/bellassistant.mp3';

                assistantAudio.preload =
                    'auto';

                document.body.appendChild(
                    assistantAudio
                );
            }

            let finishedAudio =
                document.getElementById(
                    'consultationFinishedAudio'
                );

            if (!finishedAudio) {

                finishedAudio =
                    document.createElement(
                        'audio'
                    );

                finishedAudio.id =
                    'consultationFinishedAudio';

                finishedAudio.src =
                    'sound/bellfinish.mp3';

                finishedAudio.preload =
                    'auto';

                document.body.appendChild(
                    finishedAudio
                );
            }
        }

        /*
           Create the notification panel and audio
           elements before finding them below.
        */
        createNotificationInterface();

        /* ==========================================
           ELEMENTS
        ========================================== */

        const assistantCallBtn =
            document.getElementById(
                'assistantCallBtn'
            );

        const dashboardPanelActions =
            document.querySelector(
                '.dashboard-panel-actions'
            );

        const assistantBellAudio =
            document.getElementById(
                'assistantBellAudio'
            );

        const consultationFinishedAudio =
            document.getElementById(
                'consultationFinishedAudio'
            );

        const clinicNotification =
            document.getElementById(
                'clinicNotification'
            );

        const clinicNotificationTitle =
            document.getElementById(
                'clinicNotificationTitle'
            );

        const clinicNotificationMessage =
            document.getElementById(
                'clinicNotificationMessage'
            );

        const LAST_SEQUENCE_KEY =
            'accucheck_notification_last_sequence';

        let lastSequence =
            Number(
                localStorage.getItem(
                    LAST_SEQUENCE_KEY
                )
            ) || 0;

        let recheckNotifications = false;

        let pollingInProgress =
            false;

        let pollingStarted =
            false;

        let notificationTimer =
            null;

        let audioContext =
            null;

        let assistantGainNode =
            null;

        let finishedGainNode =
            null;

        /* ==========================================
           LOCALHOST / NURSE DETECTION
        ========================================== */

        function isNurseWorkstation() {

            const hostname =
                window.location.hostname
                    .toLowerCase();

            return (
                hostname === 'localhost' ||
                hostname === '127.0.0.1' ||
                hostname === '::1'
            );
        }

        const nurseWorkstation =
            isNurseWorkstation();

        /*
           Hide Call Nurse on localhost.
           It remains visible on the doctor's device
           opened using the LAN IP address.
        */
        if (nurseWorkstation) {

            if (assistantCallBtn) {

                assistantCallBtn.hidden =
                    true;

                assistantCallBtn.style.display =
                    'none';
            }

            if (dashboardPanelActions) {

                dashboardPanelActions
                    .classList
                    .add(
                        'is-nurse-workstation'
                    );
            }
        }

        /* ==========================================
           NOTIFICATION SEQUENCE
        ========================================== */

        function saveLastSequence(
            sequence
        ) {

            lastSequence =
                Math.max(
                    lastSequence,
                    Number(sequence) || 0
                );

            localStorage.setItem(
                LAST_SEQUENCE_KEY,
                String(lastSequence)
            );
        }

        /* ==========================================
           AMPLIFIED AUDIO
        ========================================== */

        function createAudioAmplifier(
            audioElement,
            gainAmount
        ) {

            if (!audioElement) {
                return null;
            }

            if (!audioContext) {

                const AudioContextClass =
                    window.AudioContext ||
                    window.webkitAudioContext;

                if (!AudioContextClass) {
                    return null;
                }

                audioContext =
                    new AudioContextClass();
            }

            const source =
                audioContext
                    .createMediaElementSource(
                        audioElement
                    );

            const gainNode =
                audioContext.createGain();

            /*
               Gain 3 amplifies the original audio
               signal to approximately 300%.
            */
            gainNode.gain.value =
                gainAmount;

            source.connect(
                gainNode
            );

            gainNode.connect(
                audioContext.destination
            );

            return {
                source:source,
                gainNode:gainNode
            };
        }

        function initializeAmplifiedAudio() {

            if (!nurseWorkstation) {
                return;
            }

            if (
                assistantBellAudio &&
                !assistantGainNode
            ) {

                try {

                    const amplifier =
                        createAudioAmplifier(
                            assistantBellAudio,
                            3
                        );

                    if (amplifier) {

                        assistantGainNode =
                            amplifier.gainNode;
                    }

                } catch (error) {

                    console.warn(
                        'Assistant audio amplifier could not be created:',
                        error
                    );
                }
            }

            if (
                consultationFinishedAudio &&
                !finishedGainNode
            ) {

                try {

                    const amplifier =
                        createAudioAmplifier(
                            consultationFinishedAudio,
                            3
                        );

                    if (amplifier) {

                        finishedGainNode =
                            amplifier.gainNode;
                    }

                } catch (error) {

                    console.warn(
                        'Finished audio amplifier could not be created:',
                        error
                    );
                }
            }
        }

        let nurseAudioUnlocked = false;

        async function unlockNurseAudio() {

            if (!nurseWorkstation || nurseAudioUnlocked) {
                return;
            }

            initializeAmplifiedAudio();

            if (
                audioContext &&
                audioContext.state ===
                    'suspended'
            ) {

                try {

                    await audioContext.resume();

                } catch (error) {

                    console.warn(
                        'Audio could not be resumed:',
                        error
                    );
                }
            }

            const audioFiles = [
                assistantBellAudio,
                consultationFinishedAudio
            ];

            for (
                const audioElement
                of audioFiles
            ) {

                if (!audioElement) {
                    continue;
                }

                const previousMuted =
                    audioElement.muted;

                audioElement.muted =
                    true;

                audioElement.currentTime =
                    0;

                try {

                    await audioElement.play();

                    audioElement.pause();

                    audioElement.currentTime =
                        0;

                    nurseAudioUnlocked = true;

                } catch (error) {

                    console.warn(
                        'Browser blocked audio unlock:',
                        error
                    );

                } finally {

                    audioElement.muted =
                        previousMuted;
                }
            }
        }

        /*
           The nurse only needs to click or press a
           key once anywhere on any Accucheck page.
        */
        if (nurseWorkstation) {

            document.addEventListener(
                'pointerdown',
                unlockNurseAudio,
                {
                    once:true,
                    capture:true
                }
            );

            document.addEventListener(
                'keydown',
                unlockNurseAudio,
                {
                    once:true,
                    capture:true
                }
            );

            /* iOS Safari only unlocks audio on touchend / click,
               not on pointerdown. */
            ['touchend', 'click'].forEach(function (type) {
                document.addEventListener(
                    type,
                    unlockNurseAudio,
                    {
                        once:true,
                        capture:true,
                        passive:true
                    }
                );
            });
        }

        async function playAmplifiedSound(
            audioElement
        ) {

            if (
                !nurseWorkstation ||
                !audioElement
            ) {
                return;
            }

            initializeAmplifiedAudio();

            if (
                audioContext &&
                audioContext.state ===
                    'suspended'
            ) {

                try {

                    await audioContext.resume();

                } catch (error) {

                    console.warn(
                        'Audio could not be resumed:',
                        error
                    );
                }
            }

            try {

                audioElement.pause();

                audioElement.currentTime =
                    0;

                await audioElement.play();

            } catch (error) {

                console.error(
                    'Notification sound could not play:',
                    error
                );
            }
        }

        /* ==========================================
           VISUAL NOTIFICATION
        ========================================== */

        function showClinicNotification(
            title,
            message,
            type
        ) {

            if (
                !clinicNotification ||
                !clinicNotificationTitle ||
                !clinicNotificationMessage
            ) {
                return;
            }

            clinicNotification
                .classList
                .remove(
                    'is-assistance',
                    'is-completed'
                );

            clinicNotification
                .classList
                .add(
                    type === 'completed'
                        ? 'is-completed'
                        : 'is-assistance'
                );

            clinicNotificationTitle
                .textContent =
                    title;

            clinicNotificationMessage
                .textContent =
                    message || '';

            clinicNotification
                .classList
                .add(
                    'is-visible'
                );

            clearTimeout(
                notificationTimer
            );

            notificationTimer =
                setTimeout(
                    function () {

                        clinicNotification
                            .classList
                            .remove(
                                'is-visible'
                            );

                    },
                    6000
                );
        }

        function handleNotificationEvent(
            event
        ) {

            if (
                !event ||
                !event.type
            ) {
                return;
            }

            if (
                event.type ===
                'assistant_call'
            ) {

                showClinicNotification(
                    'Doctor Needs Assistance',
                    'Please proceed to the doctor’s area.',
                    'assistance'
                );

                playAmplifiedSound(
                    assistantBellAudio
                );
            }

            if (
                event.type ===
                'consultation_finished'
            ) {

                const metadata =
                    event.metadata || {};

                const patientName =
                    metadata.patientName ||
                    'the patient';

                showClinicNotification(
                    'Consultation Completed',
                    (
                        'Consultation is done for ' +
                        patientName +
                        '.'
                    ),
                    'completed'
                );

                playAmplifiedSound(
                    consultationFinishedAudio
                );
            }
        }

        /* ==========================================
           FETCH NOTIFICATIONS
        ========================================== */

        function fetchNotificationEvents(
            playEvents
        ) {

            if (!nurseWorkstation) {
                return;
            }

            if (pollingInProgress) {
                // A bell arrived during a check: check again right after it.
                if (playEvents) recheckNotifications = true;
                return;
            }

            pollingInProgress =
                true;

            fetch(
                '/api/notifications?after=' +
                encodeURIComponent(
                    lastSequence
                ),
                {
                    method:'GET',
                    cache:'no-store'
                }
            )
                .then(function (
                    response
                ) {

                    if (!response.ok) {

                        throw new Error(
                            'Notification request failed with status ' +
                            response.status
                        );
                    }

                    return response.json();
                })
                .then(function (
                    data
                ) {

                    const events =
                        Array.isArray(
                            data.events
                        )
                            ? data.events
                            : [];

                    if (playEvents) {

                        events.forEach(
                            handleNotificationEvent
                        );
                    }

                    events.forEach(
                        function (event) {

                            saveLastSequence(
                                event.sequence
                            );
                        }
                    );

                    saveLastSequence(
                        data.latestSequence
                    );
                })
                .catch(function (
                    error
                ) {

                    console.error(
                        'Failed to check clinic notifications:',
                        error
                    );
                })
                .finally(function () {

                    pollingInProgress =
                        false;

                    if (recheckNotifications) {
                        recheckNotifications = false;
                        fetchNotificationEvents(true);
                    }
                });
        }

        function startNotificationPolling() {

            if (
                !nurseWorkstation ||
                pollingStarted
            ) {
                return;
            }

            pollingStarted =
                true;

            /*
               Ignore events created before this page
               was opened, so old bells do not replay.
            */
            fetchNotificationEvents(
                false
            );

            /*
               New bells arrive as live events (js/live-sync.js), so they
               ring at once without asking the server every second. While
               live updates are down, check every 3 seconds instead.
            */
            if (window.AccucheckLive) {
                AccucheckLive.on('notification', function () {
                    fetchNotificationEvents(true);
                });
                AccucheckLive.onSync(function () {
                    fetchNotificationEvents(true);
                });
                setInterval(function () {
                    if (!AccucheckLive.isConnected()) {
                        fetchNotificationEvents(true);
                    }
                }, 3000);
            } else {
                setInterval(function () {
                    fetchNotificationEvents(true);
                }, 1000);
            }
        }

        /* ==========================================
           DOCTOR CALL NURSE BUTTON
        ========================================== */

        function sendNurseCall() {

            if (
                !assistantCallBtn ||
                nurseWorkstation
            ) {
                return;
            }

            const buttonText =
                assistantCallBtn
                    .querySelector(
                        '.assistant-call-btn__text'
                    );

            assistantCallBtn.disabled =
                true;

            assistantCallBtn
                .classList
                .remove(
                    'is-ringing'
                );

            void assistantCallBtn.offsetWidth;

            assistantCallBtn
                .classList
                .add(
                    'is-ringing'
                );

            if (buttonText) {

                buttonText.textContent =
                    'Calling...';
            }

            fetch(
                '/api/notifications',
                {
                    method:'POST',

                    headers:{
                        'Content-Type':
                            'application/json'
                    },

                    body:JSON.stringify({
                        type:'assistant_call',
                        source:'dashboard',
                        message:
                            'Doctor Needs Assistance'
                    }),

                    cache:'no-store'
                }
            )
                .then(function (
                    response
                ) {

                    return response
                        .json()
                        .catch(function () {

                            return {};
                        })
                        .then(function (
                            data
                        ) {

                            return {
                                ok:response.ok,
                                data:data
                            };
                        });
                })
                .then(function (
                    result
                ) {

                    if (!result.ok) {

                        throw new Error(
                            result.data.error ||
                            'The nurse could not be called.'
                        );
                    }

                    if (buttonText) {

                        buttonText.textContent =
                            'Nurse Called';
                    }

                    setTimeout(
                        function () {

                            if (buttonText) {

                                buttonText
                                    .textContent =
                                        'Call Nurse';
                            }

                        },
                        850
                    );
                })
                .catch(function (
                    error
                ) {

                    console.error(
                        'Failed to call nurse:',
                        error
                    );

                    if (buttonText) {

                        buttonText.textContent =
                            'Call Failed';
                    }

                    setTimeout(
                        function () {

                            if (buttonText) {

                                buttonText
                                    .textContent =
                                        'Call Nurse';
                            }

                        },
                        1400
                    );
                })
                .finally(function () {

                    assistantCallBtn.disabled =
                        false;
                });
        }

        if (
            assistantCallBtn &&
            !nurseWorkstation
        ) {

            assistantCallBtn
                .addEventListener(
                    'click',
                    sendNurseCall
                );
        }

        /* ==========================================
           START LOCALHOST MONITORING
        ========================================== */

        startNotificationPolling();

        document.addEventListener(
            'visibilitychange',
            function () {

                if (
                    nurseWorkstation &&
                    document.visibilityState ===
                        'visible'
                ) {

                    fetchNotificationEvents(
                        true
                    );
                }
            }
        );

        window.addEventListener(
            'pageshow',
            function () {

                if (nurseWorkstation) {

                    fetchNotificationEvents(
                        false
                    );
                }
            }
        );

    }
);