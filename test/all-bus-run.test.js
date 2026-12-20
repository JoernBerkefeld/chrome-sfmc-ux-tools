import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

// the parts of the run engine that the tests of business-rules-all.js do not reach: more than one
// kind of comparison on one page
const read = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
const engineScript = read('all-bus-run.js');
const backgroundScript = read('background.js');
// the texts, as the build ships them: the first script of the manifest entry
const textScript = readFileSync(new URL('../dist/extension/text.js', import.meta.url), 'utf8');
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const settle = async () => {
    for (let index = 0; index < 20; index++) {
        await tick();
    }
};
const EXTENSION = 'extension-id';
const ORIGIN = 'https://mc.s7.exacttarget.com';
const STATE = 'sfmc-ux-tools:mc-run:state';
const ASK = 'sfmc-ux-tools:mc-run:ask';
const PARENT = { mid: '100000001', name: 'Made-up Parent' };
const CHILD = { mid: '100000002', name: 'Made-up Child' };

const pages = [];
afterEach(() => {
    for (const page of pages.splice(0)) {
        page.close();
    }
});

/**
 * A made-up view that compares all business units.
 *
 * @param {string} kind its kind
 * @returns {object} the view, and what was asked of it
 */
function view(kind) {
    const asked = { reads: 0, finished: [] };
    return {
        asked,
        client: {
            texts: {
                running: `Comparing ${kind}`,
                about: `compares ${kind}.`,
                otherTab: `Another tab is reading ${kind}.`,
                tooLarge: `Too large: ${kind}.`,
                what: kind,
            },
            keys: { run: `${kind}Run`, result: `${kind}Result` },
            read: async () => {
                asked.reads++;
                return { value: kind };
            },
            onFinished: (result) => {
                asked.finished.push(result);
            },
            onStartFailed: () => {},
        },
    };
}

/**
 * Loads the Marketing Cloud page with the engine and two views, session in the parent.
 *
 * @param {{storage?: object, other?: object}} [options] what the session storage holds, and the
 * run of another tab, as the background script answers it
 * @returns {object} the page, what it told, where it switched to, and the views
 */
function load({ storage = {}, other } = {}) {
    const { window } = new JSDOM('<!doctype html><html lang="en-US"><body></body>', {
        runScripts: 'outside-only',
        url: `${ORIGIN}/cloud/`,
    });
    pages.push(window);
    for (const [key, value] of Object.entries(storage)) {
        window.sessionStorage.setItem(key, JSON.stringify(value));
    }
    window.eval(`
        HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
        HTMLDialogElement.prototype.close = function () {
            this.removeAttribute('open');
            this.dispatchEvent(new Event('close'));
        };
    `);
    const told = [];
    const gone = [];
    window.chrome = {
        runtime: {
            id: EXTENSION,
            onMessage: { addListener: () => {} },
            sendMessage: async (message) => {
                told.push(structuredClone(message));
                return message.type === ASK ? { run: other } : {};
            },
        },
    };
    window.fetch = async () => ({
        ok: true,
        status: 200,
        json: async () => ({ accountId: Number(PARENT.mid) }),
    });
    // what business-rules.js lends to the views, made up
    window.sfmcUxToolsBusinessRules = {
        MADE_BY: 'SFMC UX Tools',
        make: (tag, name, text) => {
            const element = window.document.createElement(tag);
            if (name) {
                element.className = `made-${name}`;
            }
            if (text !== undefined) {
                element.textContent = text;
            }
            return element;
        },
        icon: (title) => {
            const element = window.document.createElement('span');
            element.title = title;
            return element;
        },
    };
    window.eval(textScript);
    window.eval(engineScript);
    window.sfmcUxToolsAllBus.go = (address) => {
        gone.push(address);
    };
    const first = view('first');
    const second = view('second');
    window.sfmcUxToolsAllBus.register('first', first.client);
    window.sfmcUxToolsAllBus.register('second', second.client);
    return { window, told, gone, first, second };
}

test('a run goes on only in its own kind, and tells the other tabs its kind', async () => {
    const run = {
        kind: 'second',
        start: CHILD,
        enterprise: PARENT.mid,
        units: [CHILD, PARENT],
        results: { [CHILD.mid]: { value: 'second' } },
        extra: {},
        failed: [],
        pending: PARENT.mid,
        isFinishing: false,
        since: new Date().toISOString(),
    };
    const page = load({ storage: { secondRun: run } });
    await settle();
    assert.equal(page.first.asked.reads, 0);
    assert.equal(page.second.asked.reads, 1);
    assert.equal(page.window.sessionStorage.getItem('firstRun'), null);
    const kept = JSON.parse(page.window.sessionStorage.getItem('secondRun'));
    assert.deepEqual(kept.results[PARENT.mid], { value: 'second' });
    assert.equal(kept.isFinishing, true);
    // all read: back to where it started
    assert.equal(new URL(page.gone.at(-1)).searchParams.get('m'), CHILD.mid);
    const states = page.told.filter((message) => message.type === STATE && message.state);
    assert.ok(states.length > 0);
    assert.ok(states.every((message) => message.state.kind === 'second'));
    // the overlay says what this kind compares
    const overlay = page.window.document.querySelector('dialog.made-run');
    assert.match(overlay.querySelector('h2').textContent, /Comparing second/u);
    // a page with a run of its own does not ask for another tab's run
    assert.equal(page.told.filter((message) => message.type === ASK).length, 0);
});

test('a tab blocked by another tab says what that tab compares, by its kind', async () => {
    const other = {
        tabId: 9,
        kind: 'second',
        done: 0,
        total: 2,
        name: PARENT.name,
        mid: PARENT.mid,
        isFinishing: false,
        since: new Date().toISOString(),
        start: CHILD,
    };
    const page = load({ other });
    await settle();
    const overlay = page.window.document.querySelector('dialog.made-run');
    const progress = overlay.querySelector(':scope .made-run-progress');
    assert.match(progress.textContent, /^Another tab is reading second\. Business unit 1 of 2/u);

    // a run without a kind is shown as the first view's
    const { kind, ...unkind } = other;
    assert.equal(kind, 'second');
    const old = load({ other: unkind });
    await settle();
    const shown = old.window.document.querySelector('dialog.made-run');
    assert.match(
        shown.querySelector(':scope .made-run-progress').textContent,
        /^Another tab is reading first\./u,
    );
});

test('the background script passes the kind of a run on to the other tabs', async () => {
    const listeners = [];
    const kept = {};
    const sent = [];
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
            query: async () => [{ id: 1 }, { id: 2 }],
            get: async (tabId) => ({ id: tabId, windowId: 1 }),
            onRemoved: { addListener: () => {} },
            sendMessage: async (tabId, message) => {
                sent.push(structuredClone({ tabId, message }));
            },
        },
    };
    vm.runInNewContext(backgroundScript, { chrome, URL });
    const sender = { id: EXTENSION, tab: { id: 2 }, frameId: 0, url: `${ORIGIN}/cloud/` };
    const state = {
        kind: 'second',
        done: 0,
        total: 2,
        name: PARENT.name,
        mid: PARENT.mid,
        isFinishing: false,
        since: '2026-01-02T03:04:05.000Z',
        start: CHILD,
    };
    listeners[0]({ type: STATE, state }, sender, () => {});
    await settle();
    assert.equal(kept.mcRun.kind, 'second');
    assert.equal(sent.find((item) => item.tabId === 1).message.run.kind, 'second');
    // a kind that is not text is dropped
    listeners[0]({ type: STATE, state: { ...state, kind: 3 } }, sender, () => {});
    await settle();
    assert.equal('kind' in kept.mcRun, false);
});

/**
 * A made-up view that keeps its comparison itself (save), and reads nothing.
 *
 * @param {object} window the page
 * @param {boolean} isSaving what its save answers
 * @returns {object} what was asked of it
 */
function saving(window, isSaving) {
    const { client, asked } = view('saving');
    asked.saved = [];
    window.sfmcUxToolsAllBus.register('saving', {
        ...client,
        read: async () => {
            const failure = new Error('Made-up both failed.');
            failure.parts = { one: 'Made-up one failed.', two: 'Made-up two failed.' };
            throw failure;
        },
        save: (result) => {
            asked.saved.push(result);
            return isSaving;
        },
    });
    return asked;
}

const savingRun = (overrides) => ({
    kind: 'saving',
    start: CHILD,
    enterprise: PARENT.mid,
    units: [CHILD, PARENT],
    results: { [CHILD.mid]: { value: 'saving' } },
    extra: {},
    failed: [],
    pending: PARENT.mid,
    isFinishing: false,
    since: new Date().toISOString(),
    ...overrides,
});

test('a failed read keeps why each part failed, when the view says so', async () => {
    const page = load({ storage: { savingRun: savingRun() } });
    saving(page.window, true);
    await settle();
    const kept = JSON.parse(page.window.sessionStorage.getItem('savingRun'));
    assert.deepEqual(kept.failed, [
        {
            mid: PARENT.mid,
            name: PARENT.name,
            reason: 'Made-up both failed.',
            parts: { one: 'Made-up one failed.', two: 'Made-up two failed.' },
        },
    ]);
});

test('a view with save keeps the comparison itself, in place of its result key', async () => {
    const finishing = savingRun({ start: PARENT, units: [PARENT, CHILD], isFinishing: true });
    const page = load({ storage: { savingRun: finishing } });
    const asked = saving(page.window, true);
    await settle();
    assert.equal(asked.saved.length, 1);
    assert.equal(asked.saved[0].isHome, true);
    assert.equal(asked.finished.length, 1);
    assert.equal(page.window.sessionStorage.getItem('savingResult'), null);
    assert.equal(page.window.sessionStorage.getItem('savingRun'), null);

    // nothing kept: the run says it was too large
    const refused = load({ storage: { savingRun: finishing } });
    const none = saving(refused.window, false);
    await settle();
    assert.equal(none.saved.length, 1);
    assert.equal(none.finished.length, 0);
    const overlay = refused.window.document.querySelector('dialog.made-run');
    assert.match(overlay.textContent, /Too large: saving\. The tab is back/u);

    // a run too large on the way: save is told with nothing
    const large = load({ storage: { savingRun: { ...finishing, isTooLarge: true } } });
    const told = saving(large.window, false);
    await settle();
    assert.deepEqual(told.saved, [undefined]);
});
