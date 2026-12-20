import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import { JSDOM, requestInterceptor } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const script = read('../src/security-settings.js');
// the texts, as the build ships them: the first script of the manifest entry
const textScript = read('../dist/extension/text.js');
const german = JSON.parse(read('../dist/extension/lang/de.json'));
// a made-up Security Settings page: no value in it is a real one
const FIXTURE = read('./fixtures/security-settings.html');
// a made-up Login IP Allowlist page, with its rows and their count put in
const ALLOWLIST_FIXTURE = read('./fixtures/login-ip-allowlist.html');
// a made-up Account Settings page
const ACCOUNT_FIXTURE = read('./fixtures/account-settings.html');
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
// the Setup app, which frames the compared pages (one frame below the Marketing Cloud page)
const SETUP = 'https://mc-setup.s7.marketingcloudapps.com';
const ALLOWLIST = '/Content/Administration/NetworkAccessListing.aspx?a=na';
const ACCOUNT = '/Content/Administration/AccountMaintain.aspx';
const READ = 'sfmc-ux-tools:security:read';
const VALUES = 'sfmc-ux-tools:security:values';
const COMPARE = 'sfmc-ux-tools:security:compare';
const READY = 'sfmc-ux-tools:security:ready';
const LOADED = 'sfmc-ux-tools:security:loaded';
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

const ACCOUNT_SECTIONS = [
    {
        id: 'account-MCSettingsSection',
        title: 'Marketing Cloud Settings',
        rows: [{ key: 'lblHideAllAppsOption', label: 'Hide All Apps Option', value: 'off' }],
    },
    {
        id: 'account-SubHeaderSection',
        title: 'General Settings',
        rows: [
            { key: 'EmailDisplayName', label: 'Email Display Name', value: 'Example Sender' },
            {
                key: 'lblEmailReplyAddress',
                label: 'Email Reply Address',
                value: 'reply@example.com (Not Verified)',
            },
            {
                key: 'PortfolioBaseURL',
                label: 'Portfolio Base URL',
                value: 'https://image.example.com/lib/made-up/m/1/',
            },
            { key: 'lblTimeZone', label: 'Time Zone', value: '(GMT+01:00) Example Time' },
            { key: 'lblCulture', label: 'Date Format', value: 'English (Example)' },
        ],
    },
    {
        id: 'account-CompanyInformationSection',
        title: 'Company Information',
        rows: [
            { key: 'lblCompanyName', label: 'Company Name', value: 'Example Company' },
            { key: 'lblCity', label: 'City', value: 'Example City' },
            { key: 'lblCountry', label: 'Country', value: 'XX' },
        ],
    },
    {
        id: 'account-AuthenicatedDomainSection',
        title: 'Authenticated Domains',
        rows: [
            {
                key: 'lblSAPDomain',
                label: 'Sender Authentication Domain',
                value: 'news.example.com',
            },
            {
                key: 'txtPrivateDomains',
                label: 'Additional Private Domains',
                value: 'example.org\nexample.net',
            },
        ],
    },
    {
        id: 'account-HeaderFooterSection',
        title: 'Headers and Footers',
        rows: [
            {
                key: 'HtmlHeader',
                label: 'HTML Header',
                value: 'Custom, 37 characters, fingerprint b26250d4',
            },
            { key: 'HtmlFooter', label: 'HTML Footer', value: 'None' },
            { key: 'TextHeader', label: 'Text Header', value: 'None' },
            { key: 'TextFooter', label: 'Text Footer', value: 'Made-up footer\nline two' },
        ],
    },
];

/**
 * What the three pages answer, by address.
 *
 * @param {string} url the address
 * @returns {string} the page
 */
const pageOf = (url) =>
    url === ALLOWLIST ? allowlistPage(ONE_ROW, 1) : url === ACCOUNT ? ACCOUNT_FIXTURE : FIXTURE;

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
 * @param {string} [parent] origin of the page that frames it, which JSDOM does not give
 * @param {string} [language] the language of the Marketing Cloud user, as its page stored it; none for a page that stored nothing
 */
function run(window, parent, language) {
    if (parent) {
        Object.defineProperty(window.location, 'ancestorOrigins', { value: [parent, MC] });
    }
    window.chrome = { runtime: { getURL: (path) => `chrome-extension://id/${path}` } };
    if (language) {
        window.chrome.storage = {
            local: { get: async () => ({ sfmcUxToolsLanguage: { s7: language } }) },
        };
        window.fetch = async (url) => {
            assert.equal(url, 'chrome-extension://id/lang/de.json');
            return { json: async () => german };
        };
    }
    window.eval(textScript);
    window.eval(script);
}

/**
 * Loads a page of the members host inside a Marketing Cloud page, and runs the script in it.
 *
 * @param {string} url address of the framed page
 * @param {string} [html] its markup
 * @param {string} [parent] origin of the page that frames it, when that is not the Marketing
 * Cloud page itself
 * @param {string} [language] the language of the Marketing Cloud user, as its page stored it
 * @returns {Promise.<{top: object, frame: object, sent: object[]}>} both windows, and what the
 * framed page posted to the Marketing Cloud page, with the origin it was posted to
 */
async function framed(url, html = '<!doctype html><body></body>', parent, language) {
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
    run(frame, parent, language);
    // the button is added once the language of the user is known
    await settle();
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
    const { sent } = await framed(`${SETTINGS}?hostApp=mcsetup`, FIXTURE, SETUP);
    // inside Setup the page only says that it loaded, as it does after a save, and sends nothing
    // of what it shows
    assert.deepEqual(sent, [{ message: { type: LOADED }, origin: MC }]);
    // outside Setup it says nothing
    const outside = await framed(`${SETTINGS}?hostApp=mcsetup`, FIXTURE);
    assert.deepEqual(outside.sent, []);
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
        return { status: 200, text: async () => pageOf(url) };
    };
    deliver(frame, { type: READ, id: 'one' }, top, MC);
    await settle();
    const options = { credentials: 'same-origin', cache: 'no-store' };
    assert.deepEqual(fetched, [
        { url: '/Content/Administration/SecuritySettings.aspx', options },
        { url: ALLOWLIST, options },
        { url: ACCOUNT, options },
    ]);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].origin, MC);
    assert.deepEqual(sent[0].message, {
        type: VALUES,
        id: 'one',
        data: {
            sections: [...EXPECTED.sections, ...ACCOUNT_SECTIONS],
            allowlist: { entries: [ONE_ENTRY], total: 1 },
        },
    });
});

test('the Init frame reads the Login IP Allowlist also where the setting names the enterprise list', async () => {
    const { top, frame, sent } = await framed(`${MEMBERS}/Init.aspx`);
    sent.shift();
    const fetched = [];
    const SETTINGS_PAGE = '/Content/Administration/SecuritySettings.aspx';
    // the source row shows, and names the enterprise
    const page = FIXTURE.replace(
        '<tr id="MemberIpWhitelistSourceRow" style="display: none">',
        '<tr id="MemberIpWhitelistSourceRow">',
    ).replace('hidden value', 'Defined at Enterprise level');
    frame.fetch = async (url) => {
        fetched.push(url);
        return { status: 200, text: async () => (url === SETTINGS_PAGE ? page : pageOf(url)) };
    };
    deliver(frame, { type: READ, id: 'one' }, top, MC);
    await settle();
    assert.deepEqual(fetched, [SETTINGS_PAGE, ALLOWLIST, ACCOUNT]);
    // the top parent has this value too, and its own list is the enterprise list
    assert.deepEqual(sent[0].message.data.allowlist, { entries: [ONE_ENTRY], total: 1 });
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
            return { status: 200, text: async () => pageOf(url) };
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
        assert.deepEqual(message.data.sections, [...EXPECTED.sections, ...ACCOUNT_SECTIONS]);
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
    const { frame, sent } = await framed(`${SETTINGS}?hostApp=mcsetup`, FIXTURE, SETUP);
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
    // each run of the script said that the page loaded
    assert.deepEqual(sent, [
        { message: { type: LOADED }, origin: MC },
        { message: { type: LOADED }, origin: MC },
        { message: { type: COMPARE }, origin: MC },
    ]);
});

test('no Compare button outside Setup or when the page is not framed', async () => {
    // the query string alone does not count: Setup frames the page, not the Marketing Cloud page
    const { frame } = await framed(`${SETTINGS}?hostApp=mcsetup`, FIXTURE);
    assert.equal(frame.document.querySelector(BUTTON), null);
    // nor does a Setup app of another stack
    const other = await framed(SETTINGS, FIXTURE, 'https://mc-setup.s50.marketingcloudapps.com');
    assert.equal(other.frame.document.querySelector(BUTTON), null);

    const { window } = new JSDOM(FIXTURE, {
        url: `${SETTINGS}?hostApp=mcsetup`,
        runScripts: 'outside-only',
    });
    windows.push(window);
    run(window);
    assert.equal(window.document.querySelector(BUTTON), null);
});

/**
 * Reads an Account Settings page with the script.
 *
 * @param {string} html the page
 * @returns {object} what parseAccount gives, copied into this realm
 */
function accountOf(html) {
    const { window } = new JSDOM(html, { url: `${MEMBERS}${ACCOUNT}`, runScripts: 'outside-only' });
    windows.push(window);
    run(window);
    return structuredClone(window.sfmcUxToolsSecuritySettings.parseAccount(window.document));
}

/**
 * The Account Settings page with other headers and footers in its script.
 *
 * @param {string} assignments the assignments to HeaderFooterInfo
 * @returns {string} the page
 */
const withHeadersFooters = (assignments) =>
    ACCOUNT_FIXTURE.replace(
        /HeaderFooterInfo = \{\};[^\n]*/,
        () => `HeaderFooterInfo = {}; ${assignments}`,
    );

test('parseAccount reads the compared Account Settings, by section, and leaves out the rest', () => {
    const { sections } = accountOf(ACCOUNT_FIXTURE);
    assert.deepEqual(sections, ACCOUNT_SECTIONS);
    const keys = sections.flatMap((section) => section.rows.map((row) => row.key));
    for (const left of ['AccountName', 'SoapEndpoint', 'lblReceiveProductAlerts']) {
        assert.equal(keys.includes(left), false, left);
    }
});

test('parseAccount shows a header or footer by its type, its text, or its length and fingerprint', () => {
    const long = 'x'.repeat(250);
    const rowsOf = (assignments) =>
        Object.fromEntries(
            accountOf(withHeadersFooters(assignments))
                .sections.find((section) => section.id === 'account-HeaderFooterSection')
                .rows.map((row) => [row.key, row.value]),
        );
    const rows = rowsOf(
        `HeaderFooterInfo.HtmlHeaderType = 'Default'; HeaderFooterInfo.HtmlHeader = '<p>a</p>'; HeaderFooterInfo.HtmlFooterType = ''; HeaderFooterInfo.TextHeaderType = 'Custom'; HeaderFooterInfo.TextHeader = ''; HeaderFooterInfo.TextFooterType = 'Custom'; HeaderFooterInfo.TextFooter = '${long}';`,
    );
    assert.equal(rows.HtmlHeader, 'Default');
    assert.equal(rows.HtmlFooter, 'None');
    assert.equal(rows.TextHeader, 'Custom, empty');
    assert.match(rows.TextFooter, /^Custom, 250 characters, fingerprint [\da-f]{8}$/);
    // another text of the same length has another fingerprint
    const other = rowsOf(
        `HeaderFooterInfo.TextFooterType = 'Custom'; HeaderFooterInfo.TextFooter = '${'y'.repeat(250)}';`,
    );
    assert.deepEqual(Object.keys(other), ['TextFooter']);
    assert.notEqual(other.TextFooter, rows.TextFooter);
    // a page without the script has no such rows
    assert.equal(
        accountOf(withHeadersFooters('')).sections.some(
            (section) => section.id === 'account-HeaderFooterSection',
        ),
        false,
    );
});

test('the Init frame keeps the settings when the Account Settings cannot be read', async () => {
    const { top, frame, sent } = await framed(`${MEMBERS}/Init.aspx`);
    sent.shift();
    const answers = [
        { status: 500, text: async () => '' },
        undefined,
        { status: 200, text: async () => '<!doctype html><body>Nothing</body>' },
    ];
    frame.fetch = async (url) => {
        if (url !== ACCOUNT) {
            return { status: 200, text: async () => pageOf(url) };
        }
        const answer = answers.shift();
        if (!answer) {
            throw new TypeError('Failed to fetch');
        }
        return answer;
    };
    for (const id of ['status', 'network', 'empty']) {
        deliver(frame, { type: READ, id }, top, MC);
        await settle();
    }
    assert.deepEqual(
        sent.map(({ message }) => [message.id, message.error, message.data?.accountError]),
        [
            [
                'status',
                undefined,
                'Account Settings could not be read: Marketing Cloud answered with status 500.',
            ],
            [
                'network',
                undefined,
                'Account Settings could not be read, because the request failed.',
            ],
            ['empty', undefined, 'Account Settings could not be read in this business unit.'],
        ],
    );
    for (const { message } of sent) {
        assert.deepEqual(message.data.sections, EXPECTED.sections);
        assert.deepEqual(message.data.allowlist, { entries: [ONE_ENTRY], total: 1 });
    }
});

test('the Account Settings page inside Setup gets the Compare button after Edit', async () => {
    const { frame, sent } = await framed(`${MEMBERS}${ACCOUNT}?hub=1`, ACCOUNT_FIXTURE, SETUP);
    const buttons = frame.document.querySelectorAll(BUTTON);
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].previousElementSibling.id, 'toolbar1_0');
    buttons[0].click();
    assert.deepEqual(sent, [
        { message: { type: LOADED }, origin: MC },
        { message: { type: COMPARE }, origin: MC },
    ]);
});

/**
 * One item of a page's toolbar.
 *
 * @param {string} id its id
 * @param {string} text its text
 * @param {string} [hidden] markup that hides it
 * @returns {string} its markup
 */
const toolbarItem = (id, text, hidden = '') =>
    `<td id="${id}" class="ToolbarItem"${hidden}><table><tbody><tr><td class="ca_tb_img"><img alt=""></td><td class="ca_tb_txt"><nobr>${text}</nobr></td></tr></tbody></table></td>`;

test('the Login IP Allowlist page inside Setup gets the Compare button after its last shown item, before More', async () => {
    const page = `<!doctype html><body><div id="toolbar1"><table><tbody><tr>${[
        toolbarItem('toolbar1_0', 'Create'),
        toolbarItem('toolbar1_1', 'Edit', ' style="display:none"'),
        toolbarItem('toolbar1_4', 'Download'),
        toolbarItem('toolbar1_5', 'Upload...'),
        toolbarItem('toolbar1_7', 'View Access Log', ' style="display:none"'),
        toolbarItem('toolbar1_8', 'More'),
    ].join('')}</tr></tbody></table></div></body>`;
    const { frame, sent } = await framed(
        `${MEMBERS}/Content/Administration/NetworkAccessListing.aspx?a=na`,
        page,
        SETUP,
    );
    const buttons = frame.document.querySelectorAll(BUTTON);
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].previousElementSibling.id, 'toolbar1_5');
    buttons[0].click();
    assert.deepEqual(sent, [
        { message: { type: LOADED }, origin: MC },
        { message: { type: COMPARE }, origin: MC },
    ]);

    // the same page outside Setup gets none
    const outside = await framed(
        `${MEMBERS}/Content/Administration/NetworkAccessListing.aspx?a=na`,
        page,
    );
    assert.equal(outside.frame.document.querySelector(BUTTON), null);
});

test('in German, the Compare button and what the settings say are in German', async () => {
    const { frame } = await framed(`${SETTINGS}?hostApp=mcsetup`, FIXTURE, SETUP, 'de-DE');
    const button = frame.document.querySelector(BUTTON);
    assert.equal(
        button.querySelector(':scope td.ca_tb_txt nobr').textContent,
        'Business Units vergleichen',
    );
    // the name of the extension is not translated
    assert.equal(
        button.title,
        'SFMC UX Tools: vergleicht die Geschäftsregeln und Einstellungen aller Business Units, die Sie öffnen können',
    );
    // a header or footer is named and described in German
    const { sections } = frame.sfmcUxToolsSecuritySettings.parseAccount(
        new frame.DOMParser().parseFromString(ACCOUNT_FIXTURE, 'text/html'),
    );
    const rows = sections.find((section) => section.id === 'account-HeaderFooterSection').rows;
    assert.deepEqual(structuredClone(rows.slice(0, 2)), [
        {
            key: 'HtmlHeader',
            label: 'HTML-Kopfzeile',
            value: 'Benutzerdefiniert, 37 Zeichen, Fingerabdruck b26250d4',
        },
        // the type as Marketing Cloud's page names it stays as it is
        { key: 'HtmlFooter', label: 'HTML-Fußzeile', value: 'None' },
    ]);
});
