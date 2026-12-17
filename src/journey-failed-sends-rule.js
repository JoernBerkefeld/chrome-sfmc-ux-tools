/*
 * SFMC UX Tools — what journey-failed-sends.js needs to know about the journey history, without a
 * page: which journey versions have one, what to ask for, how all pages of it are read, and how the
 * reason of a failed send is put into words.
 *
 * Seen live (2026-12-17): the search takes the version of a journey (definitionIds), the status and
 * the kind of activity together, and says with each page how many rows there are in all. A version
 * that is not known, or has no such rows, is answered with none. The field "id" of a row is the
 * contact's, not the row's: several rows have the same. A failed email names its reason in
 * result.messages. The history is kept for 30 days.
 */
(() => {
    'use strict';

    const DAY = 24 * 60 * 60 * 1000;
    // how far back one can look, in days; Marketing Cloud keeps no more than the last of them
    const PERIODS = [1, 7, 30];
    // rows per request, as the page's own history asks for them
    const PAGE_SIZE = 100;
    // a version of a journey as the page's address names it
    const ROUTE = /^#([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})\/(\d+)(?:[/?]|$)/i;
    // the states of a version that was never started
    const NOT_STARTED = new Set(['draft', 'scheduledtopublish']);
    const NO_REASON = 'Marketing Cloud gives no reason.';
    const NO_NAME = '(no name)';
    // the two ways of one message in a text, as the history writes it into a file
    const SEGMENT = /Message:(.*?)(?:;Parameters:\[(.*)\])?$/su;
    const ERROR_LEVEL = /(?:^|;)Level:Error(?:;|$)/iu;
    // where a message leaves room for one of its parameters
    const PLACE = /\{\{\s*([\w.]+)\s*\}\}|\{\s*([\w.]+)\s*\}|%%\s*([\w.]+)\s*%%/gu;

    /**
     * The version of a journey that the address of the page names.
     *
     * @param {string} hash the part of the address from the #
     * @returns {string|undefined} id and version; nothing for any other page
     */
    function routeOf(hash) {
        const [, id, version] = ROUTE.exec(hash) ?? [];
        return id && `${id.toLowerCase()}/${Number(version)}`;
    }

    /**
     * Whether a version of a journey was started at some time, so that it can have failed sends.
     *
     * @param {{status?: string, definitionId?: string}} [journey] the version, as the server described it
     * @returns {boolean} whether it was; not when the server did not say
     */
    const hasRun = (journey) =>
        typeof journey?.definitionId === 'string' &&
        typeof journey.status === 'string' &&
        journey.status !== '' &&
        !NOT_STARTED.has(journey.status.toLowerCase());

    /**
     * What to ask for: the failed emails of one version of a journey.
     *
     * @param {string} definitionId the version
     * @param {number} days how many days to look back
     * @param {number} now the moment of the question, which ends the period for all pages of it
     * @returns {object} the body of the search
     */
    const searchFor = (definitionId, days, now) => ({
        start: new Date(now - days * DAY).toISOString(),
        end: new Date(now).toISOString(),
        definitionIds: [definitionId],
        statuses: ['Failed'],
        activityTypes: ['EMAILV2'],
    });

    /**
     * Reads all pages of a search. What was read is only called complete when there is as much of
     * it as Marketing Cloud says there is, and that number stayed the same: rows with the same time
     * can change places between two pages, so that one comes twice and another not at all.
     *
     * @param {(page: number) => Promise.<{status: number, hasToken: boolean, content?: object}>} ask reads one page, from 1
     * @param {(read: number, count: number) => void} [progress] told after each page
     * @returns {Promise.<{rows: object[], count?: number, isComplete: boolean, problem?: string, status?: number}>} the rows, how many there are in all, and what went wrong: token, refused or moved
     */
    async function readAll(ask, progress = () => {}) {
        // by all that a row says, since it has no id of its own, and how often its page had said
        // that before: equal rows of one page are different sends, those of two pages can be one
        const rows = new Map();
        let count;
        let received = 0;
        for (let page = 1; ; page++) {
            const { status, hasToken, content } = await ask(page);
            if (!Array.isArray(content?.items) || !Number.isSafeInteger(content.count)) {
                return {
                    rows: rows.values().toArray(),
                    count,
                    isComplete: false,
                    problem: hasToken ? 'refused' : 'token',
                    status,
                };
            }
            const hasMoved = count !== undefined && count !== content.count;
            count = content.count;
            received += content.items.length;
            const said = new Map();
            for (const item of content.items) {
                const text = JSON.stringify(item);
                const before = said.get(text) ?? 0;
                said.set(text, before + 1);
                rows.set(`${before} ${text}`, item);
            }
            progress(rows.size, count);
            if (hasMoved) {
                return {
                    rows: rows.values().toArray(),
                    count,
                    isComplete: false,
                    problem: 'moved',
                };
            }
            if (content.items.length === 0 || received >= count) {
                const isComplete = rows.size === count;
                return {
                    rows: rows.values().toArray(),
                    count,
                    isComplete,
                    ...(!isComplete && { problem: 'moved' }),
                };
            }
        }
    }

    /**
     * The parameters of a message by their names in small letters, and by their place.
     *
     * @param {unknown} parameters a list of texts ("name=value") or of objects with a name, or an object
     * @returns {Map.<string, string>} the values
     */
    function valuesOf(parameters) {
        const values = new Map();
        const pairs = Array.isArray(parameters)
            ? parameters.map((item) => {
                  if (item !== null && typeof item === 'object') {
                      return [item.key ?? item.name, item.value];
                  }
                  const text = String(item);
                  const cut = text.indexOf('=');
                  return cut === -1 ? [undefined, text] : [text.slice(0, cut), text.slice(cut + 1)];
              })
            : Object.entries(parameters ?? {});
        for (const [place, [name, value]] of pairs.entries()) {
            if (value === undefined || value === null || typeof value === 'object') {
                continue;
            }
            values.set(String(place), String(value));
            if (name !== undefined && name !== null) {
                values.set(String(name).trim().toLowerCase(), String(value));
            }
        }
        return values;
    }

    /**
     * Writes the parameters of a message into the places it leaves for them. A place without a
     * parameter stays as it is.
     *
     * @param {string} text the message
     * @param {unknown} parameters its parameters
     * @returns {string} the message as one reads it
     */
    function filled(text, parameters) {
        const values = valuesOf(parameters);
        return text
            .replaceAll(
                PLACE,
                (place, double, single, percent) =>
                    values.get((double ?? single ?? percent).toLowerCase()) ?? place,
            )
            .trim();
    }

    /**
     * Takes one message apart, whether it is an object or a text as in the downloaded history.
     *
     * @param {unknown} message the message
     * @returns {{text: string, isError: boolean}} what it says, and whether it is marked as an error
     */
    function messageOf(message) {
        if (message === null || typeof message !== 'object') {
            const whole = String(message ?? '');
            const [, text, parameters] = SEGMENT.exec(whole) ?? [];
            return {
                text: text === undefined ? whole.trim() : filled(text, parameters?.split(';')),
                isError: ERROR_LEVEL.test(whole),
            };
        }
        const text = message.message ?? message.text;
        return {
            text: typeof text === 'string' ? filled(text, message.parameters) : '',
            isError: String(message.level ?? '').toLowerCase() === 'error',
        };
    }

    /**
     * Why a send failed, in Marketing Cloud's own words.
     *
     * @param {{message?: string, result?: {messages?: unknown}}} row a row of the history
     * @returns {string} the reason; says so if there is none
     */
    function reasonOf(row) {
        const given = row?.result?.messages;
        const messages = (Array.isArray(given) ? given : String(given ?? '').split('|'))
            .map((message) => messageOf(message))
            .filter(({ text }) => text !== '');
        const errors = messages.filter(({ isError }) => isError);
        const texts = new Set((errors.length ? errors : messages).map(({ text }) => text));
        return [...texts].join(' ') || String(row?.message ?? '').trim() || NO_REASON;
    }

    /**
     * What tells the email activity of a row from the others of the journey.
     *
     * @param {{activityId?: string, activityName?: string}} row a row of the history
     * @returns {string} its id, or else its name
     */
    const activityOf = (row) => String(row.activityId || row.activityName || '');

    /**
     * The email activities of rows, to choose from.
     *
     * @param {object[]} rows rows of the history
     * @returns {{id: string, name: string, count: number}[]} the activities by name, each with its number of rows
     */
    function activitiesOf(rows) {
        const found = new Map();
        for (const row of rows) {
            const id = activityOf(row);
            const entry = found.get(id) ?? { id, name: nameOf(row), count: 0 };
            entry.count++;
            found.set(id, entry);
        }
        return found
            .values()
            .toArray()
            .toSorted((a, b) => a.name.localeCompare(b.name));
    }

    /**
     * The name of the email activity of a row.
     *
     * @param {{activityName?: string}} row a row of the history
     * @returns {string} the name
     */
    const nameOf = (row) => String(row.activityName || NO_NAME);

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsFailedSends = {
        PERIODS,
        PAGE_SIZE,
        routeOf,
        hasRun,
        searchFor,
        readAll,
        reasonOf,
        activityOf,
        activitiesOf,
        nameOf,
    };
})();
