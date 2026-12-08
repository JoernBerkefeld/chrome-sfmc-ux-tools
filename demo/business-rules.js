/*
 * SFMC UX Tools — demo page of the panel "Business Rules": answers the request the panel makes to
 * Marketing Cloud's API with made-up values, so that the built script runs on a plain page. No
 * request leaves the page. The rule names are those the extension has notes on, and each
 * description is Marketing Cloud's own text for that rule, as its API sends it. The values and
 * dates are made up for the pictures of the README.
 */
(() => {
    'use strict';

    const API = '/cloud/fuelapi/internal/v1/access/businessrules';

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

    const passOn = fetch;
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the panel's script asks the page's fetch
    globalThis.fetch = async (url, options = {}) =>
        String(url).endsWith(API)
            ? Response.json(Object.fromEntries(RULES.map((one) => [one.name, one])))
            : passOn(url, options);
})();
