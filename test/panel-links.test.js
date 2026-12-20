import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
const manifest = JSON.parse(read('manifest.json'));
const shellScript = read('deep-link-shell.js');
// the scripts of the panels, in the order of the manifest
const panelScripts = manifest.content_scripts
    .find(({ js }) => js.includes('audit-trail.js'))
    // the texts as the build ships them: their source is bundled with its reader
    .js.map((file) => read(file === 'text.js' ? '../dist/extension/text.js' : file));
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const settle = async () => {
    for (let turn = 0; turn < 15; turn++) {
        await tick();
    }
};
const ORIGIN = 'https://mc.s7.exacttarget.com';
const SWITCH = `${ORIGIN}/cloud/context-switch.html`;
const FIELD = 'ux-tools-panel=';
const CARRIED = 'sfmcUxToolsDeepLink';
const CARRIED_PANEL = 'sfmcUxToolsPanelLink';
const ACCOUNTS = '/cloud/fuelapi/platform-internal/v1/accounts';
// the business unit the user is in, and another one of the same account
const MID = '500';
const OTHER = '600';
const UNITS = [
    { accountId: 100, name: 'Northwind', accountType: 'ENTERPRISE_2', hasAccess: true },
    { accountId: 500, name: 'Northwind Germany', parentId: 100, hasAccess: true },
    { accountId: 600, name: 'Northwind France', parentId: 100, hasAccess: true },
];
const AUTOMATION = '#app/Automation%20Studio/';
const asset = (mid) => `#app/Content%20Builder/ux-tools/${mid}/asset/123`;
const route = (mid) =>
    `#app/Contact%20Builder/contactsmeta/admin.html?ux-tools=${mid}%23/made/up/route`;
const PANELS = {
    'transactional-messages': 'transactional',
    'business-rules': 'rules',
    'automation-calendar': 'calendar',
    'audit-trail': 'audit',
};

// every page a test loaded; closed after it, which stops its clocks
const pages = [];
afterEach(() => {
    for (const window of pages.splice(0)) {
        window.close();
    }
});

/**
 * Builds an answer of Marketing Cloud.
 *
 * @param {object} body what it holds
 * @param {number} [status] its status
 * @returns {object} the answer
 */
const reply = (body, status = 200) => ({
    ok: status === 200,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
});

/**
 * Loads the Marketing Cloud page with the script of the links and those of the panels.
 *
 * @param {string} address the query and the route it is loaded with
 * @param {object} [has] what the tab and the account hold
 * @param {string} [has.current] the business unit the user is in
 * @param {string} [has.loaded] the query of the browser's record of the navigation
 * @param {object} [has.storage] the session storage of the tab
 * @param {string} [has.remembered] the business unit that was read last
 * @param {boolean} [has.isDown] true when the business unit cannot be read
 * @returns {object} the page and helpers
 */
function page(address, { current = MID, loaded, storage = {}, remembered, isDown = false } = {}) {
    const { window } = new JSDOM('<!doctype html><html lang="en-US"><body></body>', {
        runScripts: 'outside-only',
        url: `${ORIGIN}/cloud/${address}`,
    });
    pages.push(window);
    for (const [key, value] of Object.entries(storage)) {
        window.sessionStorage.setItem(key, value);
    }
    if (remembered) {
        window.localStorage.setItem('sfmcUxToolsBusinessUnit', remembered);
    }
    window.performance.getEntriesByType = (type) =>
        type === 'navigation'
            ? [{ name: `${ORIGIN}/cloud/${loaded ?? window.location.search}` }]
            : [];
    const changes = [];
    window.navigation = {
        addEventListener: (type, act) => {
            if (type === 'currententrychange') {
                changes.push(act);
            }
        },
    };
    window.eval(`
        HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
        HTMLDialogElement.prototype.close = function () {
            this.removeAttribute('open');
            this.dispatchEvent(new Event('close'));
        };
    `);
    window.chrome = {
        runtime: {
            id: 'extension-id',
            getURL: (path) => `chrome-extension://id/${path}`,
            sendMessage: async () => ({ pages: [] }),
            onMessage: {
                /**
                 *
                 */
                addListener() {},
            },
        },
        storage: {
            local: { get: async () => ({}), set: async () => {} },
            sync: { get: async () => ({}), set: async () => {} },
            onChanged: {
                /**
                 *
                 */
                addListener() {},
            },
        },
    };
    const state = { current, isDown };
    const asked = [];
    window.fetch = async (url) => {
        const path = String(url);
        asked.push(path);
        if (path.startsWith(ACCOUNTS) && !state.isDown) {
            const rest = path.slice(ACCOUNTS.length);
            if (rest.startsWith('?')) {
                return reply({ count: UNITS.length, items: UNITS });
            }
            const mid = rest === '/@current' ? state.current : rest.slice(1);
            const unit = UNITS.find(({ accountId }) => String(accountId) === mid);
            return reply(unit ?? {}, unit ? 200 : 400);
        }
        if (path.includes('organization/user/@me')) {
            return reply({
                timeZone: { key: 'W. Europe Standard Time', name: 'Berlin' },
                locale: 'en-GB',
            });
        }
        if (path.endsWith('/v1/access/businessrules')) {
            return reply({});
        }
        return path.includes('automation') ? reply({ entry: [], totalResults: 0 }) : reply({}, 500);
    };
    const copied = [];
    Object.defineProperty(window.navigator, 'clipboard', {
        value: {
            writeText: async (text) => {
                if (state.isClipboardShut) {
                    throw new Error('no');
                }
                copied.push(text);
            },
        },
    });
    // the texts, the first script of the shell's manifest entry: the dialog names what it is about
    window.eval(read('../dist/extension/text.js'));
    window.eval(shellScript);
    const went = [];
    const links = window.sfmcUxToolsDeepLink;
    links.go = (to) => {
        went.push(to);
    };
    let reloads = 0;
    links.reload = () => {
        reloads++;
    };
    const { document } = window;
    const panel = (name) => document.querySelector(`dialog.sfmc-ux-tools-${PANELS[name]}-panel`);
    const dialogs = () => [...document.querySelectorAll('dialog.sfmc-ux-tools-deep-link-dialog')];
    return {
        window,
        document,
        state,
        links,
        went,
        copied,
        asked,
        panel,
        dialogs,
        reloads: () => reloads,
        /**
         * Runs the scripts of the panels, which Chrome does once the page was read.
         */
        async run() {
            for (const script of panelScripts) {
                window.eval(script);
            }
            await settle();
        },
        isOpen: (name) => panel(name)?.hasAttribute('open') ?? false,
        chosen: (name) =>
            panel(name).querySelector(':scope [role="tab"][aria-selected="true"]')?.dataset,
        address: () => window.location.search + window.location.hash,
        kept: (key) => window.sessionStorage.getItem(key),
        /**
         * Clicks a button of the dialog about a link.
         *
         * @param {string} text what it says
         */
        async click(text) {
            [...dialogs()[0].querySelectorAll('button')]
                .find((button) => button.textContent === text)
                .click();
            await settle();
        },
        /**
         * Writes the address as Marketing Cloud does, without the extension's field.
         *
         * @param {string} to the address
         */
        async rewrite(to) {
            window.history.replaceState(null, '', to);
            for (const change of changes) {
                change();
            }
            await settle();
        },
        copy: (name) => panel(name).querySelector('.sfmc-ux-tools-deep-link-copy'),
    };
}

test('an address names only a known panel and tab, with a business unit of digits', () => {
    const { parsePanel, withPanel } = page('').links;
    const parse = (value) => parsePanel(`?x=1&${FIELD}${value}&y=2`);
    assert.deepEqual(
        { ...parse('500.audit-trail.sign-ins') },
        { mid: '500', name: 'audit-trail', view: 'sign-ins' },
    );
    for (const value of [
        '',
        '500',
        '500.audit-trail',
        '500.audit-trail.all',
        '500.other.one',
        '500.constructor.name',
        'x.audit-trail.changes',
        '1234567890123456.audit-trail.changes',
        '500.audit-trail.changes.more',
        '500.audit-trail.%3Cimg%3E',
        '500.automation-calendar.all-month',
    ]) {
        assert.equal(parse(value), null, value);
    }
    assert.equal(parsePanel(''), null);
    // the rest of the query stays as it was written
    const panel = parse('500.audit-trail.sign-ins');
    assert.equal(withPanel('', panel), `?${FIELD}500.audit-trail.sign-ins`);
    assert.equal(
        withPanel(`?hash=a%2Bb&${FIELD}1.audit-trail.changes&y`, panel),
        `?hash=a%2Bb&y&${FIELD}500.audit-trail.sign-ins`,
    );
    assert.equal(withPanel(`?${FIELD}1.audit-trail.changes`, null), '');
});

test('a link opens each panel on each of its tabs, and closing it takes it out of the address', async () => {
    const views = {
        'transactional-messages': ['sms', 'push', 'ott', 'email'],
        'business-rules': ['one', 'all', 'security'],
        'automation-calendar': ['day', 'week', 'month', 'all-day', 'all-week'],
        'audit-trail': ['changes', 'sign-ins'],
    };
    for (const [name, all] of Object.entries(views)) {
        for (const view of all) {
            const tab = page(`?x=1&${FIELD}500.${name}.${view}${AUTOMATION}`);
            await tab.run();
            const what = `${name} ${view}`;
            assert.equal(tab.isOpen(name), true, what);
            assert.equal(tab.address(), `?x=1&${FIELD}500.${name}.${view}${AUTOMATION}`, what);
            if (name !== 'automation-calendar') {
                const { kind, view: chosen } = tab.chosen(name);
                assert.equal(kind ?? chosen, view);
            }
            assert.equal(tab.dialogs().length, 0);
            tab.panel(name).close();
            await settle();
            assert.equal(tab.address(), `?x=1${AUTOMATION}`, what);
        }
    }
});

test('a link names one transactional message, opens the panel on it, and the list takes it out again', async () => {
    const { parsePanel, withPanel } = page('').links;
    const parse = (value) => parsePanel(`?${FIELD}${value}`);
    // the key is written so that it fits into an address, dots and all
    const link = parse('500.transactional-messages.email.Order%20Receipt%26Co.v2');
    assert.deepEqual(
        { ...link },
        { mid: '500', name: 'transactional-messages', view: 'email', item: 'Order Receipt&Co.v2' },
    );
    assert.equal(
        withPanel('', link),
        `?${FIELD}500.transactional-messages.email.Order%20Receipt%26Co.v2`,
    );
    // not what this script writes, and not for a panel without items
    assert.equal(parse('500.transactional-messages.email.%E0%A4%A'), null);
    assert.equal(parse('500.business-rules.one.Demo_Key'), null);
    assert.equal(parse('500.transactional-messages.email...'), null);

    const address = `?${FIELD}500.transactional-messages.email.Demo_Key`;
    const tab = page(address);
    await tab.run();
    assert.equal(tab.isOpen('transactional-messages'), true);
    assert.equal(tab.chosen('transactional-messages').kind, 'email');
    // the message itself was asked for, not the list
    assert.ok(tab.asked.some((path) => path.endsWith('/email/definitions/Demo_Key')));
    assert.equal(tab.address(), address);
    // back on the list of another kind, the link names the list alone
    tab.panel('transactional-messages').querySelector(':scope [data-kind="sms"]').click();
    await settle();
    assert.equal(tab.address(), `?${FIELD}500.transactional-messages.sms`);
});

test('a link to a comparison that was not run shows its start, and starts nothing', async () => {
    for (const address of ['business-rules.all', 'business-rules.security']) {
        const tab = page(`?${FIELD}500.${address}`);
        await tab.run();
        const panel = tab.panel('business-rules');
        assert.ok(panel.querySelector(':scope .sfmc-ux-tools-rules-start'), address);
        assert.equal(tab.kept('sfmcUxToolsCompareRun'), null);
        assert.deepEqual(tab.went, []);
    }
    const tab = page(`?${FIELD}500.automation-calendar.all-day`);
    await tab.run();
    assert.ok(
        [...tab.panel('automation-calendar').querySelectorAll('button')].some(
            (button) => button.textContent === 'Start',
        ),
    );
    assert.equal(tab.kept('sfmcUxToolsCalendarRun'), null);
});

test('the address follows the tab and the view of the open panel', async () => {
    const tab = page(AUTOMATION);
    await tab.run();
    assert.equal(tab.address(), AUTOMATION, 'nothing is open, nothing is written');
    tab.window.sfmcUxToolsBusinessRules.open();
    await settle();
    assert.equal(tab.address(), `?${FIELD}500.business-rules.one${AUTOMATION}`);
    tab.panel('business-rules').querySelector(':scope [data-view="security"]').click();
    await settle();
    assert.equal(tab.address(), `?${FIELD}500.business-rules.security${AUTOMATION}`);
    assert.equal(tab.window.history.length, 1, 'no entry is added to the history');
    tab.panel('business-rules').close();

    const calendar = page(`?${FIELD}500.automation-calendar.week`);
    await calendar.run();
    const press = async (text) => {
        [...calendar.panel('automation-calendar').querySelectorAll('button')]
            .find((button) => button.textContent === text)
            .click();
        await settle();
    };
    await press('Month');
    assert.equal(calendar.address(), `?${FIELD}500.automation-calendar.month`);
    await press('All business units');
    assert.equal(calendar.address(), `?${FIELD}500.automation-calendar.all-week`);
    await press('Cancel');
    assert.equal(calendar.address(), `?${FIELD}500.automation-calendar.month`);
});

test('the field that Marketing Cloud drops is read from the navigation and written again while the panel is open', async () => {
    const tab = page(AUTOMATION, { loaded: `?${FIELD}500.audit-trail.sign-ins` });
    await tab.run();
    assert.equal(tab.chosen('audit-trail').kind, 'sign-ins');
    const address = `?${FIELD}500.audit-trail.sign-ins${AUTOMATION}`;
    assert.equal(tab.address(), address);
    await tab.rewrite(`/cloud/${AUTOMATION}`);
    assert.equal(tab.address(), address);
    tab.panel('audit-trail').close();
    await tab.rewrite(`/cloud/${AUTOMATION}`);
    assert.equal(tab.address(), AUTOMATION);
});

test('a panel of another business unit asks first; "Switch and open" carries it to the page after the switch', async () => {
    const tab = page(`?${FIELD}600.audit-trail.sign-ins${AUTOMATION}`);
    await tab.run();
    assert.equal(tab.isOpen('audit-trail'), false);
    assert.equal(tab.dialogs().length, 1);
    assert.match(
        tab.dialogs()[0].textContent,
        /belongs to the business unit Northwind France \(600\)\. You are in Northwind Germany \(500\)/,
    );
    assert.deepEqual(tab.went, []);
    await tab.click('Switch and open');
    const home = `${ORIGIN}/cloud/#app/Automation%20Studio`;
    assert.deepEqual(tab.went, [`${SWITCH}?m=600&h=${encodeURIComponent(home)}`]);
    assert.equal(tab.kept(CARRIED_PANEL), '600.audit-trail.sign-ins');
    assert.equal(tab.kept(CARRIED), null);

    const after = page('#app/Automation%20Studio', {
        current: OTHER,
        storage: { [CARRIED_PANEL]: '600.audit-trail.sign-ins' },
    });
    assert.equal(after.kept(CARRIED_PANEL), null, 'it is used once');
    await after.run();
    assert.equal(after.chosen('audit-trail').kind, 'sign-ins');
    assert.equal(after.dialogs().length, 0);
});

test('"Stay here" opens no panel and takes it out of the address', async () => {
    const tab = page(`?${FIELD}600.audit-trail.changes${AUTOMATION}`);
    await tab.run();
    await tab.click('Stay here');
    assert.equal(tab.isOpen('audit-trail'), false);
    assert.equal(tab.address(), AUTOMATION);
    assert.equal(tab.dialogs().length, 0);
    // a business unit the account does not have
    const nowhere = page(`?${FIELD}999.audit-trail.changes`);
    await nowhere.run();
    assert.match(nowhere.dialogs()[0].textContent, /does not exist in the Marketing Cloud account/);
    await nowhere.click('Close');
    assert.equal(nowhere.address(), '');
});

test('a link to a panel and to an item of another business unit leads to one dialog, and both go along', async () => {
    for (const [hash, kept] of [
        [asset(OTHER), 'content-builder/600/123'],
        [route(OTHER), 'contact-builder/600//made/up/route'],
    ]) {
        const tab = page(`?${FIELD}600.business-rules.all${hash}`);
        await tab.run();
        assert.equal(tab.dialogs().length, 1, hash);
        assert.equal(tab.isOpen('business-rules'), false);
        await tab.click('Switch and open');
        assert.equal(tab.dialogs().length, 0);
        assert.equal(tab.went.length, 1);
        assert.equal(tab.kept(CARRIED), kept);
        assert.equal(tab.kept(CARRIED_PANEL), '600.business-rules.all');
    }
    // the page after the switch follows both
    const after = page('#app/Content%20Builder', {
        current: OTHER,
        storage: {
            [CARRIED]: 'content-builder/600/123',
            [CARRIED_PANEL]: '600.business-rules.all',
        },
    });
    await after.run();
    assert.equal(after.window.location.hash, asset(OTHER));
    assert.equal(after.chosen('business-rules').view, 'all');
    assert.equal(after.dialogs().length, 0);

    const stay = page(`?${FIELD}600.business-rules.all${asset(OTHER)}`);
    await stay.run();
    await stay.click('Stay here');
    assert.equal(stay.dialogs().length, 0);
    assert.equal(stay.isOpen('business-rules'), false);
    assert.equal(stay.address().includes(FIELD), false);
});

test('a link to an item of this business unit and a panel follows both, also where Contact Builder is loaded again', async () => {
    const tab = page(`?${FIELD}500.audit-trail.changes${asset(MID)}`);
    await tab.run();
    assert.equal(tab.isOpen('audit-trail'), true);
    assert.equal(tab.address(), `?${FIELD}500.audit-trail.changes${asset(MID)}`);
    // the business unit that was read last is another one: the page is loaded again for the route
    const contact = page(`?${FIELD}500.audit-trail.changes${route(MID)}`, { remembered: OTHER });
    await contact.run();
    assert.equal(contact.reloads(), 1);
    assert.equal(contact.isOpen('audit-trail'), false, 'it opens on the page that is loaded');
    assert.equal(contact.kept(CARRIED_PANEL), '500.audit-trail.changes');
});

test('of a panel and an item of different business units only the item is followed', async () => {
    const tab = page(`?${FIELD}600.audit-trail.changes${asset(MID)}`);
    await tab.run();
    assert.equal(tab.dialogs().length, 0);
    assert.equal(tab.isOpen('audit-trail'), false);
    assert.equal(tab.address(), asset(MID));
});

test('each panel has a button with a hover that copies the link to what it shows', async () => {
    for (const [name, view] of [
        ['transactional-messages', 'sms'],
        ['business-rules', 'one'],
        ['automation-calendar', 'week'],
        ['audit-trail', 'changes'],
    ]) {
        const tab = page(`?hash=made-up&${FIELD}500.${name}.${view}${AUTOMATION}`);
        await tab.run();
        const button = tab.copy(name);
        // the sign for sharing instead of words, named for a screen reader
        assert.equal(button.textContent, '');
        assert.equal(button.querySelectorAll(':scope svg circle').length, 3);
        assert.equal(button.getAttribute('aria-label'), 'Copy link');
        assert.match(button.title, /^SFMC UX Tools: copies a link/);
        button.click();
        await settle();
        // the link and where the page is, nothing else of its query
        assert.deepEqual(tab.copied, [`${ORIGIN}/cloud/?${FIELD}500.${name}.${view}${AUTOMATION}`]);
        assert.equal(button.textContent, 'Link copied');
        button.dispatchEvent(new tab.window.Event('pointerleave'));
        assert.equal(button.textContent, '');
        tab.state.isClipboardShut = true;
        button.click();
        await settle();
        assert.match(button.textContent, /^Not copied/);
    }
});

test('without a business unit the address names no panel and nothing is copied', async () => {
    const tab = page(AUTOMATION, { isDown: true });
    await tab.run();
    tab.window.sfmcUxToolsBusinessRules.open();
    await settle();
    assert.equal(tab.address(), AUTOMATION);
    tab.copy('business-rules').click();
    await settle();
    assert.deepEqual(tab.copied, []);
    assert.match(tab.copy('business-rules').textContent, /^No link/);
    // a click asks again
    tab.state.isDown = false;
    tab.copy('business-rules').click();
    await settle();
    assert.deepEqual(tab.copied, [`${ORIGIN}/cloud/?${FIELD}500.business-rules.one${AUTOMATION}`]);
    assert.equal(tab.copy('business-rules').textContent, 'Link copied');
});

test('a run over all business units takes the panel out of the address before it switches', async () => {
    const tab = page(`?${FIELD}500.business-rules.all`);
    await tab.run();
    const went = [];
    tab.window.sfmcUxToolsAllBus.go = (to) => {
        went.push(to);
    };
    tab.window.sfmcUxToolsSecuritySettingsAll.read = async () => ({ sections: [] });
    tab.panel('business-rules').querySelector(':scope .sfmc-ux-tools-rules-start').click();
    await settle();
    assert.equal(went.length, 1);
    assert.equal(tab.address(), '');
});
