/*
 * SFMC UX Tools — the failed email sends of a journey. Journey Builder's history mixes the steps of
 * all contacts and shows the reason of a failed send only when one opens it. This adds the button
 * "Failed sends" to the page of a journey version that was started. It opens a list of the emails
 * of that version that failed in the last day, week or 30 days, which is as long as Marketing
 * Cloud keeps the history: contact key, email activity, time and reason, to be saved as a CSV file.
 *
 * It runs in the frame of Journey Builder, in the extension's world, and only reads. The history
 * is read by journey-builder.js in the page's own world, which knows the token the page sends with
 * its requests; what comes back stays in this page, and in the file the user saves.
 *
 * Contacts that Marketing Cloud skipped, such as held or unsubscribed ones, are not in the history
 * as failed (seen live). The panel says so.
 */
(() => {
    'use strict';

    const rules = globalThis.sfmcUxToolsFailedSends;
    const dates = globalThis.sfmcUxToolsDates;
    const zones = globalThis.sfmcUxToolsAutomationZones;
    const csv = globalThis.sfmcUxToolsCsv;
    const MADE_BY = 'SFMC UX Tools';
    const TITLE = 'Failed sends';
    const NAME = 'sfmc-ux-tools-failed-sends';
    const USER = '/fuelapi/legacy/v1/beta/organization/user/@me';
    const SEEN_EVENT = 'sfmc-ux-tools:journey:seen';
    const ASK_EVENT = 'sfmc-ux-tools:journey:history-ask';
    const ANSWER_EVENT = 'sfmc-ux-tools:journey:history-answer';
    // what the button is put next to: Journey Builder's button "Health", or else the name of the
    // journey on its canvas. Seen live: a narrow window hides the toolbar with "Health" and offers
    // a menu with the same entries instead
    const CLICKABLE = 'button, a, [role="button"]';
    const HEALTH = 'Health';
    const JOURNEY_NAME = '.name-editor';
    const BUTTON_TITLE = `${MADE_BY}: lists the emails of this journey version that failed, with the reason, and saves them as a CSV file.`;
    const SKIPPED_NOTE =
        'Not listed: contacts Marketing Cloud skipped, for example because they are held, unsubscribed or on an exclusion list. Journey Builder does not count them as failed.';
    const PROBLEMS = {
        token: 'Journey Builder has not sent the security token yet that Marketing Cloud wants for this. Reload the page and open the journey again.',
        refused:
            'Marketing Cloud gave no answer. If this happens again, reload the page: you may have been logged out.',
        moved: 'The history changed while it was read. Click "Read again".',
    };
    const PERIOD_NAMES = new Map([
        [1, 'Last 24 hours'],
        [7, 'Last 7 days'],
        [30, 'Last 30 days'],
    ]);
    const UNSAFE_IN_FILE = /[^\p{L}\p{N}_-]+/gu;

    // the versions of journeys the page was told of, by id and version
    const journeys = new Map();
    // the questions to the page's own world that wait for an answer, by their numbers
    const waiting = new Map();
    let lastAsk = 0;
    // counts the readings, so that a late answer of an earlier one is dropped
    let reading = 0;
    // the parts of the open panel; nothing while it is closed
    let panel;

    /**
     * Reads the time zone of the Marketing Cloud user and the way they write dates.
     *
     * @returns {Promise.<{zone: string, zoneLabel: string, locale?: string}>} the zone, what it is called, and the user's locale if the browser knows it. Without an answer it is the browser's zone, and is called so
     */
    async function readUser() {
        let me;
        try {
            const response = await fetch(USER, {
                credentials: 'same-origin',
                redirect: 'error',
                headers: { Accept: 'application/json' },
            });
            me = response.ok ? await response.json() : undefined;
        } catch {
            // no answer: the user's zone is not known
        }
        const { zone, locale } = dates.userOf(me);
        return zone
            ? { zone, zoneLabel: me.timeZone.name ?? me.timeZone.key, locale }
            : {
                  zone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
                  zoneLabel: "your browser's time zone",
                  locale,
              };
    }

    /**
     * Creates an element.
     *
     * @param {string} tag name of the element
     * @param {string} [part] what it is, for the stylesheet
     * @param {string} [text] its text
     * @returns {HTMLElement} the element
     */
    function make(tag, part, text) {
        const element = document.createElement(tag);
        if (part) {
            element.className = `${NAME}-${part}`;
        }
        if (text !== undefined) {
            element.textContent = text;
        }
        return element;
    }

    /**
     * Creates a button.
     *
     * @param {string} part what it is, for the stylesheet
     * @param {string} text its text
     * @param {string} title what it does, shown on hover
     * @param {() => void} act what it does
     * @returns {HTMLButtonElement} the button
     */
    function button(part, text, title, act) {
        const element = make('button', part, text);
        element.type = 'button';
        element.title = title;
        element.addEventListener('click', act);
        return element;
    }

    /**
     * The mark of the extension.
     *
     * @param {string} title what it says on hover
     * @returns {HTMLImageElement} the icon
     */
    function icon(title) {
        const image = make('img', 'icon');
        image.src = chrome.runtime.getURL('icons/icon.svg');
        image.alt = MADE_BY;
        image.title = title;
        image.width = 16;
        image.height = 16;
        return image;
    }

    /**
     * Has the page's own world read one page of the history.
     *
     * @param {object} search what is asked for
     * @param {number} page which page, from 1
     * @returns {Promise.<{status: number, hasToken: boolean, content?: object}>} the answer
     */
    function ask(search, page) {
        return new Promise((resolve) => {
            const number = ++lastAsk;
            waiting.set(number, resolve);
            document.dispatchEvent(
                new CustomEvent(ASK_EVENT, {
                    detail: JSON.stringify({
                        ask: number,
                        page,
                        size: rules.PAGE_SIZE,
                        search,
                    }),
                }),
            );
        });
    }

    document.addEventListener(ANSWER_EVENT, (event) => {
        const answer = JSON.parse(event.detail);
        waiting.get(answer.ask)?.(answer);
        waiting.delete(answer.ask);
    });

    /**
     * Says something in the panel.
     *
     * @param {string} text what is said
     * @param {boolean} [isWarning] whether something went wrong
     */
    function say(text, isWarning = false) {
        panel.note.textContent = text;
        panel.note.classList.toggle(`${NAME}-warning`, isWarning);
    }

    /**
     * The rows that the filter lets through.
     *
     * @returns {object[]} the rows
     */
    const shownRows = () =>
        panel.rows.filter(
            (row) => !panel.activity.value || rules.activityOf(row) === panel.activity.value,
        );

    /**
     * The time of a row in the zone and the way of the user.
     *
     * @param {{transactionTime?: string}} row a row of the history
     * @returns {string} the time; as the server wrote it if it does not say in which zone it is
     */
    function timeOf({ transactionTime }) {
        const time = dates.instantOf(transactionTime);
        return time === undefined
            ? String(transactionTime ?? '')
            : zones.dateTime(time, panel.user.zone, panel.user.locale);
    }

    /**
     * Draws the rows that the filter lets through.
     */
    function draw() {
        const rows = shownRows();
        panel.save.disabled = rows.length === 0;
        if (rows.length === 0) {
            panel.body.replaceChildren();
            return;
        }
        const table = make('table', 'table');
        const head = make('tr');
        for (const title of ['Contact key', 'Email activity', 'Time', 'Reason']) {
            const cell = make('th', undefined, title);
            cell.scope = 'col';
            if (title === 'Time') {
                cell.title = `Times are in ${panel.user.zoneLabel}.`;
            }
            head.append(cell);
        }
        const lines = make('tbody');
        for (const row of rows) {
            const line = make('tr');
            line.append(
                make('td', 'key', String(row.contactKey ?? '')),
                make('td', undefined, rules.nameOf(row)),
                make('td', 'time', timeOf(row)),
                make('td', undefined, rules.reasonOf(row)),
            );
            lines.append(line);
        }
        const top = make('thead');
        top.append(head);
        table.append(top, lines);
        panel.body.replaceChildren(table);
    }

    /**
     * Offers the email activities of the rows that were read, and keeps the one that was chosen.
     */
    function fillActivities() {
        const chosen = panel.activity.value;
        const all = make('option', undefined, `All email activities (${panel.rows.length})`);
        all.value = '';
        const options = rules.activitiesOf(panel.rows).map(({ id, name, count }) => {
            const option = make('option', undefined, `${name} (${count})`);
            option.value = id;
            return option;
        });
        panel.activity.replaceChildren(all, ...options);
        panel.activity.value = options.some(({ value }) => value === chosen) ? chosen : '';
    }

    /**
     * Puts into words how much was read. Only a reading that has everything may say that nothing
     * failed.
     *
     * @param {{rows: object[], count?: number, isComplete: boolean, problem?: string}} result what readAll gave
     * @param {string} period the period in words
     */
    function report({ rows, count, isComplete, problem }, period) {
        if (isComplete) {
            say(
                count === 0
                    ? `No email send of this journey version failed. ${period}, everything read.`
                    : `${rows.length} of ${count} failed email sends read. ${period}.`,
            );
            return;
        }
        const read =
            count === undefined
                ? 'The failed sends could not be read.'
                : `Only ${rows.length} of ${count} failed email sends could be read; there may be more.`;
        say(`${read} ${PROBLEMS[problem]}`, true);
    }

    /**
     * Reads the failed sends of the period that is chosen.
     */
    async function load() {
        const mine = ++reading;
        const opened = panel;
        const period = Number(panel.period.value);
        const isCurrent = () => mine === reading && panel === opened;
        panel.rows = [];
        panel.isComplete = false;
        draw();
        say('Reading the history …');
        const search = rules.searchFor(panel.journey.definitionId, period, Date.now());
        const [user, result] = await Promise.all([
            readUser(),
            rules.readAll(
                // the pages of a reading that nobody waits for any more are not asked for
                (page) =>
                    isCurrent()
                        ? ask(search, page)
                        : Promise.resolve({ status: 0, hasToken: true }),
                (read, count) => {
                    if (isCurrent()) {
                        say(`Reading the history … ${read} of ${count} failed sends`);
                    }
                },
            ),
        ]);
        if (!isCurrent()) {
            return;
        }
        panel.user = user;
        panel.rows = result.rows;
        panel.isComplete = result.isComplete;
        fillActivities();
        draw();
        report(result, PERIOD_NAMES.get(period));
    }

    /**
     * Saves the rows on show as a CSV file. One that does not have everything says so in its name.
     */
    function save() {
        const { name = 'journey', version } = panel.journey;
        const label = String(name).replaceAll(UNSAFE_IN_FILE, '_');
        const day = new Date().toISOString().slice(0, 10);
        csv.save(
            `failed-sends-${label}-v${version}-${day}${panel.isComplete ? '' : '-incomplete'}.csv`,
            [
                { title: 'Contact Key', value: (row) => row.contactKey ?? '' },
                { title: 'Email Activity', value: rules.nameOf },
                { title: 'Time (UTC)', value: (row) => row.transactionTime ?? '' },
                { title: 'Reason', value: rules.reasonOf },
            ],
            shownRows(),
        );
    }

    /**
     * Opens the panel for a version of a journey.
     *
     * @param {{definitionId: string, name?: string, version: number}} journey the version
     */
    function open(journey) {
        const dialog = make('dialog', 'panel');
        dialog.setAttribute('aria-label', TITLE);
        const head = make('header', 'head');
        const madeBy = make('span', 'made-by');
        madeBy.append(
            icon(`${MADE_BY}: added this panel. It reads the journey history and changes nothing.`),
            MADE_BY,
        );
        const close = button('close', '×', 'Close', () => dialog.close());
        close.setAttribute('aria-label', 'Close');
        head.append(make('h2', undefined, TITLE), madeBy, close);
        const period = make('select');
        period.title = 'Marketing Cloud keeps the journey history for 30 days.';
        for (const days of rules.PERIODS) {
            const option = make('option', undefined, PERIOD_NAMES.get(days));
            option.value = String(days);
            period.append(option);
        }
        period.value = String(rules.PERIODS.at(-1));
        period.addEventListener('change', load);
        const activity = make('select');
        activity.addEventListener('change', draw);
        const periodLabel = make('label', undefined, 'Period ');
        periodLabel.append(period);
        const activityLabel = make('label', undefined, 'Email activity ');
        activityLabel.append(activity);
        const bar = make('div', 'bar');
        const saving = button('save', 'Save as CSV', 'Saves the rows shown below as a file', save);
        bar.append(
            periodLabel,
            activityLabel,
            button('again', 'Read again', 'Reads the history again', load),
            saving,
        );
        const note = make('p', 'note');
        // read out by a screen reader when it changes
        note.setAttribute('role', 'status');
        const body = make('div', 'body');
        dialog.append(
            head,
            make('p', 'journey', `${journey.name ?? 'Journey'}, version ${journey.version}`),
            bar,
            note,
            make('p', 'skipped', SKIPPED_NOTE),
            body,
        );
        dialog.addEventListener('close', () => {
            panel = undefined;
            dialog.remove();
        });
        panel = {
            journey,
            period,
            activity,
            save: saving,
            note,
            body,
            rows: [],
            isComplete: false,
        };
        document.body.append(dialog);
        dialog.showModal();
        load();
    }

    /**
     * Journey Builder's button "Health" in the toolbar, which comes before the menu on the page.
     *
     * @returns {Element|undefined} the button; also when a narrow window hides it
     */
    const healthButton = () =>
        [...document.querySelectorAll(CLICKABLE)].find((item) =>
            [item.textContent, item.title, item.getAttribute('aria-label')].some(
                (text) => text?.trim() === HEALTH,
            ),
        );

    // tells when the window gets too narrow for the toolbar, or wide enough again
    const toolbar = new ResizeObserver(() => keepButton());
    let watched;

    /**
     * Keeps the button "Failed sends" on the page of a journey version that was started, and on no
     * other.
     */
    function keepButton() {
        const route = rules.routeOf(location.hash);
        const journey = route && journeys.get(route);
        const added = document.querySelector(`.${NAME}-button`);
        if (!rules.hasRun(journey)) {
            added?.remove();
            return;
        }
        const health = healthButton();
        if (health && health !== watched) {
            watched = health;
            toolbar.disconnect();
            toolbar.observe(health);
        }
        const place = health?.checkVisibility() ? health : document.querySelector(JOURNEY_NAME);
        if (!place) {
            added?.remove();
            return;
        }
        if (added?.dataset.of === route && added.previousElementSibling === place) {
            return;
        }
        added?.remove();
        // what it opens is looked up at the click: the page may have told something newer by then
        const opener = button('button', '', BUTTON_TITLE, () => open(journeys.get(route)));
        opener.dataset.of = route;
        opener.append(icon(BUTTON_TITLE), TITLE);
        place.after(opener);
    }

    document.addEventListener(SEEN_EVENT, (event) => {
        for (const journey of JSON.parse(event.detail).journeys) {
            journeys.set(`${journey.id.toLowerCase()}/${Number(journey.version)}`, journey);
        }
        keepButton();
    });
    addEventListener('hashchange', keepButton);
    new MutationObserver(keepButton).observe(document, { childList: true, subtree: true });
})();
