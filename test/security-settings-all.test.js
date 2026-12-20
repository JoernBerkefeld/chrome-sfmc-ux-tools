import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
const scripts = [
    'csv.js',
    'business-rules-map.js',
    'business-rules.js',
    'all-bus-run.js',
    'business-rules-all.js',
    'security-settings-all.js',
    'all-bus-both.js',
].map((file) => read(file));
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
const ORIGIN = 'https://mc.s7.exacttarget.com';
const MEMBERS = 'https://members.s7.exacttarget.com';
const COMPARE = 'sfmc-ux-tools:security:compare';
const READ = 'sfmc-ux-tools:security:read';
const VALUES = 'sfmc-ux-tools:security:values';
const READY = 'sfmc-ux-tools:security:ready';
// Marketing Cloud's own Init.aspx frame, which sets the session of the classic host
const MC_INIT = `${MEMBERS}/Init.aspx?hub=1&context=made-up`;
const OWN = 'iframe[data-sfmc-ux-tools="security-settings"]';
// one run reads the business rules and the Security Settings (all-bus-both.js), into the panel
// "Business Rules & Settings"
const RUN = 'sfmcUxToolsCompareRun';
const RESULT = 'sfmcUxToolsSecurityCompared';
const RULES = 'sfmcUxToolsRulesCompared';
const PANEL = 'dialog.sfmc-ux-tools-rules-panel';
const BR_API = '/cloud/fuelapi/internal/v1/access/businessrules';

// made-up business units and settings: no value here is a real one
const PARENT = { mid: '200000001', name: 'Made-up Parent', type: 'ENTERPRISE_2' };
const CHILD = { mid: '200000002', name: 'Made-up Child' };
const BROKEN = { mid: '200000003', name: 'Made-up Broken' };
const HIDDEN = { mid: '200000004', name: 'Made-up Hidden', hasAccess: false };
const UNITS = [PARENT, CHILD, BROKEN, HIDDEN];
const settings = (timeout, rows = []) => ({
    sections: [
        {
            id: 'SubHeaderSection',
            title: 'Session Settings',
            rows: [{ key: 'lblExampleTimeout', label: 'Example Timeout', value: timeout }],
        },
        {
            id: 'LoginSection',
            title: 'Login',
            rows: [{ key: 'lblExampleAttempts', label: 'Example Attempts', value: '5' }, ...rows],
        },
    ],
});
const ANSWERS = {
    [PARENT.mid]: {
        data: settings('30 minutes', [
            { key: 'lblExampleAllowlist', label: 'Example Allowlist', value: 'Made-up on' },
        ]),
    },
    [CHILD.mid]: { data: settings('45 minutes') },
    [BROKEN.mid]: { error: 'Made-up reason the page could not be read.' },
};
const reply = (body) => ({ ok: true, status: 200, json: async () => body });

// every page a test loaded; closed after it, which stops its timers
const pages = [];
afterEach(() => {
    for (const page of pages.splice(0)) {
        page.close();
    }
});

/**
 * One browser tab that shows the Marketing Cloud page, a session storage that survives its loads,
 * and a made-up Marketing Cloud behind it. Unless told otherwise, Marketing Cloud adds its own
 * Init.aspx frame shortly after the page has loaded, and that frame loads soon after. The frame of
 * the extension gets a made-up reader: it says it is ready and answers each request with the
 * settings of the business unit the session is in, unless told otherwise.
 *
 * @param {{isAnswering?: boolean, isAddingInit?: boolean, language?: string}} [options] whether the reader in the
 * extension's frame says it is ready and answers by itself, whether Marketing Cloud's
 * Init.aspx frame comes and loads by itself, and the language of the Marketing Cloud user, as its
 * page writes it
 * @returns {object} the tab and helpers
 */
function browser({ isAnswering = true, isAddingInit = true, language = 'en-US' } = {}) {
    const state = {
        current: CHILD.mid,
        storage: {},
        gone: [],
        followed: 0,
        asked: [],
        frames: [],
        // the extension's frames, as added
        added: [],
        // what Marketing Cloud's own frame was asked: must stay empty
        initAsked: [],
        // the requests the browser has a Resource Timing record of, by address
        timing: {},
    };

    /**
     * Loads the Marketing Cloud page in the tab.
     *
     * @returns {object} the page
     */
    function load() {
        const { window } = new JSDOM(
            `<!doctype html><html lang="${language}"><body></body></html>`,
            {
                runScripts: 'outside-only',
                url: `${ORIGIN}/cloud/`,
            },
        );
        for (const [key, value] of Object.entries(state.storage)) {
            window.sessionStorage.setItem(key, value);
        }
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
                onMessage: { addListener: () => {} },
                sendMessage: async () => ({ pages: [] }),
            },
        };
        window.fetch = async (url) => {
            if (url === 'chrome-extension://id/lang/de.json') {
                return { json: async () => german };
            }
            if (url.endsWith('/accounts/@current')) {
                return reply({ accountId: Number(state.current) });
            }
            if (url === BR_API) {
                // a made-up rule, for each business unit
                return reply({
                    exampleRule: { name: 'ExampleRule', data: 1, quality: '', description: '' },
                });
            }
            return reply({
                count: UNITS.length,
                items: UNITS.map((unit) => ({
                    accountId: Number(unit.mid),
                    name: unit.name,
                    accountType: unit.type ?? 'BUSINESS_UNIT',
                    hasAccess: unit.hasAccess ?? true,
                })),
            });
        };
        window.performance.getEntriesByName = (name) => state.timing[name] ?? [];
        /**
         * Adds Marketing Cloud's own Init.aspx frame to the page, not loaded yet.
         *
         * @returns {HTMLIFrameElement} the frame
         */
        state.addInit = () => {
            const init = window.document.createElement('iframe');
            init.src = MC_INIT;
            init.hidden = true;
            window.document.body.append(init);
            init.contentWindow.postMessage = (message, target) => {
                state.initAsked.push({ message, target });
            };
            return init;
        };
        /**
         * Sends a message to the page, as the newest members frame does unless told otherwise.
         *
         * @param {object} data the message
         * @param {{origin?: string, source?: object}} [from] who sends it
         */
        state.answer = (data, { origin = MEMBERS, source = state.frames.at(-1) } = {}) => {
            window.dispatchEvent(new window.MessageEvent('message', { data, origin, source }));
        };
        // the made-up reader in each members Init.aspx frame the page adds
        new window.MutationObserver((changes) => {
            const nodes = changes.flatMap((change) => [...change.addedNodes]);
            for (const added of nodes) {
                if (added.tagName !== 'IFRAME' || !added.matches(OWN)) {
                    continue;
                }
                const reader = added.contentWindow;
                state.added.push(added);
                state.frames.push(reader);
                reader.postMessage = (message, target) => {
                    state.asked.push({ message, target });
                    if (!isAnswering || message.type !== READ) {
                        return;
                    }
                    const answer = ANSWERS[state.current];
                    window.setTimeout(() => {
                        state.answer(
                            { type: VALUES, id: message.id, ...answer },
                            { source: reader },
                        );
                    }, 0);
                };
                if (isAnswering) {
                    window.setTimeout(() => state.answer({ type: READY }, { source: reader }), 0);
                }
            }
        }).observe(window.document.body, { childList: true, subtree: true });
        const keep = () => {
            state.storage = {};
            for (let index = 0; index < window.sessionStorage.length; index++) {
                const key = window.sessionStorage.key(index);
                state.storage[key] = window.sessionStorage.getItem(key);
            }
        };
        state.keep = keep;
        window.eval(textScript);
        for (const script of scripts) {
            window.eval(script);
        }
        // the switch itself: kept here, and followed by the test
        window.sfmcUxToolsAllBus.go = (address) => {
            keep();
            state.gone.push(address);
        };
        if (isAddingInit) {
            // added by Marketing Cloud's script after the page has loaded, as seen live
            window.setTimeout(() => {
                const init = state.addInit();
                window.setTimeout(() => {
                    // the browser keeps a record of the finished request, and the frame loads
                    state.timing[MC_INIT] = [{ responseEnd: 25 }];
                    init.dispatchEvent(new window.Event('load'));
                }, 0);
            }, 0);
        }
        state.page = window;
        pages.push(window);
        return window;
    }

    /**
     * Follows the switches the page asks for, until it asks for none.
     */
    async function follow() {
        await settle();
        while (state.gone.length > state.followed) {
            state.current = new URL(state.gone[state.followed]).searchParams.get('m');
            state.followed++;
            load();
            await settle();
        }
        state.keep();
    }

    const panel = () => state.page.document.querySelector(PANEL);
    return {
        state,
        load,
        follow,
        panel,
        mids: () => state.gone.map((address) => new URL(address).searchParams.get('m')),
        texts: (part) =>
            [...(panel()?.querySelectorAll(`.sfmc-ux-tools-rules-${part}`) ?? [])].map(
                (element) => element.textContent,
            ),
    };
}

const LOADED = 'sfmc-ux-tools:security:loaded';

/**
 * A tab that keeps a comparison of the parent and the child, both with 30 minutes, while the
 * child, which the tab is in, has 45 by now.
 *
 * @returns {object} the tab, loaded
 */
async function keptOld() {
    const tab = browser();
    tab.state.storage[RESULT] = JSON.stringify({
        at: '2026-01-02T03:04:05.000Z',
        isHome: true,
        start: CHILD,
        units: [PARENT, CHILD],
        results: { [PARENT.mid]: settings('30 minutes'), [CHILD.mid]: settings('30 minutes') },
        failed: [],
    });
    tab.load();
    await settle();
    return tab;
}
const keptNow = (tab) => JSON.parse(tab.state.page.sessionStorage.getItem(RESULT));

test('a settings page that loads inside Setup has the open business unit read again into the comparison', async () => {
    const tab = await keptOld();
    // only the members host of the stack is heard
    tab.state.answer({ type: LOADED }, { origin: 'https://evil.example.com' });
    await settle();
    assert.equal(tab.state.asked.length, 0);
    assert.equal(keptNow(tab).updated, undefined);

    tab.state.answer({ type: LOADED });
    await settle();
    const kept = keptNow(tab);
    assert.deepEqual(kept.results[CHILD.mid], settings('45 minutes'));
    assert.deepEqual(kept.results[PARENT.mid], settings('30 minutes'));
    assert.deepEqual(Object.keys(kept.updated), [CHILD.mid]);
    // nothing was switched, and no panel opened
    assert.equal(tab.state.gone.length, 0);
    assert.equal(tab.panel(), null);

    // what is the same as kept is not marked anew
    const { updated } = kept;
    tab.state.answer({ type: LOADED });
    await settle();
    assert.deepEqual(keptNow(tab).updated, updated);

    // the panel says which business unit was read again
    tab.state.answer({ type: COMPARE });
    await settle();
    assert.match(tab.texts('kept')[0], /^Read again since, after a change: Made-up Child \(/u);
});

test('opening the panel reads the open business unit again, and the table on show follows', async () => {
    const tab = await keptOld();
    tab.state.answer({ type: COMPARE });
    await settle();
    assert.deepEqual(keptNow(tab).results[CHILD.mid], settings('45 minutes'));
    assert.match(tab.panel().querySelector(':scope tbody').textContent, /45 minutes/u);
    assert.match(tab.texts('kept')[0], /Made-up Child/u);
});

test('nothing is read again for a business unit that is not compared, and a read in part changes nothing', async () => {
    const away = await keptOld();
    away.state.current = '999999';
    away.state.answer({ type: LOADED });
    await settle();
    assert.equal(away.state.asked.length, 0);
    assert.equal(keptNow(away).updated, undefined);

    const tab = await keptOld();
    const whole = ANSWERS[CHILD.mid];
    ANSWERS[CHILD.mid] = {
        data: { ...settings('45 minutes'), accountError: 'Made-up reason.' },
    };
    try {
        tab.state.answer({ type: LOADED });
        await settle();
    } finally {
        ANSWERS[CHILD.mid] = whole;
    }
    assert.deepEqual(keptNow(tab).results[CHILD.mid], settings('30 minutes'));
});

test('the compare message opens the prepare block only from the members host of the stack', async () => {
    const tab = browser();
    tab.load();
    await settle();
    // another stack, another host, and a message of another kind are all ignored
    tab.state.answer({ type: COMPARE }, { origin: 'https://members.s4.exacttarget.com' });
    tab.state.answer({ type: COMPARE }, { origin: 'https://evil.example.com' });
    tab.state.answer({ type: 'sfmc-ux-tools:other' });
    await settle();
    assert.equal(tab.panel(), null);

    tab.state.answer({ type: COMPARE });
    await settle();
    assert.equal(tab.panel().getAttribute('open'), '');
    assert.equal(tab.panel().querySelector(':scope h2').textContent, 'Business Rules & Settings');
    assert.match(
        tab.panel().querySelector(':scope .sfmc-ux-tools-rules-made-by').textContent,
        /SFMC UX Tools/u,
    );
    assert.match(
        tab.texts('prepare-told')[0],
        /reads the business rules and the settings of each of the 3 business units/u,
    );
    // nothing was read and nothing switched before Start
    assert.deepEqual(tab.state.asked, []);
    assert.deepEqual(tab.state.gone, []);
    assert.equal(tab.state.storage[RUN], undefined);
});

test('read adds one hidden frame of its own and removes it once answered', async () => {
    const tab = browser();
    const page = tab.load();
    await settle();
    const [init] = page.document.querySelectorAll('iframe');
    assert.equal(init.src, MC_INIT);
    assert.equal(page.document.querySelector(OWN), null);
    assert.deepEqual(await page.sfmcUxToolsSecuritySettingsAll.read(), ANSWERS[CHILD.mid].data);
    const [frame] = tab.state.added;
    assert.equal(tab.state.added.length, 1);
    assert.equal(frame.hidden, true);
    assert.equal(frame.dataset.sfmcUxTools, 'security-settings');
    assert.equal(frame.src, `${MEMBERS}/Init.aspx`);
    assert.equal(frame.isConnected, false);
    assert.equal(page.document.querySelector(OWN), null);
    assert.equal(tab.state.asked.length, 1);
    const [{ message, target }] = tab.state.asked;
    assert.equal(message.type, READ);
    assert.equal(target, MEMBERS);
    // Marketing Cloud's own frame stays, and is never asked
    assert.ok(init.isConnected);
    assert.deepEqual(tab.state.initAsked, []);
});

test("read adds no frame of its own before Marketing Cloud's Init.aspx frame has loaded", async () => {
    const tab = browser({ isAddingInit: false });
    const page = tab.load();
    const init = tab.state.addInit();
    const reading = page.sfmcUxToolsSecuritySettingsAll.read();
    await settle();
    assert.deepEqual(tab.state.added, []);
    init.dispatchEvent(new page.Event('load'));
    assert.equal((await reading).sections.length, 2);
    assert.equal(tab.state.added.length, 1);
    assert.deepEqual(tab.state.initAsked, []);
});

test("read adds its frame at once when Marketing Cloud's Init.aspx frame loaded before", async () => {
    const tab = browser({ isAddingInit: false });
    const page = tab.load();
    tab.state.timing[MC_INIT] = [{ responseEnd: 12.5 }];
    tab.state.addInit();
    const reading = page.sfmcUxToolsSecuritySettingsAll.read();
    await tick();
    // no load event: the record of the finished request is enough
    assert.equal(tab.state.added.length, 1);
    assert.equal((await reading).sections.length, 2);
    assert.deepEqual(tab.state.initAsked, []);
});

test("an unfinished record of Marketing Cloud's Init.aspx frame is no load", async () => {
    const tab = browser({ isAddingInit: false });
    const page = tab.load();
    tab.state.timing[MC_INIT] = [{ responseEnd: 0 }];
    const init = tab.state.addInit();
    const reading = page.sfmcUxToolsSecuritySettingsAll.read();
    await tick();
    assert.deepEqual(tab.state.added, []);
    init.dispatchEvent(new page.Event('load'));
    assert.equal((await reading).sections.length, 2);
    assert.equal(tab.state.added.length, 1);
    assert.deepEqual(tab.state.initAsked, []);
});

test('read waits for the Init.aspx frame that Marketing Cloud adds later', async () => {
    const tab = browser({ isAddingInit: false });
    const page = tab.load();
    const reading = page.sfmcUxToolsSecuritySettingsAll.read();
    await settle();
    assert.deepEqual(tab.state.added, []);
    const init = tab.state.addInit();
    await settle();
    // there, but not loaded yet
    assert.deepEqual(tab.state.added, []);
    init.dispatchEvent(new page.Event('load'));
    assert.equal((await reading).sections.length, 2);
    assert.equal(tab.state.added.length, 1);
    assert.deepEqual(tab.state.initAsked, []);
});

test('read asks only once the reader in its own frame says it is ready', async () => {
    const tab = browser({ isAnswering: false });
    const page = tab.load();
    const reading = page.sfmcUxToolsSecuritySettingsAll.read();
    await settle();
    assert.deepEqual(tab.state.asked, []);
    // a ready message from another origin or another window does not count
    tab.state.answer({ type: READY }, { origin: 'https://members.s4.exacttarget.com' });
    tab.state.answer({ type: READY }, { source: page });
    await settle();
    assert.deepEqual(tab.state.asked, []);
    tab.state.answer({ type: READY });
    await settle();
    assert.equal(tab.state.asked.length, 1);
    const [{ message, target }] = tab.state.asked;
    assert.equal(message.type, READ);
    assert.equal(target, MEMBERS);
    tab.state.answer({ type: VALUES, id: message.id, data: settings('1 minute') });
    assert.equal((await reading).sections.length, 2);
});

test('read takes only the answer with its own id from its own frame', async () => {
    const tab = browser({ isAnswering: false });
    const page = tab.load();
    let said;
    const reading = (async () => {
        said = { data: await page.sfmcUxToolsSecuritySettingsAll.read() };
    })();
    await settle();
    tab.state.answer({ type: READY });
    await settle();
    const { id } = tab.state.asked[0].message;
    const data = settings('15 minutes');
    // another origin, another window, another request: none of them counts
    tab.state.answer({ type: VALUES, id, data }, { origin: 'https://members.s4.exacttarget.com' });
    tab.state.answer({ type: VALUES, id, data }, { source: page });
    tab.state.answer({ type: VALUES, id: `${id}-other`, data });
    await settle();
    assert.equal(said, undefined);
    assert.equal(page.document.querySelectorAll(OWN).length, 1);
    tab.state.answer({ type: VALUES, id, data });
    await reading;
    assert.deepEqual(said, { data });
    assert.equal(page.document.querySelector(OWN), null);
});

test('read rejects an error answer with its reason, and an answer without sections', async () => {
    const tab = browser({ isAnswering: false });
    const page = tab.load();
    const answered = async (body) => {
        const reading = page.sfmcUxToolsSecuritySettingsAll.read();
        await settle();
        tab.state.answer({ type: READY });
        await settle();
        tab.state.answer({ type: VALUES, id: tab.state.asked.at(-1).message.id, ...body });
        return reading;
    };
    await assert.rejects(answered({ error: 'Made-up failure.' }), /^Error: Made-up failure\.$/u);
    assert.equal(page.document.querySelector(OWN), null);
    await assert.rejects(
        answered({ data: { sections: [] } }),
        /could not be read in this business unit/u,
    );
    await assert.rejects(answered({}), /could not be read in this business unit/u);
    assert.equal(page.document.querySelector(OWN), null);
});

test('read asks again when its frame says it is ready again, and takes the first answer', async () => {
    const tab = browser({ isAnswering: false });
    const page = tab.load();
    const reading = page.sfmcUxToolsSecuritySettingsAll.read();
    await settle();
    tab.state.answer({ type: READY });
    await settle();
    const { id } = tab.state.asked[0].message;
    // the frame loaded again: the same request goes once more
    tab.state.answer({ type: READY });
    await settle();
    assert.equal(tab.state.asked.length, 2);
    assert.deepEqual(structuredClone(tab.state.asked[1]), {
        message: { type: READ, id },
        target: MEMBERS,
    });
    const first = settings('5 minutes');
    tab.state.answer({ type: VALUES, id, data: first });
    tab.state.answer({ type: VALUES, id, data: settings('6 minutes') });
    assert.deepEqual(await reading, first);
    // once answered, a ready message asks nothing more
    tab.state.answer({ type: READY });
    await settle();
    assert.equal(tab.state.asked.length, 2);
});

test('a run reads each business unit, names the one that failed, and marks what differs', async () => {
    const tab = browser();
    tab.load();
    await settle();
    tab.state.answer({ type: COMPARE });
    await settle();
    tab.panel().querySelector('.sfmc-ux-tools-rules-start').click();
    await tab.follow();
    // the business unit the user is in is read without a switch; the one without access never
    assert.deepEqual(tab.mids(), [PARENT.mid, BROKEN.mid, CHILD.mid]);
    assert.equal(tab.state.current, CHILD.mid);
    assert.equal(tab.state.storage[RUN], undefined);
    assert.ok(tab.state.storage[RESULT]);
    // the same run read the business rules, of all three: only the Security Settings failed in one
    assert.equal(JSON.parse(tab.state.storage[RULES]).units.length, 3);
    assert.deepEqual(JSON.parse(tab.state.storage[RULES]).failed, []);
    assert.equal(tab.panel().getAttribute('open'), '');
    // the panel opens on the tab it was started from
    const selected = tab.panel().querySelector(':scope [aria-selected="true"]');
    assert.equal(selected.textContent, 'Settings of all business units (2)');
    assert.match(tab.texts('compared')[0], /: 2 business units\.$/u);
    assert.deepEqual(tab.texts('warning'), [
        `Not read: ${BROKEN.name} (MID ${BROKEN.mid}). Made-up reason the page could not be read.`,
    ]);
    assert.ok(
        tab
            .texts('about')
            .includes(
                'The same value in two business units does not show that one inherits it from the other.',
            ),
    );
    assert.deepEqual(tab.texts('kept'), [
        'Kept only in this browser tab, until you close it. SFMC UX Tools stores it nowhere else.',
    ]);
    // the parent first, the business unit the user is in marked
    const heads = [...tab.panel().querySelectorAll(':scope thead th.sfmc-ux-tools-rules-unit')];
    assert.deepEqual(
        heads.map((head) => head.firstChild.textContent),
        [PARENT.name, CHILD.name],
    );
    assert.ok(heads[1].classList.contains('sfmc-ux-tools-rules-here'));
    // only the settings that differ, at first, each under its section
    const rows = () =>
        [...tab.panel().querySelectorAll(':scope tbody tr')].map((row) =>
            [...row.children].map((cell) => cell.textContent),
        );
    assert.deepEqual(rows(), [
        ['Session Settings'],
        ['Example Timeout', '30 minutes', '45 minutes'],
        ['Login'],
        ['Example Allowlist', 'Made-up on', 'not shown'],
    ]);
    const notShown = tab.panel().querySelector(':scope tbody .sfmc-ux-tools-rules-not-sent');
    assert.equal(notShown.textContent, 'not shown');
    assert.ok(notShown.classList.contains('sfmc-ux-tools-rules-differs'));
    // two business units that do not agree: no value is held by most, so both are marked
    const timeout = tab.panel().querySelectorAll(':scope tbody tr')[1];
    const marked = timeout.querySelectorAll('.sfmc-ux-tools-rules-differs');
    assert.equal(marked.length, 2);
    assert.match(marked[0].title, /no value is held by most of them/u);

    const only = tab.panel().querySelector(':scope .sfmc-ux-tools-rules-only input');
    assert.equal(only.checked, true);
    only.checked = false;
    only.dispatchEvent(new tab.state.page.Event('change'));
    assert.deepEqual(rows()[3], ['Example Attempts', '5', '5']);
    assert.equal(rows()[3].length, 3);
    assert.equal(
        tab
            .panel()
            .querySelectorAll(':scope tbody tr')[3]
            .querySelector('.sfmc-ux-tools-rules-differs'),
        null,
    );
    const search = tab.panel().querySelector('.sfmc-ux-tools-rules-search');
    search.value = 'allowlist';
    search.dispatchEvent(new tab.state.page.Event('input'));
    assert.deepEqual(rows(), [['Login'], ['Example Allowlist', 'Made-up on', 'not shown']]);

    // the comparison opens again from the button while it is kept; "Read again" goes back
    tab.panel().close();
    tab.state.answer({ type: COMPARE });
    await settle();
    assert.equal(tab.texts('compared').length, 1);
    tab.panel().querySelector('.sfmc-ux-tools-rules-compare').click();
    await settle();
    assert.equal(tab.texts('prepare-head').length, 1);
});

test('the CSV of the comparison has the section, the setting and one column per business unit', async () => {
    const tab = browser();
    tab.load();
    await settle();
    tab.state.answer({ type: COMPARE });
    await settle();
    tab.panel().querySelector('.sfmc-ux-tools-rules-start').click();
    await tab.follow();
    const saved = [];
    tab.state.page.sfmcUxToolsCsv.save = (name, columns, rows) => {
        saved.push({ name, columns: [...columns], rows: [...rows] });
    };
    tab.panel().querySelector('.sfmc-ux-tools-rules-download').click();
    const [{ name, columns, rows }] = saved;
    assert.match(name, /^security-settings-all-bus-200000001-\d{4}-\d{2}-\d{2}\.csv$/u);
    assert.deepEqual(
        columns.map((column) => String(column.title)),
        ['Section', 'Setting', `${PARENT.mid}\n${PARENT.name}`, `${CHILD.mid}\n${CHILD.name}`],
    );
    assert.deepEqual(
        rows.map((row) => columns.map((column) => String(column.value(row)))),
        [
            ['Session Settings', 'Example Timeout', '30 minutes', '45 minutes'],
            ['Login', 'Example Allowlist', 'Made-up on', 'not shown'],
        ],
    );
});

// made-up business units for the Login IP Allowlist: the addresses are from the ranges reserved
// for documentation
const OWN_LIST = 'Example business unit level';
const ENTERPRISE = 'Example enterprise level';
const sourced = (value) =>
    settings('30 minutes', [
        { key: 'lblMemberIpWhitelistSource', label: 'IP Allowlisting List Source', value },
    ]);
const ALLOWLIST_UNITS = [
    { mid: '300000001', name: 'Made-up Many' },
    { mid: '300000002', name: 'Made-up None' },
    { mid: '300000003', name: 'Made-up Enterprise' },
    { mid: '300000004', name: 'Made-up Error' },
    { mid: '300000005', name: 'Made-up No Source' },
];
const ALLOWLIST_RESULTS = {
    300000001: {
        ...sourced(OWN_LIST),
        allowlist: {
            entries: [
                {
                    start: '203.0.113.10',
                    end: '203.0.113.20',
                    description: 'Made-up lab',
                    source: 'Any',
                },
                {
                    start: '192.0.2.10',
                    end: '192.0.2.10',
                    description: '',
                    source: 'User interface',
                },
                {
                    start: '192.0.2.9',
                    end: '192.0.2.9',
                    description: 'Made-up office',
                    source: 'API calls',
                },
            ],
            total: 5,
        },
    },
    300000002: { ...sourced(OWN_LIST), allowlist: { entries: [], total: 0 } },
    300000003: {
        ...sourced(ENTERPRISE),
        allowlist: {
            entries: [{ start: '198.51.100.1', end: '198.51.100.1', description: '', source: '' }],
            total: 1,
        },
    },
    300000004: {
        ...sourced(OWN_LIST),
        allowlistError: 'The Login IP Allowlist could not be read in this business unit.',
    },
    300000005: {
        ...settings('30 minutes'),
        allowlist: {
            entries: [{ start: '198.51.100.7', end: '198.51.100.8', description: '', source: '' }],
            total: 1,
        },
    },
};
// where an entry applies, short: Any → API+GUI, User interface → GUI, API calls → API
const MANY = [
    '192.0.2.9 – 192.0.2.9 (API) Made-up office',
    '192.0.2.10 – 192.0.2.10 (GUI)',
    '203.0.113.10 – 203.0.113.20 (API+GUI) Made-up lab',
    'Only 3 of 5 entries could be read.',
];

/**
 * Opens a kept comparison of the made-up business units for the Login IP Allowlist.
 *
 * @returns {Promise.<object>} the tab
 */
async function keptAllowlist() {
    const tab = browser();
    tab.state.storage[RESULT] = JSON.stringify({
        at: '2026-01-02T03:04:05.000Z',
        isHome: true,
        start: ALLOWLIST_UNITS[0],
        units: ALLOWLIST_UNITS,
        results: ALLOWLIST_RESULTS,
        failed: [],
    });
    tab.load();
    await settle();
    tab.state.answer({ type: COMPARE });
    await settle();
    return tab;
}

test('the Login IP Allowlist comes after the settings, only where the business unit uses its own list', async () => {
    const tab = await keptAllowlist();
    const search = tab.panel().querySelector('.sfmc-ux-tools-rules-search');
    search.value = 'entries';
    search.dispatchEvent(new tab.state.page.Event('input'));
    const rows = [...tab.panel().querySelectorAll(':scope tbody tr')];
    assert.deepEqual(
        rows.map((row) => [...row.children].map((cell) => cell.textContent)),
        [
            ['Login'],
            [
                'Login IP Allowlist',
                // an empty line between entries
                MANY.join('\n\n'),
                'No entries',
                'Uses the enterprise list',
                'The Login IP Allowlist could not be read in this business unit.',
                '198.51.100.7 – 198.51.100.8',
            ],
        ],
    );
    const cells = [...rows[1].querySelectorAll('td')].slice(1);
    // the enterprise list in grey, as "not shown"; one entry per line
    assert.deepEqual(
        cells.map((cell) => cell.classList.contains('sfmc-ux-tools-rules-not-sent')),
        [false, false, true, false, false],
    );
    assert.deepEqual(
        cells.map((cell) => cell.classList.contains('sfmc-ux-tools-rules-lines')),
        [true, false, false, false, false],
    );
    // the description someone gave an entry is grey, after its range
    assert.deepEqual(
        [...cells[0].querySelectorAll('.sfmc-ux-tools-rules-note-text')].map(
            (note) => note.textContent,
        ),
        ['Made-up office', 'Made-up lab'],
    );
    // all differ: every cell is marked
    assert.equal(cells.filter((cell) => cell.matches('.sfmc-ux-tools-rules-differs')).length, 5);
    // the search finds the entries too
    search.value = 'made-up lab';
    search.dispatchEvent(new tab.state.page.Event('input'));
    assert.equal(tab.panel().querySelectorAll(':scope tbody tr').length, 2);
});

test('the Login IP Allowlist comes right under the setting that names the list in use', async () => {
    const tab = await keptAllowlist();
    const box = tab.panel().querySelector(':scope .sfmc-ux-tools-rules-only input');
    if (box.checked) {
        box.click();
    }
    const names = [...tab.panel().querySelectorAll(':scope tbody tr')].map(
        (row) => row.firstElementChild.textContent,
    );
    const source = names.indexOf('IP Allowlisting List Source');
    assert.ok(source > 0);
    assert.equal(names[source + 1], 'Login IP Allowlist');
    assert.equal(names.filter((name) => name === 'Login IP Allowlist').length, 1);
});

test('the same allowlist in most business units is not marked', async () => {
    const tab = browser();
    const same = { ...sourced(OWN_LIST), allowlist: { entries: [], total: 0 } };
    tab.state.storage[RESULT] = JSON.stringify({
        at: '2026-01-02T03:04:05.000Z',
        isHome: true,
        start: ALLOWLIST_UNITS[0],
        units: ALLOWLIST_UNITS.slice(0, 3),
        results: { 300000001: same, 300000002: same, 300000003: sourced(ENTERPRISE) },
        failed: [],
    });
    tab.load();
    await settle();
    tab.state.answer({ type: COMPARE });
    await settle();
    const row = [...tab.panel().querySelectorAll(':scope tbody tr')].at(-1);
    assert.deepEqual(
        [...row.children].map((cell) => [
            cell.textContent,
            cell.classList.contains('sfmc-ux-tools-rules-differs'),
        ]),
        [
            ['Login IP Allowlist', false],
            ['No entries', false],
            ['No entries', false],
            ['Uses the enterprise list', true],
        ],
    );
});

// every business unit names the enterprise list, the top parent too
const enterpriseLevel = (start) => ({
    ...sourced(ENTERPRISE),
    allowlist: { entries: [{ start, end: start, description: '', source: 'Any' }], total: 1 },
});

test('the top parent shows its own Login IP Allowlist, which is the enterprise list', async () => {
    const tab = browser();
    tab.state.storage[RESULT] = JSON.stringify({
        at: '2026-01-02T03:04:05.000Z',
        isHome: true,
        start: ALLOWLIST_UNITS[1],
        enterprise: ALLOWLIST_UNITS[0].mid,
        units: ALLOWLIST_UNITS.slice(0, 2),
        results: {
            300000001: enterpriseLevel('192.0.2.1'),
            300000002: enterpriseLevel('192.0.2.2'),
        },
        failed: [],
    });
    tab.load();
    await settle();
    tab.state.answer({ type: COMPARE });
    await settle();
    const row = [...tab.panel().querySelectorAll(':scope tbody tr')].at(-1);
    assert.deepEqual(
        [...row.children].map((cell) => [
            cell.textContent,
            cell.classList.contains('sfmc-ux-tools-rules-not-sent'),
        ]),
        [
            ['Login IP Allowlist', false],
            ['192.0.2.1 – 192.0.2.1 (API+GUI)', false],
            // its own list does not apply
            ['Uses the enterprise list', true],
        ],
    );
    // the setting that names the list stays above it, although all business units have the same
    assert.equal(row.previousElementSibling.firstChild.textContent, 'IP Allowlisting List Source');
    assert.equal(tab.panel().querySelector('input[type="checkbox"]').checked, true);
});

test('the CSV has the entries of the Login IP Allowlist on one line', async () => {
    const tab = await keptAllowlist();
    const saved = [];
    tab.state.page.sfmcUxToolsCsv.save = (name, columns, rows) => {
        saved.push({ columns: [...columns], rows: [...rows] });
    };
    tab.panel().querySelector('.sfmc-ux-tools-rules-download').click();
    const [{ columns, rows }] = saved;
    assert.deepEqual(
        columns.map((column) => String(column.value(rows.at(-1)))),
        [
            'Login',
            'Login IP Allowlist',
            MANY.join('; '),
            'No entries',
            'Uses the enterprise list',
            'The Login IP Allowlist could not be read in this business unit.',
            '198.51.100.7 – 198.51.100.8',
        ],
    );
});

test('the Cancel of the start step closes the panel while no comparison of the Security Settings is kept', async () => {
    const tab = browser();
    tab.load();
    await settle();
    tab.state.answer({ type: COMPARE });
    await settle();
    tab.panel().querySelector('.sfmc-ux-tools-rules-back').click();
    await settle();
    assert.equal(tab.panel().hasAttribute('open'), false);
    assert.deepEqual(tab.state.gone, []);
});

test('the Security Settings tab shows when the panel opens on it with only the business rules kept', async () => {
    const tab = browser();
    tab.load();
    await settle();
    tab.state.answer({ type: COMPARE });
    await settle();
    tab.panel().querySelector('.sfmc-ux-tools-rules-start').click();
    await tab.follow();
    // only the comparison of the business rules is kept, and the page was reloaded
    delete tab.state.storage[RESULT];
    tab.load();
    await settle();
    tab.state.answer({ type: COMPARE });
    await settle();
    const selected = tab.panel().querySelector(':scope [role="tab"][aria-selected="true"]');
    assert.equal(selected.dataset.view, 'security');
    assert.equal(selected.hidden, false);
    // its start step shows: nothing is read before Start
    assert.ok(tab.panel().querySelector('.sfmc-ux-tools-rules-start'));
});

test('the Account Settings follow the Security Settings, and say why where they could not be read', async () => {
    const tab = browser();
    // the tab is in a business unit that is not compared, so nothing of it is read again
    tab.state.current = '999999';
    const withAccount = {
        ...settings('30 minutes'),
        sections: [
            ...settings('30 minutes').sections,
            {
                id: 'account-SubHeaderSection',
                title: 'General Settings',
                rows: [{ key: 'lblTimeZone', label: 'Time Zone', value: '(GMT) Made-up' }],
            },
        ],
    };
    tab.state.storage[RESULT] = JSON.stringify({
        at: '2026-01-02T03:04:05.000Z',
        isHome: true,
        start: PARENT,
        units: [PARENT, CHILD, BROKEN],
        results: {
            [PARENT.mid]: withAccount,
            [CHILD.mid]: withAccount,
            [BROKEN.mid]: {
                ...settings('30 minutes'),
                accountError: 'Account Settings could not be read in this business unit.',
            },
        },
        failed: [],
    });
    tab.load();
    await settle();
    tab.state.answer({ type: COMPARE });
    await settle();
    const rows = [...tab.panel().querySelectorAll(':scope tbody tr')].map((row) =>
        [...row.children].map((cell) => cell.textContent),
    );
    assert.deepEqual(rows.at(-2), ['General Settings']);
    assert.deepEqual(rows.at(-1), [
        'Time Zone',
        '(GMT) Made-up',
        '(GMT) Made-up',
        'Account Settings could not be read in this business unit.',
    ]);
});

test('one line says why where no business unit had its Account Settings read', async () => {
    const tab = browser();
    // the tab is in a business unit that is not compared, so nothing of it is read again
    tab.state.current = '999999';
    const failed = {
        ...settings('30 minutes'),
        accountError:
            'Account Settings could not be read: Marketing Cloud answered with status 403.',
    };
    tab.state.storage[RESULT] = JSON.stringify({
        at: '2026-01-02T03:04:05.000Z',
        isHome: true,
        start: PARENT,
        units: [PARENT, CHILD],
        results: { [PARENT.mid]: failed, [CHILD.mid]: failed },
        failed: [],
    });
    tab.load();
    await settle();
    tab.state.answer({ type: COMPARE });
    await settle();
    const box = tab.panel().querySelector(':scope .sfmc-ux-tools-rules-only input');
    if (box.checked) {
        box.click();
    }
    const rows = [...tab.panel().querySelectorAll(':scope tbody tr')].map((row) =>
        [...row.children].map((cell) => cell.textContent),
    );
    assert.deepEqual(rows.slice(-2), [
        ['Account Settings'],
        ['Account Settings', failed.accountError, failed.accountError],
    ]);
});

test('in German, the comparison of the settings is drawn in German', async () => {
    const tab = browser({ language: 'de-DE' });
    tab.load();
    await settle();
    tab.state.answer({ type: COMPARE });
    await settle();
    tab.panel().querySelector('.sfmc-ux-tools-rules-start').click();
    await tab.follow();
    const selected = tab.panel().querySelector(':scope [aria-selected="true"]');
    assert.equal(selected.textContent, 'Einstellungen aller Business Units (2)');
    assert.match(tab.texts('compared')[0], /^Gelesen am .*: 2 Business Units\.$/u);
    assert.deepEqual(tab.texts('warning'), [
        `Nicht gelesen: ${BROKEN.name} (MID ${BROKEN.mid}). Made-up reason the page could not be read.`,
    ]);
    // what Marketing Cloud's pages say stays as it is; what the extension says is German
    const rows = [...tab.panel().querySelectorAll(':scope tbody tr')].map((row) =>
        [...row.children].map((cell) => cell.textContent),
    );
    assert.deepEqual(rows.at(-1), ['Example Allowlist', 'Made-up on', 'nicht angezeigt']);
    assert.equal(tab.texts('count')[0], '2 von 3 Einstellungen');
    assert.equal(
        tab.panel().querySelector('.sfmc-ux-tools-rules-search').placeholder,
        'Einstellungen und Werte durchsuchen',
    );
});
