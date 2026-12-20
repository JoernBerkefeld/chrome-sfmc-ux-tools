/*
 * SFMC UX Tools — the rules behind the coloured bubbles on Setup > Installed Packages: how soon a
 * package's client secret expires, and how long ago the package last asked for a token.
 * installed-packages-health.js shows them in the list.
 *
 * Nothing here touches a page. The times come from what the list itself loads
 * (InstalledPackagesService/LoadInstalledPackages: SecretExpirationUTC, LastAuthCallUTC), because
 * the list shows them only roughly ("3 months ago") or as a date without time.
 */
(() => {
    'use strict';

    const MADE_BY = 'SFMC UX Tools';
    // the texts in the language of the user, from text.js or text-page.js, the first script of the
    // manifest entry. Without it the English texts are shown as they are written here
    const { t } = globalThis.sfmcUxToolsText ?? { t: (english) => english };
    // a secret that expires later than this is fine
    const SECRET_SAFE_MONTHS = 3;
    // a secret that expires within this many days needs to be rotated now
    const SECRET_URGENT_DAYS = 14;
    // a package that asked for a token within this many days (4 weeks) is in use
    const LAST_USE_RECENT_DAYS = 28;
    // a package that has not asked for a token for longer than this may be unused
    const LAST_USE_STALE_MONTHS = 3;
    // a user's last login: green within the last 2 months, orange within 6, red when longer ago
    const LAST_LOGIN_RECENT_MONTHS = 2;
    const LAST_LOGIN_STALE_MONTHS = 6;
    const DAY_MS = 86_400_000;
    // Marketing Cloud writes its UTC times without a zone, e.g. 2024-03-04T07:16:05.653
    const ZONE_SUFFIX = /(?:Z|[+-]\d{2}:?\d{2})$/i;

    // the levels, from fine to bad; none is a value Marketing Cloud does not show
    const LEVELS = Object.freeze({
        good: 'good',
        warn: 'warn',
        bad: 'bad',
        expired: 'expired',
        none: 'none',
    });

    // the steps of a time written like Marketing Cloud's list does ("2 months ago"), largest first
    const HOUR_MS = 3_600_000;
    const MINUTE_MS = 60_000;
    const MONTHS_PER_YEAR = 12;

    /**
     * Reads a time as Marketing Cloud sends it.
     *
     * @param {unknown} value e.g. "2024-03-04T07:16:05.653", taken as UTC when it has no zone
     * @returns {Date|null} the time, or null when there is none
     */
    function parseUtc(value) {
        if (typeof value !== 'string' || value.trim() === '') {
            return null;
        }
        const text = value.trim();
        const date = new Date(ZONE_SUFFIX.test(text) ? text : `${text}Z`);
        return Number.isNaN(date.getTime()) ? null : date;
    }

    /**
     * Moves a time by whole calendar months; on a shorter month it stops at that month's last day
     * (30 November plus 3 months is 28 or 29 February, not 2 March).
     *
     * @param {Date} date starting time
     * @param {number} months months to add, negative to go back
     * @returns {Date} the moved time
     */
    function addMonths(date, months) {
        const moved = new Date(date);
        const day = moved.getDate();
        moved.setDate(1);
        moved.setMonth(moved.getMonth() + months);
        const lastDay = new Date(moved.getFullYear(), moved.getMonth() + 1, 0).getDate();
        moved.setDate(Math.min(day, lastDay));
        return moved;
    }

    /**
     * Finds a staged secret that is still valid after the active one expired.
     *
     * @param {object[]|null|undefined} secrets the package's secrets as LoadInstalledPackages
     * gives them
     * @param {Date|null} active when the active secret expires
     * @param {Date} now the current time
     * @returns {Date|null} until when the latest valid one is valid, or null
     */
    function stagedExpiry(secrets, active, now) {
        if (!active || active > now || !Array.isArray(secrets)) {
            return null;
        }
        const valid = secrets
            .map((secret) => parseUtc(secret?.SecretExpirationUTC))
            .filter((expiry) => expiry && expiry > now);
        return valid.length === 0 ? null : new Date(Math.max(...valid.map(Number)));
    }

    /**
     * Tells how urgent a client secret is.
     *
     * @param {Date|null} expiry when the secret expires
     * @param {Date} now the current time
     * @returns {string} one of LEVELS
     */
    function secretLevel(expiry, now) {
        if (!expiry) {
            return LEVELS.none;
        }
        if (expiry < now) {
            return LEVELS.expired;
        }
        if (expiry.getTime() <= now.getTime() + SECRET_URGENT_DAYS * DAY_MS) {
            return LEVELS.bad;
        }
        if (expiry <= addMonths(now, SECRET_SAFE_MONTHS)) {
            return LEVELS.warn;
        }
        return LEVELS.good;
    }

    /**
     * Tells how recently a package asked for a token.
     *
     * @param {Date|null} lastUse its last auth call
     * @param {Date} now the current time
     * @returns {string} one of LEVELS except expired
     */
    function lastUseLevel(lastUse, now) {
        if (!lastUse) {
            return LEVELS.none;
        }
        if (lastUse.getTime() >= now.getTime() - LAST_USE_RECENT_DAYS * DAY_MS) {
            return LEVELS.good;
        }
        if (lastUse >= addMonths(now, -LAST_USE_STALE_MONTHS)) {
            return LEVELS.warn;
        }
        return LEVELS.bad;
    }

    /**
     * Tells how recently a user logged in.
     *
     * @param {Date|null} lastLogin the user's last login
     * @param {Date} now the current time
     * @returns {string} one of LEVELS except expired
     */
    function lastLoginLevel(lastLogin, now) {
        if (!lastLogin) {
            return LEVELS.none;
        }
        if (lastLogin >= addMonths(now, -LAST_LOGIN_RECENT_MONTHS)) {
            return LEVELS.good;
        }
        if (lastLogin >= addMonths(now, -LAST_LOGIN_STALE_MONTHS)) {
            return LEVELS.warn;
        }
        return LEVELS.bad;
    }

    /**
     * Writes a time for the mouse-over, in the browser's language and time zone.
     *
     * @param {Date} date the time
     * @returns {string} e.g. "4 Mar 2024, 08:16"
     */
    function formatTime(date) {
        return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    }

    /**
     * Writes the mouse-over of a secret's bubble.
     *
     * @param {string} level one of LEVELS
     * @param {Date|null} expiry when the secret expires
     * @param {Date|null} [staged] until when a staged secret is valid, after the active one expired
     * @returns {string} the text
     */
    function secretHover(level, expiry, staged = null) {
        const when = expiry ? formatTime(expiry) : '';
        if (staged) {
            return t(
                'SFMC UX Tools: The active client secret expired on {when}. The staged secret is valid until {until}: give it to every client of this package, then activate it.',
                { when, until: formatTime(staged) },
            );
        }
        const reasons = {
            [LEVELS.good]: t('SFMC UX Tools: The client secret expires on {when}.', { when }),
            [LEVELS.warn]: t(
                'SFMC UX Tools: The client secret expires on {when}. Plan to rotate it.',
                { when },
            ),
            [LEVELS.bad]: t('SFMC UX Tools: The client secret expires on {when}. Rotate it now.', {
                when,
            }),
            [LEVELS.expired]: t(
                'SFMC UX Tools: The client secret expired on {when}. It can no longer be used: rotate the secret, or delete the package if nothing uses it anymore.',
                { when },
            ),
            [LEVELS.none]: t(
                'SFMC UX Tools: Marketing Cloud gives no expiry date for this package.',
            ),
        };
        return reasons[level];
    }

    /**
     * Writes the mouse-over of a last auth call's bubble.
     *
     * @param {string} level one of LEVELS
     * @param {Date|null} lastUse the last auth call
     * @param {string} [shown] what Marketing Cloud wrote in the cell, named when the extension
     * wrote the time instead
     * @param {boolean} [isHidden] whether the extension wrote the time, which Marketing Cloud left out
     * @returns {string} the text
     */
    function lastUseHover(level, lastUse, shown, isHidden = false) {
        const when = lastUse ? formatTime(lastUse) : '';
        const last = t('Last token request on {when}.', { when });
        const reasons = {
            [LEVELS.good]: last,
            [LEVELS.warn]: last,
            [LEVELS.bad]: t(
                'Last token request on {when}. Check whether anything still uses this package.',
                { when },
            ),
            [LEVELS.none]: t('Marketing Cloud has no last auth call for this package.'),
        };
        return isHidden
            ? t(
                  "SFMC UX Tools: wrote this time from Marketing Cloud's own data; the list leaves it out for web and public apps. {reason}\nMarketing Cloud wrote: {shown}",
                  { reason: reasons[level], shown },
              )
            : `${MADE_BY}: ${reasons[level]}`;
    }

    /**
     * Writes how long ago something was, the way the list writes its other last auth calls.
     *
     * @param {Date} date the time
     * @param {Date} now the current time
     * @returns {string} e.g. "2 months ago"
     */
    function timeAgo(date, now) {
        const ms = Math.max(0, now.getTime() - date.getTime());
        let months =
            (now.getFullYear() - date.getFullYear()) * MONTHS_PER_YEAR +
            now.getMonth() -
            date.getMonth();
        if (addMonths(date, months) > now) {
            months--;
        }
        const steps = [
            [Math.floor(months / MONTHS_PER_YEAR), 'year'],
            [months, 'month'],
            [Math.floor(ms / DAY_MS), 'day'],
            [Math.floor(ms / HOUR_MS), 'hour'],
            [Math.floor(ms / MINUTE_MS), 'minute'],
        ];
        const [count, unit] = steps.find(([amount]) => amount >= 1) ?? [0, 'minute'];
        const texts = {
            year: () => t('{count, plural, one {# year ago} other {# years ago}}', { count }),
            month: () => t('{count, plural, one {# month ago} other {# months ago}}', { count }),
            day: () => t('{count, plural, one {# day ago} other {# days ago}}', { count }),
            hour: () => t('{count, plural, one {# hour ago} other {# hours ago}}', { count }),
            minute: () => t('{count, plural, one {# minute ago} other {# minutes ago}}', { count }),
        };
        return texts[unit]();
    }

    /**
     * Ranks rows by a time, for sorting the list by it. Rows without a time come last in both
     * directions; rows with the same time keep their order.
     *
     * @param {(number|null)[]} times the time of each row in milliseconds, or null
     * @param {boolean} isDescending latest first instead of earliest first
     * @returns {number[]} the place of each row, starting at 0
     */
    function sortRanks(times, isDescending) {
        const direction = isDescending ? -1 : 1;
        const order = times
            .map((time, index) => ({ time, index }))
            .toSorted((first, second) =>
                first.time === null || second.time === null
                    ? Number(first.time === null) - Number(second.time === null)
                    : (first.time - second.time) * direction,
            );
        const ranks = Array.from({ length: times.length });
        for (const [place, { index }] of order.entries()) {
            ranks[index] = place;
        }
        return ranks;
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsPackageHealth = {
        LEVELS,
        lastUseHover,
        lastLoginLevel,
        lastUseLevel,
        parseUtc,
        secretHover,
        secretLevel,
        sortRanks,
        stagedExpiry,
        timeAgo,
    };
})();
