import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

// a time zone with a change to summer time, for the range around it
process.env.TZ = 'Europe/Berlin';

const script = readFileSync(new URL('../src/audit-trail.js', import.meta.url), 'utf8');
const csv = readFileSync(new URL('../src/csv.js', import.meta.url), 'utf8');
// the texts, as the build ships them: the first script of the manifest entry
const textScript = readFileSync(new URL('../dist/extension/text.js', import.meta.url), 'utf8');
const german = JSON.parse(
    readFileSync(new URL('../dist/extension/lang/de.json', import.meta.url), 'utf8'),
);
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
// enough turns of the event loop for the panel to read every page the tests hand out
const TURNS = 20;
const settle = async () => {
    for (let index = 0; index < TURNS; index++) {
        await tick();
    }
};
const PREFIX = '/cloud/fuelapi/data/v1/audit/';
// where the other REST APIs are read; their routes start with "fuel:" in the tests
const FUEL = '/cloud/fuelapi/';
// the user menu of the Marketing Cloud page, as far as the script looks at it
const MENU = `<ul class="mc-user-info-menu-item-list mc-user-info-menu-apps">
    <li class="mc-user-info-menu-item-header">Settings</li>
    <li class="mc-user-info-menu-app"><a href="/cloud/#app/Setup">Setup</a></li>
    <li class="mc-user-info-menu-app"><a href="/cloud/#app/Cloud%20Preferences">Cloud Preferences</a></li>
</ul>`;

// made-up events in the shape the API uses
const CHANGE = (id, overrides = {}) => ({
    id,
    createdDate: '2026-03-04T05:06:07Z',
    memberId: 1001,
    enterpriseId: 1000,
    employee: { id: 7, employeeName: 'Alex Example', userName: 'alex.example' },
    objectType: { id: 1, name: 'Role' },
    operation: { id: 2, name: 'Create' },
    object: { id: '42', name: 'Made-up role' },
    transactionId: `tx-${id}`,
    ...overrides,
});
const SIGN_IN = {
    id: 1,
    createdDate: '2026-03-04T05:06:07Z',
    memberId: 1000,
    enterpriseId: 1000,
    employee: { employeeName: 'Sam Sample', userName: 'sam.sample' },
    ipAddress: '192.0.2.10',
    eventType: { id: 1, name: 'Login Attempted' },
    loginStatus: { id: 4, name: 'Successful' },
    eventSource: { id: 21, name: 'Fuel API' },
};

/**
 * Runs the script in a page with the user menu.
 *
 * @param {(route: string, query: URLSearchParams) => {status?: number, body?: unknown, isDown?: boolean, isHeld?: boolean}} answer what the API answers; isDown lets the request fail, isHeld keeps it waiting until release() is called
 * @param {object} [kept] what the extension's storage holds
 * @param {string} [language] the language of the Marketing Cloud user, as its page writes it
 * @returns {Promise.<object>} the page, what was asked, what was stored, and helpers
 */
async function page(answer, kept = {}, language = 'en-US') {
    const { window } = new JSDOM(
        `<!doctype html><html lang="${language}"><body>${MENU}</body></html>`,
        {
            runScripts: 'outside-only',
            url: 'https://mc.s7.exacttarget.com/cloud/',
        },
    );
    window.eval(`
        HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
        HTMLDialogElement.prototype.close = function () {
            this.removeAttribute('open');
            this.dispatchEvent(new Event('close'));
        };
    `);
    // the clock stands at noon on 31 March 2026, so that the days of the tests can still be read
    window.eval(`
        globalThis.Date = class extends Date {
            constructor(...parts) {
                super(...(parts.length === 0 ? [2026, 2, 31, 12] : parts));
            }
            static now() {
                return new Date().getTime();
            }
        };
    `);
    const stored = [];
    // the business unit the page is in; its reads are answered here and not listed in asked
    const unit = { mid: 1001, enterprise: 1000 };
    window.chrome = {
        runtime: { getURL: (path) => `chrome-extension://id/${path}` },
        storage: {
            local: {
                get: async (key) => (Object.hasOwn(kept, key) ? { [key]: kept[key] } : {}),
                set: async (items) => {
                    stored.push(items);
                },
            },
        },
    };
    const asked = [];
    const held = [];
    window.fetch = async (url, options) => {
        if (url === 'chrome-extension://id/lang/de.json') {
            return { json: async () => german };
        }
        assert.ok(url.startsWith(FUEL), url);
        assert.equal(options.method, 'GET');
        const [path, query = ''] = url.split('?', 2);
        if (path === `${FUEL}platform/v1/tokenContext`) {
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    organization: { id: unit.mid },
                    enterprise: { id: unit.enterprise },
                }),
            };
        }
        const route = path.startsWith(PREFIX)
            ? path.slice(PREFIX.length)
            : `fuel:${path.slice(FUEL.length)}`;
        const parameters = new URLSearchParams(query);
        asked.push({ route, parameters });
        const reply = answer(route, parameters);
        if (reply.isHeld) {
            await new Promise((resolve) => {
                held.push(resolve);
            });
        }
        if (reply.isDown) {
            throw new TypeError('Failed to fetch');
        }
        const { status = 200, body } = reply;
        return {
            ok: status >= 200 && status < 300,
            status,
            json: async () => body,
        };
    };
    window.eval(textScript);
    window.eval(csv);
    window.eval(script);
    // the entry is added once the language of the user is known
    await tick();
    await tick();
    const { document } = window;
    const entry = () => document.querySelector('[data-sfmc-ux-tools-audit] a');
    const panel = () => document.querySelector('dialog');
    return {
        window,
        document,
        asked,
        stored,
        unit,
        entry,
        panel,
        settle,
        release: () => held.shift()?.(),
        open: async () => {
            entry().click();
            await settle();
        },
        note: () => panel().querySelector('.sfmc-ux-tools-audit-note'),
        rows: () => [...panel().querySelectorAll(':scope tbody > tr')],
        cells: (row) => [...row.querySelectorAll(':scope > td')].map((cell) => cell.textContent),
        headers: () => [...panel().querySelectorAll('th')].map((cell) => cell.textContent),
    };
}

/**
 * Answers every list with the given events, in pages of the given size.
 *
 * @param {object[]} events all events
 * @param {number} [size] events per page
 * @returns {(route: string, query: URLSearchParams) => object} the answer
 */
const pages =
    (events, size = 50) =>
    (route, query) => {
        const number = Number(query.get('$page'));
        return {
            body: {
                page: number,
                pageSize: size,
                count: events.length,
                items: events.slice((number - 1) * size, number * size),
            },
        };
    };

/**
 * The boxes of the filter Action.
 *
 * @param {object} tab the page
 * @returns {HTMLInputElement[]} the boxes
 */
const actionBoxes = (tab) => [
    ...tab.panel().querySelectorAll(':scope .sfmc-ux-tools-audit-checks input[type="checkbox"]'),
];
/**
 * Ticks or unticks one action.
 *
 * @param {object} tab the page
 * @param {string} value the action
 * @param {boolean} isTicked whether it is ticked afterwards
 */
const tickAction = (tab, value, isTicked) => {
    const box = actionBoxes(tab).find((item) => item.value === value);
    box.checked = isTicked;
    box.dispatchEvent(new tab.window.Event('change'));
};

test('adds the entry below Setup in the user menu, once, with an icon that says what it is', async () => {
    const tab = await page(pages([]));
    const items = [...tab.document.querySelectorAll('li')].map((item) => item.textContent.trim());
    assert.deepEqual(items, ['Settings', 'Setup', 'Audit Trail', 'Cloud Preferences']);
    const icon = tab.entry().querySelector('img');
    assert.match(icon.title, /^SFMC UX Tools: .*Audit Trail/);
    assert.equal(icon.src, 'chrome-extension://id/icons/icon.svg');
    // the menu is drawn again: still one entry
    tab.document.body.append(tab.document.createElement('div'));
    await tick();
    assert.equal(tab.document.querySelectorAll('[data-sfmc-ux-tools-audit]').length, 1);
    assert.equal(tab.asked.length, 0, 'nothing is read before the panel opens');
});

test('adds the entry again when the menu is drawn anew', async () => {
    const tab = await page(pages([]));
    const menu = tab.document.querySelector('ul');
    menu.remove();
    tab.document.body.insertAdjacentHTML('beforeend', MENU);
    await tick();
    assert.ok(tab.entry());
});

test('reads the changes of the last 3 days, today included, newest first, from the start of the first day to the end of the last', async () => {
    const tab = await page(pages([CHANGE(1)]));
    await tab.open();
    assert.ok(tab.panel().open);
    const [{ route, parameters }] = tab.asked;
    assert.equal(route, 'auditEvents');
    assert.equal(parameters.get('$page'), '1');
    assert.equal(parameters.get('$orderBy'), 'createdDate DESC');
    const today = new tab.window.Date();
    const end = new Date(parameters.get('enddate'));
    const start = new Date(parameters.get('startdate'));
    // the last moment of today and the first one of the day 2 days before, in the browser's time
    assert.equal(
        end.getTime(),
        new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime() - 1,
    );
    assert.equal(
        start.getTime(),
        new Date(today.getFullYear(), today.getMonth(), today.getDate() - 2).getTime(),
    );
    assert.deepEqual(tab.headers(), [
        'Time',
        'User',
        'Action',
        'Object type',
        'Object',
        'Business unit',
    ]);
    const [row] = tab.rows();
    const [, who, action, type, object, unit] = tab.cells(row);
    assert.deepEqual(
        [who, action, type, object, unit],
        ['Alex Example (alex.example)', 'Create', 'Role', 'Made-up role', '1001'],
    );
    assert.ok(tab.note().hidden);
});

test('reads every page of the range and leaves out an event that comes twice', async () => {
    const events = [CHANGE(1), CHANGE(2), CHANGE(3), CHANGE(4), CHANGE(5)];
    const answer = pages(events, 2);
    // a new event came in between the pages, so the second page starts with one already read
    const tab = await page((route, query) =>
        query.get('$page') === '2'
            ? { body: { pageSize: 2, count: 5, items: [CHANGE(2), CHANGE(3)] } }
            : answer(route, query),
    );
    await tab.open();
    assert.deepEqual(
        tab.asked.map(({ parameters }) => parameters.get('$page')),
        ['1', '2', '3'],
    );
    assert.equal(tab.panel().querySelector('.sfmc-ux-tools-audit-count').textContent, '4 events');
});

test('shows the events in pages of the API, with buttons to page', async () => {
    const tab = await page(pages([CHANGE(1), CHANGE(2), CHANGE(3)], 2));
    await tab.open();
    assert.equal(tab.rows().length, 2);
    const [previous, next] = tab.panel().querySelectorAll('.sfmc-ux-tools-audit-page');
    assert.ok(previous.disabled);
    next.click();
    assert.equal(tab.rows().length, 1);
    assert.match(
        tab.panel().querySelector('.sfmc-ux-tools-audit-where').textContent,
        /Page 2 of 2/,
    );
});

test('the filters and the search narrow the list', async () => {
    const tab = await page(
        pages([
            CHANGE(1),
            CHANGE(2, { operation: { id: 3, name: 'Delete' } }),
            CHANGE(3, { object: { id: '9', name: 'Another thing' } }),
        ]),
    );
    await tab.open();
    assert.deepEqual(
        actionBoxes(tab).map((box) => [box.value, box.checked]),
        [
            ['Create', true],
            ['Delete', true],
        ],
    );
    tickAction(tab, 'Create', false);
    assert.equal(tab.rows().length, 1);
    assert.equal(
        tab.panel().querySelector('.sfmc-ux-tools-audit-count').textContent,
        '1 of 3 events',
    );
    tickAction(tab, 'Create', true);
    const search = tab.panel().querySelector('input[type="search"]');
    assert.equal(search.placeholder, 'Search all fields');
    search.value = 'another';
    search.dispatchEvent(new tab.window.Event('input'));
    assert.equal(tab.rows().length, 1);
    assert.equal(tab.cells(tab.rows()[0])[4], 'Another thing');
});

test('a click on an event shows all its fields, and Back returns to the list', async () => {
    const tab = await page(pages([CHANGE(1)]));
    await tab.open();
    tab.rows()[0].click();
    const terms = [...tab.panel().querySelectorAll('dt')].map((term) => term.textContent);
    assert.ok(terms.includes('transactionId'));
    assert.ok(terms.includes('employee.userName'));
    assert.ok(terms.includes('createdDate'));
    tab.panel().querySelector('.sfmc-ux-tools-audit-back').click();
    assert.equal(tab.rows().length, 1);
});

test('the tab Sign-ins reads the security events and shows their columns', async () => {
    const tab = await page((route, query) =>
        route === 'securityEvents' ? pages([SIGN_IN])(route, query) : pages([])(route, query),
    );
    await tab.open();
    tab.panel().querySelector('[data-kind="sign-ins"]').click();
    await tab.settle();
    assert.equal(tab.asked.at(-1).route, 'securityEvents');
    assert.deepEqual(tab.headers(), ['Time', 'User', 'Event', 'Result', 'Source', 'IP address']);
    assert.deepEqual(tab.cells(tab.rows()[0]).slice(1), [
        'Sam Sample (sam.sample)',
        'Login Attempted',
        'Successful',
        'Fuel API',
        '192.0.2.10',
    ]);
});

test('without the role, it says which role is needed instead of showing an empty table', async () => {
    const tab = await page(() => ({
        status: 403,
        body: { message: 'Insufficient Privileges to complete this action.', errorcode: 20002 },
    }));
    await tab.open();
    assert.match(tab.note().textContent, /Security Administrator/);
    assert.match(tab.note().textContent, /log out/);
    assert.ok(tab.note().classList.contains('sfmc-ux-tools-audit-error'));
    assert.equal(tab.panel().querySelector('table'), null);
});

test('without events, it says why there may be none', async () => {
    const tab = await page(pages([]));
    await tab.open();
    assert.match(tab.note().textContent, /No changes/);
    assert.match(tab.note().textContent, /Enable Audit Trail Data Collection/);
    assert.equal(tab.panel().querySelector('table'), null);
    tab.panel().querySelector('[data-kind="sign-ins"]').click();
    await tab.settle();
    assert.match(tab.note().textContent, /business unit below the top one/);
});

test('says so when Marketing Cloud does not answer, and shows the message of a refused request', async () => {
    const down = await page(() => ({ isDown: true }));
    await down.open();
    assert.match(down.note().textContent, /still logged in/);
    const refused = await page(() => ({
        status: 400,
        body: { message: "Unable to parse date: 'x'.", errorcode: 10003 },
    }));
    await refused.open();
    assert.equal(refused.note().textContent, "Unable to parse date: 'x'.");
});

test('the days reach back 60 days at most and end today, with a note on what Marketing Cloud keeps', async () => {
    const tab = await page(pages([CHANGE(1)]));
    await tab.open();
    const [from, to] = tab.panel().querySelectorAll('input[type="date"]');
    // the clock of the tests stands on 31 March 2026
    assert.equal(from.value, '2026-03-29');
    assert.equal(to.value, '2026-03-31');
    for (const field of [from, to]) {
        assert.equal(field.min, '2026-01-31');
        assert.equal(field.max, '2026-03-31');
    }
    assert.match(
        tab.panel().querySelector('.sfmc-ux-tools-audit-kept').textContent,
        /30 days.*60 with Advanced Audit Trail/,
    );
    // a day typed past the limits is refused by the browser's check of the form, without a request
    from.value = '2026-01-30';
    assert.ok(from.validity.rangeUnderflow);
    tab.panel().querySelector('.sfmc-ux-tools-audit-show').click();
    await tab.settle();
    assert.equal(tab.asked.length, 1);
    from.value = '2026-01-31';
    to.value = '2026-04-01';
    assert.ok(to.validity.rangeOverflow);
    tab.panel().querySelector('.sfmc-ux-tools-audit-show').click();
    await tab.settle();
    assert.equal(tab.asked.length, 1);
    to.value = '2026-03-31';
    tab.panel().querySelector('.sfmc-ux-tools-audit-show').click();
    await tab.settle();
    assert.equal(tab.asked.length, 2);
});

test('a first day after the last one is refused without a request', async () => {
    const tab = await page(pages([CHANGE(1)]));
    await tab.open();
    const [from, to] = tab.panel().querySelectorAll('input[type="date"]');
    from.value = '2026-03-05';
    to.value = '2026-03-04';
    tab.panel().querySelector('.sfmc-ux-tools-audit-show').click();
    await tab.settle();
    assert.equal(tab.asked.length, 1);
    assert.match(tab.note().textContent, /must not come after/);
    to.value = '2026-03-05';
    tab.panel().querySelector('.sfmc-ux-tools-audit-show').click();
    await tab.settle();
    const { parameters } = tab.asked.at(-1);
    assert.equal(new Date(parameters.get('startdate')).getTime(), new Date(2026, 2, 5).getTime());
    assert.equal(new Date(parameters.get('enddate')).getTime(), new Date(2026, 2, 6).getTime() - 1);
});

test('pauses reading while the panel is closed and goes on, without starting over, once it is opened again', async () => {
    const answer = pages([CHANGE(1), CHANGE(2), CHANGE(3)], 1);
    const tab = await page((route, query) => ({ ...answer(route, query), isHeld: true }));
    tab.entry().click();
    await tab.settle();
    tab.panel().querySelector('.sfmc-ux-tools-audit-close').click();
    tab.release();
    await tab.settle();
    assert.equal(tab.asked.length, 1);
    assert.equal(tab.panel().querySelector('table'), null);
    tab.entry().click();
    await tab.settle();
    // the first page shows at once, and the reading goes on from the second page
    assert.equal(tab.rows().length, 1);
    tab.release();
    await tab.settle();
    tab.release();
    await tab.settle();
    assert.deepEqual(
        tab.asked.map(({ parameters }) => parameters.get('$page')),
        ['1', '2', '3'],
    );
    assert.equal(countOf(tab), '3 events');
});

test('the manifest runs the script and its stylesheet on the Marketing Cloud page, in its top frame', () => {
    const manifest = JSON.parse(
        readFileSync(new URL('../src/manifest.json', import.meta.url), 'utf8'),
    );
    const entries = manifest.content_scripts.filter((item) => item.js.includes('audit-trail.js'));
    assert.equal(entries.length, 1);
    const [entry] = entries;
    assert.deepEqual(entry.matches, ['https://*.exacttarget.com/cloud/*']);
    assert.deepEqual(entry.include_globs, ['https://mc.*']);
    assert.ok(entry.css.includes('audit-trail.css'));
    // the CSV file is written by csv.js, which runs first
    assert.ok(entry.js.indexOf('csv.js') < entry.js.indexOf('audit-trail.js'));
    assert.equal(entry.all_frames, undefined);
    assert.equal(entry.world, undefined);
    // no new permission and no new host
    assert.deepEqual(manifest.permissions, ['storage', 'scripting']);
});

test('every rule of the stylesheet is limited to the panel', () => {
    const css = readFileSync(new URL('../src/audit-trail.css', import.meta.url), 'utf8').replaceAll(
        /\/\*[\s\S]*?\*\//g,
        '',
    );
    const selectors = css
        .matchAll(/([^{}]+)\{/g)
        .flatMap(([, list]) => list.split(','))
        .toArray();
    assert.ok(selectors.length > 0);
    for (const selector of selectors) {
        assert.match(selector.trim(), /^\.sfmc-ux-tools-audit-/);
    }
});

test('a filter whose value the events of other days do not hold is dropped once they are read', async () => {
    let events = [CHANGE(1), CHANGE(2, { employee: { id: 8, employeeName: 'Kim Placeholder' } })];
    const tab = await page((route, query) => pages(events)(route, query));
    await tab.open();
    const who = tab.panel().querySelector('select[aria-label="User"]');
    who.value = 'Kim Placeholder';
    who.dispatchEvent(new tab.window.Event('change'));
    assert.equal(tab.rows().length, 1);
    events = [CHANGE(3), CHANGE(4)];
    const [first] = tab.panel().querySelectorAll('input[type="date"]');
    first.value = '2026-02-01';
    tab.panel().querySelector('.sfmc-ux-tools-audit-show').click();
    await settle();
    assert.equal(tab.rows().length, 2);
    assert.equal(tab.panel().querySelector('select[aria-label="User"]').value, '');
});

test('a filter changed with the keys keeps the focus on its list', async () => {
    const tab = await page(pages([CHANGE(1), CHANGE(2, { operation: { id: 3, name: 'Delete' } })]));
    await tab.open();
    const box = actionBoxes(tab).find((item) => item.value === 'Create');
    box.focus();
    tickAction(tab, 'Create', false);
    assert.ok(box.isConnected);
    assert.equal(tab.document.activeElement, box);
    assert.equal(tab.rows().length, 1);
});

test('Back returns the focus to the row of the event, and keeps the filters', async () => {
    const tab = await page(
        pages([CHANGE(1), CHANGE(2), CHANGE(3, { operation: { id: 3, name: 'Delete' } })], 2),
    );
    await tab.open();
    tab.panel().querySelector('.sfmc-ux-tools-audit-page:last-child').click();
    const [row] = tab.rows();
    row.dispatchEvent(new tab.window.KeyboardEvent('keydown', { key: 'Enter' }));
    assert.ok(tab.panel().querySelector('dl'));
    tab.panel().querySelector('.sfmc-ux-tools-audit-back').click();
    assert.equal(tab.document.activeElement, tab.rows()[0]);
    assert.match(tab.panel().querySelector('.sfmc-ux-tools-audit-where').textContent, /Page 2/);
    tickAction(tab, 'Create', false);
    tab.rows()[0].click();
    tab.panel().querySelector('.sfmc-ux-tools-audit-back').click();
    assert.deepEqual(
        actionBoxes(tab).map((box) => box.checked),
        [false, true],
    );
    assert.equal(tab.rows().length, 1);
});

test('a late answer for the tab left behind does not fill the other one', async () => {
    const tab = await page((route, query) =>
        route === 'auditEvents'
            ? { ...pages([CHANGE(1)])(route, query), isHeld: true }
            : pages([SIGN_IN])(route, query),
    );
    tab.entry().click();
    await settle();
    tab.panel().querySelector('[data-kind="sign-ins"]').click();
    await settle();
    tab.release();
    await settle();
    assert.equal(tab.headers()[2], 'Event');
    assert.equal(tab.rows().length, 1);
});

test('a session that ended is told as such', async () => {
    const tab = await page(() => ({ status: 401, body: { message: 'Not Authorized' } }));
    await tab.open();
    assert.match(tab.note().textContent, /still logged in/);
});

test('without a count or a page size, reading stops at an empty page', async () => {
    const tab = await page((route, query) => ({
        body: { items: query.get('$page') === '1' ? [CHANGE(1), CHANGE(2)] : [] },
    }));
    await tab.open();
    assert.equal(tab.asked.length, 2);
    assert.equal(tab.rows().length, 2);
});

test('a day with the change to summer time counts whole', async () => {
    const tab = await page(pages([CHANGE(1)]));
    await tab.open();
    const [from, to] = tab.panel().querySelectorAll('input[type="date"]');
    from.value = '2026-03-29';
    to.value = '2026-03-29';
    tab.panel().querySelector('.sfmc-ux-tools-audit-show').click();
    await settle();
    const { parameters } = tab.asked.at(-1);
    // 23 hours long in Berlin: from 00:00 at UTC+1 to 23:59:59.999 at UTC+2
    assert.equal(parameters.get('startdate'), '2026-03-28T23:00:00.000Z');
    assert.equal(parameters.get('enddate'), '2026-03-29T21:59:59.999Z');
});

test('Download CSV saves the events the filters let through, with the UTC time and safe fields', async () => {
    const tab = await page(
        pages([
            CHANGE(1),
            CHANGE(2, {
                operation: { id: 3, name: 'Delete' },
                object: { id: '9', name: '=Made-up "quoted", name' },
            }),
        ]),
    );
    await tab.open();
    const saved = [];
    tab.window.URL.createObjectURL = (blob) => {
        saved.push({ blob });
        return 'blob:made-up';
    };
    tab.window.URL.revokeObjectURL = () => {};
    // the link that saves the file is made by the panel: its click is caught, and its name kept
    const create = tab.document.createElement.bind(tab.document);
    tab.document.createElement = (tag) => {
        const element = create(tag);
        if (tag === 'a') {
            element.addEventListener('click', (clicked) => {
                clicked.preventDefault();
                saved.at(-1).name = element.download;
            });
        }
        return element;
    };
    tickAction(tab, 'Create', false);
    const download = tab.panel().querySelector('.sfmc-ux-tools-audit-download');
    assert.equal(download.textContent, 'Download CSV');
    download.click();
    const [{ blob, name }] = saved;
    assert.match(name, /^audit-trail-changes-1001-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.csv$/u);
    assert.equal(blob.type, 'text/csv;charset=utf-8');
    const bytes = Buffer.from(await blob.arrayBuffer());
    // the mark that tells spreadsheets the file is UTF-8
    assert.equal(bytes.subarray(0, 3).toString('hex'), 'efbbbf');
    const content = bytes.subarray(3).toString('utf8');
    assert.equal(
        content,
        '"Time (UTC)","User","Action","Object type","Object","Business unit","MID"\r\n' +
            '"2026-03-04T05:06:07Z","Alex Example (alex.example)","Delete","Role","\'=Made-up ""quoted"", name","","1001"\r\n',
    );
});

// the count line, the CSV button and the tabs of the panel
const countOf = (tab) => tab.panel().querySelector('.sfmc-ux-tools-audit-count').textContent;
const downloadOf = (tab) => tab.panel().querySelector('.sfmc-ux-tools-audit-download');
const tabOf = (tab, title) =>
    [...tab.panel().querySelectorAll('.sfmc-ux-tools-audit-tab')].find(
        (item) => item.textContent === title,
    );

test('shows the first page at once and adds the rest while it is read', async () => {
    const answer = pages([CHANGE(1), CHANGE(2), CHANGE(3)], 2);
    // the second page waits until it is released
    const tab = await page((route, query) =>
        query.get('$page') === '2'
            ? { ...answer(route, query), isHeld: true }
            : answer(route, query),
    );
    await tab.open();
    assert.equal(tab.rows().length, 2);
    assert.equal(countOf(tab), '2 events so far');
    assert.match(tab.note().textContent, /Read 2 of 3 events/u);
    assert.ok(downloadOf(tab).disabled);
    tab.release();
    await tab.settle();
    assert.equal(countOf(tab), '3 events');
    assert.ok(tab.note().hidden);
    assert.ok(!downloadOf(tab).disabled);
    // the first page was full, so it stays as it was; the new event is on the next page
    assert.equal(tab.rows().length, 2);
});

test('a filter offers what later pages bring, and keeps its choice while they are read', async () => {
    const kim = { id: 8, employeeName: 'Kim Placeholder', userName: 'kim.placeholder' };
    const answer = pages([CHANGE(1), CHANGE(2, { employee: kim })], 1);
    const tab = await page((route, query) =>
        query.get('$page') === '2'
            ? { ...answer(route, query), isHeld: true }
            : answer(route, query),
    );
    await tab.open();
    const who = tab.panel().querySelector('select[aria-label="User"]');
    const offered = () => [...who.options].map((option) => option.value);
    assert.deepEqual(offered(), ['', 'Alex Example (alex.example)']);
    tab.release();
    await tab.settle();
    assert.deepEqual(offered(), [
        '',
        'Alex Example (alex.example)',
        'Kim Placeholder (kim.placeholder)',
    ]);
    assert.equal(tab.panel().querySelector('select[aria-label="User"]'), who);
});

test('the details of an event stay open while more events are read', async () => {
    const answer = pages([CHANGE(1), CHANGE(2)], 1);
    const tab = await page((route, query) =>
        query.get('$page') === '2'
            ? { ...answer(route, query), isHeld: true }
            : answer(route, query),
    );
    await tab.open();
    tab.rows()[0].click();
    tab.release();
    await tab.settle();
    assert.ok(tab.panel().querySelector('dl'));
    tab.panel().querySelector('.sfmc-ux-tools-audit-back').click();
    assert.equal(countOf(tab), '2 events');
});

test('an error after the first pages keeps what was read and says where it stopped', async () => {
    const answer = pages([CHANGE(1), CHANGE(2)], 1);
    const tab = await page((route, query) =>
        query.get('$page') === '2' ? { isDown: true } : answer(route, query),
    );
    await tab.open();
    assert.equal(tab.rows().length, 1);
    assert.match(tab.note().textContent, /^Stopped after reading 1 of 2 events: /u);
    assert.ok(!downloadOf(tab).disabled);
});

test('switching tabs keeps what each tab read, and a tab goes on reading while it is hidden', async () => {
    const changes = pages([CHANGE(1), CHANGE(2), CHANGE(3)], 1);
    const tab = await page((route, query) =>
        route === 'auditEvents'
            ? { ...changes(route, query), isHeld: query.get('$page') === '2' }
            : pages([SIGN_IN])(route, query),
    );
    await tab.open();
    assert.equal(countOf(tab), '1 events so far');
    tabOf(tab, 'Sign-ins').click();
    await tab.settle();
    assert.equal(countOf(tab), '1 events');
    tab.release();
    await tab.settle();
    tabOf(tab, 'Changes').click();
    await tab.settle();
    assert.equal(countOf(tab), '3 events');
    tabOf(tab, 'Sign-ins').click();
    await tab.settle();
    const read = (route) => tab.asked.filter((item) => item.route === route).length;
    // three pages of changes and one of sign-ins, each asked for once
    assert.equal(read('auditEvents'), 3);
    assert.equal(read('securityEvents'), 1);
});

test('Show for the same days reads only what came in after the newest event held', async () => {
    let events = [CHANGE(2, { createdDate: '2026-03-04T05:06:07Z' }), CHANGE(1)];
    const tab = await page((route, query) => pages(events)(route, query));
    await tab.open();
    assert.equal(countOf(tab), '2 events');
    // a new event, and the newest held one again, as the API hands out that second too
    events = [CHANGE(3, { createdDate: '2026-03-04T06:00:00Z' }), events[0]];
    tab.panel().querySelector('.sfmc-ux-tools-audit-show').click();
    await tab.settle();
    const last = tab.asked.at(-1).parameters;
    assert.equal(last.get('startdate'), '2026-03-04T05:06:07Z');
    assert.equal(tab.asked.length, 2);
    assert.equal(countOf(tab), '3 events');
    // the new event comes first: 06:00 UTC is 07:00 in Berlin
    const newest = new Date('2026-03-04T06:00:00Z').toLocaleString();
    assert.equal(tab.cells(tab.rows()[0])[0], newest);
});

test('Show for the same days offers the values of the new events in the filters', async () => {
    let events = [CHANGE(1)];
    const tab = await page((route, query) => pages(events)(route, query));
    await tab.open();
    events = [CHANGE(2, { operation: { id: 3, name: 'Delete' } }), CHANGE(1)];
    tab.panel().querySelector('.sfmc-ux-tools-audit-show').click();
    await tab.settle();
    assert.deepEqual(
        actionBoxes(tab).map((box) => box.value),
        ['Create', 'Delete'],
    );
});

test('a tab whose days cannot be read shows nothing of the other tab', async () => {
    const tab = await page(pages([CHANGE(1)]));
    await tab.open();
    tab.panel().querySelector('input[type="date"]').value = '';
    tabOf(tab, 'Sign-ins').click();
    await tab.settle();
    assert.equal(tab.panel().querySelector('table'), null);
    assert.match(tab.note().textContent, /Choose the first and the last day/u);
});

const QUERY_ID = '24eded6d-3114-4e2a-b23b-fc73ad2a5f2f';
const AUTOMATION_ID = 'd63f5cfd-76c7-4c84-ac54-bda3090a45b4';
/**
 * Answers the list with the given events and the reads of objects from the given answers.
 *
 * @param {object[]} events all events
 * @param {object} objects answers by route
 * @returns {(route: string, query: URLSearchParams) => object} the answer
 */
const withObjects = (events, objects) => (route, query) =>
    route.startsWith('fuel:')
        ? (objects[route] ?? { status: 404, body: {} })
        : pages(events)(route, query);
const objectOf = (tab) => tab.panel().querySelector('.sfmc-ux-tools-audit-object');
const linkOf = (tab) => objectOf(tab)?.querySelector('a');

test('the details of a changed query name it and link to it in Automation Studio, read once and only when opened', async () => {
    const event = CHANGE(1, {
        objectType: { id: 300, name: 'QueryDefinition' },
        object: { id: QUERY_ID, name: 'TargetName: Made_up_target' },
    });
    const tab = await page(
        withObjects([event], {
            [`fuel:automation/v1/queries/${QUERY_ID}`]: {
                body: { queryDefinitionId: QUERY_ID, name: 'Made-up query', key: 'Made_up_query' },
            },
        }),
    );
    await tab.open();
    // the list itself reads no object
    assert.deepEqual(
        tab.asked.map(({ route }) => route),
        ['auditEvents'],
    );
    tab.rows()[0].click();
    await tab.settle();
    const terms = [...objectOf(tab).querySelectorAll('dt, dd')].map((item) => item.textContent);
    assert.deepEqual(terms, ['Name', 'Made-up query', 'Key', 'Made_up_query']);
    assert.equal(linkOf(tab).textContent, 'Open in Automation Studio');
    assert.equal(
        linkOf(tab).href,
        `https://mc.s7.exacttarget.com/cloud/#app/Automation%20Studio/AutomationStudioFuel3/%23ActivityDetails/300/${QUERY_ID}`,
    );
    assert.equal(linkOf(tab).target, '_blank');
    // opened again: nothing is read twice
    tab.panel().querySelector('.sfmc-ux-tools-audit-back').click();
    tab.rows()[0].click();
    await tab.settle();
    assert.equal(tab.asked.length, 2);
    assert.equal(linkOf(tab).textContent, 'Open in Automation Studio');
});

test('an automation is linked by the address Automation Studio gives it', async () => {
    const event = CHANGE(1, {
        objectType: { id: 617, name: 'Automation' },
        object: { id: AUTOMATION_ID, name: 'Made-up automation' },
    });
    const tab = await page(
        withObjects([event], {
            [`fuel:automation/v1/automations/${AUTOMATION_ID}`]: {
                body: { id: AUTOMATION_ID, name: 'Made-up automation', key: 'made-up-key' },
            },
        }),
    );
    await tab.open();
    tab.rows()[0].click();
    await tab.settle();
    // seen live: this address opens that very automation
    assert.equal(
        linkOf(tab).href,
        'https://mc.s7.exacttarget.com/cloud/#app/Automation%20Studio/AutomationStudioFuel3/%23Instance/X1Z3XzFzZDJoRXlzVkwyakNRcEZ0QToyNTow',
    );
});

test('a data extension and an asset are linked like the other links of the extension, in the business unit of the event', async () => {
    const extension = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
    const events = [
        CHANGE(1, { objectType: { id: 310, name: 'DataExtension' }, object: { id: extension } }),
        CHANGE(2, { objectType: { id: 800, name: 'Assets' }, object: { id: '20460' } }),
    ];
    const tab = await page(
        withObjects(events, {
            [`fuel:data/v1/customobjects/${extension}`]: {
                body: { id: extension, name: 'Made-up DE', key: 'MADE-UP-DE' },
            },
            'fuel:asset/v1/content/assets/20460': {
                body: { id: 20460, name: 'Made-up email', customerKey: 'made-up-email' },
            },
        }),
    );
    await tab.open();
    tab.rows()[0].click();
    await tab.settle();
    assert.equal(
        linkOf(tab).href,
        `https://mc.s7.exacttarget.com/cloud/#app/Contact%20Builder/contactsmeta/admin.html?ux-tools=1001%23admin/data-extension/${extension}`,
    );
    tab.panel().querySelector('.sfmc-ux-tools-audit-back').click();
    tab.rows()[1].click();
    await tab.settle();
    assert.equal(
        linkOf(tab).href,
        'https://mc.s7.exacttarget.com/cloud/#app/Content%20Builder/ux-tools/1001/asset/20460',
    );
    assert.match(objectOf(tab).textContent, /made-up-email/);
    assert.deepEqual(
        tab.asked.map(({ parameters }) => parameters.get('$fields')),
        [null, null, 'id,name,customerKey'],
    );
});

test('an object that is gone, or that the user may not read, says so', async () => {
    const events = [
        CHANGE(1, { objectType: { id: 300, name: 'QueryDefinition' }, object: { id: QUERY_ID } }),
        CHANGE(2, { objectType: { id: 617, name: 'Automation' }, object: { id: AUTOMATION_ID } }),
    ];
    const tab = await page(
        withObjects(events, {
            [`fuel:automation/v1/automations/${AUTOMATION_ID}`]: { status: 403, body: {} },
        }),
    );
    await tab.open();
    tab.rows()[0].click();
    await tab.settle();
    assert.match(objectOf(tab).textContent, /Not found in this business unit/);
    assert.equal(linkOf(tab), null);
    tab.panel().querySelector('.sfmc-ux-tools-audit-back').click();
    tab.rows()[1].click();
    await tab.settle();
    assert.equal(objectOf(tab).textContent, 'Your user may not read this in Automation Studio.');
    // a refusal is asked for again the next time, a missing object is not
    tab.panel().querySelector('.sfmc-ux-tools-audit-back').click();
    tab.rows()[0].click();
    tab.panel().querySelector('.sfmc-ux-tools-audit-back').click();
    tab.rows()[1].click();
    await tab.settle();
    assert.equal(tab.asked.filter(({ route }) => route.startsWith('fuel:')).length, 3);
});

test('other types, and ids of another shape, read nothing', async () => {
    const events = [
        CHANGE(1),
        CHANGE(2, { objectType: { id: 324, name: 'ImportActivity' }, object: { id: QUERY_ID } }),
        CHANGE(3, { objectType: { id: 300, name: 'QueryDefinition' }, object: { id: '300' } }),
    ];
    const tab = await page(withObjects(events, {}));
    await tab.open();
    for (const index of [0, 1, 2]) {
        tab.rows()[index].click();
        await tab.settle();
        assert.equal(objectOf(tab), null);
        tab.panel().querySelector('.sfmc-ux-tools-audit-back').click();
    }
    assert.equal(tab.asked.length, 1);
});

test('an object read late does not fill the details of another event', async () => {
    const events = [
        CHANGE(1, { objectType: { id: 300, name: 'QueryDefinition' }, object: { id: QUERY_ID } }),
        CHANGE(2, { objectType: { id: 617, name: 'Automation' }, object: { id: AUTOMATION_ID } }),
    ];
    const answer = withObjects(events, {
        [`fuel:automation/v1/queries/${QUERY_ID}`]: { body: { name: 'Late query', key: 'late' } },
        [`fuel:automation/v1/automations/${AUTOMATION_ID}`]: {
            body: { name: 'Made-up automation', key: 'made-up' },
        },
    });
    const tab = await page((route, query) => ({
        ...answer(route, query),
        isHeld: route.includes('queries'),
    }));
    await tab.open();
    tab.rows()[0].click();
    tab.panel().querySelector('.sfmc-ux-tools-audit-back').click();
    tab.rows()[1].click();
    await tab.settle();
    tab.release();
    await tab.settle();
    assert.doesNotMatch(tab.panel().textContent, /Late query/);
    assert.match(objectOf(tab).textContent, /Made-up automation/);
});

test('a start by an automation says so in the list, the user filter and the details', async () => {
    const started = CHANGE(1, {
        employee: { id: -1000, employeeName: 'Unavailable', userName: 'Unavailable' },
        operation: { id: 8, name: 'Start' },
        objectType: { id: 324, name: 'ImportActivity' },
    });
    // a data extract started by an automation carries the id 0
    const extracted = CHANGE(4, {
        employee: { id: 0, employeeName: 'Unavailable', userName: 'Unavailable' },
        operation: { id: 8, name: 'Start' },
        objectType: { id: 73, name: 'DataExtractActivity' },
    });
    // the same id with another action is left as Marketing Cloud hands it out
    const viewed = CHANGE(2, {
        employee: { id: -1000, employeeName: 'Unavailable', userName: 'Unavailable' },
        operation: { id: 1, name: 'View' },
    });
    const tab = await page(pages([started, viewed, CHANGE(3), extracted]));
    await tab.open();
    assert.deepEqual(
        tab.rows().map((row) => tab.cells(row)[1]),
        [
            'Started by automation',
            'Unavailable',
            'Alex Example (alex.example)',
            'Started by automation',
        ],
    );
    const who = tab.panel().querySelector('select[aria-label="User"]');
    assert.ok([...who.options].some((option) => option.value === 'Started by automation'));
    tab.rows()[0].click();
    const values = [...tab.panel().querySelectorAll('dd')].map((item) => item.textContent);
    assert.ok(values.includes('Unavailable (started by automation)'));
});

test('the unticked actions are kept for the next time and only hide events', async () => {
    const events = [CHANGE(1), CHANGE(2, { operation: { id: 3, name: 'Delete' } })];
    const tab = await page(pages(events));
    await tab.open();
    tickAction(tab, 'Delete', false);
    assert.deepEqual([...tab.stored.at(-1).auditTrailUntickedActions], ['Delete']);
    // the next page load starts with Delete unticked; what was read is the same
    const next = await page(pages(events), { auditTrailUntickedActions: ['Delete', 42] });
    await next.open();
    assert.deepEqual(
        actionBoxes(next).map((box) => [box.value, box.checked]),
        [
            ['Create', true],
            ['Delete', false],
        ],
    );
    assert.equal(next.rows().length, 1);
    assert.equal(countOf(next), '1 of 2 events');
    tickAction(next, 'Delete', true);
    assert.equal(next.rows().length, 2);
    assert.deepEqual([...next.stored.at(-1).auditTrailUntickedActions], []);
});

test('the events are kept by business unit: a switch reads the other one, and switching back shows what was read', async () => {
    const tab = await page((route, query) =>
        pages([CHANGE(tab.unit.mid, { memberId: tab.unit.mid })])(route, query),
    );
    await tab.open();
    assert.equal(tab.cells(tab.rows()[0])[5], '1001');
    tab.panel().querySelector('.sfmc-ux-tools-audit-close').click();
    tab.unit.mid = 1002;
    await tab.open();
    assert.equal(tab.asked.length, 2);
    assert.equal(tab.cells(tab.rows()[0])[5], '1002');
    tab.panel().querySelector('.sfmc-ux-tools-audit-close').click();
    tab.unit.mid = 1001;
    await tab.open();
    assert.equal(tab.asked.length, 2);
    assert.equal(tab.cells(tab.rows()[0])[5], '1001');
});

test('a switch while reading stops the reading of the business unit before and drops it', async () => {
    const answer = pages([CHANGE(1), CHANGE(2)], 1);
    const tab = await page((route, query) => ({ ...answer(route, query), isHeld: true }));
    tab.entry().click();
    await tab.settle();
    tab.release();
    await tab.settle();
    tab.unit.mid = 1002;
    tab.panel().querySelector('.sfmc-ux-tools-audit-close').click();
    tab.entry().click();
    await tab.settle();
    // page 2 of business unit 1001 was asked for before the switch; then page 1 of 1002
    assert.deepEqual(
        tab.asked.map(({ parameters }) => parameters.get('$page')),
        ['1', '2', '1'],
    );
    tab.release();
    await tab.settle();
    tab.release();
    await tab.settle();
    tab.unit.mid = 1001;
    tab.panel().querySelector('.sfmc-ux-tools-audit-close').click();
    tab.entry().click();
    await tab.settle();
    // nothing half read is shown: business unit 1001 is read anew
    assert.equal(tab.asked.at(-1).parameters.get('$page'), '1');
});

test('a reading paused by closing the panel goes on only after reopening has checked the business unit', async () => {
    const answer = pages([CHANGE(1), CHANGE(2)], 1);
    const tab = await page((route, query) => ({ ...answer(route, query), isHeld: true }));
    tab.entry().click();
    await tab.settle();
    // closed while page 1 is on its way: the reading pauses before it asks for page 2
    tab.panel().querySelector('.sfmc-ux-tools-audit-close').click();
    tab.release();
    await tab.settle();
    assert.deepEqual(
        tab.asked.map(({ parameters }) => parameters.get('$page')),
        ['1'],
    );
    tab.unit.mid = 1002;
    tab.entry().click();
    await tab.settle();
    // page 2 is never asked for in the session of business unit 1002; 1002 starts at page 1
    assert.deepEqual(
        tab.asked.map(({ parameters }) => parameters.get('$page')),
        ['1', '1'],
    );
});

test('a panel closed again while it opens leaves the paused reading paused', async () => {
    const answer = pages([CHANGE(1), CHANGE(2)], 1);
    const tab = await page((route, query) => ({ ...answer(route, query), isHeld: true }));
    tab.entry().click();
    await tab.settle();
    tab.panel().querySelector('.sfmc-ux-tools-audit-close').click();
    tab.release();
    await tab.settle();
    // reopened and closed before the business unit is known
    tab.entry().click();
    tab.panel().querySelector('.sfmc-ux-tools-audit-close').click();
    await tab.settle();
    assert.deepEqual(
        tab.asked.map(({ parameters }) => parameters.get('$page')),
        ['1'],
    );
    // opened for good: the reading goes on with page 2
    tab.entry().click();
    await tab.settle();
    assert.deepEqual(
        tab.asked.map(({ parameters }) => parameters.get('$page')),
        ['1', '2'],
    );
});

test('on a parent business unit, the object of an event of a child is not read; it says where it happened', async () => {
    const extension = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
    const events = [
        CHANGE(1, {
            memberId: 2002,
            objectType: { id: 300, name: 'QueryDefinition' },
            object: { id: QUERY_ID },
        }),
        CHANGE(2, {
            memberId: 2002,
            objectType: { id: 310, name: 'DataExtension' },
            object: { id: extension },
        }),
    ];
    const tab = await page(withObjects(events, {}));
    await tab.open();
    tab.rows()[0].click();
    await tab.settle();
    assert.equal(
        objectOf(tab).textContent,
        'This belongs to another business unit, 2002, so it cannot be read here. Switch to that business unit to open it in Automation Studio.',
    );
    tab.panel().querySelector('.sfmc-ux-tools-audit-back').click();
    tab.rows()[1].click();
    await tab.settle();
    // the link of Contact Builder asks to switch the business unit itself
    assert.match(linkOf(tab).href, /ux-tools=2002%23admin\/data-extension\//);
    assert.equal(tab.asked.length, 1);
});

test('the business units are named, and the parent offers a filter of them with a note to switch for speed', async () => {
    const names = {
        deepLinkBusinessUnits: {
            1000: {
                name: 'Made-up parent',
                units: { 1000: 'Made-up parent', 2002: 'Made-up child' },
            },
        },
    };
    const events = [
        CHANGE(1, { memberId: 2002 }),
        CHANGE(2, { memberId: 1000 }),
        CHANGE(3, { memberId: 3003 }),
    ];
    const tab = await page(pages(events), names);
    tab.unit.mid = 1000;
    await tab.open();
    assert.match(
        tab.panel().querySelector('.sfmc-ux-tools-audit-scope').textContent,
        /parent business unit.*switch to it/,
    );
    assert.deepEqual(
        tab.rows().map((row) => tab.cells(row)[5]),
        ['Made-up child', 'Made-up parent', '3003'],
    );
    const units = tab.panel().querySelector('select[aria-label="Business unit"]');
    assert.deepEqual(
        [...units.options].map((option) => option.value),
        ['', '3003', 'Made-up child', 'Made-up parent'],
    );
    units.value = 'Made-up child';
    units.dispatchEvent(new tab.window.Event('change'));
    assert.equal(tab.rows().length, 1);
    tab.rows()[0].click();
    const values = [...tab.panel().querySelectorAll('dd')].map((item) => item.textContent);
    assert.ok(values.includes('Made-up child (2002)'));
    assert.ok(values.includes('Made-up parent (1000)'));
    // a child business unit lists only its own events: no such filter there
    const child = await page(pages([CHANGE(1)]), names);
    await child.open();
    assert.equal(child.panel().querySelector('select[aria-label="Business unit"]'), null);
    assert.match(
        child.panel().querySelector('.sfmc-ux-tools-audit-scope').textContent,
        /only the events of this business unit/,
    );
});

test('a tab clicked while the panel is opened is the one shown', async () => {
    const tab = await page((route, query) =>
        route === 'auditEvents' ? pages([CHANGE(1)])(route, query) : pages([SIGN_IN])(route, query),
    );
    tab.entry().click();
    tab.panel().querySelector('[data-kind="sign-ins"]').click();
    await tab.settle();
    assert.equal(tab.panel().querySelector('[aria-selected="true"]').textContent, 'Sign-ins');
    assert.deepEqual(
        tab.asked.map(({ route }) => route),
        ['securityEvents'],
    );
});

test('a switch while Show reads the new events keeps the list read in full', async () => {
    let isHeld = false;
    const tab = await page((route, query) => ({ ...pages([CHANGE(1)])(route, query), isHeld }));
    await tab.open();
    isHeld = true;
    tab.panel().querySelector('.sfmc-ux-tools-audit-show').click();
    await tab.settle();
    isHeld = false;
    tab.unit.mid = 1002;
    tab.panel().querySelector('.sfmc-ux-tools-audit-close').click();
    await tab.open();
    // the answer for 1001 comes after the switch and is dropped
    tab.release();
    await tab.settle();
    const asked = tab.asked.length;
    tab.unit.mid = 1001;
    tab.panel().querySelector('.sfmc-ux-tools-audit-close').click();
    await tab.open();
    assert.equal(tab.asked.length, asked);
    assert.equal(tab.rows().length, 1);
    assert.equal(countOf(tab), '1 events');
});

test('the file of the parent says all business units, or the one the filter keeps', async () => {
    const tab = await page(pages([CHANGE(1, { memberId: 2002 }), CHANGE(2, { memberId: 1000 })]));
    tab.unit.mid = 1000;
    await tab.open();
    const names = [];
    tab.window.URL.createObjectURL = () => 'blob:made-up';
    tab.window.URL.revokeObjectURL = () => {};
    const create = tab.document.createElement.bind(tab.document);
    tab.document.createElement = (tag) => {
        const element = create(tag);
        if (tag === 'a') {
            element.addEventListener('click', (clicked) => {
                clicked.preventDefault();
                names.push(element.download);
            });
        }
        return element;
    };
    const download = tab.panel().querySelector('.sfmc-ux-tools-audit-download');
    download.click();
    const units = tab.panel().querySelector('select[aria-label="Business unit"]');
    units.value = '2002';
    units.dispatchEvent(new tab.window.Event('change'));
    download.click();
    assert.match(names[0], /^audit-trail-changes-all-bus-1000-\d{4}-\d{2}-\d{2}-to-/u);
    assert.match(names[1], /^audit-trail-changes-2002-\d{4}-\d{2}-\d{2}-to-/u);
});

test('the note on the business units follows a switch that Show finds', async () => {
    const tab = await page(pages([CHANGE(1)]));
    await tab.open();
    const scope = tab.panel().querySelector('.sfmc-ux-tools-audit-scope');
    assert.match(scope.textContent, /only the events of this business unit/);
    tab.unit.mid = 1000;
    tab.panel().querySelector('.sfmc-ux-tools-audit-show').click();
    await tab.settle();
    assert.match(scope.textContent, /This is the parent business unit/);
});

test('in German, the entry, the panel and its list are drawn in German', async () => {
    const tab = await page(pages([CHANGE(1), CHANGE(2)]), {}, 'de-DE');
    assert.equal(tab.entry().textContent.trim(), 'Audit Trail');
    // the name of the extension is not translated
    const icon = tab.entry().querySelector('img');
    assert.match(icon.title, /^SFMC UX Tools: hat diesen Menüeintrag hinzugefügt/);
    assert.equal(icon.alt, 'SFMC UX Tools');
    await tab.open();
    assert.deepEqual(
        [...tab.panel().querySelectorAll('[data-kind]')].map((item) => item.textContent),
        ['Änderungen', 'Anmeldungen'],
    );
    assert.deepEqual(tab.headers(), [
        'Zeit',
        'Benutzer',
        'Aktion',
        'Objekttyp',
        'Objekt',
        'Business Unit',
    ]);
    assert.equal(
        tab.panel().querySelector('.sfmc-ux-tools-audit-count').textContent,
        '2 Ereignisse',
    );
    assert.equal(
        tab.panel().querySelector('.sfmc-ux-tools-audit-download').textContent,
        'CSV herunterladen',
    );
    assert.equal(
        tab.panel().querySelector('.sfmc-ux-tools-audit-search').placeholder,
        'Alle Felder durchsuchen',
    );
    // each date field stands inside its label
    const [from, to] = tab.panel().querySelectorAll('label');
    assert.equal(from.firstChild.textContent, 'Von ');
    assert.equal(to.firstChild.textContent, 'bis ');
    assert.ok(from.querySelector('input'));
});
