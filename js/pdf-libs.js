/* ==========================================
   PDF LIBRARIES — loaded after the page, not before it  (window.AccucheckPdf)

   jsPDF (~360 KB) and pdf-lib (~520 KB) were loaded from the internet by a
   blocking <script> tag on every page, so each page waited for them (and
   for the internet) before its own code could start — even though they are
   only needed when a PDF is made.

   Now:
   - Local copies in js/vendor/ (work without internet); the CDN is only a
     fallback if a local file is missing.
   - Preloaded quietly once the page is idle, so they are ready by the time
     someone prints or uploads.
   - AccucheckPdf.ensure() waits for them if a PDF is needed sooner.

   Which libraries a page preloads: data-libs on this script tag,
   e.g. <script src="js/pdf-libs.js?v=1" data-libs="jspdf,pdflib"></script>
========================================== */
(function () {
    'use strict';

    if (window.AccucheckPdf) return;

    const LIBRARIES = {
        jspdf: {
            ready: function () { return !!(window.jspdf && window.jspdf.jsPDF); },
            sources: [
                'js/vendor/jspdf-2.5.1.umd.min.js',
                'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
            ]
        },
        pdflib: {
            ready: function () { return !!(window.PDFLib && window.PDFLib.PDFDocument); },
            sources: [
                'js/vendor/pdf-lib-1.17.1.min.js',
                'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'
            ]
        }
    };

    const loading = {};   // name -> Promise

    function injectScript(src) {
        return new Promise(function (resolve, reject) {
            const script = document.createElement('script');
            script.src = src;
            script.async = true;
            script.onload = function () { resolve(); };
            script.onerror = function () {
                script.remove();
                reject(new Error('Could not load ' + src));
            };
            document.head.appendChild(script);
        });
    }

    function load(name) {
        const library = LIBRARIES[name];
        if (!library) return Promise.reject(new Error('Unknown PDF library: ' + name));
        if (library.ready()) return Promise.resolve();
        if (loading[name]) return loading[name];

        // Try each source in turn (local first, then the CDN).
        loading[name] = library.sources.reduce(function (previous, src) {
            return previous.catch(function () {
                return injectScript(src).then(function () {
                    if (!library.ready()) throw new Error(name + ' did not initialise.');
                });
            });
        }, Promise.reject(new Error('start')))
            .catch(function (error) {
                delete loading[name];   // allow a later retry
                throw error;
            });

        return loading[name];
    }

    // ensure() = jsPDF; ensure(['jspdf', 'pdflib']) = both.
    function ensure(names) {
        const list = Array.isArray(names) ? names : [names || 'jspdf'];
        return Promise.all(list.map(load));
    }

    window.AccucheckPdf = { ensure: ensure };

    // Preload after the page has loaded and gone idle.
    const current = document.currentScript;
    const preload = (current && current.getAttribute('data-libs') || '')
        .split(',')
        .map(function (name) { return name.trim(); })
        .filter(Boolean);

    if (preload.length) {
        const start = function () {
            const run = function () { ensure(preload).catch(function (error) {
                console.warn('PDF libraries will load when needed:', error.message);
            }); };
            if ('requestIdleCallback' in window) {
                window.requestIdleCallback(run, { timeout: 3000 });
            } else {
                setTimeout(run, 1000);
            }
        };
        if (document.readyState === 'complete') start();
        else window.addEventListener('load', start);
    }
}());
