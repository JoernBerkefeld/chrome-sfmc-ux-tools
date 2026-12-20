/*
 * SFMC UX Tools — coloured bubbles on Setup > Installed Packages.
 *
 * Wraps the values of the columns "Last Auth Call" and "Client Secret Expires" in green, orange,
 * red or grey bubbles, with a yellow alert sign on a secret that has expired. The mouse-over of
 * each bubble says why, with the exact time.
 *
 * The list shows both values only roughly, so the exact times are read from what the list itself
 * loads: InstalledPackagesService/LoadInstalledPackages on the same page. Rows are matched by the
 * package id in the link of their name. The list is a React table that moves rows when sorted and
 * drops and re-adds them when searched, so every change of the table is checked again; only the
 * class and the title of the cell's own text element are changed, no element is added.
 *
 * Marketing Cloud shows "N/A" as the last auth call of web and public apps although the data has
 * the time; there the extension writes that time the way the list writes the others ("2 months
 * ago"), colours it, and its mouse-over keeps what Marketing Cloud wrote.
 *
 * Marketing Cloud sorts those web and public apps by "N/A" too, in one unsorted block. When the
 * list is sorted by one of the two columns, the rows are put in the order of their times, with
 * rows that have none last. The rows are only given a CSS order, so that the list itself keeps the
 * elements in its own order. The headers do not tell reliably which column the list is sorted by,
 * so the header clicked last counts, and its arrow tells the direction.
 */
(() => {
    'use strict';

    const rules = globalThis.sfmcUxToolsPackageHealth;
    if (!rules) {
        return;
    }
    // the bubbles get their texts from the rules, in the language of the user: nothing is drawn
    // before text.js, the first script of the manifest entry, knows it
    const { ready } = globalThis.sfmcUxToolsText ?? { ready: Promise.resolve() };
    const DATA_URL = '/Content/Administration/InstalledPackagesService/LoadInstalledPackages';
    const TABLE_SELECTOR = 'table.mc-packages--package-list_table';
    // the package id at the end of the link of a package's name
    const PACKAGE_ID = /\/([\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})\/?$/i;
    // a value that Marketing Cloud does show has a number in it, in every language ("1 year
    // ago", a date). What it writes for no value ("N/A", "N/V" in German) has none
    const SHOWN_VALUE = /\d/;
    // the column headers name their column in aria-label; their position is the fallback
    const COLUMNS = {
        lastUse: { label: 'Last Auth Call', position: 3 },
        secret: { label: 'Client Secret Expires', position: 5 },
    };
    const MARK = 'sfmc-ux-tools-health';
    // what Marketing Cloud wrote in a cell the extension wrote into, and what the extension wrote
    const ORIGINAL = 'sfmcUxToolsOriginal';
    const WROTE = 'sfmcUxToolsWrote';
    // set on the table while the extension orders its rows
    const SORTED = 'sfmcUxToolsSorted';
    // the arrow of a sorted header points down for latest first
    const DESCENDING_ICON = /#arrowdown$/;
    const LEVEL_CLASSES = Object.values(rules.LEVELS).map((level) => `${MARK}--${level}`);

    let table = null;
    // package id (lower case) → its record from LoadInstalledPackages
    let packages = new Map();
    let loading = null;
    // ids that were missing after a fresh load, so that they are not asked for again
    const missing = new Set();
    let isScheduled = false;
    // the sortable header clicked last
    let sortHeader = null;

    /**
     * Loads the packages the way the list does.
     */
    function load() {
        loading ??= (async () => {
            try {
                const response = await fetch(DATA_URL, {
                    credentials: 'same-origin',
                    cache: 'no-store',
                });
                if (response.ok) {
                    const data = await response.json();
                    packages = new Map(
                        (data?.PackageData ?? [])
                            .filter((record) => typeof record?.PackageId === 'string')
                            .map((record) => [record.PackageId.toLowerCase(), record]),
                    );
                }
            } catch {
                // without the data the list stays as Marketing Cloud shows it
            } finally {
                loading = null;
                schedule();
            }
        })();
    }

    /**
     * Finds the position of a column in the table.
     *
     * @param {HTMLTableElement} list the table
     * @param {{label: string, position: number}} column the column
     * @returns {number} its position among the cells of a row
     */
    function columnIndex(list, column) {
        const headers = [...list.querySelectorAll(':scope > thead > tr > th')];
        const index = headers.findIndex(
            (header) => header.getAttribute('aria-label') === column.label,
        );
        return index === -1 ? column.position : index;
    }

    /**
     * Tells what Marketing Cloud wrote in a cell's text element, also after the extension wrote
     * into it. Marketing Cloud writing anew replaces what the extension wrote.
     *
     * @param {HTMLElement} text the cell's text element
     * @returns {string} Marketing Cloud's text
     */
    function originalOf(text) {
        const current = text.textContent.trim();
        if (text.dataset[WROTE] === undefined) {
            return current;
        }
        if (text.dataset[WROTE] === current) {
            return text.dataset[ORIGINAL];
        }
        delete text.dataset[WROTE];
        delete text.dataset[ORIGINAL];
        return current;
    }

    /**
     * Shows a text in a cell's text element instead of Marketing Cloud's, or Marketing Cloud's
     * again. The text node is changed in place, so that the list can still update it.
     *
     * @param {HTMLElement} text the cell's text element
     * @param {string} original what Marketing Cloud wrote
     * @param {string} value what to show
     */
    function write(text, original, value) {
        if (text.textContent.trim() !== value) {
            const node = text.firstChild;
            if (node?.nodeType === Node.TEXT_NODE && text.childNodes.length === 1) {
                node.nodeValue = value;
            } else {
                text.textContent = value;
            }
        }
        if (value === original) {
            if (text.dataset[WROTE] !== undefined) {
                delete text.dataset[WROTE];
                delete text.dataset[ORIGINAL];
            }
            return;
        }
        if (text.dataset[ORIGINAL] !== original) {
            text.dataset[ORIGINAL] = original;
        }
        if (text.dataset[WROTE] !== value) {
            text.dataset[WROTE] = value;
        }
    }

    /**
     * Gives a cell's text element its bubble, or takes it away.
     *
     * @param {Element|null|undefined} cell the table cell
     * @param {string|null} level one of rules.LEVELS, or null for no bubble
     * @param {(level: string, shown: string) => string} [hover] writes the mouse-over
     * @param {string} [value] the text to show instead of Marketing Cloud's
     */
    function paint(cell, level, hover, value) {
        const text = cell?.firstElementChild;
        if (!text) {
            return;
        }
        const shown = originalOf(text);
        write(text, shown, value ?? shown);
        const wanted = level ? `${MARK}--${level}` : null;
        for (const name of LEVEL_CLASSES) {
            if (name !== wanted && text.classList.contains(name)) {
                text.classList.remove(name);
            }
        }
        if (!wanted) {
            if (text.classList.contains(MARK)) {
                text.classList.remove(MARK);
                text.title = shown;
            }
            return;
        }
        if (!text.classList.contains(MARK)) {
            text.classList.add(MARK);
        }
        if (!text.classList.contains(wanted)) {
            text.classList.add(wanted);
        }
        const title = hover(level, shown);
        if (text.title !== title) {
            text.title = title;
        }
    }

    /**
     * Brings every row of the list up to date.
     */
    function update() {
        isScheduled = false;
        const list = document.querySelector(TABLE_SELECTOR);
        if (list !== table) {
            table = list;
            missing.clear();
            if (list) {
                load();
            }
        }
        if (!list) {
            return;
        }
        const lastUseAt = columnIndex(list, COLUMNS.lastUse);
        const secretAt = columnIndex(list, COLUMNS.secret);
        const now = new Date();
        let isMissing = false;
        const sortAt = sortedColumn(list);
        const rows = [...list.querySelectorAll(':scope > tbody > tr')];
        const times = [];
        for (const row of rows) {
            const cells = row.children;
            const href = row.querySelector('a[href]')?.getAttribute('href') ?? '';
            const id = PACKAGE_ID.exec(href)?.[1]?.toLowerCase();
            const record = id ? packages.get(id) : undefined;
            if (!record) {
                if (id && !missing.has(id)) {
                    missing.add(id);
                    isMissing = true;
                }
                paint(cells[lastUseAt], null);
                paint(cells[secretAt], null);
                times.push(null);
                continue;
            }
            const lastUse = paintLastUse(cells[lastUseAt], record, now);
            const expiry = paintSecret(cells[secretAt], record, now);
            times.push(sortAt === lastUseAt ? lastUse : expiry);
        }
        order(list, rows, sortAt === lastUseAt || sortAt === secretAt ? times : null);
        if (isMissing && !loading) {
            load();
        }
    }

    /**
     * Tells which column the list is sorted by, if the extension knows it.
     *
     * @param {HTMLTableElement} list the table
     * @returns {number} the column's position, or -1
     */
    function sortedColumn(list) {
        return sortHeader?.isConnected && sortHeader.closest(TABLE_SELECTOR) === list
            ? [...sortHeader.parentElement.children].indexOf(sortHeader)
            : -1;
    }

    /**
     * Puts the rows in the order of their times, or back in the list's own order.
     *
     * @param {HTMLTableElement} list the table
     * @param {HTMLTableRowElement[]} rows its rows, in the list's own order
     * @param {(number|null)[]|null} times the time of each row, or null for the list's order
     */
    function order(list, rows, times) {
        if (!times) {
            if (list.dataset[SORTED] !== undefined) {
                delete list.dataset[SORTED];
                for (const row of rows) {
                    row.style.removeProperty('order');
                }
            }
            return;
        }
        const icon = sortHeader.querySelector('use');
        const isDescending = DESCENDING_ICON.test(
            icon?.getAttribute('href') ?? icon?.getAttribute('xlink:href') ?? '',
        );
        const ranks = rules.sortRanks(times, isDescending);
        for (const [index, row] of rows.entries()) {
            const rank = String(ranks[index]);
            if (row.style.order !== rank) {
                row.style.order = rank;
            }
        }
        if (list.dataset[SORTED] === undefined) {
            list.dataset[SORTED] = '';
        }
    }

    /**
     * Tells whether a cell says that there is no value.
     *
     * @param {string|undefined} shown what Marketing Cloud wrote in the cell
     * @returns {boolean} whether it is a text without any number
     */
    function isNoValue(shown) {
        return typeof shown === 'string' && shown.trim() !== '' && !SHOWN_VALUE.test(shown);
    }

    /**
     * Paints the cell of a package's last auth call.
     *
     * @param {Element|undefined} cell the cell
     * @param {object} record the package as LoadInstalledPackages gives it
     * @param {Date} now the current time
     * @returns {number|null} the time of the last auth call, for sorting
     */
    function paintLastUse(cell, record, now) {
        const lastUse = rules.parseUtc(record.LastAuthCallUTC);
        const text = cell?.firstElementChild;
        const shown = text ? originalOf(text) : undefined;
        // Marketing Cloud writes N/A for web and public apps even when it knows the time
        const isHidden = isNoValue(shown) && lastUse !== null;
        const level = rules.lastUseLevel(lastUse, now);
        paint(
            cell,
            level,
            (current, original) => rules.lastUseHover(current, lastUse, original, isHidden),
            isHidden ? rules.timeAgo(lastUse, now) : undefined,
        );
        return lastUse?.getTime() ?? null;
    }

    /**
     * Paints the cell of when a package's client secret expires.
     *
     * @param {Element|undefined} cell the cell
     * @param {object} record the package as LoadInstalledPackages gives it
     * @param {Date} now the current time
     * @returns {number|null} when the secret expires, if the list shows it, for sorting
     */
    function paintSecret(cell, record, now) {
        const expiry = rules.parseUtc(record.SecretExpirationUTC);
        const text = cell?.firstElementChild;
        const shown = text ? originalOf(text) : undefined;
        const staged = rules.stagedExpiry(record.Secrets, expiry, now);
        let level = isNoValue(shown) ? rules.LEVELS.none : rules.secretLevel(expiry, now);
        // the package still has a valid secret, which has yet to be activated: red, no alert sign
        if (staged && level === rules.LEVELS.expired) {
            level = rules.LEVELS.bad;
        }
        paint(cell, level, (current) =>
            rules.secretHover(current, current === rules.LEVELS.none ? null : expiry, staged),
        );
        return level === rules.LEVELS.none ? null : (expiry?.getTime() ?? null);
    }

    /**
     * Checks the list again once the current changes are done.
     */
    function schedule() {
        if (isScheduled) {
            return;
        }

        isScheduled = true;
        setTimeout(update, 0);
    }

    // sorting is only done by clicking a header
    document.addEventListener(
        'click',
        (event) => {
            const header = event.target.closest?.(`${TABLE_SELECTOR} > thead > tr > th`);
            if (!header?.querySelector('a')) {
                return;
            }
            sortHeader = header;
            schedule();
        },
        { capture: true },
    );

    /**
     * Starts to mark the list, once the language of the user is known.
     */
    async function start() {
        await ready;
        // the class and title changes of this script are attributes, which are not watched
        new MutationObserver(schedule).observe(document.documentElement, {
            childList: true,
            characterData: true,
            subtree: true,
        });
        schedule();
    }

    start();
})();
