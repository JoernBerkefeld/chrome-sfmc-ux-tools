/*
 * SFMC UX Tools — the rules behind the facts shown on an open data extension: what its retention
 * policy does, whether it is synchronized from Salesforce, and the texts for both. de-info.js shows them in Contact Builder and Email Studio, and
 * email-studio-de-switcher-shell.js reads them for Email Studio.
 *
 * Nothing here touches a page. The reading takes a function that asks Marketing Cloud's
 * documented REST API (data/v1/customobjects) through the page, so that each app passes its own.
 *
 * The facts were found by Nobuyuki Watanabe (SFMC Tips #206, "Summary of Data Retention Policy for
 * Data Extensions"; #67, "Common Pitfalls in Marketing Cloud Connect",
 * https://medium.com/@marketingcloudtips): rows deleted by a retention policy cannot be restored.
 * What each combination of the retention fields means was read on a live account against
 * Contact Builder's own label for it.
 */
(() => {
    'use strict';

    // the texts in the language of the user, from text.js, the first script of the manifest entry.
    // Without it the English texts are shown as they are written here. They are read when they
    // are asked for, which is after the language is known
    const { t } = globalThis.sfmcUxToolsText ?? { t: (english) => english };
    // the type of a synchronized data extension (ManagedDataExtension), as the folder list names it
    const SYNCHRONIZED = 911;
    // the units of a retention period, as Marketing Cloud numbers them
    const UNITS = new Map([
        [3, (count) => t('{count, plural, one {# day} other {# days}}', { count })],
        [4, (count) => t('{count, plural, one {# week} other {# weeks}}', { count })],
        [5, (count) => t('{count, plural, one {# month} other {# months}}', { count })],
        [6, (count) => t('{count, plural, one {# year} other {# years}}', { count })],
    ]);
    const DAY = /^(\d{4})-(\d{2})-(\d{2})/;
    // data extensions read per page of a folder, while looking for the type of one
    const PAGE_SIZE = 50;
    // what a retention policy deletes, as Contact Builder labels it, and as the mouse-over says it
    const DELETED = new Map([
        ['rows', () => t('Individual Records')],
        ['all', () => t('All records')],
        ['whole', () => t('All records and data extensions')],
    ]);
    const DELETES = new Map([
        [
            'rows',
            () =>
                t(
                    'Marketing Cloud deletes each row by itself once it is older than the retention period.',
                ),
        ],
        [
            'all',
            () =>
                t(
                    'Marketing Cloud deletes all rows by itself at the end of the retention period; the data extension stays.',
                ),
        ],
        [
            'whole',
            () =>
                t(
                    'Marketing Cloud deletes this data extension and its rows by itself at the end of the retention period.',
                ),
        ],
    ]);

    /**
     * Writes the heading of the box about a synchronized data extension.
     *
     * @returns {string} the heading
     */
    const synchronizedTitle = () => t('Synchronized from Salesforce (Marketing Cloud Connect)');

    /**
     * Writes what Marketing Cloud does not tell on a synchronized data extension.
     *
     * @returns {string[]} the facts
     */
    const synchronizedFacts = () => [
        t('Contact, Lead and User records count as contacts from their first synchronization on.'),
        t(
            'One object cannot be unsynchronized by itself. Only disconnecting Marketing Cloud Connect removes synchronized data extensions, and then it removes all of them.',
        ),
        t('Date/time values arrive in US Central time; date-only values arrive unchanged.'),
    ];

    /**
     * Says whether a value is an object with fields.
     *
     * @param {unknown} value the value
     * @returns {boolean} true when it is
     */
    const isRecord = (value) => typeof value === 'object' && value !== null;

    /**
     * Reads what a retention policy does from Marketing Cloud's fields for it. Seen live: rows
     * one by one when isRowBasedRetention is set; all rows when isDeleteAtEndOfRetentionPeriod
     * is set; the data extension with its rows when neither is set but a period or a date is;
     * and nothing when none of these is there.
     *
     * @param {unknown} properties dataRetentionProperties of a data extension
     * @returns {{kind: 'none'|'rows'|'all'|'whole', length?: number, unit?: number, until?: string, isReset?: boolean}|undefined} what it does; nothing when the fields cannot be read
     */
    function retentionOf(properties) {
        if (!isRecord(properties)) {
            return;
        }
        const retention = { kind: 'none' };
        const length = properties.dataRetentionPeriodLength;
        if (Number.isSafeInteger(length) && length > 0) {
            retention.length = length;
        }
        if (UNITS.has(properties.dataRetentionPeriodUnitOfMeasure)) {
            retention.unit = properties.dataRetentionPeriodUnitOfMeasure;
        }
        const until =
            typeof properties.retainUntil === 'string' ? DAY.exec(properties.retainUntil) : null;
        if (until) {
            retention.until = until[0];
        }
        if (properties.isResetRetentionPeriodOnImport === true) {
            retention.isReset = true;
        }
        if (properties.isRowBasedRetention === true) {
            retention.kind = 'rows';
            delete retention.until;
        } else if (properties.isDeleteAtEndOfRetentionPeriod === true) {
            retention.kind = 'all';
        } else if (retention.length !== undefined || retention.until !== undefined) {
            retention.kind = 'whole';
        }
        return retention;
    }

    /**
     * Writes a period of a retention.
     *
     * @param {{length?: number, unit?: number}} retention the retention
     * @returns {string|undefined} e.g. "30 days"; nothing when the period is not known
     */
    function periodOf({ length, unit }) {
        const write = UNITS.get(unit);
        if (length === undefined || !write) {
            return;
        }
        return write(length);
    }

    /**
     * Writes a day as the browser's language writes a date. The day is the one Marketing Cloud
     * names, whatever the time zone of the browser.
     *
     * @param {string} day e.g. 2027-06-06
     * @param {string|string[]} [locales] the languages to write it in; the browser's by default
     * @returns {string} the date
     */
    function dateOf(day, locales) {
        const [, year, month, date] = DAY.exec(day).map(Number);
        return new Intl.DateTimeFormat(locales, { dateStyle: 'medium', timeZone: 'UTC' }).format(
            Date.UTC(year, month - 1, date),
        );
    }

    /**
     * Writes the retention of a data extension as Contact Builder labels it, and the explanation
     * for the mouse-over of the extension's icon next to it.
     *
     * @param {{kind: string, length?: number, unit?: number, until?: string, isReset?: boolean}} retention the retention
     * @param {string|string[]} [locales] the languages to write a date in
     * @returns {{rows: [string, string][], title: string}} the labeled values, and the explanation
     */
    function retentionRows(retention, locales) {
        const rows = [[t('Delete Data'), DELETED.get(retention.kind)?.() ?? t('None')]];
        const period = periodOf(retention);
        if (retention.until) {
            rows.push([t('Next Scheduled Deprecation'), dateOf(retention.until, locales)]);
        } else if (period) {
            rows.push([t('Retention Period'), period]);
        }
        if (retention.isReset) {
            rows.push([t('Reset Period on Import'), t('Yes')]);
        }
        const deletes = DELETES.get(retention.kind)?.();
        // the sentences of the mouse-over, one after the other
        const says = [
            t(
                "SFMC UX Tools: added this section, because Email Studio shows a data extension's retention only in its Manage Policies dialog.",
            ),
        ];
        if (deletes) {
            says.push(deletes);
            if (retention.isReset) {
                says.push(t('An import into this data extension starts the period again.'));
            }
            says.push(
                t(
                    'What a retention policy deletes cannot be restored: not from the Recycle Bin, and not by Salesforce Support.',
                ),
            );
        } else {
            says.push(
                t(
                    'No retention policy is set, so Marketing Cloud deletes no rows of this data extension by itself.',
                ),
            );
        }
        return { rows, title: says.join(' ') };
    }

    /**
     * Says whether the type of a data extension is that of a synchronized one.
     *
     * @param {unknown} type partnerApiObjectTypeId of the data extension
     * @returns {boolean} true for a synchronized data extension
     */
    const isSynchronized = (type) => type === SYNCHRONIZED;

    /**
     * Finds the type of a data extension in the list of its folder, which is the only answer
     * that names it: the answer for the data extension itself does not.
     *
     * @param {(path: string) => Promise.<object|undefined>} ask reads what follows the address of the data extensions
     * @param {number} folder id of the folder
     * @param {string} id id of the data extension
     * @returns {Promise.<number|undefined>} the type; nothing when it was not found
     */
    async function typeIn(ask, folder, id) {
        const wanted = id.toLowerCase();
        for (let page = 1; ; page += 1) {
            const body = await ask(`category/${folder}?$page=${page}&$pagesize=${PAGE_SIZE}`);
            const items = Array.isArray(body?.items) ? body.items : [];
            const found = items.find(
                (item) => isRecord(item) && String(item.id).toLowerCase() === wanted,
            );
            if (found) {
                return Number.isSafeInteger(found.partnerApiObjectTypeId)
                    ? found.partnerApiObjectTypeId
                    : undefined;
            }
            const count = Number.isSafeInteger(body?.count) ? body.count : 0;
            if (items.length === 0 || page * PAGE_SIZE >= count) {
                return;
            }
        }
    }

    /**
     * Reads the retention and the type of a data extension. It never throws.
     *
     * @param {(path: string) => Promise.<object|undefined>} ask reads what follows the address of the data extensions; nothing when there is no answer
     * @param {string} id id of the data extension
     * @returns {Promise.<{retention?: object, type?: number}|{isFailed: true}>} what was read; isFailed when the data extension could not be read
     */
    async function read(ask, id) {
        try {
            const extension = await ask(id);
            if (!isRecord(extension)) {
                return { isFailed: true };
            }
            const info = {};
            const retention = retentionOf(extension.dataRetentionProperties);
            if (retention) {
                info.retention = retention;
            }
            const folder = extension.categoryId;
            if (Number.isSafeInteger(folder) && folder >= 0) {
                const type = await typeIn(ask, folder, id);
                if (type !== undefined) {
                    info.type = type;
                }
            }
            return info;
        } catch {
            return { isFailed: true };
        }
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsDeInfo = {
        /**
         * What Marketing Cloud does not tell on a synchronized data extension.
         *
         * @returns {string[]} the facts, in the language of the user
         */
        get SYNCHRONIZED_FACTS() {
            return synchronizedFacts();
        },
        /**
         * The heading of the box about a synchronized data extension.
         *
         * @returns {string} the heading, in the language of the user
         */
        get SYNCHRONIZED_TITLE() {
            return synchronizedTitle();
        },
        retentionRows,
        isSynchronized,
        read,
        retentionOf,
    };
})();
