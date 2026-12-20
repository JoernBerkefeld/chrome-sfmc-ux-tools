/*
 * SFMC UX Tools — search a data extension on every field, newest rows first, in the picker of
 * Preview and Test. This script runs in the page's own world, in Content Builder.
 *
 * The picker of Preview and Test lists the rows of a data extension oldest first and searches its
 * sendable field only. This script lists every field in the menu of the picker's search, and
 * answers the picker's own request for a page of rows itself:
 * - without a search, or with a search on the sendable field, with the rows of the picker's own
 *   route in the other order, the newest first;
 * - with a search on another field, with the rows the public route for the rows of a data
 *   extension finds. That route does not tell the row number, which the preview needs, so each row
 *   found is looked up in the picker's own route by its sendable value.
 * The picker shows the answer in its own table, and Select previews the row as always. Lists are
 * left as they are.
 */
(() => {
    'use strict';

    const rule = globalThis.sfmcUxToolsRecordSearch;
    const pick = globalThis.sfmcUxToolsPreviewSearch;
    // the picker and what it puts into the bar of its search
    const GRID = '.subscriberselector-grid';
    const TYPE = '.gridsearch-type-button';
    const MENU = `${TYPE} .gridsearch-type-selector`;
    const LABEL = `${TYPE} .search-type`;
    const GROUP = '.repeater-search .search.input-group';
    const INPUT = '.repeater-search input[type="search"]';
    // the class with which the picker hides the menu for a data extension
    const NO_MENU = 'no-dropdown';
    // the rows of a list, which this script leaves as they are
    const LIST_ROWS = /\/fuelapi\/email\/v1\/subscribers\//i;
    // what this script adds
    const MARK = 'sfmc-ux-tools-preview-search';
    const FIELD = `${MARK}-field`;
    const KEY = `${MARK}-key`;
    const SENDABLE = `${MARK}-sendable`;
    const HIDDEN = `${MARK}-hidden`;
    const ICON = `${MARK}-icon`;
    // the texts in the language of the user, from text-page.js, the first script of the manifest
    // entry. Without it the English texts are shown as they are written here
    const { t, ready } = globalThis.sfmcUxToolsText ?? {
        t: (english) => english,
        ready: Promise.resolve(),
    };
    // false until the language of the user is known: nothing is drawn before
    let canDraw = false;
    const FOUND = 200;
    // the browser's own way to read an answer
    const nativeText = Object.getOwnPropertyDescriptor(
        XMLHttpRequest.prototype,
        'responseText',
    ).get;
    const nativeWhole = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, 'response').get;
    // what is known of each data extension, by its id in lower case: its fields, the names of its
    // primary key fields and its sendable field
    const infoById = new Map();
    const readyById = new Map();
    // the field chosen in the menu, by the id of the data extension
    const chosen = new Map();
    // the data extension whose rows the picker shows; null for a list
    let current = null;
    // what each request of the page was opened with, and the requests the page gave up
    const opened = new WeakMap();
    const aborted = new WeakSet();
    // the reading of rows under way for a request
    const readings = new WeakMap();
    // answers this script gives to requests of the page
    const answers = new WeakMap();

    /**
     * Reads the answer of an address of this page.
     *
     * @param {string} url address to read
     * @param {AbortSignal} [signal] signal that ends the reading
     * @returns {Promise.<object>} the answer
     */
    async function read(url, signal) {
        const response = await fetch(url, {
            credentials: 'same-origin',
            redirect: 'error',
            signal,
        });
        if (!response.ok) {
            throw new Error(`${response.status} for ${url}`);
        }
        return response.json();
    }

    /**
     * Builds the address of a page of rows of the picker's own route.
     *
     * @param {{address: URL}} request request of the picker as the rule read it
     * @param {number} page page, counted from 1
     * @param {number} size rows per page
     * @param {string} search text of the search on the sendable field; empty for none
     * @returns {string} the address
     */
    function rowsAddress(request, page, size, search) {
        const address = new URL(request.address);
        address.searchParams.set('$page', String(page));
        address.searchParams.set('$pagesize', String(size));
        if (search === '') {
            address.searchParams.delete('$search');
        } else {
            address.searchParams.set('$search', search);
        }
        return address.href;
    }

    /**
     * Reads all fields of a data extension, also beyond the first page of them the picker reads,
     * and its sendable field.
     *
     * @param {string} id id of the data extension in lower case
     * @param {string} prefix start of the path of the routes, up to and with /fuelapi/
     * @param {string | null} size fields per page, as the picker asks for them
     * @returns {Promise.<{fields: {name: string, isPrimaryKey?: boolean, type?: string}[], keys: string[], sendable: string}>} what is known
     */
    async function readInfo(id, prefix, size) {
        const fields = [];
        const address = new URL(`${prefix}internal/v1/customobjects/${id}/fields/`, location.href);
        if (size) {
            address.searchParams.set('$pagesize', size);
        }
        for (let page = 1; ; page++) {
            address.searchParams.set('$page', String(page));
            const answer = await read(address.href);
            const items = (answer.fields ?? []).filter((field) => typeof field?.name === 'string');
            fields.push(...items);
            if (items.length === 0 || fields.length >= (answer.fieldCount ?? fields.length)) {
                break;
            }
        }
        const object = await read(
            new URL(`${prefix}internal/v1/customobjects/${id}`, location.href).href,
        );
        return {
            fields,
            keys: fields.filter((field) => field.isPrimaryKey).map((field) => field.name),
            sendable: String(object.sendableCustomObjectField ?? ''),
        };
    }

    /**
     * Tells what this script knows of a data extension, read once.
     *
     * @param {string} id id of the data extension in lower case
     * @param {string} prefix start of the path of the routes, up to and with /fuelapi/
     * @param {string | null} [size] fields per page, as the picker asks for them
     * @returns {Promise.<{fields: object[], keys: string[], sendable: string}>} what is known
     */
    function info(id, prefix, size = null) {
        if (!infoById.has(id)) {
            const reading = (async () => {
                try {
                    const known = await readInfo(id, prefix, size);
                    readyById.set(id, known);
                    tend();
                    return known;
                } catch (ex) {
                    // a failed reading is tried again when the data extension is picked again
                    infoById.delete(id);
                    throw ex;
                }
            })();
            infoById.set(id, reading);
        }
        return infoById.get(id);
    }

    /**
     * Reads the fields of a data extension once the picker asks for them.
     *
     * @param {{id: string, prefix: string, address: URL}} picked request of the picker as the rule read it
     */
    async function prepare(picked) {
        try {
            await info(picked.id, picked.prefix, picked.address.searchParams.get('$pagesize'));
        } catch {
            // read again when the rows are asked for
        }
    }

    /**
     * Reads a page of rows with the newest row first from a route that lists the oldest row first.
     *
     * @param {(page: number, size: number) => Promise.<{count?: number, pageSize?: number, items?: object[]}>} readPage reads a page of the route
     * @param {number} page page wanted, counted from 1
     * @param {number} size rows per page
     * @returns {Promise.<{count: number, items: object[]}>} the page
     */
    async function newestOf(readPage, page, size) {
        const first = await readPage(1, size);
        // a route gives fewer rows per page than asked for where too many are asked for
        const given = first.pageSize || size;
        const count = first.count ?? 0;
        const plan = pick.newestPage(count, page, given);
        const pages = await Promise.all(
            plan.pages.map((number) => (number === 1 ? first : readPage(number, given))),
        );
        const items = pages
            .flatMap((answer) => answer.items ?? [])
            .slice(plan.from, plan.to)
            .toReversed();
        return { count, items };
    }

    /**
     * Reads a page of rows of the picker's own route with the newest row first.
     *
     * @param {{address: URL, page: number, size: number, search: string}} request request of the picker as the rule read it
     * @param {AbortSignal} signal signal that ends the reading
     * @returns {Promise.<{count: number, items: object[]}>} the page
     */
    function newestRows(request, signal) {
        return newestOf(
            (page, size) => read(rowsAddress(request, page, size, request.search), signal),
            request.page,
            request.size,
        );
    }

    /**
     * Looks up rows found by the public route in the picker's own route, by their sendable value.
     *
     * @param {{address: URL, size: number}} request request of the picker as the rule read it
     * @param {object[]} found rows of the public route that share one sendable value
     * @param {string} value that value
     * @param {string[]} keys names of the primary key fields
     * @param {AbortSignal} signal signal that ends the reading
     * @returns {Promise.<(object | null)[]>} for each row found, its row of the picker; null where none is known
     */
    async function lookUp(request, found, value, keys, signal) {
        const first = await read(rowsAddress(request, 1, request.size, value), signal);
        // a route gives fewer rows per page than asked for where too many are asked for
        const size = first.pageSize || request.size;
        const rows = [];
        // the rows found are the newest ones first, so the search of the route is read from its end
        for (let page = Math.max(1, Math.ceil((first.count ?? 0) / size)); page >= 1; page--) {
            const answer =
                page === 1 ? first : await read(rowsAddress(request, page, size, value), signal);
            rows.push(...(answer.items ?? []));
            const matched = pick.matchRows(found, rows, keys);
            if (page === 1 || !matched.includes(null)) {
                return matched;
            }
        }
        return pick.matchRows(found, rows, keys);
    }

    /**
     * Reads a page of the rows whose field starts with the text of the search.
     *
     * @param {{objectId: string, prefix: string, address: URL, page: number, size: number, search: string}} request request of the picker as the rule read it
     * @param {{keys: string[], sendable: string}} known what is known of the data extension
     * @param {{name: string, type?: string}} field field to search in
     * @param {AbortSignal} signal signal that ends the reading
     * @returns {Promise.<{count: number, items: object[]}>} the page
     */
    async function fieldRows(request, known, field, signal) {
        const filter = rule.filterFor(field, request.search);
        if (filter === null) {
            return { count: 0, items: [] };
        }
        // the public route lists the oldest row first too
        const answer = await newestOf(
            (page, size) => {
                const address = new URL(request.address);
                address.search = `?$page=${page}&$pagesize=${size}`;
                const search = { objectId: request.objectId, prefix: request.prefix, address };
                return read(rule.rowsetAddress(search, filter), signal);
            },
            request.page,
            request.size,
        );
        const found = answer.items;
        const byValue = new Map();
        for (const hit of found) {
            const value = pick.valueOf(hit, known.sendable);
            // a row without a sendable value cannot be looked up: the search would find all rows
            if (value !== '') {
                byValue.set(value, [...(byValue.get(value) ?? []), hit]);
            }
        }
        const lookups = await Promise.all(
            [...byValue].map(([value, hits]) => lookUp(request, hits, value, known.keys, signal)),
        );
        const items = pick.newestFirst(lookups.flat().filter((row) => row !== null));
        // rows that could not be found again are left out of the count too
        return { count: Math.max(0, answer.count - (found.length - items.length)), items };
    }

    /**
     * Reads the page of rows a request of the picker asks for.
     *
     * @param {{id: string, prefix: string, search: string}} request request of the picker as the rule read it
     * @param {AbortSignal} signal signal that ends the reading
     * @returns {Promise.<{count: number, items: object[]}>} the page
     */
    async function rowsFor(request, signal) {
        const known = await info(request.id, request.prefix);
        const sendable = known.sendable.toLowerCase();
        const field = rule.findField(known.fields, chosen.get(request.id) ?? known.sendable);
        // the picker's own search compares text only: a date or a boolean takes the field search
        const isAsText = !['date', 'boolean'].includes(String(field?.type ?? '').toLowerCase());
        return !field ||
            request.search === '' ||
            (isAsText && field.name.toLowerCase() === sendable)
            ? newestRows(request, signal)
            : fieldRows(request, known, field, signal);
    }

    /**
     * Reads the answer this script gives a request, in the form of the picker's own route.
     *
     * @param {XMLHttpRequest} request request of the page
     * @returns {string | null} the answer; null where the answer is the server's own: while it is under way, when the server refused, or when it cannot be read
     */
    function answered(request) {
        const answer = answers.get(request);
        if (!answer || request.readyState !== XMLHttpRequest.DONE || request.status !== FOUND) {
            return null;
        }
        if (answer.text === undefined) {
            try {
                const whole = nativeWhole.call(request);
                const own = typeof whole === 'string' ? JSON.parse(whole) : whole;
                answer.text = JSON.stringify({ ...own, count: answer.count, items: answer.items });
            } catch {
                answer.text = null;
            }
        }
        return answer.text;
    }

    /**
     * Gives a request of the page the answer this script read.
     *
     * @param {XMLHttpRequest} request request of the page
     * @param {{count: number, items: object[]}} page the answer
     */
    function answer(request, page) {
        answers.set(request, { ...page });
        Object.defineProperties(request, {
            responseText: {
                configurable: true,
                get: () => answered(request) ?? nativeText.call(request),
            },
            response: {
                configurable: true,
                get: () => {
                    const text = answered(request);
                    if (text === null) {
                        return nativeWhole.call(request);
                    }
                    return request.responseType === 'json' ? JSON.parse(text) : text;
                },
            },
        });
    }

    /**
     * Forgets the answer of a request that is opened again.
     *
     * @param {XMLHttpRequest} request request of the page
     */
    function forget(request) {
        readings.get(request)?.abort();
        readings.delete(request);
        if (!answers.delete(request)) {
            return;
        }

        delete request.responseText;
        delete request.response;
    }

    /**
     * Builds an entry of the menu.
     *
     * @param {string} name name of the field
     * @returns {HTMLLIElement} the entry
     */
    function buildEntry(name) {
        const entry = document.createElement('li');
        entry.className = FIELD;
        entry.dataset.value = name;
        const link = document.createElement('a');
        link.setAttribute('role', 'menuitem');
        link.tabIndex = -1;
        link.textContent = name;
        entry.append(link);
        return entry;
    }

    /**
     * Makes the menu list every field: the primary key fields first, then the others from A to Z.
     * The picker's own entries, which are meant for lists, are hidden.
     *
     * @param {HTMLUListElement} menu list of the menu
     * @param {{fields: object[], sendable: string}} known what is known of the data extension
     */
    function fillMenu(menu, known) {
        const { keys, others } = rule.menuOrder(known.fields);
        const names = [...keys, ...others];
        const entries = new Map();
        for (const entry of menu.children) {
            if (entry.classList.contains(FIELD)) {
                entries.set(entry.dataset.value, entry);
            } else {
                entry.classList.toggle(HIDDEN, true);
            }
        }
        const wanted = names.map((name, index) => {
            const entry = entries.get(name) ?? buildEntry(name);
            entry.classList.toggle(KEY, index < keys.length);
            entry.classList.toggle(SENDABLE, name.toLowerCase() === known.sendable.toLowerCase());
            return entry;
        });
        for (const [name, entry] of entries) {
            if (!names.includes(name)) {
                entry.remove();
            }
        }
        const last = [...menu.children].slice(-wanted.length);
        if (last.length !== wanted.length || wanted.some((entry, index) => entry !== last[index])) {
            menu.append(...wanted);
        }
    }

    /**
     * Takes back what this script added to the bar of the search, for a list or for a data
     * extension that is still being read.
     *
     * @param {Element} grid the picker's table with its bar
     */
    function restore(grid) {
        for (const entry of grid.querySelectorAll(`.${FIELD}`)) {
            entry.remove();
        }
        for (const entry of grid.querySelectorAll(`.${HIDDEN}`)) {
            entry.classList.toggle(HIDDEN, false);
        }
        grid.querySelector(`.${ICON}`)?.remove();
        const input = grid.querySelector(INPUT);
        if (input?.dataset.sfmcUxToolsPlaceholder !== undefined) {
            input.placeholder = input.dataset.sfmcUxToolsPlaceholder;
            delete input.dataset.sfmcUxToolsPlaceholder;
        }
        const type = grid.querySelector(TYPE);
        if (!type?.classList.contains(MARK)) {
            return;
        }

        type.classList.toggle(MARK, false);
        // the picker shows its menu for lists only
        type.classList.toggle(NO_MENU, current !== null);
    }

    /**
     * Keeps the bar of the picker's search the way this script wants it, whatever the picker
     * draws: for a data extension every field in the menu, the chosen field on the button, the
     * hint and the icon in place; for a list the picker's own bar.
     */
    function tend() {
        if (!canDraw) {
            return;
        }
        const grid = document.querySelector(GRID);
        const type = grid?.querySelector(TYPE);
        if (!type) {
            return;
        }
        const known = current === null ? undefined : readyById.get(current);
        if (!known?.fields.length) {
            restore(grid);
            return;
        }
        type.classList.toggle(MARK, true);
        type.classList.toggle(NO_MENU, false);
        const menu = grid.querySelector(MENU);
        if (menu) {
            fillMenu(menu, known);
        }
        if (!chosen.has(current)) {
            const { keys, others } = rule.menuOrder(known.fields);
            chosen.set(current, known.sendable || others[0] || keys[0]);
        }
        const label = grid.querySelector(LABEL);
        if (label && label.textContent !== chosen.get(current)) {
            label.textContent = chosen.get(current);
        }
        const input = grid.querySelector(INPUT);
        const placeholder = t('Starts with… (% = any text)');
        if (input && input.placeholder !== placeholder) {
            input.dataset.sfmcUxToolsPlaceholder = input.placeholder;
            input.placeholder = placeholder;
        }
        const group = grid.querySelector(GROUP);
        if (!group || grid.querySelector(`.${ICON}`)) {
            return;
        }
        const icon = document.createElement('span');
        icon.className = ICON;
        icon.setAttribute('role', 'img');
        const info = t(
            'SFMC UX Tools: pick any field in the menu to search on it. It finds values that start with your text. % stands for any text, _ for one character. Dates: 2026, 2026-01 or 2026-01-15. Booleans: true or false. The newest rows come first.',
        );
        icon.setAttribute('aria-label', info);
        icon.title = info;
        group.after(icon);
    }

    /**
     * Notes the field that was clicked in the menu. The picker never hears of the click: it would
     * read it as a field of a list.
     *
     * @param {MouseEvent} event click anywhere on the page
     */
    function onClick(event) {
        const link = event.target instanceof Element ? event.target.closest(`.${FIELD} > a`) : null;
        if (!link || current === null) {
            return;
        }
        event.stopPropagation();
        event.preventDefault();
        chosen.set(current, link.parentElement.dataset.value);
        const type = link.closest(TYPE);
        type?.classList.toggle('open', false);
        type?.querySelector('[data-toggle="dropdown"]')?.setAttribute('aria-expanded', 'false');
        tend();
        document.querySelector(`${GRID} ${INPUT}`)?.focus();
    }

    /**
     * Picks an entry of the menu with Enter: it has no address the browser would follow.
     *
     * @param {KeyboardEvent} event key pressed anywhere on the page
     */
    function onKeyDown(event) {
        if (
            event.key === 'Enter' &&
            event.target instanceof Element &&
            event.target.matches(`.${FIELD} > a`)
        ) {
            event.target.click();
        }
    }

    /**
     * Holds a request of the picker back while its answer is read, then sends it. The page gets the
     * server's own answer where the reading failed or was ended.
     *
     * @param {XMLHttpRequest} request request of the page
     * @param {{id: string}} picked request of the picker as the rule read it
     * @param {AbortController} controller ends the reading
     * @param {() => void} send sends the request
     */
    async function holdAndSend(request, picked, controller, send) {
        try {
            const page = await rowsFor(picked, controller.signal);
            if (!controller.signal.aborted) {
                answer(request, page);
            }
        } catch {
            // the picker gets its own answer
        }
        // meanwhile the page may have given the request up, or opened it again
        if (aborted.has(request) || readings.get(request) !== controller) {
            return;
        }
        readings.delete(request);
        try {
            send();
        } catch {
            // the request is in no state to be sent any more
        }
    }

    // the page's requests pass through here on their way out, after any script that wrapped them
    // before
    XMLHttpRequest.prototype.open = new Proxy(XMLHttpRequest.prototype.open, {
        apply: (open, request, parameters) => {
            try {
                forget(request);
                aborted.delete(request);
                const [method, url, isAsync] = parameters;
                const address = new URL(String(url), location.href);
                const picked =
                    address.origin === location.origin
                        ? pick.readPickerRequest(String(method), address.href, location.href)
                        : null;
                if (picked?.kind === 'fields') {
                    prepare(picked);
                } else if (picked?.kind === 'rows') {
                    current = picked.id;
                    tend();
                } else if (LIST_ROWS.test(address.pathname)) {
                    current = null;
                    tend();
                }
                // a request the page waits for cannot be held back
                opened.set(request, isAsync !== false && picked?.kind === 'rows' ? picked : null);
            } catch {
                opened.delete(request);
            }
            return Reflect.apply(open, request, parameters);
        },
    });
    XMLHttpRequest.prototype.send = new Proxy(XMLHttpRequest.prototype.send, {
        apply: (send, request, parameters) => {
            const picked = opened.get(request);
            if (!picked) {
                return Reflect.apply(send, request, parameters);
            }
            opened.delete(request);
            const controller = new AbortController();
            readings.set(request, controller);
            holdAndSend(request, picked, controller, () =>
                Reflect.apply(send, request, parameters),
            );
            return undefined;
        },
    });
    XMLHttpRequest.prototype.abort = new Proxy(XMLHttpRequest.prototype.abort, {
        apply: (abort, request, parameters) => {
            aborted.add(request);
            readings.get(request)?.abort();
            return Reflect.apply(abort, request, parameters);
        },
    });
    new MutationObserver(tend).observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['class', 'placeholder'],
    });
    /**
     * Starts drawing once the language of the user is known.
     */
    async function start() {
        await ready;
        canDraw = true;
        tend();
    }

    start();
    document.addEventListener('click', onClick, { capture: true });
    document.addEventListener('keydown', onKeyDown, { capture: true });
})();
