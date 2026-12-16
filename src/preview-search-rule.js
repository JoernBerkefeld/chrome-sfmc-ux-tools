/*
 * SFMC UX Tools — the rules behind the search on every field in the picker of Preview and Test,
 * in Content Builder: which requests of the picker read a data extension, which rows of the
 * picker's own route make a page with the newest rows first, and which rows of the picker's own
 * route are the rows another route found.
 *
 * Nothing here touches the page; preview-search.js, which is loaded after this file, does.
 */
(() => {
    'use strict';

    // the picker's route for the rows of a data extension, and for its fields
    const ROWS = /^(.*\/fuelapi\/)data-internal\/v1\/customObjectData\/([^/]+)\/?$/i;
    const FIELDS = /^(.*\/fuelapi\/)internal\/v1\/customobjects\/([^/]+)\/fields\/?$/i;
    // the field of each row that holds its row number
    const ROW_NUMBER = 'customObjectKey';

    /**
     * Reads a whole number of an address.
     *
     * @param {URL} address address of a request
     * @param {string} name name of the parameter
     * @returns {number} the number; 1 where the address has none
     */
    function wholeNumber(address, name) {
        const value = Number(address.searchParams.get(name));
        return Number.isSafeInteger(value) && value > 0 ? value : 1;
    }

    /**
     * Reads a request of the picker.
     *
     * @param {string} method method of the request
     * @param {string} url address of the request
     * @param {string} base address of the page
     * @returns {{kind: 'fields', id: string, prefix: string, address: URL} | {kind: 'rows', id: string, objectId: string, prefix: string, page: number, size: number, search: string, address: URL} | null} the fields of a data extension, or a page of its rows; null for any other request
     */
    function readPickerRequest(method, url, base) {
        if (method.toUpperCase() !== 'GET') {
            return null;
        }
        const address = new URL(url, base);
        const fields = FIELDS.exec(address.pathname);
        if (fields) {
            return { kind: 'fields', id: fields[2].toLowerCase(), prefix: fields[1], address };
        }
        const rows = ROWS.exec(address.pathname);
        if (!rows) {
            return null;
        }
        return {
            kind: 'rows',
            id: rows[2].toLowerCase(),
            objectId: rows[2],
            prefix: rows[1],
            page: wholeNumber(address, '$page'),
            size: wholeNumber(address, '$pagesize'),
            search: address.searchParams.get('$search') ?? '',
            address,
        };
    }

    /**
     * Tells which rows of the picker's own route, which lists the oldest row first, make a page
     * that lists the newest row first.
     *
     * @param {number} count number of rows
     * @param {number} page page wanted, counted from 1
     * @param {number} size rows per page of the picker's own route
     * @returns {{pages: number[], from: number, to: number}} the pages of the picker's own route to read, and which of their rows, put one after the other, make the page; it is then listed from its end
     */
    function newestPage(count, page, size) {
        const last = count - 1 - (page - 1) * size;
        if (last < 0) {
            return { pages: [], from: 0, to: 0 };
        }
        const first = Math.max(0, count - page * size);
        const firstPage = Math.floor(first / size) + 1;
        const lastPage = Math.floor(last / size) + 1;
        const pages = [];
        for (let number = firstPage; number <= lastPage; number++) {
            pages.push(number);
        }
        const skipped = (firstPage - 1) * size;
        return { pages, from: first - skipped, to: last - skipped + 1 };
    }

    /**
     * Reads the values of a row by the lower case name of their field.
     *
     * @param {object} row row of the picker's own route, or keys and values of a row of the public route
     * @returns {Map.<string, string>} its values as text, without the row number
     */
    function valuesOf(row) {
        const values = new Map();
        for (const [name, value] of Object.entries(row)) {
            if (name !== ROW_NUMBER) {
                values.set(
                    name.toLowerCase(),
                    value === null || value === undefined ? '' : String(value),
                );
            }
        }
        return values;
    }

    /**
     * Tells the value of a field in a row of the public route.
     *
     * @param {{keys?: object, values?: object}} hit row of the public route
     * @param {string} name name of the field
     * @returns {string} its value as text; empty where the row has none
     */
    function valueOf(hit, name) {
        return valuesOf({ ...hit.keys, ...hit.values }).get(name.toLowerCase()) ?? '';
    }

    /**
     * Finds the rows of the picker's own route that are the rows the public route found. Both
     * routes write the values the same way. Where the data extension has primary key fields, those
     * tell the rows apart; otherwise all fields do. Each row of the picker stands for one row found.
     *
     * @param {{keys?: object, values?: object}[]} found rows of the public route
     * @param {object[]} rows rows of the picker's own route
     * @param {string[]} keys names of the primary key fields; none where it has none
     * @returns {(object | null)[]} for each row found, its row of the picker; null where none is known
     */
    function matchRows(found, rows, keys) {
        const wanted = keys.map((name) => name.toLowerCase());
        const free = rows.map((row) => ({ row, values: valuesOf(row) }));
        return found.map((hit) => {
            const values = valuesOf({ ...hit.keys, ...hit.values });
            const names = wanted.length > 0 ? wanted : values.keys().toArray();
            const index = free.findIndex((candidate) =>
                names.every((name) => candidate.values.get(name) === values.get(name)),
            );
            return index === -1 ? null : free.splice(index, 1)[0].row;
        });
    }

    /**
     * Orders rows of the picker's own route by their row number, the newest first.
     *
     * @param {object[]} rows rows of the picker's own route
     * @returns {object[]} the same rows, the highest row number first
     */
    function newestFirst(rows) {
        return rows.toSorted(
            (first, second) => Number(second[ROW_NUMBER]) - Number(first[ROW_NUMBER]),
        );
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsPreviewSearch = {
        readPickerRequest,
        newestPage,
        valueOf,
        matchRows,
        newestFirst,
    };
})();
