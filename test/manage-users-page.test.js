import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const ruleScript = read('../src/manage-users-rule.js');
const mainScript = read('../src/manage-users.js');
const pageScript = read('../src/manage-users-page.js');
const shellScript = read('../src/manage-users-shell.js');

const HOST = 'https://members.s7.exacttarget.com';
const SHELL = 'https://mc.s7.exacttarget.com';
const ADMINISTRATION = `${HOST}/Content/Administration/`;
const ROLE = 'a1b2c3d4-0000-4000-8000-000000000001';
const UNIT = '100000002';
const OTHER_UNIT = '100000003';
const THIRD_UNIT = '100000004';
const UNITS = [
    { id: UNIT, name: 'Unit North' },
    { id: OTHER_UNIT, name: 'Unit South' },
    { id: THIRD_UNIT, name: 'Unit West' },
];
const USER_UNITS = 'Users/UserBusinessUnits.aspx?id=11';
const ASK = 'sfmc-ux-tools:manage-users:ask';
const READY = 'sfmc-ux-tools:manage-users:ready';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
// the objects of a jsdom window have other prototypes than those of the tests
const plain = (value) => structuredClone(value);

/**
 * Runs the page's script in a made-up hidden frame.
 *
 * @param {string} path the page below Administration
 * @param {(window: Window) => void} controls puts the page's controls there
 * @param {{name?: string, around?: string}} [more] another name of the frame, or another page around it
 * @returns {Promise.<{ask: (ask: object, event?: object) => object|undefined, told: object[]}>} asks the script, and what it told by itself
 */
async function hidden(path, controls, more = {}) {
    const { window } = new JSDOM('', {
        runScripts: 'outside-only',
        url: new URL(path, ADMINISTRATION).href,
    });
    const key = more.name ?? `sfmc-ux-tools-manage-users-${ROLE}`;
    window.name = key;
    controls(window);
    const told = [];
    // jsdom lets nobody replace window.parent, so the script gets it under another name
    window.testParent = {
        location: new URL(more.around ?? `Roles/RoleAssignment.aspx?id=${ROLE}`, ADMINISTRATION),
        postMessage: (data, origin) => {
            assert.equal(origin, HOST);
            told.push(data);
        },
    };
    while (window.document.readyState !== 'complete') {
        await tick();
    }
    window.eval(
        pageScript
            .replace('event.source !== parent', 'event.testSource !== testParent')
            .replaceAll(/\bparent\b(?=\.location|\.postMessage| ===)/g, 'testParent'),
    );
    return {
        told,
        ask: (ask, { source = window.testParent, origin = HOST, sentKey = key } = {}) => {
            const answers = [];
            const event = new window.Event('message');
            Object.assign(event, {
                testSource: source,
                origin,
                data: { type: ASK, key: sentKey, ask },
                ports: [{ postMessage: (data) => void answers.push(data) }],
            });
            window.dispatchEvent(event);
            return answers[0];
        },
    };
}

/**
 * Makes up the two trees of business units of a user's page.
 *
 * @param {string[]} ticked the ids that are assigned
 * @param {string[]} [grey] the ids without a checkbox
 * @returns {{controls: (window: Window) => void, log: string[]}} for hidden(), and what was done to the page
 */
function trees(ticked, grey = []) {
    const log = [];
    const held = new Set(ticked);
    const node = ({ id, name }, children = []) => ({
        get_id: () => id,
        // a number, and there are no drawn boxes for nodes below a closed one: as seen live
        ShowCheckBox: grey.includes(id) ? 0 : 1,
        get_text: () => name,
        get_checked: () => held.has(id),
        set_checked: (isTicked) => {
            log.push(`${isTicked ? 'tick' : 'untick'} ${id}`);
            held[isTicked ? 'add' : 'delete'](id);
        },
        get_nodes: () => ({ get_length: () => children.length, getNode: (at) => children[at] }),
    });
    const root = node(UNITS[0], [node(UNITS[1]), node(UNITS[2])]);
    const controls = (window) => {
        const { document } = window;
        document.body.innerHTML = `<input name="defaultTree_SelectedNode" value="p_${UNIT}"><input name="associatedTree_Data">`;
        window.associatedTree = {
            get_nodes: () => ({ get_length: () => 1, getNode: () => root }),
            SaveData: () => {
                log.push('data');
                document.querySelector('[name="associatedTree_Data"]').value = 'data';
            },
        };
        const choices = UNITS.map(({ id }) => ({
            get_id: () => `p_${id}`,
            get_selectable: () => (grey.includes(id) ? 0 : 1),
            select: () => {
                log.push(`default ${id}`);
                document.querySelector('[name="defaultTree_SelectedNode"]').value = `p_${id}`;
            },
        }));
        window.defaultTree = {
            get_nodes: () => ({ get_length: () => choices.length, getNode: (at) => choices[at] }),
            SaveData: () => void log.push('default data'),
        };
        window.performPostBack = (...values) => void log.push(values.join(' '));
    };
    return { log, controls };
}

test('business units are read and saved with the page’s own functions', async () => {
    const { controls, log } = trees([UNIT, OTHER_UNIT], [THIRD_UNIT]);
    const frame = await hidden(USER_UNITS, controls);
    assert.deepEqual(
        frame.told.map(({ type, page }) => [type, page]),
        [[READY, 'units']],
    );
    assert.deepEqual(plain(frame.ask({ act: 'units' }).state), {
        standard: UNIT,
        checked: [UNIT, OTHER_UNIT],
        grey: [THIRD_UNIT],
        units: UNITS,
    });
    const save = {
        act: 'save',
        user: '11',
        unit: OTHER_UNIT,
        isWanted: false,
        standard: UNIT,
        checked: [OTHER_UNIT, UNIT],
    };
    assert.equal(frame.ask(save).result, 'sent');
    assert.deepEqual(log, [`untick ${OTHER_UNIT}`, 'data', 'default data', 'save true']);
    // the page is being left: nothing more is taken
    assert.equal(frame.ask(save), undefined);
});

test('a user who leaves the default business unit gets another one in the same save', async () => {
    const save = {
        act: 'save',
        user: '11',
        unit: UNIT,
        isWanted: false,
        target: OTHER_UNIT,
        standard: UNIT,
        checked: [UNIT],
    };
    const { controls, log } = trees([UNIT], [THIRD_UNIT]);
    const frame = await hidden(USER_UNITS, controls);
    assert.equal(frame.ask(save).result, 'sent');
    assert.deepEqual(log, [
        `default ${OTHER_UNIT}`,
        `tick ${OTHER_UNIT}`,
        `untick ${UNIT}`,
        'data',
        'default data',
        'save true',
    ]);
    for (const [more, result] of [
        [{ target: undefined }, 'refused'],
        [{ target: UNIT }, 'refused'],
        [{ target: THIRD_UNIT }, 'refused'],
        [{ target: '9' }, 'refused'],
        [{ target: 'x' }, 'unread'],
        [{ unit: OTHER_UNIT, isWanted: true, target: UNIT }, 'refused'],
    ]) {
        const other = trees([UNIT], [THIRD_UNIT]);
        const again = await hidden(USER_UNITS, other.controls);
        assert.equal(again.ask({ ...save, ...more }).result, result, JSON.stringify(more));
        assert.deepEqual(other.log, []);
    }
});

test('nothing is saved that differs from what was confirmed', async () => {
    const base = {
        act: 'save',
        user: '11',
        unit: OTHER_UNIT,
        isWanted: true,
        standard: UNIT,
        checked: [UNIT],
    };
    const cases = [
        [{ checked: [UNIT, THIRD_UNIT] }, 'changed'],
        [{ checked: [THIRD_UNIT] }, 'changed'],
        [{ standard: OTHER_UNIT }, 'changed'],
        [{ user: '12' }, 'unread'],
        [{ user: '11 ' }, 'unread'],
        [{ unit: `${OTHER_UNIT}"]` }, 'unread'],
        [{ isWanted: 'yes' }, 'unread'],
        [{ unit: UNIT, isWanted: false }, 'refused'],
        [{ isWanted: false }, 'refused'],
        [{ unit: '9' }, 'refused'],
    ];
    for (const [more, result] of cases) {
        const { controls, log } = trees([UNIT]);
        const frame = await hidden(USER_UNITS, controls);
        assert.equal(frame.ask({ ...base, ...more }).result, result, JSON.stringify(more));
        assert.deepEqual(log, []);
    }
    const grey = trees([UNIT, THIRD_UNIT], [THIRD_UNIT]);
    const frame = await hidden(USER_UNITS, grey.controls);
    assert.equal(frame.ask({ ...base, checked: [UNIT, THIRD_UNIT] }).result, 'refused');
    assert.deepEqual(grey.log, []);
});

test('the script listens to nobody but the page that made its frame', async () => {
    const { controls } = trees([UNIT]);
    const frame = await hidden(USER_UNITS, controls);
    const ask = { act: 'units' };
    assert.equal(frame.ask(ask, { origin: 'https://example.com' }), undefined);
    assert.equal(frame.ask(ask, { source: {} }), undefined);
    assert.equal(frame.ask(ask, { sentKey: 'other' }), undefined);
    for (const more of [
        { name: 'main' },
        { around: 'Users/UserListing.aspx' },
        { around: 'https://example.com/Content/Administration/Roles/RoleAssignment.aspx' },
    ]) {
        const other = await hidden(USER_UNITS, controls, more);
        assert.deepEqual(other.told, []);
        assert.equal(other.ask(ask), undefined);
    }
});

test('the list of users is read, and its pages are turned', async () => {
    const turned = [];
    const frame = await hidden('Users/UserListing.aspx', (window) => {
        // the user of the page is German: Marketing Cloud hands over its own texts by name
        window._clientResourceSet = [{ Items: { ENABLED: 'Aktiviert' } }];
        window.grid1 = {
            Table: {
                Columns: ['Checked', 'ID', 'Name', 'Email', 'UserID', 'ActiveFlag'].map(
                    (DataField) => ({ DataField }),
                ),
            },
            Data: new window.Array([
                false,
                11,
                'Z&amp;#246;e &amp; Co',
                'alex@example.com',
                'alex',
                'Aktiviert',
            ]),
            RecordCount: 26,
            PageSize: 25,
            CurrentPageIndex: 0,
            Page: (index) => void turned.push(index),
        };
    });
    assert.deepEqual(plain(frame.ask({ act: 'users' })), {
        result: 'read',
        users: [
            {
                id: '11',
                name: 'Zöe & Co',
                email: 'alex@example.com',
                username: 'alex',
                status: 'Enabled',
            },
        ],
        index: 0,
        pages: 2,
        count: 26,
    });
    assert.equal(frame.ask({ act: 'page', index: 1 }).result, 'sent');
    assert.deepEqual(turned, [1]);
});

test('a hidden frame is talked to only when it is the own one', async () => {
    const { window } = new JSDOM('', {
        runScripts: 'outside-only',
        url: `${ADMINISTRATION}BusinessUnits/BusinessUnitsListing.aspx`,
    });
    window.chrome = { runtime: { getURL: (file) => file } };
    window.MessageChannel = MessageChannel;
    window.eval(ruleScript);
    window.eval(mainScript);
    const frame = window.sfmcUxToolsManageUsers.openFrame(`/${USER_UNITS}`);
    const element = window.document.querySelector('iframe');
    const inside = element.contentWindow;
    const asked = [];
    inside.postMessage = (data, origin, [port]) => {
        asked.push({ data, origin });
        port.postMessage({ result: 'read' });
    };
    const tell = (more) =>
        window.dispatchEvent(
            new window.MessageEvent('message', {
                source: inside,
                origin: HOST,
                data: { type: READY, key: element.name, page: 'units' },
                ...more,
            }),
        );
    let found;
    const next = async () => {
        found = await frame.next();
    };
    const waiting = next();
    tell({ source: window });
    tell({ origin: 'https://example.com' });
    tell({ data: { type: READY, key: 'other', page: 'units' } });
    tell({ data: { type: READY, key: element.name, page: 'else' } });
    await tick();
    assert.equal(found, undefined);
    tell();
    await waiting;
    assert.equal(found.page, 'units');
    assert.deepEqual(await found.ask({ act: 'units' }), { result: 'read' });
    assert.equal(asked[0].origin, HOST);
    assert.equal(asked[0].data.key, element.name);
    frame.close();
    assert.equal(window.document.querySelector('iframe'), null);
});

test('the Marketing Cloud page tells only the members host of its stack, and a link once', async () => {
    const { window } = new JSDOM('', {
        runScripts: 'outside-only',
        url: `${SHELL}/cloud/#app/Setup/Roles?ux-tools=role.${ROLE}`,
    });
    const asked = [];
    const answers = {
        tokenContext: { organization: { id: 100000001 }, user: { id: 1 } },
        '@me': { id: 1, userName: 'me' },
        data: { roles: [{ roleID: ROLE, roleName: 'Viewer' }] },
    };
    window.URL.canParse ??= URL.canParse;
    window.fetch = async (path) => {
        asked.push(path);
        return { ok: true, json: async () => answers[path.split('/').at(-1)] };
    };
    window.eval(shellScript.replace('source, origin }', 'testSource: source, origin }'));
    const told = [];
    const ask = async (origin, listed) => {
        const event = new window.Event('message');
        Object.assign(event, {
            origin,
            testSource: { postMessage: (data, target) => void told.push({ data, target }) },
            data: { type: 'sfmc-ux-tools:manage-users:about', id: 'x', list: listed },
        });
        window.dispatchEvent(event);
        await tick();
        await tick();
    };
    await ask('https://members.s8.exacttarget.com', 'role');
    assert.deepEqual(asked, []);
    await ask(HOST, 'unit');
    await ask(HOST, 'role');
    await ask(HOST, 'role');
    // a list is only told about the link, at once
    assert.deepEqual(asked, []);
    // the list came again: the user went back to it
    assert.equal(window.location.hash, '#app/Setup/Roles');
    const go = async (hash) => {
        window.location.hash = hash;
        await tick();
        await tick();
    };
    await go('#app/Setup/Users?ux-tools=user.12');
    await ask(HOST, 'user');
    assert.equal(window.location.hash, '#app/Setup/Users?ux-tools=user.12');
    await go('#app/Setup/BusinessUnits?ux-tools=unit.1x');
    await ask(HOST, 'unit');
    assert.deepEqual(
        told.map(({ data }) => data.link?.id),
        [undefined, ROLE, undefined, '12', undefined],
    );
    // the address follows the details, only on the route of their list and with a proper id
    const show = (page, id, origin = HOST) => {
        const event = new window.Event('message');
        const data = { type: 'sfmc-ux-tools:manage-users:shown', page, id };
        Object.assign(event, { origin, testSource: {}, data });
        window.dispatchEvent(event);
        return window.location.hash;
    };
    const units = '#app/Setup/BusinessUnits';
    await go(units);
    assert.equal(show('unit', '7'), `${units}?ux-tools=unit.7`);
    assert.equal(show('unit', '8'), `${units}?ux-tools=unit.8`);
    assert.equal(show('unit', '9x'), `${units}?ux-tools=unit.8`);
    assert.equal(show('unit', '9', 'https://example.com'), `${units}?ux-tools=unit.8`);
    assert.equal(show('role', ROLE), `${units}?ux-tools=unit.8`);
    // back to the list: not led to the details again
    await ask(HOST, 'unit');
    assert.equal(told.at(-1).data.link, undefined);
    assert.equal(window.location.hash, units);
    await ask(HOST);
    assert.ok(told.every(({ target }) => target === HOST));
    const { data } = told.at(-1);
    assert.equal(data.mid, '100000001');
    assert.ok(data.me.names.includes('me'));
    assert.equal(data.roles[0].name, 'Viewer');
});
