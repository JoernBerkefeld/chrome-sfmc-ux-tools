/*
 * SFMC UX Tools — Automation Studio shows when one automation runs, on that automation's page.
 * It has no view of all schedules together. This adds one: a calendar with a day, a week and a
 * month view that shows the planned runs of every automation with an active schedule of the
 * business unit, like meetings.
 *
 * It runs on the Marketing Cloud page and opens when the button "Calendar" in Automation Studio
 * (automation-schedule.js, in the app's frame) asks for it. It reads through the page's own
 * address of Marketing Cloud's API, with the session of the page: the user (for the time zone),
 * the list of automations and each scheduled automation, once per opening of the page unless
 * "Read again" is clicked. It reads only.
 *
 * The runs after now are the ones each schedule's rule plans (automation-schedule-rule.js), each
 * as long as the automation took on average so far. A schedule whose rule or time zone is not
 * understood is not drawn but named below the calendar.
 *
 * The runs before now are the ones that happened, with their real start and end: read for the
 * days a view shows, once per day and opening. What differs from the plan is said: a run that
 * started in another minute than planned, a run that was started by hand, a run that did not
 * complete, and a run the schedule of today expects but that is not there.
 *
 * "All business units" shows the automations of every business unit the user has access to.
 * Marketing Cloud answers only for the business unit the session is in, so the run of
 * all-bus-run.js switches this tab to each of them, reads there, and switches back. What it read
 * is kept in the tab's session storage and shown as it was at the moment the run started: the
 * runs that happened in the month of that moment up to it, the plan after it.
 */
(() => {
    'use strict';

    const zones = globalThis.sfmcUxToolsAutomationZones;
    const rules = globalThis.sfmcUxToolsAutomationRule;
    const loader = globalThis.sfmcUxToolsAutomationLoad;
    // the run that reads every business unit (all-bus-run.js); without it there is no such view
    const engine = globalThis.sfmcUxToolsAllBus;
    const stack = /^mc\.([a-z\d]+)\.exacttarget\.com$/.exec(location.hostname)?.[1];
    if (!stack || window.top !== globalThis) {
        return;
    }
    // the texts in the language of the user, from text.js, the first script of the manifest entry.
    // Without it the English texts are shown as they are written here
    const { t, ready } = globalThis.sfmcUxToolsText ?? {
        t: (english) => english,
        ready: Promise.resolve(),
    };
    // the name of the extension is the same in every language
    const MADE_BY = 'SFMC UX Tools';
    const APP = `https://mc.${stack}.marketingcloudapps.com`;
    const APP_PATH = '/AutomationStudioFuel3';
    const API = '/cloud/fuelapi/legacy/v1/beta/';
    const USER = 'organization/user/@me';
    const OPEN = 'sfmc-ux-tools:automation-calendar:open';
    const SHOW = 'sfmc-ux-tools:automation-calendar:show';
    const NAME = 'sfmc-ux-tools-calendar';
    // the links to this panel, kept by deep-link-shell.js, and its name in them
    const links = globalThis.sfmcUxToolsDeepLink?.panels;
    const LINK = 'automation-calendar';
    // what the views of all business units start with in a link
    const ALL_VIEWS = 'all-';
    const ACTIVE = 'active';
    const PAUSED = 'paused';
    // marks an automation that runs more often than once an hour
    const OFTEN_MARK = '⚠ ';

    /**
     * What the mark says of an automation that runs more often than once an hour.
     *
     * @returns {string} the sentences
     */
    const oftenNote = () =>
        t(
            'Runs more often than once an hour. That can use up the automation runs of the account quickly.',
        );
    // the status of a run that went through, as Marketing Cloud names it
    const COMPLETE = 'Complete';
    // the run over all business units: its kind, and where it and what it read are kept, in the
    // tab's session storage
    const ALL_KIND = 'automations';
    const ALL_RUN = 'sfmcUxToolsCalendarRun';
    const ALL_RESULT = 'sfmcUxToolsCalendarAll';
    // with more automations than this, the day and the week view count the runs per start time
    // in place of drawing each automation; and a start time with more runs than this is marked.
    // Both numbers are the user's choice
    const MANY_AUTOMATIONS = 10;
    const MANY_STARTS = 10;
    // how many automations the day view names beside a count, and how many lines a day of the
    // month view has; the rest is one click away
    const NAMES_OF_COUNT = 4;
    const LINES_OF_DAY = 3;
    // the automation runs per year that an edition of Marketing Cloud Engagement includes, by
    // the Salesforce product terms (https://ptd.salesforce.com/, read 2026-12-14)
    const EDITIONS = [
        ['Pro', 15_000],
        ['Corporate', 45_000],
        ['Enterprise', 100_000],
    ];
    const DAYS_OF_YEAR = 365;
    // numbers are written the way of the language the texts are in; in English as Automation
    // Studio writes them
    const number = {
        format: (value) => {
            const { language = 'en' } = globalThis.sfmcUxToolsText ?? {};
            return new Intl.NumberFormat(language.startsWith('en') ? 'en-US' : language).format(
                value,
            );
        },
    };
    const DAY = 86_400_000;
    const MINUTE = 60_000;
    const SECOND = 1000;
    const HOURS_OF_DAY = 24;
    const MINUTES_OF_HOUR = 60;
    const SECONDS_OF_MINUTE = 60;
    const DAYS_OF_WEEK = 7;
    const WHOLE = 100;
    // a full turn of the colour wheel, and the number each character of an id is multiplied in
    // with: a prime, so that ids that differ little get colours that differ much
    const HUES = 360;
    const SPREAD = 31;
    // the day and week views, in pixels: the height of an hour and of a line of text. A run is
    // drawn one line high, which is the smallest block that can be read
    const HOUR_HEIGHT = 132;
    const LINE_HEIGHT = 18;
    // the time a block of one line covers at that scale
    const BLOCK = (LINE_HEIGHT / HOUR_HEIGHT) * (DAY / HOURS_OF_DAY);
    const VIEWS = ['day', 'week', 'month'];

    /**
     * The words of the button of a view.
     *
     * @param {string} id day, week or month
     * @returns {{title: string, hover: string}} what it says, and its mouse-over
     */
    function viewWords(id) {
        if (id === 'day') {
            return { title: t('Day'), hover: t('Shows one day') };
        }
        return id === 'week'
            ? { title: t('Week'), hover: t('Shows one week') }
            : { title: t('Month'), hover: t('Shows one month') };
    }

    /**
     * Writes how many runs there are.
     *
     * @param {number} count how many
     * @returns {string} "1 run" or "n runs"
     */
    const runsOf = (count) => t('{count, plural, one {# run} other {# runs}}', { count });
    // without a locale of the user, dates are written as Automation Studio writes them
    const OWN_LOCALE = 'en-US';
    // dates are calculated as days since 1970 and written as if they were UTC
    const TITLES = {
        day: { weekday: 'short', month: 'short', day: 'numeric' },
        week: { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' },
        longDay: { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' },
        month: { month: 'long', year: 'numeric' },
        weekday: { weekday: 'short' },
    };

    let dialog;
    let body;
    let note;
    let range;
    let below;
    let dateField;
    let viewButtons;
    let view = 'week';
    // the day the calendar is at, in days since 1970
    let anchor;
    // what was read: the automations, and the zone the times are shown in
    let data;
    let shown;
    // counts the readings, so that a late answer of an earlier one is dropped
    let reading = 0;
    // the runs that happened: per automation its runs by their id
    let past = new Map();
    // the days whose runs were read, each with the moment that was: up to it the day shows what
    // happened, after it what is planned
    let readDays = new Map();
    // the days whose runs are being read
    let askedDays = new Set();
    // the names of the automations whose runs could not be read
    let unreadRuns = new Set();
    // the automations and days whose runs could not be read, as "id day"
    let failedRuns = new Set();
    // per automation what its runs say for all days: worked out once after each reading
    let facts = new Map();
    // the user as Marketing Cloud names them: their zone and locale
    let reader;
    // true while the calendar shows all business units, as the run read them
    let isAll = false;
    // what the run over all business units read, while it is shown
    let all;
    // what a run over all business units that starts on this page reads: the moments its runs
    // started between, and the user
    let pending;
    let modeButtons = new Map();
    // why the last run over all business units did not start, said below the calendar
    let problem;
    // with all business units: the tick boxes of the business units, and the MIDs that are
    // not ticked
    let filterBar;
    // with all business units: the runs per year against what the editions include
    let limitBar;
    let hiddenUnits = new Set();
    // whether the automations Marketing Cloud made for itself are drawn, and the tick box for it
    let isSystemShown = true;
    let systemTick;
    // the panel that lists the runs of one start time, while it is open, and which it lists
    let detail;
    let picked;
    // the counted blocks that are drawn, with their buttons, by day and start
    const counts = new Map();
    // the view and its first day as last drawn
    let drawn;

    /**
     * Creates an element of the calendar.
     *
     * @param {string} tag its tag
     * @param {string} [part] the part of the calendar it is, for its class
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
     * Creates a button of the calendar.
     *
     * @param {string} part the part of the calendar it is, for its class
     * @param {string} content its text
     * @param {string} title its mouse-over
     * @param {() => void} act what a click does
     * @returns {HTMLButtonElement} the button
     */
    function button(part, content, title, act) {
        const element = make('button', part, content);
        element.type = 'button';
        element.title = title;
        element.addEventListener('click', act);
        return element;
    }

    /**
     * The colour of an automation: calculated from its id, so that an automation has the same
     * colour in every view, on every day and for every user, without anything being stored.
     *
     * @param {string} id the automation's id
     * @returns {number} a hue of the colour wheel, from 0 to 359
     */
    function hueOf(id) {
        let hue = 0;
        for (const character of id) {
            hue = (hue * SPREAD + character.codePointAt(0)) % HUES;
        }
        return hue;
    }

    /**
     * Creates the button of a run or of the runs of a day, in the colour of its automation.
     *
     * @param {string} part the part of the calendar it is, for its class
     * @param {string} content its text
     * @param {string} title its mouse-over
     * @param {{id: string}} automation the automation it opens
     * @returns {HTMLButtonElement} the button
     */
    function runButton(part, content, title, automation) {
        const element = button(part, content, title, () => isAll || openAutomation(automation.id));
        element.style.setProperty(`--${NAME}-hue`, String(hueOf(automation.id)));
        return element;
    }

    /**
     * Asks Marketing Cloud's API through the page's own address for it.
     *
     * @param {string} path what follows the address of the API
     * @returns {Promise.<object|undefined>} the answer; nothing if there is none
     */
    async function ask(path) {
        try {
            const response = await fetch(API + path, { headers: { Accept: 'application/json' } });
            return response.ok ? await response.json() : undefined;
        } catch {
            // no answer: the calendar says that it could not read
        }
    }

    /**
     * Writes a day in the way of the user's locale.
     *
     * @param {string} kind which of the titles
     * @param {number} day the day
     * @param {number} [until] a later day, for a span of days
     * @returns {string} for example "Mon, Dec 14", or "Mon 14 Dec" for "en-GB"
     */
    function dayText(kind, day, until) {
        const format = new Intl.DateTimeFormat(shown.locale ?? OWN_LOCALE, {
            timeZone: 'UTC',
            ...TITLES[kind],
        });
        return until === undefined
            ? format.format(day * DAY)
            : format.formatRange(day * DAY, until * DAY);
    }

    /**
     * The number of a day: days since 1970 of a date.
     *
     * @param {{year: number, month: number, day: number}} date the date; month from 1
     * @returns {number} its number
     */
    const dayNumber = ({ year, month, day }) => Date.UTC(year, month - 1, day) / DAY;

    /**
     * The date of a day number.
     *
     * @param {number} day the day
     * @returns {{year: number, month: number, day: number}} its date; month from 1
     */
    function dateOf(day) {
        const at = new Date(day * DAY);
        return { year: at.getUTCFullYear(), month: at.getUTCMonth() + 1, day: at.getUTCDate() };
    }

    /**
     * The moment a day begins in the zone the times are shown in.
     *
     * @param {number} day the day
     * @returns {number} the point in time
     */
    const startOf = (day) =>
        zones.instant({ ...dateOf(day), hour: 0, minute: 0, second: 0 }, shown.zone);

    /**
     * The day it is in the zone the times are shown in.
     *
     * @returns {number} the day
     */
    const today = () => dayNumber(zones.wall(Date.now(), shown.zone));

    /**
     * The day of the week of a day, from Monday.
     *
     * @param {number} day the day
     * @returns {number} 0 for Monday to 6 for Sunday
     */
    const weekdayOf = (day) => (((day + 3) % DAYS_OF_WEEK) + DAYS_OF_WEEK) % DAYS_OF_WEEK;

    /**
     * The first day of the month a day is in, and of the month after it.
     *
     * @param {number} day the day
     * @returns {number[]} the two days
     */
    function monthOf(day) {
        const { year, month } = dateOf(day);
        return [dayNumber({ year, month, day: 1 }), dayNumber({ year, month: month + 1, day: 1 })];
    }

    /**
     * The days the view shows.
     *
     * @returns {{first: number, after: number}} the first day, and the day after the last
     */
    function span() {
        if (view === 'day') {
            return { first: anchor, after: anchor + 1 };
        }
        if (view === 'week') {
            const first = anchor - weekdayOf(anchor);
            return { first, after: first + DAYS_OF_WEEK };
        }
        // whole weeks around the month
        const [start, next] = monthOf(anchor);
        return {
            first: start - weekdayOf(start),
            after: next + ((DAYS_OF_WEEK - weekdayOf(next)) % DAYS_OF_WEEK),
        };
    }

    /**
     * What the view shows, in words.
     *
     * @returns {string} for example "December 2026"
     */
    function spanTitle() {
        if (view === 'day') {
            return dayText('longDay', anchor);
        }
        if (view === 'month') {
            return dayText('month', anchor);
        }
        const { first, after } = span();
        return dayText('week', first, after - 1);
    }

    /**
     * Moves the calendar by one view: a day, a week or a month.
     *
     * @param {number} direction 1 for later, -1 for earlier
     */
    function move(direction) {
        if (view === 'month') {
            const { year, month } = dateOf(anchor);
            anchor = dayNumber({ year, month: month + direction, day: 1 });
        } else {
            anchor += direction * (view === 'week' ? DAYS_OF_WEEK : 1);
        }
        render();
    }

    /**
     * Shows one day.
     *
     * @param {number} day the day
     */
    function showDay(day) {
        anchor = day;
        view = 'day';
        render();
    }

    /**
     * Opens an automation in Automation Studio and closes the calendar.
     *
     * @param {string} id the automation
     */
    function openAutomation(id) {
        const frame = [...document.querySelectorAll('iframe')].find((candidate) =>
            candidate.src.startsWith(APP + APP_PATH),
        );
        if (!frame) {
            // the calendar is still open after the run over all business units ended on
            // Marketing Cloud's first page
            note.textContent = t('Open Automation Studio first: the automation opens there.');
            return;
        }
        frame.contentWindow.postMessage({ type: SHOW, id }, APP);
        dialog.close();
    }

    /**
     * Whether a tick box leaves an automation out of the calendar.
     *
     * @param {{isSystem?: boolean, unit?: {mid: string}}} automation the automation
     * @returns {boolean} whether it is not drawn
     */
    function isHidden({ isSystem, unit }) {
        return (isSystem && !isSystemShown) || Boolean(unit && hiddenUnits.has(unit.mid));
    }

    /**
     * The automations whose runs are drawn, each with its runs in the view and its mouse-over.
     *
     * @param {number} from the moment the view begins
     * @param {number} to the moment it ends
     * @returns {{automation: object, times: number[], words: string, hover: string}[]} the automations that have a run in the view
     */
    function planned(from, to) {
        const context = { zones, ...shown, now: Date.now() };
        const found = [];
        for (const automation of data.automations) {
            const schedule = automation.scheduleObject;
            const times =
                !isHidden(automation) &&
                schedule.scheduleStatus === ACTIVE &&
                rules.runs(schedule, { zones, from, to });
            if (!times?.length) {
                continue;
            }
            const line = rules.describe(automation, context);
            const rule = rules.parse(schedule.iCalRecur);
            const often = rules.isSubHourly(rule);
            found.push({
                automation,
                times,
                // the name as the runs show it
                label: (often ? OFTEN_MARK : '') + automation.name,
                words: rules.cadence(rule),
                hover: [
                    ...titleOf(automation),
                    ...(often ? [OFTEN_MARK + oftenNote()] : []),
                    line.text,
                    ...(automation.average
                        ? [
                              t(
                                  'Takes about {time} (average of {count, plural, one {# run} other {# runs}}).',
                                  {
                                      time: lasted(automation.average),
                                      count: automation.runCount,
                                  },
                              ),
                          ]
                        : []),
                    ...opens(),
                ].join('\n'),
            });
        }
        return found;
    }

    /**
     * The first lines of an automation's mouse-over: its name and, with all business units, the
     * business unit it is in.
     *
     * @param {{name: string, unit?: {mid: string, name: string}}} automation the automation
     * @returns {string[]} the lines
     */
    const titleOf = ({ name, unit }) => [
        name,
        ...(unit
            ? [t('Business unit: {name} (MID {mid})', { name: unit.name, mid: unit.mid })]
            : []),
    ];

    /**
     * The name of an automation in a list below the calendar.
     *
     * @param {{name: string, unit?: {name: string}}} automation the automation
     * @returns {string} the name; with all business units, with the business unit it is in
     */
    const nameOf = ({ name, unit }) => (unit ? `${name} (${unit.name})` : name);

    /**
     * The last line of a run's mouse-over: what a click does. With all business units a click
     * does nothing, as an automation only opens in its own business unit.
     *
     * @returns {string[]} the line, if there is one
     */
    const opens = () => (isAll ? [] : [t('Click to open the automation.')]);

    /**
     * Writes how long something took.
     *
     * @param {number} time the time it took, in milliseconds
     * @returns {string} for example "40 s", "12 min" or "1 h 5 min"
     */
    function lasted(time) {
        const seconds = Math.round(time / SECOND);
        if (seconds < SECONDS_OF_MINUTE) {
            return `${seconds} s`;
        }
        const minutes = Math.round(seconds / SECONDS_OF_MINUTE);
        return minutes < MINUTES_OF_HOUR
            ? `${minutes} min`
            : `${Math.floor(minutes / MINUTES_OF_HOUR)} h ${minutes % MINUTES_OF_HOUR} min`.replace(
                  ' 0 min',
                  '',
              );
    }

    /**
     * Writes a time of day in the zone and the way the times are shown in.
     *
     * @param {number} time the point in time
     * @returns {string} for example "6:15 AM"
     */
    const clock = (time) => zones.timeOfDay(time, shown.zone, shown.locale);

    /**
     * The time of day of a moment with its seconds, for the start and end of a run that happened.
     *
     * @param {number} time the point in time
     * @returns {string} for example "6:15:07 AM"
     */
    const exact = (time) => zones.timeOfDay(time, shown.zone, shown.locale, true);

    /**
     * The moment up to which a day shows what happened; after it, it shows what is planned.
     *
     * @param {number} day the day
     * @returns {number} the point in time; the begin of a day that is still to come
     */
    function edgeOf(day) {
        const from = startOf(day);
        const to = startOf(day + 1);
        // all business units are shown as they were read: the plan follows that moment, also
        // when the calendar is looked at later
        const read = readDays.get(day)?.at ?? (isAll ? all.at : Date.now());
        return Math.max(from, Math.min(to, read));
    }

    /**
     * What a run that happened says in its mouse-over, and how it differs from the plan.
     *
     * @param {{start: number, end?: number, planned?: number, status?: string, once: boolean}} run the run
     * @returns {{lines: string[], isFailed: boolean, isByHand: boolean, isLate: boolean}} the lines, whether it did not complete, whether it was started by hand, and whether it started in another minute than planned
     */
    function told(run) {
        const lines = [
            run.end
                ? t('Ran {start} – {end} ({time})', {
                      start: exact(run.start),
                      end: exact(run.end),
                      time: lasted(run.end - run.start),
                  })
                : t('Started {start}, no end yet', { start: exact(run.start) }),
        ];
        const isFailed = Boolean(run.end && run.status !== COMPLETE);
        if (isFailed) {
            lines.push(t('Status: {status}', { status: run.status }));
        }
        const isByHand = wasByHand(run);
        const isLate =
            !isByHand && Math.floor(run.planned / MINUTE) < Math.floor(run.start / MINUTE);
        if (isByHand) {
            lines.push(t('Started by hand, not by the schedule.'));
        } else if (isLate) {
            lines.push(
                t('Planned for {planned}, started {start}.', {
                    planned: clock(run.planned),
                    start: exact(run.start),
                }),
            );
        }
        return { lines, isFailed, isByHand, isLate };
    }

    /**
     * Whether a run was started by hand. Seen live: such a run names the next planned run as its
     * planned moment, which is after its start; a run the schedule started names its own.
     *
     * @param {{start: number, planned?: number, once: boolean}} run the run
     * @returns {boolean} whether it was
     */
    const wasByHand = (run) => run.once || run.planned > run.start;

    /**
     * Whether the runs that happened are known for an automation on a day. In the month view the
     * runs of an automation that runs more often than once an hour are not read: they would be
     * thousands. Its days show the plan there, and what happened in the day and the week view.
     *
     * @param {object} automation the automation
     * @param {number} day the day
     * @returns {boolean} whether they are
     */
    function isKnown(automation, day) {
        const read = readDays.get(day);
        return Boolean(
            read &&
            (read.isFull || !isOften(automation)) &&
            !failedRuns.has(`${automation.id} ${day}`),
        );
    }

    /**
     * What the runs of an automation that were read say for all days.
     *
     * @param {string} id the automation
     * @returns {{happened: object[], first: number, kept: Set.<number>}} its runs, the start of the earliest one, and the minutes the runs the schedule started were planned for
     */
    function factsOf(id) {
        if (!facts.has(id)) {
            const happened = [...(past.get(id)?.values() ?? [])];
            let first = Infinity;
            const kept = new Set();
            for (const run of happened) {
                first = Math.min(first, run.start);
                // a run started by hand names the next planned run: it does not stand for it
                if (!wasByHand(run)) {
                    kept.add(Math.floor(run.planned / MINUTE));
                }
            }
            facts.set(id, { happened, first, kept });
        }
        return facts.get(id);
    }

    /**
     * Whether an automation runs more often than once an hour.
     *
     * @param {object} automation the automation
     * @returns {boolean} whether it does
     */
    const isOften = (automation) =>
        Boolean(rules.isSubHourly(rules.parse(automation.scheduleObject.iCalRecur)));

    /**
     * What one day shows: per automation the runs that happened up to the day's edge, the runs
     * the schedule of today expected in that time but that are not there, and the runs planned
     * after the edge.
     *
     * @param {{automation: object, times: number[], label: string, words: string, hover: string}[]} plans the automations with an active schedule and their planned runs in the view
     * @param {number} day the day
     * @returns {{automation: object, label: string, words: string, runs: {kind: string, time: number, end: number, hover: string, isFailed?: boolean}[]}[]} the automations that have something on the day
     */
    function onDay(plans, day) {
        const from = startOf(day);
        const to = startOf(day + 1);
        const found = [];
        const byId = new Map(plans.map((plan) => [plan.automation.id, plan]));
        for (const automation of data.automations) {
            if (isHidden(automation)) {
                continue;
            }
            const plan = byId.get(automation.id);
            const isRead = isKnown(automation, day);
            // a day of the month view shows the plan of an automation that runs often, also
            // before now; a day whose runs could not be read stays empty before now
            const isPlanOnly =
                readDays.has(day) && !isRead && !failedRuns.has(`${automation.id} ${day}`);
            const edge = isPlanOnly ? from : edgeOf(day);
            const head = [
                ...titleOf(automation),
                ...(isOften(automation) ? [OFTEN_MARK + oftenNote()] : []),
            ];
            const { happened, first, kept } = factsOf(automation.id);
            const runs = [];
            if (isRead) {
                for (const run of happened) {
                    if (!(run.start >= from && run.start < edge)) {
                        continue;
                    }

                    const { lines, isFailed, isByHand, isLate } = told(run);
                    runs.push({
                        kind: 'real',
                        time: run.start,
                        planned: run.planned,
                        end: run.end ?? edge,
                        status: isFailed ? run.status : undefined,
                        isFailed,
                        isByHand,
                        isLate,
                        hover: [...head, ...lines, ...opens()].join('\n'),
                    });
                }
            }
            // how long Marketing Cloud keeps runs is not known, and a schedule of earlier days
            // cannot be seen: a run is only missed after the first run that was read. A run
            // planned in the last minute may not have started yet: seen live, a run starts up
            // to half a minute after the moment it is planned for
            const due = edge - MINUTE;
            const times = plan?.times ?? [];
            for (const time of times) {
                if (time < from || time >= to) {
                    continue;
                }
                if (time >= edge) {
                    runs.push({
                        kind: 'plan',
                        time,
                        end: time + (automation.average ?? 0),
                        hover: plan.hover,
                    });
                } else if (
                    isRead &&
                    time > first &&
                    time < due &&
                    !kept.has(Math.floor(time / MINUTE))
                ) {
                    runs.push({
                        kind: 'missing',
                        time,
                        end: time,
                        hover: [
                            ...head,
                            t(
                                'Expected at {time} by the schedule of today, but no run was found.',
                                { time: clock(time) },
                            ),
                            ...opens(),
                        ].join('\n'),
                    });
                }
            }
            if (!runs.length) {
                continue;
            }

            runs.sort((a, b) => a.time - b.time);
            found.push({
                automation,
                label: plan?.label ?? automation.name,
                words: plan?.words,
                runs,
            });
        }
        return found;
    }

    /**
     * Where a moment is in the column of its day.
     *
     * @param {number} time the point in time
     * @returns {number} the part of the day before it, in percent
     */
    function place(time) {
        const { hour, minute, second } = zones.wall(time, shown.zone);
        const minutes = hour * MINUTES_OF_HOUR + minute + second / SECONDS_OF_MINUTE;
        return (minutes / (HOURS_OF_DAY * MINUTES_OF_HOUR)) * WHOLE;
    }

    /**
     * The blocks of one day: each run as long as it took, at least one line high. Runs of one
     * automation and one kind that follow each other so closely that their blocks would touch
     * are one block from the first to the last, which is drawn striped: it stands for many runs,
     * not for one long one.
     *
     * @param {{automation: object, label: string, words: string, runs: object[]}[]} shows the automations with what they have on the day
     * @param {number} to the moment the day ends
     * @returns {{automation: object, label: string, kind: string, start: number, top: number, end: number, until: number, count: number, failed: number, words: string, hover: string, status?: string, lane: number}[]} the blocks, in order, each with its first run, the moments it is drawn from and to, the moment its last run ended, how many runs it stands for and how many of them did not complete, and the lane it is drawn in
     */
    function blocksOf(shows, to) {
        const blocks = [];
        for (const { automation, label, words, runs } of shows) {
            const open = {};
            for (const run of runs) {
                // a run late in the evening is drawn a line above the end of the day
                const top = Math.min(run.time, to - BLOCK);
                const end = Math.min(to, Math.max(top + BLOCK, run.end));
                const last = open[run.kind];
                if (last && top <= last.end) {
                    last.end = Math.max(last.end, end);
                    last.until = Math.max(last.until, run.end);
                    last.count++;
                    last.failed += run.isFailed ? 1 : 0;
                    last.late += run.isLate ? 1 : 0;
                    last.byHand += run.isByHand ? 1 : 0;
                    continue;
                }
                open[run.kind] = {
                    automation,
                    label,
                    words,
                    kind: run.kind,
                    start: run.time,
                    top,
                    end,
                    until: run.end,
                    count: 1,
                    failed: run.isFailed ? 1 : 0,
                    late: run.isLate ? 1 : 0,
                    byHand: run.isByHand ? 1 : 0,
                    hover: run.hover,
                    status: run.status,
                };
                blocks.push(open[run.kind]);
            }
        }
        blocks.sort((a, b) => a.top - b.top || a.automation.name.localeCompare(b.automation.name));
        return laned(blocks);
    }

    /**
     * Puts blocks side by side where they would cover each other: each in the first lane that
     * is free.
     *
     * @param {{top: number, end: number}[]} blocks the blocks, in the order of their tops
     * @returns {object[]} the same blocks, each with its lane, with how many lanes the blocks it touches take, and with how many of them it can fill
     */
    function laned(blocks) {
        let lanes = [];
        // the blocks that touch each other, one after the other: they share the width
        let group = [];
        const close = () => {
            for (const block of group) {
                block.lanes = lanes.length;
                // as wide as it can be: up to the next block beside it at the same time
                const beside = group
                    .filter(
                        (other) =>
                            other.lane > block.lane &&
                            other.top < block.end &&
                            other.end > block.top,
                    )
                    .map(({ lane }) => lane);
                block.span = Math.min(lanes.length, ...beside) - block.lane;
            }
        };
        for (const block of blocks) {
            if (lanes.every((end) => end <= block.top)) {
                close();
                lanes = [];
                group = [];
            }
            const free = lanes.findIndex((end) => end <= block.top);
            block.lane = free === -1 ? lanes.length : free;
            lanes[block.lane] = block.end;
            group.push(block);
        }
        close();
        return blocks;
    }

    /**
     * Whether the day and the week view count the runs per start time in place of drawing each
     * automation: with all business units, and with many automations in one.
     *
     * @returns {boolean} whether they do
     */
    function isCounted() {
        return (
            isAll ||
            data.automations.filter(
                (automation) =>
                    !isHidden(automation) &&
                    automation.scheduleObject.scheduleStatus === ACTIVE &&
                    rules.runs(automation.scheduleObject, { zones, from: 0, to: 0 }),
            ).length > MANY_AUTOMATIONS
        );
    }

    /**
     * The blocks of one day when the runs are counted: one block per minute in which runs
     * start, one line high. A run the schedule started counts for the minute it was planned
     * for, so that the days before now and the days to come count alike.
     *
     * @param {{automation: object, label: string, runs: object[]}[]} shows the automations with what they have on the day
     * @param {number} from the moment the day begins
     * @param {number} to the moment the day ends
     * @returns {{start: number, top: number, end: number, lane: number, runs: {automation: object, label: string, run: object}[]}[]} the blocks, in order, each with its runs
     */
    function countedBlocks(shows, from, to) {
        const starts = new Map();
        for (const { automation, label, runs } of shows) {
            // an automation that runs more often than once an hour starts all the time: it
            // would fill every minute and say nothing about a time of day
            if (isOften(automation)) {
                continue;
            }
            for (const run of runs) {
                const isPlanned = run.kind === 'real' && !run.isByHand && run.planned;
                const at = Math.max(from, Math.min(to - 1, isPlanned ? run.planned : run.time));
                const minute = Math.floor(at / MINUTE);
                const block = starts.get(minute) ?? { start: minute * MINUTE, runs: [] };
                starts.set(minute, block);
                block.runs.push({ automation, label, run });
            }
        }
        const blocks = starts
            .values()
            .toArray()
            .toSorted((a, b) => a.start - b.start);
        const line = (BLOCK / DAY) * WHOLE;
        let free = from;
        let before = from;
        for (const block of blocks) {
            const latest = to - BLOCK;
            const top = Math.min(block.start, latest);
            // a block that would cover the one before it moves down by up to one line, so that
            // both keep the whole width; only if that is not enough they stand side by side
            // on the day a clock changes, the next line can be an hour away: not then
            const isNear =
                free <= Math.min(top + BLOCK, latest) && place(free) - place(top) < 2 * line;
            const isBelow = free > top && isNear && place(free) > place(top);
            // and none stands above one that starts earlier
            block.top = isBelow ? free : Math.max(top, before);
            before = block.top;
            block.end = block.top + BLOCK;
            free = Math.max(free, block.end);
            block.runs.sort((a, b) => nameOf(a.automation).localeCompare(nameOf(b.automation)));
        }
        return laned(blocks.toSorted((a, b) => a.top - b.top));
    }

    /**
     * What a block of counted runs says, and its mouse-over.
     *
     * @param {{start: number, runs: {run: object}[]}} block the block
     * @returns {{lead: string, failure: string, rest: string, count: number, words: string, hover: string, isBusy: boolean, failed: number, isMissing: boolean}} what it says first, about runs that failed and last, how many runs there are, what it says without its time, its mouse-over, whether more runs start than is good at one time, how many did not complete, and whether all of them are runs that were not found
     */
    function countText({ start, runs }) {
        const missing = runs.filter(({ run }) => run.kind === 'missing').length;
        const failed = runs.filter(({ run }) => run.isFailed).length;
        const count = runs.length - missing;
        const isBusy = count > MANY_STARTS;
        const counted = count && runsOf(count);
        const incomplete = failed && t('{count} did not complete', { count: failed });
        const absent = missing && t('{count} no run found', { count: missing });
        const isDay = view === 'day';
        const words = [counted, incomplete, absent].filter(Boolean).join(' · ');
        return {
            lead: (isBusy ? OFTEN_MARK : '') + (counted || absent),
            // a week has no room for the whole sentence, which the mouse-over and the panel say
            failure: failed
                ? ` · ${isDay ? incomplete : t('{count} failed', { count: failed })}`
                : '',
            // nor for the time, which the place of the block and its mouse-over say
            rest: [counted && absent, isDay && clock(start)]
                .filter(Boolean)
                .map((part) => ` · ${part}`)
                .join(''),
            count,
            words,
            hover: [
                `${clock(start)}: ${words}`,
                ...(isBusy
                    ? [
                          OFTEN_MARK +
                              t('More than {count} automations start at this time.', {
                                  count: MANY_STARTS,
                              }),
                      ]
                    : []),
                t('Click to see the automations.'),
            ].join('\n'),
            isBusy,
            failed,
            isMissing: count === 0,
        };
    }

    /**
     * Closes the panel that lists the runs of one start time.
     */
    function closeDetail() {
        detail?.remove();
        detail = undefined;
        picked?.item.classList.remove(`${NAME}-is-picked`);
        picked?.item.setAttribute('aria-expanded', 'false');
        picked = undefined;
    }

    /**
     * Closes the panel on the user's wish: the start time it listed has the focus again.
     */
    function dismissDetail() {
        const { item } = picked;
        closeDetail();
        item.focus();
    }

    /**
     * Lists the runs of one start time in a panel beside the calendar, each in the colour of its
     * automation.
     *
     * @param {string} key the counted block, by its day and start
     */
    function showDetail(key) {
        closeDetail();
        const { block, day, item } = counts.get(key);
        picked = { key, item };
        item.classList.add(`${NAME}-is-picked`);
        item.setAttribute('aria-expanded', 'true');
        detail = make('div', 'detail');
        detail.setAttribute('role', 'group');
        const { words, isBusy } = countText(block);
        const title = `${dayText('longDay', day)}, ${clock(block.start)}`;
        detail.setAttribute('aria-label', `${title} · ${words}`);
        const close = button('close', '×', t('Close'), dismissDetail);
        close.setAttribute('aria-label', t('Close'));
        const head = make('div', 'detail-head');
        head.append(make('strong', undefined, title), close);
        const list = make('div', 'detail-list');
        // with all business units, a heading per business unit
        const units = Map.groupBy(block.runs, ({ automation }) => automation.unit?.name ?? '');
        const names = units.keys().toArray();
        names.sort((a, b) => a.localeCompare(b));
        for (const unit of names) {
            if (unit) {
                list.append(make('strong', 'detail-unit', unit));
            }
            for (const { automation, label, run } of units.get(unit)) {
                const tail = run.kind === 'missing' ? t('no run found') : run.status;
                const text = [label, tail].filter(Boolean).join(' · ');
                const line = runButton('chip', text, run.hover, automation);
                line.classList.toggle(`${NAME}-is-missing`, run.kind === 'missing');
                line.classList.toggle(`${NAME}-is-failed`, Boolean(run.isFailed));
                list.append(line);
            }
        }
        detail.append(head, make('span', 'detail-count', (isBusy ? OFTEN_MARK : '') + words), list);
        body.firstElementChild.append(detail);
    }

    /**
     * What a block says, and its mouse-over.
     *
     * @param {object} block the block
     * @returns {{text: string, hover: string}} the two
     */
    function blockText(block) {
        const { automation, label, kind, start, count, failed, late, byHand: hand } = block;
        const { words } = block;
        if (count === 1) {
            // the name first: a narrow block cuts off what comes last, and where the block is
            // says the time
            const text = `${label} · ${clock(start)}`;
            if (kind === 'missing') {
                return { text: `${text} · ${t('no run found')}`, hover: block.hover };
            }
            return { text: block.status ? `${text} · ${block.status}` : text, hover: block.hover };
        }
        if (kind === 'plan') {
            return { text: `${label} · ${words} (${count}×)`, hover: block.hover };
        }
        const what = kind === 'missing' ? t('{count} no run found', { count }) : runsOf(count);
        return {
            text: `${label} · ${what}`,
            hover: [
                ...titleOf(automation),
                kind === 'missing'
                    ? t(
                          '{count} runs expected from {time} by the schedule of today, but none was found.',
                          { count, time: clock(start) },
                      )
                    : t('{count} runs from {start} to {end}', {
                          count,
                          start: exact(start),
                          end: exact(block.until),
                      }),
                ...(failed ? [t('{count} did not complete.', { count: failed })] : []),
                ...(late
                    ? [t('{count} started in another minute than planned.', { count: late })]
                    : []),
                ...(hand
                    ? [t('{count} started by hand, not by the schedule.', { count: hand })]
                    : []),
                ...opens(),
            ].join('\n'),
        };
    }

    /**
     * The button of a block of runs of one automation.
     *
     * @param {object} block the block
     * @returns {HTMLButtonElement} the button
     */
    function oneButton(block) {
        const { text, hover } = blockText(block);
        const item = runButton('block', undefined, hover, block.automation);
        // an element of its own: it stays in sight while the block scrolls
        item.append(make('span', 'block-text', text));
        item.classList.toggle(`${NAME}-is-tall`, block.end - block.top > DAY / HOURS_OF_DAY);
        item.classList.toggle(`${NAME}-is-many`, block.count > 1);
        item.classList.toggle(`${NAME}-is-missing`, block.kind === 'missing');
        item.classList.toggle(`${NAME}-is-failed`, block.failed > 0);
        return item;
    }

    /**
     * The button of a block of counted runs: a bar as long as there are runs, in the day view
     * with the names of the automations beside it. A click lists them all.
     *
     * @param {object} block the block
     * @param {number} day the day it is on
     * @param {number} most how many runs a bar over the whole width of a day stands for
     * @returns {HTMLButtonElement} the button
     */
    function countButton(block, day, most) {
        const { lead, failure, rest, count, hover, isBusy, failed, isMissing } = countText(block);
        const key = `${day} ${block.start}`;
        const item = button('block', undefined, hover, () => {
            showDetail(key);
            detail.querySelector('button').focus();
        });
        counts.set(key, { block, day, item });
        item.classList.add(`${NAME}-is-count`);
        item.setAttribute('aria-expanded', 'false');
        item.classList.toggle(`${NAME}-is-busy`, isBusy);
        item.classList.toggle(`${NAME}-is-missing`, isMissing);
        item.classList.toggle(`${NAME}-is-failed`, failed > 0);
        const bar = make('span', 'count-bar');
        // the same number is as long in a narrow block as in a wide one
        bar.style.width = `${((count * block.lanes) / (block.span * most)) * WHOLE}%`;
        const meter = make('span', 'count');
        // in a narrow block the failed runs stay, and the words around them give way
        const says = make('span', 'count-text');
        says.append(
            make('span', 'count-lead', lead),
            make('span', 'count-failure', failure),
            make('span', 'count-rest', rest),
        );
        meter.append(bar, says);
        item.append(meter);
        if (view === 'day') {
            const names = make('span', 'names');
            for (const { automation, label } of block.runs.slice(0, NAMES_OF_COUNT)) {
                const name = make('span', 'name', label);
                name.style.setProperty(`--${NAME}-hue`, String(hueOf(automation.id)));
                names.append(name);
            }
            if (block.runs.length > NAMES_OF_COUNT) {
                names.append(
                    make(
                        'span',
                        'more',
                        t('+{count} more', { count: block.runs.length - NAMES_OF_COUNT }),
                    ),
                );
            }
            item.append(names);
        }
        return item;
    }

    /**
     * Builds the day or week view: a column per day with an hour grid, the runs as blocks.
     *
     * @returns {HTMLElement} the view
     */
    function timeGrid() {
        const { first, after } = span();
        const plans = planned(startOf(first), startOf(after));
        const isPerStart = isCounted();
        const grid = make('div', 'time');
        const head = make('div', 'days');
        head.append(make('span', 'corner'));
        const scroll = make('div', 'scroll');
        const hours = make('div', 'hours');
        for (let hour = 0; hour < HOURS_OF_DAY; hour++) {
            const half = HOURS_OF_DAY / 2;
            hours.append(
                make(
                    'span',
                    'hour',
                    shown.is24Hour
                        ? `${String(hour).padStart(2, '0')}:00`
                        : `${hour % half || half} ${hour < half ? 'AM' : 'PM'}`,
                ),
            );
        }
        scroll.append(hours);
        let firstTop;
        const blocksOfDay = new Map();
        for (let day = first; day < after; day++) {
            const shows = onDay(plans, day);
            const to = startOf(day + 1);
            blocksOfDay.set(
                day,
                isPerStart ? countedBlocks(shows, startOf(day), to) : blocksOf(shows, to),
            );
        }
        // one scale for all bars of the view. A calendar in which few runs start at a time looks
        // like it: a bar is never longer than its part of the number that is marked as many
        const most = isPerStart
            ? Math.max(
                  MANY_STARTS,
                  ...blocksOfDay
                      .values()
                      .toArray()
                      .flat()
                      .map((block) => (countText(block).count * block.lanes) / block.span),
              )
            : 0;
        for (let day = first; day < after; day++) {
            const title = button('day-title', dayText('day', day), t('Shows this day'), () =>
                showDay(day),
            );
            title.classList.toggle(`${NAME}-is-today`, day === today());
            head.append(title);
            const from = startOf(day);
            const to = startOf(day + 1);
            const column = make('div', 'column');
            const edge = edgeOf(day);
            if (edge > from && edge < to) {
                const now = make('span', 'now');
                now.title = t('Above this line: the runs as they happened. Below it: the plan.');
                now.style.top = `${place(edge)}%`;
                column.append(now);
            }
            for (const block of blocksOfDay.get(day)) {
                const { end, lane, lanes } = block;
                // a block of many runs of one automation covers much of the day: it does not
                // say where to look
                const isOne = isPerStart || block.count === 1;
                const item = isPerStart ? countButton(block, day, most) : oneButton(block);
                // by what the clocks show, so that a day with a clock change keeps its hour lines
                const top = place(block.top);
                item.style.top = `${top}%`;
                item.style.height = `${(end < to ? place(end) : WHOLE) - top}%`;
                item.style.left = `${(lane / lanes) * WHOLE}%`;
                item.style.width = `${(block.span / lanes) * WHOLE}%`;
                column.append(item);
                if (isOne) {
                    firstTop = Math.min(firstTop ?? top, top);
                }
            }
            scroll.append(column);
        }
        grid.style.setProperty(`--${NAME}-hour`, `${HOUR_HEIGHT}px`);
        grid.append(head, scroll);
        // the first run of the view is in sight, with an hour above it
        grid.dataset.firstTop = String(firstTop ?? 0);
        return grid;
    }

    /**
     * What a line of the month view says, and its mouse-over.
     *
     * @param {{automation: object, label: string, runs: object[], isMissing?: boolean}} line the runs of one automation on one day: those that happened and are planned, or those that are missing
     * @returns {{text: string, hover: string, failed: number}} the two, and how many runs did not complete
     */
    function chipText({ automation, label, runs, isMissing }) {
        const [first] = runs;
        const count = runs.length;
        const failed = runs.filter(({ isFailed }) => isFailed).length;
        if (count === 1) {
            const text = `${clock(first.time)} ${label}`;
            const tail = isMissing ? t('no run found') : first.status;
            return { text: tail ? `${text} · ${tail}` : text, hover: first.hover, failed };
        }
        if (isMissing) {
            return {
                text: `${count}× ${label} · ${t('no run found')}`,
                hover: [
                    ...titleOf(automation),
                    t('{count} runs expected by the schedule of today, but none was found.', {
                        count,
                    }),
                    ...opens(),
                ].join('\n'),
                failed,
            };
        }
        const real = runs.filter(({ kind }) => kind === 'real').length;
        return {
            text: `${count}× ${label}`,
            // a day of runs that are all planned says what a planned run says
            hover: real
                ? [
                      ...titleOf(automation),
                      count > real
                          ? t(
                                '{count, plural, one {# run} other {# runs}} happened, {more} more planned.',
                                { count: real, more: count - real },
                            )
                          : t('{count, plural, one {# run} other {# runs}} happened.', {
                                count: real,
                            }),
                      ...(failed ? [t('{count} did not complete.', { count: failed })] : []),
                      ...opens(),
                  ].join('\n')
                : first.hover,
            failed,
        };
    }

    /**
     * Builds the month view: a cell per day with its first lines; several runs of one automation
     * on a day are one line that says how many. Automations that run several times on every day
     * would be the same line in every cell: they stand above the month, and in a cell only where
     * a run failed or is missing.
     *
     * @returns {HTMLElement} the view
     */
    function monthGrid() {
        const { first, after } = span();
        const plans = planned(startOf(first), startOf(after));
        const [monthStart, nextMonth] = monthOf(anchor);
        const days = Array.from({ length: after - first }, (_, index) => first + index);
        const everyDay = plans.filter(({ times }) =>
            days.every((day) => {
                const from = startOf(day);
                const to = startOf(day + 1);
                return times.filter((time) => time >= from && time < to).length > 1;
            }),
        );
        const whole = make('div', 'month-view');
        if (everyDay.length) {
            const row = make('div', 'every-day');
            row.append(
                make('strong', undefined, t('Several times every day:')),
                ...everyDay.map(({ automation, label, words, hover }) =>
                    runButton('chip', `${label} · ${words}`, hover, automation),
                ),
            );
            whole.append(row);
        }
        const idsAbove = new Set(everyDay.map(({ automation }) => automation.id));
        const grid = make('div', 'month');
        for (const day of days.slice(0, DAYS_OF_WEEK)) {
            grid.append(make('span', 'weekday', dayText('weekday', day)));
        }
        for (const day of days) {
            const cell = make('div', 'cell');
            cell.classList.toggle(`${NAME}-is-other`, day < monthStart || day >= nextMonth);
            cell.classList.toggle(`${NAME}-is-today`, day === today());
            const { day: number } = dateOf(day);
            const head = make('div', 'cell-head');
            head.append(
                button('day-number', String(number), t('Shows this day'), () => showDay(day)),
            );
            const lines = [];
            let failures = 0;
            for (const { automation, label, runs } of onDay(plans, day)) {
                const missing = runs.filter(({ kind }) => kind === 'missing');
                const others = runs.filter(({ kind }) => kind !== 'missing');
                const failed = others.filter(({ isFailed }) => isFailed).length;
                failures += failed;
                if (failed || (others.length && !idsAbove.has(automation.id))) {
                    lines.push({ automation, label, runs: others, isWrong: failed > 0 });
                }
                if (missing.length) {
                    lines.push({
                        automation,
                        label,
                        runs: missing,
                        isMissing: true,
                        isWrong: true,
                    });
                }
            }
            if (failures) {
                const badge = make('span', 'badge', t('{count} failed', { count: failures }));
                badge.title = t(
                    '{count, plural, one {# run} other {# runs}} did not complete on this day.',
                    { count: failures },
                );
                head.append(badge);
            }
            cell.append(head);
            // what went wrong comes first, so that it is not among the lines that are left out
            lines.sort(
                (a, b) =>
                    b.isWrong - a.isWrong ||
                    a.runs[0].time - b.runs[0].time ||
                    a.automation.name.localeCompare(b.automation.name),
            );
            // "+1 more" would take the place of the line it stands for
            const fitting = lines.length > LINES_OF_DAY + 1 ? LINES_OF_DAY : lines.length;
            for (const line of lines.slice(0, fitting)) {
                const { text, hover, failed } = chipText(line);
                const chip = runButton('chip', text, hover, line.automation);
                chip.classList.toggle(`${NAME}-is-missing`, Boolean(line.isMissing));
                chip.classList.toggle(`${NAME}-is-failed`, failed > 0);
                cell.append(chip);
            }
            if (lines.length > fitting) {
                cell.append(
                    button(
                        'more',
                        t('+{count} more', { count: lines.length - fitting }),
                        t('Shows this day'),
                        () => showDay(day),
                    ),
                );
            }
            grid.append(cell);
        }
        whole.append(grid);
        return whole;
    }

    /**
     * Says below the calendar which zone the times are in and which schedules are not drawn.
     */
    function renderBelow() {
        if (!data) {
            below.replaceChildren(...(problem ? [make('p', 'line', problem)] : []));
            return;
        }
        const paused = [];
        const unclear = [];
        const often = [];
        let active = 0;
        for (const automation of data.automations) {
            if (isHidden(automation)) {
                continue;
            }
            const { scheduleObject } = automation;
            const name = nameOf(automation);
            if (scheduleObject.scheduleStatus === PAUSED) {
                paused.push(name);
            } else if (scheduleObject.scheduleStatus === ACTIVE) {
                const isClear = rules.runs(scheduleObject, { zones, from: 0, to: 0 });
                active += isClear ? 1 : 0;
                if (isClear && rules.isSubHourly(rules.parse(scheduleObject.iCalRecur))) {
                    often.push(name);
                }
                if (!isClear) {
                    unclear.push(name);
                }
            }
        }
        const system = data.automations.filter(({ isSystem }) => isSystem).length;
        const drawnLine = isAll
            ? t(
                  '{active} of {total} automations of {units} business units have an active schedule that is drawn. Times are in {zone}.',
                  {
                      active,
                      total: data.total,
                      units: all.units.length,
                      zone: shown.zoneLabel,
                  },
              )
            : t(
                  '{active} of {total} automations have an active schedule that is drawn. Times are in {zone}.',
                  { active, total: data.total, zone: shown.zoneLabel },
              );
        const lines = [
            problem,
            drawnLine,
            ...(isAll ? allLines() : []),
            often.length &&
                OFTEN_MARK +
                    t(
                        'Run more often than once an hour ({count}): {names}. They can use up the automation runs of the account quickly.',
                        { count: often.length, names: often.join(', ') },
                    ),
            !isSystemShown &&
                system > 0 &&
                t(
                    'System automations, not shown ({count}): tick "System automations" to show them.',
                    { count: system },
                ),
            paused.length &&
                t('Paused, nothing planned ({count}): {names}', {
                    count: paused.length,
                    names: paused.join(', '),
                }),
            unclear.length &&
                t('Schedule or time zone not understood, not drawn ({count}): {names}', {
                    count: unclear.length,
                    names: unclear.join(', '),
                }),
            data.unread.length &&
                t('Could not be read ({count}): {names}', {
                    count: data.unread.length,
                    names: data.unread.join(', '),
                }),
            !isAll &&
                t(
                    'Before now, the calendar shows the runs as they happened, with their real length. After now, it shows the plan; a planned run is as long as the automation took on average so far.',
                ),
            !isAll &&
                view === 'month' &&
                often.length &&
                t(
                    'The month view shows the plan for automations that run more often than once an hour, also before now. The day and the week view show their real runs.',
                ),
            view !== 'month' &&
                isCounted() &&
                [
                    t(
                        'The day and the week view count the runs per start time: the longer the bar, the more runs. Click a count to see the automations.',
                    ),
                    ...(often.length
                        ? [
                              t(
                                  'Automations that run more often than once an hour are not counted: they start all the time.',
                              ),
                          ]
                        : []),
                ].join(' '),
            isAll &&
                often.length &&
                t(
                    'Automations that run more often than once an hour show the plan, also before that moment.',
                ),
            unreadRuns.size &&
                t('Runs could not be read ({count}): {names}', {
                    count: unreadRuns.size,
                    names: [...unreadRuns].toSorted((a, b) => a.localeCompare(b)).join(', '),
                }),
        ];
        below.replaceChildren(...lines.filter(Boolean).map((line) => make('p', 'line', line)));
    }

    /**
     * What is said below the calendar about what the run over all business units read.
     *
     * @returns {string[]} the lines
     */
    function allLines() {
        const at = zones.dateTime(all.at, shown.zone, shown.locale);
        const month = dayText('month', dayNumber(zones.wall(all.at, shown.zone)));
        return [
            t('All business units as read on {when} ({count}): {names}', {
                when: at,
                count: all.units.length,
                names: all.units.map(({ name }) => name).join(', '),
            }),
            all.failed.length &&
                t('Business units that could not be read ({count}): {names}', {
                    count: all.failed.length,
                    names: all.failed
                        .map(({ name, mid, reason }) => `${name} (MID ${mid}): ${reason}`)
                        .join('; '),
                }),
            !all.isHome && engine.notHome(all),
            t(
                'Up to that moment, the days of {month} show the runs as they happened, with their real length; earlier days show nothing. After it, the calendar shows the plan; a planned run is as long as the automation took on average so far. "Read again" reads all business units anew.',
                { month },
            ),
            t(
                'A run cannot be opened from here: an automation only opens in its own business unit.',
            ),
        ].filter(Boolean);
    }

    /**
     * Tells the link to the calendar what the calendar shows.
     *
     * @param {boolean} isForAll true for all business units, also before they were read
     */
    function tellLink(isForAll) {
        if (dialog.open) {
            // all business units have no month
            links?.show(LINK, isForAll ? `all-${view === 'month' ? 'week' : view}` : view);
        }
    }

    /**
     * Draws the view the calendar is at.
     */
    function render() {
        if (!data) {
            return;
        }
        // all business units are counted per start time, which a month does not show
        if (isAll && view === 'month') {
            view = 'week';
        }
        tellLink(isAll);
        viewButtons.get('month').hidden = isAll;
        filterBar.hidden = !isAll;
        systemTick.hidden = data.automations.every(({ isSystem }) => !isSystem);
        limitBar.hidden = !isAll;
        range.textContent = spanTitle();
        const { year, month, day } = dateOf(anchor);
        dateField.value = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        for (const [id, item] of viewButtons) {
            item.setAttribute('aria-pressed', String(id === view));
        }
        for (const [id, item] of modeButtons) {
            item.setAttribute('aria-pressed', String(id === (isAll ? 'all' : 'one')));
        }
        const before = body.querySelector(`.${NAME}-scroll`)?.scrollTop;
        const pick = picked?.key;
        const isInPanel = detail?.contains(document.activeElement);
        counts.clear();
        const grid = view === 'month' ? monthGrid() : timeGrid();
        const main = make('div', 'main');
        main.append(grid);
        body.replaceChildren(main);
        // the panel stays open while the runs it lists are still drawn
        closeDetail();
        if (counts.has(pick)) {
            showDetail(pick);
            if (isInPanel) {
                detail.querySelector('button').focus();
            }
        }
        const now = `${isAll} ${view} ${span().first}`;
        const isSame = now === drawn && (isAll || picked);
        drawn = now;
        const scroll = grid.querySelector(`.${NAME}-scroll`);
        if (scroll && isSame && before !== undefined) {
            // a business unit was ticked, or runs were read: the place in the day stays
            scroll.scrollTop = before;
        } else if (scroll) {
            const top = (Number(grid.dataset.firstTop) / WHOLE) * HOURS_OF_DAY * HOUR_HEIGHT;
            scroll.scrollTop = Math.max(0, top - HOUR_HEIGHT);
        }
        renderBelow();
        readRuns();
    }

    /**
     * Reads the runs that happened on the days of the view, for the days that were not read yet,
     * and draws the view again with them.
     */
    async function readRuns() {
        // all business units are shown as the run read them: nothing is read after it
        if (isAll) {
            return;
        }
        const { first, after } = span();
        // the month view leaves out the automations that run more often than once an hour
        const isFull = view !== 'month';
        const automations = data.automations.filter((automation) => isFull || !isOften(automation));
        const days = [];
        for (let day = first; day < after; day++) {
            const read = readDays.get(day);
            // a day that was read while it was going on is read again: today when the calendar
            // is opened again, and the day before once midnight has passed
            const isOver = read?.at >= startOf(day + 1);
            const isFresh = isOver || (day === today() && !read?.isStale);
            const isRead = read && isFresh && (read.isFull || !isFull);
            if (isRead || askedDays.has(day) || startOf(day) >= Date.now()) {
                continue;
            }

            days.push(day);
            askedDays.add(day);
        }
        if (!days.length) {
            return;
        }
        const mine = reading;
        const at = Date.now();
        const until = Math.min(at, startOf(days.at(-1) + 1));
        const found = await loader.history(
            ask,
            automations,
            startOf(days[0]),
            until,
            (done, of) => {
                if (mine === reading) {
                    note.textContent = t(
                        'Reading the runs that happened: {done} of {of} automations',
                        { done, of },
                    );
                }
            },
        );
        if (mine !== reading) {
            return;
        }
        for (const { id, name } of automations) {
            const runs = found.get(id);
            for (const day of days) {
                failedRuns[runs ? 'delete' : 'add'](`${id} ${day}`);
            }
            if (!runs) {
                unreadRuns.add(name);
                continue;
            }
            unreadRuns.delete(name);
            const known = past.get(id) ?? new Map();
            past.set(id, known);
            for (const run of runs) {
                known.set(run.id, run);
            }
        }
        facts = new Map();
        for (const day of days) {
            askedDays.delete(day);
            readDays.set(day, { at, isFull });
        }
        note.textContent = '';
        render();
    }

    /**
     * Forgets the runs that were read.
     */
    function forget() {
        past = new Map();
        readDays = new Map();
        askedDays = new Set();
        unreadRuns = new Set();
        failedRuns = new Set();
        facts = new Map();
    }

    /**
     * The zone and the way the times are shown in, for a user.
     *
     * @param {{timeZone?: {key: string, name?: string}, locale?: string}} [user] the user as Marketing Cloud names them
     * @returns {{zone: string, zoneLabel: string, locale?: string, is24Hour: boolean}} the user's zone, or the browser's if theirs is not known; and their locale
     */
    function shownOf(user) {
        const zone = zones.zoneOf(user?.timeZone?.key);
        return {
            ...(zone
                ? { zone, zoneLabel: user.timeZone.name ?? user.timeZone.key }
                : {
                      zone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
                      zoneLabel: t("your browser's time zone"),
                  }),
            // dates and times are written in the way of the user's own setting in Marketing Cloud
            locale: zones.localeOf(user?.locale),
            is24Hour: zones.is24Hour(user?.locale),
        };
    }

    /**
     * Reads what the calendar shows of the business unit the session is in, for the run over all
     * business units: its scheduled automations, and the runs that started between the two
     * moments of the run. The runs of an automation that runs more often than once an hour are
     * not read: over all business units they would be too many to keep.
     *
     * @returns {Promise.<{automations: object[], unread: string[], total: number, runs: Object.<string, Array[]|null>}>} the automations, and per automation its runs, each as start, end, planned moment, status if it is not complete, and whether it was started to run once; null for runs that cannot be read
     */
    async function readUnit() {
        let kept = pending;
        if (kept) {
            // the moment the run starts, the same for every business unit: up to it the runs
            // that happened are read and shown, after it the plan
            kept.at ??= Date.now();
        } else {
            try {
                kept = JSON.parse(sessionStorage.getItem(ALL_RUN))?.extra?.calendar;
            } catch {
                // not what this script kept
            }
        }
        const result = kept && (await loader.load(ask));
        if (!result) {
            throw new Error(t('The automations could not be read.'));
        }
        const rare = result.automations.filter((automation) => !isOften(automation));
        const found = await loader.history(ask, rare, kept.from, kept.at);
        const runs = {};
        for (const { id } of rare) {
            runs[id] =
                found
                    .get(id)
                    ?.map(({ start, end = 0, planned = 0, status, once }) => [
                        start,
                        end,
                        planned,
                        status === COMPLETE ? 0 : status,
                        Number(once),
                    ]) ?? null;
        }
        return { ...result, runs };
    }

    /**
     * Shows what the run over all business units read.
     *
     * @param {object} result what it read, as all-bus-run.js keeps it
     */
    function showAll(result) {
        reading++;
        if (!dialog) {
            build();
        }
        isAll = true;
        all = { ...result, at: result.calendar.at };
        reader = result.calendar.user;
        shown = shownOf(reader);
        forget();
        const automations = [];
        const unread = [];
        let total = 0;
        const firstDay = dayNumber(zones.wall(result.calendar.from, shown.zone));
        const lastDay = dayNumber(zones.wall(all.at, shown.zone));
        for (let day = firstDay; day <= lastDay; day++) {
            readDays.set(day, { at: all.at, isFull: false });
        }
        for (const unit of result.units) {
            const read = result.results[unit.mid];
            total += read.total;
            unread.push(...read.unread.map((name) => nameOf({ name, unit })));
            for (const automation of read.automations) {
                const mine = { ...automation, unit };
                automations.push(mine);
                const runs = read.runs[automation.id];
                if (runs === null) {
                    unreadRuns.add(nameOf(mine));
                    for (let day = firstDay; day <= lastDay; day++) {
                        failedRuns.add(`${automation.id} ${day}`);
                    }
                } else if (runs) {
                    past.set(
                        automation.id,
                        new Map(
                            runs.map((kept) => [
                                kept[0],
                                {
                                    start: kept[0],
                                    end: kept[1] || undefined,
                                    planned: kept[2] || undefined,
                                    status: kept[3] || COMPLETE,
                                    once: Boolean(kept[4]),
                                },
                            ]),
                        ),
                    );
                }
            }
        }
        data = {
            automations: automations.toSorted(
                (a, b) => a.name.localeCompare(b.name) || a.unit.name.localeCompare(b.unit.name),
            ),
            unread,
            total,
        };
        anchor ??= today();
        note.textContent = '';
        hiddenUnits = new Set();
        fillFilter();
        fillLimits();
        if (!dialog.open) {
            dialog.showModal();
        }
        render();
    }

    /**
     * Shows what the run over all business units read, once the language of the user is known:
     * nothing is drawn before.
     *
     * @param {object} result what it read, as all-bus-run.js keeps it
     */
    async function showAllOnceReady(result) {
        await ready;
        showAll(result);
    }

    /**
     * Estimates the automation runs of a year from what was read: the runs that happened from
     * the start of the month to the moment of the read, and for automations whose runs were
     * not read the runs their schedule plans in that time, scaled to a year. Salesforce does not
     * count system automations toward the limit.
     *
     * @returns {{real: number, plan: number, system: number, days: number, perYear?: number}} the runs that happened, the planned runs, the runs of system automations, which are in neither, the days they cover, and the runs per year unless less than a day was read
     */
    function yearly() {
        const { from } = all.calendar;
        let real = 0;
        let plan = 0;
        let system = 0;
        for (const automation of data.automations) {
            const happened = past.get(automation.id)?.size;
            const isPlanned =
                happened === undefined && automation.scheduleObject.scheduleStatus === ACTIVE;
            const expected = isPlanned
                ? (rules.runs(automation.scheduleObject, { zones, from, to: all.at })?.length ?? 0)
                : 0;
            if (automation.isSystem) {
                system += happened ?? expected;
            } else {
                real += happened ?? 0;
                plan += expected;
            }
        }
        const days = (all.at - from) / DAY;
        return {
            real,
            plan,
            system,
            days,
            perYear: days < 1 ? undefined : Math.round(((real + plan) / days) * DAYS_OF_YEAR),
        };
    }

    /**
     * The card of an edition: what it includes, and how much of that the account is likely to
     * use.
     *
     * @param {string} name the edition
     * @param {number} runs the automation runs per year it includes
     * @param {number} perYear the estimated runs per year of the account
     * @returns {HTMLElement} the card
     */
    function editionCard(name, runs, perYear) {
        const isOver = perYear > runs;
        const share = perYear / runs;
        const card = make('div', 'limit-card');
        card.classList.toggle(`${NAME}-is-over`, isOver);
        const head = make('div', 'limit-head');
        const included = t('{runs} included', { runs: number.format(runs) });
        head.append(make('strong', undefined, name), make('span', undefined, included));
        const meter = make('div', 'limit-meter');
        const fill = make('span', 'limit-fill');
        fill.style.width = `${Math.min(1, share) * WHOLE}%`;
        // rounded away from the limit, so that 100% never stands for a little more or less
        const percent = isOver ? Math.ceil(share * WHOLE) : Math.floor(share * WHOLE);
        const times = number.format(Number(share.toFixed(1)));
        const words =
            share < 2 ? t('{percent}% used', { percent }) : t('{times}× the limit', { times });
        meter.append(fill, make('span', 'limit-share', words));
        card.append(head, meter);
        return card;
    }

    /**
     * Fills the strip that sets the runs per year against what the editions include. The
     * business units that are ticked do not change it: the editions count the whole account.
     */
    function fillLimits() {
        const { real, plan, system, days, perYear } = yearly();
        const month = dayText('month', dayNumber(zones.wall(all.calendar.from, shown.zone)));
        if (perYear === undefined) {
            limitBar.title = '';
            limitBar.replaceChildren(
                make(
                    'span',
                    'limit-text',
                    t(
                        'Automation runs per year: {month} is less than a day old, which is too little to estimate from.',
                        { month },
                    ),
                ),
            );
            return;
        }
        const over = EDITIONS.filter(([, runs]) => perYear > runs).map(([name]) => name);
        // the editions the estimate is above, as a sentence lists them
        const overList =
            over.length > 1
                ? t('{names} and {last}', {
                      names: over.slice(0, -1).join(', '),
                      last: over.at(-1),
                  })
                : over[0];
        const hover = [
            t('About {runs} automation runs per year, estimated from the runs of {month} so far.', {
                runs: number.format(perYear),
                month,
            }),
            t(
                'This is an estimate, not a count by Salesforce: {runs} runs of scheduled automations from {from} to {to} ({days} days), scaled to {year} days.',
                {
                    runs: number.format(real + plan),
                    from: zones.dateTime(all.calendar.from, shown.zone, shown.locale),
                    to: zones.dateTime(all.at, shown.zone, shown.locale),
                    days: days.toFixed(1),
                    year: DAYS_OF_YEAR,
                },
            ),
            [
                t('{count} of them happened.', { count: number.format(real) }),
                ...(plan
                    ? [
                          t(
                              '{count} are runs planned by the schedule, for automations that run more often than once an hour or whose runs could not be read.',
                              { count: number.format(plan) },
                          ),
                      ]
                    : []),
            ].join(' '),
            all.failed.length
                ? t(
                      'Not counted: automations started by a file drop or a trigger, automations that could not be read, and business units that could not be read ({count}).',
                      { count: all.failed.length },
                  )
                : t(
                      'Not counted: automations started by a file drop or a trigger, and automations that could not be read.',
                  ),
            ...(system
                ? [
                      t(
                          'Not counted either: {count} more runs, happened or planned, of system automations, which Marketing Cloud creates for its own features, such as Einstein Engagement Scoring and Data 360. Salesforce says that they do not count toward the limit.',
                          { count: number.format(system) },
                      ),
                  ]
                : []),
            t(
                'The cards show the automation runs per year that the editions include by the Salesforce product terms: {editions}. They count the whole account, so the tick boxes do not change the estimate. Marketing Cloud does not say which edition an account has, and a contract can name other numbers.',
                {
                    editions: EDITIONS.map(([name, runs]) => `${name} ${number.format(runs)}`).join(
                        ', ',
                    ),
                },
            ),
            ...(over.length
                ? [
                      OFTEN_MARK +
                          t(
                              'The estimate is more than {editions} {count, plural, one {includes} other {include}}. Ask your customer success manager or account executive for the real count and, if needed, about a change of licence, to avoid an unexpected bill.',
                              { editions: overList, count: over.length },
                          ),
                  ]
                : []),
        ].join('\n');
        limitBar.title = hover;
        const total = make('div', 'limit-total');
        // the edition is not known: only above the highest number it is certain that the account
        // runs more than its edition includes
        const isOverAll = over.length === EDITIONS.length;
        total.append(
            make('strong', 'limit-number', (isOverAll ? OFTEN_MARK : '') + number.format(perYear)),
            make('span', 'limit-what', t('estimated automation runs per year')),
        );
        limitBar.replaceChildren(
            total,
            ...EDITIONS.map(([name, runs]) => editionCard(name, runs, perYear)),
        );
    }

    /**
     * Fills the row of tick boxes with the business units that were read, all ticked.
     */
    function fillFilter() {
        const boxes = all.units.map((unit) => {
            const label = make('label', 'filter-unit');
            label.title = `MID ${unit.mid}`;
            const box = make('input');
            box.type = 'checkbox';
            box.checked = true;
            box.addEventListener('change', () => {
                hiddenUnits[box.checked ? 'delete' : 'add'](unit.mid);
                render();
            });
            label.append(box, ` ${unit.name}`);
            return { box, label, unit };
        });
        const tick = (isTicked) => {
            hiddenUnits = new Set(isTicked ? [] : all.units.map(({ mid }) => mid));
            for (const { box } of boxes) {
                box.checked = isTicked;
            }
            render();
        };
        filterBar.replaceChildren(
            make('strong', undefined, t('Business units:')),
            ...boxes.map(({ label }) => label),
            button('step', t('All'), t('Shows the runs of all business units'), () => tick(true)),
            button('step', t('None'), t('Shows no business unit, to tick only a few'), () =>
                tick(false),
            ),
        );
    }

    /**
     * Shows the start of the run over all business units in place of the calendar: what it does,
     * and which other tabs show Marketing Cloud. Nothing switches before "Start".
     */
    function startAll() {
        if (!shown) {
            return;
        }
        // a reading of runs that is on its way is dropped, and with it the days it asked for
        reading++;
        askedDays = new Set();
        problem = undefined;
        pending = { from: startOf(monthOf(today())[0]), user: reader };
        closeDetail();
        filterBar.hidden = true;
        systemTick.hidden = true;
        limitBar.hidden = true;
        below.replaceChildren();
        tellLink(true);
        engine.prepare(body, ALL_KIND, {
            say: (text = '') => {
                note.textContent = text;
            },
            onCancel: leaveStart,
        });
    }

    /**
     * Leaves the start of the run over all business units: back to what the calendar showed.
     */
    function leaveStart() {
        pending = undefined;
        note.textContent = '';
        if (isAll) {
            render();
        } else {
            read();
        }
    }

    /**
     * Switches between the business unit the session is in and all business units.
     *
     * @param {boolean} isForAll true for all business units
     */
    function setMode(isForAll) {
        problem = undefined;
        if (!isForAll) {
            read();
            return;
        }
        const kept = engine.loadResult(ALL_RESULT);
        if (kept?.calendar) {
            showAll(kept);
        } else {
            startAll();
        }
    }

    /**
     * Reads the automations and draws them.
     */
    async function read() {
        const mine = ++reading;
        isAll = false;
        all = undefined;
        data = undefined;
        forget();
        closeDetail();
        filterBar.hidden = true;
        systemTick.hidden = true;
        limitBar.hidden = true;
        body.replaceChildren();
        below.replaceChildren();
        note.textContent = t('Reading the automations of this business unit …');
        const [user, result] = await Promise.all([
            ask(USER),
            loader.load(ask, (done, of) => {
                if (mine === reading) {
                    note.textContent = t('Reading the scheduled automations: {done} of {of}', {
                        done,
                        of,
                    });
                }
            }),
        ]);
        if (mine !== reading) {
            return;
        }
        if (!result) {
            note.textContent = t(
                'The automations could not be read. Your session may have ended: reload the page and try again.',
            );
            return;
        }
        reader = { timeZone: user?.timeZone, locale: user?.locale };
        shown = shownOf(reader);
        data = result;
        anchor ??= today();
        note.textContent = '';
        render();
    }

    /**
     * Builds the calendar once.
     */
    function build() {
        dialog = make('dialog', 'panel');
        dialog.setAttribute('aria-label', t('Automation calendar'));
        dialog.addEventListener('close', () => {
            closeDetail();
            links?.hide(LINK);
        });
        // Escape closes the panel that lists the runs of one start time first, then the calendar
        dialog.addEventListener('cancel', (escape) => {
            if (!detail) {
                return;
            }

            escape.preventDefault();
            dismissDetail();
        });
        const head = make('header', 'head');
        const madeBy = make('span', 'made-by', MADE_BY);
        const icon = make('span', 'icon');
        icon.title = t(
            'SFMC UX Tools: added this calendar. It shows the planned runs of every automation of this business unit that has an active schedule. It reads only.',
        );
        madeBy.prepend(icon);
        const close = button('close', '×', t('Close'), () => dialog.close());
        close.setAttribute('aria-label', t('Close'));
        head.append(
            make('h2', undefined, t('Automation calendar')),
            madeBy,
            ...(links ? [links.button()] : []),
            close,
        );
        const bar = make('div', 'bar');
        range = make('strong', 'range');
        dateField = make('input', 'date');
        dateField.type = 'date';
        dateField.title = t('Go to a date');
        dateField.setAttribute('aria-label', t('Go to a date'));
        dateField.addEventListener('change', () => {
            const [year, month, day] = dateField.value.split('-').map(Number);
            if (!(data && year && month && day)) {
                return;
            }

            anchor = dayNumber({ year, month, day });
            render();
        });
        const views = make('span', 'views');
        viewButtons = new Map();
        for (const id of VIEWS) {
            const { title, hover } = viewWords(id);
            const item = button('view', title, hover, () => {
                view = id;
                render();
            });
            viewButtons.set(id, item);
            views.append(item);
        }
        bar.append(
            button('step', '‹', t('Earlier'), () => data && move(-1)),
            button('step', t('Today'), t('Goes to today'), () => {
                if (!data) {
                    return;
                }

                anchor = today();
                render();
            }),
            button('step', '›', t('Later'), () => data && move(1)),
            range,
            dateField,
            views,
            button(
                'step',
                t('Read again'),
                t('Reads the automations and their schedules again'),
                () => (isAll ? startAll() : read()),
            ),
        );
        if (engine) {
            const modes = make('span', 'views');
            modeButtons = new Map([
                [
                    'one',
                    button(
                        'view',
                        t('This business unit'),
                        t('Shows the automations of the business unit you are in'),
                        () => setMode(false),
                    ),
                ],
                [
                    'all',
                    button(
                        'view',
                        t('All business units'),
                        t(
                            'SFMC UX Tools: shows the automations of every business unit you have access to. To read them, this tab switches to each business unit, one after another, and back; nothing switches before you click Start.',
                        ),
                        () => setMode(true),
                    ),
                ],
            ]);
            modes.append(...modeButtons.values());
            bar.append(modes);
        }
        systemTick = make('label', 'filter-unit');
        systemTick.title = t(
            'SFMC UX Tools: shows or hides the automations that Marketing Cloud created for its own features, such as Einstein Engagement Scoring and Data 360. They never count in the estimate of the runs per year.',
        );
        systemTick.hidden = true;
        const box = make('input');
        box.type = 'checkbox';
        box.checked = isSystemShown;
        box.addEventListener('change', () => {
            isSystemShown = box.checked;
            render();
        });
        systemTick.append(box, ` ${t('System automations')}`);
        bar.querySelector(`.${NAME}-views`).after(systemTick);
        filterBar = make('div', 'filter');
        filterBar.hidden = true;
        limitBar = make('div', 'limit');
        limitBar.hidden = true;
        note = make('p', 'note');
        // read out by a screen reader when it changes: that it is reading, or why nothing shows
        note.setAttribute('role', 'status');
        body = make('div', 'body');
        below = make('div', 'below');
        dialog.append(head, bar, filterBar, limitBar, note, body, below);
        document.body.append(dialog);
    }

    /**
     * Opens the calendar; what was read stays until the page is left or it is read again.
     *
     * @param {string} [target] the view to show, as a link names it: day, week or month, or
     * all-day or all-week for all business units; the view it was at unless told otherwise
     */
    async function open(target) {
        // nothing is drawn before the language of the user is known
        await ready;
        if (!dialog) {
            build();
        }
        if (!dialog.open) {
            dialog.showModal();
        }
        const isForAll = engine !== undefined && target?.startsWith(ALL_VIEWS);
        if (target) {
            view = target.replace(ALL_VIEWS, '');
        }
        if (isForAll && engine.loadResult(ALL_RESULT)?.calendar) {
            setMode(true);
            return;
        }
        tellLink(false);
        if (isAll) {
            // Automation Studio opens the calendar of the business unit it shows
            read();
        } else if (data) {
            // today goes on: what happened since the calendar was last open is read again
            const read = readDays.get(today());
            if (read) {
                read.isStale = true;
            }
            render();
        } else {
            await read();
        }
        // a link to all business units that were not read yet shows the start of their run: it
        // needs the user's time zone, which was read along with this business unit
        if (isForAll && !isAll && data && dialog.open) {
            startAll();
        }
    }
    links?.register(LINK, open);

    // the run over all business units; a run that this tab holds goes on here
    engine?.register(ALL_KIND, {
        // in the language of the user once they are asked for: it is not known yet
        texts: {
            /**
             * What the run says while it reads.
             *
             * @returns {string} the words
             */
            get running() {
                return t('Reading the automations of all business units');
            },
            /**
             * What the icon of the run says under the mouse, after the name of the extension.
             *
             * @returns {string} the words
             */
            get about() {
                return t('reads the scheduled automations of all business units for the calendar.');
            },
            /**
             * What is said while another tab holds the run.
             *
             * @returns {string} the sentence
             */
            get otherTab() {
                return t('Another tab is reading the automations of all business units.');
            },
            /**
             * What is said when the tab cannot keep what was read.
             *
             * @returns {string} the sentence
             */
            get tooLarge() {
                return t(
                    'The automations of all business units are more than this browser tab can keep, so the calendar cannot show them.',
                );
            },
            /**
             * What the run reads, inside a sentence.
             *
             * @returns {string} the words
             */
            get what() {
                return t('the scheduled automations and their runs of this month');
            },
            /**
             * The heading of the start of the run.
             *
             * @returns {string} the words
             */
            get head() {
                return t('Read all business units');
            },
            /**
             * What was done to a business unit, inside a sentence.
             *
             * @returns {string} the word
             */
            get done() {
                return t('read');
            },
        },
        keys: { run: ALL_RUN, result: ALL_RESULT },
        read: readUnit,
        store: (run, mid, read) => {
            run.extra.calendar ??= pending;
            run.results[mid] = read;
        },
        // a calendar that was built knows the language of the user
        onFinished: (result) => (dialog ? showAll(result) : showAllOnceReady(result)),
        onStartFailed: (message) => {
            dialog.showModal();
            leaveStart();
            problem = t('All business units were not read: {message}', { message });
            renderBelow();
        },
    });

    // only Automation Studio of the same stack opens the calendar
    window.addEventListener('message', (event) => {
        if (event.origin === APP && event.data?.type === OPEN) {
            open();
        }
    });
})();
