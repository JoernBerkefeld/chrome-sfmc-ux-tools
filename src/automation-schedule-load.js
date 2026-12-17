/*
 * SFMC UX Tools — reads the schedules of all automations of the business unit the session is in:
 * the list page by page, as Automation Studio's own list asks for it, then each scheduled
 * automation the way its own page asks for it. automation-calendar.js draws them.
 *
 * Nothing here touches a page: the caller hands in the way to ask, so that each page passes its
 * own address of Marketing Cloud's API.
 *
 * Seen live (2026-12-13): the list has no schedule in it, only "automationType" (scheduled or
 * not) and the next run; the rule, start and time zone are only in each automation's own answer.
 *
 * Seen live (2026-12-14): the runs of an automation are asked for one automation at a time, by
 * the moments they started between, in UTC; the answer has the newest first and says how many
 * there are in all. A run the schedule started names the moment it was planned for; a run started
 * by hand names the next planned run instead. How long an automation takes on average, in
 * seconds, and over how many runs, is an answer of its own.
 *
 * Seen live (2026-12-15): "$skip" of the list counts pages, that of the runs counts runs. The
 * list names the kinds of activities of each automation.
 */
(() => {
    'use strict';

    const LIST = 'automations/automation/definition/';
    const AUTOMATION = 'bulk/automations/automation/definition/';
    const HEALTH = 'automations/automation/definition/health/';
    const RUNS = 'automations/automation/instance/';
    const SECOND = 1000;
    const ACTIVE = 'active';
    // runs per request: asked and answered live for an automation with fewer runs. Should
    // Marketing Cloud give fewer at a time, more requests follow: each asks for what is missing
    const RUNS_AT_ONCE = 500;
    // automations per request of the list, as asked and answered live
    const PAGE_SIZE = 50;
    const SCHEDULED = 'scheduled';
    // the kind of the Data Factory Utility activity. Marketing Cloud creates automations of
    // nothing else for its own features, such as Einstein Engagement Scoring and data sent to
    // Data 360
    const DATA_FACTORY_UTILITY = 425;
    // automations read at the same time: as many requests as a browser sends to one host at once
    const AT_ONCE = 6;

    const byName = (a, b) => a.name.localeCompare(b.name);

    /**
     * Lets a few workers take one thing after the other from a list, until none is waiting.
     *
     * @param {object[]} waiting what is to be done; emptied
     * @param {(item: object) => Promise.<void>} act does one
     * @returns {Promise.<void>} when all are done
     */
    async function each(waiting, act) {
        /**
         * Does one after the other, until none is waiting.
         */
        async function work() {
            for (let item = waiting.shift(); item; item = waiting.shift()) {
                await act(item);
            }
        }
        await Promise.all(Array.from({ length: AT_ONCE }, work));
    }

    /**
     * A moment as Marketing Cloud writes it, as a point in time.
     *
     * @param {string} [text] the moment, in UTC
     * @returns {number|undefined} the point in time; nothing without one
     */
    const moment = (text) => (text && Date.parse(text)) || undefined;

    /**
     * Whether Marketing Cloud created an automation for a feature of its own.
     *
     * @param {{processes?: {workerCounts?: {objectTypeId: number}[]}[]}} entry the automation as the list has it
     * @returns {boolean} whether all its activities are of the kind such automations have
     */
    function isSystem({ processes = [] }) {
        const kinds = processes.flatMap(({ workerCounts = [] }) => workerCounts);
        return (
            kinds.length > 0 &&
            kinds.every(({ objectTypeId }) => objectTypeId === DATA_FACTORY_UTILITY)
        );
    }

    /**
     * Reads the list of automations, page by page.
     *
     * @param {(path: string) => Promise.<object|undefined>} ask asks Marketing Cloud's API
     * @returns {Promise.<object[]|undefined>} the automations as the list has them; nothing if a page cannot be read
     */
    async function list(ask) {
        const entries = [];
        for (let index = 0; ; index++) {
            const page = await ask(`${LIST}?$top=${PAGE_SIZE}&$skip=${index}&view=gridView`);
            if (!Array.isArray(page?.entry)) {
                return;
            }
            entries.push(...page.entry);
            if (!page.entry.length || entries.length >= page.totalResults) {
                return entries;
            }
        }
    }

    /**
     * Reads every automation of the business unit that has a schedule.
     *
     * @param {(path: string) => Promise.<object|undefined>} ask asks Marketing Cloud's API; nothing for no answer
     * @param {(done: number, of: number) => void} [progress] told after each automation that was read
     * @returns {Promise.<{automations: object[], unread: string[], total: number}|undefined>} the automations with a schedule (id, key, name, status, scheduledTime, scheduleObject, isSystem if Marketing Cloud created it for itself, and where it has run: average, how long it takes in milliseconds, and runCount, over how many runs), the names of those that could not be read, and how many automations there are; nothing if the list cannot be read
     */
    async function load(ask, progress = () => {}) {
        const entries = await list(ask);
        if (!entries) {
            return;
        }
        const waiting = entries.filter((entry) => entry.automationType === SCHEDULED);
        const of = waiting.length;
        const automations = [];
        const unread = [];
        let done = 0;
        await each(waiting, async (entry) => {
            const answer = await ask(AUTOMATION + encodeURIComponent(entry.id));
            if (!answer) {
                unread.push(entry.name);
            } else if (answer.scheduleObject) {
                const { id, key, name, status, scheduledTime, scheduleObject } = answer;
                const automation = { id, key, name, status, scheduledTime, scheduleObject };
                if (isSystem(entry)) {
                    automation.isSystem = true;
                }
                // only a schedule that is active has runs to come, which are drawn that long
                const health =
                    scheduleObject.scheduleStatus === ACTIVE &&
                    (await ask(`${HEALTH}${encodeURIComponent(entry.id)}/`));
                const runCount = Number(health?.count);
                if (health && runCount > 0 && Number(health.averageTime) > 0) {
                    automation.average = Number(health.averageTime) * SECOND;
                    automation.runCount = runCount;
                }
                automations.push(automation);
            }
            progress(++done, of);
        });
        return { automations: automations.toSorted(byName), unread, total: entries.length };
    }

    /**
     * Reads the runs of automations that started between two moments.
     *
     * @param {(path: string) => Promise.<object|undefined>} ask asks Marketing Cloud's API; nothing for no answer
     * @param {{id: string}[]} automations the automations
     * @param {number} from the first moment
     * @param {number} to the moment after the last
     * @param {(done: number, of: number) => void} [progress] told after each automation that was read
     * @returns {Promise.<Map.<string, object[]|undefined>>} per automation its runs (id, start, end, planned: the moment the run names as planned, status, once: started to run once); nothing for an automation whose runs cannot be read
     */
    async function history(ask, automations, from, to, progress = () => {}) {
        const found = new Map();
        const of = automations.length;
        let done = 0;
        const between = `&begin_date=${new Date(from).toISOString()}&end_date=${new Date(to).toISOString()}`;
        await each([...automations], async ({ id }) => {
            const runs = [];
            for (;;) {
                const page = await ask(
                    `${RUNS}?definition_id=${encodeURIComponent(id)}${between}&order_by=StartTime desc&$top=${RUNS_AT_ONCE}&$skip=${runs.length}`,
                );
                if (!Array.isArray(page?.entry)) {
                    found.set(id);
                    break;
                }
                runs.push(...page.entry);
                if (!page.entry.length || runs.length >= page.totalResults) {
                    found.set(
                        id,
                        runs
                            .filter((run) => moment(run.startTime))
                            .map((run) => ({
                                id: run.id,
                                start: moment(run.startTime),
                                end: moment(run.completedTime),
                                planned: moment(run.scheduledTime),
                                status: run.status,
                                once: run.isRunOnce === true,
                            })),
                    );
                    break;
                }
            }
            progress(++done, of);
        });
        return found;
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsAutomationLoad = { load, history, list, each, isSystem };
})();
