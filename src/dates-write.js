/*
 * SFMC UX Tools — the one way to write a date of Marketing Cloud anew: in the time zone and the way
 * of the signed-in Marketing Cloud user, with a mouse-over that says what Marketing Cloud wrote.
 *
 * It asks nothing of Marketing Cloud: the caller brings the user, as "organization/user/@me"
 * answers, and the raw value. The text of the page's own text node is changed in place, so that an
 * app that keeps hold of that node can go on using it.
 *
 * It needs automation-schedule-zones.js, which the manifest loads before it.
 */
(() => {
    'use strict';

    const zones = globalThis.sfmcUxToolsAutomationZones;
    // settles once the language of the user is known (text.js, the first script of the manifest
    // entry). Dates are written at once; their mouse-overs are said again then
    const { ready } = globalThis.sfmcUxToolsText ?? { ready: Promise.resolve() };
    // a moment that says itself how far from UTC it is written
    const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/;
    // on each element whose date was written anew
    const MARK = 'data-sfmc-ux-tools-date';
    const MARKED = '[data-sfmc-ux-tools-date]';
    // what is known of such an element: its own mouse-over, the one it got, and per text node
    // what was written and what Marketing Cloud wrote
    const marks = new WeakMap();

    /**
     * What is needed of the signed-in user to write dates.
     *
     * @param {object} [me] the answer of "organization/user/@me"
     * @returns {{zone?: string, locale?: string, utcOffset?: string}} the zone and the locale as the browser knows them, each only if it does, and the distance from UTC that Marketing Cloud names for the user
     */
    const userOf = (me) => ({
        zone: zones.zoneOf(me?.timeZone?.key),
        locale: zones.localeOf(me?.locale),
        utcOffset: me?.utcOffset,
    });

    /**
     * Reads a raw date of Marketing Cloud. One without a zone is not read: its zone is not guessed.
     *
     * @param {unknown} raw for example 2026-07-24T11:41:16Z
     * @returns {number|undefined} the point in time, in milliseconds
     */
    function instantOf(raw) {
        const time = typeof raw === 'string' && INSTANT.test(raw) ? Date.parse(raw) : NaN;
        return Number.isNaN(time) ? undefined : time;
    }

    /**
     * Writes a raw date of Marketing Cloud for the user.
     *
     * @param {unknown} raw for example 2026-07-24T11:41:16Z
     * @param {{zone?: string, locale?: string}} user the user, from userOf()
     * @param {boolean} [isNumeric] true for digits only, as Contact Builder writes dates
     * @returns {string|undefined} for example "24 Jul 2026, 13:41", in digits "24/07/2026, 13:41"; nothing if the raw value or the user's zone is not known
     */
    function textOf(raw, { zone, locale }, isNumeric = false) {
        const time = instantOf(raw);
        if (time === undefined || !zone) {
            return;
        }
        return isNumeric && locale
            ? new Intl.DateTimeFormat(locale, {
                  timeZone: zone,
                  year: 'numeric',
                  month: '2-digit',
                  day: '2-digit',
                  hour: 'numeric',
                  minute: '2-digit',
              }).format(time)
            : zones.dateTime(time, zone, locale);
    }

    /**
     * Sets the mouse-over of an element to its own one and what Marketing Cloud wrote in it, or
     * gives it back its own one when nothing in it is written anew any more.
     *
     * @param {Element} element the element
     * @param {{native?: string|null, title?: string, notes: Map.<Text, {value: string, original: string}>}} mark what is known of it
     */
    function label(element, mark) {
        const title = element.getAttribute('title');
        if (mark.title === undefined || title !== mark.title) {
            // the page's own, also where the page has set another one since
            mark.native = title;
        }
        if (mark.notes.size) {
            // one line for all dates of the element that are right as they stand
            const hovers = new Set(
                mark.notes
                    .values()
                    .map(({ original, isSame }) =>
                        isSame ? zones.CHECKED : zones.hoverOf(original),
                    ),
            );
            mark.title = [...(mark.native ? [mark.native] : []), ...hovers].join('\n');
            element.setAttribute('title', mark.title);
            element.setAttribute(MARK, '');
            return;
        }
        marks.delete(element);
        element.removeAttribute(MARK);
        element.removeAttribute('title');
        if (mark.native !== null) {
            element.setAttribute('title', mark.native);
        }
    }

    /**
     * Writes a date anew, with the mouse-over that says what Marketing Cloud wrote; one that is
     * right as it stands gets the mouse-over that says it was checked. An own mouse-over of the
     * element is kept.
     *
     * @param {Text} node the page's text node with the date
     * @param {string} original the date in it, as Marketing Cloud wrote it
     * @param {string} written the date as it is to be
     */
    function put(node, original, written) {
        const element = node.parentElement;
        const mark = marks.get(element) ?? { notes: new Map() };
        marks.set(element, mark);
        if (written !== original) {
            node.nodeValue = node.nodeValue.replace(original, () => written);
        }
        mark.notes.set(node, { value: node.nodeValue, original, isSame: written === original });
        label(element, mark);
    }

    /**
     * Whether a text is one that put() wrote and the page has not changed since.
     *
     * @param {Text} node the text node
     * @returns {boolean} whether it is
     */
    function isWritten(node) {
        const note = marks.get(node.parentElement)?.notes.get(node);
        return note !== undefined && note.value === node.nodeValue;
    }

    /**
     * Whether a text is a date that was checked and left as Marketing Cloud wrote it.
     *
     * @param {Text} node the text node
     * @returns {boolean} whether it is
     */
    const isChecked = (node) =>
        isWritten(node) && marks.get(node.parentElement).notes.get(node).isSame === true;

    /**
     * Takes back what put() said of a text: it is no longer known to be right.
     *
     * @param {Text} node the text node
     */
    function drop(node) {
        const mark = marks.get(node.parentElement);
        if (mark?.notes.delete(node)) {
            label(node.parentElement, mark);
        }
    }

    /**
     * Takes the mouse-over off each element in which the page shows something else by now.
     */
    function tidy() {
        for (const element of document.querySelectorAll(MARKED)) {
            const mark = marks.get(element);
            // a copy that the page made of such an element is not known
            const nodes = [...(mark?.notes.keys() ?? [])];
            const gone = nodes.filter((node) => node.parentNode !== element || !isWritten(node));
            for (const node of gone) {
                mark.notes.delete(node);
            }
            if (gone.length) {
                label(element, mark);
            }
        }
    }

    /**
     * Says the mouse-over of each element with a date written anew again once the language is
     * known: a date written before that would keep an English one.
     */
    async function relabel() {
        await ready;
        for (const element of document.querySelectorAll(MARKED)) {
            const mark = marks.get(element);
            if (mark) {
                label(element, mark);
            }
        }
    }
    relabel();

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsDates = {
        userOf,
        instantOf,
        textOf,
        put,
        isWritten,
        isChecked,
        drop,
        tidy,
    };
})();
