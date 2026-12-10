/*
 * SFMC UX Tools - content script for Setup > Security Settings, on the members host of
 * Marketing Cloud (members.<stack>.exacttarget.com). Read only: it never clicks Edit or Save, and
 * the only request it sends is a GET of the Security Settings page.
 *
 * - parse(document) reads the settings that the page shows, by section.
 * - In the hidden Init.aspx frame that the Marketing Cloud page always holds, it answers the
 *   Marketing Cloud page's request for the settings of the business unit the session is in.
 * - On the Security Settings page inside Setup, it adds "Compare business units" to the page's
 *   toolbar, which asks the Marketing Cloud page to open the comparison.
 */
(() => {
    'use strict';

    const READ = 'sfmc-ux-tools:security:read';
    const VALUES = 'sfmc-ux-tools:security:values';
    const COMPARE = 'sfmc-ux-tools:security:compare';
    const READY = 'sfmc-ux-tools:security:ready';
    const PAGE = '/Content/Administration/SecuritySettings.aspx';
    const MARK = 'data-sfmc-ux-tools-security-compare';
    const LABEL = 'Compare business units';
    const HINT = 'SFMC UX Tools: compares the security settings of all business units you can open';
    const NOT_READ = 'Security Settings could not be read in this business unit.';
    const FAILED = 'Security Settings could not be read, because the request failed.';
    const HEADING = 'Section_heading';
    const LABELS = 'div[class*="form-element-label"]';
    // the elements that hold a value: lbl… spans, and the spans of the connection rows
    const VALUE_SPANS = 'span[id^="lbl"], span[id$="ConnectionTypeState"]';
    const VALUE_CELL = 'div.form-element.info-text';
    const MEMBERS_HOST = /^members\.([a-z\d-]+)\.exacttarget\.com$/i;
    const INIT_PAGE = /\/init\.aspx$/i;

    /**
     * Collapses the whitespace of a text.
     *
     * @param {string} [text] the text
     * @returns {string} the text on one line, trimmed
     */
    const clean = (text = '') => text.replaceAll(/\s+/g, ' ').trim();

    /**
     * Tells whether an element or one of its ancestors is hidden by its own markup.
     *
     * @param {Element} element the element
     * @returns {boolean} true when it is not shown
     */
    function isHidden(element) {
        for (let node = element; node; node = node.parentElement) {
            if (
                node.hidden ||
                node.style?.display === 'none' ||
                node.style?.visibility === 'hidden'
            ) {
                return true;
            }
        }
        return false;
    }

    /**
     * Finds the label of a row: the one that belongs to the row itself, else the first in it.
     *
     * @param {Element} row the row
     * @returns {Element|undefined} the label
     */
    function labelOf(row) {
        const labels = [...row.querySelectorAll(LABELS)];
        return labels.find((label) => label.closest('tr') === row) ?? labels[0];
    }

    /**
     * Reads one row of a section.
     *
     * @param {Element} row the row
     * @param {Element} label its label
     * @returns {{key: string, label: string, value: string}|undefined} the row, or nothing for a row
     * without a value, such as a row that only holds a link
     */
    function readRow(row, label) {
        const name = clean(label.textContent);
        const spans = [...row.querySelectorAll(VALUE_SPANS)].filter((span) => !isHidden(span));
        if (spans.length) {
            return {
                key: spans[0].id,
                label: name,
                value: spans.map((span) => clean(span.textContent)).join(', '),
            };
        }
        const cell = row.querySelector(VALUE_CELL);
        if (!cell) {
            return;
        }
        const copy = cell.cloneNode(true);
        for (const link of copy.querySelectorAll('a')) {
            link.remove();
        }
        const value = clean(copy.textContent);
        return value ? { key: name, label: name, value } : undefined;
    }

    /**
     * Reads the settings that a Security Settings page shows.
     *
     * @param {Document} page the page
     * @returns {{sections: {id: string, title: string, rows: {key: string, label: string, value: string}[]}[]}}
     * the shown sections that have at least one shown value, in the order of the page
     */
    function parse(page) {
        const sections = [];
        for (const heading of page.querySelectorAll(`[id$="${CSS.escape(HEADING)}"]`)) {
            const id = heading.id.slice(0, -'_heading'.length);
            const content = page.querySelector(`[id="${CSS.escape(id)}_content"]`);
            if (!content || isHidden(heading) || isHidden(content)) {
                continue;
            }
            const title = clean(
                (heading.querySelector('.section-heading-text') ?? heading).textContent,
            );
            const rows = [];
            const taken = [];
            for (const row of content.querySelectorAll('tr')) {
                if (taken.some((outer) => outer.contains(row))) {
                    continue;
                }
                const label = labelOf(row);
                if (!label || label.closest('tr') !== row || isHidden(row)) {
                    continue;
                }
                taken.push(row);
                const read = readRow(row, label);
                if (read) {
                    rows.push(read);
                }
            }
            if (rows.length) {
                sections.push({ id, title, rows });
            }
        }
        return { sections };
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the tests reach parse only through the global object
    globalThis.sfmcUxToolsSecuritySettings = { parse };

    /**
     * Reads the Security Settings of the business unit the session is in.
     *
     * @returns {Promise.<{data?: object, error?: string}>} the settings, or why they were not read
     */
    async function readSettings() {
        try {
            const response = await fetch(PAGE, { credentials: 'same-origin', cache: 'no-store' });
            if (response.status !== 200) {
                return {
                    error: `Security Settings could not be read: Marketing Cloud answered with status ${response.status}.`,
                };
            }
            const data = parse(new DOMParser().parseFromString(await response.text(), 'text/html'));
            return data.sections.length ? { data } : { error: NOT_READ };
        } catch {
            return { error: FAILED };
        }
    }

    /**
     * In the Init.aspx frame: answers the Marketing Cloud page's requests for the settings.
     *
     * @param {string} mcOrigin origin of the Marketing Cloud page of the same stack
     */
    function answerReads(mcOrigin) {
        window.addEventListener('message', async (event) => {
            const { data } = event;
            if (
                event.source !== window.top ||
                event.origin !== mcOrigin ||
                data?.type !== READ ||
                typeof data.id !== 'string'
            ) {
                return;
            }
            const answer = await readSettings();
            window.top.postMessage({ type: VALUES, id: data.id, ...answer }, mcOrigin);
        });
        // tells the Marketing Cloud page that requests are heard now, so that it asks (again)
        window.top.postMessage({ type: READY }, mcOrigin);
    }

    /**
     * On the Security Settings page inside Setup: adds "Compare business units" after Edit in the
     * page's own toolbar, once.
     *
     * @param {string} mcOrigin origin of the Marketing Cloud page of the same stack
     */
    function addCompare(mcOrigin) {
        const edit = [...document.querySelectorAll('#toolbar1 td.ToolbarItem')].find(
            (item) => clean(item.querySelector(':scope td.ca_tb_txt')?.textContent) === 'Edit',
        );
        if (!edit || document.querySelector(`[${CSS.escape(MARK)}]`)) {
            return;
        }
        const item = document.createElement('td');
        item.className = edit.className;
        item.setAttribute(MARK, '');
        item.title = HINT;
        item.style.cursor = 'pointer';
        item.innerHTML =
            '<table><tbody><tr><td class="ca_tb_img"><img alt=""></td><td class="ca_tb_txt"><nobr></nobr></td></tr></tbody></table>';
        const icon = item.querySelector('img');
        icon.src = chrome.runtime.getURL('icons/icon.svg');
        icon.width = 16;
        icon.height = 16;
        item.querySelector('nobr').textContent = LABEL;
        item.addEventListener('click', () => {
            window.top.postMessage({ type: COMPARE }, mcOrigin);
        });
        edit.after(item);
    }

    // only framed pages of a members host talk to the Marketing Cloud page of their own stack
    const stack = window.top === globalThis ? undefined : MEMBERS_HOST.exec(location.hostname)?.[1];
    const shellOrigin = stack && `https://mc.${stack}.exacttarget.com`;
    if (shellOrigin && INIT_PAGE.test(location.pathname)) {
        answerReads(shellOrigin);
    } else if (
        shellOrigin &&
        location.pathname.toLowerCase().endsWith(PAGE.toLowerCase()) &&
        new URLSearchParams(location.search).get('hostApp') === 'mcsetup'
    ) {
        addCompare(shellOrigin);
    }
})();
