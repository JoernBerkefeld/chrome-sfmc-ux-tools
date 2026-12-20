import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const ruleScript = read('../src/de-info-rule.js');
const readScript = read('../src/contact-builder-read.js');
const script = read('../src/de-info.js');
const shellScript = read('../src/email-studio-de-switcher-shell.js');
const backgroundScript = read('../src/background.js');
// the texts, as the build ships them: the first script of the manifest entries
// the texts as in a frame of the Marketing Cloud page, which writes the language: jsdom lets nobody
// replace window.top, so the script gets it under its own name
const textScript = `((top) => {
${read('../dist/extension/text.js')}
})({});`;
const german = JSON.parse(read('../dist/extension/lang/de.json'));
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
 * Reads the texts of the extension as a user gets them whose Marketing Cloud is German.
 *
 * @returns {Promise.<object>} what text.js offers the scripts, with the German table
 */
async function germanTexts() {
    const { window } = new JSDOM('', {
        runScripts: 'outside-only',
        url: 'https://members.s7.exacttarget.com/C12/Default.aspx',
    });
    window.chrome = {
        runtime: { getURL: (path) => `chrome-extension://id/${path}` },
        storage: { local: { get: async () => ({ sfmcUxToolsLanguage: { s7: 'de-DE' } }) } },
    };
    window.fetch = async (address) => {
        assert.equal(address, 'chrome-extension://id/lang/de.json');
        return { json: async () => german };
    };
    window.eval(textScript);
    await window.sfmcUxToolsText.ready;
    return window.sfmcUxToolsText;
}

/**
 * Gives a page the texts of the extension: the script of the texts, which writes English on a
 * page that stored no language, or texts that were read before.
 *
 * @param {Window} window the page, before the extension's API is set
 * @param {object} [texts] the texts from germanTexts(); English by default
 */
function addTexts(window, texts) {
    if (texts) {
        window.sfmcUxToolsText = texts;
    } else {
        window.eval(textScript);
    }
}

/**
 * Loads the rules the way a page does.
 *
 * @param {object} [texts] the texts from germanTexts(); English by default
 * @returns {object} what de-info-rule.js offers
 */
function rules(texts) {
    const { window } = new JSDOM('', { runScripts: 'outside-only' });
    addTexts(window, texts);
    window.eval(ruleScript);
    window.eval(readScript);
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
    ['box', 'section'].every((name) => document.querySelector(`.${MARK}-${name}`) === null);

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

test('the retention is written with the labels of Contact Builder, and why it was added', () => {
    const { retentionRows, retentionOf } = rules();
    const rows = retentionRows(retentionOf(INDIVIDUAL_RECORDS), 'en-US');
    assert.deepEqual(plain(rows.rows), [
        ['Delete Data', 'Individual Records'],
        ['Retention Period', '30 days'],
    ]);
    assert.match(rows.title, /^SFMC UX Tools: added this section/);
    assert.match(rows.title, /cannot be restored/);
    const all = retentionOf(ALL_RECORDS);
    assert.deepEqual(plain(retentionRows(all, 'en-US').rows), [
        ['Delete Data', 'All records'],
        ['Next Scheduled Deprecation', 'Jun 6, 2027'],
    ]);
    const whole = retentionOf(ALL_RECORDS_AND_DE);
    assert.deepEqual(plain(retentionRows(whole, 'en-US').rows), [
        ['Delete Data', 'All records and data extensions'],
        ['Next Scheduled Deprecation', 'Jun 6, 2027'],
    ]);
    assert.deepEqual(plain(retentionRows({ kind: 'all', length: 1, unit: 6 }).rows), [
        ['Delete Data', 'All records'],
        ['Retention Period', '1 year'],
    ]);
    const none = retentionRows({ kind: 'none' });
    assert.deepEqual(plain(none.rows), [['Delete Data', 'None']]);
    assert.doesNotMatch(none.title, /cannot be restored/);
    const reset = retentionRows({ kind: 'whole', until: '2027-06-06', isReset: true }, 'en-US');
    assert.deepEqual(plain(reset.rows.at(-1)), ['Reset Period on Import', 'Yes']);
    assert.match(reset.title, /An import into this data extension starts the period again/);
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
    '<div id="manage-data-retention-section" class="col-sm-6 manage-data-retention-section"></div></div></div>';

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
    addTexts(window);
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
    window.eval(readScript);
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

test('Contact Builder: a synchronized data extension gets the box after the type, and nothing else', async () => {
    const { document, fetched } = await contactBuilder(synced);
    const box = document.querySelector('[data-testid="de-details-type-row"]').nextElementSibling;
    assert.ok(box.classList.contains(`${MARK}-box`));
    assert.equal(box.querySelectorAll('li').length, 3);
    assert.equal(document.querySelector(`.${MARK}-section`), null);
    assert.equal(fetched.length, 2);
});

test('Contact Builder: a data extension with retention gets nothing, as Contact Builder shows it', async () => {
    const { document } = await contactBuilder({
        [ID]: { id: ID, categoryId: FOLDER, dataRetentionProperties: ALL_RECORDS },
        [page(1)]: { count: 1, items: [{ id: ID, partnerApiObjectTypeId: 310 }] },
    });
    assert.ok(isShowingNothing(document));
});

test('Contact Builder: nothing is read or shown away from a data extension', async () => {
    const { document, fetched } = await contactBuilder(synced, '#admin/schema');
    assert.deepEqual(fetched, []);
    assert.ok(isShowingNothing(document));
});

const EMAIL_VIEW =
    '<div id="carbon-legacy-dynamic"><div class="de-wrap" id="op-wrap"><div class="op-head">' +
    '<div id="op-head-manage-send"><button class="btn de-manage-policies">Manage Policies</button></div></div>' +
    '<div class="op-content de-content"><div id="op-content-properties"><div class="op-content-left">' +
    '<div class="op-list-info" id="op-list-con"><label>External Key</label></div></div></div>' +
    '</div></div></div>';

/**
 * Runs the scripts in Email Studio's frame, with a stand-in for the background script.
 *
 * @param {(message: object) => unknown} answer what the background script answers
 * @param {string} [view] the frame's page
 * @param {object} [texts] the texts from germanTexts(); English by default
 * @returns {{window: Window, document: Document, asked: object[], tell: (text: string) => Promise.<void>}} the frame, what it asked, and a way to tell it the view
 */
function emailStudio(answer, view = EMAIL_VIEW, texts) {
    const { window } = new JSDOM(`<!doctype html><body>${view}</body>`, {
        runScripts: 'outside-only',
        url: 'https://members.s7.exacttarget.com/C12/Default.aspx#Subscribers',
    });
    addTexts(window, texts);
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
    window.eval(readScript);
    window.eval(script);
    const tell = async (text) => {
        window.document.dispatchEvent(new window.CustomEvent(STATE, { detail: text }));
        for (let turn = 0; turn < 3; turn += 1) {
            await tick();
        }
    };
    return { window, document: window.document, asked, tell };
}

test('Email Studio: the box and the retention section follow the open data extension', async () => {
    const answers = {
        [ID]: { retention: { kind: 'none' }, type: 911 },
        [OTHER]: { retention: { kind: 'rows', length: 30, unit: 3 }, type: 310 },
    };
    const { document, asked, tell } = emailStudio((message) => answers[message.id]);
    await tell(`de-pages/de/${ID}`);
    const card = document.querySelector('.op-list-info');
    assert.ok(card.firstElementChild.classList.contains(`${MARK}-box`));
    // a synchronized data extension has no retention policy
    assert.equal(card.querySelector(`.${MARK}-section`), null);
    await tell(`de-pages/de/${OTHER}`);
    const section = card.lastElementChild;
    assert.ok(section.classList.contains(`${MARK}-section`));
    assert.ok(section.classList.contains('de-content-white-box'));
    assert.equal(section.querySelector(`.${MARK}-section-title`).textContent, 'Data Retention');
    assert.match(
        section.querySelector(`.${MARK}-icon`).title,
        /^SFMC UX Tools: added this section/,
    );
    assert.deepEqual(
        [...section.querySelectorAll('.carb-box-head, .carb-box-text')].map(
            (part) => part.textContent,
        ),
        ['Data Retention', 'Delete Data', 'Individual Records', 'Retention Period', '30 days'],
    );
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

/**
 * Answers a data extension whose rows are deleted one by one after 30 days.
 *
 * @returns {object} the answer
 */
const rowsAnswer = () => ({ retention: { kind: 'rows', length: 30, unit: 3 }, type: 310 });

test('Email Studio: Edit opens Manage Policies, and is left out where the view has none', async () => {
    const { document, tell } = emailStudio(rowsAnswer);
    let opened = 0;
    document.querySelector('.de-manage-policies').addEventListener('click', () => {
        opened += 1;
    });
    await tell(`de-pages/de/${ID}`);
    const edit = document.querySelector(`.${MARK}-section-edit`);
    assert.match(edit.title, /^SFMC UX Tools: added this button/);
    edit.click();
    assert.equal(opened, 1);

    const bare = emailStudio(rowsAnswer, EMAIL_VIEW.replace('de-manage-policies', 'other'));
    await bare.tell(`de-pages/de/${ID}`);
    assert.ok(bare.document.querySelector(`.${MARK}-section`));
    assert.equal(bare.document.querySelector(`.${MARK}-section-edit`), null);
});

test('Email Studio: the box goes to the newest view, wherever it is drawn', async () => {
    const { document, tell } = emailStudio(
        () => ({ retention: { kind: 'none' }, type: 911 }),
        '<div id="old-view"><div class="op-head">old</div><div class="op-content"><div id="op-content-properties">' +
            '<div class="op-content-left"><div class="op-list-info">old</div></div></div></div></div>' +
            EMAIL_VIEW.replace('carbon-legacy-dynamic', 'carbon-dynamic'),
    );
    await tell(`de-pages/de/${ID}`);
    const [old, card] = document.querySelectorAll('.op-list-info');
    assert.equal(old.querySelector(`.${MARK}-box`), null);
    assert.ok(card.firstElementChild.classList.contains(`${MARK}-box`));
});

test('Email Studio: a failed read shows nothing and is tried again at the next opening', async () => {
    const { document, asked, tell } = emailStudio(() => ({ isFailed: true }));
    await tell(`de-pages/de/${ID}`);
    assert.ok(isShowingNothing(document));
    await tell('none');
    await tell(`de-pages/de/${ID}`);
    assert.equal(asked.length, 2);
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
            js: ['text.js', 'de-info-rule.js', 'contact-builder-read.js', 'de-info.js'],
            css: ['de-info.css'],
            all_frames: true,
            run_at: 'document_idle',
        },
    ]);
    assert.deepEqual(manifest.permissions, ['storage', 'scripting']);
    assert.deepEqual(manifest.host_permissions, ['https://*.marketingcloudapps.com/*']);
});

test('in German, the retention is written in German', async () => {
    const { retentionRows, retentionOf, SYNCHRONIZED_TITLE, SYNCHRONIZED_FACTS } = rules(
        await germanTexts(),
    );
    const rows = retentionRows(retentionOf(INDIVIDUAL_RECORDS), 'de-DE');
    assert.deepEqual(plain(rows.rows), [
        ['Daten löschen', 'Einzelne Datensätze'],
        ['Aufbewahrungszeitraum', '30 Tage'],
    ]);
    assert.match(rows.title, /^SFMC UX Tools: hat diesen Abschnitt hinzugefügt/);
    assert.match(rows.title, /lässt sich nicht wiederherstellen/);
    assert.deepEqual(plain(retentionRows({ kind: 'all', length: 1, unit: 6 }).rows), [
        ['Daten löschen', 'Alle Datensätze'],
        ['Aufbewahrungszeitraum', '1 Jahr'],
    ]);
    assert.deepEqual(plain(retentionRows({ kind: 'none' }).rows), [['Daten löschen', 'Keine']]);
    const reset = retentionRows({ kind: 'whole', until: '2027-06-06', isReset: true }, 'de-DE');
    assert.deepEqual(plain(reset.rows), [
        ['Daten löschen', 'Alle Datensätze und Data Extensions'],
        ['Nächste geplante Löschung', '06.06.2027'],
        ['Zeitraum bei Import zurücksetzen', 'Ja'],
    ]);
    assert.match(reset.title, /Ein Import in diese Data Extension startet den Zeitraum neu\./);
    assert.equal(SYNCHRONIZED_TITLE, 'Aus Salesforce synchronisiert (Marketing Cloud Connect)');
    assert.equal(SYNCHRONIZED_FACTS.length, 3);
    assert.match(SYNCHRONIZED_FACTS[2], /US Central Time/);
});

test('in German, Email Studio gets the retention section and the box in German', async () => {
    const answers = {
        [ID]: { retention: { kind: 'none' }, type: 911 },
        [OTHER]: { retention: { kind: 'rows', length: 1, unit: 4 }, type: 310 },
    };
    const { document, tell } = emailStudio(
        (message) => answers[message.id],
        EMAIL_VIEW,
        await germanTexts(),
    );
    await tell(`de-pages/de/${ID}`);
    const box = document.querySelector(`.${MARK}-box`);
    assert.equal(
        box.querySelector('strong').textContent,
        'Aus Salesforce synchronisiert (Marketing Cloud Connect)',
    );
    assert.match(box.querySelector('strong').title, /^SFMC UX Tools: was Marketing Cloud zu/);
    assert.match(box.querySelector('li').textContent, /zählen ab ihrer ersten Synchronisierung/);
    await tell(`de-pages/de/${OTHER}`);
    const section = document.querySelector(`.${MARK}-section`);
    assert.deepEqual(
        [...section.querySelectorAll('.carb-box-head, .carb-box-text')].map(
            (part) => part.textContent,
        ),
        [
            'Datenaufbewahrung',
            'Daten löschen',
            'Einzelne Datensätze',
            'Aufbewahrungszeitraum',
            '1 Woche',
        ],
    );
    const edit = section.querySelector(`.${MARK}-section-edit`);
    assert.equal(edit.textContent, 'Bearbeiten');
    assert.match(edit.title, /^SFMC UX Tools: hat diese Schaltfläche hinzugefügt/);
});
