/*
 * SFMC UX Tools — reads the texts of the extension, which are written in ICU MessageFormat, the
 * syntax translators and their tools know. Only the part of it that the extension uses:
 *
 * - `{name}`: a value;
 * - `{count, plural, =0 {none} one {# user} other {# users}}`: by number, with the rules of the
 *   language (Intl.PluralRules); `#` is the number; `offset:1` and `selectordinal` are read too;
 * - `{kind, select, role {...} other {...}}`: by word;
 * - `{when, date, short|medium|long|full}`, `{when, time, ...}`, `{n, number}` (also `integer`
 *   and `percent`): through Intl in the language of the user;
 * - any of them inside the texts of a plural or a select;
 * - `'{'` and `'}'` for the characters themselves, `''` for an apostrophe.
 *
 * This file is the source of a part of text.js and text-page.js: the build puts it into both, and
 * the check of the texts (scripts/check-texts.js) reads the texts with it. It is not shipped by
 * itself and uses nothing of the browser.
 */

const SELECTING = new Set(['plural', 'selectordinal', 'select']);
const FORMATTING = new Set(['number', 'date', 'time']);
const STYLES = new Set(['short', 'medium', 'long', 'full']);
const NAME = /^[\w-]+$/;
const SPACE = /\s/;
const read = new Map();

/**
 * Reads a text into its parts.
 *
 * @param {string} message the text
 * @returns {(string|object)[]} its parts: texts, and `{name, type, style, offset, options}` per argument; `{type: 'number-sign'}` for the `#` of a plural
 * @throws {SyntaxError} when the text is not written as described above
 */
export function parse(message) {
    if (read.has(message)) {
        return read.get(message);
    }
    let at = 0;
    /**
     * Says what is wrong with the text.
     *
     * @param {string} what the problem
     * @returns {SyntaxError} the error
     */
    const wrong = (what) => new SyntaxError(`${what} at ${at} in: ${message}`);
    /**
     * Skips spaces.
     */
    const skip = () => {
        while (at < message.length && SPACE.test(message[at])) {
            at++;
        }
    };
    /**
     * Reads a word up to the next space, comma or brace.
     *
     * @returns {string} the word; empty when there is none
     */
    const word = () => {
        skip();
        const from = at;
        while (at < message.length && !SPACE.test(message[at]) && !',{}'.includes(message[at])) {
            at++;
        }
        const found = message.slice(from, at);
        skip();
        return found;
    };
    /**
     * Reads the texts a plural or a select chooses from.
     *
     * @param {boolean} isCounting true for a plural
     * @param {boolean} isCounted true inside a plural, where `#` is the number
     * @returns {{offset: number, options: Object.<string, (string|object)[]>}} them by their selector
     */
    const choices = (isCounting, isCounted) => {
        const options = {};
        let offset = 0;
        let selector = word();
        if (isCounting && selector.startsWith('offset:')) {
            offset = Number(selector.slice(7));
            if (!Number.isSafeInteger(offset)) {
                throw wrong('offset is no whole number');
            }
            selector = word();
        }
        while (selector) {
            if (message[at] !== '{') {
                throw wrong(`"${selector}" has no text in braces`);
            }
            at++;
            options[selector] = sequence(isCounting || isCounted);
            at++;
            selector = word();
        }
        if (!Object.hasOwn(options, 'other')) {
            throw wrong('"other" is missing');
        }
        return { offset, options };
    };
    /**
     * Reads an argument, after its opening brace.
     *
     * @param {boolean} isCounted true inside a plural
     * @returns {object} the argument
     */
    const argument = (isCounted) => {
        const name = word();
        if (!NAME.test(name)) {
            throw wrong('an argument needs a name');
        }
        let found = { name, type: 'argument' };
        if (message[at] === ',') {
            at++;
            const type = word();
            if (SELECTING.has(type)) {
                if (message[at] !== ',') {
                    throw wrong(`${type} needs its texts`);
                }
                at++;
                found = { name, type, ...choices(type !== 'select', isCounted) };
            } else if (FORMATTING.has(type)) {
                found = { name, type };
                if (message[at] === ',') {
                    at++;
                    found.style = word();
                }
            } else {
                throw wrong(`"${type}" is not read`);
            }
        }
        if (message[at] !== '}') {
            throw wrong('a closing brace is missing');
        }
        at++;
        return found;
    };
    /**
     * Reads texts and arguments up to the closing brace of what holds them, or to the end.
     *
     * @param {boolean} isCounting true inside a plural, where `#` is the number
     * @param {boolean} [isOutermost] true for the whole text
     * @returns {(string|object)[]} the parts
     */
    const sequence = (isCounting, isOutermost = false) => {
        const found = [];
        let text = '';
        /**
         * Ends the text that was read so far.
         */
        const end = () => {
            if (!text) {
                return;
            }

            found.push(text);
            text = '';
        };
        while (at < message.length) {
            const character = message[at];
            const next = message[at + 1];
            if (character === "'" && next === "'") {
                text += "'";
                at += 2;
            } else if (character === "'" && ('{}'.includes(next) || (isCounting && next === '#'))) {
                // quoted: up to the next single apostrophe
                at++;
                while (at < message.length && (message[at] !== "'" || message[at + 1] === "'")) {
                    at += message[at] === "'" ? 2 : 1;
                    text += message[at - 1];
                }
                at++;
            } else if (character === '{') {
                end();
                at++;
                found.push(argument(isCounting));
            } else if (character === '}') {
                if (isOutermost) {
                    throw wrong('a closing brace without an opening one');
                }
                end();
                return found;
            } else if (character === '#' && isCounting) {
                end();
                found.push({ type: 'number-sign' });
                at++;
            } else {
                text += character;
                at++;
            }
        }
        if (!isOutermost) {
            throw wrong('a closing brace is missing');
        }
        end();
        return found;
    };
    const found = sequence(false, true);
    read.set(message, found);
    return found;
}

/**
 * Lists the arguments of a text, also those inside its plurals and selects.
 *
 * @param {string} message the text
 * @returns {Object.<string, string>} per name of an argument what it is used as: "argument" for a plain value, otherwise its types, sorted and joined by a comma
 * @throws {SyntaxError} when the text cannot be read
 */
export function argumentsOf(message) {
    const types = {};
    /**
     * Takes note of the arguments of some parts.
     *
     * @param {(string|object)[]} some the parts
     */
    const note = (some) => {
        for (const part of some) {
            if (typeof part === 'string' || !part.name) {
                continue;
            }
            types[part.name] ??= new Set();
            if (part.type !== 'argument') {
                types[part.name].add(part.type);
            }
            const options = Object.values(part.options ?? {});
            for (const option of options) {
                note(option);
            }
        }
    };
    note(parse(message));
    return Object.fromEntries(
        Object.entries(types).map(([name, found]) => [
            name,
            [...found].toSorted((a, b) => a.localeCompare(b)).join(',') || 'argument',
        ]),
    );
}

/**
 * Makes sure a language can be given to Intl.
 *
 * @param {string} [language] a tag such as "de-DE"
 * @returns {string} the tag as Intl writes it; "en" when it is none
 */
export function languageOf(language) {
    try {
        return Intl.getCanonicalLocales(language)[0] ?? 'en';
    } catch {
        return 'en';
    }
}

/**
 * Writes a date, a time or a number the way the language does.
 *
 * @param {{type: string, style?: string}} part the argument
 * @param {unknown} value its value
 * @param {string} language the language
 * @returns {string} the text
 */
function written(part, value, language) {
    if (part.type === 'number') {
        return new Intl.NumberFormat(language, {
            ...(part.style === 'percent' && { style: 'percent' }),
            ...(part.style === 'integer' && { maximumFractionDigits: 0 }),
        }).format(value);
    }
    const style = STYLES.has(part.style) ? part.style : 'medium';
    return new Intl.DateTimeFormat(language, {
        [part.type === 'date' ? 'dateStyle' : 'timeStyle']: style,
    }).format(value);
}

/**
 * Fills a text with its values, and keeps values that are no text apart.
 *
 * @param {string} message the text, in ICU MessageFormat
 * @param {Object.<string, unknown>} [values] the values of its arguments
 * @param {string} [language] the language whose rules for plurals, numbers and dates are used
 * @returns {unknown[]} the pieces in their order: texts, and between them each value that is neither a text nor a number (an element of the page, for example) as it was given. A text that cannot be read comes back as it is; an argument without a value stays as written
 */
export function formatToParts(message, values = {}, language = 'en') {
    let read;
    try {
        read = parse(message);
    } catch {
        return [message];
    }
    const locale = languageOf(language);
    const pieces = [];
    /**
     * Adds a piece; texts that follow each other become one.
     *
     * @param {unknown} piece a text, a number or something else
     */
    const add = (piece) => {
        const isText = typeof piece === 'string' || typeof piece === 'number';
        if (isText && typeof pieces.at(-1) === 'string') {
            pieces[pieces.length - 1] += String(piece);
        } else {
            pieces.push(isText ? String(piece) : piece);
        }
    };
    /**
     * Fills some parts.
     *
     * @param {(string|object)[]} some the parts
     * @param {number} [counted] the number of the plural around them
     */
    const fill = (some, counted) => {
        for (const part of some) {
            if (typeof part === 'string') {
                add(part);
                continue;
            }
            if (part.type === 'number-sign') {
                add(new Intl.NumberFormat(locale).format(counted));
                continue;
            }
            const value = values[part.name];
            if (value === undefined || value === null) {
                add(`{${part.name}}`);
            } else if (part.type === 'argument') {
                add(value);
            } else if (part.type === 'select') {
                fill(part.options[value] ?? part.options.other, counted);
            } else if (SELECTING.has(part.type)) {
                const number = Number(value);
                const rules = new Intl.PluralRules(locale, {
                    type: part.type === 'plural' ? 'cardinal' : 'ordinal',
                });
                const option =
                    part.options[`=${number}`] ??
                    part.options[rules.select(number - part.offset)] ??
                    part.options.other;
                fill(option, number - part.offset);
            } else {
                add(written(part, value, locale));
            }
        }
    };
    try {
        fill(read);
    } catch {
        return [message];
    }
    return pieces;
}

/**
 * Fills a text with its values.
 *
 * @param {string} message the text, in ICU MessageFormat
 * @param {Object.<string, unknown>} [values] the values of its arguments
 * @param {string} [language] the language whose rules for plurals, numbers and dates are used
 * @returns {string} the text
 */
export function format(message, values, language) {
    return formatToParts(message, values, language).join('');
}
