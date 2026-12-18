/*
 * SFMC UX Tools — demo page of the panel "Business Rules & Settings": answers the request the panel makes to
 * Marketing Cloud's API with made-up values, so that the built script runs on a plain page. No
 * request leaves the page. The rule names are those the extension has notes on, and each
 * description is Marketing Cloud's own text for that rule, as its API sends it. The values and
 * dates are made up for the pictures of the README.
 */
(() => {
    'use strict';

    const API = '/cloud/fuelapi/internal/v1/access/businessrules';
    // where the page passes calls on to the business units of the account, and the one the demo
    // is in, as the API hands it out
    const ACCOUNTS = '/cloud/fuelapi/platform-internal/v1/accounts';
    const UNIT = {
        accountId: 100_000_001,
        name: 'Demo Business Unit',
        accountType: 'ENTERPRISE_2',
        hasAccess: true,
    };

    /**
     * A rule as the API has it.
     *
     * @param {string} name the rule's name
     * @param {number} data its value
     * @param {number} dataDefault the default value
     * @param {string} description what it does
     * @param {string} modifiedDate when it was last changed
     * @param {string} [quality] its second value
     * @param {string} [qualityDefault] the default second value
     * @returns {object} the rule
     */
    const rule = (name, data, dataDefault, description, modifiedDate, quality, qualityDefault) => ({
        name,
        data,
        dataDefault,
        quality,
        qualityDefault,
        description,
        modifiedDate,
    });

    const RULES = [
        rule(
            'SFTPMaxUsers',
            1,
            1,
            'Configure Maximum FTP users allowed per account',
            '2026-03-12T08:00:00Z',
            '10',
            '10',
        ),
        rule(
            'WrapHttpGetUrls',
            1,
            0,
            'Enables wrapping and tracking of links in HTTPGet content. Enter the maximum number of HTTPGet commands that are allowed in each email (normally 1). The maximum that is recommended for this setting is 100.  Greater than than adversely affect email send performance.',
            '2026-05-04T08:00:00Z',
            '5',
            '',
        ),
        rule(
            'BUSINESS_UNIT_LIMIT',
            1,
            0,
            'When "On", Quality value specifies the maximum number of business units allowed by an Enterprise 2.0 account. A Quality value of 0 indicates a single Enterprise 2.0 parent account with no business units. A Quality value > 0 denotes the upper limit of business units allowed. There is no limit on the number of Business Units if BR is off, or if on with empty quality value.',
            '2026-02-18T08:00:00Z',
            '25',
            '0',
        ),
        rule(
            'ForwardToAFriend',
            2,
            0,
            'Enables the forward to a friend feature for HTML Paste. Specify a value of 2 for enhanced functionality (Subs04 only).',
            '2025-11-02T08:00:00Z',
        ),
        rule(
            'LIBRARY_UPLOAD_METHOD',
            2,
            2,
            'The data field for this BR determines where an uploaded image or document will be stored.',
            '2026-07-21T08:00:00Z',
        ),
    ];

    // `?compared` on the address: comparisons of all business units, as if a run had read them
    // in this tab; made-up business units, settings and addresses (from the ranges kept for
    // documentation)
    if (new URLSearchParams(location.search).has('compared')) {
        const units = [
            { mid: '100000001', name: 'Demo Business Unit', type: 'ENTERPRISE_2' },
            { mid: '100000002', name: 'Demo Brand North' },
            { mid: '100000003', name: 'Demo Brand South' },
            { mid: '100000004', name: 'Demo Testing' },
        ];
        const at = '2026-12-10T09:30:00Z';
        const common = {
            at,
            enterprise: '100000001',
            start: '100000001',
            units,
            failed: [],
            isHome: true,
        };
        const values = (changes) =>
            Object.fromEntries(
                RULES.map((one) => [
                    one.name,
                    {
                        data: one.data,
                        quality: one.quality,
                        dataDefault: one.dataDefault,
                        qualityDefault: one.qualityDefault,
                        ...changes[one.name],
                    },
                ]),
            );
        const rules = {
            ...common,
            results: {
                100000001: values({}),
                100000002: values({}),
                100000003: values({ WrapHttpGetUrls: { quality: '10' } }),
                100000004: values({ ForwardToAFriend: { data: 0 } }),
            },
            descriptions: Object.fromEntries(RULES.map((one) => [one.name, one.description])),
        };
        const row = (key, label, value) => ({ key, label, value });
        const settings = (timeout, lockout, source, minimum, zone = '(GMT+01:00) Demo Time') => ({
            sections: [
                {
                    id: 'SubHeaderSection',
                    title: 'Session Settings',
                    rows: [
                        row('lblSessionTimeout', 'Session Timeout', timeout),
                        row(
                            'lblRequireSecureConnections',
                            'Require Secure Connections (https)',
                            'Yes',
                        ),
                    ],
                },
                {
                    id: 'LoginSection',
                    title: 'Username and Logins',
                    rows: [
                        row('lblLoginExpires', 'Login Expires After Inactivity', 'Never Expires'),
                        row('lblInvalidLogins', 'Invalid Logins Before Lockout', lockout),
                        row(
                            'lblMemberIpWhitelistSource',
                            'IP Allowlisting List Source',
                            source
                                ? 'Defined at Business Unit level'
                                : 'Defined at Enterprise level',
                        ),
                    ],
                },
                {
                    id: 'PasswordSection',
                    title: 'Password Policies',
                    rows: [row('lblMinimumPasswordLength', 'Minimum Password Length', minimum)],
                },
                {
                    id: 'account-SubHeaderSection',
                    title: 'General Settings',
                    rows: [
                        row(
                            'lblEmailReplyAddress',
                            'Email Reply Address',
                            'reply@example.com (Verified)',
                        ),
                        row('lblTimeZone', 'Time Zone', zone),
                    ],
                },
            ],
            allowlist: { entries: source ?? [], total: source?.length ?? 0 },
        });
        const entry = (start, end, description) => ({ start, end, description, source: 'Any' });
        const security = {
            ...common,
            results: {
                100000001: settings('2 hours', '3', undefined, '8 characters'),
                100000002: settings(
                    '2 hours',
                    '3',
                    [
                        entry('192.0.2.0', '192.0.2.255', 'Demo office'),
                        entry('198.51.100.10', '198.51.100.10', 'Demo VPN'),
                    ],
                    '8 characters',
                ),
                100000003: settings(
                    '30 minutes',
                    '5',
                    undefined,
                    '8 characters',
                    '(GMT-05:00) Demo Time',
                ),
                100000004: settings('2 hours', '3', [], '12 characters'),
            },
        };
        sessionStorage.setItem('sfmcUxToolsRulesCompared', JSON.stringify(rules));
        sessionStorage.setItem('sfmcUxToolsSecurityCompared', JSON.stringify(security));
    }

    const passOn = fetch;
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the panel's script asks the page's fetch
    globalThis.fetch = async (url, options = {}) => {
        const address = String(url);
        // the business unit the user is in, and the account's list of them (deep-link-shell.js)
        if (address.startsWith(ACCOUNTS)) {
            return Response.json(
                address.startsWith(`${ACCOUNTS}/@current`) ? UNIT : { count: 1, items: [UNIT] },
            );
        }
        return address.endsWith(API)
            ? Response.json(Object.fromEntries(RULES.map((one) => [one.name, one])))
            : passOn(url, options);
    };
})();
