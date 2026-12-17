import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const loadScript = read('../src/automation-schedule-load.js');
const ruleScript = read('../src/automation-list-rule.js');
const script = read('../src/automation-list.js');
const manifest = JSON.parse(read('../src/manifest.json'));
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const NAME = 'sfmc-ux-tools-automation-list';
const ROW_BOX = 'input[data-sfmc-ux-tools-automation-list="row"]';
const ALL_BOX = 'input[data-sfmc-ux-tools-automation-list="all"]';
const SYMBOL = '[data-sfmc-ux-tools-automation-list="symbol"]';
const GUTTER = '[data-sfmc-ux-tools-automation-list="gutter"]';
const BASE = '/AutomationStudioFuel3/fuelapi/';
const NOTIFICATIONS = 'legacy/v1/beta/automations/notifications/';
const LIST = 'legacy/v1/beta/automations/automation/definition/';
const ACCOUNT = 'platform-internal/v1/accounts/@current';
const TOKEN = 'platform/v1/tokenContext';
const UNIT = { accountId: 7, name: 'Test unit' };
const LEAVE = { mode: 'leave', addresses: [] };

/**
 * Builds a notification as this extension holds it.
 *
 * @param {string} type Error or Complete
 * @param {string} name the part of the address before the @
 * @param {string} [note] its note
 * @returns {object} the notification
 */
const worker = (type, name, note = '') => ({ type, address: `${name}@example.com`, note });
/**
 * Builds a notification as Marketing Cloud answers it.
 *
 * @param {string} notificationType Error or Complete
 * @param {string} name the part of the address before the @
 * @param {string} [body] its note
 * @returns {object} the notification
 */
const stored = (notificationType, name, body = '') => ({
    programId: 'another form of the id',
    id: `${notificationType} ${name}`,
    notificationType,
    definition: `${name}@example.com`,
    body,
    channelType: 'Account',
});

/**
 * Builds an automation as the list of Marketing Cloud's API has it.
 *
 * @param {...number} kinds the kinds of its activities
 * @returns {object} the automation
 */
const entry = (...kinds) => ({
    processes: [{ workerCounts: kinds.map((objectTypeId) => ({ objectTypeId })) }],
});

/**
 * Loads the rules the way a page does.
 *
 * @returns {object} the rules, whose answers are copies, because objects of the page are none of the test
 */
function load() {
    const { window } = new JSDOM('', { runScripts: 'outside-only' });
    window.eval(loadScript);
    window.eval(ruleScript);
    const { isSystem } = window.sfmcUxToolsAutomationLoad;
    const own = window.sfmcUxToolsAutomationListRule;
    const copied = Object.fromEntries(
        Object.entries(own).map(([name, rule]) => [
            name,
            typeof rule === 'function'
                ? (...given) => structuredClone(rule(...given))
                : structuredClone(rule),
        ]),
    );
    return { ...copied, refusal: (entry) => own.refusal(entry, isSystem) };
}

test('addresses are taken apart at commas, semicolons, spaces and line breaks, each once', () => {
    const { split } = load();
    assert.deepEqual(split('a@example.com, b@example.com;c@example.com\nd@example.com\t'), [
        'a@example.com',
        'b@example.com',
        'c@example.com',
        'd@example.com',
    ]);
    assert.deepEqual(split('A@example.com,a@EXAMPLE.com'), ['A@example.com']);
    assert.deepEqual(split('<a@example.com>; "b@example.com"'), ['a@example.com', 'b@example.com']);
    assert.deepEqual(split(' ,; '), []);
});

test('an email address has one @ and a domain with a dot', () => {
    const { isAddress } = load();
    for (const text of ['a@example.com', 'a.b+c@mail.example.com', "o'neil@example.com"]) {
        assert.equal(isAddress(text), true, text);
    }
    for (const text of [
        '',
        'a',
        'a@',
        '@example.com',
        'a@example',
        'a@b@example.com',
        'a@x..com',
    ]) {
        assert.equal(isAddress(text), false, text);
    }
});

test('the answer of Marketing Cloud is read, and whatever is not known keeps it from being changed', () => {
    const { read: readAnswer } = load();
    assert.deepEqual(readAnswer({ programId: 'p' }), { workers: [] });
    assert.deepEqual(readAnswer({ programId: 'p', workers: [] }), { workers: [] });
    assert.deepEqual(
        readAnswer({
            programId: 'p',
            workers: [stored('Error', 'a', 'look'), { ...stored('Complete', 'b'), body: null }],
        }),
        { workers: [worker('Error', 'a', 'look'), worker('Complete', 'b')] },
    );
    for (const answer of [undefined, null, [], 'text', {}, { programId: 5 }]) {
        const { workers, problem } = readAnswer(answer);
        assert.equal(workers, undefined);
        assert.match(problem, /could not be read/);
    }
    assert.match(readAnswer({ programId: 'p', more: 1 }).problem, /does not know/);
    const skip = readAnswer({
        programId: 'p',
        workers: [stored('Error', 'a'), stored('Skip', 'b')],
    });
    assert.deepEqual(skip.workers, [worker('Error', 'a')]);
    assert.match(skip.problem, /“Skip”/);
    for (const more of [
        { definition: '' },
        { definition: 'a@example.com,b@example.com' },
        { definition: undefined },
        { body: 5 },
        { channelType: 'Other' },
    ]) {
        const answer = { programId: 'p', workers: [{ ...stored('Error', 'a'), ...more }] };
        assert.match(readAnswer(answer).problem, /does not know/, JSON.stringify(more));
    }
    assert.match(readAnswer({ programId: 'p', workers: [null] }).problem, /does not know/);
});

test("Marketing Cloud's own automations and those with unreadable activities are refused", () => {
    const { refusal } = load();
    assert.equal(refusal(entry(300)), undefined);
    assert.equal(refusal(entry(425, 300)), undefined);
    assert.equal(refusal({ processes: [] }), undefined);
    assert.match(refusal(entry(425)), /feature of its own, such as Einstein/);
    assert.match(refusal(), /not in the list/);
    // seen live: without steps the list has no "processes" at all
    assert.equal(refusal({}), undefined);
    for (const unknown of [
        { processes: null },
        { processes: [{}] },
        { processes: [null] },
        entry(undefined),
        entry(300, '425'),
    ]) {
        assert.match(refusal(unknown), /activities could not be read/, JSON.stringify(unknown));
    }
});

test('each way to change the addresses gives the complete list of notifications', () => {
    const { plan } = load();
    const workers = [
        worker('Error', 'a', 'note'),
        worker('Error', 'b', 'note'),
        worker('Complete', 'a', 'done'),
    ];
    const change = (choice) => plan(workers, { Error: choice, Complete: LEAVE });
    const complete = worker('Complete', 'a', 'done');
    const c = 'c@example.com';

    assert.deepEqual(change(LEAVE), workers);
    // a new address gets the note the others of its type share; one that is there stays once
    assert.deepEqual(change({ mode: 'add', addresses: ['A@example.com', c] }), [
        worker('Error', 'a', 'note'),
        worker('Error', 'b', 'note'),
        worker('Error', 'c', 'note'),
        complete,
    ]);
    assert.deepEqual(change({ mode: 'remove', addresses: ['A@EXAMPLE.com', c] }), [
        worker('Error', 'b', 'note'),
        complete,
    ]);
    assert.deepEqual(change({ mode: 'replace', addresses: [c, 'b@example.com'] }), [
        worker('Error', 'b', 'note'),
        worker('Error', 'c', 'note'),
        complete,
    ]);
    assert.deepEqual(change({ mode: 'replace', addresses: [] }), [complete]);
});

test('notes are kept per address unless a new one is written', () => {
    const { plan } = load();
    const workers = [worker('Error', 'a', 'one'), worker('Error', 'b', 'two')];
    const change = (choice) => plan(workers, { Error: choice, Complete: LEAVE });
    // the notes differ, so a new address gets none of them
    assert.deepEqual(change({ mode: 'add', addresses: ['c@example.com'] }), [
        ...workers,
        worker('Error', 'c'),
    ]);
    assert.deepEqual(change({ ...LEAVE, note: 'new' }), [
        worker('Error', 'a', 'new'),
        worker('Error', 'b', 'new'),
    ]);
    assert.deepEqual(change({ mode: 'remove', addresses: ['a@example.com'], note: '' }), [
        worker('Error', 'b'),
    ]);
    // a type nobody is told about has no note either
    assert.deepEqual(plan([], { Error: { ...LEAVE, note: 'new' }, Complete: LEAVE }), []);
});

test('what cannot be carried out is said before anything is shown', () => {
    const { mistake } = load();
    const say = (Error, Complete = LEAVE) => mistake({ Error, Complete });
    assert.match(say(LEAVE), /Nothing to change/);
    assert.match(say({ mode: 'add', addresses: [] }), /Skipped Run: enter at least one address/);
    assert.match(say(LEAVE, { mode: 'remove', addresses: [] }), /^Run Completion: enter/);
    assert.match(say({ mode: 'add', addresses: ['x', 'a@example.com'] }), /“x” is not an email/);
    assert.match(say({ mode: 'replace', addresses: ['x', 'y'] }), /“x”, “y” are not email/);
    assert.equal(say({ mode: 'add', addresses: ['a@example.com'] }), undefined);
    assert.equal(say({ mode: 'replace', addresses: [] }), undefined);
    // an odd address that is stored can be removed
    assert.equal(say({ mode: 'remove', addresses: ['x'] }), undefined);
    assert.equal(say({ ...LEAVE, note: '' }), undefined);
});

test('two lists of notifications are the same whatever their order and spelling', () => {
    const { isSame } = load();
    const one = [worker('Error', 'a', 'x\ny'), worker('Complete', 'b')];
    assert.equal(isSame(one, [worker('Complete', 'B'), worker('Error', 'a', 'x\r\ny ')]), true);
    assert.equal(isSame(one, [worker('Error', 'a', 'x\ny')]), false);
    assert.equal(isSame(one, [worker('Error', 'a'), worker('Complete', 'b')]), false);
    assert.equal(isSame(one, [worker('Complete', 'a', 'x\ny'), worker('Error', 'b')]), false);
});

test('the request holds one worker per address', () => {
    const { request } = load();
    assert.deepEqual(request('id', [worker('Error', 'a', 'note')]), {
        programId: 'id',
        workers: [
            {
                programId: 'id',
                notificationType: 'Error',
                definition: 'a@example.com',
                body: 'note',
                channelType: 'Account',
            },
        ],
    });
    assert.deepEqual(request('id', []), { programId: 'id', workers: [] });
});

test('the addresses in use are counted per automation, the most frequent first', () => {
    const { used } = load();
    assert.deepEqual(
        used([
            [worker('Error', 'b'), worker('Error', 'a'), worker('Error', 'a')],
            [worker('Error', 'B'), worker('Complete', 'c')],
        ]),
        {
            Error: [
                { address: 'b@example.com', count: 2 },
                { address: 'a@example.com', count: 1 },
            ],
            Complete: [{ address: 'c@example.com', count: 1 }],
        },
    );
});

test('the hover of the symbol names both types with their addresses', () => {
    const { symbol } = load();
    const { halves, isKnown, hover } = symbol({
        workers: [worker('Error', 'a'), worker('Error', 'b', 'look')],
    });
    assert.equal(isKnown, true);
    assert.deepEqual(halves, [
        { type: 'Error', isOn: true },
        { type: 'Complete', isOn: false },
    ]);
    assert.match(
        hover,
        /Runtime Error or Skipped Run: a@example\.com; b@example\.com \(note: “look”\)\nRun Completion: nobody$/,
    );
    assert.equal(symbol().isKnown, false);
    assert.match(symbol().hover, /Reading/);
    assert.match(symbol({ problem: 'Not read.' }).hover, /Not read\.$/);
    assert.match(symbol({ workers: [], problem: 'Odd.' }).hover, /nobody\nOdd\.$/);
});

/**
 * A row of Automation Studio's list, as read on a live account (2026-12-13).
 *
 * @param {string} id the automation
 * @returns {string} the row
 */
const row = (id) =>
    `<tr><td class="overviewName"><a href="#Instance/${id}">name of ${id}</a></td><td>Dec 3, 2026</td></tr>`;

/**
 * Automation Studio's list with the script running in it, and an account that stores what is
 * written.
 *
 * @param {Object.<string, object[]>} account the notifications by automation, as Marketing Cloud stores them
 * @param {object} [options] what differs from an account where all goes well
 * @param {(path: string, method: string, asked: string[]) => object|undefined} [options.answer] an answer instead of the usual one: {status, body}, or {isDown: true} for none
 * @param {Object.<string, number[]>} [options.kinds] the kinds of the activities by automation
 * @returns {Promise.<object>} the page and helpers
 */
async function page(account, { answer = () => {}, kinds = {} } = {}) {
    const { window } = new JSDOM(
        '<!doctype html><body><div id="overview" class="repeater"><div class="repeater-header"><div class="repeater-header-left"></div></div><div class="repeater-list"><table><thead><tr><th>Name</th><th>Last Run</th></tr></thead><tbody></tbody></table></div></div></body>',
        {
            runScripts: 'outside-only',
            url: 'https://mc.s7.marketingcloudapps.com/AutomationStudioFuel3/',
        },
    );
    window.eval(`
        HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
        HTMLDialogElement.prototype.close = function () {
            this.removeAttribute('open');
            this.dispatchEvent(new Event('close'));
        };
    `);
    window.chrome = { runtime: { getURL: (path) => `chrome-extension://id/${path}` } };
    const asked = [];
    const written = [];
    const usual = (path, method, body) => {
        if (path === ACCOUNT) {
            return { body: UNIT };
        }
        if (path.startsWith(`${LIST}?`)) {
            const entry = Object.keys(account).map((id) => ({
                id,
                processes: [
                    {
                        workerCounts: (kinds[id] ?? [300]).map((objectTypeId) => ({
                            objectTypeId,
                        })),
                    },
                ],
            }));
            return { body: { entry, totalResults: entry.length } };
        }
        const id = decodeURIComponent(path.slice(NOTIFICATIONS.length));
        if (method === 'POST') {
            account[id] = body.workers;
            return {};
        }
        return {
            body: account[id].length
                ? { programId: 'p', workers: account[id] }
                : { programId: 'p' },
        };
    };
    window.fetch = async (address, { method, body }) => {
        const path = address.slice(BASE.length);
        assert.ok(address.startsWith(BASE));
        asked.push(`${method} ${path}`);
        const sent = body && JSON.parse(body);
        if (method !== 'GET') {
            written.push({ path, sent });
        }
        const own = answer(path, method, asked);
        if (own?.isDown) {
            throw new TypeError('Failed to fetch');
        }
        const given = own || usual(path, method, sent);
        const { status = 200 } = given;
        return {
            ok: status === 200,
            status,
            json: async () => {
                if (given.body === undefined) {
                    throw new SyntaxError('no JSON');
                }
                return structuredClone(given.body);
            },
        };
    };
    const { document } = window;
    const settle = async () => {
        // until nothing is asked any more
        let before;
        do {
            before = asked.length;
            await tick();
            await tick();
        } while (asked.length !== before);
    };
    const fill = async (...ids) => {
        document.querySelector('tbody').innerHTML = ids.map((id) => row(id)).join('');
        await settle();
    };
    window.eval(loadScript);
    window.eval(ruleScript);
    window.eval(script);
    await fill(...Object.keys(account));
    const dialog = () => document.querySelector('dialog');
    const find = (part, from = document) => from.querySelector(`.${NAME}-${part}`);
    return {
        window,
        document,
        account,
        asked,
        written,
        fill,
        settle,
        dialog,
        find,
        boxes: () => [...document.querySelectorAll(ROW_BOX)],
        all: () => document.querySelector(ALL_BOX),
        symbol: (id) =>
            [...document.querySelectorAll('td a')]
                .find((link) => link.getAttribute('href') === `#Instance/${id}`)
                .closest('td')
                .querySelector(SYMBOL),
        button: (text) =>
            [...dialog().querySelectorAll('button')].find((button) => button.textContent === text),
        press: async (text) => {
            [...dialog().querySelectorAll('button')]
                .find((button) => button.textContent === text)
                .click();
            await settle();
        },
        text: () => dialog().textContent,
        /**
         * Ticks automations and opens the dialog for them.
         *
         * @param {...string} ids the automations
         */
        edit: async (...ids) => {
            for (const box of document.querySelectorAll(ROW_BOX)) {
                if (ids.includes(box.value)) {
                    box.click();
                }
            }
            find('edit').click();
            await settle();
        },
        /**
         * Chooses what to do with the addresses of a type.
         *
         * @param {string} type the type
         * @param {string} mode leave, add, remove or replace
         * @param {string} [typed] what is typed into the field for the addresses
         * @returns {Element} the part of the dialog for the type
         */
        choose: (type, mode, typed = '') => {
            const field = [...dialog().querySelectorAll('fieldset')].find(
                (part) => part.dataset.type === type,
            );
            const select = field.querySelector('select');
            select.value = mode;
            select.dispatchEvent(new window.Event('change', { bubbles: true }));
            find('address', field).value = typed;
            return field;
        },
    };
}

const PREVIEW = 'Show what will change';

test('each row gets one checkbox and one symbol in its own cell, and no cell is added', async () => {
    const at = await page({ 1: [stored('Error', 'a')], 2: [], 3: [stored('Complete', 'b')] });
    assert.equal(at.boxes().length, 3);
    assert.equal(at.document.querySelectorAll(':scope tbody td').length, 6);
    const classes = (id) =>
        [...at.symbol(id).querySelectorAll('path')].map((path) =>
            path.getAttribute('class').slice(NAME.length + 1),
        );
    // a lit half has a sign of its own, not only a colour
    assert.deepEqual(classes('1'), ['error', 'sign', 'off']);
    assert.deepEqual(classes('2'), ['off', 'off']);
    assert.deepEqual(classes('3'), ['off', 'complete', 'sign']);
    assert.match(at.symbol('1').title, /Skipped Run: a@example\.com\nRun Completion: nobody/);
    assert.equal(at.symbol('1').getAttribute('aria-label'), at.symbol('1').title);
    assert.ok(at.document.querySelector('th').classList.contains(`${NAME}-gutter-head`));
    assert.ok(at.find('icon').title && at.boxes().every((box) => box.title));
    // one request per row, and none while the list stays
    assert.equal(at.asked.length, 3);
    at.document.querySelector('#overview').append('more');
    await at.settle();
    assert.equal(at.asked.length, 3);
    assert.equal(at.document.querySelectorAll(`.${NAME}-bar`).length, 1);
    // beside the search field: the list lies over all that stands right before it
    assert.ok(at.document.querySelector(`.repeater-header-left + .${NAME}-bar`));
});

test('notifications are read again after the list was left, and a failed read is said', async () => {
    let isDown = true;
    const at = await page({ 1: [stored('Error', 'a')] }, { answer: () => isDown && { isDown } });
    assert.match(at.symbol('1').title, /could not be read/);
    assert.equal(at.symbol('1').className, `${NAME}-symbol-unknown`);
    isDown = false;
    at.window.dispatchEvent(new at.window.Event('hashchange'));
    await at.settle();
    assert.match(at.symbol('1').title, /a@example\.com/);
});

test('a row that the page copied gets its own symbol and checkbox once', async () => {
    const at = await page({ 1: [stored('Error', 'a')], 2: [] });
    const [first] = at.document.querySelectorAll(':scope tbody tr');
    const copy = first.cloneNode(true);
    copy.querySelector('a').setAttribute('href', '#Instance/2');
    copy.cells[1].append(copy.querySelector(GUTTER).cloneNode(true));
    at.document.querySelector('tbody').replaceChildren(first, copy);
    await at.settle();
    assert.deepEqual(
        at.boxes().map((box) => box.value),
        ['1', '2'],
    );
    assert.match(at.symbol('2').title, /Skipped Run: nobody/);
});

test('the selection covers the rows shown and is cleared when the list changes', async () => {
    const at = await page({ 1: [], 2: [], 3: [] });
    const count = () => at.find('count').textContent;
    const edit = at.find('edit');
    assert.equal(edit.disabled, true);
    at.boxes()[0].click();
    assert.equal(count(), '1 selected');
    assert.equal(edit.disabled, false);
    assert.equal(at.all().indeterminate, true);
    at.all().click();
    assert.equal(count(), '3 selected');
    assert.ok(at.boxes().every((box) => box.checked));
    at.all().click();
    assert.equal(count(), '0 selected');

    for (const next of [['2', '1', '3'], ['1'], ['1', '2']]) {
        at.all().click();
        assert.equal(edit.disabled, false);
        await at.fill(...next);
        assert.equal(count(), '0 selected', next.join(' '));
        assert.equal(edit.disabled, true);
        assert.ok(at.boxes().every((box) => !box.checked));
    }
    // the same rows drawn at once again are the same list
    at.boxes()[1].click();
    await at.fill('1', '2');
    assert.equal(count(), '1 selected');
    await at.fill();
    assert.equal(at.find('bar'), null);
    await at.fill('1', '2');
    assert.equal(count(), '0 selected');
});

test('a click in the room of the checkbox does not reach the page', async () => {
    const at = await page({ 1: [] });
    let clicks = 0;
    at.document.querySelector('tbody').addEventListener('click', () => {
        clicks++;
    });
    at.boxes()[0].click();
    at.find('gutter').click();
    assert.equal(clicks, 0);
    assert.equal(at.boxes()[0].checked, true);
    at.document.querySelector(':scope tbody td:last-child').click();
    assert.equal(clicks, 1);
});

test('the dialog shows what will change, changes it and gives it back', async () => {
    const at = await page({
        1: [stored('Error', 'a', 'note'), stored('Complete', 'z')],
        2: [],
        3: [stored('Error', 'new')],
    });
    await at.edit('1', '2', '3');
    assert.match(at.text(), /Business unit: Test unit \(MID 7\)/);
    assert.match(at.text(), /a@example\.com \(1\)/);
    at.choose('Error', 'add', 'new@example.com');
    await at.press(PREVIEW);
    assert.equal(at.written.length, 0);
    assert.match(
        at.text(),
        /name of 1Runtime Error or Skipped Run: a@example\.com \(note: “note”\) → a@example\.com, new@example\.com \(note: “note”\)Run Completion: stays z@example\.com/,
    );
    assert.match(at.text(), /nobody → new@example\.com/);
    assert.match(at.text(), /Already as wanted \(1\)name of 3/);
    await at.press('Change 2 automations');
    assert.equal(at.written.length, 2);
    assert.deepEqual(
        at.account[1].map(({ notificationType, definition, body }) => [
            notificationType,
            definition,
            body,
        ]),
        [
            ['Error', 'a@example.com', 'note'],
            ['Error', 'new@example.com', 'note'],
            ['Complete', 'z@example.com', ''],
        ],
    );
    assert.match(at.text(), /2 changed\./);
    assert.match(at.symbol('2').title, /new@example\.com/);

    await at.press('Undo');
    assert.match(at.text(), /2 changed back\./);
    assert.deepEqual(
        at.account[1].map(({ definition }) => definition),
        ['a@example.com', 'z@example.com'],
    );
    assert.deepEqual(at.account[2], []);
    assert.match(at.symbol('2').title, /Skipped Run: nobody/);
    await at.press('Close');
    assert.equal(at.dialog(), null);
});

test('addresses become bubbles, wrong ones are marked and keep the preview away', async () => {
    const at = await page({ 1: [stored('Error', 'a')] });
    await at.edit('1');
    const field = at.choose('Error', 'replace', 'x');
    const input = at.find('address', field);
    // no list of the browser or of a password manager over the window
    assert.equal(input.autocomplete, 'off');
    const bubbles = () =>
        [...field.querySelectorAll(`.${NAME}-bubble`)].map((bubble) => bubble.firstChild.data);
    const paste = new at.window.Event('paste', { cancelable: true });
    paste.clipboardData = { getData: () => ',b@example.com; c@example.com\nb@example.com' };
    input.setSelectionRange(1, 1);
    input.dispatchEvent(paste);
    input.value = 'd@example.com';
    input.dispatchEvent(new at.window.KeyboardEvent('keydown', { key: ';', cancelable: true }));
    assert.deepEqual(bubbles(), ['⚠ ', 'b@example.com', 'c@example.com', 'd@example.com']);
    await at.press(PREVIEW);
    assert.match(at.find('mistake').textContent, /“x” is not an email address/);
    at.find('take-out', field).click();
    assert.equal(at.find('mistake').textContent, '');
    assert.deepEqual(bubbles(), ['b@example.com', 'c@example.com', 'd@example.com']);
    // an address in use is put in with a click
    at.find('used', field).click();
    await at.press(PREVIEW);
    assert.match(
        at.text(),
        /a@example\.com → a@example\.com, b@example\.com, c@example\.com, d@example\.com/,
    );
    // what was chosen is still there on the way back
    await at.press('Back');
    assert.equal(bubbles().length, 4);
});

test('a new note is written only when asked for', async () => {
    const at = await page({ 1: [stored('Error', 'a', 'old')] });
    await at.edit('1');
    const field = at.choose('Error', 'leave');
    assert.equal(at.find('bubbles', field).hidden, true);
    assert.equal(at.find('note', field).hidden, true);
    at.find('check', field).click();
    assert.equal(at.find('note', field).hidden, false);
    at.find('note', field).value = 'new';
    await at.press(PREVIEW);
    assert.match(at.text(), /\(note: “old”\) → a@example\.com \(note: “new”\)/);
    await at.press('Change 1 automation');
    assert.equal(at.account[1][0].body, 'new');
});

test('system automations, unknown types and unread ones are refused with a reason', async () => {
    const at = await page(
        { 1: [], 2: [stored('Skip', 'a')], 3: [], 4: [], 5: [] },
        {
            kinds: { 1: [425], 3: [undefined] },
            answer: (path) => path === `${NOTIFICATIONS}4` && { status: 500 },
        },
    );
    await at.edit('1', '2', '3', '4', '5');
    assert.match(at.text(), /For 1 automation:/);
    assert.match(at.text(), /Cannot be changed here \(4\)/);
    assert.match(at.text(), /name of 1Marketing Cloud created it/);
    assert.match(at.text(), /name of 2It has a notification of the type “Skip”/);
    assert.match(at.text(), /name of 3Its activities could not be read/);
    assert.match(at.text(), /name of 4Its notifications could not be read/);
    at.choose('Complete', 'add', 'a@example.com');
    await at.press(PREVIEW);
    await at.press('Change 1 automation');
    assert.deepEqual(
        at.written.map(({ path }) => path),
        [`${NOTIFICATIONS}5`],
    );
});

test('nothing is offered when the list of automations or the business unit cannot be read', async () => {
    const unlisted = await page(
        { 1: [] },
        { answer: (path) => path.startsWith(LIST) && { status: 500 } },
    );
    await unlisted.edit('1');
    assert.match(unlisted.text(), /list of automations could not be read/);
    assert.equal(unlisted.dialog().querySelectorAll('select').length, 0);

    const nowhere = await page(
        { 1: [] },
        { answer: (path) => [ACCOUNT, TOKEN].includes(path) && { status: 403 } },
    );
    await nowhere.edit('1');
    assert.match(nowhere.text(), /could not be read which business unit/);
    assert.equal(nowhere.dialog().querySelectorAll('select').length, 0);
});

test('the business unit is named by its MID where its name cannot be read', async () => {
    const at = await page(
        { 1: [] },
        {
            answer: (path) =>
                (path === ACCOUNT && { status: 403 }) ||
                (path === TOKEN && { body: { organization: { id: 7 } } }),
        },
    );
    await at.edit('1');
    assert.match(at.text(), /Business unit: MID 7/);
});

test('the run stops before the first write when the business unit changed', async () => {
    let unit = UNIT;
    const at = await page({ 1: [] }, { answer: (path) => path === ACCOUNT && { body: unit } });
    await at.edit('1');
    at.choose('Error', 'add', 'a@example.com');
    await at.press(PREVIEW);
    unit = { accountId: 8, name: 'Other unit' };
    await at.press('Change 1 automation');
    assert.match(
        at.text(),
        /Nothing was changed: you are in another business unit now, Other unit/,
    );
    assert.equal(at.written.length, 0);
});

test('an automation that was changed after the preview is skipped, also by Undo', async () => {
    const at = await page({ 1: [], 2: [] });
    await at.edit('1', '2');
    at.choose('Error', 'add', 'a@example.com');
    await at.press(PREVIEW);
    at.account[1] = [stored('Error', 'other')];
    await at.press('Change 2 automations');
    assert.match(at.text(), /1 changed, 1 skipped\./);
    assert.match(
        at.text(),
        /name of 1Not changed, because its notifications were changed elsewhere/,
    );
    assert.equal(at.written.length, 1);
    at.account[2] = [stored('Error', 'other')];
    await at.press('Undo');
    assert.match(at.text(), /1 skipped\./);
    assert.equal(at.written.length, 1);
    // what it had is told instead, and the way back stays open
    assert.match(
        at.text(),
        /name of 2Not changed back, .*Before your change it had: Runtime Error or Skipped Run: nobody; Run Completion: nobody\./,
    );
    at.account[2] = [stored('Error', 'a')];
    await at.press('Try undo again');
    assert.match(at.text(), /1 changed back\./);
    assert.deepEqual(at.account[2], []);
    assert.equal(at.button('Try undo again'), undefined);
});

/**
 * Opens the list of an account and chooses to add a@example.com to the errors of all automations.
 *
 * @param {Object.<string, object[]>} account see page()
 * @param {object} [options] see page()
 * @returns {Promise.<object>} the page, with the preview open
 */
async function preview(account, options) {
    const at = await page(account, options);
    await at.edit(...Object.keys(account));
    at.choose('Error', 'add', 'a@example.com');
    await at.press(PREVIEW);
    return at;
}
const refused = { status: 400, body: { globalErrors: [{ error: 'refused' }] } };

test('what is read back decides, not the status of the answer, and a partial change stops the run', async () => {
    const at = await preview(
        { 1: [], 2: [], 3: [], 4: [] },
        {
            answer: (path, method) => {
                if (method !== 'POST') {
                    return;
                }
                const id = path.at(-1);
                at.account[id] = {
                    1: [stored('Error', 'a')],
                    2: [],
                    3: [stored('Error', 'b')],
                }[id];
                return id === '2' ? { status: 200 } : refused;
            },
        },
    );
    await at.press('Change 4 automations');
    assert.match(at.text(), /1 changed, 1 only partly changed, 1 failed, 1 skipped\./);
    assert.match(at.text(), /name of 1Changed\./);
    assert.match(at.text(), /name of 2Not changed: it still has what it had\./);
    assert.match(at.text(), /name of 3Only partly changed\. refused Now it has: .*b@example\.com/);
    assert.match(at.text(), /name of 4Not changed, because the run was stopped/);
    assert.equal(at.written.length, 3);
});

test('the run stops when it is not known what came of a change, and Undo finds out', async () => {
    let isDown = true;
    let posts = 0;
    const at = await preview(
        { 1: [stored('Error', 'z')], 2: [] },
        {
            answer: (path, method) => {
                if (method === 'POST') {
                    posts++;
                } else if (isDown && posts && path === `${NOTIFICATIONS}1`) {
                    return { status: 500 };
                }
            },
        },
    );
    await at.press('Change 2 automations');
    assert.match(at.text(), /1 skipped, 1 unknown\./);
    assert.equal(at.written.length, 1);
    // still unread: nothing is written, what it had is told, and Undo stays
    await at.press('Undo');
    assert.match(at.text(), /could not be read\.Before your change it had: .*z@example\.com/);
    assert.equal(at.written.length, 1);
    isDown = false;
    await at.press('Try undo again');
    assert.match(at.text(), /1 changed back\./);
    assert.deepEqual(
        at.account[1].map(({ definition }) => definition),
        ['z@example.com'],
    );
});

test('Undo writes nothing where the automation has again what it had', async () => {
    const at = await preview({ 1: [] });
    await at.press('Change 1 automation');
    at.account[1] = [];
    await at.press('Undo');
    assert.match(at.text(), /1 changed back\./);
    assert.equal(at.written.length, 1);
});

test('Undo is offered again after a failed check of the business unit, a refusal and a partial one', async () => {
    let answerUnit;
    let onPost;
    const at = await preview(
        { 1: [stored('Error', 'z')], 2: [] },
        {
            answer: (path, method) =>
                method === 'POST' ? onPost?.(path.at(-1)) : path === ACCOUNT && answerUnit,
        },
    );
    await at.press('Change 2 automations');
    answerUnit = { body: { accountId: 8, name: 'Other unit' } };
    await at.press('Undo');
    assert.match(at.text(), /you are in another business unit now/);
    answerUnit = undefined;
    // refused, and nothing changed
    onPost = () => refused;
    await at.press('Try undo again');
    assert.match(at.text(), /2 failed\./);
    // the first one is changed only in part, which stops this try
    onPost = (id) => {
        at.account[id] = [stored('Error', 'b')];
        return refused;
    };
    await at.press('Try undo again');
    assert.match(at.text(), /1 only partly changed, 1 skipped\./);
    // what the try itself left is no change from elsewhere; the one that stopped it comes last
    onPost = undefined;
    await at.press('Try undo again');
    assert.match(at.text(), /2 changed back\..*name of 2.*name of 1/);
    assert.equal(at.account[1][0].definition, 'z@example.com');
    assert.deepEqual(at.account[2], []);
    assert.equal(at.button('Try undo again'), undefined);
});

/**
 * Asks a dialog to close, as the browser does on Esc.
 *
 * @param {object} at the page
 * @returns {boolean} whether the script kept it open
 */
function isKeptOpen(at) {
    const event = new at.window.Event('cancel', { cancelable: true });
    at.dialog().dispatchEvent(event);
    return event.defaultPrevented;
}

test('a dialog closed before the first write comes back, and nothing was sent', async () => {
    const at = await preview({ 1: [], 2: [] });
    assert.equal(isKeptOpen(at), false);
    const pressed = at.press('Change 2 automations');
    assert.equal(isKeptOpen(at), true);
    at.dialog().close();
    await pressed;
    assert.equal(at.written.length, 0);
    assert.equal(at.dialog().open, true);
    assert.match(at.text(), /2 skipped\..*the dialog was closed/);
    await at.press('Close');
    assert.equal(at.dialog(), null);
});

test('a dialog closed during a run stops it and comes back with the results and Undo', async () => {
    const at = await preview(
        { 1: [], 2: [] },
        { answer: (path, method) => void (method === 'POST' && at.dialog().close()) },
    );
    await at.press('Change 2 automations');
    assert.equal(at.written.length, 1);
    assert.equal(at.dialog().open, true);
    assert.match(at.text(), /1 changed, 1 skipped\./);
    // the browser may tell of the closing only now
    at.dialog().dispatchEvent(new at.window.Event('close'));
    assert.ok(at.button('Undo'));
});

test('a run can be stopped after the automation that is being changed', async () => {
    const at = await preview(
        { 1: [], 2: [] },
        {
            answer: (path, method) =>
                void (method === 'POST' && at.button('Stop after this automation').click()),
        },
    );
    await at.press('Change 2 automations');
    assert.equal(at.written.length, 1);
    assert.match(
        at.text(),
        /name of 1Changed\..*name of 2Not changed, because the run was stopped\./,
    );
});

test('the manifest runs the list scripts in Automation Studio, the rules first', () => {
    const [entry, ...others] = manifest.content_scripts.filter(({ js }) =>
        js.includes('automation-list.js'),
    );
    assert.equal(others.length, 0);
    assert.deepEqual(entry, {
        matches: ['https://*.marketingcloudapps.com/AutomationStudioFuel3/*'],
        js: ['automation-schedule-load.js', 'automation-list-rule.js', 'automation-list.js'],
        css: ['automation-list.css'],
        all_frames: true,
        run_at: 'document_idle',
    });
});
