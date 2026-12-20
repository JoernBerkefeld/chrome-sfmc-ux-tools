import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { mergeLanguages, readLanguages } from '../scripts/languages.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const FILES = ['automation-schedule-zones.js', 'dates-write.js', 'dates-rule.js', 'dates-show.js'];
const scripts = FILES.map((file) => read(`../src/${file}`));
const pageScript = read('../src/dates-page.js');
const shellScript = read('../src/dates-shell.js');
const manifest = JSON.parse(read('../src/manifest.json'));
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

const NARROW_SPACE = String.fromCodePoint(8239);
const SHELL = 'https://mc.s7.exacttarget.com';
const APPS = 'https://mc.s7.marketingcloudapps.com';
const CONTENT = 'https://content-builder.s7.marketingcloudapps.com';
const CLOUD_PAGES = 'https://cloud-pages.s7.marketingcloudapps.com';
const CONTACT = `${APPS}/contactsmeta/admin.html`;
const STUDIO = `${APPS}/AutomationStudioFuel3/`;
const EMAIL = 'https://members.s7.exacttarget.com/C12/Default.aspx';
const USER_MESSAGE = 'sfmc-ux-tools:dates:user';
const ONE = '00000000-aaaa-4bbb-8ccc-000000000001';
const TWO = '00000000-aaaa-4bbb-8ccc-000000000002';
const AUTOMATION = 'QUJDZGVmMTIzNDU2Nzg5MDoyNTow';
const BERLIN = {
    timeZone: { key: 'W. Europe Standard Time' },
    locale: 'en-GB',
    utcOffset: '+01:00',
};
const AMERICAN = { ...BERLIN, locale: 'en-US' };
const TOKYO = { timeZone: { key: 'Tokyo Standard Time' }, locale: 'en-GB', utcOffset: '+09:00' };
// the German table, as the build ships it
const LANGUAGE_DIRECTORY = fileURLToPath(new URL('../src/lang', import.meta.url));
const GERMAN = mergeLanguages(readLanguages(LANGUAGE_DIRECTORY)).de;
const hover = (original) =>
    `SFMC UX Tools: wrote this date the way your Marketing Cloud user is set up. Marketing Cloud wrote: ${original}`;

/**
 * Waits until the scripts have done what a change or an answer makes them do.
 */
async function settle() {
    for (let turn = 0; turn < 4; turn += 1) {
        await tick();
    }
}

/**
 * Opens a frame of Marketing Cloud with the scripts of both worlds in it.
 *
 * @param {string} url address of the frame
 * @param {string} html what it shows
 * @param {object} [around] what is around it
 * @param {object|null} [around.user] the signed-in user; null when the page around has no answer
 * @param {string} [around.parent] the origin of the frame it is in
 * @param {object} [around.text] the texts in the language of the user, as text.js offers them
 * @returns {Promise.<object>} the frame, what it asked, and a way to answer a request of the page
 */
async function frame(url, html, around = {}) {
    const { window } = new JSDOM(`<!doctype html><body>${html}</body>`, {
        runScripts: 'outside-only',
        url,
    });
    Object.defineProperty(window.location, 'ancestorOrigins', {
        value: around.parent ? [around.parent, SHELL] : [SHELL],
    });
    const asked = [];
    const answers = new Map();
    window.fetch = async (address) => ({
        url: new URL(address, url).href,
        clone: () => ({ text: async () => answers.get(address) }),
    });
    window.eval(
        'Intl.DateTimeFormat.prototype.resolvedOptions = () => ({ timeZone: "Europe/Berlin" });',
    );
    window.eval(pageScript);
    const say = (origin, source, data) => {
        const event = new window.Event('message');
        Object.assign(event, { origin, source, data });
        window.dispatchEvent(event);
    };
    window.shell = {
        postMessage: (data, origin) => {
            asked.push([data, origin]);
            setTimeout(
                () =>
                    say(SHELL, window.shell, {
                        type: USER_MESSAGE,
                        user: 'user' in around ? around.user : BERLIN,
                    }),
                0,
            );
        },
    };
    if (around.text) {
        window.sfmcUxToolsText = around.text;
    }
    // run as in a frame below the Marketing Cloud page, whose top is another window
    for (const script of scripts) {
        window.eval(`((top) => {${script}})(shell);`);
    }
    await settle();
    return {
        window,
        document: window.document,
        asked,
        say,
        answer: async (address, body) => {
            answers.set(address, typeof body === 'string' ? body : JSON.stringify(body));
            await window.fetch(address);
            await settle();
        },
    };
}

/**
 * The dates a page shows, with plain spaces where the browser writes narrow ones.
 *
 * @param {Document} document the page
 * @returns {string[]} the dates
 */
const shown = (document) =>
    [...document.querySelectorAll('.date')].map((cell) =>
        cell.textContent.trim().replaceAll(/\s/g, ' '),
    );

const table = (...rows) => `<table><tbody>${rows.join('')}</tbody></table>`;
const deRow = (id, text, title = '') =>
    `<tr><td><a href="#admin/data-extension/${id}/properties/">Name</a></td><td class="date"${title}>${text}</td></tr>`;
const itemRow = (id, text) => `<tr data-id="${id}"><td>Name</td><td class="date">${text}</td></tr>`;
const DE_LIST = '/contactsmeta/fuelapi/contacts/v1/customobjects/category/5';
const LIST = `${CONTACT}#admin/data-extensions`;

// the mouse-over of a date that is right as Marketing Cloud wrote it
const CHECKED =
    'SFMC UX Tools: checked this date. It is in the time zone and the way of writing of your Marketing Cloud user.';

test('Contact Builder list: a summer date gets its hour back, a winter date stays and says it was checked', async () => {
    const { document, answer } = await frame(
        LIST,
        table(deRow(ONE, '13/04/2026, 12:37'), deRow(TWO, '14/12/2026, 12:37')),
    );
    assert.deepEqual(shown(document), ['13/04/2026, 12:37', '14/12/2026, 12:37']);
    await answer(DE_LIST, {
        items: [
            { id: ONE.toUpperCase(), modifiedDate: '2026-04-13T11:37:41Z' },
            { id: TWO, modifiedDate: '2026-12-14T11:37:41Z' },
        ],
    });
    assert.deepEqual(shown(document), ['13/04/2026, 13:37', '14/12/2026, 12:37']);
    const [summer, winter] = document.querySelectorAll('.date');
    assert.equal(summer.title, hover('13/04/2026, 12:37'));
    // the winter date was checked against what Marketing Cloud holds, and says so
    assert.equal(winter.title, CHECKED);
    assert.equal(winter.textContent, '14/12/2026, 12:37');
});

test('a date written before the language is known gets its mouse-over in that language once it is', async () => {
    let words = {};
    const { promise: ready, resolve: settleLanguage } = Promise.withResolvers();
    const text = { t: (english) => words[english] ?? english, ready };
    const { document, answer } = await frame(
        LIST,
        table(deRow(ONE, '13/04/2026, 12:37'), deRow(TWO, '14/12/2026, 12:37')),
        { text },
    );
    await answer(DE_LIST, {
        items: [
            { id: ONE, modifiedDate: '2026-04-13T11:37:41Z' },
            { id: TWO, modifiedDate: '2026-12-14T11:37:41Z' },
        ],
    });
    // the date is written at once, with the English mouse-over of that moment
    assert.deepEqual(shown(document), ['13/04/2026, 13:37', '14/12/2026, 12:37']);
    const [summer, winter] = document.querySelectorAll('.date');
    assert.equal(summer.title, hover('13/04/2026, 12:37'));
    words = GERMAN;
    settleLanguage('de-DE');
    await settle();
    const wrote = GERMAN[hover('').trimEnd()];
    assert.ok(wrote);
    assert.equal(summer.title, `${wrote} 13/04/2026, 12:37`);
    assert.equal(winter.title, GERMAN[CHECKED]);
    assert.ok(GERMAN[CHECKED]);
    assert.deepEqual(shown(document), ['13/04/2026, 13:37', '14/12/2026, 12:37']);
});

test('Contact Builder: with the distance of summer, a winter date gets its hour back, over New Year', async () => {
    const { document, answer } = await frame(LIST, table(deRow(ONE, '01/01/2027, 0:30')), {
        user: { ...BERLIN, utcOffset: '+02:00' },
    });
    await answer(DE_LIST, { items: [{ id: ONE, modifiedDate: '2026-12-31T22:30:00Z' }] });
    assert.deepEqual(shown(document), ['31/12/2026, 23:30']);
});

/**
 * What becomes of one date in Contact Builder's list.
 *
 * @param {string} text what Contact Builder wrote
 * @param {string} modifiedDate the raw date
 * @returns {Promise.<string>} what is shown then
 */
async function at(text, modifiedDate) {
    const { document, answer } = await frame(LIST, table(deRow(ONE, text)));
    await answer(DE_LIST, { items: [{ id: ONE, modifiedDate }] });
    return shown(document)[0];
}

test('Contact Builder: both sides of both clock changes', async () => {
    assert.equal(await at('29/03/2026, 1:59', '2026-03-29T00:59:00Z'), '29/03/2026, 1:59');
    assert.equal(await at('29/03/2026, 2:00', '2026-03-29T01:00:00Z'), '29/03/2026, 3:00');
    assert.equal(await at('25/10/2026, 1:59', '2026-10-25T00:59:00Z'), '25/10/2026, 2:59');
    assert.equal(await at('25/10/2026, 2:00', '2026-10-25T01:00:00Z'), '25/10/2026, 2:00');
});

test('Contact Builder: the half hour it drops comes back, in the way of the user', async () => {
    const { document, answer } = await frame(LIST, table(deRow(ONE, '12/14/2026, 4:37 PM')), {
        user: { timeZone: { key: 'India Standard Time' }, locale: 'en-US', utcOffset: '+05:30' },
    });
    await answer(DE_LIST, { items: [{ id: ONE, modifiedDate: '2026-12-14T11:37:41Z' }] });
    assert.deepEqual(shown(document), ['12/14/2026, 5:07 PM']);
});

test('without a clear match nothing changes', async () => {
    const text = '13/04/2026, 12:37';
    const raw = '2026-04-13T11:37:41Z';
    const cases = [
        // another item
        [deRow(ONE, text), [{ id: TWO, modifiedDate: raw }]],
        // the item, but another date: it was changed since the answer
        [deRow(ONE, text), [{ id: ONE, modifiedDate: '2026-04-13T11:38:41Z' }]],
        // a raw date that does not say its zone
        [deRow(ONE, text), [{ id: ONE, modifiedDate: '2026-04-13T11:37:41' }]],
        // a date that the list does not show
        [deRow(ONE, text), [{ id: ONE, createdDate: raw }]],
        // more than a date
        [deRow(ONE, `kept until ${text}`), [{ id: ONE, modifiedDate: raw }]],
        // the id is in another row
        [deRow(ONE, '-') + itemRow(TWO, text), [{ id: ONE, modifiedDate: raw }]],
        // two items in one row, and the text can be 4 May of one or 5 April of the other
        [
            itemRow(`${ONE} ${TWO}`, '04/05/2026, 12:37'),
            [
                { id: ONE, modifiedDate: '2026-05-04T11:37:41Z' },
                { id: TWO, modifiedDate: '2026-04-05T11:37:41Z' },
            ],
        ],
    ];
    for (const [rows, items] of cases) {
        const { document, answer } = await frame(LIST, table(rows));
        const before = shown(document);
        await answer(DE_LIST, { items });
        assert.deepEqual(shown(document), before);
        assert.equal(document.querySelector('[title]'), null);
    }
});

test('Contact Builder properties: each date comes from its own raw value', async () => {
    const { document, answer } = await frame(
        `${CONTACT}#admin/data-extension/${ONE}/properties/`,
        '<p class="date">24/07/2026, 12:41</p><p class="date">24/07/2026, 13:41</p><p class="date">01/02/2026, 9:00</p>',
    );
    // created exactly an hour before the last change: what is right for one is wrong for the other
    await answer(`/contactsmeta/fuelapi/data-internal/v1/customobjects/${ONE}`, {
        id: ONE,
        createdDate: '2026-07-24T11:41:16Z',
        modifiedDate: '2026-07-24T12:41:16Z',
    });
    const expected = ['24/07/2026, 13:41', '24/07/2026, 14:41', '01/02/2026, 9:00'];
    assert.deepEqual(shown(document), expected);
    // the page changes elsewhere: nothing is moved on by another hour
    document.body.append(document.createElement('div'));
    await settle();
    assert.deepEqual(shown(document), expected);
});

test('Contact Builder: the records of a data extension are not touched', async () => {
    const { document, answer, asked } = await frame(
        `${CONTACT}#admin/data-extension/${ONE}/records`,
        table(deRow(ONE, '13/04/2026, 12:37')),
    );
    await answer(DE_LIST, { items: [{ id: ONE, modifiedDate: '2026-04-13T11:37:41Z' }] });
    assert.deepEqual(shown(document), ['13/04/2026, 12:37']);
    assert.deepEqual(asked, []);
});

test("a list that is filled again is corrected again, and the page's own mouse-over stays", async () => {
    const { document, window, answer } = await frame(
        LIST,
        table(deRow(ONE, '13/04/2026, 12:37', ' title="Own"')),
    );
    await answer(DE_LIST, {
        items: [
            { id: ONE, modifiedDate: '2026-04-13T11:37:41Z' },
            { id: TWO, modifiedDate: '2026-12-14T11:37:41Z' },
        ],
    });
    const cell = document.querySelector('.date');
    const node = cell.firstChild;
    assert.equal(cell.title, `Own\n${hover('13/04/2026, 12:37')}`);
    // the same text node shows the same date again, then that of another item
    node.nodeValue = '13/04/2026, 12:37';
    await settle();
    assert.equal(cell.textContent, '13/04/2026, 13:37');
    assert.equal(cell.title, `Own\n${hover('13/04/2026, 12:37')}`);
    document.querySelector('a').href = `#admin/data-extension/${TWO}/properties/`;
    node.nodeValue = '14/12/2026, 12:37';
    await settle();
    assert.equal(cell.textContent, '14/12/2026, 12:37');
    assert.equal(cell.title, `Own\n${CHECKED}`);
    // the same text for an item that is not known: no longer said to be checked
    document.querySelector('a').href =
        '#admin/data-extension/00000000-0000-0000-0000-00000000dead/properties/';
    node.nodeValue = '14/12/2026, 12:37 ';
    await settle();
    assert.equal(cell.title, 'Own');

    // all rows are drawn anew, then one is emptied
    document.querySelector('tbody').innerHTML = deRow(ONE, '13/04/2026, 12:37');
    await settle();
    const drawn = document.querySelector('.date');
    assert.equal(drawn.textContent, '13/04/2026, 13:37');
    drawn.textContent = '';
    await settle();
    assert.equal(drawn.hasAttribute('title'), false);

    // once everything is written, the page comes to rest
    document.querySelector('tbody').innerHTML = deRow(ONE, '13/04/2026, 12:37');
    await settle();
    let changes = 0;
    new window.MutationObserver((list) => {
        changes += list.length;
    }).observe(document, { childList: true, subtree: true, characterData: true, attributes: true });
    await settle();
    assert.equal(changes, 0);
});

test('Email Studio: Recent Items leave US Central for the zone of the user', async () => {
    const items = [
        { id: 1001, modifiedDate: '2026-11-26T21:07:34Z' },
        { id: 1002, modifiedDate: '2026-11-18T20:52:47Z' },
        // summer, if that server changes its clocks and if not
        { id: 1003, modifiedDate: '2026-07-18T15:52:47Z' },
        { id: 1004, modifiedDate: '2026-07-18T15:52:47Z' },
    ];
    const berlin = await frame(
        `${EMAIL}#Overview`,
        table(
            itemRow(1001, '26 November 2026 15:07'),
            itemRow(1002, '18 November 2026 14:52'),
            itemRow(1003, '18 July 2026 10:52'),
            itemRow(1004, '18 July 2026 09:52'),
        ),
    );
    await berlin.answer('/C12/recent', { d: { items } });
    assert.deepEqual(shown(berlin.document), [
        '26 Nov 2026, 22:07',
        '18 Nov 2026, 21:52',
        '18 Jul 2026, 17:52',
        '18 Jul 2026, 17:52',
    ]);
    assert.equal(berlin.document.querySelector('.date').title, hover('26 November 2026 15:07'));

    const others = [
        [TOKYO, '26 November 2026 15:07', '27 Nov 2026, 06:07'],
        [AMERICAN, 'Thursday, November 26, 2026 3:07 PM', 'Nov 26, 2026, 10:07 PM'],
        [{ ...BERLIN, locale: 'de-DE' }, '26. November 2026 15:07', '26.11.2026, 22:07'],
    ];
    for (const [user, text, expected] of others) {
        const { document, answer } = await frame(EMAIL, table(itemRow(1001, text)), { user });
        await answer('/C12/recent', items);
        assert.deepEqual(shown(document), [expected]);
    }
});

// a row as Email Studio's own script builds it (read live, 2026-12-17)
const recentRow = (route, id, text) =>
    `<div class="row-fluid scrollgrid-row"><div class="grid-col col-details"><span class="item-name"><a href="#${route}/${id}" data-category="7">Name</a></span></div><div class="grid-col"><div class="row-fluid"><span class="span12 header">Modified On</span></div><div class="row-fluid"><span class="span12 date">${text}</span></div></div></div>`;

test('Email Studio: the rows of Recent Items are no table, and lists write their id as iD', async () => {
    const { document, answer } = await frame(
        `${EMAIL}#Overview`,
        `<div id="recentItemsScrollGrid">${recentRow('Content2/Asset', 1001, '26 November 2026 15:07')}${recentRow('Subscribers/Lists', 1002, '18 November 2026 14:52')}</div>`,
    );
    await answer('/asset/v1/content/assets/query', {
        items: [{ id: 1001, modifiedDate: '2026-11-26T15:07:34-06:00', modifiedBy: { id: 1002 } }],
    });
    await answer('/internal/v1/recent', {
        items: [{ iD: 1002, modifiedDate: '2026-11-18T20:52:47Z' }],
    });
    assert.deepEqual(shown(document), ['26 Nov 2026, 22:07', '18 Nov 2026, 21:52']);
});

test('Email Studio: other views and answers without raw dates change nothing', async () => {
    const text = '26 November 2026 15:07';
    const html = table(itemRow(1001, text));
    const other = await frame(`${EMAIL}#Subscribers`, html);
    await other.answer('/C12/recent', { id: 1001, modifiedDate: '2026-11-26T21:07:34Z' });
    assert.deepEqual(shown(other.document), [text]);
    const { document, answer } = await frame(`${EMAIL}#Overview`, html);
    await answer('/C12/recent', '<html>no JSON</html>');
    await answer('/C12/recent', 'null');
    await answer('/C12/recent', { id: 1001, modifiedDate: '2026-11-26T15:07:34' });
    assert.deepEqual(shown(document), [text]);
});

test('Journey Builder: the list of journeys leaves the zone of the browser for the one of the user', async () => {
    const url =
        'https://jbinteractions.s7.marketingcloudapps.com/fuelapi/interaction/v1/interactions';
    const html = table(itemRow(ONE, '18/12/2026 11:18'), itemRow(TWO, '18/12/2026 11:30'));
    const items = [
        { id: ONE, modifiedDate: '2026-12-18T10:18:44Z' },
        // not the date on show: left alone
        { id: TWO, modifiedDate: '2026-12-18T10:45:00Z' },
    ];
    const tokyo = await frame('https://jbinteractions.s7.marketingcloudapps.com/', html, {
        user: TOKYO,
    });
    await tokyo.answer(url, { items });
    assert.deepEqual(shown(tokyo.document), ['18/12/2026, 19:18', '18/12/2026 11:30']);
    assert.equal(tokyo.document.querySelector('.date').title, hover('18/12/2026 11:18'));
    const berlin = await frame('https://jbinteractions.s7.marketingcloudapps.com/', html);
    await berlin.answer(url, { items });
    assert.deepEqual(shown(berlin.document), ['18/12/2026 11:18', '18/12/2026 11:30']);
});

const ACTIVITY_READS = [
    ['automation/v1/queries/?$page=1', 'queryDefinitionId'],
    ['automation/v1/scripts/', 'ssjsActivityId'],
    ['automation/v1/dataextracts', 'dataExtractDefinitionId'],
    ['automation/v1/imports', 'importDefinitionId'],
    ['messaging-internal/v1/emailsenddefinition/', 'id'],
];
const activity = (created, modified) =>
    table(
        `<tr><td><a href="#ActivityDetails/300/${ONE}">Name</a></td><td class="date">${created}</td><td class="date">${modified}</td></tr>`,
    );

test('Automation Studio Activities: from the zone of the browser to that of the user', async () => {
    const raw = { createdDate: '2026-07-24T11:41:16Z', modifiedDate: '2026-12-24T18:36:46Z' };
    for (const [path, id] of ACTIVITY_READS) {
        const { document, answer } = await frame(
            `${STUDIO}#Activities`,
            activity('07/24/2026 1:41 PM', '12/24/2026 7:36 PM'),
            { user: TOKYO },
        );
        await answer(`/AutomationStudioFuel3/fuelapi/${path}`, {
            items: [{ [id]: ONE, categoryId: 5, ...raw }],
        });
        assert.deepEqual(shown(document), ['24 Jul 2026, 20:41', '25 Dec 2026, 03:36'], path);
        assert.equal(document.querySelector('.date').title, hover('07/24/2026 1:41 PM'));
    }
});

test('Automation Studio Activities: a right time only changes its form, and not for an American user', async () => {
    const written = ['07/31/2026 11:55 AM', '07/31/2026 11:56 AM'];
    const items = [{ queryDefinitionId: ONE, createdDate: '2026-07-31T09:55:28Z' }];
    const users = [
        [BERLIN, ['31 Jul 2026, 11:55', written[1]]],
        [AMERICAN, written],
    ];
    for (const [user, expected] of users) {
        const { document, answer } = await frame(`${STUDIO}#Activities/300`, activity(...written), {
            user,
        });
        await answer('/AutomationStudioFuel3/fuelapi/automation/v1/queries/', { items });
        assert.deepEqual(shown(document), expected);
    }
});

test('Automation Studio: the dates of the open automation, and no others of its page', async () => {
    const html =
        '<p class="date">Created: 09/10/2026 8:36 AM</p><p class="date">11/12/2026 9:16 AM</p>' +
        // day first, as a user in Australia sees the last change and the runs
        '<p class="date">05/12/2026 6:15 PM</p><p class="date">14/12/2026 18:15</p>' +
        '<textarea>09/10/2026 8:36 AM</textarea>';
    const { document, answer } = await frame(`${STUDIO}#Instance/${AUTOMATION}`, html);
    await answer(
        `/AutomationStudioFuel3/fuelapi/legacy/v1/beta/bulk/automations/automation/definition/${AUTOMATION}`,
        {
            createdDate: '2026-09-10T08:36:01.5',
            // the same read was seen with a zone too
            lastSaveDate: '2026-11-12T08:16:00Z',
            modifiedDate: '2026-12-05T18:15:00',
        },
    );
    assert.deepEqual(shown(document), [
        'Created: 10 Sept 2026, 08:36',
        '12 Nov 2026, 09:16',
        '05/12/2026 6:15 PM',
        '14/12/2026 18:15',
    ]);
    assert.equal(document.querySelector('.date').title, hover('09/10/2026 8:36 AM'));
    assert.equal(document.querySelector('textarea').value, '09/10/2026 8:36 AM');
});

test('Automation Studio History: the raw text becomes a date, with its seconds', async () => {
    const html =
        '<h3>2026-12-12 - 2026-12-13</h3><p class="date">2026-12-13T00:01:48.587</p><p class="date">00:01:56</p>';
    const { document, window } = await frame(`${STUDIO}#History`, html);
    assert.deepEqual(shown(document), ['13 Dec 2026, 00:01:48', '00:01:56']);
    assert.equal(document.querySelector('.date').title, hover('2026-12-13T00:01:48.587'));
    assert.equal(document.querySelector('h3').textContent, '2026-12-12 - 2026-12-13');
    // another page of Automation Studio
    window.location.hash = '#Overview';
    document.querySelector('.date').textContent = '2026-12-13T00:01:48.587';
    await settle();
    assert.deepEqual(shown(document), ['2026-12-13T00:01:48.587', '00:01:56']);

    const american = await frame(`${STUDIO}#History`, html, { user: AMERICAN });
    assert.equal(shown(american.document)[0], 'Dec 13, 2026, 12:01:48 AM');
});

test('CloudPages and MobileConnect: the clock stays, the form is that of the user', async () => {
    const long = 'Saturday, November 14, 2026 10:23 PM';
    const messages = `<p class="date">${long}</p><div id="messagesGridRepeater"><p class="date">${long}</p></div>`;
    const modified = '9/23/26, 3:32 PM';
    const pages = [
        [
            // the list of CloudPages is a frame of Content Builder
            `${CONTENT}/`,
            // the browser writes a narrow space before AM and PM
            `<p class="date">9/23/26, 3:32${NARROW_SPACE}PM</p><p class="date">A page of ${modified}</p><pre class="CodeMirror"><span class="date">${modified}</span></pre>`,
            ['23 Sept 2026, 15:32', `A page of ${modified}`, modified],
        ],
        [`${APPS}/MobileConnectFuel3/`, messages, [long, '14 Nov 2026, 22:23']],
        [`${APPS}/mobileconnectfuel3/`, messages, [long, '14 Nov 2026, 22:23']],
    ];
    for (const [url, html, expected] of pages) {
        const { document } = await frame(url, html, { parent: CLOUD_PAGES });
        assert.deepEqual(shown(document), expected);
        for (const user of [AMERICAN, { ...BERLIN, locale: undefined }]) {
            const other = await frame(url, html, { user, parent: CLOUD_PAGES });
            assert.equal(other.document.querySelector('[title]'), null);
        }
    }
    // Content Builder on its own
    const own = await frame(`${CONTENT}/`, `<p class="date">${modified}</p>`);
    assert.deepEqual(shown(own.document), [modified]);
    assert.deepEqual(own.asked, []);
});

test('without the user, or with a zone that is not known, nothing is corrected', async () => {
    for (const user of [null, { ...BERLIN, timeZone: { key: 'Atlantis Standard Time' } }]) {
        const { document, answer, asked } = await frame(
            LIST,
            table(deRow(ONE, '13/04/2026, 12:37')),
            { user },
        );
        await answer(DE_LIST, { items: [{ id: ONE, modifiedDate: '2026-04-13T11:37:41Z' }] });
        assert.deepEqual(shown(document), ['13/04/2026, 12:37']);
        document.body.append(document.createElement('p'));
        await settle();
        // asked once, whatever is drawn; after an answer without a user again with the next data
        const question = [{ type: USER_MESSAGE }, SHELL];
        assert.deepEqual(structuredClone(asked), user ? [question] : [question, question]);
    }
});

test('a user that could not be read at first is asked for again, and the dates follow', async () => {
    const around = { user: null };
    const { document, answer } = await frame(LIST, table(deRow(ONE, '13/04/2026, 12:37')), around);
    around.user = BERLIN;
    await answer(DE_LIST, { items: [{ id: ONE, modifiedDate: '2026-04-13T11:37:41Z' }] });
    assert.deepEqual(shown(document), ['13/04/2026, 13:37']);
});

test('a date that stays is looked at once, until its row or what was read changes', async () => {
    const { window, document, answer } = await frame(
        LIST,
        table(deRow(ONE, '13/04/2026, 12:37'), deRow(TWO, '13/01/2026, 12:37')),
    );
    const rule = window.sfmcUxToolsDatesRule;
    const { itemsOf } = rule;
    let looks = 0;
    rule.itemsOf = (...parameters) => {
        looks++;
        return itemsOf(...parameters);
    };
    const draw = async () => {
        document.body.append(document.createElement('p'));
        await settle();
    };
    await draw();
    assert.equal(looks, 0);
    // the row shows another item by now, with the same text
    document.querySelector('a').setAttribute('href', '#admin/data-extension/other/properties/');
    await draw();
    assert.equal(looks, 1);
    document.querySelector('a').setAttribute('href', `#admin/data-extension/${ONE}/properties/`);
    await answer(DE_LIST, { items: [{ id: ONE, modifiedDate: '2026-04-13T11:37:41Z' }] });
    assert.equal(shown(document)[0], '13/04/2026, 13:37');
});

test('only the Marketing Cloud page around the frame says who the user is', async () => {
    const { document, window, say } = await frame(
        `${STUDIO}#History`,
        '<p class="date">2026-12-13T00:01:48</p>',
        { user: null },
    );
    const data = { type: USER_MESSAGE, user: BERLIN };
    say(`${SHELL}.example.org`, window.shell, data);
    say(SHELL, window, data);
    assert.deepEqual(shown(document), ['2026-12-13T00:01:48']);
    say(SHELL, window.shell, data);
    assert.deepEqual(shown(document), ['13 Dec 2026, 00:01:48']);
});

test('requests pass through unchanged, and only the answers that matter are handed over', async () => {
    const { window } = new JSDOM('', { runScripts: 'outside-only', url: STUDIO });
    const opened = [];
    window.XMLHttpRequest.prototype.open = (...parameters) => {
        opened.push(parameters);
    };
    const reply = { url: `${STUDIO}other`, clone: () => assert.fail('read') };
    window.fetch = async () => reply;
    window.eval(pageScript);
    const handed = [];
    window.document.addEventListener('sfmc-ux-tools:dates:read', ({ detail }) => {
        handed.push(JSON.parse(detail));
    });
    assert.equal(await window.fetch('other'), reply);

    const request = new window.XMLHttpRequest();
    const load = (path, fields) => {
        request.open('GET', path, true);
        const answer = { responseType: '', ...fields, responseURL: APPS + path };
        for (const [name, value] of Object.entries(answer)) {
            Object.defineProperty(request, name, { value, configurable: true });
        }
        request.dispatchEvent(new window.Event('load'));
    };
    const query = { queryDefinitionId: ONE, modifiedDate: '2026-07-31T09:55:28Z', name: 'x' };
    const body = { items: [query] };
    load('/fuelapi/automation/v1/queries/?$page=1', { responseText: JSON.stringify(body) });
    // a request that is opened again is still listened to once
    load('/fuelapi/automation/v1/queries/?$page=2', { responseType: 'json', response: body });
    load('/fuelapi/data/v1/customobjectdata/1/rowset', { responseText: JSON.stringify(body) });
    load('/fuelapi/automation/v1/filetransfers/', { responseText: JSON.stringify(body) });
    const expected = [{ ids: [ONE], dates: { modifiedDate: query.modifiedDate } }];
    assert.deepEqual(handed, [expected, expected]);
    assert.equal(opened.length, 4);
    assert.deepEqual(opened[0], ['GET', '/fuelapi/automation/v1/queries/?$page=1', true]);
});

test('the Marketing Cloud page tells the user to frames of its own stack only, and asks once', async () => {
    const { window } = new JSDOM('', { runScripts: 'outside-only', url: `${SHELL}/cloud/` });
    const asked = [];
    let isUp = false;
    window.fetch = async (address) => {
        asked.push(address);
        return { ok: isUp, json: async () => ({ ...BERLIN, email: 'someone@example.org' }) };
    };
    window.eval(shellScript);
    const ask = async (origin, type = USER_MESSAGE) => {
        const told = [];
        const event = new window.Event('message');
        Object.assign(event, {
            origin,
            data: { type },
            source: {
                postMessage: (...parameters) => {
                    told.push(structuredClone(parameters));
                },
            },
        });
        window.dispatchEvent(event);
        await tick();
        return told;
    };
    assert.deepEqual(await ask(APPS), [[{ type: USER_MESSAGE, user: undefined }, APPS]]);
    isUp = true;
    for (const origin of [APPS, CONTENT, 'https://members.s7.exacttarget.com']) {
        assert.deepEqual(await ask(origin), [[{ type: USER_MESSAGE, user: BERLIN }, origin]]);
    }
    for (const origin of [
        'https://mc.s50.marketingcloudapps.com',
        `${APPS}.example.org`,
        APPS.replace('https', 'http'),
        'https://example.org',
    ]) {
        assert.deepEqual(await ask(origin), []);
    }
    assert.deepEqual(await ask(APPS, 'other'), []);
    const USER = '/cloud/fuelapi/legacy/v1/beta/organization/user/@me';
    // the first answer failed
    assert.deepEqual(asked, [USER, USER]);
});

test('the shared helper writes a raw date for the user', () => {
    const { window } = new JSDOM('<p title="Own">24/07/2026 12:41</p>', {
        runScripts: 'outside-only',
    });
    window.eval(scripts[0]);
    window.eval(scripts[1]);
    const dates = window.sfmcUxToolsDates;
    const user = dates.userOf(BERLIN);
    assert.equal(dates.textOf('2026-07-24T11:41:16Z', user), '24 Jul 2026, 13:41');
    assert.equal(dates.textOf('2026-07-24T05:41:16.12-06:00', user, true), '24/07/2026, 13:41');
    assert.equal(dates.textOf('2026-07-24T11:41:16', user), undefined);
    assert.equal(dates.textOf(undefined, user), undefined);
    assert.equal(dates.textOf('2026-07-24T11:41:16Z', dates.userOf()), undefined);
    const element = window.document.querySelector('p');
    dates.put(element.firstChild, '24/07/2026 12:41', '24 Jul 2026, 13:41');
    assert.equal(element.textContent, '24 Jul 2026, 13:41');
    assert.equal(element.title, `Own\n${hover('24/07/2026 12:41')}`);
    assert.ok(dates.isWritten(element.firstChild));
});

test('the forms Marketing Cloud writes dates in', () => {
    const { window } = new JSDOM('', { runScripts: 'outside-only' });
    window.eval(scripts[0]);
    const { rewrite } = window.sfmcUxToolsAutomationZones;
    assert.equal(rewrite('12/04/2026 12:05 AM', 'en-GB', 'numeric'), '4 Dec 2026, 00:05');
    assert.equal(rewrite('12/5/26, 3:34 AM', 'de-DE', 'short'), '05.12.2026, 03:34');
    assert.equal(rewrite('Wednesday, May 6, 2026 12:00 PM', 'en-GB', 'long'), '6 May 2026, 12:00');
    // no such month or day, another form, or a date that says its own zone
    assert.equal(rewrite('13/04/2026 8:36 AM', 'en-GB', 'numeric'), undefined);
    assert.equal(rewrite('02/30/2026 8:36 AM', 'en-GB', 'numeric'), undefined);
    assert.equal(rewrite('12/04/2026 8:36 AM', 'en-GB'), undefined);
    assert.equal(rewrite('2026-12-13T00:01:48Z', 'en-GB', 'iso'), undefined);
});

test('the manifest runs each script in one world, before the page starts', () => {
    const entries = manifest.content_scripts.filter(({ js }) =>
        js.some((file) => file.startsWith('dates-')),
    );
    const along = entries.filter(({ js }) => js.includes('dates-page.js'));
    const showing = entries.filter(({ js }) => js.includes('dates-show.js'));
    assert.deepEqual(
        along.map(({ js, world }) => [js, world]),
        // the second for Journey Builder, which only its host name tells apart
        [
            [['text-page.js', 'dates-page.js'], 'MAIN'],
            [['text-page.js', 'dates-page.js'], 'MAIN'],
        ],
    );
    assert.deepEqual(
        showing.map(({ js, world }) => [js, world]),
        [
            [['text.js', ...FILES], undefined],
            [['text.js', ...FILES], undefined],
        ],
    );
    for (const entry of entries) {
        assert.equal(entry.run_at, 'document_start');
        for (const file of entry.js) {
            assert.ok(existsSync(new URL(`../src/${file}`, import.meta.url)), file);
        }
    }
    for (const [index, { matches, include_globs: globs = [] }] of along.entries()) {
        assert.ok(matches.every((match) => showing[index].matches.includes(match)));
        assert.ok(globs.every((glob) => showing[index].include_globs.includes(glob)));
    }
    const shell = entries.find(({ js }) => js.includes('dates-shell.js'));
    assert.deepEqual(shell.matches, ['https://*.exacttarget.com/cloud/*']);
});
