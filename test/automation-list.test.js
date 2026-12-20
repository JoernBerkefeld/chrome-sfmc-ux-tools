import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const loadScript = read('../src/automation-schedule-load.js');
const ruleScript = read('../src/automation-list-rule.js');
const script = read('../src/automation-list.js');
// the texts, as the build ships them: the first script of the manifest entries
// the texts as in a frame of the Marketing Cloud page, which writes the language: jsdom lets nobody
// replace window.top, so the script gets it under its own name
const textScript = `((top) => {
${read('../dist/extension/text.js')}
})({});`;
const german = JSON.parse(read('../dist/extension/lang/de.json'));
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
const DETAIL = 'legacy/v1/beta/bulk/automations/automation/definition/';
const DELETE = 'legacy/v1/beta/automation/Delete/';
const ACCOUNT = 'platform-internal/v1/accounts/@current';
const TOKEN = 'platform/v1/tokenContext';
const UNIT = { accountId: 7, name: 'Test unit' };
const LEAVE = { add: [], remove: [] };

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
 * Loads the rules the way a page does.
 *
 * @returns {object} the rules, whose answers are copies, because objects of the page are none of the test
 */
function load() {
    const { window } = new JSDOM('', { runScripts: 'outside-only' });
    withTexts(window);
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

test('adding and removing addresses gives the complete list of notifications', () => {
    const { plan } = load();
    const workers = [
        worker('Error', 'a', 'note'),
        worker('Error', 'b', 'note'),
        worker('Complete', 'a', 'done'),
    ];
    const change = (choice) => plan(workers, { Error: { ...LEAVE, ...choice }, Complete: LEAVE });
    const complete = worker('Complete', 'a', 'done');
    const c = 'c@example.com';

    assert.deepEqual(change({}), workers);
    // a new address gets the note the others of its type share; one that is there stays once
    assert.deepEqual(change({ add: ['A@example.com', c] }), [
        worker('Error', 'a', 'note'),
        worker('Error', 'b', 'note'),
        worker('Error', 'c', 'note'),
        complete,
    ]);
    assert.deepEqual(change({ remove: ['A@EXAMPLE.com', c] }), [
        worker('Error', 'b', 'note'),
        complete,
    ]);
    // both in one go, which replaces all when every address in use is removed
    assert.deepEqual(change({ add: [c], remove: ['a@example.com'] }), [
        worker('Error', 'b', 'note'),
        worker('Error', 'c', 'note'),
        complete,
    ]);
    assert.deepEqual(change({ add: [c], remove: ['a@example.com', 'b@example.com'] }), [
        worker('Error', 'c', 'note'),
        complete,
    ]);
    assert.deepEqual(change({ remove: ['a@example.com', 'b@example.com'] }), [complete]);
});

test('a type in which nothing was chosen keeps the very workers it has', () => {
    const { plan, isSame } = load();
    // the same address twice, as an automation can hold it
    const workers = [worker('Error', 'a'), worker('Error', 'a'), worker('Complete', 'z')];
    const after = plan(workers, { Error: LEAVE, Complete: { ...LEAVE, add: ['y@example.com'] } });
    assert.deepEqual(after.slice(0, 2), workers.slice(0, 2));
    assert.equal(isSame(plan(workers, { Error: LEAVE, Complete: LEAVE }), workers), true);
    // and a choice that does not touch the address held twice leaves both
    const other = { ...LEAVE, add: ['a@example.com'], remove: ['none@example.com'] };
    assert.deepEqual(plan(workers, { Error: other, Complete: LEAVE }), workers);
});

test('leaving the field takes what is typed, but not on the way to a button, and nothing is drawn for nothing', async () => {
    const at = await page({ 1: [stored('Error', 'a')], 2: [] });
    await at.edit('1', '2');
    const field = at.field('Error');
    const input = at.find('address', field);
    const blur = (relatedTarget = null) =>
        input.dispatchEvent(new at.window.FocusEvent('blur', { relatedTarget }));
    await at.press(PREVIEW);
    const row = field.querySelector(`.${NAME}-row`);
    blur();
    assert.equal(field.querySelector(`.${NAME}-row`), row);
    assert.match(at.find('mistake').textContent, /Nothing to change/);
    input.value = 'b@example.com';
    blur(at.find('to-all', field));
    assert.equal(input.value, 'b@example.com');
    blur();
    assert.equal(at.rows(field).length, 2);
    // a comma and Enter end an address too
    for (const key of [',', 'Enter']) {
        input.value = `${key.length}@example.com`;
        input.dispatchEvent(new at.window.KeyboardEvent('keydown', { key, cancelable: true }));
    }
    assert.equal(at.rows(field).length, 4);
});

test('the keyboard stays in the part of the dialog after each of its buttons', async () => {
    const at = await page({ 1: [stored('Error', 'a')], 2: [] });
    await at.edit('1', '2');
    const field = at.field('Error');
    const focused = () => at.document.activeElement;
    at.rows(field)[0].press('Remove from all');
    assert.equal(focused().textContent, 'Undo');
    at.rows(field)[0].press('Undo');
    assert.equal(focused().textContent, 'Add to all 2');
    at.find('remove-all', field).click();
    assert.equal(focused(), at.find('address', field));
    // a new address that is taken back leaves no row: the field gets the keyboard
    at.field('Error', 'new@example.com');
    at.find('add', field).click();
    at.rows(field)[1].press('Undo');
    assert.equal(focused(), at.find('address', field));
    assert.equal(at.rows(field).length, 1);
    // and it is back in the field, to be corrected
    assert.equal(focused().value, 'new@example.com');
    at.find('add', field).click();
    // unless something else is typed there meanwhile: then it only goes
    focused().value = 'other';
    at.rows(field)[1].press('Undo');
    assert.equal(focused().value, 'other');
    assert.equal(at.rows(field).length, 1);
});

test('notes are kept per address unless a new one is written', () => {
    const { plan } = load();
    const workers = [worker('Error', 'a', 'one'), worker('Error', 'b', 'two')];
    const change = (choice) => plan(workers, { Error: { ...LEAVE, ...choice }, Complete: LEAVE });
    // the notes differ, so a new address gets none of them
    assert.deepEqual(change({ add: ['c@example.com'] }), [...workers, worker('Error', 'c')]);
    assert.deepEqual(change({ note: 'new' }), [
        worker('Error', 'a', 'new'),
        worker('Error', 'b', 'new'),
    ]);
    assert.deepEqual(change({ remove: ['a@example.com'], note: '' }), [worker('Error', 'b')]);
    // a type nobody is told about has no note either
    assert.deepEqual(plan([], { Error: { ...LEAVE, note: 'new' }, Complete: LEAVE }), []);
});

test('what cannot be carried out is said before anything is shown', () => {
    const { mistake } = load();
    const say = (Error, Complete = {}) =>
        mistake({ Error: { ...LEAVE, ...Error }, Complete: { ...LEAVE, ...Complete } });
    assert.match(say({}), /Nothing to change/);
    assert.match(say({ add: ['x', 'a@example.com'] }), /Skipped Run: “x” is not an email/);
    assert.match(say({}, { add: ['x', 'y'] }), /^Run Completion: “x”, “y” are not email/);
    assert.equal(say({ add: ['a@example.com'] }), undefined);
    // an odd address that is stored can be removed
    assert.equal(say({ remove: ['x'] }), undefined);
    assert.equal(say({ note: '' }), undefined);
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
 * @param {(path: string, method: string, asked: string[], sent?: object) => object|undefined} [options.answer] an answer instead of the usual one: {status, body}, or {isDown: true} for none
 * @param {Object.<string, number[]>} [options.kinds] the kinds of the activities by automation
 * @param {Object.<string, object>} [options.details] by automation what Marketing Cloud answers for it alone, with its status and schedule
 * @param {string} [options.language] the language of the Marketing Cloud user, see withTexts()
 * @returns {Promise.<object>} the page and helpers
 */
async function page(account, { answer = () => {}, kinds = {}, details = {}, language } = {}) {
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
        if (path.startsWith(`${DETAIL}?action=`)) {
            details[body.id].scheduleObject.scheduleStatus = path.endsWith('=pauseSchedule')
                ? 'paused'
                : 'active';
            return { body: { id: body.id } };
        }
        if (path.startsWith(DETAIL)) {
            const detail = details[decodeURIComponent(path.slice(DETAIL.length))];
            return detail ? { body: detail } : { status: 404 };
        }
        if (path.startsWith(DELETE)) {
            const gone = decodeURIComponent(path.slice(DELETE.length));
            delete account[gone];
            delete details[gone];
            return {};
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
        const own = answer(path, method, asked, sent);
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
    withTexts(window, language);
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
        details,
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
         * Ticks automations and clicks a button of the bar.
         *
         * @param {string} text what the button says
         * @param {...string} ids the automations
         */
        act: async (text, ...ids) => {
            for (const box of document.querySelectorAll(ROW_BOX)) {
                if (ids.includes(box.value)) {
                    box.click();
                }
            }
            [...find('bar').querySelectorAll('button')]
                .find((button) => button.textContent === text)
                .click();
            await settle();
        },
        /**
         * Finds the part of the dialog for a type and types into its field for a new address.
         *
         * @param {string} type the type
         * @param {string} [typed] what is typed into the field; it is taken when the preview is asked for
         * @returns {Element} the part of the dialog for the type
         */
        field: (type, typed = '') => {
            const field = [...dialog().querySelectorAll('fieldset')].find(
                (part) => part.dataset.type === type,
            );
            find('address', field).value = typed;
            return field;
        },
        /**
         * Reads the rows of a part of the dialog.
         *
         * @param {Element} field the part
         * @returns {{text: string, state: string, buttons: string[], press: (text: string) => void}[]} per row what it says before its buttons, its state, what its buttons say and a way to click one of them
         */
        rows: (field) =>
            [...field.querySelectorAll(`.${NAME}-row`)].map((row) => ({
                text: `${find('row-address', row).textContent} | ${find('share', row).textContent}`,
                state: row.dataset.state,
                buttons: [...row.querySelectorAll('button')].map((button) => button.textContent),
                press: (text) =>
                    [...row.querySelectorAll('button')]
                        .find((button) => button.textContent === text)
                        .click(),
            })),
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
    // a lit bell has a sign of its own, not only a colour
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
    assert.match(at.text(), /a@example\.comin 1 of 3/);
    at.field('Error', 'new@example.com');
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

test('typed addresses become rows, wrong ones are marked and keep the preview away', async () => {
    const at = await page({ 1: [stored('Error', 'a')], 2: [] });
    await at.edit('1', '2');
    const field = at.field('Error', 'x');
    const input = at.find('address', field);
    // no list of the browser or of a password manager over the window
    assert.equal(input.autocomplete, 'off');
    assert.equal(field.querySelector('select'), null);
    const texts = () => at.rows(field).map(({ text }) => text);
    const paste = new at.window.Event('paste', { cancelable: true });
    paste.clipboardData = { getData: () => ',b@example.com; c@example.com\nb@example.com' };
    input.setSelectionRange(1, 1);
    input.dispatchEvent(paste);
    // a semicolon, a comma, a space or Enter ends an address, and so does leaving the field
    for (const [typed, key] of [
        ['d@example.com', ';'],
        ['e@example.com', ' '],
    ]) {
        input.value = typed;
        input.dispatchEvent(new at.window.KeyboardEvent('keydown', { key, cancelable: true }));
    }
    input.value = 'f@example.com';
    input.dispatchEvent(new at.window.Event('blur'));
    assert.equal(input.value, '');
    assert.deepEqual(texts(), [
        'a@example.com | in 1 of 2',
        '⚠ x | new, will be added to all 2',
        'b@example.com | new, will be added to all 2',
        'c@example.com | new, will be added to all 2',
        'd@example.com | new, will be added to all 2',
        'e@example.com | new, will be added to all 2',
        'f@example.com | new, will be added to all 2',
    ]);
    await at.press(PREVIEW);
    assert.match(at.find('mistake').textContent, /“x” is not an email address/);
    at.rows(field)[1].press('Undo');
    assert.equal(at.find('mistake').textContent, '');
    assert.equal(texts().length, 6);
    // what is still in the field counts too
    input.value = 'g@example.com';
    await at.press(PREVIEW);
    assert.match(
        at.text(),
        /nobody → b@example\.com, c@example\.com, d@example\.com, e@example\.com, f@example\.com, g@example\.com/,
    );
    // what was chosen is still there on the way back
    await at.press('Back');
    assert.equal(texts().length, 7);
});

test('an address in use is added to all or removed from all on its row, and Undo takes that back', async () => {
    const at = await page({
        1: [stored('Error', 'a'), stored('Error', 'b')],
        2: [stored('Error', 'a')],
        3: [],
    });
    await at.edit('1', '2', '3');
    const field = at.field('Error');
    const rows = () => at.rows(field);
    assert.deepEqual(
        rows().map(({ text, buttons }) => [text, buttons]),
        [
            ['a@example.com | in 2 of 3', ['Add to all 3', 'Remove from all']],
            ['b@example.com | in 1 of 3', ['Add to all 3', 'Remove from all']],
        ],
    );
    // each button names its address for a screen reader
    assert.equal(
        field.querySelector(`.${NAME}-to-all`).getAttribute('aria-label'),
        'Add a@example.com to all 3 automations',
    );
    rows()[0].press('Add to all 3');
    rows()[1].press('Remove from all');
    assert.deepEqual(
        rows().map(({ text, state, buttons }) => [text, state, buttons]),
        [
            ['a@example.com | in 2 of 3, will be added to the other 1', 'add', ['Undo']],
            ['b@example.com | in 1 of 3, will be removed', 'remove', ['Undo']],
        ],
    );
    await at.press(PREVIEW);
    assert.match(
        at.text(),
        /name of 1Runtime Error or Skipped Run: a@example\.com, b@example\.com → a@example\.com/,
    );
    assert.match(at.text(), /name of 3Runtime Error or Skipped Run: nobody → a@example\.com/);
    assert.match(at.text(), /Already as wanted \(1\)name of 2/);
    await at.press('Back');
    rows()[0].press('Undo');
    rows()[1].press('Undo');
    assert.deepEqual(
        rows().map(({ state }) => state),
        ['same', 'same'],
    );
    await at.press(PREVIEW);
    assert.match(at.find('mistake').textContent, /Nothing to change/);
});

test('Remove all marks every address in use, and a typed one that is in use is kept for all', async () => {
    const at = await page({
        1: [stored('Error', 'a'), stored('Error', 'b')],
        2: [stored('Error', 'b')],
    });
    await at.edit('1', '2');
    const field = at.field('Error');
    const removeAll = at.find('remove-all', field);
    assert.equal(removeAll.hidden, false);
    removeAll.click();
    assert.equal(removeAll.hidden, true);
    assert.deepEqual(
        at.rows(field).map(({ state }) => state),
        ['remove', 'remove'],
    );
    // typed in other capitals: the row of the address is used, not a second one
    const input = at.find('address', field);
    input.value = 'A@Example.com B@EXAMPLE.com new@example.com';
    at.find('add', field).click();
    assert.deepEqual(
        at.rows(field).map(({ text, state }) => [text, state]),
        [
            ['b@example.com | in all 2', 'same'],
            ['a@example.com | in 1 of 2, will be added to the other 1', 'add'],
            ['new@example.com | new, will be added to all 2', 'add'],
        ],
    );
    removeAll.click();
    await at.press(PREVIEW);
    assert.match(
        at.text(),
        /name of 1Runtime Error or Skipped Run: a@example\.com, b@example\.com → new@example\.com/,
    );
});

test('one automation is spoken of as one, and a stored address that is none is not spread', async () => {
    const one = await page({ 1: [stored('Error', 'a')] });
    await one.edit('1');
    const field = one.field('Error');
    assert.deepEqual(
        one.rows(field).map(({ text, buttons }) => [text, buttons]),
        [['a@example.com | has it', ['Remove']]],
    );
    assert.equal(one.find('address', field).placeholder, 'Add an address to the automation');
    // Run Completion has nobody: it says so and offers no Remove all
    const complete = one.field('Complete');
    assert.equal(one.find('hint', complete).hidden, false);
    assert.equal(one.find('hint', complete).textContent, 'Nobody gets this email now.');
    assert.equal(one.find('remove-all', complete).hidden, true);
    assert.equal(one.find('hint', field).hidden, true);

    const odd = await page({ 1: [{ ...stored('Error', 'a'), definition: 'odd' }], 2: [] });
    await odd.edit('1', '2');
    const part = odd.field('Error', 'ODD');
    assert.deepEqual(odd.rows(part)[0].buttons, ['Remove from all']);
    // typed, it is not spread either, and it can be removed
    odd.find('add', part).click();
    assert.equal(odd.rows(part)[0].state, 'same');
    odd.rows(part)[0].press('Remove from all');
    await odd.press(PREVIEW);
    assert.match(odd.text(), /odd → nobody/);
});

test('a new note is written only when asked for', async () => {
    const at = await page({ 1: [stored('Error', 'a', 'old')] });
    await at.edit('1');
    const field = at.field('Error');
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
    at.field('Complete', 'a@example.com');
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
    assert.equal(unlisted.dialog().querySelectorAll('fieldset').length, 0);

    const nowhere = await page(
        { 1: [] },
        { answer: (path) => [ACCOUNT, TOKEN].includes(path) && { status: 403 } },
    );
    await nowhere.edit('1');
    assert.match(nowhere.text(), /could not be read which business unit/);
    assert.equal(nowhere.dialog().querySelectorAll('fieldset').length, 0);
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
    at.field('Error', 'a@example.com');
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
    at.field('Error', 'a@example.com');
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
    at.field('Error', 'a@example.com');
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

/**
 * Builds an automation as Marketing Cloud answers it alone.
 *
 * @param {string} id the automation
 * @param {string} scheduleStatus whether its schedule is active or paused
 * @param {object} [more] what differs from an automation with a schedule
 * @returns {object} the automation
 */
const scheduled = (id, scheduleStatus, more = {}) => ({
    id,
    name: `name of ${id}`,
    status: scheduleStatus === 'active' ? 'Scheduled' : 'PausedSchedule',
    automationType: 'scheduled',
    scheduleObject: { id: `schedule of ${id}`, scheduleStatus },
    ...more,
});
/**
 * Builds an automation without a schedule as Marketing Cloud answers it alone.
 *
 * @param {string} id the automation
 * @param {string} [status] its status
 * @returns {object} the automation
 */
const unscheduled = (id, status = 'Ready') => ({
    id,
    name: `name of ${id}`,
    status,
    automationType: 'unscheduled',
});
/**
 * Lists what was sent to change something, without what was only read.
 *
 * @param {object} at the page
 * @returns {string[]} each request by its method and address
 */
const sent = (at) => at.asked.filter((request) => !request.startsWith('GET '));
/**
 * Opens the list of an account by what Marketing Cloud answers for each automation alone.
 *
 * @param {Object.<string, object>} details see page()
 * @param {object} [options] see page()
 * @returns {Promise.<object>} the page
 */
const listOf = (details, options) =>
    page(Object.fromEntries(Object.keys(details).map((id) => [id, []])), { ...options, details });

test('a schedule can be paused or activated only where there is one that has not ended', () => {
    const { scheduleRefusal, isDone, scheduleRequest, scheduleState } = load();
    for (const mode of ['pause', 'activate']) {
        assert.equal(scheduleRefusal(scheduled('1', 'active'), mode), undefined);
        assert.equal(scheduleRefusal(scheduled('1', 'paused'), mode), undefined);
        for (const unread of [undefined, null, 'text', {}, { id: '1' }, { id: 1, status: 'x' }]) {
            assert.match(scheduleRefusal(unread, mode), /details could not be read/);
        }
        for (const none of [
            unscheduled('1'),
            { ...unscheduled('1'), automationType: 'triggered' },
            scheduled('1', 'active', { scheduleObject: undefined }),
            scheduled('1', 'active', { scheduleObject: { scheduleStatus: 'active' } }),
        ]) {
            assert.equal(scheduleRefusal(none, mode), 'It has no schedule.');
        }
        for (const state of ['complete', 'none', null]) {
            assert.equal(
                scheduleRefusal(scheduled('1', state), mode),
                'Its schedule has ended or was never set.',
            );
        }
    }
    // an automation that is ready, with a paused schedule, is like any other
    const ready = scheduled('1', 'paused', { status: 'Ready' });
    assert.equal(scheduleRefusal(ready, 'activate'), undefined);
    const building = scheduled('1', 'paused', { status: 'Building' });
    assert.equal(scheduleRefusal(building, 'activate'), 'It has no activities yet.');
    assert.equal(scheduleRefusal(building, 'pause'), undefined);

    assert.equal(isDone(scheduled('1', 'paused'), 'pause'), true);
    assert.equal(isDone(scheduled('1', 'active'), 'pause'), false);
    assert.equal(isDone(scheduled('1', 'active'), 'activate'), true);
    assert.equal(isDone(scheduled('1', 'paused'), 'activate'), false);
    // the status of the automation says nothing about its schedule
    assert.equal(isDone(scheduled('1', 'active', { status: 'PausedSchedule' }), 'pause'), false);
    assert.equal(isDone(unscheduled('1'), 'pause'), false);
    assert.equal(scheduleState(scheduled('1', 'paused')), 'paused');
    assert.equal(scheduleState(unscheduled('1')), undefined);
    assert.deepEqual(scheduleRequest(scheduled('1', 'active')), {
        id: '1',
        scheduleObject: { id: 'schedule of 1' },
    });
});

test('an automation that runs, is scheduled or waits for a file is not deleted', () => {
    const { deleteRefusal } = load();
    for (const idle of [
        'Building',
        'BuildingError',
        'Error',
        'InactiveTrigger',
        'Inactive Trigger',
        'PausedSchedule',
        'Ready',
        'Stopped',
    ]) {
        assert.equal(deleteRefusal(unscheduled('1', idle)), undefined, idle);
    }
    // a status that is not known is no leave to delete, with or without a schedule
    assert.equal(
        deleteRefusal(unscheduled('1', 'Initializing')),
        'Its status “Initializing” is not known here, so it is left alone.',
    );
    assert.equal(
        deleteRefusal(unscheduled('1', '')),
        'Its status “” is not known here, so it is left alone.',
    );
    assert.equal(
        deleteRefusal({ ...unscheduled('1', 'Awaiting File'), automationType: 'triggered' }),
        'Its status “Awaiting File” is not known here, so it is left alone.',
    );
    assert.match(
        deleteRefusal(scheduled('1', 'paused', { status: 'Odd' })),
        /status “Odd” is not known here/,
    );
    assert.match(
        deleteRefusal(scheduled('1', 'Active', { status: 'Ready' })),
        /active: pause it first/,
    );
    assert.equal(deleteRefusal(scheduled('1', 'paused')), undefined);
    assert.equal(deleteRefusal(scheduled('1', 'complete', { status: 'Ready' })), undefined);
    assert.match(deleteRefusal(), /details could not be read/);
    assert.match(deleteRefusal({ id: '1' }), /details could not be read/);
    assert.equal(deleteRefusal(unscheduled('1', 'Running')), 'It is running now.');
    assert.equal(
        deleteRefusal(scheduled('1', 'paused', { status: 'Running' })),
        'It is running now.',
    );
    for (const active of [
        scheduled('1', 'active'),
        scheduled('1', 'active', { status: 'Ready' }),
        unscheduled('1', 'Scheduled'),
        unscheduled('1', 'AwaitingTrigger'),
        unscheduled('1', 'Awaiting Trigger'),
    ]) {
        assert.match(deleteRefusal(active), /active: pause it first/, active.status);
    }
});

test('an automation is what the preview showed while its schedule, or its name, is the same', () => {
    const { isAsShown } = load();
    const shown = scheduled('1', 'active');
    for (const mode of ['pause', 'activate', 'delete']) {
        assert.equal(isAsShown(shown, scheduled('1', 'active'), mode), true);
        assert.equal(isAsShown(shown, scheduled('2', 'active'), mode), false);
        assert.equal(isAsShown(shown, undefined, mode), false);
    }
    assert.equal(isAsShown(shown, scheduled('1', 'paused'), 'pause'), false);
    assert.equal(isAsShown(shown, unscheduled('1'), 'pause'), false);
    assert.equal(
        isAsShown(shown, scheduled('1', 'active', { scheduleObject: { id: 'x' } }), 'pause'),
        false,
    );
    assert.equal(isAsShown(shown, scheduled('1', 'active', { name: 'other' }), 'pause'), true);
    assert.equal(isAsShown(shown, scheduled('1', 'active', { name: 'other' }), 'delete'), false);
    // whether it may still be deleted is another rule
    assert.equal(isAsShown(shown, scheduled('1', 'paused'), 'delete'), true);
});

test('the bar has a button to pause, to activate and to delete, each with a hover', async () => {
    const at = await listOf({ 1: scheduled('1', 'active') });
    const buttons = [...at.find('bar').querySelectorAll('button')];
    assert.deepEqual(
        buttons.map((button) => button.textContent),
        ['Edit notifications', 'Pause', 'Activate', 'Delete'],
    );
    assert.ok(buttons.every((button) => button.title.startsWith('SFMC UX Tools: ')));
    assert.ok(buttons.every((button) => button.disabled));
    // the one that cannot be undone is styled apart
    assert.deepEqual(
        buttons.map((button) => button.className.slice(NAME.length + 1)),
        ['edit', 'act', 'act', 'delete'],
    );
    assert.match(buttons[3].title, /cannot be undone/);
    at.boxes()[0].click();
    assert.ok(buttons.every((button) => !button.disabled));
});

test('in German, the bar and the dialog to pause are in German', async () => {
    const at = await listOf(
        { 1: scheduled('1', 'active'), 2: scheduled('2', 'paused'), 3: unscheduled('3') },
        { language: 'de-DE' },
    );
    const buttons = [...at.find('bar').querySelectorAll('button')];
    assert.deepEqual(
        buttons.map((button) => button.textContent),
        ['Benachrichtigungen bearbeiten', 'Pausieren', 'Aktivieren', 'Löschen'],
    );
    assert.ok(buttons.every((button) => button.title.startsWith('SFMC UX Tools: ')));
    assert.equal(at.find('count').textContent, '0 ausgewählt');
    await at.act('Pausieren', '1', '2', '3');
    assert.match(at.text(), /^Automations pausieren/);
    assert.match(at.text(), /Business Unit: Test unit \(MID 7\)/);
    assert.match(at.text(), /Wird pausiert \(1\)name of 1Bereits pausiert \(1\)name of 2/);
    assert.match(
        at.text(),
        /Kann hier nicht pausiert werden \(1\)name of 3Sie hat keinen Zeitplan\./,
    );
    await at.press('1 Automation pausieren');
    assert.match(at.text(), /1 pausiert\.name of 1Pausiert\.Laden Sie die Liste neu/);
});

test('pausing shows first what it will do, then pauses and clears the selection', async () => {
    const at = await listOf(
        {
            1: scheduled('1', 'active'),
            2: scheduled('2', 'paused'),
            3: unscheduled('3'),
            4: scheduled('4', 'complete'),
            5: scheduled('5', 'active'),
            6: scheduled('6', 'active'),
            7: scheduled('7', 'active', { status: 'Running' }),
        },
        {
            kinds: { 6: [425] },
            answer: (path) => path === `${DETAIL}5` && { status: 500 },
        },
    );
    await at.act('Pause', '1', '2', '3', '4', '5', '6', '7');
    assert.match(at.text(), /^Pause automations/);
    assert.match(at.text(), /Business unit: Test unit \(MID 7\)/);
    assert.match(at.text(), /Will be paused \(2\)name of 1name of 7Already paused \(1\)name of 2/);
    assert.match(at.text(), /Cannot be paused here \(4\)/);
    assert.match(at.text(), /name of 3It has no schedule\./);
    assert.match(at.text(), /name of 4Its schedule has ended or was never set\./);
    assert.match(at.text(), /name of 5Its details could not be read\./);
    assert.match(at.text(), /name of 6Marketing Cloud created it/);
    assert.deepEqual(sent(at), []);
    assert.equal(at.button('Pause 2 automations').className, `${NAME}-go`);

    await at.press('Pause 2 automations');
    assert.deepEqual(at.written, [
        {
            path: `${DETAIL}?action=pauseSchedule`,
            sent: { id: '1', scheduleObject: { id: 'schedule of 1' } },
        },
        {
            path: `${DETAIL}?action=pauseSchedule`,
            sent: { id: '7', scheduleObject: { id: 'schedule of 7' } },
        },
    ]);
    assert.match(at.text(), /2 paused\.name of 1Paused\.name of 7Paused\.Reload the list/);
    assert.equal(at.find('count').textContent, '0 selected');
    assert.ok(at.boxes().every((box) => !box.checked));
    assert.equal(at.button('Undo'), undefined);
    await at.press('Close');
    assert.equal(at.dialog(), null);
});

test('activating turns a paused schedule back on, but not that of an automation without activities', async () => {
    const at = await listOf({
        1: scheduled('1', 'paused'),
        2: scheduled('2', 'paused', { status: 'Ready' }),
        3: scheduled('3', 'paused', { status: 'Building' }),
        4: scheduled('4', 'active'),
    });
    await at.act('Activate', '1', '2', '3', '4');
    assert.match(
        at.text(),
        /Will be activated \(2\)name of 1name of 2Already active \(1\)name of 4/,
    );
    assert.match(at.text(), /Cannot be activated here \(1\)name of 3It has no activities yet\./);
    await at.press('Activate 2 automations');
    assert.deepEqual(
        at.written.map(({ path, sent: { id } }) => [path, id]),
        [
            [`${DETAIL}?action=schedule`, '1'],
            [`${DETAIL}?action=schedule`, '2'],
        ],
    );
    assert.match(at.text(), /2 activated\.name of 1Activated\.name of 2Activated\./);
    assert.equal(at.details[3].scheduleObject.scheduleStatus, 'paused');
});

test('nothing is offered where all are as wanted, or the list or the business unit cannot be read', async () => {
    const done = await listOf({ 1: scheduled('1', 'paused') });
    await done.act('Pause', '1');
    assert.match(done.text(), /Already paused \(1\)/);
    assert.deepEqual(
        [...done.dialog().querySelectorAll('button')].map((button) => button.textContent),
        ['Close'],
    );

    const unlisted = await listOf(
        { 1: scheduled('1', 'active') },
        { answer: (path) => path.startsWith(LIST) && { status: 500 } },
    );
    await unlisted.act('Delete', '1');
    assert.match(
        unlisted.text(),
        /Cannot be deleted here \(1\).*list of automations could not be read/,
    );
    assert.equal(unlisted.button('Delete 1 automation'), undefined);

    const nowhere = await listOf(
        { 1: scheduled('1', 'active') },
        { answer: (path) => [ACCOUNT, TOKEN].includes(path) && { status: 403 } },
    );
    await nowhere.act('Activate', '1');
    assert.match(nowhere.text(), /could not be read which business unit/);
    assert.equal(
        nowhere.asked.some((request) => request.includes(DETAIL)),
        false,
    );
});

test('what is read back decides whether a schedule was paused, and a failure does not stop the rest', async () => {
    const at = await listOf(
        {
            1: scheduled('1', 'active'),
            2: scheduled('2', 'active'),
            3: scheduled('3', 'active'),
            4: scheduled('4', 'active'),
            5: scheduled('5', 'active'),
            6: scheduled('6', 'active'),
        },
        {
            answer: (path, method, asked, body) => {
                if (method === 'POST') {
                    // 1: refused and left as it was; 2: answered as done and left as it was;
                    // 3: refused and paused all the same; 5: answered as done, and ended instead
                    if (body.id === '3') {
                        at.details[3].scheduleObject.scheduleStatus = 'paused';
                    } else if (body.id === '5') {
                        at.details[5].scheduleObject.scheduleStatus = 'complete';
                    }
                    return {
                        1: refused,
                        2: { status: 200, body: { id: '2' } },
                        3: refused,
                        5: { status: 200 },
                    }[body.id];
                }
                // 4: not readable any more once it was sent
                return (
                    path === `${DETAIL}4` &&
                    asked.includes(`POST ${DETAIL}?action=pauseSchedule`) &&
                    at.written.some(({ sent: { id } }) => id === '4') && { status: 500 }
                );
            },
        },
    );
    await at.act('Pause', '1', '2', '3', '4', '5', '6');
    await at.press('Pause 6 automations');
    assert.equal(at.written.length, 6);
    assert.match(at.text(), /2 paused, 3 failed, 1 unknown\./);
    assert.match(at.text(), /name of 1Not paused: its schedule is still as it was\. refused/);
    assert.match(at.text(), /name of 2Not paused: its schedule is still as it was\.name of 3/);
    assert.match(at.text(), /name of 3Paused\./);
    assert.match(
        at.text(),
        /name of 4It is not known whether it was paused\. Its details could not be read\./,
    );
    assert.match(at.text(), /name of 5Not paused: its schedule is “complete” now\./);
    assert.match(at.text(), /name of 6Paused\./);
});

test('an automation whose schedule was changed after the preview is skipped', async () => {
    const at = await listOf({
        1: scheduled('1', 'active'),
        2: scheduled('2', 'active'),
        3: scheduled('3', 'active'),
        4: scheduled('4', 'active'),
    });
    await at.act('Pause', '1', '2', '3', '4');
    at.details[1].scheduleObject.scheduleStatus = 'paused';
    at.details[2].scheduleObject.scheduleStatus = 'complete';
    delete at.details[3];
    await at.press('Pause 4 automations');
    assert.match(at.text(), /1 paused, 3 skipped\./);
    assert.match(at.text(), /name of 1Not paused, because it was changed elsewhere meanwhile\./);
    assert.match(at.text(), /name of 2Not paused, because it was changed elsewhere meanwhile\./);
    assert.match(at.text(), /name of 3Not paused\. Its details could not be read\./);
    assert.deepEqual(
        at.written.map(({ sent: { id } }) => id),
        ['4'],
    );
});

test('deleting refuses what runs or is active, and the list read afterwards says what is gone', async () => {
    const at = await listOf(
        {
            1: unscheduled('1'),
            2: scheduled('2', 'paused'),
            3: unscheduled('3'),
            4: unscheduled('4'),
            5: unscheduled('5', 'Running'),
            6: scheduled('6', 'active'),
            7: unscheduled('7', 'AwaitingTrigger'),
        },
        {
            // answered as deleted, and still there: once with a text, once without
            answer: (path, method) =>
                method === 'DELETE' &&
                {
                    3: { status: 200, body: { message: 'It is in use.' } },
                    4: { status: 200 },
                }[path.at(-1)],
        },
    );
    await at.act('Delete', '1', '2', '3', '4', '5', '6', '7');
    assert.match(at.text(), /Will be deleted \(4\)name of 1name of 2name of 3name of 4/);
    assert.match(at.text(), /This cannot be undone here\./);
    assert.doesNotMatch(at.text(), /activities/);
    assert.match(at.text(), /Cannot be deleted here \(3\)name of 5It is running now\./);
    assert.match(at.text(), /name of 6Its schedule or trigger is active: pause it first\./);
    assert.match(at.text(), /name of 7Its schedule or trigger is active: pause it first\./);
    assert.deepEqual(sent(at), []);
    assert.equal(at.button('Delete 4 automations').className, `${NAME}-danger`);

    const lists = () => at.asked.filter((request) => request.startsWith(`GET ${LIST}?`)).length;
    const details = () => at.asked.filter((request) => request.startsWith(`GET ${DETAIL}`)).length;
    assert.equal(lists(), 1);
    assert.equal(details(), 7);
    await at.press('Delete 4 automations');
    assert.deepEqual(
        sent(at),
        [1, 2, 3, 4].map((id) => `DELETE ${DELETE}${id}`),
    );
    assert.deepEqual(
        at.written.map((request) => request.sent),
        [undefined, undefined, undefined, undefined],
    );
    // one read of the list for the whole run, and no automation is read after it was sent
    assert.equal(lists(), 2);
    assert.equal(details(), 11);
    assert.equal(at.asked.at(-1).startsWith(`GET ${LIST}?`), true);
    assert.match(at.text(), /2 deleted, 2 failed\./);
    assert.match(at.text(), /name of 1Deleted\.name of 2Deleted\./);
    assert.match(at.text(), /name of 3Not deleted: it is still there\. It is in use\.name of 4/);
    assert.match(at.text(), /name of 4Not deleted: it is still there\.Reload the list/);
    assert.deepEqual(Object.keys(at.account), ['3', '4', '5', '6', '7']);
    assert.equal(at.find('count').textContent, '0 selected');
});

test('it is said when nobody knows whether an automation was deleted', async () => {
    let isListDown = false;
    const at = await listOf(
        { 1: unscheduled('1'), 2: unscheduled('2') },
        {
            answer: (path, method) => {
                if (method === 'DELETE') {
                    isListDown = true;
                    return path.endsWith('2') && { isDown: true };
                }
                return isListDown && path.startsWith(`${LIST}?`) && { status: 500 };
            },
        },
    );
    await at.act('Delete', '1', '2');
    await at.press('Delete 2 automations');
    assert.match(at.text(), /2 unknown\./);
    assert.match(
        at.text(),
        /name of 1It is not known whether it was deleted\. Reload the list\.name of 2It is not known whether it was deleted\. Reload the list\.Close$/,
    );
});

test('an automation that was renamed, started or activated after the preview is not deleted', async () => {
    const at = await listOf({
        1: unscheduled('1'),
        2: unscheduled('2'),
        3: scheduled('3', 'paused'),
        4: unscheduled('4'),
        5: unscheduled('5'),
    });
    await at.act('Delete', '1', '2', '3', '4', '5');
    at.details[1].name = 'another one';
    at.details[2].status = 'Running';
    at.details[3].scheduleObject.scheduleStatus = 'active';
    delete at.details[4];
    await at.press('Delete 5 automations');
    assert.deepEqual(sent(at), [`DELETE ${DELETE}5`]);
    assert.match(at.text(), /1 deleted, 4 skipped\./);
    assert.match(at.text(), /name of 1Not deleted, because it was changed elsewhere meanwhile\./);
    assert.match(at.text(), /name of 2Not deleted\. It is running now\./);
    assert.match(
        at.text(),
        /name of 3Not deleted\. Its schedule or trigger is active: pause it first\./,
    );
    assert.match(at.text(), /name of 4Not deleted\. Its details could not be read\./);
    assert.match(at.text(), /name of 5Deleted\./);
});

test('nothing is paused, activated or deleted when the business unit changed', async () => {
    for (const [text, confirm, said] of [
        ['Pause', 'Pause 1 automation', 'paused'],
        ['Activate', 'Activate 1 automation', 'activated'],
        ['Delete', 'Delete 1 automation', 'deleted'],
    ]) {
        const details = () => ({ 1: scheduled('1', text === 'Pause' ? 'active' : 'paused') });
        let unit = UNIT;
        const at = await listOf(details(), {
            answer: (path) => path === ACCOUNT && { body: unit },
        });
        await at.act(text, '1');
        unit = { accountId: 8, name: 'Other unit' };
        await at.press(confirm);
        assert.ok(
            at
                .text()
                .includes(
                    `Nothing was ${said}: you are in another business unit now, Other unit (MID 8). The selected automations are from Test unit (MID 7).`,
                ),
            at.text(),
        );
        assert.deepEqual(sent(at), []);
        assert.equal(at.find('count').textContent, '0 selected');
        await at.press('Close');
        assert.equal(at.dialog(), null);

        // and when it cannot be read again
        let isLost = false;
        const lost = await listOf(details(), {
            answer: (path) => isLost && [ACCOUNT, TOKEN].includes(path) && { status: 403 },
        });
        await lost.act(text, '1');
        isLost = true;
        await lost.press(confirm);
        assert.ok(
            lost
                .text()
                .includes(
                    `Nothing was ${said}: it could not be read again which business unit you are in.`,
                ),
            lost.text(),
        );
        assert.deepEqual(sent(lost), []);
    }
});

/**
 * Clicks the button that stops a run.
 *
 * @param {object} at the page
 */
const stop = (at) => {
    at.button('Stop after this automation').click();
};

test('a business unit that changes during a run stops it, and nothing is called deleted by the list of another one', async () => {
    for (const [next, why] of [
        [{ body: { accountId: 8, name: 'Other unit' } }, 'you are in another business unit now.'],
        [{ status: 403 }, 'it could not be read again which business unit you are in.'],
    ]) {
        let isMoved = false;
        const at = await listOf(
            { 1: unscheduled('1'), 2: unscheduled('2'), 3: unscheduled('3') },
            {
                answer: (path, method) => {
                    if (method === 'DELETE') {
                        isMoved = true;
                        return;
                    }
                    return isMoved && [ACCOUNT, TOKEN].includes(path) && next;
                },
            },
        );
        await at.act('Delete', '1', '2', '3');
        const lists = () => at.asked.filter((request) => request.startsWith(`GET ${LIST}?`)).length;
        const before = lists();
        await at.press('Delete 3 automations');
        assert.deepEqual(sent(at), [`DELETE ${DELETE}1`]);
        // the list of the other business unit is not asked what is gone
        assert.equal(lists(), before);
        assert.match(at.text(), /2 skipped, 1 unknown\./);
        assert.ok(
            at
                .text()
                .includes(
                    `name of 1It is not known whether it was deleted. Reload the list.name of 2Not deleted, because the run was stopped: ${why}name of 3Not deleted, because the run was stopped: ${why}`,
                ),
            at.text(),
        );
    }

    let isMoved = false;
    const pausing = await listOf(
        { 1: scheduled('1', 'active'), 2: scheduled('2', 'active') },
        {
            answer: (path, method) => {
                if (method === 'POST') {
                    isMoved = true;
                    return;
                }
                return isMoved && path === ACCOUNT && { body: { accountId: 8, name: 'Other' } };
            },
        },
    );
    await pausing.act('Pause', '1', '2');
    await pausing.press('Pause 2 automations');
    assert.equal(pausing.written.length, 1);
    assert.match(
        pausing.text(),
        /name of 1Paused\.name of 2Not paused, because the run was stopped: you are in another business unit now\./,
    );
});

test('an answer for another automation than the one asked for is not gone by', async () => {
    const at = await listOf({ 1: scheduled('1', 'active'), 2: scheduled('2', 'active') });
    at.details[1].id = 'another';
    await at.act('Pause', '1', '2');
    assert.match(at.text(), /Cannot be paused here \(1\)name of 1Its details could not be read\./);
    at.details[2].id = 'another';
    await at.press('Pause 1 automation');
    assert.deepEqual(sent(at), []);
    assert.match(at.text(), /name of 2Not paused\. Its details could not be read\./);
});

test('pausing and deleting can be stopped after the automation that is being changed', async () => {
    const pausing = await listOf(
        { 1: scheduled('1', 'active'), 2: scheduled('2', 'active') },
        { answer: (path, method) => void (method === 'POST' && stop(pausing)) },
    );
    await pausing.act('Pause', '1', '2');
    await pausing.press('Pause 2 automations');
    assert.equal(pausing.written.length, 1);
    assert.match(pausing.text(), /1 paused, 1 skipped\./);
    assert.match(
        pausing.text(),
        /name of 1Paused\.name of 2Not paused, because the run was stopped\./,
    );

    const deleting = await listOf(
        { 1: unscheduled('1'), 2: unscheduled('2') },
        { answer: (path, method) => void (method === 'DELETE' && stop(deleting)) },
    );
    await deleting.act('Delete', '1', '2');
    await deleting.press('Delete 2 automations');
    assert.deepEqual(sent(deleting), [`DELETE ${DELETE}1`]);
    assert.match(
        deleting.text(),
        /1 deleted, 1 skipped\..*name of 1Deleted\.name of 2Not deleted, because the run was stopped\./,
    );
});

test('a dialog closed while automations are deleted stops the run and comes back with what came of it', async () => {
    const at = await listOf(
        { 1: unscheduled('1'), 2: unscheduled('2') },
        { answer: (path, method) => void (method === 'DELETE' && at.dialog().close()) },
    );
    await at.act('Delete', '1', '2');
    const pressed = at.press('Delete 2 automations');
    assert.equal(isKeptOpen(at), true);
    await pressed;
    assert.deepEqual(sent(at), [`DELETE ${DELETE}1`]);
    assert.equal(at.dialog().open, true);
    assert.match(
        at.text(),
        /name of 1Deleted\.name of 2Not deleted, because the run was stopped: the dialog was closed\./,
    );
    await at.press('Close');
    assert.equal(at.dialog(), null);
});

test('the manifest runs the list scripts in Automation Studio, the rules first', () => {
    const [entry, ...others] = manifest.content_scripts.filter(({ js }) =>
        js.includes('automation-list.js'),
    );
    assert.equal(others.length, 0);
    assert.deepEqual(entry, {
        matches: ['https://*.marketingcloudapps.com/AutomationStudioFuel3/*'],
        js: [
            'text.js',
            'automation-schedule-load.js',
            'automation-list-rule.js',
            'automation-list.js',
        ],
        css: ['automation-list.css'],
        all_frames: true,
        run_at: 'document_idle',
    });
});
