/*
 * SFMC UX Tools — demo page of Setup > Installed Packages: draws the list of packages the way the
 * built script looks for it, and answers the request that script makes for the exact times
 * (InstalledPackagesService/LoadInstalledPackages) with made-up packages. No request leaves the
 * page; every name and id below is invented for the pictures of the README.
 */
(() => {
    'use strict';

    const DATA_URL = '/Content/Administration/InstalledPackagesService/LoadInstalledPackages';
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

    // name, type, what the list shows as last auth call and as expiry, and the exact times
    const PACKAGES = [
        {
            name: 'Demo Data Sync',
            type: 'Server-to-Server',
            lastUse: ['2 days ago', '2026-11-18T08:12:00.000'],
            secret: ['8/1/2027', '2027-08-01T00:00:00.000'],
        },
        {
            name: 'Demo Newsletter Signup',
            type: 'Web App',
            lastUse: ['N/A', '2026-09-15T14:05:00.000'],
            secret: ['1/25/2027', '2027-01-25T00:00:00.000'],
        },
        {
            name: 'Demo Reporting Export',
            type: 'Server-to-Server',
            lastUse: ['8 months ago', '2026-03-02T06:40:00.000'],
            secret: ['11/28/2026', '2026-11-28T00:00:00.000'],
        },
        {
            name: 'Demo Legacy Import',
            type: 'Server-to-Server',
            lastUse: ['1 year ago', '2025-10-02T09:00:00.000'],
            secret: ['expired 2 months ago', '2026-09-10T00:00:00.000'],
        },
        {
            name: 'Demo Mobile Companion',
            type: 'Public App',
            lastUse: ['N/A', '2026-11-13T19:45:00.000'],
            secret: ['N/A', null],
        },
        {
            name: 'Demo Survey Connector',
            type: 'Server-to-Server',
            lastUse: ['N/A', null],
            secret: ['6/30/2027', '2027-06-30T00:00:00.000'],
        },
    ];
    const id = (index) => `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`;

    const realFetch = fetch;
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the built script asks the page's fetch
    globalThis.fetch = async (url, ...rest) => {
        if (String(url) !== DATA_URL) {
            return realFetch(url, ...rest);
        }
        const PackageData = PACKAGES.map((entry, index) => ({
            PackageId: id(index),
            Name: entry.name,
            LastAuthCallUTC: entry.lastUse[1],
            SecretExpirationUTC: entry.secret[1],
            Secrets: [],
        }));
        return Response.json({ PackageData });
    };

    const COLUMNS = [
        'Name',
        'Description',
        'Component Type',
        'Last Auth Call',
        'Created By',
        'Client Secret Expires',
    ];

    /**
     * A cell with its text in an element of its own, as the list has it.
     *
     * @param {string|Node} content the text, or an element
     * @returns {HTMLTableCellElement} the cell
     */
    function cell(content) {
        const td = document.createElement('td');
        const text = document.createElement('div');
        text.append(content);
        td.append(text);
        return td;
    }

    document.addEventListener('DOMContentLoaded', () => {
        const table = document.querySelector('table.mc-packages--package-list_table');
        const head = table.createTHead().insertRow();
        for (const label of COLUMNS) {
            const th = document.createElement('th');
            th.setAttribute('aria-label', label);
            const link = document.createElement('a');
            link.href = '#';
            link.textContent = label;
            th.append(link);
            head.append(th);
        }
        const body = table.createTBody();
        for (const [index, entry] of PACKAGES.entries()) {
            const row = body.insertRow();
            const name = document.createElement('a');
            name.href = `#/packages/${id(index)}`;
            name.textContent = entry.name;
            row.append(
                cell(name),
                cell('Made-up package'),
                cell(entry.type),
                cell(entry.lastUse[0]),
                cell('Alex Example'),
                cell(entry.secret[0]),
            );
        }
    });
})();
