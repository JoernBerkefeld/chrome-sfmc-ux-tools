/*
 * SFMC UX Tools - content script for Setup > Security Settings, on the members host of
 * Marketing Cloud (members.<stack>.exacttarget.com). Read only: it never clicks Edit or Save, and
 * the only requests it sends are GETs of the Security Settings page and of the Login IP Allowlist
 * page.
 *
 * - parse(document) reads the settings that the page shows, by section.
 * - parseAllowlist(document) reads the entries of the Login IP Allowlist page, from the data its
 *   grid gets in an inline script.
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
    const ALLOWLIST_PAGE = '/Content/Administration/NetworkAccessListing.aspx?a=na';
    const ALLOWLIST_NOT_READ = 'The Login IP Allowlist could not be read in this business unit.';
    const ALLOWLIST_FAILED =
        'The Login IP Allowlist could not be read, because the request failed.';
    // the grid of the Login IP Allowlist page, and the columns of an entry, by their data field
    const GRID = 'grid1';
    const FIELDS = {
        start: 'MinIp',
        end: 'MaxIp',
        description: 'Description',
        source: 'AffectedSource',
    };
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

    const ESCAPES = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', 0: '\0' };
    const WORDS = { true: true, false: false, null: null, undefined };
    const NUMBER = /[-+]?(?:0x[\da-f]+|(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/iy;
    const WORD = /[a-z_$][\w$]*/iy;

    /**
     * Reads one JavaScript literal of a page's script without running it (extension pages must not
     * eval): arrays, nested to any depth and with empty slots, single- or double-quoted strings
     * with their escapes, numbers, true, false, null and undefined.
     *
     * @param {string} source the script
     * @param {number} [from] where the literal starts
     * @returns {{value: unknown, end: number}} the value, and where the literal ends
     * @throws {SyntaxError} when there is no such literal at that place
     */
    function parseLiteral(source, from = 0) {
        let at = from;
        const fail = () => {
            throw new SyntaxError(`No literal at ${at}`);
        };
        const skip = () => {
            while (/\s/.test(source[at] ?? '')) {
                at++;
            }
        };

        /**
         * Reads a quoted string, at its opening quote.
         *
         * @returns {string} the string
         */
        function string() {
            const quote = source[at++];
            let value = '';
            while (at < source.length && source[at] !== quote) {
                let char = source[at++];
                if (char === '\\') {
                    char = source[at++] ?? fail();
                    if (char === 'x' || char === 'u') {
                        const length = char === 'x' ? 2 : 4;
                        const hex = source.slice(at, at + length);
                        if (!new RegExp(String.raw`^[\da-f]{${length}}$`, 'i').test(hex)) {
                            fail();
                        }
                        char = String.fromCodePoint(Number.parseInt(hex, 16));
                        at += length;
                    } else if (char === '\r' || char === '\n') {
                        // a line continuation
                        if (char === '\r' && source[at] === '\n') {
                            at++;
                        }
                        char = '';
                    } else {
                        char = ESCAPES[char] ?? char;
                    }
                }
                value += char;
            }
            if (source[at] !== quote) {
                fail();
            }
            at++;
            return value;
        }

        /**
         * Reads any value, at its first character.
         *
         * @returns {unknown} the value
         */
        function value() {
            skip();
            const char = source[at];
            if (char === '[') {
                at++;
                const items = [];
                for (;;) {
                    skip();
                    if (source[at] === ']') {
                        at++;
                        return items;
                    }
                    if (source[at] === ',') {
                        // an empty slot
                        items.push(undefined);
                        at++;
                        continue;
                    }
                    items.push(value());
                    skip();
                    if (source[at] === ',') {
                        at++;
                    } else if (source[at] !== ']') {
                        fail();
                    }
                }
            }
            if (char === "'" || char === '"') {
                return string();
            }
            for (const pattern of [NUMBER, WORD]) {
                pattern.lastIndex = at;
                const [found] = pattern.exec(source) ?? [];
                if (found !== undefined) {
                    if (pattern === WORD && !Object.hasOwn(WORDS, found)) {
                        fail();
                    }
                    at += found.length;
                    return pattern === NUMBER ? Number(found) : WORDS[found];
                }
            }
            return fail();
        }

        return { value: value(), end: at };
    }

    /**
     * Reads the array literal that a script assigns to a name, such as grid1.Data = [ … ];
     *
     * @param {string} source the script
     * @param {string} name the name
     * @returns {unknown[]|undefined} the array, or nothing when the script assigns none to it
     */
    function assigned(source, name) {
        const escaped = name.replaceAll(/[.$]/g, String.raw`\$&`);
        const found = new RegExp(String.raw`(?:^|[^\w.$])${escaped}\s*=\s*\[`).exec(source);
        return found ? parseLiteral(source, found.index + found[0].length - 1).value : undefined;
    }

    /**
     * Reads the entries of a Login IP Allowlist page: its grid gets them, and its columns, in an
     * inline script, not in the page itself.
     *
     * Each row of grid1.Data holds the values of the columns in the order of grid1_level_0, maybe
     * wrapped in one more array; the columns are found by their data field, never by position.
     *
     * @param {Document} page the page
     * @returns {{entries: {start: string, end: string, description: string, source: string}[], total: number}|undefined}
     * the entries in the order of the page, and how many the page says there are; nothing when the
     * page has no such grid
     */
    function parseAllowlist(page) {
        const source = [...page.querySelectorAll('script')]
            .map((script) => script.textContent)
            .find((text) => text.includes(`${GRID}.Data`));
        if (!source) {
            return;
        }
        try {
            const rows = assigned(source, `${GRID}.Data`);
            const columns = assigned(source, `${GRID}_level_0`)
                ?.find((pair) => Array.isArray(pair) && pair[0] === 'Columns')?.[1]
                ?.map((column) => (Array.isArray(column) ? column[0] : undefined));
            const at = Object.fromEntries(
                Object.entries(FIELDS).map(([name, field]) => [
                    name,
                    columns?.indexOf(field) ?? -1,
                ]),
            );
            if (!Array.isArray(rows) || at.start < 0 || at.end < 0) {
                return;
            }
            const decoder = page.createElement('textarea');
            const text = (value) => {
                if (value === undefined || value === null) {
                    return '';
                }
                // the grid gets its values as HTML, such as &amp; for &
                decoder.innerHTML = String(value);
                return decoder.value.trim();
            };
            const entries = rows.map((row) => {
                let cells = row;
                while (Array.isArray(cells?.[0]) && cells[0].length >= columns.length) {
                    cells = cells[0];
                }
                if (!Array.isArray(cells)) {
                    throw new SyntaxError('A row of the grid is no array');
                }
                return Object.fromEntries(
                    Object.entries(at).map(([name, index]) => [
                        name,
                        index < 0 ? '' : text(cells[index]),
                    ]),
                );
            });
            const count = new RegExp(String.raw`\[\s*(['"])RecordCount\1\s*,\s*(\d+)\s*\]`).exec(
                source,
            );
            return { entries, total: count ? Number(count[2]) : entries.length };
        } catch {
            return;
        }
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the tests reach parse only through the global object
    globalThis.sfmcUxToolsSecuritySettings = { parse, parseLiteral, parseAllowlist };

    /**
     * Reads the Login IP Allowlist of the business unit the session is in. A failure here never
     * fails the read of the settings.
     *
     * @returns {Promise.<{allowlist?: object, allowlistError?: string}>} the entries, or why they
     * were not read
     */
    async function readAllowlist() {
        try {
            const response = await fetch(ALLOWLIST_PAGE, {
                credentials: 'same-origin',
                cache: 'no-store',
            });
            if (response.status !== 200) {
                return {
                    allowlistError: `The Login IP Allowlist could not be read: Marketing Cloud answered with status ${response.status}.`,
                };
            }
            const allowlist = parseAllowlist(
                new DOMParser().parseFromString(await response.text(), 'text/html'),
            );
            return allowlist ? { allowlist } : { allowlistError: ALLOWLIST_NOT_READ };
        } catch {
            return { allowlistError: ALLOWLIST_FAILED };
        }
    }

    /**
     * Reads the Security Settings of the business unit the session is in, and then its Login IP
     * Allowlist.
     *
     * @returns {Promise.<{data?: object, error?: string}>} the settings, or why they were not read
     */
    async function readSettings() {
        let data;
        try {
            const response = await fetch(PAGE, { credentials: 'same-origin', cache: 'no-store' });
            if (response.status !== 200) {
                return {
                    error: `Security Settings could not be read: Marketing Cloud answered with status ${response.status}.`,
                };
            }
            data = parse(new DOMParser().parseFromString(await response.text(), 'text/html'));
        } catch {
            return { error: FAILED };
        }
        return data.sections.length
            ? { data: { ...data, ...(await readAllowlist()) } }
            : { error: NOT_READ };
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
