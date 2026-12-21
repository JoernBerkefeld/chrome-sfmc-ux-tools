/*
 * SFMC UX Tools — Setup > Users: how recently each user logged in, and who is disabled or lacks MFA.
 *
 * For users whose status is Enabled, the value of "Last Login" gets a green, orange or red bubble
 * (same rule as the last auth call of an installed package), and "Not Enrolled" in "MFA" gets a
 * red bubble with a yellow alert sign. The rows of disabled users are greyed out. Names with
 * accents, which the list's data holds encoded twice and so shows as "J&#246;rn", read "Jörn".
 *
 * The list is a classic grid (window.grid1) whose values are read from its own data, because the
 * shown date follows each user's date format. Row grid1_row_<n> shows grid1.Data[n]. Paging,
 * sorting and searching load the page anew, so the script runs again each time. It runs in the
 * page's world to read that data; it adds classes and titles, and decodes the twice encoded texts.
 */
(() => {
    'use strict';

    const rules = globalThis.sfmcUxToolsPackageHealth;
    if (!rules) {
        return;
    }
    // the texts in the language of the user, from text-page.js, the first script of the manifest
    // entry. Without it the English texts are shown as they are written here
    const { t, ready } = globalThis.sfmcUxToolsText ?? {
        t: (english) => english,
        ready: Promise.resolve(),
    };
    const ROW_ID = /^grid1_row_(\d+)$/;
    // the data fields of the grid's columns
    const FIELDS = {
        id: 'ID',
        username: 'UserID',
        lastLogin: 'LastSuccessfulLogin',
        status: 'ActiveFlag',
        mfa: 'MFAState',
    };
    // the values the grid's data holds
    // the names Marketing Cloud gives the texts of these columns, the same in every language, and
    // the English text for a page that hands over none
    const WORDS = {
        enabled: ['ENABLED', 'Enabled'],
        disabled: ['DISABLED', 'Disabled'],
        notEnrolled: ['NOT_ENROLLED', 'Not Enrolled'],
    };
    const MARK = 'sfmc-ux-tools-health';
    // before the username: where the id of each user is kept, for manage-users.js on the user's
    // details, which only have the username. Only in this tab, until it is closed
    const USER_ID = 'sfmc-ux-tools:user-id:';
    const DISABLED = 'sfmc-ux-tools-user--disabled';
    // the data of the list whose ids were kept last
    let keptData;
    const LEVEL_CLASSES = Object.values(rules.LEVELS).map((level) => `${MARK}--${level}`);

    /**
     * Finds where the grid keeps a field: in its data, and among the cells of a row.
     *
     * @param {object[]} columns the grid's columns
     * @param {string} field the data field
     * @returns {{data: number, cell: number}|null} the positions, or null
     */
    function position(columns, field) {
        const data = columns.findIndex((column) => column?.DataField === field);
        if (data === -1) {
            return null;
        }
        // hidden columns have no cell
        const cell = columns.slice(0, data).filter((column) => column?.Visible !== false).length;
        return { data, cell };
    }

    /**
     * Gives a cell's text element its bubble and mouse-over, or takes them away.
     *
     * @param {Element|undefined} cell the table cell
     * @param {string|null} level one of rules.LEVELS, or null for no bubble
     * @param {string} [title] the mouse-over
     */
    function paint(cell, level, title) {
        const text = cell?.firstElementChild;
        if (!text) {
            return;
        }
        const wanted = level ? `${MARK}--${level}` : null;
        for (const name of LEVEL_CLASSES) {
            if (name !== wanted && text.classList.contains(name)) {
                text.classList.remove(name);
            }
        }
        if (!wanted) {
            if (text.classList.contains(MARK)) {
                text.classList.remove(MARK);
                text.removeAttribute('title');
            }
            return;
        }
        text.classList.add(MARK, wanted);
        if (text.title !== title) {
            text.title = title;
        }
    }

    /**
     * Writes the mouse-over of a last login's bubble.
     *
     * @param {string} level one of rules.LEVELS
     * @param {string} shown the date and time the list shows
     * @returns {string} the text
     */
    function lastLoginHover(level, shown) {
        return t(
            level === rules.LEVELS.bad
                ? 'SFMC UX Tools: Last login on {when}. Check whether this user still needs access.'
                : 'SFMC UX Tools: Last login on {when}.',
            { when: shown },
        );
    }

    /**
     * Looks up a text of the page in the language of the user. Marketing Cloud hands the page its
     * own texts under names that are the same in every language.
     *
     * @param {string} name the name of the text, as Marketing Cloud calls it
     * @returns {string|undefined} the text; nothing when the page has none of that name
     */
    function wordOf(name) {
        const given = globalThis._clientResourceSet;
        const sets = Array.isArray(given) ? given : [];
        for (const set of sets) {
            const text = set?.Items?.[name];
            if (typeof text === 'string' && text !== '') {
                return text;
            }
        }
        return undefined;
    }

    /**
     * Gives a text of the list in the language of the user.
     *
     * @param {string[]} word its name at Marketing Cloud, and the English text
     * @returns {string} the text
     */
    function textOf([name, english]) {
        return wordOf(name) ?? english;
    }

    /**
     * Keeps the id of every user on this page of the list by the username, which is unique in all
     * of Marketing Cloud.
     *
     * @param {object[]} columns the grid's columns
     * @param {Array[]} data the grid's data
     */
    function keepIds(columns, data) {
        const id = position(columns, FIELDS.id)?.data;
        const username = position(columns, FIELDS.username)?.data;
        if (id === undefined || username === undefined) {
            return;
        }
        for (const record of data) {
            const shown = decoded(String(record.at(username) ?? ''));
            const name = decoded(shown).trim();
            const user = record.at(id);
            if (name && user) {
                sessionStorage.setItem(USER_ID + name, String(user));
            }
        }
    }

    /**
     * Brings every row of the list up to date.
     */
    function update() {
        const grid = globalThis.grid1;
        const columns = grid?.Table?.Columns;
        const data = grid?.Data;
        if (!Array.isArray(columns) || !Array.isArray(data)) {
            return;
        }
        if (data !== keptData) {
            keptData = data;
            keepIds(columns, data);
        }
        const statusAt = position(columns, FIELDS.status);
        if (!statusAt) {
            return;
        }
        const at = {
            status: statusAt,
            lastLogin: position(columns, FIELDS.lastLogin),
            mfa: position(columns, FIELDS.mfa),
        };
        const now = new Date();
        for (const row of document.querySelectorAll('tr[id^="grid1_row_"]')) {
            const index = ROW_ID.exec(row.id)?.[1];
            const record = index === undefined ? undefined : data[Number(index)];
            if (Array.isArray(record)) {
                paintRow(row, record, at, now);
            }
        }
    }

    /**
     * Sets or removes an element's mouse-over.
     *
     * @param {Element|null|undefined} element the element
     * @param {string} title the mouse-over, or '' for none
     */
    function setTitle(element, title) {
        if (!element || (element.getAttribute('title') ?? '') === title) {
            return;
        }
        if (title) {
            element.title = title;
        } else {
            element.removeAttribute('title');
        }
    }

    /**
     * Reads the HTML entities of a text, as the browser shows them; nothing in it runs.
     *
     * @param {string} text the text
     * @returns {string} the text as shown
     */
    function decoded(text) {
        return new DOMParser().parseFromString(text, 'text/html').documentElement.textContent;
    }

    /**
     * Shows the values of a row that its data holds encoded twice as they are meant: the list
     * decodes them once, so it shows "J&#246;rn" for "Jörn". Only text that equals a value of the
     * row's data decoded once is changed.
     *
     * @param {HTMLTableRowElement} row the row
     * @param {Array} record its values from the grid's data
     */
    function decodeTwice(row, record) {
        const meant = new Map();
        for (const value of record) {
            if (typeof value !== 'string' || !value.includes('&')) {
                continue;
            }
            const once = decoded(value);
            const twice = decoded(once);
            if (twice !== once) {
                meant.set(once, twice);
            }
        }
        if (meant.size === 0) {
            return;
        }
        const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const wanted = meant.get(node.nodeValue);
            if (wanted !== undefined) {
                node.nodeValue = wanted;
            }
        }
    }

    /**
     * Tells whether a value is a valid date, also one made in another window.
     *
     * @param {unknown} value the value
     * @returns {boolean} whether it is a valid date
     */
    const isDate = (value) =>
        Object.prototype.toString.call(value) === '[object Date]' && !Number.isNaN(value.getTime());

    /**
     * Brings one row up to date.
     *
     * @param {HTMLTableRowElement} row the row
     * @param {Array} record its values from the grid's data
     * @param {{status: {data: number, cell: number}, lastLogin: ?{data: number, cell: number}, mfa: ?{data: number, cell: number}}} at where the fields are
     * @param {Date} now the current time
     */
    function paintRow(row, record, at, now) {
        const cells = row.children;
        decodeTwice(row, record);
        const isEnabled = record[at.status.data] === textOf(WORDS.enabled);
        const isDisabled = record[at.status.data] === textOf(WORDS.disabled);
        row.classList.toggle(DISABLED, isDisabled);
        setTitle(
            cells[at.status.cell]?.firstElementChild,
            isDisabled ? t('SFMC UX Tools: greyed out because this user is disabled.') : '',
        );
        if (at.lastLogin) {
            const value = record[at.lastLogin.data];
            const [date, shown = ''] = Array.isArray(value) ? value : [];
            const level = isEnabled && isDate(date) ? rules.lastLoginLevel(date, now) : null;
            paint(cells[at.lastLogin.cell], level, lastLoginHover(level, String(shown)));
        }
        if (!at.mfa) {
            return;
        }
        const isMissing = isEnabled && record[at.mfa.data] === textOf(WORDS.notEnrolled);
        paint(
            cells[at.mfa.cell],
            isMissing ? rules.LEVELS.expired : null,
            t('SFMC UX Tools: This user has not set up multi-factor authentication.'),
        );
    }

    let isScheduled = false;

    /**
     * Checks the list again once the current changes are done.
     */
    function schedule() {
        if (isScheduled) {
            return;
        }
        isScheduled = true;
        setTimeout(() => {
            isScheduled = false;
            update();
        }, 0);
    }

    /**
     * Starts to mark the list, once the language of the user is known: nothing is drawn before.
     */
    async function start() {
        await ready;
        // the grid may draw its rows after the page loaded; class and title changes are not watched
        new MutationObserver(schedule).observe(document.documentElement, {
            childList: true,
            subtree: true,
        });
        schedule();
    }

    start();
})();
