/*
 * SFMC UX Tools — what is known about some of Marketing Cloud's business rules.
 *
 * Marketing Cloud hands out each business rule with two values, data (a number) and quality
 * (text), and a description of its own. Most rules are switches: data 0 is off, 1 is on. Some
 * keep a number or a text in quality instead, or use data for a count or a choice, and the
 * description does not always say so, or says something else. This list says how to read those
 * rules, and why it is believed: every entry names its source. A rule that is not listed here is
 * read as a switch when data is 0 or 1 and quality is empty; otherwise, and always for a rule
 * listed with a note only, it is shown with its raw values and marked as not decoded.
 *
 * Fields of an entry, by the rule's name as Marketing Cloud spells it (compared without case):
 * - reads: how to read its values
 *   - 'count': data is a number of something (unit)
 *   - 'limit': data switches it on or off, quality holds a number of something (unit)
 *   - 'choice': data picks one of values
 *   - 'switch': data 0 is off, 1 is on
 *   - none: not decoded; the entry only adds a note
 * - unit: what a count or limit counts
 * - values: the meaning of each number of a choice
 * - note: what to know beside Marketing Cloud's own description, which is always shown as well
 * - source: where the reading or the note comes from
 */
(() => {
    'use strict';

    const DESCRIBED = 'Marketing Cloud’s own description of the rule';
    const FOUND_IN_QUALITY =
        'Marketing Cloud’s own description of the rule asks for a number; on a live account, that number was in quality while data was 1';

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsBusinessRuleMap = {
        BUSINESS_UNIT_LIMIT: {
            reads: 'limit',
            unit: 'business units',
            note: 'The number of business units allowed is in quality, not in data. A quality of 0 means the parent account alone, without business units.',
            source: DESCRIBED,
        },
        AvailableProfileAttributes: {
            reads: 'count',
            unit: 'profile attributes',
            note: 'Works together with the rule PROFILE_ACCESS. Profile attributes are sold in blocks of ten.',
            source: DESCRIBED,
        },
        ASYNCAPI_PERMISSION_CHECK: {
            reads: 'choice',
            values: {
                0: 'Off',
                1: 'Log everything',
                2: 'Log failures',
                3: 'Log failures and enforce',
                4: 'Enforce only',
            },
            source: DESCRIBED,
        },
        ForwardToAFriend: {
            reads: 'choice',
            values: { 0: 'Off', 1: 'On', 2: 'On, enhanced (Subs04 only)' },
            source: DESCRIBED,
        },
        WrapHttpGetUrls: {
            reads: 'limit',
            unit: 'HTTPGet calls per email',
            source: FOUND_IN_QUALITY,
        },
        TRIGGERED_SEND_SUBSCRIBER_ERROR_THRESHOLD: {
            reads: 'limit',
            unit: 'subscriber errors in a row before a triggered send stops',
            source: FOUND_IN_QUALITY,
        },
        SFTPMaxUsers: {
            reads: 'limit',
            unit: 'FTP users',
            source: FOUND_IN_QUALITY,
        },
        DISABLE_APPROVALS_FEATURES: {
            reads: 'switch',
            note: 'The name says “disable”, but Marketing Cloud’s description says the rule enables the approval features. It is not confirmed which of the two On means.',
            source: 'the name and the description of the rule, which contradict each other',
        },
        MultiUserConnect: {
            note: 'Marketing Cloud’s description only says that the rule allows more than 5 users. data can hold larger numbers, likely the number of users allowed; that is not confirmed.',
            source: 'values seen on a live account',
        },
        Surveys: {
            note: 'Marketing Cloud’s description reads like a switch, but data can hold numbers above 1, whose meaning is not known.',
            source: 'values seen on a live account',
        },
        LIBRARY_UPLOAD_METHOD: {
            note: 'data picks where uploaded images and documents are stored; what each number means is not documented.',
            source: DESCRIBED,
        },
    };
})();
