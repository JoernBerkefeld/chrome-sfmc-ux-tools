/*
 * SFMC UX Tools — the texts of the code editor's features in the language of the Marketing Cloud
 * user.
 *
 * They come from the script of the texts that runs before the scripts of the editor: text-page.js
 * in the page's own script world, text.js where the extension loads the editor into its own world
 * (the panel Transactional Messages). Marketing Cloud Next's content editor has neither, as it
 * has no language source: there the English texts are read by the same reader, and nothing is
 * waited for.
 *
 * The English text in the code is the key, written in ICU MessageFormat: `t('Checking…')`.
 */
import { format, formatToParts } from '../text-reader.js';

const given = globalThis.sfmcUxToolsText;

export const { t, parts, ready } = given ?? {
    /**
     * Gives an English text with its values.
     *
     * @param {string} english the text, in ICU MessageFormat
     * @param {Object.<string, unknown>} [values] the values of its arguments
     * @returns {string} the text
     */
    t: (english, values) => format(english, values),
    /**
     * Gives an English text in pieces, for a sentence that holds an element.
     *
     * @param {string} english the text, in ICU MessageFormat
     * @param {Object.<string, unknown>} [values] the values of its arguments; an element stays an element
     * @returns {unknown[]} the pieces
     */
    parts: (english, values) => formatToParts(english, values),
    ready: Promise.resolve(),
};

/**
 * Runs what sets the editors up, which draws texts: once the language of the user is known, and
 * at once where none is waited for.
 *
 * @param {() => void} start what to run
 */
export async function whenReady(start) {
    if (given) {
        await ready;
    }
    start();
}
