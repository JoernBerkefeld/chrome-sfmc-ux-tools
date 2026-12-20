import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const zonesScript = read('../src/automation-schedule-zones.js');
const ruleScript = read('../src/automation-schedule-rule.js');
const script = read('../src/automation-schedule.js');
// the texts, as the build ships them: the first script of the manifest entries
// the texts as in a frame of the Marketing Cloud page, which writes the language: jsdom lets nobody
// replace window.top, so the script gets it under its own name
const textScript = `((top) => {
${read('../dist/extension/text.js')}
})({});`;
const german = JSON.parse(read('../dist/extension/lang/de.json'));
const manifest = JSON.parse(read('../src/manifest.json'));
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const LINE = '.sfmc-ux-tools-automation-schedule';
const BERLIN = 'Europe/Berlin';
const USER_ZONE = '(GMT+01:00) Amsterdam, Berlin, Bern, Rome, Stockholm, Vienna *';
// when the schedules below were read on a live account
const NOW = Date.parse('2026-12-13T22:38:16Z');
// Automation Studio's zones as mcdev lists them, with the distance from UTC Marketing Cloud's own
// list of time zones names for each
const LABELLED = {
    'Afghanistan Standard Time': '+04:30',
    'Alaskan Standard Time': '-09:00',
    'Arab Standard Time': '+03:00',
    'Arabian Standard Time': '+04:00',
    'Arabic Standard Time': '+03:00',
    'Argentina Standard Time': '-03:00',
    'Atlantic Standard Time': '-04:00',
    'AUS Central Standard Time': '+09:30',
    'AUS Eastern Standard Time': '+10:00',
    'Azerbaijan Standard Time': '+04:00',
    'Azores Standard Time': '-01:00',
    'Canada Central Standard Time': '-06:00',
    'Cape Verde Standard Time': '-01:00',
    'Caucasus Standard Time': '+04:00',
    'Cen. Australia Standard Time': '+09:30',
    'Central America Standard Time': '-06:00',
    'Central Asia Standard Time': '+06:00',
    'Central Brazilian Standard Time': '-04:00',
    'Central Europe Standard Time': '+01:00',
    'Central European Standard Time': '+01:00',
    'Central Pacific Standard Time': '+11:00',
    'Central Standard Time': '-06:00',
    'Central Standard Time (Mexico)': '-06:00',
    'Central Standard Time (no DST)': '-06:00',
    'China Standard Time': '+08:00',
    'Dateline Standard Time': '-12:00',
    'E. Africa Standard Time': '+03:00',
    'E. Australia Standard Time': '+10:00',
    'E. Europe Standard Time': '+02:00',
    'E. South America Standard Time': '-03:00',
    'Eastern Standard Time': '-05:00',
    'Egypt Standard Time': '+02:00',
    'Ekaterinburg Standard Time': '+05:00',
    'Fiji Standard Time': '+12:00',
    'FLE Standard Time': '+02:00',
    'Georgian Standard Time': '+03:00',
    'GMT Standard Time': '+00:00',
    'Greenland Standard Time': '-03:00',
    'Greenwich Standard Time': '+00:00',
    'GTB Standard Time': '+02:00',
    'Hawaiian Standard Time': '-10:00',
    'India Standard Time': '+05:30',
    'Iran Standard Time': '+03:30',
    'Israel Standard Time': '+02:00',
    'Jordan Standard Time': '+02:00',
    'Korea Standard Time': '+09:00',
    'Mauritius Standard Time': '+04:00',
    'Mid-Atlantic Standard Time': '-02:00',
    'Middle East Standard Time': '+02:00',
    'Montevideo Standard Time': '-03:00',
    'Morocco Standard Time': '+00:00',
    'Mountain Standard Time': '-07:00',
    'Mountain Standard Time (Mexico)': '-07:00',
    'Myanmar Standard Time': '+06:30',
    'N. Central Asia Standard Time': '+06:00',
    'Namibia Standard Time': '+02:00',
    'Nepal Standard Time': '+05:45',
    'New Zealand Standard Time': '+12:00',
    'Newfoundland Standard Time': '-03:30',
    'North Asia East Standard Time': '+08:00',
    'North Asia Standard Time': '+07:00',
    'Pacific SA Standard Time': '-04:00',
    'Pacific Standard Time': '-08:00',
    'Pacific Standard Time (Mexico)': '-08:00',
    'Pakistan Standard Time': '+05:00',
    'Romance Standard Time': '+01:00',
    'Russian Standard Time': '+03:00',
    'SA Pacific Standard Time': '-05:00',
    'SA Western Standard Time': '-04:00',
    'Samoa Standard Time': '-11:00',
    'SE Asia Standard Time': '+07:00',
    'Singapore Standard Time': '+08:00',
    'South Africa Standard Time': '+02:00',
    'Sri Lanka Standard Time': '+05:30',
    'Taipei Standard Time': '+08:00',
    'Tasmania Standard Time': '+10:00',
    'Tokyo Standard Time': '+09:00',
    'Tonga Standard Time': '+13:00',
    'US Eastern Standard Time': '-05:00',
    'US Mountain Standard Time': '-07:00',
    'Venezuela Standard Time': '-04:30',
    'Vladivostok Standard Time': '+10:00',
    'W. Australia Standard Time': '+08:00',
    'W. Central Africa Standard Time': '+01:00',
    'W. Europe Standard Time': '+01:00',
    'West Asia Standard Time': '+05:00',
    'West Pacific Standard Time': '+10:00',
    'Yakutsk Standard Time': '+09:00',
};
// zones whose clocks were set differently by law after Marketing Cloud's list was written
const MOVED_SINCE = new Set([
    'Georgian Standard Time',
    'Greenland Standard Time',
    'Jordan Standard Time',
    'N. Central Asia Standard Time',
    'Samoa Standard Time',
    'Venezuela Standard Time',
]);
// the four test automations with active schedules, as their own page read them on a live account
// (2026-12-13), and two that were paused
const DAILY = {
    scheduledTime: '2026-12-14T05:15:00Z',
    scheduleObject: {
        startDate: '2026-12-14T06:15:00',
        iCalRecur: 'FREQ=DAILY;UNTIL=20790606;INTERVAL=1',
        timeZone: 'W. Europe Standard Time',
        scheduleStatus: 'active',
        description: 'Will run every day, effective 14/12/2026 at 06:15 AM through 05 June 2079',
    },
};
const HOURLY = {
    scheduledTime: '2026-12-13T23:30:00Z',
    scheduleObject: {
        startDate: '2026-12-13T00:30:00',
        iCalRecur: 'FREQ=HOURLY;UNTIL=20790606;INTERVAL=1',
        timeZone: 'W. Europe Standard Time',
        scheduleStatus: 'active',
        description: 'Will run every hour, effective 13/12/2026 at 12:30 AM through 05 June 2079',
    },
};
const WEEKLY = {
    scheduledTime: '2026-12-14T14:00:00Z',
    scheduleObject: {
        startDate: '2026-12-14T09:00:00',
        iCalRecur: 'FREQ=WEEKLY;UNTIL=20790606;INTERVAL=2;BYDAY=MO,TH',
        timeZone: 'Eastern Standard Time',
        scheduleStatus: 'active',
        description:
            'Will run every 2 weeks on Monday, Thursday, effective 14/12/2026 at 03:00 PM through 06 June 2079',
    },
};
const MONTHLY = {
    scheduledTime: '2026-12-31T12:30:00Z',
    scheduleObject: {
        startDate: '2026-12-31T23:30:00',
        iCalRecur: 'FREQ=MONTHLY;COUNT=24;INTERVAL=1;BYMONTHDAY=31',
        timeZone: 'AUS Eastern Standard Time',
        scheduleStatus: 'active',
        description:
            'Will run on 31 of every 1 month(s), effective 31/12/2026 at 01:30 PM and will occur 24 time(s)',
    },
};
const PAUSED_HOURLY = {
    scheduleObject: {
        startDate: '2026-12-03T06:00:00',
        iCalRecur: 'FREQ=HOURLY;UNTIL=20790606T060000;INTERVAL=1',
        timeZone: 'W. Europe Standard Time',
        scheduleStatus: 'paused',
        description: 'Will run every hour, effective 03/12/2026 at 06:00 AM through 06 June 2079',
    },
};
const PAUSED_ONCE = {
    scheduleObject: {
        startDate: '2020-08-21T22:00:00',
        iCalRecur: 'FREQ=DAILY;COUNT=1;INTERVAL=1',
        timeZone: 'W. Europe Standard Time',
        scheduleStatus: 'paused',
    },
};
const UNSCHEDULED = { name: 'no schedule' };
// far enough ahead that it is a next run whenever the tests run
const LATER = { ...DAILY, scheduledTime: '2099-06-01T04:15:00Z' };
const USER = { timeZone: { id: 5, name: USER_ZONE, key: 'W. Europe Standard Time' } };
const ID = 'Nl9ibG1JelpZazIzTzMwNmhiLWw1ZzoyNTow';
const OTHER = 'Ym9LVjN4RWVLMEtuZXZwZUJjdzlHUToyNTow';
const PLAIN = 'Y1haeUZabU1la0N2MWNxQzVIQ09QQToyNTow';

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
 * Loads the time zones and the rules the way a page does.
 *
 * @returns {{zones: object, rules: object}} what the two scripts offer
 */
function load() {
    const { window } = new JSDOM('', { runScripts: 'outside-only' });
    withTexts(window);
    window.eval(zonesScript);
    window.eval(ruleScript);
    return { zones: window.sfmcUxToolsAutomationZones, rules: window.sfmcUxToolsAutomationRule };
}

/**
 * A point in time, from what the clocks show in UTC.
 *
 * @param {string} text for example 2027-03-28T00:30
 * @returns {number} milliseconds
 */
const utc = (text) => Date.parse(`${text}:00Z`);
const byName = (a, b) => a.localeCompare(b);

/**
 * A paused schedule that starts late in the evening: 23:00 on Monday in New York is 05:00 on
 * Tuesday in Berlin.
 *
 * @param {string} rule its rule
 * @param {string} [timeZone] its time zone
 * @returns {object} the automation
 */
const late = (rule, timeZone = 'Eastern Standard Time') => ({
    scheduleObject: {
        startDate: '2026-12-14T23:00:00',
        iCalRecur: rule,
        timeZone,
        scheduleStatus: 'paused',
    },
});

/**
 * A distance from UTC as Marketing Cloud's list of time zones writes it.
 *
 * @param {number} distance in minutes
 * @returns {string} for example +05:30
 */
function label(distance) {
    const sign = distance < 0 ? '-' : '+';
    const size = Math.abs(distance);
    return `${sign}${String(Math.floor(size / 60)).padStart(2, '0')}:${String(size % 60).padStart(2, '0')}`;
}

/**
 * A schedule whose time zone is not one of Automation Studio's.
 *
 * @param {object} automation the automation
 * @returns {object} the same in another zone
 */
const elsewhere = (automation) => ({
    ...automation,
    scheduleObject: { ...automation.scheduleObject, timeZone: 'Atlantis Standard Time' },
});

/**
 * A row of Automation Studio's list, as read on a live account (2026-12-13).
 *
 * @param {string} id the automation
 * @param {string} name its name
 * @param {string} [description] its description
 * @returns {string} the row
 */
const row = (id, name, description = '') =>
    `<tr><td class="overviewName" style="width: 241px;"><a href="#Instance/${id}" data-original-title="" title="">${name}</a> ` +
    (description && `<div class="description">${description}</div> `) +
    '</td><td class="progressColumn"><div class="track"></div></td><td>Dec 3, 2026 12:32 AM</td></tr>';

/**
 * Automation Studio's list with the script running in it.
 *
 * @param {string[]} rows the rows of the list
 * @param {object} [options] what Marketing Cloud answers
 * @param {Object.<string, object>} [options.automations] the automations by id; a missing one fails
 * @param {object} [options.user] the user; none fails
 * @param {string} [options.language] the language of the Marketing Cloud user, see withTexts()
 * @returns {Promise.<{document: Document, asked: string[], fill: (rows: string[]) => Promise.<void>}>} the page, what was asked, and a way to fill the list again
 */
async function page(rows, { automations = {}, user = USER, language } = {}) {
    const { window } = new JSDOM(
        '<div class="repeater-list"><table><tbody></tbody></table></div>',
        {
            runScripts: 'outside-only',
            url: 'https://mc.s7.marketingcloudapps.com/AutomationStudioFuel3/',
        },
    );
    const asked = [];
    const API = '/AutomationStudioFuel3/fuelapi/legacy/v1/beta/';
    window.fetch = async (address) => {
        asked.push(address.slice(API.length));
        const id = decodeURIComponent(address.slice(address.lastIndexOf('/') + 1));
        const answer = address.endsWith('/@me') ? user : automations[id];
        return answer
            ? { ok: true, json: async () => structuredClone(answer) }
            : { ok: false, json: async () => ({}) };
    };
    const fill = async (html) => {
        window.document.querySelector('tbody').innerHTML = html.join('');
        await tick();
        await tick();
    };
    withTexts(window, language);
    window.eval(zonesScript);
    window.eval(ruleScript);
    window.eval(script);
    await fill(rows);
    return { document: window.document, asked, fill };
}

/**
 * The schedule lines a page shows.
 *
 * @param {Document} document the page
 * @returns {string[]} their texts
 */
const lines = (document) => [...document.querySelectorAll(LINE)].map((line) => line.textContent);

test('every time zone of Automation Studio is one the browser knows', () => {
    const { zones } = load();
    assert.deepEqual([...zones.names].toSorted(byName), Object.keys(LABELLED).toSorted(byName));
    for (const name of zones.names) {
        assert.ok(zones.zoneOf(name), name);
    }
    assert.equal(zones.zoneOf('Atlantis Standard Time'), undefined);
    assert.equal(zones.zoneOf(), undefined);
});

test("each zone is as far from UTC in winter as Marketing Cloud's list says", () => {
    const { zones } = load();
    const minutes = (time, zone) => {
        const { year, month, day, hour, minute } = zones.wall(time, zone);
        return (Date.UTC(year, month - 1, day, hour, minute) - time) / 60_000;
    };
    const moved = [];
    for (const [name, labelled] of Object.entries(LABELLED)) {
        const zone = zones.zoneOf(name);
        // winter is January in the north and July in the south: the smaller distance of the two
        const winter = Math.min(
            minutes(utc('2027-01-15T12:00'), zone),
            minutes(utc('2027-07-15T12:00'), zone),
        );
        if (label(winter) !== labelled) {
            moved.push(name);
        }
    }
    assert.deepEqual(moved.toSorted(byName), [...MOVED_SINCE].toSorted(byName));
});

test('a wall-clock time becomes the right point in time over both clock changes of 2027', () => {
    const { zones } = load();
    const at = (text) => zones.instant(zones.read(text), BERLIN);
    assert.equal(at('2027-03-28T01:30:00'), utc('2027-03-28T00:30'));
    assert.equal(at('2027-03-28T03:30:00'), utc('2027-03-28T01:30'));
    // the clocks skip 02:30 that night: it is taken as the 03:30 they show instead
    assert.equal(at('2027-03-28T02:30:00'), utc('2027-03-28T01:30'));
    assert.equal(at('2027-10-31T01:30:00'), utc('2027-10-30T23:30'));
    assert.equal(at('2027-10-31T03:30:00'), utc('2027-10-31T02:30'));
    assert.equal(at('2027-06-15T06:00'), utc('2027-06-15T04:00'));
});

test('zones without daylight saving and south of the equator', () => {
    const { zones } = load();
    const server = zones.zoneOf('Central Standard Time (no DST)');
    assert.equal(zones.instant(zones.read('2027-07-01T06:00:00'), server), utc('2027-07-01T12:00'));
    assert.equal(zones.instant(zones.read('2027-01-01T06:00:00'), server), utc('2027-01-01T12:00'));
    const sydney = zones.zoneOf('AUS Eastern Standard Time');
    assert.equal(zones.instant(zones.read('2027-01-15T12:00:00'), sydney), utc('2027-01-15T01:00'));
    assert.equal(zones.instant(zones.read('2027-07-15T12:00:00'), sydney), utc('2027-07-15T02:00'));
});

test("dates and times are written as Automation Studio's column Last Run writes them", () => {
    const { zones } = load();
    assert.equal(zones.dateTime(utc('2026-12-14T05:15'), BERLIN), 'Dec 14, 2026 6:15 AM');
    assert.equal(zones.dateTime(utc('2026-12-13T23:30'), BERLIN), 'Dec 14, 2026 12:30 AM');
    assert.equal(zones.timeOfDay(utc('2026-06-01T10:00'), BERLIN), '12:00 PM');
    assert.equal(zones.timeOfDay(utc('2026-06-01T21:05'), BERLIN), '11:05 PM');
    assert.equal(
        zones.timeOfDay(utc('2026-06-01T21:05') + 7000, BERLIN, undefined, true),
        '11:05:07 PM',
    );
    assert.equal(
        zones.timeOfDay(utc('2026-06-01T21:05') + 7000, BERLIN, 'en-GB', true),
        '23:05:07',
    );
    assert.equal(zones.read('yesterday'), undefined);
    assert.equal(zones.read(), undefined);
});

test('a recurrence rule is read part by part', () => {
    const { rules } = load();
    const parse = (text) => structuredClone(rules.parse(text));
    assert.deepEqual(parse('FREQ=HOURLY;UNTIL=20790606T060000;INTERVAL=1'), {
        freq: 'HOURLY',
        interval: 1,
        until: '20790606T060000',
    });
    assert.deepEqual(parse('FREQ=WEEKLY;UNTIL=20790606;INTERVAL=2;BYDAY=MO,TH'), {
        freq: 'WEEKLY',
        interval: 2,
        until: '20790606',
        byDay: ['MO', 'TH'],
    });
    assert.deepEqual(parse('FREQ=MONTHLY;COUNT=24;INTERVAL=1;BYMONTHDAY=31'), {
        freq: 'MONTHLY',
        interval: 1,
        count: 24,
        byMonthDay: [31],
    });
    assert.deepEqual(parse('FREQ=MINUTELY;COUNT=262980;INTERVAL=15'), {
        freq: 'MINUTELY',
        interval: 15,
        count: 262_980,
    });
    assert.deepEqual(parse('FREQ=DAILY'), { freq: 'DAILY', interval: 1 });
});

test('a rule with a part that is not understood is not read at all', () => {
    const { rules } = load();
    for (const text of [
        undefined,
        '',
        'INTERVAL=1',
        'FREQ=YEARLY;INTERVAL=1',
        'FREQ=MONTHLY;BYDAY=MO;BYSETPOS=1',
        'FREQ=MONTHLY;BYDAY=MO',
        'FREQ=WEEKLY;BYMONTHDAY=1',
        'FREQ=WEEKLY;BYDAY=1MO',
        'FREQ=MONTHLY;BYMONTHDAY=-1',
        'FREQ=MONTHLY;BYMONTHDAY=32',
        'FREQ=DAILY;INTERVAL=0',
        'FREQ=DAILY;COUNT=many',
        'FREQ=DAILY;UNTIL=tomorrow',
        'FREQ=DAILY;FREQ=HOURLY',
        'FREQ=DAILY;INTERVAL=1;INTERVAL=2',
        'FREQ',
    ]) {
        assert.equal(rules.parse(text), undefined, String(text));
    }
});

test('how often a rule runs, in a few words', () => {
    const { rules } = load();
    const words = (text) => rules.cadence(rules.parse(text));
    assert.equal(words('FREQ=MINUTELY;INTERVAL=1'), 'Every minute');
    assert.equal(words('FREQ=MINUTELY;INTERVAL=15'), 'Every 15 minutes');
    assert.equal(words('FREQ=HOURLY;INTERVAL=1'), 'Every hour');
    assert.equal(words('FREQ=HOURLY;INTERVAL=24'), 'Every 24 hours');
    assert.equal(words('FREQ=DAILY;INTERVAL=1'), 'Daily');
    assert.equal(words('FREQ=DAILY;INTERVAL=3'), 'Every 3 days');
    assert.equal(words('FREQ=WEEKLY;INTERVAL=1;BYDAY=MO'), 'Weekly on Mon');
    assert.equal(words('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH'), 'Every 2 weeks on Mon, Thu');
    assert.equal(words('FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=1'), 'Every 2 months on day 1');
    assert.equal(words('FREQ=MONTHLY;INTERVAL=1;BYMONTHDAY=1,15'), 'Monthly on days 1, 15');
    assert.equal(words('FREQ=DAILY;COUNT=1;INTERVAL=1'), 'Once');
});

test('the line for each schedule read on a live account', () => {
    const { zones, rules } = load();
    const context = { zones, zone: BERLIN, zoneLabel: USER_ZONE, now: NOW };
    const text = (automation) => rules.describe(automation, context)?.text;
    assert.equal(text(DAILY), 'Daily at 6:15 AM · next Dec 14, 2026 6:15 AM');
    assert.equal(text(HOURLY), 'Every hour · next Dec 14, 2026 12:30 AM');
    // 09:00 in New York and 23:30 in Sydney, in the user's Berlin time
    assert.equal(text(WEEKLY), 'Every 2 weeks on Mon, Thu at 3:00 PM · next Dec 14, 2026 3:00 PM');
    assert.equal(text(MONTHLY), 'Monthly on day 31 at 1:30 PM · next Dec 31, 2026 1:30 PM');
    assert.equal(text(PAUSED_HOURLY), 'Paused · Every hour');
    assert.equal(text(PAUSED_ONCE), 'Paused · Once · Aug 21, 2020 10:00 PM');
});

test("days of the week are named as the reader's calendar has them", () => {
    const { zones, rules } = load();
    const context = { zones, zone: BERLIN, zoneLabel: USER_ZONE, now: NOW };
    const text = (automation) => rules.describe(automation, context).text;
    assert.equal(text(late('FREQ=WEEKLY;BYDAY=MO')), 'Paused · Weekly on Tue at 5:00 AM');
    assert.equal(text(late('FREQ=WEEKLY;BYDAY=SU,WE')), 'Paused · Weekly on Mon, Thu at 5:00 AM');
    assert.equal(
        text(late('FREQ=MONTHLY;BYMONTHDAY=31')),
        "Paused · Monthly on day 31 (in the schedule's time zone) at 5:00 AM",
    );
    // 23:00 on Monday in Berlin is still Monday in Berlin
    assert.equal(
        text(late('FREQ=WEEKLY;BYDAY=MO', 'W. Europe Standard Time')),
        'Paused · Weekly on Mon at 11:00 PM',
    );
    // 01:00 on Monday in Sydney is 15:00 on Sunday in Berlin
    const early = late('FREQ=WEEKLY;BYDAY=MO', 'AUS Eastern Standard Time');
    early.scheduleObject.startDate = '2026-12-14T01:00:00';
    assert.equal(text(early), 'Paused · Weekly on Sun at 3:00 PM');
});

test('a next run is only shown while the schedule is active and the run is ahead', () => {
    const { zones, rules } = load();
    const context = { zones, zone: BERLIN, zoneLabel: USER_ZONE, now: NOW };
    const text = (automation) => rules.describe(automation, context)?.text;
    assert.equal(text({ ...DAILY, scheduledTime: '2026-12-13T05:15:00Z' }), 'Daily at 6:15 AM');
    assert.equal(text({ scheduleObject: DAILY.scheduleObject }), 'Daily at 6:15 AM');
    assert.equal(
        text({
            scheduledTime: DAILY.scheduledTime,
            scheduleObject: { ...DAILY.scheduleObject, scheduleStatus: 'paused' },
        }),
        'Paused · Daily at 6:15 AM',
    );
});

test('an automation without a schedule gets no line', () => {
    const { zones, rules } = load();
    const context = { zones, zone: BERLIN, zoneLabel: USER_ZONE, now: NOW };
    assert.equal(rules.describe(UNSCHEDULED, context), undefined);
    assert.equal(rules.describe(undefined, context), undefined);
    assert.equal(
        rules.describe(
            { scheduleObject: { ...DAILY.scheduleObject, scheduleStatus: 'none' } },
            context,
        ),
        undefined,
    );
    assert.equal(
        rules.describe({ scheduleObject: { scheduleStatus: 'active' } }, context),
        undefined,
    );
});

test("a rule that is not understood shows Marketing Cloud's own sentence", () => {
    const { zones, rules } = load();
    const context = { zones, zone: BERLIN, zoneLabel: USER_ZONE, now: NOW };
    const odd = {
        ...DAILY,
        scheduleObject: { ...DAILY.scheduleObject, iCalRecur: 'FREQ=MONTHLY;BYDAY=MO;BYSETPOS=1' },
    };
    assert.equal(
        rules.describe(odd, context).text,
        `${DAILY.scheduleObject.description} · next Dec 14, 2026 6:15 AM`,
    );
    odd.scheduleObject.description = undefined;
    assert.equal(rules.describe(odd, context).text, 'Scheduled · next Dec 14, 2026 6:15 AM');
});

test('a schedule in a time zone that is not known here shows no time of day of its own', () => {
    const { zones, rules } = load();
    const context = { zones, zone: BERLIN, zoneLabel: USER_ZONE, now: NOW };
    assert.equal(
        rules.describe(elsewhere(DAILY), context).text,
        'Daily · next Dec 14, 2026 6:15 AM',
    );
    assert.equal(rules.describe(elsewhere(PAUSED_ONCE), context).text, 'Paused · Once');
});

test('the mouse-over names the sentence, the rule, both time zones and who added the line', () => {
    const { zones, rules } = load();
    const { hover } = rules.describe(WEEKLY, {
        zones,
        zone: BERLIN,
        zoneLabel: USER_ZONE,
        now: NOW,
    });
    assert.deepEqual(hover.split('\n'), [
        WEEKLY.scheduleObject.description,
        'Rule: FREQ=WEEKLY;UNTIL=20790606;INTERVAL=2;BYDAY=MO,TH',
        'Time zone of the schedule: Eastern Standard Time',
        `Times shown in: ${USER_ZONE}`,
        'SFMC UX Tools: added this line. The next run is the one Marketing Cloud itself plans.',
    ]);
});

test('the list gets a line under each scheduled automation, and only there', async () => {
    const { document, asked } = await page(
        [
            row(ID, 'JourneyTools_NotSent', 'Copies the skipped sends'),
            row(OTHER, 'calProbe_daily'),
            row(PLAIN, 'never scheduled', 'no schedule'),
        ],
        { automations: { [ID]: PAUSED_HOURLY, [OTHER]: LATER, [PLAIN]: UNSCHEDULED } },
    );
    assert.deepEqual(lines(document), [
        'Paused · Every hour',
        'Daily at 6:15 AM · next Jun 1, 2099 6:15 AM',
    ]);
    const [first, second] = document.querySelectorAll(LINE);
    // under the description where there is one, else under the name
    assert.equal(first.previousElementSibling.className, 'description');
    assert.equal(second.previousElementSibling.tagName, 'A');
    assert.ok(first.title.includes('Rule: FREQ=HOURLY'));
    assert.ok(first.querySelector('.sfmc-ux-tools-automation-schedule-icon'));
    assert.deepEqual(
        asked.toSorted(byName),
        [
            `bulk/automations/automation/definition/${ID}`,
            `bulk/automations/automation/definition/${OTHER}`,
            `bulk/automations/automation/definition/${PLAIN}`,
            'organization/user/@me',
        ].toSorted(byName),
    );
});

test('a list that is filled again shows the lines again without asking again', async () => {
    const rows = [row(ID, 'JourneyTools_NotSent', 'Copies the skipped sends'), row(OTHER, 'daily')];
    const { document, asked, fill } = await page(rows, {
        automations: { [ID]: PAUSED_HOURLY, [OTHER]: LATER },
    });
    const before = asked.length;
    await fill(rows.toReversed());
    assert.deepEqual(lines(document), [
        'Daily at 6:15 AM · next Jun 1, 2099 6:15 AM',
        'Paused · Every hour',
    ]);
    assert.equal(asked.length, before);
    assert.equal(document.querySelectorAll(LINE).length, 2);
});

test("a row that shows another automation now gets that one's line", async () => {
    const { document } = await page([row(ID, 'JourneyTools_NotSent')], {
        automations: { [ID]: PAUSED_HOURLY, [OTHER]: LATER, [PLAIN]: UNSCHEDULED },
    });
    const link = document.querySelector('td.overviewName a');
    link.setAttribute('href', `#Instance/${OTHER}`);
    document.querySelector('tbody').append(document.createElement('tr'));
    await tick();
    await tick();
    assert.deepEqual(lines(document), ['Daily at 6:15 AM · next Jun 1, 2099 6:15 AM']);
    link.setAttribute('href', `#Instance/${PLAIN}`);
    document.querySelector('tbody').append(document.createElement('tr'));
    await tick();
    await tick();
    assert.deepEqual(lines(document), []);
});

test("without the user's time zone the times are in the browser's, and the mouse-over says so", async () => {
    const { document } = await page([row(OTHER, 'daily')], {
        automations: { [OTHER]: LATER },
        user: null,
    });
    const [line] = document.querySelectorAll(LINE);
    assert.match(line.textContent, /^Daily at \d{1,2}:\d{2} [AP]M · next /);
    assert.ok(line.title.includes("Times shown in: your browser's time zone"));
});

test('in German, the schedule lines and their mouse-overs are in German', async () => {
    const rows = [row(ID, 'JourneyTools_NotSent', 'Copies the skipped sends'), row(OTHER, 'daily')];
    const { document, fill } = await page(rows, {
        automations: { [ID]: PAUSED_HOURLY, [OTHER]: LATER },
        language: 'de-DE',
    });
    await fill(rows);
    assert.deepEqual(lines(document), [
        'Pausiert · Jede Stunde',
        'Täglich um 6:15 AM · nächste Ausführung Jun 1, 2099 6:15 AM',
    ]);
    const [first] = document.querySelectorAll(LINE);
    assert.ok(first.title.includes('Regel: FREQ=HOURLY'));
    assert.ok(first.title.includes('SFMC UX Tools: hat diese Zeile hinzugefügt.'));
});

test('after another page of Automation Studio was open, the automations are read again', async () => {
    const automations = { [OTHER]: LATER };
    const { document, asked, fill } = await page([row(OTHER, 'daily')], { automations });
    automations[OTHER] = {
        scheduleObject: { ...LATER.scheduleObject, scheduleStatus: 'paused' },
    };
    document.defaultView.dispatchEvent(new document.defaultView.Event('hashchange'));
    await fill([row(OTHER, 'daily')]);
    assert.deepEqual(lines(document), ['Paused · Daily at 6:15 AM']);
    assert.equal(asked.filter((path) => path.endsWith('/@me')).length, 1);
    assert.equal(asked.length, 3);
});

test('dates are rewritten only from the way Automation Studio writes them', () => {
    const { zones } = load();
    assert.equal(zones.rewrite(' Dec 14, 2026 6:03 PM ', 'en-GB'), '14 Dec 2026, 18:03');
    assert.equal(zones.rewrite('Jan 3, 2027 12:05 AM', 'de-DE'), '03.01.2027, 00:05');
    assert.equal(zones.rewrite('Jan 3, 2027 12:05 PM', 'en-GB'), '3 Jan 2027, 12:05');
    // nothing for what is no such date, was rewritten already, or has no known locale
    assert.equal(zones.rewrite('14 Dec 2026, 18:03', 'en-GB'), undefined);
    assert.equal(zones.rewrite('Never', 'en-GB'), undefined);
    assert.equal(zones.rewrite('Dec 14, 2026 6:03 PM'), undefined);
    assert.equal(zones.rewrite('Dec 14, 2026 6:03 PM', 'nonsense locale'), undefined);
});

const lastRun = (text) =>
    `<tr><td class="sorted"><div class="lastActionCell"> <div class="dateRow"> ${text} </div> <div class="statusRow"> <span class="fuelux-icon fuelux-icon-success"></span>Completed </div> </div></td></tr>`;

test('the column Last Run and the schedule line follow the locale of the user', async () => {
    const automations = { [OTHER]: LATER };
    const { document, fill } = await page(
        [row(OTHER, 'daily'), lastRun('Dec 14, 2026 6:03 PM'), lastRun('')],
        { automations, user: { ...USER, locale: 'en-GB' } },
    );
    const dates = () => [...document.querySelectorAll('.dateRow')];
    assert.deepEqual(
        dates().map((cell) => cell.textContent.trim()),
        ['14 Dec 2026, 18:03', ''],
    );
    assert.equal(
        dates()[0].title,
        'SFMC UX Tools: wrote this date the way your Marketing Cloud user is set up. Marketing Cloud wrote: Dec 14, 2026 6:03 PM',
    );
    assert.equal(dates()[1].title, '');
    assert.match(lines(document)[0], /^Daily at 06:15/);
    // the list is drawn again with Marketing Cloud's own text
    await fill([lastRun('Dec 15, 2026 7:00 AM')]);
    assert.deepEqual(
        dates().map((cell) => cell.textContent),
        ['15 Dec 2026, 07:00'],
    );
});

test('without a locale of the user the column Last Run stays as it is', async () => {
    const { document } = await page([lastRun('Dec 14, 2026 6:03 PM')]);
    const [cell] = document.querySelectorAll('.dateRow');
    assert.equal(cell.textContent, ' Dec 14, 2026 6:03 PM ');
    assert.equal(cell.title, '');
});

test('an automation that cannot be read gets no line, and the others keep theirs', async () => {
    const { document } = await page([row(ID, 'unreadable'), row(OTHER, 'daily')], {
        automations: { [OTHER]: LATER },
    });
    assert.deepEqual(lines(document), ['Daily at 6:15 AM · next Jun 1, 2099 6:15 AM']);
});

test('the manifest runs the three scripts in Automation Studio, the rules first', () => {
    const entry = manifest.content_scripts.find(({ js }) => js.includes('automation-schedule.js'));
    assert.deepEqual(entry.matches, ['https://*.marketingcloudapps.com/AutomationStudioFuel3/*']);
    assert.deepEqual(entry.js, [
        'text.js',
        'automation-schedule-zones.js',
        'automation-schedule-rule.js',
        'automation-schedule.js',
    ]);
    assert.deepEqual(entry.css, ['automation-schedule.css']);
    assert.equal(entry.all_frames, true);
    assert.equal(entry.world, undefined);
});
