/*
 * SFMC UX Tools — content script for eight classic pages of Marketing Cloud Setup on the members
 * host: the lists of roles, users and business units, the details of one of them, and the pages
 * that show who has a role and who is assigned to a business unit.
 *
 * In the lists, "View Assignments" and "View Users" are both called "Manage Users"; they open the
 * same page as before. The details of a role get that button too, and those of a business unit
 * "Manage Roles" and "Manage Users", and those of a user "Manage Roles" and "Manage Business
 * Units": Marketing Cloud has them only in the lists.
 *
 * These details also tell the Marketing Cloud page what is open, for the address in the browser.
 * Such an address opens the list in Setup, and this script goes on from there to the details.
 *
 * The pages of a role's and a business unit's users only show names. This script
 * finds out who each entry is, adds checkboxes and "Remove selected", and lets users be added.
 * All entries can be ticked at once; who they are is found out in the background. Only when
 * "Remove selected" needs somebody who is not known yet, its dialog waits for that.
 *
 * A wrong change takes somebody's access away or gives it to the wrong person, so:
 * - an entry is taken for a user only after the user's own page confirmed it; any other entry
 *   is not changed, and the dialog says why;
 * - nothing is saved before the click in the script's own dialog, which names every change;
 * - Marketing Cloud's pages save all roles of a user in one context, or all business units of a
 *   user, at once. So the user's page is read again right before each save, and a user who changed
 *   since the dialog was shown is passed over;
 * - users are saved one after another, and each is read back. What was read decides whether it
 *   worked, not what the page said. When anything else of the user changed, or nothing could be
 *   read back, the whole run stops;
 * - only one run goes on at a time, and nothing is saved without its dialog: when the browser
 *   closes it during a run, the run stops and the dialog comes back with the results.
 *
 * Only Marketing Cloud's own pages are used, with the session of the page: for roles the form of
 * the page "Edit Roles"; for the list of users and for business units a hidden frame with the
 * page itself, in which manage-users-page.js uses the page's own functions.
 */
(() => {
    'use strict';

    const rule = globalThis.sfmcUxToolsManageUsersRule;
    const { clean, DIRECT, REASONS } = rule;
    const here = rule.pageOf(location);
    if (!here) {
        return;
    }
    // the texts in the language of the user, from text.js, the first script of the manifest entry.
    // Without it the English texts are shown as they are written here
    const { t, parts, ready } = globalThis.sfmcUxToolsText ?? {
        t: (english) => english,
        parts: (english) => [english],
        ready: Promise.resolve(),
    };
    // the name of the extension is the same in every language
    const MADE_BY = 'SFMC UX Tools';
    const NAME = 'sfmc-ux-tools-manage-users';
    // on everything this script adds, so that the rules leave it out when they read the page
    const MARK = 'data-sfmc-ux-tools-manage-users';
    // between this script and manage-users-page.js in a hidden frame
    const READY = 'sfmc-ux-tools:manage-users:ready';
    const ASK = 'sfmc-ux-tools:manage-users:ask';
    // between this script and manage-users-shell.js in the Marketing Cloud page
    const ABOUT = 'sfmc-ux-tools:manage-users:about';
    const TOLD = 'sfmc-ux-tools:manage-users:told';
    const SHOWN = 'sfmc-ux-tools:manage-users:shown';
    // milliseconds after which the Marketing Cloud page counts as not listening
    const GIVE_UP = 15_000;
    // milliseconds after which a save that leads to no page counts as lost
    const SAVE_GIVE_UP = 60_000;
    // what came of such a save, and of one whose request failed: it may still be carried out
    const lost = () =>
        t(
            'Marketing Cloud did not answer, so it may still save this. Check this user in Marketing Cloud.',
        );
    // why nothing can be changed without the list of users
    const unreadList = () =>
        t(
            'The list of users could not be read, so nothing can be changed here. Are you still signed in?',
        );
    // milliseconds between two looks how far the list of users is
    const LOOK = 100;
    // said of a user whose save was not sent any more, because the run was stopped
    const stopped = () => t('The run was stopped before this user.');
    // pages of Marketing Cloud that are read at the same time, and such that need a hidden frame
    const READS_AT_ONCE = 6;
    const FRAMES_AT_ONCE = 2;
    const ICON = chrome.runtime.getURL('icons/icon.svg');
    const SHELL = location.hostname.replace(/^members\./i, 'mc.');
    const isShellKnown = top !== globalThis && SHELL !== location.hostname;
    // the picture of the button that opens the page, on both lists, in the toolbar or in its menu
    // "More": its text follows the language of the user, the picture does not
    const OPEN_ICON = ':is(#toolbar1, [id^="menuToolbarOverflow"]) img[src*="view_assignments." i]';
    // the lists: what the address calls one of their items, and the page with its details
    const LISTS = {
        roles: { kind: 'role', details: 'roleDetails' },
        units: { kind: 'unit', details: 'unitDetails' },
        users: { kind: 'user', details: 'userDetails' },
    };
    // the buttons that the details lack: their page, and Marketing Cloud's own picture for them,
    // from the same folder as those of the toolbar
    const USERS = { picture: 'view_assignments.png', name: () => t('Manage Users') };
    const ROLES = { picture: 'manage_roles.png', name: () => t('Manage Roles') };
    const MISSING = {
        roleDetails: [{ page: 'role', ...USERS }],
        unitDetails: [
            { page: 'unitRoles', ...ROLES },
            { page: 'unit', ...USERS },
        ],
        userDetails: [
            { page: 'userContexts', ...ROLES },
            {
                page: 'userUnits',
                picture: 'manage_org.png',
                name: () => t('Manage Business Units'),
            },
        ],
    };
    // the details of a user: the username, where it is shown and where it is edited
    const SHOWN_NAME = '#lblUserName';
    const EDITED_NAME = 'input#UserName';
    // before the username: where users-health.js keeps the id of each user it saw in the list
    const USER_ID = 'sfmc-ux-tools:user-id:';
    // before the encrypted id of a user: the id of the user whose details were opened with it
    const OPENED_ID = 'sfmc-ux-tools:opened-user:';
    const isRole = here.page === 'role';

    /**
     * Creates an element of this script.
     *
     * @param {string} tag name of the element
     * @param {string} [part] what it is, for the stylesheet
     * @param {string} [text] its text
     * @returns {HTMLElement} the element
     */
    function make(tag, part, text) {
        const element = document.createElement(tag);
        element.setAttribute(MARK, part ?? '');
        if (part) {
            element.className = `${NAME}-${part}`;
        }
        if (text !== undefined) {
            element.textContent = text;
        }
        return element;
    }

    /**
     * Creates a button.
     *
     * @param {string} part what it is, for the stylesheet
     * @param {string} text what it says
     * @param {function(): void} act what a click does
     * @returns {HTMLButtonElement} the button
     */
    function button(part, text, act) {
        const made = make('button', part, text);
        made.type = 'button';
        made.addEventListener('click', act);
        return made;
    }

    /**
     * Creates the icon of the extension, with a mouse-over.
     *
     * @param {string} says the name of the extension and what it added there, in one sentence
     * @returns {HTMLImageElement} the icon
     */
    function icon(says) {
        const image = make('img', 'icon');
        image.src = ICON;
        image.alt = MADE_BY;
        image.title = says;
        image.width = 16;
        image.height = 16;
        return image;
    }

    /**
     * Lets only a few of the calls of a function run at the same time.
     *
     * @param {number} most how many
     * @param {function(...unknown): Promise.<unknown>} work the function
     * @returns {function(...unknown): Promise.<unknown>} the same function, whose calls wait for their turn
     */
    function few(most, work) {
        const waiting = [];
        let running = 0;
        const next = () => {
            if (!(running < most && waiting.length)) {
                return;
            }

            running++;
            waiting.shift()();
        };
        return async (...values) => {
            const turn = Promise.withResolvers();
            waiting.push(turn.resolve);
            next();
            await turn.promise;
            try {
                return await work(...values);
            } finally {
                running--;
                next();
            }
        };
    }

    /**
     * Asks the Marketing Cloud page who is signed in and what the roles are called, or, on a list,
     * whether a link is waiting for it.
     *
     * @param {string} [list] on a list: role, user or unit, to be told only about the link
     * @returns {Promise.<object>} what it told; an empty object when it did not answer
     */
    async function askShell(list) {
        if (!isShellKnown) {
            return {};
        }
        const id = crypto.randomUUID();
        const { promise, resolve } = Promise.withResolvers();
        const listen = ({ data, source, origin }) => {
            if (
                source === top &&
                origin === `https://${SHELL}` &&
                data?.type === TOLD &&
                data.id === id
            ) {
                resolve(data);
            }
        };
        addEventListener('message', listen);
        const timer = setTimeout(resolve, GIVE_UP, {});
        top.postMessage({ type: ABOUT, id, list }, `https://${SHELL}`);
        const answer = await promise;
        clearTimeout(timer);
        removeEventListener('message', listen);
        return answer;
    }

    /**
     * Writes the hover of the renamed button.
     *
     * @param {string} was the name Marketing Cloud gave it
     * @returns {string} the hover
     */
    function explain(was) {
        return t(
            'SFMC UX Tools: renamed from “{was}”, because the page it opens now also lets you add and remove users.',
            { was },
        );
    }

    /**
     * On a list: gives the button of the toolbar its new name, whenever the page draws it.
     */
    function rename() {
        const to = t('Manage Users');
        for (const icon of document.querySelectorAll(OPEN_ICON)) {
            // the button: the smallest part around the picture that also holds its text
            let item = icon.parentElement;
            while (item && clean(item.textContent) === '') {
                item = item.parentElement;
            }
            if (!item || item.querySelectorAll('img').length !== 1) {
                continue;
            }
            const walk = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
            while (walk.nextNode()) {
                const was = clean(walk.currentNode.data);
                if (was === '' || was === to) {
                    continue;
                }

                walk.currentNode.data = to;
                (item.closest('.ToolbarItem') ?? item).title = explain(was);
            }
        }
    }

    /**
     * Finds the address of the details that a link names. It throws when they cannot be opened.
     *
     * @param {string} details the page, as the rules know it
     * @param {string} id the id of the role, the user or the business unit
     * @returns {Promise.<string|undefined>} the address; nothing when there is no such item
     */
    async function findDetails(details, id) {
        if (details !== 'userDetails') {
            const page = await read(details, { id });
            for (const link of page.querySelectorAll(':scope #breadcrumb a')) {
                link.remove();
            }
            // seen live: with the id of no role the page is an empty form, whose path has no name
            const path = clean(page.querySelector('#breadcrumb')?.textContent);
            const isThere = path.replaceAll('>', '').trim() !== '';
            return isThere ? rule.addressOf(details, { id }) : undefined;
        }
        // the details of a user are only opened with an encrypted id, which the user's page
        // "Manage Roles" has in the way back at its top
        const page = await read('userContexts', { id });
        const base = new URL(rule.addressOf('userContexts'), location.href);
        for (const link of page.querySelectorAll(':scope #breadcrumb a[href]')) {
            const found = new URL(link.getAttribute('href'), base);
            const encrypted = found.searchParams.get('emid');
            if (
                encrypted &&
                found.origin === location.origin &&
                rule.pageOf(found)?.page === details
            ) {
                sessionStorage.setItem(OPENED_ID + encrypted, id);
                return found.pathname + found.search;
            }
        }
    }

    /**
     * On a list: goes on to the details a link names, when this list was opened by one.
     */
    async function followLink() {
        const { kind, details } = LISTS[here.page];
        const { link } = await askShell(kind);
        if (!link) {
            return;
        }
        let address;
        try {
            address = await findDetails(details, link.id);
        } catch {
            // said below: Marketing Cloud shows an error page for an id it does not know
        }
        if (address) {
            shared.go(address);
            return;
        }
        const note = make(
            'p',
            'notice',
            t(
                'The page this link leads to could not be opened. Maybe it was deleted, or you have no access to it.',
            ),
        );
        note.prepend(icon(t('SFMC UX Tools: tried to follow the link you opened.')));
        document.body.prepend(note);
    }

    /**
     * Reads one of Marketing Cloud's pages. It throws when another page came, such as the login.
     *
     * @param {string} page its name, as the rules know it
     * @param {Object.<string, string>} [query] what it is asked for
     * @returns {Promise.<Document>} the page
     */
    const read = few(READS_AT_ONCE, async (page, query) => {
        const address = rule.addressOf(page, query);
        const response = await fetch(address, { cache: 'no-store', credentials: 'same-origin' });
        const landed = new URL(response.url || address, location.href);
        if (
            !response.ok ||
            landed.origin !== location.origin ||
            landed.pathname.toLowerCase() !== new URL(address, location.href).pathname.toLowerCase()
        ) {
            throw new Error(t('Marketing Cloud did not show the page. Are you still signed in?'));
        }
        return new DOMParser().parseFromString(await response.text(), 'text/html');
    });

    /**
     * Opens a page in a hidden frame and talks to manage-users-page.js there.
     *
     * @param {string} address the address of the page
     * @returns {{next: function(): Promise.<{page: string, ask: function(object): Promise.<object>}>, close: function(): void}} next waits for the page that the frame shows next: users, units, or other for any page without that script
     */
    function openFrame(address) {
        const key = `${NAME}-${crypto.randomUUID()}`;
        const frame = make('iframe', 'frame');
        frame.name = key;
        frame.tabIndex = -1;
        frame.setAttribute('aria-hidden', 'true');
        frame.src = address;
        const arrived = [];
        let waiting;
        // the question that was asked last: without an answer once its page is gone
        let asked;
        const tell = (page) => {
            asked?.({ result: 'unread' });
            const item = {
                page,
                ask: async (ask) => {
                    const { promise, resolve } = Promise.withResolvers();
                    asked = resolve;
                    const { port1, port2 } = new MessageChannel();
                    port1.addEventListener('message', ({ data }) => resolve(data));
                    port1.start();
                    frame.contentWindow.postMessage({ type: ASK, key, ask }, location.origin, [
                        port2,
                    ]);
                    const answer = await promise;
                    port1.close();
                    return answer;
                },
            };
            if (waiting) {
                waiting(item);
                waiting = undefined;
            } else {
                arrived.push(item);
            }
        };
        const listen = ({ source, origin, data }) => {
            if (
                source === frame.contentWindow &&
                origin === location.origin &&
                data?.type === READY &&
                data.key === key &&
                ['users', 'units'].includes(data.page)
            ) {
                tell(data.page);
            }
        };
        addEventListener('message', listen);
        frame.addEventListener('load', () => {
            let page;
            try {
                page = rule.pageOf(frame.contentWindow.location)?.page;
            } catch {
                // a page of another host, such as the login, or one of the browser's own
            }
            if (page !== 'users' && page !== 'userUnits') {
                tell('other');
            }
        });
        document.body.append(frame);
        return {
            next: () => {
                if (arrived.length) {
                    return Promise.resolve(arrived.shift());
                }
                const turn = Promise.withResolvers();
                waiting = turn.resolve;
                return turn.promise;
            },
            close: () => {
                removeEventListener('message', listen);
                frame.remove();
            },
        };
    }

    /**
     * Reads the list of all users, page by page.
     *
     * @param {function(string): void} say takes how far it is
     * @param {string} [wanted] a username: nothing is read any more once it was found
     * @returns {Promise.<{users: object[], isComplete: boolean}>} the users; not complete when fewer came than Marketing Cloud counts
     */
    async function readUsers(say, wanted) {
        const users = new Map();
        const seen = new Set();
        const frame = shared.openFrame(rule.addressOf('users'));
        let count;
        try {
            for (;;) {
                const at = await frame.next();
                const answer = at.page === 'users' ? await at.ask({ act: 'users' }) : undefined;
                // a page that came before: the list did not turn its page
                if (!Array.isArray(answer?.users) || seen.has(answer.index)) {
                    break;
                }
                seen.add(answer.index);
                ({ count } = answer);
                for (const row of answer.users) {
                    const user = rule.userOf(row);
                    if (user) {
                        users.set(user.id, user);
                    }
                }
                say(
                    t('Reading the list of users: {done} of {count} …', {
                        done: users.size,
                        count,
                    }),
                );
                const next = Array.from({ length: answer.pages }, (_, index) => index).find(
                    (index) => !seen.has(index),
                );
                if (
                    next === undefined ||
                    users.size >= count ||
                    (wanted && users.values().some(({ username }) => username === wanted))
                ) {
                    break;
                }
                // the list loads its page anew, which then tells that it is there
                const turned = await at.ask({ act: 'page', index: next });
                if (turned.result !== 'sent') {
                    break;
                }
            }
        } finally {
            frame.close();
        }
        return {
            users: users
                .values()
                .toArray()
                .toSorted((one, other) => one.name.localeCompare(other.name)),
            isComplete: count !== undefined && users.size === count,
        };
    }

    /**
     * Reads the business units of a user in a hidden frame. It throws when they cannot be read.
     *
     * @param {string} user id of the user
     * @returns {Promise.<object>} the state, as the rules know it
     */
    const readUnits = few(FRAMES_AT_ONCE, async (user) => {
        const frame = shared.openFrame(rule.addressOf('userUnits', { id: user }));
        try {
            const at = await frame.next();
            const answer = at.page === 'units' ? await at.ask({ act: 'units' }) : undefined;
            const state = rule.unitsOf(answer?.state);
            if (!state) {
                throw new Error(t('The business units of this user could not be read.'));
            }
            return state;
        } finally {
            frame.close();
        }
    });

    /**
     * Reads the roles of a user in one context. It throws when they cannot be read.
     *
     * @param {string} user id of the user
     * @param {string} where the context
     * @returns {Promise.<object>} the roles, as the rules know them
     */
    async function readRoles(user, where) {
        const roles = rule.rolesOf(await read('userRoles', { id: user, buid: where }));
        if (!roles) {
            throw new Error(t('The roles of this user could not be read.'));
        }
        return roles;
    }

    /**
     * Reads the contexts in which a user can have roles. It throws when they cannot be read.
     *
     * @param {string} user id of the user
     * @returns {Promise.<{id: string, name: string}[]>} the contexts
     */
    async function readContexts(user) {
        const contexts = rule.contextsOf(await read('userContexts', { id: user }));
        if (!contexts) {
            throw new Error(t('The business units of this user could not be read.'));
        }
        return contexts;
    }

    // what the tests replace: how a hidden frame is opened, and the two ways this page is left
    const shared = {
        openFrame,
        reload: () => location.reload(),
        go: (address) => location.assign(address),
    };
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- jsdom can neither load the frames nor leave the page, so the tests replace these functions
    globalThis.sfmcUxToolsManageUsers = shared;

    /**
     * On a list: starts to change it, once the language of the user is known.
     */
    async function startList() {
        await ready;
        rename();
        new MutationObserver(rename).observe(document.body, {
            characterData: true,
            childList: true,
            subtree: true,
        });
        followLink();
    }

    /**
     * On the list of users: only follows a link, once the language of the user is known.
     */
    async function startUsers() {
        await ready;
        followLink();
    }

    /**
     * Reads what the fields of the page hold, as far as the user can see them.
     *
     * @returns {string} the values, to compare them with those of another moment
     */
    const filledIn = () =>
        JSON.stringify(
            [...document.querySelectorAll('input:not([type="hidden"]), select, textarea')].map(
                ({ value, checked }) => [value, checked],
            ),
        );

    /**
     * Puts the added buttons at the end of the toolbar, or in a row of their own below it when the
     * window is too narrow: the page cuts off what does not fit.
     */
    function placeTools() {
        const links = [...document.querySelectorAll(`.${NAME}-tool`)];
        const last = [...document.querySelectorAll('#toolbar1 .ToolbarItem')].at(-1);
        if (!last || links.length === 0) {
            return;
        }
        for (const holder of document.querySelectorAll(`.${NAME}-tool-cell, .${NAME}-tool-row`)) {
            holder.remove();
        }
        const cells = links.map((link) => {
            const cell = make('td', 'tool-cell');
            cell.append(link);
            return cell;
        });
        last.after(...cells);
        if (cells.at(-1).getBoundingClientRect().right <= document.documentElement.clientWidth) {
            return;
        }
        for (const cell of cells) {
            cell.remove();
        }
        const row = make('div', 'tool-row');
        row.append(...links);
        document.querySelector('#toolbar1').after(row);
    }

    /**
     * On the details of a role, a business unit or a user: adds the buttons to the toolbar once it
     * is there, and again when the page draws it anew.
     */
    function addMissing() {
        const last = [...document.querySelectorAll('#toolbar1 .ToolbarItem')].at(-1);
        const source = last?.querySelector('img')?.src;
        if (!source || document.querySelector(`.${NAME}-tool`)) {
            return;
        }
        const before = filledIn();
        const links = MISSING[here.page].map(({ page, picture, name }) => {
            const link = make('a', 'tool');
            link.href = rule.addressOf(page, { id: here.id });
            link.title = t(
                'SFMC UX Tools: added this button. It opens the same page as the button in the list.',
            );
            const image = make('img');
            image.src = new URL(picture, source).href;
            image.alt = '';
            link.append(image, name());
            link.addEventListener('click', (event) => {
                // the browser asks before what was typed is lost; a new tab loses nothing
                if (!(event.ctrlKey || event.metaKey || event.shiftKey) && filledIn() !== before) {
                    addEventListener('beforeunload', stay, { once: true });
                }
            });
            return link;
        });
        const row = make('div', 'tool-row');
        row.append(...links);
        document.querySelector('#toolbar1').after(row);
        placeTools();
    }

    /**
     * Finds the id of a user by the username.
     *
     * @param {string} username the username
     * @returns {Promise.<string|undefined>} the id; nothing when it is not found
     */
    async function idOf(username) {
        const kept = sessionStorage.getItem(USER_ID + username);
        if (rule.isNumber(kept)) {
            return kept;
        }
        // not opened from the list: it is read in the background
        const { users } = await readUsers(() => {}, username);
        return users.find((user) => user.username === username)?.id;
    }

    /**
     * On the details of a user: finds out the id of the user, which the other pages are asked for.
     * This page only has the username, and the id in a form that nothing else understands.
     *
     * While a user is edited, the username can be that of somebody else: when a changed one is
     * refused, the page comes back with it, at the same address. So there only the id counts that
     * was found when that address was opened first.
     *
     * @returns {Promise.<string|undefined>} the id; nothing for a new user, or when it is not found
     */
    async function findUserId() {
        const encrypted = new URLSearchParams(location.search).get('emid');
        if (!encrypted) {
            return;
        }
        const key = OPENED_ID + encrypted;
        const first = sessionStorage.getItem(key);
        if (first) {
            return first;
        }
        const shown = clean(document.querySelector(SHOWN_NAME)?.textContent);
        if (shown) {
            return idOf(shown);
        }
        const username = clean(document.querySelector(EDITED_NAME)?.defaultValue);
        if (first !== null || !username) {
            return;
        }
        // until it is found, nothing is known: the page may come back before
        sessionStorage.setItem(key, '');
        const id = await idOf(username);
        sessionStorage.setItem(key, id ?? '');
        return id;
    }

    /**
     * On the details of a role, a business unit or a user: starts once the language of the user is known.
     */
    async function startDetails() {
        await ready;
        if (here.page === 'userDetails') {
            here.id = await findUserId();
            if (!here.id) {
                return;
            }
        }
        if (isShellKnown) {
            const { kind } = Object.values(LISTS).find(({ details }) => details === here.page);
            top.postMessage({ type: SHOWN, page: kind, id: here.id }, `https://${SHELL}`);
        }
        new ResizeObserver(placeTools).observe(document.documentElement);
        addMissing();
        new MutationObserver(addMissing).observe(document.body, { childList: true, subtree: true });
    }

    if (here.page === 'users') {
        // not in the hidden frames in which this script reads the list
        if (!name.startsWith(NAME)) {
            startUsers();
        }
        return;
    }
    if (!isRole && here.page !== 'unit') {
        if (Object.hasOwn(MISSING, here.page)) {
            startDetails();
        } else if (Object.hasOwn(LISTS, here.page)) {
            startList();
        }
        return;
    }

    // what was read of this account: its users, who is signed in, and the names
    let users = [];
    let isComplete = false;
    let own = new Set();
    // the name of this business unit, once the tree of a user told it; isRead once one was read
    let ownUnit = {};
    let roleName;
    const entries = rule.entriesOf(document, here.page);
    // those that stand for users: the page of a role also lists business units
    const people = entries.filter((entry) => entry.section !== 'units');
    // entries with the same text in the same list can only be told apart together
    const groups = Map.groupBy(people, groupOf)
        .values()
        .map((members) => ({ members }))
        .toArray();
    // the users picked to be added
    const pending = [];

    const bar = make('div', 'bar');
    const status = make('p', 'status');
    status.setAttribute('role', 'status');
    // how far the list of users is, and the drawing of those who can be added
    let reading = '';
    let drawOptions;
    // why there are no users
    let unread;
    const remove = button('button', undefined, () => {
        propose(
            people
                .filter((entry) => entry.box.checked)
                .map((entry) => ({ action: 'remove', entry })),
        );
    });
    const add = button('button', undefined, () => {
        panel.hidden = !panel.hidden;
        if (!panel.hidden) {
            panel.querySelector('input').focus();
        }
    });
    const all = make('input', 'check');
    const panel = make('div', 'panel');

    /**
     * Writes who a user is: names repeat, so the username or the email comes with it.
     *
     * @param {object} user the user
     * @returns {string} the text
     */
    const told = (user) => user.username || user.email || `ID ${user.id}`;

    /**
     * Writes the name of a user with what tells the user from others of that name.
     *
     * @param {object} user the user
     * @returns {HTMLElement} the text
     */
    function person(user) {
        const who = make('span', 'person');
        who.append(make('strong', undefined, user.name), ` (${told(user)})`);
        who.title = [user.username, user.email, `ID ${user.id}`].filter(Boolean).join('\n');
        if (user.isApp) {
            const badge = make('span', 'badge', t('installed package'));
            badge.title = t(
                'SFMC UX Tools: this user belongs to an installed package, going by its name. A change can stop an integration.',
            );
            who.append(' ', badge);
        }
        if (!user.isEnabled) {
            who.classList.add(`${NAME}-off`);
            who.title += `\n${t('This user is disabled.')}`;
        }
        return who;
    }

    /**
     * Names this role or this business unit, as what somebody is added to or removed from.
     *
     * @returns {string} the text
     */
    function titled() {
        if (isRole) {
            return roleName ? t('the role {name}', { name: roleName }) : t('this role');
        }
        if (ownUnit.name) {
            return `${ownUnit.name} (MID ${here.id})`;
        }
        return ownUnit.isRead
            ? t('the business unit with the MID {mid}', { mid: here.id })
            : t('this business unit');
    }

    /**
     * Writes where a change takes place.
     *
     * @param {{where?: string, whereName?: string}} change the change
     * @returns {string} the text
     */
    function place({ where, whereName }) {
        if (!isRole) {
            return titled();
        }
        return where === DIRECT
            ? t('{title}, directly (all business units of the user)', { title: titled() })
            : t('{title}, only in the business unit {unit} (MID {mid})', {
                  title: titled(),
                  unit: whereName,
                  mid: where,
              });
    }

    /**
     * Brings the buttons in step with what is ticked.
     */
    function count() {
        const ticked = people.filter((entry) => entry.box.checked).length;
        remove.textContent = t('Remove selected ({count})', { count: ticked });
        remove.disabled = ticked === 0;
        all.disabled = people.every((entry) => isApp(entry));
        all.checked = !all.disabled && people.every((entry) => isApp(entry) || entry.box.checked);
    }

    /**
     * Says what entries must have in common to be told apart together.
     *
     * @param {{section: string|undefined, text: string}} entry the entry
     * @returns {string} the list and the text
     */
    function groupOf({ section, text }) {
        return `${section} ${text}`;
    }

    /**
     * Says whether an entry is the user of an installed package, also before it is known who it is.
     *
     * @param {{user?: object, text: string}} entry the entry
     * @returns {boolean} true when it is, going by the name
     */
    function isApp(entry) {
        return entry.user?.isApp ?? rule.isAppEntry(entry);
    }

    /**
     * Puts the checkbox in front of an entry.
     *
     * @param {object} entry the entry
     */
    function addBox(entry) {
        const box = make('input', 'check');
        box.type = 'checkbox';
        box.title = t('Select for “Remove selected” (SFMC UX Tools)');
        box.setAttribute('aria-label', t('Select {name}', { name: entry.text }));
        box.addEventListener('change', count);
        entry.box = box;
        entry.element.classList.add(`${NAME}-entry`);
        entry.element.prepend(box);
    }

    /**
     * Shows on an entry who it is.
     *
     * @param {{element: Element, user?: object}} entry the entry; without a user it stays as it is
     */
    function show({ element, user }) {
        if (!user) {
            return;
        }
        const said = make('span', 'said', ` ${told(user)}`);
        said.title = t(
            'SFMC UX Tools: the user’s own page confirmed that this is the user with the ID {id}.',
            { id: user.id },
        );
        for (const badge of person(user).querySelectorAll(`.${CSS.escape(NAME)}-badge`)) {
            said.append(' ', badge);
        }
        if (!user.isEnabled) {
            element.classList.add(`${NAME}-off`);
            element.title = t('SFMC UX Tools: this user is disabled.');
        }
        element.append(said);
    }

    /**
     * Reads the business units of a user for the dialog: the fast way if the page allows it. Before
     * a save they are read again from the page's controls.
     *
     * @param {string} user id of the user
     * @returns {Promise.<object>} the state, as the rules know it
     */
    async function glanceUnits(user) {
        return rule.unitsIn(await read('userUnits', { id: user })) ?? (await readUnits(user));
    }

    /**
     * Asks the page of a user whether the user is what an entry says.
     *
     * @param {{user: object, unitName?: string}} candidate the user, and the business unit by name
     * @param {string} section the list of the entry
     * @returns {Promise.<object[]>} one answer, or one for each business unit of that name
     */
    async function confirmOne({ user, unitName }, section) {
        try {
            if (section === 'unit') {
                const state = await glanceUnits(user.id);
                ownUnit = unitOf(state);
                return [
                    {
                        user,
                        state,
                        isConfirmed: state.checked.includes(here.id),
                    },
                ];
            }
            const contexts =
                section === 'direct'
                    ? [{ id: DIRECT }]
                    : (await readContexts(user.id)).filter(
                          ({ id, name }) => id !== DIRECT && name === unitName,
                      );
            return await Promise.all(
                contexts.map(async ({ id, name }) => {
                    const { ticked } = await readRoles(user.id, id);
                    return {
                        user,
                        where: id,
                        whereName: name,
                        isConfirmed: ticked.includes(here.id),
                    };
                }),
            );
        } catch {
            return [{ user, isConfirmed: false, isUnread: true }];
        }
    }

    /**
     * Reads the name of this business unit from the tree of a user.
     *
     * @param {{units: {id: string, name: string}[]}} state the business units of a user
     * @returns {{name?: string, isRead: boolean}} the name, if the tree has it
     */
    function unitOf(state) {
        return { name: state.units.find(({ id }) => id === here.id)?.name, isRead: true };
    }

    /**
     * Finds out who the entries of a group are, once, and shows it.
     *
     * @param {{members: object[], isKnown?: Promise.<void>}} group the entries
     * @returns {Promise.<void>} settled once it is known; each entry then has a user, or a reason
     */
    function find(group) {
        group.isKnown ??= (async () => {
            await isLoaded;
            const { members } = group;
            const [{ section, text }] = members;
            let settled;
            if (section === undefined) {
                settled = { reason: t('The lists of this page were not recognised.') };
            } else if (users.length === 0) {
                settled = { reason: unreadList() };
            } else {
                const checked = await Promise.all(
                    rule
                        .candidatesOf({ text, section }, users)
                        .map((candidate) => confirmOne(candidate, section)),
                );
                settled = rule.settle(members.length, checked.flat());
            }
            for (const [index, entry] of members.entries()) {
                const { user, where, whereName, state } = settled.found?.[index] ?? {};
                Object.assign(entry, { user, where, whereName, state, reason: settled.reason });
                show(entry);
            }
        })();
        return group.isKnown;
    }

    /**
     * Finds out who the entries of removals are, before those that are read in the background.
     *
     * @param {object[]} changes the removals; each gets the user, and the state if it is known
     * @param {function(string): void} say takes how far it is
     */
    async function identify(changes, say) {
        const keys = new Set(changes.map(({ entry }) => groupOf(entry)));
        // the last administrator is known only when all the others are
        const needed =
            isRole && rule.isAdministrator(roleName)
                ? groups
                : groups.filter(({ members }) => keys.has(groupOf(members[0])));
        let done = 0;
        const tell = () =>
            say(
                t('Finding out who these users are: {done} of {count} …', {
                    done,
                    count: needed.length,
                }),
            );
        tell();
        await Promise.all(
            needed.map(async (group) => {
                await find(group);
                done++;
                tell();
            }),
        );
        for (const change of changes) {
            const { user, where, whereName, state, reason } = change.entry;
            Object.assign(change, { user, where, whereName, state, refused: reason });
        }
    }

    /**
     * Reads everything that decides about a change, from the user's own pages.
     *
     * @param {object} change the change
     * @param {function(string): Promise.<object>} [readState] how the business units of the user are read
     * @returns {Promise.<{state: object, refused: string|undefined}>} what the pages say now, and why the change is refused, if it is
     */
    async function inspect(change, readState = readUnits) {
        const { user, where, action, target } = change;
        if (isRole) {
            const contexts = await readContexts(user.id);
            if (contexts.every(({ id }) => id !== where)) {
                return { state: { contexts }, refused: REASONS.noContext };
            }
            const state = { ...(await readRoles(user.id, where)), contexts };
            const why = rule.refusedRole({ action, role: here.id, where }, state);
            if (why) {
                return { state, refused: why };
            }
            state.twice = await readTwice(user.id, where, state.ticked);
            return {
                state,
                refused: state.twice.length
                    ? rule.refusedNames(change, contexts, users, isComplete)
                    : undefined,
            };
        }
        const state = await readState(user.id);
        ownUnit = unitOf(state);
        return { state, refused: rule.refusedUnit({ action, unit: here.id, target }, state) };
    }

    /**
     * Reads the roles of a user in all contexts but one, as far as the user's page can save them.
     *
     * @param {string} user id of the user
     * @param {{id: string}[]} contexts all contexts of the user
     * @param {string} where the context that is left out
     * @returns {Promise.<string[]>} each as context and role
     */
    async function readElsewhere(user, contexts, where) {
        const held = await Promise.all(
            contexts
                .filter(({ id }) => id !== where)
                .map(async ({ id }) => {
                    const { ticked, fixed } = await readRoles(user, id);
                    return ticked
                        .filter((role) => !fixed.includes(role))
                        .map((role) => `${id} ${role}`);
                }),
        );
        return held.flat();
    }

    /**
     * Lists the roles ticked in a business unit that the user also holds in all business units.
     * The user's page cannot tell whether the user has such a role in this business unit by
     * itself as well: a role held in all of them is ticked in each of them too (seen live).
     *
     * @param {string} user id of the user
     * @param {string} where the context
     * @param {string[]} ticked the roles ticked there
     * @returns {Promise.<string[]>} the ids of the roles; none for the context of all business units
     */
    async function readTwice(user, where, ticked) {
        if (where === DIRECT || ticked.length === 0) {
            return [];
        }
        const direct = await readRoles(user, DIRECT);
        return ticked.filter((role) => direct.ticked.includes(role));
    }

    /**
     * Says whether a user has a role, held in all business units, in one of them by itself too.
     *
     * @param {string} role id of the role
     * @param {{name: string}} user the user, whose name rule.refusedNames() found to be certain
     * @param {string} unitName name of the business unit
     * @returns {Promise.<boolean>} whether the role's own page lists the user there. It throws when that page cannot be read
     */
    async function isHeldInUnit(role, user, unitName) {
        const list = rule.entriesOf(await read('role', { id: role }), 'role');
        if (list.some(({ section }) => section === undefined)) {
            throw new Error(t('The page of a role of this user could not be read.'));
        }
        const entry = rule.entryInUnit(user, unitName);
        return list.some(({ section, text }) => section === 'inUnit' && text === entry);
    }

    /**
     * Lists the roles, of those held in all business units, that a user has in one of them by
     * itself too. Seen live: such a role must be saved along with the others, or it is gone
     * there. The rest must be left out: saved as they are ticked, they would stay in this
     * business unit even after they are removed everywhere.
     * The roles' pages have names only, so the user must still have the name. The user's own page
     * tells it: a role's list of those who hold it in all business units leaves out disabled
     * users (seen live).
     *
     * @param {{user: {name: string}, where: string}} change the change
     * @param {{twice: string[], contexts: {id: string, name: string}[]}} state what was read before the save
     * @returns {Promise.<string[]>} the ids of the roles. It throws when the user has another name by now
     */
    async function readAlone({ user, where }, { twice, contexts }) {
        if (twice.length === 0) {
            return [];
        }
        if (rule.nameOf(await read('userContexts', { id: user.id })) !== user.name) {
            throw new Error(t('This user has another name by now. Load this page again.'));
        }
        const unitName = contexts.find(({ id }) => id === where).name;
        const found = await Promise.all(
            twice.map(async (role) => ({ role, isOwn: await isHeldInUnit(role, user, unitName) })),
        );
        return found.filter(({ isOwn }) => isOwn).map(({ role }) => role);
    }

    /**
     * Says whether two readings of a user agree in everything a save sends.
     *
     * @param {object} one a state
     * @param {object} other another state
     * @returns {boolean} true when they do
     */
    function isSameState(one, other) {
        return isRole
            ? rule.isSame(one.ticked, other.ticked)
            : one.standard === other.standard && rule.isSame(one.checked, other.checked);
    }

    /**
     * Compares what a user had before a save with what the user has after it.
     *
     * @param {object} before the state before
     * @param {object} after the state after
     * @param {{action: string, where?: string, target?: string}} change the change
     * @returns {{isDone: boolean, others: string[]}} whether the change is there, and what else changed
     */
    function compare(before, after, { action, where: changed, target }) {
        const held = (state) => (isRole ? state.ticked : state.checked);
        const others = rule
            .differences(held(before), held(after))
            .filter((id) => id !== here.id && id !== target)
            .map((id) => (isRole ? nameOfRole(id) : nameOfUnit(after, id)));
        if (isRole) {
            others.push(
                ...rule
                    .differences(before.elsewhere, after.elsewhere)
                    .map((item) => item.split(' ', 2))
                    // a role for all business units comes and goes in each of them
                    .filter(([, role]) => changed !== DIRECT || role !== here.id)
                    .map(([where, role]) => {
                        const name = after.contexts.find(({ id }) => id === where)?.name ?? where;
                        return where === DIRECT
                            ? t('role {name} (directly)', { name: labelOfRole(role) })
                            : `${nameOfRole(role)} (${name})`;
                    }),
                ...rule
                    .differences(before.alone, after.alone)
                    .filter((role) => role !== here.id)
                    .map((role) =>
                        t(
                            after.alone.includes(role)
                                ? 'role {name} (now also assigned in this business unit by itself)'
                                : 'role {name} (no longer assigned in this business unit by itself)',
                            { name: labelOfRole(role) },
                        ),
                    ),
            );
        } else if (before.standard !== after.standard && after.standard !== target) {
            others.push(
                t('default business unit, now {unit}', {
                    unit: nameOfUnit(after, after.standard),
                }),
            );
        }
        // a role held in all business units stays ticked in each of them, whatever was saved
        const isHeld = (before.twice?.includes(here.id) ? after.alone : held(after)).includes(
            here.id,
        );
        // a new default business unit is there only when the user is in it as well
        const isMoved =
            !target || (after.standard === target && after.checked.includes(target) && !isHeld);
        if (!isMoved && before.standard !== after.standard && others.length === 0) {
            others.push(
                t('default business unit, now {unit}', {
                    unit: nameOfUnit(after, after.standard),
                }),
            );
        }
        return { isDone: isMoved && (action === 'add' ? isHeld : !isHeld), others };
    }

    let roleNames = new Map();
    /**
     * Gives the name of a role.
     *
     * @param {string} id its id
     * @returns {string} its name, or its id when that is not known
     */
    const labelOfRole = (id) => roleNames.get(id) ?? id;
    /**
     * Names a role.
     *
     * @param {string} id its id
     * @returns {string} "role" and its name
     */
    const nameOfRole = (id) => t('role {name}', { name: labelOfRole(id) });
    /**
     * Names a business unit.
     *
     * @param {object} state the business units of a user
     * @param {string} id its id
     * @returns {string} its name and MID
     */
    const nameOfUnit = (state, id) => {
        const name = state.units.find((item) => item.id === id)?.name;
        return name ? `${name} (MID ${id})` : t('business unit (MID {mid})', { mid: id });
    };

    /**
     * Saves one role of a user: posts the form of the page that was just read, with one box
     * changed, as the page's own Save does, but without the roles that are ticked there only
     * because the user holds them in all business units.
     *
     * @param {object} change the change
     * @param {{form: HTMLFormElement, boxes: Map.<string, HTMLInputElement>, twice: string[], alone: string[]}} state the page, and what readTwice() and readAlone() told
     */
    async function saveRole(change, { form, boxes, twice, alone }) {
        const { user, where, action } = change;
        for (const role of rule.differences(twice, alone)) {
            boxes.get(role).checked = false;
        }
        boxes.get(here.id).checked = action === 'add';
        const body = new URLSearchParams(new FormData(form));
        body.set('__EVENTTARGET', '__Page');
        body.set('__EVENTARGUMENT', 'save');
        // whatever is answered, the pages are read again and decide
        await fetch(rule.addressOf('userRoles', { id: user.id, buid: where }), {
            method: 'POST',
            credentials: 'same-origin',
            body,
        });
    }

    /**
     * Saves one business unit of a user in a hidden frame, with the page's own functions.
     *
     * @param {object} change the change
     * @param {{standard: string, checked: string[]}} state what the page showed right before
     * @param {function(): boolean} isWanted false once the dialog is closed
     * @returns {Promise.<string|undefined>} why nothing was sent; nothing when it was
     */
    async function saveUnit(change, { standard, checked }, isWanted) {
        const { user, action, target } = change;
        const frame = shared.openFrame(rule.addressOf('userUnits', { id: user.id }));
        try {
            const at = await frame.next();
            if (!isWanted()) {
                return stopped();
            }
            const answer =
                at.page === 'units'
                    ? await at.ask({
                          act: 'save',
                          user: user.id,
                          unit: here.id,
                          isWanted: action === 'add',
                          target,
                          standard,
                          checked,
                      })
                    : undefined;
            if (answer?.result === 'changed') {
                return t('It changed since you confirmed.');
            }
            if (answer?.result === 'refused') {
                return t('Marketing Cloud’s page did not take the change.');
            }
            // "unread" may also mean that the page was gone before its answer came: what was
            // saved is read again in any case
            if (answer?.result === 'sent') {
                const { promise, resolve: expire } = Promise.withResolvers();
                const late = lost();
                const timer = setTimeout(expire, SAVE_GIVE_UP, late);
                const landed = await Promise.race([frame.next(), promise]);
                clearTimeout(timer);
                return landed === late ? late : undefined;
            }
        } finally {
            frame.close();
        }
    }

    /**
     * Says that a user keeps the role a change takes away in one business unit, because the user
     * has it for all of them as well.
     *
     * @param {{action: string, user: {isEnabled: boolean}}} change the change
     * @param {{twice?: string[]}} state what was read before the save
     * @returns {string|undefined} the text; nothing when the user does not keep it
     */
    function toldKept({ action, user }, { twice }) {
        if (action !== 'remove' || !twice?.includes(here.id)) {
            return;
        }
        const kept = t('The user has this role for all business units too, and keeps that.');
        return user.isEnabled
            ? kept
            : `${kept} ${t('Marketing Cloud does not list this here for disabled users. You can change it on the user’s own page.')}`;
    }

    /**
     * Carries out one change.
     *
     * @param {object} change the change, with the state that was confirmed
     * @param {function(): boolean} isWanted false once the dialog is closed: nothing is sent any more
     * @returns {Promise.<{state: string, said?: string}>} done, skipped, failed, or stop when the run must not go on
     */
    async function carryOut(change, isWanted) {
        let before;
        try {
            const { state, refused } = await inspect(change);
            if (refused) {
                return { state: 'skipped', said: refused };
            }
            if (!isSameState(change.state, state)) {
                return { state: 'skipped', said: t('It changed since you confirmed.') };
            }
            if (change.isLastChecked && !(await isAdministratorLeft(change))) {
                return { state: 'skipped', said: REASONS.lastAdministrator };
            }
            before = state;
            if (isRole) {
                before.elsewhere = await readElsewhere(
                    change.user.id,
                    state.contexts,
                    change.where,
                );
                before.alone = await readAlone(change, state);
                // the form that is sent is the one that was loaded last
                const fresh = await readRoles(change.user.id, change.where);
                if (!isSameState(before, fresh)) {
                    return { state: 'skipped', said: t('It changed since you confirmed.') };
                }
                before = { ...before, ...fresh };
            }
        } catch (ex) {
            return { state: 'skipped', said: ex.message };
        }
        // without the dialog nobody sees what happens
        if (!isWanted()) {
            return { state: 'skipped', said: stopped() };
        }
        let problem;
        try {
            problem = await (isRole
                ? saveRole(change, before)
                : saveUnit(change, before, isWanted));
        } catch {
            problem = lost();
        }
        if (problem === stopped()) {
            return { state: 'skipped', said: stopped() };
        }
        let after;
        try {
            if (isRole) {
                const contexts = await readContexts(change.user.id);
                after = {
                    ...(await readRoles(change.user.id, change.where)),
                    contexts,
                    elsewhere: await readElsewhere(change.user.id, contexts, change.where),
                    alone: await readAlone(change, before),
                };
            } else {
                after = await readUnits(change.user.id);
            }
        } catch {
            return {
                state: 'stop',
                said: t(
                    'It could not be read back, so it is not known what was saved. Check this user in Marketing Cloud.',
                ),
            };
        }
        const { isDone, others } = compare(before, after, change);
        if (others.length) {
            return {
                state: 'stop',
                said: t(
                    'Something else of this user changed as well: {changes}. Check this user in Marketing Cloud.',
                    { changes: others.join(', ') },
                ),
            };
        }
        if (!isDone && problem === lost()) {
            return { state: 'stop', said: problem };
        }
        if (!isDone) {
            return { state: 'failed', said: problem ?? t('Marketing Cloud did not save it.') };
        }
        const left =
            isRole && change.action === 'remove' && change.where === DIRECT
                ? after.contexts.filter(({ id }) => after.elsewhere.includes(`${id} ${here.id}`))
                : [];
        return {
            state: 'done',
            said: left.length
                ? t('The user still has this role in: {units}.', {
                      units: left.map(({ name }) => name).join(', '),
                  })
                : toldKept(change, before),
        };
    }

    /**
     * Counts the entries that read the same in the same list.
     *
     * @param {{section: string, text: string}[]} list the entries
     * @param {{section: string, text: string}} item one of them
     * @returns {number} how many there are
     */
    const alike = (list, item) =>
        list.filter(({ section, text }) => section === item.section && text === item.text).length;

    /**
     * Reads the page of the role again and says whether an administrator is left without the
     * entry of a change.
     *
     * @param {object} change the removal
     * @returns {Promise.<boolean>} true when one is
     */
    async function isAdministratorLeft(change) {
        const { entry } = change;
        const now = rule.entriesOf(await read('role', { id: here.id }), 'role');
        const known = entries.filter((item) => !item.isRemoved);
        // of several entries with the same text, nobody can tell which one went
        const isThere = (item) => alike(now, item) >= alike(known, item);
        return rule.isHeldByOthers(
            entry,
            entries.filter((item) => item !== entry && !item.isRemoved && isThere(item)),
        );
    }

    // whether a dialog is open or a run goes on: there is never a second one
    let isTaken = false;

    /**
     * Has the browser ask before the page is left: while users are being saved, or when something
     * was changed in the details of a role or a business unit.
     *
     * @param {Event} event the page is about to be left
     */
    function stay(event) {
        event.preventDefault();
    }

    /**
     * Builds a list of changes.
     *
     * @param {object[]} changes the changes
     * @param {function(object): string|undefined} [say] what is said about each
     * @returns {HTMLElement} the list
     */
    function listed(changes, say) {
        const list = make('ul', 'list');
        for (const change of changes) {
            const item = make('li');
            // one sentence with the user as a part of it, so that each language can order it its way
            item.append(
                ...parts(
                    change.action === 'add'
                        ? 'Add {person} to {place}'
                        : 'Remove {person} from {place}',
                    {
                        person: change.user
                            ? person(change.user)
                            : make('strong', undefined, change.entry.text),
                        place: change.user ? place(change) : titled(),
                    },
                ),
            );
            if (change.target) {
                const { state, target } = change;
                item.append(
                    t(
                        state.checked.includes(target)
                            ? '. New default business unit: {unit}'
                            : '. New default business unit: {unit}, which the user is added to',
                        { unit: nameOfUnit(state, target) },
                    ),
                );
            }
            const said = say?.(change);
            if (said) {
                item.append('. ', make('span', 'why', said));
            }
            list.append(item);
        }
        return list;
    }

    /**
     * Builds the choice of the new default business unit for users who lose theirs.
     *
     * @param {object[]} moved the changes of these users
     * @param {function(): void} check called once one was chosen
     * @returns {HTMLElement} the choice, with what it is about
     */
    function chooseDefault(moved, check) {
        const part = make('div', 'move');
        const select = make('select', 'where');
        const [{ state }, ...more] = moved;
        // what every one of them can get
        const units = rule
            .targetsOf(here.id, state)
            .filter(({ id }) =>
                more.every((change) =>
                    rule.targetsOf(here.id, change.state).some((unit) => unit.id === id),
                ),
            )
            .toSorted((one, other) => one.name.localeCompare(other.name));
        select.append(
            new Option(t('Choose a business unit …'), ''),
            ...units.map(({ id }) => new Option(nameOfUnit(state, id), id)),
        );
        select.addEventListener('change', () => {
            for (const change of moved) {
                change.target = select.value || undefined;
            }
            check();
        });
        const label = make(
            'label',
            undefined,
            t(
                moved.length === 1
                    ? '{title, select, named {{unit}} mid {the business unit with the MID {mid}} other {this business unit}} is the default business unit of {user}. New default business unit:'
                    : '{title, select, named {{unit}} mid {the business unit with the MID {mid}} other {this business unit}} is the default business unit of {count} of these users. New default business unit for all {count}:',
                {
                    title: ownUnit.name ? 'named' : ownUnit.isRead ? 'mid' : 'unread',
                    unit: titled(),
                    mid: here.id,
                    user: moved[0].user.name,
                    count: moved.length,
                },
            ),
        );
        label.append(select);
        part.append(
            label,
            make('p', 'note', t('Whoever is not in that business unit yet is added to it.')),
        );
        return part;
    }

    /**
     * Opens the dialog for changes: reads every user, lists what will be changed and what will
     * not, and saves only after the click on its button.
     *
     * @param {object[]} wanted the changes
     */
    async function propose(wanted) {
        if (isTaken || wanted.length === 0) {
            return;
        }
        isTaken = true;
        const box = make('dialog', 'dialog');
        let isBusy = false;
        let isChanged = false;
        const heading = make('div', 'head');
        heading.append(
            make(
                'h2',
                undefined,
                t(isRole ? 'Change role assignments' : 'Change business unit users'),
            ),
            icon(t('SFMC UX Tools: added this dialog, which asks before anything is saved.')),
            make('span', 'by', MADE_BY),
        );
        const body = make('div', 'body');
        const buttons = make('div', 'buttons');
        box.append(heading, body, buttons);
        const close = () => box.close();
        const isShown = () => box.open;
        box.addEventListener('cancel', (event) => {
            if (isBusy) {
                event.preventDefault();
            }
        });
        box.addEventListener('close', () => {
            // the browser lets a page keep Esc from closing a dialog only once: during a run it
            // comes back at the end, and may be back already when this is told
            if (isBusy || box.open) {
                return;
            }
            box.remove();
            isTaken = false;
            // the lists of the page are out of date
            if (isChanged) {
                shared.reload();
            }
        });
        const progress = make('p', 'progress');
        progress.setAttribute('role', 'status');
        body.append(progress);
        buttons.append(button('cancel', t('Cancel'), close));
        document.body.append(box);
        box.showModal();

        const say = (text) => {
            progress.textContent = text;
        };
        const removals = wanted.filter(({ action }) => action === 'remove');
        if (removals.length) {
            // known already, or read now: the dialog waits only for those who were ticked
            let isRead = false;
            const follow = () => {
                if (isRead || !box.isConnected) {
                    return;
                }

                say(reading);
                setTimeout(follow, LOOK);
            };
            follow();
            await isLoaded;
            isRead = true;
            await identify(removals, say);
        }
        let done = 0;
        await Promise.all(
            wanted.map(async (change) => {
                if (!change.refused) {
                    try {
                        const { state } = change;
                        const found = await inspect(
                            change,
                            state ? () => Promise.resolve(state) : glanceUnits,
                        );
                        change.state = found.state;
                        change.refused = found.refused;
                    } catch (ex) {
                        change.refused = ex.message;
                    }
                }
                done++;
                say(
                    t('Reading what these users have: {done} of {count} …', {
                        done,
                        count: wanted.length,
                    }),
                );
            }),
        );
        if (!box.isConnected) {
            return;
        }
        const allowed = [];
        const refused = [];
        for (const change of wanted) {
            const isRemoval = change.action === 'remove';
            change.isLastChecked = isRole && isRemoval && rule.isAdministrator(roleName);
            if (isRemoval && change.user && (own.size === 0 || own.has(change.user.id))) {
                change.refused = own.size ? REASONS.own : REASONS.ownUnknown;
            }
            if (
                !change.refused &&
                change.isLastChecked &&
                !rule.isHeldByOthers(
                    change.entry,
                    entries.filter(
                        (entry) =>
                            entry !== change.entry && allowed.every((item) => item.entry !== entry),
                    ),
                )
            ) {
                change.refused = REASONS.lastAdministrator;
            }
            (change.refused ? refused : allowed).push(change);
        }
        body.replaceChildren();
        const save = button(
            'save',
            t('{count, plural, one {Save # change} other {Save # changes}}', {
                count: allowed.length,
            }),
            run,
        );
        const moved = isRole
            ? []
            : allowed.filter(
                  ({ action, state }) => action === 'remove' && state.standard === here.id,
              );
        if (moved.length) {
            save.disabled = true;
            save.title = t('Choose the new default business unit first.');
            let list = listed(moved);
            body.append(
                make(
                    'h3',
                    undefined,
                    t('Need a new default business unit ({count})', { count: moved.length }),
                ),
                chooseDefault(moved, () => {
                    const drawn = listed(moved);
                    list.replaceWith(drawn);
                    list = drawn;
                    save.disabled = moved.some(({ target }) => !target);
                    save.title = '';
                }),
                list,
            );
        }
        const others = allowed.filter((change) => !moved.includes(change));
        if (others.length) {
            body.append(
                make('h3', undefined, t('Will be changed ({count})', { count: others.length })),
                listed(others, (change) => toldKept(change, change.state)),
            );
        }
        if (refused.length) {
            body.append(
                make(
                    'h3',
                    undefined,
                    t('Will not be changed ({count})', { count: refused.length }),
                ),
                listed(refused, (change) => change.refused),
            );
        }
        if (allowed.length === 0) {
            buttons.replaceChildren(button('cancel', t('Close'), close));
            return;
        }
        body.append(
            make(
                'p',
                'note',
                t(
                    'Users are saved one after another, and each is read back. Everything else these users have stays as it is.',
                ),
            ),
        );
        buttons.replaceChildren(save, button('cancel', t('Cancel'), close));

        /**
         * Saves the changes the user confirmed, one after another, and shows what came of each.
         */
        async function run() {
            isBusy = true;
            let isStopped = false;
            addEventListener('beforeunload', stay);
            const stop = button('cancel', t('Stop after this user'), () => {
                isStopped = true;
                stop.disabled = true;
            });
            buttons.replaceChildren(stop);
            const results = make('ul', 'list');
            body.replaceChildren(progress, results);
            const counts = { done: 0, failed: 0, skipped: 0, stop: 0 };
            const WORDS = {
                done: t('Done'),
                failed: t('Not saved'),
                skipped: t('Skipped'),
                stop: t('Stopped'),
            };
            for (const [index, change] of allowed.entries()) {
                progress.textContent = t('Saving user {at} of {count} …', {
                    at: index + 1,
                    count: allowed.length,
                });
                // a closed dialog counts as "Stop"
                isStopped ||= !isShown();
                const result = isStopped
                    ? { state: 'skipped', said: stopped() }
                    : await carryOut(change, isShown);
                counts[result.state]++;
                if (result.state === 'done' && change.entry) {
                    change.entry.isRemoved = true;
                }
                isChanged ||= result.state !== 'skipped';
                isStopped ||= result.state === 'stop';
                const item = listed([change]).firstElementChild;
                item.prepend(make('strong', result.state, `${WORDS[result.state]}: `));
                if (result.said) {
                    item.append(make('span', 'why', ` ${result.said}`));
                }
                results.append(item);
            }
            removeEventListener('beforeunload', stay);
            isBusy = false;
            const problems = counts.failed + counts.skipped + counts.stop;
            progress.textContent = t(
                problems
                    ? '{done} of {count} saved and read back, {problems} not.'
                    : '{done} of {count} saved and read back.',
                { done: counts.done, count: allowed.length, problems },
            );
            buttons.replaceChildren(button('cancel', t('Close'), close));
            if (!isShown()) {
                box.showModal();
            }
        }
    }

    /**
     * Builds the part of the bar that adds users: a search with a drop-down, the users picked so
     * far, and Save.
     */
    function buildPanel() {
        panel.hidden = true;
        const search = make('input', 'search');
        search.type = 'search';
        search.placeholder = t('Search by name, username or email');
        search.setAttribute('aria-label', t('Search for a user to add'));
        const options = make('div', 'options');
        const picked = make('ul', 'list');
        const save = button('save', t('Save'), () => {
            propose(
                pending.map(({ user, where, whereName }) => ({
                    action: 'add',
                    user,
                    where,
                    whereName,
                })),
            );
        });
        // says, per picked user, what keeps Save from working, and marks the choice to change
        const check = () => {
            const counts = new Map();
            for (const { user, where } of pending) {
                const key = `${user.id} ${where}`;
                counts.set(key, (counts.get(key) ?? 0) + 1);
            }
            let isWrong = false;
            for (const item of pending) {
                const { user, where, select, note } = item;
                let said = '';
                if (isRole && !where) {
                    // while the places are being read, there is nothing to choose yet
                    said = item.isChoosable ? t('Choose where first.') : '';
                    isWrong = true;
                } else if (counts.get(`${user.id} ${where}`) > 1) {
                    said = t('Chosen twice for this user: choose another place, or do not add.');
                    isWrong = true;
                }
                note.textContent = said;
                select?.classList.toggle(`${NAME}-wrong`, said !== '');
                select?.setAttribute('aria-invalid', String(said !== ''));
            }
            save.disabled = pending.length === 0 || isWrong;
        };
        const draw = () => {
            const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
            const found = users.filter((user) => {
                const text = `${user.name} ${user.username} ${user.email}`.toLowerCase();
                return (
                    words.every((word) => text.includes(word)) &&
                    // a role can be given to one user in several business units
                    (isRole ||
                        !(
                            pending.some((item) => item.user === user) ||
                            entries.some((entry) => entry.user === user)
                        ))
                );
            });
            options.replaceChildren(
                ...found.map((user) => {
                    const option = button('option', undefined, () => pick(user));
                    option.append(person(user));
                    return option;
                }),
            );
            if (found.length === 0) {
                options.append(
                    make('p', 'why', users.length ? t('No user found.') : (unread ?? reading)),
                );
            }
        };
        /**
         * Adds a user to the ones that will be saved.
         *
         * @param {object} user the user
         */
        async function pick(user) {
            // why Save does not work for this user, next to "Do not add"
            const note = make('span', 'wrong-note');
            note.setAttribute('role', 'status');
            const item = { user, note };
            pending.push(item);
            const row = make('li');
            row.append(person(user), ' ');
            if (isRole) {
                const select = make('select', 'where');
                select.setAttribute(
                    'aria-label',
                    t('Where {name} gets the role', { name: user.name }),
                );
                select.append(new Option(t('Reading …'), ''));
                item.select = select;
                row.append(select, ' ');
                fillContexts(select, item, check);
            }
            row.append(
                button('drop', t('Do not add'), () => {
                    pending.splice(pending.indexOf(item), 1);
                    row.remove();
                    check();
                    draw();
                }),
                ' ',
                note,
            );
            picked.append(row);
            search.value = '';
            check();
            draw();
            search.focus();
        }
        search.addEventListener('input', draw);
        // who is assigned already may have been found out since the list was drawn
        search.addEventListener('focus', draw);
        panel.append(search, options, picked, save);
        check();
        draw();
        drawOptions = draw;
    }

    /**
     * Fills the choice of where a picked user gets the role.
     *
     * @param {HTMLSelectElement} select the choice
     * @param {object} item the picked user
     * @param {function(): void} check called once something was chosen
     */
    async function fillContexts(select, item, check) {
        try {
            const contexts = await readContexts(item.user.id);
            select.replaceChildren(
                new Option(t('Choose where …'), ''),
                ...contexts.map(
                    ({ id, name }) =>
                        new Option(
                            id === DIRECT
                                ? t('Directly (all business units)')
                                : t('Only in {name}', { name }),
                            id,
                        ),
                ),
            );
            select.addEventListener('change', () => {
                item.where = select.value;
                item.whereName = contexts.find(({ id }) => id === select.value)?.name;
                check();
            });
            item.isChoosable = true;
            check();
        } catch (ex) {
            select.replaceChildren(new Option(ex.message, ''));
        }
    }

    /**
     * Puts the bar and the checkboxes on the page.
     */
    function draw() {
        add.textContent = t('Add users');
        remove.title = t('SFMC UX Tools: removes the users you ticked, after you confirmed.');
        add.title = t('SFMC UX Tools: lets you pick users and assign them all at once.');
        all.type = 'checkbox';
        all.addEventListener('change', () => {
            for (const entry of people) {
                if (!isApp(entry)) {
                    entry.box.checked = all.checked;
                }
            }
            count();
        });
        const label = make('label', 'all');
        label.title = t('SFMC UX Tools: ticks every user, except those of installed packages.');
        label.append(all, ` ${t('Select all')}`);
        bar.append(
            icon(
                t('SFMC UX Tools: added this bar, the checkboxes and the usernames on this page.'),
            ),
            label,
            remove,
            add,
            status,
            panel,
        );
        for (const entry of people) {
            addBox(entry);
        }
        count();
        buildPanel();
        document.body.classList.add(`${NAME}-page`);
        document.body.prepend(bar);
    }

    /**
     * Reads the list of users and tells the open panel how far it is.
     *
     * @returns {Promise.<{users: object[], isComplete: boolean}>} the users; none when they could not be read
     */
    async function listUsers() {
        try {
            return await readUsers((text) => {
                reading = text;
                drawOptions();
            });
        } catch {
            return { users: [], isComplete: false };
        }
    }

    /**
     * Reads the users of the account, who is signed in, and the names of the roles.
     */
    async function load() {
        const [about, list] = await Promise.all([askShell(), listUsers()]);
        ({ users, isComplete } = list);
        own = rule.ownIds(about.me, users);
        roleNames = new Map(
            (Array.isArray(about.roles) ? about.roles : []).map(({ id, name }) => [
                rule.guidOf(id),
                clean(name),
            ]),
        );
        if (isRole) {
            roleName = roleNames.get(here.id);
        }
        if (users.length === 0) {
            unread = unreadList();
            status.textContent = unread;
        } else if (!isComplete) {
            bar.append(
                make(
                    'p',
                    'why',
                    t(
                        'The list of users could not be read completely. Users may be missing when you add, and some entries may not be recognised.',
                    ),
                ),
            );
        }
        drawOptions();
    }

    // settled once the list of users was read
    let isLoaded;

    /**
     * Draws the bar and finds out who the entries are, once the language of the user is known.
     */
    async function start() {
        await ready;
        reading = t('Reading the list of users …');
        draw();
        isLoaded = load();
        // in the background: a few at a time, so that those the dialog needs need not queue up
        const search = few(READS_AT_ONCE, find);
        // next to "Add users": how far it is, so that nobody takes the bare names for all there is
        let known = 0;
        const tellSearch = () => {
            const isBusy = known < groups.length;
            status.classList.toggle(`${NAME}-busy`, isBusy);
            if (isBusy) {
                status.textContent = t(
                    'Finding out who these users are: {done} of {count} … Usernames and disabled users show up as they are found.',
                    { done: known, count: groups.length },
                );
            } else if (status.textContent !== unreadList()) {
                status.textContent = '';
            }
        };
        tellSearch();
        await Promise.all([
            isLoaded,
            ...groups.map(async (group) => {
                await search(group);
                known++;
                tellSearch();
            }),
        ]);
    }

    // the tests wait for it
    shared.isSearched = start();
})();
