/*
 * SFMC UX Tools — what the additions to Automation Studio's list of automations (automation-list.js)
 * decide: what the notifications of an automation are, which automations are left alone, and what
 * a change makes of the notifications. Nothing here touches a page or asks Marketing Cloud.
 *
 * Seen live (2026-12-17): the notifications of an automation are "workers", one per address, of
 * the types "Error" and "Complete" only; an automation without any answers without workers.
 * Writing them replaces all of them, so the complete list is sent each time. A refused write can
 * still have stored a part of it, so only what is read back afterwards says what came of it.
 *
 * In this script a worker is {type, address, note}.
 */
(() => {
    'use strict';

    // the two types, called as Automation Studio calls them
    const TYPES = [
        { type: 'Error', label: 'Runtime Error or Skipped Run' },
        { type: 'Complete', label: 'Run Completion' },
    ];
    const KNOWN = new Set(TYPES.map(({ type }) => type));
    // the only channel that was seen
    const CHANNEL = 'Account';
    // what stands between two addresses that are typed or pasted
    const BETWEEN = /[\s,;]+/;
    // what mail programs put around an address
    const AROUND = /^[<"'(]+|[>"')]+$/g;
    const ADDRESS = /^[^\s@,;<>"()]+@[^\s@,;<>"().]+(?:\.[^\s@,;<>"().]+)+$/;
    const NOBODY = 'nobody';

    const UNREADABLE = 'Its notifications could not be read.';
    const STRANGE = 'Its notifications have a form that SFMC UX Tools does not know.';
    const GONE = 'It is not in the list of automations of this business unit any more.';
    const SYSTEM =
        'Marketing Cloud created it for a feature of its own, such as Einstein or Data 360.';
    const NO_KINDS =
        'Its activities could not be read, so it cannot be ruled out that Marketing Cloud created it for a feature of its own.';

    const isRecord = (value) =>
        typeof value === 'object' && value !== null && !Array.isArray(value);
    /**
     * Writes an address so that two spellings of the same one are equal.
     *
     * @param {string} address the address
     * @returns {string} it in small letters
     */
    const same = (address) => address.trim().toLowerCase();

    /**
     * Takes a text that was typed or pasted apart into addresses.
     *
     * @param {string} text addresses with commas, semicolons, spaces or line breaks between them
     * @returns {string[]} each once, as it was written first; also those that are no addresses
     */
    function split(text) {
        const found = new Map();
        for (const part of text.split(BETWEEN)) {
            const address = part.replaceAll(AROUND, '');
            if (address && !found.has(same(address))) {
                found.set(same(address), address);
            }
        }
        return found.values().toArray();
    }

    /**
     * Says whether a text has the form of an email address.
     *
     * @param {string} text the text
     * @returns {boolean} true when it has
     */
    const isAddress = (text) => ADDRESS.test(text);

    /**
     * Reads the notifications of an automation.
     *
     * @param {unknown} answer what Marketing Cloud answered for them; nothing when it did not
     * @returns {{workers?: {type: string, address: string, note: string}[], problem?: string}} the notifications of the two known types, and why they must not be changed, if so; without workers, nothing is known about them
     */
    function read(answer) {
        if (!isRecord(answer) || typeof answer.programId !== 'string') {
            return { problem: UNREADABLE };
        }
        if (answer.workers === undefined && Object.keys(answer).length === 1) {
            return { workers: [] };
        }
        if (!Array.isArray(answer.workers)) {
            return { problem: STRANGE };
        }
        const workers = [];
        let problem;
        for (const worker of answer.workers) {
            const { notificationType, definition, body, channelType } = isRecord(worker)
                ? worker
                : {};
            if (!KNOWN.has(notificationType)) {
                problem =
                    typeof notificationType === 'string' && notificationType
                        ? `It has a notification of the type “${notificationType}”, which SFMC UX Tools does not know.`
                        : STRANGE;
                continue;
            }
            const isText = typeof definition === 'string' && definition.trim() !== '';
            if (
                !isText ||
                // one worker holds one address
                BETWEEN.test(definition.trim()) ||
                (typeof body !== 'string' && body !== undefined && body !== null) ||
                (channelType !== undefined && channelType !== CHANNEL)
            ) {
                problem = STRANGE;
            }
            if (isText) {
                workers.push({
                    type: notificationType,
                    address: definition.trim(),
                    note: typeof body === 'string' ? body : '',
                });
            }
        }
        return problem ? { workers, problem } : { workers };
    }

    /**
     * Says why an automation is left alone, whatever is to be done with it.
     *
     * @param {{processes?: {workerCounts?: {objectTypeId: number}[]}[]}|undefined} entry the automation as the list of Marketing Cloud's API has it; nothing when it is not in there
     * @param {(entry: object) => boolean} isSystem the rule of automation-schedule-load.js
     * @returns {string|undefined} the reason; nothing when it is an automation of the user's own
     */
    function refusal(entry, isSystem) {
        if (!entry) {
            return GONE;
        }
        // the list leaves the steps out where an automation has none
        const { processes = [] } = entry;
        const areKindsKnown =
            Array.isArray(processes) &&
            processes.every(
                (step) =>
                    Array.isArray(step?.workerCounts) &&
                    step.workerCounts.every((kind) => Number.isSafeInteger(kind?.objectTypeId)),
            );
        if (!areKindsKnown) {
            return NO_KINDS;
        }
        return isSystem(entry) ? SYSTEM : undefined;
    }

    /**
     * Keeps the first of several workers with the same type and address.
     *
     * @param {{type: string, address: string}[]} workers the workers
     * @returns {object[]} one per type and address
     */
    function once(workers) {
        const seen = new Set();
        return workers.filter(({ type, address }) => {
            const key = `${type} ${same(address)}`;
            return !seen.has(key) && seen.add(key);
        });
    }

    /**
     * Works out the notifications of one type after a change.
     *
     * @param {object[]} own the workers of that type
     * @param {string} type the type
     * @param {{mode: string, addresses: string[], note?: string}} choice what to do, see plan()
     * @returns {object[]} the workers of that type afterwards
     */
    function planType(own, type, { mode, addresses, note }) {
        if (mode === 'leave' && note === undefined) {
            return own;
        }
        const named = new Set(addresses.map((address) => same(address)));
        const isNamed = ({ address }) => named.has(same(address));
        let kept = own;
        if (mode === 'remove') {
            kept = own.filter((worker) => !isNamed(worker));
        } else if (mode === 'replace') {
            kept = own.filter((worker) => isNamed(worker));
        }
        // Automation Studio has one note per type, so a new address gets the one that is there;
        // where the notes differ, none of them is taken for it
        const notes = new Set(own.map((worker) => worker.note));
        const [shared] = notes.size === 1 ? notes : [''];
        const added =
            mode === 'add' || mode === 'replace'
                ? addresses.map((address) => ({ type, address, note: shared }))
                : [];
        return once([...kept, ...added]).map((worker) => ({
            ...worker,
            note: note ?? worker.note,
        }));
    }

    /**
     * Works out all notifications of an automation after a change.
     *
     * @param {object[]} workers the workers it has
     * @param {Object.<string, {mode: string, addresses: string[], note?: string}>} choices by type what to do: leave, add, remove or replace with the addresses, and the new note of all addresses of the type, if it gets one
     * @returns {object[]} the complete list of its workers afterwards
     */
    function plan(workers, choices) {
        return TYPES.flatMap(({ type }) =>
            planType(
                workers.filter((worker) => worker.type === type),
                type,
                choices[type],
            ),
        );
    }

    /**
     * Says what is wrong with what was chosen in the dialog.
     *
     * @param {Object.<string, {mode: string, addresses: string[], note?: string}>} choices see plan()
     * @returns {string|undefined} what is wrong; nothing when it can be done
     */
    function mistake(choices) {
        for (const { type, label } of TYPES) {
            const { mode, addresses } = choices[type];
            if (mode === 'leave') {
                continue;
            }
            const wrong = addresses.filter((address) => !isAddress(address));
            // an address to remove only has to be one that is there
            if (mode !== 'remove' && wrong.length) {
                return `${label}: ${wrong.map((address) => `“${address}”`).join(', ')} ${wrong.length === 1 ? 'is not an email address' : 'are not email addresses'}.`;
            }
            if (mode !== 'replace' && !addresses.length) {
                return `${label}: enter at least one address to ${mode}.`;
            }
        }
        const isChosen = TYPES.some(
            ({ type }) => choices[type].mode !== 'leave' || choices[type].note !== undefined,
        );
        return isChosen ? undefined : 'Nothing to change was chosen yet.';
    }

    /**
     * Writes a note so that other line ends and spaces around it do not make it another one.
     *
     * @param {string} note the note
     * @returns {string} it, to compare it
     */
    const plain = (note) => note.replaceAll('\r\n', '\n').trim();

    /**
     * Writes notifications so that two lists that hold the same ones are equal.
     *
     * @param {object[]} workers the workers
     * @returns {string} them, in an order of their own
     */
    const comparable = (workers) =>
        JSON.stringify(
            workers
                .map(({ type, address, note }) =>
                    JSON.stringify([type, same(address), plain(note)]),
                )
                .toSorted((a, b) => a.localeCompare(b)),
        );

    /**
     * Says whether two lists hold the same notifications, in whatever order.
     *
     * @param {object[]} one the workers
     * @param {object[]} other the workers it is compared with
     * @returns {boolean} true when they do
     */
    function isSame(one, other) {
        return comparable(one) === comparable(other);
    }

    /**
     * Writes what is sent to Marketing Cloud to store notifications.
     *
     * @param {string} id the automation, as the list names it
     * @param {object[]} workers all its workers
     * @returns {object} the request
     */
    const request = (id, workers) => ({
        programId: id,
        workers: workers.map(({ type, address, note }) => ({
            programId: id,
            notificationType: type,
            definition: address,
            body: note,
            channelType: CHANNEL,
        })),
    });

    /**
     * Writes who is told about one type.
     *
     * @param {object[]} workers all workers of an automation
     * @param {string} type the type
     * @returns {string} the addresses, those with the same note together
     */
    function written(workers, type) {
        const byNote = new Map();
        const own = workers.filter((worker) => worker.type === type);
        for (const { address, note } of own) {
            byNote.set(note, [...(byNote.get(note) ?? []), address]);
        }
        return (
            [...byNote]
                .map(([note, addresses]) =>
                    note ? `${addresses.join(', ')} (note: “${note}”)` : addresses.join(', '),
                )
                .join('; ') || NOBODY
        );
    }

    /**
     * Writes who is told about both types.
     *
     * @param {object[]} workers all workers of an automation
     * @returns {string} the types with their addresses and notes
     */
    const summary = (workers) =>
        TYPES.map(({ type, label }) => `${label}: ${written(workers, type)}`).join('; ');

    /**
     * Lists the addresses that some automations have now, by type.
     *
     * @param {object[][]} lists the workers of each automation
     * @returns {Object.<string, {address: string, count: number}[]>} by type each address with the number of automations that have it, the most frequent first
     */
    function used(lists) {
        const workers = lists.flatMap((list) => once(list));
        return Object.fromEntries(
            TYPES.map(({ type }) => {
                const found = new Map();
                for (const worker of workers) {
                    if (worker.type !== type) {
                        continue;
                    }

                    const key = same(worker.address);
                    const known = found.get(key) ?? { address: worker.address, count: 0 };
                    found.set(key, { ...known, count: known.count + 1 });
                }
                const addresses = found
                    .values()
                    .toArray()
                    .toSorted((a, b) => b.count - a.count || a.address.localeCompare(b.address));
                return [type, addresses];
            }),
        );
    }

    /**
     * Works out what the symbol of an automation shows.
     *
     * @param {{workers?: object[], problem?: string}|undefined} state its notifications, see read(); nothing while they are being read
     * @returns {{halves: {type: string, isOn: boolean}[], isKnown: boolean, hover: string}} which halves are lit, whether anything is known, and what is said under the mouse
     */
    function symbol(state) {
        const workers = state?.workers;
        const lines = workers
            ? TYPES.map(({ type, label }) => `${label}: ${written(workers, type)}`)
            : [state ? state.problem : 'Reading …'];
        if (workers && state.problem) {
            lines.push(state.problem);
        }
        return {
            halves: TYPES.map(({ type }) => ({
                type,
                isOn: Boolean(workers?.some((worker) => worker.type === type)),
            })),
            isKnown: Boolean(workers),
            hover: ['SFMC UX Tools: who gets an email about this automation', ...lines].join('\n'),
        };
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsAutomationListRule = {
        TYPES,
        split,
        isAddress,
        same,
        read,
        refusal,
        plan,
        mistake,
        isSame,
        request,
        written,
        summary,
        used,
        symbol,
    };
})();
