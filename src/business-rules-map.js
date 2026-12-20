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

    // the texts in the language of the user, from text.js. They are looked up when they are read,
    // not here: this script runs before the language is known
    const { t } = globalThis.sfmcUxToolsText ?? { t: (english) => english };
    const described = () => t('Marketing Cloud’s own description of the rule');
    const foundInQuality = () =>
        t(
            'Marketing Cloud’s own description of the rule asks for a number; on a live account, that number was in quality while data was 1',
        );
    const seenLive = () => t('values seen on a live account');

    /**
     * Makes an entry whose texts are looked up each time they are read.
     *
     * @param {string|undefined} reads how to read the values of the rule
     * @param {Object.<string, function(): unknown>} texts what gives each field that holds text
     * @returns {object} the entry
     */
    function entry(reads, texts) {
        const made = reads ? { reads } : {};
        for (const [field, get] of Object.entries(texts)) {
            Object.defineProperty(made, field, { enumerable: true, get });
        }
        return made;
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsBusinessRuleMap = {
        BUSINESS_UNIT_LIMIT: entry('limit', {
            unit: () => t('business units'),
            note: () =>
                t(
                    'The number of business units allowed is in quality, not in data. A quality of 0 means the parent account alone, without business units.',
                ),
            source: described,
        }),
        AvailableProfileAttributes: entry('count', {
            unit: () => t('profile attributes'),
            note: () =>
                t(
                    'Works together with the rule PROFILE_ACCESS. Profile attributes are sold in blocks of ten.',
                ),
            source: described,
        }),
        ASYNCAPI_PERMISSION_CHECK: entry('choice', {
            values: () => ({
                0: t('Off'),
                1: t('Log everything'),
                2: t('Log failures'),
                3: t('Log failures and enforce'),
                4: t('Enforce only'),
            }),
            source: described,
        }),
        ForwardToAFriend: entry('choice', {
            values: () => ({ 0: t('Off'), 1: t('On'), 2: t('On, enhanced (Subs04 only)') }),
            source: described,
        }),
        WrapHttpGetUrls: entry('limit', {
            unit: () => t('HTTPGet calls per email'),
            source: foundInQuality,
        }),
        TRIGGERED_SEND_SUBSCRIBER_ERROR_THRESHOLD: entry('limit', {
            unit: () => t('subscriber errors in a row before a triggered send stops'),
            source: foundInQuality,
        }),
        SFTPMaxUsers: entry('limit', {
            unit: () => t('FTP users'),
            source: foundInQuality,
        }),
        DISABLE_APPROVALS_FEATURES: entry('switch', {
            note: () =>
                t(
                    'The name says “disable”, but Marketing Cloud’s description says the rule enables the approval features. It is not confirmed which of the two On means.',
                ),
            source: () =>
                t('the name and the description of the rule, which contradict each other'),
        }),
        MultiUserConnect: entry(undefined, {
            note: () =>
                t(
                    'Marketing Cloud’s description only says that the rule allows more than 5 users. data can hold larger numbers, likely the number of users allowed; that is not confirmed.',
                ),
            source: seenLive,
        }),
        Surveys: entry(undefined, {
            note: () =>
                t(
                    'Marketing Cloud’s description reads like a switch, but data can hold numbers above 1, whose meaning is not known.',
                ),
            source: seenLive,
        }),
        LIBRARY_UPLOAD_METHOD: entry(undefined, {
            note: () =>
                t(
                    'data picks where uploaded images and documents are stored; what each number means is not documented.',
                ),
            source: described,
        }),
    };
})();
