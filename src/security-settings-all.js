/*
 * SFMC UX Tools — compares the Security Settings of all business units (Setup > Security >
 * Security Settings). Read only: nothing is changed in any business unit.
 *
 * The button "Compare business units" on Marketing Cloud's own Security Settings page
 * (security-settings.js) asks this page, the Marketing Cloud page around it, to open a panel. Its
 * "Start" lets the run of all-bus-run.js switch this tab to each business unit the user has
 * access to, one after another, read its Security Settings, and switch back to the business unit
 * it started in. The settings are read by security-settings.js in the hidden Init.aspx frame that
 * Marketing Cloud always keeps in this page: it is on the members host of the stack, where the
 * Security Settings page lives.
 *
 * The comparison stays in the tab's session storage until the browser tab is closed. Nothing is
 * kept anywhere else.
 */
(() => {
    'use strict';

    // the Marketing Cloud page of a stack, and the members host of the same stack
    const SHELL_HOST = /^mc\.([a-z\d-]+)\.exacttarget\.com$/i;
    const stack = SHELL_HOST.exec(location.hostname)?.[1];
    if (!stack) {
        return;
    }
    const MEMBERS = `https://members.${stack}.exacttarget.com`;
    // a page of the classic host that shows nothing but 'Initialize', and loads fast
    const INIT_PATH = '/Init.aspx';
    // Marketing Cloud's own frame on that page, with the business unit in its address
    const INIT_PAGE = /\/init\.aspx$/i;
    // what the Security Settings page and the Init.aspx frame tell this page (security-settings.js)
    const COMPARE = 'sfmc-ux-tools:security:compare';
    const READ = 'sfmc-ux-tools:security:read';
    const VALUES = 'sfmc-ux-tools:security:values';
    const READY = 'sfmc-ux-tools:security:ready';

    const shared = globalThis.sfmcUxToolsBusinessRules;
    const engine = globalThis.sfmcUxToolsAllBus;
    const { NAME, MADE_BY, make, icon, legend } = shared;
    // the kind of the run (all-bus-run.js), and where the run and the comparison are kept, in the
    // tab's session storage
    const KIND = 'security';
    const RUN = 'sfmcUxToolsSecurityRun';
    const RESULT = 'sfmcUxToolsSecurityCompared';
    const TITLE = 'Security Settings of all business units';
    // what a business unit whose page has no such row shows for it
    const NOT_SHOWN = 'not shown';
    const TOO_LARGE =
        'The Security Settings of all business units are more than this browser tab can keep, so there is no comparison.';
    const KEPT =
        'Kept only in this browser tab, until you close it. SFMC UX Tools stores it nowhere else.';
    const NOT_INHERITED =
        'The same value in two business units does not show that one inherits it from the other.';
    const NOT_READ = 'Security Settings could not be read in this business unit.';
    // the Login IP Allowlist, one more section after the settings; its entries count only where
    // the setting "IP Allowlisting List Source" says the business unit has its own list
    const ALLOWLIST = 'Login IP Allowlist';
    const ENTRIES = 'Entries';
    const SOURCE_KEY = 'lblMemberIpWhitelistSource';
    const OWN_LIST = /business unit/i;
    const ENTERPRISE_LIST = 'Uses the enterprise list';
    const NO_ENTRIES = 'No entries';
    // what is shown grey: a value the business unit has no own row or list for
    const GREY = new Set([NOT_SHOWN, ENTERPRISE_LIST]);

    // the panel, built once, with its line that says something and its body
    let dialog;
    let note;
    let body;
    // the search and the choice "Show only differences" of the comparison
    let text = '';
    let isOnlyDiffering = true;
    // each request gets its own number, so that a late answer to an earlier one is not taken
    let asked = 0;
    // watched from the start of this page, so the load of Marketing Cloud's Init.aspx frame is seen
    // even when the browser's record of requests (Resource Timing) is full and has no entry for it
    let sessionReady;

    /**
     * Waits until Marketing Cloud's own hidden Init.aspx frame has loaded. That frame carries the
     * business unit the shell switched to and sets up the session of the classic host for it.
     * Seen live: a frame of the extension that loaded before it got no reader in about one business
     * unit out of five, and answered at once when loaded again after it. Before that frame, a
     * read could also meet the session of the business unit before.
     *
     * Marketing Cloud adds the frame by script after this page has loaded; its load is known from
     * the browser's record of the request (Resource Timing) when it came before this call.
     *
     * @returns {Promise.<void>} once the frame has loaded
     */
    function sessionSet() {
        return new Promise((resolve) => {
            let frame;
            const observer = new MutationObserver(() => look());

            /**
             * Finds Marketing Cloud's Init.aspx frame, not one of the extension's.
             */
            function look() {
                frame = [...document.querySelectorAll('iframe:not([data-sfmc-ux-tools])')].find(
                    (item) => {
                        try {
                            const address = new URL(item.src, location.href);
                            return address.origin === MEMBERS && INIT_PAGE.test(address.pathname);
                        } catch {
                            return false;
                        }
                    },
                );
                if (!frame) {
                    return;
                }
                observer.disconnect();
                if (
                    performance.getEntriesByName(frame.src).some((entry) => entry.responseEnd > 0)
                ) {
                    resolve();
                } else {
                    frame.addEventListener('load', () => resolve(), { once: true });
                }
            }

            look();
            if (!frame) {
                observer.observe(document.documentElement, { childList: true, subtree: true });
            }
        });
    }

    /**
     * Reads the Security Settings of the business unit the session is in, through a hidden
     * Init.aspx frame of its own on the classic host, where security-settings.js reads the page:
     * waits until the reader in that frame says it is ready, asks it, and takes its answer only
     * from it. The frame is removed once the answer is in.
     *
     * Its own frame, opened once Marketing Cloud's Init.aspx frame has loaded (sessionSet): seen
     * live, Marketing Cloud's frame itself had no reader at all in one business unit, while a new
     * frame on the same page answered at once.
     *
     * There is no time limit: a reader that never answers leaves the run waiting, and the user ends
     * it with Cancel on the overlay.
     *
     * @returns {Promise.<{sections: object[]}>} the settings, by section
     */
    async function read() {
        const id = `${Date.now()}-${++asked}`;
        sessionReady ??= sessionSet();
        await sessionReady;
        return new Promise((resolve, reject) => {
            const frame = document.createElement('iframe');
            frame.hidden = true;
            frame.dataset.sfmcUxTools = 'security-settings';

            /**
             * Takes the answer to this request, once the reader said it is ready.
             *
             * @param {MessageEvent} event the message
             */
            function heard(event) {
                const { data } = event;
                if (event.origin !== MEMBERS || event.source !== frame.contentWindow) {
                    return;
                }
                if (data?.type === READY) {
                    frame.contentWindow.postMessage({ type: READ, id }, MEMBERS);
                    return;
                }
                if (data?.type !== VALUES || data.id !== id) {
                    return;
                }
                window.removeEventListener('message', heard);
                frame.remove();
                if (data.error) {
                    reject(new Error(String(data.error)));
                } else if (Array.isArray(data.data?.sections) && data.data.sections.length > 0) {
                    resolve(data.data);
                } else {
                    reject(new Error(NOT_READ));
                }
            }

            window.addEventListener('message', heard);
            frame.src = `${MEMBERS}${INIT_PATH}`;
            document.body.append(frame);
        });
    }

    sessionReady = sessionSet();

    /**
     * Shows a line above the body, or none.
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
     * Opens the panel, built once, in the look of the panel "Business Rules".
     */
    function open() {
        if (!dialog) {
            dialog = make('dialog', 'panel');
            dialog.classList.add('sfmc-ux-tools-security-panel');
            dialog.setAttribute('aria-label', TITLE);
            const head = make('header', 'head');
            const close = make('button', 'close', '×');
            close.type = 'button';
            close.title = 'Close';
            close.setAttribute('aria-label', 'Close');
            close.addEventListener('click', () => dialog.close());
            const madeBy = make('span', 'made-by');
            madeBy.append(
                icon(
                    'added this panel, which compares the Security Settings of all business units.',
                ),
                MADE_BY,
            );
            head.append(make('h2', undefined, TITLE), madeBy, close);
            note = make('p', 'note');
            note.setAttribute('role', 'status');
            body = make('div', 'body');
            dialog.append(head, note, body);
            document.body.append(dialog);
        }
        if (!dialog.open) {
            dialog.showModal();
        }
        say();
    }

    /**
     * Shows, in the panel, what the comparison does, and warns about the other tabs of Marketing
     * Cloud. Nothing switches before "Start".
     */
    function prepare() {
        open();
        engine.prepare(body, KIND, {
            say,
            onCancel: () => (engine.loadResult(KIND) ? show() : dialog.close()),
        });
    }

    /**
     * What the comparison shows for the Login IP Allowlist of one business unit: its entries, one
     * per line and sorted by start address, when it uses a list of its own; else that it uses the
     * enterprise list, because its own list does not apply then.
     *
     * @param {object} [held] what was read in the business unit
     * @returns {string} the text of its cell
     */
    function allowlistOf(held) {
        const source = held?.sections
            ?.flatMap((section) => section.rows)
            .find((row) => row.key === SOURCE_KEY);
        if (source && !OWN_LIST.test(source.value)) {
            return ENTERPRISE_LIST;
        }
        if (held?.allowlistError) {
            return String(held.allowlistError);
        }
        const list = held?.allowlist;
        if (!Array.isArray(list?.entries)) {
            return NOT_SHOWN;
        }
        const lines = list.entries
            .toSorted((one, other) =>
                String(one.start).localeCompare(String(other.start), undefined, { numeric: true }),
            )
            .map((entry) =>
                [
                    `${entry.start} – ${entry.end}`,
                    ...[entry.description, entry.source].filter(Boolean),
                ].join(' · '),
            );
        if (list.total > list.entries.length) {
            lines.push(`Only ${list.entries.length} of ${list.total} entries could be read.`);
        }
        return lines.length ? lines.join('\n') : NO_ENTRIES;
    }

    /**
     * The comparison, as one line per setting, grouped by section, in the order the pages show
     * them, and the Login IP Allowlist after them.
     *
     * @param {object} result the comparison kept
     * @returns {object[]} the lines
     */
    function compared(result) {
        const sections = new Map();
        for (const unit of result.units) {
            const held = result.results[unit.mid]?.sections ?? [];
            for (const section of held) {
                if (!sections.has(section.id)) {
                    sections.set(section.id, { title: section.title, rows: new Map() });
                }
                const { rows } = sections.get(section.id);
                for (const row of section.rows) {
                    if (!rows.has(row.key)) {
                        rows.set(row.key, row.label);
                    }
                }
            }
        }
        const lines = [];
        for (const [sectionId, section] of sections) {
            for (const [key, label] of section.rows) {
                const cells = result.units.map((unit) => {
                    const found = result.results[unit.mid]?.sections
                        ?.find((item) => item.id === sectionId)
                        ?.rows.find((row) => row.key === key);
                    return found ? found.value : NOT_SHOWN;
                });
                lines.push(lineOf(section.title, label, cells));
            }
        }
        // only for comparisons read since the extension reads the Login IP Allowlist too
        const held = result.units.map((unit) => result.results[unit.mid]);
        if (held.some((item) => item?.allowlist || item?.allowlistError)) {
            lines.push(
                lineOf(
                    ALLOWLIST,
                    ENTRIES,
                    held.map((item) => allowlistOf(item)),
                ),
            );
        }
        return lines;
    }

    /**
     * One line of the comparison, with what most business units have: a cell that differs from it
     * is marked. When no value is held by more business units than every other, there is none, and
     * every cell of the line is marked.
     *
     * @param {string} section the title of its section
     * @param {string} label its name
     * @param {string[]} cells its value in each business unit
     * @returns {object} the line
     */
    function lineOf(section, label, cells) {
        const counts = new Map();
        for (const cell of cells) {
            counts.set(cell, (counts.get(cell) ?? 0) + 1);
        }
        const [first, second] = [...counts].toSorted((one, other) => other[1] - one[1]);
        const most = second?.[1] === first[1] ? undefined : first[0];
        return { section, label, cells, most, isDiffering: counts.size > 1 };
    }

    /**
     * The lines that the choice "Show only differences" and the search let through.
     *
     * @param {object[]} lines the lines
     * @returns {object[]} them
     */
    function shownOf(lines) {
        const words = text.trim().toLowerCase();
        return lines.filter(
            (item) =>
                (!isOnlyDiffering || item.isDiffering) &&
                (!words ||
                    [item.section, item.label, ...item.cells].some((value) =>
                        value.toLowerCase().includes(words),
                    )),
        );
    }

    /**
     * Saves the comparison on show as a CSV file (csv.js): the section, the setting, and one
     * column per business unit (titled with its MID and name, on two lines).
     *
     * @param {object} result the comparison kept
     * @param {object[]} shown the lines on show
     */
    function save(result, shown) {
        globalThis.sfmcUxToolsCsv.save(
            // the enterprise ID goes into the name, for Salesforce Support
            `security-settings-all-bus-${result.enterprise ? `${result.enterprise}-` : ''}${new Date().toISOString().slice(0, 10)}.csv`,
            [
                { title: 'Section', value: (item) => item.section },
                { title: 'Setting', value: (item) => item.label },
                ...result.units.map((unit, index) => ({
                    title: `${unit.mid}\n${unit.name}`,
                    // the entries of the Login IP Allowlist on one line
                    value: (item) => item.cells[index].replaceAll('\n', '; '),
                })),
            ],
            shown,
        );
    }

    /**
     * Fills the table of the comparison with the lines let through, each section under its title.
     *
     * @param {object} result the comparison kept
     * @param {object[]} lines all lines
     * @param {HTMLTableElement} table the table
     * @param {HTMLElement} count where it says how many settings are let through
     * @returns {object[]} the lines let through
     */
    function showTable(result, lines, table, count) {
        const shown = shownOf(lines);
        count.textContent =
            shown.length === lines.length
                ? `${lines.length} settings`
                : `${shown.length} of ${lines.length} settings`;
        const titles = make('tr');
        titles.append(make('th', 'name-head', 'Setting'));
        // the business unit the tab is back in, after a run that ended at home: its name in bold
        const here = result.isHome ? result.start?.mid : undefined;
        for (const unit of result.units) {
            const title = make('th', 'unit', unit.name);
            if (unit.mid === here) {
                title.classList.add(`${NAME}-here`);
                title.title = 'The business unit you are in';
            }
            title.append(make('br'), make('span', 'mid', `MID ${unit.mid}`));
            titles.append(title);
        }
        const head = make('thead');
        head.append(titles);
        const list = make('tbody');
        let section;
        for (const item of shown) {
            if (item.section !== section) {
                section = item.section;
                const row = make('tr', 'section');
                const title = make('th');
                // the title in its own box, so that it can stay at the left while the business
                // units scroll sideways (business-rules.css)
                title.append(make('span', 'section-title', section));
                title.colSpan = result.units.length + 1;
                title.scope = 'colgroup';
                row.append(title);
                list.append(row);
            }
            const row = make('tr');
            row.append(make('td', 'name', item.label));
            for (const cell of item.cells) {
                const value = make('td', undefined, cell);
                if (GREY.has(cell)) {
                    value.classList.add(`${NAME}-not-sent`);
                }
                if (cell.includes('\n')) {
                    value.classList.add(`${NAME}-lines`);
                }
                if (cell !== item.most) {
                    value.classList.add(`${NAME}-differs`);
                    value.title =
                        item.most === undefined
                            ? 'The business units differ here, and no value is held by most of them'
                            : `Differs from what most business units have: ${item.most}`;
                }
                row.append(value);
            }
            list.append(row);
        }
        table.replaceChildren(head, list);
        return shown;
    }

    /**
     * Shows the comparison kept in this tab in the panel; the prepare block when there is none.
     */
    function show() {
        const result = engine.loadResult(KIND);
        if (!result) {
            prepare();
            return;
        }
        open();
        const lines = compared(result);
        const at = new Date(result.at);
        const when = Number.isNaN(at.getTime()) ? '' : ` on ${at.toLocaleString()}`;
        const parts = [
            make('p', 'compared', `Read${when}: ${result.units.length} business units.`),
        ];
        const failures = result.failed ?? [];
        for (const failed of failures) {
            const said = `Not read: ${failed.name} (MID ${failed.mid}). ${failed.reason}`;
            parts.push(make('p', 'warning', said));
        }
        if (!result.isHome) {
            parts.push(make('p', 'warning', engine.notHome(result)));
        }
        parts.push(make('p', 'about', NOT_INHERITED), make('p', 'kept', KEPT));
        const bar = make('div', 'bar');
        const search = make('input', 'search');
        search.type = 'search';
        search.placeholder = 'Search settings and values';
        search.setAttribute('aria-label', 'Search the comparison');
        search.value = text;
        const only = make('label', 'only');
        const box = make('input');
        box.type = 'checkbox';
        box.checked = isOnlyDiffering;
        only.title = 'Shows only the settings whose value is not the same in every business unit';
        only.append(box, ' Show only differences');
        const download = make('button', 'download', 'Download CSV');
        download.type = 'button';
        download.title = 'Saves the comparison on show as a CSV file';
        const again = make('button', 'compare', 'Read again');
        again.type = 'button';
        again.title = 'Reads the Security Settings of all business units anew';
        again.addEventListener('click', () => prepare());
        bar.append(search, only, download, again);
        const count = make('p', 'count');
        const table = make('table', 'list');
        table.classList.add(`${NAME}-compare-table`);
        const scroll = make('div', 'scroll');
        scroll.append(table);
        let shown = showTable(result, lines, table, count);
        search.addEventListener('input', () => {
            text = search.value;
            shown = showTable(result, lines, table, count);
        });
        box.addEventListener('change', () => {
            isOnlyDiffering = box.checked;
            shown = showTable(result, lines, table, count);
        });
        download.addEventListener('click', () => save(result, shown));
        parts.push(
            bar,
            legend([
                ['differs', '45 minutes', 'differs from the other business units'],
                ['not-sent', NOT_SHOWN, 'the business unit’s page does not show the setting'],
            ]),
            count,
            scroll,
        );
        body.replaceChildren(...parts);
        search.focus();
    }

    // what the tests use of this script; go is the switch itself, replaced by the tests
    const api = {
        show,
        read,
        go: (address) => engine.go(address),
    };
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsSecuritySettingsAll = api;

    // the button on the Security Settings page only opens the panel: the run starts on its Start
    window.addEventListener('message', (event) => {
        if (event.origin === MEMBERS && event.data?.type === COMPARE) {
            show();
        }
    });

    // the run (all-bus-run.js); a run of the Security Settings that this tab holds goes on here
    engine.register(KIND, {
        texts: {
            running: 'Comparing the Security Settings of all business units',
            about: 'compares the Security Settings of all business units.',
            otherTab: 'Another tab is reading the Security Settings of all business units.',
            tooLarge: TOO_LARGE,
            what: 'the Security Settings',
        },
        keys: { run: RUN, result: RESULT },
        read: () => api.read(),
        go: (address) => api.go(address),
        onFinished: () => {
            text = '';
            isOnlyDiffering = true;
            show();
        },
        onStartFailed: (message) => {
            open();
            const again = make('button', 'compare', 'Read again');
            again.type = 'button';
            again.addEventListener('click', () => prepare());
            body.replaceChildren(again);
            say(message, true);
        },
    });
})();
