/*
 * SFMC UX Tools — one way to read data extensions in Contact Builder's frame, for de-info.js and
 * contact-builder-reload.js. Both run in that frame, in the extension's world, and both read a data
 * extension when it is opened. A read that still waits for its answer is shared, so opening a data
 * extension sends one request. An answer is not kept: a read after it asks Marketing Cloud again.
 *
 * It reads Marketing Cloud's documented REST API through Contact Builder's own route to it.
 */
// eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object; the manifest loads this file before each script that uses it
globalThis.sfmcUxToolsContactRead ??= (() => {
    'use strict';

    const API = '/contactsmeta/fuelapi/data/v1/customobjects/';
    // reads that wait for their answer, by what they read in small letters
    const waiting = new Map();

    /**
     * Reads from the API. It never throws.
     *
     * @param {string} path what follows the address of the data extensions
     * @returns {Promise.<object|undefined>} the answer; nothing when there is none or it is an error
     */
    async function ask(path) {
        try {
            const response = await fetch(API + path, {
                cache: 'no-store',
                credentials: 'same-origin',
                headers: { Accept: 'application/json' },
                method: 'GET',
                redirect: 'error',
            });
            if (!response.ok) {
                return;
            }
            const body = await response.json();
            return typeof body === 'object' && body !== null ? body : undefined;
        } catch {
            // no answer, or one that is no JSON: not read
        }
    }

    /**
     * Reads from the API, then lets the next read ask again. It never throws.
     *
     * @param {string} path what follows the address of the data extensions
     * @param {string} key the path in small letters, under which the read waits
     * @returns {Promise.<object|undefined>} the answer; nothing when there is none or it is an error
     */
    async function askOnce(path, key) {
        try {
            return await ask(path);
        } finally {
            waiting.delete(key);
        }
    }

    /**
     * Reads from the API, or waits for the same read that was already sent. It never throws.
     *
     * @param {string} path what follows the address of the data extensions
     * @returns {Promise.<object|undefined>} the answer; nothing when there is none or it is an error
     */
    return function read(path) {
        const key = path.toLowerCase();
        if (!waiting.has(key)) {
            waiting.set(key, askOnce(path, key));
        }
        return waiting.get(key);
    };
})();
