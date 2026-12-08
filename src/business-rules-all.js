/*
 * SFMC UX Tools — compares the business rules of all business units, for the panel "Business
 * Rules" (business-rules.js).
 *
 * Marketing Cloud hands out the business rules of the business unit the session is in only. So
 * the button "Compare all business units" switches this tab to each business unit the user has
 * access to, one after another, reads its rules, and switches back to the business unit it started
 * in. Each switch reloads Marketing Cloud, in every tab of it, so the panel first says which other
 * tabs show Marketing Cloud and offers to bring each to the front.
 *
 * While it runs, what it has read is kept in the tab's session storage, which survives the reloads;
 * every load of the page reads the business unit that was asked for, or, at the end, shows the
 * comparison. The comparison stays in that session storage, for the panel's tab "All business
 * units", until the browser tab is closed. Nothing is kept anywhere else.
 */
(() => {
    'use strict';

    const shared = globalThis.sfmcUxToolsBusinessRules;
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
    // where the run and the comparison are kept, in the tab's session storage
    const RUN = 'sfmcUxToolsRulesRun';
    const RESULT = 'sfmcUxToolsRulesCompared';
    // where the page passes calls on to the REST API: the business units of the account, and the
    // one the session is in
    const ACCOUNTS = '/cloud/fuelapi/platform-internal/v1/accounts';
    const CURRENT = `${ACCOUNTS}/@current`;
    // how many business units are asked for at once (as deep-link-shell.js does)
    const PAGE_SIZE = 50;
    // the top parent in that list, seen live; its MID is the enterprise ID
    const ENTERPRISE = 'ENTERPRISE_2';
    // the page that switches the business unit and then opens the address it is given, and the
    // Marketing Cloud page, the only one this script acts on
    const SWITCH_PATH = '/cloud/context-switch.html';
    const SHELL_PATH = '/cloud/';
    // what the page asks the background script about the other tabs (see background.js)
    const TABS_LIST = 'sfmc-ux-tools:mc-tabs:list';
    const TABS_SHOW = 'sfmc-ux-tools:mc-tabs:show';
    // how far a run is, told to the background script, which passes it on to the other tabs that
    // show Marketing Cloud (see background.js); what such a tab asks when it loads; and the one tab
    // it brings to the front, the tab of the run
    const RUN_STATE = 'sfmc-ux-tools:mc-run:state';
    const RUN_SHOW = 'sfmc-ux-tools:mc-run:show';
    const RUN_ASK = 'sfmc-ux-tools:mc-run:ask';
    const RUN_FOCUS = 'sfmc-ux-tools:mc-run:focus';
    // the clock over the page counts seconds
    const SECOND = 1000;
    const MINUTE = 60;
    // what a business unit that does not send a rule shows for it
    const NOT_SENT = 'not sent';
    const TOO_LARGE =
        'The business rules of all business units are more than this browser tab can keep, so there is no comparison.';
    const KEPT =
        'Kept only in this browser tab, until you close it. SFMC UX Tools stores it nowhere else.';

    // the overlay over the page while the business units are read, in this tab or another one,
    // and its clock
    let overlay;
    let clock;
    // the search and the choice "Show only differences" of the comparison
    let text = '';
    let isOnlyDiffering = true;
    // true once Cancel was clicked: a step that is still waiting for an answer then ends there
    let isStopped = false;
    // the run this page started, until it is stopped: a Start after a Cancel must not let the
    // cancelled run go on when its first answer comes in later
    let active;
    // how often the background script told this tab about another tab's run
    let news = 0;
    // true while the overlay shows another tab's run
    let isWatching = false;

    /**
     * Reads a value kept in the tab's session storage.
     *
     * @param {string} key its name
     * @returns {object|undefined} the value; nothing when there is none or it cannot be read
     */
    function load(key) {
        let kept;
        try {
            kept = JSON.parse(sessionStorage.getItem(key) ?? 'null');
        } catch {
            // not what this script kept: as if nothing was kept
        }
        return typeof kept === 'object' && kept !== null ? kept : undefined;
    }

    /**
     * Keeps a value in the tab's session storage, or removes it.
     *
     * @param {string} key its name
     * @param {object} [value] the value; nothing removes it
     * @returns {boolean} true when it was kept or removed; false when the storage refused it, for
     * example because it is full
     */
    function isKept(key, value) {
        try {
            if (value === undefined) {
                sessionStorage.removeItem(key);
            } else {
                sessionStorage.setItem(key, JSON.stringify(value));
            }
            return true;
        } catch {
            return false;
        }
    }

    /**
     * Asks Marketing Cloud's server something through the page.
     *
     * @param {string} path where
     * @returns {Promise.<object>} the answer
     */
    async function get(path) {
        const response = await fetch(path, {
            cache: 'no-store',
            credentials: 'same-origin',
            headers: { Accept: 'application/json' },
            method: 'GET',
            redirect: 'error',
        });
        if (!response.ok) {
            throw new Error(`Marketing Cloud answered with ${response.status}.`);
        }
        return response.json();
    }

    /**
     * The MID of the business unit the session is in, as Marketing Cloud's server says.
     *
     * @returns {Promise.<string>} the MID; empty when it cannot be read
     */
    async function currentMid() {
        try {
            const current = await get(CURRENT);
            return current?.accountId === undefined ? '' : String(current.accountId);
        } catch {
            return '';
        }
    }

    /**
     * The business units the user has access to, and the MID of the account's top parent.
     *
     * @returns {Promise.<{units: {mid: string, name: string}[], enterprise: string, others: number}>}
     * them, and how many business units of the account the user has no access to
     */
    async function businessUnits() {
        const items = [];
        for (let page = 1; ; page++) {
            const answer = await get(`${ACCOUNTS}?$pageSize=${PAGE_SIZE}&$page=${page}`);
            const found = Array.isArray(answer?.items) ? answer.items : [];
            items.push(...found);
            // the count ends the reading only when the answer has one
            if (
                found.length < PAGE_SIZE ||
                (Number.isSafeInteger(answer?.count) && items.length >= answer.count)
            ) {
                break;
            }
        }
        const enterprise = items.find((item) => item?.accountType === ENTERPRISE);
        const open = items.filter(
            (item) => item?.hasAccess === true && item.accountId !== undefined,
        );
        return {
            units: open.map((item) => ({
                mid: String(item.accountId),
                name: String(item.name ?? ''),
            })),
            enterprise: enterprise ? String(enterprise.accountId) : '',
            others: items.length - open.length,
        };
    }

    /**
     * Sends this tab to a business unit; Marketing Cloud then loads its page anew.
     *
     * @param {string} mid the MID of the business unit
     */
    function switchTo(mid) {
        const home = location.origin + SHELL_PATH;
        api.go(`${location.origin}${SWITCH_PATH}?m=${mid}&h=${encodeURIComponent(home)}`);
    }

    /**
     * Keeps the rules of one business unit in the run: their values, and each description once.
     *
     * @param {object} run the run
     * @param {string} mid the MID of the business unit
     * @param {object[]} rules the rules as Marketing Cloud sends them
     */
    function record(run, mid, rules) {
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
            run.descriptions[name] ??= plain(rule.description);
        }
        run.results[mid] = values;
    }

    /**
     * The time since a moment, as minutes and seconds, such as 1:05, or 1:02:05 past an hour.
     *
     * @param {string} since the moment, as an ISO date
     * @returns {string} the time
     */
    function elapsed(since) {
        const seconds = Math.max(0, Math.floor((Date.now() - Date.parse(since)) / SECOND)) || 0;
        const parts = [
            Math.floor(seconds / MINUTE / MINUTE),
            Math.floor(seconds / MINUTE) % MINUTE,
            seconds % MINUTE,
        ];
        const [hours, ...rest] = parts;
        return [...(hours ? [hours] : []), ...rest]
            .map((part, index) => (index === 0 ? String(part) : String(part).padStart(2, '0')))
            .join(':');
    }

    /**
     * Puts the overlay over the whole page, which blocks the page until the overlay is closed,
     * with a spinner, a line of progress, and a clock that counts up.
     *
     * @param {{progress: string, since: string, told: string, button: HTMLButtonElement}} shown
     * what it shows
     */
    function cover({ progress, since, told, button }) {
        isWatching = false;
        if (!overlay) {
            overlay = make('dialog', 'run');
            overlay.setAttribute('aria-label', 'Comparing all business units');
            // only its button closes it
            overlay.addEventListener('cancel', (escape) => escape.preventDefault());
            // Chrome lets a page without a click since its load close a dialog on Escape anyway,
            // and these pages were just reloaded: the key itself is stopped, wherever the focus is
            document.addEventListener(
                'keydown',
                (key) => {
                    if (key.key === 'Escape' && overlay.open) {
                        key.preventDefault();
                    }
                },
                { capture: true },
            );
            overlay.addEventListener('close', () => clearInterval(clock));
            document.body.append(overlay);
        }
        const head = make('h2');
        head.append(
            icon('compares the business rules of all business units.'),
            ' Comparing the business rules of all business units',
        );
        const line = make('p', 'run-progress');
        line.setAttribute('role', 'status');
        line.append(make('span', 'spinner'), progress);
        const time = make('p', 'run-time');
        const tick = () => {
            time.textContent = `Time so far: ${elapsed(since)}`;
        };
        tick();
        clearInterval(clock);
        clock = setInterval(tick, SECOND);
        overlay.replaceChildren(head, line, time, make('p', 'run-told', told), button);
        if (!overlay.open) {
            overlay.showModal();
        }
    }

    /**
     * How far a run is, as the other tabs are told.
     *
     * @param {object} run the run
     * @returns {object} its state
     */
    function stateOf(run) {
        const now = run.units.find((unit) => unit.mid === run.pending);
        return {
            done: Object.keys(run.results).length + run.failed.length,
            total: run.units.length,
            name: now?.name ?? '',
            mid: run.pending,
            isFinishing: Boolean(run.isFinishing),
            since: run.since,
            start: run.start,
        };
    }

    /**
     * The line of progress of a run.
     *
     * @param {object} state the state of the run (stateOf)
     * @returns {string} the line
     */
    function progressOf(state) {
        return state.isFinishing
            ? `All ${state.total} business units read. Back to ${state.start.name} (MID ${state.start.mid})…`
            : `Business unit ${Math.min(state.done + 1, state.total)} of ${state.total}: ${state.name} (MID ${state.mid})`;
    }

    /**
     * Tells the background script how far the run is, or that it ended, for the other tabs.
     *
     * @param {object|null} state the state of the run (stateOf); null when it ended
     */
    function announce(state) {
        askTabs({ type: RUN_STATE, state });
    }

    /**
     * Says how far the run is, over the whole page, and tells the other tabs.
     *
     * @param {object} run the run
     */
    function showOverlay(run) {
        const state = stateOf(run);
        const cancel = make('button', 'run-cancel', 'Cancel');
        cancel.type = 'button';
        cancel.addEventListener('click', () => stop(run));
        cover({
            progress: progressOf(state),
            since: run.since,
            told: 'This tab switches to each business unit you have access to, one after another, and back. Please wait and leave it open. Other Marketing Cloud tabs of this browser show this too, until it is done.',
            button: cancel,
        });
        announce(state);
    }

    /**
     * Blocks this tab while another tab runs the comparison, or ends that, when the run ended.
     *
     * @param {object|undefined} run the state of the other tab's run, with its tab; nothing when
     * there is none
     */
    function watch(run) {
        // a tab with a run of its own shows that one
        if (load(RUN)) {
            return;
        }
        if (!run) {
            // only the box of another tab's run goes; a message of this tab's own run stays
            if (isWatching) {
                overlay.close();
            }
            return;
        }
        const go = make('button', 'run-cancel', 'Go to that tab');
        go.type = 'button';
        go.title = 'Brings the tab that compares the business units to the front';
        go.addEventListener('click', () => askTabs({ type: RUN_FOCUS }));
        cover({
            progress: `Another tab is reading the business rules of all business units. ${progressOf(run)}`,
            since: run.since,
            told: 'Each business unit it reads is switched to in this tab too, which reloads it. Please wait: this message goes away by itself when it is done, or when that tab is closed.',
            button: go,
        });
        isWatching = true;
    }

    /**
     * Ends the run without a comparison, and goes back to the business unit it started in.
     *
     * @param {object} run the run
     */
    async function stop(run) {
        isStopped = true;
        active = undefined;
        isKept(RUN);
        overlay?.close();
        announce(null);
        // a switch to another business unit may be on its way, though the server still names the
        // one it started in: then the switch back goes out without asking
        if (run.pending !== run.start.mid || (await currentMid()) !== run.start.mid) {
            switchTo(run.start.mid);
        }
    }

    /**
     * Says that the switch back did not happen.
     *
     * @param {{start: {mid: string, name: string}}} run the run, or the comparison kept
     * @returns {string} the sentence
     */
    function notHome(run) {
        return `Marketing Cloud did not switch back to ${run.start.name} (MID ${run.start.mid}). Please switch back yourself, at the top right of Marketing Cloud.`;
    }

    /**
     * Says, over the page, why the run ended without a comparison.
     *
     * @param {string} said what to say
     */
    function tell(said) {
        announce(null);
        const close = make('button', 'run-cancel', 'Close');
        close.type = 'button';
        close.addEventListener('click', () => overlay.close());
        cover({ progress: '', since: new Date().toISOString(), told: '', button: close });
        // nothing runs any more: no spinner, no clock
        clearInterval(clock);
        overlay.replaceChildren(overlay.querySelector('h2'), make('p', 'warning', said), close);
        close.focus();
    }

    /**
     * Goes on with the run: to the next business unit not read yet, or back to the one it
     * started in when all were read.
     *
     * @param {object} run the run
     * @param {string} here the MID of the business unit the session is in
     */
    function next(run, here) {
        const unit = run.units.find(
            (item) =>
                !Object.hasOwn(run.results, item.mid) &&
                run.failed.every((failed) => failed.mid !== item.mid),
        );
        if (unit) {
            run.pending = unit.mid;
            if (isKept(RUN, run)) {
                showOverlay(run);
                switchTo(unit.mid);
                return;
            }
            // too much for the tab's storage: the run cannot go on, it only goes back
            run.isTooLarge = true;
            run.results = {};
            run.descriptions = {};
            // the older run goes first, so that a refused write leaves no run to go on with
            isKept(RUN);
        }
        run.isFinishing = true;
        run.pending = run.start.mid;
        isKept(RUN, run);
        if (here === run.start.mid) {
            finish(run, true);
            return;
        }
        showOverlay(run);
        switchTo(run.start.mid);
    }

    /**
     * Ends the run with the comparison: keeps it, and shows it in the panel. Always ends, also
     * when the switch back did not happen, so that nothing switches on and on.
     *
     * @param {object} run the run
     * @param {boolean} isHome true when the session is back in the business unit it started in
     */
    function finish(run, isHome) {
        // the run first, so that its copy of the rules does not take up room twice
        isKept(RUN);
        const isSaved =
            !run.isTooLarge &&
            isKept(RESULT, {
                at: new Date().toISOString(),
                enterprise: run.enterprise,
                start: run.start,
                // the parent first, then the others by name; the run read them in another order
                units: run.units
                    .filter((unit) => Object.hasOwn(run.results, unit.mid))
                    .toSorted(
                        (first, second) =>
                            Number(second.mid === run.enterprise) -
                                Number(first.mid === run.enterprise) ||
                            first.name.localeCompare(second.name),
                    ),
                results: run.results,
                descriptions: run.descriptions,
                failed: run.failed,
                isHome,
            });
        if (!isSaved) {
            isKept(RESULT);
            tell(
                isHome
                    ? `${TOO_LARGE} The tab is back in the business unit you started in.`
                    : `${TOO_LARGE} ${notHome(run)}`,
            );
            return;
        }
        overlay?.close();
        announce(null);
        text = '';
        isOnlyDiffering = true;
        shared.open('all');
    }

    /**
     * Notes that the business unit asked for could not be read; the run goes on without it.
     *
     * @param {object} run the run
     * @param {string} reason why
     */
    function fail(run, reason) {
        const unit = run.units.find((item) => item.mid === run.pending);
        run.failed.push({ mid: run.pending, name: unit?.name ?? '', reason });
    }

    /**
     * Takes the run on after a load of the page: reads the business unit that was asked for, or
     * ends the run.
     */
    async function step() {
        const run = load(RUN);
        if (!run || location.pathname !== SHELL_PATH) {
            return;
        }
        showOverlay(run);
        const here = await currentMid();
        if (isStopped) {
            return;
        }
        if (run.isFinishing) {
            finish(run, here === run.start.mid);
            return;
        }
        if (here === run.pending) {
            try {
                record(run, here, await shared.ask());
            } catch (ex) {
                fail(run, ex.message);
            }
        } else {
            fail(run, 'Marketing Cloud did not switch to this business unit.');
        }
        if (!isStopped) {
            next(run, here);
        }
    }

    /**
     * Starts the run in the business unit the user is in: reads its rules first, then goes on.
     *
     * @param {{units: object[], enterprise: string}} list the business units and the enterprise ID
     */
    async function start(list) {
        const { say } = shared.panel();
        say('Reading the business unit you are in…');
        const here = await currentMid();
        const home = list.units.find((unit) => unit.mid === here);
        if (!home) {
            say('SFMC UX Tools could not tell which business unit you are in.', true);
            return;
        }
        const run = {
            start: home,
            enterprise: list.enterprise,
            // the business unit the user is in first, then the others in Marketing Cloud's order
            units: [home, ...list.units.filter((unit) => unit !== home)],
            results: {},
            descriptions: {},
            failed: [],
            pending: here,
            isFinishing: false,
            since: new Date().toISOString(),
        };
        active = run;
        // the page is blocked from the first read on
        shared.panel().close();
        showOverlay(run);
        try {
            record(run, here, await shared.ask());
        } catch (ex) {
            if (active === run) {
                active = undefined;
                overlay.close();
                announce(null);
                shared.open('one');
                shared.panel().say(ex.message, true);
            }
            return;
        }
        if (active === run) {
            next(run, here);
        }
    }

    /**
     * Asks the background script about the other tabs that show Marketing Cloud.
     *
     * @param {object} message what to ask
     * @returns {Promise.<object>} the answer; an empty one when there is none
     */
    async function askTabs(message) {
        try {
            return (await chrome.runtime.sendMessage(message)) ?? {};
        } catch {
            // the extension was updated or switched off under this page
            return {};
        }
    }

    /**
     * Shows, in the panel, what the comparison does, and warns about the other tabs of Marketing
     * Cloud, with a button to bring each to the front. Nothing switches before "Start".
     */
    async function prepare() {
        const { body, say, unitLine, about } = shared.panel();
        // the line on the rules of this business unit does not fit what follows
        unitLine.hidden = true;
        about.hidden = true;
        body.replaceChildren();
        say('Reading the business units you have access to…');
        let list;
        let pages;
        try {
            [list, { pages = [] }] = await Promise.all([
                businessUnits(),
                askTabs({ type: TABS_LIST }),
            ]);
        } catch (ex) {
            say(ex.message, true);
            return;
        }
        say();
        const head = make('h3', 'prepare-head', 'Compare all business units');
        const told = make(
            'p',
            'prepare-told',
            `${MADE_BY} reads the business rules of each of the ${list.units.length} business units you have access to. To do so, it switches this tab to each of them, one after another, and back to the business unit you are in.`,
        );
        const unsaved = make(
            'p',
            'unsaved',
            'Save open work first, in this tab and in every other Marketing Cloud tab: each switch reloads Marketing Cloud, and changes not saved by then are lost.',
        );
        const access = make(
            'p',
            'access',
            `Only business units your user has access to can be compared: ${MADE_BY} cannot read the business rules of the others${list.others > 0 ? `, ${list.others} in this account` : ''}.`,
        );
        const parts = [head, told, unsaved, access];
        if (pages.length > 0) {
            const warning = make(
                'p',
                'warning',
                `${pages.length === 1 ? 'There is 1 other Marketing Cloud tab' : `There are ${pages.length} other Marketing Cloud tabs`} open in this browser. Switching the business unit reloads ${pages.length === 1 ? 'it' : 'them'} too, so unsaved work there, for example an email open in Content Builder, can be lost. Please check ${pages.length === 1 ? 'it' : 'them'} first.`,
            );
            const tabs = make('ul', 'tabs');
            for (const page of pages) {
                const item = make('li');
                const go = make('button', 'go', 'Go to tab');
                go.type = 'button';
                go.title = 'Brings this tab to the front';
                go.addEventListener('click', async () => {
                    const answer = await askTabs({ type: TABS_SHOW, tabId: page.tabId });
                    if (!answer.isShown) {
                        // the tab was closed or left Marketing Cloud: the list is out of date
                        prepare();
                    }
                });
                item.append(make('span', 'tab-title', page.title || 'Marketing Cloud'), ' ', go);
                tabs.append(item);
            }
            const again = make('button', 'again', 'Check again');
            again.type = 'button';
            again.addEventListener('click', () => prepare());
            parts.push(warning, tabs, again);
        }
        const actions = make('div', 'actions');
        const go = make('button', 'start', 'Start');
        go.type = 'button';
        go.disabled = list.units.length < 2;
        go.addEventListener('click', () => start(list));
        const cancel = make('button', 'back', 'Cancel');
        cancel.type = 'button';
        cancel.addEventListener('click', () => shared.open('one'));
        actions.append(go, cancel);
        parts.push(actions);
        body.replaceChildren(...parts);
        if (list.units.length < 2) {
            say('You have access to one business unit only: there is nothing to compare.');
        }
        go.focus();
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
        const result = load(RESULT);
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
            parts.push(make('p', 'warning', notHome(result)));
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
        return load(RESULT)?.units?.length ?? 0;
    }

    // what business-rules.js uses of this script; go is the switch itself, replaced by the tests
    const api = {
        prepare,
        show,
        count,
        go: (address) => location.assign(address),
    };
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsBusinessRulesAll = api;

    /**
     * Asks the background script whether another tab runs the comparison, and blocks this tab
     * while it does.
     */
    async function blockForOther() {
        // a run this tab started and lost on a reload, before it was kept, ends here; the
        // background script ignores it from any other tab
        announce(null);
        const told = news;
        const answer = await askTabs({ type: RUN_ASK });
        // what the background script told meanwhile is newer than the answer
        if (told === news) {
            watch(answer.run);
        }
    }

    // another tab's run: told by the background script, and asked for on every load
    chrome.runtime.onMessage.addListener((message, sender) => {
        if (
            message?.type === RUN_SHOW &&
            sender.id === chrome.runtime.id &&
            !sender.tab &&
            location.pathname === SHELL_PATH
        ) {
            news++;
            watch(message.run ?? undefined);
        }
        return false;
    });

    // a run goes on with every load of the page; a tab without one asks for another tab's run
    if (load(RUN)) {
        step();
    } else if (location.pathname === SHELL_PATH) {
        blockForOther();
    }
})();
