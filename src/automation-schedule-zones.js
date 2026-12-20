/*
 * SFMC UX Tools — time zones for the schedules of Automation Studio: which zone of the browser a
 * time zone of Marketing Cloud is, and the conversions between a wall-clock time in a zone and a
 * point in time. automation-schedule.js uses it for the schedule line in the automation list, and
 * dates-write.js and dates-rule.js for the dates they correct all over Marketing Cloud.
 *
 * Nothing here touches a page. Marketing Cloud names a schedule's and a user's time zone the way
 * Windows does ("W. Europe Standard Time"); the browser knows the zones of the IANA time zone
 * database and their daylight saving rules, so none are shipped here. The names are the ones mcdev
 * has kept for Automation Studio's zones for years; the zone of each follows the public Unicode
 * CLDR list of Windows zones. A name that is not listed is not guessed: it has no zone here.
 *
 * Seen live (2026-12-13): a schedule's start date is a wall-clock time in the schedule's own zone,
 * for example 09:00 in "Eastern Standard Time" ran at 14:00 UTC in December.
 */
(() => {
    'use strict';

    // the texts in the language of the user, from text.js, the first script of the manifest entry.
    // Without it the English texts are shown as they are written here
    const { t } = globalThis.sfmcUxToolsText ?? { t: (english) => english };
    const ZONES = new Map([
        ['Afghanistan Standard Time', 'Asia/Kabul'],
        ['Alaskan Standard Time', 'America/Anchorage'],
        ['Arab Standard Time', 'Asia/Riyadh'],
        ['Arabian Standard Time', 'Asia/Dubai'],
        ['Arabic Standard Time', 'Asia/Baghdad'],
        ['Argentina Standard Time', 'America/Argentina/Buenos_Aires'],
        ['Atlantic Standard Time', 'America/Halifax'],
        ['AUS Central Standard Time', 'Australia/Darwin'],
        ['AUS Eastern Standard Time', 'Australia/Sydney'],
        ['Azerbaijan Standard Time', 'Asia/Baku'],
        ['Azores Standard Time', 'Atlantic/Azores'],
        ['Canada Central Standard Time', 'America/Regina'],
        ['Cape Verde Standard Time', 'Atlantic/Cape_Verde'],
        ['Caucasus Standard Time', 'Asia/Yerevan'],
        ['Cen. Australia Standard Time', 'Australia/Adelaide'],
        ['Central America Standard Time', 'America/Guatemala'],
        ['Central Asia Standard Time', 'Asia/Bishkek'],
        ['Central Brazilian Standard Time', 'America/Cuiaba'],
        ['Central Europe Standard Time', 'Europe/Budapest'],
        ['Central European Standard Time', 'Europe/Warsaw'],
        ['Central Pacific Standard Time', 'Pacific/Guadalcanal'],
        ['Central Standard Time', 'America/Chicago'],
        ['Central Standard Time (Mexico)', 'America/Mexico_City'],
        // Marketing Cloud's own: its server time, which never changes its clocks
        ['Central Standard Time (no DST)', 'Etc/GMT+6'],
        ['China Standard Time', 'Asia/Shanghai'],
        ['Dateline Standard Time', 'Etc/GMT+12'],
        ['E. Africa Standard Time', 'Africa/Nairobi'],
        ['E. Australia Standard Time', 'Australia/Brisbane'],
        ['E. Europe Standard Time', 'Europe/Chisinau'],
        ['E. South America Standard Time', 'America/Sao_Paulo'],
        ['Eastern Standard Time', 'America/New_York'],
        ['Egypt Standard Time', 'Africa/Cairo'],
        ['Ekaterinburg Standard Time', 'Asia/Yekaterinburg'],
        ['Fiji Standard Time', 'Pacific/Fiji'],
        ['FLE Standard Time', 'Europe/Kiev'],
        ['Georgian Standard Time', 'Asia/Tbilisi'],
        ['GMT Standard Time', 'Europe/London'],
        ['Greenland Standard Time', 'America/Godthab'],
        ['Greenwich Standard Time', 'Atlantic/Reykjavik'],
        ['GTB Standard Time', 'Europe/Bucharest'],
        ['Hawaiian Standard Time', 'Pacific/Honolulu'],
        ['India Standard Time', 'Asia/Kolkata'],
        ['Iran Standard Time', 'Asia/Tehran'],
        ['Israel Standard Time', 'Asia/Jerusalem'],
        ['Jordan Standard Time', 'Asia/Amman'],
        ['Korea Standard Time', 'Asia/Seoul'],
        ['Mauritius Standard Time', 'Indian/Mauritius'],
        ['Mid-Atlantic Standard Time', 'Etc/GMT+2'],
        ['Middle East Standard Time', 'Asia/Beirut'],
        ['Montevideo Standard Time', 'America/Montevideo'],
        ['Morocco Standard Time', 'Africa/Casablanca'],
        ['Mountain Standard Time', 'America/Denver'],
        ['Mountain Standard Time (Mexico)', 'America/Mazatlan'],
        ['Myanmar Standard Time', 'Asia/Rangoon'],
        ['N. Central Asia Standard Time', 'Asia/Novosibirsk'],
        ['Namibia Standard Time', 'Africa/Windhoek'],
        ['Nepal Standard Time', 'Asia/Kathmandu'],
        ['New Zealand Standard Time', 'Pacific/Auckland'],
        ['Newfoundland Standard Time', 'America/St_Johns'],
        ['North Asia East Standard Time', 'Asia/Irkutsk'],
        ['North Asia Standard Time', 'Asia/Krasnoyarsk'],
        ['Pacific SA Standard Time', 'America/Santiago'],
        ['Pacific Standard Time', 'America/Los_Angeles'],
        ['Pacific Standard Time (Mexico)', 'America/Tijuana'],
        ['Pakistan Standard Time', 'Asia/Karachi'],
        ['Romance Standard Time', 'Europe/Paris'],
        ['Russian Standard Time', 'Europe/Moscow'],
        ['SA Pacific Standard Time', 'America/Bogota'],
        ['SA Western Standard Time', 'America/La_Paz'],
        ['Samoa Standard Time', 'Pacific/Apia'],
        ['SE Asia Standard Time', 'Asia/Bangkok'],
        ['Singapore Standard Time', 'Asia/Singapore'],
        ['South Africa Standard Time', 'Africa/Johannesburg'],
        ['Sri Lanka Standard Time', 'Asia/Colombo'],
        ['Taipei Standard Time', 'Asia/Taipei'],
        ['Tasmania Standard Time', 'Australia/Hobart'],
        ['Tokyo Standard Time', 'Asia/Tokyo'],
        ['Tonga Standard Time', 'Pacific/Tongatapu'],
        ['US Eastern Standard Time', 'America/Indiana/Indianapolis'],
        ['US Mountain Standard Time', 'America/Phoenix'],
        ['Venezuela Standard Time', 'America/Caracas'],
        ['Vladivostok Standard Time', 'Asia/Vladivostok'],
        ['W. Australia Standard Time', 'Australia/Perth'],
        ['W. Central Africa Standard Time', 'Africa/Lagos'],
        ['W. Europe Standard Time', 'Europe/Berlin'],
        ['West Asia Standard Time', 'Asia/Tashkent'],
        ['West Pacific Standard Time', 'Pacific/Port_Moresby'],
        ['Yakutsk Standard Time', 'Asia/Yakutsk'],
    ]);
    const WALL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/;
    // one formatter per zone: making one is the slow part
    const formatters = new Map();

    /**
     * The formatter that reads the clock of a zone.
     *
     * @param {string} zone a zone the browser knows
     * @returns {Intl.DateTimeFormat} the formatter
     */
    function clock(zone) {
        if (!formatters.has(zone)) {
            formatters.set(
                zone,
                new Intl.DateTimeFormat('en-US', {
                    timeZone: zone,
                    hourCycle: 'h23',
                    year: 'numeric',
                    month: 'numeric',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: 'numeric',
                    second: 'numeric',
                }),
            );
        }
        return formatters.get(zone);
    }

    /**
     * What the clocks of a zone show at a point in time.
     *
     * @param {number} time the point in time, in milliseconds
     * @param {string} zone a zone the browser knows
     * @returns {{year: number, month: number, day: number, hour: number, minute: number, second: number}} the date and time there; month from 1
     */
    function wall(time, zone) {
        const parts = {};
        for (const { type, value } of clock(zone).formatToParts(time)) {
            parts[type] = Number(value);
        }
        const { year, month, day, hour, minute, second } = parts;
        return { year, month, day, hour, minute, second };
    }

    /**
     * A wall-clock time as if it were UTC: a number to calculate with.
     *
     * @param {{year: number, month: number, day: number, hour: number, minute: number, second: number}} at the date and time; month from 1
     * @returns {number} milliseconds
     */
    const flat = ({ year, month, day, hour, minute, second }) =>
        Date.UTC(year, month - 1, day, hour, minute, second);

    /**
     * The point in time at which the clocks of a zone show a date and time. A time the clocks skip
     * when they go forward is taken as the time they show instead; of a time they show twice when
     * they go back, one of the two is taken.
     *
     * @param {{year: number, month: number, day: number, hour: number, minute: number, second: number}} at the date and time; month from 1
     * @param {string} zone a zone the browser knows
     * @returns {number} the point in time, in milliseconds
     */
    function instant(at, zone) {
        const shown = flat(at);
        // the zone's distance from UTC around that time, then once more where that lands
        const first = shown - (flat(wall(shown, zone)) - shown);
        const second = shown - (flat(wall(first, zone)) - first);
        const exact = [first, second].filter((time) => flat(wall(time, zone)) === shown);
        return exact.length ? Math.min(...exact) : Math.max(first, second);
    }

    /**
     * Reads a date and time without a zone, as Marketing Cloud writes a schedule's start.
     *
     * @param {string} [text] for example 2026-12-14T06:15:00; the seconds may be missing
     * @returns {{year: number, month: number, day: number, hour: number, minute: number, second: number}|undefined} the date and time, if it is one
     */
    function read(text = '') {
        const found = WALL.exec(text);
        if (!found) {
            return;
        }
        const [year, month, day, hour, minute, second] = found
            .slice(1)
            .map((value = 0) => Number(value));
        return { year, month, day, hour, minute, second };
    }

    /**
     * The browser's zone for one of Marketing Cloud's.
     *
     * @param {string} [name] the zone as Marketing Cloud names it
     * @returns {string|undefined} the zone, if it is known here and to the browser
     */
    function zoneOf(name) {
        const zone = ZONES.get(name);
        try {
            return zone && clock(zone) && zone;
        } catch {
            // a browser that does not know the zone
        }
    }

    /**
     * The locale of a Marketing Cloud user, if the browser can write dates in it.
     *
     * @param {string} [locale] the user's locale, for example "en-GB"
     * @returns {string|undefined} the locale; nothing if it is missing or not known
     */
    function localeOf(locale) {
        try {
            return locale ? Intl.DateTimeFormat.supportedLocalesOf(locale)[0] : undefined;
        } catch {
            // not the name of a locale
        }
    }

    /**
     * A time of day in the way of the reader's locale; without one, as Automation Studio's own
     * list writes it.
     *
     * @param {number} time the point in time, in milliseconds
     * @param {string} zone a zone the browser knows
     * @param {string} [locale] the locale of the Marketing Cloud user
     * @param {boolean} [isExact] true to write the seconds too
     * @returns {string} for example 6:15 AM, or 06:15 for "en-GB"; with seconds 6:15:07 AM
     */
    function timeOfDay(time, zone, locale, isExact = false) {
        const known = localeOf(locale);
        if (known) {
            return new Intl.DateTimeFormat(known, {
                timeZone: zone,
                timeStyle: isExact ? 'medium' : 'short',
            }).format(time);
        }
        const { hour, minute, second } = wall(time, zone);
        const half = 12;
        const parts = [minute, ...(isExact ? [second] : [])].map((part) =>
            String(part).padStart(2, '0'),
        );
        return `${hour % half || half}:${parts.join(':')} ${hour < half ? 'AM' : 'PM'}`;
    }

    /**
     * A date and time in the way of the reader's locale; without one, as Automation Studio's
     * column Last Run writes it.
     *
     * @param {number} time the point in time, in milliseconds
     * @param {string} zone a zone the browser knows
     * @param {string} [locale] the locale of the Marketing Cloud user
     * @param {boolean} [isExact] true to write the seconds too
     * @returns {string} for example Dec 14, 2026 6:15 AM, or 14 Dec 2026, 06:15 for "en-GB"
     */
    function dateTime(time, zone, locale, isExact = false) {
        const known = localeOf(locale);
        if (known) {
            return new Intl.DateTimeFormat(known, {
                timeZone: zone,
                dateStyle: 'medium',
                timeStyle: isExact ? 'medium' : 'short',
            }).format(time);
        }
        const month = new Intl.DateTimeFormat('en-US', { timeZone: zone, month: 'short' }).format(
            time,
        );
        const { year, day } = wall(time, zone);
        return `${month} ${day}, ${year} ${timeOfDay(time, zone, undefined, isExact)}`;
    }

    const CLOCK = String.raw`(?<hour>\d{1,2}):(?<minute>\d{2})\s(?<half>AM|PM)$`;
    // the ways Marketing Cloud writes a date and time whatever the user's locale is. All but the
    // last are American, with the month first
    const FORMS = {
        // the column Last Run of Automation Studio: Dec 14, 2026 6:03 PM
        overview: new RegExp(
            String.raw`^(?<name>[A-Z][a-z]{2}) (?<day>\d{1,2}), (?<year>\d{4}) ${CLOCK}`,
        ),
        // the page of an automation: 12/14/2026 6:03 PM
        numeric: new RegExp(
            String.raw`^(?<month>\d{1,2})/(?<day>\d{1,2})/(?<year>\d{4})\s${CLOCK}`,
        ),
        // CloudPages: 12/14/26, 6:03 PM
        short: new RegExp(String.raw`^(?<month>\d{1,2})/(?<day>\d{1,2})/(?<year>\d{2}),\s${CLOCK}`),
        // MobileConnect: Monday, December 14, 2026 6:03 PM
        long: new RegExp(
            String.raw`^[A-Z][a-z]+day, (?<name>[A-Z][a-z]+) (?<day>\d{1,2}), (?<year>\d{4})\s${CLOCK}`,
        ),
        // the history of Automation Studio: 2026-12-14T18:03:07.587
        iso: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/,
    };
    const MONTHS = [
        'Jan',
        'Feb',
        'Mar',
        'Apr',
        'May',
        'Jun',
        'Jul',
        'Aug',
        'Sep',
        'Oct',
        'Nov',
        'Dec',
    ];
    const HALF_DAY = 12;
    const CENTURY = 2000;

    /**
     * Reads a date and time as Marketing Cloud writes it.
     *
     * @param {string} text what Marketing Cloud wrote, for example "Dec 14, 2026 6:03 PM"
     * @param {'overview'|'numeric'|'short'|'long'|'iso'} form the way it is written
     * @returns {number|undefined} what the clock shows as if it were UTC, in milliseconds; nothing if the text is not written that way
     */
    function readWritten(text, form) {
        const found = FORMS[form].exec(text.trim());
        if (!found) {
            return;
        }
        if (form === 'iso') {
            return flat(read(found[0]));
        }
        const { name, month, day, year, hour, minute, half } = found.groups;
        const at = {
            year: Number(year) + (form === 'short' ? CENTURY : 0),
            month: name ? MONTHS.indexOf(name.slice(0, 3)) + 1 : Number(month),
            day: Number(day),
            hour: (Number(hour) % HALF_DAY) + (half === 'PM' ? HALF_DAY : 0),
            minute: Number(minute),
            second: 0,
        };
        const time = flat(at);
        // a day or month that does not exist runs over into another one
        const back = wall(time, 'UTC');
        return back.month === at.month && back.day === at.day ? time : undefined;
    }

    /**
     * Writes a date and time of Marketing Cloud in the way of the reader's locale. What the
     * clock shows stays as it is: only the way it is written changes.
     *
     * @param {string} text what Marketing Cloud wrote, for example "Dec 14, 2026 6:03 PM"
     * @param {string} [locale] the locale of the Marketing Cloud user
     * @param {'overview'|'numeric'|'short'|'long'|'iso'} [form] the way it is written
     * @returns {string|undefined} for example "14 Dec 2026, 18:03"; nothing if the text is not such a date or the locale is not known
     */
    function rewrite(text, locale, form = 'overview') {
        const known = localeOf(locale);
        const time = readWritten(text, form);
        return known && time !== undefined
            ? dateTime(time, 'UTC', known, form === 'iso')
            : undefined;
    }

    /**
     * The mouse-over of a date that was written anew.
     *
     * @param {string} original what Marketing Cloud wrote, to the letter
     * @returns {string} the mouse-over
     */
    const hoverOf = (original) =>
        // what Marketing Cloud wrote stands behind the sentence, in every language
        `${t('SFMC UX Tools: wrote this date the way your Marketing Cloud user is set up. Marketing Cloud wrote:')} ${original}`;

    // the ways of counting hours that go to 24, as the browser names them
    const CYCLES_OF_24 = new Set(['h23', 'h24']);

    /**
     * Whether the clock of a language and region counts to 24, as in "en-GB" or "de-DE".
     *
     * @param {string} [locale] the locale of the Marketing Cloud user
     * @returns {boolean} whether it does; not for a locale that is missing or not known
     */
    function is24Hour(locale) {
        const known = localeOf(locale);
        const { hourCycle } = new Intl.DateTimeFormat(known, { hour: 'numeric' }).resolvedOptions();
        return Boolean(known) && CYCLES_OF_24.has(hourCycle);
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsAutomationZones = {
        is24Hour,
        localeOf,
        rewrite,
        readWritten,
        hoverOf,
        /**
         * The mouse-over of a date that was checked and is right as Marketing Cloud wrote it.
         *
         * @returns {string} the mouse-over
         */
        get CHECKED() {
            return t(
                'SFMC UX Tools: checked this date. It is in the time zone and the way of writing of your Marketing Cloud user.',
            );
        },
        names: ZONES.keys().toArray(),
        zoneOf,
        wall,
        instant,
        read,
        timeOfDay,
        dateTime,
    };
})();
