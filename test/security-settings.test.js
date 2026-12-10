import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import { JSDOM, requestInterceptor } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const script = read('../src/security-settings.js');
// a made-up Security Settings page: no value in it is a real one
const FIXTURE = read('./fixtures/security-settings.html');
// a made-up Login IP Allowlist page, with its rows and their count put in
const ALLOWLIST_FIXTURE = read('./fixtures/login-ip-allowlist.html');
const allowlistPage = (rows, count) =>
    ALLOWLIST_FIXTURE.replace('/*ROWS*/', () => rows).replace('/*COUNT*/', () => String(count));
const ONE_ROW = "[[0, 101, '192.0.2.10', '192.0.2.20', 'Made-up office', 'Example source']]";
const ONE_ENTRY = {
    start: '192.0.2.10',
    end: '192.0.2.20',
    description: 'Made-up office',
    source: 'Example source',
};
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const MC = 'https://mc.s7.exacttarget.com';
const MEMBERS = 'https://members.s7.exacttarget.com';
const SETTINGS = `${MEMBERS}/Content/Administration/SecuritySettings.aspx`;
const ALLOWLIST = '/Content/Administration/NetworkAccessListing.aspx?a=na';
const READ = 'sfmc-ux-tools:security:read';
const VALUES = 'sfmc-ux-tools:security:values';
const COMPARE = 'sfmc-ux-tools:security:compare';
const READY = 'sfmc-ux-tools:security:ready';
const BUTTON = '[data-sfmc-ux-tools-security-compare]';
const EXPECTED = {
    sections: [
        {
            id: 'SubHeaderSection',
            title: 'Session Settings',
            rows: [{ key: 'lblSessionTimeout', label: 'Session Timeout', value: '45 minutes' }],
        },
        {
            id: 'LoginSection',
            title: 'Login',
            rows: [
                { key: 'lblLoginAttempts', label: 'Example Login Attempts', value: '7' },
                {
                    key: 'lblMemberIpWhitelist',
                    label: 'Example Allowlist',
                    value: 'Made-up on',
                },
            ],
        },
        {
            id: 'PasswordSection',
            title: 'Password',
            rows: [
                { key: 'lblPasswordLength', label: 'Example Minimum Length', value: '11' },
                {
                    key: 'lblPasswordAlphaDropdown',
                    label: 'Password Complexity',
                    value: '2 letters, 1 digit, 0 special',
                },
            ],
        },
        {
            id: 'ConnectionSecuritySettingsSection',
            title: 'Connection Security',
            rows: [
                {
                    key: 'UIConnectionTypeState',
                    label: 'Example UI Connection',
                    value: 'Made-up A',
                },
                {
                    key: 'RESTConnectionTypeState',
                    label: 'Example REST Connection',
                    value: 'Made-up B',
                },
            ],
        },
    ],
};

const windows = [];
afterEach(() => {
    for (const window of windows.splice(0)) {
        window.close();
    }
});

/**
 * Gives the window what the extension gives a content script, and runs the script in it.
 *
 * @param {object} window the window
 */
function run(window) {
    window.chrome = { runtime: { getURL: (path) => `chrome-extension://id/${path}` } };
    window.eval(script);
}

/**
 * Loads a page of the members host inside a Marketing Cloud page, and runs the script in it.
 *
 * @param {string} url address of the framed page
 * @param {string} [html] its markup
 * @returns {Promise.<{top: object, frame: object, sent: object[]}>} both windows, and what the
 * framed page posted to the Marketing Cloud page, with the origin it was posted to
 */
async function framed(url, html = '<!doctype html><body></body>') {
    const dom = new JSDOM(`<!doctype html><body><iframe src="${url}"></iframe></body>`, {
        url: `${MC}/cloud/`,
        runScripts: 'outside-only',
        resources: {
            interceptors: [
                requestInterceptor(
                    () => new Response(html, { headers: { 'Content-Type': 'text/html' } }),
                ),
            ],
        },
    });
    const top = dom.window;
    windows.push(top);
    const element = top.document.querySelector('iframe');
    await new Promise((resolve) => element.addEventListener('load', resolve));
    const sent = [];
    // copied into this realm, so that they compare by value
    top.postMessage = (message, origin) => {
        sent.push({ message: structuredClone(message), origin });
    };
    const frame = element.contentWindow;
    run(frame);
    return { top, frame, sent };
}

/**
 * Sends a message to a window as if it came from another one.
 *
 * @param {object} window the receiving window
 * @param {object} data the message
 * @param {object} source the window it comes from
 * @param {string} origin the origin it comes from
 */
function deliver(window, data, source, origin) {
    window.dispatchEvent(new window.MessageEvent('message', { data, source, origin }));
}

/**
 * Waits until the queued work of the page is done.
 */
async function settle() {
    for (let index = 0; index < 10; index++) {
        await tick();
    }
}

/**
 * Reads a Login IP Allowlist page with the script.
 *
 * @param {string} html the page
 * @returns {object|undefined} what parseAllowlist gives, copied into this realm
 */
function allowlistOf(html) {
    const { window } = new JSDOM(html, {
        url: `${MEMBERS}${ALLOWLIST}`,
        runScripts: 'outside-only',
    });
    windows.push(window);
    run(window);
    const parsed = window.sfmcUxToolsSecuritySettings.parseAllowlist(window.document);
    return parsed && structuredClone(parsed);
}

test('parse reads the shown rows, one per setting, by section', () => {
    const { window } = new JSDOM(FIXTURE, { url: SETTINGS, runScripts: 'outside-only' });
    windows.push(window);
    run(window);
    const parsed = window.sfmcUxToolsSecuritySettings.parse(window.document);
    assert.deepEqual(structuredClone(parsed), EXPECTED);
});

test('parse of a page without settings gives no sections', () => {
    const { window } = new JSDOM('<!doctype html><body><p>Login</p></body>', {
        url: SETTINGS,
        runScripts: 'outside-only',
    });
    windows.push(window);
    run(window);
    const parsed = window.sfmcUxToolsSecuritySettings.parse(window.document);
    assert.deepEqual(structuredClone(parsed), { sections: [] });
});

test('the Init frame tells the Marketing Cloud page that it is ready, at once', async () => {
    const { sent } = await framed(`${MEMBERS}/Init.aspx`);
    assert.deepEqual(sent, [{ message: { type: READY }, origin: MC }]);
});

test('no ready message outside the Init frame or when the page is not framed', async () => {
    const { sent } = await framed(`${SETTINGS}?hostApp=mcsetup`, FIXTURE);
    assert.deepEqual(sent, []);
    const { window } = new JSDOM('<!doctype html><body></body>', {
        url: `${MEMBERS}/Init.aspx`,
        runScripts: 'outside-only',
    });
    windows.push(window);
    const posted = [];
    window.postMessage = (message) => {
        posted.push(message);
    };
    run(window);
    assert.deepEqual(posted, []);
});

test('the Init frame answers a read of the Marketing Cloud page with the settings', async () => {
    const { top, frame, sent } = await framed(`${MEMBERS}/Init.aspx`);
    // the ready message
    sent.shift();
    const fetched = [];
    frame.fetch = async (url, options) => {
        fetched.push({ url, options: structuredClone(options) });
        const page = url === ALLOWLIST ? allowlistPage(ONE_ROW, 1) : FIXTURE;
        return { status: 200, text: async () => page };
    };
    deliver(frame, { type: READ, id: 'one' }, top, MC);
    await settle();
    const options = { credentials: 'same-origin', cache: 'no-store' };
    assert.deepEqual(fetched, [
        { url: '/Content/Administration/SecuritySettings.aspx', options },
        { url: ALLOWLIST, options },
    ]);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].origin, MC);
    assert.deepEqual(sent[0].message, {
        type: VALUES,
        id: 'one',
        data: { ...EXPECTED, allowlist: { entries: [ONE_ENTRY], total: 1 } },
    });
});

test('the Init frame keeps the settings when the Login IP Allowlist cannot be read', async () => {
    const { top, frame, sent } = await framed(`${MEMBERS}/Init.aspx`);
    sent.shift();
    const answers = [
        { status: 403, text: async () => '' },
        undefined,
        { status: 200, text: async () => '<!doctype html><body>No grid</body>' },
        { status: 200, text: async () => allowlistPage("[[0, 1, 'broken", 1) },
    ];
    frame.fetch = async (url) => {
        if (url !== ALLOWLIST) {
            return { status: 200, text: async () => FIXTURE };
        }
        const answer = answers.shift();
        if (!answer) {
            throw new TypeError('Failed to fetch');
        }
        return answer;
    };
    for (const id of ['status', 'network', 'no grid', 'broken']) {
        deliver(frame, { type: READ, id }, top, MC);
        await settle();
    }
    assert.deepEqual(
        sent.map(({ message }) => [message.id, message.error, message.data?.allowlistError]),
        [
            [
                'status',
                undefined,
                'The Login IP Allowlist could not be read: Marketing Cloud answered with status 403.',
            ],
            [
                'network',
                undefined,
                'The Login IP Allowlist could not be read, because the request failed.',
            ],
            [
                'no grid',
                undefined,
                'The Login IP Allowlist could not be read in this business unit.',
            ],
            [
                'broken',
                undefined,
                'The Login IP Allowlist could not be read in this business unit.',
            ],
        ],
    );
    for (const { message } of sent) {
        assert.deepEqual(message.data.sections, EXPECTED.sections);
        assert.equal(message.data.allowlist, undefined);
    }
});

test('parseLiteral reads nested arrays, quoted strings with escapes, numbers, words and empty slots', () => {
    const { window } = new JSDOM('<!doctype html><body></body>', {
        url: SETTINGS,
        runScripts: 'outside-only',
    });
    windows.push(window);
    run(window);
    const { parseLiteral } = window.sfmcUxToolsSecuritySettings;
    const value = (source, from) => structuredClone(parseLiteral(source, from).value);
    assert.deepEqual(value(String.raw`'it\'s' `), "it's");
    assert.deepEqual(value(String.raw`"say \"hi\""`), 'say "hi"');
    assert.deepEqual(value(String.raw`'a\\b\tc\nd\x41\u00e9'`), 'a\\b\tc\ndAé');
    assert.deepEqual(value(`"it's [not] an array, really"`), "it's [not] an array, really");
    assert.deepEqual(value('[1, -2.5, 3e2, 0x10]'), [1, -2.5, 300, 16]);
    assert.deepEqual(value('[true, false, null]'), [true, false, null]);
    assert.deepEqual(value(`[ [ 'a', [ "b", [] ] ], [ ] ]`), [['a', ['b', []]], []]);
    assert.deepEqual(value('[1,,3]'), [1, undefined, 3]);
    assert.deepEqual(value('[,]'), [undefined]);
    assert.deepEqual(value('[1, 2, ]'), [1, 2]);
    assert.deepEqual(value('x = [5];', 4), [5]);
    assert.equal(parseLiteral('x = [5]; y', 4).end, 7);
    for (const broken of [
        "'open",
        '[1 2]',
        '[1, 2',
        'alert(1)',
        '[window]',
        '',
        String.raw`'\x4'`,
    ]) {
        assert.throws(() => parseLiteral(broken), { name: 'SyntaxError' }, broken);
    }
});

test('parseAllowlist reads the entries by their columns, and the count the page gives', () => {
    assert.deepEqual(allowlistOf(allowlistPage('[]', 0)), { entries: [], total: 0 });
    assert.deepEqual(allowlistOf(allowlistPage(ONE_ROW, 1)), { entries: [ONE_ENTRY], total: 1 });
    // three rows: one plain, one wrapped one level deeper, one without a description; more are
    // counted than the page holds
    const rows = String.raw`[
        [0, 103, '203.0.113.1', '203.0.113.9', 'Made-up \'lab\' &amp; test', "Example source"],
        [[false, 102, '198.51.100.0', '198.51.100.255', 'Made-up partner', 'Example other'], 1],
        [0, 104, '192.0.2.1', '192.0.2.1', , 'Example source'],
    ]`;
    assert.deepEqual(allowlistOf(allowlistPage(rows, 30)), {
        entries: [
            {
                start: '203.0.113.1',
                end: '203.0.113.9',
                description: "Made-up 'lab' & test",
                source: 'Example source',
            },
            {
                start: '198.51.100.0',
                end: '198.51.100.255',
                description: 'Made-up partner',
                source: 'Example other',
            },
            { start: '192.0.2.1', end: '192.0.2.1', description: '', source: 'Example source' },
        ],
        total: 30,
    });
});

test('parseAllowlist finds the columns by their data field, not by position', () => {
    const page = allowlistPage(
        "[['Example source', 'Made-up office', '192.0.2.20', '192.0.2.10']]",
        1,
    ).replace(
        /\[\s*'Columns'[\s\S]*?\]\s*,\s*\]\s*,/u,
        `['Columns', [['AffectedSource', 'Login Source'], ['Description', 'Description'], ['MaxIp', 'End IP Address'], ['MinIp', 'Start IP Address']]],`,
    );
    const { window } = new JSDOM(page, {
        url: `${MEMBERS}${ALLOWLIST}`,
        runScripts: 'outside-only',
    });
    windows.push(window);
    run(window);
    assert.deepEqual(
        structuredClone(window.sfmcUxToolsSecuritySettings.parseAllowlist(window.document)),
        { entries: [ONE_ENTRY], total: 1 },
    );
});

test('parseAllowlist gives nothing for a page without the grid or without its columns', () => {
    assert.equal(allowlistOf('<!doctype html><body><p>Login</p></body>'), undefined);
    assert.equal(allowlistOf(allowlistPage(ONE_ROW, 1).replaceAll('MinIp', 'Other')), undefined);
    assert.equal(allowlistOf(allowlistPage('[[0, 1, alert(1)]]', 1)), undefined);
});

test('the Init frame ignores reads from another origin, another window or of another shape', async () => {
    const { top, frame, sent } = await framed(`${MEMBERS}/Init.aspx`);
    sent.shift();
    let fetched = 0;
    frame.fetch = async () => {
        fetched++;
        return { status: 200, text: async () => FIXTURE };
    };
    deliver(frame, { type: READ, id: 'one' }, top, 'https://mc.s50.exacttarget.com');
    deliver(frame, { type: READ, id: 'one' }, top, MEMBERS);
    deliver(frame, { type: READ, id: 'one' }, frame, MC);
    deliver(frame, { type: READ, id: 'one' }, undefined, MC);
    deliver(frame, { type: 'other', id: 'one' }, top, MC);
    deliver(frame, { type: READ }, top, MC);
    await settle();
    assert.equal(fetched, 0);
    assert.deepEqual(sent, []);
});

test('the Init frame answers with a reason when the settings cannot be read', async () => {
    const { top, frame, sent } = await framed(`${MEMBERS}/Init.aspx`);
    sent.shift();
    const answers = [
        { status: 200, text: async () => '<!doctype html><body>No access</body>' },
        { status: 500, text: async () => '' },
        {
            status: 200,
            text: async () => {
                throw new TypeError('Made-up broken body');
            },
        },
        { status: 200, text: async () => FIXTURE },
    ];
    frame.fetch = async () => {
        const answer = answers.shift();
        if (!answer) {
            throw new TypeError('Failed to fetch');
        }
        return answer;
    };
    const { DOMParser } = frame;
    for (const id of ['empty', 'status', 'body', 'parse', 'network']) {
        // the page that came cannot be parsed
        frame.DOMParser =
            id === 'parse'
                ? class {
                      /**
                       * Fails as a parser that cannot read the page would.
                       */
                      parseFromString() {
                          throw new TypeError('Made-up parse failure');
                      }
                  }
                : DOMParser;
        deliver(frame, { type: READ, id }, top, MC);
        await settle();
    }
    assert.deepEqual(
        sent.map(({ message, origin }) => ({ ...message, origin })),
        [
            {
                type: VALUES,
                id: 'empty',
                error: 'Security Settings could not be read in this business unit.',
                origin: MC,
            },
            {
                type: VALUES,
                id: 'status',
                error: 'Security Settings could not be read: Marketing Cloud answered with status 500.',
                origin: MC,
            },
            {
                type: VALUES,
                id: 'body',
                error: 'Security Settings could not be read, because the request failed.',
                origin: MC,
            },
            {
                type: VALUES,
                id: 'parse',
                error: 'Security Settings could not be read, because the request failed.',
                origin: MC,
            },
            {
                type: VALUES,
                id: 'network',
                error: 'Security Settings could not be read, because the request failed.',
                origin: MC,
            },
        ],
    );
});

test('the page inside Setup gets one Compare button after Edit, which asks for the comparison', async () => {
    const { frame, sent } = await framed(`${SETTINGS}?hostApp=mcsetup`, FIXTURE);
    // a second run of the script, as when Chrome injects it again
    frame.eval(script);
    const buttons = frame.document.querySelectorAll(BUTTON);
    assert.equal(buttons.length, 1);
    const [button] = buttons;
    assert.equal(button.previousElementSibling.id, 'toolbar1_0');
    assert.equal(button.className, 'ToolbarItem');
    assert.equal(
        button.querySelector(':scope td.ca_tb_txt nobr').textContent,
        'Compare business units',
    );
    assert.equal(
        button.querySelector(':scope td.ca_tb_img img').src,
        'chrome-extension://id/icons/icon.svg',
    );
    assert.match(button.title, /^SFMC UX Tools: /);
    button.click();
    assert.deepEqual(sent, [{ message: { type: COMPARE }, origin: MC }]);
});

test('no Compare button outside Setup or when the page is not framed', async () => {
    const { frame } = await framed(SETTINGS, FIXTURE);
    assert.equal(frame.document.querySelector(BUTTON), null);

    const { window } = new JSDOM(FIXTURE, {
        url: `${SETTINGS}?hostApp=mcsetup`,
        runScripts: 'outside-only',
    });
    windows.push(window);
    run(window);
    assert.equal(window.document.querySelector(BUTTON), null);
});
