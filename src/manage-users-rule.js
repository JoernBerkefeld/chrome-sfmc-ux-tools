/*
 * SFMC UX Tools — the rules of "Manage Users" of roles and business units in Marketing Cloud Setup
 * (manage-users.js): which page is which, what the classic pages say, who an entry of a list is,
 * and what may be changed. Nothing here sends anything or draws anything.
 *
 * Whatever is missing or has another shape than expected is told as "not read" and never guessed.
 */
(() => {
    'use strict';

    // the texts in the language of the user, from text.js or text-page.js, the first script of the
    // manifest entry. Without it the English texts are shown as they are written here
    const { t } = globalThis.sfmcUxToolsText ?? { t: (english) => english };
    const ADMINISTRATION = '/Content/Administration/';
    // the pages this works on, and those it reads from or saves with, below ADMINISTRATION
    const PAGES = {
        roles: 'Roles/RoleListing.aspx',
        role: 'Roles/RoleAssignment.aspx',
        roleDetails: 'Roles/RoleDetails.aspx',
        units: 'BusinessUnits/BusinessUnitsListing.aspx',
        unit: 'BusinessUnits/BusinessUnitUsers.aspx',
        unitDetails: 'BusinessUnits/BusinessUnitDetails.aspx',
        unitRoles: 'BusinessUnits/BusinessUnitRoles.aspx',
        users: 'Users/UserListing.aspx',
        userContexts: 'Users/UserRolesOverview.aspx',
        userRoles: 'Users/UserRoles.aspx',
        userUnits: 'Users/UserBusinessUnits.aspx',
        userDetails: 'EmployeeDetails.aspx',
    };
    // those that are about one role or one business unit, whose id is in their address
    const OF_ROLE = ['role', 'roleDetails'];
    const OF_UNIT = ['unit', 'unitDetails'];
    // the context of a role that counts in all business units of the user, as the page names it
    const DIRECT = '0';
    // as many digits as a whole number holds exactly
    const NUMBER = /^\d{1,15}$/;
    const GUID = /^\{?([\da-f]{8})-?([\da-f]{4})-?([\da-f]{4})-?([\da-f]{4})-?([\da-f]{12})\}?$/i;
    const ROLE_BOX = 'role_';
    // the headings of the role page's three lists, maybe followed by a count
    const HEADINGS = {
        direct: /^users in role\s*(?:\(\d+\))?:?$/i,
        units: /^business units in role\s*(?:\(\d+\))?:?$/i,
        inUnit: /^users in role \(in a specific business unit\)\s*(?:\(\d+\))?:?$/i,
    };
    // the same lists by the id of their heading, which is the same in every language
    const SECTIONS = {
        UsersSection_heading: 'direct',
        BusinessUnitSection_heading: 'units',
        BusinessUnitUsersSection_heading: 'inUnit',
    };
    // the order of those lists, for a page in another language without those ids
    const ORDER = ['direct', 'units', 'inUnit'];
    // what the extension adds to the pages is not part of them
    const OWN = '[data-sfmc-ux-tools-manage-users]';
    // the name Marketing Cloud gives the user of an installed package ends like this
    const APP_USER = /\bapp user$/i;
    // the same in an entry that names a business unit after the user
    const APP_ENTRY = /\bapp user(?: \(.*\))?$/i;
    // names of the administrator roles, also in other languages: rather one role too many
    const ADMINISTRATOR = /admin|amministr|管理/i;
    // what a user that is not disabled has as its status: the page that reads the list of users
    // writes it so, whatever the language of the user
    const ENABLED = 'Enabled';
    // a node of the two trees on the page with the business units of a user, as the page's own
    // script writes it: the id, and the properties that differ from the tree's
    const NODES =
        /\['p_(\d{1,15})',-?\d+,\[[^[\]]*\],\[((?:\['\w+',(?:'(?:[^'\\]|\\.)*'|[^'[\]]*)\],?)+)\]\]/g;
    const NODE_NAME = /\['Text','((?:[^'\\]|\\.)*)'\]/;
    const NODE_BOX = /\['ShowCheckBox',(\w+)\]/;
    const NODE_TICK = /\['Checked',(?:1|true)\]/;

    // why a change is refused. Each is read when it is said, in the language of the user, which
    // is not known yet when this script starts
    const REASON_TEXTS = {
        own: () => t('This is your own user. The extension never removes your own access.'),
        ownUnknown: () =>
            t('It could not be found out which user is your own, so nothing can be removed here.'),
        target: () => t('This user cannot get that business unit as the default one.'),
        grey: () =>
            t(
                'The user is also in a business unit that you have no access to. It is not certain that a save here would keep the user in it, so the extension does not change this user.',
            ),
        targetGrey: () =>
            t(
                'Marketing Cloud shows you this business unit without a checkbox, so you cannot change it.',
            ),
        targetMissing: () => t('Marketing Cloud does not offer this on the user’s page.'),
        fixed: () =>
            t(
                'The user has a role that you cannot change. It is not certain that a save here would keep it, so the extension does not change this user.',
            ),
        lastAdministrator: () =>
            t(
                'No other enabled person would be left with this administrator role. Give it to someone else first.',
            ),
        already: () => t('Already assigned.'),
        gone: () => t('No longer assigned.'),
        noContext: () => t('The user does not have this business unit.'),
        usersUnread: () =>
            t(
                'The user also has a role for all business units, and the list of users could not be read completely. So it is not certain which roles the user has in this business unit alone, and a save could change that.',
            ),
        namesake: () =>
            t(
                'The user also has a role for all business units, and another user or business unit has a name that looks the same in Marketing Cloud’s lists. So it is not certain which roles the user has in this business unit alone, and a save could change that.',
            ),
    };
    const REASONS = Object.defineProperties(
        {},
        Object.fromEntries(
            Object.entries(REASON_TEXTS).map(([name, get]) => [name, { get, enumerable: true }]),
        ),
    );

    /**
     * Puts a text on one line.
     *
     * @param {string|null} [text] the text
     * @returns {string} it, trimmed, with single spaces
     */
    const clean = (text) =>
        text === undefined || text === null ? '' : String(text).replaceAll(/\s+/g, ' ').trim();
    /**
     * Says whether a value is the id of a user or of a business unit, as text.
     *
     * @param {unknown} value the value
     * @returns {boolean} true when it is
     */
    const isNumber = (value) => typeof value === 'string' && NUMBER.test(value) && value !== DIRECT;
    /**
     * Writes the id of a role in one form, by which two are compared.
     *
     * @param {unknown} value the id, as an address or a field holds it
     * @returns {string|undefined} the GUID in small letters with hyphens; nothing when it is none
     */
    const guidOf = (value) =>
        typeof value === 'string' ? GUID.exec(value)?.slice(1).join('-').toLowerCase() : undefined;

    /**
     * Tells which of the pages an address is, and what it is about.
     *
     * @param {{pathname: string, search: string}} address the address
     * @returns {{page: string, id?: string}|undefined} the page by its name in PAGES, for a role or a business unit with its id; nothing for any other page or without a valid id
     */
    function pageOf({ pathname, search }) {
        const path = pathname.toLowerCase();
        const page = Object.keys(PAGES).find(
            (name) => path === (ADMINISTRATION + PAGES[name]).toLowerCase(),
        );
        if (![...OF_ROLE, ...OF_UNIT].includes(page)) {
            return page ? { page } : undefined;
        }
        const id = [...new URLSearchParams(search)].find(
            ([name]) => name.toLowerCase() === 'id',
        )?.[1];
        const valid = OF_ROLE.includes(page) ? guidOf(id) : isNumber(id) ? id : undefined;
        return valid ? { page, id: valid } : undefined;
    }

    /**
     * Writes the address of one of the pages.
     *
     * @param {string} page its name in PAGES
     * @param {Object.<string, string>} [query] what it is asked for
     * @returns {string} the address, from the path on
     */
    function addressOf(page, query = {}) {
        const search = new URLSearchParams(query).toString();
        return ADMINISTRATION + PAGES[page] + (search ? `?${search}` : '');
    }

    /**
     * Reads the entries of a role's or a business unit's page: plain list items without any id.
     *
     * @param {Document} page the page
     * @param {string} kind role or unit
     * @returns {{element: Element, text: string, section: string|undefined}[]} the entries in their order; the section is unit on a business unit's page, else one of ORDER, or nothing when the lists could not be told apart
     */
    function entriesOf(page, kind) {
        const entries = [];
        let section = kind === 'unit' ? 'unit' : undefined;
        for (const element of page.body.querySelectorAll('*')) {
            if (element.closest(OWN)) {
                continue;
            }
            if (element.localName === 'li') {
                if (!element.querySelector('li')) {
                    const copy = element.cloneNode(true);
                    for (const own of copy.querySelectorAll(OWN)) {
                        own.remove();
                    }
                    entries.push({ element, text: clean(copy.textContent), section });
                }
                continue;
            }
            if (kind !== 'role' || element.closest('li')) {
                continue;
            }
            if (Object.hasOwn(SECTIONS, element.id)) {
                section = SECTIONS[element.id];
                continue;
            }
            const heading = clean(element.textContent);
            section = ORDER.find((name) => HEADINGS[name].test(heading)) ?? section;
        }
        if (kind === 'role' && section === undefined) {
            // no heading was recognised: the page is in another language. Its three lists always
            // come in the same order, so they can be told apart only when all three are there
            const lists = [...new Set(entries.map((entry) => entry.element.parentElement))];
            if (lists.length === ORDER.length) {
                for (const entry of entries) {
                    entry.section = ORDER[lists.indexOf(entry.element.parentElement)];
                }
            }
        }
        return entries.filter((entry) => entry.text !== '');
    }

    /**
     * Finds the users an entry may stand for, by name only.
     *
     * @param {{text: string, section: string}} entry the entry
     * @param {{id: string, name: string}[]} users all users
     * @returns {{user: object, unitName?: string}[]} the users; for an entry "Name (business unit)" with the name of the business unit. Both names can hold parentheses, so one entry can have several readings
     */
    function candidatesOf({ text, section }, users) {
        return section === 'inUnit'
            ? users
                  .filter((user) => text.startsWith(`${user.name} (`) && text.endsWith(')'))
                  .map((user) => ({ user, unitName: clean(text.slice(user.name.length + 2, -1)) }))
            : users.filter((user) => user.name === text).map((user) => ({ user }));
    }

    /**
     * Decides who the entries with one and the same text are: only when exactly as many users
     * were confirmed on their own pages as there are such entries.
     *
     * @param {number} count how many entries have the text
     * @param {{isConfirmed: boolean, isUnread?: boolean}[]} checked the candidates, each as its own page says
     * @returns {{found?: object[], reason?: string}} the users for the entries, or why they are not known
     */
    function settle(count, checked) {
        const found = checked.filter((item) => item.isConfirmed);
        if (checked.some((item) => item.isUnread)) {
            return { reason: t('The page of a user with this name could not be read.') };
        }
        if (found.length === count) {
            return { found };
        }
        if (checked.length === 0) {
            return { reason: t('No user with this name was found in the list of users.') };
        }
        return {
            reason: found.length
                ? t(
                      '{count, plural, one {This entry fits} other {These # entries fit}} {users} users, so it is not certain who it is.',
                      { count, users: found.length },
                  )
                : t('The user’s own page does not show this assignment.'),
        };
    }

    /**
     * Reads the roles a user has in one context from the page "Edit Roles".
     *
     * @param {Document} page the page
     * @returns {{form: HTMLFormElement, boxes: Map.<string, HTMLInputElement>, ticked: string[], fixed: string[]}|undefined} its form, the checkbox of each role, the ids of the roles that are ticked, and of those that are ticked and cannot be changed; nothing when it is another page
     */
    function rolesOf(page) {
        const boxes = new Map();
        for (const box of page.querySelectorAll(
            `input[type="checkbox"][name^="${CSS.escape(ROLE_BOX)}"]`,
        )) {
            const role = guidOf(box.name.slice(ROLE_BOX.length));
            if (!role || boxes.has(role)) {
                return;
            }
            boxes.set(role, box);
        }
        const form = boxes.values().next().value?.form;
        if (!form?.querySelector('[name="__VIEWSTATE"]')) {
            return;
        }
        const ticked = [...boxes].filter(([, box]) => box.checked).map(([role]) => role);
        return {
            form,
            boxes,
            ticked,
            fixed: ticked.filter((role) => boxes.get(role).disabled),
        };
    }

    /**
     * Reads the contexts in which a user can have roles from the user's page "Manage Roles".
     *
     * @param {Document} page the page
     * @returns {{id: string, name: string}[]|undefined} 0 for all business units, else the id and name of a business unit; nothing when it is another page
     */
    function contextsOf(page) {
        const select = page.querySelector(
            'select[id$="BusinessUnitList"], select[name$="BusinessUnitList"]',
        );
        const contexts = [...(select?.options ?? [])].map((option) => ({
            id: option.value,
            name: clean(option.textContent),
        }));
        return contexts.some(({ id }) => id === DIRECT) &&
            contexts.every(({ id }) => id === DIRECT || isNumber(id))
            ? contexts
            : undefined;
    }

    /**
     * Reads the name of a user from the way back at the top of the user's page "Manage Roles".
     *
     * @param {Document} page the page
     * @returns {string} the name; empty when it is another page
     */
    const nameOf = (page) =>
        clean(page.querySelector(':scope #breadcrumb a:last-of-type')?.textContent);

    /**
     * Says whether two lists hold the same texts, whatever their order.
     *
     * @param {string[]} one a list
     * @param {string[]} other another list
     * @returns {boolean} true when they do
     */
    const isSame = (one, other) => differences(one, other).length === 0;

    /**
     * Lists what only one of two lists holds.
     *
     * @param {string[]} one a list
     * @param {string[]} other another list
     * @returns {string[]} the texts
     */
    function differences(one, other) {
        return [
            ...one.filter((item) => !other.includes(item)),
            ...other.filter((item) => !one.includes(item)),
        ];
    }

    /**
     * Judges the change of one role in one context.
     *
     * @param {{action: string, role: string, where: string}} change add or remove, the id of the role, and the context
     * @param {{contexts: {id: string}[], boxes: Map.<string, {disabled: boolean}>, ticked: string[], fixed: string[]}} state what the user's pages say now
     * @returns {string|undefined} why it is refused; nothing when it may be done
     */
    function refusedRole({ action, role, where }, state) {
        if (state.contexts.every(({ id }) => id !== where)) {
            return REASONS.noContext;
        }
        const box = state.boxes.get(role);
        if (!box || box.disabled) {
            return REASONS.targetMissing;
        }
        if (state.ticked.includes(role) ? action === 'add' : action !== 'add') {
            return action === 'add' ? REASONS.already : REASONS.gone;
        }
        return state.fixed.length ? REASONS.fixed : undefined;
    }

    /**
     * Writes how the third list of a role's page names a user who has the role in one business
     * unit by itself.
     *
     * @param {{name: string}} user the user
     * @param {string} unitName name of the business unit
     * @returns {string} the text of the entry
     */
    const entryInUnit = (user, unitName) => `${user.name} (${unitName})`;

    /**
     * Judges whether a role's page can tell for certain that a user has the role in one business
     * unit by itself. It has names only, so nobody and nothing else may read the same there.
     *
     * @param {{user: {id: string, name: string}, where: string}} change the user and the business unit
     * @param {{id: string, name: string}[]} contexts the contexts of the user
     * @param {{id: string, name: string}[]} users the list of users
     * @param {boolean} isComplete whether that list holds all users
     * @returns {string|undefined} why it cannot; nothing when it can
     */
    function refusedNames({ user, where }, contexts, users, isComplete) {
        if (!isComplete) {
            return REASONS.usersUnread;
        }
        const unitName = contexts.find(({ id }) => id === where).name;
        const units = contexts.filter(({ id, name }) => id !== DIRECT && name === unitName);
        // the user is one of the readings; a namesake and any other split of the text are more
        const readings = candidatesOf(
            { text: entryInUnit(user, unitName), section: 'inUnit' },
            users,
        );
        return units.length === 1 && readings.length === 1 ? undefined : REASONS.namesake;
    }

    /**
     * Judges the change of one business unit of a user.
     *
     * @param {{action: string, unit: string, target?: string}} change add or remove, the id of the business unit, and the new default one for a user who is removed from the default one
     * @param {{standard: string, checked: string[], grey: string[], units: {id: string}[]}} state what the user's page says now: the default business unit, those assigned and those without a checkbox
     * @returns {string|undefined} why it is refused; nothing when it may be done, if need be with a new default business unit
     */
    function refusedUnit({ action, unit, target }, state) {
        if (state.units.every(({ id }) => id !== unit)) {
            return REASONS.targetMissing;
        }
        if (state.checked.includes(unit) ? action === 'add' : action !== 'add') {
            return action === 'add' ? REASONS.already : REASONS.gone;
        }
        if (state.grey.includes(unit)) {
            return REASONS.targetGrey;
        }
        if (state.grey.some((id) => state.checked.includes(id))) {
            return REASONS.grey;
        }
        return target && targetsOf(unit, state).every(({ id }) => id !== target)
            ? REASONS.target
            : undefined;
    }

    /**
     * Lists the business units that a user can get as the default one instead of another.
     *
     * @param {string} unit id of the business unit the user is removed from
     * @param {{grey: string[], units: {id: string, name: string}[]}} state the business units of the user
     * @returns {{id: string, name: string}[]} all that can be chosen on the user's page, whether the user is in them or not
     */
    const targetsOf = (unit, { grey, units }) =>
        units.filter(({ id }) => id !== unit && !grey.includes(id));

    const ids = (list) => list.map(({ id }) => id);

    /**
     * Reads the business units of a user from the source of the user's page, without its controls:
     * good enough to show who can be ticked, and much faster. Before a save the controls decide.
     *
     * @param {Document} page the page
     * @returns {object|undefined} the state, as unitsOf() gives it; nothing when the page is not as expected
     */
    function unitsIn(page) {
        const source = [...page.scripts].map((script) => script.textContent).join('\n');
        const decoder = page.createElement('textarea');
        const nodes = source
            .matchAll(NODES)
            // only the tree of assigned business units has checkboxes
            .filter((node) => NODE_BOX.test(node[2]))
            .map(([, id, properties]) => {
                decoder.innerHTML = (NODE_NAME.exec(properties)?.[1] ?? '').replaceAll(
                    /\\(.)/g,
                    '$1',
                );
                return {
                    id,
                    name: decoder.value,
                    isGrey: !['1', 'true'].includes(NODE_BOX.exec(properties)[1]),
                    isChecked: NODE_TICK.test(properties),
                };
            })
            .toArray();
        if (new Set(ids(nodes)).size !== nodes.length) {
            return;
        }
        return unitsOf({
            standard: page
                .querySelector('[name="defaultTree_SelectedNode"]')
                ?.value.replace(/^p_/, ''),
            checked: ids(nodes.filter(({ isChecked }) => isChecked)),
            grey: ids(nodes.filter(({ isGrey }) => isGrey)),
            units: nodes,
        });
    }

    /**
     * Checks what the page's script told of the business units of a user.
     *
     * @param {unknown} told what it told
     * @returns {{standard: string, checked: string[], grey: string[], units: {id: string, name: string}[]}|undefined} the state; nothing when it has another shape
     */
    function unitsOf(told) {
        const isList = (value) => Array.isArray(value) && value.every((item) => isNumber(item));
        if (
            !isNumber(told?.standard) ||
            !isList(told.checked) ||
            !isList(told.grey) ||
            !Array.isArray(told.units) ||
            told.units.length === 0 ||
            told.units.some((unit) => !isNumber(unit?.id) || typeof unit.name !== 'string')
        ) {
            return;
        }
        return {
            standard: told.standard,
            checked: told.checked,
            grey: told.grey,
            units: told.units.map(({ id, name }) => ({ id, name: clean(name) })),
        };
    }

    /**
     * Takes one row of the list of users.
     *
     * @param {unknown} row what the page's script told
     * @returns {{id: string, name: string, username: string, email: string, isEnabled: boolean, isApp: boolean}|undefined} the user; nothing when it has another shape
     */
    function userOf(row) {
        const id = clean(row?.id);
        if (!isNumber(id) || typeof row.name !== 'string') {
            return;
        }
        const name = clean(row.name);
        return {
            id,
            name,
            username: clean(row.username),
            email: clean(row.email),
            isEnabled: row.status === ENABLED,
            isApp: APP_USER.test(name),
        };
    }

    /**
     * Takes the texts and numbers of a list, in small letters.
     *
     * @param {unknown} list the list
     * @returns {string[]} what is not empty
     */
    const texts = (list) =>
        (Array.isArray(list) ? list : []).map((item) => clean(item).toLowerCase()).filter(Boolean);

    /**
     * Finds the signed-in user in the list of users.
     *
     * @param {{ids?: unknown[], names?: unknown[]}|undefined} me the ids and usernames Marketing Cloud gave for the signed-in user
     * @param {{id: string, username: string}[]} users all users
     * @returns {Set.<string>} the ids of the users it can be; empty when it is not known
     */
    function ownIds(me, users) {
        const ids = texts(me?.ids);
        const names = texts(me?.names);
        return new Set(
            users
                .filter(
                    ({ id, username }) =>
                        ids.includes(id) || names.includes(username.toLowerCase()),
                )
                .map(({ id }) => id),
        );
    }

    /**
     * Says whether somebody else is left with an administrator role after a removal.
     *
     * @param {{section: string, text: string}} entry the entry to remove
     * @param {{section: string, text: string, user?: {isEnabled: boolean, isApp: boolean}}[]} others the other entries of the role that stay. Those that could not be resolved, of disabled users and of installed packages do not count
     * @returns {boolean} true when somebody is. A role that counts in all business units is not replaced by one in a single business unit
     */
    function isHeldByOthers(entry, others) {
        return others.some(
            ({ section, user }) =>
                user?.isEnabled === true &&
                !user.isApp &&
                (section === 'direct' || (section === 'inUnit' && entry.section === 'inUnit')),
        );
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the files of one content script entry share their rules through the global object
    globalThis.sfmcUxToolsManageUsersRule = {
        DIRECT,
        REASONS,
        clean,
        isNumber,
        guidOf,
        pageOf,
        addressOf,
        entriesOf,
        candidatesOf,
        settle,
        rolesOf,
        contextsOf,
        nameOf,
        isSame,
        differences,
        refusedRole,
        entryInUnit,
        refusedNames,
        refusedUnit,
        targetsOf,
        unitsOf,
        unitsIn,
        userOf,
        ownIds,
        isAppEntry: ({ text }) => APP_ENTRY.test(text),
        isHeldByOthers,
        isAdministrator: (name) => !name || ADMINISTRATOR.test(name),
    };
})();
