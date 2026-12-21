/*
 * SFMC UX Tools — script of the page's own world for "Manage Users" of roles and business units in
 * Marketing Cloud Setup. The list of users and the business units of a user are held by controls of
 * the page (a grid, two trees) that only a script of this world can read and save.
 *
 * It does something only inside a hidden frame that manage-users.js made: the frame has the name
 * that script gave it, and the page around it is, on the same host, the page of a role, of a
 * business unit or of a user. It then says once that it is there, and takes questions from that page only, with
 * the same name and a port for the answer, and none after one that leaves this page:
 * - users: the rows of the list of users that this page of the list holds;
 * - page: go to another page of the list of users;
 * - units: the business units of the user of this page;
 * - save: tick or untick one business unit of the user of this page, if need be choose another
 *   default one, and save, with the page's own functions, if the page still shows exactly what the question says it showed before.
 * Anybody who could send such a question must already run in this very page, with the same rights.
 */
(() => {
    'use strict';

    const FRAME = /^sfmc-ux-tools-manage-users-[\da-f-]{36}$/;
    if (parent === globalThis || !FRAME.test(name)) {
        return;
    }

    const AROUND =
        /\/Administration\/(?:Roles\/RoleAssignment|BusinessUnits\/BusinessUnitUsers|EmployeeDetails)\.aspx$/i;
    try {
        const around = parent.location;
        if (around.origin !== location.origin || !AROUND.test(around.pathname)) {
            return;
        }
    } catch {
        // the page around this frame is on another host
        return;
    }

    const READY = 'sfmc-ux-tools:manage-users:ready';
    const ASK = 'sfmc-ux-tools:manage-users:ask';
    const LIST = /\/Administration\/Users\/UserListing\.aspx$/i;
    const UNITS = /\/Administration\/Users\/UserBusinessUnits\.aspx$/i;
    const NUMBER = /^[1-9]\d{0,14}$/;
    // the id of a node: that of the business unit, in the tree of the default one after "p_"
    const NODE = /^(?:p_)?([1-9]\d{0,14})$/;
    // the status of a user that is not disabled, as the pages of the extension expect it
    const ENABLED = 'Enabled';
    const FIELDS = {
        id: 'ID',
        name: 'Name',
        email: 'Email',
        username: 'UserID',
        status: 'ActiveFlag',
    };
    // milliseconds between two looks whether the controls are there, and after which they count
    // as missing: only then the question is answered without them
    const LOOK = 100;
    const GIVE_UP = 30_000;
    const isList = LIST.test(location.pathname);

    /**
     * Reads a property of a control, which has a function for it, an attribute, or both.
     *
     * @param {object} owner the control, or a node of it
     * @param {string} getter name of the function
     * @param {string} attribute name of the attribute
     * @returns {unknown} its value
     */
    const valueOf = (owner, getter, attribute) =>
        typeof owner?.[getter] === 'function' ? owner[getter]() : owner?.[attribute];

    /**
     * Reads a text that a control holds as HTML. Seen live: in the list of users a letter with an
     * accent is written as HTML twice, so that "ö" is "&amp;#246;" there.
     *
     * @param {unknown} value what the control holds
     * @returns {string} the text as people write it
     */
    function plain(value) {
        const decoder = document.createElement('textarea');
        decoder.innerHTML = value === undefined || value === null ? '' : String(value);
        decoder.innerHTML = decoder.value;
        return decoder.value;
    }

    /**
     * Lists the nodes of a tree, or below a node, on all levels.
     *
     * @param {object} owner the tree or the node
     * @returns {object[]} the nodes
     */
    function nodesOf(owner) {
        const held = valueOf(owner, 'get_nodes', 'Nodes');
        const count = valueOf(held, 'get_length', 'length');
        const nodes = Number.isSafeInteger(count)
            ? Array.from({ length: count }, (_, index) =>
                  typeof held.getNode === 'function' ? held.getNode(index) : held[index],
              ).filter(Boolean)
            : [];
        return nodes.flatMap((node) => [node, ...nodesOf(node)]);
    }

    /**
     * Reads the id of the business unit of a node.
     *
     * @param {object|undefined} node the node
     * @returns {string|undefined} the id; nothing when it has none
     */
    const unitOf = (node) => NODE.exec(String(valueOf(node, 'get_id', 'ID') ?? ''))?.[1];

    /**
     * Says whether a node of the tree of assigned business units has a checkbox. Seen live: the
     * control says it with 1 or 0, also for a node below a closed one, which is not drawn yet.
     *
     * @param {object} node the node
     * @returns {boolean} false also when it is not known
     */
    const hasBox = (node) => Number(valueOf(node, 'get_showCheckBox', 'ShowCheckBox')) === 1;

    /**
     * Reads the business units of the user of this page.
     *
     * @returns {{state: object, nodes: Map.<string, object>}|undefined} what the page shows, and the node of each business unit; nothing when the trees are not as expected
     */
    function readUnits() {
        const nodes = new Map();
        for (const node of nodesOf(globalThis.associatedTree)) {
            const unit = unitOf(node);
            // a node that is not a business unit, or one that comes twice: not what is known
            if (!unit || nodes.has(unit) || typeof node.get_checked !== 'function') {
                return;
            }
            nodes.set(unit, node);
        }
        const standard =
            NODE.exec(
                document.querySelector('[name="defaultTree_SelectedNode"]')?.value ?? '',
            )?.[1] ?? unitOf(valueOf(globalThis.defaultTree, 'get_selectedNode', 'SelectedNode'));
        if (!standard || nodes.size === 0) {
            return;
        }
        const units = nodes.keys().toArray();
        return {
            nodes,
            state: {
                standard,
                checked: units.filter((unit) => nodes.get(unit).get_checked()),
                grey: units.filter((unit) => !hasBox(nodes.get(unit))),
                units: units.map((id) => ({
                    id,
                    name: plain(valueOf(nodes.get(id), 'get_text', 'Text')),
                })),
            },
        };
    }

    /**
     * Writes the status of a user in English, whatever the language of the user of the page.
     * Marketing Cloud hands the page its own texts under names that are the same in every
     * language: the one named ENABLED is what the list writes for a user that is not disabled.
     *
     * @param {string} shown the status as the list has it
     * @returns {string} Enabled for a user that is not disabled, else the status as it is
     */
    function statusOf(shown) {
        const given = globalThis._clientResourceSet;
        const sets = Array.isArray(given) ? given : [];
        for (const set of sets) {
            if (set?.Items?.ENABLED === shown) {
                return ENABLED;
            }
        }
        return shown;
    }

    /**
     * Reads the users that this page of the list holds.
     *
     * @returns {object|undefined} the users, which page it is, and how many pages and users there are; nothing when the grid is not as expected
     */
    function readUsers() {
        const grid = globalThis.grid1;
        const columns = grid?.Table?.Columns;
        if (!Array.isArray(columns) || !Array.isArray(grid.Data)) {
            return;
        }
        const at = Object.fromEntries(
            Object.entries(FIELDS).map(([name, field]) => [
                name,
                columns.findIndex((column) => column?.DataField === field),
            ]),
        );
        const count = valueOf(grid, 'get_recordCount', 'RecordCount');
        if (at.id === -1 || at.name === -1 || !Number.isSafeInteger(count)) {
            return;
        }
        const size = valueOf(grid, 'get_pageSize', 'PageSize');
        return {
            users: grid.Data.map((row) =>
                Object.fromEntries(
                    Object.entries(at).map(([name, index]) => [
                        name,
                        index === -1
                            ? ''
                            : name === 'status'
                              ? statusOf(plain(row?.[index]))
                              : plain(row?.[index]),
                    ]),
                ),
            ),
            index: valueOf(grid, 'get_currentPageIndex', 'CurrentPageIndex') ?? 0,
            pages: size > 0 ? Math.ceil(count / size) : 1,
            count,
        };
    }

    /**
     * Saves one business unit of the user of this page.
     *
     * @param {{user: string, unit: string, isWanted: boolean, target?: string, standard: string, checked: string[]}} ask the user, the business unit, whether it is to be assigned, the new default one for a user who is removed from the default one, and the default and assigned business units the page showed when the user of the extension confirmed
     * @param {function(object): void} answer takes what came of it, before the page is left
     */
    function save(ask, answer) {
        const shown = new URLSearchParams(location.search).get('id');
        const isValid =
            NUMBER.test(ask.user) &&
            ask.user === shown &&
            NUMBER.test(ask.unit) &&
            typeof ask.isWanted === 'boolean' &&
            (ask.target === undefined || NUMBER.test(ask.target)) &&
            Array.isArray(ask.checked);
        const found = isValid ? readUnits() : undefined;
        const trees = [globalThis.associatedTree, globalThis.defaultTree];
        if (
            !found ||
            typeof globalThis.performPostBack !== 'function' ||
            trees.some((tree) => typeof tree?.SaveData !== 'function')
        ) {
            answer({ result: 'unread' });
            return;
        }
        const { state, nodes } = found;
        if (
            state.standard !== ask.standard ||
            state.checked.length !== ask.checked.length ||
            state.checked.some((unit) => !ask.checked.includes(unit))
        ) {
            answer({ result: 'changed' });
            return;
        }
        const node = nodes.get(ask.unit);
        const { target } = ask;
        // the new default business unit in both trees
        const targetNode = nodes.get(target);
        const choice = nodesOf(globalThis.defaultTree).find((item) => unitOf(item) === target);
        const isTargetFit = target
            ? !ask.isWanted &&
              target !== ask.unit &&
              targetNode &&
              !state.grey.includes(target) &&
              typeof choice?.select === 'function' &&
              Number(valueOf(choice, 'get_selectable', 'Selectable')) === 1
            : true;
        if (
            !node ||
            !isTargetFit ||
            state.checked.includes(ask.unit) === ask.isWanted ||
            (state.standard === ask.unit) !== Boolean(target) ||
            state.grey.includes(ask.unit) ||
            state.grey.some((unit) => state.checked.includes(unit)) ||
            typeof node.set_checked !== 'function'
        ) {
            answer({ result: 'refused' });
            return;
        }
        if (target) {
            // seen live: this only chooses it, the page is not loaded again. The user must be
            // assigned to it as well
            choice.select();
            targetNode.set_checked(true);
        }
        node.set_checked(ask.isWanted);
        for (const tree of trees) {
            tree.SaveData();
        }
        // seen live: without the data of the tree, the page saves nothing
        if (
            Boolean(node.get_checked()) !== ask.isWanted ||
            (target && !(targetNode.get_checked() && readUnits()?.state.standard === target)) ||
            !document.querySelector('[name="associatedTree_Data"]')?.value
        ) {
            answer({ result: 'refused' });
            return;
        }
        answer({ result: 'sent' });
        globalThis.performPostBack('save', true);
    }

    /**
     * Answers a question.
     *
     * @param {object} ask the question
     * @param {function(object): void} answer takes the answer
     */
    function act(ask, answer) {
        if (isList && ask.act === 'users') {
            answer({ result: 'read', ...readUsers() });
        } else if (isList && ask.act === 'page' && Number.isSafeInteger(ask.index)) {
            const grid = globalThis.grid1;
            const turn = ['Page', 'page'].find((name) => typeof grid?.[name] === 'function');
            answer({ result: turn ? 'sent' : 'unread' });
            if (turn) {
                grid[turn](ask.index);
            }
        } else if (!isList && ask.act === 'units') {
            answer({ result: 'read', state: readUnits()?.state });
        } else if (!isList && ask.act === 'save') {
            save(ask, answer);
        } else {
            answer({ result: 'unread' });
        }
    }

    const start = Date.now();

    /**
     * Says that this page is there, as soon as its controls are.
     */
    function announce() {
        const isThere =
            document.readyState === 'complete' &&
            (isList
                ? Array.isArray(globalThis.grid1?.Data) && globalThis.grid1.Table
                : nodesOf(globalThis.associatedTree).length && globalThis.defaultTree);
        if (!isThere && Date.now() - start < GIVE_UP) {
            setTimeout(announce, LOOK);
            return;
        }
        parent.postMessage(
            { type: READY, key: name, page: isList ? 'users' : 'units' },
            location.origin,
        );
    }

    let isLeaving = false;
    addEventListener('message', (event) => {
        const { data, ports } = event;
        if (
            isLeaving ||
            event.source !== parent ||
            event.origin !== location.origin ||
            data?.type !== ASK ||
            data.key !== name ||
            typeof data.ask !== 'object' ||
            data.ask === null ||
            ports.length !== 1
        ) {
            return;
        }
        isLeaving = data.ask.act === 'page' || data.ask.act === 'save';
        const [port] = ports;
        try {
            act(data.ask, (answer) => port.postMessage(answer));
        } catch {
            port.postMessage({ result: 'unread' });
        }
    });
    if (isList || UNITS.test(location.pathname)) {
        announce();
    }
})();
