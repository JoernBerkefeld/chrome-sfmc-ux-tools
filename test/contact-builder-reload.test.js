import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const readScript = read('../src/contact-builder-read.js');
const script = read('../src/contact-builder-reload.js');
const pageScript = read('../src/contact-builder-reload-page.js');
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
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
const RENDER = 'sfmc-ux-tools:contact-builder:render';
const API = '/contactsmeta/fuelapi/data/v1/customobjects/';
const ONE = '0a1b2c3d-0000-4000-8000-00000000000a';
const TWO = '0a1b2c3d-0000-4000-8000-00000000000b';
const view = (name, count) =>
    `<div class="page-header-template"><div id="name" class="input-placard placard name"><input class="form-control placard-field input-md" type="text" value="${name}"></div></div><div class="row body"><div class="tab properties"><div id="information" class="well"><span id="row-count" class="text-xxl">${count}</span></div></div><div class="tab"><div class="repeater repeater-records"><div class="repeater-header"><div class="repeater-buttons"><div class="edit-de-grid-select"><button class="btn btn-default import">Import</button><button class="btn btn-default clear-record" disabled>Clear Record</button><button class="btn btn-primary clear-records">Clear Records</button></div></div></div></div></div></div>`;

/**
 * Runs the script in a Contact Builder page.
 *
 * @param {object} [options] how the page starts
 * @param {string} [options.hash] the route
 * @param {string} [options.html] the body
 * @param {string} [options.setting] the choice on the options page; none for the default
 * @param {Object.<string, unknown>} [options.answers] what the API answers, by id; a missing one fails
 * @param {object} [options.texts] the texts from germanTexts(); English by default
 * @returns {Promise.<object>} the window, its document and helpers
 */
async function page({
    hash = `#admin/data-extension/${ONE}/properties/`,
    html = view('Alpha', 3),
    setting,
    answers = { [ONE]: { name: 'Alpha', rowCount: 6 } },
    texts,
} = {}) {
    const { window } = new JSDOM(`<!doctype html><html><body>${html}</body></html>`, {
        runScripts: 'outside-only',
        url: `https://mc.s7.marketingcloudapps.com/contactsmeta/admin.html${hash}`,
    });
    const fetched = [];
    const listeners = [];
    let reads = 0;
    window.fetch = async (address, options) => {
        fetched.push(address);
        assert.equal(options.method, 'GET');
        assert.equal(options.credentials, 'same-origin');
        const id = address.slice(API.length);
        return Object.hasOwn(answers, id)
            ? { ok: true, json: async () => structuredClone(answers[id]) }
            : { ok: false, json: async () => ({}) };
    };
    window.chrome = {
        runtime: { getURL: (path) => `chrome-extension://extension-id/${path}` },
        storage: {
            sync: {
                get: async (defaults) => {
                    reads += 1;
                    return setting === undefined ? defaults : { contactBuilderCount: setting };
                },
            },
            onChanged: {
                addListener: (listener) => {
                    listeners.push(listener);
                },
            },
        },
    };
    const watching = [];
    const Observer = window.MutationObserver;
    window.MutationObserver = class extends Observer {
        /**
         * Notes what is watched.
         *
         * @param {Node} target what is watched
         * @param {object} options how
         */
        observe(target, options) {
            watching.push(target.tagName.toLowerCase());
            super.observe(target, options);
        }

        /**
         * Notes that nothing is watched any more.
         */
        disconnect() {
            watching.push('off');
            super.disconnect();
        }
    };
    const renders = [];
    window.document.addEventListener(RENDER, () => {
        renders.push(window.location.hash);
    });
    if (texts) {
        window.sfmcUxToolsText = texts;
    }
    window.eval(readScript);
    window.eval(script);
    await tick();
    await tick();
    const { document } = window;
    return {
        window,
        document,
        fetched,
        watching,
        renders,
        reads: () => reads,
        count: () => document.querySelector('#row-count')?.textContent,
        button: () => document.querySelector('.sfmc-ux-tools-reload'),
        go: async (route) => {
            window.location.hash = route;
            await tick();
            await tick();
            await tick();
        },
        change: (value) => {
            for (const listener of listeners) {
                listener({ contactBuilderCount: { newValue: value } }, 'sync');
            }
        },
    };
}

test('outside a data extension nothing is read, watched or added', async () => {
    const { fetched, watching, reads, button } = await page({ hash: '#admin/data-extensions' });
    assert.deepEqual(fetched, []);
    assert.deepEqual(watching, []);
    assert.equal(reads(), 0);
    assert.equal(button(), null);
});

test('opening a data extension reads its count once and writes it into the view that shows it', async () => {
    const { fetched, count, watching } = await page();
    assert.deepEqual(fetched, [API + ONE]);
    assert.equal(count(), '6');
    assert.deepEqual(watching, ['body']);
});

test('a count waits until Contact Builder shows that data extension, and is written once', async () => {
    const { document, go, count } = await page({
        answers: {
            [ONE]: { name: 'Alpha', rowCount: 6 },
            [TWO]: { name: 'Beta', rowCount: 4_825_276 },
        },
    });
    await go(`#admin/data-extension/${TWO}/properties/`);
    assert.equal(count(), '6');
    document.body.innerHTML = view('Beta', 12);
    await tick();
    assert.equal(count(), '4825276');
    document.querySelector('#row-count').textContent = '0';
    await tick();
    assert.equal(count(), '0');
});

test('another tab of the same data extension reads nothing; opening it again from the list does', async () => {
    const { fetched, go, count, watching, document } = await page();
    await go(`#admin/data-extension/${ONE}/records`);
    assert.deepEqual(fetched, [API + ONE]);
    await go('#admin/data-extensions');
    assert.deepEqual(watching, ['body', 'off']);
    document.querySelector('#row-count').textContent = '3';
    await go(`#admin/data-extension/${ONE}/properties/`);
    assert.deepEqual(fetched, [API + ONE, API + ONE]);
    assert.equal(count(), '6');
});

test('switched off, opening reads nothing, and the choice can change while the page is open', async () => {
    const { fetched, go, change, count } = await page({ setting: 'off' });
    assert.deepEqual(fetched, []);
    assert.equal(count(), '3');
    change('on');
    await go('#admin/data-extensions');
    await go(`#admin/data-extension/${ONE}/properties/`);
    assert.deepEqual(fetched, [API + ONE]);
    change('off');
    await go('#admin/data-extensions');
    await go(`#admin/data-extension/${ONE}/properties/`);
    assert.equal(fetched.length, 1);
});

test('the setting is read once, on the first data extension', async () => {
    const { reads, go } = await page();
    await go('#admin/data-extensions');
    await go(`#admin/data-extension/${ONE}/properties/`);
    assert.equal(reads(), 1);
});

test('the Reload button sits after Clear Record, once, and reads the grid and the count again', async () => {
    const { button, document, fetched, renders, count, window } = await page({ setting: 'off' });
    const bar = document.querySelector('.edit-de-grid-select');
    assert.ok(button());
    assert.equal(button().previousElementSibling, bar.querySelector('.clear-record'));
    assert.equal(bar.querySelectorAll('.sfmc-ux-tools-reload').length, 1);
    assert.match(button().title, /^SFMC UX Tools: /);
    assert.equal(button().type, 'button');
    assert.ok(button().classList.contains('btn-default'));
    assert.equal(button().getAttribute('aria-label'), 'Reload records and count');
    assert.equal(button().textContent, '');
    const symbol = button().querySelector('svg');
    assert.equal(symbol.namespaceURI, 'http://www.w3.org/2000/svg');
    assert.equal(symbol.getAttribute('aria-hidden'), 'true');
    assert.equal(symbol.querySelectorAll('path').length, 2);
    button().dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert.equal(button().disabled, true);
    assert.deepEqual(renders, [`#admin/data-extension/${ONE}/properties/`]);
    await tick();
    await tick();
    assert.deepEqual(fetched, [API + ONE]);
    assert.equal(count(), '6');
    assert.equal(button().disabled, false);
});

test('a bar that Contact Builder draws later gets the button', async () => {
    const { document, button } = await page({
        html: '<div id="name"><input class="placard-field" value="Alpha"></div>',
    });
    assert.equal(button(), null);
    document.body.insertAdjacentHTML('beforeend', view('Alpha', 3));
    await tick();
    assert.ok(button());
});

test('a count that cannot be read, or is odd, leaves the view as it is', async () => {
    for (const answer of [
        undefined,
        { name: 'Alpha', rowCount: '6' },
        { name: 'Alpha', rowCount: -1 },
        { name: 'Alpha', rowCount: 1.5 },
        { rowCount: 6 },
        { name: 'Other', rowCount: 6 },
    ]) {
        const answers = answer === undefined ? {} : { [ONE]: answer };
        const { count, button, window } = await page({ answers });
        assert.equal(count(), '3');
        button().dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
        await tick();
        await tick();
        assert.equal(button().disabled, false);
        assert.equal(count(), '3');
    }
});

test('a count read for a data extension that is no longer open is dropped', async () => {
    let release;
    const { window, go, document } = await page({ setting: 'off' });
    window.fetch = () =>
        new Promise((resolve) => {
            release = () =>
                resolve({ ok: true, json: async () => ({ name: 'Alpha', rowCount: 9 }) });
        });
    document
        .querySelector('.sfmc-ux-tools-reload')
        .dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    await go('#admin/data-extensions');
    release();
    await tick();
    await tick();
    assert.equal(document.querySelector('#row-count').textContent, '3');
});

test('routes that only look like a data extension are left alone', async () => {
    for (const hash of [
        '#admin/data-extension/1/properties/',
        `#admin/data-extension/${ONE}x/properties/`,
        `#other/data-extension/${ONE}/properties/`,
    ]) {
        const { fetched, watching } = await page({ hash });
        assert.deepEqual(fetched, []);
        assert.deepEqual(watching, []);
    }
});

/**
 * Runs the script of the page's own world with a stand-in for jQuery's repeater.
 *
 * @param {object} [options] what the page has
 * @param {boolean} [options.hasJQuery] false leaves jQuery out
 * @param {number} [options.grids] how many grids jQuery finds
 * @returns {{window: object, calls: unknown[][]}} the window, and the calls of the repeater
 */
function pageWorld({ hasJQuery = true, grids = 1 } = {}) {
    const { window } = new JSDOM('<!doctype html><html><body></body></html>', {
        runScripts: 'outside-only',
    });
    const calls = [];
    if (hasJQuery) {
        window.jQuery = (selector) => ({
            length: grids,
            repeater: (...parameters) => {
                calls.push([selector, ...parameters]);
            },
        });
    }
    window.eval(pageScript);
    window.document.dispatchEvent(new window.CustomEvent(RENDER));
    return { window, calls };
}

test('the page’s own world has the grid read its rows again', () => {
    assert.deepEqual(pageWorld().calls, [['.repeater-records', 'render']]);
    assert.deepEqual(pageWorld({ grids: 0 }).calls, []);
    assert.doesNotThrow(() => pageWorld({ hasJQuery: false }));
});

test('the manifest runs both scripts in Contact Builder, without a new permission, and the option starts on', () => {
    const manifest = JSON.parse(read('../src/manifest.json'));
    const entry = (file) => manifest.content_scripts.filter((item) => item.js.includes(file));
    assert.deepEqual(entry('contact-builder-reload.js'), [
        {
            matches: ['https://*.marketingcloudapps.com/contactsmeta/*'],
            js: ['text.js', 'contact-builder-read.js', 'contact-builder-reload.js'],
            css: ['contact-builder-reload.css'],
            all_frames: true,
            run_at: 'document_idle',
        },
    ]);
    assert.deepEqual(entry('contact-builder-reload-page.js'), [
        {
            matches: ['https://*.marketingcloudapps.com/contactsmeta/*'],
            js: ['text-page.js', 'contact-builder-reload-page.js'],
            world: 'MAIN',
            all_frames: true,
            run_at: 'document_idle',
        },
    ]);
    assert.deepEqual(manifest.permissions, ['storage', 'scripting']);
    const options = new JSDOM(read('../src/options.html')).window.document;
    const radios = [...options.querySelectorAll('input[name="contactBuilderCount"]')];
    assert.deepEqual(
        radios.map((radio) => radio.value),
        ['on', 'off'],
    );
});

test('in German, the Reload button is named in German', async () => {
    const { button } = await page({ setting: 'off', texts: await germanTexts() });
    assert.match(
        button().title,
        /^SFMC UX Tools: liest die Datensätze und die Anzahl der Datensätze dieser Data Extension erneut/,
    );
    assert.equal(button().getAttribute('aria-label'), 'Datensätze und Anzahl neu laden');
});
