import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import vm from 'node:vm';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { mergeLanguages, readLanguages } from '../scripts/languages.js';

// the options page, which is also the popup of the extension's icon, and the hover of that icon,
// in the language Marketing Cloud was seen in
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const LANGUAGE_DIRECTORY = fileURLToPath(new URL('../src/lang', import.meta.url));
const TABLES = mergeLanguages(readLanguages(LANGUAGE_DIRECTORY));
const LAST_SEEN = 'sfmcUxToolsLanguageLastSeen';
const STORED = 'sfmcUxToolsLanguage';
const SEEN = 'sfmc-ux-tools:text:language-seen';
const EXTENSION = 'extension-id';
const OPTIONS = `chrome-extension://${EXTENSION}/options.html`;
const wait = () => new Promise((resolve) => setTimeout(resolve, 0));
const settle = async () => {
    for (let index = 0; index < 20; index++) {
        await wait();
    }
};

const textScript = (
    await build({
        entryPoints: [fileURLToPath(new URL('../src/text.js', import.meta.url))],
        bundle: true,
        format: 'iife',
        define: { __SFMC_UX_TOOLS_LANGUAGES__: JSON.stringify(Object.keys(TABLES)) },
        write: false,
        logLevel: 'silent',
    })
).outputFiles[0].text;
const optionsScript = read('../src/options.js');
const backgroundScript = read('../src/background.js');

/**
 * Reads a table of the build, as fetch gives it to the extension.
 *
 * @param {string} address the address of the file
 * @returns {Promise.<{json: () => Promise.<object>}>} the answer; it fails for a file the build does not write
 */
function fetchTable(address) {
    const name = /\/lang\/([\w-]+)\.json$/.exec(address)?.[1];
    return Object.hasOwn(TABLES, name)
        ? Promise.resolve({ json: () => Promise.resolve(structuredClone(TABLES[name])) })
        : Promise.reject(new TypeError('Failed to fetch'));
}

/**
 * Opens the options page with what the extension stored.
 *
 * @param {object} local what chrome.storage.local holds
 * @returns {Promise.<Document>} the page, once its texts are written
 */
async function optionsPage(local) {
    const { window } = new JSDOM(read('../src/options.html'), {
        url: OPTIONS,
        runScripts: 'outside-only',
    });
    window.chrome = {
        runtime: { getURL: (path) => `chrome-extension://${EXTENSION}/${path}` },
        storage: {
            local: {
                get: async () => structuredClone(local),
                remove: async () => {},
            },
            sync: { get: async (defaults) => defaults, set: () => {} },
        },
    };
    window.fetch = fetchTable;
    window.eval(textScript);
    window.eval(optionsScript);
    await window.sfmcUxToolsText.ready;
    await settle();
    return window.document;
}

test('the options are shown in the language Marketing Cloud was seen in last', async () => {
    const document = await optionsPage({ [LAST_SEEN]: 'de-DE', [STORED]: { s7: 'fr-FR' } });
    assert.equal(document.documentElement.lang, 'de-DE');
    assert.equal(document.querySelector('legend').textContent, 'Design des Code-Editors');
    assert.equal(
        document.querySelector('input[name="editorFormatOnSave"][value="off"]').nextElementSibling
            .textContent,
        'Aus',
    );
    // every text of the page without an element inside has its German one
    const german = new Set(
        Object.values(TABLES.de).map((text) => text.replaceAll(/'([{}])'/g, '$1')),
    );
    for (const element of document.querySelectorAll('[data-text]')) {
        if (element.childElementCount !== 0) {
            continue;
        }

        const text = element.textContent.replaceAll(/\s+/g, ' ').trim();
        assert.ok(german.has(text), text);
    }
    // a link inside a text stays the link, with its name
    const link = document.querySelector('a[href="https://github.com/Accenture/sfmc-devtools"]');
    assert.equal(link.textContent, 'SFMC DevTools');
    assert.equal(
        link.parentElement.textContent.replaceAll(/\s+/g, ' ').trim(),
        'Erleichtert die Arbeit mit DevOps-Werkzeugen wie SFMC DevTools.',
    );
    // what a button says afterwards, too
    document.querySelector('#forgetBusinessUnits').click();
    await settle();
    assert.equal(document.querySelector('#forgetBusinessUnitsDone').textContent, 'Vergessen.');
});

test('the options stay in English when no language was seen', async () => {
    const document = await optionsPage({ [STORED]: { s7: 'de-DE' } });
    assert.equal(document.documentElement.lang, 'en');
    assert.equal(document.querySelector('legend').textContent, 'Theme of the code editor');
    assert.equal(
        document
            .querySelector('a[href="https://ssjs.guide"]')
            .parentElement.textContent.replaceAll(/\s+/g, ' ')
            .trim(),
        'The same language features for files in VS Code: SFMC Language Service. The formatter for projects and CI: prettier-plugin-sfmc. Reference: sfmc.guide and ssjs.guide.',
    );
    document.querySelector('#forgetBusinessUnits').click();
    await settle();
    assert.equal(document.querySelector('#forgetBusinessUnitsDone').textContent, 'Forgotten.');
});

/**
 * Runs the background script with what the extension stored.
 *
 * @param {object} local what chrome.storage.local holds
 * @returns {{tell: (sender: object) => Promise.<void>, titles: object[]}} a way to tell it that a page stored its language, and the hovers it set
 */
function background(local) {
    const listeners = [];
    const titles = [];
    const fetched = [];
    const chrome = {
        runtime: {
            id: EXTENSION,
            getURL: (path) => `chrome-extension://${EXTENSION}/${path}`,
            onMessage: {
                addListener: (listener) => {
                    listeners.push(listener);
                },
            },
        },
        storage: { local: { get: async (key) => ({ [key]: structuredClone(local[key]) }) } },
        tabs: { onRemoved: { addListener: () => {} } },
        action: {
            setTitle: async (details) => {
                titles.push(structuredClone(details));
            },
        },
    };
    const fetch = (address) => {
        fetched.push(address);
        return fetchTable(address);
    };
    // the list of languages the build writes in
    vm.runInNewContext(backgroundScript, {
        chrome,
        URL,
        fetch,
        __SFMC_UX_TOOLS_LANGUAGES__: Object.keys(TABLES),
    });
    const tell = async (sender) => {
        listeners[0]({ type: SEEN }, sender, () => {});
        await settle();
    };
    return { tell, titles, fetched };
}

/**
 * The Marketing Cloud page of a stack in a tab, as the background script sees who tells it.
 *
 * @param {number} tabId the tab
 * @param {string} stack the stack
 * @returns {object} the sender
 */
const shell = (tabId, stack) => ({
    id: EXTENSION,
    tab: { id: tabId },
    frameId: 0,
    url: `https://mc.${stack}.exacttarget.com/cloud/`,
});

test('the hover of the icon is said in the language of the stack of each tab', async () => {
    const { tell, titles } = background({ [STORED]: { s7: 'de-DE', s50: 'en-US' } });
    await tell(shell(1, 's7'));
    await tell(shell(2, 's50'));
    assert.deepEqual(titles, [
        { tabId: 1, title: 'SFMC UX Tools: Optionen' },
        { tabId: 2, title: 'SFMC UX Tools: options' },
    ]);
    // nothing for a stack without a language, a frame, another page or another extension
    await tell(shell(3, 's11'));
    await tell({ ...shell(4, 's7'), frameId: 5 });
    await tell({ ...shell(5, 's7'), url: 'https://mc.s7.exacttarget.com/other/' });
    await tell({ ...shell(6, 's7'), id: 'another-extension' });
    assert.equal(titles.length, 2);
});

test('the hover of the icon only asks for tables the build ships', async () => {
    const { tell, titles, fetched } = background({ [STORED]: { s7: 'de-DE', s50: 'xx-YY' } });
    await tell(shell(1, 's7'));
    assert.deepEqual(fetched, [`chrome-extension://${EXTENSION}/lang/de.json`]);
    // a language without a table asks for nothing and keeps the English hover
    await tell(shell(2, 's50'));
    assert.equal(fetched.length, 1);
    assert.deepEqual(titles, [
        { tabId: 1, title: 'SFMC UX Tools: Optionen' },
        { tabId: 2, title: 'SFMC UX Tools: options' },
    ]);
});
