/*
 * SFMC UX Tools — the run that reads something in every business unit the user has access to,
 * for the views that compare all business units (business-rules-all.js and others).
 *
 * Marketing Cloud hands out what a page shows for the business unit the session is in only. So a
 * run switches this tab to each business unit the user has access to, one after another, lets
 * the view that started it read that business unit, and switches back to the business unit it
 * started in. Each switch reloads Marketing Cloud, in every tab of it, so the run first says which
 * other tabs show Marketing Cloud and offers to bring each to the front, and blocks the other
 * tabs while it runs.
 *
 * While it runs, what was read is kept in the tab's session storage, which survives the reloads;
 * every load of the page reads the business unit that was asked for, or, at the end, keeps the
 * comparison there for the view, until the browser tab is closed. Nothing is kept anywhere else.
 *
 * A view registers itself with a kind, its texts, where its run and its comparison are kept, how
 * to read one business unit, and what to do at the end (see register).
 */
(() => {
    'use strict';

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
    // the texts in the language of the user, from text.js; English without it
    const { t, ready } = globalThis.sfmcUxToolsText ?? {
        t: (english) => english,
        ready: Promise.resolve(),
    };
    // the clock over the page counts seconds
    const SECOND = 1000;
    const MINUTE = 60;

    // the views that compare all business units, by kind
    const clients = new Map();
    // the overlay over the page while the business units are read, in this tab or another one,
    // and its clock
    let overlay;
    let clock;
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
     * What business-rules.js lends to the views of the extension: the way it builds elements, its
     * icon, and its name.
     *
     * @returns {object} it
     */
    function ui() {
        return globalThis.sfmcUxToolsBusinessRules;
    }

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
     * True when this tab runs a comparison of its own, of any kind.
     *
     * @returns {boolean} whether it does
     */
    function hasOwnRun() {
        return clients.values().some((client) => load(client.keys.run));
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
            throw new Error(
                t('Marketing Cloud answered with {status}.', { status: response.status }),
            );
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
     * Sends this tab to a business unit; Marketing Cloud then loads its page anew. The view of
     * the run may take the switch over (its go), else the engine's go does it.
     *
     * @param {string} kind the kind of the run
     * @param {string} mid the MID of the business unit
     */
    function switchTo(kind, mid) {
        // the pages of the run open no panel: the address names none from here on
        globalThis.sfmcUxToolsDeepLink?.panels.hide();
        const home = location.origin + SHELL_PATH;
        const address = `${location.origin}${SWITCH_PATH}?m=${mid}&h=${encodeURIComponent(home)}`;
        const client = clients.get(kind);
        if (client?.go) {
            client.go(address);
        } else {
            api.go(address);
        }
    }

    /**
     * The texts of a view, in the language of the user: a view may give them as a function, which
     * is asked each time they are shown, because it registers before the language is known.
     *
     * @param {object} client the view
     * @returns {object} its texts
     */
    function textsOf(client) {
        return typeof client.texts === 'function' ? client.texts() : client.texts;
    }

    /**
     * Keeps what was read in one business unit in the run, as the view wants it.
     *
     * @param {object} run the run
     * @param {string} mid the MID of the business unit
     * @param {object} data what was read
     */
    function record(run, mid, data) {
        const client = clients.get(run.kind);
        if (client.store) {
            client.store(run, mid, data);
        } else {
            run.results[mid] = data;
        }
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
     * @param {object} client the view the run is of
     * @param {{progress: string, since: string, told: string, button: HTMLButtonElement}} shown
     * what it shows
     */
    function cover(client, { progress, since, told, button }) {
        const { make, icon } = ui();
        isWatching = false;
        if (!overlay) {
            overlay = make('dialog', 'run');
            overlay.setAttribute('aria-label', t('Comparing all business units'));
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
        const texts = textsOf(client);
        head.append(icon(texts.about), ` ${texts.running}`);
        const line = make('p', 'run-progress');
        line.setAttribute('role', 'status');
        line.append(make('span', 'spinner'), progress);
        const time = make('p', 'run-time');
        const tick = () => {
            time.textContent = t('Time so far: {time}', { time: elapsed(since) });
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
            kind: run.kind,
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
            ? t('All {total} business units read. Back to {name} (MID {mid})…', {
                  total: state.total,
                  name: state.start.name,
                  mid: state.start.mid,
              })
            : t('Business unit {at} of {total}: {name} (MID {mid})', {
                  at: Math.min(state.done + 1, state.total),
                  total: state.total,
                  name: state.name,
                  mid: state.mid,
              });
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
        const cancel = ui().make('button', 'run-cancel', t('Cancel'));
        cancel.type = 'button';
        cancel.addEventListener('click', () => stop(run));
        cover(clients.get(run.kind), {
            progress: progressOf(state),
            since: run.since,
            told: t(
                'This tab switches to each business unit you have access to, one after another, and back. Please wait and leave it open. Other Marketing Cloud tabs of this browser show this too, until it is done.',
            ),
            button: cancel,
        });
        announce(state);
    }

    /**
     * Blocks this tab while another tab runs a comparison, or ends that, when the run ended.
     *
     * @param {object|undefined} run the state of the other tab's run, with its tab; nothing when
     * there is none
     */
    async function watch(run) {
        // nothing is drawn before the language of the user is known; what the background script
        // told meanwhile is newer
        if (run) {
            const told = news;
            await ready;
            if (told !== news) {
                return;
            }
        }
        // a tab with a run of its own shows that one
        if (hasOwnRun()) {
            return;
        }
        if (!run) {
            // only the box of another tab's run goes; a message of this tab's own run stays
            if (isWatching) {
                overlay.close();
            }
            return;
        }
        // a run without a kind, or of a view this tab does not know, is shown with the first one
        const client = clients.get(run.kind) ?? clients.values().next().value;
        if (!client) {
            return;
        }
        const go = ui().make('button', 'run-cancel', t('Go to that tab'));
        go.type = 'button';
        go.title = t('Brings the tab that compares the business units to the front');
        go.addEventListener('click', () => askTabs({ type: RUN_FOCUS }));
        cover(client, {
            progress: `${textsOf(client).otherTab} ${progressOf(run)}`,
            since: run.since,
            told: t(
                'Each business unit it reads is switched to in this tab too, which reloads it. Please wait: this message goes away by itself when it is done, or when that tab is closed.',
            ),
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
        isKept(clients.get(run.kind).keys.run);
        overlay?.close();
        announce(null);
        // a switch to another business unit may be on its way, though the server still names the
        // one it started in: then the switch back goes out without asking
        if (run.pending !== run.start.mid || (await currentMid()) !== run.start.mid) {
            switchTo(run.kind, run.start.mid);
        }
    }

    /**
     * Says that the switch back did not happen.
     *
     * @param {{start: {mid: string, name: string}}} run the run, or the comparison kept
     * @returns {string} the sentence
     */
    function notHome(run) {
        return t(
            'Marketing Cloud did not switch back to {name} (MID {mid}). Please switch back yourself, at the top right of Marketing Cloud.',
            { name: run.start.name, mid: run.start.mid },
        );
    }

    /**
     * Says, over the page, why the run ended without a comparison.
     *
     * @param {object} client the view the run was of
     * @param {string} said what to say
     */
    function tell(client, said) {
        const { make } = ui();
        announce(null);
        const close = make('button', 'run-cancel', t('Close'));
        close.type = 'button';
        close.addEventListener('click', () => overlay.close());
        cover(client, { progress: '', since: new Date().toISOString(), told: '', button: close });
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
        const { keys } = clients.get(run.kind);
        const unit = run.units.find(
            (item) =>
                !Object.hasOwn(run.results, item.mid) &&
                run.failed.every((failed) => failed.mid !== item.mid),
        );
        if (unit) {
            run.pending = unit.mid;
            if (isKept(keys.run, run)) {
                showOverlay(run);
                switchTo(run.kind, unit.mid);
                return;
            }
            // too much for the tab's storage: the run cannot go on, it only goes back
            run.isTooLarge = true;
            run.results = {};
            run.extra = {};
            // the older run goes first, so that a refused write leaves no run to go on with
            isKept(keys.run);
        }
        run.isFinishing = true;
        run.pending = run.start.mid;
        isKept(keys.run, run);
        if (here === run.start.mid) {
            finish(run, true);
            return;
        }
        showOverlay(run);
        switchTo(run.kind, run.start.mid);
    }

    /**
     * Ends the run with the comparison: keeps it, and lets the view show it. Always ends, also
     * when the switch back did not happen, so that nothing switches on and on.
     *
     * @param {object} run the run
     * @param {boolean} isHome true when the session is back in the business unit it started in
     */
    function finish(run, isHome) {
        const client = clients.get(run.kind);
        // the run first, so that its copy of what was read does not take up room twice
        isKept(client.keys.run);
        const result = {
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
            ...run.extra,
            failed: run.failed,
            isHome,
        };
        // a view that keeps its comparison itself (save) is told of a run too large, with nothing
        const isSaved = client.save
            ? client.save(run.isTooLarge ? undefined : result)
            : !run.isTooLarge && isKept(client.keys.result, result);
        if (!isSaved) {
            if (!client.save) {
                isKept(client.keys.result);
            }
            const { tooLarge } = textsOf(client);
            tell(
                client,
                isHome
                    ? `${tooLarge} ${t('The tab is back in the business unit you started in.')}`
                    : `${tooLarge} ${notHome(run)}`,
            );
            return;
        }
        overlay?.close();
        announce(null);
        client.onFinished(result);
    }

    /**
     * Notes that the business unit asked for could not be read; the run goes on without it.
     *
     * @param {object} run the run
     * @param {string} reason why
     * @param {object} [parts] why, by each part the view reads, when it reads more than one thing
     */
    function fail(run, reason, parts) {
        const unit = run.units.find((item) => item.mid === run.pending);
        run.failed.push({
            mid: run.pending,
            name: unit?.name ?? '',
            reason,
            ...(parts && { parts }),
        });
    }

    /**
     * Takes a run of one kind on after a load of the page: reads the business unit that was asked
     * for, or ends the run.
     *
     * @param {string} kind the kind
     */
    async function step(kind) {
        const client = clients.get(kind);
        const run = load(client.keys.run);
        if (!run || location.pathname !== SHELL_PATH) {
            return;
        }
        // a run kept before runs had a kind is of the kind whose key holds it
        run.kind = kind;
        run.extra ??= {};
        // nothing is drawn before the language of the user is known
        await ready;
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
                record(run, here, await client.read());
            } catch (ex) {
                fail(run, ex.message, ex.parts);
            }
        } else {
            fail(run, t('Marketing Cloud did not switch to this business unit.'));
        }
        if (!isStopped) {
            next(run, here);
        }
    }

    /**
     * Starts a run in the business unit the user is in: reads it first, then goes on.
     *
     * @param {string} kind the kind of the run
     * @param {{units: object[], enterprise: string}} list the business units and the enterprise ID
     * @param {HTMLElement} container where the prepare block is; its dialog is closed
     * @param {function(string=, boolean=): void} say says something next to it
     */
    async function start(kind, list, container, say) {
        const client = clients.get(kind);
        say(t('Reading the business unit you are in…'));
        const here = await currentMid();
        const home = list.units.find((unit) => unit.mid === here);
        if (!home) {
            say(t('SFMC UX Tools could not tell which business unit you are in.'), true);
            return;
        }
        const run = {
            kind,
            start: home,
            enterprise: list.enterprise,
            // the business unit the user is in first, then the others in Marketing Cloud's order
            units: [home, ...list.units.filter((unit) => unit !== home)],
            results: {},
            // what the view keeps besides the values of each business unit, for its comparison
            extra: {},
            failed: [],
            pending: here,
            isFinishing: false,
            since: new Date().toISOString(),
        };
        active = run;
        // the page is blocked from the first read on
        container.closest('dialog')?.close();
        showOverlay(run);
        try {
            record(run, here, await client.read());
        } catch (ex) {
            if (active === run) {
                active = undefined;
                overlay.close();
                announce(null);
                client.onStartFailed(ex.message);
            }
            return;
        }
        if (active === run) {
            next(run, here);
        }
    }

    /**
     * Shows what the comparison does, and warns about the other tabs of Marketing Cloud, with a
     * button to bring each to the front. Nothing switches before "Start".
     *
     * @param {HTMLElement} container where it goes; what it held is replaced
     * @param {string} kind the kind of the view
     * @param {{onCancel: function(): void, say: function(string=, boolean=): void}} options what
     * Cancel does, and how to say something next to the container (nothing clears it; true marks
     * it as a problem)
     */
    async function prepare(container, kind, options) {
        const { onCancel, say } = options;
        const { make } = ui();
        const texts = textsOf(clients.get(kind));
        container.replaceChildren();
        say(t('Reading the business units you have access to…'));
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
        const head = make('h3', 'prepare-head', texts.head ?? t('Compare all business units'));
        const told = make(
            'p',
            'prepare-told',
            t(
                'SFMC UX Tools reads {what} of each of the {count} business units you have access to. To do so, it switches this tab to each of them, one after another, and back to the business unit you are in.',
                { what: texts.what, count: list.units.length },
            ),
        );
        const unsaved = make(
            'p',
            'unsaved',
            t(
                'Save open work first, in this tab and in every other Marketing Cloud tab: each switch reloads Marketing Cloud, and changes not saved by then are lost.',
            ),
        );
        const done = texts.done ?? t('compared');
        const access = make(
            'p',
            'access',
            list.others > 0
                ? t(
                      'Only business units your user has access to can be {done}: SFMC UX Tools cannot read {what} of the others, {others} in this account.',
                      { done, what: texts.what, others: list.others },
                  )
                : t(
                      'Only business units your user has access to can be {done}: SFMC UX Tools cannot read {what} of the others.',
                      { done, what: texts.what },
                  ),
        );
        const parts = [head, told, unsaved, access];
        if (pages.length > 0) {
            const warning = make(
                'p',
                'warning',
                t(
                    '{count, plural, one {There is # other Marketing Cloud tab open in this browser. Switching the business unit reloads it too, so unsaved work there, for example an email open in Content Builder, can be lost. Please check it first.} other {There are # other Marketing Cloud tabs open in this browser. Switching the business unit reloads them too, so unsaved work there, for example an email open in Content Builder, can be lost. Please check them first.}}',
                    { count: pages.length },
                ),
            );
            const tabs = make('ul', 'tabs');
            for (const page of pages) {
                const item = make('li');
                const go = make('button', 'go', t('Go to tab'));
                go.type = 'button';
                go.title = t('Brings this tab to the front');
                go.addEventListener('click', async () => {
                    const answer = await askTabs({ type: TABS_SHOW, tabId: page.tabId });
                    if (!answer.isShown) {
                        // the tab was closed or left Marketing Cloud: the list is out of date
                        prepare(container, kind, options);
                    }
                });
                item.append(make('span', 'tab-title', page.title || 'Marketing Cloud'), ' ', go);
                tabs.append(item);
            }
            const again = make('button', 'again', t('Check again'));
            again.type = 'button';
            again.addEventListener('click', () => prepare(container, kind, options));
            parts.push(warning, tabs, again);
        }
        const actions = make('div', 'actions');
        const go = make('button', 'start', t('Start'));
        go.type = 'button';
        go.disabled = list.units.length < 2;
        go.addEventListener('click', () => start(kind, list, container, say));
        const cancel = make('button', 'back', t('Cancel'));
        cancel.type = 'button';
        cancel.addEventListener('click', () => onCancel());
        actions.append(go, cancel);
        parts.push(actions);
        container.replaceChildren(...parts);
        if (list.units.length < 2) {
            say(t('You have access to one business unit only: there is nothing to compare.'));
        }
        go.focus();
    }

    /**
     * A comparison kept in this tab.
     *
     * @param {string} key where it is kept in the tab's session storage
     * @returns {object|undefined} it; nothing when there is none
     */
    function loadResult(key) {
        return load(key);
    }

    /**
     * How many business units a comparison kept in this tab holds.
     *
     * @param {string} key where it is kept in the tab's session storage
     * @returns {number} them; 0 when there is none
     */
    function countResult(key) {
        return loadResult(key)?.units?.length ?? 0;
    }

    /**
     * Registers a view that compares all business units. A run of its kind that this tab holds
     * goes on at once.
     *
     * @param {string} kind its kind, kept in its runs; its texts are read when they are shown
     * @param {{texts: object|function(): object, keys: {run: string, result?: string}, read: function(): Promise.<object>, store?: function(object, string, object): void, save?: function(object=): boolean, go?: function(string): void, onFinished: function(object): void, onStartFailed: function(string): void}} client
     * the view: its texts (running, about, otherTab, tooLarge, what, and maybe head and done), or
     * what gives them when they are shown: the overlay's heading and its icon's text, with the
     * name of the extension, the line other tabs show, what is said
     * when the run is too large for the tab, what is read ("the business rules"), and, for a view
     * that does not compare, the heading of the start and the word for "compared"; where its run
     * and its comparison are kept in the tab's session storage; how to read the business unit the
     * session is in (an error with parts, by what it reads, says why each part failed); how to
     * keep what was read (in run.results[mid] and run.extra, which goes into the comparison); how
     * to keep the comparison itself, in place of keys.result (nothing when the run was too large;
     * true when anything was kept); the switch, when the view takes it over; what to do with the
     * comparison; and what to do when the first read failed
     */
    function register(kind, client) {
        clients.set(kind, client);
        if (load(client.keys.run)) {
            step(kind);
        }
    }

    // what the views use of this script; go is the switch itself, replaced by the tests
    const api = {
        register,
        prepare,
        loadResult,
        countResult,
        notHome,
        currentMid,
        hasOwnRun,
        go: (address) => location.assign(address),
    };
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsAllBus = api;

    /**
     * Asks the background script whether another tab runs a comparison, and blocks this tab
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

    // a run goes on as soon as its view registers (register); a tab without one asks for another
    // tab's run, once the views of this page registered: they load right after this script, in
    // the same go, so a task later they are all there
    setTimeout(() => {
        if (location.pathname === SHELL_PATH && !hasOwnRun()) {
            blockForOther();
        }
    }, 0);
})();
