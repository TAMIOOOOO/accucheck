/* ==========================================
   AUTH GUARD — runs immediately, before page renders
========================================== */

(function () {
    if (sessionStorage.getItem('accucheck_loggedin') !== 'true') {
        window.location.replace('index.html');
    }
})();

// Re-check every time the page becomes visible again
// (covers bfcache restores from back/forward navigation)
window.addEventListener('pageshow', function () {
    if (sessionStorage.getItem('accucheck_loggedin') !== 'true') {
        window.location.replace('index.html');
    }
});

document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
        if (sessionStorage.getItem('accucheck_loggedin') !== 'true') {
            window.location.replace('index.html');
        }
    }
});

/* ==========================================
   PAGE LOCK — keep back/forward on the current section
   instead of jumping to a previously visited page
========================================== */

(function () {

    const protectedPages = ['dashboard.html', 'patients.html', 'queue.html', 'schedule.html'];
    const currentFile = window.location.pathname.split('/').pop() || 'dashboard.html';

    // Only apply this lock on the actual dashboard-family pages
    if (!protectedPages.includes(currentFile)) return;

    // Detect HOW this page was reached: real click ('navigate'), refresh ('reload'),
    // or browser back/forward button ('back_forward')
    let navType = 'navigate';
    if (performance.getEntriesByType && performance.getEntriesByType('navigation').length) {
        navType = performance.getEntriesByType('navigation')[0].type;
    }

    const lockedPage = sessionStorage.getItem('accucheck_currentPage');

    if (navType === 'back_forward' && lockedPage && lockedPage !== currentFile) {
        // This page was reached via back/forward, and it's not where the user
        // was actually working — snap them back to the correct section instead
        window.location.replace(lockedPage);
    } else {
        // Legit visit (sidebar click or refresh) — lock this as the current section
        sessionStorage.setItem('accucheck_currentPage', currentFile);
    }

})();