/*
 * SFMC UX Tools — facts Marketing Cloud does not tell on an open data extension, in Contact
 * Builder and in Email Studio. This script runs in the frame of each app.
 *
 * - A badge says what the data extension's retention policy deletes, and that it cannot be
 *   restored; its mouse-over explains it.
 * - On a data extension synchronized from Salesforce (Marketing Cloud Connect), a box tells three
 *   facts about such data extensions.
 * - The dialog that clears all rows of a data extension gets one line: cleared rows come back
 *   only as a new data extension, from the Recycle Bin within 30 days.
 *
 * Contact Builder: the open data extension is in the frame's address; the script reads it from
 * Marketing Cloud's documented REST API through Contact Builder's own route to it. Email Studio:
 * deep-link-email-studio-page.js tells which view is shown, and the Marketing Cloud page reads the
 * data extension through background.js (email-studio-de-switcher-shell.js). It reads each data
 * extension once per opening of the page and changes nothing in Marketing Cloud.
 *
 * What clearing and retention do was found by Nobuyuki Watanabe (SFMC Tips #216 and #206,
 * https://medium.com/@marketingcloudtips), and the three facts of the box come from Salesforce
 * Help and his SFMC Tips #67.
 */
(() => {
    'use strict';

    const rule = globalThis.sfmcUxToolsDeInfo;
    // the one document of Contact Builder, and of Email Studio
    const CONTACT_PAGE = '/contactsmeta/admin.html';
    const EMAIL_PAGE = '/C12/Default.aspx';
    const isContact = location.pathname === CONTACT_PAGE && top !== globalThis;
    const isEmail = location.pathname === EMAIL_PAGE;
    if (!rule || (!isContact && !isEmail)) {
        return;
    }

    const DE_ID = String.raw`[\dA-Fa-f]{8}-[\dA-Fa-f]{4}-[\dA-Fa-f]{4}-[\dA-Fa-f]{4}-[\dA-Fa-f]{12}`;
    // Contact Builder: its route of an open data extension, and its API
    const CONTACT_ROUTE = new RegExp(`^#admin/data-extension/(${DE_ID})(?:/|$)`, 'i');
    const CONTACT_API = '/contactsmeta/fuelapi/data/v1/customobjects/';
    // where Contact Builder shows the type and the retention of a data extension
    const CONTACT_TYPE = '[data-testid="de-details-type-row"]';
    const CONTACT_RETENTION = '#manage-data-retention-section';
    // its dialog to clear the rows, which its button to clear all and its button to delete the
    // chosen rows both open
    const CONTACT_CLEAR_ALL = 'button.clear-records';
    const CONTACT_CLEAR_CHOSEN = 'button.clear-record';
    const CONTACT_DIALOG = '.change-warning .warningNotice';
    // Email Studio: what it tells of the view, and what it asks the page
    const OPEN_DE = new RegExp(`^de-pages/de/(${DE_ID})$`);
    const NO_VIEW = new Set(['none', 'cleared']);
    const INFO_MESSAGE = 'sfmc-ux-tools:de-info:read';
    // where Email Studio shows an open data extension, and its dialog to clear its rows
    const EMAIL_HEAD = '#carbon-legacy-dynamic .op-head';
    const EMAIL_CLEAR = '#de-data-grid-clear';
    const EMAIL_DIALOG = '#carbonModal.in #carb-delete';
    // what this script adds
    const MARK = 'sfmc-ux-tools-de-info';
    const BADGE = `${MARK}-badge`;
    const BOX = `${MARK}-box`;
    const HOLDER = `${MARK}-holder`;
    const LINE = `${MARK}-cleared`;
    const ICON = `${MARK}-icon`;

    // what was read, by the id of the data extension in small letters: a promise of the answer
    const read = new Map();
    let current;
    let info;
    // the button that opened the dialog to clear rows: 'all' when it clears all of them; and
    // whether that dialog was seen, so that its closing ends it
    let clearing;
    let isDialogSeen = false;

    /**
     * Makes the extension's icon, which says what the extension added here.
     *
     * @returns {HTMLSpanElement} the icon
     */
    function icon() {
        const image = document.createElement('span');
        image.className = ICON;
        image.setAttribute('aria-hidden', 'true');
        return image;
    }

    /**
     * Reads from Marketing Cloud's API through Contact Builder's own route. It never throws.
     *
     * @param {string} path what follows the address of the data extensions
     * @returns {Promise.<object|undefined>} the answer; nothing when there is none or it is an error
     */
    async function askContact(path) {
        try {
            const response = await fetch(CONTACT_API + path, {
                cache: 'no-store',
                credentials: 'same-origin',
                headers: { Accept: 'application/json' },
                method: 'GET',
                redirect: 'error',
            });
            if (!response.ok) {
                return;
            }
            const body = await response.json();
            return typeof body === 'object' && body !== null ? body : undefined;
        } catch {
            // no answer, or one that is no JSON: not read
        }
    }

    /**
     * Reads a data extension, once per id.
     *
     * @param {string} id id of the data extension
     * @returns {Promise.<{retention?: object, type?: number}|undefined>} what was read; nothing when it could not be
     */
    function infoOf(id) {
        const key = id.toLowerCase();
        if (!read.has(key)) {
            read.set(key, ask(id, key));
        }
        return read.get(key);
    }

    /**
     * Reads a data extension: in Contact Builder itself, in Email Studio through the Marketing
     * Cloud page. It never throws.
     *
     * @param {string} id id of the data extension
     * @param {string} key the id in small letters, under which it is kept
     * @returns {Promise.<{retention?: object, type?: number}|undefined>} what was read; nothing when it could not be
     */
    async function ask(id, key) {
        let answer;
        try {
            answer = isContact
                ? await rule.read(askContact, id)
                : await chrome.runtime.sendMessage({ type: INFO_MESSAGE, id });
        } catch {
            // no answer: told below
        }
        if (typeof answer !== 'object' || answer === null || answer.isFailed) {
            // read again at the next opening
            read.delete(key);
            return;
        }
        return answer;
    }

    /**
     * Builds the badge of the retention policy.
     *
     * @param {object} retention the retention, as the rules read it
     * @returns {HTMLSpanElement} the badge
     */
    function buildBadge(retention) {
        const { text, title } = rule.describe(retention);
        const badge = document.createElement('span');
        badge.className = BADGE;
        badge.dataset.kind = retention.kind;
        badge.title = title;
        badge.tabIndex = 0;
        badge.append(icon(), text);
        return badge;
    }

    /**
     * Builds the box about a synchronized data extension.
     *
     * @returns {HTMLDivElement} the box
     */
    function buildBox() {
        const box = document.createElement('div');
        box.className = BOX;
        box.setAttribute('role', 'note');
        const head = document.createElement('strong');
        head.title =
            'SFMC UX Tools: what Marketing Cloud does not tell on a synchronized data extension';
        head.append(icon(), rule.SYNCHRONIZED_TITLE);
        const list = document.createElement('ul');
        list.append(
            ...rule.SYNCHRONIZED_FACTS.map((fact) => {
                const item = document.createElement('li');
                item.textContent = fact;
                return item;
            }),
        );
        box.append(head, list);
        return box;
    }

    /**
     * Puts an element of this script into a place once, or takes it away.
     *
     * @param {Element|null} place where it goes
     * @param {string} name class of the element
     * @param {(() => Element)|undefined} build makes it; nothing to take it away
     * @param {(place: Element, made: Element) => void} put puts it into the place
     */
    function keep(place, name, build, put) {
        for (const old of document.querySelectorAll(`.${name}`)) {
            if (!build || !place?.contains(old)) {
                old.remove();
            }
        }
        if (build && place && !place.querySelector(`.${name}`)) {
            put(place, build());
        }
    }

    /**
     * Shows or takes away the badge and the box for what is open.
     */
    function showInfo() {
        const retention = info?.retention;
        const isSynced = rule.isSynchronized(info?.type);
        if (isContact) {
            keep(
                document.querySelector(CONTACT_RETENTION),
                BADGE,
                retention && (() => buildBadge(retention)),
                (place, made) => place.append(made),
            );
            const typeRow = document.querySelector(CONTACT_TYPE);
            keep(
                typeRow?.parentElement ?? null,
                BOX,
                isSynced && typeRow ? buildBox : undefined,
                (_, made) => typeRow.after(made),
            );
            return;
        }
        const head = document.querySelector(EMAIL_HEAD);
        const hasInfo = Boolean(retention) || isSynced;
        keep(
            head?.parentElement ?? null,
            HOLDER,
            hasInfo && head
                ? () => {
                      const holder = document.createElement('div');
                      holder.className = HOLDER;
                      return holder;
                  }
                : undefined,
            (_, made) => head.after(made),
        );
        const holder = document.querySelector(`.${HOLDER}`);
        keep(holder, BADGE, retention && (() => buildBadge(retention)), (place, made) =>
            place.prepend(made),
        );
        keep(holder, BOX, isSynced ? buildBox : undefined, (place, made) => place.append(made));
    }

    /**
     * Adds the line about restoring cleared rows to the dialog that clears all rows, and takes it
     * away from any other dialog.
     */
    function showCleared() {
        const dialog = document.querySelector(isContact ? CONTACT_DIALOG : EMAIL_DIALOG);
        if (dialog) {
            isDialogSeen = true;
        } else if (isDialogSeen) {
            // the dialog was closed: the next one is opened by its own button
            isDialogSeen = false;
            clearing = undefined;
        }
        keep(
            dialog,
            LINE,
            clearing === 'all'
                ? () => {
                      const line = document.createElement('p');
                      line.className = LINE;
                      line.append(icon(), rule.CLEARED);
                      return line;
                  }
                : undefined,
            (place, made) => place.append(made),
        );
    }

    /**
     * Brings what this script shows in line with the page.
     */
    function sync() {
        observer.disconnect();
        showInfo();
        showCleared();
        watch();
    }

    /**
     * Notes which button opened the next dialog to clear rows.
     *
     * @param {Event} event a click somewhere on the page
     */
    function onClick(event) {
        if (!(event.target instanceof Element)) {
            return;
        }
        if (event.target.closest(isContact ? CONTACT_CLEAR_ALL : EMAIL_CLEAR)) {
            clearing = 'all';
        } else if (isContact && event.target.closest(CONTACT_CLEAR_CHOSEN)) {
            clearing = 'chosen';
        }
    }

    /**
     * Opens a data extension: reads it and shows what is known.
     *
     * @param {string|undefined} id id of the open data extension; nothing when none is open
     */
    async function open(id) {
        if (id?.toLowerCase() === current?.toLowerCase()) {
            sync();
            return;
        }
        current = id;
        info = undefined;
        clearing = undefined;
        isDialogSeen = false;
        sync();
        if (!id) {
            return;
        }
        const answer = await infoOf(id);
        if (current !== id) {
            return;
        }
        info = answer;
        sync();
    }

    const observer = new MutationObserver(sync);

    /**
     * Watches the page while a data extension is open, and nothing otherwise.
     */
    function watch() {
        if (current) {
            observer.observe(document.documentElement, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['class'],
            });
        }
    }

    document.addEventListener('click', onClick, { capture: true });
    if (isContact) {
        const route = () => open(CONTACT_ROUTE.exec(location.hash)?.[1]);
        addEventListener('hashchange', route);
        route();
        return;
    }
    // what deep-link-email-studio-page.js tells of Email Studio's view
    const STATE_EVENT = 'sfmc-ux-tools:email-studio:state';
    document.addEventListener(STATE_EVENT, (event) => {
        const text = event.detail;
        if (typeof text !== 'string') {
            return;
        }
        const id = OPEN_DE.exec(text)?.[1];
        if (id === undefined && !NO_VIEW.has(text) && !text.includes('/')) {
            return;
        }
        open(id);
    });
})();
