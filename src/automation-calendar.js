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
 */
(() => {
    'use strict';

    const zones = globalThis.sfmcUxToolsAutomationZones;
    const rules = globalThis.sfmcUxToolsAutomationRule;
    const loader = globalThis.sfmcUxToolsAutomationLoad;
    const stack = /^mc\.([a-z\d]+)\.exacttarget\.com$/.exec(location.hostname)?.[1];
    if (!stack || window.top !== globalThis) {
        return;
    }
    const MADE_BY = 'SFMC UX Tools';
    const APP = `https://mc.${stack}.marketingcloudapps.com`;
    const APP_PATH = '/AutomationStudioFuel3';
    const API = '/cloud/fuelapi/legacy/v1/beta/';
    const USER = 'organization/user/@me';
    const OPEN = 'sfmc-ux-tools:automation-calendar:open';
    const SHOW = 'sfmc-ux-tools:automation-calendar:show';
    const NAME = 'sfmc-ux-tools-calendar';
    const TITLE = 'Automation calendar';
    const ACTIVE = 'active';
    const PAUSED = 'paused';
    const BROWSER_ZONE = "your browser's time zone";
    // marks an automation that runs more often than once an hour
    const OFTEN_MARK = '⚠ ';
    const OFTEN_NOTE =
        'Runs more often than once an hour. That can use up the automation runs of the account quickly.';
    // the status of a run that went through, as Marketing Cloud names it
    const COMPLETE = 'Complete';
    const OPEN_IT = 'Click to open the automation.';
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
    const HOUR_HEIGHT = 44;
    const LINE_HEIGHT = 18;
    // the time a block of one line covers at that scale
    const BLOCK = (LINE_HEIGHT / HOUR_HEIGHT) * (DAY / HOURS_OF_DAY);
    const VIEWS = new Map([
        ['day', 'Day'],
        ['week', 'Week'],
        ['month', 'Month'],
    ]);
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
        const element = button(part, content, title, () => openAutomation(automation.id));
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
        frame?.contentWindow.postMessage({ type: SHOW, id }, APP);
        dialog.close();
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
                schedule.scheduleStatus === ACTIVE && rules.runs(schedule, { zones, from, to });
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
                    automation.name,
                    ...(often ? [OFTEN_MARK + OFTEN_NOTE] : []),
                    line.text,
                    ...(automation.average
                        ? [
                              `Takes about ${lasted(automation.average)} (average of ${automation.runCount} ${automation.runCount === 1 ? 'run' : 'runs'}).`,
                          ]
                        : []),
                    OPEN_IT,
                ].join('\n'),
            });
        }
        return found;
    }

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
     * The moment up to which a day shows what happened; after it, it shows what is planned.
     *
     * @param {number} day the day
     * @returns {number} the point in time; the begin of a day that is still to come
     */
    function edgeOf(day) {
        const from = startOf(day);
        const to = startOf(day + 1);
        return Math.max(from, Math.min(to, readDays.get(day)?.at ?? Date.now()));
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
                ? `Ran ${clock(run.start)} – ${clock(run.end)} (${lasted(run.end - run.start)})`
                : `Started ${clock(run.start)}, no end yet`,
        ];
        const isFailed = Boolean(run.end && run.status !== COMPLETE);
        if (isFailed) {
            lines.push(`Status: ${run.status}`);
        }
        const isByHand = wasByHand(run);
        const isLate =
            !isByHand && Math.floor(run.planned / MINUTE) < Math.floor(run.start / MINUTE);
        if (isByHand) {
            lines.push('Started by hand, not by the schedule.');
        } else if (isLate) {
            lines.push(`Planned for ${clock(run.planned)}, started ${clock(run.start)}.`);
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
            const plan = byId.get(automation.id);
            const isRead = isKnown(automation, day);
            // a day of the month view shows the plan of an automation that runs often, also
            // before now; a day whose runs could not be read stays empty before now
            const isPlanOnly =
                readDays.has(day) && !isRead && !failedRuns.has(`${automation.id} ${day}`);
            const edge = isPlanOnly ? from : edgeOf(day);
            const head = [
                automation.name,
                ...(isOften(automation) ? [OFTEN_MARK + OFTEN_NOTE] : []),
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
                        end: run.end ?? edge,
                        status: isFailed ? run.status : undefined,
                        isFailed,
                        isByHand,
                        isLate,
                        hover: [...head, ...lines, OPEN_IT].join('\n'),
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
                            `Expected at ${clock(time)} by the schedule of today, but no run was found.`,
                            OPEN_IT,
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
        // side by side where they would cover each other: each in the first lane that is free
        const lanes = [];
        for (const block of blocks) {
            const free = lanes.findIndex((end) => end <= block.top);
            block.lane = free === -1 ? lanes.length : free;
            lanes[block.lane] = block.end;
        }
        return blocks;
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
            const text = `${clock(start)} ${label}`;
            if (kind === 'missing') {
                return { text: `${text} · no run found`, hover: block.hover };
            }
            return { text: block.status ? `${text} · ${block.status}` : text, hover: block.hover };
        }
        if (kind === 'plan') {
            return { text: `${label} · ${words} (${count}×)`, hover: block.hover };
        }
        const what = kind === 'missing' ? 'no run found' : 'runs';
        return {
            text: `${label} · ${count} ${what}`,
            hover: [
                automation.name,
                kind === 'missing'
                    ? `${count} runs expected from ${clock(start)} by the schedule of today, but none was found.`
                    : `${count} runs from ${clock(start)} to ${clock(block.until)}`,
                ...(failed ? [`${failed} did not complete.`] : []),
                ...(late ? [`${late} started in another minute than planned.`] : []),
                ...(hand ? [`${hand} started by hand, not by the schedule.`] : []),
                OPEN_IT,
            ].join('\n'),
        };
    }

    /**
     * Builds the day or week view: a column per day with an hour grid, the runs as blocks.
     *
     * @returns {HTMLElement} the view
     */
    function timeGrid() {
        const { first, after } = span();
        const plans = planned(startOf(first), startOf(after));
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
        for (let day = first; day < after; day++) {
            const title = button('day-title', dayText('day', day), 'Shows this day', () =>
                showDay(day),
            );
            title.classList.toggle(`${NAME}-is-today`, day === today());
            head.append(title);
            const from = startOf(day);
            const to = startOf(day + 1);
            const column = make('div', 'column');
            const blocks = blocksOf(onDay(plans, day), to);
            const lanes = Math.max(0, ...blocks.map(({ lane }) => lane)) + 1;
            const edge = edgeOf(day);
            if (edge > from && edge < to) {
                const now = make('span', 'now');
                now.title = 'Above this line: the runs as they happened. Below it: the plan.';
                now.style.top = `${place(edge)}%`;
                column.append(now);
            }
            for (const block of blocks) {
                const { automation, end, count } = block;
                const { text, hover } = blockText(block);
                const item = runButton('block', text, hover, automation);
                item.classList.toggle(`${NAME}-is-many`, count > 1);
                item.classList.toggle(`${NAME}-is-missing`, block.kind === 'missing');
                item.classList.toggle(`${NAME}-is-failed`, block.failed > 0);
                // by what the clocks show, so that a day with a clock change keeps its hour lines
                const top = place(block.top);
                item.style.top = `${top}%`;
                item.style.height = `${(end < to ? place(end) : WHOLE) - top}%`;
                item.style.left = `${(block.lane / lanes) * WHOLE}%`;
                item.style.width = `${WHOLE / lanes}%`;
                column.append(item);
                // a block of many runs covers much of the day: it does not say where to look
                if (count === 1) {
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
            const tail = isMissing ? 'no run found' : first.status;
            return { text: tail ? `${text} · ${tail}` : text, hover: first.hover, failed };
        }
        if (isMissing) {
            return {
                text: `${count}× ${label} · no run found`,
                hover: [
                    automation.name,
                    `${count} runs expected by the schedule of today, but none was found.`,
                    OPEN_IT,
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
                      automation.name,
                      `${real} ${real === 1 ? 'run' : 'runs'} happened${count > real ? `, ${count - real} more planned` : ''}.`,
                      ...(failed ? [`${failed} did not complete.`] : []),
                      OPEN_IT,
                  ].join('\n')
                : first.hover,
            failed,
        };
    }

    /**
     * Builds the month view: a cell per day, the runs as lines; several runs of one automation
     * on a day are one line that says how many.
     *
     * @returns {HTMLElement} the view
     */
    function monthGrid() {
        const { first, after } = span();
        const plans = planned(startOf(first), startOf(after));
        const [monthStart, nextMonth] = monthOf(anchor);
        const grid = make('div', 'month');
        for (let day = first; day < first + DAYS_OF_WEEK; day++) {
            grid.append(make('span', 'weekday', dayText('weekday', day)));
        }
        for (let day = first; day < after; day++) {
            const cell = make('div', 'cell');
            cell.classList.toggle(`${NAME}-is-other`, day < monthStart || day >= nextMonth);
            cell.classList.toggle(`${NAME}-is-today`, day === today());
            const { day: number } = dateOf(day);
            cell.append(button('day-number', String(number), 'Shows this day', () => showDay(day)));
            const lines = [];
            for (const { automation, label, runs } of onDay(plans, day)) {
                const missing = runs.filter(({ kind }) => kind === 'missing');
                const others = runs.filter(({ kind }) => kind !== 'missing');
                if (others.length) {
                    lines.push({ automation, label, runs: others });
                }
                if (missing.length) {
                    lines.push({ automation, label, runs: missing, isMissing: true });
                }
            }
            lines.sort(
                (a, b) =>
                    a.runs[0].time - b.runs[0].time ||
                    a.automation.name.localeCompare(b.automation.name),
            );
            for (const line of lines) {
                const { text, hover, failed } = chipText(line);
                const chip = runButton('chip', text, hover, line.automation);
                chip.classList.toggle(`${NAME}-is-missing`, Boolean(line.isMissing));
                chip.classList.toggle(`${NAME}-is-failed`, failed > 0);
                cell.append(chip);
            }
            grid.append(cell);
        }
        return grid;
    }

    /**
     * Says below the calendar which zone the times are in and which schedules are not drawn.
     */
    function renderBelow() {
        const paused = [];
        const unclear = [];
        const often = [];
        let active = 0;
        for (const { name, scheduleObject } of data.automations) {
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
        const lines = [
            `${active} of ${data.total} automations have an active schedule that is drawn. Times are in ${shown.zoneLabel}.`,
            often.length &&
                `${OFTEN_MARK}Run more often than once an hour (${often.length}): ${often.join(', ')}. They can use up the automation runs of the account quickly.`,
            paused.length && `Paused, nothing planned (${paused.length}): ${paused.join(', ')}`,
            unclear.length &&
                `Schedule or time zone not understood, not drawn (${unclear.length}): ${unclear.join(', ')}`,
            data.unread.length &&
                `Could not be read (${data.unread.length}): ${data.unread.join(', ')}`,
            'Before now, the calendar shows the runs as they happened, with their real length. After now, it shows the plan; a planned run is as long as the automation took on average so far.',
            view === 'month' &&
                often.length &&
                'The month view shows the plan for automations that run more often than once an hour, also before now. The day and the week view show their real runs.',
            unreadRuns.size &&
                `Runs could not be read (${unreadRuns.size}): ${[...unreadRuns].toSorted((a, b) => a.localeCompare(b)).join(', ')}`,
        ];
        below.replaceChildren(...lines.filter(Boolean).map((line) => make('p', 'line', line)));
    }

    /**
     * Draws the view the calendar is at.
     */
    function render() {
        if (!data) {
            return;
        }
        range.textContent = spanTitle();
        const { year, month, day } = dateOf(anchor);
        dateField.value = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        for (const [id, item] of viewButtons) {
            item.setAttribute('aria-pressed', String(id === view));
        }
        const grid = view === 'month' ? monthGrid() : timeGrid();
        body.replaceChildren(grid);
        const scroll = grid.querySelector(`.${NAME}-scroll`);
        if (scroll) {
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
                    note.textContent = `Reading the runs that happened: ${done} of ${of} automations`;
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
     * Reads the automations and draws them.
     */
    async function read() {
        const mine = ++reading;
        data = undefined;
        past = new Map();
        readDays = new Map();
        askedDays = new Set();
        unreadRuns = new Set();
        failedRuns = new Set();
        facts = new Map();
        body.replaceChildren();
        below.replaceChildren();
        note.textContent = 'Reading the automations of this business unit …';
        const [user, result] = await Promise.all([
            ask(USER),
            loader.load(ask, (done, of) => {
                if (mine === reading) {
                    note.textContent = `Reading the scheduled automations: ${done} of ${of}`;
                }
            }),
        ]);
        if (mine !== reading) {
            return;
        }
        if (!result) {
            note.textContent =
                'The automations could not be read. Your session may have ended: reload the page and try again.';
            return;
        }
        const zone = zones.zoneOf(user?.timeZone?.key);
        shown = zone
            ? { zone, zoneLabel: user.timeZone.name ?? user.timeZone.key }
            : {
                  zone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
                  zoneLabel: BROWSER_ZONE,
              };
        // dates and times are written in the way of the user's own setting in Marketing Cloud
        shown.locale = zones.localeOf(user?.locale);
        shown.is24Hour = zones.is24Hour(user?.locale);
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
        dialog.setAttribute('aria-label', TITLE);
        const head = make('header', 'head');
        const madeBy = make('span', 'made-by', MADE_BY);
        const icon = make('span', 'icon');
        icon.title = `${MADE_BY}: added this calendar. It shows the planned runs of every automation of this business unit that has an active schedule. It reads only.`;
        madeBy.prepend(icon);
        const close = button('close', '×', 'Close', () => dialog.close());
        close.setAttribute('aria-label', 'Close');
        head.append(make('h2', undefined, TITLE), madeBy, close);
        const bar = make('div', 'bar');
        range = make('strong', 'range');
        dateField = make('input', 'date');
        dateField.type = 'date';
        dateField.title = 'Go to a date';
        dateField.setAttribute('aria-label', 'Go to a date');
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
        for (const [id, title] of VIEWS) {
            const item = button('view', title, `Shows one ${id}`, () => {
                view = id;
                render();
            });
            viewButtons.set(id, item);
            views.append(item);
        }
        bar.append(
            button('step', '‹', 'Earlier', () => data && move(-1)),
            button('step', 'Today', 'Goes to today', () => {
                if (!data) {
                    return;
                }

                anchor = today();
                render();
            }),
            button('step', '›', 'Later', () => data && move(1)),
            range,
            dateField,
            views,
            button('step', 'Read again', 'Reads the automations and their schedules again', read),
        );
        note = make('p', 'note');
        // read out by a screen reader when it changes: that it is reading, or why nothing shows
        note.setAttribute('role', 'status');
        body = make('div', 'body');
        below = make('div', 'below');
        dialog.append(head, bar, note, body, below);
        document.body.append(dialog);
    }

    /**
     * Opens the calendar; what was read stays until the page is left or it is read again.
     */
    function open() {
        if (!dialog) {
            build();
        }
        if (!dialog.open) {
            dialog.showModal();
        }
        if (data) {
            // today goes on: what happened since the calendar was last open is read again
            const read = readDays.get(today());
            if (read) {
                read.isStale = true;
            }
            render();
        } else {
            read();
        }
    }

    // only Automation Studio of the same stack opens the calendar
    window.addEventListener('message', (event) => {
        if (event.origin === APP && event.data?.type === OPEN) {
            open();
        }
    });
})();
