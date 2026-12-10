/*
 * SFMC UX Tools — compares the business rules of all business units, for the panel "Business
 * Rules" (business-rules.js).
 *
 * Marketing Cloud hands out the business rules of the business unit the session is in only. So
 * the button "Compare all business units" lets the run of all-bus-run.js switch this tab to each
 * business unit the user has access to, one after another, read its rules, and switch back to the
 * business unit it started in. Each switch reloads Marketing Cloud, in every tab of it, so the
 * panel first says which other tabs show Marketing Cloud and offers to bring each to the front.
 *
 * The comparison stays in the tab's session storage, for the panel's tab "All business units",
 * until the browser tab is closed. Nothing is kept anywhere else.
 */
(() => {
    'use strict';

    const shared = globalThis.sfmcUxToolsBusinessRules;
    const engine = globalThis.sfmcUxToolsAllBus;
    const {
        NAME,
        MADE_BY,
        NO_NOTE,
        NO_DEFAULT,
        make,
        icon,
        entry,
        reading,
        plain,
        legend,
        folded,
    } = shared;
    // the kind of the run (all-bus-run.js), and where the run and the comparison are kept, in the
    // tab's session storage
    const KIND = 'business-rules';
    const RUN = 'sfmcUxToolsRulesRun';
    const RESULT = 'sfmcUxToolsRulesCompared';
    // what a business unit that does not send a rule shows for it
    const NOT_SENT = 'not sent';
    const TOO_LARGE =
        'The business rules of all business units are more than this browser tab can keep, so there is no comparison.';
    const KEPT =
        'Kept only in this browser tab, until you close it. SFMC UX Tools stores it nowhere else.';

    // the search and the choice "Show only differences" of the comparison
    let text = '';
    let isOnlyDiffering = true;

    /**
     * Keeps the rules of one business unit in the run: their values, and each description once.
     *
     * @param {object} run the run
     * @param {string} mid the MID of the business unit
     * @param {object[]} rules the rules as Marketing Cloud sends them
     */
    function record(run, mid, rules) {
        const values = {};
        run.extra.descriptions ??= {};
        for (const rule of rules) {
            const name = String(rule.name);
            const kept = { data: rule.data, quality: rule.quality };
            // one rule comes without a default
            if ('dataDefault' in rule) {
                kept.dataDefault = rule.dataDefault;
                kept.qualityDefault = rule.qualityDefault;
            }
            values[name] = kept;
            run.extra.descriptions[name] ??= plain(rule.description);
        }
        run.results[mid] = values;
    }

    /**
     * Shows, in the panel, what the comparison does, and warns about the other tabs of Marketing
     * Cloud, with a button to bring each to the front. Nothing switches before "Start".
     */
    function prepare() {
        const { body, say, unitLine, about } = shared.panel();
        // the line on the rules of this business unit does not fit what follows
        unitLine.hidden = true;
        about.hidden = true;
        engine.prepare(body, KIND, { say, onCancel: () => shared.open('one') });
    }

    /**
     * The comparison, as one line per rule.
     *
     * @param {object} result the comparison kept
     * @returns {object[]} the lines, by name
     */
    function compared(result) {
        const names = new Set(
            result.units.flatMap((unit) => Object.keys(result.results[unit.mid] ?? {})),
        );
        return [...names]
            .toSorted((first, second) => first.localeCompare(second))
            .map((name) => {
                const about = entry(name);
                const values = result.units.map((unit) => result.results[unit.mid]?.[name]);
                const cells = values.map((value) =>
                    value ? reading(value.data, value.quality, about).text : NOT_SENT,
                );
                // what most business units have; a cell that differs from it is marked. When no
                // value is held by more business units than every other, there is none, and
                // every cell of the rule is marked
                const counts = new Map();
                for (const cell of cells) {
                    counts.set(cell, (counts.get(cell) ?? 0) + 1);
                }
                const [first, second] = [...counts].toSorted((one, other) => other[1] - one[1]);
                const most = second?.[1] === first[1] ? undefined : first[0];
                // the default, with the MIDs that have it when they do not agree
                const defaults = new Map();
                for (const [index, value] of values.entries()) {
                    if (!value || !('dataDefault' in value)) {
                        continue;
                    }
                    const said = reading(value.dataDefault, value.qualityDefault, about).text;
                    defaults.set(said, [...(defaults.get(said) ?? []), result.units[index].mid]);
                }
                const byDefault =
                    defaults.size > 1
                        ? [...defaults]
                              .map(([said, mids]) => `${said} (MID ${mids.join(', ')})`)
                              .join('; ')
                        : (defaults.keys().next().value ?? NO_DEFAULT);
                return {
                    name,
                    about,
                    cells,
                    most,
                    isDiffering: counts.size > 1,
                    byDefault,
                    description: result.descriptions?.[name] ?? '',
                };
            });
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
                    [item.name, item.description, item.about?.note ?? '', ...item.cells].some(
                        (value) => value.toLowerCase().includes(words),
                    )),
        );
    }

    /**
     * Saves the comparison on show as a CSV file (csv.js): the rule, one column per business
     * unit (titled with its MID and name, on two lines), the default, Marketing Cloud's
     * description, and what the extension knows about it.
     *
     * @param {object} result the comparison kept
     * @param {object[]} shown the lines on show
     */
    function save(result, shown) {
        globalThis.sfmcUxToolsCsv.save(
            // the enterprise ID goes into the name, for Salesforce Support
            `business-rules-all-bus-${result.enterprise ? `${result.enterprise}-` : ''}${new Date().toISOString().slice(0, 10)}.csv`,
            [
                { title: 'Rule', value: (item) => item.name },
                ...result.units.map((unit, index) => ({
                    title: `${unit.mid}\n${unit.name}`,
                    value: (item) => item.cells[index],
                })),
                { title: 'Default', value: (item) => item.byDefault },
                { title: 'Salesforce description', value: (item) => item.description },
                {
                    title: `What it means (${MADE_BY})`,
                    value: (item) => item.about?.note ?? NO_NOTE,
                },
            ],
            shown,
        );
    }

    /**
     * Fills the table of the comparison with the lines let through.
     *
     * @param {object} result the comparison kept
     * @param {object[]} lines all lines
     * @param {HTMLTableElement} table the table
     * @param {HTMLElement} count where it says how many rules are let through
     * @returns {object[]} the lines let through
     */
    function showTable(result, lines, table, count) {
        const shown = shownOf(lines);
        count.textContent =
            shown.length === lines.length
                ? `${lines.length} rules`
                : `${shown.length} of ${lines.length} rules`;
        const titles = make('tr');
        titles.append(make('th', 'name-head', 'Rule'));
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
        titles.append(make('th', undefined, 'Default'), make('th', undefined, 'Description'));
        const head = make('thead');
        head.append(titles);
        const list = make('tbody');
        for (const item of shown) {
            const row = make('tr');
            row.append(make('td', 'name', item.name));
            for (const cell of item.cells) {
                const value = make('td', undefined, cell);
                if (cell === NOT_SENT) {
                    value.classList.add(`${NAME}-not-sent`);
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
            const description = make('td');
            if (item.about?.note) {
                const added = make('div', 'note-added');
                added.append(
                    icon(
                        `added this note to Marketing Cloud’s description. Source: ${item.about.source}.`,
                    ),
                    ` ${item.about.note}`,
                );
                description.append(added);
                if (item.description) {
                    description.append(folded(item.description));
                }
            } else {
                description.append(item.description);
            }
            row.append(make('td', undefined, item.byDefault), description);
            list.append(row);
        }
        table.replaceChildren(head, list);
        return shown;
    }

    /**
     * Shows the comparison kept in this tab in the panel.
     */
    function show() {
        const result = engine.loadResult(KIND);
        const { body } = shared.panel();
        if (!result) {
            shared.open('one');
            return;
        }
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
        parts.push(make('p', 'kept', KEPT));
        const bar = make('div', 'bar');
        const search = make('input', 'search');
        search.type = 'search';
        search.placeholder = 'Search rules, values and descriptions';
        search.setAttribute('aria-label', 'Search the comparison');
        search.value = text;
        const only = make('label', 'only');
        const box = make('input');
        box.type = 'checkbox';
        box.checked = isOnlyDiffering;
        only.title = 'Shows only the rules whose value is not the same in every business unit';
        only.append(box, ' Show only differences');
        const download = make('button', 'download', 'Download CSV');
        download.type = 'button';
        download.title = 'Saves the comparison on show as a CSV file';
        const again = make('button', 'compare', 'Read again');
        again.type = 'button';
        again.title = 'Reads the business rules of all business units anew';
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
                ['differs', 'On', 'differs from the other business units'],
                ['not-sent', 'not sent', 'the business unit does not have the rule'],
            ]),
            count,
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
        return engine.countResult(KIND);
    }

    // what business-rules.js uses of this script; go is the switch itself, replaced by the tests
    const api = {
        prepare,
        show,
        count,
        go: (address) => engine.go(address),
    };
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsBusinessRulesAll = api;

    // the run (all-bus-run.js); a run of the business rules that this tab holds goes on here
    engine.register(KIND, {
        texts: {
            running: 'Comparing the business rules of all business units',
            about: 'compares the business rules of all business units.',
            otherTab: 'Another tab is reading the business rules of all business units.',
            tooLarge: TOO_LARGE,
            what: 'the business rules',
        },
        keys: { run: RUN, result: RESULT },
        read: () => shared.ask(),
        store: record,
        go: (address) => api.go(address),
        onFinished: () => {
            text = '';
            isOnlyDiffering = true;
            shared.open('all');
        },
        onStartFailed: (message) => {
            shared.open('one');
            shared.panel().say(message, true);
        },
    });
})();
