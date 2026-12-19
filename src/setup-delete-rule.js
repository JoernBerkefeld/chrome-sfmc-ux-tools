/*
 * SFMC UX Tools — the rules of the help when roles or business units are deleted in Marketing
 * Cloud Setup (setup-delete.js): which rows of the list are ticked, what the list says about
 * their users, and which business unit Marketing Cloud refused to delete. Nothing here sends
 * anything or draws anything.
 *
 * Whatever is missing or has another shape than expected is left out and never guessed.
 */
(() => {
    'use strict';

    const { clean, guidOf, isNumber } = globalThis.sfmcUxToolsManageUsersRule;
    // the rows of the list, as Marketing Cloud's grid draws them
    const ROWS = 'tr[id^="grid1_row_"]';
    const TICK = 'input[type="checkbox"]';
    // The grid writes its columns into a script of the page, in the order of its data: per column
    // its field, its heading, a type, a width and whether it shows. The fields are the same in
    // every language of Marketing Cloud, the headings are not. Texts of the list stand in quotes
    // there, with their own quotes escaped, so none of them can look like this.
    const COLUMNS = /\['Columns',\[(.*?)\]\],\['ColumnDisplayOrder'/s;
    const COLUMN = /\['([A-Za-z]*)','(?:[^'\\]|\\.)*',\d+,\d+,(?:true|false),/g;
    // the fields that count who has a role or is in a business unit
    const COUNTS = { UserCount: 'users', NumberOfUsers: 'users', BUCount: 'units' };
    // a cell names its row and then the place of its column in the data
    const CELL = /^grid1_cell_\d+_(\d+)$/;
    // as many digits as a whole number holds exactly
    const COUNT = /^\d{1,15}$/;
    // the bar in which Marketing Cloud says what came of the last action, and its look of an error
    const NOTE = 'notification';
    const ERROR = 'result-error';
    // Marketing Cloud names the business unit it refused only by its id, in square brackets
    const REFUSED = /\[(\d{1,15})\]/;

    /**
     * Finds the columns that hold a count.
     *
     * @param {Document} page the list
     * @returns {Object.<string, string>} per place of a column in the grid's data the name of its count; a column that was not found is missing
     */
    function columnsOf(page) {
        const columns = {};
        const written = [...page.querySelectorAll('script:not([src])')]
            .map((script) => COLUMNS.exec(script.textContent)?.[1])
            .find((text) => text !== undefined);
        let place = 0;
        const found = (written ?? '').matchAll(COLUMN);
        for (const [, field] of found) {
            if (Object.hasOwn(COUNTS, field)) {
                columns[place] = COUNTS[field];
            }
            place++;
        }
        return columns;
    }

    /**
     * Reads the id a link of the list names.
     *
     * @param {HTMLAnchorElement|null} link the link on the name of a role or a business unit
     * @returns {string|undefined} the id of the role, in one form, or of the business unit; nothing when it is neither
     */
    function idOf(link) {
        const [, search = ''] = (link?.getAttribute('href') ?? '').split('?', 2);
        const id = [...new URLSearchParams(search)].find(
            ([name]) => name.toLowerCase() === 'id',
        )?.[1];
        return guidOf(id) ?? (isNumber(id) ? id : undefined);
    }

    /**
     * Reads a row of the list.
     *
     * @param {HTMLTableRowElement} row the row
     * @param {Object.<string, string>} columns where the counts are, from columnsOf
     * @returns {{name: string, id?: string, users?: number, units?: number}} what it says; a count that is no whole number is missing
     */
    function rowOf(row, columns) {
        const link = row.querySelector('a[href]');
        const read = { name: clean(link?.textContent) };
        const id = idOf(link);
        if (id) {
            read.id = id;
        }
        for (const cell of row.cells) {
            const name = columns[CELL.exec(cell.id)?.[1]];
            const text = clean(cell.textContent);
            if (name && COUNT.test(text)) {
                read[name] = Number(text);
            }
        }
        return read;
    }

    /**
     * Reads the rows of the list that are ticked.
     *
     * @param {Document} page the list of roles or of business units
     * @returns {{name: string, id?: string, users?: number, units?: number}[]} them, in the order of the list
     */
    function tickedOf(page) {
        const columns = columnsOf(page);
        return [...page.querySelectorAll(ROWS)]
            .filter((row) => row.cells[0]?.querySelector(TICK)?.checked === true)
            .map((row) => rowOf(row, columns));
    }

    /**
     * Finds the checkboxes of the ticked rows that still have users.
     *
     * @param {Document} page the list of business units
     * @returns {HTMLInputElement[]} them, in the order of the list
     */
    function heldTicksOf(page) {
        const columns = columnsOf(page);
        return [...page.querySelectorAll(ROWS)]
            .filter((row) => rowOf(row, columns).users > 0)
            .map((row) => row.cells[0]?.querySelector(TICK))
            .filter((box) => box?.checked === true);
    }

    /**
     * Says whether a question of the page asks about the ticked rows.
     *
     * @param {string|null} text what the question says
     * @param {number} count how many rows are ticked
     * @returns {boolean} true when rows are ticked and the question names their number
     */
    function isDeleteQuestion(text, count) {
        return count > 0 && new RegExp(String.raw`(?<!\d)${count}(?!\d)`).test(text ?? '');
    }

    /**
     * Finds the business unit that Marketing Cloud refused to delete because of its users.
     *
     * @param {Document} page the list of business units
     * @returns {{id: string, name: string, users: number}|undefined} it, when the page shows an error that names a business unit of the list which has users; nothing otherwise
     */
    function refusedOf(page) {
        const note = page.querySelector(`#${NOTE}`);
        if (!note?.classList.contains(ERROR) || note.style.display === 'none') {
            return;
        }
        const id = REFUSED.exec(note.textContent)?.[1];
        const columns = columnsOf(page);
        const found = [...page.querySelectorAll(ROWS)]
            .map((row) => rowOf(row, columns))
            .find((row) => id !== undefined && row.id === id);
        return found?.users > 0 ? found : undefined;
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the files of one content script entry share their rules through the global object
    globalThis.sfmcUxToolsSetupDeleteRule = { tickedOf, heldTicksOf, isDeleteQuestion, refusedOf };
})();
