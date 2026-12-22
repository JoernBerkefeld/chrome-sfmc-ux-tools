import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
const map = read('business-rules-map.js');
const descriptions = read('business-rules-descriptions.js');
const script = read('business-rules.js');
const auditTrail = read('audit-trail.js');
const csv = read('csv.js');
// the texts, as the build ships them: the first script of the manifest entry
const textScript = readFileSync(new URL('../dist/extension/text.js', import.meta.url), 'utf8');
const german = JSON.parse(
    readFileSync(new URL('../dist/extension/lang/de.json', import.meta.url), 'utf8'),
);
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const URL_RULES = '/cloud/fuelapi/internal/v1/access/businessrules';
// the user menu of the Marketing Cloud page, as far as the script looks at it
const MENU = `<ul class="mc-user-info-menu-item-list mc-user-info-menu-apps">
    <li class="mc-user-info-menu-item-header">Settings</li>
    <li class="mc-user-info-menu-app"><a href="/cloud/#app/Setup">Setup</a></li>
    <li class="mc-user-info-menu-app"><a href="/cloud/#app/Cloud%20Preferences">Cloud Preferences</a></li>
</ul>`;

/**
 * A made-up rule in the shape Marketing Cloud uses.
 *
 * @param {string} name its name
 * @param {object} [overrides] other values
 * @returns {object} the rule
 */
const RULE = (name, overrides = {}) => ({
    name,
    data: 0,
    quality: '',
    dataDefault: 0,
    qualityDefault: '',
    description: `Made-up description of ${name}.`,
    modifiedDate: '2022-01-02T03:04:05Z',
    ...overrides,
});

/**
 * The answer of Marketing Cloud: an object of the rules by their name with a small first letter.
 *
 * @param {object[]} rules the rules
 * @returns {object} the answer
 */
const answerOf = (rules) =>
    Object.fromEntries(
        rules.map((rule) => [rule.name[0].toLowerCase() + rule.name.slice(1), rule]),
    );

const RULES = [
    RULE('ExampleSwitch', {
        data: 1,
        dataDefault: 1,
        description: 'Enables <b>a made-up</b> feature.',
    }),
    RULE('ExampleOff'),
    RULE('BUSINESS_UNIT_LIMIT', { data: 1, quality: '7', dataDefault: 0, qualityDefault: '' }),
    RULE('ASYNCAPI_PERMISSION_CHECK', { data: 3, dataDefault: 1 }),
    RULE('MultiUserConnect', { data: 12, dataDefault: 5 }),
    // listed with a note only: stays not decoded, also at 1
    RULE('LIBRARY_UPLOAD_METHOD', { data: 1, dataDefault: 1 }),
    RULE('ExampleMystery', { data: 1, quality: 'alpha|beta' }),
    // one rule comes without a default and without a description
    { name: 'ExampleBare', data: 1, quality: '' },
];

/**
 * Runs the scripts in a page with the user menu.
 *
 * @param {() => {status?: number, body?: unknown, isDown?: boolean, isHeld?: boolean}} answer what Marketing Cloud answers
 * @param {{withAuditTrail?: boolean, language?: string, withDescriptions?: boolean}} [options] whether the Audit Trail entry runs too, before this one, the language of the Marketing Cloud user, as its page writes it, and whether the extension's own descriptions of the rules are loaded
 * @returns {Promise.<object>} the page, what was asked, and helpers
 */
async function page(
    answer,
    { withAuditTrail = false, language = 'en-US', withDescriptions = false } = {},
) {
    const { window } = new JSDOM(
        `<!doctype html><html lang="${language}"><body>${MENU}</body></html>`,
        {
            runScripts: 'outside-only',
            url: 'https://mc.s7.exacttarget.com/cloud/',
        },
    );
    window.eval(`
        HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
        HTMLDialogElement.prototype.close = function () {
            this.removeAttribute('open');
            this.dispatchEvent(new Event('close'));
        };
    `);
    const listeners = [];
    window.chrome = {
        runtime: {
            id: 'extension-id',
            getURL: (path) => `chrome-extension://id/${path}`,
            onMessage: {
                addListener: (listener) => {
                    listeners.push(listener);
                },
            },
        },
    };
    const asked = [];
    const held = [];
    window.fetch = async (url, options) => {
        if (url === 'chrome-extension://id/lang/de.json') {
            return { json: async () => german };
        }
        asked.push({ url, options });
        const reply = answer();
        if (reply.isHeld) {
            await new Promise((resolve) => {
                held.push(resolve);
            });
        }
        if (reply.isDown) {
            throw new TypeError('Failed to fetch');
        }
        const { status = 200, body } = reply;
        return {
            ok: status >= 200 && status < 300,
            status,
            json: async () => {
                if (body === undefined) {
                    throw new SyntaxError('no JSON');
                }
                return body;
            },
        };
    };
    window.eval(textScript);
    if (withAuditTrail) {
        window.eval(auditTrail);
    }
    window.eval(csv);
    window.eval(map);
    if (withDescriptions) {
        window.eval(descriptions);
    }
    window.eval(script);
    // the entry is added once the language of the user is known
    await tick();
    await tick();
    const { document } = window;
    const entry = () => document.querySelector('[data-sfmc-ux-tools-rules] a');
    const panel = () => document.querySelector('dialog.sfmc-ux-tools-rules-panel');
    const rows = () => [...panel().querySelectorAll(':scope tbody > tr')];
    return {
        window,
        document,
        asked,
        listeners,
        entry,
        panel,
        release: () => held.shift()?.(),
        open: async () => {
            entry().click();
            await tick();
            await tick();
        },
        note: () => panel().querySelector('.sfmc-ux-tools-rules-note'),
        rows,
        cells,
        row: (name) => rows().find((row) => cells(row)[0].textContent === name),
        count: () => panel().querySelector('.sfmc-ux-tools-rules-count').textContent,
    };
}

const cells = (row) => [...row.querySelectorAll(':scope > td')];
const rules = (list = RULES) => ({ body: answerOf(list) });

test('adds the entry below Setup in the user menu, once, with an icon that says what it is', async () => {
    const tab = await page(rules);
    const items = [...tab.document.querySelectorAll('li')].map((item) => item.textContent.trim());
    assert.deepEqual(items, [
        'Settings',
        'Setup',
        'Business Rules & Settings',
        'Cloud Preferences',
    ]);
    const icon = tab.entry().querySelector('img');
    assert.match(icon.title, /^SFMC UX Tools: .*business rules/);
    // the menu is a little too narrow for the name and the icon: the icon must not wrap
    assert.equal(tab.entry().style.whiteSpace, 'nowrap');
    tab.document.body.append(tab.document.createElement('div'));
    await tick();
    assert.equal(tab.document.querySelectorAll('[data-sfmc-ux-tools-rules]').length, 1);
    assert.equal(tab.asked.length, 0, 'nothing is read before the panel opens');
});

test('comes after the Audit Trail entry, also when the menu is drawn anew', async () => {
    const tab = await page(rules, { withAuditTrail: true });
    const order = () =>
        [...tab.document.querySelectorAll('li')].map((item) => item.textContent.trim());
    assert.deepEqual(order(), [
        'Settings',
        'Setup',
        'Audit Trail',
        'Business Rules & Settings',
        'Cloud Preferences',
    ]);
    tab.document.querySelector('ul').remove();
    tab.document.body.insertAdjacentHTML('beforeend', MENU);
    await tick();
    assert.deepEqual(order(), [
        'Settings',
        'Setup',
        'Audit Trail',
        'Business Rules & Settings',
        'Cloud Preferences',
    ]);
});

test('reads the rules once per opening, with GET only, and lists them by name', async () => {
    const tab = await page(rules);
    await tab.open();
    assert.equal(tab.asked.length, 1);
    assert.equal(tab.asked[0].url, URL_RULES);
    assert.equal(tab.asked[0].options.method, 'GET');
    assert.ok(tab.panel().open);
    assert.equal(tab.count(), '8 rules');
    assert.deepEqual(
        tab.rows().map((row) => tab.cells(row)[0].textContent),
        [
            'ASYNCAPI_PERMISSION_CHECK',
            'BUSINESS_UNIT_LIMIT',
            'ExampleBare',
            'ExampleMystery',
            'ExampleOff',
            'ExampleSwitch',
            'LIBRARY_UPLOAD_METHOD',
            'MultiUserConnect',
        ],
    );
});

test('reads each rule in plain words, and marks what is not decoded and what was changed', async () => {
    const tab = await page(rules);
    await tab.open();
    const texts = (name) => tab.cells(tab.row(name)).map((cell) => cell.textContent);
    // the state is marked by its colour only: changed, raw (not decoded), or both
    const marks = (name) =>
        [...tab.cells(tab.row(name))[1].classList].map((part) =>
            part.replace('sfmc-ux-tools-rules-', ''),
        );
    assert.deepEqual(texts('ExampleSwitch').slice(1, 3), ['On', 'On']);
    assert.deepEqual(marks('ExampleSwitch'), []);
    assert.equal(texts('ExampleOff')[1], 'Off');
    // the limit is in quality
    assert.equal(texts('BUSINESS_UNIT_LIMIT')[1], 'On, 7 business units');
    assert.deepEqual(marks('BUSINESS_UNIT_LIMIT'), ['changed']);
    assert.equal(texts('BUSINESS_UNIT_LIMIT')[2], 'Off');
    // a choice that the description explains
    assert.equal(texts('ASYNCAPI_PERMISSION_CHECK')[1], 'Log failures and enforce');
    assert.deepEqual(marks('ASYNCAPI_PERMISSION_CHECK'), ['changed']);
    assert.equal(texts('ASYNCAPI_PERMISSION_CHECK')[2], 'Log everything');
    // listed with a note only: raw, not decoded, with the note and its source on the icon
    assert.equal(texts('MultiUserConnect')[1], 'data 12');
    assert.deepEqual(marks('MultiUserConnect'), ['raw', 'changed']);
    const added = tab.row('MultiUserConnect').querySelector('.sfmc-ux-tools-rules-note-added');
    assert.match(added.textContent, /not confirmed/);
    assert.match(added.querySelector('img').title, /^SFMC UX Tools: .*Source: /);
    // with a note, Salesforce's own description is folded away below it, and a click there
    // unfolds it instead of opening the details
    const folded = tab
        .row('MultiUserConnect')
        .querySelector('details.sfmc-ux-tools-rules-salesforce');
    assert.equal(folded.open, false);
    assert.equal(folded.querySelector('summary').textContent, 'What Salesforce says');
    assert.match(folded.textContent, /Made-up description of MultiUserConnect./u);
    assert.equal(added.compareDocumentPosition(folded) & 4, 4);
    folded.querySelector('summary').click();
    assert.ok(tab.row('MultiUserConnect'));
    // without a note it is shown as it is
    assert.equal(tab.row('ExampleSwitch').querySelector('details'), null);
    // the legend says what the colours mean
    assert.deepEqual(
        [
            ...tab
                .panel()
                .querySelectorAll(':scope .sfmc-ux-tools-rules-legend .sfmc-ux-tools-rules-sample'),
        ].map((sample) => sample.className),
        [
            'sfmc-ux-tools-rules-sample sfmc-ux-tools-rules-changed',
            'sfmc-ux-tools-rules-sample sfmc-ux-tools-rules-raw',
        ],
    );
    // listed with a note only: not decoded, also at data 1
    assert.equal(texts('LIBRARY_UPLOAD_METHOD')[1], 'data 1');
    assert.deepEqual(marks('LIBRARY_UPLOAD_METHOD'), ['raw']);
    // not listed and not a plain switch
    assert.equal(texts('ExampleMystery')[1], 'data 1, quality “alpha|beta”');
    assert.deepEqual(marks('ExampleMystery'), ['raw', 'changed']);
    // the colours are explained on the cell too, on mouse-over
    assert.match(
        tab.cells(tab.row('ExampleMystery'))[1].title,
        /not known.*Differs from the default/u,
    );
    // without a default: none shown, never changed
    assert.deepEqual(texts('ExampleBare').slice(1, 3), ['On', '–']);
    assert.deepEqual(marks('ExampleBare'), []);
});

test('shows the text of a description without its markup', async () => {
    const tab = await page(rules);
    await tab.open();
    const cell = tab.cells(tab.row('ExampleSwitch'))[4];
    assert.equal(cell.firstChild.textContent, 'Enables a made-up feature.');
    assert.equal(cell.querySelector('b'), null);
});

test('every rule has a link that opens a new issue in a new tab: to tell what it does, or to improve its note', async () => {
    const tab = await page(rules);
    await tab.open();
    const links = tab.rows().map((row) => row.querySelectorAll('a.sfmc-ux-tools-rules-share'));
    assert.ok(links.every((list) => list.length === 1));
    const linkOf = (name) => tab.row(name).querySelector('a.sfmc-ux-tools-rules-share');
    const queryOf = (name) => new URL(linkOf(name).href).searchParams;
    for (const name of ['ExampleSwitch', 'MultiUserConnect']) {
        const link = linkOf(name);
        assert.equal(link.target, '_blank');
        assert.equal(link.rel, 'noopener noreferrer');
        assert.match(link.title, /new tab/);
        assert.ok(
            link.href.startsWith(
                'https://github.com/JoernBerkefeld/chrome-sfmc-ux-tools/issues/new?',
            ),
        );
    }
    // without a note: asks what the rule does, with the extension's icon that says so
    assert.equal(linkOf('ExampleSwitch').textContent, 'Improve this description');
    assert.equal(
        queryOf('ExampleSwitch').get('title'),
        '[Business rule: new description] ExampleSwitch',
    );
    // first the request to keep the title, then the rule's name
    assert.ok(queryOf('ExampleSwitch').get('body').startsWith('Please keep the title as it is'));
    assert.ok(queryOf('ExampleSwitch').get('body').includes('Business rule: `ExampleSwitch`'));
    const first = tab
        .row('ExampleSwitch')
        .querySelector(':scope .sfmc-ux-tools-rules-share-first img');
    assert.match(first.title, /^SFMC UX Tools: /);
    // a map entry without a note asks the same
    assert.equal(
        queryOf('ASYNCAPI_PERMISSION_CHECK').get('title'),
        '[Business rule: new description] ASYNCAPI_PERMISSION_CHECK',
    );
    // with a note: asks to improve it, and quotes it
    assert.equal(linkOf('MultiUserConnect').textContent, 'Improve this description');
    assert.equal(
        queryOf('MultiUserConnect').get('title'),
        '[Business rule: improve description] MultiUserConnect',
    );
    assert.match(queryOf('MultiUserConnect').get('body'), /\n> .*not confirmed/);
    // none of the account's values go along
    assert.doesNotMatch(queryOf('BUSINESS_UNIT_LIMIT').get('body'), /\b7\b/);
    // a click on the link opens it, not the details
    linkOf('ExampleSwitch').click();
    assert.ok(tab.panel().querySelector('table.sfmc-ux-tools-rules-list'));
    assert.equal(tab.panel().querySelector('dl'), null);
});

test('Download CSV saves the rules the filter lets through: state per business unit, default, description and note', async () => {
    const tab = await page(rules);
    // the page's header names the business unit the user is in, with its MID
    const header = tab.document.createElement('div');
    header.innerHTML =
        '<span class="mc-account-switcher-current-account-name">Made-up Unit</span><span class="mc-account-switcher-current-account-details">MID: 1234567 Made-up Unit</span>';
    tab.document.body.append(header);
    await tab.open();
    // the panel names the business unit too
    assert.equal(
        tab.panel().querySelector('.sfmc-ux-tools-rules-unit').textContent,
        'Made-up Unit · MID 1234567',
    );
    const saved = [];
    tab.window.URL.createObjectURL = (blob) => {
        saved.push({ blob });
        return 'blob:made-up';
    };
    tab.window.URL.revokeObjectURL = () => {};
    // the link that saves the file is made by csv.js: its click is caught, and its name kept
    const create = tab.document.createElement.bind(tab.document);
    tab.document.createElement = (tag) => {
        const element = create(tag);
        if (tag === 'a') {
            element.addEventListener('click', (clicked) => {
                clicked.preventDefault();
                saved.at(-1).name = element.download;
            });
        }
        return element;
    };
    const search = tab.panel().querySelector('.sfmc-ux-tools-rules-search');
    const download = tab.panel().querySelector('.sfmc-ux-tools-rules-download');
    assert.equal(download.textContent, 'Download CSV');
    const lines = async (words) => {
        search.value = words;
        search.dispatchEvent(new tab.window.Event('input'));
        download.click();
        const { blob, name } = saved.at(-1);
        // the MID is in the name of the file
        assert.match(name, /^business-rules-1234567-\d{4}-\d{2}-\d{2}\.csv$/u);
        assert.equal(blob.type, 'text/csv;charset=utf-8');
        const bytes = Buffer.from(await blob.arrayBuffer());
        assert.equal(bytes.subarray(0, 3).toString('hex'), 'efbbbf');
        return bytes.subarray(3).toString('utf8').split('\r\n');
    };
    const [head, row, end] = await lines('MultiUserConnect');
    // MID and name share one cell, on two lines
    assert.equal(
        head,
        '"Rule","1234567\nMade-up Unit","Default","Salesforce description","What it means (SFMC UX Tools)"',
    );
    assert.match(
        row,
        /^"MultiUserConnect","data 12","data 5","Made-up description of MultiUserConnect\.","Marketing Cloud’s description only says .*not confirmed\."$/u,
    );
    assert.equal(end, '');
    // without a note of the extension: a dash, and no link
    const [, plain] = await lines('ExampleOff');
    assert.match(plain, /^"ExampleOff","Off","Off",".*","–"$/u);
});

test('without the scripts of the comparisons there are no tabs, and a link to one shows this business unit', async () => {
    const tab = await page(rules);
    tab.window.sfmcUxToolsBusinessRules.open('all');
    await tick();
    await tick();
    assert.equal(tab.panel().querySelector('.sfmc-ux-tools-rules-views').hidden, true);
    assert.ok(tab.rows().length > 0);
});

test('the filter and the search narrow the list', async () => {
    const tab = await page(rules);
    await tab.open();
    const select = tab.panel().querySelector('select');
    const names = () => tab.rows().map((row) => tab.cells(row)[0].textContent);
    const choose = (value) => {
        select.value = value;
        select.dispatchEvent(new tab.window.Event('change'));
    };
    choose('off');
    assert.deepEqual(names(), ['ExampleOff']);
    choose('changed');
    assert.deepEqual(names(), [
        'ASYNCAPI_PERMISSION_CHECK',
        'BUSINESS_UNIT_LIMIT',
        'ExampleMystery',
        'MultiUserConnect',
    ]);
    choose('unknown');
    assert.deepEqual(names(), ['ExampleMystery', 'LIBRARY_UPLOAD_METHOD', 'MultiUserConnect']);
    choose('value');
    assert.deepEqual(names(), [
        'ASYNCAPI_PERMISSION_CHECK',
        'BUSINESS_UNIT_LIMIT',
        'ExampleMystery',
        'MultiUserConnect',
    ]);
    choose('');
    const search = tab.panel().querySelector('input[type="search"]');
    search.value = 'made-up feature';
    search.dispatchEvent(new tab.window.Event('input'));
    assert.deepEqual(names(), ['ExampleSwitch']);
    assert.equal(tab.count(), '1 of 8 rules');
    // the quick check by name
    search.value = 'business_unit';
    search.dispatchEvent(new tab.window.Event('input'));
    assert.deepEqual(names(), ['BUSINESS_UNIT_LIMIT']);
});

test('a click on a rule shows all its values and how it is read, and Back returns to its row', async () => {
    const tab = await page(rules);
    await tab.open();
    tab.row('BUSINESS_UNIT_LIMIT').click();
    const terms = [...tab.panel().querySelectorAll('dt')].map((term) => term.textContent);
    const values = [...tab.panel().querySelectorAll('dd')].map((value) => value.textContent);
    for (const key of ['data', 'quality', 'dataDefault', 'qualityDefault', 'modifiedDate']) {
        assert.ok(terms.includes(key), key);
    }
    assert.ok(terms.includes('How SFMC UX Tools reads it'));
    assert.ok(values.includes('7'));
    tab.panel().querySelector('.sfmc-ux-tools-rules-back').click();
    assert.equal(tab.document.activeElement, tab.row('BUSINESS_UNIT_LIMIT'));
});

test('says why nothing shows when the rules cannot be read', async () => {
    const cases = [
        [{ status: 403, body: { message: 'Insufficient privileges', errorcode: 20002 } }, /role/],
        [{ status: 401 }, /still logged in/],
        [{ isDown: true }, /still logged in/],
        [{ status: 500, body: { message: 'Made-up failure' } }, /Made-up failure/],
        [{ body: {} }, /no business rules/],
        [{ body: [] }, /no business rules/],
    ];
    for (const [reply, message] of cases) {
        const tab = await page(() => reply);
        await tab.open();
        assert.match(tab.note().textContent, message);
        assert.ok(tab.note().classList.contains('sfmc-ux-tools-rules-error'));
        assert.equal(tab.panel().querySelector('table'), null);
    }
});

test('a late answer for a closed panel is dropped', async () => {
    const tab = await page(() => ({ ...rules(), isHeld: true }));
    await tab.open();
    tab.panel().querySelector('.sfmc-ux-tools-rules-close').click();
    tab.release();
    await tick();
    await tick();
    assert.equal(tab.panel().querySelector('table'), null);
});

test('every entry of the map has a source, and every reading what it needs', () => {
    const { window } = new JSDOM('', { runScripts: 'outside-only' });
    window.eval(map);
    const entries = Object.entries(window.sfmcUxToolsBusinessRuleMap);
    assert.ok(entries.length > 0);
    for (const [name, entry] of entries) {
        assert.ok(entry.source, name);
        assert.ok(entry.reads || entry.note, name);
        if (entry.reads === 'count' || entry.reads === 'limit') {
            assert.ok(entry.unit, name);
        } else if (entry.reads === 'choice') {
            assert.ok(Object.keys(entry.values).length > 0, name);
        }
    }
});

test('the manifest runs the map before the script, with its stylesheet, on the Marketing Cloud page', () => {
    const manifest = JSON.parse(read('manifest.json'));
    const entries = manifest.content_scripts.filter((item) =>
        item.js.includes('business-rules.js'),
    );
    assert.equal(entries.length, 1);
    const [entry] = entries;
    assert.deepEqual(entry.matches, ['https://*.exacttarget.com/cloud/*']);
    assert.deepEqual(entry.include_globs, ['https://mc.*']);
    assert.ok(entry.js.indexOf('business-rules-map.js') < entry.js.indexOf('business-rules.js'));
    assert.ok(
        entry.js.includes('business-rules-descriptions.js') &&
            entry.js.indexOf('business-rules-descriptions.js') <
                entry.js.indexOf('business-rules.js'),
    );
    assert.ok(entry.js.indexOf('audit-trail.js') < entry.js.indexOf('business-rules.js'));
    assert.ok(entry.js.indexOf('csv.js') < entry.js.indexOf('business-rules.js'));
    assert.ok(entry.css.includes('business-rules.css'));
    assert.equal(entry.all_frames, undefined);
    assert.deepEqual(manifest.permissions, ['storage', 'scripting']);
});

test('every rule of the stylesheet is limited to the panel', () => {
    const css = read('business-rules.css')
        .replaceAll(/\/\*[\s\S]*?\*\//g, '')
        // the turn of the spinner: an animation of the panel's own name, with its steps
        .replace(/@keyframes sfmc-ux-tools-rules-spin \{[^{}]*\{[^{}]*\}\s*\}/u, '')
        // the spinner stands still for those who asked for less motion
        .replace('@media (prefers-reduced-motion: reduce) {', '');
    assert.doesNotMatch(css, /@keyframes|@media/u);
    const selectors = css
        .matchAll(/([^{}]+)\{/g)
        .flatMap(([, list]) => list.split(','))
        .toArray();
    assert.ok(selectors.length > 0);
    for (const selector of selectors) {
        assert.match(selector.trim(), /^\.sfmc-ux-tools-rules-/);
    }
});

test('the page tells the background script that it shows Marketing Cloud, and no one else', async () => {
    const tab = await page(() => ({ body: answerOf(RULES) }));
    tab.document.title = 'Made-up Title';
    const ping = { type: 'sfmc-ux-tools:mc-tabs:ping' };
    const answers = [];
    const ask = (message, sender) =>
        tab.listeners[0](message, sender, (answer) => {
            answers.push(structuredClone(answer));
        });
    assert.equal(ask(ping, { id: 'extension-id' }), false);
    assert.deepEqual(answers, [{ isPage: true, title: 'Made-up Title' }]);
    // not another extension, not another content script, not another message
    ask(ping, { id: 'another-extension' });
    ask(ping, { id: 'extension-id', tab: { id: 3 } });
    ask({ type: 'other' }, { id: 'extension-id' });
    assert.equal(answers.length, 1);
});

test('in German, the entry, the panel and its rules are drawn in German', async () => {
    const tab = await page(rules, { language: 'de-DE' });
    assert.equal(tab.entry().textContent.trim(), 'Business Rules & Einstellungen');
    // the name of the extension is not translated
    const icon = tab.entry().querySelector('img');
    assert.match(icon.title, /^SFMC UX Tools: hat diesen Menüeintrag hinzugefügt/);
    assert.equal(icon.alt, 'SFMC UX Tools');
    await tab.open();
    const texts = (name) => tab.cells(tab.row(name)).map((cell) => cell.textContent);
    assert.deepEqual(texts('ExampleSwitch').slice(1, 3), ['Ein', 'Ein']);
    assert.equal(texts('ExampleOff')[1], 'Aus');
    assert.equal(texts('BUSINESS_UNIT_LIMIT')[1], 'Ein, 7 Business Units');
    assert.equal(texts('ASYNCAPI_PERMISSION_CHECK')[1], 'Fehler protokollieren und durchsetzen');
    assert.deepEqual(
        [...tab.panel().querySelectorAll(':scope thead th')].map((cell) => cell.textContent),
        ['Regel', 'Zustand', 'Standard', 'Zuletzt geändert', 'Beschreibung'],
    );
    assert.equal(tab.count(), `${RULES.length} Regeln`);
    const added = tab.row('MultiUserConnect').querySelector('.sfmc-ux-tools-rules-note-added');
    assert.equal(
        added.querySelector('img').title,
        'SFMC UX Tools: hat diesen Hinweis zu Marketing Clouds Beschreibung hinzugefügt. Quelle: in einem echten Konto gesehene Werte.',
    );
    assert.equal(
        tab.row('MultiUserConnect').querySelector('summary').textContent,
        'Was Salesforce dazu sagt',
    );
});

// a rule the extension describes in its own words, spelled in another case than in its table
const DESCRIBED = [RULE('CONTENTLOCKING', { data: 1, dataDefault: 1 }), RULE('ExampleOff')];

test('the extension’s own description replaces Marketing Cloud’s, which shows on hover; the search finds both', async () => {
    const tab = await page(() => rules(DESCRIBED), { withDescriptions: true });
    await tab.open();
    const cell = tab.cells(tab.row('CONTENTLOCKING'))[4];
    const own = cell.querySelector('.sfmc-ux-tools-rules-own-description');
    assert.match(own.textContent, /^Lets users lock content against changes/);
    assert.doesNotMatch(cell.textContent, /Made-up description/);
    assert.equal(
        own.title,
        'Marketing Cloud’s own description: Made-up description of CONTENTLOCKING.',
    );
    // the request to improve it says whose words they are
    assert.match(
        cell.querySelector(':scope .sfmc-ux-tools-rules-share-first [title]').title,
        /wrote this description in its own words/,
    );
    const search = tab.panel().querySelector('input[type="search"]');
    const names = (words) => {
        search.value = words;
        search.dispatchEvent(new tab.window.Event('input'));
        return tab.rows().map((row) => tab.cells(row)[0].textContent);
    };
    assert.deepEqual(names('lock content against'), ['CONTENTLOCKING']);
    assert.deepEqual(names('description of CONTENTLOCKING'), ['CONTENTLOCKING']);
});

test('in German, the extension’s own description and the hover are German', async () => {
    const tab = await page(() => rules(DESCRIBED), { withDescriptions: true, language: 'de-DE' });
    await tab.open();
    const own = tab
        .cells(tab.row('CONTENTLOCKING'))[4]
        .querySelector('.sfmc-ux-tools-rules-own-description');
    assert.match(own.textContent, /^Lässt Benutzer Inhalte/);
    assert.equal(
        own.title,
        'Marketing Clouds eigene Beschreibung: Made-up description of CONTENTLOCKING.',
    );
});

/**
 * The query of a rule's link to a new issue.
 *
 * @param {object} tab the page
 * @returns {URLSearchParams} its title and body
 */
const issueOf = (tab) =>
    new URL(tab.row('CONTENTLOCKING').querySelector('a.sfmc-ux-tools-rules-share').href)
        .searchParams;

test('the issue to improve the extension’s description quotes it in English and as the user saw it, and names both files', async () => {
    const english = await page(() => rules(DESCRIBED), { withDescriptions: true });
    await english.open();
    const plain = issueOf(english);
    assert.equal(plain.get('title'), '[Business rule: improve description] CONTENTLOCKING');
    assert.match(
        plain.get('body'),
        /The description of SFMC UX Tools reads, in English:\n\n> Lets users lock content/,
    );
    assert.match(plain.get('body'), /src\/business-rules-descriptions\.js\./);
    assert.doesNotMatch(plain.get('body'), /What you saw|Optionally|src\/lang\//);
    const german = await page(() => rules(DESCRIBED), {
        withDescriptions: true,
        language: 'de-DE',
    });
    await german.open();
    const body = issueOf(german).get('body');
    assert.match(body, /reads, in English:\n\n> Lets users lock content/);
    assert.match(body, /What you saw, in German:\n\n> Lässt Benutzer Inhalte/);
    assert.match(body, /How it should read in English:/);
    assert.match(body, /Optionally, how it should read in German:/);
    assert.match(
        body,
        /src\/business-rules-descriptions\.js, the German one in \S+src\/lang\/de\/rules\.json\./,
    );
});

test('a rule the extension does not describe keeps Marketing Cloud’s description, without a hover', async () => {
    const tab = await page(() => rules(DESCRIBED), { withDescriptions: true });
    await tab.open();
    const cell = tab.cells(tab.row('ExampleOff'))[4];
    assert.ok(cell.textContent.startsWith('Made-up description of ExampleOff.'));
    assert.equal(cell.querySelector('.sfmc-ux-tools-rules-own-description'), null);
});

// a rule whose description the extension lists as Marketing Cloud wrote it, to translate it
const TRANSLATED = [
    RULE('aCTIVITIES', { description: 'Governs access to Activities within Interactions.' }),
];

test('Marketing Cloud’s own text stays Marketing Cloud’s in English: no hover, and no claim to have written it', async () => {
    const tab = await page(() => rules(TRANSLATED), { withDescriptions: true });
    await tab.open();
    const cell = tab.cells(tab.row('aCTIVITIES'))[4];
    assert.ok(cell.textContent.startsWith('Governs access to Activities within Interactions.'));
    assert.equal(cell.querySelector('.sfmc-ux-tools-rules-own-description'), null);
    assert.match(
        cell.querySelector(':scope .sfmc-ux-tools-rules-share-first [title]').title,
        /asks you to improve Marketing Cloud’s description/,
    );
});

test('in German, Marketing Cloud’s own text is translated, says so, and shows the English on hover', async () => {
    const tab = await page(() => rules(TRANSLATED), { withDescriptions: true, language: 'de-DE' });
    await tab.open();
    const cell = tab.cells(tab.row('aCTIVITIES'))[4];
    const shown = cell.querySelector('.sfmc-ux-tools-rules-own-description');
    assert.doesNotMatch(shown.textContent, /Governs access/);
    assert.equal(
        shown.title,
        'Marketing Clouds eigene Beschreibung: Governs access to Activities within Interactions.',
    );
    assert.match(
        cell.querySelector(':scope .sfmc-ux-tools-rules-share-first [title]').title,
        /hat Marketing Clouds Beschreibung übersetzt/,
    );
    const link = cell.querySelector('a.sfmc-ux-tools-rules-share');
    assert.match(
        new URL(link.href).searchParams.get('body'),
        /The description of Marketing Cloud reads, in English:\n\n> Governs access to Activities/,
    );
});
