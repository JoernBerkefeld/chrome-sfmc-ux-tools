/*
 * SFMC UX Tools — demo page of Setup > Users: a classic grid (window.grid1) with made-up users,
 * drawn the way the built script reads it: its columns and data, and one row grid1_row_<n> for
 * each record. Every name and address below is invented for the pictures of the README.
 */
(() => {
    'use strict';

    // the bubbles follow the current time; the demo's clock starts at the same time on every run
    const NOW = Date.parse('2026-11-20T10:30:00Z');

    const RealDate = Date;
    const shift = NOW - RealDate.now();
    /**
     * A clock that runs from NOW on; dates that are given are taken as they are.
     */
    class DemoDate extends RealDate {
        /**
         * @returns {number} the current time of the demo
         */
        static now() {
            return super.now() + shift;
        }

        /**
         * @param {...unknown} parts what a date is made of; nothing for the current time
         */
        constructor(...parts) {
            super(...(parts.length > 0 ? parts : [RealDate.now() + shift]));
        }
    }
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the built script reads the clock of the page
    globalThis.Date = DemoDate;

    // the grid's columns; the first one is hidden and has no cell
    const COLUMNS = [
        { DataField: 'UserID', HeadingText: 'ID', Visible: false },
        { DataField: 'Name', HeadingText: 'Name' },
        { DataField: 'UserName', HeadingText: 'User Name' },
        { DataField: 'Email', HeadingText: 'Email' },
        { DataField: 'LastSuccessfulLogin', HeadingText: 'Last Login' },
        { DataField: 'MFAState', HeadingText: 'MFA' },
        { DataField: 'ActiveFlag', HeadingText: 'Status' },
    ];

    /**
     * A user as the grid's data has it.
     *
     * @param {number} index its place in the list
     * @param {string} name first and last name
     * @param {string} lastLogin the last login, in UTC
     * @param {string} mfa Enrolled or Not Enrolled
     * @param {string} status Enabled or Disabled
     * @returns {Array} the record
     */
    function user(index, name, lastLogin, mfa, status) {
        const login = name.toLowerCase().replace(' ', '.');
        const date = new Date(lastLogin);
        // the list writes the date in the user's own format
        const shown = date.toLocaleString('en-US', {
            dateStyle: 'short',
            timeStyle: 'short',
            timeZone: 'UTC',
        });
        return [index + 1, name, login, `${login}@example.com`, [date, shown], mfa, status];
    }

    const DATA = [
        ['Alex Example', '2026-11-18T08:12:00Z', 'Enrolled', 'Enabled'],
        ['Sam Sample', '2026-07-05T15:40:00Z', 'Enrolled', 'Enabled'],
        ['Kim Placeholder', '2026-02-10T09:05:00Z', 'Not Enrolled', 'Enabled'],
        ['Robin Demo', '2025-12-01T11:30:00Z', 'Not Enrolled', 'Disabled'],
        ['Jamie Test', '2026-10-30T13:20:00Z', 'Not Enrolled', 'Enabled'],
        ['Casey Sample', '2026-04-22T07:55:00Z', 'Enrolled', 'Enabled'],
    ].map((entry, index) => user(index, ...entry));

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- where the built script finds the grid
    globalThis.grid1 = { Table: { Columns: COLUMNS }, Data: DATA };

    document.addEventListener('DOMContentLoaded', () => {
        const table = document.querySelector('#grid1');
        const head = table.createTHead().insertRow();
        const shownColumns = COLUMNS.filter((column) => column.Visible !== false);
        for (const column of shownColumns) {
            const th = document.createElement('th');
            th.textContent = column.HeadingText;
            head.append(th);
        }
        const body = table.createTBody();
        for (const [index, record] of DATA.entries()) {
            const row = body.insertRow();
            row.id = `grid1_row_${index}`;
            for (const column of shownColumns) {
                const value = record[COLUMNS.indexOf(column)];
                const td = row.insertCell();
                // the grid's own text box, with the width of its column
                const text = document.createElement('div');
                text.style.width = '100%';
                text.style.padding = '0';
                text.textContent = Array.isArray(value) ? value[1] : String(value);
                td.append(text);
            }
        }
    });
})();
