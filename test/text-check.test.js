import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { checkTexts, compareTexts, mismatchOf, textsOf } from '../scripts/check-texts.js';
import { readLanguages } from '../scripts/languages.js';

const source = fileURLToPath(new URL('../src', import.meta.url));

test('text check: every text of the source is translated in each language, and nothing is left over', () => {
    assert.deepEqual(checkTexts(source), []);
});

test('text check: the released languages say their name', () => {
    const languages = readLanguages(fileURLToPath(new URL('../src/lang', import.meta.url)));
    assert.equal(languages.de.label, 'German');
    assert.ok(Object.keys(languages.de.areas).includes('setup'));
});

test('text check: the texts of t() and parts() are found, however they are called', () => {
    const code = [
        '',
        'const { t } = globalThis.sfmcUxToolsText ?? { t: (text) => text };',
        "const a = t('One');",
        'const b = text.t("Two {count}", { count: 2 });',
        "const c = element.append(...parts('Three {link}', { link }));",
        "const d = other('Not a text');",
        'const e = t(name);',
        'const f = t(`Template`);',
        "const g = t('Four ' + name);",
        'const h = t();',
        "const i = t(isRoles ? 'Six' : isUnits ? 'Seven' : 'Eight');",
        "const j = t(isRoles ? 'Nine' : name);",
    ].join('\n');
    assert.deepEqual(textsOf(code, 'some.js'), {
        texts: ['One', 'Two {count}', 'Three {link}', 'Six', 'Seven', 'Eight'],
        problems: [
            'some.js:7: t() needs its text as a plain string',
            'some.js:8: t() needs its text as a plain string',
            'some.js:9: t() needs its text as a plain string',
            'some.js:10: t() needs its text as a plain string',
            'some.js:12: t() needs its text as a plain string',
        ],
    });
    // a module is read too
    assert.deepEqual(textsOf("import { x } from './x.js';\nexport const y = t('Five');", 'm.js'), {
        texts: ['Five'],
        problems: [],
    });
});

test('text check: a translation needs the arguments of its English text', () => {
    const users = '{count, plural, one {# user} other {# users}} of {name}';
    assert.equal(
        mismatchOf(users, '{count, plural, one {# Benutzer} other {# Benutzer}} von {name}'),
        undefined,
    );
    // a plain value in place of a plural, and the other way round
    assert.equal(mismatchOf(users, '{count} Benutzer von {name}'), undefined);
    assert.equal(
        mismatchOf('{count} left', '{count, plural, one {# übrig} other {# übrig}}'),
        undefined,
    );
    // other plural forms than English has
    assert.equal(
        mismatchOf(users, '{count, plural, one {# a} few {# b} many {# c} other {# d}} {name}'),
        undefined,
    );
    assert.match(
        mismatchOf(users, '{count} Benutzer'),
        /^arguments differ: count, name in English, count in/,
    );
    assert.match(
        mismatchOf('Save', 'Speichern {name}'),
        /^arguments differ: none in English, name in/,
    );
    assert.match(
        mismatchOf(users, '{count, select, other {x}} {name}'),
        /^\{count\} is plural in English and select/,
    );
    assert.match(
        mismatchOf('{when, date, short}', '{when, time, short}'),
        /^\{when\} is date in English and time/,
    );
    assert.match(
        mismatchOf(users, '{count, plural, one {# x}} {name}'),
        /^the translation cannot be read/,
    );
    assert.equal(mismatchOf('Save', ''), 'the translation is empty');
    assert.equal(mismatchOf('Save', 7), 'the translation is empty');
});

test('text check: the name of the extension stays as it is', () => {
    assert.equal(
        mismatchOf('SFMC UX Tools: added this.', 'SFMC UX Tools: hat dies hinzugefügt.'),
        undefined,
    );
    assert.match(
        mismatchOf('SFMC UX Tools: added this.', 'SFMC-UX-Werkzeuge: hat dies hinzugefügt.'),
        /must stay/,
    );
    assert.match(mismatchOf('Added this.', 'SFMC UX Tools: hat dies hinzugefügt.'), /must stay/);
});

test("text check: Marketing Cloud's names stay in English in every language", () => {
    // plural and capitals may follow the language; words may be joined by a hyphen
    assert.equal(mismatchOf('Delete assets', 'Assets löschen'), undefined);
    assert.equal(mismatchOf('Delete this asset', 'Elimina gli asset'), undefined);
    assert.equal(mismatchOf('Pause the journey', 'Journeyを一時停止'), undefined);
    assert.equal(mismatchOf('Data extension fields', 'Data-Extension-Felder'), undefined);
    assert.equal(mismatchOf('Search the business rules', 'Business Rules durchsuchen'), undefined);
    assert.match(
        mismatchOf('Search the business rules', 'Geschäftsregeln durchsuchen'),
        /: Business Rule$/,
    );
    // a word that only starts like a name is no name
    assert.equal(mismatchOf('Automated runs', 'Ausführungen'), undefined);
    assert.match(
        mismatchOf('Pause automations', 'Automatisierungen pausieren'),
        /^Marketing Cloud's names stay in English: Automation$/,
    );
    assert.match(
        mismatchOf(
            'Copy the data extension of the journey',
            'Copier l’extension de données du parcours',
        ),
        /: Data Extension, Journey$/,
    );
});

test('text check: what is wrong in a source and its translations is reported', () => {
    // some texts as they should be written, and two that have to be reported
    const code = [
        'const { t, parts } = globalThis.sfmcUxToolsText;',
        'export const texts = (count, name) => [',
        "    t('Save'),",
        "    t('Cancel'),",
        "    t('Only in the source'),",
        "    t('{count, plural, one {# row} other {# rows}} of {name}', { count, name }),",
        "    t('SFMC UX Tools: added this.'),",
        "    globalThis.sfmcUxToolsText.t('{count} left', { count }),",
        "    parts('Open {link} now', { link: name }),",
        "    t('{kind, select, a {A} other {B}}', { kind: name }),",
        "    t('Delete {name}', { name }),",
        '    t(`Hello ${name}`),',
        "    t('Broken {'),",
        '];',
    ].join('\n');
    const languages = readLanguages(
        fileURLToPath(new URL('fixtures/text-check/lang', import.meta.url)),
    );
    assert.deepEqual(compareTexts([{ file: 'sample.js', code }], languages), [
        'sample.js:12: t() needs its text as a plain string',
        'sample.js: a text cannot be read: an argument needs a name at 8 in: Broken {',
        'lang/de/main.json: arguments differ: count, name in English, anzahl, name in the translation: {count, plural, one {# row} other {# rows}} of {name}',
        'lang/de/main.json: the name SFMC UX Tools must stay as it is: SFMC UX Tools: added this.',
        'lang/de/main.json: {kind} is select in English and plural in the translation: {kind, select, a {A} other {B}}',
        'lang/de/main.json: the translation cannot be read: a closing brace is missing at 13 in: Löschen {name: Delete {name}',
        'lang/de/main.json: not used by the source: Unused text',
        'lang/de/other.json: translated differently in another area: Save',
        // a language needs every text
        'lang/de: no translation of: Only in the source',
        // a language with a region needs only what differs, and only texts its language has
        'lang/de-CH/language.json: "label" with the name of the language is missing',
        'lang/de-CH/main.json: not in lang/de: Only in the source',
        'lang/it-CH: the language folder lang/it is missing',
        'lang/it-CH/main.json: not in lang/it: Save',
    ]);
});
