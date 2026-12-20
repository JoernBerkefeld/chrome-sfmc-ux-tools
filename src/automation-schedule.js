/*
 * SFMC UX Tools — Automation Studio's list of automations says when each one ran last, but not
 * how often it runs or when it runs next: that is only on each automation's own page. This adds
 * one line under each scheduled automation's description: how often it runs, and its next run.
 *
 * It also adds the button "Calendar" next to "New Automation", which opens the calendar of
 * automation-calendar.js on the Marketing Cloud page.
 *
 * It runs in the frame of Automation Studio and reads what Marketing Cloud's own pages read there,
 * with the session of the page: the automation (the request its own page makes) for each row the
 * list shows, once per automation until another page of Automation Studio is opened, and the user (for the time zone the
 * column Last Run is in). It reads only, and only for the rows shown.
 *
 * Seen live (2026-12-13): each row's name links to "#Instance/<id>", and that id is the one the
 * automation's own page asks for.
 */
(() => {
    'use strict';

    const zones = globalThis.sfmcUxToolsAutomationZones;
    const rules = globalThis.sfmcUxToolsAutomationRule;
    // the texts in the language of the user, from text.js, the first script of the manifest entry.
    // Without it the English texts are shown as they are written here
    const { t, ready } = globalThis.sfmcUxToolsText ?? {
        t: (english) => english,
        ready: Promise.resolve(),
    };
    const API = '/AutomationStudioFuel3/fuelapi/legacy/v1/beta/';
    const USER = 'organization/user/@me';
    const AUTOMATION = 'bulk/automations/automation/definition/';
    const NAME_CELL = '.repeater-list td.overviewName';
    const ROW_LINK = 'a[href*="#Instance/"]';
    const OPENS = '#Instance/';
    const LINE = 'sfmc-ux-tools-automation-schedule';
    const ICON = `${LINE}-icon`;
    // the automation a line belongs to, so that a row that is filled again gets its own
    const OF = 'data-sfmc-ux-tools-automation';
    // the Marketing Cloud page of the same stack, if this is Automation Studio inside it
    const stack = /^mc\.([a-z\d]+)\.marketingcloudapps\.com$/.exec(location.hostname)?.[1];
    const SHELL = stack && `https://mc.${stack}.exacttarget.com`;
    // the page right around this one, as the browser names it
    const isInShell = Boolean(SHELL) && location.ancestorOrigins?.[0] === SHELL;
    const OPEN = 'sfmc-ux-tools:automation-calendar:open';
    const SHOW = 'sfmc-ux-tools:automation-calendar:show';
    const NEW_AUTOMATION = '#createAutomationBtn';
    const LAST_RUN = '.repeater-list .lastActionCell .dateRow';
    const CALENDAR = 'sfmc-ux-tools-automation-calendar-button';
    // an automation's id as the list's links have it
    const ID = /^[\w=-]+$/;
    // what was asked, by address: every automation and the user are read once while the page is open
    const asked = new Map();

    /**
     * Asks Marketing Cloud's API through the page's own address for it.
     *
     * @param {string} path what follows the address of the API
     * @returns {Promise.<object|undefined>} the answer; nothing if there is none
     */
    async function request(path) {
        try {
            const response = await fetch(API + path, { headers: { Accept: 'application/json' } });
            return response.ok ? await response.json() : undefined;
        } catch {
            // no answer: the list stays as Marketing Cloud shows it
        }
    }

    /**
     * Asks Marketing Cloud's API, once per address.
     *
     * @param {string} path what follows the address of the API
     * @returns {Promise.<object|undefined>} the answer; nothing if there is none
     */
    function ask(path) {
        if (!asked.has(path)) {
            asked.set(path, request(path));
        }
        return asked.get(path);
    }

    /**
     * The zone the times are shown in: the user's, as the column Last Run; the browser's if
     * Marketing Cloud's is not known here.
     *
     * @returns {Promise.<{zone: string, zoneLabel: string, locale?: string}>} the zone, what it is called, and the user's locale if the browser knows it
     */
    async function shownZone() {
        const user = await ask(USER);
        const zone = zones.zoneOf(user?.timeZone?.key);
        const locale = zones.localeOf(user?.locale);
        return zone
            ? { zone, zoneLabel: user.timeZone.name ?? user.timeZone.key, locale }
            : {
                  zone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
                  zoneLabel: t("your browser's time zone"),
                  locale,
              };
    }

    /**
     * The automation a cell of the list is about.
     *
     * @param {Element} cell the cell with the automation's name
     * @returns {string|undefined} its id, as the automation's own page asks for it
     */
    function automationOf(cell) {
        const link = cell.querySelector(ROW_LINK)?.getAttribute('href') ?? '';
        const id = link.slice(link.indexOf(OPENS) + OPENS.length);
        try {
            return decodeURIComponent(id) || undefined;
        } catch {
            // not an address this script understands
        }
    }

    /**
     * Reads the schedule of one automation and shows it in its cell, unless the cell shows
     * another by then.
     *
     * @param {Element} cell the cell with the automation's name
     * @param {string} id the automation
     */
    async function show(cell, id) {
        const [automation, shown] = await Promise.all([
            ask(AUTOMATION + encodeURIComponent(id)),
            shownZone(),
        ]);
        const line = rules.describe(automation, { zones, ...shown, now: Date.now() });
        const added = cell.querySelector(`.${LINE}`);
        if (!line || automationOf(cell) !== id || added?.getAttribute(OF) === id) {
            return;
        }
        added?.remove();
        const box = document.createElement('div');
        box.className = LINE;
        box.setAttribute(OF, id);
        box.title = line.hover;
        const icon = document.createElement('span');
        icon.className = ICON;
        const text = document.createElement('span');
        text.textContent = line.text;
        box.append(icon, text);
        (cell.querySelector('.description') ?? cell.querySelector(ROW_LINK)).after(box);
    }

    /**
     * Adds the schedule line to every row of the list that does not have its own yet.
     */
    function addLines() {
        for (const cell of document.querySelectorAll(NAME_CELL)) {
            const id = automationOf(cell);
            const added = cell.querySelector(`.${LINE}`);
            if (added && added.getAttribute(OF) !== id) {
                // the row shows another automation now
                added.remove();
            }
            if (!id || added?.getAttribute(OF) === id) {
                continue;
            }
            show(cell, id);
        }
    }

    /**
     * Writes the dates of the column "Last Run" in the way of the user's locale. Marketing Cloud
     * shows them in the user's time zone (seen live) but always the American way.
     */
    async function writeDates() {
        const { locale } = await shownZone();
        for (const cell of document.querySelectorAll(LAST_RUN)) {
            const own = cell.textContent.trim();
            // a date that was rewritten is no longer the way Marketing Cloud writes it
            const written = zones.rewrite(own, locale);
            if (!written || written === own) {
                continue;
            }

            cell.textContent = written;
            cell.title = zones.hoverOf(own);
        }
    }

    /**
     * Adds the button "Calendar" next to "New Automation", once. The calendar itself opens on
     * the Marketing Cloud page around Automation Studio, which is asked to show it.
     */
    function addCalendarButton() {
        const create = document.querySelector(NEW_AUTOMATION);
        if (!isInShell || !create || document.querySelector(`.${CALENDAR}`)) {
            return;
        }
        const open = document.createElement('button');
        open.type = 'button';
        // Automation Studio's own look of a second button in that corner
        open.className = `btn btn-lg btn-default pull-right ${CALENDAR}`;
        open.title = t(
            'SFMC UX Tools: shows the planned runs of all automations of this business unit in a calendar with a day, a week and a month view.',
        );
        const icon = document.createElement('span');
        icon.className = ICON;
        open.append(icon, t('Calendar'));
        open.addEventListener('click', () => {
            window.parent.postMessage({ type: OPEN }, SHELL);
        });
        create.after(open);
    }

    if (isInShell) {
        // the calendar asks to open an automation that was clicked in it
        addEventListener('message', (event) => {
            const { data } = event;
            if (
                event.source === window.parent &&
                event.origin === SHELL &&
                data?.type === SHOW &&
                typeof data.id === 'string' &&
                ID.test(data.id)
            ) {
                location.hash = `#Instance/${data.id}`;
            }
        });
    }

    // an automation that was opened may come back with another schedule: it is read again
    addEventListener('hashchange', () => {
        const user = asked.get(USER);
        asked.clear();
        if (user) {
            asked.set(USER, user);
        }
    });

    /**
     * Starts to add to the page, once the language of the user is known: nothing is drawn before.
     */
    async function start() {
        await ready;
        // the list is filled, sorted, searched and paged without a new page
        new MutationObserver(() => {
            addLines();
            writeDates();
            addCalendarButton();
        }).observe(document.documentElement, { childList: true, subtree: true });
        addLines();
        writeDates();
        addCalendarButton();
    }
    start();
})();
