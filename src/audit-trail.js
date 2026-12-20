/*
 * SFMC UX Tools — content script for the Marketing Cloud page that holds the user menu.
 *
 * Marketing Cloud records what is changed in an account and who signs in (its Audit Trail), but
 * shows those records nowhere: they can only be read through its API or extracted to a file.
 * This adds an entry "Audit Trail" to the user menu, below "Setup", which opens a panel that
 * lists them: the changes on one tab and the sign-ins on the other, for a range of days, with
 * filters, pages and the details of one event. They come from Marketing Cloud's own server,
 * through the page's session. What was read stays in memory until the page is left, also while
 * the panel is closed, and "Show" for the same days reads only newer events. Reading them needs the role Marketing Cloud Security Administrator, or the
 * permission to administer audit logging; without it the panel says so.
 */
(() => {
    'use strict';

    // the texts in the language of the user, from text.js, the first script of the manifest entry.
    // Without it the English texts are shown as they are written here
    const { t, parts, ready } = globalThis.sfmcUxToolsText ?? {
        t: (english) => english,
        parts: (english) => [english],
        ready: Promise.resolve(),
    };
    // the links to this panel, kept by deep-link-shell.js, and its name in them
    const links = globalThis.sfmcUxToolsDeepLink?.panels;
    const LINK = 'audit-trail';
    // said wherever this script adds something, so that nobody takes it for Marketing Cloud's own
    const MADE_BY = 'SFMC UX Tools';
    const ICON = chrome.runtime.getURL('icons/icon.svg');
    // where the page passes calls on to the REST API, and the part of it that holds the records
    const API = '/cloud/fuelapi/data/v1/audit/';
    // without it the API hands out the oldest first, although its reference says otherwise
    // (seen live)
    const NEWEST_FIRST = `$orderBy=${encodeURIComponent('createdDate DESC')}`;
    // the days shown at first, today included: few, so that opening the panel reads little
    const DAYS_SHOWN = 3;
    // what Marketing Cloud keeps at most, with Advanced Audit Trail; nothing older can be read
    const DAYS_KEPT = 60;
    const MARK = 'data-sfmc-ux-tools-audit';
    const NAME = 'sfmc-ux-tools-audit';
    // the entry "Setup" of the user menu, which the new entry follows
    const SETUP = '.mc-user-info-menu-apps a[href$="#app/Setup"]';
    const roleMissing = () =>
        t(
            'Your user may not read the Audit Trail. It needs the role Marketing Cloud Security Administrator, or the permission Audit Logging > Administer Audit Logging and API Access (Setup > Users > your user > Manage Roles). After the role was added, log out of Marketing Cloud and in again: the session you are in keeps the rights it started with.',
        );
    // where the page passes calls on to the other REST APIs, for the object of one change
    const FUEL = '/cloud/fuelapi/';
    const GUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
    const DIGITS = /^\d+$/;
    const STUDIO = '/cloud/#app/Automation%20Studio/AutomationStudioFuel3/%23';
    const DATA_EXTENSION = {
        id: GUID,
        read: (id) => `data/v1/customobjects/${id}`,
        app: 'Contact Builder',
        href: (id, unit) =>
            `/cloud/#app/Contact%20Builder/contactsmeta/admin.html?ux-tools=${unit}%23admin/data-extension/${id}`,
    };
    // the objects that the details of a change can name and link to, by the id of their type;
    // object.id of other types is the id of one run (imports, data extracts) or no id at all
    // (seen live)
    const OBJECTS = new Map([
        [
            300,
            {
                id: GUID,
                read: (id) => `automation/v1/queries/${id}`,
                app: 'Automation Studio',
                href: (id) => `${STUDIO}ActivityDetails/300/${id}`,
            },
        ],
        [
            53,
            {
                id: GUID,
                read: (id) => `automation/v1/filetransfers/${id}`,
                app: 'Automation Studio',
                href: (id) => `${STUDIO}ActivityDetails/53/${id}`,
            },
        ],
        [
            617,
            {
                id: GUID,
                read: (id) => `automation/v1/automations/${id}`,
                app: 'Automation Studio',
                href: (id) => `${STUDIO}Instance/${automationRoute(id)}`,
            },
        ],
        [310, DATA_EXTENSION],
        [78, DATA_EXTENSION],
        [
            800,
            {
                id: DIGITS,
                read: (id) => `asset/v1/content/assets/${id}?$fields=id,name,customerKey`,
                app: 'Content Builder',
                href: (id, unit) => `/cloud/#app/Content%20Builder/ux-tools/${unit}/asset/${id}`,
            },
        ],
    ]);
    const startedByAutomation = () => t('Started by automation');
    // the user ids a start by an automation carries in place of a user
    const AUTOMATION_IDS = new Set([-1000, 0]);

    /**
     * Who did it, as one line.
     *
     * @param {object} event an event
     * @returns {string} name and user name
     */
    function user(event) {
        if (isStartedByAutomation(event)) {
            return startedByAutomation();
        }
        const { employeeName, userName } = event?.employee ?? {};
        return [employeeName, userName && employeeName !== userName ? `(${userName})` : '']
            .filter(Boolean)
            .join(' ');
    }

    /**
     * Whether an automation started what the event records: Marketing Cloud names no user then,
     * only the id -1000 or 0 and "Unavailable" (as the user found).
     *
     * @param {object} event an event
     * @returns {boolean} true for a start by an automation
     */
    function isStartedByAutomation(event) {
        return (
            AUTOMATION_IDS.has(Number(event?.employee?.id)) && Number(event?.operation?.id) === 8
        );
    }

    /**
     * The name of a part of an event that the API hands out as id and name.
     *
     * @param {object} [part] the part
     * @returns {string} its name; empty when it has none
     */
    function named(part) {
        return typeof part?.name === 'string' ? part.name : '';
    }

    /**
     * The time of an event in the browser's time; the API's value where it cannot be read.
     *
     * @param {object} event an event
     * @returns {string} the time
     */
    function time(event) {
        const value = event?.createdDate;
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? String(value ?? '') : date.toLocaleString();
    }

    // the column of the time: the browser's time in the table, the API's own UTC time in a
    // downloaded file, where it sorts and converts well
    // the names of the business units, kept by deep-link-shell.js, which reads them on each load
    // of the page: {[id of the enterprise]: {name, units: {[id]: name}}}
    const UNITS_KEY = 'deepLinkBusinessUnits';
    let unitNames = {};

    /**
     * The name of a business unit of the account of an event.
     *
     * @param {object} event an event
     * @param {unknown} id id of the business unit
     * @returns {string} its name; empty when it is not known
     */
    function unitName(event, id) {
        const units = unitNames[String(event?.enterpriseId)]?.units;
        const name =
            units && typeof units === 'object' && Object.hasOwn(units, String(id))
                ? units[String(id)]
                : undefined;
        return typeof name === 'string' ? name : '';
    }

    /**
     * A business unit by its name and id, or by its id alone when its name is not known.
     *
     * @param {object} event an event
     * @param {unknown} id id of the business unit
     * @returns {string} the business unit
     */
    function unitNamed(event, id) {
        const name = unitName(event, id);
        return name ? `${name} (${id})` : String(id ?? '');
    }

    // a column is known by its title, in English: what is chosen in its filter is kept by it. Its
    // label is what the user reads, in the language of the user
    const TIME = {
        title: 'Time',
        label: () => t('Time'),
        value: time,
        file: {
            label: () => t('Time (UTC)'),
            value: (event) => String(event?.createdDate ?? ''),
        },
    };
    const USER = { title: 'User', label: () => t('User'), value: user, isFilter: true };

    // the two lists of the Audit Trail, with what their table shows; isFilter makes a column one
    // to choose from above the table
    const KINDS = [
        {
            id: 'changes',
            label: () => t('Changes'),
            path: 'auditEvents',
            none: () => t('No changes were recorded in this period.'),
            columns: [
                TIME,
                USER,
                {
                    title: 'Action',
                    label: () => t('Action'),
                    value: (event) => named(event.operation),
                    isFilter: true,
                    isChecks: true,
                },
                {
                    title: 'Object type',
                    label: () => t('Object type'),
                    value: (event) => named(event.objectType),
                    isFilter: true,
                },
                {
                    title: 'Object',
                    label: () => t('Object'),
                    value: (event) => named(event.object),
                },
                {
                    title: 'Business unit',
                    label: () => t('Business unit'),
                    value: (event) =>
                        unitName(event, event.memberId) || String(event.memberId ?? ''),
                    // only the parent business unit lists the events of others
                    isFilter: true,
                    isParentOnly: true,
                    // in the file, the name and the id each in a column of its own
                    file: [
                        {
                            label: () => t('Business unit'),
                            value: (event) => unitName(event, event.memberId),
                        },
                        { label: () => 'MID', value: (event) => String(event.memberId ?? '') },
                    ],
                },
            ],
        },
        {
            id: 'sign-ins',
            label: () => t('Sign-ins'),
            path: 'securityEvents',
            none: () =>
                t(
                    'No sign-ins were recorded in this period. Marketing Cloud records sign-ins for the account as a whole, so a business unit below the top one may list none.',
                ),
            columns: [
                TIME,
                USER,
                {
                    title: 'Event',
                    label: () => t('Event'),
                    value: (event) => named(event.eventType),
                    isFilter: true,
                },
                {
                    title: 'Result',
                    label: () => t('Result'),
                    value: (event) => named(event.loginStatus),
                    isFilter: true,
                },
                {
                    title: 'Source',
                    label: () => t('Source'),
                    value: (event) => named(event.eventSource),
                    isFilter: true,
                },
                {
                    title: 'IP address',
                    label: () => t('IP address'),
                    value: (event) => String(event.ipAddress ?? ''),
                },
            ],
        },
    ];

    let dialog;
    let tabs;
    let from;
    let to;
    let note;
    // says which business units the list holds
    let scope;
    let body;
    let kind = KINDS[0];
    // what each tab holds, by its id, and the one on show; kept while the panel is open
    const stores = new Map();
    // the MID of the business unit the page is in; the page stays when the business unit is
    // switched, so what was read is kept by it
    let mid = '';
    // true on the parent business unit, which lists the events of all business units
    let isParent = false;
    // true while the panel is opened and the business unit is read
    let isOpening = false;
    const keyOf = (target) => `${mid} ${target.id}`;
    let store;
    // how many rows the API hands out per page, and the page of the list on show
    let pageSize = 0;
    let page = 0;
    // what is chosen in the filters, by the title of the column; text is the free text
    const chosen = new Map();
    // the actions the user unticked, kept in the extension's storage for the next time; it only
    // hides events the user can read anyway
    const UNTICKED_KEY = 'auditTrailUntickedActions';
    let unticked = new Set();
    const storage = globalThis.chrome?.storage?.local;
    let text = '';
    // what the panel shows: '' for nothing yet, 'list' or 'details'
    let view = '';
    // the parts of the list on show
    let list;
    // the rows of the table on show, by their event
    let lines = new Map();
    // the event whose details are on show
    let detailed;
    // the objects of changes, read once for the page, by their type and id
    const objects = new Map();
    // while the panel is closed, the reading waits for it to be opened again
    let closed;
    let reopen = () => {};

    /**
     * Creates an element.
     *
     * @param {string} tag name of the element
     * @param {string} [part] what it is in the panel, for the stylesheet
     * @param {string} [content] its text
     * @returns {HTMLElement} the element
     */
    function make(tag, part, content) {
        const element = document.createElement(tag);
        if (part) {
            element.className = `${NAME}-${part}`;
        }
        if (content !== undefined) {
            element.textContent = content;
        }
        return element;
    }

    /**
     * Creates the icon of the extension, which says what the extension added at that place when
     * the mouse rests on it.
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
     * Reads from the Audit Trail, or another REST API, through the page.
     *
     * @param {string} path address below the Audit Trail of the API
     * @param {object} [other] for another API
     * @param {string} [other.base] where its addresses start
     * @param {string} [other.forbidden] what to say when the user may not read it
     * @returns {Promise.<object>} the answer; an error with its status when it is none
     */
    async function ask(path, { base = API, forbidden = roleMissing() } = {}) {
        let response;
        try {
            response = await fetch(base + path, {
                cache: 'no-store',
                credentials: 'same-origin',
                headers: { Accept: 'application/json' },
                method: 'GET',
                redirect: 'error',
            });
        } catch {
            throw new Error(t('Marketing Cloud did not answer. Are you still logged in?'));
        }
        let answer;
        try {
            answer = await response.json();
        } catch {
            // an answer that is no JSON is told by its status
        }
        const isObject = typeof answer === 'object' && answer !== null;
        if (!isObject || !response.ok) {
            const error = new Error(
                response.status === 403
                    ? forbidden
                    : response.status === 401
                      ? t('Marketing Cloud did not answer. Are you still logged in?')
                      : answer?.message ||
                        t('Marketing Cloud answered with {status}.', { status: response.status }),
            );
            error.status = response.status;
            throw error;
        }
        return answer;
    }

    /**
     * The day of a date field as the date at its first or last moment, in the browser's time.
     *
     * @param {string} value value of a date field, YYYY-MM-DD
     * @param {boolean} isEnd true for the last moment of the day
     * @returns {Date|undefined} the date; nothing when the field holds none
     */
    function moment(value, isEnd) {
        const [year, month, day] = value.split('-').map(Number);
        if (!year || !month || !day) {
            return;
        }
        // a date alone counts as the start of that day for the API (seen live), so the last
        // moment is sent for the end
        return isEnd
            ? new Date(year, month - 1, day + 1, 0, 0, 0, -1)
            : new Date(year, month - 1, day);
    }

    /**
     * A number with two digits at least.
     *
     * @param {number} number the number
     * @returns {string} the digits
     */
    function pad(number) {
        return String(number).padStart(2, '0');
    }

    /**
     * A date as the value of a date field, in the browser's time.
     *
     * @param {Date} date the date
     * @returns {string} YYYY-MM-DD
     */
    function day(date) {
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }

    /**
     * The first of a number of days that ends today, as the value of a date field.
     *
     * @param {number} count how many days, today included
     * @returns {string} YYYY-MM-DD
     */
    function daysBack(count) {
        const today = new Date();
        return day(new Date(today.getFullYear(), today.getMonth(), today.getDate() - count + 1));
    }

    /**
     * Lets the date fields offer only the days Marketing Cloud can still hand out, up to today.
     */
    function limitDays() {
        for (const field of [from, to]) {
            field.min = daysBack(DAYS_KEPT);
            field.max = daysBack(1);
        }
    }

    /**
     * Shows a line above the table, or none.
     *
     * @param {string} [said] what to say
     * @param {boolean} [isError] true when it tells why nothing can be shown
     */
    function say(said, isError = false) {
        note.textContent = said ?? '';
        note.hidden = !said;
        note.classList.toggle(`${NAME}-error`, isError);
    }

    /**
     * The days chosen in the date fields, as they are kept with what was read for them.
     *
     * @returns {string} first and last day
     */
    function chosenSpan() {
        return `${from.value}-to-${to.value}`;
    }

    /**
     * What a tab holds: its events, the days they were read for, how many the API counts, and
     * how the reading went.
     *
     * @param {string} span the days
     * @returns {object} an empty store
     */
    function newStore(span) {
        return {
            span,
            events: [],
            seen: new Set(),
            total: undefined,
            isDone: false,
            failed: '',
            // the values of each filter column, by its title
            values: new Map(),
        };
    }

    /**
     * Takes the events of an answer that the store does not hold yet, and notes their values for
     * the filters.
     *
     * @param {object} into where they go
     * @param {object} target the tab they belong to
     * @param {object[]} found the events of the answer
     * @returns {object[]} the new ones, in the order of the answer
     */
    function take(into, target, found) {
        const added = [];
        for (const event of found) {
            // a page asked for while a new event came in starts with one already read
            const id = event?.id ?? JSON.stringify(event);
            if (into.seen.has(id)) {
                continue;
            }

            into.seen.add(id);
            added.push(event);
            for (const column of target.columns) {
                if (!column.isFilter) {
                    continue;
                }
                const value = column.value(event);
                if (!value) {
                    continue;
                }
                if (!into.values.has(column.title)) {
                    into.values.set(column.title, new Set());
                }
                into.values.get(column.title).add(value);
            }
        }
        return added;
    }

    /**
     * Says how the reading of the tab on show goes, or why nothing is shown.
     */
    function status() {
        const read = store.events.length;
        const { total } = store;
        if (store.failed) {
            const stopped =
                total === undefined
                    ? t('Stopped after reading {read} events: {reason}', {
                          read,
                          reason: store.failed,
                      })
                    : t('Stopped after reading {read} of {total} events: {reason}', {
                          read,
                          total,
                          reason: store.failed,
                      });
            say(read > 0 ? stopped : store.failed, true);
        } else if (!store.isDone) {
            if (total !== undefined) {
                say(t('Read {read} of {total} events…', { read, total }));
            } else if (read > 0) {
                say(t('Read {read} events…', { read }));
            } else {
                say(t('Reading…'));
            }
        } else if (read === 0) {
            say(
                `${kind.none()} ${t('Marketing Cloud records events only once Enable Audit Trail Data Collection is ticked (Setup > Security > Security Settings), and keeps them 30 days, 60 with Advanced Audit Trail.')}`,
            );
        } else {
            say();
        }
    }

    /**
     * Asks for the events of a tab, page by page, newest first.
     *
     * @param {object} target the tab
     * @param {object} into where the events go
     * @param {string} range the days, as the API takes them
     * @param {(added: object[], answer: object) => void} onPage called with the new events of
     * each page
     * @returns {Promise.<boolean>} false when the store was dropped meanwhile
     */
    async function readPages(target, into, range, onPage) {
        for (let number = 1; ; number++) {
            await closed;
            if (stores.get(keyOf(target)) !== into) {
                return false;
            }
            const answer = await ask(`${target.path}?$page=${number}&${NEWEST_FIRST}&${range}`);
            if (stores.get(keyOf(target)) !== into) {
                return false;
            }
            const found = Array.isArray(answer.items) ? answer.items : [];
            if (Number.isSafeInteger(answer.pageSize) && answer.pageSize > 0) {
                pageSize = answer.pageSize;
            }
            const added = take(into, target, found);
            onPage(added, answer);
            const isShort = found.length < (pageSize || found.length);
            const total = Number.isSafeInteger(answer.count) ? answer.count : undefined;
            const isAll = total !== undefined && number * (pageSize || found.length) >= total;
            if (isShort || isAll || added.length === 0) {
                return true;
            }
        }
    }

    /**
     * Reads the events of the tab on show for the chosen days. The list is shown with the first page and
     * grows while the rest is read; the tab keeps them when another one is shown.
     *
     */
    async function read() {
        await checkUnit();
        const target = kind;
        const start = moment(from.value, false);
        const end = moment(to.value, true);
        if (!start || !end) {
            say(t('Choose the first and the last day.'), true);
            return;
        }
        if (start > end) {
            say(t('The first day must not come after the last one.'), true);
            return;
        }
        const span = chosenSpan();
        const kept = stores.get(keyOf(target));
        // the same days again, read in full: only what came in since is asked for
        if (kept?.span === span && !kept.isDone) {
            // still read: it goes on, nothing is asked twice
            return;
        }
        if (kept?.span === span && !kept.failed && kept.events.length > 0) {
            await refresh(target, kept, end);
            return;
        }
        const mine = newStore(span);
        stores.set(keyOf(target), mine);
        if (target === kind) {
            store = mine;
            page = 0;
            view = '';
            body.replaceChildren();
            status();
        }
        const range = `startdate=${encodeURIComponent(start.toISOString())}&enddate=${encodeURIComponent(end.toISOString())}`;
        try {
            const isKept = await readPages(target, mine, range, (added, answer) => {
                if (Number.isSafeInteger(answer.count)) {
                    mine.total = answer.count;
                }
                mine.events.push(...added);
                if (store !== mine) {
                    return;
                }
                status();
                if (view === 'list') {
                    grow(added);
                } else if (view === '' && mine.events.length > 0) {
                    showList();
                }
            });
            if (!isKept) {
                return;
            }
        } catch (ex) {
            if (stores.get(keyOf(target)) !== mine) {
                return;
            }
            mine.failed = ex.message;
        }
        mine.isDone = true;
        if (store !== mine) {
            return;
        }

        status();
        if (view === 'list') {
            finishList();
        } else if (view === '' && store.events.length > 0) {
            showList();
        }
    }

    /**
     * Reads only the events that came in after the newest one a tab holds, and puts them first.
     *
     * @param {object} target the tab
     * @param {object} held what it holds
     * @param {Date} end the last moment of the chosen days
     */
    async function refresh(target, held, end) {
        // the newest event's second; the events of that second that are held already are left out
        const since = held.events[0].createdDate;
        const range = `startdate=${encodeURIComponent(since)}&enddate=${encodeURIComponent(end.toISOString())}`;
        const fresh = [];
        held.isDone = false;
        // what was read in full stays when the business unit is switched meanwhile
        held.isRefreshing = true;
        const stop = () => {
            held.isDone = true;
            held.isRefreshing = false;
        };
        if (store === held) {
            say(t('Reading new events…'));
            if (view === 'list') {
                showDownload();
            }
        }
        try {
            const isKept = await readPages(target, held, range, (added) => {
                fresh.push(...added);
            });
            if (!isKept) {
                stop();
                return;
            }
        } catch (ex) {
            if (stores.get(keyOf(target)) !== held) {
                stop();
                return;
            }
            held.failed = ex.message;
        }
        held.events.unshift(...fresh);
        if (held.total !== undefined) {
            held.total += fresh.length;
        }
        stop();
        if (store !== held) {
            return;
        }

        status();
        if (view !== 'list') {
            return;
        }

        showDownload();
        if (fresh.length === 0) {
            showCount();
            return;
        }
        for (const [column, select] of list.filters) {
            fillAny(select, column);
        }
        showTable();
    }

    /**
     * Whether the filters and the search let an event through.
     *
     * @param {object} event the event
     * @param {string} words the search, in lower case
     * @returns {boolean} true when it is shown
     */
    function isShown(event, words) {
        for (const column of kind.columns) {
            if (column.isChecks) {
                if (unticked.has(column.value(event))) {
                    return false;
                }
                continue;
            }
            const value = chosen.get(column.title);
            if (value && column.isFilter && column.value(event) !== value) {
                return false;
            }
        }
        return (
            !words ||
            kind.columns.some((column) => column.value(event).toLowerCase().includes(words))
        );
    }

    /**
     * The events that the filters let through.
     *
     * @returns {object[]} the events
     */
    function filtered() {
        const words = text.trim().toLowerCase();
        return store.events.filter((event) => isShown(event, words));
    }

    /**
     * The values a filter offers, sorted.
     *
     * @param {string} title title of its column
     * @returns {string[]} the values
     */
    function valuesOf(title) {
        return [...(store.values.get(title) ?? [])].toSorted((first, second) =>
            first.localeCompare(second),
        );
    }

    /**
     * Fills a filter with its values, keeping what is chosen in it.
     *
     * @param {HTMLSelectElement} select the filter
     * @param {object} column its column
     */
    function fillFilter(select, column) {
        const kept = chosen.get(column.title) ?? '';
        const values = valuesOf(column.title);
        // a choice that the events do not hold, once all are read, no longer filters them; while
        // they are read, it stays, as a later page may hold it
        if (kept && !values.includes(kept)) {
            if (store.isDone) {
                chosen.delete(column.title);
            } else {
                values.push(kept);
            }
        }
        const all = t('All: {column}', { column: column.label() });
        select.replaceChildren(
            new Option(all, ''),
            ...values.map((value) => new Option(value, value)),
        );
        select.value = chosen.get(column.title) ?? '';
        // how many values of the events it offers, to tell when a new one came
        select.dataset.filled = String(store.values.get(column.title)?.size ?? 0);
    }

    /**
     * Fills a filter of boxes to tick with its values: all ticked but those the user unticked.
     *
     * @param {HTMLFieldSetElement} box the filter
     * @param {object} column its column
     */
    function fillChecks(box, column) {
        const legend = make('legend', undefined, column.label());
        const values = valuesOf(column.title);
        box.replaceChildren(
            legend,
            ...values.map((value) => {
                const label = make('label');
                const tick = make('input');
                tick.type = 'checkbox';
                tick.value = value;
                tick.checked = !unticked.has(value);
                tick.addEventListener('change', () => {
                    if (tick.checked) {
                        unticked.delete(value);
                    } else {
                        unticked.add(value);
                    }
                    storage?.set({ [UNTICKED_KEY]: [...unticked] });
                    page = 0;
                    showTable();
                });
                label.append(tick, ` ${value}`);
                return label;
            }),
        );
        box.dataset.filled = String(store.values.get(column.title)?.size ?? 0);
    }

    /**
     * Fills a filter of either kind.
     *
     * @param {HTMLElement} filter the filter
     * @param {object} column its column
     */
    function fillAny(filter, column) {
        if (column.isChecks) {
            fillChecks(filter, column);
        } else {
            fillFilter(filter, column);
        }
    }

    /**
     * Shows the filters, one page of the events that they let through and the buttons to page.
     */
    function showList() {
        view = 'list';
        const bar = make('div', 'bar');
        list = {
            filters: new Map(),
            count: make('p', 'count'),
            table: make('table', 'list'),
            pager: make('div', 'pager'),
            previous: make('button', 'page', t('Previous')),
            where: make('span', 'where'),
            next: make('button', 'page', t('Next')),
            download: make('button', 'download', t('Download CSV')),
            shown: [],
        };
        for (const column of kind.columns) {
            if (!column.isFilter || (!isParent && column.isParentOnly)) {
                continue;
            }
            if (column.isChecks) {
                const box = make('fieldset', 'checks');
                fillChecks(box, column);
                list.filters.set(column, box);
                list.checks = box;
                continue;
            }
            const select = make('select', 'filter');
            select.setAttribute('aria-label', column.label());
            fillFilter(select, column);
            // only the table changes, so that the list keeps the focus while it is changed by keys
            select.addEventListener('change', () => {
                chosen.set(column.title, select.value);
                page = 0;
                showTable();
            });
            list.filters.set(column, select);
            bar.append(select);
        }
        const search = make('input', 'search');
        search.type = 'search';
        search.placeholder = t('Search all fields');
        search.setAttribute('aria-label', t('Search the events'));
        search.value = text;
        search.addEventListener('input', () => {
            text = search.value;
            page = 0;
            showTable();
        });
        list.download.type = 'button';
        list.download.addEventListener('click', save);
        bar.append(search, list.download);
        for (const button of [list.previous, list.next]) {
            button.type = 'button';
        }
        list.previous.addEventListener('click', () => {
            page--;
            drawRows();
        });
        list.next.addEventListener('click', () => {
            page++;
            drawRows();
        });
        list.pager.append(list.previous, list.where, list.next);
        body.replaceChildren(
            ...[bar, list.checks, list.count, list.table, list.pager].filter(Boolean),
        );
        showDownload();
        showTable();
    }

    /**
     * Brings the list on show up to date once all events are read: a choice in a filter that no
     * event holds is dropped, the count loses its "so far", and the CSV can be downloaded.
     */
    function finishList() {
        const before = chosen.values().filter(Boolean).toArray().length;
        for (const [column, select] of list.filters) {
            fillAny(select, column);
        }
        showDownload();
        if (chosen.values().filter(Boolean).toArray().length === before) {
            showCount();
        } else {
            showTable();
        }
    }

    /**
     * Lets the CSV be downloaded once all events of the days are read.
     */
    function showDownload() {
        const isReading = !store.isDone;
        list.download.disabled = isReading;
        list.download.title = t(
            isReading
                ? 'Available once all events are read'
                : 'Saves the events that the filters let through as a CSV file',
        );
    }

    /**
     * Saves the events that the filters let through as a CSV file, with the columns of the table
     * (csv.js).
     */
    function save() {
        const shown = filtered();
        globalThis.sfmcUxToolsCsv.save(
            `audit-trail-${kind.id}-${unitOfFile(shown)}${store.span}.csv`,
            kind.columns
                .flatMap((column) => column.file ?? column)
                .map((column) => ({ title: column.label(), value: column.value })),
            shown,
        );
    }

    /**
     * The business unit part of the file name, named like the files of the business rules: the
     * MID, for Salesforce Support, which knows units by it. The parent lists the events of all
     * business units, so its files say "all-bus" before its MID, unless the filter keeps one.
     *
     * @param {object[]} shown the events that go into the file
     * @returns {string} such as "123-" or "all-bus-123-"; empty when the MID is unknown
     */
    function unitOfFile(shown) {
        if (isParent && chosen.get('Business unit') && shown.length > 0) {
            return `${shown[0].memberId}-`;
        }
        if (!mid) {
            return '';
        }
        return isParent ? `all-bus-${mid}-` : `${mid}-`;
    }

    /**
     * The number of rows per page.
     *
     * @returns {number} the rows
     */
    function rowsPerPage() {
        return pageSize || list.shown.length || 1;
    }

    /**
     * Says how many events are shown, and sets the buttons to page.
     */
    function showCount() {
        const { shown } = list;
        const count = store.events.length;
        if (shown.length === count) {
            list.count.textContent = t(store.isDone ? '{count} events' : '{count} events so far', {
                count,
            });
        } else {
            list.count.textContent = t(
                store.isDone ? '{shown} of {count} events' : '{shown} of {count} events so far',
                { shown: shown.length, count },
            );
        }
        const pages = Math.max(1, Math.ceil(shown.length / rowsPerPage()));
        list.pager.hidden = pages === 1;
        list.previous.disabled = page === 0;
        list.next.disabled = page >= pages - 1;
        list.where.textContent = t('Page {page} of {pages}', { page: page + 1, pages });
    }

    /**
     * Fills the table with all events the filters let through, from the start.
     */
    function showTable() {
        list.shown = filtered();
        drawRows();
    }

    /**
     * Adds newly read events to the list on show: to the count, the filters, and to the table
     * when the page on show is not full yet.
     *
     * @param {object[]} added the new events, older than those shown
     */
    function grow(added) {
        const words = text.trim().toLowerCase();
        const before = list.shown.length;
        for (const event of added) {
            if (isShown(event, words)) {
                list.shown.push(event);
            }
        }
        for (const [column, select] of list.filters) {
            // only when a value came that the filter does not offer yet, so that an open list
            // stays as it is
            if (Number(select.dataset.filled) < (store.values.get(column.title)?.size ?? 0)) {
                fillAny(select, column);
            }
        }
        const size = rowsPerPage();
        if (list.shown.length > before && before < (page + 1) * size) {
            drawRows();
        } else {
            showCount();
        }
    }

    /**
     * Draws the page on show of the events in the list.
     */
    function drawRows() {
        const { shown, table } = list;
        const size = rowsPerPage();
        const pages = Math.max(1, Math.ceil(shown.length / size));
        page = Math.min(page, pages - 1);
        const head = make('thead');
        const row = make('tr');
        for (const column of kind.columns) {
            row.append(make('th', undefined, column.label()));
        }
        head.append(row);
        const rows = make('tbody');
        const onPage = shown.slice(page * size, (page + 1) * size);
        for (const event of onPage) {
            const line = make('tr');
            line.tabIndex = 0;
            line.title = t('Show all details of this event');
            for (const column of kind.columns) {
                line.append(make('td', undefined, column.value(event)));
            }
            const details = () => showDetails(event);
            line.addEventListener('click', details);
            line.addEventListener('keydown', (keyboard) => {
                if (!(keyboard.key === 'Enter' || keyboard.key === ' ')) {
                    return;
                }

                keyboard.preventDefault();
                details();
            });
            rows.append(line);
        }
        table.replaceChildren(head, rows);
        lines = new Map(onPage.map((event, index) => [event, rows.children[index]]));
        showCount();
    }

    /**
     * Lists every field of an event, the parts it holds by their path.
     *
     * @param {object} value the event or one of its parts
     * @param {string} [path] where the part is in the event
     * @returns {string[][]} pairs of path and value
     */
    function fields(value, path = '') {
        return value && typeof value === 'object'
            ? Object.entries(value).flatMap(([key, item]) =>
                  fields(item, path ? `${path}.${key}` : key),
              )
            : [[path, String(value ?? '')]];
    }

    /**
     * Shows all fields of one event in place of the list.
     *
     * @param {object} event the event
     */
    function showDetails(event) {
        view = 'details';
        detailed = event;
        const back = make('button', 'back', t('← Back to the list'));
        back.type = 'button';
        back.addEventListener('click', () => {
            showList();
            // back where the event was opened from, on the same page of the list
            lines.get(event)?.focus();
        });
        const list = make('dl', 'details');
        list.append(
            make('dt', undefined, t('time in your browser')),
            make('dd', undefined, time(event)),
        );
        const isAutomated = isStartedByAutomation(event);
        for (const [path, value] of fields(event)) {
            // the user Marketing Cloud leaves "Unavailable" is said
            let said = value;
            if (isAutomated && (path === 'employee.employeeName' || path === 'employee.userName')) {
                said = t('{name} (started by automation)', { name: value });
            } else if (path === 'memberId' || path === 'enterpriseId') {
                said = unitNamed(event, value);
            }
            list.append(make('dt', undefined, path), make('dd', undefined, said));
        }
        const object = describeObject(event);
        body.replaceChildren(...[back, object, list].filter(Boolean));
        back.focus();
    }

    /**
     * The address Automation Studio's overview links an automation with: the bytes of its id in
     * the order .NET keeps them, in base64url, with ":25:0", all in base64 once more (seen live;
     * every link of the overview ends that way).
     *
     * @param {string} id id of the automation, a GUID
     * @returns {string} its part of the address
     */
    function automationRoute(id) {
        const bytes = id
            .replaceAll('-', '')
            .match(/../g)
            .map((pair) => Number.parseInt(pair, 16));
        const ordered = [
            ...bytes.slice(0, 4).toReversed(),
            ...bytes.slice(4, 6).toReversed(),
            ...bytes.slice(6, 8).toReversed(),
            ...bytes.slice(8),
        ];
        const inner = btoa(String.fromCodePoint(...ordered))
            .replaceAll('+', '-')
            .replaceAll('/', '_')
            .replace(/=+$/, '');
        return btoa(`${inner}:25:0`);
    }

    /**
     * Reads the object of a change once for the page. What could not be read for another
     * reason than that it is gone is asked for again the next time.
     *
     * @param {object} type what OBJECTS knows of its type
     * @param {string} id its id
     * @returns {Promise.<{name: string, key: string}|undefined>} its name and key; nothing when it is not found
     */
    function readObject(type, id) {
        const name = `${mid} ${type.read(id)}`;
        const kept = objects.get(name);
        if (kept) {
            return kept;
        }
        const read = (async () => {
            try {
                const answer = await ask(type.read(id), {
                    base: FUEL,
                    forbidden: t('Your user may not read this in {app}.', { app: type.app }),
                });
                return {
                    name: String(answer.name ?? ''),
                    key: String(answer.key ?? answer.customerKey ?? ''),
                };
            } catch (ex) {
                if (ex.status === 404) {
                    return;
                }
                objects.delete(name);
                throw ex;
            }
        })();
        objects.set(name, read);
        return read;
    }

    /**
     * Names the object of a change and links to it, for the types OBJECTS knows; it is read
     * only now that its details are opened, so that the list itself asks for nothing.
     *
     * @param {object} event the change
     * @returns {HTMLElement|undefined} the part above the fields, filled once the object is read; nothing for other types
     */
    function describeObject(event) {
        const type = OBJECTS.get(event.objectType?.id);
        const id = String(event.object?.id ?? '');
        const unit = String(event.memberId ?? '');
        if (!type || !type.id.test(id) || !DIGITS.test(unit)) {
            return;
        }
        // on a parent business unit, the events of its children are listed too; their objects
        // can only be read in the business unit itself
        if (mid && unit !== mid) {
            const part = make('div', 'object');
            const where = unitNamed(event, unit);
            if (type.app === 'Automation Studio') {
                part.textContent = t(
                    'This belongs to another business unit, {unit}, so it cannot be read here. Switch to that business unit to open it in {app}.',
                    { unit: where, app: type.app },
                );
            } else {
                // the extension's own links into these apps ask to switch the business unit
                const link = make(
                    'a',
                    'open',
                    t('Switch to it and open in {app}', { app: type.app }),
                );
                link.href = new URL(type.href(id, unit), location.origin).href;
                link.target = '_blank';
                link.rel = 'noopener';
                part.append(
                    ...parts(
                        'This belongs to another business unit, {unit}, so it cannot be read here. {link}',
                        { unit: where, link },
                    ),
                );
            }
            return part;
        }
        const part = make('div', 'object', t('Reading the object…'));
        const fill = (...content) => {
            // the details of another event, or none, are on show meanwhile
            if (detailed === event && part.isConnected) {
                part.replaceChildren(...content);
            }
        };
        const show = async () => {
            let found;
            try {
                found = await readObject(type, id);
            } catch (ex) {
                fill(ex.message);
                return;
            }
            if (!found) {
                fill(t('Not found in this business unit; it may have been deleted.'));
                return;
            }
            const named = make('dl', 'details');
            named.append(
                make('dt', undefined, t('Name')),
                make('dd', undefined, found.name),
                make('dt', undefined, t('Key')),
                make('dd', undefined, found.key),
            );
            const link = make('a', 'open', t('Open in {app}', { app: type.app }));
            link.href = new URL(type.href(id, unit), location.origin).href;
            link.target = '_blank';
            link.rel = 'noopener';
            fill(named, link);
        };
        show();
        return part;
    }

    /**
     * Shows a tab and reads its events.
     *
     * @param {{id: string}} next the list to show
     */
    function openList(next) {
        kind = next;
        chosen.clear();
        text = '';
        page = 0;
        markTab();
        store = stores.get(keyOf(kind));
        // what the tab read for the same days is shown again, also while it is still read
        if (store?.span === chosenSpan()) {
            view = '';
            body.replaceChildren();
            status();
            if (store.events.length > 0) {
                showList();
            }
            return;
        }
        // nothing of the other tab stays on show, also when the days cannot be read
        store = undefined;
        view = '';
        body.replaceChildren();
        read();
    }

    /**
     * Builds the panel once.
     */
    function build() {
        dialog = make('dialog', 'panel');
        dialog.setAttribute('aria-label', t('Audit Trail'));
        const head = make('header', 'head');
        const close = make('button', 'close', '×');
        close.type = 'button';
        close.title = t('Close');
        close.setAttribute('aria-label', t('Close'));
        close.addEventListener('click', () => dialog.close());
        const madeBy = make('span', 'made-by');
        madeBy.append(
            icon(
                t(
                    'SFMC UX Tools: added this panel, which lists the Audit Trail of Marketing Cloud.',
                ),
            ),
            MADE_BY,
        );
        head.append(
            make('h2', undefined, t('Audit Trail')),
            madeBy,
            ...(links ? [links.button()] : []),
            close,
        );
        tabs = make('div', 'tabs');
        tabs.setAttribute('role', 'tablist');
        for (const item of KINDS) {
            const tab = make('button', 'tab', item.label());
            tab.type = 'button';
            tab.dataset.kind = item.id;
            tab.setAttribute('role', 'tab');
            tab.addEventListener('click', () => {
                if (isOpening) {
                    kind = item;
                    markTab();
                    return;
                }
                openList(item);
            });
            tabs.append(tab);
        }
        const range = make('form', 'range');
        from = make('input', 'day');
        from.type = 'date';
        to = make('input', 'day');
        to.type = 'date';
        limitDays();
        to.value = to.max;
        from.value = daysBack(DAYS_SHOWN);
        // each field inside its label, where the language of the user has it
        const fromLabel = make('label');
        fromLabel.append(...parts('From {day}', { day: from }));
        const toLabel = make('label');
        toLabel.append(...parts('to {day}', { day: to }));
        const show = make('button', 'show', t('Show'));
        show.type = 'submit';
        range.append(
            fromLabel,
            toLabel,
            show,
            make(
                'span',
                'kept',
                t(
                    'Marketing Cloud keeps the events of the last 30 days, or of the last 60 with Advanced Audit Trail.',
                ),
            ),
        );
        range.addEventListener('submit', (submitted) => {
            submitted.preventDefault();
            read();
        });
        note = make('p', 'note');
        // read out by a screen reader when it changes: how far the reading is, or why nothing shows
        note.setAttribute('role', 'status');
        body = make('div', 'body');
        scope = make('p', 'scope');
        dialog.append(head, tabs, scope, range, note, body);
        // what was read stays until the page is left, and the reading goes on, so that opening
        // the panel again shows it at once; the panel itself is drawn anew then
        dialog.addEventListener('close', () => {
            links?.hide(LINK);
            // nothing is drawn into the closed panel; opening it again shows the tab's events
            store = undefined;
            view = '';
            body.replaceChildren();
            // closed again before an opening let the readers go on: they still wait for the first
            if (!closed) {
                ({ promise: closed, resolve: reopen } = Promise.withResolvers());
            }
        });
        document.body.append(dialog);
    }

    /**
     * Opens the panel.
     *
     * @param {string} [id] the tab to show; the first unless told otherwise
     */
    async function open(id) {
        if (!dialog) {
            build();
        }
        if (!dialog.open) {
            // the page may have stayed open since another day
            limitDays();
            dialog.showModal();
        }
        // a tab chosen while the business unit is read is the one shown then
        kind = KINDS.find((item) => item.id === id) ?? KINDS[0];
        markTab();
        isOpening = true;
        await Promise.all([checkUnit(), readUnitNames()]);
        isOpening = false;
        // closed again while the business unit was read: the readers stay paused
        if (!dialog.open) {
            return;
        }
        // readers paused by a close go on only now: checkUnit has learnt the business unit the
        // page is in and dropped what was read unfinished in another one
        closed = undefined;
        reopen();
        openList(kind);
    }

    /**
     * Says which business units the list holds, for the business unit the page is in.
     */
    function showScope() {
        scope.textContent = t(
            isParent
                ? 'This is the parent business unit: Marketing Cloud lists the events of all business units of the account here. To read those of one business unit faster, switch to it: there it lists only its own.'
                : 'Marketing Cloud lists only the events of this business unit here; the parent business unit lists those of all.',
        );
    }

    /**
     * Marks the tab on show as chosen.
     */
    function markTab() {
        links?.show(LINK, kind.id);
        for (const tab of tabs.children) {
            tab.setAttribute('aria-selected', String(tab.dataset.kind === kind.id));
        }
    }

    /**
     * Takes the names of the business units the extension keeps.
     */
    async function readUnitNames() {
        try {
            const kept = (await storage?.get(UNITS_KEY))?.[UNITS_KEY];
            unitNames = kept && typeof kept === 'object' ? kept : {};
        } catch {
            // the extension was updated or switched off under this page: ids only
        }
    }

    /**
     * Reads which business unit the page is in. After a switch, the reading of the one before
     * stops, and what it had not read in full is dropped; what it read in full stays, for when
     * the user switches back. When it cannot be read, the one read last counts.
     */
    async function checkUnit() {
        let found;
        try {
            const answer = await ask('platform/v1/tokenContext', { base: FUEL });
            found = answer.organization?.id;
            isParent = Number.isSafeInteger(found) && found === answer.enterprise?.id;
        } catch {
            return;
        }
        showScope();
        if (!Number.isSafeInteger(found) || String(found) === mid) {
            return;
        }
        for (const [key, held] of stores) {
            if (key.startsWith(`${mid} `) && !held.isDone && !held.isRefreshing) {
                stores.delete(key);
            }
        }
        mid = String(found);
    }

    /**
     * Adds the entry to the user menu, below "Setup", unless it is there.
     */
    function addEntry() {
        const setup = document.querySelector(SETUP)?.closest('li');
        if (!setup || setup.parentElement.querySelector(`[${CSS.escape(MARK)}]`)) {
            return;
        }
        // built like the entries of the menu, to look like them
        const item = make('li');
        item.className = setup.className;
        item.setAttribute(MARK, '');
        const link = make('a');
        // the page finds its apps by the address after "#"; this entry must not be taken for one
        link.href = '#';
        link.title = t('Audit Trail');
        link.append(
            t('Audit Trail'),
            ' ',
            icon(
                t(
                    'SFMC UX Tools: added this menu entry, which opens the extension’s panel of the Audit Trail: the changes and sign-ins Marketing Cloud recorded.',
                ),
            ),
        );
        link.addEventListener('click', (clicked) => {
            clicked.preventDefault();
            clicked.stopPropagation();
            open();
        });
        item.append(link);
        setup.after(item);
    }

    // the actions unticked last time; a list drawn meanwhile is drawn again with them
    const readUnticked = async () => {
        const kept = (await storage?.get(UNTICKED_KEY))?.[UNTICKED_KEY];
        if (!Array.isArray(kept)) {
            return;
        }

        unticked = new Set(kept.filter((value) => typeof value === 'string'));
        if (view === 'list' && store) {
            showList();
        }
    };
    readUnticked();

    /**
     * Adds the entry to the menu, once the language of the user is known: nothing is drawn before.
     * The menu is drawn after the page has loaded, and drawn again when the business unit changes.
     */
    async function start() {
        await ready;
        addEntry();
        new MutationObserver(addEntry).observe(document.documentElement, {
            childList: true,
            subtree: true,
        });
    }

    // a link to the panel opens it once the language of the user is known: nothing is drawn before
    links?.register(LINK, async (id) => {
        await ready;
        return open(id);
    });
    start();
})();
