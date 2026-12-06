/*
 * SFMC UX Tools — content script for the Marketing Cloud page that holds the user menu.
 *
 * Marketing Cloud records what is changed in an account and who signs in (its Audit Trail), but
 * shows those records nowhere: they can only be read through its API or extracted to a file.
 * This adds an entry "Audit Trail" to the user menu, below "Setup", which opens a panel that
 * lists them: the changes on one tab and the sign-ins on the other, for a range of days, with
 * filters, pages and the details of one event. They come from Marketing Cloud's own server,
 * through the page's session, and are read again on each "Show"; nothing is kept once the panel
 * is closed. Reading them needs the role Marketing Cloud Security Administrator, or the
 * permission to administer audit logging; without it the panel says so.
 */
(() => {
    'use strict';

    const TITLE = 'Audit Trail';
    // said wherever this script adds something, so that nobody takes it for Marketing Cloud's own
    const MADE_BY = 'SFMC UX Tools';
    const ICON = chrome.runtime.getURL('icons/icon16.png');
    // where the page passes calls on to the REST API, and the part of it that holds the records
    const API = '/cloud/fuelapi/data/v1/audit/';
    // without it the API hands out the oldest first, although its reference says otherwise
    // (seen live)
    const NEWEST_FIRST = `$orderBy=${encodeURIComponent('createdDate DESC')}`;
    // what Marketing Cloud keeps without Advanced Audit Trail: the days shown at first, today
    // included
    const DAYS_KEPT = 30;
    const MARK = 'data-sfmc-ux-tools-audit';
    const NAME = 'sfmc-ux-tools-audit';
    // the entry "Setup" of the user menu, which the new entry follows
    const SETUP = '.mc-user-info-menu-apps a[href$="#app/Setup"]';
    const ROLE_MISSING =
        'Your user may not read the Audit Trail. It needs the role Marketing Cloud Security Administrator, or the permission Audit Logging > Administer Audit Logging and API Access (Setup > Users > your user > Manage Roles). After the role was added, log out of Marketing Cloud and in again: the session you are in keeps the rights it started with.';
    const NOT_SWITCHED_ON =
        'Marketing Cloud records events only once Enable Audit Trail Data Collection is ticked (Setup > Security > Security Settings), and keeps them 30 days, 60 with Advanced Audit Trail.';

    /**
     * Who did it, as one line.
     *
     * @param {object} event an event
     * @returns {string} name and user name
     */
    function user(event) {
        const { employeeName, userName } = event?.employee ?? {};
        return [employeeName, userName && employeeName !== userName ? `(${userName})` : '']
            .filter(Boolean)
            .join(' ');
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
    const TIME = {
        title: 'Time',
        value: time,
        file: { title: 'Time (UTC)', value: (event) => String(event?.createdDate ?? '') },
    };

    // the two lists of the Audit Trail, with what their table shows; isFilter makes a column one
    // to choose from above the table
    const KINDS = [
        {
            id: 'changes',
            title: 'Changes',
            path: 'auditEvents',
            none: 'No changes were recorded in this period.',
            columns: [
                TIME,
                { title: 'User', value: user, isFilter: true },
                { title: 'Action', value: (event) => named(event.operation), isFilter: true },
                {
                    title: 'Object type',
                    value: (event) => named(event.objectType),
                    isFilter: true,
                },
                { title: 'Object', value: (event) => named(event.object) },
                { title: 'Business unit', value: (event) => String(event.memberId ?? '') },
            ],
        },
        {
            id: 'sign-ins',
            title: 'Sign-ins',
            path: 'securityEvents',
            none: 'No sign-ins were recorded in this period. Marketing Cloud records sign-ins for the account as a whole, so a business unit below the top one may list none.',
            columns: [
                TIME,
                { title: 'User', value: user, isFilter: true },
                { title: 'Event', value: (event) => named(event.eventType), isFilter: true },
                { title: 'Result', value: (event) => named(event.loginStatus), isFilter: true },
                { title: 'Source', value: (event) => named(event.eventSource), isFilter: true },
                { title: 'IP address', value: (event) => String(event.ipAddress ?? '') },
            ],
        },
    ];

    let dialog;
    let tabs;
    let from;
    let to;
    let note;
    let body;
    let kind = KINDS[0];
    // what was read for the tab on show, the days it was read for, and how many rows the API
    // hands out per page
    let events = [];
    let days = '';
    let pageSize = 0;
    let page = 0;
    // what is chosen in the filters, by the title of the column; text is the free text
    const chosen = new Map();
    let text = '';
    // counts what was asked for, so that a late answer for something else is dropped
    let asked = 0;
    // the rows of the table on show, by their event
    let lines = new Map();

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
     * @param {string} says what the extension added there, in one sentence
     * @returns {HTMLImageElement} the icon
     */
    function icon(says) {
        const image = make('img', 'icon');
        image.src = ICON;
        image.alt = MADE_BY;
        image.title = `${MADE_BY}: ${says}`;
        image.width = 16;
        image.height = 16;
        return image;
    }

    /**
     * Reads from the Audit Trail through the page.
     *
     * @param {string} path address below the Audit Trail of the API
     * @returns {Promise.<object>} the answer; an error with its status when it is none
     */
    async function ask(path) {
        let response;
        try {
            response = await fetch(API + path, {
                cache: 'no-store',
                credentials: 'same-origin',
                headers: { Accept: 'application/json' },
                method: 'GET',
                redirect: 'error',
            });
        } catch {
            throw new Error('Marketing Cloud did not answer. Are you still logged in?');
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
                    ? ROLE_MISSING
                    : response.status === 401
                      ? 'Marketing Cloud did not answer. Are you still logged in?'
                      : answer?.message || `Marketing Cloud answered with ${response.status}.`,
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
     * Reads the events of the tab on show for the chosen days, page by page, and shows them.
     */
    async function read() {
        const mine = ++asked;
        events = [];
        pageSize = 0;
        page = 0;
        body.replaceChildren();
        const start = moment(from.value, false);
        const end = moment(to.value, true);
        if (!start || !end) {
            say('Choose the first and the last day.', true);
            return;
        }
        if (start > end) {
            say('The first day must not come after the last one.', true);
            return;
        }
        const range = `startdate=${encodeURIComponent(start.toISOString())}&enddate=${encodeURIComponent(end.toISOString())}`;
        const collected = [];
        const seen = new Set();
        const span = `${from.value}-to-${to.value}`;
        say('Reading…');
        try {
            for (let number = 1; ; number++) {
                const answer = await ask(`${kind.path}?$page=${number}&${NEWEST_FIRST}&${range}`);
                if (mine !== asked) {
                    return;
                }
                const found = Array.isArray(answer.items) ? answer.items : [];
                const total = Number.isSafeInteger(answer.count) ? answer.count : undefined;
                if (Number.isSafeInteger(answer.pageSize) && answer.pageSize > 0) {
                    pageSize = answer.pageSize;
                }
                let added = 0;
                for (const event of found) {
                    // a page asked for while a new event came in starts with one already read
                    const id = event?.id ?? JSON.stringify(event);
                    if (seen.has(id)) {
                        continue;
                    }

                    seen.add(id);
                    collected.push(event);
                    added++;
                }
                say(`Read ${collected.length}${total === undefined ? '' : ` of ${total}`} events…`);
                const isShort = found.length < (pageSize || found.length);
                if (added === 0 || isShort || (total !== undefined && collected.length >= total)) {
                    break;
                }
            }
        } catch (ex) {
            if (mine === asked) {
                say(ex.message, true);
            }
            return;
        }
        events = collected;
        days = span;
        if (events.length === 0) {
            say(`${kind.none} ${NOT_SWITCHED_ON}`);
            return;
        }
        say();
        showList();
    }

    /**
     * The events that the filters let through.
     *
     * @returns {object[]} the events
     */
    function filtered() {
        const words = text.trim().toLowerCase();
        return events.filter((event) => {
            for (const [title, value] of chosen) {
                const column = kind.columns.find((item) => item.title === title);
                if (value && column && column.value(event) !== value) {
                    return false;
                }
            }
            return (
                !words ||
                kind.columns.some((column) => column.value(event).toLowerCase().includes(words))
            );
        });
    }

    /**
     * Shows the filters, one page of the events that they let through and the buttons to page.
     */
    function showList() {
        const bar = make('div', 'bar');
        for (const column of kind.columns) {
            if (!column.isFilter) {
                continue;
            }
            const select = make('select', 'filter');
            select.setAttribute('aria-label', column.title);
            select.append(new Option(`All: ${column.title}`, ''));
            const values = [...new Set(events.map((event) => column.value(event)))]
                .filter(Boolean)
                .toSorted((first, second) => first.localeCompare(second));
            for (const value of values) {
                select.append(new Option(value, value));
            }
            // a choice that the events read now do not hold no longer filters them
            if (!values.includes(chosen.get(column.title))) {
                chosen.delete(column.title);
            }
            select.value = chosen.get(column.title) ?? '';
            // only the table changes, so that the list keeps the focus while it is changed by keys
            select.addEventListener('change', () => {
                chosen.set(column.title, select.value);
                page = 0;
                showTable(table, pager, count);
            });
            bar.append(select);
        }
        const search = make('input', 'search');
        search.type = 'search';
        search.placeholder = 'Search';
        search.setAttribute('aria-label', 'Search the events');
        search.value = text;
        search.addEventListener('input', () => {
            text = search.value;
            page = 0;
            showTable(table, pager, count);
        });
        const download = make('button', 'download', 'Download CSV');
        download.type = 'button';
        download.title = 'Saves the events that the filters let through as a CSV file';
        download.addEventListener('click', save);
        bar.append(search, download);
        const count = make('p', 'count');
        const table = make('table', 'list');
        const pager = make('div', 'pager');
        body.replaceChildren(bar, count, table, pager);
        showTable(table, pager, count);
    }

    /**
     * One value as a field of a CSV file. A value that a spreadsheet would take for a formula
     * gets an apostrophe in front, so that opening the file runs nothing.
     *
     * @param {string} value the value
     * @returns {string} the field, in quotes
     */
    function field(value) {
        const safe = /^[=+\-@\t\r]/u.test(value) ? `'${value}` : value;
        return `"${safe.replaceAll('"', '""')}"`;
    }

    /**
     * Saves the events that the filters let through as a CSV file, with the columns of the table.
     */
    function save() {
        const columns = kind.columns.map((column) => column.file ?? column);
        const table = [columns.map((column) => field(column.title)).join(',')];
        for (const event of filtered()) {
            table.push(columns.map((column) => field(column.value(event))).join(','));
        }
        // the mark at the start tells spreadsheets that the file is UTF-8, for names with accents
        const file = new Blob([`\u{FEFF}${table.join('\r\n')}\r\n`], {
            type: 'text/csv;charset=utf-8',
        });
        const link = make('a');
        link.href = URL.createObjectURL(file);
        link.download = `audit-trail-${kind.id}-${days}.csv`;
        link.click();
        URL.revokeObjectURL(link.href);
    }

    /**
     * Fills the table with one page of the events that the filters let through.
     *
     * @param {HTMLTableElement} table the table
     * @param {HTMLElement} pager where the buttons to page go
     * @param {HTMLElement} count where it says how many events are let through
     */
    function showTable(table, pager, count) {
        const shown = filtered();
        const size = pageSize || shown.length || 1;
        const pages = Math.max(1, Math.ceil(shown.length / size));
        page = Math.min(page, pages - 1);
        count.textContent =
            shown.length === events.length
                ? `${events.length} events`
                : `${shown.length} of ${events.length} events`;
        const head = make('thead');
        const row = make('tr');
        for (const column of kind.columns) {
            row.append(make('th', undefined, column.title));
        }
        head.append(row);
        const rows = make('tbody');
        const onPage = shown.slice(page * size, (page + 1) * size);
        for (const event of onPage) {
            const line = make('tr');
            line.tabIndex = 0;
            line.title = 'Show all details of this event';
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
        pager.replaceChildren();
        if (pages === 1) {
            return;
        }
        const previous = make('button', 'page', 'Previous');
        previous.type = 'button';
        previous.disabled = page === 0;
        previous.addEventListener('click', () => {
            page--;
            showTable(table, pager, count);
        });
        const next = make('button', 'page', 'Next');
        next.type = 'button';
        next.disabled = page === pages - 1;
        next.addEventListener('click', () => {
            page++;
            showTable(table, pager, count);
        });
        pager.append(previous, make('span', 'where', `Page ${page + 1} of ${pages}`), next);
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
        const back = make('button', 'back', '← Back to the list');
        back.type = 'button';
        back.addEventListener('click', () => {
            showList();
            // back where the event was opened from, on the same page of the list
            lines.get(event)?.focus();
        });
        const list = make('dl', 'details');
        list.append(
            make('dt', undefined, 'time in your browser'),
            make('dd', undefined, time(event)),
        );
        for (const [path, value] of fields(event)) {
            list.append(make('dt', undefined, path), make('dd', undefined, value));
        }
        body.replaceChildren(back, list);
        back.focus();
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
        for (const tab of tabs.children) {
            tab.setAttribute('aria-selected', String(tab.dataset.kind === kind.id));
        }
        read();
    }

    /**
     * Builds the panel once.
     */
    function build() {
        dialog = make('dialog', 'panel');
        dialog.setAttribute('aria-label', TITLE);
        const head = make('header', 'head');
        const close = make('button', 'close', '×');
        close.type = 'button';
        close.title = 'Close';
        close.setAttribute('aria-label', 'Close');
        close.addEventListener('click', () => dialog.close());
        const madeBy = make('span', 'made-by');
        madeBy.append(
            icon('added this panel, which lists the Audit Trail of Marketing Cloud.'),
            MADE_BY,
        );
        head.append(make('h2', undefined, TITLE), madeBy, close);
        tabs = make('div', 'tabs');
        tabs.setAttribute('role', 'tablist');
        for (const item of KINDS) {
            const tab = make('button', 'tab', item.title);
            tab.type = 'button';
            tab.dataset.kind = item.id;
            tab.setAttribute('role', 'tab');
            tab.addEventListener('click', () => openList(item));
            tabs.append(tab);
        }
        const range = make('form', 'range');
        from = make('input', 'day');
        from.type = 'date';
        to = make('input', 'day');
        to.type = 'date';
        const today = new Date();
        to.value = day(today);
        from.value = day(
            new Date(today.getFullYear(), today.getMonth(), today.getDate() - DAYS_KEPT + 1),
        );
        const fromLabel = make('label', undefined, 'From ');
        fromLabel.append(from);
        const toLabel = make('label', undefined, 'to ');
        toLabel.append(to);
        const show = make('button', 'show', 'Show');
        show.type = 'submit';
        range.append(fromLabel, toLabel, show);
        range.addEventListener('submit', (submitted) => {
            submitted.preventDefault();
            read();
        });
        note = make('p', 'note');
        // read out by a screen reader when it changes: how far the reading is, or why nothing shows
        note.setAttribute('role', 'status');
        body = make('div', 'body');
        dialog.append(head, tabs, range, note, body);
        // a late answer must not fill a panel that was closed, and what was read goes with it
        dialog.addEventListener('close', () => {
            asked++;
            events = [];
            lines = new Map();
            body.replaceChildren();
        });
        document.body.append(dialog);
    }

    /**
     * Opens the panel on its first tab.
     */
    function open() {
        if (!dialog) {
            build();
        }
        if (!dialog.open) {
            dialog.showModal();
        }
        openList(KINDS[0]);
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
        link.title = TITLE;
        link.append(
            TITLE,
            ' ',
            icon(
                'added this menu entry, which opens the extension’s panel of the Audit Trail: the changes and sign-ins Marketing Cloud recorded.',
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

    // the menu is drawn after the page has loaded, and drawn again when the business unit changes
    const menu = new MutationObserver(addEntry);
    addEntry();
    menu.observe(document.documentElement, { childList: true, subtree: true });
})();
