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

    // the texts in the language of the user, from text.js, the first script of the manifest entry.
    // Without it the English texts are shown as they are written here
    const { t } = globalThis.sfmcUxToolsText ?? { t: (english) => english };
    // the units of a rule, as it names them
    const UNITS = new Set(['MINUTELY', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY']);
    // rules that run at one time of day
    const AT_A_TIME = new Set(['DAILY', 'WEEKLY', 'MONTHLY']);
    // the days of the week, as a rule names them, from Monday
    const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

    /**
     * The days of the week in a few letters, from Monday.
     *
     * @returns {string[]} their names
     */
    const dayNames = () => [t('Mon'), t('Tue'), t('Wed'), t('Thu'), t('Fri'), t('Sat'), t('Sun')];

    /**
     * Says how often a rule repeats, without its days.
     *
     * @param {string} freq the unit of the rule, as it names it
     * @param {number} interval after how many units it repeats
     * @returns {string} for example "Weekly" or "Every 2 weeks"
     */
    function everyOf(freq, interval) {
        // what a rule that repeats once per unit is called
        const one = {
            MINUTELY: t('Every minute'),
            HOURLY: t('Every hour'),
            DAILY: t('Daily'),
            WEEKLY: t('Weekly'),
            MONTHLY: t('Monthly'),
        };
        const several = {
            MINUTELY: t('Every {interval} minutes', { interval }),
            HOURLY: t('Every {interval} hours', { interval }),
            DAILY: t('Every {interval} days', { interval }),
            WEEKLY: t('Every {interval} weeks', { interval }),
            MONTHLY: t('Every {interval} months', { interval }),
        };
        return (interval === 1 ? one : several)[freq];
    }
    const LAST_DAY_OF_MONTH = 31;
    const WHOLE = /^[1-9]\d*$/;
    const UNTIL = /^\d{8}(?:T\d{6}Z?)?$/;
    const ACTIVE = 'active';
    const PAUSED = 'paused';
    const SEPARATOR = ' · ';
    const MINUTE = 60_000;
    const HOUR = 3_600_000;
    const DAY = 86_400_000;
    const DAYS_OF_WEEK = 7;
    const MONTHS_OF_YEAR = 12;
    // rules that repeat after an amount of time, whatever the clocks show; the others repeat at
    // the same time of day (seen live: a daily schedule keeps its wall-clock time)
    const ELAPSED = new Map([
        ['MINUTELY', MINUTE],
        ['HOURLY', HOUR],
    ]);
    const UNTIL_PARTS = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2}))?/;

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
        BYDAY: (text) => list(text, (day) => (DAYS.includes(day) ? day : undefined)),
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
            return t('Once');
        }
        const { freq, interval, byDay, byMonthDay } = rule;
        const every = everyOf(freq, interval);
        if (byDay) {
            // the days of the week as the reader's calendar has them
            const names = dayNames();
            const shown = byDay.map(
                (day) => names[(DAYS.indexOf(day) + shift + names.length) % names.length],
            );
            return t('{every} on {days}', { every, days: shown.join(', ') });
        }
        if (byMonthDay) {
            // a day of the month cannot be moved across the end of a month: it is named as it is
            const days = { every, count: byMonthDay.length, days: byMonthDay.join(', ') };
            return t(
                shift
                    ? "{every} on {count, plural, one {day} other {days}} {days} (in the schedule's time zone)"
                    : '{every} on {count, plural, one {day} other {days}} {days}',
                days,
            );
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
     * @param {{zones: object, zone: string, now: number, locale?: string}} context the time zones, the zone times are shown in, the current time, and the locale of the Marketing Cloud user
     * @returns {{time: string, shift: number}|undefined} for example "6:15 AM", and how many days later the calendar of the zone shown is than the schedule's at that time; nothing if the schedule's zone or start is not known
     */
    function timeOfDay(schedule, { zones, zone, now, locale }) {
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
            time: zones.timeOfDay(at, zone, locale),
            shift: Math.sign(date(here) - date(there)),
        };
    }

    /**
     * What the list shows for an automation's schedule.
     *
     * @param {{scheduleObject?: object, scheduledTime?: string}} automation the automation as Marketing Cloud's own page reads it
     * @param {{zones: object, zone: string, zoneLabel: string, now: number, locale?: string}} context the time zones, the zone times are shown in and what it is called, the current time, and the locale of the Marketing Cloud user
     * @returns {{text: string, hover: string}|undefined} the line and its mouse-over; nothing for an automation without a schedule
     */
    function describe(automation, context) {
        const schedule = automation?.scheduleObject;
        const status = schedule?.scheduleStatus;
        if (!schedule?.iCalRecur || (status !== ACTIVE && status !== PAUSED)) {
            return;
        }
        const { zones, zone, zoneLabel, now, locale } = context;
        const rule = parse(schedule.iCalRecur);
        const words = [];
        if (status === PAUSED) {
            words.push(t('Paused'));
        }
        if (rule) {
            const at = AT_A_TIME.has(rule.freq) && !isOnce(rule) && timeOfDay(schedule, context);
            words.push(
                at
                    ? t('{cadence} at {time}', { cadence: cadence(rule, at.shift), time: at.time })
                    : cadence(rule),
            );
        } else if (schedule.description) {
            // not understood: Marketing Cloud's own sentence, never a guess
            words.push(schedule.description);
        } else {
            words.push(t('Scheduled'));
        }
        const next = Date.parse(automation.scheduledTime);
        const own = zones.zoneOf(schedule.timeZone);
        const start = zones.read(schedule.startDate);
        if (status === ACTIVE && next > now) {
            words.push(t('next {when}', { when: zones.dateTime(next, zone, locale) }));
        } else if (own && start && rule && isOnce(rule)) {
            words.push(zones.dateTime(zones.instant(start, own), zone, locale));
        }
        const hover = [
            schedule.description,
            t('Rule: {rule}', { rule: schedule.iCalRecur }),
            schedule.timeZone &&
                t('Time zone of the schedule: {zone}', { zone: schedule.timeZone }),
            t('Times shown in: {zone}', { zone: zoneLabel }),
            t(
                'SFMC UX Tools: added this line. The next run is the one Marketing Cloud itself plans.',
            ),
        ];
        return { text: words.join(SEPARATOR), hover: hover.filter(Boolean).join('\n') };
    }

    /**
     * The last moment a rule runs at.
     *
     * @param {{until?: string}} rule the rule
     * @param {object} zones the time zones
     * @param {string} own the schedule's zone
     * @returns {number} the point in time; without an end, none is ever reached
     */
    function lastMoment(rule, zones, own) {
        const found = UNTIL_PARTS.exec(rule.until ?? '');
        if (!found) {
            return Infinity;
        }
        const [year, month, day, hour, minute, second] = found.slice(1);
        // an end without a time is the whole of that day
        const text =
            hour === undefined
                ? `${year}-${month}-${day}T23:59:59`
                : `${year}-${month}-${day}T${hour}:${minute}:${second}`;
        return zones.instant(zones.read(text), own);
    }

    /**
     * The days a rule that repeats by the calendar runs on, in order, as numbers of days since
     * 1970 in the schedule's own calendar, each with the number of the run it is.
     *
     * @param {{freq: string, interval: number, count?: number, byDay?: string[], byMonthDay?: number[]}} rule the rule
     * @param {{year: number, month: number, day: number}} start the schedule's start
     * @param {number} skip a day number before which no day is needed
     * @param {number} last a day number after which no day is needed
     * @yields {{day: number, run: number}} a day and the number of its run, from 0
     * @returns {Generator.<{day: number, run: number}>} the days
     */
    function* calendarDays(rule, start, skip, last) {
        const { freq, interval, byDay, byMonthDay } = rule;
        const startDay = date(start) / DAY;
        if (freq === 'DAILY') {
            for (let run = Math.max(0, Math.floor((skip - startDay) / interval)); ; run++) {
                yield { day: startDay + run * interval, run };
            }
        }
        if (freq === 'WEEKLY') {
            // weeks start on Monday; 1970-01-01 was a Thursday
            const weekday = (((startDay + 3) % DAYS_OF_WEEK) + DAYS_OF_WEEK) % DAYS_OF_WEEK;
            const days = byDay
                ? byDay.map((day) => DAYS.indexOf(day)).toSorted((a, b) => a - b)
                : [weekday];
            const monday = startDay - weekday;
            const before = days.filter((day) => day < weekday).length;
            const period = interval * DAYS_OF_WEEK;
            for (let week = Math.max(0, Math.floor((skip - monday) / period)); ; week++) {
                for (const [index, day] of days.entries()) {
                    const run = week * days.length + index - before;
                    if (run >= 0) {
                        yield { day: monday + week * period + day, run };
                    }
                }
            }
        }
        // monthly: a day a month does not have is left out, so the runs are counted one by one
        const days = byMonthDay ? byMonthDay.toSorted((a, b) => a - b) : [start.day];
        const startMonth = start.year * MONTHS_OF_YEAR + start.month - 1;
        let run = 0;
        for (let step = 0; ; step++) {
            const month = startMonth + step * interval;
            const year = Math.floor(month / MONTHS_OF_YEAR);
            const inYear = month % MONTHS_OF_YEAR;
            // a rule may name a day none of its months has: it ends with the span that is asked for
            if (Date.UTC(year, inYear, 1) / DAY > last) {
                return;
            }
            const length = new Date(Date.UTC(year, inYear + 1, 0)).getUTCDate();
            for (const day of days) {
                const number = Date.UTC(year, inYear, day) / DAY;
                if (day <= length && number >= startDay) {
                    yield { day: number, run: run++ };
                }
            }
        }
    }

    /**
     * The runs of a schedule inside a span of time, as its rule plans them. A schedule that is
     * paused has the same runs: the caller decides whether to show them.
     *
     * @param {object} schedule the automation's "scheduleObject"
     * @param {{zones: object, from: number, to: number}} span the time zones, and the span: from the first moment to before the second
     * @returns {number[]|undefined} the points in time, in order; nothing if the rule, the schedule's zone or its start is not understood
     */
    function runs(schedule, { zones, from, to }) {
        const rule = parse(schedule?.iCalRecur);
        const own = zones.zoneOf(schedule?.timeZone);
        const start = zones.read(schedule?.startDate);
        if (!rule || !own || !start) {
            return;
        }
        const first = zones.instant(start, own);
        const end = Math.min(to, lastMoment(rule, zones, own) + 1);
        const begin = Math.max(from, first);
        const count = rule.count ?? Infinity;
        const found = [];
        const step = ELAPSED.get(rule.freq) * rule.interval;
        if (step) {
            for (let run = Math.max(0, Math.ceil((begin - first) / step)); run < count; run++) {
                const time = first + run * step;
                if (time >= end) {
                    break;
                }
                found.push(time);
            }
            return found;
        }
        // a day earlier than the span begins, whatever the zone: no run in the span is skipped
        const skip = Math.floor(begin / DAY) - 1;
        // and a day later than it ends
        const days = calendarDays(rule, start, skip, Math.floor(end / DAY) + 1);
        for (const { day, run } of days) {
            const at = new Date(day * DAY);
            const time = zones.instant(
                {
                    ...start,
                    year: at.getUTCFullYear(),
                    month: at.getUTCMonth() + 1,
                    day: at.getUTCDate(),
                },
                own,
            );
            if (run >= count || time >= end) {
                break;
            }
            if (time >= begin) {
                found.push(time);
            }
        }
        return found;
    }

    /**
     * Whether a rule runs more often than once an hour.
     *
     * @param {{freq: string, interval: number}} [rule] the rule
     * @returns {boolean} whether it does
     */
    const isSubHourly = (rule) => ELAPSED.get(rule?.freq) * rule?.interval < HOUR;

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsAutomationRule = { parse, cadence, describe, runs, isSubHourly };
})();
