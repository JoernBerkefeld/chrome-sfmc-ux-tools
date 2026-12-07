import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const ruleScript = read('../src/de-info-rule.js');
const script = read('../src/de-info.js');
const shellScript = read('../src/email-studio-de-switcher-shell.js');
const backgroundScript = read('../src/background.js');
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const plain = (value) => structuredClone(value);
const EXTENSION = 'extension-id';
const INFO = 'sfmc-ux-tools:de-info:read';
const STATE = 'sfmc-ux-tools:email-studio:state';
const ID = '06546667-c1f1-f111-a5c5-5cba2c7b5170';
const OTHER = '0a1b2c3d-0000-4000-8000-00000000000b';
const FOLDER = 734_921;
const MARK = 'sfmc-ux-tools-de-info';
// the retention fields as Marketing Cloud answered them on a live account, 2026-12-06, next to
// the label Contact Builder showed for each
const INDIVIDUAL_RECORDS = {
    dataRetentionPeriodLength: 30,
    dataRetentionPeriodUnitOfMeasure: 3,
    isDeleteAtEndOfRetentionPeriod: false,
    isRowBasedRetention: true,
    isResetRetentionPeriodOnImport: false,
    rowBasedThreshold: 9_007_199_254_740_991,
};
const ALL_RECORDS = {
    dataRetentionPeriodLength: 6,
    dataRetentionPeriodUnitOfMeasure: 5,
    isDeleteAtEndOfRetentionPeriod: true,
    isRowBasedRetention: false,
    isResetRetentionPeriodOnImport: false,
    retainUntil: '2027-06-06T14:00:00Z',
    rowBasedThreshold: 1_000_000_000,
};
const ALL_RECORDS_AND_DE = { ...ALL_RECORDS, isDeleteAtEndOfRetentionPeriod: false };
const NONE = {
    isRowBasedRetention: false,
    isResetRetentionPeriodOnImport: false,
    isDeleteAtEndOfRetentionPeriod: false,
};

/**
 * Loads the rules the way a page does.
 *
 * @returns {object} what de-info-rule.js offers
 */
function rules() {
    const { window } = new JSDOM('', { runScripts: 'outside-only' });
    window.eval(ruleScript);
    return window.sfmcUxToolsDeInfo;
}

/**
 * Stands in for Marketing Cloud's API.
 *
 * @param {Object.<string, unknown>} answers what it answers, by what follows the address of the data extensions; a missing one fails
 * @returns {{ask: (path: string) => Promise.<object|undefined>, asked: string[]}} the way to ask it, and what was asked
 */
function api(answers) {
    const asked = [];
    const ask = async (path) => {
        asked.push(path);
        return Object.hasOwn(answers, path) ? structuredClone(answers[path]) : undefined;
    };
    return { ask, asked };
}

const page = (number) => `category/${FOLDER}?$page=${number}&$pagesize=50`;
const listed = (count, from = 0) =>
    Array.from({ length: count }, (_, index) => ({
        id: `0a1b2c3d-0000-4000-8000-${String(from + index).padStart(12, '0')}`,
        partnerApiObjectTypeId: 310,
    }));

/**
 * Stands in for an API that cannot be reached.
 */
async function unreachable() {
    throw new Error('no page');
}

/**
 * Tells whether the page shows nothing of this script.
 *
 * @param {Document} document the page
 * @returns {boolean} true when it shows nothing
 */
const isShowingNothing = (document) =>
    ['badge', 'box', 'holder', 'cleared'].every(
        (name) => document.querySelector(`.${MARK}-${name}`) === null,
    );

test('the retention is read as Contact Builder labels it', () => {
    const { retentionOf } = rules();
    assert.deepEqual(plain(retentionOf(INDIVIDUAL_RECORDS)), {
        kind: 'rows',
        length: 30,
        unit: 3,
    });
    assert.deepEqual(plain(retentionOf(ALL_RECORDS)), {
        kind: 'all',
        length: 6,
        unit: 5,
        until: '2027-06-06',
    });
    assert.deepEqual(plain(retentionOf(ALL_RECORDS_AND_DE)), {
        kind: 'whole',
        length: 6,
        unit: 5,
        until: '2027-06-06',
    });
    assert.deepEqual(plain(retentionOf(NONE)), { kind: 'none' });
    assert.deepEqual(
        plain(retentionOf({ ...ALL_RECORDS, isResetRetentionPeriodOnImport: true })).isReset,
        true,
    );
    for (const nothing of [undefined, null, 'x', 7]) {
        assert.equal(retentionOf(nothing), undefined);
    }
});

test('the badge says what is deleted and when, and that it cannot be restored', () => {
    const { describe, retentionOf } = rules();
    const rows = describe(retentionOf(INDIVIDUAL_RECORDS), 'en-US');
    assert.equal(rows.text, 'Retention: rows older than 30 days are deleted for good');
    assert.match(rows.title, /^SFMC UX Tools: /);
    assert.match(rows.title, /cannot be restored/);
    assert.equal(
        describe(retentionOf(ALL_RECORDS), 'en-US').text,
        'Retention: all rows are deleted for good on Jun 6, 2027',
    );
    assert.equal(
        describe(retentionOf(ALL_RECORDS_AND_DE), 'en-US').text,
        'Retention: this data extension is deleted with all rows on Jun 6, 2027',
    );
    assert.equal(
        describe({ kind: 'all', length: 1, unit: 6 }, 'en-US').text,
        'Retention: all rows are deleted for good after 1 year',
    );
    assert.equal(describe({ kind: 'rows' }).text, 'Retention: old rows are deleted for good');
    assert.equal(
        describe({ kind: 'none' }).text,
        'No retention: rows stay until someone deletes them',
    );
    assert.match(
        describe({ kind: 'whole', until: '2027-06-06', isReset: true }, 'en-US').title,
        /An import into this data extension starts the period again/,
    );
});

test('a synchronized data extension is told by its type only', () => {
    const { isSynchronized } = rules();
    assert.equal(isSynchronized(911), true);
    for (const type of [310, 743, 481, '911', undefined]) {
        assert.equal(isSynchronized(type), false);
    }
});

test('the type is found in the folder list, page by page, until the data extension or the end', async () => {
    const { read: readInfo } = rules();
    const wanted = { id: ID.toUpperCase(), partnerApiObjectTypeId: 911 };
    const { ask, asked } = api({
        [ID]: { id: ID, categoryId: FOLDER, dataRetentionProperties: INDIVIDUAL_RECORDS },
        [page(1)]: { count: 70, items: listed(50) },
        [page(2)]: { count: 70, items: [...listed(19, 50), wanted] },
    });
    assert.deepEqual(plain(await readInfo(ask, ID)), {
        retention: { kind: 'rows', length: 30, unit: 3 },
        type: 911,
    });
    assert.deepEqual(asked, [ID, page(1), page(2)]);

    const missing = api({
        [ID]: { id: ID, categoryId: FOLDER },
        [page(1)]: { count: 3, items: listed(3) },
    });
    assert.deepEqual(plain(await readInfo(missing.ask, ID)), {});
    assert.deepEqual(missing.asked, [ID, page(1)]);

    const empty = api({
        [ID]: { id: ID, categoryId: FOLDER },
        [page(1)]: { count: 99, items: [] },
    });
    assert.deepEqual(plain(await readInfo(empty.ask, ID)), {});
    assert.deepEqual(empty.asked, [ID, page(1)]);
});

test('a data extension that cannot be read is a failure', async () => {
    const { read: readInfo } = rules();
    const failed = await readInfo(api({}).ask, ID);
    assert.deepEqual(plain(failed), { isFailed: true });
    assert.deepEqual(plain(await readInfo(unreachable, ID)), { isFailed: true });
});

const CONTACT_PROPERTIES =
    '<div class="col-sm-12"><div class="row margin-sm-bottom" data-testid="de-details-type-row">' +
    '<span id="type" data-testid="de-details-type">Standard</span></div>' +
    '<div class="row margin-sm-bottom"><div id="manage-control-policy-section"></div>' +
    '<div id="manage-data-retention-section" class="col-sm-6 manage-data-retention-section"></div></div></div>' +
    '<div class="repeater"><button class="btn clear-records">Clear Records</button>' +
    '<button class="btn clear-record">Delete</button></div>';
const CONTACT_DIALOG =
    '<div class="modal"><div class="change-warning"><div class="change-warning-content">' +
    '<div class="warningNotice"><p>Clearing records</p></div></div></div></div>';

/**
 * Runs the scripts in Contact Builder's frame, with a stand-in for its API.
 *
 * @param {Object.<string, unknown>} answers what the API answers, by address
 * @param {string} [hash] route of the frame
 * @returns {Promise.<{window: Window, document: Document, fetched: string[]}>} the frame and what it read
 */
async function contactBuilder(answers, hash = `#admin/data-extension/${ID}/properties/`) {
    const { window } = new JSDOM(`<!doctype html><body>${CONTACT_PROPERTIES}</body>`, {
        runScripts: 'outside-only',
        url: `https://mc.s7.marketingcloudapps.com/contactsmeta/admin.html${hash}`,
    });
    const fetched = [];
    window.fetch = async (address, options) => {
        fetched.push(address);
        assert.equal(options.method, 'GET');
        assert.equal(options.credentials, 'same-origin');
        const key = address.replace('/contactsmeta/fuelapi/data/v1/customobjects/', '');
        return Object.hasOwn(answers, key)
            ? { ok: true, json: async () => structuredClone(answers[key]) }
            : { ok: false, json: async () => ({}) };
    };
    window.eval(ruleScript);
    // run as in a frame below the Marketing Cloud page, whose top is another window
    window.eval(`((top) => {${script}})({});`);
    for (let turn = 0; turn < 5; turn += 1) {
        await tick();
    }
    return { window, document: window.document, fetched };
}

const synced = {
    [ID]: { id: ID, categoryId: FOLDER, dataRetentionProperties: ALL_RECORDS },
    [page(1)]: { count: 1, items: [{ id: ID, partnerApiObjectTypeId: 911 }] },
};

test('Contact Builder: the badge goes into the retention section and the box after the type', async () => {
    const { document, fetched } = await contactBuilder(synced);
    const badge = document.querySelector(`#manage-data-retention-section .${MARK}-badge`);
    assert.match(badge.textContent, /^Retention: all rows are deleted for good on /);
    assert.match(badge.title, /cannot be restored/);
    assert.equal(badge.dataset.kind, 'all');
    const box = document.querySelector('[data-testid="de-details-type-row"]').nextElementSibling;
    assert.ok(box.classList.contains(`${MARK}-box`));
    assert.equal(box.querySelectorAll('li').length, 3);
    assert.equal(fetched.length, 2);
});

test('Contact Builder: a data extension of another type gets the badge only', async () => {
    const { document } = await contactBuilder({
        [ID]: { id: ID, categoryId: FOLDER, dataRetentionProperties: NONE },
        [page(1)]: { count: 1, items: [{ id: ID, partnerApiObjectTypeId: 310 }] },
    });
    assert.equal(
        document.querySelector(`.${MARK}-badge`).textContent,
        'No retention: rows stay until someone deletes them',
    );
    assert.equal(document.querySelector(`.${MARK}-box`), null);
});

test('Contact Builder: nothing is read or shown away from a data extension', async () => {
    const { document, fetched } = await contactBuilder(synced, '#admin/schema');
    assert.deepEqual(fetched, []);
    assert.ok(isShowingNothing(document));
});

test('Contact Builder: the dialog gets the line about restoring when it clears all rows, not when it deletes chosen ones', async () => {
    const { document } = await contactBuilder(synced);
    const open = async (button) => {
        document.querySelector(button).click();
        document.body.insertAdjacentHTML('beforeend', CONTACT_DIALOG);
        await tick();
        return document.querySelector('.warningNotice');
    };
    const close = async () => {
        document.querySelector('.modal').remove();
        await tick();
    };
    const line = await open('button.clear-records');
    assert.match(line.querySelector(`.${MARK}-cleared`).textContent, /within 30 days/);
    assert.match(line.textContent, /only as a new data extension/);
    await close();
    assert.equal((await open('button.clear-record')).querySelector(`.${MARK}-cleared`), null);
    await close();
    // a dialog that no button of the rows opened
    document.body.insertAdjacentHTML('beforeend', CONTACT_DIALOG);
    await tick();
    assert.equal(document.querySelector(`.${MARK}-cleared`), null);
});

const EMAIL_VIEW =
    '<div id="carbon-legacy-dynamic"><div class="de-wrap" id="op-wrap"><div class="op-head">head</div>' +
    '<div class="content"><button id="de-data-grid-clear">Clear Data</button></div></div></div>' +
    '<div id="carbonModal" class="modal hide"><div id="carbon-modal-content"></div></div>';

/**
 * Runs the scripts in Email Studio's frame, with a stand-in for the background script.
 *
 * @param {(message: object) => unknown} answer what the background script answers
 * @returns {{window: Window, document: Document, asked: object[], tell: (text: string) => Promise.<void>}} the frame, what it asked, and a way to tell it the view
 */
function emailStudio(answer) {
    const { window } = new JSDOM(`<!doctype html><body>${EMAIL_VIEW}</body>`, {
        runScripts: 'outside-only',
        url: 'https://members.s7.exacttarget.com/C12/Default.aspx#Subscribers',
    });
    const asked = [];
    window.chrome = {
        runtime: {
            sendMessage: async (message) => {
                asked.push(structuredClone(message));
                return answer(message);
            },
        },
    };
    window.eval(ruleScript);
    window.eval(script);
    const tell = async (text) => {
        window.document.dispatchEvent(new window.CustomEvent(STATE, { detail: text }));
        for (let turn = 0; turn < 3; turn += 1) {
            await tick();
        }
    };
    return { window, document: window.document, asked, tell };
}

test('Email Studio: the badge and the box follow the open data extension', async () => {
    const answers = {
        [ID]: { retention: { kind: 'rows', length: 30, unit: 3 }, type: 911 },
        [OTHER]: { retention: { kind: 'none' }, type: 310 },
    };
    const { document, asked, tell } = emailStudio((message) => answers[message.id]);
    await tell(`de-pages/de/${ID}`);
    const holder = document.querySelector('.op-head').nextElementSibling;
    assert.ok(holder.classList.contains(`${MARK}-holder`));
    assert.equal(
        holder.querySelector(`.${MARK}-badge`).textContent,
        'Retention: rows older than 30 days are deleted for good',
    );
    assert.ok(holder.querySelector(`.${MARK}-box`));
    await tell(`de-pages/de/${OTHER}`);
    assert.equal(document.querySelectorAll(`.${MARK}-badge`).length, 1);
    assert.equal(document.querySelector(`.${MARK}-box`), null);
    await tell('none');
    assert.ok(isShowingNothing(document));
    await tell(`de-pages/de/${ID}`);
    // read once per data extension
    assert.deepEqual(asked, [
        { type: INFO, id: ID },
        { type: INFO, id: OTHER },
    ]);
});

test('Email Studio: a failed read shows nothing and is tried again at the next opening', async () => {
    const { document, asked, tell } = emailStudio(() => ({ isFailed: true }));
    await tell(`de-pages/de/${ID}`);
    assert.ok(isShowingNothing(document));
    await tell('none');
    await tell(`de-pages/de/${ID}`);
    assert.equal(asked.length, 2);
});

test('Email Studio: the Clear Data dialog gets the line, and a later dialog does not', async () => {
    const { document, tell } = emailStudio(() => ({ retention: { kind: 'none' }, type: 310 }));
    await tell(`de-pages/de/${ID}`);
    const modal = document.querySelector('#carbonModal');
    const content = document.querySelector('#carbon-modal-content');
    const show = async (html) => {
        content.innerHTML = html;
        modal.classList.add('in');
        await tick();
    };
    const hide = async () => {
        modal.classList.remove('in');
        await tick();
    };
    document.querySelector('#de-data-grid-clear').click();
    await show(
        '<div id="carb-delete"><div class="carb-trash-head">Clear all?</div><div class="carb-confirm-sub-head">This action cannot be undone.</div></div>',
    );
    assert.match(
        document.querySelector(`#carb-delete .${MARK}-cleared`).textContent,
        /Recycle Bin/,
    );
    await hide();
    assert.equal(document.querySelector(`.${MARK}-cleared`), null);
    await show('<div id="carb-delete"><div class="carb-trash-head">Delete?</div></div>');
    assert.equal(document.querySelector(`.${MARK}-cleared`), null);
});

/**
 * Runs the script of the Marketing Cloud page with the rules, and a stand-in for the API.
 *
 * @param {Object.<string, unknown>} answers what the API answers, by address
 * @returns {(message: object) => Promise.<object>|false} a way to send it a message
 */
function shell(answers) {
    const listeners = [];
    const chrome = {
        runtime: {
            id: EXTENSION,
            onMessage: {
                addListener: (listener) => {
                    listeners.push(listener);
                },
            },
        },
    };
    const fetch = async (address) => {
        const key = address.replace('/cloud/fuelapi/data/v1/customobjects/', '');
        return Object.hasOwn(answers, key)
            ? { ok: true, json: async () => structuredClone(answers[key]) }
            : { ok: false, json: async () => ({}) };
    };
    const context = { chrome, fetch };
    context.globalThis = context;
    vm.runInNewContext(ruleScript + shellScript, context);
    return (message) => {
        const { promise, resolve } = Promise.withResolvers();
        const willAnswer = listeners[0](message, { id: EXTENSION }, (answer) =>
            resolve(plain(answer)),
        );
        return willAnswer === true && promise;
    };
}

test('the Marketing Cloud page reads the facts of a data extension for Email Studio', async () => {
    const send = shell(synced);
    assert.deepEqual(await send({ type: INFO, id: ID }), {
        retention: { kind: 'all', length: 6, unit: 5, until: '2027-06-06' },
        type: 911,
    });
    assert.deepEqual(await shell({})({ type: INFO, id: ID }), { isFailed: true });
    assert.equal(send({ type: INFO, id: '../x' }), false);
});

const FRAME = {
    id: EXTENSION,
    tab: { id: 7 },
    frameId: 3,
    documentId: 'A1',
    url: 'https://members.s7.exacttarget.com/C12/Default.aspx#Subscribers',
};

/**
 * Runs the background script with a stand-in for the extension API.
 *
 * @param {(message: object) => unknown} page what the Marketing Cloud page answers
 * @returns {{send: (message: object, sender: object) => Promise.<object>|false, passed: object[]}} a way to send it a message, and what it passed on
 */
function background(page) {
    const listeners = [];
    const passed = [];
    const chrome = {
        runtime: {
            id: EXTENSION,
            onMessage: {
                addListener: (listener) => {
                    listeners.push(listener);
                },
            },
        },
        tabs: {
            sendMessage: async (tabId, message, options) => {
                passed.push(structuredClone({ tabId, message, options }));
                return page(message);
            },
            onRemoved: { addListener: () => {} },
        },
    };
    vm.runInNewContext(backgroundScript, { chrome, URL });
    const send = (message, sender) => {
        const { promise, resolve } = Promise.withResolvers();
        const willAnswer = listeners[0](message, sender, (answer) => resolve(plain(answer)));
        return willAnswer === true && promise;
    };
    return { send, passed };
}

test('the background script passes the facts from the Marketing Cloud page to Email Studio’s frame, in their form only', async () => {
    const { send, passed } = background(() => ({
        retention: {
            kind: 'whole',
            length: 6,
            unit: 5,
            until: '2027-06-06',
            isReset: true,
            extra: 'x',
        },
        type: 911,
        name: 'not passed',
    }));
    assert.deepEqual(await send({ type: INFO, id: ID, more: 1 }, FRAME), {
        retention: { kind: 'whole', length: 6, unit: 5, until: '2027-06-06', isReset: true },
        type: 911,
    });
    assert.deepEqual(passed, [
        { tabId: 7, message: { type: INFO, id: ID }, options: { frameId: 0 } },
    ]);
    const odd = background(() => ({
        retention: { kind: 'other', length: -1 },
        type: '911',
    }));
    assert.deepEqual(await odd.send({ type: INFO, id: ID }, FRAME), {});
    assert.deepEqual(await background(() => {}).send({ type: INFO, id: ID }, FRAME), {
        isFailed: true,
    });
    assert.equal(
        background(() => ({})).send(
            { type: INFO, id: ID },
            { ...FRAME, url: 'https://mc.s7.exacttarget.com/cloud/' },
        ),
        false,
    );
    assert.equal(background(() => ({})).send({ type: INFO, id: 'x' }, FRAME), false);
});

test('the manifest runs the scripts in Contact Builder and Email Studio, without a new permission', () => {
    const manifest = JSON.parse(read('../src/manifest.json'));
    const entries = manifest.content_scripts.filter((item) => item.js.includes('de-info.js'));
    assert.deepEqual(entries, [
        {
            matches: [
                'https://*.exacttarget.com/C12/Default.aspx*',
                'https://*.marketingcloudapps.com/contactsmeta/*',
            ],
            js: ['de-info-rule.js', 'de-info.js'],
            css: ['de-info.css'],
            all_frames: true,
            run_at: 'document_idle',
        },
    ]);
    assert.deepEqual(manifest.permissions, ['storage', 'scripting']);
    assert.deepEqual(manifest.host_permissions, ['https://*.marketingcloudapps.com/*']);
});
