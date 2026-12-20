/*
 * SFMC UX Tools - content script for Setup > Security Settings, Login IP Allowlist and Account
 * Settings, on the members host of Marketing Cloud (members.<stack>.exacttarget.com). Read only: it
 * never clicks Edit or Save, and the only requests it sends are GETs of the Security Settings page,
 * the Login IP Allowlist page and the Account Settings page.
 *
 * - parse(document) reads the settings that the page shows, by section.
 * - parseAllowlist(document) reads the entries of the Login IP Allowlist page, from the data its
 *   grid gets in an inline script.
 * - In the hidden Init.aspx frame that the Marketing Cloud page always holds, it answers the
 *   Marketing Cloud page's request for the settings of the business unit the session is in.
 * - parseAccount(document) reads the compared settings of the Account Settings page.
 * - On these three pages inside Setup, it adds "Compare business units" to the page's toolbar,
 *   which asks the Marketing Cloud page to open the comparison.
 */
(() => {
    'use strict';

    // the texts in the language of the user, from text.js, the first script of the manifest entry.
    // Without it the English texts are shown as they are written here
    const { t, ready } = globalThis.sfmcUxToolsText ?? {
        t: (english) => english,
        ready: Promise.resolve(),
    };
    const READ = 'sfmc-ux-tools:security:read';
    const VALUES = 'sfmc-ux-tools:security:values';
    const COMPARE = 'sfmc-ux-tools:security:compare';
    const READY = 'sfmc-ux-tools:security:ready';
    const LOADED = 'sfmc-ux-tools:security:loaded';
    const PAGE = '/Content/Administration/SecuritySettings.aspx';
    const MARK = 'data-sfmc-ux-tools-security-compare';
    const HEADING = 'Section_heading';
    const LABELS = 'div[class*="form-element-label"]';
    // the elements that hold a value: lbl… spans, and the spans of the connection rows
    const VALUE_SPANS = 'span[id^="lbl"], span[id$="ConnectionTypeState"]';
    const VALUE_CELL = 'div.form-element.info-text';
    const ALLOWLIST_PAGE = '/Content/Administration/NetworkAccessListing.aspx?a=na';
    // the grid of the Login IP Allowlist page, and the columns of an entry, by their data field
    const GRID = 'grid1';
    const FIELDS = {
        start: 'MinIp',
        end: 'MaxIp',
        description: 'Description',
        source: 'AffectedSource',
    };
    // Setup > Company Settings > Account Settings: the settings of the business unit itself
    const ACCOUNT_PAGE = '/Content/Administration/AccountMaintain.aspx';
    // its sections get this before their id, apart from those of the Security Settings page
    const ACCOUNT_PREFIX = 'account-';
    // the values compared, by the id of the element that holds each; the others (name, ID, SOAP
    // addresses, Modified By, product alerts, Social Studio) are the same everywhere or say nothing
    const ACCOUNT_VALUES = [
        'lblHideAllAppsOption',
        'EmailDisplayName',
        'lblEmailReplyAddress',
        'PortfolioBaseURL',
        'lblTimeZone',
        'lblCulture',
        'lblCompanyName',
        'lblStreet',
        'lblCity',
        'lblState',
        'lblZip',
        'lblCountry',
        'lblSAPDomain',
    ];
    // what a reply address can carry next to it
    const VERIFY_STATUS = 'VerifyStatusLabel';
    // the section of the headers and footers: they are in an inline script, not in the page
    const HEADER_FOOTER_SECTION = 'HeaderFooterSection';
    const HEADER_FOOTER = 'HeaderFooterInfo';
    const HEADERS_FOOTERS = [
        { name: 'HtmlHeader', label: () => t('HTML Header'), isHtml: true },
        { name: 'HtmlFooter', label: () => t('HTML Footer'), isHtml: true },
        { name: 'TextHeader', label: () => t('Text Header') },
        { name: 'TextFooter', label: () => t('Text Footer') },
    ];
    const none = () => t('None');
    // a longer text is shown by its length and fingerprint, so that the comparison stays small
    const SHOWN_TEXT = 200;
    // the pages that get the button "Compare business units", and the toolbar item it goes after
    const BUTTON_PAGES = [
        { path: PAGE, after: 'Edit' },
        { path: ACCOUNT_PAGE, after: 'Edit' },
        { path: '/Content/Administration/NetworkAccessListing.aspx' },
    ];
    const MORE = 'More';
    // the picture of that item, for a page in another language
    const MORE_ICON = 'img[src*="more." i]';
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

    /**
     * Reads the literal that a script assigns to a name, such as HeaderFooterInfo.HtmlHeader = '…';
     *
     * @param {string} source the script
     * @param {string} name the name
     * @returns {unknown} the value, or nothing when the script assigns no literal to it
     */
    function literalOf(source, name) {
        const escaped = name.replaceAll(/[.$]/g, String.raw`\$&`);
        const found = new RegExp(String.raw`(?:^|[^\w.$])${escaped}\s*=\s*`).exec(source);
        let value;
        try {
            value = found ? parseLiteral(source, found.index + found[0].length).value : undefined;
        } catch {
            // no literal there: the value is not known
        }
        return value;
    }

    /**
     * A short fingerprint of a text (FNV-1a), so that two long texts can be told apart without
     * showing them.
     *
     * @param {string} text the text
     * @returns {string} eight hexadecimal digits
     */
    function fingerprint(text) {
        let hash = 2_166_136_261;
        for (const char of text) {
            hash = Math.imul(hash ^ char.codePointAt(0), 16_777_619) >>> 0;
        }
        return hash.toString(16).padStart(8, '0');
    }

    /**
     * Reads the headers and footers of an Account Settings page, from its inline script: the page
     * fills its previews by script.
     *
     * @param {Document} page the page
     * @returns {{key: string, label: string, value: string}[]} one row for each the script names
     */
    function headersFooters(page) {
        const source = [...page.querySelectorAll('script')]
            .map((script) => script.textContent)
            .find((text) => text.includes(`${HEADER_FOOTER}.`));
        if (!source) {
            return [];
        }
        const rows = [];
        for (const { name, label, isHtml } of HEADERS_FOOTERS) {
            const type = literalOf(source, `${HEADER_FOOTER}.${name}Type`);
            const content = literalOf(source, `${HEADER_FOOTER}.${name}`);
            if (type === undefined && content === undefined) {
                continue;
            }
            const text = typeof content === 'string' ? content.replaceAll('\r\n', '\n').trim() : '';
            let value;
            if (typeof type !== 'string' || !type.trim()) {
                value = none();
            } else if (type !== 'Custom') {
                // any other type the page may know, as it names it
                value = type;
            } else if (!text) {
                value = t('Custom, empty');
            } else if (isHtml || text.length > SHOWN_TEXT) {
                value = t(
                    'Custom, {count, plural, one {# character} other {# characters}}, fingerprint {fingerprint}',
                    { count: text.length, fingerprint: fingerprint(text) },
                );
            } else {
                value = text;
            }
            rows.push({ key: name, label: label(), value });
        }
        return rows;
    }

    /**
     * Reads the compared values of one section of an Account Settings page, in its order.
     *
     * @param {Element} content the section's content
     * @returns {{key: string, label: string, value: string}[]} the rows
     */
    function accountRows(content) {
        const rows = [];
        for (const row of content.querySelectorAll('tr')) {
            const label = labelOf(row);
            if (!label || label.closest('tr') !== row) {
                continue;
            }
            const name = clean(label.textContent).replace(/\s*\(optional\)$/i, '');
            const held = ACCOUNT_VALUES.map((id) =>
                row.querySelector(`[id="${CSS.escape(id)}"]`),
            ).find(Boolean);
            if (held) {
                const status =
                    held.id === 'lblEmailReplyAddress'
                        ? clean(
                              row.querySelector(`[id="${CSS.escape(VERIFY_STATUS)}"]`)?.textContent,
                          )
                        : '';
                const value = clean(held.textContent) || t('(empty)');
                rows.push({
                    key: held.id,
                    label: name,
                    value: status ? `${value} (${status})` : value,
                });
                continue;
            }
            // a list, such as the additional private domains: one item per line
            const list = row.querySelector('textarea');
            if (!list) {
                continue;
            }
            const items = list.value
                .split(/\r?\n/)
                .map((item) => item.trim())
                .filter(Boolean);
            rows.push({
                key: list.id || name,
                label: name,
                value: items.length ? items.join('\n') : none(),
            });
        }
        return rows;
    }

    /**
     * Reads the settings of an Account Settings page that are compared, by section.
     *
     * @param {Document} page the page
     * @returns {{sections: {id: string, title: string, rows: {key: string, label: string, value: string}[]}[]}}
     * the sections that have at least one such value, in the order of the page; their ids start
     * with "account-"
     */
    function parseAccount(page) {
        const sections = [];
        for (const heading of page.querySelectorAll(`[id$="${CSS.escape(HEADING)}"]`)) {
            const id = heading.id.slice(0, -'_heading'.length);
            const content = page.querySelector(`[id="${CSS.escape(id)}_content"]`);
            if (!content) {
                continue;
            }
            const title = clean(
                (heading.querySelector('.section-heading-text') ?? heading).textContent,
            );
            const rows = id === HEADER_FOOTER_SECTION ? headersFooters(page) : accountRows(content);
            if (rows.length) {
                sections.push({ id: `${ACCOUNT_PREFIX}${id}`, title, rows });
            }
        }
        return { sections };
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the tests reach parse only through the global object
    globalThis.sfmcUxToolsSecuritySettings = { parse, parseLiteral, parseAllowlist, parseAccount };

    /**
     * Reads the Account Settings of the business unit the session is in. A failure here never
     * fails the read of the settings.
     *
     * @returns {Promise.<{sections?: object[], accountError?: string}>} its sections, or why they
     * were not read
     */
    async function readAccount() {
        try {
            const response = await fetch(ACCOUNT_PAGE, {
                credentials: 'same-origin',
                cache: 'no-store',
            });
            if (response.status !== 200) {
                return {
                    accountError: t(
                        'Account Settings could not be read: Marketing Cloud answered with status {status}.',
                        { status: response.status },
                    ),
                };
            }
            const { sections } = parseAccount(
                new DOMParser().parseFromString(await response.text(), 'text/html'),
            );
            return sections.length
                ? { sections }
                : {
                      accountError: t('Account Settings could not be read in this business unit.'),
                  };
        } catch {
            return {
                accountError: t('Account Settings could not be read, because the request failed.'),
            };
        }
    }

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
                    allowlistError: t(
                        'The Login IP Allowlist could not be read: Marketing Cloud answered with status {status}.',
                        { status: response.status },
                    ),
                };
            }
            const allowlist = parseAllowlist(
                new DOMParser().parseFromString(await response.text(), 'text/html'),
            );
            return allowlist
                ? { allowlist }
                : {
                      allowlistError: t(
                          'The Login IP Allowlist could not be read in this business unit.',
                      ),
                  };
        } catch {
            return {
                allowlistError: t(
                    'The Login IP Allowlist could not be read, because the request failed.',
                ),
            };
        }
    }

    /**
     * Reads the Security Settings of the business unit the session is in, and then its Login IP
     * Allowlist and its Account Settings, side by side.
     *
     * @returns {Promise.<{data?: object, error?: string}>} the settings, or why they were not read
     */
    async function readSettings() {
        let data;
        try {
            const response = await fetch(PAGE, { credentials: 'same-origin', cache: 'no-store' });
            if (response.status !== 200) {
                return {
                    error: t(
                        'Security Settings could not be read: Marketing Cloud answered with status {status}.',
                        { status: response.status },
                    ),
                };
            }
            data = parse(new DOMParser().parseFromString(await response.text(), 'text/html'));
        } catch {
            return {
                error: t('Security Settings could not be read, because the request failed.'),
            };
        }
        if (!data.sections.length) {
            return { error: t('Security Settings could not be read in this business unit.') };
        }
        // read in every business unit: the page does not say whether this one is the enterprise
        // itself, whose own list is the enterprise list. The comparison decides what it shows
        const [allowlist, account] = await Promise.all([readAllowlist(), readAccount()]);
        return {
            data: {
                ...data,
                sections: [...data.sections, ...(account.sections ?? [])],
                ...allowlist,
                ...(account.accountError && { accountError: account.accountError }),
            },
        };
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
            // what could not be read is said in the language of the user
            await ready;
            const answer = await readSettings();
            window.top.postMessage({ type: VALUES, id: data.id, ...answer }, mcOrigin);
        });
        // tells the Marketing Cloud page that requests are heard now, so that it asks (again)
        window.top.postMessage({ type: READY }, mcOrigin);
    }

    /**
     * The text of an item of a page's toolbar.
     *
     * @param {Element} item the item
     * @returns {string} its text
     */
    const toolbarText = (item) => clean(item.querySelector(':scope td.ca_tb_txt')?.textContent);

    /**
     * On a page inside Setup that is compared: adds "Compare business units" to the page's own
     * toolbar, once: after the item it names, else after the last one shown before "More".
     *
     * @param {string} mcOrigin origin of the Marketing Cloud page of the same stack
     * @param {string} [after] the text of the item it goes after
     */
    async function addCompare(mcOrigin, after) {
        // nothing is drawn before the language of the user is known
        await ready;
        const items = [...document.querySelectorAll('#toolbar1 td.ToolbarItem')].filter(
            (item) => !isHidden(item),
        );
        const edit =
            (after && items.find((item) => toolbarText(item) === after)) ??
            items.findLast((item) => toolbarText(item) !== MORE && !item.querySelector(MORE_ICON));
        if (!edit || document.querySelector(`[${CSS.escape(MARK)}]`)) {
            return;
        }
        const item = document.createElement('td');
        item.className = edit.className;
        item.setAttribute(MARK, '');
        item.title = t(
            'SFMC UX Tools: compares the business rules and settings of all business units you can open',
        );
        item.style.cursor = 'pointer';
        item.innerHTML =
            '<table><tbody><tr><td class="ca_tb_img"><img alt=""></td><td class="ca_tb_txt"><nobr></nobr></td></tr></tbody></table>';
        const icon = item.querySelector('img');
        icon.src = chrome.runtime.getURL('icons/icon.svg');
        icon.width = 16;
        icon.height = 16;
        item.querySelector('nobr').textContent = t('Compare business units');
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
        // the Setup app frames these pages with different query strings, so the frame's parent decides
        location.ancestorOrigins?.[0] === `https://mc-setup.${stack}.marketingcloudapps.com`
    ) {
        const page = BUTTON_PAGES.find(({ path }) =>
            location.pathname.toLowerCase().endsWith(path.toLowerCase()),
        );
        if (page) {
            addCompare(shellOrigin, page.after);
            // the page loads again after a save: the Marketing Cloud page then reads this
            // business unit anew for the comparison it keeps. Nothing of the page is sent
            window.top.postMessage({ type: LOADED }, shellOrigin);
        }
    }
})();
