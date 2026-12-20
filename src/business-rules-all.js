/*
 * SFMC UX Tools — compares the business rules of all business units, for the panel "Business
 * Rules and Security" (business-rules.js).
 *
 * Marketing Cloud hands out the business rules of the business unit the session is in only. So
 * the button "Compare all business units" lets the run of all-bus-run.js switch this tab to each
 * business unit the user has access to, one after another, read its rules and its Security
 * Settings (all-bus-both.js), and switch back to the business unit it started in. Each switch
 * reloads Marketing Cloud, in every tab of it, so the panel first says which other tabs show
 * Marketing Cloud and offers to bring each to the front.
 *
 * The comparison stays in the tab's session storage, for the panel's tab "Business rules of all
 * business units", until the browser tab is closed. Nothing is kept anywhere else. While there is
 * none, that tab shows the start of a run.
 */
(() => {
    'use strict';

    const shared = globalThis.sfmcUxToolsBusinessRules;
    const engine = globalThis.sfmcUxToolsAllBus;
    // the texts in the language of the user, from text.js; English without it
    const { t } = globalThis.sfmcUxToolsText ?? { t: (english) => english };
    const {
        NAME,
        NO_NOTE,
        NO_DEFAULT,
        make,
        icon,
        entry,
        reading,
        plain,
        described,
        descriptionOf,
        legend,
        folded,
    } = shared;
    // where the comparison is kept, in the tab's session storage (written by all-bus-both.js)
    const RESULT = 'sfmcUxToolsRulesCompared';
    // what a business unit that does not send a rule shows for it
    const notSent = () => t('not sent');

    // the search and the choice "Show only differences" of the comparison
    let text = '';
    let isOnlyDiffering = true;
    // what is said in place of the comparison when the last run read more than the tab can keep
    let tooLarge;

    /**
     * The rules of one business unit as the comparison keeps them: their values; each description
     * goes once into the descriptions of all business units.
     *
     * @param {object[]} rules the rules as Marketing Cloud sends them
     * @param {object} descriptions the descriptions so far, by rule; added to
     * @returns {object} the values, by rule
     */
    function valuesOf(rules, descriptions) {
        const values = {};
        for (const rule of rules) {
            const name = String(rule.name);
            const kept = { data: rule.data, quality: rule.quality };
            // one rule comes without a default
            if ('dataDefault' in rule) {
                kept.dataDefault = rule.dataDefault;
                kept.qualityDefault = rule.qualityDefault;
            }
            values[name] = kept;
            descriptions[name] ??= plain(rule.description);
        }
        return values;
    }

    /**
     * Shows, in the panel, the start of a run that reads all business units (all-bus-both.js).
     */
    function prepare() {
        globalThis.sfmcUxToolsAllBusBoth.prepare('all');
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
                    value ? reading(value.data, value.quality, about).text : notSent(),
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
                    ...described(name, result.descriptions?.[name] ?? ''),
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
                    [
                        item.name,
                        item.description,
                        item.original,
                        item.about?.note ?? '',
                        ...item.cells,
                    ].some((value) => value.toLowerCase().includes(words))),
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
                { title: t('Rule'), value: (item) => item.name },
                ...result.units.map((unit, index) => ({
                    title: `${unit.mid}\n${unit.name}`,
                    value: (item) => item.cells[index],
                })),
                { title: t('Default'), value: (item) => item.byDefault },
                { title: t('Salesforce description'), value: (item) => item.original },
                {
                    title: t('What it means (SFMC UX Tools)'),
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
                ? t('{count, plural, one {# rule} other {# rules}}', { count: lines.length })
                : t('{shown} of {count, plural, one {# rule} other {# rules}}', {
                      shown: shown.length,
                      count: lines.length,
                  });
        const titles = make('tr');
        titles.append(make('th', 'name-head', t('Rule')));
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
        titles.append(make('th', undefined, t('Default')), make('th', undefined, t('Description')));
        const head = make('thead');
        head.append(titles);
        const list = make('tbody');
        for (const item of shown) {
            const row = make('tr');
            row.append(make('td', 'name', item.name));
            for (const cell of item.cells) {
                const value = make('td', undefined, cell);
                if (cell === notSent()) {
                    value.classList.add(`${NAME}-not-sent`);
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
            const description = make('td');
            if (item.about?.note) {
                const added = make('div', 'note-added');
                added.append(
                    icon(
                        t(
                            'SFMC UX Tools: added this note to Marketing Cloud’s description. Source: {source}.',
                            { source: item.about.source },
                        ),
                    ),
                    ` ${item.about.note}`,
                );
                description.append(added);
                if (item.description) {
                    description.append(folded(descriptionOf(item)));
                }
            } else {
                description.append(descriptionOf(item));
            }
            row.append(make('td', undefined, item.byDefault), description);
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
        again.title = t(
            'Reads the business rules and the Security Settings of all business units anew',
        );
        again.addEventListener('click', () => prepare());
        return again;
    }

    /**
     * Shows the comparison kept in this tab in the panel; why it could not be kept, or the start
     * of a run when there is none.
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
                'kept',
                t(
                    'Kept only in this browser tab, until you close it. SFMC UX Tools stores it nowhere else.',
                ),
            ),
        );
        const bar = make('div', 'bar');
        const search = make('input', 'search');
        search.type = 'search';
        search.placeholder = t('Search rules, values and descriptions');
        search.setAttribute('aria-label', t('Search the comparison'));
        search.value = text;
        const only = make('label', 'only');
        const box = make('input');
        box.type = 'checkbox';
        box.checked = isOnlyDiffering;
        only.title = t('Shows only the rules whose value is not the same in every business unit');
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
                ['differs', t('On'), t('differs from the other business units')],
                ['not-sent', notSent(), t('the business unit does not have the rule')],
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
                : `${t('The business rules of all business units are more than this browser tab can keep, so there is no comparison.')} ${where}`;
    }

    // what business-rules.js and all-bus-both.js use of this script
    const api = {
        prepare,
        show,
        count,
        hasComparison,
        renew,
        valuesOf,
    };
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsBusinessRulesAll = api;
})();
