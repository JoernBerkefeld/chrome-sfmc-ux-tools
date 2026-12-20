import assert from 'node:assert/strict';
import { test } from 'node:test';
import { argumentsOf, format, formatToParts, languageOf, parse } from '../src/text-reader.js';

const USERS = '{count, plural, =0 {no users} one {# user} other {# users}}';

test('text reader: a text without arguments stays as it is', () => {
    assert.equal(format('Choose where first.'), 'Choose where first.');
    assert.equal(format(''), '');
});

test('text reader: a named value is filled in, also more than once', () => {
    assert.equal(
        format('{done} of {total} users, {done} done', { done: 3, total: 12 }),
        '3 of 12 users, 3 done',
    );
    assert.equal(format('Hello { name }!', { name: 'Ada' }), 'Hello Ada!');
});

test('text reader: an argument without a value stays as written', () => {
    assert.equal(format('Hello {name}!'), 'Hello {name}!');
    assert.equal(format('Hello {name}!', { name: null }), 'Hello {name}!');
    assert.equal(format('{count} left', { count: 0 }), '0 left');
});

test('text reader: a plural chooses by number, an exact number first', () => {
    assert.equal(format(USERS, { count: 0 }), 'no users');
    assert.equal(format(USERS, { count: 1 }), '1 user');
    assert.equal(format(USERS, { count: 2 }), '2 users');
    assert.equal(
        format('{count, plural, =1 {exactly one} one {# thing} other {# things}}', { count: 1 }),
        'exactly one',
    );
});

test('text reader: the number sign is written the way the language writes numbers', () => {
    assert.equal(format(USERS, { count: 12345 }, 'en'), '12,345 users');
    assert.equal(format(USERS, { count: 12345 }, 'de'), '12.345 users');
});

test('text reader: a plural follows the rules of the language', () => {
    const polish = '{count, plural, one {# plik} few {# pliki} many {# plików} other {# pliku}}';
    assert.equal(format(polish, { count: 1 }, 'pl'), '1 plik');
    assert.equal(format(polish, { count: 3 }, 'pl'), '3 pliki');
    assert.equal(format(polish, { count: 5 }, 'pl'), '5 plików');
    // a language without a form for one
    assert.equal(format('{count, plural, other {#件}}', { count: 1 }, 'ja'), '1件');
    // a form the text does not have falls back to "other"
    assert.equal(format('{count, plural, other {# rows}}', { count: 1 }, 'en'), '1 rows');
});

test('text reader: a plural with an offset, as in the ICU examples', () => {
    const guests =
        '{guests, plural, offset:1 =0 {nobody} =1 {{host} alone} one {{host} and one guest} other {{host} and # guests}}';
    assert.equal(format(guests, { guests: 0, host: 'Ada' }), 'nobody');
    assert.equal(format(guests, { guests: 1, host: 'Ada' }), 'Ada alone');
    assert.equal(format(guests, { guests: 2, host: 'Ada' }), 'Ada and one guest');
    assert.equal(format(guests, { guests: 4, host: 'Ada' }), 'Ada and 3 guests');
});

test('text reader: selectordinal uses the ordinal rules', () => {
    const place = '{place, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}';
    assert.deepEqual(
        [1, 2, 3, 4, 11, 22].map((value) => format(place, { place: value })),
        ['1st', '2nd', '3rd', '4th', '11th', '22nd'],
    );
});

test('text reader: a select chooses by word, and "other" for the rest', () => {
    const kind =
        '{kind, select, role {Delete the role} unit {Delete the business unit} other {Delete it}}';
    assert.equal(format(kind, { kind: 'role' }), 'Delete the role');
    assert.equal(format(kind, { kind: 'unit' }), 'Delete the business unit');
    assert.equal(format(kind, { kind: 'folder' }), 'Delete it');
});

test('text reader: plurals and selects inside each other', () => {
    const nested =
        '{kind, select, role {{count, plural, one {# role} other {# roles}}} other {{count, plural, one {# item of {name}} other {# items of {name}}}}}';
    assert.equal(format(nested, { kind: 'role', count: 1 }), '1 role');
    assert.equal(format(nested, { kind: 'x', count: 4, name: 'Ada' }), '4 items of Ada');
    // the number sign of a plural also counts inside a select in it
    assert.equal(
        format('{count, plural, other {{kind, select, a {# of a} other {# of it}}}}', {
            count: 7,
            kind: 'a',
        }),
        '7 of a',
    );
    // outside a plural it is a plain character
    assert.equal(format('Row #{row}', { row: 3 }), 'Row #3');
});

test('text reader: apostrophes quote braces and stay themselves elsewhere', () => {
    assert.equal(format("Write '{'name'}' for {name}", { name: 'Ada' }), 'Write {name} for Ada');
    assert.equal(format("'{name}' stays", { name: 'Ada' }), '{name} stays');
    assert.equal(format("It''s {name}''s", { name: 'Ada' }), "It's Ada's");
    assert.equal(format("Don't delete {name}", { name: 'it' }), "Don't delete it");
    assert.equal(format("{count, plural, other {'#' is # }}", { count: 2 }), '# is 2 ');
    assert.equal(format("'{' it''s '}'"), "{ it's }");
});

test('text reader: numbers, dates and times are written by Intl in the language', () => {
    const when = new Date(2026, 11, 20, 14, 5, 9);
    assert.equal(format('{n, number}', { n: 1234.5 }, 'de-DE'), '1.234,5');
    assert.equal(format('{n, number}', { n: 1234.5 }, 'en-GB'), '1,234.5');
    assert.equal(format('{n, number, integer}', { n: 2.6 }, 'en'), '3');
    assert.equal(format('{n, number, percent}', { n: 0.25 }, 'en'), '25%');
    for (const language of ['en-GB', 'de-DE', 'ja']) {
        for (const style of ['short', 'medium', 'long']) {
            assert.equal(
                format(`{when, date, ${style}}`, { when }, language),
                new Intl.DateTimeFormat(language, { dateStyle: style }).format(when),
            );
            assert.equal(
                format(`{when, time, ${style}}`, { when }, language),
                new Intl.DateTimeFormat(language, { timeStyle: style }).format(when),
            );
        }
    }
    // without a style: medium
    assert.equal(
        format('{when, date}', { when }, 'de'),
        new Intl.DateTimeFormat('de', { dateStyle: 'medium' }).format(when),
    );
    assert.equal(format('{when, date, short}', { when }, 'de-DE'), '20.12.26');
});

test('text reader: a value that is no text stays a piece of its own, in the order of the text', () => {
    const link = { href: 'somewhere' };
    assert.deepEqual(
        formatToParts('Remove them with {link}, then {count} more.', { link, count: 2 }),
        ['Remove them with ', link, ', then 2 more.'],
    );
    assert.deepEqual(formatToParts('{link} zuerst', { link }), [link, ' zuerst']);
    assert.deepEqual(
        formatToParts('{count, plural, one {{link} once} other {{link} # times}}', {
            link,
            count: 3,
        }),
        [link, ' 3 times'],
    );
    assert.deepEqual(formatToParts('plain'), ['plain']);
});

test('text reader: a text that cannot be read comes back as it is', () => {
    const broken = [
        'Hello {name',
        'Hello name}',
        '{count, plural, one {# user}}',
        '{count, plural}',
        '{count, spellout}',
        '{}',
        '{count, plural, one # user other {x}}',
        '{count, plural, offset:x other {x}}',
    ];
    for (const text of broken) {
        assert.throws(() => parse(text), SyntaxError, text);
        assert.equal(format(text, { count: 1, name: 'Ada' }), text);
    }
    // a value Intl cannot write
    assert.equal(format('{when, date}', { when: 'no date' }), '{when, date}');
});

test('text reader: a language Intl does not know is read as English', () => {
    assert.equal(languageOf('de-de'), 'de-DE');
    assert.equal(languageOf('not a language'), 'en');
    assert.equal(languageOf(), 'en');
    assert.equal(format(USERS, { count: 1 }, 'not a language'), '1 user');
});

test('text reader: the arguments of a text, with what they are used as', () => {
    assert.deepEqual(argumentsOf('plain'), {});
    assert.deepEqual(
        argumentsOf(
            '{name} has {users, plural, one {# user} other {# users of {owner}}} since {when, date, short} ({users})',
        ),
        { name: 'argument', users: 'plural', owner: 'argument', when: 'date' },
    );
    assert.deepEqual(
        argumentsOf('{kind, select, a {{n, number}} other {{n, plural, other {#}}}}'),
        {
            kind: 'select',
            n: 'number,plural',
        },
    );
    assert.throws(() => argumentsOf('{broken'), SyntaxError);
});
