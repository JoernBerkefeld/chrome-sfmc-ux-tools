/*
 * SFMC UX Tools — the texts of the extension in the language of the Marketing Cloud user, for the
 * scripts of the extension's own world. It is the first script of each of their manifest entries.
 *
 * The English text in the code is the key: `t('Choose where first.')`, written in ICU
 * MessageFormat (see text-reader.js). A text is looked up in the table of the user's language;
 * without an entry the English text itself is used, so a missing translation is never a broken
 * text.
 *
 * The language is the one Marketing Cloud writes on its own page (`<html lang>`, the Culture Code
 * of the user). On that page this script reads it there and stores it per stack; in the frames of
 * the apps it reads what was stored. Nothing is asked of the background worker.
 *
 * The language that was stored last is also kept as the one last seen: the pages of the extension
 * itself (its options, which are also the popup of its icon) have no Marketing Cloud page around
 * them and are written in that language. And the Marketing Cloud page tells the background worker
 * that its language is stored, which then says the hover of the extension's icon in it, for that
 * tab.
 *
 * The scripts of the page's world (text-page.js) get language and table from here, through events
 * on the document: they ask, and this script also announces them once it knows them.
 *
 * `ready` never hangs: it is already settled on other hosts than Marketing Cloud's (but for the
 * extension's own pages), and settles with English when the extension's API fails (an extension
 * that was updated under an open page) or when the answer takes longer than CAP. The Marketing
 * Cloud page itself waits for the language it writes, at most PAGE_CAP, then uses the stored one.
 *
 * The build bundles this file with text-reader.js and writes the list of languages into it.
 */
/* global __SFMC_UX_TOOLS_LANGUAGES__ -- replaced by the build with the folders of src/lang */
import { format, formatToParts, languageOf } from './text-reader.js';

(() => {
    'use strict';

    // several manifest entries of a frame bring this script: the first one counts
    if (globalThis.sfmcUxToolsText) {
        return;
    }
    // where the languages are stored, by stack: { s7: 'de-DE' }
    const STORED = 'sfmcUxToolsLanguage';
    // where the language that was stored last is kept, whichever stack it was seen on: 'de-DE'
    const LAST_SEEN = 'sfmcUxToolsLanguageLastSeen';
    // tells the background worker that the language of this tab's stack is stored
    const SEEN_MESSAGE = 'sfmc-ux-tools:text:language-seen';
    const ASK_EVENT = 'sfmc-ux-tools:text:ask';
    const ANNOUNCE_EVENT = 'sfmc-ux-tools:text:announce';
    // how long a frame waits for its language before it draws in English, in milliseconds
    const CAP = 1000;
    // how long the Marketing Cloud page waits at most for the language it writes (it takes about
    // three seconds), so that a page that never writes one still gets the extension's features
    const PAGE_CAP = 15_000;
    const LANGUAGES = __SFMC_UX_TOOLS_LANGUAGES__;
    const [, app, stack] =
        /^([\w-]+)\.([a-z\d-]+)\.(?:marketingcloudapps|exacttarget)\.com$/i.exec(
            location.hostname,
        ) ?? [];
    // the Marketing Cloud page itself, which says the language of the user
    const isShell = app?.toLowerCase() === 'mc' && top === globalThis;
    // a page of the extension itself: its options, which are also the popup of its icon
    const isOwnPage = location.protocol === 'chrome-extension:';
    let language = 'en';
    let table = {};
    // the folder of src/lang the table comes from, for example "de"; empty for English
    let shipped = '';

    /**
     * Finds the table of a language: of the full tag, else of the language alone.
     *
     * @param {string} tag the language of the user, for example "fr-CH"
     * @returns {string|undefined} the name of the table; nothing when the extension has none, which means English
     */
    function tableOf(tag) {
        const wanted = tag.toLowerCase();
        const [alone] = wanted.split('-', 1);
        return (
            LANGUAGES.find((name) => name.toLowerCase() === wanted) ??
            LANGUAGES.find((name) => name.toLowerCase() === alone)
        );
    }

    /**
     * Waits until Marketing Cloud has written the user's language on its page. It does so with
     * its scripts, seconds after the page has loaded, and before it draws its menus, which is
     * where the extension adds its own. What was stored is the language of the last visit, which
     * is outdated right after the user changed it, so it is used only when Marketing Cloud has
     * written nothing within PAGE_CAP.
     *
     * @returns {Promise.<string>} the language, for example "de-DE"; empty after PAGE_CAP
     */
    function pageLanguage() {
        const root = document.documentElement;
        if (root.lang) {
            return Promise.resolve(root.lang);
        }
        return new Promise((resolve) => {
            const watch = new MutationObserver(() => {
                if (!root.lang) {
                    return;
                }

                watch.disconnect();
                clearTimeout(giveUp);
                resolve(root.lang);
            });
            const giveUp = setTimeout(() => {
                watch.disconnect();
                resolve('');
            }, PAGE_CAP);
            watch.observe(root, { attributes: true, attributeFilter: ['lang'] });
        });
    }

    /**
     * Reads the language of the user and its table.
     *
     * @returns {Promise.<{language: string, table: Object.<string, string>, shipped: string}|undefined>} the language, its table and the table's folder; nothing when no language is known
     */
    async function load() {
        let tag = isShell ? await pageLanguage() : '';
        if (!tag) {
            const stored = await chrome.storage.local.get([STORED, LAST_SEEN]);
            tag = isOwnPage ? stored[LAST_SEEN] : stored[STORED]?.[stack];
        }
        if (typeof tag !== 'string' || !tag) {
            return;
        }
        const name = tableOf(tag);
        let found = {};
        if (name) {
            const response = await fetch(chrome.runtime.getURL(`lang/${name}.json`));
            found = await response.json();
        }
        return { language: languageOf(tag), table: found, shipped: name ?? '' };
    }

    /**
     * Stores the language Marketing Cloud writes on its page, for the frames of the same stack
     * and, as the one last seen, for the extension's own pages. Then tells the background worker,
     * for the hover of the extension's icon in this tab.
     */
    async function store() {
        const tag = document.documentElement.lang;
        if (!tag) {
            return;
        }
        try {
            const kept = await chrome.storage.local.get([STORED, LAST_SEEN]);
            const stored = kept[STORED] ?? {};
            if (stored[stack] !== tag || kept[LAST_SEEN] !== tag) {
                await chrome.storage.local.set({
                    [STORED]: { ...stored, [stack]: tag },
                    [LAST_SEEN]: tag,
                });
            }
            await chrome.runtime.sendMessage({ type: SEEN_MESSAGE });
        } catch {
            // the extension was updated under this page: the frames keep what was stored
        }
    }

    /**
     * Tells the scripts of the page's world the language and its table.
     */
    function announce() {
        document.dispatchEvent(
            new CustomEvent(ANNOUNCE_EVENT, { detail: JSON.stringify({ language, table }) }),
        );
    }

    /**
     * Finds out the language and its table. It never throws, and only the Marketing Cloud page
     * itself waits longer than CAP, at most PAGE_CAP.
     *
     * @returns {Promise.<string>} the language the texts are written in from then on
     */
    async function settle() {
        let found;
        try {
            // the Marketing Cloud page waits for its own language, see pageLanguage
            found = await (isShell
                ? load()
                : Promise.race([
                      load(),
                      new Promise((resolve) => {
                          setTimeout(resolve, CAP);
                      }),
                  ]));
        } catch {
            // the extension was updated under this page, or its table cannot be read: English
        }
        if (found) {
            ({ language, table, shipped } = found);
        }
        return language;
    }

    const ready = stack || isOwnPage ? settle() : Promise.resolve(language);

    /**
     * Announces language and table as soon as they are known.
     */
    async function tell() {
        await ready;
        announce();
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the files of one content script entry share the texts through the global object
    globalThis.sfmcUxToolsText = {
        /**
         * Gives a text in the language of the user.
         *
         * @param {string} text the English text, in ICU MessageFormat; a plain literal, so that the check of the texts can read it
         * @param {Object.<string, unknown>} [values] the values of its arguments
         * @returns {string} the text
         */
        t: (text, values) => format(table[text] ?? text, values, language),
        /**
         * Gives a text in pieces, for a sentence that holds a link or another element.
         *
         * @param {string} text the English text, as for t
         * @param {Object.<string, unknown>} [values] the values of its arguments; an element stays an element
         * @returns {unknown[]} the pieces in the order of the language, for `element.append(...pieces)`
         */
        parts: (text, values) => formatToParts(table[text] ?? text, values, language),
        ready,
        /**
         * The language the texts are written in.
         *
         * @returns {string} its tag, for example "de-DE"; "en" until `ready` settled
         */
        get language() {
            return language;
        },
        /**
         * The folder of src/lang the texts come from.
         *
         * @returns {string} for example "de"; empty when the texts are English
         */
        get shipped() {
            return shipped;
        },
        /**
         * The English text that a text without arguments was translated from.
         *
         * @param {string} shown the text as t gave it
         * @returns {string} its English original; the text itself when it is English
         */
        englishOf: (shown) =>
            Object.keys(table).find((english) => table[english] === shown) ?? shown,
    };

    if (stack) {
        document.addEventListener(ASK_EVENT, tell);
        tell();
    }
    if (!isShell) {
        return;
    }

    store();
    new MutationObserver(store).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['lang'],
    });
})();
