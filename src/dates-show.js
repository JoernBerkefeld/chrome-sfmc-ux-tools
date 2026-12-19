/*
 * SFMC UX Tools — corrects dates and times in the frames of Automation Studio, Contact Builder,
 * Email Studio, Journey Builder, CloudPages and MobileConnect: they are shown in the time zone and the way of the
 * signed-in Marketing Cloud user. Which dates, and why, is told in dates-rule.js; dates-write.js
 * writes them, with what Marketing Cloud wrote as the mouse-over.
 *
 * The raw dates come from dates-page.js, which reads the answers to the page's own requests along.
 * The user comes from the Marketing Cloud page around the frame (dates-shell.js), because not every
 * app was seen to answer who is signed in. Without the user nothing is changed.
 */
(() => {
    'use strict';

    // the Marketing Cloud page of the same stack
    const stack = /^[\w-]+\.([a-z\d]+)\.(?:marketingcloudapps|exacttarget)\.com$/.exec(
        location.hostname,
    )?.[1];
    if (!stack || top === globalThis) {
        return;
    }
    const dates = globalThis.sfmcUxToolsDates;
    const rule = globalThis.sfmcUxToolsDatesRule;
    const READ_EVENT = 'sfmc-ux-tools:dates:read';
    const USER_MESSAGE = 'sfmc-ux-tools:dates:user';
    const SHELL = `https://mc.${stack}.exacttarget.com`;
    // a text that may hold a time of day
    const TIME = /\d[:.]\d{2}/;
    // what the user types in, and what is no text of the page
    const NOT_SHOWN = 'script, style, textarea, [contenteditable], .CodeMirror, .ace_editor';
    const browserZone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
    // the raw dates of each item, by each of its ids
    const known = new Map();
    // the texts that stay as they are, with all that was looked at to find that out
    let settled = new WeakMap();
    let user;
    let isAsked = false;
    let isUnanswered = false;

    /**
     * Asks the Marketing Cloud page who is signed in. It is asked again only after an answer
     * without a user, and then once the page has read more or went elsewhere.
     */
    function askUser() {
        if (isAsked) {
            return;
        }
        isAsked = true;
        top.postMessage({ type: USER_MESSAGE }, SHELL);
    }

    /**
     * Lets the next look at the page ask for the user again, if the last answer had none.
     */
    function askAgain() {
        if (!isUnanswered) {
            return;
        }

        isUnanswered = false;
        isAsked = false;
    }

    /**
     * Brings the dates of the open page in line with the user. Done over again it changes nothing:
     * what it wrote is left alone until the page writes something else there.
     */
    function sync() {
        dates.tidy();
        const page = rule.pageOf(location);
        if (!page) {
            return;
        }
        if (!user) {
            askUser();
            return;
        }
        const root = page.within ? document.querySelector(page.within) : document.body;
        if (!root) {
            return;
        }
        const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = texts.nextNode(); node; node = texts.nextNode()) {
            const element = node.parentElement;
            // a date that was only checked is checked again when its row shows another item
            const isChecked = dates.isChecked(node);
            if (
                !TIME.test(node.nodeValue) ||
                (!isChecked && dates.isWritten(node)) ||
                element.closest(NOT_SHOWN)
            ) {
                continue;
            }
            // a long list changes often, and most of its dates are right
            const seen = [location.hash, node.nodeValue, rule.rowOf(element)?.outerHTML].join('\n');
            if (settled.get(node) === seen) {
                continue;
            }
            const items = () => rule.itemsOf(element, page, location.hash, known);
            const found = rule.correct(node.nodeValue, page, user, items, browserZone);
            if (found) {
                dates.put(node, found.original, found.written);
            } else if (isChecked) {
                dates.drop(node);
            }
            if (!found || found.written === found.original) {
                settled.set(node, seen);
            }
        }
    }

    addEventListener('message', (event) => {
        const { data, origin, source } = event;
        if (source !== top || origin !== SHELL || data?.type !== USER_MESSAGE) {
            return;
        }
        if (!data.user) {
            isUnanswered = true;
            return;
        }
        user = dates.userOf(data.user);
        settled = new WeakMap();
        sync();
    });
    document.addEventListener(READ_EVENT, (event) => {
        for (const { ids, dates: raw } of JSON.parse(event.detail)) {
            for (const id of ids) {
                const key = rule.same(id);
                known.set(key, { ...known.get(key), ...raw });
            }
        }
        settled = new WeakMap();
        askAgain();
        sync();
    });
    addEventListener('hashchange', () => {
        askAgain();
        sync();
    });
    // lists are filled, sorted, searched and paged without a new page
    new MutationObserver(sync).observe(document, {
        childList: true,
        subtree: true,
        characterData: true,
    });
    sync();
})();
