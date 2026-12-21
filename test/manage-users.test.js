import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const ruleScript = read('../src/manage-users-rule.js');
const script = read('../src/manage-users.js');
// the texts, as the build ships them: the first script of the manifest entry
const textScript = read('../dist/extension/text.js');
const german = JSON.parse(read('../dist/extension/lang/de.json'));
const manifest = JSON.parse(read('../src/manifest.json'));

const HOST = 'https://members.s7.exacttarget.com';
const SHELL = 'https://mc.s7.exacttarget.com';
const ADMINISTRATION = `${HOST}/Content/Administration/`;
const ROLE = 'a1b2c3d4-0000-4000-8000-000000000001';
const OTHER_ROLE = 'a1b2c3d4-0000-4000-8000-000000000002';
const UNIT = '100000002';
const OTHER_UNIT = '100000003';
const THIRD_UNIT = '100000004';
const UNITS = [
    { id: UNIT, name: 'Unit North' },
    { id: OTHER_UNIT, name: 'Unit South' },
    { id: THIRD_UNIT, name: 'Unit West' },
];
// the entries of Marketing Cloud's own lists
const ENTRIES = 'ul:not([data-sfmc-ux-tools-manage-users]) > li';
const PREFIX = '.sfmc-ux-tools-manage-users-';

const plainOf = (value) => structuredClone(value);
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
/**
 * Waits until something is so.
 *
 * @param {() => unknown} check what must be so
 * @returns {Promise.<unknown>} what it returned
 */
async function until(check) {
    for (let round = 0; round < 500; round++) {
        const found = check();
        if (found) {
            return found;
        }
        await tick();
    }
    throw new Error(`never became true: ${check}`);
}

/**
 * Builds a user of the made-up account.
 *
 * @param {string} id its id
 * @param {string} name its name
 * @param {object} [more] what differs: direct and inUnit hold role ids, units the ids of its business units
 * @returns {object} the user
 */
const person = (id, name, more) => ({
    id,
    name,
    username: `user${id}`,
    email: `user${id}@example.com`,
    status: 'Enabled',
    direct: [],
    inUnit: {},
    units: [UNIT],
    standard: UNIT,
    grey: [],
    ...more,
});

/**
 * Builds a page of the classic host.
 *
 * @param {string} body what is in its form
 * @returns {string} the page
 */
const classic = (body) =>
    `<!doctype html><html><body><form id="form1"><input type="hidden" name="__VIEWSTATE" value="state"><input type="hidden" name="__EVENTTARGET" value=""><input type="hidden" name="__EVENTARGUMENT" value=""><input type="hidden" name="_MC_TV" value="token">${body}</form></body></html>`;
/**
 * Builds a list of plain names.
 *
 * @param {string[]} names the names
 * @returns {string} the list
 */
const list = (names) => `<ul>${names.map((name) => `<li>${name}</li>`).join('')}</ul>`;
const PAGES = {
    'Roles/RoleAssignment.aspx': 'role',
    'BusinessUnits/BusinessUnitUsers.aspx': 'unit',
    'Users/UserRolesOverview.aspx': 'contexts',
    'Users/UserRoles.aspx': 'roles',
    'Users/UserBusinessUnits.aspx': 'units',
};
const escaped = (text) => text.replaceAll("'", String.raw`\'`);
/**
 * Writes the page with the business units of a user as Marketing Cloud's own script holds them.
 *
 * @param {{standard: string, units: string[], grey: string[]}} user the user
 * @param {string} user.standard id of the default business unit
 * @param {string[]} user.units ids of those assigned
 * @param {string[]} user.grey ids of those without a checkbox
 * @returns {string} the page
 */
function unitsPage({ standard, units, grey }) {
    const other = UNITS.map(
        ({ id, name: text }) =>
            `['p_${id}',-1,[],[['Text','${escaped(text)}'],['ID','${id}'],['CssClass','TreeNode'],['Selectable',${grey.includes(id) ? 0 : 1}]]]`,
    );
    const assigned = UNITS.map(
        ({ id, name: text }) =>
            `['p_${id}',-1,[1,2],[['ShowCheckBox',${grey.includes(id) ? 0 : 1}],['Value','1'],['ID','${id}'],${units.includes(id) ? "['Checked',1]," : ''}['Text','${escaped(text)}'],['Selectable',0]]]`,
    );
    return classic(
        `<input type="hidden" name="defaultTree_SelectedNode" value="p_${standard}"><script>window.a = [${other}];</script><script>window.b = [${assigned}];</script>`,
    );
}
const nameOfUnit = (id) => UNITS.find((unit) => unit.id === id).name;

/**
 * Makes up an account whose pages read and save like Marketing Cloud's.
 *
 * @param {object[]} people its users
 * @param {object} [more] roleName, me, pageSize, and onSave, called with the user after each save
 * @returns {object} the account
 */
function account(people, more = {}) {
    const byId = (id) => people.find((user) => user.id === id);
    const saves = [];
    const pages = {
        role: (query) => {
            const role = query.get('id');
            // disabled users are left out of this list, not of the one by business unit (seen live)
            const direct = people.filter(
                (user) => user.status === 'Enabled' && user.direct.includes(role),
            );
            const inUnit = people.flatMap((user) =>
                Object.keys(user.inUnit)
                    .filter((id) => user.inUnit[id].includes(role))
                    .map((id) => `${user.name} (${nameOfUnit(id)})`),
            );
            return classic(
                `<h3>Users In Role</h3>${list(direct.map((user) => user.name))}<h3>Business Units In Role</h3>${list(['Unit North'])}<h3>Users In Role (in a specific business unit)</h3>${list(inUnit)}`,
            );
        },
        unit: (query) =>
            classic(
                list(
                    people
                        .filter((user) => user.units.includes(query.get('id')))
                        .map((user) => user.name),
                ),
            ),
        contexts: (query) => {
            const user = byId(query.get('id'));
            const options = user.units.map(
                (id) => `<option value="${id}">${nameOfUnit(id)}</option>`,
            );
            return classic(
                `<div id="breadcrumb"><a>Users</a>><a>${user.name}</a>><span>Roles</span></div><select id="BusinessUnitList"><option value="0">All</option>${options.join('')}</select>`,
            );
        },
        units: (query) => unitsPage(byId(query.get('id'))),
        roles: (query) => {
            const user = byId(query.get('id'));
            const where = query.get('buid');
            // a role held in all business units is ticked in each of them too, as seen live
            const ticked =
                where === '0' ? user.direct : [...user.direct, ...(user.inUnit[where] ?? [])];
            const boxes = [ROLE, OTHER_ROLE].map(
                (id) =>
                    `<input type="checkbox" name="role_${id}"${ticked.includes(id) ? ' checked' : ''}>`,
            );
            return classic(boxes.join(''));
        },
    };

    /**
     * Takes a posted form of a user's roles: it sets all roles of that context.
     *
     * @param {URL} url the address
     * @param {URLSearchParams} body the form
     */
    function saveRoles(url, body) {
        assert.equal(body.get('__EVENTTARGET'), '__Page');
        assert.equal(body.get('__EVENTARGUMENT'), 'save');
        assert.equal(body.get('__VIEWSTATE'), 'state');
        assert.equal(body.get('_MC_TV'), 'token');
        const user = byId(url.searchParams.get('id'));
        const where = url.searchParams.get('buid');
        const roles = [ROLE, OTHER_ROLE].filter((id) => body.get(`role_${id}`) === 'on');
        if (where === '0') {
            user.direct = roles;
        } else {
            user.inUnit[where] = roles;
        }
        saves.push(`${user.id} ${where} ${roles.length}`);
        more.onSave?.(user);
    }

    /**
     * Stands in for a hidden frame with the list of users, or the business units of one.
     *
     * @param {string} address the page
     * @returns {object} as the script's own function returns it
     */
    function openFrame(address) {
        const url = new URL(address, HOST);
        const size = more.pageSize ?? 25;
        let index = 0;
        let page = url.pathname.endsWith('UserListing.aspx') ? 'users' : 'units';
        const user = byId(url.searchParams.get('id'));
        const answers = {
            users: () => ({
                users: people.slice(index * size, (index + 1) * size),
                index,
                pages: Math.ceil(people.length / size),
                count: people.length,
            }),
            page: (ask) => {
                ({ index } = ask);
                return { result: 'sent' };
            },
            units: () => ({
                result: 'read',
                state: {
                    standard: user.standard,
                    checked: [...user.units],
                    grey: user.grey,
                    units: UNITS,
                },
            }),
            save: (ask) => {
                assert.equal(ask.user, user.id);
                assert.deepEqual([...ask.checked], user.units);
                user.units = ask.isWanted
                    ? [...user.units, ask.unit]
                    : user.units.filter((id) => id !== ask.unit);
                if (ask.target) {
                    user.standard = ask.target;
                    user.units = [...new Set([...user.units, ask.target])];
                }
                saves.push(
                    `${user.id} ${ask.isWanted ? 'add' : 'remove'} ${ask.unit}${ask.target ? `, default ${ask.target}` : ''}`,
                );
                more.onSave?.(user);
                page = 'users';
                return { result: 'sent' };
            },
        };
        return {
            close: () => {},
            next: async () => ({ page, ask: async (ask) => answers[ask.act](ask) }),
        };
    }

    return {
        ...more,
        saves,
        pages,
        openFrame,
        fetch: async (address, { method, body } = {}) => {
            const url = new URL(address, HOST);
            const page = PAGES[url.pathname.replace('/Content/Administration/', '')];
            if (method === 'POST') {
                assert.equal(page, 'roles');
                saveRoles(url, body);
            }
            return { ok: true, url: url.href, text: async () => pages[page](url.searchParams) };
        },
    };
}

/**
 * Gives a page what text.js reads the language of the user and its German texts from.
 *
 * @param {Window} window the page
 * @param {string} language the language Marketing Cloud's page stored for the stack
 */
function speakGerman(window, language) {
    const { fetch } = window;
    window.chrome = {
        runtime: { getURL: (file) => `chrome-extension://id/${file}` },
        storage: {
            local: { get: () => Promise.resolve({ sfmcUxToolsLanguage: { s7: language } }) },
        },
    };
    window.fetch = (address, ...more) =>
        address === 'chrome-extension://id/lang/de.json'
            ? Promise.resolve({ json: () => Promise.resolve(german) })
            : fetch(address, ...more);
}

/**
 * Opens one of the pages with the scripts of the extension's world.
 *
 * @param {string} path the page below Administration
 * @param {object} of the account
 * @param {string} [html] another page than the account's
 * @param {string} [language] the language of the Marketing Cloud user, as its page stored it; none for a page that stored nothing
 * @returns {Promise.<object>} the window and what the tests do with it
 */
async function open(path, of, html, language) {
    const url = new URL(path, ADMINISTRATION);
    const { window } = new JSDOM(
        html ?? of.pages[path.startsWith('Roles') ? 'role' : 'unit'](url.searchParams),
        { runScripts: 'outside-only', url: url.href },
    );
    const { document } = window;
    window.chrome = { runtime: { getURL: (file) => `chrome-extension://id/${file}` } };
    window.fetch = of.fetch;
    // jsdom lays nothing out: the tests say when the size changed
    window.ResizeObserver = class {
        /**
         * Hands the test what to call when the size changed.
         *
         * @param {function(): void} act what the script does then
         */
        constructor(act) {
            window.testResize = act;
        }
        /**
         * Does nothing: the test calls testResize().
         */
        observe() {}
    };
    const kept = Object.entries(of.kept ?? {});
    for (const [name, value] of kept) {
        window.sessionStorage.setItem(name, value);
    }
    if (language) {
        speakGerman(window, language);
    }
    /**
     *
     */
    window.eval(`
        HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
        HTMLDialogElement.prototype.close = function () {
            this.removeAttribute('open');
            this.dispatchEvent(new Event('close'));
        };
    `);
    // the Marketing Cloud page around Setup. jsdom lets nobody replace window.top, so the script
    // gets it under another name
    const shown = [];
    window.testTop = {
        postMessage: (message, origin) => {
            assert.equal(origin, SHELL);
            if (message.type.endsWith(':shown')) {
                shown.push([message.page, message.id]);
                return;
            }
            const data = {
                type: 'sfmc-ux-tools:manage-users:told',
                id: message.id,
                mid: '100000001',
                me: of.me ?? { ids: [1], names: [] },
                roles: [{ id: ROLE.toUpperCase(), name: of.roleName ?? 'Content Creator' }],
                link: of.link,
            };
            const event = new window.MessageEvent('message', { data, origin: SHELL });
            setTimeout(() => window.dispatchEvent(event), 0);
        },
    };
    window.testOpenFrame = of.openFrame;
    const went = [];
    window.eval(textScript);
    window.eval(ruleScript);
    window.eval(
        script
            .replace('source === top', 'source === null')
            // the list of users is read at once, before anything else could be replaced
            .replace(/^ {8}openFrame,$/m, 'openFrame: testOpenFrame,')
            .replaceAll(/\btop\b(?=\.postMessage| !==)/g, 'testTop'),
    );
    if (window.sfmcUxToolsManageUsers) {
        Object.assign(window.sfmcUxToolsManageUsers, {
            reload: () => void went.push('reload'),
            go: (address) => void went.push(address),
        });
    }
    // the script draws once the language of the user is known
    await tick();
    const at = {
        window,
        document,
        shown,
        went,
        texts: (part) =>
            [...document.querySelectorAll(PREFIX + part)].map((element) => element.textContent),
        entry: (text) =>
            [...document.querySelectorAll(ENTRIES)].find((item) =>
                item.textContent.startsWith(text),
            ),
        bar: (text) =>
            [...document.querySelectorAll(`${PREFIX}bar button`)].find((button) =>
                button.textContent.startsWith(text),
            ),
        dialog: () => document.querySelector(`${PREFIX}dialog`),
        // the dialog once it has read the users
        read: () => until(() => at.dialog()?.querySelector('h3') && at.dialog()),
        // ticks entries and opens the dialog
        remove: (...entries) => {
            for (const entry of entries) {
                entry.querySelector('input').click();
            }
            at.bar('Remove selected').click();
            return at.read();
        },
        // confirms the dialog and waits for the end of the run
        save: () => at.saveIn('Close'),
        // the same when the dialog speaks another language: by what its last button says then
        saveIn: async (close) => {
            at.dialog().querySelector(`${PREFIX}save`).click();
            await until(() => at.dialog().querySelector(`${PREFIX}cancel`)?.textContent === close);
            return at.dialog().querySelector(`${PREFIX}progress`).textContent;
        },
    };
    return at;
}

/**
 * Opens the page of a role or a business unit and waits until its entries are known.
 *
 * @param {'role'|'unit'} kind which page
 * @param {object} of the account
 * @param {string} [language] the language of the Marketing Cloud user
 * @returns {Promise.<object>} see open()
 */
async function detail(kind, of, language) {
    const at = await open(
        kind === 'role'
            ? `Roles/RoleAssignment.aspx?id=${ROLE}`
            : `BusinessUnits/BusinessUnitUsers.aspx?id=${UNIT}`,
        of,
        undefined,
        language,
    );
    await at.window.sfmcUxToolsManageUsers.isSearched;
    return at;
}

// the rules alone
const rules = new JSDOM('', { runScripts: 'outside-only', url: HOST }).window;
rules.eval(textScript);
rules.eval(ruleScript);
const rule = rules.sfmcUxToolsManageUsersRule;

const pageOf = (path) => rule.pageOf(new URL(path, ADMINISTRATION));

test('a page counts only with an id of the right form', () => {
    assert.equal(pageOf(`roles/roleassignment.aspx?ID={${ROLE.toUpperCase()}}`).id, ROLE);
    assert.equal(pageOf(`BusinessUnits/BusinessUnitUsers.aspx?id=${UNIT}`).id, UNIT);
    assert.equal(pageOf('Roles/RoleAssignment.aspx?id=1'), undefined);
    assert.equal(pageOf('BusinessUnits/BusinessUnitUsers.aspx?id=0'), undefined);
    assert.equal(pageOf('BusinessUnits/BusinessUnitUsers.aspx?id=1%20or%202'), undefined);
    assert.equal(pageOf('Users/UserDetails.aspx?id=5'), undefined);
});

const sections = (html) => [
    ...rule
        .entriesOf(new rules.DOMParser().parseFromString(html, 'text/html'), 'role')
        .map(({ text, section }) => `${text}:${section}`),
];

test('the three lists of a role are told apart by their headings, or by their order in another language', () => {
    assert.deepEqual(
        sections(
            '<h3>Users In Role (1)</h3><ul><li>A</li></ul><h3>Users In Role (in a specific business unit)</h3><ul><li>B (Unit)</li></ul>',
        ),
        ['A:direct', 'B (Unit):inUnit'],
    );
    assert.deepEqual(
        sections(
            '<p>Eins</p><ul><li>A</li></ul><p>Zwei</p><ul><li>U</li></ul><p>Drei</p><ul><li>B (U)</li></ul>',
        ),
        ['A:direct', 'U:units', 'B (U):inUnit'],
    );
    assert.deepEqual(sections('<p>Eins</p><ul><li>A</li></ul>'), ['A:undefined']);
});

test('a name with parentheses has every reading it can have', () => {
    const users = [
        { id: '5', name: 'Alex' },
        { id: '6', name: 'Alex (Agency)' },
    ];
    const found = rule.candidatesOf({ section: 'inUnit', text: 'Alex (Agency) (North)' }, users);
    assert.deepEqual(
        found.map(({ user, unitName }) => `${user.id}:${unitName}`),
        ['5:Agency) (North', '6:North'],
    );
});

test('entries get users only when as many were confirmed as there are entries', () => {
    const yes = { isConfirmed: true };
    const unread = { isConfirmed: false, isUnread: true };
    assert.equal(rule.settle(2, [yes, yes]).found.length, 2);
    assert.match(rule.settle(1, [yes, yes]).reason, /not certain/);
    assert.match(rule.settle(1, []).reason, /No user/);
    assert.match(rule.settle(1, [{ isConfirmed: false }]).reason, /does not show/);
    assert.match(rule.settle(1, [yes, unread]).reason, /could not be read/);
});

test('business unit changes are refused for grey ones and for a wrong new default one', () => {
    const state = { standard: UNIT, checked: [UNIT, OTHER_UNIT], grey: [], units: UNITS };
    const refused = (action, unit, more, target) =>
        rule.refusedUnit({ action, unit, target }, { ...state, ...more });
    assert.equal(refused('remove', OTHER_UNIT), undefined);
    assert.equal(refused('add', THIRD_UNIT), undefined);
    assert.equal(refused('remove', UNIT), undefined);
    assert.equal(refused('remove', UNIT, {}, THIRD_UNIT), undefined);
    assert.equal(refused('remove', UNIT, {}, UNIT), rule.REASONS.target);
    assert.equal(refused('remove', UNIT, { grey: [THIRD_UNIT] }, THIRD_UNIT), rule.REASONS.target);
    assert.deepEqual(
        rule.targetsOf(UNIT, { ...state, grey: [THIRD_UNIT] }).map(({ id }) => id),
        [OTHER_UNIT],
    );
    assert.equal(refused('add', OTHER_UNIT), rule.REASONS.already);
    assert.equal(refused('remove', THIRD_UNIT), rule.REASONS.gone);
    assert.equal(refused('add', '9'), rule.REASONS.targetMissing);
    assert.equal(refused('add', THIRD_UNIT, { grey: [OTHER_UNIT] }), rule.REASONS.grey);
    assert.equal(refused('add', THIRD_UNIT, { grey: [THIRD_UNIT] }), rule.REASONS.targetGrey);
});

test('the lists say Manage instead of View, also when the toolbar is drawn again', async () => {
    const of = account([]);
    const at = await open(
        'Roles/RoleListing.aspx',
        of,
        '<table id="toolbar1"><tr><td class="ToolbarItem"><table><tr><td><img src="/images/view_assignments.png"></td><td class="ca_tb_txt"><nobr>View Assignments</nobr></td></tr></table></td></tr></table><div id="grid1_dom">View Assignments</div>',
    );
    const label = at.document.querySelector('nobr');
    assert.equal(label.textContent, 'Manage Users');
    assert.match(at.document.querySelector('.ToolbarItem').title, /^SFMC UX Tools: renamed from/);
    assert.equal(at.document.querySelector('#grid1_dom').textContent, 'View Assignments');
    label.textContent = 'View Assignments';
    await until(() => label.textContent === 'Manage Users');
    const units = await open(
        'BusinessUnits/BusinessUnitsListing.aspx',
        of,
        '<div id="toolbar1"></div><table id="menuToolbarOverflow_0"><tr><td><img src="/images/view_assignments.png"></td><td>Afficher les utilisateurs</td></tr></table><table id="menuToolbarOverflow_1"><tr><td><img src="/images/create.png"></td><td>Importer</td></tr></table>',
    );
    // the menu "More" of a narrow window, in another language
    assert.deepEqual(
        [...units.document.querySelectorAll('table')].map((entry) => entry.textContent),
        ['Manage Users', 'Importer'],
    );
    // in another language the button is known by its picture
    const german = await open(
        'BusinessUnits/BusinessUnitsListing.aspx',
        of,
        '<div id="toolbar1"><table><tr><td class="ToolbarItem"><table><tr><td><img src="/images/delete.png"></td><td><nobr>Löschen</nobr></td></tr></table></td><td class="ToolbarItem"><table><tr><td><img src="/images/view_assignments.png"></td><td><nobr>Benutzer anzeigen</nobr></td></tr></table></td></tr></table></div>',
    );
    assert.deepEqual(
        [...german.document.querySelectorAll('nobr')].map((label) => label.textContent),
        ['Löschen', 'Manage Users'],
    );
    assert.match(
        german.document.querySelectorAll('.ToolbarItem')[1].title,
        /renamed from “Benutzer anzeigen”/,
    );
});

const item = (picture, text) =>
    `<td class="ToolbarItem"><table><tr><td><img src="/App_Themes/Toolbar/${picture}"></td><td><nobr>${text}</nobr></td></tr></table></td>`;

test('the details of a role or a business unit get the buttons of the list, a new one does not', async () => {
    const toolbar = `<div id="toolbar1"><table><tr>${item('save.png', 'Speichern')}${item('cancel.png', 'Abbrechen')}</tr></table></div>`;
    const html = `<form>${toolbar}<input id="name" value="Unit North"></form>`;
    const page = `BusinessUnits/BusinessUnitDetails.aspx?id=${UNIT}`;
    const { window, document } = await open(page, account([]), html);
    const tools = () => [...document.querySelectorAll(`${PREFIX}tool`)];
    assert.deepEqual(
        tools().map((tool) => [
            tool.textContent,
            tool.getAttribute('href'),
            new URL(tool.querySelector('img').src).pathname,
        ]),
        [
            [
                'Manage Roles',
                `/Content/Administration/BusinessUnits/BusinessUnitRoles.aspx?id=${UNIT}`,
                '/App_Themes/Toolbar/manage_roles.png',
            ],
            [
                'Manage Users',
                `/Content/Administration/BusinessUnits/BusinessUnitUsers.aspx?id=${UNIT}`,
                '/App_Themes/Toolbar/view_assignments.png',
            ],
        ],
    );
    // the page is left without a question, unless something was typed
    const isAsked = () => {
        const click = new window.MouseEvent('click', { cancelable: true });
        tools()[0].dispatchEvent(click);
        const leave = new window.Event('beforeunload', { cancelable: true });
        window.dispatchEvent(leave);
        return leave.defaultPrevented;
    };
    assert.equal(isAsked(), false);
    document.querySelector('#name').value = 'Unit South';
    assert.equal(isAsked(), true);
    // the page draws its toolbar anew
    document.querySelector('#toolbar1').outerHTML = toolbar;
    await until(() => tools().length === 2);

    const german = await open(page, account([]), html, 'de-DE');
    await until(() => german.texts('tool').length === 2);
    assert.deepEqual(german.texts('tool'), ['Rollen verwalten', 'Benutzer verwalten']);

    const role = await open(`Roles/RoleDetails.aspx?id=${ROLE}`, account([]), html);
    assert.deepEqual(role.texts('tool'), ['Manage Users']);
    assert.equal(
        role.document.querySelector(`${PREFIX}tool`).getAttribute('href'),
        `/Content/Administration/Roles/RoleAssignment.aspx?id=${ROLE}`,
    );

    for (const path of ['BusinessUnits/BusinessUnitDetails.aspx', 'Roles/RoleDetails.aspx']) {
        const fresh = await open(path, account([]), html);
        assert.deepEqual(fresh.texts('tool'), []);
    }
});

test('the details of a user get Manage Roles and Manage Business Units, by the id the list kept', async () => {
    const toolbar = `<div id="toolbar1"><table><tr>${item('edit16.gif', 'Bearbeiten')}</tr></table></div>`;
    const shown = `<form>${toolbar}<span id="lblUserName">user12</span></form>`;
    const edited = `<form>${toolbar}<input id="UserName" value="user12"></form>`;
    const address = '/Content/Administration/EmployeeDetails.aspx';
    const people = [person('11', 'Alex Example'), person('12', 'Sam Sample')];
    const wanted = [
        ['Manage Roles', '/Content/Administration/Users/UserRolesOverview.aspx?id=12'],
        ['Manage Business Units', '/Content/Administration/Users/UserBusinessUnits.aspx?id=12'],
    ];
    const links = ({ document }) =>
        [...document.querySelectorAll(`${PREFIX}tool`)].map((tool) => [
            tool.textContent,
            tool.getAttribute('href'),
        ]);
    // not opened from the list: the list is read in the background
    for (const html of [shown, edited]) {
        const at = await open(`${address}?e=0&emid=abc`, account(people), html);
        await until(() => links(at).length);
        assert.deepEqual(links(at), wanted);
        assert.equal(
            new URL(at.document.querySelectorAll(`${PREFIX}tool img`)[1].src).pathname,
            '/App_Themes/Toolbar/manage_org.png',
        );
        assert.ok(at.document.querySelector(`#toolbar1 ${PREFIX}tool`));
    }
    // the list kept the id: it is not read again
    const quick = {
        ...account([]),
        kept: { 'sfmc-ux-tools:user-id:user12': '12' },
        openFrame: () => assert.fail('the list was read'),
    };
    const german = await open(`${address}?e=0&emid=abc`, quick, shown, 'de-DE');
    await until(() => german.texts('tool').length === 2);
    assert.deepEqual(german.texts('tool'), ['Rollen verwalten', 'Business Units verwalten']);
    // too narrow for the toolbar: a row below it, and back when there is room
    const { window, document } = german;
    window.Element.prototype.getBoundingClientRect = () => ({ right: 500 });
    window.testResize();
    assert.equal(document.querySelectorAll(`#toolbar1 + ${PREFIX}tool-row > a`).length, 2);
    window.Element.prototype.getBoundingClientRect = () => ({ right: 0 });
    window.testResize();
    assert.equal(document.querySelector(`${PREFIX}tool-row`), null);
    assert.equal(document.querySelectorAll(`#toolbar1 ${PREFIX}tool-cell`).length, 2);

    // a changed username was refused and is that of somebody else: the user stays the same one
    const refused = { ...quick, kept: { ...quick.kept, 'sfmc-ux-tools:opened-user:abc': '11' } };
    const back = await open(`${address}?e=1&emid=abc`, refused, edited);
    await until(() => links(back).length);
    assert.ok(links(back).every(([, href]) => href.endsWith('?id=11')));
    // the same before it was known who is edited
    refused.kept['sfmc-ux-tools:opened-user:abc'] = '';
    const early = await open(`${address}?e=1&emid=abc`, refused, edited);
    await tick();
    assert.deepEqual(links(early), []);

    // a new user, and one who is not in the list
    const fresh = await open(`${address}?e=1&emid=`, quick, edited);
    const unknown = await open(`${address}?e=0&emid=abc`, account([]), shown);
    for (let round = 0; round < 10; round++) {
        await tick();
    }
    assert.deepEqual([links(fresh), links(unknown)], [[], []]);
});

const details = '/Content/Administration/';
const crumbs = (text) => `<div id="breadcrumb"><a href="List.aspx">Rollen</a> > ${text}</div>`;

/**
 * Opens a list by a link.
 *
 * @param {string} list the address of the list
 * @param {{page: string, id: string}} link the link
 * @param {string} [html] the page that Marketing Cloud answers with; its error page without it
 * @returns {Promise.<object>} see open(), and the addresses that were read
 */
async function follow(list, link, html) {
    const asked = [];
    const fetch = async (address) => {
        asked.push(address);
        return {
            ok: true,
            url: new URL(html ? address : '/Content/Error.aspx', HOST).href,
            text: async () => html ?? '<p>An unexpected error</p>',
        };
    };
    return { ...(await open(list, { ...account([]), fetch, link }, '<p></p>')), asked };
}

test('a list opened by a link goes on to the details, and says when there are none', async () => {
    const role = await follow(
        'Roles/RoleListing.aspx',
        { page: 'role', id: ROLE },
        crumbs('Viewer'),
    );
    await until(() => role.went.length);
    assert.deepEqual(role.went, [`${details}Roles/RoleDetails.aspx?id=${ROLE}`]);
    const unit = await follow(
        'BusinessUnits/BusinessUnitsListing.aspx',
        { page: 'unit', id: UNIT },
        crumbs('Unit North'),
    );
    await until(() => unit.went.length);
    assert.deepEqual(unit.went, [`${details}BusinessUnits/BusinessUnitDetails.aspx?id=${UNIT}`]);
    // the page of the user's roles has the way to the details
    const user = await follow(
        'Users/UserListing.aspx',
        { page: 'user', id: '12' },
        crumbs('<a href="../EmployeeDetails.aspx?e=0&amp;emid=a%2Bb">Sam</a> > Roles'),
    );
    await until(() => user.went.length);
    assert.deepEqual(user.asked, [`${details}Users/UserRolesOverview.aspx?id=12`]);
    assert.deepEqual(user.went, [`${details}EmployeeDetails.aspx?e=0&emid=a%2Bb`]);
    assert.equal(user.window.sessionStorage.getItem('sfmc-ux-tools:opened-user:a+b'), '12');

    // no such role: an empty form; no such user: an error page; a way to another host
    for (const [list, link, html] of [
        ['Roles/RoleListing.aspx', { page: 'role', id: ROLE }, crumbs('')],
        ['Users/UserListing.aspx', { page: 'user', id: '12' }],
        [
            'Users/UserListing.aspx',
            { page: 'user', id: '12' },
            crumbs(`<a href="https://example.com${details}EmployeeDetails.aspx?emid=a">Sam</a>`),
        ],
    ]) {
        const at = await follow(list, link, html);
        await until(() => at.texts('notice').length);
        assert.match(at.texts('notice')[0], /could not be opened/);
        assert.deepEqual(at.went, []);
    }
});

test('the details of a role, a user and a business unit tell what is open, for the address', async () => {
    const html = `<form><div id="toolbar1"><table><tr>${item('save.png', 'Save')}</tr></table></div><span id="lblUserName">user12</span></form>`;
    const of = { ...account([]), kept: { 'sfmc-ux-tools:user-id:user12': '12' } };
    const pages = [
        [`Roles/RoleDetails.aspx?id=${ROLE}`, ['role', ROLE]],
        ['EmployeeDetails.aspx?e=0&emid=abc', ['user', '12']],
        [`BusinessUnits/BusinessUnitDetails.aspx?id=${UNIT}`, ['unit', UNIT]],
        ['EmployeeDetails.aspx?e=1&emid=', undefined],
    ];
    for (const [page, said] of pages) {
        const { shown } = await open(page, of, html);
        await tick();
        assert.deepEqual(shown, said ? [said] : []);
    }
});

test('entries of a role are shown with their usernames, same names included', async () => {
    const of = account(
        [
            person('11', 'Alex Example', { direct: [ROLE] }),
            person('12', 'Alex Example'),
            person('13', 'Sam Sample', { inUnit: { [UNIT]: [ROLE] } }),
            person('14', 'Shop app user', { direct: [ROLE] }),
            person('1', 'Me Myself', { direct: [ROLE] }),
        ],
        { pageSize: 2 },
    );
    const { role } = of.pages;
    of.pages.role = (query) => role(query).replace('</ul>', '<li>Nobody Known</li></ul>');
    const at = await detail('role', of);
    assert.match(at.entry('Alex').textContent, /user11/);
    assert.ok(at.entry('Alex').querySelector('input'));
    assert.match(at.entry('Sam Sample (Unit North)').textContent, /user13/);
    const unknown = at.entry('Nobody');
    // the list stays quiet: who cannot be removed is said in the dialog
    assert.equal(unknown.textContent, 'Nobody Known');
    const dialog = await at.remove(unknown, at.entry('Me'));
    assert.match(dialog.textContent, /Will not be changed \(2\)/);
    assert.match(dialog.textContent, /Nobody Known from the role .*No user with this name/);
    assert.match(dialog.textContent, /Me Myself .*your own user/);
    dialog.querySelector(`${PREFIX}cancel`).click();
    assert.equal(at.entry('Unit North').children.length, 0);
    // "Select all" leaves out the user of an installed package
    assert.match(at.entry('Shop').textContent, /installed package/);
    at.document.querySelector(`${PREFIX}all input`).click();
    assert.equal(at.bar('Remove').textContent, 'Remove selected (4)');
    assert.equal(at.entry('Shop').querySelector('input').checked, false);
});

test('the bar says that users are still being found, and stops saying so', async () => {
    const of = account([person('11', 'Alex Example', { direct: [ROLE] }), person('1', 'Me')]);
    const at = await detail('role', of);
    // detail() waits for the search: by then the note is gone
    const status = at.document.querySelector(`${PREFIX}status`);
    assert.equal(status.textContent, '');
    assert.equal(status.classList.contains('sfmc-ux-tools-manage-users-busy'), false);
});

test('the page’s own list gets the height the bar leaves, not that of the whole window', async () => {
    const of = account([person('11', 'Alex Example', { direct: [ROLE] }), person('1', 'Me')]);
    for (const page of ['role', 'unit']) {
        const { document } = await detail(page, of);
        const style = document.createElement('style');
        style.textContent = read('../src/manage-users.css');
        const form = document.createElement('form');
        // as Marketing Cloud's script leaves it: as high as the window
        form.innerHTML = '<div id="page-content" style="height: 1503px"></div>';
        document.head.append(style);
        document.body.append(form);
        const { getComputedStyle } = document.defaultView;
        assert.equal(getComputedStyle(document.body).display, 'flex', page);
        assert.equal(getComputedStyle(form).display, 'flex', page);
        assert.equal(getComputedStyle(form.firstChild).height, 'auto', page);
    }
});

test('without the own user nothing can be removed', async () => {
    const at = await detail(
        'role',
        account([person('11', 'Alex Example', { direct: [ROLE] })], { me: {} }),
    );
    const dialog = await at.remove(at.entry('Alex'));
    assert.match(dialog.textContent, /which user is your own/);
    assert.equal(dialog.querySelector(`${PREFIX}save`), null);
});

test('a role is removed in exactly the context it is listed under', async () => {
    const alex = person('11', 'Alex Example', {
        direct: [ROLE, OTHER_ROLE],
        inUnit: { [UNIT]: [ROLE] },
        units: [UNIT, OTHER_UNIT],
    });
    const of = account([alex, person('1', 'Me')]);
    const at = await detail('role', of);
    const dialog = await at.remove(at.entry('Alex Example (Unit North)'));
    assert.match(
        dialog.textContent,
        /Remove Alex Example \(user11\) from the role Content Creator, only in the business unit Unit North/,
    );
    assert.deepEqual(of.saves, []);
    assert.equal(await at.save(), '1 of 1 saved and read back.');
    assert.deepEqual(of.saves, [`11 ${UNIT} 0`]);
    assert.deepEqual(alex.direct, [ROLE, OTHER_ROLE]);
    assert.deepEqual(at.went, []);
    at.dialog().querySelector(`${PREFIX}cancel`).click();
    assert.deepEqual(at.went, ['reload']);
});

test('a disabled user, whom Marketing Cloud lists only by business unit, is removed there', async () => {
    const alex = person('11', 'Alex Example', {
        status: 'Disabled',
        direct: [ROLE, OTHER_ROLE],
        inUnit: { [UNIT]: [ROLE, OTHER_ROLE] },
    });
    const at = await detail('role', account([alex, person('1', 'Me')]));
    assert.equal(at.entry('Alex Example').textContent, 'Alex Example (Unit North) user11');
    const dialog = await at.remove(at.entry('Alex Example'));
    const kept = /for all business units too, and keeps that\. .*disabled users/;
    assert.match(dialog.textContent, kept);
    assert.equal(await at.save(), '1 of 1 saved and read back.');
    assert.match(at.dialog().textContent, kept);
    assert.deepEqual(alex.inUnit[UNIT], [OTHER_ROLE]);
    assert.deepEqual(alex.direct, [ROLE, OTHER_ROLE]);
});

test('a role for all business units is given and taken without stopping the run', async () => {
    const alex = person('11', 'Alex Example', {
        direct: [ROLE],
        inUnit: { [OTHER_UNIT]: [ROLE] },
        units: [UNIT, OTHER_UNIT],
    });
    const sam = person('12', 'Sam Sample', { direct: [ROLE] });
    const of = account([alex, sam, person('1', 'Me')]);
    const at = await detail('role', of);
    await at.remove(at.entry('Alex Example'), at.entry('Sam Sample'));
    assert.equal(await at.save(), '2 of 2 saved and read back.');
    assert.deepEqual([alex.direct, sam.direct], [[], []]);
    assert.match(at.dialog().textContent, /still has this role in: Unit South\./);
});

test('a save in one business unit does not fix the roles held in all of them', async () => {
    const roles = [
        // only for all business units: left out of the form
        [{}, []],
        // also in this one by itself: kept
        [{ [UNIT]: [OTHER_ROLE] }, [OTHER_ROLE]],
    ];
    for (const [inUnit, kept] of roles) {
        const alex = person('11', 'Alex Example', {
            direct: [OTHER_ROLE],
            inUnit: { [UNIT]: [ROLE, ...(inUnit[UNIT] ?? [])] },
        });
        const at = await detail('role', account([alex, person('1', 'Me')]));
        await at.remove(at.entry('Alex Example (Unit North)'));
        assert.equal(await at.save(), '1 of 1 saved and read back.');
        assert.deepEqual(alex.inUnit[UNIT], kept);
        assert.deepEqual(alex.direct, [OTHER_ROLE]);
    }
});

/**
 * Opens the page of a role on which Alex has it in one business unit, and another one in all.
 *
 * @param {object} [given] see account(), and others: more users of the account
 * @returns {Promise.<object>} the page, with the account as "of" and the user as "alex"
 */
async function both(given = {}) {
    const { others = [], ...more } = given;
    const alex = person('11', 'Alex Example', {
        direct: [OTHER_ROLE],
        inUnit: { [UNIT]: [ROLE] },
        units: [UNIT, OTHER_UNIT],
    });
    const of = account([alex, ...others, person('1', 'Me')], more);
    const at = await detail('role', of);
    return Object.assign(at, { of, alex });
}

test('a change is refused in the preview when names cannot tell which roles a business unit has', async () => {
    const at = await both({ others: [person('12', 'Alex Example')] });
    const dialog = await at.remove(at.entry('Alex Example (Unit North)'));
    assert.match(dialog.textContent, /Will not be changed \(1\).*a name that looks the same/);
    assert.equal(dialog.querySelector(`${PREFIX}save`), null);

    // a user whose whole name reads like the entry of another one does no harm
    const other = await both({ others: [person('13', 'Alex Example (Unit North)')] });
    await other.remove(other.entry('Alex Example (Unit North)'));
    assert.equal(await other.save(), '1 of 1 saved and read back.');
});

test('a namesake does not matter without a role held in all business units', async () => {
    const at = await both({ others: [person('12', 'Alex Example')] });
    at.alex.direct = [];
    await at.remove(at.entry('Alex Example (Unit North)'));
    assert.equal(await at.save(), '1 of 1 saved and read back.');
});

test('names are certain only with all users, one business unit and one reading', () => {
    const user = { id: '5', name: 'Alex (Agency)' };
    const contexts = [
        { id: '0', name: 'All' },
        { id: UNIT, name: 'North' },
    ];
    const refused = (users, isComplete = true, where = contexts) =>
        rule.refusedNames({ user, where: UNIT }, where, users, isComplete);
    assert.equal(refused([user]), undefined);
    assert.equal(refused([user], false), rule.REASONS.usersUnread);
    assert.equal(refused([user, { id: '6', name: 'Alex (Agency)' }]), rule.REASONS.namesake);
    assert.equal(refused([user, { id: '6', name: 'Alex' }]), rule.REASONS.namesake);
    const twice = [...contexts, { id: OTHER_UNIT, name: 'North' }];
    assert.equal(refused([user], true, twice), rule.REASONS.namesake);
});

test('the run stops when a save fixed a role of all business units in this one', async () => {
    const at = await both({
        others: [person('12', 'Sam Sample', { inUnit: { [UNIT]: [ROLE] } })],
        onSave: (user) => void user.inUnit[UNIT].push(OTHER_ROLE),
    });
    await at.remove(at.entry('Alex Example (Unit North)'), at.entry('Sam Sample'));
    await at.save();
    assert.equal(at.of.saves.length, 1);
    assert.match(
        at.dialog().textContent,
        /Stopped: .*Something else .*\(now also assigned in this business unit by itself\)/,
    );
});

test('a user who has another name by now is passed over', async () => {
    const at = await both();
    await at.remove(at.entry('Alex Example (Unit North)'));
    at.alex.name = 'Alex Other';
    await at.save();
    assert.deepEqual(at.of.saves, []);
    assert.match(at.dialog().textContent, /Skipped: .*another name by now/);
});

/**
 * Opens the page of a role with two users and the dialog that removes both.
 *
 * @param {object} more see account()
 * @returns {Promise.<object>} the page, with the account as "of"
 */
async function removeTwo(more) {
    const of = account(
        [
            person('11', 'Alex Example', { direct: [ROLE] }),
            person('12', 'Sam Sample', { direct: [ROLE] }),
            person('1', 'Me'),
        ],
        more,
    );
    const at = await detail('role', of);
    await at.remove(at.entry('Alex'), at.entry('Sam'));
    return Object.assign(at, { of });
}

test('a dialog closed during a run stops it, saves nobody else, and comes back with the results', async () => {
    const at = await removeTwo({
        onSave: () => {
            at.dialog().close();
            assert.deepEqual(at.went, []);
            // no second run while this one goes on
            at.bar('Remove selected').click();
        },
    });
    await at.save();
    assert.equal(at.document.querySelectorAll(`${PREFIX}dialog`).length, 1);
    assert.deepEqual(at.of.saves, ['11 0 0']);
    assert.equal(at.dialog().open, true);
    assert.match(at.dialog().textContent, /1 of 2 saved and read back, 1 not\./);
    assert.match(at.dialog().textContent, /Skipped: .*stopped before this user/);
    // the browser may tell of the closing only now
    at.dialog().dispatchEvent(new at.window.Event('close'));
    assert.deepEqual(at.went, []);
    at.dialog().querySelector(`${PREFIX}cancel`).click();
    assert.deepEqual(at.went, ['reload']);
});

test('a dialog closed while a user is read before the save keeps that save from being sent', async () => {
    const at = await removeTwo();
    const { roles } = at.of.pages;
    at.of.pages.roles = (query) => {
        at.dialog().close();
        return roles(query);
    };
    await at.save();
    assert.deepEqual(at.of.saves, []);
    assert.equal(at.dialog().open, true);
    // nothing was saved, so the page stays, and its buttons work again
    at.dialog().querySelector(`${PREFIX}cancel`).click();
    assert.deepEqual(at.went, []);
    at.of.pages.roles = roles;
    at.bar('Remove selected').click();
    await at.read();
});

test('a dialog closed while the frame of a save loads keeps that save from being sent', async () => {
    const of = account([
        person('11', 'Alex Example', { units: [UNIT, OTHER_UNIT], standard: OTHER_UNIT }),
        person('1', 'Me', { units: [OTHER_UNIT] }),
    ]);
    const at = await detail('unit', of);
    await at.remove(at.entry('Alex'));
    const { openFrame } = of;
    let frames = 0;
    at.window.sfmcUxToolsManageUsers.openFrame = (address) => {
        // the first frame reads the user, the second one saves
        if (++frames === 2) {
            at.dialog().close();
        }
        return openFrame(address);
    };
    await at.save();
    assert.equal(frames, 2);
    assert.deepEqual(of.saves, []);
    assert.match(at.dialog().textContent, /Skipped: .*stopped before this user/);
});

test('a user who changed since the confirmation is passed over', async () => {
    const alex = person('11', 'Alex Example', { direct: [ROLE] });
    const of = account([alex, person('1', 'Me')]);
    const at = await detail('role', of);
    await at.remove(at.entry('Alex'));
    alex.direct = [ROLE, OTHER_ROLE];
    await at.save();
    assert.deepEqual(of.saves, []);
    assert.match(at.dialog().textContent, /Skipped: .*It changed since you confirmed/);
});

test('the run stops when anything else of a user changed', async () => {
    const of = account(
        [
            person('11', 'Alex Example', { direct: [ROLE] }),
            person('12', 'Sam Sample', { direct: [ROLE] }),
            person('1', 'Me'),
        ],
        {
            onSave: (user) => {
                user.inUnit[UNIT] = [OTHER_ROLE];
            },
        },
    );
    const at = await detail('role', of);
    await at.remove(at.entry('Alex'), at.entry('Sam'));
    assert.match(await at.save(), /^0 of 2 saved/);
    assert.equal(of.saves.length, 1);
    assert.match(at.dialog().textContent, /Stopped: .*Something else of this user changed/);
    assert.match(at.dialog().textContent, /The run was stopped before this user/);
});

test('the run stops when a save cannot be read back', async () => {
    const of = account([
        person('11', 'Alex Example', { direct: [ROLE] }),
        person('12', 'Sam Sample', { direct: [ROLE] }),
        person('1', 'Me'),
    ]);
    const at = await detail('role', of);
    await at.remove(at.entry('Alex'), at.entry('Sam'));
    const { roles } = of.pages;
    of.pages.roles = (query) => (of.saves.length ? '<p>Login</p>' : roles(query));
    await at.save();
    assert.equal(of.saves.length, 1);
    assert.match(at.dialog().textContent, /could not be read back/);
});

test('the last administrator stays, and disabled users do not count as one', async () => {
    const of = account(
        [
            person('11', 'Alex Example', { direct: [ROLE] }),
            person('12', 'Sam Sample', { direct: [ROLE] }),
            person('13', 'Old Account', { direct: [ROLE], status: 'Disabled' }),
            person('14', 'Kim Unit', { inUnit: { [UNIT]: [ROLE] } }),
            person('1', 'Me'),
        ],
        { roleName: 'Administrator' },
    );
    const at = await detail('role', of);
    const dialog = await at.remove(at.entry('Alex'), at.entry('Sam'));
    assert.match(dialog.textContent, /Will be changed \(1\)Remove Alex/);
    assert.match(
        dialog.textContent,
        /Will not be changed \(1\)Remove Sam .*No other enabled person/,
    );
    await at.save();
    assert.deepEqual(of.saves, ['11 0 0']);
});

test('the last administrator also stays when the other one went after the confirmation', async () => {
    const people = [
        person('11', 'Alex Example', { direct: [ROLE] }),
        person('12', 'Sam Sample', { direct: [ROLE] }),
        person('1', 'Me'),
    ];
    const of = account(people, { roleName: 'Administrator' });
    const at = await detail('role', of);
    await at.remove(at.entry('Alex'));
    people[1].direct = [];
    await at.save();
    assert.deepEqual(of.saves, []);
    assert.match(at.dialog().textContent, /Skipped: .*No other enabled person/);
});

test('several users are added at once, each in the context chosen', async () => {
    const people = [person('11', 'Alex Example'), person('12', 'Sam Sample'), person('1', 'Me')];
    const at = await detail('role', account(people));
    at.bar('Add users').click();
    const search = at.document.querySelector(`${PREFIX}search`);
    const save = at.document.querySelector(`${PREFIX}panel > ${PREFIX}save`);
    for (const [name, where] of [
        ['alex', '0'],
        ['user12', UNIT],
    ]) {
        search.value = name;
        search.dispatchEvent(new at.window.Event('input'));
        assert.equal(at.texts('option').length, 1);
        at.document.querySelector(`${PREFIX}option`).click();
        const select = await until(() =>
            [...at.document.querySelectorAll(`${PREFIX}where`)].find(
                (item) => item.options.length > 1 && !item.value,
            ),
        );
        assert.equal(save.disabled, true);
        select.value = where;
        select.dispatchEvent(new at.window.Event('change'));
    }
    save.click();
    const dialog = await at.read();
    assert.match(dialog.textContent, /Will be changed \(2\)/);
    assert.equal(await at.save(), '2 of 2 saved and read back.');
    assert.deepEqual(people[0].direct, [ROLE]);
    assert.deepEqual(people[1].inUnit, { [UNIT]: [ROLE] });
});

// whether the choice of a picked user is marked as the one to change
const isMarked = ({ select }) =>
    select.classList.contains('sfmc-ux-tools-manage-users-wrong') &&
    select.getAttribute('aria-invalid') === 'true';

test('a picked user says next to "Do not add" why Save is off, and the choice to change is marked', async () => {
    const people = [person('11', 'Alex Example'), person('1', 'Me')];
    const at = await detail('role', account(people));
    at.bar('Add users').click();
    const search = at.document.querySelector(`${PREFIX}search`);
    const save = at.document.querySelector(`${PREFIX}panel > ${PREFIX}save`);
    const rows = () =>
        [...at.document.querySelectorAll(`${PREFIX}list > li`)].map((row) => ({
            select: row.querySelector('select'),
            note: row.querySelector(`${PREFIX}wrong-note`).textContent,
        }));
    const choose = (select, where) => {
        select.value = where;
        select.dispatchEvent(new at.window.Event('change'));
    };
    // the same user twice: a role can be given in several places
    const pick = () => {
        search.value = 'alex';
        search.dispatchEvent(new at.window.Event('input'));
        at.document.querySelector(`${PREFIX}option`).click();
    };
    pick();
    pick();
    await until(() => rows().every(({ select }) => select.options.length > 1));
    assert.deepEqual(
        rows().map(({ note }) => note),
        ['Choose where first.', 'Choose where first.'],
    );
    assert.ok(rows().every((row) => isMarked(row)));
    assert.equal(save.disabled, true);

    choose(rows()[0].select, '0');
    assert.deepEqual(
        rows().map((row) => [row.note, isMarked(row)]),
        [
            ['', false],
            ['Choose where first.', true],
        ],
    );
    choose(rows()[1].select, '0');
    assert.ok(
        rows().every((row) => row.note.startsWith('Chosen twice for this user') && isMarked(row)),
    );
    assert.equal(save.disabled, true);

    choose(rows()[1].select, UNIT);
    assert.ok(rows().every((row) => row.note === '' && !isMarked(row)));
    assert.equal(save.disabled, false);
});

test('users of a business unit are removed', async () => {
    const of = account([
        person('11', 'Alex Example', { units: [UNIT, OTHER_UNIT], standard: OTHER_UNIT }),
        person('13', 'Kim Grey', {
            units: [UNIT, OTHER_UNIT],
            standard: THIRD_UNIT,
            grey: [OTHER_UNIT],
        }),
        person('1', 'Me', { units: [OTHER_UNIT] }),
    ]);
    const at = await detail('unit', of);
    const dialog = await at.remove(at.entry('Alex'), at.entry('Kim'));
    assert.match(dialog.textContent, /Will be changed \(1\).*from Unit North \(MID 100000002\)/);
    assert.match(dialog.textContent, /Will not be changed \(1\).*that you have no access to/);
    assert.equal(dialog.querySelector('select'), null);
    assert.equal(await at.save(), '1 of 1 saved and read back.');
    assert.deepEqual(of.saves, [`11 remove ${UNIT}`]);
});

test('users who lose their default business unit get one new default together', async () => {
    const people = [
        person('11', 'Alex Example', { units: [UNIT, OTHER_UNIT], standard: OTHER_UNIT }),
        person('12', 'Sam Sample'),
        person('13', 'Kim Example', { units: [UNIT, THIRD_UNIT] }),
        person('1', 'Me', { units: [OTHER_UNIT] }),
    ];
    const of = account(people);
    const at = await detail('unit', of);
    const dialog = await at.remove(...['Alex', 'Sam', 'Kim'].map((name) => at.entry(name)));
    const [need, others] = [...dialog.querySelectorAll('h3')].map((head) => head.textContent);
    assert.equal(need, 'Need a new default business unit (2)');
    assert.equal(others, 'Will be changed (1)');
    const save = dialog.querySelector(`${PREFIX}save`);
    assert.equal(save.disabled, true);
    const select = dialog.querySelector('select');
    assert.deepEqual(
        [...select.options].map((option) => option.value),
        ['', OTHER_UNIT, THIRD_UNIT],
    );
    select.value = THIRD_UNIT;
    select.dispatchEvent(new at.window.Event('change'));
    assert.equal(save.disabled, false);
    const said = [...dialog.querySelectorAll('li')].map((item) => item.textContent);
    assert.match(said[0], /Sam .*New default business unit: Unit West .*, which the user is added/);
    assert.match(said[1], /Kim .*New default business unit: Unit West \(MID 100000004\)$/);
    assert.equal(await at.save(), '3 of 3 saved and read back.');
    assert.deepEqual(
        people.slice(1, 3).map(({ units, standard }) => ({ units, standard })),
        [
            { units: [THIRD_UNIT], standard: THIRD_UNIT },
            { units: [THIRD_UNIT], standard: THIRD_UNIT },
        ],
    );
});

test('a run stops when the user left the business unit but has another default one', async () => {
    const of = account([person('12', 'Sam Sample'), person('1', 'Me', { units: [OTHER_UNIT] })], {
        onSave: (user) => {
            user.standard = OTHER_UNIT;
        },
    });
    const at = await detail('unit', of);
    const dialog = await at.remove(at.entry('Sam'));
    const select = dialog.querySelector('select');
    select.value = THIRD_UNIT;
    select.dispatchEvent(new at.window.Event('change'));
    await at.save();
    assert.match(at.dialog().textContent, /Stopped: .*default business unit, now Unit South/);
});

test('everybody can be ticked at once, and only the dialog waits for who they are', async () => {
    const of = account([
        person('11', 'Alex Example', { units: [UNIT, OTHER_UNIT], standard: OTHER_UNIT }),
        person('12', 'Old Account', { status: 'Disabled' }),
        person('1', 'Me', { units: [OTHER_UNIT] }),
    ]);
    const { openFrame } = of;
    const gate = Promise.withResolvers();
    of.openFrame = (address) => {
        const frame = openFrame(address);
        return { ...frame, next: async () => (await gate.promise, frame.next()) };
    };
    const at = await open(`BusinessUnits/BusinessUnitUsers.aspx?id=${UNIT}`, of);
    assert.equal(at.entry('Alex').querySelector('input').disabled, false);
    assert.equal(at.entry('Alex').textContent, 'Alex Example');
    at.entry('Alex').querySelector('input').click();
    at.bar('Remove selected').click();
    await tick();
    assert.match(at.dialog().textContent, /Reading the list of users/);
    assert.equal(at.dialog().querySelector(`${PREFIX}save`), null);
    gate.resolve();
    const dialog = await at.read();
    assert.match(dialog.textContent, /Remove Alex Example \(user11\)/);
    // the tick stays, and a disabled user is grey
    assert.equal(at.entry('Alex').querySelector('input').checked, true);
    await until(() => at.entry('Old').className.includes('manage-users-off'));
    assert.ok(!at.entry('Alex').className.includes('manage-users-off'));
});

test('the business units of a user are read from the source of the page', () => {
    const user = { standard: UNIT, units: [UNIT, THIRD_UNIT], grey: [THIRD_UNIT] };
    const html = unitsPage(user).replaceAll('Unit South', String.raw`Z&#252;rich [\'A\'], 1`);
    const state = rule.unitsIn(new JSDOM(html).window.document);
    assert.deepEqual(plainOf(state), {
        standard: UNIT,
        checked: [UNIT, THIRD_UNIT],
        grey: [THIRD_UNIT],
        units: [UNITS[0], { id: OTHER_UNIT, name: "Zürich ['A'], 1" }, UNITS[2]],
    });
    const other = new JSDOM(classic('')).window.document;
    assert.equal(rule.unitsIn(other), undefined);
});

test('users are added to a business unit', async () => {
    const people = [
        person('11', 'Alex Example', { units: [OTHER_UNIT], standard: OTHER_UNIT }),
        person('1', 'Me'),
    ];
    const at = await detail('unit', account(people));
    at.bar('Add users').click();
    // the user who is assigned already is not offered
    assert.deepEqual(at.texts('option'), ['Alex Example (user11)']);
    at.document.querySelector(`${PREFIX}option`).click();
    at.document.querySelector(`${PREFIX}panel > ${PREFIX}save`).click();
    await at.read();
    assert.equal(await at.save(), '1 of 1 saved and read back.');
    assert.deepEqual(people[0].units, [OTHER_UNIT, UNIT]);
});

test('a business unit without a checkbox stands in the way only when it is ticked', async () => {
    const of = account([
        person('11', 'Alex Example', {
            units: [UNIT, OTHER_UNIT],
            standard: OTHER_UNIT,
            grey: [THIRD_UNIT],
        }),
        person('12', 'Sam Sample', { units: [THIRD_UNIT], standard: THIRD_UNIT }),
        person('1', 'Me', { units: [OTHER_UNIT] }),
    ]);
    const at = await detail('unit', of);
    await at.remove(at.entry('Alex'));
    assert.equal(await at.save(), '1 of 1 saved and read back.');
    assert.deepEqual(of.saves, [`11 remove ${UNIT}`]);
});

test('the run stops when another business unit of the user changed', async () => {
    const of = account(
        [
            person('11', 'Alex Example', { units: [UNIT, OTHER_UNIT], standard: OTHER_UNIT }),
            person('1', 'Me', { units: [OTHER_UNIT] }),
        ],
        { onSave: (user) => void user.units.push(THIRD_UNIT) },
    );
    const at = await detail('unit', of);
    await at.remove(at.entry('Alex'));
    await at.save();
    assert.match(at.dialog().textContent, /Something else .*Unit West \(MID 100000004\)/);
});

test('in German, the rules give their reasons in German', async () => {
    const { window } = new JSDOM('', { runScripts: 'outside-only', url: HOST });
    speakGerman(window, 'de-DE');
    window.eval(textScript);
    window.eval(ruleScript);
    await window.sfmcUxToolsText.ready;
    const spoken = window.sfmcUxToolsManageUsersRule;
    const yes = { isConfirmed: true };
    assert.equal(spoken.REASONS.already, 'Bereits zugewiesen.');
    assert.equal(
        spoken.refusedUnit(
            { action: 'remove', unit: THIRD_UNIT },
            { standard: UNIT, checked: [UNIT], grey: [], units: UNITS },
        ),
        'Nicht mehr zugewiesen.',
    );
    assert.equal(
        spoken.settle(1, [yes, yes]).reason,
        'Dieser Eintrag passt zu 2 Benutzern, daher ist nicht sicher, wer gemeint ist.',
    );
    assert.equal(
        spoken.settle(2, [yes, yes, yes]).reason,
        'Diese 2 Einträge passen zu 3 Benutzern, daher ist nicht sicher, wer gemeint ist.',
    );
    assert.equal(
        spoken.settle(1, []).reason,
        'In der Benutzerliste wurde kein Benutzer mit diesem Namen gefunden.',
    );
});

test('in German, the button of the lists gets its German name', async () => {
    const at = await open(
        'Roles/RoleListing.aspx',
        account([]),
        '<div id="toolbar1"><table><tr><td class="ToolbarItem"><table><tr><td><img src="/images/view_assignments.png"></td><td><nobr>Zuweisungen anzeigen</nobr></td></tr></table></td></tr></table></div>',
        'de-DE',
    );
    assert.equal(at.document.querySelector('nobr').textContent, 'Benutzer verwalten');
    assert.match(
        at.document.querySelector('.ToolbarItem').title,
        /^SFMC UX Tools: von „Zuweisungen anzeigen“ umbenannt, weil Sie/,
    );
    const units = await open(
        'BusinessUnits/BusinessUnitsListing.aspx',
        account([]),
        '<div id="toolbar1"><table><tr><td class="ToolbarItem"><table><tr><td><img src="/images/view_assignments.png"></td><td><nobr>Benutzer anzeigen</nobr></td></tr></table></td></tr></table></div>',
        'de-DE',
    );
    assert.equal(units.document.querySelector('nobr').textContent, 'Benutzer verwalten');
});

test('in German, the bar and the dialog of a role are drawn in German', async () => {
    const of = account([
        person('11', 'Alex Example', { direct: [ROLE] }),
        person('1', 'Me Myself', { direct: [ROLE] }),
    ]);
    const at = await detail('role', of, 'de-DE');
    const [remove, add] = at.document.querySelectorAll(`${PREFIX}bar > button`);
    assert.equal(remove.textContent, 'Ausgewählte entfernen (0)');
    assert.equal(add.textContent, 'Benutzer hinzufügen');
    assert.equal(at.document.querySelector(`${PREFIX}all`).textContent, ' Alle auswählen');
    assert.equal(
        at.document.querySelector(`${PREFIX}search`).placeholder,
        'Nach Name, Benutzername oder E-Mail suchen',
    );
    assert.match(
        at.document.querySelector(`${PREFIX}bar img`).title,
        /^SFMC UX Tools: hat diese Leiste/,
    );
    at.entry('Alex').querySelector('input').click();
    at.entry('Me').querySelector('input').click();
    assert.equal(remove.textContent, 'Ausgewählte entfernen (2)');
    remove.click();
    const dialog = await at.read();
    assert.equal(dialog.querySelector('h2').textContent, 'Rollenzuweisungen ändern');
    assert.deepEqual(
        [...dialog.querySelectorAll('h3')].map((heading) => heading.textContent),
        ['Wird geändert (1)', 'Wird nicht geändert (1)'],
    );
    // the user stands where the German sentence has it
    assert.match(
        dialog.textContent,
        /Alex Example \(user11\) aus der Rolle Content Creator, direkt \(alle Business Units des Benutzers\) entfernen/,
    );
    assert.match(dialog.textContent, /Me Myself .*Das ist Ihr eigener Benutzer\./);
    assert.equal(dialog.querySelector(`${PREFIX}save`).textContent, '1 Änderung speichern');
    assert.equal(await at.saveIn('Schließen'), '1 von 1 gespeichert und nachgelesen.');
    assert.match(at.dialog().textContent, /Erledigt: Alex Example/);
});

const entries = (file) => manifest.content_scripts.filter((item) => item.js.includes(file));

test('each script runs in one world, with its rules before it', () => {
    const [main, ...more] = entries('manage-users.js');
    assert.deepEqual(more, []);
    assert.deepEqual(main.js, ['text.js', 'manage-users-rule.js', 'manage-users.js']);
    assert.equal(main.world, undefined);
    assert.equal(main.all_frames, true);
    const [page, ...others] = entries('manage-users-page.js');
    assert.deepEqual(others, []);
    assert.equal(page.world, 'MAIN');
    assert.equal(entries('manage-users-shell.js').length, 1);
});
