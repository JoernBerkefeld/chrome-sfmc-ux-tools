import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
const manifest = JSON.parse(read('manifest.json'));
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const settle = async () => {
    for (let turn = 0; turn < 12; turn++) {
        await tick();
    }
};
// what each world of the page gets, in the order of the manifest
const pageWorld = ['key-rule.js', 'journey-builder.js'];
const ownWorld = [
    'automation-schedule-zones.js',
    'csv.js',
    'dates-write.js',
    'journey-failed-sends-rule.js',
    'journey-failed-sends.js',
];
const ID = '0a1b2c3d-0000-4000-8000-000000000001';
const VERSION_ID = '0a1b2c3d-0000-4000-8000-000000000002';
const TOKEN = 'made-up-token';
const INTERACTIONS = '/fuelapi/interaction/v1/interactions';
const SEARCH = `${INTERACTIONS}/journeyhistory/search`;
const USER = '/fuelapi/legacy/v1/beta/organization/user/@me';
const JOURNEY = {
    id: ID,
    definitionId: VERSION_ID,
    key: 'Welcome',
    name: 'Welcome series',
    version: 2,
    status: 'Published',
};
const CANVAS =
    '<div class="name-editor"><div class="readonly-text">Welcome series</div></div><div id="tools"></div>';
const REASON = 'Error Code: 5 - The Email Address for this subscriber has invalid syntax.';

/**
 * A made-up failed send as the history lists it.
 *
 * @param {number} number which one
 * @param {object} [overrides] other values
 * @returns {object} the row
 */
const row = (number, overrides = {}) => ({
    // the contact's id, the same in all rows
    id: 'contact-1',
    contactKey: `contact-${number}`,
    activityId: 'activity-1',
    activityName: 'Welcome mail',
    activityType: 'EMAILV2',
    status: 'Failed',
    transactionTime: `2026-12-10T10:${String(number % 60).padStart(2, '0')}:00Z`,
    result: { messages: [{ level: 'Error', message: REASON }] },
    ...overrides,
});

/**
 * Journey Builder's page with the scripts of both worlds, and a made-up Marketing Cloud.
 *
 * @param {object} [has] what it holds
 * @param {object[]} [has.rows] the failed sends
 * @param {(page: number) => object|undefined} [has.answer] answers a page of the history otherwise
 * @returns {object} the page and helpers
 */
function page({ rows = [], answer = () => {} } = {}) {
    const { window } = new JSDOM(`<!doctype html><body>${CANVAS}</body>`, {
        runScripts: 'outside-only',
        url: `https://jbinteractions.s7.marketingcloudapps.com/#${ID}/2`,
    });
    window.eval(`
        HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
        HTMLDialogElement.prototype.close = function () {
            this.removeAttribute('open');
            this.dispatchEvent(new Event('close'));
        };
        // jsdom draws nothing: what is hidden says so itself
        Element.prototype.checkVisibility = function () { return !this.closest('[hidden]'); };
        globalThis.watching = new Map();
        globalThis.ResizeObserver = class {
            constructor(tell) { this.tell = tell; }
            observe(element) { watching.set(element, this.tell); }
            disconnect() { watching.clear(); }
        };
    `);
    window.chrome = { runtime: { getURL: (path) => `chrome-extension://id/${path}` } };
    const headers = [];
    Object.assign(window.XMLHttpRequest.prototype, {
        /**
         *
         */
        open() {},
        /**
         *
         */
        send() {},
        setRequestHeader: (...header) => {
            headers.push(header);
        },
    });
    const searches = [];
    window.fetch = async (url, options) => {
        const address = new URL(url, window.location.href);
        if (address.pathname === USER) {
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    timeZone: { key: 'Tokyo Standard Time', name: 'Tokyo' },
                    locale: 'en-GB',
                }),
            };
        }
        assert.equal(address.pathname, SEARCH);
        const number = Number(address.searchParams.get('$page'));
        const size = Number(address.searchParams.get('$pageSize'));
        searches.push({ address, options, body: JSON.parse(options.body) });
        const other = answer(number);
        return (
            other ?? {
                ok: true,
                status: 200,
                json: async () => ({
                    count: rows.length,
                    page: number,
                    pageSize: size,
                    items: rows.slice((number - 1) * size, number * size),
                }),
            }
        );
    };
    const told = [];
    window.document.addEventListener('sfmc-ux-tools:journey:history-answer', (event) => {
        told.push(event.detail);
    });
    for (const file of [...pageWorld, ...ownWorld]) {
        window.eval(read(file));
    }
    const { document } = window;
    const saved = [];
    window.sfmcUxToolsCsv.save = (name, columns, list) => {
        saved.push({
            name,
            table: [
                columns.map(({ title }) => title),
                ...list.map((item) => columns.map(({ value }) => value(item))),
            ],
        });
    };
    const part = (name) => document.querySelector(`.sfmc-ux-tools-failed-sends-${name}`);
    return {
        window,
        document,
        searches,
        headers,
        told,
        saved,
        part,
        /**
         * Has the page read something, as Journey Builder does.
         *
         * @param {object} content the answer of the server
         * @param {string} [url] what was asked for
         * @param {string} [token] the token sent along
         */
        receive(content, url = `${INTERACTIONS}/${ID}?versionNumber=2`, token = TOKEN) {
            const request = new window.XMLHttpRequest();
            request.open('GET', url, true);
            if (token) {
                request.setRequestHeader('x-csrf-token', token);
            }
            request.send();
            Object.defineProperty(request, 'responseText', { value: JSON.stringify(content) });
            request.dispatchEvent(new window.Event('load'));
        },
        lines: () =>
            [...document.querySelectorAll('.sfmc-ux-tools-failed-sends-table tbody tr')].map(
                (line) => [...line.children].map((cell) => cell.textContent),
            ),
        note: () => part('note').textContent,
        /**
         *
         */
        async open() {
            part('button').click();
            await settle();
        },
    };
}

test('the button comes for a journey version that was started, and goes for any other page', async () => {
    const tab = page();
    assert.equal(tab.part('button'), null, 'nothing is known of the journey yet');
    tab.receive({ ...JOURNEY, status: 'Draft' });
    assert.equal(tab.part('button'), null);
    tab.receive(JOURNEY);
    assert.equal(tab.part('button').textContent, 'Failed sends');
    assert.match(tab.part('button').title, /^SFMC UX Tools: /);
    assert.ok(tab.part('button').previousElementSibling.matches('.name-editor'));
    // next to "Health" once the page draws it
    tab.document.querySelector('#tools').innerHTML = '<button>Health</button>';
    await tick();
    assert.equal(tab.part('button').previousElementSibling.textContent, 'Health');
    assert.equal(tab.document.querySelectorAll('.sfmc-ux-tools-failed-sends-button').length, 1);
    // a narrow window hides the toolbar and has a menu with another "Health"
    const tools = tab.document.querySelector('#tools');
    const health = tools.querySelector('button');
    tools.insertAdjacentHTML('afterend', '<ul><li><a>Health</a></li></ul>');
    tools.hidden = true;
    tab.window.watching.get(health)();
    assert.ok(tab.part('button').previousElementSibling.matches('.name-editor'));
    tools.hidden = false;
    tab.window.watching.get(health)();
    assert.equal(tab.part('button').previousElementSibling, health);
    assert.equal(tab.document.querySelectorAll('.sfmc-ux-tools-failed-sends-button').length, 1);
    // another version, and the list of journeys
    for (const hash of [`#${ID}/3`, '#journeys', '']) {
        tab.window.location.hash = hash;
        tab.window.dispatchEvent(new tab.window.Event('hashchange'));
        assert.equal(tab.part('button'), null, hash);
    }
});

test('the list has contact key, activity, time in the zone of the user and reason', async () => {
    const tab = page({
        rows: [row(1), row(2, { activityId: 'activity-2', activityName: 'Reminder' })],
    });
    tab.receive(JOURNEY);
    await tab.open();
    assert.deepEqual(tab.lines(), [
        ['contact-1', 'Welcome mail', '10 Dec 2026, 19:01', REASON],
        ['contact-2', 'Reminder', '10 Dec 2026, 19:02', REASON],
    ]);
    assert.equal(tab.note(), '2 of 2 failed email sends read. Last 30 days.');
    // what the history does not have is said
    assert.match(tab.part('skipped').textContent, /^Not listed: contacts Marketing Cloud skipped/);
    const [{ body, options }] = tab.searches;
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers['X-CSRF-Token'], TOKEN);
    assert.deepEqual(body.definitionIds, [VERSION_ID]);
    assert.deepEqual(body.statuses, ['Failed']);
    assert.deepEqual(body.activityTypes, ['EMAILV2']);
    assert.equal(Date.parse(body.end) - Date.parse(body.start), 30 * 24 * 60 * 60 * 1000);
});

test('the filter leaves one email activity, and the CSV file has the rows on show', async () => {
    const tab = page({
        rows: [row(1), row(2, { activityId: 'activity-2', activityName: 'Reminder' })],
    });
    tab.receive(JOURNEY);
    await tab.open();
    const [period, activity] = tab.document.querySelectorAll('select');
    assert.deepEqual(
        [...activity.options].map((option) => option.textContent),
        ['All email activities (2)', 'Reminder (1)', 'Welcome mail (1)'],
    );
    activity.value = 'activity-2';
    activity.dispatchEvent(new tab.window.Event('change'));
    assert.equal(tab.lines().length, 1);
    tab.part('save').click();
    const [{ name, table }] = tab.saved;
    assert.match(name, /^failed-sends-Welcome_series-v2-\d{4}-\d\d-\d\d\.csv$/);
    // the rows were built in the page of the test, which has lists of its own
    assert.deepEqual(structuredClone(table), [
        ['Contact Key', 'Email Activity', 'Time (UTC)', 'Reason'],
        ['contact-2', 'Reminder', '2026-12-10T10:02:00Z', REASON],
    ]);
    // no period is longer than Marketing Cloud keeps the history
    assert.deepEqual(
        [...period.options].map((option) => option.value),
        ['1', '7', '30'],
    );
    period.value = '1';
    period.dispatchEvent(new tab.window.Event('change'));
    await settle();
    const { body } = tab.searches.at(-1);
    assert.equal(Date.parse(body.end) - Date.parse(body.start), 24 * 60 * 60 * 1000);
    assert.equal(activity.value, 'activity-2', 'the filter stays');
});

test('all pages are read, for one fixed period, though all rows have the same id', async () => {
    const rows = Array.from({ length: 250 }, (_, index) => row(index));
    const tab = page({ rows });
    tab.receive(JOURNEY);
    await tab.open();
    assert.equal(tab.lines().length, 250);
    assert.equal(tab.note(), '250 of 250 failed email sends read. Last 30 days.');
    assert.deepEqual(
        tab.searches.map(({ address }) => address.searchParams.get('$page')),
        ['1', '2', '3'],
    );
    assert.equal(new Set(tab.searches.map(({ body }) => body.end)).size, 1);
});

test('"no send failed" is only said after a complete reading', async () => {
    const complete = page();
    complete.receive(JOURNEY);
    await complete.open();
    assert.match(complete.note(), /^No email send of this journey version failed\./);
    assert.equal(complete.part('save').disabled, true);

    const refused = page({ answer: () => ({ ok: false, status: 400 }) });
    refused.receive(JOURNEY);
    await refused.open();
    assert.match(refused.note(), /^The failed sends could not be read\. Marketing Cloud gave no/);

    const rows = Array.from({ length: 150 }, (_, index) => row(index));
    const broken = page({
        rows,
        answer: (number) => (number === 2 ? { ok: false, status: 500 } : undefined),
    });
    broken.receive(JOURNEY);
    await broken.open();
    assert.match(
        broken.note(),
        /^Only 100 of 150 failed email sends could be read; there may be more\./,
    );
    assert.equal(broken.lines().length, 100);
    broken.part('save').click();
    assert.match(broken.saved[0].name, /-incomplete\.csv$/);
});

/**
 * Answers the questions for the pages of a history, one after the other.
 *
 * @param {...object} answers what the server sends
 * @returns {() => Promise.<object>} reads the next page
 */
const pages =
    (...answers) =>
    async () => ({ status: 200, hasToken: true, content: answers.shift() });

test('equal rows of one page are all kept', async () => {
    const { readAll } = page().window.sfmcUxToolsFailedSends;
    const read = await readAll(pages({ count: 3, items: [row(1), row(1), row(2)] }));
    assert.equal(read.rows.length, 3);
    assert.equal(read.isComplete, true);
});

test('a history that changes while it is read is not called complete', async () => {
    const { readAll } = page().window.sfmcUxToolsFailedSends;
    const moved = await readAll(
        pages({ count: 3, items: [row(1), row(2)] }, { count: 4, items: [row(2), row(3)] }),
    );
    assert.equal(moved.isComplete, false);
    assert.equal(moved.problem, 'moved');
    // rows of the same time that change places: one comes twice, another not at all
    const twice = await readAll(
        pages({ count: 3, items: [row(1), row(2)] }, { count: 3, items: [row(2)] }),
    );
    assert.equal(twice.rows.length, 2);
    assert.equal(twice.isComplete, false);
    // fewer rows than promised, and then none
    const short = await readAll(pages({ count: 3, items: [row(1)] }, { count: 3, items: [] }));
    assert.equal(short.isComplete, false);
});

test('the token of the page stays in the page world, and without one nothing is asked', async () => {
    const tab = page({ rows: [row(1)] });
    // a request to another address does not count
    tab.receive(JOURNEY, `https://elsewhere.example.com${INTERACTIONS}`);
    tab.receive(JOURNEY, undefined, null);
    await tab.open();
    assert.match(tab.note(), /has not sent the security token yet/);
    assert.equal(tab.searches.length, 0);
    tab.receive(JOURNEY);
    tab.part('again').click();
    await settle();
    assert.equal(tab.lines().length, 1);
    // the page's own header went out as it was
    assert.deepEqual(tab.headers.at(-1), ['x-csrf-token', TOKEN]);
    assert.ok(tab.told.length > 0);
    assert.equal(tab.told.join('').includes(TOKEN), false);
    assert.equal(tab.window.sessionStorage.length + tab.window.localStorage.length, 0);
});

test('a late answer does not fill a panel that was closed or asks for something else by now', async () => {
    const tab = page({ rows: [row(1)] });
    tab.receive(JOURNEY);
    tab.part('button').click();
    tab.part('close').click();
    await settle();
    assert.equal(tab.part('panel'), null);
    await tab.open();
    assert.equal(tab.lines().length, 1);
});

test('the reason is the text of the errors, with the parameters in their places', () => {
    const { reasonOf } = page().window.sfmcUxToolsFailedSends;
    const reason = (messages) => reasonOf({ result: { messages } });
    assert.equal(
        reason([
            { level: 'Info', message: 'Started' },
            {
                level: 'Error',
                message: 'Field {field} of {{Table}} is empty ({1}, {other})',
                parameters: [
                    { key: 'field', value: 'City' },
                    { name: 'table', value: 'Orders' },
                ],
            },
        ]),
        'Field City of Orders is empty (Orders, {other})',
    );
    assert.equal(
        reason([{ message: 'Code %%code%%', parameters: ['code=5'] }]),
        'Code 5',
        'without a marked error every message counts',
    );
    assert.equal(reason([{ message: 'Code {code}', parameters: { code: 5 } }]), 'Code 5');
    // as the history writes it into a file
    assert.equal(
        reason(
            `Type:A;Level:Info;ErrorCode:0;Message:Fine;Parameters:[]|Type:B;Level:Error;ErrorCode:5;Message:${REASON};Parameters:[errorCode=X;errorCodeID=5]`,
        ),
        REASON,
    );
    // the same text is said once
    assert.equal(reason([{ message: 'Twice' }, { message: 'Twice' }]), 'Twice');
    assert.equal(reasonOf({ message: 'Only this' }), 'Only this');
    assert.equal(reasonOf({}), 'Marketing Cloud gives no reason.');
});

test('what a row says is shown as text, never as markup', async () => {
    const tab = page({
        rows: [row(1, { contactKey: '<img src=x>', result: { messages: ['<b>bad</b>'] } })],
    });
    tab.receive(JOURNEY);
    await tab.open();
    assert.equal(tab.lines()[0][0], '<img src=x>');
    assert.equal(tab.lines()[0][3], '<b>bad</b>');
});

test('each world of Journey Builder gets its own files, and none is listed for both', () => {
    const own = manifest.content_scripts.filter((item) =>
        item.include_globs?.includes('https://jbinteractions.*'),
    );
    const worlds = Map.groupBy(own, ({ world = 'ISOLATED' }) => world);
    assert.deepEqual(
        worlds.get('MAIN').flatMap(({ js }) => js),
        [...pageWorld, 'dates-page.js'],
    );
    const isolated = worlds.get('ISOLATED').flatMap(({ js }) => js);
    const dates = [
        'automation-schedule-zones.js',
        'dates-write.js',
        'dates-rule.js',
        'dates-show.js',
    ];
    assert.deepEqual(isolated, ['journey-settings.js', ...dates, ...ownWorld]);
    assert.ok(own.every((item) => item.all_frames && item.run_at === 'document_start'));
});
