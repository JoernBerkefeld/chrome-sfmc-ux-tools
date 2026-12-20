/*
 * SFMC UX Tools — the texts of the extension in the language of the Marketing Cloud user, for the
 * scripts of the page's world. It is the first script of each of their manifest entries, and
 * offers what text.js offers in the extension's world: `sfmcUxToolsText.t`, `.parts`, `.ready`
 * and `.language`.
 *
 * This world cannot read what the extension stored. It gets language and table from text.js of
 * the same frame, through events on the document. The two worlds start in no fixed order, so this
 * script asks, and text.js also announces by itself.
 *
 * `ready` never hangs: it is already settled on other hosts than Marketing Cloud's (Marketing
 * Cloud Next, for example), and settles with English when nothing answers within CAP.
 *
 * A file of its own, because Chrome runs a file listed for both worlds of a page in the
 * extension's world only. The build bundles it with text-reader.js.
 */
import { format, formatToParts, languageOf } from './text-reader.js';

(() => {
    'use strict';

    if (globalThis.sfmcUxToolsText) {
        return;
    }
    const ASK_EVENT = 'sfmc-ux-tools:text:ask';
    const ANNOUNCE_EVENT = 'sfmc-ux-tools:text:announce';
    // how long a frame waits for text.js before it draws in English, in milliseconds
    const CAP = 1500;
    const isMarketingCloud = /^[\w-]+\.[a-z\d-]+\.(?:marketingcloudapps|exacttarget)\.com$/i.test(
        location.hostname,
    );
    let language = 'en';
    let table = {};

    const ready = isMarketingCloud
        ? new Promise((resolve) => {
              /**
               * Takes what text.js announced.
               *
               * @param {CustomEvent} [event] the announcement; nothing when none came in time
               */
              const take = (event) => {
                  document.removeEventListener(ANNOUNCE_EVENT, take);
                  try {
                      const told = JSON.parse(event.detail);
                      if (typeof told.language === 'string' && told.table) {
                          language = languageOf(told.language);
                          ({ table } = told);
                      }
                  } catch {
                      // no answer, or none that can be read: English
                  }
                  resolve(language);
              };
              document.addEventListener(ANNOUNCE_EVENT, take);
              setTimeout(take, CAP);
              document.dispatchEvent(new CustomEvent(ASK_EVENT));
          })
        : Promise.resolve(language);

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
    };
})();
