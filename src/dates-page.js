/*
 * SFMC UX Tools — script of the page's own world for the dates of Automation Studio, Contact Builder,
 * Email Studio and Journey Builder. It only reads along: from the answers to the page's own requests it takes the
 * raw dates of each item with the item's id, and hands them to dates-show.js, which runs in the
 * extension's world. It sends nothing and changes nothing.
 */
(() => {
    'use strict';

    const READ_EVENT = 'sfmc-ux-tools:dates:read';
    // what fills the lists and pages, as seen live: data extensions, activities, automations,
    // journeys
    const ANSWERS = [
        /\/customobjects(?:\/|$)/i,
        /\/automation\/v1\/(?:queries|scripts|dataextracts|imports)(?:\/|$)/i,
        /\/messaging-internal\/v1\/emailsenddefinition(?:\/|$)/i,
        /\/automations\/automation\/definition(?:\/|$)/i,
        /\/interaction\/v1\/interactions\/?$/i,
    ];
    // each kind of Email Studio's Recent Items comes from a request of its own, so any answer is
    // looked at there while that view is open
    const EMAIL_STUDIO = /^\/C12\/Default\.aspx$/i;
    const OVERVIEW = /^(?:#overview.*)?$/i;
    // the fields that hold the id of an item, in small letters
    const IDS = new Set([
        'id',
        'objectid',
        'querydefinitionid',
        'ssjsactivityid',
        'dataextractdefinitionid',
        'importdefinitionid',
    ]);
    const DATES = new Set(['createdDate', 'modifiedDate', 'lastSaveDate', 'lastPausedDate']);

    /**
     * Whether an answer can hold the raw dates of what the page shows.
     *
     * @param {string} path the path of the request
     * @returns {boolean} whether it can
     */
    const isWanted = (path) =>
        EMAIL_STUDIO.test(location.pathname)
            ? OVERVIEW.test(location.hash)
            : ANSWERS.some((answer) => answer.test(path));

    /**
     * Collects the items with an id and a date from an answer, however deep they are in it.
     *
     * @param {unknown} value the answer or a part of it
     * @param {string[]} asked the id the request named, for the answer itself
     * @param {{ids: string[], dates: object}[]} items where they are collected
     * @returns {{ids: string[], dates: object}[]} the items
     */
    function collect(value, asked, items) {
        const ids = [...asked];
        const dates = {};
        const fields = Object.entries(value ?? {});
        for (const [name, held] of fields) {
            if (typeof held === 'object') {
                collect(held, [], items);
            } else if (held && IDS.has(name.toLowerCase())) {
                ids.push(String(held));
            } else if (typeof held === 'string' && DATES.has(name)) {
                dates[name] = held;
            }
        }
        if (ids.length && Object.keys(dates).length) {
            items.push({ ids, dates });
        }
        return items;
    }

    /**
     * Hands the raw dates in an answer to the extension's world. It never throws.
     *
     * @param {string} path the path of the request
     * @param {unknown} answer the answer, as text or already read
     */
    function hand(path, answer) {
        try {
            const content = typeof answer === 'string' ? JSON.parse(answer) : answer;
            const last = decodeURIComponent(path.split('/').findLast(Boolean) ?? '');
            const items = typeof content === 'object' ? collect(content, [last], []) : [];
            if (items.length) {
                // only text passes from one world to the other
                document.dispatchEvent(
                    new CustomEvent(READ_EVENT, { detail: JSON.stringify(items) }),
                );
            }
        } catch {
            // an answer that is no JSON holds no raw dates
        }
    }

    /**
     * The path of an address.
     *
     * @param {string} address the address
     * @returns {string} its path; nothing for an answer without an address
     */
    const pathOf = (address) => (address ? new URL(address, location.href).pathname : '');

    // requests that are listened to: one can be opened more than once
    const heard = new WeakSet();

    /**
     * Reads the answer to a request of the page along.
     *
     * @param {Event} event the end of the request
     */
    function onLoad({ target: request }) {
        const path = pathOf(request.responseURL);
        if (!isWanted(path)) {
            return;
        }
        const isText = request.responseType === '' || request.responseType === 'text';
        hand(path, isText ? request.responseText : request.response);
    }

    /**
     * Reads the answer to a request along that was sent with fetch. It never throws.
     *
     * @param {Response} response the answer
     */
    async function readAlong(response) {
        try {
            const path = pathOf(response.url);
            if (isWanted(path)) {
                hand(path, await response.clone().text());
            }
        } catch {
            // an answer that was given up
        }
    }

    // the page's requests pass through here unchanged on their way out
    XMLHttpRequest.prototype.open = new Proxy(XMLHttpRequest.prototype.open, {
        apply: (open, request, parameters) => {
            if (!heard.has(request)) {
                heard.add(request);
                request.addEventListener('load', onLoad);
            }
            return Reflect.apply(open, request, parameters);
        },
    });
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- reading along means standing in for the browser's own function
    globalThis.fetch = new Proxy(fetch, {
        apply: async (send, self, parameters) => {
            const response = await Reflect.apply(send, self, parameters);
            readAlong(response);
            return response;
        },
    });
})();
