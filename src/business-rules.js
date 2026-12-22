/*
 * SFMC UX Tools — content script for the Marketing Cloud page that holds the user menu.
 *
 * Marketing Cloud's business rules are the switches and limits of an account: which features are
 * on, how many users or business units it may have. Only Salesforce Support can change them, and
 * Marketing Cloud shows them nowhere. This adds an entry "Business Rules & Settings" to the user
 * menu, below "Setup" and the extension's "Audit Trail", which opens a panel that lists them with
 * their state in plain words, their default, when they were changed and what they do: in the
 * extension's own words from business-rules-descriptions.js, with Marketing Cloud's description on
 * hover, or Marketing Cloud's where the extension has none; with a search and a filter. Its other tabs compare the business rules and the
 * Security Settings of all business units (business-rules-all.js, security-settings-all.js), read
 * in one run (all-bus-both.js). The list comes from Marketing Cloud's own server, through the page's
 * session, by a call that Marketing Cloud's apps make themselves but that is not documented, so
 * it may change. It is read again each time the panel opens, and nothing is kept once it closes.
 * How to read the rules whose values are not a plain on or off comes from
 * business-rules-map.js; a rule it does not explain is shown with its raw values, marked as not
 * decoded.
 */
(() => {
    'use strict';

    // the texts in the language of the user, from text.js, the first script of the manifest entry.
    // Without it the English texts are shown as they are written here
    const { t, ready } = globalThis.sfmcUxToolsText ?? {
        t: (english) => english,
        ready: Promise.resolve(),
    };
    // the links to this panel, kept by deep-link-shell.js, and its name in them
    const links = globalThis.sfmcUxToolsDeepLink?.panels;
    const LINK = 'business-rules';
    // said wherever this script adds something, so that nobody takes it for Marketing Cloud's own
    const MADE_BY = 'SFMC UX Tools';
    const ICON = chrome.runtime.getURL('icons/icon.svg');
    // where the page passes the call on to Marketing Cloud's server; it reads, and changes nothing
    const API = '/cloud/fuelapi/internal/v1/access/businessrules';
    const MARK = 'data-sfmc-ux-tools-rules';
    const NAME = 'sfmc-ux-tools-rules';
    // the entry "Setup" of the user menu, and the extension's entry "Audit Trail" that follows it
    const SETUP = '.mc-user-info-menu-apps a[href$="#app/Setup"]';
    const AUDIT_TRAIL = '[data-sfmc-ux-tools-audit]';
    const NO_DEFAULT = '–';
    // the views of the panel: this business unit, and the comparisons of all business units
    const VIEWS = ['one', 'all', 'security'];
    // what the background script asks every tab (see background.js), and the path of the page
    // that answers it
    const PING = 'sfmc-ux-tools:mc-tabs:ping';
    const SHELL_PATH = '/cloud/';
    // what the CSV file says where the extension has no note on a rule
    const NO_NOTE = '–';
    // the business unit the user is in, in the page's header: its name, and "MID: <id> <name>"
    const UNIT_NAME = '.mc-account-switcher-current-account-name';
    const UNIT_DETAILS = '.mc-account-switcher-current-account-details';
    const UNIT_MID = /MID:\s*(\d+)/u;
    // where anyone can tell what a rule does, or how the extension's note on it could read better
    const NEW_ISSUE = 'https://github.com/JoernBerkefeld/chrome-sfmc-ux-tools/issues/new';
    // where the texts of the extension are kept: in English, and translated per language
    const SOURCE = 'https://github.com/JoernBerkefeld/chrome-sfmc-ux-tools/blob/main/src/';
    const SHARE_NOTHING =
        'Please leave out anything that identifies an account, such as IDs, names or values that are not yours to share.';
    const KEEP_TITLE =
        'Please keep the title as it is: it tells which rule this is about and what kind of change it asks for.';
    const SOURCE_ASKED =
        'Where this comes from (Salesforce Support, documentation, your own tests):';
    const noAnswer = () => t('Marketing Cloud did not answer. Are you still logged in?');
    // the choices of the filter, and which rules each lets through
    const STATES = [
        { id: '', title: () => t('All rules'), isShown: () => true },
        { id: 'on', title: () => t('On'), isShown: (line) => line.isOn },
        { id: 'off', title: () => t('Off'), isShown: (line) => line.isOff },
        {
            id: 'value',
            title: () => t('With a number or text'),
            isShown: (line) => line.hasValue,
        },
        {
            id: 'changed',
            title: () => t('Changed from the default'),
            isShown: (line) => line.isChanged,
        },
        { id: 'unknown', title: () => t('Not decoded'), isShown: (line) => !line.isDecoded },
    ];

    let dialog;
    let views;
    let about;
    let unitLine;
    // the business unit the rules on show belong to: the one the user was in when they were read
    let unit = { mid: '', name: '' };
    let note;
    let body;
    // the button for the full screen, and whether the panel fills it
    let full;
    let isFull = false;
    // the rules read when the panel was opened, as lines of the table
    let lines = [];
    let state = '';
    let text = '';
    // counts what was asked for, so that a late answer for a closed panel is dropped
    let asked = 0;
    // the rows of the table on show, by their line
    let rows = new Map();
    // what business-rules-map.js knows, by the rule's name in lower case
    let known;
    // the extension's own descriptions, by the rule's name in lower case
    let ours;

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
     * What business-rules-map.js knows about a rule.
     *
     * @param {string} name the rule's name
     * @returns {object|undefined} its entry; nothing when it has none
     */
    function entry(name) {
        if (!known) {
            const map = globalThis.sfmcUxToolsBusinessRuleMap ?? {};
            known = new Map(Object.entries(map).map(([key, value]) => [key.toLowerCase(), value]));
        }
        return known.get(name.toLowerCase());
    }

    /**
     * What a rule does: the text of business-rules-descriptions.js, found by the rule's name, in
     * the language of the user; Marketing Cloud's description where it has none. Many of these
     * texts are Marketing Cloud's own: in English they count as Marketing Cloud's, in another
     * language as its translation.
     *
     * @param {string} name the rule's name
     * @param {string} original Marketing Cloud's description, as plain text
     * @returns {{description: string, original: string, isOwn: boolean, isTranslated: boolean}} the
     * description shown, Marketing Cloud's, whether the one shown is not Marketing Cloud's as it
     * is, and whether it is a translation of Marketing Cloud's
     */
    function described(name, original) {
        if (!ours) {
            const table = globalThis.sfmcUxToolsBusinessRuleDescriptions ?? {};
            ours = new Map(Object.entries(table).map(([key, value]) => [key.toLowerCase(), value]));
        }
        const own = ours.get(name.toLowerCase())?.();
        const shown = own ?? original;
        const isOwn = shown !== original;
        const english = globalThis.sfmcUxToolsText?.englishOf(shown) ?? shown;
        return { description: shown, original, isOwn, isTranslated: isOwn && english === original };
    }

    /**
     * The description of a line, to be shown: the extension's own, with Marketing Cloud's on hover,
     * or Marketing Cloud's as it is.
     *
     * @param {{description: string, original: string, isOwn: boolean}} item the line
     * @returns {string|HTMLSpanElement} the description
     */
    function descriptionOf(item) {
        if (!item.isOwn || !item.original) {
            return item.description;
        }
        const text = make('span', 'own-description', item.description);
        text.title = t('Marketing Cloud’s own description: {text}', { text: item.original });
        return text;
    }

    /**
     * A pair of values of a rule in plain words.
     *
     * @param {unknown} data the number Marketing Cloud sends as data
     * @param {unknown} quality the text Marketing Cloud sends as quality
     * @param {object} [about] what business-rules-map.js knows about the rule
     * @returns {{text: string, isDecoded: boolean}} the words, and whether they are known to be right
     */
    function reading(data, quality, about) {
        const extra = typeof quality === 'string' ? quality.trim() : '';
        const isNumber = Number.isFinite(data);
        if (isNumber) {
            switch (about?.reads) {
                case 'count': {
                    return {
                        text: t('{count} {unit}', { count: data, unit: about.unit }),
                        isDecoded: true,
                    };
                }
                case 'limit': {
                    if (data === 0) {
                        return { text: t('Off'), isDecoded: true };
                    }
                    if (data === 1 && /^\d+$/u.test(extra)) {
                        return {
                            text: t('On, {count} {unit}', { count: extra, unit: about.unit }),
                            isDecoded: true,
                        };
                    }
                    break;
                }
                case 'choice': {
                    if (Object.hasOwn(about.values, data)) {
                        return { text: about.values[data], isDecoded: true };
                    }
                    break;
                }
                default: {
                    // a switch: listed as one, or not listed at all. A rule listed with a note only
                    // stays not decoded
                    if (
                        !extra &&
                        (data === 0 || data === 1) &&
                        (!about || about.reads === 'switch')
                    ) {
                        return { text: t(data === 1 ? 'On' : 'Off'), isDecoded: true };
                    }
                }
            }
        }
        const raw = [`data ${isNumber ? data : String(data ?? '')}`];
        if (extra) {
            raw.push(`quality “${extra}”`);
        }
        return { text: raw.join(', '), isDecoded: false };
    }

    /**
     * Text without the markup that some descriptions hold. The parser runs no script and loads
     * nothing; only the text is used.
     *
     * @param {unknown} value the description
     * @returns {string} its text
     */
    function plain(value) {
        const parsed = new DOMParser().parseFromString(
            typeof value === 'string' ? value : '',
            'text/html',
        );
        return (parsed.body.textContent ?? '').replaceAll(/\s+/gu, ' ').trim();
    }

    /**
     * A date of Marketing Cloud's in the browser's time; the value itself where it cannot be read.
     *
     * @param {unknown} value the date
     * @returns {string} the date
     */
    function date(value) {
        if (!value) {
            return '';
        }
        const parsed = new Date(String(value));
        return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toLocaleDateString();
    }

    /**
     * One rule as a line of the table.
     *
     * @param {object} rule the rule as Marketing Cloud sends it
     * @returns {object} the line
     */
    function line(rule) {
        const name = String(rule.name);
        const about = entry(name);
        const now = reading(rule.data, rule.quality, about);
        // one rule comes without a default; it shows none and never counts as changed
        const hasDefault = 'dataDefault' in rule;
        const quality = typeof rule.quality === 'string' ? rule.quality.trim() : '';
        return {
            rule,
            about,
            name,
            state: now.text,
            isDecoded: now.isDecoded,
            byDefault: hasDefault
                ? reading(rule.dataDefault, rule.qualityDefault, about).text
                : NO_DEFAULT,
            isChanged:
                hasDefault &&
                (rule.data !== rule.dataDefault ||
                    quality !== String(rule.qualityDefault ?? '').trim()),
            isOn: Number.isFinite(rule.data) && rule.data !== 0,
            isOff: rule.data === 0,
            hasValue: Boolean(quality) || (Number.isFinite(rule.data) && rule.data > 1),
            changed: date(rule.modifiedDate),
            ...described(name, plain(rule.description)),
        };
    }

    /**
     * Reads the business rules through the page.
     *
     * @returns {Promise.<object[]>} the rules; an error that says why when there are none
     */
    async function ask() {
        let response;
        try {
            response = await fetch(API, {
                cache: 'no-store',
                credentials: 'same-origin',
                headers: { Accept: 'application/json' },
                method: 'GET',
                redirect: 'error',
            });
        } catch {
            throw new Error(noAnswer());
        }
        let answer;
        try {
            answer = await response.json();
        } catch {
            // an answer that is no JSON is told by its status
        }
        const isObject = typeof answer === 'object' && answer !== null && !Array.isArray(answer);
        if (!response.ok) {
            throw new Error(
                response.status === 403
                    ? t(
                          'Marketing Cloud does not hand out the business rules to your user. Which role or permission this takes is not documented; it is likely one of the administrator roles. After a role was added, log out of Marketing Cloud and in again: the session you are in keeps the rights it started with.',
                      )
                    : response.status === 401
                      ? noAnswer()
                      : answer?.message ||
                        t('Marketing Cloud answered with {status}.', { status: response.status }),
            );
        }
        const rules = isObject
            ? Object.values(answer).filter(
                  (rule) => typeof rule === 'object' && rule !== null && rule.name,
              )
            : [];
        if (rules.length === 0) {
            // an empty list would read as an account without rules, which none is
            throw new Error(t('Marketing Cloud sent no business rules that the panel could read.'));
        }
        return rules;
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
     * Reads the rules and shows them.
     */
    async function read() {
        const mine = ++asked;
        lines = [];
        body.replaceChildren();
        unit = currentUnit();
        unitLine.textContent = [unit.name, unit.mid && `MID ${unit.mid}`]
            .filter(Boolean)
            .join(' · ');
        unitLine.hidden = !unitLine.textContent;
        say(t('Reading…'));
        let rules;
        try {
            rules = await ask();
        } catch (ex) {
            if (mine === asked) {
                say(ex.message, true);
            }
            return;
        }
        if (mine !== asked) {
            return;
        }
        lines = rules
            .map((rule) => line(rule))
            .toSorted((first, second) => first.name.localeCompare(second.name));
        say();
        showList();
    }

    /**
     * The lines that the filter and the search let through.
     *
     * @returns {object[]} the lines
     */
    function filtered() {
        const words = text.trim().toLowerCase();
        const chosen = STATES.find((item) => item.id === state) ?? STATES[0];
        return lines.filter(
            (item) =>
                chosen.isShown(item) &&
                (!words ||
                    [
                        item.name,
                        item.description,
                        item.original,
                        item.about?.note ?? '',
                        item.state,
                    ].some((value) => value.toLowerCase().includes(words))),
        );
    }

    /**
     * The business unit the user is in, as the page's header shows it.
     *
     * @returns {{mid: string, name: string}} its MID and name; empty where the header shows none
     */
    function currentUnit() {
        const details = document.querySelector(UNIT_DETAILS)?.textContent ?? '';
        return {
            mid: UNIT_MID.exec(details)?.[1] ?? '',
            name: document.querySelector(UNIT_NAME)?.textContent.trim() ?? '',
        };
    }

    /**
     * Saves the rules that the filter and the search let through as a CSV file (csv.js): the
     * rule, its state in the business unit (one column, titled with the unit's MID and name), the
     * default, Marketing Cloud's description, and what the extension knows about it.
     */
    function save() {
        globalThis.sfmcUxToolsCsv.save(
            // the MID goes into the name, for Salesforce Support, which knows units by it
            `business-rules-${unit.mid ? `${unit.mid}-` : ''}${new Date().toISOString().slice(0, 10)}.csv`,
            [
                { title: t('Rule'), value: (item) => item.name },
                // MID and name in one cell, on two lines
                {
                    title:
                        [unit.mid, unit.name].filter(Boolean).join('\n') || t('This business unit'),
                    value: (item) => item.state,
                },
                { title: t('Default'), value: (item) => item.byDefault },
                { title: t('Salesforce description'), value: (item) => item.original },
                {
                    title: t('What it means (SFMC UX Tools)'),
                    value: (item) => item.about?.note ?? NO_NOTE,
                },
            ],
            filtered(),
        );
    }

    /**
     * Shows the filter, the search and the table.
     */
    function showList() {
        const bar = make('div', 'bar');
        const select = make('select', 'filter');
        select.setAttribute('aria-label', t('Show'));
        for (const item of STATES) {
            select.append(new Option(item.title(), item.id));
        }
        select.value = state;
        // only the table changes, so that the list keeps the focus while it is changed by keys
        select.addEventListener('change', () => {
            state = select.value;
            showTable(table, count);
        });
        const search = make('input', 'search');
        search.type = 'search';
        search.placeholder = t('Search rules and descriptions');
        search.setAttribute('aria-label', t('Search the business rules'));
        search.value = text;
        search.addEventListener('input', () => {
            text = search.value;
            showTable(table, count);
        });
        const download = make('button', 'download', t('Download CSV'));
        download.type = 'button';
        download.title = t(
            'Saves the rules that the filter and the search let through as a CSV file',
        );
        download.addEventListener('click', save);
        bar.append(search, select, download);
        // the comparison of all business units, by business-rules-all.js
        const all = globalThis.sfmcUxToolsBusinessRulesAll;
        if (all) {
            const compare = make('button', 'compare', t('Compare all business units'));
            compare.type = 'button';
            compare.title = t(
                'Reads the business rules and the settings of every business unit you have access to, to compare them',
            );
            compare.addEventListener('click', () => all.prepare());
            bar.append(compare);
        }
        const count = make('p', 'count');
        const table = make('table', 'list');
        // the table scrolls in its own box, which keeps its scroll bars in view
        const scroll = make('div', 'scroll');
        scroll.append(table);
        body.replaceChildren(
            bar,
            legend([
                ['changed', t('On'), t('changed from the default')],
                ['raw', 'data 2', t('not decoded: the values as Marketing Cloud sends them')],
            ]),
            count,
            scroll,
        );
        showTable(table, count);
        search.focus();
    }

    /**
     * The cell of a rule's state: its state, and marks for what is special about it.
     *
     * @param {object} item the line
     * @returns {HTMLTableCellElement} the cell
     */
    function stateCell(item) {
        // marked by its colour, which the legend above the table explains, to keep the table short
        const cell = make('td', undefined, item.state);
        const said = [];
        if (!item.isDecoded) {
            cell.classList.add(`${NAME}-raw`);
            said.push(
                t(
                    'How to read this rule is not known: these are the values as Marketing Cloud sends them.',
                ),
            );
        }
        if (item.isChanged) {
            cell.classList.add(`${NAME}-changed`);
            said.push(t('Differs from the default that Marketing Cloud sends for this rule.'));
        }
        cell.title = said.join(' ');
        return cell;
    }

    /**
     * A short legend of the colours of a table.
     *
     * @param {[string, string, string][]} marks the class of each colour, a value shown in it,
     * and what it means
     * @returns {HTMLParagraphElement} the legend
     */
    function legend(marks) {
        const line = make('p', 'legend');
        for (const [part, value, says] of marks) {
            const sample = make('span', 'sample', value);
            sample.classList.add(`${NAME}-${part}`);
            line.append(sample, ` ${says}`);
        }
        return line;
    }

    /**
     * Marketing Cloud's own description of a rule, folded away when the extension has a note of
     * its own, so that the two do not say the same twice.
     *
     * @param {object} item the line
     * @returns {HTMLDetailsElement} the folded description
     */
    function folded(item) {
        const details = make('details', 'salesforce');
        details.append(
            make(
                'summary',
                undefined,
                // the extension's own words are not Salesforce's: Salesforce's are on their hover.
                // A translation still says what Salesforce says
                t(
                    item.isOwn && item.original && !item.isTranslated
                        ? 'What the rule does'
                        : 'What Salesforce says',
                ),
            ),
            descriptionOf(item),
        );
        return details;
    }

    /**
     * The body of an issue that improves a text of the extension: the text in English and, when
     * the user saw it translated, as seen; then the request for a better English text and,
     * optionally, a better translation; and the files the two are kept in.
     *
     * @param {string} rule the rule's name
     * @param {string} shown the text as the panel shows it
     * @param {'note'|'description'|'translation'} kind which text it is: the extension's note, its
     * own description, or its translation of Marketing Cloud's description
     * @returns {string[]} the paragraphs
     */
    function improving(rule, shown, kind) {
        const texts = globalThis.sfmcUxToolsText;
        const folder = texts?.shipped ?? '';
        const english = texts?.englishOf(shown) ?? shown;
        const what = {
            note: `The note of ${MADE_BY}`,
            description: `The description of ${MADE_BY}`,
            translation: 'The description of Marketing Cloud',
        }[kind];
        const source = kind === 'note' ? 'business-rules-map.js' : 'business-rules-descriptions.js';
        const paragraphs = [
            KEEP_TITLE,
            'Business rule: `' + rule + '`',
            `${what} reads, in English:`,
            `> ${english}`,
        ];
        if (folder) {
            const name = new Intl.DisplayNames(['en'], { type: 'language' }).of(folder) ?? folder;
            paragraphs.push(
                `What you saw, in ${name}:`,
                `> ${shown}`,
                'How it should read in English:',
                `Optionally, how it should read in ${name}:`,
                SOURCE_ASKED,
                `The English text is kept in ${SOURCE}${source}, the ${name} one in ${SOURCE}lang/${folder}/${kind === 'note' ? 'settings' : 'rules'}.json.`,
            );
        } else {
            paragraphs.push(
                'How it should read in English:',
                SOURCE_ASKED,
                `The English text is kept in ${SOURCE}${source}.`,
            );
        }
        paragraphs.push(SHARE_NOTHING);
        return paragraphs;
    }

    /**
     * A link that opens a new issue on GitHub about a rule, in a new tab: to tell what a rule
     * without a text of the extension does, or to improve the extension's note or description of
     * it. It names the rule and quotes that text; none of the account's values go into it.
     *
     * @param {object} item the line
     * @returns {HTMLAnchorElement} the link
     */
    function shareLink(item) {
        const note = item.about?.note;
        const named = 'Business rule: `' + item.name + '`';
        const address = new URL(NEW_ISSUE);
        // the text of the extension to improve: its note, else its own description
        const own = note ?? (item.isOwn ? item.description : undefined);
        // the two kinds start differently, so that they are told apart in the list of issues
        address.searchParams.set(
            'title',
            own
                ? `[Business rule: improve description] ${item.name}`
                : `[Business rule: new description] ${item.name}`,
        );
        address.searchParams.set(
            'body',
            (own
                ? improving(
                      item.name,
                      own,
                      note ? 'note' : item.isTranslated ? 'translation' : 'description',
                  )
                : [
                      KEEP_TITLE,
                      named,
                      'What the rule does, and how to read its values (data and quality):',
                      SOURCE_ASKED,
                      SHARE_NOTHING,
                  ]
            ).join('\n\n'),
        );
        const link = make('a', 'share', t('Improve this description'));
        link.href = address.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.title = t(
            'Opens a new issue for SFMC UX Tools on GitHub in a new tab, with the rule’s name filled in',
        );
        return link;
    }

    /**
     * The cell of a rule's description, with the extension's note below it.
     *
     * @param {object} item the line
     * @returns {HTMLTableCellElement} the cell
     */
    function descriptionCell(item) {
        const cell = make('td');
        if (item.about?.note) {
            const added = make('div', 'note-added');
            added.append(
                icon(
                    t(
                        'SFMC UX Tools: added this note to Marketing Cloud’s description. Source: {source}.',
                        { source: item.about.source },
                    ),
                ),
                ` ${item.about.note} `,
                shareLink(item),
            );
            cell.append(added);
            if (item.description) {
                cell.append(folded(item));
            }
        } else {
            cell.append(descriptionOf(item));
            const ask = make('div', 'share-first');
            ask.append(
                icon(
                    item.isTranslated
                        ? t(
                              'SFMC UX Tools: translated Marketing Cloud’s description and asks you to improve it, as a new issue on GitHub.',
                          )
                        : t(
                              item.isOwn
                                  ? 'SFMC UX Tools: wrote this description in its own words and asks you to improve it, as a new issue on GitHub.'
                                  : 'SFMC UX Tools: asks you to improve Marketing Cloud’s description, as a new issue on GitHub.',
                          ),
                ),
                ' ',
                shareLink(item),
            );
            cell.append(ask);
        }
        return cell;
    }

    /**
     * Fills the table with the lines that the filter and the search let through.
     *
     * @param {HTMLTableElement} table the table
     * @param {HTMLElement} count where it says how many rules are let through
     */
    function showTable(table, count) {
        const shown = filtered();
        count.textContent =
            shown.length === lines.length
                ? t('{count, plural, one {# rule} other {# rules}}', { count: lines.length })
                : t('{shown} of {count, plural, one {# rule} other {# rules}}', {
                      shown: shown.length,
                      count: lines.length,
                  });
        const head = make('thead');
        const titles = make('tr');
        const headings = [t('Rule'), t('State'), t('Default'), t('Last changed'), t('Description')];
        for (const title of headings) {
            titles.append(make('th', undefined, title));
        }
        head.append(titles);
        const list = make('tbody');
        for (const item of shown) {
            const row = make('tr');
            row.tabIndex = 0;
            row.title = t('Show all values of this rule');
            row.append(
                make('td', 'name', item.name),
                stateCell(item),
                make('td', undefined, item.byDefault),
                make('td', undefined, item.changed),
                descriptionCell(item),
            );
            const details = () => showDetails(item);
            // a click on a link of the row opens that link, and one on Salesforce's folded
            // description unfolds it: neither opens the details
            row.addEventListener('click', (click) => {
                if (!click.target.closest('a, details')) {
                    details();
                }
            });
            row.addEventListener('keydown', (keyboard) => {
                if (
                    keyboard.target !== row ||
                    !(keyboard.key === 'Enter' || keyboard.key === ' ')
                ) {
                    return;
                }

                keyboard.preventDefault();
                details();
            });
            list.append(row);
        }
        table.replaceChildren(head, list);
        rows = new Map(shown.map((item, index) => [item, list.children[index]]));
    }

    /**
     * Shows all values of one rule in place of the list.
     *
     * @param {object} item the line
     */
    function showDetails(item) {
        const back = make('button', 'back', t('← Back to the list'));
        back.type = 'button';
        back.addEventListener('click', () => {
            showList();
            // back where the rule was opened from
            rows.get(item)?.focus();
        });
        const list = make('dl', 'details');
        const add = (term, value) => {
            list.append(make('dt', undefined, term), make('dd', undefined, value));
        };
        add(t('Rule'), item.name);
        add(
            t('State'),
            item.isDecoded ? item.state : t('{state} (not decoded)', { state: item.state }),
        );
        add(t('Default'), item.byDefault);
        if (item.about) {
            add(t('How SFMC UX Tools reads it'), item.about.source);
        }
        if (item.about?.note) {
            add(t('Note of SFMC UX Tools'), item.about.note);
        }
        // the values as Marketing Cloud sends them, the description included as plain text
        for (const [key, value] of Object.entries(item.rule)) {
            add(key, value === null || value === undefined ? '' : String(value));
        }
        body.replaceChildren(back, list);
        back.focus();
    }

    /**
     * Builds the panel once.
     */
    function build() {
        dialog = make('dialog', 'panel');
        dialog.setAttribute('aria-label', t('Business Rules & Settings'));
        const head = make('header', 'head');
        const close = make('button', 'close', '×');
        close.type = 'button';
        close.title = t('Close');
        close.setAttribute('aria-label', t('Close'));
        close.addEventListener('click', () => dialog.close());
        full = make('button', 'full', t('Full screen'));
        full.type = 'button';
        full.title = t('Shows the panel on the whole screen');
        full.hidden = true;
        full.addEventListener('click', () => setFull(!isFull));
        // Esc or F11 ends the browser's full screen: the panel goes back to its size too
        document.addEventListener('fullscreenchange', () => {
            if (isFull && !document.fullscreenElement) {
                setFull(false);
            }
        });
        const madeBy = make('span', 'made-by');
        madeBy.append(
            icon(
                t(
                    'SFMC UX Tools: added this panel, which lists the business rules of Marketing Cloud and compares the business rules and settings of all business units.',
                ),
            ),
            MADE_BY,
        );
        head.append(
            make('h2', undefined, t('Business Rules & Settings')),
            madeBy,
            ...(links ? [links.button()] : []),
            full,
            close,
        );
        about = make(
            'p',
            'about',
            t(
                'The switches and limits of the business unit you are in, as Marketing Cloud hands them out. Only Salesforce Support can change them. Marketing Cloud’s descriptions are not always right; the notes of SFMC UX Tools below some of them say what is known.',
            ),
        );
        unitLine = make('p', 'unit');
        // the three views
        views = make('div', 'views');
        views.setAttribute('role', 'tablist');
        for (const id of VIEWS) {
            const tab = make('button', 'view', tabTitle(id, 0));
            tab.type = 'button';
            tab.dataset.view = id;
            tab.setAttribute('role', 'tab');
            tab.addEventListener('click', () => showView(id));
            views.append(tab);
        }
        note = make('p', 'note');
        // read out by a screen reader when it changes: that it is reading, or why nothing shows
        note.setAttribute('role', 'status');
        body = make('div', 'body');
        dialog.append(head, views, unitLine, about, note, body);
        // a late answer must not fill a panel that was closed, and what was read goes with it
        dialog.addEventListener('close', () => {
            links?.hide(LINK);
            setFull(false);
            asked++;
            lines = [];
            rows = new Map();
            body.replaceChildren();
        });
        document.body.append(dialog);
    }

    /**
     * The name of a view on its tab, with the number of business units its comparison holds.
     *
     * @param {string} view the view
     * @param {number} count the business units of its comparison; 0 when it has none
     * @returns {string} the name
     */
    function tabTitle(view, count) {
        if (view === 'one') {
            return t('This business unit');
        }
        if (view === 'all') {
            return count
                ? t('Business rules of all business units ({count})', { count })
                : t('Business rules of all business units');
        }
        return count
            ? t('Settings of all business units ({count})', { count })
            : t('Settings of all business units');
    }

    /**
     * Shows one of the three views: the rules of the business unit the user is in, read anew, the
     * comparison of the business rules of all business units (business-rules-all.js), or that of
     * their Security Settings (security-settings-all.js). Each of the two shows the start of a run
     * while none is kept; nothing runs before its Start button is clicked. All three tabs always
     * show. Only the tab of a script that this page does not have is left out.
     *
     * @param {'one'|'all'|'security'} id the view
     */
    function showView(id) {
        const compared = new Map([
            ['all', globalThis.sfmcUxToolsBusinessRulesAll],
            ['security', globalThis.sfmcUxToolsSecuritySettingsAll],
        ]);
        const has = (view) => compared.get(view)?.hasComparison() ?? false;
        const shown = compared.get(id) ? id : 'one';
        links?.show(LINK, shown);
        views.hidden = !compared.get('all') && !compared.get('security');
        for (const tab of views.children) {
            const { view } = tab.dataset;
            tab.setAttribute('aria-selected', String(view === shown));
            if (view === 'one') {
                continue;
            }
            const count = compared.get(view)?.count() ?? 0;
            tab.hidden = !compared.get(view);
            tab.textContent = tabTitle(view, count);
        }
        about.hidden = shown !== 'one';
        // a comparison is wide: it can take the whole screen
        full.hidden = shown === 'one' || !has(shown);
        if (full.hidden) {
            setFull(false);
        }
        if (shown !== 'one') {
            asked++;
            unitLine.hidden = true;
            say();
            compared.get(shown).show();
            return;
        }
        read();
    }

    /**
     * Shows the panel on the whole screen, with the browser in full screen, or back as it was.
     *
     * @param {boolean} isOn whether to fill the screen
     */
    function setFull(isOn) {
        if (isOn === isFull) {
            return;
        }
        isFull = isOn;
        dialog.classList.toggle(`${NAME}-is-full`, isOn);
        full.textContent = t(isOn ? 'Exit full screen' : 'Full screen');
        full.title = t(
            isOn ? 'Shows the panel at its usual size' : 'Shows the panel on the whole screen',
        );
        browserScreen(isOn);
    }

    /**
     * Puts the browser into its full screen, or takes it out.
     *
     * @param {boolean} isOn whether the browser shows the page on the whole screen
     */
    async function browserScreen(isOn) {
        try {
            if (isOn) {
                await document.documentElement.requestFullscreen?.();
                // the panel was closed while the browser was still on its way
                if (!isFull && document.fullscreenElement) {
                    await document.exitFullscreen();
                }
            } else if (document.fullscreenElement) {
                await document.exitFullscreen();
            }
        } catch {
            // where the browser refuses its full screen, the panel still fills the window
        }
    }

    /**
     * Opens the panel.
     *
     * @param {'one'|'all'|'security'} [id] the view to show; the rules of the business unit the
     * user is in unless told otherwise
     */
    function open(id = 'one') {
        if (!dialog) {
            build();
        }
        if (!dialog.open) {
            dialog.showModal();
        }
        state = '';
        text = '';
        showView(id);
        // what the user changed in this business unit since the comparison was read
        globalThis.sfmcUxToolsAllBusBoth?.refresh();
    }

    /**
     * Draws a comparison again, if the panel shows it right now: not while its tab shows the
     * start of a run or something else.
     *
     * @param {'all'|'security'} id the view of the comparison
     */
    function redraw(id) {
        const tab = [...(views?.children ?? [])].find((item) => item.dataset.view === id);
        if (
            dialog?.open &&
            tab?.getAttribute('aria-selected') === 'true' &&
            body.querySelector(`.${NAME}-compared`)
        ) {
            showView(id);
        }
    }

    /**
     * Adds the entry to the user menu, below "Setup" and the extension's "Audit Trail", unless it
     * is there.
     */
    function addEntry() {
        const setup = document.querySelector(SETUP)?.closest('li');
        if (!setup || setup.parentElement.querySelector(`[${CSS.escape(MARK)}]`)) {
            return;
        }
        const before = setup.parentElement.querySelector(AUDIT_TRAIL) ?? setup;
        // built like the entries of the menu, to look like them
        const item = make('li');
        item.className = setup.className;
        item.setAttribute(MARK, '');
        const link = make('a');
        // the page finds its apps by the address after "#"; this entry must not be taken for one
        link.href = '#';
        link.title = t('Business Rules & Settings');
        // the icon stays behind the name: the menu is a little too narrow for both, and the name
        // may run into the menu's right padding instead
        link.style.whiteSpace = 'nowrap';
        link.append(
            t('Business Rules & Settings'),
            ' ',
            icon(
                t(
                    'SFMC UX Tools: added this menu entry, which opens the extension’s list of the business rules of Marketing Cloud, its switches and limits, and the comparison of the business rules and settings of all business units.',
                ),
            ),
        );
        link.addEventListener('click', (clicked) => {
            clicked.preventDefault();
            clicked.stopPropagation();
            open();
        });
        item.append(link);
        before.after(item);
    }

    // the background script asks every tab whether it shows Marketing Cloud, before the business
    // units are compared (see business-rules-all.js); only this page, not the page that switches
    // the business unit, answers, with its title, so that the user can tell the tabs apart
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (
            message?.type !== PING ||
            sender.id !== chrome.runtime.id ||
            sender.tab ||
            location.pathname !== SHELL_PATH
        ) {
            return false;
        }
        sendResponse({ isPage: true, title: document.title });
        return false;
    });

    // what business-rules-all.js uses of this script: content scripts of one world share nothing
    // but their global object
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- see above
    globalThis.sfmcUxToolsBusinessRules = {
        NAME,
        MADE_BY,
        NO_NOTE,
        NO_DEFAULT,
        make,
        icon,
        entry,
        reading,
        plain,
        described,
        descriptionOf,
        ask,
        currentUnit,
        open,
        redraw,
        legend,
        folded,
        panel: () => ({ body, say, unitLine, about, close: () => dialog?.close() }),
    };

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

    start();
})();
