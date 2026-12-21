/*
 * SFMC UX Tools — demo pages of Setup > Roles > Manage Users and Setup > Business Units >
 * Manage Users, with made-up users, roles and business units only.
 *
 * - On Marketing Cloud's page (mc.demo.exacttarget.com, manage-users.html) it answers the three
 *   requests of manage-users-shell.js to Marketing Cloud's API, and opens Setup in the frame.
 * - On the members host (members.demo.exacttarget.com, manage-users-setup.html under the real
 *   paths of Setup's classic pages) it draws the page the address names: the lists of roles and of
 *   business units, the page of a role or of a business unit, and, in the hidden frames of the
 *   extension, the list of users (window.grid1) and the business units of a user (the two trees).
 *   It answers the pages that manage-users.js reads with fetch, and the save of the roles of a
 *   user. What is saved is kept in the tab (sessionStorage), so that it is read back.
 */
(() => {
    'use strict';

    const ADMINISTRATION = '/Content/Administration/';
    const MEMBERS = 'https://members.demo.exacttarget.com';
    const KEPT = 'sfmc-ux-tools-demo-manage-users';
    // the context of a role that counts in all business units of a user
    const DIRECT = '0';
    // how long Marketing Cloud takes for a page, in milliseconds
    const DELAY = 150;
    const UNITS = [
        { id: '100000001', name: 'Demo Parent' },
        { id: '100000002', name: 'Demo Marketing' },
        { id: '100000003', name: 'Demo Sales' },
        { id: '100000004', name: 'Demo Service' },
    ];
    const EDITOR = 'a3c1e0d2-5b7f-4e21-9c3d-0f1e2d3c4b5a';
    const ANALYST = 'b4d2f1e3-6c80-4f32-8d4e-1a2b3c4d5e6f';
    const ADMIN = 'c5e3a2f4-7d91-4a43-9e5f-2b3c4d5e6f70';
    const ROLES = [
        { id: EDITOR, name: 'Demo Content Editor', description: 'Creates and edits content' },
        { id: ANALYST, name: 'Demo Analyst', description: 'Reads reports and tracking' },
        { id: ADMIN, name: 'Demo Administrator', description: 'Manages the account' },
    ];
    // the signed-in user
    const ME = '701';
    // the users; their business units and roles change when the demo saves
    const START = {
        701: {
            name: 'Alex Example',
            status: 'Enabled',
            units: ['100000001', '100000002', '100000003', '100000004'],
            standard: '100000001',
            roles: { 0: [ADMIN] },
        },
        702: {
            name: 'Sam Sample',
            status: 'Enabled',
            units: ['100000001', '100000002'],
            standard: '100000001',
            roles: { 0: [EDITOR] },
        },
        703: {
            name: 'Kim Placeholder',
            status: 'Enabled',
            units: ['100000002'],
            standard: '100000002',
            roles: { 0: [EDITOR] },
        },
        704: {
            name: 'Robin Demo',
            status: 'Disabled',
            units: ['100000002', '100000004'],
            standard: '100000004',
            roles: { 0: [EDITOR] },
        },
        705: {
            name: 'Jamie Test',
            status: 'Enabled',
            units: ['100000002', '100000003'],
            standard: '100000003',
            roles: { 100000003: [EDITOR] },
        },
        706: {
            name: 'Casey Sample',
            status: 'Enabled',
            units: ['100000001', '100000003'],
            standard: '100000003',
            roles: { 0: [ANALYST] },
        },
        707: {
            name: 'Taylor Mock',
            status: 'Enabled',
            units: ['100000002', '100000003'],
            standard: '100000003',
            roles: {},
        },
        708: {
            name: 'Demo Sync App User',
            status: 'Enabled',
            units: ['100000001', '100000002'],
            standard: '100000001',
            roles: { 0: [EDITOR] },
        },
    };

    /**
     * Waits a moment.
     *
     * @returns {Promise.<void>} settles after DELAY
     */
    const later = () =>
        new Promise((resolve) => {
            setTimeout(resolve, DELAY);
        });

    /**
     * Writes a text for HTML.
     *
     * @param {string} text the text
     * @returns {string} it, with its special characters escaped
     */
    const html = (text) =>
        text
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
            .replaceAll("'", '&#39;');

    /**
     * Creates an element.
     *
     * @param {string} tag name of the element
     * @param {string} [text] its text
     * @param {string} [className] its class
     * @returns {HTMLElement} the element
     */
    function make(tag, text, className) {
        const element = document.createElement(tag);
        if (text !== undefined) {
            element.textContent = text;
        }
        if (className) {
            element.className = className;
        }
        return element;
    }

    /**
     * Answers a request with a page.
     *
     * @param {string} text the page
     * @returns {Response} the answer
     */
    const answer = (text) =>
        new Response(text, { status: 200, headers: { 'Content-Type': 'text/html' } });

    /**
     * Adds a hidden field to the page.
     *
     * @param {string} name its name
     * @param {string} [value] its value
     * @returns {HTMLInputElement} the field
     */
    function field(name, value = '') {
        const input = make('input');
        input.type = 'hidden';
        input.name = name;
        input.value = value;
        document.body.append(input);
        return input;
    }

    /**
     * Holds the nodes of a tree, as its control gives them.
     *
     * @param {object[]} list the nodes
     * @returns {{get_length: function(): number, getNode: function(number): object}} the collection
     */
    const nodes = (list) => ({
        get_length: () => list.length,
        getNode: (index) => list[index],
    });

    if (location.origin !== MEMBERS) {
        shell();
        return;
    }

    /**
     * Reads the users as they are now in this tab.
     *
     * @returns {object} the users by id
     */
    function readState() {
        const kept = sessionStorage.getItem(KEPT);
        return kept ? JSON.parse(kept) : structuredClone(START);
    }

    /**
     * Keeps the users as they are now in this tab.
     *
     * @param {object} users the users by id
     */
    function keep(users) {
        sessionStorage.setItem(KEPT, JSON.stringify(users));
    }

    const users = readState();
    keep(users);
    const usernameOf = (user) => user.name.toLowerCase().replaceAll(' ', '.');
    const unitName = (id) => UNITS.find((unit) => unit.id === id)?.name ?? id;
    const sorted = () =>
        Object.entries(users).toSorted(([, one], [, other]) => one.name.localeCompare(other.name));
    const path = location.pathname.slice(ADMINISTRATION.length).toLowerCase();
    const asked = new URLSearchParams(location.search);

    /**
     * Draws a Setup list with a toolbar button that opens the page of the selected row.
     *
     * @param {string} heading the title of the list
     * @param {string} label the text of the button
     * @param {string[]} columns the headings of the columns
     * @param {{id: string, cells: string[]}[]} rows the rows
     * @param {string} target the address of the page, to which the id of the row is added
     * @param {string} selected the id of the row selected at first
     */
    function drawList(heading, label, columns, rows, target, selected) {
        const box = make('div', undefined, 'demo-setup');
        const toolbar = make('div', undefined, 'demo-toolbar');
        toolbar.id = 'toolbar1';
        const item = make('span', undefined, 'ToolbarItem');
        const open = make('button', label);
        open.type = 'button';
        // the extension knows the button by the name of its picture, here an empty one
        const picture = make('img');
        picture.alt = '';
        picture.src =
            'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" id="view_assignments." width="0" height="0"/>';
        open.prepend(picture);
        item.append(open);
        toolbar.append(item);
        const table = make('table');
        table.id = 'grid1';
        const head = make('tr');
        head.append(...columns.map((column) => make('th', column)));
        const body = make('tbody');
        let chosen = selected;
        for (const { id, cells } of rows) {
            const row = make('tr');
            row.dataset.id = id;
            row.classList.toggle('demo-selected', id === chosen);
            row.append(...cells.map((cell) => make('td', cell)));
            row.addEventListener('click', () => {
                chosen = id;
                for (const other of body.rows) {
                    other.classList.toggle('demo-selected', other === row);
                }
            });
            body.append(row);
        }
        open.addEventListener('click', () => {
            location.assign(`${target}?id=${chosen}`);
        });
        table.append(make('thead'), body);
        table.tHead.append(head);
        box.append(make('h1', heading), toolbar, table);
        document.body.append(box);
    }

    /**
     * Draws a page of names, as the classic pages of a role and of a business unit show them.
     *
     * @param {string} heading the title of the page
     * @param {{heading: string, names: string[]}[]} lists each list with its heading
     */
    function drawNames(heading, lists) {
        const box = make('div', undefined, 'demo-setup demo-names');
        box.append(make('h1', heading));
        for (const list of lists) {
            const items = make('ul');
            items.append(...list.names.map((name) => make('li', name)));
            box.append(make('h2', list.heading), items);
        }
        document.body.append(box);
    }

    /**
     * Writes the page of a user with the roles in one context, as "Edit Roles" has it.
     *
     * @param {object} user the user
     * @param {string} where the context
     * @returns {string} the page
     */
    function rolesPage(user, where) {
        const held = user.roles[where] ?? [];
        const boxes = ROLES.map(
            ({ id, name }) =>
                `<label><input type="checkbox" name="role_${id}"${held.includes(id) ? ' checked' : ''} /> ${html(name)}</label>`,
        );
        return `<!doctype html><html><body><form method="post"><input type="hidden" name="__VIEWSTATE" value="demo" />${boxes.join('')}</form></body></html>`;
    }

    /**
     * Writes the page of a user with the contexts of its roles, as "Manage Roles" has it.
     *
     * @param {object} user the user
     * @returns {string} the page
     */
    function contextsPage(user) {
        const options = [
            `<option value="${DIRECT}">All Business Units</option>`,
            ...user.units.map((id) => `<option value="${id}">${html(unitName(id))}</option>`),
        ];
        return `<!doctype html><html><body><select id="ctl00_BusinessUnitList" name="ctl00$BusinessUnitList">${options.join('')}</select></body></html>`;
    }

    /**
     * Writes the page of a user with its business units, with the trees as the page's own script
     * writes them.
     *
     * @param {object} user the user
     * @returns {string} the page
     */
    function unitsPage(user) {
        const nodes = UNITS.map(
            ({ id, name }) =>
                `['p_${id}',0,[],[['Text','${html(name)}'],['ShowCheckBox',1],['Checked',${user.units.includes(id) ? 1 : 0}]]]`,
        );
        return `<!doctype html><html><body><input type="hidden" name="defaultTree_SelectedNode" value="p_${user.standard}" /><script>var associatedTreeData = [${nodes.join(',')}];</script></body></html>`;
    }

    // the pages manage-users.js reads, and the save of the roles of a user
    const realFetch = fetch;
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the built script asks Marketing Cloud's pages with the page's fetch
    globalThis.fetch = async (input, init = {}) => {
        const address = new URL(input instanceof Request ? input.url : input, location.href);
        const page = address.pathname.slice(ADMINISTRATION.length).toLowerCase();
        const state = readState();
        const user = state[address.searchParams.get('id')];
        if (!user || !page.startsWith('users/')) {
            return realFetch(input, init);
        }
        await later();
        if (page === 'users/userrolesoverview.aspx') {
            return answer(contextsPage(user));
        }
        if (page === 'users/userbusinessunits.aspx') {
            return answer(unitsPage(user));
        }
        if (page === 'users/userroles.aspx') {
            const where = address.searchParams.get('buid');
            if (init.method === 'POST') {
                const sent = new URLSearchParams(init.body);
                user.roles[where] = ROLES.map(({ id }) => id).filter((id) =>
                    sent.has(`role_${id}`),
                );
                keep(state);
            }
            return answer(rolesPage(user, where));
        }
        return realFetch(input, init);
    };

    switch (path) {
        case 'roles/rolelisting.aspx': {
            drawList(
                'Roles',
                'View Assignments',
                ['Name', 'Description', 'Users'],
                ROLES.map(({ id, name, description }) => ({
                    id,
                    cells: [
                        name,
                        description,
                        String(
                            Object.values(users).filter((user) => user.roles[DIRECT]?.includes(id))
                                .length,
                        ),
                    ],
                })),
                'RoleAssignment.aspx',
                EDITOR,
            );

            break;
        }
        case 'businessunits/businessunitslisting.aspx': {
            drawList(
                'Business Units',
                'View Users',
                ['Name', 'MID', 'Users'],
                UNITS.map(({ id, name }) => ({
                    id,
                    cells: [
                        name,
                        id,
                        String(
                            Object.values(users).filter((user) => user.units.includes(id)).length,
                        ),
                    ],
                })),
                'BusinessUnitUsers.aspx',
                '100000002',
            );

            break;
        }
        case 'roles/roleassignment.aspx': {
            const role = ROLES.find(({ id }) => id === asked.get('id')) ?? ROLES[0];
            const holders = (where) =>
                sorted().filter(([, user]) => user.roles[where]?.includes(role.id));
            drawNames(role.name, [
                {
                    heading: 'Users in Role:',
                    names: holders(DIRECT).map(([, user]) => user.name),
                },
                { heading: 'Business Units in Role:', names: ['Demo Marketing', 'Demo Sales'] },
                {
                    heading: 'Users in Role (in a specific business unit):',
                    names: UNITS.flatMap(({ id, name }) =>
                        holders(id).map(([, user]) => `${user.name} (${name})`),
                    ),
                },
            ]);

            break;
        }
        case 'businessunits/businessunitusers.aspx': {
            const unit = asked.get('id');
            drawNames(unitName(unit), [
                {
                    heading: 'Users in Business Unit:',
                    names: sorted()
                        .filter(([, user]) => user.units.includes(unit))
                        .map(([, user]) => user.name),
                },
            ]);

            break;
        }
        case 'users/userlisting.aspx': {
            const rows = sorted().map(([id, user]) => [
                id,
                user.name,
                usernameOf(user),
                `${usernameOf(user)}@example.com`,
                user.status,
            ]);
            // eslint-disable-next-line unicorn/no-global-object-property-assignment -- where Marketing Cloud's page keeps its grid
            globalThis.grid1 = {
                Table: {
                    Columns: ['ID', 'Name', 'UserID', 'Email', 'ActiveFlag'].map((field) => ({
                        DataField: field,
                    })),
                },
                Data: rows,
                RecordCount: rows.length,
                PageSize: 25,
                CurrentPageIndex: 0,
                Page: () => {},
            };

            break;
        }
        case 'users/userbusinessunits.aspx': {
            userUnits(asked.get('id'));

            break;
        }
        // No default
    }

    /**
     * The page of a user with its business units: the tree of assigned business units with
     * checkboxes, the tree of the default one, and the page's save.
     *
     * @param {string} id id of the user
     */
    function userUnits(id) {
        const user = users[id];
        const selected = field('defaultTree_SelectedNode', `p_${user.standard}`);
        const data = field('associatedTree_Data');
        const checked = new Set(user.units);
        const none = nodes([]);
        const assigned = UNITS.map((unit) => ({
            get_id: () => `p_${unit.id}`,
            get_text: () => unit.name,
            get_nodes: () => none,
            get_showCheckBox: () => 1,
            get_checked: () => checked.has(unit.id),
            set_checked: (value) => {
                if (value) {
                    checked.add(unit.id);
                } else {
                    checked.delete(unit.id);
                }
            },
        }));
        const choices = UNITS.map((unit) => ({
            get_id: () => `p_${unit.id}`,
            get_text: () => unit.name,
            get_nodes: () => none,
            get_selectable: () => 1,
            select: () => {
                selected.value = `p_${unit.id}`;
            },
        }));
        // eslint-disable-next-line unicorn/no-global-object-property-assignment -- where Marketing Cloud's page keeps its trees
        globalThis.associatedTree = {
            get_nodes: () => nodes(assigned),
            SaveData: () => {
                data.value = JSON.stringify([...checked]);
            },
        };
        // eslint-disable-next-line unicorn/no-global-object-property-assignment -- where Marketing Cloud's page keeps its trees
        globalThis.defaultTree = {
            get_nodes: () => nodes(choices),
            get_selectedNode: () => choices.find((choice) => choice.get_id() === selected.value),
            SaveData: () => {},
        };
        // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the page's own save, which posts the page and loads it again
        globalThis.performPostBack = () => {
            const state = readState();
            state[id].units = UNITS.map((unit) => unit.id).filter((unit) => checked.has(unit));
            state[id].standard = selected.value.replace(/^p_/, '');
            keep(state);
            setTimeout(() => location.reload(), DELAY);
        };
    }

    /**
     * Marketing Cloud's page around Setup: answers its API with the signed-in user and the roles,
     * and opens the page of Setup that the address names in the frame.
     */
    function shell() {
        const FUEL = '/cloud/fuelapi/';
        const ANSWERS = {
            'platform/v1/tokenContext': {
                organization: { id: 100_000_002 },
                user: { id: Number(ME) },
            },
            'legacy/v1/beta/organization/user/@me': { id: Number(ME), username: 'alex.example' },
            'platform/v1/setup/quickflow/data': {
                roles: ROLES.map(({ id, name }) => ({ roleID: id.toUpperCase(), roleName: name })),
            },
        };
        const realFetch = fetch;
        // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the built script asks Marketing Cloud's API with the page's fetch
        globalThis.fetch = async (input, init) => {
            const { pathname } = new URL(input, location.href);
            const answer = ANSWERS[pathname.slice(FUEL.length)];
            if (!answer || !pathname.startsWith(FUEL)) {
                return realFetch(input, init);
            }
            await later();
            return Response.json(answer);
        };
        const PAGES = {
            roles: 'Roles/RoleListing.aspx',
            units: 'BusinessUnits/BusinessUnitsListing.aspx',
            role: `Roles/RoleAssignment.aspx?id=${EDITOR}`,
            unit: 'BusinessUnits/BusinessUnitUsers.aspx?id=100000002',
        };
        const start = PAGES[new URLSearchParams(location.search).get('page')] ?? PAGES.roles;
        document.addEventListener('DOMContentLoaded', () => {
            document.querySelector('.demo-setup-frame').src = MEMBERS + ADMINISTRATION + start;
        });
    }
})();
