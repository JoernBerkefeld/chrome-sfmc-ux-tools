/*
 * SFMC UX Tools — content script that reads the records and the record count of a data extension
 * again in Contact Builder.
 *
 * Contact Builder keeps the view of a data extension: opened again, it shows the same count as
 * before, and its Records tab has no way to read the rows again. A Reload button next to Clear
 * Record has Contact Builder read its grid again (contact-builder-reload-page.js asks its own
 * repeater, in the page's world) and reads the count from Marketing Cloud's documented REST API
 * (data/v1/customobjects), through Contact Builder's own page. Unless switched off on the options
 * page, the count is also read once whenever a data extension is opened. The count is written
 * only once the view shows that data extension, then the script leaves it to Contact Builder.
 * Nothing happens outside a data extension: no setting is read and nothing is watched there.
 */
(() => {
    'use strict';

    const ROUTE =
        /^#admin\/data-extension\/([\dA-Fa-f]{8}-[\dA-Fa-f]{4}-[\dA-Fa-f]{4}-[\dA-Fa-f]{4}-[\dA-Fa-f]{12})(?:\/|$)/;
    const API = '/contactsmeta/fuelapi/data/v1/customobjects/';
    const RENDER_EVENT = 'sfmc-ux-tools:contact-builder:render';
    const SETTING = 'contactBuilderCount';
    const ON = 'on';
    // what Contact Builder draws for a data extension
    const COUNT = '#row-count';
    const NAME = '#name .placard-field';
    const TOOLBAR = '.repeater-records .edit-de-grid-select';
    const CLEAR_RECORD = '.clear-record';
    // what this script adds
    const BUTTON = 'sfmc-ux-tools-reload';
    const LABEL = 'Reload records and count';
    const SVG = 'http://www.w3.org/2000/svg';
    // a circle with an arrow, drawn in the colour of the button's text
    const ARROW = ['M13 8a5 5 0 1 1-1.46-3.54', 'M13 2.5V5h-2.5'];
    const TITLE =
        'SFMC UX Tools: read the records and the record count of this data extension again, ' +
        'without loading the page again.';
    let openId;
    let pending;
    let isAuto;
    let isWatched = false;

    /**
     * Reads the id of the data extension that the route shows.
     *
     * @returns {string|undefined} its id in lower case; nothing outside a data extension
     */
    function routeId() {
        return ROUTE.exec(location.hash)?.[1].toLowerCase();
    }

    /**
     * Reads the name and the record count of a data extension. It never throws.
     *
     * @param {string} id id of the data extension
     * @returns {Promise.<{id: string, name: string, count: number}|undefined>} what was read; nothing when it could not be read
     */
    async function read(id) {
        try {
            const response = await fetch(API + id, {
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
            const count = body?.rowCount;
            if (!Number.isSafeInteger(count) || count < 0 || typeof body.name !== 'string') {
                return;
            }
            return { id, name: body.name, count };
        } catch {
            // no answer, or one that is no JSON: not read
        }
    }

    /**
     * Writes a count that was read, once Contact Builder shows the view of its data extension:
     * when it draws another data extension, the name in the header tells.
     */
    function write() {
        if (pending?.id !== openId) {
            return;
        }
        const count = document.querySelector(COUNT);
        if (!count || document.querySelector(NAME)?.value !== pending.name) {
            return;
        }
        count.textContent = String(pending.count);
        pending = undefined;
    }

    /**
     * Reads the count of the open data extension and writes it.
     *
     * @returns {Promise.<boolean>} true when it was read
     */
    async function refreshCount() {
        const id = openId;
        const fresh = await read(id);
        if (!fresh || id !== openId) {
            return false;
        }
        pending = fresh;
        write();
        return true;
    }

    /**
     * Has Contact Builder read its grid again, and reads the count again.
     *
     * @param {MouseEvent} event the click on the button
     */
    async function reload(event) {
        const button = event.currentTarget;
        button.disabled = true;
        document.dispatchEvent(new CustomEvent(RENDER_EVENT));
        await refreshCount();
        button.disabled = false;
    }

    /**
     * Draws the reload symbol, without markup from a string.
     *
     * @returns {SVGSVGElement} the symbol
     */
    function reloadIcon() {
        const svg = document.createElementNS(SVG, 'svg');
        svg.setAttribute('viewBox', '0 0 16 16');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        for (const d of ARROW) {
            const path = document.createElementNS(SVG, 'path');
            path.setAttribute('d', d);
            svg.append(path);
        }
        return svg;
    }

    /**
     * Puts the button next to Clear Record, once Contact Builder has drawn the bar of the grid.
     */
    function addButton() {
        const bar = openId === undefined ? null : document.querySelector(TOOLBAR);
        if (!bar || bar.querySelector(`.${BUTTON}`)) {
            return;
        }
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `btn btn-default ${BUTTON}`;
        button.title = TITLE;
        button.setAttribute('aria-label', LABEL);
        button.append(reloadIcon());
        button.addEventListener('click', reload);
        const after = bar.querySelector(CLEAR_RECORD);
        if (after) {
            after.after(button);
        } else {
            bar.append(button);
        }
    }

    const observer = new MutationObserver(() => {
        addButton();
        write();
    });

    /**
     * Watches the page while a data extension is open, for the bar of the grid and for the view
     * a count waits for, and nothing at all otherwise.
     */
    function watch() {
        const isOpen = openId !== undefined;
        if (isOpen === isWatched) {
            return;
        }
        isWatched = isOpen;
        if (isOpen) {
            observer.observe(document.body, { childList: true, subtree: true });
        } else {
            observer.disconnect();
        }
    }

    /**
     * Reads whether the count is read on opening, once, from the options page.
     *
     * @returns {Promise.<boolean>} true unless switched off
     */
    async function isAutoOn() {
        if (isAuto === undefined) {
            try {
                const values = await chrome.storage.sync.get({ [SETTING]: ON });
                isAuto ??= values[SETTING] === ON;
            } catch {
                isAuto ??= true;
            }
        }
        return isAuto;
    }

    /**
     * Follows the route: opening a data extension, from the list or from another one, reads its
     * count; another tab of the same one does not.
     */
    async function onRoute() {
        const id = routeId();
        const isEntered = id !== undefined && id !== openId;
        openId = id;
        if (id === undefined) {
            pending = undefined;
        }
        watch();
        addButton();
        if (!isEntered) {
            return;
        }
        const isOn = await isAutoOn();
        if (isOn && id === openId) {
            await refreshCount();
        }
    }

    chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'sync' && Object.hasOwn(changes, SETTING)) {
            isAuto = changes[SETTING].newValue !== 'off';
        }
    });
    addEventListener('hashchange', onRoute);
    onRoute();
})();
