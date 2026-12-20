import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const pagesScript = read('../src/manage-users-rule.js');
const ruleScript = read('../src/setup-delete-rule.js');
const script = read('../src/setup-delete.js');
const manifest = JSON.parse(read('../src/manifest.json'));

const ADMINISTRATION = 'https://members.s7.exacttarget.com/Content/Administration/';
const ROLES = `${ADMINISTRATION}Roles/RoleListing.aspx`;
const UNITS = `${ADMINISTRATION}BusinessUnits/BusinessUnitsListing.aspx`;
const ROLE = 'a1b2c3d4-0000-4000-8000-000000000001';
const OTHER_ROLE = 'a1b2c3d4-0000-4000-8000-000000000002';
const UNIT = '100000002';
const OTHER_UNIT = '100000003';
const PREFIX = '.sfmc-ux-tools-setup-delete-';
const QUESTION = 'item(s) are selected. Are you sure you want to delete the selected item(s)?';

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

const ROLE_HEADINGS = ['Name', 'External Key', 'Description', 'Users', 'Business Units'];
const UNIT_HEADINGS = ['Name', 'Description', 'Parent Name', 'Number of Users', 'Status'];
// the fields of the grid's data, the same in every language; the second one never shows
const ROLE_FIELDS = ['Checked', 'ID', 'Name', 'ExternalKey', 'Description', 'UserCount', 'BUCount'];
const UNIT_FIELDS = [
    'Checked',
    'BusinessUnitID',
    'Name',
    'Description',
    'BusinessUnitParentName',
    'NumberOfUsers',
    'IntegrationStatus',
];
const HIDDEN = 1;
// the place of a shown cell in the data: the hidden column is skipped
const placeOf = (shown) => (shown < HIDDEN ? shown : shown + 1);

/**
 * Builds a list as Marketing Cloud's grid draws it.
 *
 * @param {string[]} headings the headings after the column of the checkboxes
 * @param {{link: string, cells: string[], isTicked?: boolean}[]} rows the rows: the address of the name's link, and the cells after the checkbox, the name first
 * @param {string} [note] the bar above the list
 * @param {string[]|null} [fields] the fields of the grid's data; null for a page without them
 * @returns {string} the page
 */
function grid(
    headings,
    rows,
    note = '<div id="notification" style="display:none;"></div>',
    fields = headings === UNIT_HEADINGS ? UNIT_FIELDS : ROLE_FIELDS,
) {
    const head = ['', ...headings]
        .map((text) => `<td class="HeadingCell"><span>${text}</span></td>`)
        .join('');
    const body = rows.map(
        ({ link, cells, isTicked }, at) =>
            `<tr id="grid1_row_${at}" class="Row"><td id="grid1_cell_${at}_0" class="DataCell ca-sel-row"><div><input type="checkbox" id="checkbox_grid1_Checked_${at}"${isTicked ? ' checked' : ''}></div></td><td id="grid1_cell_${at}_${placeOf(1)}" class="DataCell"><a href="${link}">${cells[0]}</a></td>${cells
                .slice(1)
                .map(
                    (text, index) =>
                        `<td id="grid1_cell_${at}_${placeOf(index + 2)}" class="DataCell">${text}</td>`,
                )
                .join('')}</tr>`,
    );
    const titles = ['&nbsp;', '', ...headings];
    const written = fields
        ? `<script>grid1_level_0 = [\n['TableName',''],['Columns',[${fields
              .map(
                  (field, at) =>
                      `['${field}','${(titles[at] ?? '').replaceAll("'", String.raw`\'`)}',1,100,true,'left','default',,0,true,]`,
              )
              .join(',')}]],['ColumnDisplayOrder',[0,2,3,4,5,6]]];</script>`
        : '';
    return `<!doctype html><html><body><form id="form1"><div id="header">${note}</div><table id="grid1"><tr class="HeadingRow">${head}</tr>${body.join('')}</table>${written}</form></body></html>`;
}

const roleRow = (id, name, users, units, isTicked) => ({
    link: `RoleDetails.aspx?id=${id}`,
    cells: [name, name, '', users, units],
    isTicked,
});
const unitRow = (id, name, users, isTicked) => ({
    link: `BusinessUnitDetails.aspx?id=${id}`,
    cells: [name, '', 'Parent', users, 'Not Integrated'],
    isTicked,
});
const refusal = (id) =>
    `<div id="notification" class="result-error">Business unit [${id}] cannot be deleted because it has one or more users associated with it.</div>`;

/**
 * Opens a list with the scripts of the extension.
 *
 * @param {string} url its address
 * @param {string} html the page
 * @returns {Promise.<{window: Window, document: Document, ask: (count: number, isQuestion?: boolean) => Promise.<HTMLElement>}>} the page, and a way to show Marketing Cloud's question
 */
async function open(url, html) {
    const { window } = new JSDOM(html, { url, runScripts: 'outside-only' });
    window.chrome = { runtime: { getURL: (path) => `chrome-extension://id/${path}` } };
    window.eval(pagesScript);
    window.eval(ruleScript);
    window.eval(script);
    const { document } = window;
    /**
     * Shows a dialog the way Marketing Cloud's own script does.
     *
     * @param {number} count the number it names
     * @param {boolean} [isQuestion] false for a plain message without Cancel
     * @returns {Promise.<HTMLElement>} the dialog
     */
    async function ask(count, isQuestion = true) {
        const box = document.createElement('div');
        box.innerHTML = `<div id="mc-alert-text">${count} ${QUESTION}</div><div id="mc-alert-btn-wrapper">${isQuestion ? '<button id="mc-alert-cancel-btn">Cancel</button>' : ''}<button id="mc-alert-ok-btn">OK</button></div>`;
        document.body.append(box);
        await tick();
        await tick();
        return box;
    }
    await tick();
    return { window, document, ask };
}

const textOf = (element) => element.textContent.replaceAll(/\s+/g, ' ').trim();

test('setup delete: the manifest loads the rules before the script, on both lists only', () => {
    const entries = manifest.content_scripts.filter((item) => item.js.includes('setup-delete.js'));
    assert.equal(entries.length, 1);
    const [entry] = entries;
    assert.deepEqual(entry.js, ['manage-users-rule.js', 'setup-delete-rule.js', 'setup-delete.js']);
    assert.deepEqual(entry.css, ['setup-delete.css']);
    assert.equal(entry.all_frames, true);
    assert.deepEqual(
        entry.matches.map((match) => match.split('/Content/Administration/', 2)[1]),
        ['Roles/RoleListing.aspx*', 'BusinessUnits/BusinessUnitsListing.aspx*'],
    );
});

test('setup delete: the question about roles names them and who still has them', async () => {
    const { ask } = await open(
        ROLES,
        grid(ROLE_HEADINGS, [
            roleRow(ROLE, 'Role North', '5', '2', true),
            roleRow(OTHER_ROLE, 'Role South', '0', '0', true),
            roleRow('a1b2c3d4-0000-4000-8000-000000000003', 'Role West', '9', '0', false),
        ]),
    );
    const box = await ask(2);
    const items = [...box.querySelectorAll(`${PREFIX}item`)].map((item) => textOf(item));
    assert.deepEqual(items, [
        'Role North 5 users and 2 business units still have it. Manage Assignments',
        'Role South',
    ]);
    const links = [...box.querySelectorAll(`${PREFIX}link`)];
    assert.deepEqual(
        links.map((link) => link.getAttribute('href')),
        [`/Content/Administration/Roles/RoleAssignment.aspx?id=${ROLE}`],
    );
    assert.match(textOf(box.querySelector(`${PREFIX}why`)), /deletes a role without asking again/);
    assert.match(textOf(box.querySelector(`${PREFIX}title`)), /^Roles you ticked:$/);
    // it stands between Marketing Cloud's text and its buttons
    assert.equal(
        box.querySelector('#mc-alert-text').nextElementSibling.className,
        'sfmc-ux-tools-setup-delete-box',
    );
    // the icon says what was added
    const icon = box.querySelector(`${PREFIX}icon`);
    assert.match(icon.title, /^SFMC UX Tools: added this list/);
    assert.equal(icon.getAttribute('src'), 'chrome-extension://id/icons/icon.svg');
});

test('setup delete: one user has it, in the singular', async () => {
    const { ask } = await open(
        ROLES,
        grid(ROLE_HEADINGS, [roleRow(ROLE, 'Role North', '1', '0', true)]),
    );
    const box = await ask(1);
    assert.equal(
        textOf(box.querySelector(`${PREFIX}item`)),
        'Role North 1 user still has it. Manage Assignments',
    );
});

test('setup delete: the list is added once and no note is made up without anyone', async () => {
    const { document, ask } = await open(
        ROLES,
        grid(ROLE_HEADINGS, [roleRow(ROLE, 'Role North', '0', '0', true)]),
    );
    const box = await ask(1);
    document.body.append(document.createElement('span'));
    await tick();
    await tick();
    assert.equal(box.querySelectorAll(`${PREFIX}box`).length, 1);
    assert.equal(box.querySelector(`${PREFIX}why`), null);
    assert.equal(box.querySelector(`${PREFIX}link`), null);
});

test('setup delete: headings in another language give the same counts and links', async () => {
    const { ask } = await open(
        ROLES,
        grid(
            ['Nom', "Clé de l'élément", 'Description', 'Utilisateurs', "Unités d'affaires"],
            [roleRow(ROLE, 'Role North', '5', '2', true)],
        ),
    );
    const box = await ask(1);
    assert.equal(
        textOf(box.querySelector(`${PREFIX}item`)),
        'Role North 5 users and 2 business units still have it. Manage Assignments',
    );
});

test('setup delete: a list that does not say which column is which gives the names alone', async () => {
    const rows = [roleRow(ROLE, 'Role North', '5', '2', true)];
    const pages = [
        // no script with the columns
        grid(ROLE_HEADINGS, rows, undefined, null),
        // columns with other fields
        grid(ROLE_HEADINGS, rows, undefined, ['Checked', 'ID', 'Name', 'A', 'B', 'C', 'D']),
    ];
    for (const page of pages) {
        const box = await (await open(ROLES, page)).ask(1);
        assert.equal(textOf(box.querySelector(`${PREFIX}item`)), 'Role North');
        assert.equal(box.querySelector(`${PREFIX}link`), null);
    }
});

test('setup delete: a business unit refused in another language gets the link too', async () => {
    const { document } = await open(
        UNITS,
        grid(
            ['Name', 'Beschreibung', 'Übergeordnet', 'Anzahl der Benutzer', 'Status'],
            [unitRow(UNIT, 'Unit North', '8')],
            `<div id="notification" class="result-error">Die Business Unit [${UNIT}] kann nicht gelöscht werden.</div>`,
            UNIT_FIELDS,
        ),
    );
    assert.equal(
        textOf(document.querySelector(`${PREFIX}hint`)),
        'Unit North has 8 users. Remove them with Manage Users, then delete it again.',
    );
});

test('setup delete: a count that is no number is left out', async () => {
    const { ask } = await open(
        ROLES,
        grid(ROLE_HEADINGS, [roleRow(ROLE, 'Role North', 'many', '2', true)]),
    );
    const box = await ask(1);
    assert.equal(
        textOf(box.querySelector(`${PREFIX}item`)),
        'Role North 2 business units still have it. Manage Assignments',
    );
});

test('setup delete: another dialog is left alone', async () => {
    const { ask } = await open(
        ROLES,
        grid(ROLE_HEADINGS, [roleRow(ROLE, 'Role North', '5', '2', true)]),
    );
    // a message without Cancel
    assert.equal((await ask(1, false)).querySelector(`${PREFIX}box`), null);
});

test('setup delete: a question that names another number is left alone', async () => {
    const { ask } = await open(
        ROLES,
        grid(ROLE_HEADINGS, [roleRow(ROLE, 'Role North', '5', '2', true)]),
    );
    assert.equal((await ask(12)).querySelector(`${PREFIX}box`), null);
});

test('setup delete: a question without ticked rows is left alone', async () => {
    const { ask } = await open(
        ROLES,
        grid(ROLE_HEADINGS, [roleRow(ROLE, 'Role North', '5', '2', false)]),
    );
    assert.equal((await ask(0)).querySelector(`${PREFIX}box`), null);
});

test('setup delete: the question about business units says which still have users', async () => {
    const { ask } = await open(
        UNITS,
        grid(UNIT_HEADINGS, [
            unitRow(UNIT, 'Unit North', '8', true),
            unitRow(OTHER_UNIT, 'Unit South', '0', true),
        ]),
    );
    const box = await ask(2);
    assert.deepEqual(
        [...box.querySelectorAll(`${PREFIX}item`)].map((item) => textOf(item)),
        ['Unit South', 'Unit North 8 users are still in it. Manage Users'],
    );
    assert.equal(textOf(box.querySelector(`${PREFIX}title`)), 'Will be deleted (1):');
    assert.equal(
        textOf(box.querySelector(`${PREFIX}skipped`)),
        'Will not be deleted, because users are still in it (1):',
    );
    assert.equal(
        box.querySelector(`${PREFIX}link`).getAttribute('href'),
        `/Content/Administration/BusinessUnits/BusinessUnitUsers.aspx?id=${UNIT}`,
    );
    assert.match(
        textOf(box.querySelector(`${PREFIX}why`)),
        /does not delete a business unit while it has users/,
    );
});

// Marketing Cloud's confirming button of a dialog
const confirmOf = (box) => box.querySelector('#mc-alert-ok-btn');

test('setup delete: the confirming button is a red Delete, and is hidden when nothing can be deleted', async () => {
    // one of two business units can go: Delete stays
    const mixed = await open(
        UNITS,
        grid(UNIT_HEADINGS, [
            unitRow(UNIT, 'Unit North', '8', true),
            unitRow(OTHER_UNIT, 'Unit South', '0', true),
        ]),
    );
    const some = confirmOf(await mixed.ask(2));
    assert.equal(some.textContent, 'Delete');
    assert.equal(some.hidden, false);
    assert.ok(some.classList.contains('sfmc-ux-tools-setup-delete-confirm'));
    assert.match(some.title, /^SFMC UX Tools: renamed this button from “OK”/);

    // each ticked business unit has users: only Cancel is left
    const full = await open(UNITS, grid(UNIT_HEADINGS, [unitRow(UNIT, 'Unit North', '8', true)]));
    const box = await full.ask(1);
    assert.equal(confirmOf(box).hidden, true);
    assert.match(textOf(box), /Nothing can be deleted/);
    assert.equal(box.querySelector('.sfmc-ux-tools-setup-delete-title'), null);
    assert.equal(box.querySelector('#mc-alert-cancel-btn').hidden, false);
    // the dialog goes, and the button is used for another message: it is as it was
    box.querySelector('#mc-alert-text').textContent = 'Saved.';
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(confirmOf(box).hidden, false);
    assert.equal(confirmOf(box).textContent, 'OK');
    assert.equal(box.querySelector('.sfmc-ux-tools-setup-delete-box'), null);

    // a role is deleted even while someone has it: Delete, never hidden
    const roles = await open(
        ROLES,
        grid(ROLE_HEADINGS, [roleRow(ROLE, 'Role North', '5', '2', true)]),
    );
    const role = confirmOf(await roles.ask(1));
    assert.equal(role.textContent, 'Delete');
    assert.equal(role.hidden, false);
    // another dialog keeps its OK
    assert.equal(confirmOf(await roles.ask(1, false)).textContent, 'OK');
});

test('setup delete: pressing Delete unticks the business units with users, and Cancel ticks them again', async () => {
    const { ask, document, window } = await open(
        UNITS,
        grid(UNIT_HEADINGS, [
            unitRow(UNIT, 'Unit North', '8', true),
            unitRow(OTHER_UNIT, 'Unit South', '0', true),
        ]),
    );
    const ticks = () =>
        [...document.querySelectorAll('tr[id^="grid1_row_"] input[type="checkbox"]')].map(
            (tick) => tick.checked,
        );
    // the toolbar in German: the button is known by its picture, not by its text
    document.body.insertAdjacentHTML(
        'beforeend',
        '<div id="toolbar1"><table><tr><td class="ToolbarItemHover"><table><tr><td><img src="/images/toolbar/delete.png"></td><td class="ca_tb_txt"><nobr>Löschen</nobr></td></tr></table></td><td class="ToolbarItem"><table><tr><td><img src="/images/toolbar/manage_roles.png"></td><td class="ca_tb_txt"><nobr>Delete</nobr></td></tr></table></td></tr></table></div>',
    );
    const [button, other] = document.querySelectorAll('#toolbar1 nobr');
    const press = (on = button) =>
        on.dispatchEvent(new window.Event('pointerdown', { bubbles: true }));
    press();
    assert.deepEqual(ticks(), [false, true]);
    // Marketing Cloud asks about the one that is left
    const box = await ask(1);
    assert.deepEqual(
        [...box.querySelectorAll(`${PREFIX}item`)].map((item) => textOf(item)),
        ['Unit South', 'Unit North 8 users are still in it. Manage Users'],
    );
    assert.match(textOf(box.querySelector(`${PREFIX}why`)), /^SFMC UX Tools unticked it:/);
    assert.equal(box.querySelector('#mc-alert-ok-btn').textContent, 'Delete');
    box.querySelector('#mc-alert-cancel-btn').click();
    assert.deepEqual(ticks(), [true, true]);

    // each ticked one has users: all stay ticked, and the question has no confirming button
    const full = await open(UNITS, grid(UNIT_HEADINGS, [unitRow(UNIT, 'Unit North', '8', true)]));
    full.document.body.insertAdjacentHTML(
        'beforeend',
        '<div id="toolbar1"><table><tr><td><img src="delete.png"></td><td><nobr>Delete</nobr></td></tr></table></div>',
    );
    full.document
        .querySelector(':scope #toolbar1 nobr')
        .dispatchEvent(new full.window.Event('pointerdown', { bubbles: true }));
    assert.equal(
        full.document.querySelector(':scope tr[id^="grid1_row_"] input[type="checkbox"]').checked,
        true,
    );
    // another button of the toolbar unticks nothing
    press(other);
    assert.deepEqual(ticks(), [true, true]);
});

test('setup delete: the error about a business unit with users gets the link', async () => {
    const { document } = await open(
        UNITS,
        grid(
            UNIT_HEADINGS,
            [unitRow(UNIT, 'Unit North', '8'), unitRow(OTHER_UNIT, 'Unit South', '0')],
            refusal(UNIT),
        ),
    );
    const note = document.querySelector('#notification');
    assert.equal(
        textOf(note.querySelector(`${PREFIX}hint`)),
        'Unit North has 8 users. Remove them with Manage Users, then delete it again.',
    );
    assert.equal(
        note.querySelector(`${PREFIX}link`).getAttribute('href'),
        `/Content/Administration/BusinessUnits/BusinessUnitUsers.aspx?id=${UNIT}`,
    );
    assert.match(note.querySelector(`${PREFIX}icon`).title, /^SFMC UX Tools: added this hint/);
    // Marketing Cloud's own words stay
    assert.match(note.textContent, /^Business unit \[100000002\] cannot be deleted/);
    // and it is added once
    document.body.append(document.createElement('span'));
    await tick();
    await tick();
    assert.equal(note.querySelectorAll(`${PREFIX}hint`).length, 1);
});

test('setup delete: an error that shows up later gets the link too', async () => {
    const { document } = await open(UNITS, grid(UNIT_HEADINGS, [unitRow(UNIT, 'Unit North', '1')]));
    const note = document.querySelector('#notification');
    assert.equal(note.querySelector(`${PREFIX}hint`), null);
    note.textContent = `Business unit [${UNIT}] cannot be deleted because it has one or more users associated with it.`;
    note.className = 'result-error';
    note.style.display = '';
    await tick();
    await tick();
    assert.equal(
        textOf(note.querySelector(`${PREFIX}hint`)),
        'Unit North has 1 user. Remove that user with Manage Users, then delete it again.',
    );
});

test('setup delete: no link for another error, a unit without users or one not in the list', async () => {
    const rows = [unitRow(UNIT, 'Unit North', '8'), unitRow(OTHER_UNIT, 'Unit South', '0')];
    const notes = [
        // no business unit is named
        '<div id="notification" class="result-error">Something went wrong.</div>',
        // the list counts no users for it
        refusal(OTHER_UNIT),
        // not in the list
        refusal('100000009'),
        // not an error
        `<div id="notification" class="result-success">Business unit [${UNIT}] was saved.</div>`,
        // hidden
        `<div id="notification" class="result-error" style="display:none;">Business unit [${UNIT}]</div>`,
    ];
    for (const note of notes) {
        const { document } = await open(UNITS, grid(UNIT_HEADINGS, rows, note));
        assert.equal(document.querySelector(`${PREFIX}hint`), null, note);
    }
});

test('setup delete: nothing is added on another page', async () => {
    const { document, ask } = await open(
        `${ADMINISTRATION}Users/UserListing.aspx`,
        grid(ROLE_HEADINGS, [roleRow(ROLE, 'Role North', '5', '2', true)]),
    );
    assert.equal((await ask(1)).querySelector(`${PREFIX}box`), null);
    assert.equal(document.querySelector('[data-sfmc-ux-tools-setup-delete]'), null);
});
