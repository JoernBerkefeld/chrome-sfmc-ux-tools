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
 */
(() => {
    'use strict';

    const LIST = 'automations/automation/definition/';
    const AUTOMATION = 'bulk/automations/automation/definition/';
    // automations per request of the list, as asked and answered live
    const PAGE_SIZE = 50;
    const SCHEDULED = 'scheduled';
    // automations read at the same time: as many requests as a browser sends to one host at once
    const AT_ONCE = 6;

    const byName = (a, b) => a.name.localeCompare(b.name);

    /**
     * Reads the list of automations, page by page.
     *
     * @param {(path: string) => Promise.<object|undefined>} ask asks Marketing Cloud's API
     * @returns {Promise.<object[]|undefined>} the automations as the list has them; nothing if a page cannot be read
     */
    async function list(ask) {
        const entries = [];
        for (;;) {
            const page = await ask(
                `${LIST}?$top=${PAGE_SIZE}&$skip=${entries.length}&view=gridView`,
            );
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
     * @returns {Promise.<{automations: object[], unread: string[], total: number}|undefined>} the automations with a schedule (id, key, name, status, scheduledTime, scheduleObject), the names of those that could not be read, and how many automations there are; nothing if the list cannot be read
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
        /**
         * Reads one automation after the other, until none is waiting.
         */
        async function work() {
            for (let entry = waiting.shift(); entry; entry = waiting.shift()) {
                const answer = await ask(AUTOMATION + encodeURIComponent(entry.id));
                if (!answer) {
                    unread.push(entry.name);
                } else if (answer.scheduleObject) {
                    const { id, key, name, status, scheduledTime, scheduleObject } = answer;
                    automations.push({ id, key, name, status, scheduledTime, scheduleObject });
                }
                progress(++done, of);
            }
        }
        await Promise.all(Array.from({ length: AT_ONCE }, work));
        return { automations: automations.toSorted(byName), unread, total: entries.length };
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsAutomationLoad = { load };
})();
