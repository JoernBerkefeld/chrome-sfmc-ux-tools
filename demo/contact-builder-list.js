/*
 * SFMC UX Tools — demo pages of Contact Builder's list of data extensions (contact-builder-list.html)
 * and of the Marketing Cloud page around it (contact-builder.html). Both load this file first.
 *
 * - On the Marketing Cloud page it answers the request "organization/user/@me" that dates-shell.js
 *   sends, with a made-up user in W. Europe Standard Time and the culture en-GB, and opens Contact
 *   Builder in the frame.
 * - In Contact Builder it moves the address to the one of the list, answers the list's requests
 *   with made-up data extensions in the shape of the real answers, and writes their Last Modified
 *   as Contact Builder does: the raw date plus the user's distance from UTC of today (one hour in
 *   December), so that dates of the summer half of the year are an hour behind. A click on a
 *   folder reads that folder. Because a picture leaves out the browser's own mouse-over, a box in
 *   its manner shows the mouse-over of a date that the extension wrote anew.
 *
 * No request leaves the page; every name, key and id below is invented for the pictures.
 */
(() => {
    'use strict';

    /**
     * Stands in for the browser's fetch: the requests of the demo are answered in the page, the
     * others go on. The answer carries its address, as a real one does.
     *
     * @param {(address: string) => object|undefined} answerTo what to answer to an address; nothing to pass it on
     */
    function answerRequests(answerTo) {
        const send = fetch;
        // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the scripts of the extension and of the page ask through it
        globalThis.fetch = async (resource, options) => {
            const address = new URL(
                resource instanceof Request ? resource.url : resource,
                location.href,
            );
            const answer = answerTo(address.pathname);
            if (answer === undefined) {
                return send(resource, options);
            }
            const response = Response.json(answer);
            Object.defineProperty(response, 'url', { value: address.href });
            return response;
        };
    }

    // the Marketing Cloud page: who is signed in
    const USER = {
        id: 11,
        name: 'Alex Example',
        email: 'alex@example.com',
        timeZone: { key: 'W. Europe Standard Time', name: '(GMT+01:00) Amsterdam, Berlin, Rome' },
        locale: 'en-GB',
        culture: 'en-GB',
        // what Marketing Cloud names in December; Contact Builder adds it to every date
        utcOffset: '+01:00',
    };
    const ME = /\/organization\/user\/@me$/;

    if (location.hostname.endsWith('.exacttarget.com')) {
        answerRequests((pathname) => (ME.test(pathname) ? USER : undefined));
        addEventListener('DOMContentLoaded', () => {
            document.querySelector('.demo-app').src =
                `https://mc.demo.marketingcloudapps.com/contactsmeta/demo/contact-builder-list.html${location.search}`;
        });
        return;
    }

    const HOUR = 3_600_000;
    const FOLDERS = [
        {
            id: 41_001,
            name: 'Newsletters',
            items: [
                ['Demo_Newsletter_Subscribers', true, 18_420, '2026-07-24T11:41:16Z'],
                ['Demo_Welcome_Entry', true, 312, '2026-12-10T08:15:00Z'],
                ['Demo_Preference_Center', false, 9_877, '2026-04-13T11:37:41Z'],
                ['Demo_Summer_Campaign', true, 4_105, '2026-05-31T22:30:00Z'],
                ['Demo_Unsubscribe_Log', false, 655, '2026-11-30T16:05:12Z'],
                ['Demo_Double_Opt_In', true, 1_204, '2026-02-03T14:22:47Z'],
            ],
        },
        {
            id: 41_002,
            name: 'Shop',
            items: [
                ['Demo_Orders', true, 52_310, '2026-12-16T07:30:00Z'],
                ['Demo_Products', false, 870, '2026-06-01T19:45:00Z'],
                ['Demo_Abandoned_Carts', true, 2_219, '2026-10-24T23:20:00Z'],
                ['Demo_Loyalty_Members', true, 6_031, '2026-01-20T10:00:00Z'],
            ],
        },
    ];

    // where the list reads the data extensions of a folder
    const CATEGORY = /\/contacts\/v1\/customobjects\/category\/(\d+)$/;
    const TIP_DELAY = 500;
    const TIP_BELOW = 20;
    const TIP_EDGE = 8;

    /**
     * An id in the shape of Marketing Cloud's, always the same for the same name.
     *
     * @param {string} name the name of the data extension
     * @returns {string} the id
     */
    function idOf(name) {
        let hash = 7;
        for (const character of name) {
            hash = (hash * 31 + character.codePointAt(0)) % 16_777_215;
        }
        return `0d${hash.toString(16).padStart(6, '0')}-0000-4000-8000-0000000000de`;
    }

    /**
     * The answer of Contact Builder's server to the list of a folder.
     *
     * @param {{id: number, items: [string, boolean, number, string][]}} folder the folder
     * @returns {object} the answer
     */
    const listOf = (folder) => ({
        count: folder.items.length,
        page: 1,
        pageSize: 25,
        links: {},
        items: folder.items.map(([name, isSendable, rowCount, modifiedDate]) => ({
            id: idOf(name),
            name,
            key: name,
            description: '',
            categoryId: folder.id,
            isActive: true,
            isSendable,
            isTestable: false,
            status: 'Active',
            rowCount,
            fieldCount: 6,
            createdDate: '2026-01-05T09:00:00Z',
            modifiedDate,
        })),
    });

    // the address of the list in Contact Builder; the page itself stays where it is
    history.replaceState(
        null,
        '',
        `/contactsmeta/admin.html${location.search}#admin/data-extensions`,
    );
    answerRequests((pathname) => {
        const id = Number(CATEGORY.exec(pathname)?.[1]);
        const folder = FOLDERS.find((one) => one.id === id);
        return folder && listOf(folder);
    });

    // Contact Builder's way: the user's distance from UTC of today, whole hours, all year
    const shift = Number(USER.utcOffset.slice(0, 3)) * HOUR;
    const written = new Intl.DateTimeFormat(USER.culture, {
        timeZone: 'UTC',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: 'numeric',
        minute: '2-digit',
    });

    /**
     * Makes an element with a text.
     *
     * @param {string} tag the kind of element
     * @param {string} text its text
     * @param {string} [className] its class
     * @returns {HTMLElement} the element
     */
    function make(tag, text, className) {
        const element = document.createElement(tag);
        element.textContent = text;
        if (className) {
            element.className = className;
        }
        return element;
    }

    /**
     * Reads the data extensions of a folder and lists them, as Contact Builder does.
     *
     * @param {{id: number, name: string}} folder the folder
     */
    async function open(folder) {
        for (const entry of document.querySelectorAll('#demo-folders li')) {
            entry.classList.toggle('is-active', entry.dataset.id === String(folder.id));
        }
        document.querySelector('#demo-folder-name').textContent = folder.name;
        const response = await fetch(
            `/contactsmeta/fuelapi/contacts/v1/customobjects/category/${folder.id}?$page=1&$pagesize=25`,
        );
        const { items } = await response.json();
        const rows = items.map((item) => {
            const modified = written.format(Date.parse(item.modifiedDate) + shift);
            const row = document.createElement('tr');
            row.dataset.id = item.id;
            row.append(
                make('td', item.name, 'demo-contacts-name'),
                make('td', item.key),
                make('td', item.isSendable ? 'Yes' : 'No'),
                make('td', item.rowCount.toLocaleString('en-GB')),
                make('td', modified),
            );
            return row;
        });
        document.querySelector('#demo-data-extensions').replaceChildren(...rows);
    }

    /**
     * Shows the mouse-over of a date that the extension wrote anew, in a box in the manner of the
     * browser's, below the mouse.
     */
    function showTips() {
        const tip = make('div', '', 'demo-tip');
        tip.hidden = true;
        document.body.append(tip);
        let timer;
        addEventListener('mouseover', (event) => {
            const element = event.target.closest?.('[data-sfmc-ux-tools-date]');
            clearTimeout(timer);
            tip.hidden = true;
            if (!element) {
                return;
            }
            timer = setTimeout(() => {
                tip.textContent = element.getAttribute('title');
                tip.hidden = false;
                // kept inside the window, as the browser keeps its own
                const room = innerWidth - tip.offsetWidth - TIP_EDGE;
                tip.style.left = `${Math.min(event.clientX, room)}px`;
                tip.style.top = `${event.clientY + TIP_BELOW}px`;
            }, TIP_DELAY);
        });
    }

    addEventListener('DOMContentLoaded', () => {
        const list = document.querySelector('#demo-folders');
        for (const folder of FOLDERS) {
            const entry = make('li', folder.name);
            entry.dataset.id = folder.id;
            entry.addEventListener('click', () => open(folder));
            list.append(entry);
        }
        showTips();
        open(FOLDERS[0]);
    });
})();
