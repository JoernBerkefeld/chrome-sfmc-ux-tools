import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import { JSDOM, requestInterceptor } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const script = read('../src/security-settings.js');
// a made-up Security Settings page: no value in it is a real one
const FIXTURE = read('./fixtures/security-settings.html');
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const MC = 'https://mc.s7.exacttarget.com';
const MEMBERS = 'https://members.s7.exacttarget.com';
const SETTINGS = `${MEMBERS}/Content/Administration/SecuritySettings.aspx`;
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
        return { status: 200, text: async () => FIXTURE };
    };
    deliver(frame, { type: READ, id: 'one' }, top, MC);
    await settle();
    assert.deepEqual(fetched, [
        {
            url: '/Content/Administration/SecuritySettings.aspx',
            options: { credentials: 'same-origin', cache: 'no-store' },
        },
    ]);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].origin, MC);
    assert.deepEqual(sent[0].message, {
        type: VALUES,
        id: 'one',
        data: EXPECTED,
    });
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
