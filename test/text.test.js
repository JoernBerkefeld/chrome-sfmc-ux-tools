import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { mergeLanguages, readLanguages } from '../scripts/languages.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const manifest = JSON.parse(read('../src/manifest.json'));
const STORED = 'sfmcUxToolsLanguage';
const LAST_SEEN = 'sfmcUxToolsLanguageLastSeen';
const OPTIONS = 'chrome-extension://id/options.html';
const FRAME = 'https://members.s7.exacttarget.com/Content/Administration/Roles/RoleListing.aspx';
const APP = 'https://automation-studio.s7.marketingcloudapps.com/AutomationStudioFuel3/';
const SHELL = 'https://mc.s7.exacttarget.com/cloud/';
// the tables of these tests, by the name of their file
const TABLES = {
    de: { Save: 'Speichern', '{count, plural, one {# user} other {# users}}': '{count} Benutzer' },
    fr: { Save: 'Enregistrer', Cancel: 'Annuler' },
    'fr-CH': { Save: 'Sauvegarder', Cancel: 'Annuler' },
};
const USERS = '{count, plural, one {# user} other {# users}}';

/**
 * Builds one of the two scripts of the texts the way the build does, with the languages of these tests.
 *
 * @param {string} file its name in src
 * @returns {Promise.<string>} the script
 */
async function bundle(file) {
    const result = await build({
        entryPoints: [fileURLToPath(new URL(`../src/${file}`, import.meta.url))],
        bundle: true,
        format: 'iife',
        define: { __SFMC_UX_TOOLS_LANGUAGES__: JSON.stringify(Object.keys(TABLES)) },
        write: false,
        logLevel: 'silent',
    });
    return result.outputFiles[0].text;
}
const script = await bundle('text.js');
const pageScript = await bundle('text-page.js');

const wait = (milliseconds = 0) => new Promise((resolve) => setTimeout(resolve, milliseconds));
// what a promise gives within the given time
const soon = (promise, milliseconds) =>
    Promise.race([
        promise,
        new Promise((resolve) => {
            setTimeout(resolve, milliseconds, 'pending');
        }),
    ]);
/**
 * Says what a promise gives when it is settled already.
 *
 * @param {Promise.<string>} promise the promise
 * @returns {Promise.<string>} its value; "pending" when it is not settled yet
 */
async function now(promise) {
    let value = 'pending';
    // eslint-disable-next-line unicorn/prefer-await -- the point is not to wait: only a settled promise answers before the next line goes on
    promise.then((given) => {
        value = given;
    });
    await undefined;
    return value;
}
// what the page made, as plain values of this test
const plain = (value) => structuredClone(value);

/**
 * Opens a page with the API of the extension.
 *
 * @param {string} url its address
 * @param {object} [options] what the page finds
 * @param {Object.<string, string>|null} [options.stored] the stored languages by stack
 * @param {string} [options.lastSeen] the stored language that was seen last
 * @param {string} [options.html] the page
 * @param {(key: string) => Promise.<object>} [options.get] another way to read what is stored
 * @returns {{window: Window, document: Document, calls: {get: number, set: object[], fetch: string[], sent: object[]}}} the page, and what was asked of the extension
 */
function open(
    url,
    { stored = null, lastSeen, html = '<!doctype html><html><body></body></html>', get } = {},
) {
    const { window } = new JSDOM(html, { url, runScripts: 'outside-only' });
    const calls = { get: 0, set: [], fetch: [], sent: [] };
    let store = {
        ...(stored && { [STORED]: stored }),
        ...(lastSeen && { [LAST_SEEN]: lastSeen }),
    };
    window.chrome = {
        runtime: {
            getURL: (path) => `chrome-extension://id/${path}`,
            sendMessage: (message) => {
                calls.sent.push(message);
                return Promise.resolve();
            },
        },
        storage: {
            local: {
                get: (key) => {
                    calls.get++;
                    return get ? get(key) : Promise.resolve(structuredClone(store));
                },
                set: (items) => {
                    calls.set.push(items);
                    store = { ...store, ...items };
                    return Promise.resolve();
                },
            },
        },
    };
    window.fetch = (address) => {
        calls.fetch.push(address);
        const name = /^chrome-extension:\/\/id\/lang\/([\w-]+)\.json$/.exec(address)?.[1];
        const table = new Map(Object.entries(TABLES)).get(name);
        return table
            ? Promise.resolve({ json: () => Promise.resolve(table) })
            : Promise.reject(new Error('not found'));
    };
    return { window, document: window.document, calls };
}

test('texts: the manifest brings the texts first in each entry of Marketing Cloud, by world', () => {
    const marketingCloud = /\.(?:exacttarget|marketingcloudapps)\.com\//;
    for (const entry of manifest.content_scripts) {
        const where = entry.js.join(',');
        if (entry.matches.every((match) => marketingCloud.test(match))) {
            assert.equal(entry.js[0], entry.world === 'MAIN' ? 'text-page.js' : 'text.js', where);
            assert.equal(entry.js.filter((file) => file.startsWith('text')).length, 1, where);
        } else {
            // Marketing Cloud Next: the language of the Salesforce user, not translated
            assert.ok(
                entry.matches.every((match) => match.includes('.lightning.force.com/')),
                where,
            );
            assert.ok(
                entry.js.every((file) => !file.startsWith('text')),
                where,
            );
        }
    }
});

test('texts: each page with scripts of the page has text.js in the same frame, at the same time or earlier', () => {
    const ORDER = ['document_start', 'document_end', 'document_idle'];
    const pages = manifest.content_scripts.filter((entry) => entry.js[0] === 'text-page.js');
    const bridges = manifest.content_scripts.filter((entry) => entry.js[0] === 'text.js');
    assert.ok(pages.length > 0);
    for (const page of pages) {
        for (const match of page.matches) {
            const prefix = match.replace(/\*$/, '');
            const found = bridges.some(
                (bridge) =>
                    bridge.all_frames === true &&
                    ORDER.indexOf(bridge.run_at) <= ORDER.indexOf(page.run_at) &&
                    bridge.matches.some(
                        (other) => other === match || prefix.startsWith(other.replace(/\*$/, '')),
                    ) &&
                    // on all hosts of the match, or on each host the page's scripts run on
                    (!bridge.include_globs ||
                        (page.include_globs?.every((glob) => bridge.include_globs.includes(glob)) ??
                            false)),
            );
            assert.ok(found, `${match} (${page.js.join(',')})`);
        }
    }
    // the two Setup pages that had scripts of the page only
    const users = manifest.content_scripts.find(
        (entry) => entry.js.length === 1 && entry.js[0] === 'text.js',
    );
    assert.deepEqual(
        users.matches.map((match) => match.split('/Content/Administration/', 2)[1]),
        ['Users/UserListing.aspx*', 'Users/UserBusinessUnits.aspx*'],
    );
    assert.equal(users.world, undefined);
    assert.equal(users.run_at, 'document_start');
});

test('texts: the build ships one merged table per language and the two scripts, not the sources', () => {
    const distribution = (path) => new URL(`../dist/extension/${path}`, import.meta.url);
    const built = (path) => readFileSync(distribution(path), 'utf8');
    const source = fileURLToPath(new URL('../src/lang', import.meta.url));
    const tables = mergeLanguages(readLanguages(source));
    assert.ok(Object.keys(tables).includes('de'));
    for (const [tag, table] of Object.entries(tables)) {
        const shipped = built(`lang/${tag}.json`);
        assert.deepEqual(JSON.parse(shipped), table, tag);
        assert.equal(existsSync(distribution(`lang/${tag}`)), false, tag);
    }
    assert.equal(existsSync(distribution('text-reader.js')), false);
    for (const file of ['text.js', 'text-page.js']) {
        assert.doesNotMatch(built(file), /^\s*import\s/m, file);
    }
    const languages = JSON.stringify(Object.keys(tables));
    assert.ok(built('text.js').replaceAll(/\s/g, '').includes(languages));
    // a frame reads its table from the package
    const open = manifest.web_accessible_resources.find((entry) =>
        entry.resources.includes('lang/*.json'),
    );
    assert.deepEqual(open.matches, [
        'https://*.exacttarget.com/*',
        'https://*.marketingcloudapps.com/*',
    ]);
});

test('texts: a language with a region gets its language below its own texts', () => {
    const merged = mergeLanguages({
        fr: {
            areas: {
                setup: { Save: 'Enregistrer', Cancel: 'Annuler' },
                other: { Delete: 'Supprimer' },
            },
        },
        'fr-CH': { areas: { setup: { Save: 'Sauvegarder' } } },
    });
    assert.deepEqual(merged.fr, { Save: 'Enregistrer', Cancel: 'Annuler', Delete: 'Supprimer' });
    assert.deepEqual(merged['fr-CH'], {
        Save: 'Sauvegarder',
        Cancel: 'Annuler',
        Delete: 'Supprimer',
    });
});

test('texts: a frame reads the language stored for its stack and the table of that language', async () => {
    const { window, calls } = open(FRAME, { stored: { s7: 'de-DE', s50: 'fr-FR' } });
    window.eval(script);
    const text = window.sfmcUxToolsText;
    // English until the language is known
    assert.equal(text.language, 'en');
    assert.equal(text.t('Save'), 'Save');
    assert.equal(await text.ready, 'de-DE');
    assert.equal(text.language, 'de-DE');
    assert.equal(text.t('Save'), 'Speichern');
    assert.equal(text.t(USERS, { count: 1234 }), '1234 Benutzer');
    // without an entry: the English text, with the numbers of the language
    assert.equal(
        text.t('{count, plural, one {# row} other {# rows}}', { count: 1234 }),
        '1.234 rows',
    );
    assert.deepEqual(
        [...text.parts('Open {link} now', { link: window.document.body })],
        ['Open ', window.document.body, ' now'],
    );
    assert.deepEqual(calls.fetch, ['chrome-extension://id/lang/de.json']);
    assert.deepEqual(calls.set, []);
});

test('texts: the full tag first, then the language alone, then English', async () => {
    const cases = [
        ['fr-CH', 'fr-CH', 'Sauvegarder', 'lang/fr-CH.json'],
        ['fr-ch', 'fr-CH', 'Sauvegarder', 'lang/fr-CH.json'],
        ['fr-BE', 'fr-BE', 'Enregistrer', 'lang/fr.json'],
        ['fr', 'fr', 'Enregistrer', 'lang/fr.json'],
        // no table: English, and nothing is fetched
        ['es-AR', 'es-AR', 'Save'],
        ['en-GB', 'en-GB', 'Save'],
    ];
    for (const [stored, language, save, file] of cases) {
        const { window, calls } = open(APP, { stored: { s7: stored } });
        window.eval(script);
        assert.equal(await window.sfmcUxToolsText.ready, language, stored);
        assert.equal(window.sfmcUxToolsText.t('Save'), save, stored);
        assert.deepEqual(calls.fetch, file ? [`chrome-extension://id/${file}`] : [], stored);
    }
});

test('texts: ready is settled already on a host that is not Marketing Cloud', async () => {
    for (const url of [
        'https://example.com/',
        'https://acme.lightning.force.com/cmsAuthor/contentEditor.app',
    ]) {
        const { window, calls } = open(url, { stored: { s7: 'de-DE' } });
        window.eval(script);
        assert.equal(await now(window.sfmcUxToolsText.ready), 'en', url);
        assert.equal(window.sfmcUxToolsText.t(USERS, { count: 2 }), '2 users');
        assert.equal(calls.get, 0);
        // the script of the page: the same, and it asks nobody
        delete window.sfmcUxToolsText;
        let asked = 0;
        window.document.addEventListener('sfmc-ux-tools:text:ask', () => asked++);
        window.eval(pageScript);
        assert.equal(await now(window.sfmcUxToolsText.ready), 'en', url);
        assert.equal(asked, 0);
    }
});

test('texts: ready gives English at once when the API of the extension throws', async () => {
    // the extension was updated under an open page
    const broken = [
        (window) => {
            window.chrome.storage.local.get = () => {
                throw new Error('Extension context invalidated.');
            };
        },
        (window) => {
            window.chrome.storage.local.get = () => Promise.reject(new Error('gone'));
        },
        (window) => {
            window.chrome = { runtime: {} };
        },
        (window) => {
            delete window.chrome;
        },
        // the language is read, its table is not
        (window) => {
            window.chrome.runtime.getURL = () => {
                throw new Error('Extension context invalidated.');
            };
        },
        (window) => {
            window.fetch = () => Promise.reject(new Error('blocked'));
        },
    ];
    for (const [at, breakIt] of broken.entries()) {
        const { window } = open(FRAME, { stored: { s7: 'de-DE' } });
        breakIt(window);
        window.eval(script);
        assert.equal(await soon(window.sfmcUxToolsText.ready, 100), 'en', `case ${at}`);
        assert.equal(window.sfmcUxToolsText.t('Save'), 'Save');
    }
});

test('texts: ready gives English when no language was stored for the stack', async () => {
    for (const stored of [null, { s50: 'de-DE' }, { s7: 7 }, { s7: '' }]) {
        const { window, calls } = open(FRAME, { stored });
        window.eval(script);
        assert.equal(await soon(window.sfmcUxToolsText.ready, 100), 'en');
        assert.deepEqual(calls.fetch, []);
    }
});

test('texts: ready gives English after a short while when the answer does not come', async () => {
    const { window } = open(FRAME, { get: () => new Promise(() => {}) });
    window.eval(script);
    const text = window.sfmcUxToolsText;
    assert.equal(await soon(text.ready, 100), 'pending');
    assert.equal(await soon(text.ready, 1500), 'en');
    assert.equal(text.t('Save'), 'Save');

    // an answer that comes after that changes nothing: what was drawn in English stays English
    const { promise: answered, resolve: answer } = Promise.withResolvers();
    const late = open(FRAME, { get: () => answered });
    late.window.eval(script);
    assert.equal(await soon(late.window.sfmcUxToolsText.ready, 1500), 'en');
    answer({ [STORED]: { s7: 'de-DE' } });
    await wait(20);
    assert.equal(late.window.sfmcUxToolsText.language, 'en');
    assert.equal(late.window.sfmcUxToolsText.t('Save'), 'Save');
});

test('texts: the Marketing Cloud page stores its language for the stack and uses it itself', async () => {
    const { window, document, calls } = open(SHELL, {
        stored: { s50: 'fr-FR', s7: 'en-GB' },
        html: '<!doctype html><html lang="de-DE"><body></body></html>',
    });
    window.eval(script);
    assert.equal(await window.sfmcUxToolsText.ready, 'de-DE');
    assert.equal(window.sfmcUxToolsText.t('Save'), 'Speichern');
    await wait();
    assert.deepEqual(plain(calls.set), [
        { [STORED]: { s50: 'fr-FR', s7: 'de-DE' }, [LAST_SEEN]: 'de-DE' },
    ]);
    // the background worker is told, for the hover of the extension's icon in this tab
    assert.deepEqual(plain(calls.sent), [{ type: 'sfmc-ux-tools:text:language-seen' }]);
    // the same language again is not written again
    document.documentElement.lang = 'de-DE';
    await wait();
    assert.equal(calls.set.length, 1);
    // Marketing Cloud changes it
    document.documentElement.lang = 'es-ES';
    await wait();
    await wait();
    assert.deepEqual(plain(calls.set.at(-1)), {
        [STORED]: { s50: 'fr-FR', s7: 'es-ES' },
        [LAST_SEEN]: 'es-ES',
    });
    // the background worker is told each time, also when nothing had to be written
    assert.equal(calls.sent.length, 3);
});

test('texts: a language that is stored for the stack already becomes the one last seen', async () => {
    const html = '<!doctype html><html lang="de-DE"><body></body></html>';
    // another stack was seen last
    const other = open(SHELL, { stored: { s7: 'de-DE' }, lastSeen: 'fr-FR', html });
    other.window.eval(script);
    await other.window.sfmcUxToolsText.ready;
    await wait();
    assert.deepEqual(plain(other.calls.set), [{ [STORED]: { s7: 'de-DE' }, [LAST_SEEN]: 'de-DE' }]);
    // nothing is written when both are there, but the background worker is told with every page
    const same = open(SHELL, { stored: { s7: 'de-DE' }, lastSeen: 'de-DE', html });
    same.window.eval(script);
    await same.window.sfmcUxToolsText.ready;
    await wait();
    assert.deepEqual(same.calls.set, []);
    assert.equal(same.calls.sent.length, 1);
});

test('texts: a page of the extension itself uses the language last seen, else English', async () => {
    const seen = open(OPTIONS, { stored: { s7: 'fr-FR' }, lastSeen: 'de-DE' });
    seen.window.eval(script);
    assert.equal(await seen.window.sfmcUxToolsText.ready, 'de-DE');
    assert.equal(seen.window.sfmcUxToolsText.t('Save'), 'Speichern');
    assert.deepEqual(seen.calls.set, []);
    assert.deepEqual(seen.calls.sent, []);
    // the language of the page itself, which is written in English, is not taken
    const never = open(OPTIONS, {
        stored: { s7: 'fr-FR' },
        html: '<!doctype html><html lang="fr"><body></body></html>',
    });
    never.window.eval(script);
    assert.equal(await never.window.sfmcUxToolsText.ready, 'en');
    assert.equal(never.window.sfmcUxToolsText.t('Save'), 'Save');
    assert.deepEqual(never.calls.fetch, []);
});

test('texts: the Marketing Cloud page waits for the language it writes, however late, not the stored one', async () => {
    // the user has just changed the language: what is stored is the old one
    const { window, document, calls } = open(SHELL, { stored: { s7: 'en-GB' } });
    window.eval(script);
    // Marketing Cloud writes it seconds after the page has loaded; the other scripts give up sooner
    const waiting = Symbol('waiting');
    const later = async () => {
        await wait(1100);
        return waiting;
    };
    assert.equal(await Promise.race([window.sfmcUxToolsText.ready, later()]), waiting);
    assert.deepEqual(calls.set, []);
    document.documentElement.setAttribute('lang', 'de-DE');
    assert.equal(await window.sfmcUxToolsText.ready, 'de-DE');
    assert.equal(window.sfmcUxToolsText.t('Save'), 'Speichern');
    await wait();
    await wait();
    assert.deepEqual(plain(calls.set), [{ [STORED]: { s7: 'de-DE' }, [LAST_SEEN]: 'de-DE' }]);
});

test('texts: a Marketing Cloud page that never writes a language still settles, on the stored one', async () => {
    const { window, calls } = open(SHELL, { stored: { s7: 'de-DE' } });
    // the page's safety limit is shortened so that the test need not wait for it
    const { setTimeout: later } = window;
    window.setTimeout = (run, milliseconds, ...rest) =>
        later(run, milliseconds > 10_000 ? 50 : milliseconds, ...rest);
    window.eval(script);
    assert.equal(await window.sfmcUxToolsText.ready, 'de-DE');
    assert.equal(window.sfmcUxToolsText.t('Save'), 'Speichern');
    await wait();
    assert.deepEqual(calls.set, []);
});

test('texts: only the Marketing Cloud page itself stores a language', async () => {
    const html = '<!doctype html><html lang="de-DE"><body></body></html>';
    for (const url of [FRAME, APP, 'https://example.com/']) {
        const { window, calls } = open(url, { html });
        window.eval(script);
        await window.sfmcUxToolsText.ready;
        await wait();
        assert.deepEqual(calls.set, [], url);
        // and the language of a frame's own page is not taken for the user's
        assert.equal(window.sfmcUxToolsText.language, 'en', url);
    }
});

test('texts: the script counts once per frame', async () => {
    const { window, calls } = open(FRAME, { stored: { s7: 'de-DE' } });
    window.eval(script);
    const first = window.sfmcUxToolsText;
    window.eval(script);
    assert.equal(window.sfmcUxToolsText, first);
    await first.ready;
    assert.equal(calls.get, 1);
});

/**
 * Runs both scripts of the texts in one page, each as if in its own world.
 *
 * @param {Window} window the page
 * @param {boolean} isPageFirst true when the script of the page starts first
 * @returns {object} the texts of the page's world
 */
function both(window, isPageFirst) {
    const scripts = isPageFirst ? [pageScript, script] : [script, pageScript];
    const found = scripts.map((code) => {
        window.eval(code);
        const text = window.sfmcUxToolsText;
        // each world has a global object of its own
        delete window.sfmcUxToolsText;
        return text;
    });
    return found[isPageFirst ? 0 : 1];
}

test('texts: the scripts of the page get language and table from text.js, whoever starts first', async () => {
    for (const isPageFirst of [false, true]) {
        const { window } = open(APP, { stored: { s7: 'de-DE' } });
        const text = both(window, isPageFirst);
        assert.equal(text.t('Save'), 'Save');
        assert.equal(await soon(text.ready, 200), 'de-DE', `page first: ${isPageFirst}`);
        assert.equal(text.language, 'de-DE');
        assert.equal(text.t('Save'), 'Speichern');
        assert.equal(text.t('{count, plural, one {# row} other {# rows}}', { count: 1 }), '1 row');
        assert.deepEqual(
            [...text.parts('Open {link}', { link: window.document.body })],
            ['Open ', window.document.body],
        );
    }
});

test('texts: a script of the page that starts long after text.js still gets its answer', async () => {
    const { window } = open(APP, { stored: { s7: 'fr-CH' } });
    window.eval(script);
    await window.sfmcUxToolsText.ready;
    delete window.sfmcUxToolsText;
    await wait(20);
    window.eval(pageScript);
    assert.equal(await soon(window.sfmcUxToolsText.ready, 200), 'fr-CH');
    assert.equal(window.sfmcUxToolsText.t('Save'), 'Sauvegarder');
});

test('texts: the scripts of the page give English after a short while when no text.js answers', async () => {
    const { window } = open(APP);
    let asked = 0;
    window.document.addEventListener('sfmc-ux-tools:text:ask', () => asked++);
    window.eval(pageScript);
    const text = window.sfmcUxToolsText;
    assert.equal(asked, 1);
    assert.equal(await soon(text.ready, 100), 'pending');
    assert.equal(await soon(text.ready, 2000), 'en');
    assert.equal(text.t(USERS, { count: 1 }), '1 user');
    // an announcement after that changes nothing
    window.document.dispatchEvent(
        new window.CustomEvent('sfmc-ux-tools:text:announce', {
            detail: JSON.stringify({ language: 'de-DE', table: TABLES.de }),
        }),
    );
    assert.equal(text.language, 'en');
    assert.equal(text.t('Save'), 'Save');
});

test('texts: an announcement that cannot be read gives English at once', async () => {
    for (const detail of [
        'no json',
        JSON.stringify({ language: 7 }),
        JSON.stringify(null),
        undefined,
    ]) {
        const { window } = open(APP);
        window.eval(pageScript);
        window.document.dispatchEvent(
            new window.CustomEvent('sfmc-ux-tools:text:announce', { detail }),
        );
        assert.equal(await soon(window.sfmcUxToolsText.ready, 100), 'en', String(detail));
        assert.equal(window.sfmcUxToolsText.t('Save'), 'Save');
    }
});
