/*
 * SFMC UX Tools — demo page of the panel "Audit Trail": answers the requests the panel makes to
 * Marketing Cloud's API with made-up changes and sign-ins, so that the built script runs on a
 * plain page. No request leaves the page; every name, business unit and address below is
 * invented for the pictures of the README (the addresses come from the ranges kept for
 * documentation) and only follows the shape of the API's answers.
 */
(() => {
    'use strict';

    const API = '/cloud/fuelapi/data/v1/audit/';
    // where the page passes calls on to the business units of the account, and the one the demo
    // is in: the top one, as the API hands it out
    const ACCOUNTS = '/cloud/fuelapi/platform-internal/v1/accounts';
    const UNIT = {
        accountId: 100_000_001,
        name: 'Demo Business Unit',
        accountType: 'ENTERPRISE_2',
        hasAccess: true,
    };
    // the panel shows the last days up to today; the demo's clock starts at the same time on
    // every run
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
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the panel's script reads the clock of the page
    globalThis.Date = DemoDate;

    const PEOPLE = [
        { id: 11, employeeName: 'Alex Example', userName: 'alex.example' },
        { id: 12, employeeName: 'Sam Sample', userName: 'sam.sample' },
        { id: 13, employeeName: 'Kim Placeholder', userName: 'kim.placeholder' },
        { id: 14, employeeName: 'Robin Demo', userName: 'robin.demo' },
    ];
    const UNITS = [100_000_001, 100_000_002];
    let next = 1;

    /**
     * A part of an event as the API hands it out, with an id and a name.
     *
     * @param {string} name the name
     * @returns {object} the part
     */
    const part = (name) => ({ id: name.length, name });

    /**
     * A change as the API has it.
     *
     * @param {string} when time, in UTC
     * @param {number} who index into PEOPLE
     * @param {string} operation what was done
     * @param {string} type type of the object
     * @param {string} object name of the object
     * @param {number} [unit] index into UNITS
     * @returns {object} the event
     */
    const change = (when, who, operation, type, object, unit = 0) => ({
        id: next++,
        createdDate: `2026-11-${when}`,
        memberId: UNITS[unit],
        enterpriseId: UNITS[0],
        employee: PEOPLE[who],
        objectType: part(type),
        operation: part(operation),
        object: part(object),
        transactionId: `demo-${next}`,
    });

    /**
     * A sign-in or sign-out as the API has it.
     *
     * @param {string} when time, in UTC
     * @param {number} who index into PEOPLE
     * @param {string} type what happened
     * @param {string} status how it went
     * @param {string} source where it came from
     * @param {string} address IP address, from the ranges kept for documentation
     * @returns {object} the event
     */
    const signIn = (when, who, type, status, source, address) => ({
        id: next++,
        createdDate: `2026-11-${when}`,
        memberId: UNITS[0],
        enterpriseId: UNITS[0],
        employee: PEOPLE[who],
        eventType: part(type),
        loginStatus: part(status),
        eventSource: part(source),
        ipAddress: address,
    });

    const EVENTS = {
        auditEvents: [
            change('20T09:58:12', 0, 'Create', 'Role', 'Content Editors'),
            change('20T09:41:37', 0, 'EditPermissions', 'Role', 'Content Editors'),
            change('19T16:22:05', 1, 'ManageRoles', 'AccountUser', 'kim.placeholder'),
            change('19T15:03:48', 1, 'Create', 'AccountUser', 'robin.demo', 1),
            change('18T11:47:30', 0, 'ManageBusinessUnit', 'MemberEmployee', 'sam.sample', 1),
            change('17T14:15:59', 2, 'EditPermissions', 'Role', 'Campaign Reviewers', 1),
            change('14T10:09:21', 1, 'ManageRoles', 'AccountUser', 'alex.example'),
            change('12T08:36:44', 0, 'Create', 'Role', 'Campaign Reviewers', 1),
        ],
        securityEvents: [
            signIn(
                '20T10:21:09',
                0,
                'Login Attempted',
                'Successful',
                'Application UI From Hub',
                '192.0.2.10',
            ),
            signIn(
                '20T09:12:47',
                3,
                'Login Attempted',
                'Failed',
                'Application UI From Hub',
                '198.51.100.23',
            ),
            signIn(
                '20T09:11:58',
                3,
                'Login Attempted',
                'Successful',
                'Application UI From Hub',
                '198.51.100.23',
            ),
            signIn(
                '20T08:02:33',
                1,
                'Request Authorization Code',
                'Successful',
                'Hub CAS',
                '203.0.113.5',
            ),
            signIn(
                '19T17:45:10',
                2,
                'Logout',
                'Successful',
                'Application UI From Hub',
                '192.0.2.44',
            ),
            signIn(
                '19T13:30:26',
                2,
                'Login Attempted',
                'Successful',
                'Application UI From Hub',
                '192.0.2.44',
            ),
            signIn('19T07:55:01', 1, 'Login Attempted', 'Successful', 'Hub CAS', '203.0.113.5'),
            signIn(
                '18T16:18:39',
                0,
                'Logout',
                'Successful',
                'Application UI From Hub',
                '192.0.2.10',
            ),
        ],
    };

    // the page's own requests go on as they are; those to the API never leave the page
    const passOn = fetch;
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the panel's script asks the page's fetch
    globalThis.fetch = async (url, options = {}) => {
        const address = String(url);
        // the business unit the demo is in: the top one, which lists the events of all
        if (address.endsWith('/cloud/fuelapi/platform/v1/tokenContext')) {
            return Response.json({
                organization: { id: 100000001 },
                enterprise: { id: 100000001 },
            });
        }
        // the business unit the user is in, and the account's list of them (deep-link-shell.js)
        if (address.startsWith(ACCOUNTS)) {
            return Response.json(
                address.startsWith(`${ACCOUNTS}/@current`) ? UNIT : { count: 1, items: [UNIT] },
            );
        }
        if (!address.startsWith(API)) {
            return passOn(url, options);
        }
        const [path, query = ''] = address.slice(API.length).split('?', 2);
        const parameters = new URLSearchParams(query);
        const start = Date.parse(parameters.get('startdate'));
        const end = Date.parse(parameters.get('enddate'));
        // only the events of the chosen days, as the API hands them out
        const items = EVENTS[path]?.filter((event) => {
            const at = Date.parse(event.createdDate);
            return at >= start && at <= end;
        });
        return items
            ? Response.json({ page: 1, pageSize: 50, count: items.length, items })
            : Response.json({ message: 'Not part of the demo' }, { status: 404 });
    };
})();
