import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const readScript = read('../src/contact-builder-read.js');
const ruleScript = read('../src/de-info-rule.js');
const infoScript = read('../src/de-info.js');
const reloadScript = read('../src/contact-builder-reload.js');
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const API = '/contactsmeta/fuelapi/data/v1/customobjects/';
const ONE = '0a1b2c3d-0000-4000-8000-00000000000a';
const TWO = '0a1b2c3d-0000-4000-8000-00000000000b';

/**
 * Makes Contact Builder's frame with a stand-in for its API, whose answers wait until released.
 *
 * @param {Object.<string, unknown>} answers what the API answers, by what follows its address; a missing one fails
 * @param {string} [hash] route of the frame
 * @returns {{window: Window, fetched: string[], release: () => Promise.<void>}} the frame, what it asked, and a way to let the answers through
 */
function frame(answers, hash = '#admin/data-extensions') {
    const { window } = new JSDOM('<!doctype html><body></body>', {
        runScripts: 'outside-only',
        url: `https://mc.s7.marketingcloudapps.com/contactsmeta/admin.html${hash}`,
    });
    const fetched = [];
    let waiting = [];
    window.fetch = (address, options) => {
        fetched.push(address);
        assert.equal(options.method, 'GET');
        assert.equal(options.credentials, 'same-origin');
        const key = address.slice(API.length);
        const { promise, resolve } = Promise.withResolvers();
        waiting.push(() =>
            resolve(
                Object.hasOwn(answers, key)
                    ? { ok: true, json: async () => structuredClone(answers[key]) }
                    : { ok: false, json: async () => ({}) },
            ),
        );
        return promise;
    };
    const release = async () => {
        for (let turn = 0; turn < 5; turn += 1) {
            const now = waiting;
            waiting = [];
            for (const answer of now) {
                answer();
            }
            await tick();
        }
    };
    window.chrome = {
        storage: {
            sync: { get: async (defaults) => defaults },
            onChanged: { addListener: () => {} },
        },
    };
    return { window, fetched, release };
}

test('reads that wait for the same answer share one request, also with other letters', async () => {
    const { window, fetched, release } = frame({ [ONE]: { name: 'Alpha', rowCount: 3 } });
    window.eval(readScript);
    const ask = window.sfmcUxToolsContactRead;
    const first = ask(ONE);
    const second = ask(ONE.toUpperCase());
    await release();
    assert.deepEqual(fetched, [API + ONE]);
    assert.deepEqual(await first, { name: 'Alpha', rowCount: 3 });
    assert.equal(await second, await first);
});

test('a read after the answer asks again, so the count is fresh', async () => {
    const answers = { [ONE]: { name: 'Alpha', rowCount: 3 } };
    const { window, fetched, release } = frame(answers);
    window.eval(readScript);
    const ask = window.sfmcUxToolsContactRead;
    const first = ask(ONE);
    await release();
    assert.equal((await first).rowCount, 3);
    answers[ONE] = { name: 'Alpha', rowCount: 5 };
    const second = ask(ONE);
    await release();
    assert.equal((await second).rowCount, 5);
    assert.deepEqual(fetched, [API + ONE, API + ONE]);
});

test('different reads are not shared, and a failed one gives nothing and is asked again', async () => {
    const { window, fetched, release } = frame({ [ONE]: { name: 'Alpha', rowCount: 3 } });
    window.eval(readScript);
    const ask = window.sfmcUxToolsContactRead;
    const one = ask(ONE);
    const two = ask(TWO);
    await release();
    assert.equal((await one).name, 'Alpha');
    assert.equal(await two, undefined);
    const again = ask(TWO);
    await release();
    assert.equal(await again, undefined);
    assert.deepEqual(fetched, [API + ONE, API + TWO, API + TWO]);
});

test('an answer that is no JSON or no object gives nothing', async () => {
    const { window } = frame({});
    window.eval(readScript);
    window.fetch = async () => ({ ok: true, json: async () => 'text' });
    assert.equal(await window.sfmcUxToolsContactRead(ONE), undefined);
    window.fetch = async () => ({
        ok: true,
        json: async () => {
            throw new SyntaxError('no JSON');
        },
    });
    assert.equal(await window.sfmcUxToolsContactRead(ONE), undefined);
    window.fetch = async () => {
        throw new TypeError('offline');
    };
    assert.equal(await window.sfmcUxToolsContactRead(ONE), undefined);
});

test('loaded once for each script that uses it, the first copy stays', () => {
    const { window } = frame({});
    window.eval(readScript);
    const first = window.sfmcUxToolsContactRead;
    window.eval(readScript);
    assert.equal(window.sfmcUxToolsContactRead, first);
});

test('opening a data extension sends one request for both scripts; opening it again sends one more', async () => {
    const { window, fetched, release } = frame(
        { [ONE]: { name: 'Alpha', rowCount: 3 } },
        `#admin/data-extension/${ONE}/properties/`,
    );
    // in the order of the manifest: de-info.js with its rule, then contact-builder-reload.js
    window.eval(ruleScript);
    window.eval(readScript);
    // run as in a frame below the Marketing Cloud page, whose top is another window
    window.eval(`((top) => {${infoScript}})({});`);
    window.eval(readScript);
    window.eval(reloadScript);
    await release();
    assert.deepEqual(fetched, [API + ONE]);

    window.location.hash = '#admin/data-extensions';
    await release();
    window.location.hash = `#admin/data-extension/${ONE}/properties/`;
    await release();
    // de-info.js keeps what it read for the page; the count is read again
    assert.deepEqual(fetched, [API + ONE, API + ONE]);
});
