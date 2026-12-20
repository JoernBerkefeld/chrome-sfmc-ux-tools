import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const ruleScript = read('../src/installed-packages-health-rule.js');
const script = read('../src/installed-packages-health.js');
// the texts, as the build ships them: the first script of the manifest entry
const textScript = read('../dist/extension/text.js');
const german = JSON.parse(read('../dist/extension/lang/de.json'));
const manifest = JSON.parse(read('../src/manifest.json'));
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const settle = async () => {
    for (let round = 0; round < 5; round++) {
        await tick();
    }
};
const MARK = 'sfmc-ux-tools-health';
const NOW = new Date('2026-12-15T10:00:00Z');
const DAY = 86_400_000;
// invented packages; the time formats are those Marketing Cloud sent on a live account,
// 2026-12-15 (UTC without a zone)
const FRESH = '0a1b2c3d-0000-4000-8000-000000000001';
const OLD = '0a1b2c3d-0000-4000-8000-000000000002';
const WEB = '0a1b2c3d-0000-4000-8000-000000000003';
const STAGED = '0a1b2c3d-0000-4000-8000-000000000004';
const PACKAGES = [
    {
        PackageId: FRESH,
        Name: 'Example Integration',
        LastAuthCallUTC: '2026-12-14T07:16:05.653',
        SecretExpirationUTC: '2027-06-01T23:59:59',
        OAuthClientType: 3,
    },
    {
        PackageId: OLD,
        Name: 'Example Old Connector',
        LastAuthCallUTC: '2024-03-04T07:16:05.65',
        SecretExpirationUTC: '2026-10-06T23:59:59',
        OAuthClientType: 3,
    },
    {
        PackageId: WEB,
        Name: 'Example Web App',
        LastAuthCallUTC: '2025-04-07T06:58:58.183',
        SecretExpirationUTC: null,
        OAuthClientType: 2,
    },
    {
        // the active secret expired, a staged one is still valid
        PackageId: STAGED,
        Name: 'Example Rotating Connector',
        LastAuthCallUTC: '2026-12-15T08:38:08.72',
        SecretExpirationUTC: '2026-10-06T23:59:59',
        OAuthClientType: 3,
        Secrets: [
            { SecretVersion: 1, SecretExpirationUTC: '2026-10-06T23:59:59' },
            { SecretVersion: 2, SecretExpirationUTC: '2099-04-02T20:52:33.26' },
        ],
    },
];

/**
 * Loads the rules the way a page does.
 *
 * @returns {object} what installed-packages-health-rule.js offers
 */
function rules() {
    const { window } = new JSDOM('', { runScripts: 'outside-only' });
    window.eval(textScript);
    window.eval(ruleScript);
    return window.sfmcUxToolsPackageHealth;
}

const at = (offsetMs) => new Date(NOW.getTime() + offsetMs);

test('a client secret is graded by how soon it expires', () => {
    const { secretLevel, LEVELS } = rules();
    assert.equal(secretLevel(null, NOW), LEVELS.none);
    assert.equal(secretLevel(at(-1), NOW), LEVELS.expired);
    assert.equal(secretLevel(at(0), NOW), LEVELS.bad);
    assert.equal(secretLevel(at(14 * DAY), NOW), LEVELS.bad);
    assert.equal(secretLevel(at(14 * DAY + 1), NOW), LEVELS.warn);
    // 3 calendar months after 15 December is 15 March
    const midDecember = new Date(2026, 11, 15);
    const midMarch = new Date(2027, 2, 15);
    assert.equal(secretLevel(midMarch, midDecember), LEVELS.warn);
    assert.equal(secretLevel(new Date(2027, 2, 16), new Date(2026, 11, 15)), LEVELS.good);
});

test('a month end does not spill into the next month', () => {
    const { secretLevel, LEVELS } = rules();
    // 30 November plus 3 months is the end of February, not 2 March
    const now = new Date(2026, 10, 30);
    assert.equal(secretLevel(new Date(2027, 1, 28), now), LEVELS.warn);
    assert.equal(secretLevel(new Date(2027, 2, 1), now), LEVELS.good);
});

test('a last auth call is graded by how long ago it was', () => {
    const { lastUseLevel, LEVELS } = rules();
    assert.equal(lastUseLevel(null, NOW), LEVELS.none);
    assert.equal(lastUseLevel(at(DAY), NOW), LEVELS.good);
    assert.equal(lastUseLevel(at(-28 * DAY), NOW), LEVELS.good);
    assert.equal(lastUseLevel(at(-28 * DAY - 1), NOW), LEVELS.warn);
    assert.equal(lastUseLevel(new Date(2026, 8, 15), new Date(2026, 11, 15)), LEVELS.warn);
    assert.equal(lastUseLevel(new Date(2026, 8, 14), new Date(2026, 11, 15)), LEVELS.bad);
});

test("Marketing Cloud's times without a zone are read as UTC, whatever the computer's zone", () => {
    const probe = `
        const { JSDOM } = require('jsdom');
        const { window } = new JSDOM('', { runScripts: 'outside-only' });
        window.eval(${JSON.stringify(ruleScript)});
        const rules = window.sfmcUxToolsPackageHealth;
        process.stdout.write(JSON.stringify([
            rules.parseUtc('2024-03-04T07:16:05.653').toISOString(),
            rules.parseUtc('2024-03-04T07:16:05Z').toISOString(),
            rules.parseUtc(null),
            rules.parseUtc('not a time'),
        ]));
    `;
    const output = execFileSync(process.execPath, ['-e', probe], {
        cwd: fileURLToPath(new URL('..', import.meta.url)),
        env: { ...process.env, TZ: 'America/Los_Angeles' },
        encoding: 'utf8',
    });
    assert.deepEqual(JSON.parse(output), [
        '2024-03-04T07:16:05.653Z',
        '2024-03-04T07:16:05.000Z',
        null,
        null,
    ]);
});

test('a mouse-over says why, and names Marketing Cloud only where the extension wrote the text', () => {
    const { secretHover, lastUseHover, LEVELS } = rules();
    for (const level of Object.values(LEVELS)) {
        const text = secretHover(level, level === LEVELS.none ? null : NOW);
        assert.match(text, /^SFMC UX Tools: [A-Z]/, text);
        assert.doesNotMatch(text, /Green|Orange|Red|Grey|Marketing Cloud (shows|wrote)/, text);
        if (level === LEVELS.expired) {
            continue;
        }
        const use = lastUseHover(level, level === LEVELS.none ? null : NOW, '4 days ago');
        assert.match(use, /^SFMC UX Tools: [A-Z]/, use);
        assert.doesNotMatch(use, /Green|Orange|Red|Grey|Marketing Cloud (shows|wrote)/, use);
        // the colour is not explained in words either
        for (const hover of [text, use]) {
            assert.doesNotMatch(hover, /within|more than|weeks? ago|months? ago/, hover);
        }
    }
    assert.match(
        secretHover(LEVELS.expired, NOW),
        /can no longer be used: rotate the secret, or delete the package/,
    );
    const written = lastUseHover(LEVELS.bad, NOW, 'N/A', true);
    assert.match(written, /^SFMC UX Tools: wrote this time from Marketing Cloud's own data/);
    assert.match(written, /Last token request on .+\nMarketing Cloud wrote: N\/A$/);
});

test('a staged secret that is still valid is named once the active one expired', () => {
    const { stagedExpiry, secretHover, LEVELS } = rules();
    const secrets = [
        { SecretVersion: 1, SecretExpirationUTC: '2026-10-06T23:59:59' },
        { SecretVersion: 2, SecretExpirationUTC: '2027-04-02T20:52:33.26' },
    ];
    const active = new Date('2026-10-06T23:59:59Z');
    assert.equal(stagedExpiry(secrets, active, NOW)?.toISOString(), '2027-04-02T20:52:33.260Z');
    // while the active secret is valid, or without a valid staged one, there is nothing to name
    assert.equal(stagedExpiry(secrets, at(30 * DAY), NOW), null);
    assert.equal(stagedExpiry(secrets.slice(0, 1), active, NOW), null);
    assert.equal(stagedExpiry(undefined, active, NOW), null);
    const text = secretHover(LEVELS.bad, active, new Date('2027-04-02T20:52:33Z'));
    assert.match(
        text,
        /^SFMC UX Tools: The active client secret expired on .+\. The staged secret is valid until .+: give it to every client of this package, then activate it\.$/,
    );
    assert.doesNotMatch(text, /can no longer be used/);
});

test('rows are ranked by their time, those without one last in both directions', () => {
    const { sortRanks } = rules();
    const times = [30, null, 10, 20, null, 10];
    // equal times keep their order
    assert.deepEqual([...sortRanks(times, false)], [3, 4, 0, 2, 5, 1]);
    assert.deepEqual([...sortRanks(times, true)], [0, 4, 2, 1, 5, 3]);
});

test('a hidden last auth call is written the way the list writes the others', () => {
    const { timeAgo } = rules();
    assert.equal(timeAgo(at(-30_000), NOW), '0 minutes ago');
    assert.equal(timeAgo(at(-60_000), NOW), '1 minute ago');
    assert.equal(timeAgo(at(-20 * 3_600_000), NOW), '20 hours ago');
    assert.equal(timeAgo(at(-DAY), NOW), '1 day ago');
    assert.equal(timeAgo(at(-25 * DAY), NOW), '25 days ago');
    assert.equal(timeAgo(new Date('2026-10-14T10:00:00Z'), NOW), '2 months ago');
    assert.equal(timeAgo(new Date('2025-12-16T10:00:00Z'), NOW), '11 months ago');
    assert.equal(timeAgo(new Date('2024-03-04T07:16:05Z'), NOW), '2 years ago');
});

/**
 * Builds a cell as the list renders it.
 *
 * @param {string} text what it shows
 * @returns {string} the cell's markup
 */
const cell = (text) =>
    `<td role="gridcell"><div class="slds-truncate" title="${text}">${text}</div></td>`;

/**
 * Builds a row as the list renders it.
 *
 * @param {string} id package id
 * @param {string} lastUse shown text of Last Auth Call
 * @param {string} expires shown text of Client Secret Expires
 * @returns {string} the row's markup
 */
function row(id, lastUse, expires) {
    return `<tr>
        <td role="gridcell"><div class="slds-truncate" title="Example"><a href="/Content/Administration/InstalledPackages.aspx/${id}">Example</a></div></td>
        ${cell('')}${cell('01/31/2023')}${cell(lastUse)}${cell('abc')}${cell(expires)}${cell('Valid')}${cell('N/A')}${cell('–')}
    </tr>`;
}

const HEADERS = [
    'Package Name',
    'Description',
    'Install Date',
    'Last Auth Call',
    'Client Id',
    'Client Secret Expires',
    'Active Secret Status',
    'Staged Secret Status',
    'Action Required',
];

/**
 * Opens a list page with the script running.
 *
 * @param {string} [language] the language of the Marketing Cloud user, as its page stored it; none for a page that stored nothing
 * @returns {Promise.<{window: Window, fetched: string[]}>} the page
 */
async function page(language) {
    const { window } = new JSDOM(
        `<table class="slds-table mc-packages--package-list_table"><thead><tr>${HEADERS.map((label) => `<th aria-label="${label}"><a href="javascript:void(0)">${label}</a><svg><use href="/icons.svg#arrowup"></use></svg></th>`).join('')}</tr></thead><tbody>${row(FRESH, '1 day ago', '06/01/2027')}${row(OLD, '2 years ago', 'expired 2 months ago')}${row(WEB, 'N/A', 'N/A')}${row(STAGED, '1 hour ago', 'expired 2 months ago')}</tbody></table>`,
        {
            runScripts: 'outside-only',
            url: 'https://members.s7.exacttarget.com/Content/Administration/InstalledPackages.aspx',
        },
    );
    const fetched = [];
    window.fetch = async (address) => {
        if (address === 'chrome-extension://id/lang/de.json') {
            return { json: async () => german };
        }
        fetched.push(String(address));
        return { ok: true, json: async () => ({ PackageData: structuredClone(PACKAGES) }) };
    };
    if (language) {
        window.chrome = {
            runtime: { getURL: (file) => `chrome-extension://id/${file}` },
            storage: {
                local: { get: () => Promise.resolve({ sfmcUxToolsLanguage: { s7: language } }) },
            },
        };
    }
    window.eval(textScript);
    window.eval(ruleScript);
    window.eval(script);
    await settle();
    return { window, fetched };
}

/**
 * Finds the text element of a package's cell.
 *
 * @param {Window} window the page
 * @param {string} id package id
 * @param {string} column column name
 * @returns {Element} the cell's text element
 */
function textOf(window, id, column) {
    const link = [...window.document.querySelectorAll('a[href]')].find((anchor) =>
        anchor.getAttribute('href').endsWith(id),
    );
    return link.closest('tr').children[HEADERS.indexOf(column)].firstElementChild;
}

/**
 * Tells the level of a bubble.
 *
 * @param {Element} element the cell's text element
 * @returns {string|undefined} the level, if it has a bubble
 */
const levelOf = (element) =>
    [...element.classList].find((name) => name.startsWith(`${MARK}--`))?.slice(MARK.length + 2);

test('the list gets a bubble per value, from the exact times the list loads', async () => {
    const { window, fetched } = await page();
    assert.deepEqual(fetched, [
        '/Content/Administration/InstalledPackagesService/LoadInstalledPackages',
    ]);
    // the real now is later than the fixtures' times, so only the old and empty values are fixed
    assert.equal(levelOf(textOf(window, OLD, 'Last Auth Call')), 'bad');
    assert.equal(levelOf(textOf(window, OLD, 'Client Secret Expires')), 'expired');
    assert.equal(levelOf(textOf(window, WEB, 'Client Secret Expires')), 'none');
    // Marketing Cloud shows N/A for this web app although the data has a time: coloured by it
    const hidden = textOf(window, WEB, 'Last Auth Call');
    assert.equal(levelOf(hidden), 'bad');
    assert.match(hidden.textContent, /^\d+ (?:year|month)s? ago$/);
    assert.match(hidden.title, /^SFMC UX Tools: wrote this time from Marketing Cloud's own data/);
    assert.match(hidden.title, /Marketing Cloud wrote: N\/A$/);
    const expired = textOf(window, OLD, 'Client Secret Expires');
    assert.match(expired.title, /^SFMC UX Tools: The client secret expired on /);
    assert.doesNotMatch(expired.title, /Marketing Cloud (shows|wrote)/);
    assert.equal(expired.textContent, 'expired 2 months ago');
    assert.equal(textOf(window, OLD, 'Install Date').className, 'slds-truncate');
});

test('in German, the bubbles say why in German, and a hidden last auth call is written in German', async () => {
    const { window } = await page('de-DE');
    const hidden = textOf(window, WEB, 'Last Auth Call');
    assert.equal(levelOf(hidden), 'bad');
    assert.match(hidden.textContent, /^vor \d+ (?:Jahr|Jahren|Monat|Monaten)$/);
    assert.match(
        hidden.title,
        /^SFMC UX Tools: hat diese Zeit aus den Daten von Marketing Cloud eingetragen; .+ Letzte Token-Anforderung am .+\. Prüfen Sie, ob dieses Paket noch verwendet wird\.\nMarketing Cloud schrieb: N\/A$/,
    );
    assert.match(
        textOf(window, OLD, 'Client Secret Expires').title,
        /^SFMC UX Tools: Der geheime Clientschlüssel ist am .+ abgelaufen\. Er kann nicht mehr verwendet werden/,
    );
    assert.match(
        textOf(window, OLD, 'Last Auth Call').title,
        /^SFMC UX Tools: Letzte Token-Anforderung am /,
    );
    // what Marketing Cloud wrote itself stays as it is
    assert.equal(textOf(window, OLD, 'Last Auth Call').textContent, '2 years ago');
    const { timeAgo } = window.sfmcUxToolsPackageHealth;
    assert.equal(timeAgo(at(-60_000), NOW), 'vor 1 Minute');
    assert.equal(timeAgo(at(-25 * DAY), NOW), 'vor 25 Tagen');
});

test('a package whose staged secret is still valid is red, without the alert sign', async () => {
    const { window } = await page();
    const secret = textOf(window, STAGED, 'Client Secret Expires');
    assert.equal(levelOf(secret), 'bad');
    assert.match(secret.title, /The staged secret is valid until /);
});

/**
 * Clicks a column header the way a user sorts the list.
 *
 * @param {Window} window the page
 * @param {string} column column name
 * @param {'arrowup'|'arrowdown'} arrow the arrow the list shows on it afterwards
 */
async function sortBy(window, column, arrow) {
    const header = [...window.document.querySelectorAll('th')].find(
        (element) => element.getAttribute('aria-label') === column,
    );
    header.querySelector('use').setAttribute('href', `/icons.svg#${arrow}`);
    header.querySelector('a').click();
    await settle();
}

/**
 * Lists the packages in the order the rows are shown.
 *
 * @param {Window} window the page
 * @returns {string[]} package ids
 */
function shownOrder(window) {
    return [...window.document.querySelectorAll('tbody > tr')]
        .toSorted((first, second) => Number(first.style.order) - Number(second.style.order))
        .map((element) => element.querySelector('a').getAttribute('href').slice(-36));
}

test('sorting by one of the two columns orders the rows by their times, empty ones last', async () => {
    const { window } = await page();
    const table = window.document.querySelector('table');
    const domOrder = () =>
        [...window.document.querySelectorAll('tbody > tr a')].map((link) =>
            link.getAttribute('href').slice(-36),
        );
    const before = domOrder();
    await sortBy(window, 'Last Auth Call', 'arrowup');
    assert.ok(Object.hasOwn(table.dataset, 'sfmcUxToolsSorted'));
    // the web app's hidden time takes its place among the others
    assert.deepEqual(shownOrder(window), [OLD, WEB, FRESH, STAGED]);
    // the list's own elements stay where the list put them
    assert.deepEqual(domOrder(), before);
    await sortBy(window, 'Last Auth Call', 'arrowdown');
    assert.deepEqual(shownOrder(window), [STAGED, FRESH, WEB, OLD]);
    await sortBy(window, 'Client Secret Expires', 'arrowup');
    assert.deepEqual(shownOrder(window), [OLD, STAGED, FRESH, WEB]);
    await sortBy(window, 'Client Secret Expires', 'arrowdown');
    assert.deepEqual(shownOrder(window), [FRESH, OLD, STAGED, WEB]);
    // another column gives the order back to the list
    await sortBy(window, 'Package Name', 'arrowup');
    assert.ok(!Object.hasOwn(table.dataset, 'sfmcUxToolsSorted'));
    assert.ok(
        [...table.querySelectorAll(':scope > tbody > tr')].every((element) => !element.style.order),
    );
});

test('a sorted or searched list keeps the right bubble on every row', async () => {
    const { window, fetched } = await page();
    const body = window.document.querySelector('tbody');
    // sorting moves the rows
    body.prepend(textOf(window, WEB, 'Package Name').closest('tr'));
    // searching drops rows and adds them again as new elements
    textOf(window, OLD, 'Package Name').closest('tr').remove();
    body.insertAdjacentHTML('beforeend', row(OLD, '2 years ago', 'expired 2 months ago'));
    await settle();
    assert.ok(textOf(window, OLD, 'Client Secret Expires').classList.contains(`${MARK}--expired`));
    assert.ok(textOf(window, WEB, 'Client Secret Expires').classList.contains(`${MARK}--none`));
    assert.equal(fetched.length, 1);
});

test('a row whose package is missing from the data is asked for once, then left alone', async () => {
    const stranger = '0a1b2c3d-0000-4000-8000-0000000000ff';
    const { window, fetched } = await page();
    const body = window.document.querySelector('tbody');
    body.insertAdjacentHTML('beforeend', row(stranger, '1 year ago', 'N/V'));
    await settle();
    body.insertAdjacentHTML('beforeend', row(stranger, '1 year ago', 'N/A'));
    await settle();
    assert.equal(fetched.length, 2);
    assert.equal(textOf(window, stranger, 'Last Auth Call').className, 'slds-truncate');
});

test('when Marketing Cloud writes into a cell anew, its text counts again', async () => {
    const { window } = await page();
    const hidden = textOf(window, WEB, 'Last Auth Call');
    const written = hidden.textContent;
    // the list writes into the same text node, as React does
    hidden.firstChild.nodeValue = '3 days ago';
    await settle();
    assert.equal(hidden.textContent, '3 days ago');
    assert.doesNotMatch(hidden.title, /Marketing Cloud wrote/);
    hidden.firstChild.nodeValue = 'N/A';
    await settle();
    assert.equal(hidden.textContent, written);
});

test('once painted, the list comes to rest', async () => {
    const { window } = await page();
    const changes = [];
    new window.MutationObserver((records) => {
        changes.push(...records);
    }).observe(window.document.body, { attributes: true, childList: true, subtree: true });
    await settle();
    assert.deepEqual(changes, []);
});

test('the bubbles load in the Installed Packages frame', () => {
    const entry = manifest.content_scripts.find((script) =>
        script.js.includes('installed-packages-health.js'),
    );
    assert.ok(
        entry.matches.includes(
            'https://*.exacttarget.com/Content/Administration/InstalledPackages.aspx*',
        ),
    );
    assert.ok(
        entry.js.indexOf('installed-packages-health-rule.js') <
            entry.js.indexOf('installed-packages-health.js'),
    );
    assert.deepEqual(entry.css, ['installed-packages-health.css']);
    assert.doesNotMatch(read('../src/options.html'), /packageHealth/);
});
