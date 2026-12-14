/* ==========================================
   SHARED LIVE-UPDATE CONNECTION (SharedWorker)

   Browsers allow only ~6 open connections to one server. If every Patients
   tab kept its own /api/events stream, a few open tabs would use them all
   and every other request (opening a profile, loading a page) would wait.

   This worker keeps ONE /api/events stream for all pages and tabs of this browser and
   passes each event to every tab. When the last tab leaves, the stream is
   closed.

   Messages from a tab:  hello | bye | reconnect
   Messages to a tab:    { type: 'open' }
                         { type: 'error', readyState }
                         { type: 'event', name, data, id }
========================================== */
'use strict';

const EVENT_NAMES = [
    'hello', 'ping', 'patient_changed', 'queue_changed',
    'schedules_changed', 'readings_changed', 'notification', 'resync'
];
const ports = new Set();
let source = null;
let isOpen = false;
let retryTimer = null;
let retryDelay = 5000;

function broadcast(message) {
    ports.forEach(function (port) {
        try {
            port.postMessage(message);
        } catch (error) {
            ports.delete(port);
        }
    });
}

function closeSource() {
    clearTimeout(retryTimer);
    retryTimer = null;
    if (source) {
        source.close();
        source = null;
    }
    isOpen = false;
}

function openSource() {
    if (source || ports.size === 0) return;
    clearTimeout(retryTimer);
    retryTimer = null;

    const current = new EventSource('/api/events');
    source = current;

    current.onopen = function () {
        if (source !== current) return;
        isOpen = true;
        retryDelay = 5000;
        broadcast({ type: 'open' });
    };

    current.onerror = function () {
        if (source !== current) return;
        isOpen = false;
        broadcast({ type: 'error', readyState: current.readyState });
        if (current.readyState === EventSource.CLOSED) {
            // The browser gave up: retry ourselves, slower each time.
            source = null;
            current.close();
            retryTimer = setTimeout(openSource, retryDelay);
            retryDelay = Math.min(retryDelay * 2, 60000);
        }
    };

    EVENT_NAMES.forEach(function (name) {
        current.addEventListener(name, function (event) {
            if (source !== current) return;
            // id = the event's number (change events only); the page uses
            // it to notice a missed event.
            broadcast({ type: 'event', name: name, data: event.data, id: event.lastEventId || '' });
        });
    });
}

self.onconnect = function (connectEvent) {
    const port = connectEvent.ports[0];

    port.onmessage = function (event) {
        const message = event.data || {};

        if (message.type === 'hello') {
            ports.add(port);
            if (source && isOpen) {
                // Already connected: this tab only needs to sync once.
                port.postMessage({ type: 'open' });
            } else {
                openSource();
            }
        } else if (message.type === 'bye') {
            ports.delete(port);
            if (ports.size === 0) closeSource();
        } else if (message.type === 'reconnect') {
            ports.add(port);
            closeSource();
            retryDelay = 5000;
            openSource();
        }
    };

    port.start();
};
