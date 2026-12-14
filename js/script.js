document.addEventListener('DOMContentLoaded', function () {

    /* ==========================================
       LOGIN PAGE LOGIC (only runs if #loginForm exists)
    ========================================== */

    const loginForm = document.getElementById('loginForm');

    if (loginForm) {

        const usernameInput = document.getElementById('username');
        const passwordInput = document.getElementById('password');
        const formError = document.getElementById('formError');
        const togglePassword = document.getElementById('togglePassword');

        // Hardcoded credentials for now
        const VALID_USERNAME = 'angiesoberanomd';
        const VALID_PASSWORD = 'drass_1965';

        // If already logged in this session, skip login page entirely
        if (sessionStorage.getItem('accucheck_loggedin') === 'true') {
            window.location.replace('dashboard.html');
        }

        loginForm.addEventListener('submit', function (e) {
            e.preventDefault();

            const username = usernameInput.value.trim();
            const password = passwordInput.value.trim();

            // Block empty fields
            if (username === '' || password === '') {
                formError.textContent = 'Please fill in both fields.';
                formError.hidden = false;
                return;
            }

            // Check credentials
            // Check credentials
            // Check credentials
            const usernameWrong = username !== VALID_USERNAME;
            const passwordWrong = password !== VALID_PASSWORD;

            if (!usernameWrong && !passwordWrong) {
                formError.hidden = true;

                // Mark session as logged in
                sessionStorage.setItem('accucheck_loggedin', 'true');

                // replace() removes login page from browser history
                window.location.replace('dashboard.html');

            } else if (usernameWrong && passwordWrong) {
                formError.textContent = 'Incorrect Username and Password. Try Again';
                formError.hidden = false;

            } else if (usernameWrong) {
                formError.textContent = 'Incorrect Username. Try Again';
                formError.hidden = false;

            } else {
                formError.textContent = 'Incorrect Password. Try Again';
                formError.hidden = false;
            }
        });

        if (togglePassword) {
            togglePassword.addEventListener('click', function () {
                const isPassword = passwordInput.type === 'password';
                passwordInput.type = isPassword ? 'text' : 'password';
                togglePassword.textContent = isPassword ? 'Hide' : 'Show';
            });
        }

        /* ==========================================
       MAP INTERACTION → FADE BRAND TEXT
    ========================================== */

    const mapInteractLayer = document.getElementById('mapInteractLayer');
    const brandContent = document.querySelector('.brand-content');

    if (mapInteractLayer && brandContent) {

        let wheelIdleTimer;

        function fadeTextOut() {
            brandContent.classList.add('is-faded');
        }

        function fadeTextIn() {
            brandContent.classList.remove('is-faded');
        }

        // Start of drag (mouse)
        mapInteractLayer.addEventListener('mousedown', function () {
            fadeTextOut();
            mapInteractLayer.style.pointerEvents = 'none'; // let the drag reach the map
        });

        // Start of drag (touch)
        mapInteractLayer.addEventListener('touchstart', function () {
            fadeTextOut();
            mapInteractLayer.style.pointerEvents = 'none';
        }, { passive: true });

        // Start of zoom (scroll wheel)
        mapInteractLayer.addEventListener('wheel', function () {
            fadeTextOut();
            mapInteractLayer.style.pointerEvents = 'none';

            // Wheel has no "release" event, so treat pause-in-scrolling as release
            clearTimeout(wheelIdleTimer);
            wheelIdleTimer = setTimeout(function () {
                fadeTextIn();
                mapInteractLayer.style.pointerEvents = 'auto';
            }, 500);
        }, { passive: true });

        // Release of drag — listen on the whole document,
        // since the mouseup may happen over the iframe, not the layer
        document.addEventListener('mouseup', function () {
            fadeTextIn();
            mapInteractLayer.style.pointerEvents = 'auto';
        });

        document.addEventListener('touchend', function () {
            fadeTextIn();
            mapInteractLayer.style.pointerEvents = 'auto';
        });

    }

    }

    /* ==========================================
       DASHBOARD PAGE LOGIC (only runs if #sidebar exists)
    ========================================== */

    const sidebar = document.getElementById('sidebar');

   if (sidebar) {

        const sidebarToggle =
            document.getElementById('sidebarToggle');

        const sidebarCloseToggle =
            document.getElementById(
                'sidebarCloseToggle'
            );

        const logoutBtn =
            document.getElementById('logoutBtn');

        const topbarGreeting =
            document.getElementById(
                'topbarGreeting'
            );

        const patientsTodayCount = document.getElementById('patientsTodayCount');
        const waitingCount = document.getElementById('waitingCount');
        const completedCount = document.getElementById('completedCount');
        const noShowCount = document.getElementById('noShowCount');
        const totalPatientsCount = document.getElementById('totalPatientsCount');

        if (sidebarToggle) {
            sidebarToggle.addEventListener(
                'click',
                function () {
                    sidebar.classList.toggle('open');
                }
            );
        }

        /*
        The three-bar button inside the open
        mobile sidebar closes it again.
        */
        if (sidebarCloseToggle) {
            sidebarCloseToggle.addEventListener(
                'click',
                function () {
                    sidebar.classList.remove('open');
                }
            );
        }

        if (logoutBtn) {
            logoutBtn.addEventListener('click', function () {
                logout();
            });
        }

        // Show today's date in "Month Day, Year" format, e.g. "July 7, 2026"
        if (topbarGreeting) {
            const today = new Date();
            const options = { year: 'numeric', month: 'long', day: 'numeric' };
            const formattedDate = today.toLocaleDateString('en-US', options);

            topbarGreeting.textContent = 'Welcome to Accucheck Dashboard. Today is ' + formattedDate;
        }

        /* ==========================================
   LIVE DASHBOARD COUNTERS
   Updates every 2 seconds for LAN devices
========================================== */

if (
    patientsTodayCount &&
    waitingCount &&
    completedCount &&
    noShowCount &&
    totalPatientsCount
) {

    const counterStates = new Map();

    [
        patientsTodayCount,
        waitingCount,
        completedCount,
        noShowCount,
        totalPatientsCount
    ].forEach(function (counterElement) {
        counterStates.set(counterElement, {
            currentValue: parseInt(counterElement.textContent, 10) || 0,
            animationFrame: null
        });
    });

    /* ==========================================
       SMOOTH NUMBER COUNTING ANIMATION
    ========================================== */

    function animateCountTo(counterElement, targetCount) {

        const state = counterStates.get(counterElement);
        if (!state) return;

        targetCount = Number(targetCount) || 0;

        if (
            state.currentValue === targetCount &&
            counterElement.textContent === String(targetCount)
        ) {
            return;
        }

        if (state.animationFrame) {
            cancelAnimationFrame(state.animationFrame);
        }

        const startCount =
            parseInt(counterElement.textContent, 10) || 0;

        const difference = targetCount - startCount;
        const durationMs = 500;
        const startTime = performance.now();

        /*
           Removing and adding the class again restarts
           the bump effect every time the value changes.
        */
        counterElement.classList.remove('is-updating');

        void counterElement.offsetWidth;

        counterElement.classList.add('is-updating');

        function animationStep(currentTime) {

            const elapsedTime = currentTime - startTime;
            const progress = Math.min(elapsedTime / durationMs, 1);

            /* Ease-out cubic animation */
            const easedProgress =
                1 - Math.pow(1 - progress, 3);

            const displayedValue = Math.round(
                startCount + difference * easedProgress
            );

            counterElement.textContent = displayedValue;

            if (progress < 1) {
                state.animationFrame =
                    requestAnimationFrame(animationStep);
            } else {
                counterElement.textContent = targetCount;
                counterElement.classList.remove('is-updating');

                state.currentValue = targetCount;
                state.animationFrame = null;
            }
        }

        state.animationFrame =
            requestAnimationFrame(animationStep);
    }

    /* ==========================================
       CHECK WHETHER A DATE IS TODAY
    ========================================== */

    function isToday(dateValue) {

        if (!dateValue) return false;

        const entryDate = new Date(dateValue);

        if (Number.isNaN(entryDate.getTime())) {
            return false;
        }

        const today = new Date();

        return (
            entryDate.getFullYear() === today.getFullYear() &&
            entryDate.getMonth() === today.getMonth() &&
            entryDate.getDate() === today.getDate()
        );
    }

    /* ==========================================
       SAFE JSON FETCH
    ========================================== */

    function fetchJson(url) {

        return fetch(url, {
            method: 'GET',
            cache: 'no-store'
        })
            .then(function (response) {

                if (!response.ok) {
                    throw new Error(
                        'Request failed with status ' +
                        response.status
                    );
                }

                return response.json();
            });
    }

    /* ==========================================
       LOAD AND CALCULATE ALL COUNTERS
    ========================================== */

    /*
       Total patients comes from /api/patients/count (a few bytes) instead
       of downloading every patient record with photos. The queue counters
       need only today's entries and anyone still waiting.
       Unchanged data is answered with 304 (AccucheckLive.getJson).
    */
    function fetchCounterJson(url) {
        if (window.AccucheckLive) {
            return AccucheckLive.getJson(url);
        }
        return fetchJson(url).then(function (data) {
            return { data: data, changed: true };
        });
    }

    let countersShownOnce = false;

    function fetchDashboardCounts() {

        Promise.all([
            fetchCounterJson('/api/patients/count'),
            fetchCounterJson('/api/queue?scope=today')
        ])
            .then(function (results) {

                if (countersShownOnce && !results[0].changed && !results[1].changed) {
                    return; // nothing changed since the last update
                }
                countersShownOnce = true;

                const totalPatients =
                    results[0].data && typeof results[0].data.count === 'number'
                        ? results[0].data.count
                        : 0;

                const queueEntries = Array.isArray(results[1].data)
                    ? results[1].data
                    : [];

                /*
                   PATIENTS TODAY:
                   Counts every patient added to the queue today,
                   whether waiting, completed, or no-show.
                */
                const patientsToday = queueEntries.filter(
                    function (entry) {
                        return isToday(
                            entry.queuedAt || entry.actionAt
                        );
                    }
                ).length;

                /*
                   WAITING:
                   Counts all entries currently having
                   the waiting status. Once their status becomes
                   completed or noshow, they are deducted.
                */
                const waiting = queueEntries.filter(
                    function (entry) {
                        return entry.status === 'waiting';
                    }
                ).length;

                /*
                   COMPLETED:
                   Counts consultations completed today.
                */
                const completed = queueEntries.filter(
                    function (entry) {
                        return (
                            entry.status === 'completed' &&
                            isToday(entry.actionAt)
                        );
                    }
                ).length;

                /*
                   NO-SHOW:
                   Counts patients marked as no-show today.
                   Your queue uses the internal status "noshow".
                */
                const noShow = queueEntries.filter(
                    function (entry) {
                        return (
                            entry.status === 'noshow' &&
                            isToday(entry.actionAt)
                        );
                    }
                ).length;

                animateCountTo(
                    patientsTodayCount,
                    patientsToday
                );

                animateCountTo(
                    waitingCount,
                    waiting
                );

                animateCountTo(
                    completedCount,
                    completed
                );

                animateCountTo(
                    noShowCount,
                    noShow
                );

                animateCountTo(
                    totalPatientsCount,
                    totalPatients
                );
            })
            .catch(function (error) {
                console.error(
                    'Failed to update dashboard counters:',
                    error
                );
            });
    }

    /* Load immediately when the dashboard opens */
    fetchDashboardCounts();

    /*
       Changes made by another device arrive as live events
       (js/live-sync.js) instead of polling every 2 seconds.
    */
    if (window.AccucheckLive) {
        AccucheckLive.on('queue_changed', fetchDashboardCounts, { debounce: 100 });
        AccucheckLive.on('patient_changed', fetchDashboardCounts, { debounce: 300 });
        AccucheckLive.onSync(fetchDashboardCounts);
    } else {
        setInterval(fetchDashboardCounts, 30000);
    }

    /*
       Refresh immediately when returning to the tab,
       instead of waiting for the next interval.
    */
    document.addEventListener(
        'visibilitychange',
        function () {
            if (document.visibilityState === 'visible') {
                fetchDashboardCounts();
            }
        }
    );
}

    }
});

/* ==========================================
   GLOBAL LOGOUT FUNCTION
========================================== */

function logout() {
    sessionStorage.removeItem('accucheck_loggedin');
    sessionStorage.removeItem('accucheck_lastActive');
    sessionStorage.removeItem('accucheck_currentPage');

    const leave = function () { window.location.replace('index.html'); };

    // Patient data saved on this device for fast loading is removed at log out.
    if (window.AccucheckLive && AccucheckLive.store) {
        let left = false;
        const leaveOnce = function () { if (!left) { left = true; leave(); } };
        AccucheckLive.store.clear().then(leaveOnce, leaveOnce);
        setTimeout(leaveOnce, 1500);
    } else {
        leave();
    }
}