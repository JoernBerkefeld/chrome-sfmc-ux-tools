/*
 * SFMC UX Tools — the rules behind an automation's schedule: reading the recurrence rule Marketing
 * Cloud keeps for it, and saying it in a few words. automation-schedule.js shows the result in
 * Automation Studio's list.
 *
 * Nothing here touches a page. Marketing Cloud writes six parts of the iCalendar recurrence rule
 * (FREQ, INTERVAL, COUNT, UNTIL, BYDAY, BYMONTHDAY). A rule with any other part, or with a value
 * that is not understood, is not guessed: reading it gives nothing, and the caller shows Marketing
 * Cloud's own sentence instead.
 *
 * Seen live (2026-12-13, four test automations with active schedules):
 * - the automation's "scheduledTime" is the next run, in UTC, as Marketing Cloud itself plans it;
 * - the schedule's start date is a wall-clock time in the schedule's own time zone;
 * - the schedule's "description" is Marketing Cloud's own sentence, in the user's time zone.
 */
(() => {
    'use strict';

    const MADE_BY = 'SFMC UX Tools';
    // the units of a rule, as it names them, in one and in several
    const UNITS = new Map([
        ['MINUTELY', ['minute', 'minutes']],
        ['HOURLY', ['hour', 'hours']],
        ['DAILY', ['day', 'days']],
        ['WEEKLY', ['week', 'weeks']],
        ['MONTHLY', ['month', 'months']],
    ]);
    // what a rule that repeats once per unit is called
    const EVERY_ONE = new Map([
        ['MINUTELY', 'Every minute'],
        ['HOURLY', 'Every hour'],
        ['DAILY', 'Daily'],
        ['WEEKLY', 'Weekly'],
        ['MONTHLY', 'Monthly'],
    ]);
    // rules that run at one time of day
    const AT_A_TIME = new Set(['DAILY', 'WEEKLY', 'MONTHLY']);
    const DAYS = new Map([
        ['MO', 'Mon'],
        ['TU', 'Tue'],
        ['WE', 'Wed'],
        ['TH', 'Thu'],
        ['FR', 'Fri'],
        ['SA', 'Sat'],
        ['SU', 'Sun'],
    ]);
    const LAST_DAY_OF_MONTH = 31;
    const WHOLE = /^[1-9]\d*$/;
    const UNTIL = /^\d{8}(?:T\d{6}Z?)?$/;
    const ACTIVE = 'active';
    const PAUSED = 'paused';
    const SEPARATOR = ' · ';
    const ELSEWHERE = " (in the schedule's time zone)";

    /**
     * Reads a list of a rule.
     *
     * @param {string} text the values, separated by commas
     * @param {(value: string) => unknown} one reads one value; nothing if it is not understood
     * @returns {Array|undefined} the values, if all were understood
     */
    function list(text, one) {
        const values = text.split(',').map((value) => one(value));
        return values.includes(undefined) ? undefined : values;
    }

    // how each part of a rule is read; a part that is not here is not understood
    const PARTS = {
        FREQ: (text) => (UNITS.has(text) ? text : undefined),
        INTERVAL: (text) => (WHOLE.test(text) ? Number(text) : undefined),
        COUNT: (text) => (WHOLE.test(text) ? Number(text) : undefined),
        UNTIL: (text) => (UNTIL.test(text) ? text : undefined),
        BYDAY: (text) => list(text, (day) => (DAYS.has(day) ? day : undefined)),
        BYMONTHDAY: (text) =>
            list(text, (day) =>
                WHOLE.test(day) && Number(day) <= LAST_DAY_OF_MONTH ? Number(day) : undefined,
            ),
    };
    // the name each part has in what parse() returns
    const NAMES = {
        FREQ: 'freq',
        INTERVAL: 'interval',
        COUNT: 'count',
        UNTIL: 'until',
        BYDAY: 'byDay',
        BYMONTHDAY: 'byMonthDay',
    };

    /**
     * Reads a recurrence rule.
     *
     * @param {string} [text] the rule, for example FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH
     * @returns {{freq: string, interval: number, count?: number, until?: string, byDay?: string[], byMonthDay?: number[]}|undefined} the rule, if every part of it is understood
     */
    function parse(text = '') {
        const rule = { interval: 1 };
        const seen = new Set();
        for (const part of text.split(';')) {
            if (!part) {
                continue;
            }
            const at = part.indexOf('=');
            const key = part.slice(0, Math.max(at, 0));
            const value = Object.hasOwn(PARTS, key) ? PARTS[key](part.slice(at + 1)) : undefined;
            if (value === undefined || seen.has(key)) {
                return;
            }
            seen.add(key);
            rule[NAMES[key]] = value;
        }
        // days of the week belong to a weekly rule, days of the month to a monthly one
        const isUnderstood =
            rule.freq &&
            (!rule.byDay || rule.freq === 'WEEKLY') &&
            (!rule.byMonthDay || rule.freq === 'MONTHLY');
        return isUnderstood ? rule : undefined;
    }

    /**
     * Tells whether a rule runs only once.
     *
     * @param {{count?: number}} rule the rule
     * @returns {boolean} true if it does
     */
    const isOnce = (rule) => rule.count === 1;

    /**
     * Says how often a rule runs.
     *
     * @param {{freq: string, interval: number, count?: number, byDay?: string[], byMonthDay?: number[]}} rule the rule
     * @param {number} [shift] how many days later (or, below zero, earlier) the reader's calendar is than the schedule's when it runs
     * @returns {string} for example "Every 2 weeks on Mon, Thu"
     */
    function cadence(rule, shift = 0) {
        if (isOnce(rule)) {
            return 'Once';
        }
        const { freq, interval, byDay, byMonthDay } = rule;
        const every =
            interval === 1 ? EVERY_ONE.get(freq) : `Every ${interval} ${UNITS.get(freq)[1]}`;
        if (byDay) {
            // the days of the week as the reader's calendar has them
            const names = DAYS.values().toArray();
            const order = DAYS.keys().toArray();
            const shown = byDay.map(
                (day) => names[(order.indexOf(day) + shift + names.length) % names.length],
            );
            return `${every} on ${shown.join(', ')}`;
        }
        if (byMonthDay) {
            // a day of the month cannot be moved across the end of a month: it is named as it is
            const days = `${byMonthDay.length === 1 ? 'day' : 'days'} ${byMonthDay.join(', ')}`;
            return `${every} on ${days}${shift ? ELSEWHERE : ''}`;
        }
        return every;
    }

    /**
     * The day a clock shows, as a number to compare.
     *
     * @param {{year: number, month: number, day: number}} clock a date; month from 1
     * @returns {number} milliseconds
     */
    const date = (clock) => Date.UTC(clock.year, clock.month - 1, clock.day);

    /**
     * The time of day of a rule that runs at one: the schedule's start time on the given day, in
     * the zone the times are shown in.
     *
     * @param {object} schedule the automation's "scheduleObject"
     * @param {{zones: object, zone: string, now: number}} context the time zones, the zone times are shown in, and the current time
     * @returns {{time: string, shift: number}|undefined} for example "6:15 AM", and how many days later the calendar of the zone shown is than the schedule's at that time; nothing if the schedule's zone or start is not known
     */
    function timeOfDay(schedule, { zones, zone, now }) {
        const own = zones.zoneOf(schedule.timeZone);
        const start = zones.read(schedule.startDate);
        if (!own || !start) {
            return;
        }
        const { year, month, day } = zones.wall(now, own);
        const at = zones.instant({ ...start, year, month, day }, own);
        const there = zones.wall(at, own);
        const here = zones.wall(at, zone);
        return {
            time: zones.timeOfDay(at, zone),
            shift: Math.sign(date(here) - date(there)),
        };
    }

    /**
     * What the list shows for an automation's schedule.
     *
     * @param {{scheduleObject?: object, scheduledTime?: string}} automation the automation as Marketing Cloud's own page reads it
     * @param {{zones: object, zone: string, zoneLabel: string, now: number}} context the time zones, the zone times are shown in and what it is called, and the current time
     * @returns {{text: string, hover: string}|undefined} the line and its mouse-over; nothing for an automation without a schedule
     */
    function describe(automation, context) {
        const schedule = automation?.scheduleObject;
        const status = schedule?.scheduleStatus;
        if (!schedule?.iCalRecur || (status !== ACTIVE && status !== PAUSED)) {
            return;
        }
        const { zones, zone, zoneLabel, now } = context;
        const rule = parse(schedule.iCalRecur);
        const words = [];
        if (status === PAUSED) {
            words.push('Paused');
        }
        if (rule) {
            const at = AT_A_TIME.has(rule.freq) && !isOnce(rule) && timeOfDay(schedule, context);
            words.push(at ? `${cadence(rule, at.shift)} at ${at.time}` : cadence(rule));
        } else if (schedule.description) {
            // not understood: Marketing Cloud's own sentence, never a guess
            words.push(schedule.description);
        } else {
            words.push('Scheduled');
        }
        const next = Date.parse(automation.scheduledTime);
        const own = zones.zoneOf(schedule.timeZone);
        const start = zones.read(schedule.startDate);
        if (status === ACTIVE && next > now) {
            words.push(`next ${zones.dateTime(next, zone)}`);
        } else if (own && start && rule && isOnce(rule)) {
            words.push(zones.dateTime(zones.instant(start, own), zone));
        }
        const hover = [
            schedule.description,
            `Rule: ${schedule.iCalRecur}`,
            schedule.timeZone && `Time zone of the schedule: ${schedule.timeZone}`,
            `Times shown in: ${zoneLabel}`,
            `${MADE_BY}: added this line. The next run is the one Marketing Cloud itself plans.`,
        ];
        return { text: words.join(SEPARATOR), hover: hover.filter(Boolean).join('\n') };
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsAutomationRule = { parse, cadence, describe };
})();
