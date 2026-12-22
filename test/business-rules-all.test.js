import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

const read = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
const scripts = [
    'csv.js',
    'business-rules-map.js',
    'business-rules-descriptions.js',
    'business-rules.js',
    'all-bus-run.js',
    'business-rules-all.js',
    'security-settings-all.js',
    'all-bus-both.js',
].map((file) => read(file));
const backgroundScript = read('background.js');
// the texts, as the build ships them: the first script of the manifest entry
const textScript = readFileSync(new URL('../dist/extension/text.js', import.meta.url), 'utf8');
const german = JSON.parse(
    readFileSync(new URL('../dist/extension/lang/de.json', import.meta.url), 'utf8'),
);
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const settle = async () => {
    for (let index = 0; index < 20; index++) {
        await tick();
    }
};
/**
 * Waits, one microtask at a time, until the page drew something: sooner than any answer of the
 * made-up Marketing Cloud.
 *
 * @param {() => unknown} find what finds it
 * @returns {Promise.<unknown>} it
 */
const drawn = async (find) => {
    for (let turn = 0; turn < 50; turn++) {
        const found = find();
        if (found) {
            return found;
        }
        await Promise.resolve();
    }
};
const EXTENSION = 'extension-id';
const ORIGIN = 'https://mc.s7.exacttarget.com';
const LIST = 'sfmc-ux-tools:mc-tabs:list';
const SHOW = 'sfmc-ux-tools:mc-tabs:show';
const STATE = 'sfmc-ux-tools:mc-run:state';
const RUN_SHOW = 'sfmc-ux-tools:mc-run:show';
const ASK = 'sfmc-ux-tools:mc-run:ask';
const FOCUS = 'sfmc-ux-tools:mc-run:focus';
// one run reads the business rules and the Security Settings (all-bus-both.js)
const RUN = 'sfmcUxToolsCompareRun';
const RESULT = 'sfmcUxToolsRulesCompared';
const SECURITY = 'sfmcUxToolsSecurityCompared';
// made-up Security Settings, the same in each business unit
const SETTINGS = {
    sections: [
        {
            id: 'ExampleSection',
            title: 'Example Section',
            rows: [{ key: 'lblExample', label: 'Example Setting', value: 'Made-up value' }],
        },
    ],
};
const MENU = `<ul class="mc-user-info-menu-item-list mc-user-info-menu-apps">
    <li class="mc-user-info-menu-item-header">Settings</li>
    <li class="mc-user-info-menu-app"><a href="/cloud/#app/Setup">Setup</a></li>
</ul>`;

// made-up business units: the enterprise, the one the user is in, and one without access
const PARENT = { mid: '100000001', name: 'Made-up Parent', type: 'ENTERPRISE_2' };
const CHILD = { mid: '100000002', name: 'Made-up Child' };
const HIDDEN = { mid: '100000003', name: 'Made-up Hidden', hasAccess: false };
const UNITS = [PARENT, CHILD, HIDDEN];

const RULE = (name, overrides = {}) => ({
    name,
    data: 0,
    quality: '',
    dataDefault: 0,
    qualityDefault: '',
    description: `Made-up description of ${name}.`,
    ...overrides,
});
const reply = (body) => ({ ok: true, status: 200, json: async () => body });
const answerOf = (rules) =>
    Object.fromEntries(
        rules.map((rule) => [rule.name[0].toLowerCase() + rule.name.slice(1), rule]),
    );
const RULES = {
    [PARENT.mid]: [
        RULE('ExampleSwitch', { data: 1, dataDefault: 1 }),
        RULE('ExampleOff'),
        RULE('MultiUserConnect', { data: 12, dataDefault: 5 }),
    ],
    [CHILD.mid]: [
        RULE('ExampleSwitch', { data: 1, dataDefault: 1 }),
        RULE('ExampleOff', { data: 1 }),
    ],
};

// every page a test loaded; closed after it, which stops the clock of the overlay
const pages = [];
afterEach(() => {
    for (const page of pages.splice(0)) {
        page.close();
    }
});

/**
 * One browser tab that shows the Marketing Cloud page, with a session storage that survives its
 * loads, and a made-up Marketing Cloud behind it.
 *
 * @param {{tabs?: object[], stuck?: Set.<string>, refuse?: (key: string, value: string) => boolean, more?: object[], isPaged?: boolean, hold?: () => Promise.<void>}} [options] the other tabs that show Marketing
 * Cloud, the business units the switch does not reach, which writes the session storage
 * refuses as full, more business units, with the child's rules, and whether the list of business
 * units comes in pages without a count; the session starts in the child
 * @returns {object} the tab and helpers
 */
function browser({
    tabs = [],
    stuck = new Set(),
    refuse = () => false,
    more = [],
    isPaged = false,
    hold,
    securityError,
    brokenRules = new Set(),
    language = 'en-US',
} = {}) {
    const units = [...UNITS, ...more];
    const state = {
        current: CHILD.mid,
        storage: {},
        gone: [],
        followed: 0,
        told: [],
        // the run of another tab, as the background script answers it
        other: undefined,
        listeners: [],
        page: undefined,
        securityReads: 0,
    };

    /**
     * Loads the Marketing Cloud page in the tab.
     *
     * @param {object} [storage] what the session storage holds; the tab's own by default
     * @returns {object} the page
     */
    function load(storage = state.storage) {
        const { window } = new JSDOM(
            `<!doctype html><html lang="${language}"><body>${MENU}</body></html>`,
            {
                runScripts: 'outside-only',
                url: `${ORIGIN}/cloud/`,
            },
        );
        for (const [key, value] of Object.entries(storage)) {
            window.sessionStorage.setItem(key, value);
        }
        const setItem = window.Storage.prototype.setItem;
        /**
         * Keeps an item, unless the test lets the storage refuse it as full.
         *
         * @param {string} key its name
         * @param {string} value its value
         */
        window.Storage.prototype.setItem = function setFull(key, value) {
            if (refuse(key, value)) {
                throw new window.DOMException('full', 'QuotaExceededError');
            }
            setItem.call(window.sessionStorage, key, value);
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
                id: EXTENSION,
                getURL: (path) => `chrome-extension://id/${path}`,
                onMessage: {
                    addListener: (listener) => {
                        state.listeners.push(listener);
                    },
                },
                sendMessage: async (message) => {
                    state.told.push(structuredClone(message));
                    if (message.type === ASK) {
                        return { run: await state.other };
                    }
                    return message.type === LIST
                        ? { pages: tabs }
                        : { isShown: tabs.some((tab) => tab.tabId === message.tabId) };
                },
            },
        };
        window.fetch = async (url) => {
            if (url === 'chrome-extension://id/lang/de.json') {
                return { json: async () => german };
            }
            if (url.endsWith('/accounts/@current')) {
                return reply({ accountId: Number(state.current) });
            }
            if (isPaged && url.includes('/accounts?')) {
                const query = new URL(url, ORIGIN).searchParams;
                const size = Number(query.get('$pageSize'));
                const from = (Number(query.get('$page')) - 1) * size;
                return reply({
                    items: units.slice(from, from + size).map((unit) => ({
                        accountId: Number(unit.mid),
                        name: unit.name,
                        accountType: unit.type ?? 'BUSINESS_UNIT',
                        hasAccess: unit.hasAccess ?? true,
                    })),
                });
            }
            if (url.includes('/accounts?')) {
                return reply({
                    count: units.length,
                    items: units.map((unit) => ({
                        accountId: Number(unit.mid),
                        name: unit.name,
                        accountType: unit.type ?? 'BUSINESS_UNIT',
                        hasAccess: unit.hasAccess ?? true,
                    })),
                });
            }
            await hold?.();
            return brokenRules.has(state.current)
                ? {
                      ok: false,
                      status: 500,
                      json: async () => ({ message: 'Made-up rules failure.' }),
                  }
                : reply(answerOf(RULES[state.current] ?? RULES[CHILD.mid]));
        };
        const keep = () => {
            state.storage = {};
            for (let index = 0; index < window.sessionStorage.length; index++) {
                const key = window.sessionStorage.key(index);
                state.storage[key] = window.sessionStorage.getItem(key);
            }
        };
        window.eval(textScript);
        for (const script of scripts) {
            window.eval(script);
        }
        // the switch itself: kept here, and followed by the test
        window.sfmcUxToolsAllBus.go = (address) => {
            keep();
            state.gone.push(address);
        };
        // the Security Settings, read in the same run, made up: their frame is tested in
        // security-settings-all.test.js
        window.sfmcUxToolsSecuritySettingsAll.read = async () => {
            state.securityReads++;
            if (securityError) {
                throw new Error(securityError);
            }
            return SETTINGS;
        };
        state.page = window;
        pages.push(window);
        state.keep = keep;
        return window;
    }

    /**
     * Follows the switches the page asks for, until it asks for none.
     */
    async function follow() {
        await settle();
        while (state.gone.length > state.followed) {
            const mid = new URL(state.gone[state.followed]).searchParams.get('m');
            state.followed++;
            if (!stuck.has(mid)) {
                state.current = mid;
            }
            load();
            await settle();
        }
        state.keep();
    }

    const panel = () => state.page.document.querySelector('dialog.sfmc-ux-tools-rules-panel');
    return {
        state,
        load,
        follow,
        panel,
        /**
        Opens the panel and the comparison's first view.
         */
        async prepare() {
            load();
            // the entry is added once the language of the user is known
            await settle();
            const entry = state.page.document.querySelector('[data-sfmc-ux-tools-rules]');
            entry.querySelector(':scope a').click();
            await settle();
            panel().querySelector('.sfmc-ux-tools-rules-compare').click();
            await settle();
        },
        /**
         *
         */
        async start() {
            panel().querySelector('.sfmc-ux-tools-rules-start').click();
            await settle();
        },
        mids: () => state.gone.map((address) => new URL(address).searchParams.get('m')),
        texts: (part) =>
            [...state.page.document.querySelectorAll(`.sfmc-ux-tools-rules-${part}`)].map(
                (element) => element.textContent,
            ),
    };
}

test('the comparison warns about other Marketing Cloud tabs, with a button to each', async () => {
    const tab = browser({ tabs: [{ tabId: 5, title: 'Content Builder' }] });
    await tab.prepare();
    const [warning] = tab.texts('warning');
    assert.match(warning, /^There is 1 other Marketing Cloud tab open/u);
    assert.match(tab.texts('prepare-told')[0], /2 business units/u);
    // a stern word to save open work first, in this tab and the others
    assert.match(tab.texts('unsaved')[0], /^Save open work first, in this tab and in every other/u);
    // the line about this business unit's rules is hidden there
    assert.equal(tab.panel().querySelector(':scope .sfmc-ux-tools-rules-about').hidden, true);
    assert.deepEqual(tab.texts('tab-title'), ['Content Builder']);
    tab.panel().querySelector('.sfmc-ux-tools-rules-go').click();
    await settle();
    assert.deepEqual(
        tab.state.told.filter((message) => message.type !== ASK && message.type !== STATE),
        [{ type: LIST }, { type: SHOW, tabId: 5 }],
    );
    // a page without a run ended a run of its own it may have lost, then asked for another's
    assert.deepEqual(tab.state.told.slice(0, 2), [{ type: STATE, state: null }, { type: ASK }]);
    // the access note names the business unit without access
    assert.equal(
        tab.texts('access')[0],
        'Only business units your user has access to can be compared: SFMC UX Tools cannot read the business rules and the settings of the others, 1 in this account.',
    );
    // nothing switched before Start
    assert.deepEqual(tab.state.gone, []);

    const alone = browser();
    await alone.prepare();
    assert.deepEqual(alone.texts('warning'), []);
    assert.equal(alone.panel().querySelector('.sfmc-ux-tools-rules-go'), null);
});

test('the comparison reads each business unit with access, goes back, and shows what differs', async () => {
    const tab = browser();
    await tab.prepare();
    await tab.start();
    await tab.follow();
    // the business unit the user is in is read without a switch; the one without access never
    assert.deepEqual(tab.mids(), [PARENT.mid, CHILD.mid]);
    assert.equal(tab.state.current, CHILD.mid);
    assert.equal(tab.state.storage[RUN], undefined);
    assert.ok(tab.state.storage[RESULT]);
    assert.equal(
        tab.state.gone[0],
        `${ORIGIN}/cloud/context-switch.html?m=${PARENT.mid}&h=${encodeURIComponent(`${ORIGIN}/cloud/`)}`,
    );
    assert.equal(tab.panel().getAttribute('open'), '');
    // one run read the Security Settings too: they have a tab of their own
    const views = tab.texts('view');
    assert.deepEqual(views, [
        'This business unit',
        'Business rules of all business units (2)',
        'Settings of all business units (2)',
    ]);
    assert.equal(tab.state.securityReads, 2);
    assert.equal(JSON.parse(tab.state.storage[SECURITY]).units.length, 2);
    assert.match(tab.texts('kept')[0], /until you close it/u);
    // only the rules that differ, at first
    const names = () => tab.texts('name').filter((name) => name !== 'Rule');
    assert.deepEqual(names(), ['ExampleOff', 'MultiUserConnect']);
    // two business units that do not agree: no value is held by most, so both are marked
    const row = tab.panel().querySelector(':scope tbody tr');
    const marked = row.querySelectorAll('.sfmc-ux-tools-rules-differs');
    assert.equal(marked.length, 2);
    assert.match(marked[0].title, /no value is held by most of them/u);
    assert.match(tab.panel().querySelector(':scope tbody').textContent, /not sent/u);
    const label = tab.panel().querySelector(':scope .sfmc-ux-tools-rules-only');
    assert.equal(label.textContent.trim(), 'Show only differences');
    assert.ok(label.title);
    const only = label.querySelector('input');
    only.checked = false;
    only.dispatchEvent(new tab.state.page.Event('change'));
    assert.deepEqual(names(), ['ExampleOff', 'ExampleSwitch', 'MultiUserConnect']);
    // the colours are explained above the table
    assert.deepEqual(
        [
            ...tab
                .panel()
                .querySelectorAll(':scope .sfmc-ux-tools-rules-legend .sfmc-ux-tools-rules-sample'),
        ].map((sample) => sample.className),
        [
            'sfmc-ux-tools-rules-sample sfmc-ux-tools-rules-differs',
            'sfmc-ux-tools-rules-sample sfmc-ux-tools-rules-not-sent',
        ],
    );
    // a rule with a note has Salesforce's description folded away
    const folded = [...tab.panel().querySelectorAll(':scope tbody tr')]
        .find((line) => line.firstChild.textContent === 'MultiUserConnect')
        .querySelector('details');
    // a text that differs from what Marketing Cloud sent is not credited to Salesforce
    assert.equal(folded.querySelector('summary').textContent, 'What the rule does');
    // the extension's own description, with Marketing Cloud's on hover; the search finds both
    const own = folded.querySelector('.sfmc-ux-tools-rules-own-description');
    assert.equal(own.textContent, 'Utilized to allow more than 5 users access to the account.');
    assert.equal(
        own.title,
        'Marketing Cloud’s own description: Made-up description of MultiUserConnect.',
    );
    const search = tab.panel().querySelector(':scope input[type="search"]');
    for (const words of ['Utilized to allow', 'description of MultiUserConnect']) {
        search.value = words;
        search.dispatchEvent(new tab.state.page.Event('input'));
        assert.deepEqual(names(), ['MultiUserConnect']);
    }
    // the table scrolls in its own box, which keeps its scroll bars in view
    assert.ok(tab.panel().querySelector(':scope .sfmc-ux-tools-rules-scroll > table'));
});

test('the comparison marks only the value that differs from what most business units have', async () => {
    const tab = browser();
    await tab.prepare();
    await tab.start();
    await tab.follow();
    // a third business unit, made up, that agrees with the parent
    const kept = JSON.parse(tab.state.page.sessionStorage.getItem(RESULT));
    const third = { mid: '100000004', name: 'Made-up Third' };
    kept.units.push(third);
    kept.results[third.mid] = kept.results[PARENT.mid];
    tab.state.page.sessionStorage.setItem(RESULT, JSON.stringify(kept));
    tab.panel().querySelectorAll(':scope .sfmc-ux-tools-rules-view')[1].click();
    await settle();
    const row = [...tab.panel().querySelectorAll(':scope tbody tr')].find(
        (line) => line.firstChild.textContent === 'ExampleOff',
    );
    const marked = [...row.querySelectorAll('.sfmc-ux-tools-rules-differs')];
    // the child alone has the rule on: only its value is marked
    assert.equal(marked.length, 1);
    assert.equal(
        marked[0],
        row.children[1 + kept.units.findIndex((unit) => unit.mid === CHILD.mid)],
    );
    assert.match(marked[0].title, /^Differs from what most business units have: /u);
});

test('the comparison can take the whole screen, and Close ends that', async () => {
    const tab = browser();
    await tab.prepare();
    await tab.start();
    await tab.follow();
    // the page of the end of the run
    const asked = [];
    tab.state.page.document.documentElement.requestFullscreen = async () => {
        asked.push('full');
    };
    const full = tab.panel().querySelector(':scope .sfmc-ux-tools-rules-full');
    assert.equal(full.hidden, false);
    assert.equal(full.textContent, 'Full screen');
    full.click();
    assert.equal(tab.panel().classList.contains('sfmc-ux-tools-rules-is-full'), true);
    assert.equal(full.textContent, 'Exit full screen');
    assert.deepEqual(asked, ['full']);
    // the view of this business unit is not that wide: no full screen there
    tab.panel().querySelector(':scope .sfmc-ux-tools-rules-view').click();
    assert.equal(full.hidden, true);
    assert.equal(tab.panel().classList.contains('sfmc-ux-tools-rules-is-full'), false);
    tab.panel().querySelectorAll(':scope .sfmc-ux-tools-rules-view')[1].click();
    // Esc or F11 ends the browser's full screen: the panel follows
    full.click();
    tab.state.page.document.dispatchEvent(new tab.state.page.Event('fullscreenchange'));
    assert.equal(tab.panel().classList.contains('sfmc-ux-tools-rules-is-full'), false);
    assert.equal(full.textContent, 'Full screen');
    full.click();
    tab.panel().querySelector(':scope .sfmc-ux-tools-rules-close').click();
    assert.equal(tab.panel().hasAttribute('open'), false);
    assert.equal(tab.panel().classList.contains('sfmc-ux-tools-rules-is-full'), false);
});

test('the comparison shows the parent first, then the other business units by name', async () => {
    // read in another order: the child the user is in first, then Marketing Cloud's order
    const tab = browser({ more: [{ mid: '100000005', name: 'Made-up Austria' }] });
    await tab.prepare();
    await tab.start();
    await tab.follow();
    assert.deepEqual(
        [...tab.panel().querySelectorAll(':scope thead .sfmc-ux-tools-rules-mid')].map(
            (mid) => mid.textContent,
        ),
        ['MID 100000001', 'MID 100000005', 'MID 100000002'],
    );
    // the business unit the user is in, and only that one, has its name in bold
    const here = [...tab.panel().querySelectorAll(':scope thead .sfmc-ux-tools-rules-here')];
    assert.equal(here.length, 1);
    assert.match(here[0].textContent, /^Made-up Child/u);
    assert.equal(here[0].title, 'The business unit you are in');
    // the rules by name
    const names = tab.texts('name').filter((name) => name !== 'Rule');
    assert.deepEqual(
        names,
        names.toSorted((first, second) => first.localeCompare(second)),
    );
});

test('the CSV of the comparison has one column per business unit, titled with MID and name', async () => {
    const tab = browser();
    await tab.prepare();
    await tab.start();
    await tab.follow();
    const { page } = tab.state;
    const saved = [];
    page.URL.createObjectURL = (blob) => {
        saved.push({ blob });
        return 'blob:made-up';
    };
    page.URL.revokeObjectURL = () => {};
    const create = page.document.createElement.bind(page.document);
    page.document.createElement = (tag) => {
        const element = create(tag);
        if (tag === 'a') {
            element.addEventListener('click', (clicked) => {
                clicked.preventDefault();
                saved.at(-1).name = element.download;
            });
        }
        return element;
    };
    tab.panel().querySelector('.sfmc-ux-tools-rules-download').click();
    const { blob, name } = saved[0];
    // the enterprise ID is in the name of the file
    assert.match(name, /^business-rules-all-bus-100000001-\d{4}-\d{2}-\d{2}\.csv$/u);
    const lines = Buffer.from(await blob.arrayBuffer())
        .subarray(3)
        .toString('utf8')
        .split('\r\n');
    assert.equal(
        lines[0],
        '"Rule","100000001\nMade-up Parent","100000002\nMade-up Child","Default","Salesforce description","What it means (SFMC UX Tools)"',
    );
    assert.match(
        lines[1],
        /^"ExampleOff","Off","On","Off","Made-up description of ExampleOff\.","–"$/u,
    );
    assert.match(lines[2], /^"MultiUserConnect","data 12","not sent","data 5",/u);
    assert.equal(lines.length, 4);
});

test('a business unit the switch does not reach is named, and the run goes on', async () => {
    const tab = browser({ stuck: new Set([PARENT.mid]) });
    await tab.prepare();
    await tab.start();
    await tab.follow();
    // back in the business unit it started in, no switch back is needed
    assert.deepEqual(tab.mids(), [PARENT.mid]);
    assert.deepEqual(tab.texts('warning'), [
        'Not read: Made-up Parent (MID 100000001). Marketing Cloud did not switch to this business unit.',
    ]);
    assert.deepEqual(tab.texts('view'), [
        'This business unit',
        'Business rules of all business units (1)',
        'Settings of all business units (1)',
    ]);
});

test('a switch back that does not happen still ends the run, and says so', async () => {
    const tab = browser({ stuck: new Set([CHILD.mid]) });
    await tab.prepare();
    await tab.start();
    await tab.follow();
    assert.deepEqual(tab.mids(), [PARENT.mid, CHILD.mid]);
    assert.equal(tab.state.storage[RUN], undefined);
    assert.match(
        tab.texts('warning')[0],
        /did not switch back to Made-up Child \(MID 100000002\)/u,
    );
});

test('a reload in the middle of the run reads the same business unit again', async () => {
    const tab = browser();
    await tab.prepare();
    await tab.start();
    const pending = { ...tab.state.storage };
    tab.state.current = PARENT.mid;
    tab.state.followed = 1;
    tab.load(pending);
    await settle();
    // the tab was reloaded before the switch back went out: it starts from the same state
    tab.state.gone.pop();
    tab.load(pending);
    await settle();
    await tab.follow();
    const result = JSON.parse(tab.state.storage[RESULT]);
    assert.deepEqual(
        Object.keys(result.results).toSorted((first, second) => first.localeCompare(second)),
        [PARENT.mid, CHILD.mid],
    );
    assert.deepEqual(result.failed, []);
    assert.equal(tab.state.current, CHILD.mid);
});

test('Cancel stops the run and goes back to where it started, also when the next switch is on its way', async () => {
    const tab = browser();
    await tab.prepare();
    await tab.start();
    // still in the business unit it started in, the overlay is up
    const overlay = tab.state.page.document.querySelector('dialog.sfmc-ux-tools-rules-run');
    const escape = new tab.state.page.Event('cancel', { cancelable: true });
    overlay.dispatchEvent(escape);
    assert.equal(escape.defaultPrevented, true);
    overlay.querySelector('.sfmc-ux-tools-rules-run-cancel').click();
    await settle();
    assert.equal(tab.state.page.sessionStorage.getItem(RUN), null);
    // the switch to the next business unit was on its way: the switch back follows it
    assert.deepEqual(tab.mids(), [PARENT.mid, CHILD.mid]);

    const away = browser();
    await away.prepare();
    await away.start();
    away.state.current = PARENT.mid;
    away.state.followed = 1;
    away.load();
    // clicked while the page still waits for Marketing Cloud's answers, once the overlay is drawn
    const shown = await drawn(() =>
        away.state.page.document.querySelector('dialog.sfmc-ux-tools-rules-run'),
    );
    shown.querySelector('.sfmc-ux-tools-rules-run-cancel').click();
    await settle();
    assert.equal(away.state.page.sessionStorage.getItem(RUN), null);
    assert.equal(away.mids().at(-1), CHILD.mid);
});

test('a Start after a Cancel in the same page runs again', async () => {
    const tab = browser();
    await tab.prepare();
    await tab.start();
    const overlay = tab.state.page.document.querySelector('dialog.sfmc-ux-tools-rules-run');
    overlay.querySelector(':scope .sfmc-ux-tools-rules-run-cancel').click();
    await settle();
    const before = tab.mids().length;
    if (!tab.panel()?.open) {
        const entry = tab.state.page.document.querySelector('[data-sfmc-ux-tools-rules]');
        entry.querySelector(':scope a').click();
        await settle();
    }
    tab.panel().querySelector('.sfmc-ux-tools-rules-compare').click();
    await settle();
    await tab.start();
    // the new run switches on to the next business unit instead of waiting for ever
    assert.ok(tab.mids().length > before);
});

test('a run cancelled before its first answer stays stopped when Start is clicked again', async () => {
    let isHeld = false;
    const { promise: released, resolve: release } = Promise.withResolvers();
    // only the first read of the run waits
    const tab = browser({
        hold: () => {
            const wait = isHeld ? released : Promise.resolve();
            isHeld = false;
            return wait;
        },
    });
    await tab.prepare();
    isHeld = true;
    await tab.start();
    const overlay = tab.state.page.document.querySelector('dialog.sfmc-ux-tools-rules-run');
    overlay.querySelector(':scope .sfmc-ux-tools-rules-run-cancel').click();
    await settle();
    if (!tab.panel()?.open) {
        const entry = tab.state.page.document.querySelector('[data-sfmc-ux-tools-rules]');
        entry.querySelector(':scope a').click();
        await settle();
    }
    tab.panel().querySelector('.sfmc-ux-tools-rules-compare').click();
    await settle();
    await tab.start();
    // the new run has read this business unit and switched on to the next one
    assert.deepEqual(tab.mids(), [PARENT.mid]);
    release();
    await settle();
    // the cancelled run ends when its answer comes in, and switches nowhere
    assert.deepEqual(tab.mids(), [PARENT.mid]);
});

test('the list of business units is read page by page when the answer has no count', async () => {
    const more = Array.from({ length: 60 }, (_, index) => ({
        mid: String(200000000 + index),
        name: `Made-up Unit ${String(index).padStart(2, '0')}`,
    }));
    const tab = browser({ more, isPaged: true });
    await tab.prepare();
    assert.match(tab.texts('prepare-told')[0], /62 business units/u);
});

const PAGE = { id: EXTENSION, tab: { id: 1 }, frameId: 0, url: `${ORIGIN}/cloud/` };
const TABS = [
    { id: 1, windowId: 1 },
    { id: 2, windowId: 1 },
    { id: 3, windowId: 2 },
    { id: 4, windowId: 2 },
];
const ANSWERS = { 2: { isPage: true, title: 'Content Builder' }, 3: { isPage: false } };

/**
 * Runs the background script with a stand-in for the extension API.
 *
 * @returns {object} a way to send it a message, and what it did
 */
function background() {
    const listeners = [];
    const removed = [];
    const done = [];
    const kept = {};
    const chrome = {
        runtime: {
            id: EXTENSION,
            onMessage: {
                addListener: (listener) => {
                    listeners.push(listener);
                },
            },
        },
        storage: {
            session: {
                get: async (key) => (Object.hasOwn(kept, key) ? { [key]: kept[key] } : {}),
                set: async (values) => Object.assign(kept, structuredClone(values)),
                remove: async (key) => {
                    delete kept[key];
                },
            },
        },
        tabs: {
            query: async () => TABS,
            get: async (tabId) => {
                const tab = TABS.find((item) => item.id === tabId);
                if (!tab) {
                    throw new Error('No tab with id.');
                }
                return tab;
            },
            onRemoved: {
                addListener: (listener) => {
                    removed.push(listener);
                },
            },
            sendMessage: async (tabId, message, options) => {
                done.push(structuredClone({ tabId, message, options }));
                if (!Object.hasOwn(ANSWERS, tabId)) {
                    throw new Error('Could not establish connection.');
                }
                return ANSWERS[tabId];
            },
            update: async (tabId, change) => {
                done.push(structuredClone({ update: tabId, change }));
            },
        },
        windows: {
            update: async (windowId, change) => {
                done.push(structuredClone({ focus: windowId, change }));
            },
        },
    };
    vm.runInNewContext(backgroundScript, { chrome, URL });
    const send = (message, sender) => {
        const { promise, resolve } = Promise.withResolvers();
        const willAnswer = listeners[0](message, sender, (answer) =>
            resolve(structuredClone(answer)),
        );
        return willAnswer === true && promise;
    };
    const tell = async (message, sender) => {
        listeners[0](message, sender, () => {});
        await settle();
    };
    return { send, tell, done, kept, close: (tabId) => removed[0](tabId) };
}

test('the background script lists the other Marketing Cloud tabs, and brings one to the front', async () => {
    const { send, done } = background();
    assert.deepEqual(await send({ type: LIST }, PAGE), {
        pages: [{ tabId: 2, title: 'Content Builder' }],
    });
    // the asking tab is not asked; every other one is, in its top frame
    assert.deepEqual(
        done.map((item) => item.tabId),
        [2, 3, 4],
    );
    assert.ok(done.every((item) => item.options.frameId === 0));
    done.length = 0;
    assert.deepEqual(await send({ type: SHOW, tabId: 2 }, PAGE), { isShown: true });
    assert.deepEqual(done.slice(-2), [
        { update: 2, change: { active: true } },
        { focus: 1, change: { focused: true } },
    ]);
    // a tab that does not show Marketing Cloud is not brought to the front
    done.length = 0;
    assert.deepEqual(await send({ type: SHOW, tabId: 3 }, PAGE), { isShown: false });
    assert.equal(done.filter((item) => item.update !== undefined).length, 0);
});

test('the background script answers about tabs to the Marketing Cloud page only', () => {
    const { send, done } = background();
    assert.equal(send({ type: LIST }, { ...PAGE, id: 'another-extension' }), false);
    assert.equal(send({ type: LIST }, { ...PAGE, frameId: 3 }), false);
    assert.equal(send({ type: LIST }, { ...PAGE, url: `${ORIGIN}/cloud/tools/x.html` }), false);
    assert.equal(send({ type: LIST }, { ...PAGE, url: 'https://example.com/cloud/' }), false);
    assert.deepEqual(done, []);
});

test('a run too large for the tab ends at once, and says so', async () => {
    // the storage refuses the run as soon as it holds rules
    const tab = browser({ refuse: (key, value) => key === RUN && value.includes('ExampleSwitch') });
    await tab.prepare();
    await tab.start();
    await tab.follow();
    assert.deepEqual(tab.mids(), []);
    assert.equal(tab.state.storage[RUN], undefined);
    assert.equal(tab.state.storage[RESULT], undefined);
    assert.match(tab.texts('warning').at(-1), /more than this browser tab can keep/u);
    // word from the background script that no run is on leaves this message in place
    tab.state.listeners.at(-1)({ type: RUN_SHOW, run: null }, { id: EXTENSION });
    const overlay = tab.state.page.document.querySelector('dialog.sfmc-ux-tools-rules-run');
    assert.equal(overlay.getAttribute('open'), '');
});

test('a result the storage refuses is not lost without a word', async () => {
    const tab = browser({ refuse: (key) => key === RESULT });
    await tab.prepare();
    await tab.start();
    await tab.follow();
    assert.deepEqual(tab.mids(), [PARENT.mid, CHILD.mid]);
    assert.equal(tab.state.storage[RUN], undefined);
    assert.equal(tab.state.storage[RESULT], undefined);
    assert.match(tab.texts('warning').at(-1), /more than this browser tab can keep/u);
});

test('a result the storage refuses after a failed switch back says to switch back by hand', async () => {
    const tab = browser({ refuse: (key) => key === RESULT, stuck: new Set([CHILD.mid]) });
    await tab.prepare();
    await tab.start();
    await tab.follow();
    const said = tab.texts('warning').at(-1);
    assert.match(said, /more than this browser tab can keep/u);
    assert.match(said, /did not switch back to Made-up Child \(MID 100000002\)/u);
    assert.doesNotMatch(said, /The tab is back/u);
});

test('the overlay over the tab of the run has a spinner, the progress and a clock, and tells the other tabs', async () => {
    const tab = browser();
    await tab.prepare();
    await tab.start();
    const overlay = tab.state.page.document.querySelector('dialog.sfmc-ux-tools-rules-run');
    assert.equal(overlay.getAttribute('open'), '');
    assert.ok(overlay.querySelector(':scope .sfmc-ux-tools-rules-spinner'));
    assert.match(
        overlay.querySelector(':scope .sfmc-ux-tools-rules-run-progress').textContent,
        /^Business unit 2 of 2: Made-up Parent \(MID 100000001\)$/u,
    );
    assert.match(
        overlay.querySelector(':scope .sfmc-ux-tools-rules-run-time').textContent,
        /^Time so far: 0:0\d$/u,
    );
    // the panel is closed: the overlay blocks the page from the first read on
    assert.equal(tab.panel().hasAttribute('open'), false);
    await tab.follow();
    // after the end of a lost run, which the page says on load
    const states = tab.state.told.filter((message) => message.type === STATE).slice(1);
    assert.ok(states.length > 1);
    assert.deepEqual(states[0].state.start, { mid: CHILD.mid, name: CHILD.name });
    assert.equal(states[0].state.total, 2);
    // the end is told too
    assert.equal(states.at(-1).state, null);
});

test('a tab without a run is blocked while another tab runs one, and freed when it ends', async () => {
    const tab = browser();
    tab.state.other = {
        tabId: 9,
        done: 1,
        total: 2,
        name: PARENT.name,
        mid: PARENT.mid,
        isFinishing: false,
        since: new Date().toISOString(),
        start: { mid: CHILD.mid, name: CHILD.name },
    };
    tab.load();
    await settle();
    const { document, Event } = tab.state.page;
    const overlay = document.querySelector('dialog.sfmc-ux-tools-rules-run');
    assert.equal(overlay.getAttribute('open'), '');
    assert.match(
        overlay.textContent,
        /Another tab is reading the business rules and settings of all business units\. Business unit 2 of 2: Made-up Parent \(MID 100000001\)/u,
    );
    // Escape does not close it: neither the key nor the request to close
    const escape = new Event('cancel', { cancelable: true });
    overlay.dispatchEvent(escape);
    assert.equal(escape.defaultPrevented, true);
    // the key is stopped even when the focus left the box
    const key = new tab.state.page.KeyboardEvent('keydown', {
        key: 'Escape',
        cancelable: true,
        bubbles: true,
    });
    document.body.dispatchEvent(key);
    assert.equal(key.defaultPrevented, true);
    const go = overlay.querySelector(':scope .sfmc-ux-tools-rules-run-cancel');
    assert.equal(go.textContent, 'Go to that tab');
    go.click();
    assert.deepEqual(tab.state.told.at(-1), { type: FOCUS });
    // only the background script's word counts
    const [listener] = tab.state.listeners.slice(-1);
    listener({ type: RUN_SHOW, run: null }, { id: EXTENSION, tab: { id: 3 } });
    assert.equal(overlay.getAttribute('open'), '');
    listener({ type: RUN_SHOW, run: null }, { id: EXTENSION });
    assert.equal(overlay.hasAttribute('open'), false);
});

const RUNNER = { ...PAGE, tab: { id: 2 } };
const STARTED = {
    done: 3,
    total: 20,
    name: 'Made-up Unit',
    mid: '100000004',
    isFinishing: false,
    since: '2026-01-02T03:04:05.000Z',
    start: { mid: CHILD.mid, name: CHILD.name },
    extra: 'dropped',
};

test('the background script keeps the run of a tab and passes it on to the other tabs', async () => {
    const { send, tell, done, kept } = background();
    await tell({ type: STATE, state: STARTED }, RUNNER);
    const { extra, ...shown } = STARTED;
    assert.equal(extra, 'dropped');
    assert.deepEqual(kept.mcRun, { tabId: 2, ...shown });
    // every other tab is told, in its top frame
    const told = done.filter((item) => item.message?.type === RUN_SHOW);
    assert.deepEqual(
        told.map((item) => item.tabId),
        [1, 3, 4],
    );
    assert.deepEqual(told[0].message.run, { tabId: 2, ...shown });
    // another tab asks for it; the tab of the run gets none
    assert.deepEqual((await send({ type: ASK }, PAGE)).run, { tabId: 2, ...shown });
    assert.equal((await send({ type: ASK }, RUNNER)).run, undefined);
    // Go to that tab
    done.length = 0;
    assert.deepEqual(await send({ type: FOCUS }, PAGE), { isShown: true });
    assert.deepEqual(done, [
        { update: 2, change: { active: true } },
        { focus: 1, change: { focused: true } },
    ]);
    // another tab cannot end it; the tab of the run can
    await tell({ type: STATE, state: null }, PAGE);
    assert.ok(kept.mcRun);
    done.length = 0;
    await tell({ type: STATE, state: null }, RUNNER);
    assert.equal(kept.mcRun, undefined);
    assert.ok(done.every((item) => item.message.run === null));
});

test('the background script ends the run when its tab is closed, or is gone', async () => {
    const { send, tell, done, kept, close } = background();
    await tell({ type: STATE, state: STARTED }, RUNNER);
    done.length = 0;
    close(2);
    await settle();
    assert.equal(kept.mcRun, undefined);
    assert.deepEqual(
        done.map((item) => [item.tabId, item.message.run]),
        [
            [1, null],
            [3, null],
            [4, null],
        ],
    );
    // a run whose tab is gone is not handed out
    await tell({ type: STATE, state: STARTED }, { ...RUNNER, tab: { id: 99 } });
    assert.equal((await send({ type: ASK }, PAGE)).run, undefined);
    assert.equal(kept.mcRun, undefined);
    // from a frame or another extension, nothing is kept
    await tell({ type: STATE, state: STARTED }, { ...RUNNER, frameId: 3 });
    await tell({ type: STATE, state: STARTED }, { ...RUNNER, id: 'another-extension' });
    assert.equal(kept.mcRun, undefined);
});

test('a run that ended while its answer was on the way does not block the tab', async () => {
    const tab = browser();
    const { promise, resolve } = Promise.withResolvers();
    tab.state.other = promise;
    tab.load();
    await settle();
    // the run ends before the answer comes: the newer word wins
    tab.state.listeners.at(-1)({ type: RUN_SHOW, run: null }, { id: EXTENSION });
    resolve({ ...STARTED, tabId: 9 });
    await settle();
    const overlay = tab.state.page.document.querySelector('dialog.sfmc-ux-tools-rules-run');
    assert.equal(overlay?.hasAttribute('open') ?? false, false);
});

test('the background script handles the messages about a run in the order they came', async () => {
    const { tell, done, kept } = background();
    // a state and the end, sent right after one another
    const told = [
        tell({ type: STATE, state: STARTED }, RUNNER),
        tell({ type: STATE, state: null }, RUNNER),
    ];
    await Promise.all(told);
    await settle();
    assert.equal(kept.mcRun, undefined);
    // the other tabs heard the end last
    assert.equal(done.findLast((item) => item.message?.type === RUN_SHOW).message.run, null);
});

test('a tab that lost its run on a reload ends it, and no other tab can', async () => {
    const { tell, kept } = background();
    await tell({ type: STATE, state: STARTED }, RUNNER);
    await tell({ type: STATE, state: null }, PAGE);
    assert.ok(kept.mcRun);
    await tell({ type: STATE, state: null }, RUNNER);
    assert.equal(kept.mcRun, undefined);
});

test('the end of a run that was never kept is told to no tab', async () => {
    const { tell, done } = background();
    await tell({ type: STATE, state: null }, PAGE);
    assert.deepEqual(done, []);
});

test('the comparison keeps its row of business units and its column of rules in view', () => {
    const css = read('business-rules.css');
    const rule = (selector) => {
        // a rule of its own, not the end of a list of selectors
        const at = css.search(
            new RegExp(String.raw`(?<!,)\n${selector.replaceAll('.', String.raw`\.`)} \{`, 'u'),
        );
        assert.notEqual(at, -1, selector);
        return css.slice(at, css.indexOf('}', at));
    };
    // the headings stay on top while the rules scroll down
    assert.match(rule('.sfmc-ux-tools-rules-list th'), /position: sticky;\s+top: 0;/u);
    // the rule's name stays on the left while the business units scroll sideways, above them
    const name = rule(
        '.sfmc-ux-tools-rules-compare-table .sfmc-ux-tools-rules-name,\n.sfmc-ux-tools-rules-compare-table .sfmc-ux-tools-rules-name-head',
    );
    assert.match(name, /left: 0;\s+position: sticky;\s+z-index: 1;/u);
    // the corner stays above both
    assert.match(
        rule('.sfmc-ux-tools-rules-compare-table .sfmc-ux-tools-rules-name-head'),
        /z-index: 2;/u,
    );
    // the table scrolls in its own box, so that sticky keeps to that box
    assert.match(
        rule('.sfmc-ux-tools-rules-body > .sfmc-ux-tools-rules-scroll'),
        /overflow: auto;/u,
    );
});

test('one run reads both: a part that fails is "Not read" only on its own tab', async () => {
    const tab = browser({ securityError: 'Made-up settings failure.' });
    await tab.prepare();
    await tab.start();
    await tab.follow();
    // the business rules of both business units are kept, with no word of a failure
    assert.equal(JSON.parse(tab.state.storage[RESULT]).units.length, 2);
    assert.deepEqual(tab.texts('warning'), []);
    const security = JSON.parse(tab.state.storage[SECURITY]);
    assert.deepEqual(security.units, []);
    assert.deepEqual(
        security.failed.map((item) => [item.mid, item.reason]),
        [
            [CHILD.mid, 'Made-up settings failure.'],
            [PARENT.mid, 'Made-up settings failure.'],
        ],
    );
    // the Security Settings have no descriptions; the business rules keep theirs
    assert.equal('descriptions' in security, false);
    assert.ok(JSON.parse(tab.state.storage[RESULT]).descriptions.ExampleOff);
    // their tab says why, in place of a comparison
    const views = [...tab.panel().querySelectorAll(':scope .sfmc-ux-tools-rules-view')];
    assert.equal(views[2].hidden, false);
    views[2].click();
    await settle();
    assert.deepEqual(tab.texts('warning'), [
        `Not read: ${CHILD.name} (MID ${CHILD.mid}). Made-up settings failure.`,
        `Not read: ${PARENT.name} (MID ${PARENT.mid}). Made-up settings failure.`,
    ]);
});

test('a business unit fails as a whole only when both reads fail, each tab with its own reason', async () => {
    const tab = browser({
        securityError: 'Made-up settings failure.',
        brokenRules: new Set([PARENT.mid]),
    });
    await tab.prepare();
    await tab.start();
    await tab.follow();
    const rules = JSON.parse(tab.state.storage[RESULT]);
    assert.deepEqual(
        rules.units.map((unit) => unit.mid),
        [CHILD.mid],
    );
    assert.deepEqual(rules.failed, [
        { mid: PARENT.mid, name: PARENT.name, reason: 'Made-up rules failure.' },
    ]);
    const security = JSON.parse(tab.state.storage[SECURITY]).failed;
    assert.deepEqual(
        security.map((item) => [item.mid, item.reason]),
        [
            [PARENT.mid, 'Made-up settings failure.'],
            [CHILD.mid, 'Made-up settings failure.'],
        ],
    );
    assert.deepEqual(tab.texts('warning'), [
        `Not read: ${PARENT.name} (MID ${PARENT.mid}). Made-up rules failure.`,
    ]);
});

test('a part too large for the tab is said on its tab; the other part is kept', async () => {
    const tab = browser({ refuse: (key) => key === SECURITY });
    await tab.prepare();
    await tab.start();
    await tab.follow();
    assert.equal(tab.state.storage[SECURITY], undefined);
    assert.equal(JSON.parse(tab.state.storage[RESULT]).units.length, 2);
    // the business rules are shown, with no word of it
    assert.deepEqual(tab.texts('warning'), []);
    assert.deepEqual(tab.texts('view'), [
        'This business unit',
        'Business rules of all business units (2)',
        'Settings of all business units',
    ]);
    tab.panel().querySelectorAll(':scope .sfmc-ux-tools-rules-view')[2].click();
    await settle();
    assert.deepEqual(tab.texts('warning'), [
        'The settings of all business units are more than this browser tab can keep, so there is no comparison. The tab is back in the business unit you started in.',
    ]);
    // a new run is one click away, and starts nothing by itself
    tab.panel().querySelector(':scope .sfmc-ux-tools-rules-compare').click();
    await settle();
    assert.ok(tab.panel().querySelector('.sfmc-ux-tools-rules-start'));
});

test('a run too large for both comparisons says so once, over the page', async () => {
    const tab = browser({ refuse: (key) => key === RESULT || key === SECURITY });
    await tab.prepare();
    await tab.start();
    await tab.follow();
    assert.equal(tab.state.storage[RESULT], undefined);
    assert.equal(tab.state.storage[SECURITY], undefined);
    assert.match(
        tab.texts('warning').at(-1),
        /^The business rules and the settings of all business units are more than this browser tab can keep/u,
    );
});

test('the Cancel of the start step goes back to the business rules of this business unit', async () => {
    const tab = browser();
    await tab.prepare();
    tab.panel().querySelector('.sfmc-ux-tools-rules-back').click();
    await settle();
    assert.equal(tab.panel().getAttribute('open'), '');
    assert.equal(tab.texts('prepare-head').length, 0);
    assert.deepEqual(tab.state.gone, []);
});

test('the Cancel of an empty comparison tab goes back to the business rules and keeps the panel open', async () => {
    const tab = browser();
    tab.load();
    for (const view of ['all', 'security']) {
        tab.state.page.sfmcUxToolsBusinessRules.open(view);
        await settle();
        tab.panel().querySelector('.sfmc-ux-tools-rules-back').click();
        await settle();
        assert.equal(tab.panel().getAttribute('open'), '');
        const chosen = tab.panel().querySelector(':scope [role="tab"][aria-selected="true"]');
        assert.equal(chosen.dataset.view, 'one');
    }
});

test('all three tabs always show; an empty one shows the start of a run and starts nothing', async () => {
    const tab = browser();
    tab.load();
    // the entry is added once the language of the user is known
    await settle();
    const { page } = tab.state;
    page.document.querySelector('[data-sfmc-ux-tools-rules]').firstElementChild.click();
    await settle();
    const row = tab.panel().querySelector(':scope .sfmc-ux-tools-rules-views');
    const views = [...row.children];
    assert.equal(row.hidden, false);
    // no count while there is no result
    assert.deepEqual(
        views.map((view) => [view.textContent, view.hidden]),
        [
            ['This business unit', false],
            ['Business rules of all business units', false],
            ['Settings of all business units', false],
        ],
    );
    assert.ok(tab.panel().querySelector('.sfmc-ux-tools-rules-compare'));
    for (const index of [1, 2]) {
        views[index].click();
        await settle();
        assert.equal(views[index].getAttribute('aria-selected'), 'true');
        assert.equal(tab.texts('prepare-head').length, 1);
        assert.match(tab.texts('prepare-told')[0], /the business rules and the settings/u);
        assert.ok(tab.panel().querySelector('.sfmc-ux-tools-rules-start'));
    }
    assert.deepEqual(tab.state.gone, []);
    assert.equal(tab.state.securityReads, 0);
    // opened on it, as a link does
    tab.panel().close();
    page.sfmcUxToolsBusinessRules.open('all');
    await settle();
    assert.equal(views[1].getAttribute('aria-selected'), 'true');
    assert.ok(tab.panel().querySelector('.sfmc-ux-tools-rules-start'));
    assert.deepEqual(tab.state.gone, []);
});

test('the start of a run that is ready late does not replace the tab chosen meanwhile', async () => {
    const tab = browser();
    tab.load();
    // the entry is added once the language of the user is known
    await settle();
    const { page } = tab.state;
    page.document.querySelector('[data-sfmc-ux-tools-rules]').firstElementChild.click();
    await settle();
    const views = [...tab.panel().querySelector(':scope .sfmc-ux-tools-rules-views').children];
    views[1].click();
    views[0].click();
    await settle();
    assert.equal(tab.texts('prepare-head').length, 0);
    assert.ok(tab.panel().querySelector(':scope tbody'));
});

test('both comparisons stay while the tab is open: closing the panel drops neither, reopening reads nothing', async () => {
    const tab = browser();
    await tab.prepare();
    await tab.start();
    await tab.follow();
    const switched = tab.state.gone.length;
    const reads = tab.state.securityReads;
    const { page } = tab.state;
    tab.panel().querySelector(':scope .sfmc-ux-tools-rules-close').click();
    assert.equal(tab.panel().hasAttribute('open'), false);
    // from the menu entry: this business unit first, the two comparisons on their tabs
    const entry = page.document.querySelector('[data-sfmc-ux-tools-rules]');
    entry.querySelector(':scope a').click();
    await settle();
    const views = () => [...tab.panel().querySelectorAll(':scope .sfmc-ux-tools-rules-view')];
    assert.deepEqual(
        views().map((view) => [view.textContent, view.hidden]),
        [
            ['This business unit', false],
            ['Business rules of all business units (2)', false],
            ['Settings of all business units (2)', false],
        ],
    );
    views()[1].click();
    await settle();
    assert.match(tab.texts('compared')[0], /: 2 business units\.$/u);
    views()[2].click();
    await settle();
    assert.match(tab.texts('compared')[0], /: 2 business units\.$/u);
    assert.ok(tab.panel().querySelector(':scope tbody'));
    assert.equal(tab.texts('prepare-head').length, 0);
    // from the button on the Security Settings page: their tab, with no start step
    tab.panel().close();
    page.dispatchEvent(
        new page.MessageEvent('message', {
            data: { type: 'sfmc-ux-tools:security:compare' },
            origin: 'https://members.s7.exacttarget.com',
        }),
    );
    await settle();
    assert.equal(tab.panel().getAttribute('open'), '');
    assert.equal(
        tab.panel().querySelector(':scope [aria-selected="true"]').textContent,
        'Settings of all business units (2)',
    );
    assert.match(tab.texts('compared')[0], /: 2 business units\.$/u);
    assert.equal(tab.texts('prepare-head').length, 0);
    // nothing was switched again; only the business unit the tab is in was read anew, once per
    // opening of the panel, for what may have changed in it
    assert.equal(tab.state.gone.length, switched);
    assert.equal(tab.state.securityReads, reads + 2);
    assert.ok(tab.state.page.sessionStorage.getItem(RESULT));
    assert.ok(tab.state.page.sessionStorage.getItem(SECURITY));
});

test('in German, the start, the overlay and the comparison are drawn in German', async () => {
    const tab = browser({ tabs: [{ tabId: 5, title: 'Content Builder' }], language: 'de-DE' });
    await tab.prepare();
    assert.match(tab.texts('warning')[0], /^In diesem Browser ist 1 weiterer Marketing Cloud-Tab/u);
    assert.equal(
        tab.texts('access')[0],
        'Nur Business Units, auf die Ihr Benutzer Zugriff hat, können verglichen werden: SFMC UX Tools kann die Business Rules und die Einstellungen der anderen nicht lesen, in diesem Konto sind das 1.',
    );
    assert.deepEqual(tab.texts('go'), ['Zum Tab wechseln']);
    assert.deepEqual(tab.texts('start'), ['Starten']);
    await tab.start();
    // the overlay, with the name of the extension on its icon
    const overlay = tab.state.page.document.querySelector('dialog.sfmc-ux-tools-rules-run');
    assert.match(
        overlay.querySelector('h2').textContent,
        /Business Rules und Einstellungen aller Business Units werden verglichen$/u,
    );
    assert.match(overlay.querySelector(':scope h2 img').title, /^SFMC UX Tools: vergleicht /u);
    assert.match(
        tab.texts('run-progress')[0],
        /^Business Unit 2 von 2: Made-up Parent \(MID 100000001\)$/u,
    );
    assert.match(tab.texts('run-time')[0], /^Bisherige Dauer: /u);
    await tab.follow();
    assert.deepEqual(tab.texts('view'), [
        'Diese Business Unit',
        'Business Rules aller Business Units (2)',
        'Einstellungen aller Business Units (2)',
    ]);
    assert.match(tab.texts('kept')[0], /^Wird nur in diesem Browser-Tab behalten/u);
    assert.equal(tab.texts('only')[0].trim(), 'Nur Unterschiede anzeigen');
    assert.match(tab.panel().querySelector(':scope tbody').textContent, /nicht gesendet/u);
    const marked = tab.panel().querySelector(':scope tbody .sfmc-ux-tools-rules-differs');
    assert.equal(
        marked.title,
        'Die Business Units unterscheiden sich hier, und kein Wert gilt für die Mehrheit',
    );
});
