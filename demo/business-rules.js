/*
 * SFMC UX Tools — demo page of the panel "Business Rules": answers the request the panel makes to
 * Marketing Cloud's API with made-up values, so that the built script runs on a plain page. No
 * request leaves the page. The rule names are those the extension has notes on; every value,
 * date and description below is invented for the pictures of the README and only follows the
 * shape of the API's answer.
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
            'Number of FTP users allowed.',
            '2026-03-12T08:00:00Z',
            '5',
            '5',
        ),
        rule(
            'WrapHttpGetUrls',
            1,
            1,
            'Number of HTTPGet calls allowed in one email.',
            '2026-05-04T08:00:00Z',
            '10',
            '5',
        ),
        rule(
            'BUSINESS_UNIT_LIMIT',
            1,
            1,
            'Limits the number of business units.',
            '2026-02-18T08:00:00Z',
            '25',
            '0',
        ),
        rule(
            'ForwardToAFriend',
            2,
            1,
            'Lets subscribers forward an email to a friend.',
            '2025-11-02T08:00:00Z',
        ),
        rule(
            'LIBRARY_UPLOAD_METHOD',
            2,
            0,
            'Where uploaded files are stored.',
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
