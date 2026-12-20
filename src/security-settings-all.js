/*
 * SFMC UX Tools — compares the settings of all business units: Setup > Security > Security
 * Settings, the Login IP Allowlist and Setup > Company Settings > Account Settings. Read only:
 * nothing is changed in any business unit.
 *
 * The button "Compare business units" on any of these Marketing Cloud pages (security-settings.js)
 * asks this page, the Marketing Cloud page around it, to open the panel "Business Rules & Settings"
 * (business-rules.js) on its tab "Settings". A run of all-bus-run.js (all-bus-both.js) switches
 * this tab to each business unit the user has access to, one after another, reads its business
 * rules and its settings, and switches back to the business unit it started in. The settings are
 * read by security-settings.js in a hidden Init.aspx frame on the members host of the stack, where
 * these pages live.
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
    const LOADED = 'sfmc-ux-tools:security:loaded';

    const shared = globalThis.sfmcUxToolsBusinessRules;
    const engine = globalThis.sfmcUxToolsAllBus;
    const { NAME, make, legend } = shared;
    // the texts in the language of the user, from text.js; English without it
    const { t } = globalThis.sfmcUxToolsText ?? { t: (english) => english };
    // where the comparison is kept, in the tab's session storage (written by all-bus-both.js)
    const RESULT = 'sfmcUxToolsSecurityCompared';
    // what a business unit whose page has no such row shows for it
    const notShown = () => t('not shown');
    // the Login IP Allowlist, one more section after the settings; its entries count only where
    // the setting "IP Allowlisting List Source" says the business unit has its own list, and in
    // the top parent, whose list is the enterprise list
    const allowlist = () => t('Login IP Allowlist');
    const SOURCE_KEY = 'lblMemberIpWhitelistSource';
    const OWN_LIST = /business unit/i;
    const enterpriseList = () => t('Uses the enterprise list');
    // where an entry of the Login IP Allowlist applies, as Marketing Cloud's page names it, short
    const SOURCES = { any: 'API+GUI', 'user interface': 'GUI', 'api calls': 'API' };
    // the sections read from the Account Settings page (security-settings.js)
    const ACCOUNT_PREFIX = 'account-';

    // the search and the choice "Show only differences" of the comparison
    let text = '';
    let isOnlyDiffering = true;
    // what is said in place of the comparison when the last run read more than the tab can keep
    let tooLarge;
    // whether the panel is being opened by the button on one of Marketing Cloud's own pages
    let isFromSetup = false;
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
                    reject(
                        new Error(t('Security Settings could not be read in this business unit.')),
                    );
                }
            }

            window.addEventListener('message', heard);
            frame.src = `${MEMBERS}${INIT_PATH}`;
            document.body.append(frame);
        });
    }

    sessionReady = sessionSet();

    /**
     * Shows, in the panel, the start of a run that reads all business units (all-bus-both.js).
     */
    function prepare() {
        globalThis.sfmcUxToolsAllBusBoth.prepare('security', isFromSetup);
    }

    /**
     * Says that a Login IP Allowlist was not read as a whole.
     *
     * @param {number} read how many entries were read
     * @param {number} total how many the page says there are
     * @returns {string} the sentence
     */
    function onlySome(read, total) {
        return t('Only {read} of {total} entries could be read.', { read, total });
    }

    /**
     * What the comparison shows for the Login IP Allowlist of one business unit: its entries, one
     * per line and sorted by start address, when it uses a list of its own or is the top parent,
     * whose list is the enterprise list; else that it uses the enterprise list, because its own
     * list does not apply then.
     *
     * @param {object} [held] what was read in the business unit
     * @param {boolean} isEnterprise whether the business unit is the top parent
     * @returns {string} the text of its cell
     */
    function allowlistOf(held, isEnterprise) {
        const source = held?.sections
            ?.flatMap((section) => section.rows)
            .find((row) => row.key === SOURCE_KEY);
        if (!isEnterprise && source && !OWN_LIST.test(source.value)) {
            return enterpriseList();
        }
        if (held?.allowlistError) {
            return String(held.allowlistError);
        }
        const list = held?.allowlist;
        if (!Array.isArray(list?.entries)) {
            return notShown();
        }
        const lines = entryLines(list.entries).map(([range, note]) =>
            note ? `${range} ${note}` : range,
        );
        if (list.total > list.entries.length) {
            lines.push(onlySome(list.entries.length, list.total));
        }
        // an empty line between entries: an entry and its description belong together
        return lines.length ? lines.join('\n\n') : t('No entries');
    }

    /**
     * The entries of a Login IP Allowlist, sorted by start address: each as its range with where
     * it applies ("1.0.0.0 – 1.0.0.255 (GUI)"), and the description someone gave it.
     *
     * @param {object[]} entries the entries as read
     * @returns {string[][]} per entry, its range and its description (may be empty)
     */
    function entryLines(entries) {
        return entries
            .toSorted((one, other) =>
                String(one.start).localeCompare(String(other.start), undefined, { numeric: true }),
            )
            .map((entry) => {
                const source = String(entry.source ?? '').trim();
                const where = SOURCES[source.toLowerCase()] ?? source;
                return [
                    `${entry.start} – ${entry.end}${where ? ` (${where})` : ''}`,
                    String(entry.description ?? '').trim(),
                ];
            });
    }

    /**
     * Fills the cell of the Login IP Allowlist: each entry on its own line, its description in
     * grey.
     *
     * @param {HTMLElement} value the cell
     * @param {object} [held] what was read in the business unit
     */
    function fillEntries(value, held) {
        value.replaceChildren();
        for (const [index, [range, note]] of entryLines(held.allowlist.entries).entries()) {
            if (index) {
                value.append('\n\n');
            }
            value.append(range);
            if (note) {
                value.append(' ', make('span', 'note-text', note));
            }
        }
        const { total, entries } = held.allowlist;
        if (total > entries.length) {
            value.append('\n\n', onlySome(entries.length, total));
        }
    }

    /**
     * The comparison, as one line per setting, grouped by section, in the order the pages show
     * them, and the Login IP Allowlist right under the setting that says which list is used.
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
        // only for comparisons read since the extension reads the Login IP Allowlist too
        const held = result.units.map((unit) => result.results[unit.mid]);
        const hasAllowlist = held.some((item) => item?.allowlist || item?.allowlistError);
        const allowlistIn = (section) =>
            lineOf(
                section,
                allowlist(),
                held.map((item, index) =>
                    allowlistOf(item, result.units[index].mid === result.enterprise),
                ),
            );
        let isPlaced = !hasAllowlist;
        const lines = [];
        for (const [sectionId, section] of sections) {
            for (const [key, label] of section.rows) {
                const cells = result.units.map((unit) => {
                    const item = result.results[unit.mid];
                    const found = item?.sections
                        ?.find((part) => part.id === sectionId)
                        ?.rows.find((row) => row.key === key);
                    if (found) {
                        return found.value;
                    }
                    // a business unit whose Account Settings could not be read says why
                    return sectionId.startsWith(ACCOUNT_PREFIX) && item?.accountError
                        ? item.accountError
                        : notShown();
                });
                lines.push(lineOf(section.title, label, cells));
                // the list right under the setting that says which list a business unit uses
                if (key !== SOURCE_KEY || isPlaced) {
                    continue;
                }

                // and the two stay together: the list says little without the setting above it
                const list = allowlistIn(section.title);
                lines.at(-1).shownWith = list;
                lines.push(list);
                isPlaced = true;
            }
        }
        // where no business unit shows that setting, the list comes after all settings
        if (!isPlaced) {
            lines.push(allowlistIn(allowlist()));
        }
        // where no business unit's Account Settings could be read, one line says why
        const isAccountRead = sections.keys().some((id) => id.startsWith(ACCOUNT_PREFIX));
        if (!isAccountRead && held.some((item) => item?.accountError)) {
            lines.push(
                lineOf(
                    t('Account Settings'),
                    t('Account Settings'),
                    held.map((item) => item?.accountError ?? notShown()),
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
                (!isOnlyDiffering || item.isDiffering || item.shownWith?.isDiffering) &&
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
                { title: t('Section'), value: (item) => item.section },
                { title: t('Setting'), value: (item) => item.label },
                ...result.units.map((unit, index) => ({
                    title: `${unit.mid}\n${unit.name}`,
                    // the entries of the Login IP Allowlist on one line
                    value: (item) => item.cells[index].replaceAll(/\n+/gu, '; '),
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
                ? t('{count, plural, one {# setting} other {# settings}}', {
                      count: lines.length,
                  })
                : t('{shown} of {count, plural, one {# setting} other {# settings}}', {
                      shown: shown.length,
                      count: lines.length,
                  });
        // what is shown grey: a value the business unit has no own row or list for
        const grey = new Set([notShown(), enterpriseList()]);
        const titles = make('tr');
        titles.append(make('th', 'name-head', t('Setting')));
        // the business unit the tab is back in, after a run that ended at home: its name in bold
        const here = result.isHome ? result.start?.mid : undefined;
        for (const unit of result.units) {
            const title = make('th', 'unit', unit.name);
            if (unit.mid === here) {
                title.classList.add(`${NAME}-here`);
                title.title = t('The business unit you are in');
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
            const isEntries = item.label === allowlist();
            for (const [index, cell] of item.cells.entries()) {
                const value = make('td', undefined, cell);
                const held = result.results[result.units[index].mid];
                if (
                    isEntries &&
                    cell !== enterpriseList() &&
                    !held?.allowlistError &&
                    held?.allowlist?.entries?.length
                ) {
                    fillEntries(value, held);
                }
                if (grey.has(cell)) {
                    value.classList.add(`${NAME}-not-sent`);
                }
                if (cell.includes('\n')) {
                    value.classList.add(`${NAME}-lines`);
                }
                if (cell !== item.most) {
                    value.classList.add(`${NAME}-differs`);
                    value.title =
                        item.most === undefined
                            ? t(
                                  'The business units differ here, and no value is held by most of them',
                              )
                            : t('Differs from what most business units have: {value}', {
                                  value: item.most,
                              });
                }
                row.append(value);
            }
            list.append(row);
        }
        table.replaceChildren(head, list);
        return shown;
    }

    /**
     * Makes the button that leads to the start of a new run.
     *
     * @returns {HTMLButtonElement} the button
     */
    function readAgain() {
        const again = make('button', 'compare', t('Read again'));
        again.type = 'button';
        again.title = t('Reads the business rules and the settings of all business units anew');
        again.addEventListener('click', () => prepare());
        return again;
    }

    /**
     * Shows the comparison kept in this tab in the panel "Business Rules & Settings"; why it
     * could not be kept, or the start of a run when there is none.
     */
    function show() {
        const result = engine.loadResult(RESULT);
        const { body } = shared.panel();
        if (!result) {
            if (tooLarge) {
                body.replaceChildren(make('p', 'warning', tooLarge), readAgain());
            } else {
                prepare();
            }
            return;
        }
        const lines = compared(result);
        const at = new Date(result.at);
        const unitCount = result.units.length;
        const parts = [
            make(
                'p',
                'compared',
                Number.isNaN(at.getTime())
                    ? t('Read: {count, plural, one {# business unit} other {# business units}}.', {
                          count: unitCount,
                      })
                    : t(
                          'Read on {when}: {count, plural, one {# business unit} other {# business units}}.',
                          { when: at.toLocaleString(), count: unitCount },
                      ),
            ),
        ];
        const again = globalThis.sfmcUxToolsAllBusBoth?.updatedLine(result);
        if (again) {
            parts.push(make('p', 'kept', again));
        }
        const failures = result.failed ?? [];
        for (const failed of failures) {
            const said = t('Not read: {name} (MID {mid}). {reason}', {
                name: failed.name,
                mid: failed.mid,
                reason: failed.reason,
            });
            parts.push(make('p', 'warning', said));
        }
        if (!result.isHome) {
            parts.push(make('p', 'warning', engine.notHome(result)));
        }
        parts.push(
            make(
                'p',
                'about',
                t(
                    'The same value in two business units does not show that one inherits it from the other.',
                ),
            ),
            make(
                'p',
                'kept',
                t(
                    'Kept only in this browser tab, until you close it. SFMC UX Tools stores it nowhere else.',
                ),
            ),
        );
        const bar = make('div', 'bar');
        const search = make('input', 'search');
        search.type = 'search';
        search.placeholder = t('Search settings and values');
        search.setAttribute('aria-label', t('Search the comparison'));
        search.value = text;
        const only = make('label', 'only');
        const box = make('input');
        box.type = 'checkbox';
        box.checked = isOnlyDiffering;
        only.title = t(
            'Shows only the settings whose value is not the same in every business unit',
        );
        only.append(box, ` ${t('Show only differences')}`);
        const download = make('button', 'download', t('Download CSV'));
        download.type = 'button';
        download.title = t('Saves the comparison on show as a CSV file');
        bar.append(search, only, download, readAgain());
        const shownCount = make('p', 'count');
        const table = make('table', 'list');
        table.classList.add(`${NAME}-compare-table`);
        const scroll = make('div', 'scroll');
        scroll.append(table);
        let shown = showTable(result, lines, table, shownCount);
        search.addEventListener('input', () => {
            text = search.value;
            shown = showTable(result, lines, table, shownCount);
        });
        box.addEventListener('change', () => {
            isOnlyDiffering = box.checked;
            shown = showTable(result, lines, table, shownCount);
        });
        download.addEventListener('click', () => save(result, shown));
        parts.push(
            bar,
            legend([
                ['differs', t('45 minutes'), t('differs from the other business units')],
                ['not-sent', notShown(), t('the business unit’s page does not show the setting')],
            ]),
            shownCount,
            scroll,
        );
        body.replaceChildren(...parts);
        search.focus();
    }

    /**
     * How many business units the comparison kept in this tab holds.
     *
     * @returns {number} them; 0 when there is none
     */
    function count() {
        return engine.countResult(RESULT);
    }

    /**
     * Whether there is anything to show: a comparison, or why the last one could not be kept.
     *
     * @returns {boolean} whether there is
     */
    function hasComparison() {
        return Boolean(tooLarge) || engine.loadResult(RESULT) !== undefined;
    }

    /**
     * A new run ended: the search starts empty and shows only differences again.
     *
     * @param {string} [where] when the comparison was too large to keep: where the tab is now,
     * said after that
     */
    function renew(where) {
        text = '';
        isOnlyDiffering = true;
        tooLarge =
            where === undefined
                ? undefined
                : `${t('The settings of all business units are more than this browser tab can keep, so there is no comparison.')} ${where}`;
    }

    // what business-rules.js, all-bus-both.js and the tests use of this script
    const api = {
        show,
        read,
        count,
        hasComparison,
        renew,
    };
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsSecuritySettingsAll = api;

    // the button on a page of the settings opens the panel on the tab of the settings:
    // the run starts on its Start
    window.addEventListener('message', (event) => {
        if (!(event.origin === MEMBERS && event.data?.type === COMPARE)) {
            return;
        }

        isFromSetup = true;
        shared.open('security');
        isFromSetup = false;
    });

    // a page of the settings loaded inside Setup, as it does after a save: what the comparison
    // kept holds of this business unit is read again
    window.addEventListener('message', (event) => {
        if (event.origin === MEMBERS && event.data?.type === LOADED) {
            globalThis.sfmcUxToolsAllBusBoth?.refresh();
        }
    });
})();
