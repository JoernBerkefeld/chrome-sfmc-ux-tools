/*
 * Checks the texts of the extension against their translations. It runs with the tests
 * (test/text-check.test.js) and by itself: node scripts/check-texts.js
 *
 * - every text given to t() or parts() in src is a plain string, or a choice between plain
 *   strings (`isRoles ? 'A' : 'B'`, the form the linter asks for), that can be read as ICU
 *   MessageFormat;
 * - every text of a page of the extension itself (src/options.html) stands in an element with the
 *   attribute data-text, whose text is read the way options.js reads it, and is checked like the
 *   texts of the scripts; or in an element with translate="no", which is never translated;
 * - each language (a folder of src/lang without a region, such as "de") has every text, and no
 *   entry that the source does not use;
 * - a folder with a region ("fr-CH") holds only texts its language has too;
 * - a translation has the arguments of its English text, used the same way, and keeps the name
 *   "SFMC UX Tools";
 * - each folder says the name of its language in language.json, and no text has two different
 *   translations in the areas of one folder.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import process from 'node:process';
import { JSDOM } from 'jsdom';
import { parse } from 'acorn';
import { argumentsOf } from '../src/text-reader.js';
import { baselineOf, readLanguages } from './languages.js';

// the functions that take a text, by their name or the name of the property they are called as
const TEXT_FUNCTIONS = new Set(['t', 'parts']);
// never translated
const PRODUCT = 'SFMC UX Tools';
// the user's decision: Marketing Cloud's metadata type names and product names, and the name
// Business Rule, are never translated, in any language. A translation of an English text that names
// one of them holds the name in Latin script; its plural and capitals may follow the language
// ("Assets", "gli asset").
const UNTRANSLATED_NAMES = [
    'Asset',
    'Content Block',
    'Data Extension',
    'Data Filter',
    'Attribute Group',
    'Attribute Set',
    'Business Rule',
    'Automation',
    'Campaign',
    'Content Area',
    'Data Extract',
    'Delivery Profile',
    'Domain Verification',
    'Email Send Definition',
    'Entry Event',
    'Event Definition',
    'File Location',
    'File Transfer',
    'Filter Activity',
    'Import File',
    'Journey',
    'Mobile Code',
    'Mobile Keyword',
    'MobileConnect',
    'MobilePush',
    'Query Activity',
    'SQL Query',
    'Script Activity',
    'Send Classification',
    'Sender Profile',
    'Transactional Email',
    'Transactional Push',
    'Transactional SMS',
    'Triggered Send',
    'Verification Activity',
    'Content Builder',
    'Email Studio',
    'Automation Studio',
    'Journey Builder',
    'Contact Builder',
    'Mobile Studio',
];

/**
 * Finds the untranslated names an English text holds that its translation lacks.
 *
 * @param {string} english the English text
 * @param {string} translated its translation
 * @returns {string[]} the names missing in the translation
 */
export function missingNamesOf(english, translated) {
    return UNTRANSLATED_NAMES.filter((name) => {
        // the names hold letters only
        const words = name.split(' ');
        return (
            new RegExp(String.raw`\b${words.join(String.raw`\s+`)}s?\b`, 'i').test(english) &&
            !new RegExp(words.join(String.raw`[\s-]+`), 'i').test(translated)
        );
    });
}
// folders of src whose files hold no texts of the extension's own scripts
const SKIPPED = new Set(['lang', 'icons']);
// the files that are read: scripts, and the pages of the extension itself
const SCRIPT = '.js';
const PAGE = '.html';
// on a page: an element that holds one text, the name of an element inside such a text, and what
// is never translated
const TEXT_ATTRIBUTE = 'data-text';
const TEXTS = '[data-text]';
const NAME_ATTRIBUTE = 'data-text-name';
const UNTRANSLATED = '[translate="no"], script, style';

/**
 * Lists the scripts and the pages below a folder.
 *
 * @param {string} directory the folder
 * @param {string} [prefix] its path, as it is reported
 * @returns {{file: string, absolute: string}[]} them
 */
function scriptsOf(directory, prefix = '') {
    const scripts = [];
    const entries = readdirSync(directory, { withFileTypes: true });
    for (const entry of entries) {
        const absolute = path.join(directory, entry.name);
        if (entry.isDirectory()) {
            if (prefix !== '' || !SKIPPED.has(entry.name)) {
                scripts.push(...scriptsOf(absolute, `${prefix}${entry.name}/`));
            }
        } else if (entry.name.endsWith(SCRIPT) || entry.name.endsWith(PAGE)) {
            scripts.push({ file: prefix + entry.name, absolute });
        }
    }
    return scripts;
}

/**
 * Reads a script into its syntax tree.
 *
 * @param {string} code the script
 * @returns {object} the tree
 */
function treeOf(code) {
    const options = { ecmaVersion: 'latest', locations: true };
    try {
        return parse(code, { ...options, sourceType: 'module' });
    } catch {
        return parse(code, { ...options, sourceType: 'script' });
    }
}

/**
 * Reads the text of a call: a plain string, or a choice between plain strings.
 *
 * @param {object} [node] the first argument of the call
 * @returns {string[]|undefined} the texts it can be; nothing when it is anything else
 */
function literalsOf(node) {
    if (node?.type === 'Literal' && typeof node.value === 'string') {
        return [node.value];
    }
    if (node?.type !== 'ConditionalExpression') {
        return;
    }
    const one = literalsOf(node.consequent);
    const other = literalsOf(node.alternate);
    return one && other ? [...one, ...other] : undefined;
}

/**
 * Finds the texts a script gives to t() or parts().
 *
 * @param {string} code the script
 * @param {string} file its name, for the problems
 * @returns {{texts: string[], problems: string[]}} the texts, and the calls whose text is no plain string
 */
export function textsOf(code, file) {
    const texts = [];
    const problems = [];
    /**
     * Looks at a part of the tree and at all parts inside it.
     *
     * @param {unknown} node the part
     */
    const visit = (node) => {
        if (Array.isArray(node)) {
            for (const item of node) {
                visit(item);
            }
            return;
        }
        if (!node || typeof node.type !== 'string') {
            return;
        }
        if (node.type === 'CallExpression') {
            const { callee } = node;
            const name =
                callee.type === 'Identifier'
                    ? callee.name
                    : callee.type === 'MemberExpression' && !callee.computed
                      ? callee.property.name
                      : undefined;
            if (TEXT_FUNCTIONS.has(name)) {
                const found = literalsOf(node.arguments[0]);
                if (found) {
                    texts.push(...found);
                } else {
                    problems.push(
                        `${file}:${node.loc.start.line}: ${name}() needs its text as a plain string`,
                    );
                }
            }
        }
        for (const [key, value] of Object.entries(node)) {
            if (key !== 'loc' && value && typeof value === 'object') {
                visit(value);
            }
        }
    };
    visit(treeOf(code));
    return { texts, problems };
}

/**
 * Reads the text of an element of a page as options.js reads it: the element's own text on one
 * line, with `{name}` for each element inside of it, and its braces as the characters they are.
 *
 * @param {Element} element an element with the attribute data-text
 * @returns {string} the text, in ICU MessageFormat
 */
function pageTextOf(element) {
    let key = '';
    for (const node of element.childNodes) {
        if (node.nodeType === node.TEXT_NODE) {
            key += node.data.replaceAll(/[{}]/g, "'$&'");
        } else if (node.nodeType === node.ELEMENT_NODE) {
            key += `{${node.getAttribute(NAME_ATTRIBUTE)}}`;
        }
    }
    return key.replaceAll(/\s+/g, ' ').trim();
}

/**
 * Finds the texts of a page of the extension itself.
 *
 * @param {string} html the page
 * @param {string} file its name, for the problems
 * @returns {{texts: string[], problems: string[]}} the texts, and what on the page cannot be translated as it is written
 */
export function pageTextsOf(html, file) {
    const texts = [];
    const problems = [];
    const { document, NodeFilter } = new JSDOM(html).window;
    for (const element of document.querySelectorAll(TEXTS)) {
        const text = pageTextOf(element);
        const unnamed = [...element.children].find(
            (child) => !/^[\w-]+$/.test(child.getAttribute(NAME_ATTRIBUTE) ?? ''),
        );
        if (unnamed) {
            problems.push(
                `${file}: <${unnamed.localName}> inside a text needs a name in ${NAME_ATTRIBUTE}: ${text}`,
            );
        } else if (text) {
            texts.push(text);
        } else {
            problems.push(`${file}: an element with ${TEXT_ATTRIBUTE} holds no text`);
        }
    }
    // nothing the page says is left out
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
        const { data, parentElement } = walker.currentNode;
        if (
            data.trim() &&
            !parentElement.hasAttribute(TEXT_ATTRIBUTE) &&
            !parentElement.closest(UNTRANSLATED)
        ) {
            problems.push(
                `${file}: a text stands neither in an element with ${TEXT_ATTRIBUTE} nor in one with translate="no": ${data.trim()}`,
            );
        }
    }
    return { texts, problems };
}

/**
 * Compares a translation with its English text.
 *
 * @param {string} english the English text
 * @param {string} translated its translation
 * @returns {string|undefined} what is wrong; nothing when they fit
 */
export function mismatchOf(english, translated) {
    if (typeof translated !== 'string' || !translated) {
        return 'the translation is empty';
    }
    let wanted;
    let found;
    try {
        wanted = argumentsOf(english);
    } catch {
        // reported with the source
        return;
    }
    try {
        found = argumentsOf(translated);
    } catch (ex) {
        return `the translation cannot be read: ${ex.message}`;
    }
    const names = (list) =>
        Object.keys(list)
            .toSorted((a, b) => a.localeCompare(b))
            .join(', ') || 'none';
    if (names(wanted) !== names(found)) {
        return `arguments differ: ${names(wanted)} in English, ${names(found)} in the translation`;
    }
    // a plain {count} fits a plural of the same name: a language may need no plural there
    const other = Object.keys(wanted).find(
        (name) =>
            wanted[name] !== 'argument' &&
            found[name] !== 'argument' &&
            wanted[name] !== found[name],
    );
    if (other) {
        return `{${other}} is ${wanted[other]} in English and ${found[other]} in the translation`;
    }
    if (english.includes(PRODUCT) !== translated.includes(PRODUCT)) {
        return `the name ${PRODUCT} must stay as it is`;
    }
    const missing = missingNamesOf(english, translated);
    if (missing.length > 0) {
        return `Marketing Cloud's names stay in English: ${missing.join(', ')}`;
    }
}

/**
 * Checks the texts of some scripts against the translations.
 *
 * @param {{file: string, code: string}[]} scripts the scripts and the pages of the extension itself, with their names for the problems
 * @param {Object.<string, {label?: string, areas: Object.<string, Object.<string, string>>}>} languages the translations, from readLanguages
 * @returns {string[]} the problems; empty when all is well
 */
export function compareTexts(scripts, languages) {
    const problems = [];
    const used = new Set();
    for (const { file, code } of scripts) {
        const found = file.endsWith(PAGE) ? pageTextsOf(code, file) : textsOf(code, file);
        problems.push(...found.problems);
        for (const text of found.texts) {
            try {
                argumentsOf(text);
                used.add(text);
            } catch (ex) {
                problems.push(`${file}: a text cannot be read: ${ex.message}`);
            }
        }
    }
    for (const [tag, { label, areas }] of Object.entries(languages)) {
        const isBaseline = baselineOf(tag) === tag;
        const baseline = new Set(
            Object.values(languages[baselineOf(tag)]?.areas ?? {}).flatMap((table) =>
                Object.keys(table),
            ),
        );
        const seen = new Map();
        if (typeof label !== 'string' || !label) {
            problems.push(
                `lang/${tag}/language.json: "label" with the name of the language is missing`,
            );
        }
        if (!Object.keys(languages).includes(baselineOf(tag))) {
            problems.push(`lang/${tag}: the language folder lang/${baselineOf(tag)} is missing`);
        }
        for (const [area, table] of Object.entries(areas)) {
            const where = `lang/${tag}/${area}.json`;
            for (const [english, translated] of Object.entries(table)) {
                if (!used.has(english)) {
                    problems.push(`${where}: not used by the source: ${english}`);
                } else if (!isBaseline && !baseline.has(english)) {
                    problems.push(`${where}: not in lang/${baselineOf(tag)}: ${english}`);
                }
                if (seen.has(english) && seen.get(english) !== translated) {
                    problems.push(`${where}: translated differently in another area: ${english}`);
                }
                seen.set(english, translated);
                const mismatch = mismatchOf(english, translated);
                if (mismatch) {
                    problems.push(`${where}: ${mismatch}: ${english}`);
                }
            }
        }
        if (isBaseline) {
            for (const text of used) {
                if (!seen.has(text)) {
                    problems.push(`lang/${tag}: no translation of: ${text}`);
                }
            }
        }
    }
    return problems;
}

/**
 * Checks the texts of the source against the translations.
 *
 * @param {string} sourceDirectory the folder of the scripts and pages, with the translations in its folder "lang"
 * @returns {string[]} the problems; empty when all is well
 */
export function checkTexts(sourceDirectory) {
    const scripts = scriptsOf(sourceDirectory).map(({ file, absolute }) => ({
        file,
        code: readFileSync(absolute, 'utf8'),
    }));
    return compareTexts(scripts, readLanguages(path.join(sourceDirectory, 'lang')));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const problems = checkTexts(fileURLToPath(new URL('../src', import.meta.url)));
    process.stdout.write(
        problems.length > 0
            ? `${problems.join('\n')}\n${problems.length} problem(s) with the texts\n`
            : 'the texts and their translations fit\n',
    );
    process.exitCode = problems.length > 0 ? 1 : 0;
}
