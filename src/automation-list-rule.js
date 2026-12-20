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
 *
 * Seen live (2026-12-18): the answer for one automation names its "status" (Scheduled,
 * PausedSchedule, Running, Ready, Building, …), its "automationType" (scheduled, …) and, in
 * "scheduleObject", the id of its schedule and its "scheduleStatus" (active, paused, …). Only the
 * scheduleStatus says whether a schedule is on. Pausing and activating send the id of the
 * automation and that of its schedule; what they answer proves nothing, so the automation is read
 * again afterwards.
 */
(() => {
    'use strict';

    // the texts in the language of the user, from text.js, the first script of the manifest entry.
    // Without it the English texts are shown as they are written here
    const { t } = globalThis.sfmcUxToolsText ?? { t: (english) => english };
    // the two types, called as Automation Studio calls them; in the language of the user once
    // they are asked for
    const TYPES = [
        {
            type: 'Error',
            /**
             * What Automation Studio calls the type.
             *
             * @returns {string} its name in the language of the user
             */
            get label() {
                return t('Runtime Error or Skipped Run');
            },
        },
        {
            type: 'Complete',
            /**
             * What Automation Studio calls the type.
             *
             * @returns {string} its name in the language of the user
             */
            get label() {
                return t('Run Completion');
            },
        },
    ];
    const KNOWN = new Set(TYPES.map(({ type }) => type));
    // the only channel that was seen
    const CHANNEL = 'Account';
    // what stands between two addresses that are typed or pasted
    const BETWEEN = /[\s,;]+/;
    // what mail programs put around an address
    const AROUND = /^[<"'(]+|[>"')]+$/g;
    const ADDRESS = /^[^\s@,;<>"()]+@[^\s@,;<>"().]+(?:\.[^\s@,;<>"().]+)+$/;

    /**
     * Says that the notifications of an automation are not what is known here.
     *
     * @returns {string} that
     */
    const strange = () => t('Its notifications have a form that SFMC UX Tools does not know.');

    // how the answer for one automation names a schedule that is on, and one that is paused
    const ACTIVE = 'active';
    const PAUSED = 'paused';
    const SCHEDULED = 'scheduled';
    // what "status" says where an automation must be left alone, without spaces and capitals
    const RUNNING = 'running';
    const BUILDING = 'building';
    // an automation that waits for a file, or whose schedule is on
    const WAITING = new Set(['awaitingtrigger', 'scheduled']);
    // the statuses in which an automation does nothing and waits for nothing: only then it is
    // deleted. Marketing Cloud may have others, or get new ones, of which nothing is known here
    const IDLE = new Set([
        'building',
        'buildingerror',
        'error',
        'inactivetrigger',
        'pausedschedule',
        'ready',
        'stopped',
    ]);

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
            return { problem: t('Its notifications could not be read.') };
        }
        if (answer.workers === undefined && Object.keys(answer).length === 1) {
            return { workers: [] };
        }
        if (!Array.isArray(answer.workers)) {
            return { problem: strange() };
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
                        ? t(
                              'It has a notification of the type “{type}”, which SFMC UX Tools does not know.',
                              { type: notificationType },
                          )
                        : strange();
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
                problem = strange();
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
            return t('It is not in the list of automations of this business unit any more.');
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
            return t(
                'Its activities could not be read, so it cannot be ruled out that Marketing Cloud created it for a feature of its own.',
            );
        }
        return isSystem(entry)
            ? t(
                  'Marketing Cloud created it for a feature of its own, such as Einstein or Data 360.',
              )
            : undefined;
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
     * @param {{add: string[], remove: string[], note?: string}} choice what to do, see plan()
     * @returns {object[]} the workers of that type afterwards; the very ones it has where nothing was chosen
     */
    function planType(own, type, { add, remove, note }) {
        if (note === undefined && !add.length && !remove.length) {
            return own;
        }
        const gone = new Set(remove.map((address) => same(address)));
        const kept = own.filter(({ address }) => !gone.has(same(address)));
        // Automation Studio has one note per type, so a new address gets the one that is there;
        // where the notes differ, none of them is taken for it
        const notes = new Set(own.map((worker) => worker.note));
        const [shared] = notes.size === 1 ? notes : [''];
        // only what is added is looked at: an address the automation holds twice stays twice
        const held = new Set(kept.map(({ address }) => same(address)));
        const added = once(add.map((address) => ({ type, address, note: shared }))).filter(
            ({ address }) => !held.has(same(address)),
        );
        return [...kept, ...added].map((worker) => ({
            ...worker,
            note: note ?? worker.note,
        }));
    }

    /**
     * Works out all notifications of an automation after a change.
     *
     * @param {object[]} workers the workers it has
     * @param {Object.<string, {add: string[], remove: string[], note?: string}>} choices by type the addresses that all are to have, those that none is to have, and the new note of all addresses of the type, if it gets one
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
     * @param {Object.<string, {add: string[], remove: string[], note?: string}>} choices see plan()
     * @returns {string|undefined} what is wrong; nothing when it can be done
     */
    function mistake(choices) {
        for (const { type, label } of TYPES) {
            // an address to remove only has to be one that is there
            const wrong = choices[type].add.filter((address) => !isAddress(address));
            if (wrong.length) {
                return t(
                    '{label}: {addresses} {count, plural, one {is not an email address} other {are not email addresses}}.',
                    {
                        label,
                        addresses: wrong.map((address) => `“${address}”`).join(', '),
                        count: wrong.length,
                    },
                );
            }
        }
        const isChosen = TYPES.some(({ type }) => {
            const { add, remove, note } = choices[type];
            return add.length > 0 || remove.length > 0 || note !== undefined;
        });
        return isChosen ? undefined : t('Nothing to change was chosen yet.');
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
                    note
                        ? t('{addresses} (note: “{note}”)', {
                              addresses: addresses.join(', '),
                              note,
                          })
                        : addresses.join(', '),
                )
                .join('; ') || t('nobody')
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
            : [state ? state.problem : t('Reading …')];
        if (workers && state.problem) {
            lines.push(state.problem);
        }
        return {
            halves: TYPES.map(({ type }) => ({
                type,
                isOn: Boolean(workers?.some((worker) => worker.type === type)),
            })),
            isKnown: Boolean(workers),
            hover: [t('SFMC UX Tools: who gets an email about this automation'), ...lines].join(
                '\n',
            ),
        };
    }

    /**
     * Says whether an answer for one automation holds what the rules below go by.
     *
     * @param {unknown} detail what Marketing Cloud answered for the automation; nothing when it did not
     * @returns {boolean} true when it names the automation and its status
     */
    const isDetail = (detail) =>
        isRecord(detail) &&
        typeof detail.id === 'string' &&
        detail.id !== '' &&
        typeof detail.status === 'string';

    /**
     * Writes a status so that other capitals and spaces do not make it another one.
     *
     * @param {string} status the status, as Marketing Cloud names it
     * @returns {string} it, to compare it
     */
    const plainStatus = (status) => status.replaceAll(/\s+/g, '').toLowerCase();

    /**
     * Reads whether the schedule of an automation is on.
     *
     * @param {unknown} detail the answer for the automation
     * @returns {string|undefined} "active", "paused" or whatever else Marketing Cloud says, in small letters; nothing without a schedule or without a word for it
     */
    function scheduleState(detail) {
        const said =
            isRecord(detail) && isRecord(detail.scheduleObject)
                ? detail.scheduleObject.scheduleStatus
                : undefined;
        return typeof said === 'string' ? said.toLowerCase() : undefined;
    }

    /**
     * Says why the schedule of an automation cannot be paused or activated.
     *
     * @param {unknown} detail the answer for the automation; nothing when there is none
     * @param {string} mode pause or activate
     * @returns {string|undefined} the reason; nothing when it can be done
     */
    function scheduleRefusal(detail, mode) {
        if (!isDetail(detail)) {
            return t('Its details could not be read.');
        }
        const { automationType, scheduleObject, status } = detail;
        const hasSchedule =
            automationType === SCHEDULED &&
            isRecord(scheduleObject) &&
            typeof scheduleObject.id === 'string' &&
            scheduleObject.id !== '';
        if (!hasSchedule) {
            return t('It has no schedule.');
        }
        if (![ACTIVE, PAUSED].includes(scheduleState(detail))) {
            return t('Its schedule has ended or was never set.');
        }
        return mode === 'activate' && plainStatus(status) === BUILDING
            ? t('It has no activities yet.')
            : undefined;
    }

    /**
     * Says why an automation cannot be deleted.
     *
     * @param {unknown} detail the answer for the automation; nothing when there is none
     * @returns {string|undefined} the reason; nothing when it can be deleted
     */
    function deleteRefusal(detail) {
        if (!isDetail(detail)) {
            return t('Its details could not be read.');
        }
        const status = plainStatus(detail.status);
        if (status === RUNNING) {
            return t('It is running now.');
        }
        if (scheduleState(detail) === ACTIVE || WAITING.has(status)) {
            return t('Its schedule or trigger is active: pause it first.');
        }
        return IDLE.has(status)
            ? undefined
            : t('Its status “{status}” is not known here, so it is left alone.', {
                  status: detail.status,
              });
    }

    /**
     * Says whether the schedule of an automation is already what it is to be.
     *
     * @param {unknown} detail the answer for the automation
     * @param {string} mode pause or activate
     * @returns {boolean} true when it is paused, or active
     */
    const isDone = (detail, mode) => scheduleState(detail) === (mode === 'pause' ? PAUSED : ACTIVE);

    /**
     * Says whether an automation still is what the preview showed.
     *
     * @param {object} shown the answer for the automation the preview was made of
     * @param {unknown} now the answer for it right before it is changed
     * @param {string} mode pause, activate or delete
     * @returns {boolean} true when it is: for a deletion the same automation with the same name, else the same schedule in the same state
     */
    function isAsShown(shown, now, mode) {
        if (!isDetail(now) || now.id !== shown.id) {
            return false;
        }
        return mode === 'delete'
            ? now.name === shown.name
            : isRecord(now.scheduleObject) &&
                  now.scheduleObject.id === shown.scheduleObject.id &&
                  scheduleState(now) === scheduleState(shown);
    }

    /**
     * Writes what is sent to Marketing Cloud to pause or activate the schedule of an automation.
     *
     * @param {{id: string, scheduleObject: {id: string}}} detail the answer for the automation
     * @returns {object} the request
     */
    const scheduleRequest = ({ id, scheduleObject }) => ({
        id,
        scheduleObject: { id: scheduleObject.id },
    });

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
        isDetail,
        scheduleState,
        scheduleRefusal,
        deleteRefusal,
        isDone,
        isAsShown,
        scheduleRequest,
    };
})();
