/* ==========================================
   ACCUCHECK LIVE UPDATES  (window.AccucheckLive)

   Replaces the fast refresh timers on every page. The server sends a short
   event after each saved change; pages reload only what changed.

   - ONE connection per browser, shared by all pages and tabs through a
     SharedWorker (js/patient-events-worker.js). Browsers allow only ~6
     connections to one server; one per tab would block other requests.
     Without SharedWorker support (e.g. Chrome on Android) each tab opens
     its own EventSource.
   - On every (re)connect, onSync() listeners run once, so anything changed
     while disconnected is picked up.
   - If live updates cannot connect, onSync() listeners run every 30 s
     until they work again (cheap: unchanged data is answered with 304).

   API
     AccucheckLive.on(name, fn, { debounce: ms })   fn(data, raw)
         names: patient_changed, queue_changed, schedules_changed,
                readings_changed, notification, resync
     AccucheckLive.onSync(fn)                         fn()
     AccucheckLive.onStatus(fn)                       fn('live'|'reconnecting'|'offline'|'fallback')
     AccucheckLive.getJson(url, { timeoutMs, liveCache, force })
                                                      -> Promise<{ data, changed, fromCache }>
         liveCache: event names that change this data (e.g. ['queue_changed']).
         While live updates are connected and none of those events arrived
         since the last fetch, the remembered result is returned at once,
         without asking the server. Otherwise the server is asked with the
         ETag (304 when unchanged).
     AccucheckLive.forget(urlPrefix)                  drop remembered results
     AccucheckLive.store.get/set/remove/clear         small IndexedDB store
                                                      (kept between page visits)
     AccucheckLive.isConnected()
========================================== */
(function () {
    'use strict';

    if (window.AccucheckLive) return;

    // No ?v=: the server marks unversioned scripts "check every time", so an
    // edited worker is picked up without changing this line.
    const WORKER_URL = 'js/patient-events-worker.js';
    const EVENT_NAMES = [
        'hello', 'ping', 'patient_changed', 'queue_changed',
        'schedules_changed', 'readings_changed', 'notification', 'resync'
    ];
    const FALLBACK_POLL_MS = 30000;
    const STALL_MS = 10000;           // connecting this long = use the fallback
    const HIDDEN_CLOSE_MS = 60000;    // a tab hidden this long lets go
    // Without SharedWorker every tab holds its own connection (browsers allow
    // ~6 per server), so a hidden tab lets go of it almost at once.
    const HIDDEN_CLOSE_PER_TAB_MS = 5000;
    const STATUS_DELAY_MS = 3000;     // don't flash the banner on short blips
    const SILENCE_MS = 45000;         // server pings every 15 s

    const listeners = {};             // name -> [fn]
    const eventGenerations = {};      // name -> count of events seen
    let connectionGeneration = 0;     // +1 on every (re)connect
    let eventCounter = 0;             // +1 on every change event of any kind
    const syncListeners = [];
    const statusListeners = [];

    const state = {
        started: false,
        source: null,
        connected: false,
        fallbackTimer: null,
        stallTimer: null,
        reconnectTimer: null,
        reconnectDelay: 5000,
        hiddenTimer: null,
        statusTimer: null,
        watchdogTimer: null,
        lastMessageAt: 0,
        lastSequence: null,           // number of the last live event seen
        sharedWorkerFailed: false
    };

    /* ---------------- listeners ---------------- */

    function safeCall(fn, args) {
        try {
            fn.apply(null, args || []);
        } catch (error) {
            console.error('Live update handler failed:', error);
        }
    }

    function debounced(fn, ms) {
        let timer = null;
        let lastArgs = null;
        return function () {
            lastArgs = arguments;
            if (timer) return;
            timer = setTimeout(function () {
                timer = null;
                safeCall(fn, lastArgs);
            }, ms);
        };
    }

    function emit(name, raw) {
        eventGenerations[name] = (eventGenerations[name] || 0) + 1;
        eventCounter++;
        let data = null;
        try {
            data = raw ? JSON.parse(raw) : null;
        } catch (error) {
            data = null;
        }
        (listeners[name] || []).forEach(function (fn) { fn(data, raw); });
    }

    function runSync() {
        syncListeners.forEach(function (fn) { safeCall(fn); });
    }

    function setStatus(status) {
        clearTimeout(state.statusTimer);
        state.statusTimer = null;
        const announce = function () {
            statusListeners.forEach(function (fn) { safeCall(fn, [status]); });
        };
        if (status === 'live' || status === 'offline') announce();
        else state.statusTimer = setTimeout(announce, STATUS_DELAY_MS);
    }

    function noteAlive() {
        state.lastMessageAt = Date.now();
    }

    /* ---------------- shared-worker adapter (EventSource-like) ---------------- */

    function SharedEventSource() {
        const adapter = this;
        this.readyState = 0;
        this.onopen = null;
        this.onerror = null;
        this.handlers = {};
        this.closed = false;

        const worker = new SharedWorker(WORKER_URL);
        this.port = worker.port;

        worker.onerror = function () {
            state.sharedWorkerFailed = true;    // use per-tab EventSource from now on
            if (adapter.closed) return;
            adapter.readyState = 2;
            if (adapter.onerror) adapter.onerror();
        };

        this.port.onmessage = function (event) {
            if (adapter.closed) return;
            const message = event.data || {};
            if (message.type === 'open') {
                adapter.readyState = 1;
                if (adapter.onopen) adapter.onopen();
            } else if (message.type === 'error') {
                adapter.readyState = 0;          // the worker retries by itself
                if (adapter.onerror) adapter.onerror();
            } else if (message.type === 'event' && typeof message.name === 'string') {
                (adapter.handlers[message.name] || []).forEach(function (fn) {
                    fn({ data: message.data, lastEventId: message.id || '' });
                });
            }
        };
        this.port.start();
        this.port.postMessage({ type: 'hello' });
    }

    SharedEventSource.prototype.addEventListener = function (name, fn) {
        (this.handlers[name] = this.handlers[name] || []).push(fn);
    };

    SharedEventSource.prototype.close = function () {
        if (this.closed) return;
        this.closed = true;
        this.readyState = 2;
        try {
            this.port.postMessage({ type: 'bye' });
            this.port.close();
        } catch (error) { /* page is going away */ }
    };

    SharedEventSource.prototype.forceReconnect = function () {
        if (!this.closed) this.port.postMessage({ type: 'reconnect' });
    };

    function createSource() {
        if (typeof window.SharedWorker === 'function' && !state.sharedWorkerFailed) {
            try {
                return new SharedEventSource();
            } catch (error) {
                state.sharedWorkerFailed = true;
                console.warn('Shared live updates unavailable; using a per-tab connection.', error);
            }
        }
        return new EventSource('/api/events');
    }

    /* ---------------- connection management ---------------- */

    function startFallback() {
        if (state.fallbackTimer) return;
        state.fallbackTimer = setInterval(function () {
            if (document.visibilityState !== 'hidden') runSync();
        }, FALLBACK_POLL_MS);
        setStatus(navigator.onLine === false ? 'offline' : 'fallback');
        runSync();
    }

    function stopFallback() {
        clearInterval(state.fallbackTimer);
        state.fallbackTimer = null;
    }

    function armStallTimer() {
        if (state.stallTimer) return;
        state.stallTimer = setTimeout(function () {
            state.stallTimer = null;
            if (!state.connected) startFallback();
        }, STALL_MS);
    }

    function scheduleReconnect() {
        if (state.reconnectTimer) return;
        state.reconnectTimer = setTimeout(function () {
            state.reconnectTimer = null;
            connect();
        }, state.reconnectDelay);
        state.reconnectDelay = Math.min(state.reconnectDelay * 2, 60000);
    }

    function closeSource() {
        clearTimeout(state.stallTimer);
        clearTimeout(state.reconnectTimer);
        state.stallTimer = null;
        state.reconnectTimer = null;
        if (state.source) {
            state.source.close();
            state.source = null;
        }
        state.connected = false;
    }

    function forceReconnect() {
        state.reconnectDelay = 5000;
        if (state.source && typeof state.source.forceReconnect === 'function') {
            noteAlive();
            state.source.forceReconnect();
            return;
        }
        closeSource();
        connect();
    }

    function ensureWatchdog() {
        if (state.watchdogTimer) return;
        state.watchdogTimer = setInterval(function () {
            if (state.source && state.connected && Date.now() - state.lastMessageAt > SILENCE_MS) {
                console.warn('Live updates went silent; reconnecting.');
                forceReconnect();
            }
        }, 10000);
    }

    /*
       Missed-event check. The server numbers every change event (id) and
       each 15 s ping carries the latest number. A skipped number, or a ping
       newer than the last event seen, means an event was lost: remembered
       results are dropped and everything is refreshed (cheap 304s when
       nothing actually changed).
    */
    function missedEvents() {
        console.warn('A live update was missed; refreshing.');
        connectionGeneration++;
        runSync();
    }

    function parseSequence(raw) {
        try {
            const value = JSON.parse(raw || '{}').seq;
            return typeof value === 'number' ? value : null;
        } catch (error) {
            return null;
        }
    }

    function trackSequence(name, event) {
        if (name === 'hello') {
            state.lastSequence = parseSequence(event.data);
            return false;
        }
        if (name === 'resync') {
            state.lastSequence = null;    // a full refresh follows anyway
            return false;
        }
        if (name === 'ping') {
            const latest = parseSequence(event.data);
            if (latest === null) return false;
            const missed = state.lastSequence !== null && latest > state.lastSequence;
            state.lastSequence = latest;
            return missed;
        }
        const id = Number(event.lastEventId);
        if (!id) return false;
        const missed = state.lastSequence !== null && id > state.lastSequence + 1;
        if (state.lastSequence === null || id > state.lastSequence) state.lastSequence = id;
        return missed;
    }

    function connect() {
        if (typeof window.EventSource !== 'function') {
            startFallback();
            return;
        }
        if (state.source) return;   // never two streams from one page

        let source;
        try {
            source = createSource();
        } catch (error) {
            startFallback();
            scheduleReconnect();
            return;
        }
        state.source = source;
        armStallTimer();

        source.onopen = function () {
            if (state.source !== source) return;
            noteAlive();
            ensureWatchdog();
            state.connected = true;
            state.lastSequence = null;   // learned from the next event / ping
            connectionGeneration++;      // remembered results may be stale now
            state.reconnectDelay = 5000;
            clearTimeout(state.stallTimer);
            state.stallTimer = null;
            stopFallback();
            setStatus('live');
            runSync();   // catch up on anything missed
        };

        source.onerror = function () {
            if (state.source !== source) return;
            state.connected = false;
            setStatus(navigator.onLine === false ? 'offline' : 'reconnecting');
            if (source.readyState === 2) {
                source.close();
                state.source = null;
                clearTimeout(state.stallTimer);
                state.stallTimer = null;
                startFallback();
                scheduleReconnect();
            } else {
                armStallTimer();
            }
        };

        EVENT_NAMES.forEach(function (name) {
            source.addEventListener(name, function (event) {
                if (state.source !== source) return;
                noteAlive();
                const missed = trackSequence(name, event);
                if (name !== 'hello' && name !== 'ping') emit(name, event.data);
                if (missed) missedEvents();
            });
        });
    }

    function start() {
        if (state.started) return;
        state.started = true;

        document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'hidden') {
                clearTimeout(state.hiddenTimer);
                const shared = state.source instanceof SharedEventSource;
                state.hiddenTimer = setTimeout(function () {
                    state.hiddenTimer = null;
                    closeSource();
                    stopFallback();
                }, shared ? HIDDEN_CLOSE_MS : HIDDEN_CLOSE_PER_TAB_MS);
                return;
            }
            clearTimeout(state.hiddenTimer);
            state.hiddenTimer = null;
            if (!state.source) connect();   // syncs on open
        });

        window.addEventListener('online', forceReconnect);
        window.addEventListener('offline', function () { setStatus('offline'); });
        window.addEventListener('pagehide', function () {
            closeSource();
            stopFallback();
        });
        window.addEventListener('pageshow', function (event) {
            if (event.persisted && !state.source) connect();
        });

        connect();
    }

    function ensureStarted() {
        if (state.started) return;
        // Let the page register all its handlers first.
        setTimeout(start, 0);
    }

    /* ---------------- conditional JSON fetch + recent-results cache ---------------- */

    const MAX_REMEMBERED = 60;
    const etagCache = new Map();   // url -> { etag, data, generations, connection } (LRU order)
    const inFlight = {};           // url -> Promise (one request per URL at a time)

    function generationsOf(names) {
        const snapshot = {};
        (names || []).forEach(function (name) { snapshot[name] = eventGenerations[name] || 0; });
        return snapshot;
    }

    function isStillCurrent(entry, names) {
        if (!entry || !names || !names.length || !state.connected) return false;
        if (entry.connection !== connectionGeneration) return false;
        return names.every(function (name) {
            return (entry.generations[name] || 0) === (eventGenerations[name] || 0);
        });
    }

    function remember(url, entry) {
        etagCache.delete(url);
        etagCache.set(url, entry);
        while (etagCache.size > MAX_REMEMBERED) {
            etagCache.delete(etagCache.keys().next().value);
        }
    }

    function getJson(url, options) {
        options = options || {};
        const liveCache = options.liveCache || null;
        const cachedEntry = etagCache.get(url);

        if (!options.force && isStillCurrent(cachedEntry, liveCache)) {
            remember(url, cachedEntry);   // mark as recently used
            return Promise.resolve({ data: cachedEntry.data, changed: false, fromCache: true });
        }

        // Same request already running and no change since it started:
        // share it instead of sending another.
        const running = inFlight[url];
        if (running && !options.force && running.eventCounter === eventCounter &&
                running.connection === connectionGeneration) {
            return running.promise;
        }

        const request = fetchConditional(url, options, liveCache);
        const entry = { promise: request, eventCounter: eventCounter, connection: connectionGeneration };
        inFlight[url] = entry;
        return request.finally(function () {
            if (inFlight[url] === entry) delete inFlight[url];
        });
    }

    function fetchConditional(url, options, liveCache) {
        const cached = etagCache.get(url);
        // Taken BEFORE the request: an event arriving meanwhile makes the
        // stored result stale (it will be fetched again next time).
        const generations = generationsOf(liveCache);
        const connection = connectionGeneration;
        const headers = {};
        if (cached && cached.etag) headers['If-None-Match'] = cached.etag;

        const controller = options.timeoutMs && typeof AbortController === 'function'
            ? new AbortController() : null;
        const timer = controller ? setTimeout(function () { controller.abort(); }, options.timeoutMs) : null;

        return fetch(url, {
            cache: 'no-store',
            headers: headers,
            signal: controller ? controller.signal : undefined
        })
            .then(function (response) {
                if (response.status === 304 && cached) {
                    remember(url, {
                        etag: cached.etag, data: cached.data,
                        generations: generations, connection: connection
                    });
                    return { data: cached.data, changed: false, fromCache: false };
                }
                if (!response.ok) {
                    const error = new Error('Request failed with status ' + response.status);
                    error.status = response.status;
                    throw error;
                }
                const etag = response.headers.get('ETag') || '';
                return response.json().then(function (data) {
                    if (etag) {
                        remember(url, { etag: etag, data: data, generations: generations, connection: connection });
                    } else {
                        etagCache.delete(url);
                    }
                    return { data: data, changed: true, fromCache: false };
                });
            })
            .finally(function () { clearTimeout(timer); });
    }

    function forget(prefix) {
        Array.from(etagCache.keys()).forEach(function (url) {
            if (!prefix || url.indexOf(prefix) === 0) etagCache.delete(url);
        });
    }

    /* ---------------- small persistent store (IndexedDB) ----------------
       Keeps data between page visits on this device (e.g. the photo-less
       patient list, so the Patients page shows at once). Cleared at log out.
    */
    const STORE_DB = 'accucheck-cache';
    const STORE_NAME = 'entries';
    let storeOpening = null;

    function openStore() {
        if (storeOpening) return storeOpening;
        storeOpening = new Promise(function (resolve, reject) {
            if (!window.indexedDB) {
                reject(new Error('IndexedDB unavailable'));
                return;
            }
            const request = indexedDB.open(STORE_DB, 1);
            request.onupgradeneeded = function () {
                request.result.createObjectStore(STORE_NAME);
            };
            request.onsuccess = function () { resolve(request.result); };
            request.onerror = function () { reject(request.error); };
        }).catch(function (error) {
            storeOpening = null;
            throw error;
        });
        return storeOpening;
    }

    function storeRequest(mode, action) {
        return openStore().then(function (db) {
            return new Promise(function (resolve, reject) {
                const transaction = db.transaction(STORE_NAME, mode);
                const request = action(transaction.objectStore(STORE_NAME));
                transaction.oncomplete = function () { resolve(request ? request.result : undefined); };
                transaction.onerror = function () { reject(transaction.error); };
                transaction.onabort = function () { reject(transaction.error); };
            });
        });
    }

    const store = {
        get: function (key) {
            return storeRequest('readonly', function (s) { return s.get(key); })
                .catch(function () { return undefined; });
        },
        set: function (key, value) {
            return storeRequest('readwrite', function (s) { return s.put(value, key); })
                .catch(function (error) { console.warn('Could not save to the local cache:', error); });
        },
        remove: function (key) {
            return storeRequest('readwrite', function (s) { return s.delete(key); })
                .catch(function () {});
        },
        clear: function () {
            return storeRequest('readwrite', function (s) { return s.clear(); })
                .catch(function () {});
        }
    };

    /* ---------------- warm the Patients page from other pages ----------------
       <script src="js/live-sync.js" data-warm-patients> : once the page is
       idle, refresh the saved photo-less patient list (usually a tiny 304),
       so opening the Patients page shows the list immediately.
    */
    const PATIENT_LIST_KEY = 'patients-summary';
    const PATIENT_LIST_URL = '/api/patients?summary=1';

    function warmPatientList() {
        return store.get(PATIENT_LIST_KEY).then(function (saved) {
            const headers = {};
            if (saved && saved.etag && Array.isArray(saved.data)) headers['If-None-Match'] = saved.etag;
            return fetch(PATIENT_LIST_URL, { cache: 'no-store', headers: headers }).then(function (response) {
                if (response.status === 304 || !response.ok) return;
                const etag = response.headers.get('ETag') || '';
                return response.json().then(function (data) {
                    if (Array.isArray(data)) {
                        return store.set(PATIENT_LIST_KEY, { etag: etag, data: data, savedAt: Date.now() });
                    }
                });
            });
        }).catch(function (error) {
            console.warn('Could not prepare the patient list:', error);
        });
    }

    const thisScript = document.currentScript;
    if (thisScript && thisScript.hasAttribute('data-warm-patients')) {
        const startWarm = function () {
            const run = function () { warmPatientList(); };
            if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 5000 });
            else setTimeout(run, 2000);
        };
        if (document.readyState === 'complete') startWarm();
        else window.addEventListener('load', startWarm);
    }

    window.AccucheckLive = {
        on: function (name, fn, options) {
            const handler = options && options.debounce ? debounced(fn, options.debounce) : function (data, raw) {
                safeCall(fn, [data, raw]);
            };
            (listeners[name] = listeners[name] || []).push(handler);
            ensureStarted();
        },
        onSync: function (fn) {
            syncListeners.push(fn);
            ensureStarted();
        },
        onStatus: function (fn) {
            statusListeners.push(fn);
        },
        getJson: getJson,
        forget: forget,
        store: store,
        patientListKey: PATIENT_LIST_KEY,
        isConnected: function () { return state.connected; }
    };
}());
