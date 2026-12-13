/*
 * SFMC UX Tools — saves a table as a CSV file, for the panels of the extension on the Marketing
 * Cloud page (Audit Trail, Business Rules).
 *
 * Every field is put in quotes. A value that a spreadsheet would take for a formula gets an
 * apostrophe in front, so that opening the file runs nothing. The file starts with the mark that
 * tells spreadsheets it is UTF-8, for names with accents, and its lines end in CR LF.
 */
(() => {
    'use strict';

    // tells a spreadsheet that the file is UTF-8
    const BYTE_ORDER_MARK = '\u{FEFF}';

    /**
     * One value as a field of a CSV file.
     *
     * @param {string} value the value
     * @returns {string} the field, in quotes
     */
    function field(value) {
        const safe = /^[=+\-@\t\r]/u.test(value) ? `'${value}` : value;
        return `"${safe.replaceAll('"', '""')}"`;
    }

    /**
     * Hands a table to the browser as a CSV file, which it saves like any download.
     *
     * @param {string} name the name of the file
     * @param {{title: string, value: function(object): string}[]} columns the columns, in order
     * @param {object[]} rows the rows, each read by every column
     */
    function save(name, columns, rows) {
        const table = [columns.map((column) => field(column.title)).join(',')];
        for (const row of rows) {
            table.push(columns.map((column) => field(String(column.value(row)))).join(','));
        }
        const file = new Blob([`${BYTE_ORDER_MARK}${table.join('\r\n')}\r\n`], {
            type: 'text/csv;charset=utf-8',
        });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file);
        link.download = name;
        link.click();
        URL.revokeObjectURL(link.href);
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsCsv = { field, save };
})();
