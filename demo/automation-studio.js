/*
 * SFMC UX Tools — demo pages of Automation Studio (automation-studio-list.html, its list of
 * automations) and of the Marketing Cloud page around it (automation-studio.html, where the
 * calendar opens). Both load this file first: it holds the one made-up dataset of both, sets the
 * clock of the page to a fixed moment, and answers the requests the built scripts make to
 * Marketing Cloud's API, in the shape of the real answers. No request leaves the page; every
 * name, id and MID below is invented for the pictures of the README.
 *
 * The runs that happened are made from each schedule with the extension's own rule
 * (automation-schedule-rule.js, loaded by the page), with a few on purpose: one that failed, one
 * that started late, one started by hand and one that is missing. The next run of an automation
 * is made the same way; in Marketing Cloud it is Marketing Cloud's own.
 */
(() => {
    'use strict';

    // a Wednesday morning, the same on every run
    const NOW = Date.parse('2026-12-16T09:40:00Z');
    const RealDate = Date;
    const shift = NOW - RealDate.now();
    /**
     * A clock that runs from NOW on; dates that are given are taken as they are.
     */
    class DemoDate extends RealDate {
        /**
         * @returns {number} the current time of the demo
         */
        static now() {
            return super.now() + shift;
        }

        /**
         * @param {...unknown} parts what a date is made of; nothing for the current time
         */
        constructor(...parts) {
            super(...(parts.length > 0 ? parts : [RealDate.now() + shift]));
        }
    }
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the scripts of the extension read the clock of the page
    globalThis.Date = DemoDate;

    const SECOND = 1000;
    const HOUR = 3_600_000;
    const DAY = 86_400_000;
    const YEAR = 400 * DAY;
    // where both pages pass calls on to the API: the Marketing Cloud page under /cloud/, Automation
    // Studio under its own path; what follows is the same
    const API = '/fuelapi/legacy/v1/beta/';
    // where the Marketing Cloud page (under /cloud/) and Automation Studio (under its own path) pass
    // calls on to the accounts of the business units
    const ACCOUNTS = '/fuelapi/platform-internal/v1/accounts';
    const MID = 100_000_001;
    const USER = {
        id: 11,
        name: 'Alex Example',
        memberId: MID,
        // London has no summer time in December: the times are those of UTC
        timeZone: { key: 'GMT Standard Time', name: '(GMT) London' },
        locale: 'en-US',
    };

    /**
     * A number from 0 to 1 that is always the same for the same text.
     *
     * @param {string} text the text
     * @returns {number} the number
     */
    function steady(text) {
        let hash = 7;
        for (const character of text) {
            hash = (hash * 31 + character.codePointAt(0)) % 10_007;
        }
        return hash / 10_007;
    }

    /**
     * An id in the shape of Marketing Cloud's, always the same for the same name.
     *
     * @param {string} name the name of the automation
     * @returns {string} the id
     */
    function guid(name) {
        const hex = Array.from({ length: 32 }, (_, index) =>
            Math.floor(steady(`${index}${name}${index}`) * 16).toString(16),
        ).join('');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }

    /**
     * An automation of the demo business unit.
     *
     * @param {number} number its number, for its id
     * @param {object} fields name, description, schedule (rule, start, zone, status, words),
     * average seconds, number of runs so far, and what happened to single runs, by the minute
     * they were planned for in UTC
     * @returns {object} the automation
     */
    // `?select` on the address of the list: with the checkboxes, symbols and buttons of
    // automation-list.js, see automation-studio-list.html
    const isSelectable = new URLSearchParams(location.search).has('select');

    const automation = (number, fields) => ({
        id: guid(`${fields.unit ?? ''}${fields.name}`),
        key: `${fields.name}_Key`,
        ...fields,
    });

    // the dataset: the automations of the business unit, in the order of Automation Studio's list
    const AUTOMATIONS = [
        automation(1, {
            name: 'Daily_Import_Demo',
            description: 'Loads the made-up orders file into a data extension',
            schedule: {
                rule: 'FREQ=DAILY;INTERVAL=1',
                start: '2026-10-01T02:00:00',
                zone: 'Eastern Standard Time',
                words: 'Runs every day at 2:00 AM Eastern time',
            },
            average: 1500,
            count: 76,
            runs: { '2026-12-16T07:00': { status: 'Error', took: 380 } },
        }),
        automation(2, {
            name: 'Hourly_Sync_Demo',
            description: 'Copies new demo contacts to the sync data extension',
            schedule: {
                rule: 'FREQ=HOURLY;INTERVAL=1',
                start: '2026-10-01T03:30:00',
                zone: 'Central Standard Time (no DST)',
                words: 'Runs every hour at half past',
            },
            average: 240,
            count: 1824,
            runs: {
                '2026-12-08T14:30': { status: 'Error', took: 95 },
                '2026-12-15T08:30': { late: 160 },
                '2026-12-16T08:30': { isMissing: true },
            },
        }),
        automation(3, {
            name: 'Paused_Report_Demo',
            description: 'Sends the weekly demo report',
            schedule: {
                rule: 'FREQ=WEEKLY;INTERVAL=1;BYDAY=MO',
                start: '2026-10-05T08:00:00',
                zone: 'GMT Standard Time',
                status: 'paused',
                words: 'Runs every Monday at 8:00 AM London time',
            },
        }),
        automation(4, {
            name: 'Year_End_Send_Demo',
            description: 'Sends the made-up year-end greeting',
            schedule: {
                rule: 'FREQ=DAILY;INTERVAL=1;COUNT=1',
                start: '2026-12-31T10:00:00',
                zone: 'GMT Standard Time',
                words: 'Runs once on December 31 at 10:00 AM London time',
            },
            count: 0,
        }),
        automation(5, {
            name: 'Five_Minute_Feed_Demo',
            description: 'Picks up the demo feed every few minutes',
            schedule: {
                rule: 'FREQ=MINUTELY;INTERVAL=5',
                start: '2026-10-01T00:02:00',
                zone: 'GMT Standard Time',
                words: 'Runs every 5 minutes',
            },
            average: 45,
            count: 21_000,
        }),
        automation(6, {
            name: 'Manual_Upload_Demo',
            description: 'Imports a demo file when it is dropped on the SFTP',
            isTriggered: true,
        }),
        automation(7, {
            name: 'Crm_Pull_Demo',
            description: 'Pulls the made-up CRM leads on working days',
            schedule: {
                rule: 'FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,TU,WE,TH,FR',
                start: '2026-10-01T10:00:00',
                zone: 'GMT Standard Time',
                words: 'Runs Monday to Friday at 10:00 AM London time',
            },
            average: 1200,
            count: 54,
            // started by hand: such a run names the next planned run
            byHand: [{ start: '2026-12-15T07:45:00Z', planned: '2026-12-15T10:00:00Z' }],
        }),
        automation(8, {
            name: 'Weekly_Newsletter_Demo',
            description: 'Builds the audience of the demo newsletter',
            schedule: {
                rule: 'FREQ=WEEKLY;INTERVAL=1;BYDAY=TU,TH',
                start: '2026-10-06T08:00:00',
                zone: 'GMT Standard Time',
                words: 'Runs every Tuesday and Thursday at 8:00 AM London time',
            },
            average: 900,
            count: 21,
        }),
        automation(9, {
            name: 'Every_4_Hours_Demo',
            description: 'Refreshes the demo stock levels',
            schedule: {
                rule: 'FREQ=HOURLY;INTERVAL=4',
                start: '2026-10-01T01:15:00',
                zone: 'GMT Standard Time',
                words: 'Runs every 4 hours from 1:15 AM London time',
            },
            average: 600,
            count: 456,
        }),
        automation(10, {
            name: 'Nightly_Scoring_Demo',
            description: 'Scores the demo subscribers overnight',
            schedule: {
                rule: 'FREQ=DAILY;INTERVAL=1',
                start: '2026-10-01T22:00:00',
                zone: 'GMT Standard Time',
                words: 'Runs every day at 10:00 PM London time',
            },
            average: 1080,
            count: 76,
        }),
        automation(11, {
            name: 'Monthly_Cleanup_Demo',
            description: 'Deletes old rows of the demo data extensions',
            schedule: {
                rule: 'FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=1',
                start: '2026-10-01T03:00:00',
                zone: 'GMT Standard Time',
                words: 'Runs on day 1 of every month at 3:00 AM London time',
            },
            average: 2100,
            count: 3,
        }),
    ];

    // with `?select` the list has three more, for what the buttons above it leave alone: one that
    // runs now, one whose schedule ran its only time, and one Marketing Cloud made for itself
    const EXTRAS = [
        automation(12, {
            name: 'Big_Segment_Demo',
            description: 'Builds the made-up segment of the January campaign',
            schedule: {
                rule: 'FREQ=DAILY;INTERVAL=1',
                start: '2026-10-01T09:30:00',
                zone: 'GMT Standard Time',
                words: 'Runs every day at 9:30 AM London time',
            },
            average: 1800,
            count: 76,
            isRunning: true,
        }),
        automation(13, {
            name: 'Autumn_Sale_Send_Demo',
            description: 'Sent the made-up autumn sale email once',
            schedule: {
                rule: 'FREQ=DAILY;INTERVAL=1;COUNT=1',
                start: '2026-11-27T09:00:00',
                zone: 'GMT Standard Time',
                status: 'none',
                words: 'Ran once on November 27 at 9:00 AM London time',
            },
            average: 300,
            count: 1,
        }),
        automation(14, {
            name: 'Einstein_Scoring_Demo',
            description: 'Made by Marketing Cloud for Einstein Engagement Scoring',
            isSystem: true,
            schedule: {
                rule: 'FREQ=HOURLY;INTERVAL=1',
                start: '2026-10-01T00:10:00',
                zone: 'GMT Standard Time',
                words: 'Runs every hour at 10 past',
            },
            average: 120,
            count: 1824,
        }),
    ];
    // the automations of the business unit the list shows; with `?select` a copy, from which the
    // demo deletes
    const LISTED = isSelectable ? [...AUTOMATIONS, ...EXTRAS] : AUTOMATIONS;

    /**
     * The schedule of an automation as Marketing Cloud keeps it.
     *
     * @param {object} schedule the schedule of the dataset
     * @param {string} schedule.rule the recurrence rule
     * @param {string} schedule.start the start, a wall-clock time in the schedule's zone
     * @param {string} schedule.zone the zone, as Marketing Cloud names it
     * @param {string} [schedule.status] active or paused
     * @param {string} schedule.words Marketing Cloud's own sentence about it
     * @returns {object} its "scheduleObject"
     */
    const scheduleObject = ({ rule, start, zone, status = 'active', words }) => ({
        id: `${start}-${rule.length}`,
        scheduleStatus: status,
        iCalRecur: rule,
        startDate: start,
        timeZone: zone,
        description: words,
    });

    /**
     * The runs a schedule plans between two moments, by the rule of the extension.
     *
     * @param {object} schedule the schedule of the dataset
     * @param {number} from the first moment
     * @param {number} to the moment after the last
     * @returns {number[]} the points in time
     */
    const plannedRuns = (schedule, from, to) =>
        globalThis.sfmcUxToolsAutomationRule.runs(scheduleObject(schedule), {
            zones: globalThis.sfmcUxToolsAutomationZones,
            from,
            to,
        }) ?? [];

    /**
     * The runs of an automation that started between two moments, newest first, as Marketing
     * Cloud's API hands them out.
     *
     * @param {object} one the automation
     * @param {number} from the first moment
     * @param {number} to the moment after the last
     * @returns {object[]} the runs
     */
    function runsOf(one, from, to) {
        const { schedule, average = 60, runs: special = {}, byHand = [] } = one;
        if (!schedule || schedule.status === 'paused') {
            return [];
        }
        const until = Math.min(to, Date.now());
        const found = [];
        const plans = plannedRuns(schedule, from - HOUR, until);
        // a run starts a few seconds after the moment it is planned for
        for (const planned of plans) {
            const minute = new RealDate(planned).toISOString().slice(0, 16);
            const what = special[minute] ?? {};
            if (what.isMissing) {
                continue;
            }
            const start =
                planned + (what.late ?? 3 + Math.round(steady(one.id + minute) * 20)) * SECOND;
            const took = (what.took ?? average * (0.8 + steady(minute + one.id) * 0.4)) * SECOND;
            found.push({ id: `${one.id}-${minute}`, start, planned, took, status: what.status });
        }
        for (const run of byHand) {
            const start = Date.parse(run.start);
            const minute = run.start.slice(0, 16);
            found.push({
                id: `${one.id}-hand-${minute}`,
                start,
                planned: Date.parse(run.planned),
                took: average * 0.9 * SECOND,
                once: true,
            });
        }
        return found
            .filter(({ start }) => start >= from && start < until)
            .toSorted((a, b) => b.start - a.start)
            .map(({ id, start, planned, took, status = 'Complete', once = false }) => {
                const end = start + Math.round(took);
                const isOver = end <= Date.now();
                return {
                    id,
                    definitionId: one.id,
                    name: one.name,
                    startTime: new RealDate(start).toISOString(),
                    ...(isOver && { completedTime: new RealDate(end).toISOString() }),
                    scheduledTime: new RealDate(planned).toISOString(),
                    status: isOver ? status : 'Running',
                    isRunOnce: once,
                };
            });
    }

    /**
     * The next run of an automation, as Marketing Cloud plans it.
     *
     * @param {object} one the automation
     * @returns {string} the moment, in UTC; nothing for a paused schedule
     */
    function nextRun(one) {
        const [next] =
            one.schedule.status === 'paused'
                ? []
                : plannedRuns(one.schedule, Date.now(), Date.now() + YEAR);
        return next ? new RealDate(next).toISOString() : '';
    }

    /**
     * The status of an automation, as Marketing Cloud names it.
     *
     * @param {object} one the automation
     * @returns {string} Running, Scheduled, PausedSchedule or Ready
     */
    function statusOf(one) {
        if (one.isRunning) {
            return 'Running';
        }
        const state = one.schedule?.status ?? 'active';
        if (state === 'none' || !one.schedule) {
            return 'Ready';
        }
        return state === 'paused' ? 'PausedSchedule' : 'Scheduled';
    }

    /**
     * An automation as its own page reads it.
     *
     * @param {object} one the automation
     * @returns {object} the answer
     */
    const definition = (one) => ({
        id: one.id,
        key: one.key,
        name: one.name,
        description: one.description,
        status: statusOf(one),
        automationType: one.schedule ? 'scheduled' : 'triggered',
        ...(one.schedule && {
            scheduledTime: nextRun(one),
            scheduleObject: scheduleObject(one.schedule),
        }),
    });

    /**
     * An automation as the list has it.
     *
     * @param {object} one the automation
     * @returns {object} the entry
     */
    const entry = (one) => ({
        id: one.id,
        key: one.key,
        name: one.name,
        description: one.description,
        automationType: one.schedule ? 'scheduled' : 'triggered',
        // 425 is the only kind of activity of the automations Marketing Cloud makes for itself
        processes: [{ workerCounts: [{ objectTypeId: one.isSystem ? 425 : 300 }] }],
    });

    /**
     * The automation of an id.
     *
     * @param {string} id the id, as a path has it
     * @param {object[]} automations the automations of the business unit
     * @returns {object|undefined} the automation; nothing for an id the demo does not have
     */
    const byId = (id, automations) => automations.find((one) => one.id === id.replace(/\/$/, ''));

    /**
     * What Marketing Cloud's API answers to a path of the demo.
     *
     * @param {string} asked what follows the address of the API, with its query
     * @param {object[]} [automations] the automations of the business unit the session is in
     * @returns {object|undefined} the answer; nothing for a path the demo does not know
     */
    function answer(asked, automations = AUTOMATIONS) {
        const address = new URL(asked, 'https://demo.invalid/');
        const path = decodeURIComponent(address.pathname.slice(1));
        if (path === 'organization/user/@me') {
            return USER;
        }
        if (path.startsWith('bulk/automations/automation/definition/')) {
            const one = byId(
                path.slice('bulk/automations/automation/definition/'.length),
                automations,
            );
            return one && definition(one);
        }
        if (path.startsWith('automations/automation/definition/health/')) {
            const one = byId(
                path.slice('automations/automation/definition/health/'.length),
                automations,
            );
            return one && { count: one.count ?? 0, averageTime: one.count ? one.average : 0 };
        }
        if (path === 'automations/automation/definition/') {
            // $skip counts pages here
            const top = Number(address.searchParams.get('$top'));
            const page = Number(address.searchParams.get('$skip'));
            return {
                entry: automations.slice(page * top, (page + 1) * top).map((one) => entry(one)),
                totalResults: automations.length,
            };
        }
        const one =
            path === 'automations/automation/instance/' &&
            byId(address.searchParams.get('definition_id') ?? '', automations);
        if (!one) {
            return;
        }
        // $skip counts runs here
        const all = runsOf(
            one,
            Date.parse(address.searchParams.get('begin_date')),
            Date.parse(address.searchParams.get('end_date')),
        );
        const skip = Number(address.searchParams.get('$skip'));
        return {
            entry: all.slice(skip, skip + Number(address.searchParams.get('$top'))),
            totalResults: all.length,
        };
    }

    // the business units of the made-up account, the parent first, for "All business units"
    const UNITS = [
        { mid: '100000001', name: 'Demo Parent' },
        { mid: '100000002', name: 'Demo Germany' },
        { mid: '100000003', name: 'Demo France' },
        { mid: '100000004', name: 'Demo Spain' },
        { mid: '100000005', name: 'Demo Italy' },
        { mid: '100000006', name: 'Demo Nordics' },
    ];
    const [PARENT] = UNITS;
    // the schedules the business units share, and in which of them each runs, by the end of
    // their MIDs: on working days 15 automations start at 6:00 AM, at the weekend 10
    const SHARED = [
        {
            in: [1, 2, 3, 4, 5, 6],
            name: 'Daily_Import_Demo',
            rule: 'FREQ=DAILY;INTERVAL=1',
            start: '2026-10-01T06:00:00',
            average: 900,
        },
        {
            in: [1, 2, 3, 4],
            name: 'Daily_Audience_Demo',
            rule: 'FREQ=DAILY;INTERVAL=1',
            start: '2026-10-01T06:00:00',
            average: 600,
        },
        {
            in: [1, 2, 3, 5, 6],
            name: 'Crm_Pull_Demo',
            rule: 'FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,TU,WE,TH,FR',
            start: '2026-10-01T06:00:00',
            average: 1200,
        },
        {
            in: [2, 3, 4],
            name: 'Hourly_Sync_Demo',
            rule: 'FREQ=HOURLY;INTERVAL=1',
            start: '2026-10-01T00:30:00',
            average: 240,
        },
        {
            in: [1, 5],
            name: 'Every_4_Hours_Demo',
            rule: 'FREQ=HOURLY;INTERVAL=4',
            start: '2026-10-01T01:15:00',
            average: 600,
        },
        {
            in: [1, 2, 3, 4, 6],
            name: 'Weekly_Newsletter_Demo',
            rule: 'FREQ=WEEKLY;INTERVAL=1;BYDAY=TU,TH',
            start: '2026-10-06T08:00:00',
            average: 900,
        },
        {
            in: [2, 3, 5, 6],
            name: 'Morning_Report_Demo',
            rule: 'FREQ=DAILY;INTERVAL=1',
            start: '2026-10-01T09:00:00',
            average: 300,
        },
        {
            in: [1, 2, 4, 5],
            name: 'Nightly_Scoring_Demo',
            rule: 'FREQ=DAILY;INTERVAL=1',
            start: '2026-10-01T22:00:00',
            average: 1080,
        },
        {
            in: [1, 2, 3, 4, 5, 6],
            name: 'Monthly_Cleanup_Demo',
            rule: 'FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=1',
            start: '2026-10-01T03:00:00',
            average: 2100,
        },
        // one that Marketing Cloud made for a feature of its own: not counted in the estimate
        {
            in: [1],
            name: 'System_Scoring_Demo',
            rule: 'FREQ=DAILY;INTERVAL=1',
            start: '2026-10-01T04:00:00',
            average: 420,
            isSystem: true,
        },
    ];
    // the automations of each business unit, with the run of today in Demo France that failed
    const UNIT_AUTOMATIONS = new Map(
        UNITS.map(({ mid }) => [
            mid,
            SHARED.filter((one) => one.in.includes(Number(mid.slice(-1)))).map(
                ({ name, rule, start, average, isSystem }, index) =>
                    automation(index, {
                        unit: mid,
                        name,
                        description: 'Made-up automation of the demo',
                        isSystem,
                        schedule: { rule, start, zone: 'GMT Standard Time', words: name },
                        average,
                        count: 70,
                        ...(mid === '100000003' &&
                            name === 'Daily_Import_Demo' && {
                                runs: { '2026-12-16T06:00': { status: 'Error', took: 120 } },
                            }),
                    }),
            ),
        ]),
    );

    /**
     * What the Marketing Cloud page answers about the business units: the one the session is in,
     * or the list of them, as the internal accounts API hands it out.
     *
     * @param {string} asked what follows "accounts", with its query
     * @returns {object} the answer
     */
    function accounts(asked) {
        if (asked.startsWith('/@current')) {
            return { accountId: Number(PARENT.mid), name: PARENT.name };
        }
        return {
            items: UNITS.map(({ mid, name }) => ({
                accountId: Number(mid),
                name,
                accountType: mid === PARENT.mid ? 'ENTERPRISE_2' : 'BUSINESS_UNIT',
                hasAccess: true,
            })),
            count: UNITS.length,
        };
    }

    /**
     * Keeps in the tab what the run over all business units of the calendar (all-bus-run.js)
     * would keep once it read them all, so that "All business units" shows it at once: each
     * business unit read with the extension's own loader, through this demo's answers, as the
     * calendar's readUnit reads it, from the start of the month up to now.
     */
    async function keepAllBusinessUnits() {
        const loader = globalThis.sfmcUxToolsAutomationLoad;
        // London is on UTC in December: the month of the user starts at midnight UTC
        const calendar = {
            from: Date.UTC(2026, 11, 1),
            user: { timeZone: USER.timeZone, locale: USER.locale },
            at: Date.now(),
        };
        const results = {};
        for (const { mid } of UNITS) {
            const ask = async (path) => answer(path, UNIT_AUTOMATIONS.get(mid));
            const read = await loader.load(ask);
            const found = await loader.history(ask, read.automations, calendar.from, calendar.at);
            const runs = {};
            for (const { id } of read.automations) {
                runs[id] =
                    found
                        .get(id)
                        ?.map(({ start, end = 0, planned = 0, status, once }) => [
                            start,
                            end,
                            planned,
                            status === 'Complete' ? 0 : status,
                            Number(once),
                        ]) ?? null;
            }
            results[mid] = { ...read, runs };
        }
        // where automation-calendar.js keeps it (ALL_RESULT), in the shape of all-bus-run.js
        sessionStorage.setItem(
            'sfmcUxToolsCalendarAll',
            JSON.stringify({
                at: new Date().toISOString(),
                enterprise: PARENT.mid,
                start: PARENT,
                units: [PARENT, ...UNITS.slice(1).toSorted((a, b) => a.name.localeCompare(b.name))],
                results,
                calendar,
                failed: [],
                isHome: true,
            }),
        );
    }

    // who gets an email about an automation, by name: addresses for errors and skipped runs, for
    // completed runs, and the note of each type, as Automation Studio keeps one per type
    const NOTIFIED = {
        Daily_Import_Demo: {
            Error: ['data-team@example.com', 'ops@example.com'],
            Complete: ['data-team@example.com'],
            notes: { Complete: 'The orders are loaded.' },
        },
        Hourly_Sync_Demo: { Error: ['ops@example.com', 'oncall@example.com'] },
        Year_End_Send_Demo: { Complete: ['marketing@example.com'] },
        Five_Minute_Feed_Demo: {
            Error: ['ops@example.com'],
            notes: { Error: 'Check the demo SFTP feed first.' },
        },
        Crm_Pull_Demo: { Error: ['crm-admin@example.com'], Complete: ['crm-admin@example.com'] },
        Weekly_Newsletter_Demo: { Complete: ['marketing@example.com'] },
        Nightly_Scoring_Demo: { Error: ['data-team@example.com'] },
        Big_Segment_Demo: { Error: ['marketing@example.com'] },
        Autumn_Sale_Send_Demo: { Complete: ['marketing@example.com'] },
    };
    // the notifications of each automation as Marketing Cloud stores them: one worker per address
    const workers = new Map(
        LISTED.map(({ id, name }) => {
            const { notes = {}, ...types } = NOTIFIED[name] ?? {};
            return [
                id,
                Object.entries(types).flatMap(([type, addresses]) =>
                    addresses.map((address) => ({
                        programId: id,
                        notificationType: type,
                        definition: address,
                        body: notes[type] ?? '',
                        channelType: 'Account',
                    })),
                ),
            ];
        }),
    );
    // what the API accepts as one address of a worker
    const ADDRESS = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

    /**
     * An answer without a body, as Marketing Cloud gives it to a write.
     *
     * @param {number} [status] its status
     * @returns {Response} the answer
     */
    const empty = (status = 200) => new Response(null, { status });

    /**
     * Answers the writes of the bar above the list, and the reads of notifications, with `?select`:
     * storing notifications, pausing and activating a schedule, deleting an automation. What a
     * write answers proves nothing to the extension; it reads again, and gets what was stored.
     *
     * @param {string} asked what follows the address of the API, with its query
     * @param {{method?: string, body?: string}} options how it was asked
     * @returns {Response|undefined} the answer; nothing for what answer() answers
     */
    function change(asked, { method = 'GET', body } = {}) {
        const address = new URL(asked, 'https://demo.invalid/');
        const path = decodeURIComponent(address.pathname.slice(1));
        const sent = body ? JSON.parse(body) : {};
        if (path.startsWith('automations/notifications/')) {
            const id = path.slice('automations/notifications/'.length);
            if (!byId(id, LISTED)) {
                return empty(404);
            }
            if (method === 'GET') {
                const stored = workers.get(id);
                // an automation without notifications is answered with its id alone
                return Response.json(
                    stored.length > 0 ? { programId: id, workers: stored } : { programId: id },
                );
            }
            const list = Array.isArray(sent.workers) ? sent.workers : [];
            if (list.some(({ definition: one = '' }) => !ADDRESS.test(one))) {
                return Response.json(
                    {
                        message: 'Invalid email address format.',
                        objectErrors: [{ error: 'Invalid email address format.' }],
                    },
                    { status: 400 },
                );
            }
            workers.set(
                id,
                list.map((worker) => ({ ...worker, programId: id })),
            );
            return empty();
        }
        const action = address.searchParams.get('action');
        if (method === 'POST' && path === 'bulk/automations/automation/definition/' && action) {
            const one = byId(String(sent.id ?? ''), LISTED);
            if (!one?.schedule || sent.scheduleObject?.id !== scheduleObject(one.schedule).id) {
                return Response.json({ message: 'The schedule was not found.' }, { status: 400 });
            }
            one.schedule.status = action === 'pauseSchedule' ? 'paused' : 'active';
            return empty();
        }
        if (method !== 'DELETE' || !path.startsWith('automation/Delete/')) {
            return;
        }
        const one = byId(path.slice('automation/Delete/'.length), LISTED);
        // as seen live: a running automation is not deleted, and yet the answer is the same
        if (one && !one.isRunning) {
            LISTED.splice(LISTED.indexOf(one), 1);
        }
        return empty();
    }

    const passOn = fetch;
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the extension's scripts ask the page's fetch
    globalThis.fetch = async (url, options) => {
        const text = String(url);
        const accountsAt = text.indexOf(ACCOUNTS);
        if (accountsAt !== -1) {
            return Response.json(accounts(text.slice(accountsAt + ACCOUNTS.length)));
        }
        const at = text.indexOf(API);
        if (at === -1) {
            return passOn(url, options);
        }
        const asked = text.slice(at + API.length);
        const changed = isSelectable ? change(asked, options) : undefined;
        if (changed) {
            return changed;
        }
        const found = answer(asked, LISTED);
        return found ? Response.json(found) : new Response('', { status: 404 });
    };

    /**
     * A date and time as Automation Studio's column Last Run writes it, in the user's zone.
     *
     * @param {number} time the point in time
     * @returns {string} for example "Dec 16, 2026 9:30 AM"
     */
    function written(time) {
        const parts = Object.fromEntries(
            new Intl.DateTimeFormat('en-US', {
                timeZone: 'Europe/London',
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
            })
                .formatToParts(time)
                .map(({ type, value }) => [type, value]),
        );
        return `${parts.month} ${parts.day}, ${parts.year} ${parts.hour}:${parts.minute} ${parts.dayPeriod}`;
    }

    /**
     * Fills Automation Studio's list of the demo with the automations of the dataset.
     *
     * @param {HTMLElement} rows the body of the list's table
     */
    function fillList(rows) {
        for (const one of LISTED) {
            const row = document.createElement('tr');
            const name = document.createElement('td');
            name.className = 'overviewName';
            const link = document.createElement('a');
            link.href = `#Instance/${one.id}`;
            link.textContent = one.name;
            const description = document.createElement('div');
            description.className = 'description';
            description.textContent = one.description;
            name.append(link, description);
            const type = document.createElement('td');
            type.textContent = one.schedule ? 'Scheduled' : 'File Drop';
            const status = document.createElement('td');
            const state = statusOf(one);
            status.textContent = ['Running', 'Scheduled'].includes(state) ? state : 'Ready';
            const lastRun = document.createElement('td');
            lastRun.className = 'lastActionCell';
            const [last] = runsOf(one, Date.now() - 30 * DAY, Date.now());
            const date = document.createElement('div');
            date.className = 'dateRow';
            date.textContent = last ? written(Date.parse(last.startTime)) : '—';
            const result = document.createElement('div');
            result.className = 'demo-run-status';
            result.textContent = last?.status ?? '';
            lastRun.append(date, result);
            row.append(name, type, status, lastRun);
            rows.append(row);
        }
    }

    /**
     * Draws the text of an element's title where the mouse rests on it, as the browser does: a
     * picture or a video of a browser without a window has no tooltips of its own.
     */
    function showTitles() {
        const tip = document.createElement('div');
        tip.className = 'demo-tooltip';
        tip.hidden = true;
        document.body.append(tip);
        addEventListener('mouseover', (event) => {
            const owner = event.target instanceof Element && event.target.closest('[title]');
            if (!owner?.title) {
                tip.hidden = true;
                return;
            }
            const { left, bottom } = owner.getBoundingClientRect();
            tip.textContent = owner.title;
            tip.style.left = `${left}px`;
            tip.style.top = `${bottom + 6}px`;
            tip.hidden = false;
        });
    }

    /**
     * Adds to the list what automation-list.js needs and runs it, with `?select`: the row above the
     * list, the part of Chrome's API it uses, and its files of the built extension, in the order
     * the manifest names them.
     */
    function loadListTools() {
        document.querySelector('.repeater-header').hidden = false;
        // the browser has an object chrome on every page, without the part of extensions
        // eslint-disable-next-line unicorn/no-global-object-property-assignment -- where the built scripts look for Chrome's API
        globalThis.chrome = {
            ...globalThis.chrome,
            runtime: {
                // the built extension, seen from this page; an absolute address, as Chrome gives one
                getURL: (file) => new URL(`../dist/extension/${file}`, location.href).href,
            },
        };
        const style = document.createElement('link');
        style.rel = 'stylesheet';
        style.href = '../dist/extension/automation-list.css';
        document.head.append(style);
        for (const file of [
            'automation-schedule-load.js',
            'automation-list-rule.js',
            'automation-list.js',
        ]) {
            const script = document.createElement('script');
            script.src = `../dist/extension/${file}`;
            // one after the other, as they are listed
            script.async = false;
            document.body.append(script);
        }
        showTitles();
    }

    document.addEventListener('DOMContentLoaded', () => {
        const rows = document.querySelector('#demo-automations');
        if (rows) {
            fillList(rows);
        }
        if (rows && isSelectable) {
            loadListTools();
        }
        // `?all` on the address of the Marketing Cloud page: all business units read already
        if (new URLSearchParams(location.search).has('all')) {
            keepAllBusinessUnits();
        }
    });
})();
