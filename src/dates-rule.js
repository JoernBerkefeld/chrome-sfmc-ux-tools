/*
 * SFMC UX Tools — which pages of Marketing Cloud show dates in another zone or another way than the
 * signed-in user's, and what each of those dates should be. dates-show.js writes them.
 *
 * Nothing here changes a page. There are two kinds of pages:
 * - The time is wrong, or is right for some users only. The date is then written from the raw value
 *   of the page's own request, found by the id of the item. The text must also be what Marketing
 *   Cloud makes of that raw value on that page: this tells the date of creation from that of the
 *   last change, and an id that is there by chance from the item's.
 * - The time is right, and only the way it is written is not the user's. What the clock shows then
 *   stays as it is.
 * Whatever does not fit, or fits twice with two results, is left alone.
 *
 * Seen live (2026-12-14 to 2026-12-17), each with the raw value next to the date shown:
 * - Contact Builder adds the user's distance from UTC of today, whole hours only, to every date,
 *   so that dates of the other half of the year are an hour off.
 * - Email Studio's Recent Items are in the server's time, US Central.
 * - Journey Builder's list of journeys is in the browser's zone.
 * - Automation Studio's activities are in the browser's zone, always the American way.
 * - Automation Studio's history and the page of an automation, CloudPages and MobileConnect show the
 *   user's zone, but always in one way of their own.
 */
(() => {
    'use strict';

    const zones = globalThis.sfmcUxToolsAutomationZones;
    const dates = globalThis.sfmcUxToolsDates;
    const HOUR = 3_600_000;
    const HALF_DAY = 12;
    const CENTURY = 100;
    const AMERICAN = 'en-US';
    const GUID = /[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}/g;
    // a row, as the lists have them; the last is Email Studio's
    const ROW = 'tr, li, [role="row"], .scrollgrid-row';
    const CONTACT_BUILDER = /^\/contactsmeta\/admin\.html$/i;
    const AUTOMATION_STUDIO = /^\/AutomationStudioFuel3\//i;
    // the date on the page of an automation, with whatever is around it
    const NUMERIC = /\b\d{1,2}\/\d{1,2}\/\d{4}\s\d{1,2}:\d{2}\s(?:AM|PM)\b/g;
    // one formatter per language, width and zone: making one is the slow part
    const formatters = new Map();

    /**
     * Contact Builder's way to a date: the user's distance from UTC, cut to whole hours.
     *
     * @param {number} time the point in time
     * @param {{utcOffset?: string}} user the user
     * @returns {{time: number, zone: string}[]} what the clocks show there; nothing if the distance is not known
     */
    function shifted(time, { utcOffset = '' }) {
        const hours = /^[+-]\d{2}/.exec(utcOffset)?.[0];
        return hours ? [{ time: time + Number(hours) * HOUR, zone: 'UTC' }] : [];
    }

    // the pages: where they are, the open item if the route names one, which dates of an item they
    // show, and either "shown", what Marketing Cloud makes of a raw value there, or "form", the
    // one way it writes there. "isLocal": the dates are already written the way of the user
    const PAGES = [
        {
            // the properties of a data extension
            path: CONTACT_BUILDER,
            route: /^#admin\/data-extension\/([^/?]+)\/properties(?:\/|$)/i,
            fields: ['createdDate', 'modifiedDate'],
            shown: shifted,
            isLocal: true,
            isNumeric: true,
        },
        {
            // the list of data extensions; not the records of one
            path: CONTACT_BUILDER,
            route: /^#admin\/(?:data-extensions(?:\/|$)|data-extension\/?$)/i,
            fields: ['modifiedDate'],
            shown: shifted,
            isLocal: true,
            isNumeric: true,
        },
        {
            path: /^\/C12\/Default\.aspx$/i,
            route: /^(?:#overview.*)?$/i,
            fields: ['modifiedDate'],
            // seen in winter only, so with and without daylight saving
            shown: (time) => [
                { time, zone: 'Etc/GMT+6' },
                { time, zone: 'America/Chicago' },
            ],
            isLocal: true,
        },
        {
            // the list of journeys
            host: /^jbinteractions\./,
            fields: ['modifiedDate'],
            shown: (time, user, browserZone) => [{ time, zone: browserZone }],
            isLocal: true,
            isNumeric: true,
        },
        {
            path: AUTOMATION_STUDIO,
            route: /^#Activities/i,
            fields: ['createdDate', 'modifiedDate'],
            shown: (time, { zone }, browserZone) => [
                { time, zone: browserZone },
                { time, zone },
            ],
        },
        {
            path: AUTOMATION_STUDIO,
            route: /^#Instance\/([^/?]+)/i,
            fields: ['createdDate', 'lastSaveDate', 'lastPausedDate'],
            form: 'numeric',
        },
        { path: AUTOMATION_STUDIO, route: /^#History/i, form: 'iso' },
        // the list of CloudPages is a frame of Content Builder, whose own list has no times
        { host: /^content-builder\./, around: /^https:\/\/cloud-pages\./, form: 'short' },
        { path: /^\/MobileConnectFuel3\//i, within: '#messagesGridRepeater', form: 'long' },
    ];

    /**
     * The page of the list above that is open.
     *
     * @param {{hostname: string, pathname: string, hash: string, ancestorOrigins?: ArrayLike.<string>}} address where the frame is
     * @returns {object|undefined} the page; nothing if its dates are none of this script's
     */
    const pageOf = ({ hostname, pathname, hash, ancestorOrigins }) =>
        PAGES.find(
            ({ host, around, path, route }) =>
                (!host || host.test(hostname)) &&
                (!around || around.test(ancestorOrigins?.[0])) &&
                (!path || path.test(pathname)) &&
                (!route || route.test(hash)),
        );

    /**
     * Writes an id so that two spellings of the same one are equal.
     *
     * @param {string} id the id
     * @returns {string} it in small letters, without the signs Base64 fills up with
     */
    const same = (id) => id.toLowerCase().replace(/=+$/, '');

    /**
     * Decodes a part of an address.
     *
     * @param {string} text the part
     * @returns {string} it decoded; as it is if it cannot be
     */
    function decoded(text) {
        try {
            return decodeURIComponent(text);
        } catch {
            return text;
        }
    }

    /**
     * The row around an element, whose attributes say which item it shows.
     *
     * @param {Element} element the element
     * @returns {Element|null} the row
     */
    const rowOf = (element) => element.closest(ROW);

    /**
     * The items a text of the page can belong to: the one that is open, or those whose id is in
     * the attributes of the row around the text.
     *
     * @param {Element} element the element with the text
     * @param {object} page the page, from pageOf()
     * @param {string} hash the route of the frame
     * @param {Map.<string, object>} known the raw dates of each item by its id, as same() writes it
     * @returns {object[]} the raw dates of those items
     */
    function itemsOf(element, page, hash, known) {
        const opened = page.route?.exec(hash)?.[1];
        if (opened) {
            const item = known.get(same(decoded(opened)));
            return item ? [item] : [];
        }
        const row = rowOf(element);
        const parts = row ? [row, ...row.querySelectorAll('*')] : [];
        const found = new Set();
        for (const { attributes } of parts) {
            for (const { value } of attributes) {
                const text = decoded(value).toLowerCase();
                const tokens = [...text.split(/[^a-z\d+-]+/), ...(text.match(GUID) ?? [])];
                for (const token of tokens) {
                    if (known.has(token)) {
                        found.add(known.get(token));
                    }
                }
            }
        }
        return [...found];
    }

    /**
     * The words of a text.
     *
     * @param {string} text the text
     * @returns {string[]} its words in small letters
     */
    const wordsIn = (text) => text.toLowerCase().match(/\p{L}+/gu) ?? [];

    /**
     * The words a written-out date of a certain minute can have, in the user's language and in
     * English.
     *
     * @param {number} time the minute, in milliseconds
     * @param {string} zone a zone the browser knows
     * @param {string} [locale] the locale of the Marketing Cloud user
     * @returns {{month: Set.<string>, dayPeriod: Set.<string>, other: Set.<string>}} the names of the month, the words for the half of the day, and all others
     */
    function wordsOf(time, zone, locale = AMERICAN) {
        const words = { month: new Set(), dayPeriod: new Set(), other: new Set() };
        const languages = new Set([locale, AMERICAN]);
        for (const language of languages) {
            for (const width of ['long', 'short']) {
                const key = `${language} ${width} ${zone}`;
                if (!formatters.has(key)) {
                    formatters.set(
                        key,
                        new Intl.DateTimeFormat(language, {
                            timeZone: zone,
                            weekday: width,
                            year: 'numeric',
                            month: width,
                            day: 'numeric',
                            hour: 'numeric',
                            minute: 'numeric',
                            hour12: true,
                        }),
                    );
                }
                const parts = formatters.get(key).formatToParts(time);
                for (const { type, value } of parts) {
                    for (const word of wordsIn(value)) {
                        (words[type] ?? words.other).add(word);
                    }
                }
            }
        }
        return words;
    }

    /**
     * Whether a text is a date and time and nothing else, and names a certain minute as the clocks
     * of a zone show it. How it is written may differ, as long as its numbers are those of that
     * minute and each of its words is one that a date of that minute has.
     *
     * @param {string} text the text
     * @param {number} time the minute, in milliseconds
     * @param {string} zone a zone the browser knows
     * @param {string} [locale] the locale of the Marketing Cloud user
     * @returns {boolean} whether it does
     */
    function isNaming(text, time, zone, locale) {
        const at = zones.wall(time, zone);
        const numbers = (text.match(/\d+/g) ?? []).map(Number);
        if (numbers.pop() !== at.minute) {
            return false;
        }
        const hour = numbers.pop();
        const words = wordsIn(text);
        const { month, dayPeriod, other } = wordsOf(time, zone, locale);
        if (words.some((word) => !month.has(word) && !dayPeriod.has(word) && !other.has(word))) {
            return false;
        }
        const isHalf = words.some((word) => dayPeriod.has(word));
        if (hour !== at.hour && !(isHalf && hour === (at.hour % HALF_DAY || HALF_DAY))) {
            return false;
        }
        // the month is one of the words, or a number
        const wanted = words.some((word) => month.has(word)) ? [at.day] : [at.day, at.month];
        const years = [at.year, at.year % CENTURY];
        for (const year of years) {
            const left = [...numbers];
            const isEach = [year, ...wanted].every((number) => {
                const index = left.indexOf(number);
                return index !== -1 && left.splice(index, 1);
            });
            if (isEach && !left.length) {
                return true;
            }
        }
        return false;
    }

    /**
     * What a date on a page whose times can be wrong should be, from the raw values of its item.
     *
     * @param {string} original the text
     * @param {object} page the page
     * @param {{zone?: string, locale?: string, utcOffset?: string}} user the user
     * @param {object[]} items the raw dates of the items it can belong to
     * @param {string} browserZone the zone of the browser
     * @returns {string|undefined} the date for the user; nothing if that is not known
     */
    function fromRaw(original, page, user, items, browserZone) {
        const { zone, locale } = user;
        if (!zone) {
            return;
        }
        // whether a date that shows the right time is also written the user's way
        const isOwnWay = page.isLocal || !locale || locale === AMERICAN;
        const results = new Set();
        for (const item of items) {
            for (const field of page.fields) {
                const time = dates.instantOf(item[field]);
                const isShown =
                    time !== undefined &&
                    page
                        .shown(time, user, browserZone)
                        .some((shown) => isNaming(original, shown.time, shown.zone, locale));
                if (isShown) {
                    results.add(
                        isOwnWay && isNaming(original, time, zone, locale)
                            ? original
                            : dates.textOf(item[field], user, page.isNumeric),
                    );
                }
            }
        }
        return results.size === 1 ? [...results][0] : undefined;
    }

    /**
     * What the clock of the user shows for a raw date of an automation, as if it were UTC. Its
     * reads were seen to give either a moment, or the user's clock without a zone.
     *
     * @param {string} [raw] the raw date
     * @param {string} [zone] the user's zone
     * @returns {number|undefined} the minute, in milliseconds
     */
    function userClock(raw, zone) {
        const time = dates.instantOf(raw);
        const at = time === undefined ? zones.read(raw) : zone && zones.wall(time, zone);
        return at ? Date.UTC(at.year, at.month - 1, at.day, at.hour, at.minute) : undefined;
    }

    /**
     * The one date of the open automation in a text. Other dates on its page follow the user's
     * locale, and one that has the day first and AM or PM looks the same as these: so only a date
     * that the automation has is taken.
     *
     * @param {string} text the text
     * @param {object} page the page
     * @param {{zone?: string}} user the user
     * @param {object[]} items the raw dates of the automation
     * @returns {string|undefined} the date as it is written there
     */
    function ownDate(text, page, user, items) {
        const found = text.match(NUMERIC) ?? [];
        const [only] = found;
        const time = found.length === 1 ? zones.readWritten(only, page.form) : undefined;
        const isOwn =
            time !== undefined &&
            items.some((item) =>
                page.fields.some((field) => userClock(item[field], user.zone) === time),
            );
        return isOwn ? only : undefined;
    }

    /**
     * Finds the date in a text and says what it should be.
     *
     * @param {string} text the text of the page
     * @param {object} page the page, from pageOf()
     * @param {{zone?: string, locale?: string, utcOffset?: string}} user the user, as dates-write.js reads it
     * @param {() => object[]} items gives the raw dates of the items the text can belong to
     * @param {string} browserZone the zone of the browser
     * @returns {{original: string, written: string}|undefined} the date as Marketing Cloud wrote it, and as it should be; the same twice when it is right as it stands; nothing if that is not known
     */
    function correct(text, page, user, items, browserZone) {
        let original = text.trim();
        let written;
        if (page.shown) {
            written = fromRaw(original, page, user, items(), browserZone);
        } else if (page.form === 'iso' || user.locale !== AMERICAN) {
            // the American way is an American user's own
            original = page.fields ? ownDate(text, page, user, items()) : original;
            written = original && zones.rewrite(original, user.locale, page.form);
        }
        // also when it is right as it stands: the reader is then told that it was checked
        return written ? { original, written } : undefined;
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsDatesRule = { pageOf, same, rowOf, itemsOf, isNaming, correct };
})();
