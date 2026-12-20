import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
// in the order of the manifest
const recordRules = read('../src/record-search-rule.js');
const pickerRules = read('../src/preview-search-rule.js');
const script = recordRules + pickerRules + read('../src/preview-search.js');
const plain = (value) => structuredClone(value);
// the texts, as the build ships them
// the texts as in a frame of the Marketing Cloud page, which writes the language: jsdom lets nobody
// replace window.top, so the script gets it under its own name
const textScript = `((top) => {
${read('../dist/extension/text.js')}
})({});`;
const german = JSON.parse(read('../dist/extension/lang/de.json'));

/**
 * Reads the texts of the extension as a user gets them whose Marketing Cloud is German.
 *
 * @returns {Promise.<object>} what the script of the texts offers the scripts, with the German table
 */
async function germanTexts() {
    const { window } = new JSDOM('', {
        runScripts: 'outside-only',
        url: 'https://mc.s7.marketingcloudapps.com/contactsmeta/admin.html',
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
const keysOf = (request) =>
    JSON.parse(request.responseText).items.map((item) => item.customObjectKey);
const ID = 'e12ac41b-54f9-f111-a5c5-5cba2c7b5170';
const ORIGIN = 'https://content-builder.s7.marketingcloudapps.com';
const PAGE = `${ORIGIN}/`;
const FIELDS_URL = `/fuelapi/internal/v1/customobjects/${ID}/fields/?$page=1&$pagesize=25`;
const ROWS = `/fuelapi/data-internal/v1/customObjectData/${ID}`;
const ROWS_URL = (query = '') => `${ROWS}?showKey=true&$page=1&$pagesize=25${query}`;
const LIST_URL = '/fuelapi/email/v1/subscribers/v2/list/12?$page=1&$pagesize=25';
const MARK = 'sfmc-ux-tools-preview-search';
// the server's own answer where nothing is found
const EMPTY = { count: 0, page: 1, pageSize: 25, items: [], links: {} };
const FIELDS = [
    { name: 'SubscriberKey', isPrimaryKey: false, type: 'Text' },
    { name: 'City', isPrimaryKey: false, type: 'Text' },
    { name: 'SignupDate', isPrimaryKey: false, type: 'Date' },
    { name: 'IsActive', isPrimaryKey: false, type: 'Boolean' },
];
// the picker's search bar as Content Builder draws it for a data extension
const BAR =
    '<div class="repeater subscriberselector-grid"><div class="repeater-header"><div class="repeater-search">' +
    '<div class="search input-group"><div class="input-group-btn gridsearch-type-button no-dropdown">' +
    '<button data-toggle="dropdown" class="dropdown-toggle btn" type="button"><span class="search-type">SubscriberKey</span></button>' +
    '<ul class="dropdown-menu gridsearch-type-selector"><li><a data-searchtype="emailaddress">Email Address</a></li>' +
    '<li><a data-searchtype="subscriberkey">Subscriber Key</a></li></ul></div>' +
    '<input type="search" class="form-control" placeholder="Search" /></div></div></div></div>';

/**
 * Builds a row of the picker's own route as Marketing Cloud writes it.
 *
 * @param {number} number row number
 * @param {string} key sendable value
 * @param {string} city value of City
 * @returns {object} the row
 */
function row(number, key, city) {
    return {
        customObjectKey: String(number),
        subscriberKey: key,
        city,
        signupDate: '12/16/2026 12:00:00 AM',
        isActive: 'True',
    };
}

/**
 * Builds a row of the public route for a row of the picker's own route.
 *
 * @param {object} pickerRow row of the picker's own route
 * @returns {{keys: object, values: object}} the same row as the public route writes it
 */
function hit(pickerRow) {
    const values = {};
    for (const [name, value] of Object.entries(pickerRow)) {
        if (name !== 'customObjectKey') {
            values[name.toLowerCase()] = value;
        }
    }
    return { keys: {}, values };
}

/**
 * Answers a page of rows, the oldest first, as both routes do.
 *
 * @param {object[]} rows all rows
 * @param {URL} address address asked for
 * @returns {{count: number, page: number, pageSize: number, items: object[]}} the page
 */
function pageOf(rows, address) {
    const page = Number(address.searchParams.get('$page'));
    const size = Number(address.searchParams.get('$pagesize'));
    return {
        count: rows.length,
        page,
        pageSize: size,
        items: rows.slice((page - 1) * size, page * size),
    };
}

/**
 * Loads the rules of the picker the way a page does.
 *
 * @returns {object} what preview-search-rule.js offers
 */
function rules() {
    const { window } = new JSDOM('', { runScripts: 'outside-only', url: PAGE });
    window.eval(pickerRules);
    return window.sfmcUxToolsPreviewSearch;
}

/**
 * Runs the script in a page of Content Builder and stands in for the server.
 *
 * @param {object[]} rows rows of the data extension, oldest first
 * @param {object} [texts] the texts from germanTexts(); English by default
 * @returns {object} the page, the requests sent, the addresses read and a way to send a request as the page does
 */
function page(rows, texts) {
    const { window } = new JSDOM(`<!doctype html><body>${BAR}</body>`, {
        runScripts: 'outside-only',
        url: PAGE,
    });
    const sent = [];
    const fetched = [];
    // readings of the script still under way
    let pending = 0;
    // what the script wraps and reads: nothing leaves the test
    // a request of the page, answered by the test
    /**
     *
     */
    class FakeRequest extends window.EventTarget {
        static DONE = 4;
        url = '';
        state = 0;
        code = 0;
        text = '';

        /**
         * Opens the request.
         *
         * @param {string} method method of the request
         * @param {string} url address of the request
         */
        open(method, url) {
            this.url = url;
            this.state = 1;
        }

        /**
        Sends the request.
         */
        send() {
            sent.push(this.url);
        }

        /**
        Gives the request up.
         */
        abort() {
            this.state = 0;
        }

        /**
         * Reads the request.
         *
         * @returns {string} the answer
         */
        get responseText() {
            return this.text;
        }

        /**
         * Reads the request.
         *
         * @returns {string} the answer
         */
        get response() {
            return this.text;
        }

        /**
         * Reads the request.
         *
         * @returns {number} the status of the answer
         */
        get status() {
            return this.code;
        }

        /**
         * Reads the request.
         *
         * @returns {number} how far the request is
         */
        get readyState() {
            return this.state;
        }
    }
    window.XMLHttpRequest = FakeRequest;
    window.fetch = async (url) => {
        const address = new URL(url, PAGE);
        fetched.push(decodeURIComponent(address.pathname + address.search));
        let body;
        if (address.pathname.endsWith('/fields/')) {
            body = { fieldCount: FIELDS.length, fields: FIELDS };
        } else if (address.pathname.endsWith(`/customobjects/${ID}`)) {
            body = { sendableCustomObjectField: 'SubscriberKey' };
        } else if (address.pathname.endsWith('/rowset')) {
            const filter = address.searchParams.get('$filter') ?? '';
            const city = /\[City\] like '(.*)%'/.exec(filter)?.[1] ?? '';
            body = pageOf(
                rows.filter((item) => item.city.startsWith(city)).map((item) => hit(item)),
                address,
            );
        } else {
            const search = address.searchParams.get('$search') ?? '';
            body = pageOf(
                rows.filter((item) => item.subscriberKey.startsWith(search)),
                address,
            );
        }
        pending++;
        return {
            ok: true,
            status: 200,
            json: async () => {
                pending--;
                return structuredClone(body);
            },
        };
    };
    if (texts) {
        window.sfmcUxToolsText = texts;
    }
    window.eval(script);
    const tick = () => new Promise((resolve) => window.setTimeout(resolve, 0));
    // a task of its own runs only once all that a finished reading set off has run
    const settle = async () => {
        do {
            await tick();
        } while (pending > 0);
        await tick();
    };
    /**
     * Opens and sends a request as the page does, and lets the server answer it once sent.
     *
     * @param {string} url address
     * @param {object} [answer] the server's own answer
     * @param {boolean} [isAsync] whether the page goes on while it is under way
     * @returns {Promise.<XMLHttpRequest>} the request, once settled
     */
    const get = async (url, answer = EMPTY, isAsync = true) => {
        const request = new window.XMLHttpRequest();
        request.open('GET', url, isAsync);
        request.send();
        await settle();
        Object.assign(request, { state: 4, code: 200, text: JSON.stringify(answer) });
        return request;
    };
    return { window, document: window.document, sent, fetched, get, settle };
}

test('requests of the picker are read as the fields or the rows of a data extension', () => {
    const { readPickerRequest } = rules();
    const fields = readPickerRequest('GET', FIELDS_URL, PAGE);
    assert.equal(fields.kind, 'fields');
    assert.equal(fields.id, ID);
    assert.equal(fields.prefix, '/fuelapi/');
    const rows = readPickerRequest(
        'GET',
        `${ROWS}?showKey=true&$page=3&$pagesize=25&$search=a%25b`,
        PAGE,
    );
    assert.equal(rows.kind, 'rows');
    assert.equal(rows.page, 3);
    assert.equal(rows.size, 25);
    assert.equal(rows.search, 'a%b');
    assert.equal(readPickerRequest('GET', `${ROWS}?showKey=true`, PAGE).page, 1);
    assert.equal(readPickerRequest('POST', ROWS_URL(), PAGE), null);
    assert.equal(readPickerRequest('GET', LIST_URL, PAGE), null);
});

test('the newest rows first: which pages of the oldest-first route make which page', () => {
    const { newestPage } = rules();
    // 61 rows, 25 per page: the newest 25 are the end of page 2 and all of page 3
    assert.deepEqual(plain(newestPage(61, 1, 25)), { pages: [2, 3], from: 11, to: 36 });
    assert.deepEqual(plain(newestPage(61, 2, 25)), { pages: [1, 2], from: 11, to: 36 });
    // the last page holds the oldest rows only
    assert.deepEqual(plain(newestPage(61, 3, 25)), { pages: [1], from: 0, to: 11 });
    assert.deepEqual(plain(newestPage(61, 4, 25)), { pages: [], from: 0, to: 0 });
    assert.deepEqual(plain(newestPage(25, 1, 25)), { pages: [1], from: 0, to: 25 });
    assert.deepEqual(plain(newestPage(0, 1, 25)), { pages: [], from: 0, to: 0 });
});

test('rows found by the public route are matched to the picker rows: by the primary key, or else by all fields', () => {
    const { matchRows, newestFirst } = rules();
    const older = row(8, 'row-07', 'Munich');
    const newer = row(62, 'row-07', 'Cologne');
    const [olderHit, newerHit] = [hit(older), hit(newer)];
    const matched = (found, rows, keys = []) => plain(matchRows(found, rows, keys));
    // same sendable value: all fields tell them apart, also dates and booleans as both routes write them
    assert.deepEqual(matched([newerHit], [older, newer]), [plain(newer)]);
    // each picker row stands for one row found
    const twin = { ...older, customObjectKey: '9' };
    assert.deepEqual(matched([olderHit, olderHit], [older, twin]), [plain(older), plain(twin)]);
    // a row that is not there any more is null
    assert.deepEqual(matched([newerHit], [older]), [null]);
    // with a primary key only the key is compared
    const changed = { ...newer, city: 'Bonn' };
    assert.deepEqual(matched([newerHit], [changed], ['SubscriberKey']), [plain(changed)]);
    assert.deepEqual(
        newestFirst([older, newer, row(10, 'x', 'y')]).map((item) => item.customObjectKey),
        ['62', '10', '8'],
    );
});

test('a data extension gets every field in the menu, the sendable field marked and chosen, the hint and the icon', async () => {
    const { document, get } = page([]);
    await get(FIELDS_URL, { fields: FIELDS });
    await get(ROWS_URL());
    const type = document.querySelector('.gridsearch-type-button');
    assert.ok(type.classList.contains(MARK));
    assert.ok(!type.classList.contains('no-dropdown'));
    const entries = [...type.querySelectorAll(`.${MARK}-field`)];
    assert.deepEqual(
        entries.map((entry) => entry.dataset.value),
        ['City', 'IsActive', 'SignupDate', 'SubscriberKey'],
    );
    assert.ok(entries[3].classList.contains(`${MARK}-sendable`));
    // the picker's entries for lists are hidden
    assert.equal(type.querySelectorAll(`.${MARK}-hidden`).length, 2);
    assert.equal(type.querySelector('.search-type').textContent, 'SubscriberKey');
    assert.equal(
        document.querySelector('input[type="search"]').placeholder,
        'Starts with… (% = any text)',
    );
    const icon = document.querySelector(`.${MARK}-icon`);
    assert.match(icon.title, /SFMC UX Tools/);
    assert.equal(icon.getAttribute('aria-label'), icon.title);
});

test('a list gets the picker bar back as the picker drew it', async () => {
    const { document, get } = page([]);
    await get(FIELDS_URL, { fields: FIELDS });
    await get(ROWS_URL());
    await get(LIST_URL);
    const type = document.querySelector('.gridsearch-type-button');
    assert.ok(!type.classList.contains(MARK));
    assert.equal(type.querySelectorAll(`.${MARK}-field, .${MARK}-hidden`).length, 0);
    assert.equal(document.querySelector('input[type="search"]').placeholder, 'Search');
    assert.equal(document.querySelector(`.${MARK}-icon`), null);
});

test('the rows of a data extension come newest first, page after page, and the request still goes out', async () => {
    const rows = Array.from({ length: 30 }, (_, index) =>
        row(index + 1, `row-${index + 1}`, 'Berlin'),
    );
    const { get, sent } = page(rows);
    await get(FIELDS_URL, { fields: FIELDS });
    const first = await get(ROWS_URL(), {
        count: 30,
        page: 1,
        pageSize: 25,
        items: [],
        links: { self: 1 },
    });
    assert.ok(sent.includes(ROWS_URL()));
    const answer = JSON.parse(first.responseText);
    assert.equal(answer.count, 30);
    // the rest of the server's own answer is kept
    assert.deepEqual(answer.links, { self: 1 });
    assert.deepEqual(
        keysOf(first),
        Array.from({ length: 25 }, (_, index) => String(30 - index)),
    );
    const second = await get(`${ROWS}?showKey=true&$page=2&$pagesize=25`);
    assert.deepEqual(keysOf(second), ['5', '4', '3', '2', '1']);
});

test('a search on another field finds the rows and gives them their row numbers, newest first', async () => {
    const rows = [
        row(1, 'row-01', 'Bremen'),
        row(8, 'row-07', 'Munich'),
        row(9, 'row-08', 'Colmar'),
        row(62, 'row-07', 'Cologne'),
    ];
    const { document, get, fetched } = page(rows);
    await get(FIELDS_URL, { fields: FIELDS });
    await get(ROWS_URL());
    document.querySelector(`.${MARK}-field[data-value="City"] > a`).click();
    assert.equal(document.querySelector('.search-type').textContent, 'City');
    const request = await get(ROWS_URL('&$search=Col'));
    const answer = JSON.parse(request.responseText);
    assert.equal(answer.count, 2);
    assert.deepEqual(
        answer.items.map((item) => `${item.customObjectKey}:${item.city}`),
        ['62:Cologne', '9:Colmar'],
    );
    assert.ok(fetched.some((url) => url.includes("$filter=[City] like 'Col%'")));
    // each row found is looked up by its sendable value
    assert.ok(fetched.some((url) => url.includes('$search=row-07')));
});

test('a search on the sendable field stays the picker search, newest first', async () => {
    const rows = [row(1, 'row-01', 'Bremen'), row(2, 'row-02', 'Berlin'), row(3, 'other', 'Bonn')];
    const { get } = page(rows);
    await get(FIELDS_URL, { fields: FIELDS });
    const request = await get(ROWS_URL('&$search=row-'));
    assert.deepEqual(
        JSON.parse(request.responseText).items.map((item) => item.subscriberKey),
        ['row-02', 'row-01'],
    );
});

test('a request the page waits for, or gives up, is not held back or sent again', async () => {
    const { window, get, sent, settle } = page([row(1, 'a', 'b')]);
    await get(FIELDS_URL, { fields: FIELDS });
    const waiting = await get(
        ROWS_URL(),
        { count: 1, page: 1, pageSize: 25, items: ['own'] },
        false,
    );
    assert.deepEqual(JSON.parse(waiting.responseText).items, ['own']);
    const before = sent.length;
    const request = new window.XMLHttpRequest();
    request.open('GET', ROWS_URL(), true);
    request.send();
    request.abort();
    await settle();
    assert.equal(sent.length, before);
});

test('the rows a search on another field finds come newest first across pages too', async () => {
    const rows = Array.from({ length: 30 }, (_, index) =>
        row(index + 1, `row-${index + 1}`, 'Berlin'),
    );
    const { document, get } = page(rows);
    await get(FIELDS_URL, { fields: FIELDS });
    await get(ROWS_URL());
    document.querySelector(`.${MARK}-field[data-value="City"] > a`).click();
    const first = await get(ROWS_URL('&$search=Ber'));
    assert.deepEqual(
        keysOf(first),
        Array.from({ length: 25 }, (_, index) => String(30 - index)),
    );
    const second = await get(`${ROWS}?showKey=true&$page=2&$pagesize=25&$search=Ber`);
    assert.deepEqual(keysOf(second), ['5', '4', '3', '2', '1']);
});

test('a row found is looked up from the end of the picker search, where the newest rows are', async () => {
    const rows = Array.from({ length: 60 }, (_, index) => row(index + 1, 'same', 'Berlin'));
    rows.push(row(61, 'same', 'Cologne'));
    const { document, get, fetched } = page(rows);
    await get(FIELDS_URL, { fields: FIELDS });
    await get(ROWS_URL());
    document.querySelector(`.${MARK}-field[data-value="City"] > a`).click();
    const request = await get(ROWS_URL('&$search=Col'));
    assert.deepEqual(keysOf(request), ['61']);
    // the first page for the count, then the last page: no walk through all pages
    assert.deepEqual(
        fetched
            .filter((url) => url.includes('$search=same'))
            .map((url) => /\$page=(\d+)/.exec(url)[1]),
        ['1', '3'],
    );
});

test('two searches one after the other both get their own rows, none the unfiltered answer', async () => {
    const rows = [
        row(1, 'row-01', 'Bremen'),
        row(2, 'row-02', 'Colmar'),
        row(3, 'row-03', 'Cologne'),
    ];
    const { document, get } = page(rows);
    await get(FIELDS_URL, { fields: FIELDS });
    await get(ROWS_URL());
    document.querySelector(`.${MARK}-field[data-value="City"] > a`).click();
    const [older, newer] = await Promise.all([
        get(ROWS_URL('&$search=Co')),
        get(ROWS_URL('&$search=Colo')),
    ]);
    assert.deepEqual(keysOf(older), ['3', '2']);
    assert.deepEqual(keysOf(newer), ['3']);
});

test('in German, the hint in the search box and the icon are written in German', async () => {
    const { document, get } = page([], await germanTexts());
    await get(FIELDS_URL, { fields: FIELDS });
    await get(ROWS_URL());
    assert.equal(
        document.querySelector('input[type="search"]').placeholder,
        'Beginnt mit… (% = beliebiger Text)',
    );
    const icon = document.querySelector(`.${MARK}-icon`);
    assert.match(icon.title, /^SFMC UX Tools: Wählen Sie im Menü ein beliebiges Feld/);
    assert.match(icon.title, /Die neuesten Zeilen stehen oben\.$/);
    assert.equal(icon.getAttribute('aria-label'), icon.title);
    // the names of the fields are data, not texts
    assert.equal(document.querySelector('.search-type').textContent, 'SubscriberKey');
});
