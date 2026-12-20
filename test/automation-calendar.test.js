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
// the texts, as the build ships them: the first script of the manifest entries
const textScript = read('../dist/extension/text.js');
const german = JSON.parse(read('../dist/extension/lang/de.json'));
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
 * Runs the texts of the extension on a page, before its other scripts.
 *
 * @param {Window} window the page
 * @param {string} [language] the language of the Marketing Cloud user, as its page stored it; none for a page that stored nothing, which gets the English texts
 */
function withTexts(window, language) {
    if (language) {
        window.chrome ??= {};
        window.chrome.runtime ??= {};
        window.chrome.runtime.getURL ??= (path) => `chrome-extension://id/${path}`;
        window.chrome.storage = {
            local: {
                get: () => Promise.resolve({ sfmcUxToolsLanguage: { s7: language } }),
                set: () => Promise.resolve(),
            },
        };
        const own = window.fetch;
        window.fetch = (address, ...rest) =>
            address === 'chrome-extension://id/lang/de.json'
                ? Promise.resolve({ json: () => Promise.resolve(german) })
                : own(address, ...rest);
    }
    window.eval(textScript);
}

/**
 * The rule module, and a way to write its runs as text.
 *
 * @returns {{runs: (schedule: object, from: string, to: string) => string[]|undefined}} the runs of a schedule between two moments in UTC, each as its first 16 characters in UTC
 */
function rules() {
    const { window } = new JSDOM('', { runScripts: 'outside-only' });
    withTexts(window);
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
    assert.equal(first.textContent, 'noon · 12:00 PM');
    assert.equal(first.style.top, '50%');
    assert.equal(second.textContent, 'late · 11:55 PM');
    // one line high, ending with the day
    const top = Number(second.style.top.replace('%', ''));
    const height = Number(second.style.height.replace('%', ''));
    assert.equal(Math.round(top + height), 100);
    assert.equal(height.toFixed(2), ((18 / 132 / 24) * 100).toFixed(2));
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
    // every five minutes: its runs touch, as a run is drawn one line high, which is eight minutes
    scheduleObject: schedule('2026-12-01T00:00:00', 'FREQ=MINUTELY;INTERVAL=5'),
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
 * @param {{entries: object[], automations: Object.<string, object>, user?: object, health?: Object.<string, object>, runs?: Object.<string, object[]>}} account what the account holds: also how long automations take, and their runs, newest first
 * @returns {object|undefined} the answer; nothing for a failure
 */
function answer(path, { entries, automations, user = USER, health = {}, runs = {} }) {
    if (path.endsWith('/@me')) {
        return user;
    }
    if (path.startsWith('automations/automation/definition/health/')) {
        return health[decodeURIComponent(path.split('/').at(-2))];
    }
    if (path.startsWith('automations/automation/instance/?')) {
        const query = new URLSearchParams(path.slice(path.indexOf('?') + 1));
        // an automation without runs answers with none; one set to null does not answer
        const id = query.get('definition_id');
        const all = Object.hasOwn(runs, id) ? runs[id] : [];
        const found = all?.filter(
            ({ startTime }) =>
                startTime >= query.get('begin_date') && startTime < query.get('end_date'),
        );
        const skip = Number(query.get('$skip'));
        return (
            found && {
                totalResults: found.length,
                entry: found.slice(skip, skip + Number(query.get('$top'))),
            }
        );
    }
    if (path.startsWith('automations/automation/definition/?')) {
        const query = new URLSearchParams(path.slice(path.indexOf('?') + 1));
        const skip = Number(query.get('$skip'));
        return (
            entries && {
                totalResults: entries.length,
                // the list counts pages, not automations
                entry: entries.slice(
                    skip * Number(query.get('$top')),
                    (skip + 1) * Number(query.get('$top')),
                ),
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
        'automations/automation/definition/?$top=50&$skip=1&view=gridView',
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
    // no schedule here is active: how long they take is not asked
    assert.ok(asked.every((path) => !path.includes('/health/')));
    assert.equal(result.automations[0].name, 'name 05');
    assert.equal(steps.at(-1), '25/25');
});

test('the loader marks the automations Marketing Cloud made for itself', async () => {
    const { window } = new JSDOM('', { runScripts: 'outside-only' });
    window.eval(loadScript);
    const kinds = {
        einstein: [[425]],
        mixed: [[425, 300]],
        own: [[300], [43]],
        empty: [],
        'no counts': [undefined],
    };
    const entries = Object.entries(kinds).map(([name, steps]) => ({
        ...entry(`${name}=`, name),
        processes: steps.map((step) => ({
            workerCounts: step?.map((objectTypeId) => ({ objectTypeId })),
        })),
    }));
    const automations = Object.fromEntries(
        entries.map(({ id, name }) => [id, { id, name, scheduleObject: {} }]),
    );
    const result = await window.sfmcUxToolsAutomationLoad.load(async (path) =>
        answer(path, { entries, automations }),
    );
    assert.equal(result.automations.length, 5);
    assert.deepEqual(
        [...result.automations].filter(({ isSystem }) => isSystem).map(({ name }) => name),
        ['einstein'],
    );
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
 * @param {string} [now] the moment it is, in UTC: before every run of the account
 * @param {(window: object) => void} [before] what is done to the page before the calendar's scripts run
 * @param {string} [language] the language of the Marketing Cloud user, as its page writes it; English by default
 * @returns {Promise.<object>} the page, what was asked, what was sent to Automation Studio, and helpers
 */
async function shell(
    account = ACCOUNT,
    now = '2026-11-30T12:00:00Z',
    before = () => {},
    language = undefined,
) {
    const { window } = new JSDOM(
        `<!doctype html><html lang="${language ?? 'en-US'}"><body><iframe src="${APP}/AutomationStudioFuel3/"></iframe></body>`,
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
    window.Date.now = () => Date.parse(now);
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
    before(window);
    withTexts(window, language);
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
    const setNow = (moment) => {
        now = moment;
    };
    return { window, document, asked, sent, say, find, texts, click, goTo, settle, setNow };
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
    // the list once, each of the five scheduled automations, how long the three with an active
    // schedule take, and the runs of today of the four that could be read
    assert.equal(asked.length, 1 + 1 + 5 + 3 + 4);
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
        ['⚠ quarter · Every 5 minutes (288×)', 'daily · 6:15 AM'],
    );
    const [quarter, daily] = monday.children;
    assert.equal(quarter.style.top, '0%');
    assert.equal(quarter.style.height, '100%');
    assert.ok(quarter.classList.contains('sfmc-ux-tools-calendar-is-many'));
    assert.ok(!daily.classList.contains('sfmc-ux-tools-calendar-is-many'));
    // a block longer than an hour says its name at its top, in an element that stays in sight
    assert.ok(quarter.classList.contains('sfmc-ux-tools-calendar-is-tall'));
    assert.ok(!daily.classList.contains('sfmc-ux-tools-calendar-is-tall'));
    assert.equal(
        quarter.querySelector('.sfmc-ux-tools-calendar-block-text').textContent,
        quarter.textContent,
    );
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
        'Paused, nothing planned (1): paused',
        'Schedule or time zone not understood, not drawn (1): yearly',
        'Could not be read (1): broken',
        'Before now, the calendar shows the runs as they happened, with their real length. After now, it shows the plan; a planned run is as long as the automation took on average so far.',
    ]);
});

test('in German, the calendar, its buttons and the lines below are in German', async () => {
    const { document, say, texts } = await shell(ACCOUNT, undefined, undefined, 'de-DE');
    await say(APP);
    assert.equal(
        document.querySelector('.sfmc-ux-tools-calendar-panel h2').textContent,
        'Automation-Kalender',
    );
    assert.deepEqual(texts('view').slice(0, 3), ['Tag', 'Woche', 'Monat']);
    assert.ok(texts('step').includes('Heute'));
    assert.ok(texts('step').includes('Neu lesen'));
    assert.deepEqual(texts('line'), [
        `2 von 6 Automations haben einen aktiven Zeitplan, der dargestellt wird. Die Zeiten stehen in ${USER.timeZone.name}.`,
        '⚠ Werden öfter als einmal pro Stunde ausgeführt (1): quarter. Sie können die Automation-Ausführungen des Accounts schnell aufbrauchen.',
        'Pausiert, nichts geplant (1): paused',
        'Zeitplan oder Zeitzone nicht verstanden, nicht dargestellt (1): yearly',
        'Konnten nicht gelesen werden (1): broken',
        'Vor dem jetzigen Zeitpunkt zeigt der Kalender die Ausführungen, wie sie stattgefunden haben, mit ihrer tatsächlichen Dauer. Danach zeigt er den Plan; eine geplante Ausführung ist so lang, wie die Automation bisher im Durchschnitt gedauert hat.',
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
        ['13', '288× ⚠ quarter'],
    );
    assert.deepEqual(
        [...cell('14').children].map((child) => child.textContent),
        ['14', '288× ⚠ quarter', '6:15 AM daily'],
    );
    cell('14').querySelector('button').click();
    assert.deepEqual(texts('range'), ['Monday, December 14, 2026']);
    assert.equal(find('column').length, 1);
    assert.deepEqual(texts('block'), ['⚠ quarter · Every 5 minutes (288×)', 'daily · 6:15 AM']);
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
    assert.deepEqual(texts('block').slice(1, 2), ['daily · 06:15']);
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
    assert.deepEqual(texts('block').slice(1, 2), ['daily · 06:15']);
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
    assert.deepEqual(texts('block').slice(1, 2), ['daily · 6:15 AM']);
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
        '⚠ half · 12:00 AM',
        '⚠ half · 12:30 AM',
        'hourly · 12:30 AM',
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
    click('block', 'daily · 6:15 AM');
    assert.deepEqual(sent, [{ type: SHOW, id: 'daily=', origin: APP }]);
    assert.equal(document.querySelector('dialog').hasAttribute('open'), false);
});

test('opening again reads only the runs of today; "Read again" reads all', async () => {
    const { say, asked, click, settle, find } = await shell();
    await say(APP);
    const first = asked.length;
    find('close')[0].click();
    await say(APP);
    assert.deepEqual(
        asked.slice(first).map((path) => path.split('?', 1)[0]),
        Array.from({ length: 4 }, () => 'automations/automation/instance/'),
    );
    asked.length = first;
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
    // jsdom lets nobody replace window.top, so the texts take this page for the Marketing Cloud
    // page, which writes the language of the user
    window.document.documentElement.lang = 'en-US';
    withTexts(window);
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
    // the run over all business units is there before the calendar registers with it
    assert.ok(shellEntry.js.indexOf('all-bus-run.js') < order[0]);
    assert.notEqual(shellEntry.js.indexOf('all-bus-run.js'), -1);
});

/**
 * A run as Marketing Cloud lists it.
 *
 * @param {string} startTime its start, in UTC
 * @param {string} [completedTime] its end
 * @param {string} [scheduledTime] the moment it names as planned
 * @param {string} [status] its status
 * @returns {object} the run
 */
const run = (startTime, completedTime, scheduledTime, status = 'Complete') => ({
    id: startTime,
    startTime,
    completedTime,
    scheduledTime,
    status,
    isRunOnce: false,
});

test('the loader reads how long an active automation takes, and runs page by page', async () => {
    const { window } = new JSDOM('', { runScripts: 'outside-only' });
    window.eval(loadScript);
    const { load, history } = window.sfmcUxToolsAutomationLoad;
    const account = {
        entries: [entry('daily=', 'daily'), entry('paused=', 'paused'), entry('new=', 'new')],
        automations: { 'daily=': DAILY, 'paused=': PAUSED, 'new=': { ...DAILY, id: 'new=' } },
        health: {
            'daily=': { averageTime: '44', count: '21' },
            'paused=': { averageTime: '10', count: '3' },
            'new=': { averageTime: '0', count: '0' },
        },
        runs: {
            'daily=': Array.from({ length: 501 }, (_, index) =>
                run(`2026-12-${String(31 - (index % 31)).padStart(2, '0')}T05:15:20Z`),
            ),
            'paused=': [
                run('2026-12-14T08:00:00.5Z', '2026-12-14T08:01:00Z', '2026-12-14T08:00:00Z'),
                { id: 'queued' },
            ],
            'new=': null,
        },
    };
    const asked = [];
    const ask = async (path) => {
        asked.push(path);
        return answer(path, account);
    };
    const { automations } = await load(ask);
    assert.deepEqual(
        Array.from(
            automations,
            ({ name, id, average, runCount }) => `${name} ${id} ${average} ${runCount}`,
        ),
        [
            'daily daily= 44000 21',
            'daily new= undefined undefined',
            'paused paused= undefined undefined',
        ],
    );
    asked.length = 0;
    const from = Date.parse('2026-12-01T00:00:00Z');
    const found = await history(ask, automations, from, Date.parse('2027-01-01T00:00:00Z'));
    assert.equal(found.get('daily=').length, 501);
    assert.equal(found.get('new='), undefined);
    assert.ok(found.has('new='));
    const paused = Array.from(found.get('paused='), (entry) => ({ ...entry }));
    assert.deepEqual(paused, [
        {
            id: '2026-12-14T08:00:00.5Z',
            start: Date.parse('2026-12-14T08:00:00.5Z'),
            end: Date.parse('2026-12-14T08:01:00Z'),
            planned: Date.parse('2026-12-14T08:00:00Z'),
            status: 'Complete',
            once: false,
        },
    ]);
    assert.deepEqual(
        asked.filter((path) => path.includes('daily%3D')),
        [0, 500].map(
            (skip) =>
                `automations/automation/instance/?definition_id=daily%3D&begin_date=2026-12-01T00:00:00.000Z&end_date=2027-01-01T00:00:00.000Z&order_by=StartTime desc&$top=500&$skip=${skip}`,
        ),
    );
});

// Wednesday 16 December 2026, 13:00 in Berlin
const NOON = '2026-12-16T12:00:00Z';
const HAPPENED = {
    entries: [entry('daily=', 'daily'), entry('paused=', 'paused')],
    automations: { 'daily=': DAILY, 'paused=': PAUSED },
    health: { 'daily=': { averageTime: '3600', count: '2' } },
    runs: {
        'daily=': [
            // started by hand: it names the next planned run
            run('2026-12-15T10:00:00Z', '2026-12-15T10:00:40Z', '2026-12-16T05:15:00Z'),
            // started seven minutes late
            run('2026-12-15T05:22:10Z', '2026-12-15T05:22:50Z', '2026-12-15T05:15:00Z'),
            run('2026-12-14T09:00:00Z', '2026-12-14T09:30:00Z', '2026-12-14T05:15:00Z', 'Error'),
            run('2026-12-14T05:15:20Z', '2026-12-14T05:16:00Z', '2026-12-14T05:15:00Z'),
        ],
        'paused=': [run('2026-12-14T08:00:00Z', '2026-12-14T08:00:30Z')],
    },
};
const height = (element) => Number(element.style.height.replace('%', '')).toFixed(2);

test('the days before now show the runs that happened, and what differs from the plan', async () => {
    const { say, find, texts } = await shell(HAPPENED, NOON);
    await say(APP);
    const columns = find('column').map((column) =>
        [...column.querySelectorAll('.sfmc-ux-tools-calendar-block')].map(
            (block) => block.textContent,
        ),
    );
    assert.deepEqual(columns.slice(0, 4), [
        ['daily · 6:15 AM', 'paused · 9:00 AM', 'daily · 10:00 AM · Error'],
        ['daily · 6:22 AM', 'daily · 11:00 AM'],
        ['daily · 6:15 AM · no run found'],
        ['daily · 6:15 AM'],
    ]);
    const [monday, tuesday, wednesday, thursday] = find('column');
    const [first, , failed] = monday.querySelectorAll('.sfmc-ux-tools-calendar-block');
    // a run of 40 seconds is one line high, one of half an hour as high as half an hour
    assert.equal(height(first), ((18 / 132 / 24) * 100).toFixed(2));
    assert.equal(height(failed), ((0.5 / 24) * 100).toFixed(2));
    assert.match(first.title, /^daily\nRan 6:15:20 AM – 6:16:00 AM \(40 s\)\nClick to open/);
    assert.match(failed.title, /Ran 10:00:00 AM – 10:30:00 AM \(30 min\)\nStatus: Error\n/);
    assert.ok(failed.classList.contains('sfmc-ux-tools-calendar-is-failed'));
    assert.ok(!first.classList.contains('sfmc-ux-tools-calendar-is-failed'));
    const [late, byHand] = tuesday.querySelectorAll('.sfmc-ux-tools-calendar-block');
    assert.match(late.title, /\nPlanned for 6:15 AM, started 6:22:10 AM\.\n/);
    assert.match(byHand.title, /\nStarted by hand, not by the schedule\.\n/);
    // the run started by hand does not stand for the run of Wednesday it names
    const [missing] = wednesday.querySelectorAll('.sfmc-ux-tools-calendar-block');
    assert.ok(missing.classList.contains('sfmc-ux-tools-calendar-is-missing'));
    assert.match(missing.title, /Expected at 6:15 AM by the schedule of today, but no run/);
    // the line of now, at 13:00, is only on today
    assert.equal(find('now').length, 1);
    assert.equal(
        Number(
            wednesday.querySelector('.sfmc-ux-tools-calendar-now').style.top.replace('%', ''),
        ).toFixed(2),
        ((13 / 24) * 100).toFixed(2),
    );
    // a run to come is as long as the automation took on average
    const [coming] = thursday.querySelectorAll('.sfmc-ux-tools-calendar-block');
    assert.equal(height(coming), ((1 / 24) * 100).toFixed(2));
    assert.match(coming.title, /\nTakes about 1 h \(average of 2 runs\)\.\n/);
    assert.deepEqual(texts('note'), ['']);
});

test('a run is only missed after the first run that was read', async () => {
    const { say, find } = await shell(
        { ...HAPPENED, runs: { 'daily=': HAPPENED.runs['daily='].slice(0, 2) } },
        NOON,
    );
    await say(APP);
    const [monday, , wednesday] = find('column');
    assert.equal(monday.querySelectorAll('.sfmc-ux-tools-calendar-block').length, 0);
    assert.equal(wednesday.querySelectorAll('.sfmc-ux-tools-calendar-is-missing').length, 1);
});

test('runs that cannot be read are named, and their days stay empty before now', async () => {
    const { say, find, texts } = await shell({ ...HAPPENED, runs: { 'daily=': null } }, NOON);
    await say(APP);
    assert.equal(find('column')[0].querySelectorAll('.sfmc-ux-tools-calendar-block').length, 0);
    assert.equal(texts('line').at(-1), 'Runs could not be read (1): daily');
});

test('the month view reads no runs of an automation that runs more often than hourly', async () => {
    const account = {
        entries: [entry('daily=', 'daily'), entry('quarter=', 'quarter')],
        automations: { 'daily=': DAILY, 'quarter=': QUARTER },
        runs: {
            'daily=': HAPPENED.runs['daily='],
            'quarter=': [
                run('2026-12-14T00:00:05Z', '2026-12-14T00:00:45Z', '2026-12-14T00:00:00Z'),
                run('2026-12-14T00:05:05Z', '2026-12-14T00:05:45Z', '2026-12-14T00:05:00Z'),
                run(
                    '2026-12-14T00:10:05Z',
                    '2026-12-14T00:15:45Z',
                    '2026-12-14T00:10:00Z',
                    'Error',
                ),
                run('2026-12-14T03:00:05Z', '2026-12-14T03:00:45Z', '2026-12-14T03:00:00Z'),
            ].toReversed(),
        },
    };
    const { say, asked, click, settle, find, texts } = await shell(account, NOON);
    await say(APP);
    const runsOf = (id) => asked.filter((path) => path.includes(`instance/?definition_id=${id}`));
    assert.equal(runsOf('quarter%3D').length, 1);
    // in the week, runs that touch are one block that counts what differs; what is missing too
    const [monday] = find('column');
    const blocks = [...monday.querySelectorAll('.sfmc-ux-tools-calendar-block')];
    const many = blocks.find((block) => block.textContent === '⚠ quarter · 3 runs');
    assert.match(
        many.title,
        /^quarter\n3 runs from 1:00:05 AM to 1:15:45 AM\n1 did not complete\.\n/,
    );
    assert.ok(many.classList.contains('sfmc-ux-tools-calendar-is-failed'));
    assert.ok(blocks.some((block) => /^⚠ quarter · \d+ no run found$/.test(block.textContent)));
    click('view', 'Month');
    await settle();
    // the days of the month that the week did not show are read, without that automation
    assert.equal(runsOf('quarter%3D').length, 1);
    assert.equal(runsOf('daily%3D').length, 2);
    assert.ok(texts('line').some((line) => line.startsWith('The month view shows the plan for')));
    const chips = (day) =>
        [
            ...find('cell')
                .find((cell) => cell.textContent.startsWith(day))
                .querySelectorAll('.sfmc-ux-tools-calendar-chip'),
        ].map((chip) => `${chip.textContent} | ${chip.title.split('\n', 2)[1]}`);
    // a day the week view has read shows what happened there, a line per automation
    assert.deepEqual(chips('14'), [
        '4× ⚠ quarter | 4 runs happened.',
        '272× ⚠ quarter · no run found | 272 runs expected by the schedule of today, but none was found.',
        '2× daily | 2 runs happened.',
    ]);
    // a day only the month view has read shows the plan of that automation
    assert.deepEqual(chips('7'), [
        '288× ⚠ quarter | ⚠ Runs more often than once an hour. That can use up the automation runs of the account quickly.',
    ]);
});

test('a day that was read while it went on is read again once it is over', async () => {
    const { say, asked, find, setNow } = await shell(HAPPENED, NOON);
    await say(APP);
    const wednesday = find('column')[2];
    // the run of 06:15 is missing; one planned in the minute before now would not be yet
    assert.equal(wednesday.querySelectorAll('.sfmc-ux-tools-calendar-is-missing').length, 1);
    find('close')[0].click();
    asked.length = 0;
    setNow('2026-12-17T12:00:00Z');
    await say(APP);
    // Wednesday, which was today, and Thursday, which is today now: one stretch per automation
    assert.deepEqual(
        asked.map((path) => new URLSearchParams(path).get('begin_date')),
        ['2026-12-15T23:00:00.000Z', '2026-12-15T23:00:00.000Z'],
    );
    assert.equal(find('now').length, 1);
    assert.ok(find('column')[3].querySelector('.sfmc-ux-tools-calendar-now'));
});

/**
 * The run that reads every business unit, as the calendar uses it (all-bus-run.js), without any
 * switching: it notes what the calendar registers and asks of it.
 *
 * @param {object} window the page
 * @returns {{clients: Map.<string, object>, prepared: object[], kept?: object}} what was registered, each start that was shown, and what loadResult answers
 */
function engineOf(window) {
    const state = { clients: new Map(), prepared: [], kept: undefined };
    window.sfmcUxToolsAllBus = {
        register: (kind, client) => state.clients.set(kind, client),
        prepare: (container, kind, options) => {
            container.replaceChildren();
            state.prepared.push({ kind, options });
        },
        loadResult: () => state.kept,
        notHome: (run) => `Not back in ${run.start.name}.`,
    };
    return state;
}

const blocks = (column) =>
    [...column.querySelectorAll('.sfmc-ux-tools-calendar-block')].map(
        (block) => (block.querySelector('.sfmc-ux-tools-calendar-count-text') ?? block).textContent,
    );
const PARENT = { mid: '1', name: 'Parent' };
const CHILD = { mid: '2', name: 'Child' };

test('without the run over all business units the calendar has no such view', async () => {
    const { say, texts } = await shell(HAPPENED, NOON);
    await say(APP);
    assert.ok(!texts('view').includes('All business units'));
});

test('all business units: the run reads the month up to its start, and the calendar shows it as read', async () => {
    let engine;
    const { window, say, find, texts, click, asked, sent, settle, setNow, goTo } = await shell(
        HAPPENED,
        NOON,
        (page) => {
            engine = engineOf(page);
        },
    );
    await say(APP);
    const client = engine.clients.get('automations');
    assert.equal(client.keys.run, 'sfmcUxToolsCalendarRun');
    click('view', 'All business units');
    // nothing is kept yet: the start of the run is shown, in place of the calendar
    assert.equal(engine.prepared.length, 1);
    assert.equal(engine.prepared[0].kind, 'automations');
    assert.equal(find('column').length, 0);

    // the run reads the business unit the session is in
    asked.length = 0;
    const read = await client.read();
    const runsAsked = asked.filter((path) => path.includes('/instance/'));
    // December in Berlin starts at 23:00 UTC the day before; the run started at noon
    assert.ok(
        runsAsked.every((path) =>
            path.includes('begin_date=2026-11-30T23:00:00.000Z&end_date=2026-12-16T12:00:00.000Z'),
        ),
    );
    assert.equal(runsAsked.length, 2);
    assert.deepEqual(structuredClone(read.runs['paused=']), [
        [Date.parse('2026-12-14T08:00:00Z'), Date.parse('2026-12-14T08:00:30Z'), 0, 0, 0],
    ]);
    assert.equal(read.runs['daily='][2][3], 'Error');
    const run = { extra: {}, results: {} };
    client.store(run, PARENT.mid, read);
    assert.equal(run.extra.calendar.at, Date.parse(NOON));
    assert.equal(run.results[PARENT.mid], read);

    // the other business unit was read minutes later: a run planned in between is not missed
    const other = structuredClone(read);
    other.automations = other.automations
        .filter(({ name }) => name === 'daily')
        .map((automation) => ({ ...automation, id: 'other=', name: 'other' }));
    other.runs = { 'other=': null };
    setNow('2026-12-16T12:20:00Z');
    asked.length = 0;
    client.onFinished({
        at: '2026-12-16T12:20:00.000Z',
        start: PARENT,
        units: [PARENT, CHILD],
        results: { 1: structuredClone(read), 2: other },
        calendar: structuredClone(run.extra.calendar),
        failed: [{ mid: '3', name: 'Closed', reason: 'No answer.' }],
        isHome: true,
    });
    await settle();
    // nothing is read after the run
    assert.deepEqual(asked, []);
    // the runs per year, estimated from the month so far, against what the editions include:
    // 5 runs happened, 3 are planned for the automation whose runs could not be read
    const [limit] = find('limit');
    assert.equal(
        limit.querySelector('.sfmc-ux-tools-calendar-limit-total').textContent,
        '188estimated automation runs per year',
    );
    assert.deepEqual(
        find('limit-card').map((card) => card.textContent),
        [
            'Pro15,000 included1% used',
            'Corporate45,000 included0% used',
            'Enterprise100,000 included0% used',
        ],
    );
    assert.equal(find('limit-fill')[2].style.width, '0.188%');
    const hover = limit.title.split('\n');
    assert.equal(
        hover[1],
        'This is an estimate, not a count by Salesforce: 8 runs of scheduled automations from Dec 1, 2026 12:00 AM to Dec 16, 2026 1:00 PM (15.5 days), scaled to 365 days.',
    );
    assert.match(hover[2], /^5 of them happened\. 3 are runs planned by the schedule/);
    assert.match(hover[3], /and business units that could not be read \(1\)\.$/);
    assert.ok(hover.every((line) => !line.includes('customer success manager')));
    const [monday, , wednesday, thursday] = find('column');
    // the runs are counted per start time; a run that started late counts for its planned time
    assert.deepEqual(blocks(monday), ['2 runs · 1 failed', '1 run']);
    // the automation whose runs could not be read shows nothing before the start of the run
    assert.deepEqual(blocks(wednesday), ['1 no run found']);
    assert.deepEqual(blocks(thursday), ['2 runs']);
    const [first] = monday.querySelectorAll('.sfmc-ux-tools-calendar-block');
    assert.ok(first.classList.contains('sfmc-ux-tools-calendar-is-count'));
    assert.ok(first.classList.contains('sfmc-ux-tools-calendar-is-failed'));
    assert.equal(
        first.title,
        '6:15 AM: 2 runs · 1 did not complete\nClick to see the automations.',
    );
    // in a narrow block the part about the failed runs is the one that is not cut
    assert.equal(
        first.querySelector('.sfmc-ux-tools-calendar-count-failure').textContent,
        ' · 1 failed',
    );
    // the panel says the whole sentence
    first.click();
    assert.equal(find('detail-count')[0].textContent, '2 runs · 1 did not complete');
    find('detail')[0].querySelector('button').click();
    // a click lists the runs of that start time, each in the colour of its automation
    assert.equal(find('detail').length, 0);
    thursday.querySelector('.sfmc-ux-tools-calendar-block').click();
    const [detail] = find('detail');
    assert.equal(
        detail.getAttribute('aria-label'),
        'Thursday, December 17, 2026, 6:15 AM · 2 runs',
    );
    // beside the calendar, not over it, with a heading per business unit
    assert.equal(detail.previousElementSibling, find('time')[0]);
    assert.deepEqual(
        [...detail.querySelector('.sfmc-ux-tools-calendar-detail-list').children].map(
            (line) => line.textContent,
        ),
        ['Child', 'other', 'Parent', 'daily'],
    );
    assert.equal(find('is-picked').length, 1);
    const listed = [...detail.querySelectorAll('.sfmc-ux-tools-calendar-chip')];
    assert.deepEqual(
        listed.map((line) => line.textContent),
        ['other', 'daily'],
    );
    assert.match(listed[0].title, /^other\nBusiness unit: Child \(MID 2\)\n/);
    assert.notEqual(hue(listed[0]), hue(listed[1]));
    assert.notEqual(hue(listed[0]), '');
    // a click on a run opens nothing: the automation may be of another business unit
    listed[0].click();
    assert.deepEqual(sent, []);
    assert.ok(find('panel')[0].hasAttribute('open'));
    detail.querySelector('.sfmc-ux-tools-calendar-close').click();
    assert.equal(find('detail').length, 0);
    assert.equal(find('is-picked').length, 0);
    assert.equal(
        thursday.ownerDocument.activeElement,
        thursday.querySelector('.sfmc-ux-tools-calendar-block'),
    );
    first.click();
    // Escape closes the panel first, then the calendar
    const escape = new window.Event('cancel', { cancelable: true });
    find('panel')[0].dispatchEvent(escape);
    assert.ok(escape.defaultPrevented);
    assert.equal(find('detail').length, 0);
    const again = new window.Event('cancel', { cancelable: true });
    find('panel')[0].dispatchEvent(again);
    assert.ok(!again.defaultPrevented);
    first.click();
    assert.deepEqual(
        [...find('detail')[0].querySelectorAll('.sfmc-ux-tools-calendar-chip')].map(
            (line) => line.textContent,
        ),
        ['daily', 'daily · Error'],
    );
    // there is no month view, and the hours are three times as high as a short run needs
    assert.ok(find('view').find((view) => view.textContent === 'Month').hidden);
    assert.equal(find('time')[0].style.getPropertyValue('--sfmc-ux-tools-calendar-hour'), '132px');
    // unticking a business unit leaves its runs out
    const boxes = [...find('filter')[0].querySelectorAll('input')];
    assert.deepEqual(
        [...find('filter')[0].querySelectorAll('label')].map((label) => label.textContent.trim()),
        ['Parent', 'Child'],
    );
    // the panel stays with what it lists, and the place in the day stays too
    find('scroll')[0].scrollTop = 7;
    boxes[1].click();
    assert.equal(find('detail').length, 1);
    assert.equal(find('scroll')[0].scrollTop, 7);
    assert.deepEqual(blocks(find('column')[3]), ['1 run']);
    click('step', 'None');
    assert.equal(find('block').length, 0);
    assert.equal(find('detail').length, 0);
    // the estimate counts the whole account: the tick boxes do not change it
    assert.match(find('limit')[0].textContent, /^188estimated/);
    click('step', 'All');
    assert.deepEqual(blocks(find('column')[3]), ['2 runs']);
    const lines = texts('line');
    assert.match(lines[0], /^2 of 4 automations of 2 business units have an active schedule/);
    assert.ok(
        lines.some((line) =>
            /^All business units as read on Dec 16, 2026 1:00 PM \(2\): Parent, Child$/.test(line),
        ),
    );
    assert.ok(
        lines.includes('Business units that could not be read (1): Closed (MID 3): No answer.'),
    );
    assert.ok(lines.includes('Paused, nothing planned (1): paused (Parent)'));
    assert.ok(lines.includes('Runs could not be read (1): other (Child)'));
    assert.ok(
        lines.some((line) => line.startsWith('Up to that moment, the days of December 2026')),
    );

    // looked at a day later, the plan still follows the moment of the run, without a gap
    setNow('2026-12-17T12:00:00Z');
    click('step', 'Today');
    assert.deepEqual(blocks(find('column')[3]), ['2 runs']);
    assert.deepEqual(blocks(find('column')[2]), ['1 no run found']);

    // an earlier month was not read: it stays empty
    goTo('2026-11-18');
    assert.equal(find('block').length, 0);
    goTo('2026-12-16');

    // an account that is likely to run more than an edition includes is told whom to ask
    const busy = structuredClone(read);
    busy.automations.push(structuredClone(QUARTER));
    client.onFinished({
        at: '2026-12-16T12:20:00.000Z',
        start: PARENT,
        units: [PARENT],
        results: { 1: busy },
        extra: {},
        calendar: structuredClone(run.extra.calendar),
        failed: [],
        isHome: true,
    });
    const [over] = find('limit');
    assert.match(over.textContent, /^⚠ 105,2\d\d/);
    assert.match(over.title, /^About 105,2\d\d automation runs per year, estimated from/);
    assert.match(
        over.title,
        /\n⚠ The estimate is more than Pro, Corporate and Enterprise include\. Ask your customer success manager or account executive for the real count/,
    );
    assert.deepEqual(
        find('limit-share').map((share) => share.textContent),
        ['7× the limit', '2.3× the limit', '106% used'],
    );
    assert.ok(find('limit-fill').every((fill) => fill.style.width === '100%'));
    assert.equal(over.querySelectorAll('.sfmc-ux-tools-calendar-is-over').length, 3);

    // what Marketing Cloud runs for itself does not count, but is still drawn
    const own = structuredClone(read);
    own.automations.find(({ name }) => name === 'daily').isSystem = true;
    // one whose runs are not read counts with its plan: every five minutes for 15.5 days
    own.automations.push({ ...structuredClone(QUARTER), isSystem: true });
    client.onFinished({
        at: '2026-12-16T12:20:00.000Z',
        start: PARENT,
        units: [PARENT],
        results: { 1: own },
        extra: {},
        calendar: structuredClone(run.extra.calendar),
        failed: [],
        isHome: true,
    });
    const [without] = find('limit');
    assert.match(without.textContent, /^23estimated/);
    assert.match(
        without.title,
        /\nNot counted either: 4,4\d\d more runs, happened or planned, of system automations, which /,
    );
    assert.deepEqual(blocks(find('column')[0]), ['2 runs · 1 failed', '1 run']);

    // the tick box hides them; the estimate stays
    const tick = find('filter-unit').find((label) => label.textContent.includes('System'));
    assert.ok(!tick.hidden);
    tick.querySelector('input').click();
    assert.deepEqual(blocks(find('column')[0]), ['1 run']);
    assert.match(find('limit')[0].textContent, /^23estimated/);
    assert.ok(
        texts('line').includes(
            'System automations, not shown (2): tick "System automations" to show them.',
        ),
    );
    tick.querySelector('input').click();
    assert.deepEqual(blocks(find('column')[0]), ['2 runs · 1 failed', '1 run']);
    // the day view has room for the whole sentence
    find('day-title')[0].click();
    assert.equal(find('count-text')[0].textContent, '2 runs · 1 did not complete · 6:15 AM');
    click('view', 'Week');

    // back to the business unit the session is in: read live again
    click('view', 'This business unit');
    await settle();
    assert.ok(find('limit')[0].hidden);
    assert.ok(asked.some((path) => path.includes('/instance/')));
    click('view', 'Week');
    await settle();
    assert.ok(texts('line').every((line) => !line.startsWith('All business units as read')));
});

test('all business units: after a switch the run takes its moments from what it kept', async () => {
    let engine;
    const { window, asked } = await shell(HAPPENED, NOON, (page) => {
        engine = engineOf(page);
    });
    const client = engine.clients.get('automations');
    await assert.rejects(client.read(), /could not be read/);
    window.sessionStorage.setItem(
        'sfmcUxToolsCalendarRun',
        JSON.stringify({
            extra: {
                calendar: {
                    from: Date.parse('2026-11-30T23:00:00Z'),
                    at: Date.parse('2026-12-15T00:00:00Z'),
                },
            },
        }),
    );
    const read = await client.read();
    assert.ok(
        asked.some((path) =>
            path.includes('begin_date=2026-11-30T23:00:00.000Z&end_date=2026-12-15T00:00:00.000Z'),
        ),
    );
    assert.equal(read.runs['daily='].length, 2);
    assert.equal(read.total, 2);
});

test('all business units: what this tab kept is shown without a new run, and "Read again" starts one', async () => {
    let engine;
    const { say, click, texts } = await shell(HAPPENED, NOON, (page) => {
        engine = engineOf(page);
    });
    await say(APP);
    engine.kept = {
        at: NOON,
        start: PARENT,
        units: [PARENT],
        results: { 1: { automations: [DAILY], unread: ['lost'], total: 4, runs: {} } },
        calendar: { from: Date.parse('2026-11-30T23:00:00Z'), at: Date.parse(NOON), user: USER },
        failed: [],
        isHome: false,
    };
    click('view', 'All business units');
    assert.equal(engine.prepared.length, 0);
    const lines = texts('line');
    assert.ok(lines.includes('Could not be read (1): lost (Parent)'));
    assert.ok(lines.includes('Not back in Parent.'));
    click('step', 'Read again');
    assert.equal(engine.prepared.length, 1);
    // Cancel shows what was kept again
    engine.prepared[0].options.onCancel();
    assert.ok(texts('line').some((line) => line.startsWith('All business units as read')));
});

test('all business units: a run that cannot start says why, and the calendar goes on', async () => {
    let engine;
    const { say, click, texts, find, settle, document, sent } = await shell(
        HAPPENED,
        NOON,
        (page) => {
            engine = engineOf(page);
        },
    );
    await say(APP);
    click('view', 'All business units');
    find('panel')[0].close();
    engine.clients.get('automations').onStartFailed('No answer.');
    await settle();
    assert.ok(find('panel')[0].hasAttribute('open'));
    assert.equal(texts('line')[0], 'All business units were not read: No answer.');
    // the runs of this business unit are read again and drawn
    assert.deepEqual(blocks(find('column')[1]), ['daily · 6:22 AM', 'daily · 11:00 AM']);
    // without Automation Studio on the page a click says where an automation opens
    document.querySelector('iframe').remove();
    find('block')[0].click();
    assert.deepEqual(sent, []);
    assert.ok(find('panel')[0].hasAttribute('open'));
    assert.deepEqual(texts('note'), ['Open Automation Studio first: the automation opens there.']);
});

/**
 * An account with automations that all run daily at 06:15, and one more at 07:00.
 *
 * @param {number} count how many run at 06:15
 * @returns {object} the account
 */
function crowd(count) {
    const names = Array.from(
        { length: count },
        (_, index) => `at six ${String(index).padStart(2, '0')}`,
    );
    const automations = Object.fromEntries(
        names.map((name) => [`${name}=`, { ...DAILY, id: `${name}=`, name }]),
    );
    automations['late='] = {
        ...DAILY,
        id: 'late=',
        name: 'late',
        scheduleObject: schedule('2026-12-14T07:00:00', 'FREQ=DAILY;INTERVAL=1'),
    };
    return {
        entries: Object.values(automations).map(({ id, name }) => entry(id, name)),
        automations,
    };
}

test('with more than ten scheduled automations the day and week count the runs per start time', async () => {
    const { say, find, texts, click, sent, goTo } = await shell(crowd(10), NOON);
    await say(APP);
    const thursday = find('column')[3];
    assert.deepEqual(blocks(thursday), ['10 runs', '1 run']);
    assert.ok(
        texts('line').includes(
            'The day and the week view count the runs per start time: the longer the bar, the more runs. Click a count to see the automations.',
        ),
    );
    // the first start time is in sight: the view scrolls to an hour above it
    assert.equal(
        Number(find('time')[0].dataset.firstTop).toFixed(2),
        ((6.25 / 24) * 100).toFixed(2),
    );
    // the month view still shows each automation
    // a day has room for the time
    click('view', 'Day');
    goTo('2026-12-17');
    assert.deepEqual(blocks(find('column')[0]), ['10 runs · 6:15 AM', '1 run · 7:00 AM']);
    click('view', 'Month');
    assert.ok(texts('chip').includes('6:15 AM at six 00'));
    // three lines a day, and the rest is one click away
    const cell = find('cell').find((each) => each.textContent.startsWith('17'));
    assert.equal(cell.querySelectorAll('.sfmc-ux-tools-calendar-chip').length, 3);
    const more = cell.querySelector('.sfmc-ux-tools-calendar-more');
    assert.equal(more.textContent, '+8 more');
    more.click();
    assert.deepEqual(texts('range'), ['Thursday, December 17, 2026']);
    // the day names the first automations beside the count
    const [busy] = find('names');
    assert.deepEqual(
        [...busy.children].map((name) => name.textContent),
        ['at six 00', 'at six 01', 'at six 02', 'at six 03', '+6 more'],
    );
    click('view', 'Month');
    assert.ok(texts('line').every((line) => !line.startsWith('The day and the week view count')));
    click('view', 'Week');
    // in one business unit a run of the list opens its automation
    find('column')[3].querySelector('.sfmc-ux-tools-calendar-block').click();
    const [line] = find('detail')[0].querySelectorAll('.sfmc-ux-tools-calendar-chip');
    assert.equal(line.textContent, 'at six 00');
    line.click();
    assert.deepEqual(
        sent.map(({ id }) => id),
        ['at six 00='],
    );
});

test('an automation that runs more often than once an hour is not counted per start time', async () => {
    const account = crowd(10);
    account.entries.push(entry('quarter=', 'quarter'));
    account.automations['quarter='] = QUARTER;
    const { say, find, texts } = await shell(account, NOON);
    await say(APP);
    assert.deepEqual(blocks(find('column')[3]), ['10 runs', '1 run']);
    assert.ok(
        texts('line').includes(
            'The day and the week view count the runs per start time: the longer the bar, the more runs. Click a count to see the automations. Automations that run more often than once an hour are not counted: they start all the time.',
        ),
    );
});

const percent = (text) => Number(text.replace('%', ''));
const scheduled = (name, start, rule) => ({
    id: `${name}=`,
    name,
    scheduleObject: schedule(start, rule),
});

test('the bars of a view have one scale, and start times that nearly touch keep the whole width', async () => {
    const account = crowd(20);
    const at = (name, time) => {
        account.entries.push(entry(`${name}=`, name));
        account.automations[`${name}=`] = {
            ...DAILY,
            id: `${name}=`,
            name,
            scheduleObject: schedule(`2026-12-14T${time}`, 'FREQ=DAILY;INTERVAL=1'),
        };
    };
    at('close', '06:17:00');
    for (const minute of ['00', '01', '02']) {
        at(`ten ${minute}`, `10:${minute}:00`);
    }
    const { say, find } = await shell(account, NOON);
    await say(APP);
    const drawn = [...find('column')[3].querySelectorAll('.sfmc-ux-tools-calendar-block')].map(
        (block) => ({
            start: block.title.split(': ', 1)[0],
            top: percent(block.style.top),
            width: percent(block.style.width),
            share: percent(block.querySelector('.sfmc-ux-tools-calendar-count-bar').style.width),
        }),
    );
    const [busy, close, , ...ten] = drawn;
    assert.deepEqual([busy.width, busy.share], [100, 100]);
    // 06:17 starts a line below 06:15
    assert.equal(close.width, 100);
    assert.equal((close.top - busy.top).toFixed(2), ((18 / 132 / 24) * 100).toFixed(2));
    // an earlier start time never stands below a later one
    const tops = drawn.map(({ top }) => top);
    assert.deepEqual(
        tops,
        tops.toSorted((a, b) => a - b),
    );
    assert.deepEqual(
        ten.map(({ start }) => start),
        ['10:00 AM', '10:01 AM', '10:02 AM'],
    );
    // three start times within two minutes stand side by side: their bars are as long as that
    // of any other single run
    assert.ok(ten.some(({ width }) => width < 100));
    for (const { width, share } of [close, ...ten]) {
        assert.equal(((width * share) / 100).toFixed(2), '5.00');
    }
});

test('on the day the clocks go back, no start time moves to another hour', async () => {
    const account = crowd(11);
    for (const name of ['02:55:00', '02:58:00']) {
        account.entries.push(entry(`${name}=`, name));
        account.automations[`${name}=`] = {
            ...DAILY,
            id: `${name}=`,
            name,
            scheduleObject: schedule(`2026-12-14T${name}`, 'FREQ=DAILY;INTERVAL=1'),
        };
    }
    const { say, find, goTo, click } = await shell(account, NOON);
    await say(APP);
    goTo('2027-10-31');
    click('view', 'Day');
    const [first, second] = find('block');
    assert.match(first.title, /^2:55 AM/);
    assert.match(second.title, /^2:58 AM/);
    assert.ok(percent(second.style.top) >= percent(first.style.top));
});

test('a run beside an automation that runs all day is as wide as the free space', async () => {
    const { say, find } = await shell(
        {
            entries: [...crowd(3).entries, entry('quarter=', 'quarter')],
            automations: { ...crowd(3).automations, 'quarter=': QUARTER },
        },
        NOON,
    );
    await say(APP);
    const wide = [...find('column')[3].querySelectorAll('.sfmc-ux-tools-calendar-block')].map(
        (block) => [block.textContent, block.style.left, block.style.width],
    );
    // three runs at 06:15 share the column with the block of the whole day; at 07:00 there is
    // only one
    assert.deepEqual(wide, [
        ['⚠ quarter · Every 5 minutes (288×)', '0%', '25%'],
        ['at six 00 · 6:15 AM', '25%', '25%'],
        ['at six 01 · 6:15 AM', '50%', '25%'],
        ['at six 02 · 6:15 AM', '75%', '25%'],
        ['late · 7:00 AM', '25%', '75%'],
    ]);
});

test('the month view lifts out what runs several times every day, and shows failed runs first', async () => {
    const all = [
        scheduled('hourly', '2026-11-01T00:30:00', 'FREQ=HOURLY;INTERVAL=1'),
        scheduled('new hourly', '2026-12-10T00:30:00', 'FREQ=HOURLY;INTERVAL=1'),
        ...['a', 'b', 'c', 'd'].map((name) =>
            scheduled(name, '2026-11-01T06:15:00', 'FREQ=DAILY;INTERVAL=1'),
        ),
        scheduled('evening', '2026-11-01T20:00:00', 'FREQ=DAILY;INTERVAL=1'),
    ];
    const { say, find, click, settle } = await shell(
        {
            entries: all.map(({ id, name }) => entry(id, name)),
            automations: Object.fromEntries(all.map((each) => [each.id, each])),
            runs: {
                'evening=': [
                    run(
                        '2026-12-14T19:00:00Z',
                        '2026-12-14T19:01:00Z',
                        '2026-12-14T19:00:00Z',
                        'Error',
                    ),
                ],
            },
        },
        NOON,
    );
    await say(APP);
    click('view', 'Month');
    await settle();
    // it runs on every day of the month; the one that began on a day of it stays in its days
    assert.equal(find('every-day')[0].textContent, 'Several times every day:hourly · Every hour');
    const lines = (day) =>
        [...find('cell').find((cell) => cell.textContent.startsWith(day)).children].map(
            (line) => line.textContent,
        );
    assert.deepEqual(lines('17'), ['17', '24× new hourly', '6:15 AM a', '6:15 AM b', '+3 more']);
    assert.deepEqual(lines('14'), ['141 failed', '8:00 PM evening · Error']);
    assert.equal(find('badge').length, 1);
    assert.equal(find('badge')[0].title, '1 run did not complete on this day.');
});

test('ten scheduled automations are still drawn one by one', async () => {
    const { say, find } = await shell(crowd(9), NOON);
    await say(APP);
    const texts = blocks(find('column')[3]);
    assert.equal(texts.length, 10);
    assert.ok(texts.includes('at six 00 · 6:15 AM'));
    assert.equal(find('is-count').length, 0);
    // without system automations there is nothing to tick
    assert.ok(find('filter-unit').every((label) => label.hidden));
});

test('system automations that are hidden do not make the calendar count', async () => {
    const account = crowd(11);
    account.entries = account.entries.map((each) =>
        each.name.startsWith('at six')
            ? { ...each, processes: [{ workerCounts: [{ objectTypeId: 425 }] }] }
            : each,
    );
    const { say, find, click } = await shell(account, NOON);
    await say(APP);
    assert.ok(find('is-count').length > 0);
    const [tick] = find('filter-unit');
    assert.ok(!tick.hidden);
    tick.querySelector('input').click();
    assert.equal(find('is-count').length, 0);
    assert.deepEqual(blocks(find('column')[3]), ['late · 7:00 AM']);
    // the line below counts only what is drawn
    assert.match(find('line')[0].textContent, /^1 of 12 automations have an active schedule/);
    click('view', 'Month');
    assert.ok(find('chip').every((chip) => chip.textContent === '7:00 AM late'));
});

test('a start time with more than ten runs is marked', async () => {
    const { say, find } = await shell(crowd(11), NOON);
    await say(APP);
    const [busy, calm] = find('column')[3].querySelectorAll('.sfmc-ux-tools-calendar-block');
    assert.equal(busy.textContent, '⚠ 11 runs');
    assert.ok(busy.classList.contains('sfmc-ux-tools-calendar-is-busy'));
    assert.match(busy.title, /\n⚠ More than 10 automations start at this time\.\n/);
    assert.equal(calm.textContent, '1 run');
    assert.ok(!calm.classList.contains('sfmc-ux-tools-calendar-is-busy'));
});
