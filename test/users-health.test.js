import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const ruleScript = read('../src/installed-packages-health-rule.js');
const script = read('../src/users-health.js');
// the texts for the page's world, as the build ships them: the first script of the manifest entry
const textScript = read('../dist/extension/text-page.js');
const german = JSON.parse(read('../dist/extension/lang/de.json'));
const manifest = JSON.parse(read('../src/manifest.json'));
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const settle = async () => {
    for (let round = 0; round < 5; round++) {
        await tick();
    }
};
const MARK = 'sfmc-ux-tools-health';
const DAY = 86_400_000;

// the grid's columns as seen on a live account, 2026-12-15; SID and ID are hidden
const COLUMNS = [
    'Checked',
    'SID',
    'ID',
    'Name',
    'Email',
    'UserID',
    'LastSuccessfulLogin',
    'ActiveFlag',
    'MFAState',
    'LatestAuthNContext',
    'IsSso',
    'ExternalKey',
    'ImpersonationTimeInMinutes',
    '',
].map((field) => ({ DataField: field, Visible: field !== 'SID' && field !== 'ID' }));

/**
 * Builds a row of the grid's data, with invented values.
 *
 * @param {string} name the user's name
 * @param {number|null} daysAgo days since the last login, or null for none
 * @param {string} status Enabled or Disabled
 * @param {string} mfa Enrolled or Not Enrolled
 * @returns {Array} the row's values
 */
function record(name, daysAgo, status, mfa) {
    const date = daysAgo === null ? null : new Date(Date.now() - daysAgo * DAY);
    return [
        false,
        'sid',
        1,
        name,
        `${name}@example.com`,
        name,
        date ? [date, '01/02/2026 10:00'] : null,
        status,
        mfa,
        '',
        'Disabled',
        name,
        '',
    ];
}

const ENGLISH = {
    ENABLED: 'Enabled',
    DISABLED: 'Disabled',
    NOT_ENROLLED: 'Not Enrolled',
};
const RECORDS = [
    record('fresh', 50, 'Enabled', 'Enrolled'),
    record('quiet', 100, 'Enabled', 'Not Enrolled'),
    record('stale', 200, 'Enabled', 'Enrolled'),
    record('gone', 900, 'Disabled', 'Not Enrolled'),
    // a name with an accent, encoded twice as the list's data holds it (verified 2026-12-17)
    record('J&amp;#246;rn', 50, 'Enabled', 'Enrolled'),
];

/**
 * Opens the users list with the script running in the page's world.
 *
 * @param {Object.<string, string>} [words] the texts Marketing Cloud hands the page in another language: each text of the list is written with them
 * @param {string} [language] the language of the Marketing Cloud user that text.js of the extension's world tells; English without it
 * @returns {Promise.<Window>} the page
 */
async function page(words, language) {
    const said = (text) =>
        (words &&
            Object.values(words)[
                Object.keys(ENGLISH).findIndex((name) => ENGLISH[name] === text)
            ]) ??
        text;
    const DATA = RECORDS.map((values) => values.map((value) => said(value)));
    const visible = COLUMNS.filter((column) => column.Visible);
    const rows = DATA.map(
        (values, index) =>
            `<tr id="grid1_row_${index}" class="Row">${visible
                .map((column) => {
                    const value = values[COLUMNS.indexOf(column)];
                    const text = Array.isArray(value) ? value[1] : String(value ?? '');
                    return `<td class="DataCell"><div>${text}</div></td>`;
                })
                .join('')}</tr>`,
    ).join('');
    const { window } = new JSDOM(`<table><tbody>${rows}</tbody></table>`, {
        runScripts: 'outside-only',
        url: 'https://members.s7.exacttarget.com/Content/Administration/Users/UserListing.aspx',
    });
    if (words) {
        window._clientResourceSet = [{ Items: {} }, { Items: words }];
    }
    window.grid1 = { Table: { Columns: COLUMNS }, Data: DATA };
    // text.js of the extension's world answers the question of text-page.js
    window.document.addEventListener('sfmc-ux-tools:text:ask', () => {
        window.document.dispatchEvent(
            new window.CustomEvent('sfmc-ux-tools:text:announce', {
                detail: JSON.stringify(
                    language ? { language, table: german } : { language: 'en', table: {} },
                ),
            }),
        );
    });
    window.eval(textScript);
    window.eval(ruleScript);
    window.eval(script);
    await settle();
    return window;
}

/**
 * Finds the text element of a user's cell.
 *
 * @param {Window} window the page
 * @param {number} index the user's row
 * @param {string} field the column's data field
 * @returns {Element} the cell's text element
 */
function textOf(window, index, field) {
    const visible = COLUMNS.filter((column) => column.Visible).map((column) => column.DataField);
    return window.document.querySelector(`#grid1_row_${index}`).children[visible.indexOf(field)]
        .firstElementChild;
}

const levelOf = (element) =>
    [...element.classList].find((name) => name.startsWith(`${MARK}--`))?.slice(MARK.length + 2);

test('the last login of enabled users is coloured by how long ago it was', async () => {
    const window = await page();
    assert.equal(levelOf(textOf(window, 0, 'LastSuccessfulLogin')), 'good');
    assert.equal(levelOf(textOf(window, 1, 'LastSuccessfulLogin')), 'warn');
    const stale = textOf(window, 2, 'LastSuccessfulLogin');
    assert.equal(levelOf(stale), 'bad');
    assert.equal(
        stale.title,
        'SFMC UX Tools: Last login on 01/02/2026 10:00. Check whether this user still needs access.',
    );
    assert.equal(
        textOf(window, 0, 'LastSuccessfulLogin').title,
        'SFMC UX Tools: Last login on 01/02/2026 10:00.',
    );
});

test('a last login is orange from 2 months and red from 6 months ago', async () => {
    const window = await page();
    const { lastLoginLevel } = window.sfmcUxToolsPackageHealth;
    const now = new window.Date(2026, 11, 15, 12);
    const at = (month, day) => new window.Date(2026, month, day, 12);
    assert.equal(lastLoginLevel(at(9, 15), now), 'good');
    assert.equal(lastLoginLevel(at(9, 14), now), 'warn');
    assert.equal(lastLoginLevel(at(5, 15), now), 'warn');
    assert.equal(lastLoginLevel(at(5, 14), now), 'bad');
    assert.equal(lastLoginLevel(null, now), 'none');
});

test('disabled users are greyed out and get no bubbles', async () => {
    const window = await page();
    const row = window.document.querySelector('#grid1_row_3');
    assert.ok(row.classList.contains('sfmc-ux-tools-user--disabled'));
    assert.equal(textOf(window, 3, 'LastSuccessfulLogin').className, '');
    assert.equal(textOf(window, 3, 'MFAState').className, '');
    assert.match(
        textOf(window, 3, 'ActiveFlag').title,
        /^SFMC UX Tools: greyed out because this user is disabled\.$/,
    );
    assert.ok(
        !window.document
            .querySelector('#grid1_row_0')
            .classList.contains('sfmc-ux-tools-user--disabled'),
    );
});

test('in another language the list is read with the texts Marketing Cloud hands the page', async () => {
    const window = await page({
        ENABLED: 'Aktiviert',
        DISABLED: 'Deaktiviert',
        NOT_ENROLLED: 'Nicht registriert',
    });
    const rows = [...window.document.querySelectorAll('tr[id^="grid1_row_"]')];
    assert.deepEqual(
        rows.map((row) => row.classList.contains('sfmc-ux-tools-user--disabled')),
        [false, false, false, true, false],
    );
    assert.notEqual(textOf(window, 1, 'MFAState').className, '');
    assert.equal(textOf(window, 0, 'MFAState').className, '');
});

test('in German, the mouse-overs are written in German', async () => {
    const window = await page(
        { ENABLED: 'Aktiviert', DISABLED: 'Deaktiviert', NOT_ENROLLED: 'Nicht registriert' },
        'de-DE',
    );
    assert.equal(
        textOf(window, 2, 'LastSuccessfulLogin').title,
        'SFMC UX Tools: Letzte Anmeldung am 01/02/2026 10:00. Prüfen Sie, ob dieser Benutzer den Zugriff noch benötigt.',
    );
    assert.equal(
        textOf(window, 0, 'LastSuccessfulLogin').title,
        'SFMC UX Tools: Letzte Anmeldung am 01/02/2026 10:00.',
    );
    assert.equal(
        textOf(window, 1, 'MFAState').title,
        'SFMC UX Tools: Dieser Benutzer hat keine Multi-Faktor-Authentifizierung eingerichtet.',
    );
    assert.equal(
        textOf(window, 3, 'ActiveFlag').title,
        'SFMC UX Tools: ausgegraut, weil dieser Benutzer deaktiviert ist.',
    );
});

test('MFA not enrolled is flagged only for enabled users', async () => {
    const window = await page();
    const missing = textOf(window, 1, 'MFAState');
    assert.equal(levelOf(missing), 'expired');
    assert.match(
        missing.title,
        /^SFMC UX Tools: This user has not set up multi-factor authentication\.$/,
    );
    assert.equal(textOf(window, 0, 'MFAState').className, '');
});

test('once painted, the list comes to rest', async () => {
    const window = await page();
    const changes = [];
    new window.MutationObserver((records) => {
        changes.push(...records);
    }).observe(window.document.body, { attributes: true, childList: true, subtree: true });
    await settle();
    assert.deepEqual(changes, []);
});

test('a name the list holds encoded twice shows its letters, and nothing else changes', async () => {
    const window = await page();
    const row = window.document.querySelector('#grid1_row_4');
    const texts = [...row.querySelectorAll('td')].map((cell) => cell.textContent);
    assert.ok(texts.includes('Jörn'));
    assert.ok(texts.includes('Jörn@example.com'));
    assert.ok(texts.every((text) => !text.includes('&#246;')));
    // the other rows are left as they are
    assert.equal(
        window.document.querySelector('#grid1_row_0 td:nth-child(2)').textContent,
        'fresh',
    );
});

test('the script runs in the page of the users list, after the rules', () => {
    const entry = manifest.content_scripts.find((item) => item.js.includes('users-health.js'));
    assert.deepEqual(entry.matches, [
        'https://*.exacttarget.com/Content/Administration/Users/UserListing.aspx*',
    ]);
    assert.deepEqual(entry.js, [
        'text-page.js',
        'installed-packages-health-rule.js',
        'users-health.js',
    ]);
    assert.deepEqual(entry.css, ['installed-packages-health.css', 'users-health.css']);
    assert.equal(entry.world, 'MAIN');
});

test('the id of each user is kept for the details page, by the username', async () => {
    const window = await page();
    assert.equal(window.sessionStorage.getItem('sfmc-ux-tools:user-id:fresh'), '1');
    assert.equal(window.sessionStorage.getItem('sfmc-ux-tools:user-id:Jörn'), '1');
    assert.equal(window.sessionStorage.length, RECORDS.length);
});
