/*
 * SFMC UX Tools — Automation Studio's list of automations says when each one ran last, but not
 * how often it runs or when it runs next: that is only on each automation's own page. This adds
 * one line under each scheduled automation's description: how often it runs, and its next run.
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
    const BROWSER_ZONE = "your browser's time zone";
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
     * @returns {Promise.<{zone: string, zoneLabel: string}>} the zone and what it is called
     */
    async function shownZone() {
        const user = await ask(USER);
        const zone = zones.zoneOf(user?.timeZone?.key);
        return zone
            ? { zone, zoneLabel: user.timeZone.name ?? user.timeZone.key }
            : {
                  zone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
                  zoneLabel: BROWSER_ZONE,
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

    // an automation that was opened may come back with another schedule: it is read again
    addEventListener('hashchange', () => {
        const user = asked.get(USER);
        asked.clear();
        if (user) {
            asked.set(USER, user);
        }
    });
    // the list is filled, sorted, searched and paged without a new page
    new MutationObserver(addLines).observe(document.documentElement, {
        childList: true,
        subtree: true,
    });
    addLines();
})();
