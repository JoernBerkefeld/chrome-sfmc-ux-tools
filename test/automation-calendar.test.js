import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const zonesScript = read('../src/automation-schedule-zones.js');
const ruleScript = read('../src/automation-schedule-rule.js');
const loadScript = read('../src/automation-schedule-load.js');
const calendarScript = read('../src/automation-calendar.js');
const listScript = read('../src/automation-schedule.js');
const manifest = JSON.parse(read('../src/manifest.json'));
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const SHELL = 'https://mc.s7.exacttarget.com';
const APP = 'https://mc.s7.marketingcloudapps.com';
const OPEN = 'sfmc-ux-tools:automation-calendar:open';
const SHOW = 'sfmc-ux-tools:automation-calendar:show';
const BERLIN = 'W. Europe Standard Time';
const USER = {
    timeZone: {
        key: BERLIN,
        name: '(GMT+01:00) Amsterdam, Berlin, Bern, Rome, Stockholm, Vienna *',
    },
};

/**
 * A schedule as an automation's own answer has it.
 *
 * @param {string} startDate its start, as the clocks of its zone show it
 * @param {string} rule its rule
 * @param {string} [timeZone] its time zone
 * @param {string} [scheduleStatus] whether it is active
 * @returns {object} the schedule
 */
const schedule = (startDate, rule, timeZone = BERLIN, scheduleStatus = 'active') => ({
    startDate,
    iCalRecur: rule,
    timeZone,
    scheduleStatus,
});

/**
 * The rule module, and a way to write its runs as text.
 *
 * @returns {{runs: (schedule: object, from: string, to: string) => string[]|undefined}} the runs of a schedule between two moments in UTC, each as its first 16 characters in UTC
 */
function rules() {
    const { window } = new JSDOM('', { runScripts: 'outside-only' });
    window.eval(zonesScript);
    window.eval(ruleScript);
    const zones = window.sfmcUxToolsAutomationZones;
    return {
        runs: (of, from, to) =>
            window.sfmcUxToolsAutomationRule
                .runs(of, { zones, from: Date.parse(`${from}Z`), to: Date.parse(`${to}Z`) })
                ?.map((time) => new Date(time).toISOString().slice(0, 16))
                .join(' '),
    };
}

test('the runs of the schedules read on a live account', () => {
    const { runs } = rules();
    assert.deepEqual(
        runs(
            schedule('2026-12-14T06:15:00', 'FREQ=DAILY;UNTIL=20790606;INTERVAL=1'),
            '2026-12-13T22:38',
            '2026-12-17T00:00',
        ),
        ['2026-12-14T05:15', '2026-12-15T05:15', '2026-12-16T05:15'].join(' '),
    );
    assert.deepEqual(
        runs(
            schedule('2026-12-13T00:30:00', 'FREQ=HOURLY;UNTIL=20790606;INTERVAL=1'),
            '2026-12-13T22:38',
            '2026-12-14T02:00',
        ),
        ['2026-12-13T23:30', '2026-12-14T00:30', '2026-12-14T01:30'].join(' '),
    );
    assert.deepEqual(
        runs(
            schedule(
                '2026-12-14T09:00:00',
                'FREQ=WEEKLY;UNTIL=20790606;INTERVAL=2;BYDAY=MO,TH',
                'Eastern Standard Time',
            ),
            '2026-12-13T22:38',
            '2027-01-15T00:00',
        ),
        [
            '2026-12-14T14:00',
            '2026-12-17T14:00',
            '2026-12-28T14:00',
            '2026-12-31T14:00',
            '2027-01-11T14:00',
            '2027-01-14T14:00',
        ].join(' '),
    );
    // a month without a day 31 has no run; Sydney's clock change moves the run in UTC
    assert.deepEqual(
        runs(
            schedule(
                '2026-12-31T23:30:00',
                'FREQ=MONTHLY;COUNT=24;INTERVAL=1;BYMONTHDAY=31',
                'AUS Eastern Standard Time',
            ),
            '2026-12-13T22:38',
            '2027-08-01T00:00',
        ),
        [
            '2026-12-31T12:30',
            '2027-01-31T12:30',
            '2027-03-31T12:30',
            '2027-05-31T13:30',
            '2027-07-31T13:30',
        ].join(' '),
    );
});

test('a daily run keeps its time of day over a clock change, an hourly one its distance', () => {
    const { runs } = rules();
    assert.deepEqual(
        runs(
            schedule('2020-01-01T06:00:00', 'FREQ=DAILY;INTERVAL=1'),
            '2027-03-27T00:00',
            '2027-03-30T00:00',
        ),
        ['2027-03-27T05:00', '2027-03-28T04:00', '2027-03-29T04:00'].join(' '),
    );
    assert.deepEqual(
        runs(
            schedule('2020-01-01T06:00:00', 'FREQ=HOURLY;INTERVAL=12'),
            '2027-03-27T00:00',
            '2027-03-28T18:00',
        ),
        ['2027-03-27T05:00', '2027-03-27T17:00', '2027-03-28T05:00', '2027-03-28T17:00'].join(' '),
    );
});

test('a rule ends with its count or its last day', () => {
    const { runs } = rules();
    // the count starts at the schedule's start, also when that is in the middle of a week
    assert.deepEqual(
        runs(
            schedule('2026-12-16T08:00:00', 'FREQ=WEEKLY;COUNT=4;BYDAY=MO,WE,FR'),
            '2026-12-01T00:00',
            '2027-02-01T00:00',
        ),
        ['2026-12-16T07:00', '2026-12-18T07:00', '2026-12-21T07:00', '2026-12-23T07:00'].join(' '),
    );
    assert.deepEqual(
        runs(
            schedule(
                '2026-12-31T23:30:00',
                'FREQ=MONTHLY;COUNT=3;INTERVAL=1;BYMONTHDAY=31',
                'AUS Eastern Standard Time',
            ),
            '2026-12-01T00:00',
            '2028-08-01T00:00',
        ),
        ['2026-12-31T12:30', '2027-01-31T12:30', '2027-03-31T12:30'].join(' '),
    );
    assert.deepEqual(
        runs(
            schedule('2026-12-01T06:00:00', 'FREQ=DAILY;UNTIL=20261203;INTERVAL=1'),
            '2026-11-01T00:00',
            '2027-01-01T00:00',
        ),
        ['2026-12-01T05:00', '2026-12-02T05:00', '2026-12-03T05:00'].join(' '),
    );
    assert.deepEqual(
        runs(
            schedule('2020-08-21T22:00:00', 'FREQ=DAILY;COUNT=1;INTERVAL=1'),
            '2020-01-01T00:00',
            '2027-01-01T00:00',
        ),
        ['2020-08-21T20:00'].join(' '),
    );
    const used = schedule('2019-01-01T00:00:00', 'FREQ=MINUTELY;COUNT=96;INTERVAL=15');
    assert.equal(runs(used, '2018-12-31T00:00', '2019-01-03T00:00').split(' ').length, 96);
    assert.equal(runs(used, '2026-12-01T00:00', '2027-01-01T00:00'), '');
});

test('a monthly rule on a day none of its months has ends without a run', () => {
    const { runs } = rules();
    const span = ['2026-01-01T00:00', '2030-01-01T00:00'];
    assert.equal(
        runs(schedule('2026-06-15T06:00:00', 'FREQ=MONTHLY;INTERVAL=12;BYMONTHDAY=31'), ...span),
        '',
    );
    // 29 February comes back every fourth year
    assert.equal(
        runs(schedule('2026-02-01T06:00:00', 'FREQ=MONTHLY;INTERVAL=12;BYMONTHDAY=29'), ...span),
        '2028-02-29T05:00',
    );
});

test('a day with a clock change keeps its hour lines, and a late run stays readable', async () => {
    const late = {
        id: 'late=',
        name: 'late',
        scheduleObject: schedule('2027-01-01T23:55:00', 'FREQ=DAILY;INTERVAL=1'),
    };
    const noon = {
        id: 'noon=',
        name: 'noon',
        scheduleObject: schedule('2027-01-01T12:00:00', 'FREQ=DAILY;INTERVAL=1'),
    };
    const { say, goTo, click, find } = await shell({
        entries: [entry('late=', 'late'), entry('noon=', 'noon')],
        automations: { 'late=': late, 'noon=': noon },
    });
    await say(APP);
    // the day of 23 hours in Berlin
    goTo('2027-03-28');
    click('view', 'Day');
    const [first, second] = find('block');
    assert.equal(first.textContent, '12:00 PM noon');
    assert.equal(first.style.top, '50%');
    assert.equal(second.textContent, '11:55 PM late');
    // one line high, ending with the day
    const top = Number(second.style.top.replace('%', ''));
    const height = Number(second.style.height.replace('%', ''));
    assert.equal(Math.round(top + height), 100);
    assert.equal(height.toFixed(2), ((18 / 44 / 24) * 100).toFixed(2));
});

test('a weekly rule without days runs on the day of its start', () => {
    const { runs } = rules();
    assert.deepEqual(
        runs(
            schedule('2026-12-16T08:00:00', 'FREQ=WEEKLY;INTERVAL=1'),
            '2027-06-01T00:00',
            '2027-06-20T00:00',
        ),
        ['2027-06-02T06:00', '2027-06-09T06:00', '2027-06-16T06:00'].join(' '),
    );
});

test('a rule, zone or start that is not understood has no runs at all', () => {
    const { runs } = rules();
    const span = ['2026-11-01T00:00', '2027-01-01T00:00'];
    assert.equal(runs(schedule('2026-12-01T06:00:00', 'FREQ=YEARLY'), ...span), undefined);
    assert.equal(
        runs(schedule('2026-12-01T06:00:00', 'FREQ=DAILY', 'Nowhere Time'), ...span),
        undefined,
    );
    assert.equal(runs(schedule(undefined, 'FREQ=DAILY'), ...span), undefined);
    assert.equal(runs(undefined, ...span), undefined);
});

const entry = (id, name, automationType = 'scheduled') => ({ id, name, automationType });
const DAILY = {
    id: 'daily=',
    key: 'daily-key',
    name: 'daily',
    status: 6,
    scheduleObject: schedule('2026-12-14T06:15:00', 'FREQ=DAILY;UNTIL=20790606;INTERVAL=1'),
};
const QUARTER = {
    id: 'quarter=',
    name: 'quarter',
    scheduleObject: schedule('2026-12-01T00:00:00', 'FREQ=MINUTELY;INTERVAL=15'),
};
const PAUSED = {
    id: 'paused=',
    name: 'paused',
    scheduleObject: schedule('2026-12-01T08:00:00', 'FREQ=DAILY;INTERVAL=1', BERLIN, 'paused'),
};
const YEARLY = {
    id: 'yearly=',
    name: 'yearly',
    scheduleObject: schedule('2026-12-01T08:00:00', 'FREQ=YEARLY'),
};
const ACCOUNT = {
    entries: [
        entry('daily=', 'daily'),
        entry('quarter=', 'quarter'),
        entry('paused=', 'paused'),
        entry('yearly=', 'yearly'),
        entry('broken=', 'broken'),
        entry('manual=', 'manual', 'unscheduled'),
    ],
    automations: { 'daily=': DAILY, 'quarter=': QUARTER, 'paused=': PAUSED, 'yearly=': YEARLY },
};

/**
 * What Marketing Cloud answers to a request of the scripts.
 *
 * @param {string} path what was asked, after the address of the API
 * @param {{entries: object[], automations: Object.<string, object>, user?: object}} account what the account holds
 * @returns {object|undefined} the answer; nothing for a failure
 */
function answer(path, { entries, automations, user = USER }) {
    if (path.endsWith('/@me')) {
        return user;
    }
    if (path.startsWith('automations/automation/definition/?')) {
        const query = new URLSearchParams(path.slice(path.indexOf('?') + 1));
        const skip = Number(query.get('$skip'));
        return (
            entries && {
                totalResults: entries.length,
                entry: entries.slice(skip, skip + Number(query.get('$top'))),
            }
        );
    }
    return automations[decodeURIComponent(path.slice(path.lastIndexOf('/') + 1))];
}

test('the loader reads the list page by page and only the scheduled automations', async () => {
    const { window } = new JSDOM('', { runScripts: 'outside-only' });
    window.eval(loadScript);
    const entries = Array.from({ length: 51 }, (_, index) =>
        entry(
            `id${index}=`,
            `name ${String(index).padStart(2, '0')}`,
            index % 2 ? 'scheduled' : 'unscheduled',
        ),
    );
    const automations = Object.fromEntries(
        entries.map(({ id, name }) => [id, { id, name, scheduleObject: {}, extra: 1 }]),
    );
    delete automations['id1='];
    // one says "scheduled" in the list but has no schedule of its own
    delete automations['id3='].scheduleObject;
    const asked = [];
    const steps = [];
    const result = await window.sfmcUxToolsAutomationLoad.load(
        async (path) => {
            asked.push(path);
            return answer(path, { entries, automations });
        },
        (done, of) => {
            steps.push(`${done}/${of}`);
        },
    );
    assert.deepEqual(asked.slice(0, 2), [
        'automations/automation/definition/?$top=50&$skip=0&view=gridView',
        'automations/automation/definition/?$top=50&$skip=50&view=gridView',
    ]);
    assert.equal(asked.length, 2 + 25);
    assert.ok(asked.includes('bulk/automations/automation/definition/id5%3D'));
    assert.equal(result.total, 51);
    assert.deepEqual([...result.unread], ['name 01']);
    assert.equal(result.automations.length, 23);
    assert.deepEqual(Object.keys(result.automations[0]), [
        'id',
        'key',
        'name',
        'status',
        'scheduledTime',
        'scheduleObject',
    ]);
    assert.equal(result.automations[0].name, 'name 05');
    assert.equal(steps.at(-1), '25/25');
});

test('the loader gives nothing when the list cannot be read', async () => {
    const { window } = new JSDOM('', { runScripts: 'outside-only' });
    window.eval(loadScript);
    assert.equal(await window.sfmcUxToolsAutomationLoad.load(async () => {}), undefined);
});

/**
 * The Marketing Cloud page with Automation Studio in it and the calendar's scripts running.
 *
 * @param {object} [account] what the account holds
 * @returns {Promise.<object>} the page, what was asked, what was sent to Automation Studio, and helpers
 */
async function shell(account = ACCOUNT) {
    const { window } = new JSDOM(
        `<!doctype html><body><iframe src="${APP}/AutomationStudioFuel3/"></iframe></body>`,
        { runScripts: 'outside-only', url: `${SHELL}/cloud/` },
    );
    window.eval(`
        HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
        HTMLDialogElement.prototype.close = function () {
            this.removeAttribute('open');
            this.dispatchEvent(new Event('close'));
        };
    `);
    const { document } = window;
    const asked = [];
    const API = '/cloud/fuelapi/legacy/v1/beta/';
    window.fetch = async (address) => {
        asked.push(address.slice(API.length));
        const body = answer(address.slice(API.length), account);
        return body
            ? { ok: true, json: async () => structuredClone(body) }
            : { ok: false, json: async () => ({}) };
    };
    const sent = [];
    document.querySelector('iframe').contentWindow.postMessage = (data, origin) => {
        sent.push({ ...data, origin });
    };
    for (const script of [zonesScript, ruleScript, loadScript, calendarScript]) {
        window.eval(script);
    }
    // until a turn passes in which nothing more was asked
    const settle = async () => {
        let before;
        do {
            before = asked.length;
            await tick();
            await tick();
        } while (asked.length !== before);
    };
    const say = async (origin, type = OPEN) => {
        window.dispatchEvent(new window.MessageEvent('message', { origin, data: { type } }));
        await settle();
    };
    const find = (part) => [...document.querySelectorAll(`.sfmc-ux-tools-calendar-${part}`)];
    // the browser writes a span of days with narrow spaces around the dash
    const texts = (part) =>
        find(part).map((element) => element.textContent.replaceAll(/\s/gu, ' '));
    const click = (part, text) => {
        find(part)
            .find((element) => element.textContent === text)
            .click();
    };
    const goTo = (date) => {
        const [field] = find('date');
        field.value = date;
        field.dispatchEvent(new window.Event('change'));
    };
    return { window, document, asked, sent, say, find, texts, click, goTo, settle };
}

test('only Automation Studio of the same stack opens the calendar', async () => {
    const { document, asked, say } = await shell();
    await say('https://mc.s8.marketingcloudapps.com');
    await say(APP, 'something else');
    assert.equal(document.querySelector('dialog'), null);
    assert.equal(asked.length, 0);
    await say(APP);
    assert.ok(document.querySelector('dialog.sfmc-ux-tools-calendar-panel').hasAttribute('open'));
    assert.equal(asked.filter((path) => path.endsWith('/@me')).length, 1);
    // the list once, and each of the five scheduled automations
    assert.equal(asked.length, 1 + 1 + 5);
});

test('the week view shows each run as a block, runs that follow closely as one striped block', async () => {
    const { say, goTo, texts, find } = await shell();
    await say(APP);
    goTo('2026-12-16');
    assert.deepEqual(texts('range'), ['Mon, Dec 14 – Sun, Dec 20, 2026']);
    assert.deepEqual(texts('day-title'), [
        'Mon, Dec 14',
        'Tue, Dec 15',
        'Wed, Dec 16',
        'Thu, Dec 17',
        'Fri, Dec 18',
        'Sat, Dec 19',
        'Sun, Dec 20',
    ]);
    assert.equal(find('column').length, 7);
    const monday = find('column')[0];
    assert.deepEqual(
        [...monday.children].map((block) => block.textContent),
        ['⚠ quarter · Every 15 minutes (96×)', '6:15 AM daily'],
    );
    const [quarter, daily] = monday.children;
    assert.equal(quarter.style.top, '0%');
    assert.equal(quarter.style.height, '100%');
    assert.ok(quarter.classList.contains('sfmc-ux-tools-calendar-is-many'));
    assert.ok(!daily.classList.contains('sfmc-ux-tools-calendar-is-many'));
    // 06:15 of 24 hours, next to the block that covers the day
    assert.equal(
        Number(daily.style.top.replace('%', '')).toFixed(2),
        ((6.25 / 24) * 100).toFixed(2),
    );
    assert.deepEqual([quarter.style.left, daily.style.left], ['0%', '50%']);
    assert.match(daily.title, /^daily\nDaily at 6:15 AM/);
    assert.match(daily.title, /Click to open the automation\.$/);
    assert.equal(
        find('view').find((view) => view.getAttribute('aria-pressed') === 'true').textContent,
        'Week',
    );
});

test('what is not drawn is named below the calendar', async () => {
    const { say, texts } = await shell();
    await say(APP);
    assert.deepEqual(texts('line'), [
        `2 of 6 automations have an active schedule that is drawn. Times are in ${USER.timeZone.name}.`,
        '⚠ Run more often than once an hour (1): quarter. They can use up the automation runs of the account quickly.',
        'Paused, not drawn (1): paused',
        'Schedule or time zone not understood, not drawn (1): yearly',
        'Could not be read (1): broken',
    ]);
});

test('the month view shows a line per automation and day, and leads to the day', async () => {
    const { say, goTo, texts, find, click } = await shell();
    await say(APP);
    goTo('2026-12-16');
    click('view', 'Month');
    assert.deepEqual(texts('range'), ['December 2026']);
    // whole weeks: 30 November to 3 January
    assert.equal(find('cell').length, 35);
    const cell = (number) =>
        find('cell').find(
            (candidate) =>
                !candidate.classList.contains('sfmc-ux-tools-calendar-is-other') &&
                candidate.firstChild.textContent === number,
        );
    assert.deepEqual(
        [...cell('13').children].map((child) => child.textContent),
        ['13', '96× ⚠ quarter'],
    );
    assert.deepEqual(
        [...cell('14').children].map((child) => child.textContent),
        ['14', '96× ⚠ quarter', '6:15 AM daily'],
    );
    cell('14').firstChild.click();
    assert.deepEqual(texts('range'), ['Monday, December 14, 2026']);
    assert.equal(find('column').length, 1);
    assert.deepEqual(texts('block'), ['⚠ quarter · Every 15 minutes (96×)', '6:15 AM daily']);
});

const hue = (element) => element.style.getPropertyValue('--sfmc-ux-tools-calendar-hue');

test('an automation has its own colour, the same in every view', async () => {
    const { say, goTo, find, click } = await shell();
    await say(APP);
    goTo('2026-12-16');
    const colour = (name) =>
        hue([...find('block'), ...find('chip')].find((run) => run.textContent.includes(name)));
    const week = { daily: colour('daily'), quarter: colour('quarter') };
    assert.match(week.daily, /^\d{1,3}$/);
    assert.notEqual(week.daily, week.quarter);
    for (const view of ['Month', 'Day']) {
        click('view', view);
        assert.deepEqual({ daily: colour('daily'), quarter: colour('quarter') }, week);
    }
});

test('a user whose clock counts to 24 gets all times that way', async () => {
    const { say, goTo, texts, find, click } = await shell({
        ...ACCOUNT,
        user: { ...USER, locale: 'en-GB' },
    });
    await say(APP);
    goTo('2026-12-16');
    assert.deepEqual(texts('block').slice(1, 2), ['06:15 daily']);
    assert.deepEqual(texts('hour').slice(0, 2).concat(texts('hour').at(-1)), [
        '00:00',
        '01:00',
        '23:00',
    ]);
    assert.match(find('block')[1].title, /Daily at 06:15/);
    assert.deepEqual(texts('range'), ['Mon, 14 Dec – Sun, 20 Dec 2026']);
    assert.deepEqual(texts('day-title').slice(0, 2), ['Mon 14 Dec', 'Tue 15 Dec']);
    click('view', 'Month');
    assert.ok(texts('chip').includes('06:15 daily'));
    assert.deepEqual(texts('range'), ['December 2026']);
    click('view', 'Day');
    assert.deepEqual(texts('range'), ['Wednesday, 16 December 2026']);
});

test('a German user reads German dates', async () => {
    const { say, goTo, texts, click } = await shell({
        ...ACCOUNT,
        user: { ...USER, locale: 'de-DE' },
    });
    await say(APP);
    goTo('2026-12-16');
    assert.deepEqual(texts('day-title').slice(0, 1), ['Mo., 14. Dez.']);
    assert.deepEqual(texts('block').slice(1, 2), ['06:15 daily']);
    click('view', 'Month');
    assert.deepEqual(texts('range'), ['Dezember 2026']);
    assert.deepEqual(texts('weekday').slice(0, 2), ['Mo', 'Di']);
});

test("a user without a known locale gets the clock of Automation Studio's own list", async () => {
    const { say, goTo, texts } = await shell({
        ...ACCOUNT,
        user: { ...USER, locale: 'nonsense locale' },
    });
    await say(APP);
    goTo('2026-12-16');
    assert.deepEqual(texts('hour').slice(0, 2), ['12 AM', '1 AM']);
    assert.deepEqual(texts('block').slice(1, 2), ['6:15 AM daily']);
});

test('only an automation that runs more often than once an hour is marked', async () => {
    const hourly = {
        id: 'hourly=',
        name: 'hourly',
        scheduleObject: schedule('2026-12-01T00:30:00', 'FREQ=HOURLY;INTERVAL=1'),
    };
    const half = {
        id: 'half=',
        name: 'half',
        scheduleObject: schedule('2026-12-01T00:00:00', 'FREQ=MINUTELY;INTERVAL=30'),
    };
    const { say, goTo, click, find, texts } = await shell({
        entries: [entry('hourly=', 'hourly'), entry('half=', 'half')],
        automations: { 'hourly=': hourly, 'half=': half },
    });
    await say(APP);
    goTo('2026-12-16');
    // the week shows the hourly runs at their hours too
    assert.equal(find('block').length, 7 * (48 + 24));
    assert.match(find('block')[0].title, /^half\n⚠ Runs more often than once an hour\./);
    assert.doesNotMatch(find('block')[2].title, /⚠/);
    // short: the name, the note, how often and when next, what a click does
    assert.deepEqual(find('block')[2].title.split('\n').length, 3);
    assert.doesNotMatch(find('block')[0].title, /Rule:|SFMC UX Tools|Time zone/);
    click('view', 'Day');
    assert.deepEqual(texts('block').slice(0, 3), [
        '12:00 AM ⚠ half',
        '12:30 AM ⚠ half',
        '12:30 AM hourly',
    ]);
    assert.match(texts('line')[1], /^⚠ Run more often than once an hour \(1\): half\./);
});

test('earlier and later move by one view', async () => {
    const { say, goTo, texts, click } = await shell();
    await say(APP);
    goTo('2026-12-16');
    click('step', '›');
    assert.deepEqual(texts('range'), ['Mon, Dec 21 – Sun, Dec 27, 2026']);
    click('view', 'Month');
    click('step', '›');
    assert.deepEqual(texts('range'), ['January 2027']);
    click('step', '‹');
    click('step', '‹');
    assert.deepEqual(texts('range'), ['November 2026']);
    click('view', 'Day');
    click('step', '‹');
    assert.deepEqual(texts('range'), ['Saturday, October 31, 2026']);
});

test('a click on a run opens the automation in Automation Studio and closes the calendar', async () => {
    const { document, say, goTo, click, sent } = await shell();
    await say(APP);
    goTo('2026-12-16');
    click('block', '6:15 AM daily');
    assert.deepEqual(sent, [{ type: SHOW, id: 'daily=', origin: APP }]);
    assert.equal(document.querySelector('dialog').hasAttribute('open'), false);
});

test('opening again reads nothing; "Read again" does', async () => {
    const { say, asked, click, settle, find } = await shell();
    await say(APP);
    const first = asked.length;
    find('close')[0].click();
    await say(APP);
    assert.equal(asked.length, first);
    click('step', 'Read again');
    await settle();
    assert.equal(asked.length, 2 * first);
});

test('the calendar says when the automations cannot be read', async () => {
    const { say, texts, find } = await shell({ automations: {} });
    await say(APP);
    assert.match(texts('note')[0], /could not be read/);
    assert.equal(find('column').length, 0);
});

test('without a known user zone the times are in the browser zone, and it says so', async () => {
    const { say, texts } = await shell({ ...ACCOUNT, user: { timeZone: { key: 'Nowhere Time' } } });
    await say(APP);
    assert.match(texts('line')[0], /Times are in your browser's time zone\.$/);
});

/**
 * Automation Studio's list page with the script of the list running in it.
 *
 * @param {string} [parent] the origin of the page around it; none for a page of its own
 * @returns {Promise.<object>} the page and what it sent to the page around it
 */
async function studio(parent) {
    const { window } = new JSDOM(
        '<div class="btn-group create-automation-buttons pull-right"></div>',
        { runScripts: 'outside-only', url: `${APP}/AutomationStudioFuel3/` },
    );
    if (parent) {
        Object.defineProperty(window.location, 'ancestorOrigins', { value: [parent] });
    }
    const sent = [];
    window.postMessage = (data, origin) => {
        sent.push({ ...data, origin });
    };
    window.fetch = async () => ({ ok: false, json: async () => ({}) });
    window.eval(zonesScript);
    window.eval(ruleScript);
    window.eval(listScript);
    const fill = async () => {
        window.document.querySelector('.create-automation-buttons').innerHTML =
            '<button id="createAutomationBtn" type="button" class="btn btn-lg btn-primary pull-right">New Automation</button>';
        await tick();
    };
    await fill();
    const buttons = () => [
        ...window.document.querySelectorAll('.sfmc-ux-tools-automation-calendar-button'),
    ];
    return { window, sent, fill, buttons };
}

test('Automation Studio inside Marketing Cloud gets the button "Calendar", once', async () => {
    const { sent, fill, buttons } = await studio(SHELL);
    assert.equal(buttons().length, 1);
    const [button] = buttons();
    assert.equal(button.textContent, 'Calendar');
    assert.match(button.title, /^SFMC UX Tools: /);
    assert.equal(button.previousElementSibling.id, 'createAutomationBtn');
    button.click();
    assert.deepEqual(sent, [{ type: OPEN, origin: SHELL }]);
    // the list is drawn again: a new button, still one
    await fill();
    assert.equal(buttons().length, 1);
});

test('Automation Studio on its own or inside another page gets no button', async () => {
    assert.equal((await studio()).buttons().length, 0);
    assert.equal((await studio('https://example.com')).buttons().length, 0);
    assert.equal((await studio('https://mc.s8.exacttarget.com')).buttons().length, 0);
});

test('Automation Studio opens the automation the calendar names, and only for the page around it', async () => {
    const { window } = await studio(SHELL);
    const say = (origin, data, source = window) => {
        window.dispatchEvent(new window.MessageEvent('message', { origin, data, source }));
    };
    say('https://example.com', { type: SHOW, id: 'daily=' });
    say(SHELL, { type: SHOW, id: 'daily=' }, null);
    say(SHELL, { type: SHOW, id: 'x/../y' });
    say(SHELL, { type: SHOW });
    assert.equal(window.location.hash, '');
    say(SHELL, { type: SHOW, id: 'daily=' });
    assert.equal(window.location.hash, '#Instance/daily=');
});

test('the manifest runs the calendar on the Marketing Cloud page, after what it needs', () => {
    const shellEntry = manifest.content_scripts.find(({ js }) =>
        js.includes('automation-calendar.js'),
    );
    assert.ok(shellEntry.matches.includes('https://*.exacttarget.com/cloud/*'));
    assert.ok(shellEntry.css.includes('automation-calendar.css'));
    const order = [
        'automation-schedule-zones.js',
        'automation-schedule-rule.js',
        'automation-schedule-load.js',
        'automation-calendar.js',
    ].map((file) => shellEntry.js.indexOf(file));
    assert.deepEqual(
        order,
        order.toSorted((a, b) => a - b),
    );
    assert.ok(order.every((index) => index !== -1));
});
