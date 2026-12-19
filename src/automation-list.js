/*
 * SFMC UX Tools — Automation Studio's list of automations does not say who gets an email when one
 * fails or ends, and its notifications can only be changed on the page of one automation at a
 * time. This adds to each row a symbol of two bells, for errors and for completed runs, and a
 * checkbox, and above the list a bar with a button "Edit notifications" for the ticked rows.
 *
 * No cell or column is added: symbol and checkbox are in room made on the left of the list's own
 * cell with the name.
 *
 * Writing the notifications of an automation replaces all of them, so:
 * - nothing is written before the click on the button of the preview, which shows for each
 *   automation what it has now and what it will have;
 * - right before the first write it is read again which business unit the session is in;
 * - right before each write the notifications are read again: an automation that was changed
 *   meanwhile is passed over;
 * - the complete list is sent each time, and read back: that says what came of it, not the
 *   status of the answer;
 * - Marketing Cloud was seen to refuse a list and still drop notifications. So a run stops as soon
 *   as an automation has something else than it was to have, or nobody knows what it has: what went
 *   wrong there, such as a bad address, would go wrong with the rest too;
 * - what an automation had before can be given back until the dialog is closed, as often as it
 *   takes. Nothing is written over what somebody else changed meanwhile;
 * - automations that Marketing Cloud created for itself, and those of which anything is not
 *   known, are left alone.
 *
 * Three more buttons of the bar pause the schedules of the ticked automations, turn them back on,
 * or delete the automations. They go the same way: a preview first, the business unit read again
 * before the first change, each automation read again right before its own. What Marketing Cloud
 * answers proves nothing there either: a schedule is read back, and after deleting the list is
 * read once, which says what is gone. Nothing of this can be undone here, and an automation that
 * fails does not keep the others from their turn.
 */
(() => {
    'use strict';

    const rules = globalThis.sfmcUxToolsAutomationListRule;
    const { list: readList, each, isSystem } = globalThis.sfmcUxToolsAutomationLoad;
    // said wherever this script adds something, so that nobody takes it for Marketing Cloud's own
    const MADE_BY = 'SFMC UX Tools';
    const NAME = 'sfmc-ux-tools-automation-list';
    const MARK = 'data-sfmc-ux-tools-automation-list';
    const FUEL = '/AutomationStudioFuel3/fuelapi/';
    const LEGACY = 'legacy/v1/beta/';
    const NOTIFICATIONS = `${LEGACY}automations/notifications/`;
    // one automation with its status and schedule; pausing and activating are sent to the same place
    const DETAIL = `${LEGACY}bulk/automations/automation/definition/`;
    const DELETE = `${LEGACY}automation/Delete/`;
    // two ways to ask which business unit the session is in; only the first one tells its name
    const ACCOUNT = 'platform-internal/v1/accounts/@current';
    const TOKEN = 'platform/v1/tokenContext';
    const LIST = '.repeater-list';
    // the row above the list, with the search field in its left part: the list itself lies over
    // all that stands before it
    const TOOLBAR_LEFT = '.repeater-header-left';
    const NAME_CELL = `${LIST} td.overviewName`;
    const ROW_LINK = 'a[href*="#Instance/"]';
    const OPENS = '#Instance/';
    // the room on the left of the cell with the name, which holds the checkbox and the symbol
    const GUTTER = 'span[data-sfmc-ux-tools-automation-list="gutter"]';
    const ROW_BOX = 'input[data-sfmc-ux-tools-automation-list="row"]';
    const SYMBOL = 'span[data-sfmc-ux-tools-automation-list="symbol"]';
    const GUTTER_CELL = `${NAME}-gutter-cell`;
    const GUTTER_HEAD = `${NAME}-gutter-head`;
    const SVG = 'http://www.w3.org/2000/svg';
    // the symbol is two bells. One bell, with its clapper below it:
    const BELL =
        'M6.5.7a4 4 0 0 0-4 4v3.1L.9 10.3h11.2l-1.6-2.5V4.7a4 4 0 0 0-4-4zM5 12a1.5 1.5 0 0 0 3 0';
    // how far to the right each bell is, and the sign it has when it is lit: an exclamation mark
    // and a tick, so that they differ by more than their colour
    const BELLS = {
        Error: { left: 0.5, sign: 'M6.5 3.4v3.2M6.5 8.4v.1' },
        Complete: { left: 14.5, sign: 'M4.5 6l1.5 1.6 2.6-3.4' },
    };
    const CLOSED = 'Not changed, because the run was stopped: the dialog was closed.';
    const ELSEWHERE = 'Not changed, because its notifications were changed elsewhere meanwhile.';
    const OTHERS =
        'Not changed back, because it has other notifications now than this dialog gave it.';
    const RESTORED = 'It has the notifications from before again.';
    const STOPPED = 'Not changed, because the run was stopped.';
    const HALTED =
        'Not changed, because the run was stopped: an automation before it did not get what it was to have.';
    // what can come of an automation that stops the run
    const HALTING = new Set(['partly', 'unknown']);
    const NO_UNIT =
        'It could not be read which business unit you are in, so nothing can be changed here.';
    const NO_LIST =
        'The list of automations could not be read, so it cannot be ruled out that Marketing Cloud created it for a feature of its own.';
    const NOT_UNDONE = 'This cannot be undone here.';
    const DELETED = 'Deleted.';
    const STILL_THERE = 'Not deleted: it is still there.';
    const MAYBE_DELETED = 'It is not known whether it was deleted. Reload the list.';
    const RELOAD = 'Reload the list to see the automations as they are now.';
    // what the buttons next to "Edit notifications" do with the ticked automations, and the words
    // of each: on its button, under the mouse, in its dialog and for what came of it
    const ACTIONS = {
        pause: {
            button: 'Pause',
            title: 'Pause automations',
            hover: 'pauses the schedules of the selected automations. It shows which ones will be paused and asks first.',
            says: 'added this dialog, which pauses the schedules of several automations at once. It shows which ones will be paused and asks before anything is changed.',
            // what Marketing Cloud's API calls it
            action: 'pauseSchedule',
            will: 'Will be paused',
            already: 'Already paused',
            cannot: 'Cannot be paused here',
            doing: 'Pausing',
            done: 'paused',
            ok: 'Paused.',
        },
        activate: {
            button: 'Activate',
            title: 'Activate automations',
            hover: 'turns the schedules of the selected automations back on, as they are set. No new schedule is set. It shows which ones will be activated and asks first.',
            says: 'added this dialog, which turns the schedules of several automations back on at once, as they are set. It shows which ones will be activated and asks before anything is changed.',
            action: 'schedule',
            will: 'Will be activated',
            already: 'Already active',
            cannot: 'Cannot be activated here',
            doing: 'Activating',
            done: 'activated',
            ok: 'Activated.',
        },
        delete: {
            button: 'Delete',
            title: 'Delete automations',
            hover: `deletes the selected automations. ${NOT_UNDONE} It shows which ones will be deleted and asks first.`,
            says: `added this dialog, which deletes several automations at once. ${NOT_UNDONE} It shows which ones will be deleted and asks before anything is deleted.`,
            will: 'Will be deleted',
            cannot: 'Cannot be deleted here',
            doing: 'Deleting',
            done: 'deleted',
            ok: DELETED,
        },
    };

    const ICON = chrome.runtime.getURL('icons/icon.svg');
    // the automations that are ticked, and the rows the list showed when they were
    const selected = new Set();
    let shownRows = '';
    // the notifications of the automations, as they were read; until the list is left
    const states = new Map();
    // the automations whose notifications are still to be read, and those and the ones being read
    const waiting = [];
    const pending = new Set();
    let isReading = false;
    // how many writes there were: a read that was under way during one is out of date
    let writes = 0;
    // what each symbol was drawn from
    const drawn = new WeakMap();
    let bar;
    // the dialog that is open, if any
    let dialog;

    /**
     * Creates an element.
     *
     * @param {string} tag name of the element
     * @param {string} [part] what it is, for the stylesheet
     * @param {string} [text] its text
     * @returns {HTMLElement} the element
     */
    function make(tag, part, text) {
        const element = document.createElement(tag);
        if (part) {
            element.className = `${NAME}-${part}`;
        }
        if (text !== undefined) {
            element.textContent = text;
        }
        return element;
    }

    /**
     * Creates the icon of the extension, which says what the extension added at that place when
     * the mouse rests on it.
     *
     * @param {string} says what the extension added there, in one sentence
     * @returns {HTMLImageElement} the icon
     */
    function icon(says) {
        const image = make('img', 'icon');
        image.src = ICON;
        image.alt = MADE_BY;
        image.title = `${MADE_BY}: ${says}`;
        image.width = 16;
        image.height = 16;
        return image;
    }

    /**
     * Creates a button.
     *
     * @param {string} part what it is, for the stylesheet
     * @param {string} text what it says
     * @param {() => void} act what a click does
     * @returns {HTMLButtonElement} the button
     */
    function button(part, text, act) {
        const made = make('button', part, text);
        made.type = 'button';
        made.addEventListener('click', act);
        return made;
    }

    /**
     * Writes how many automations something is about.
     *
     * @param {number} count how many
     * @returns {string} "1 automation" or "n automations"
     */
    const automations = (count) => (count === 1 ? '1 automation' : `${count} automations`);

    /**
     * Finds the text with which Marketing Cloud says what went wrong.
     *
     * @param {object} [body] what it answered
     * @returns {string|undefined} the text; nothing when it gave none
     */
    const told = (body) =>
        [body?.message, body?.objectErrors?.[0]?.error, body?.globalErrors?.[0]?.error].find(
            (text) => typeof text === 'string' && text,
        );

    /**
     * Asks Marketing Cloud's API through the page's own address for it. It never throws.
     *
     * @param {string} path address below the API
     * @param {object} [sent] what is to be stored; without it, something is read
     * @param {string} [method] how it is asked, where that is neither storing nor reading, such as DELETE
     * @returns {Promise.<{isOk: boolean, body?: object, message?: string}>} the answer, or why there is none
     */
    async function ask(path, sent, method = sent ? 'POST' : 'GET') {
        let response;
        try {
            response = await fetch(FUEL + path, {
                // what is judged must be what Marketing Cloud holds now
                cache: 'no-store',
                credentials: 'same-origin',
                redirect: 'error',
                method,
                ...(sent
                    ? {
                          headers: {
                              Accept: 'application/json',
                              'Content-Type': 'application/json',
                          },
                          body: JSON.stringify(sent),
                      }
                    : { headers: { Accept: 'application/json' } }),
            });
        } catch {
            return {
                isOk: false,
                message: 'Marketing Cloud did not answer. Are you still logged in?',
            };
        }
        let body;
        try {
            body = await response.json();
        } catch {
            // an empty answer, or one that is no JSON, is told by its status
        }
        if (response.ok) {
            return { isOk: true, body };
        }
        return {
            isOk: false,
            message: told(body) ?? `Marketing Cloud answered with ${response.status}.`,
        };
    }

    /**
     * Reads which business unit the session of the page is in now.
     *
     * @returns {Promise.<{mid: string, name: string}|undefined>} its MID and what it is called; nothing when it could not be read
     */
    async function readUnit() {
        const { body: account } = await ask(ACCOUNT);
        const id = account?.accountId ?? (await ask(TOKEN)).body?.organization?.id;
        const mid = String(id);
        if (!/^\d+$/.test(mid)) {
            return;
        }
        return { mid, name: account?.name ? `${account.name} (MID ${mid})` : `MID ${mid}` };
    }

    /**
     * Reads the notifications of an automation as Marketing Cloud holds them now.
     *
     * @param {string} id the automation
     * @returns {Promise.<{workers?: object[], problem?: string}>} see read() of the rules
     */
    async function readState(id) {
        const { body, isOk } = await ask(NOTIFICATIONS + encodeURIComponent(id));
        return rules.read(isOk ? body : undefined);
    }

    /**
     * Finds the rows of the list that name an automation.
     *
     * @returns {{id: string, name: string, cell: HTMLTableCellElement}[]} the rows, in the order of the list: the id, as the notifications are asked for with it, the name and the cell with the name
     */
    function rows() {
        const found = [];
        for (const cell of document.querySelectorAll(NAME_CELL)) {
            const link = cell.querySelector(ROW_LINK);
            const address = link?.getAttribute('href') ?? '';
            let id;
            try {
                id = decodeURIComponent(address.slice(address.indexOf(OPENS) + OPENS.length));
            } catch {
                // not an address this script understands
            }
            if (link && id) {
                found.push({ id, name: link.textContent.trim(), cell });
            }
        }
        return found;
    }

    /**
     * Reads the notifications of one automation for its symbol, unless the list does not show it
     * any more.
     *
     * @param {string} id the automation
     */
    async function readForSymbol(id) {
        let state;
        let before;
        while (before !== writes && rows().some((row) => row.id === id)) {
            before = writes;
            state = await readState(id);
        }
        pending.delete(id);
        if (!state) {
            return;
        }

        states.set(id, state);
        sync();
    }

    /**
     * Reads the notifications of the rows that are waiting for it, a few at a time.
     */
    async function readWaiting() {
        if (isReading) {
            return;
        }
        isReading = true;
        while (waiting.length) {
            await each(waiting, readForSymbol);
        }
        isReading = false;
    }

    /**
     * Draws the symbol that says who is told about an automation.
     *
     * @param {object} [state] its notifications; nothing while they are being read
     * @returns {HTMLElement} the symbol
     */
    function drawSymbol(state) {
        const { halves, isKnown, hover } = rules.symbol(state);
        const box = make('span', isKnown ? 'symbol' : 'symbol-unknown');
        box.setAttribute(MARK, 'symbol');
        box.setAttribute('role', 'img');
        box.setAttribute('aria-label', hover);
        box.title = hover;
        const image = document.createElementNS(SVG, 'svg');
        image.setAttribute('viewBox', '0 0 28 14');
        image.setAttribute('aria-hidden', 'true');
        for (const { type, isOn } of halves) {
            const group = document.createElementNS(SVG, 'g');
            group.setAttribute('transform', `translate(${BELLS[type].left} .5)`);
            const bell = document.createElementNS(SVG, 'path');
            bell.setAttribute('d', BELL);
            bell.setAttribute('class', `${NAME}-${isOn ? type.toLowerCase() : 'off'}`);
            group.append(bell);
            if (isOn) {
                const sign = document.createElementNS(SVG, 'path');
                sign.setAttribute('d', BELLS[type].sign);
                sign.setAttribute('class', `${NAME}-sign`);
                group.append(sign);
            }
            image.append(group);
        }
        box.append(image);
        drawn.set(box, state);
        return box;
    }

    /**
     * Keeps the checkbox and the symbol of a row where they belong, once, also after the list
     * drew or copied the content of the cell again.
     *
     * @param {{id: string, name: string, cell: HTMLTableCellElement}} row the row
     */
    function syncRow({ id, name, cell }) {
        let gutter = [...cell.children].find((child) => child.matches(GUTTER));
        for (const old of cell.parentElement.querySelectorAll(GUTTER)) {
            if (old !== gutter) {
                old.remove();
            }
        }
        if (!gutter) {
            gutter = make('span', 'gutter');
            gutter.setAttribute(MARK, 'gutter');
            const made = make('input', 'check');
            made.type = 'checkbox';
            made.setAttribute(MARK, 'row');
            gutter.append(made, drawSymbol());
            cell.prepend(gutter);
        }
        cell.classList.add(GUTTER_CELL);
        const box = gutter.querySelector(ROW_BOX);
        if (box.value !== id) {
            box.value = id;
            box.title = `${MADE_BY}: select this automation for the buttons above the list`;
            box.setAttribute('aria-label', `Select ${name}`);
        }
        box.checked = selected.has(id);
        const symbol = gutter.querySelector(SYMBOL);
        // one that the page copied along with its row is not known here
        if (!drawn.has(symbol) || drawn.get(symbol) !== states.get(id)) {
            symbol.replaceWith(drawSymbol(states.get(id)));
        }
        if (states.has(id) || pending.has(id)) {
            return;
        }

        pending.add(id);
        waiting.push(id);
    }

    /**
     * Gives the header the same room on the left as the cells below it.
     *
     * @param {HTMLTableCellElement[]} cells the cells with a checkbox
     */
    function syncHead(cells) {
        const heads = new Set();
        for (const cell of cells) {
            const headRows = cell.closest('table').tHead?.rows ?? [];
            for (const row of headRows) {
                heads.add(row.cells[cell.cellIndex]);
            }
        }
        for (const old of document.querySelectorAll(`.${GUTTER_HEAD}`)) {
            if (!heads.has(old)) {
                old.classList.remove(GUTTER_HEAD);
            }
        }
        for (const head of heads) {
            head?.classList.add(GUTTER_HEAD);
        }
    }

    /**
     * Builds the bar above the list: the checkbox for all rows shown, how many are ticked, the
     * button "Edit notifications" and the buttons that pause, activate and delete.
     *
     * @returns {{element: HTMLElement, box: HTMLInputElement, text: HTMLElement, count: HTMLElement, edit: HTMLButtonElement, acts: HTMLButtonElement[]}} the bar and its parts
     */
    function makeBar() {
        const element = make('div', 'bar');
        const label = make('label', 'all');
        label.title = `${MADE_BY}: selects all automations the list shows now. The selection is cleared when the list shows others or another order.`;
        const box = make('input', 'check');
        box.type = 'checkbox';
        box.setAttribute(MARK, 'all');
        box.addEventListener('change', () => {
            selected.clear();
            if (box.checked) {
                for (const { id } of rows()) {
                    selected.add(id);
                }
            }
            sync();
        });
        const text = make('span');
        label.append(box, text);
        const count = make('span', 'count');
        count.setAttribute('role', 'status');
        const edit = button('edit', 'Edit notifications', () => {
            const items = rows()
                .filter(({ id }) => selected.has(id))
                .map(({ id, name }) => ({ id, name }));
            if (items.length && !dialog?.isConnected) {
                editNotifications(items);
            }
        });
        edit.title = `${MADE_BY}: changes who gets an email about errors and completed runs of the selected automations. It shows what will change and asks first.`;
        const acts = Object.entries(ACTIONS).map(([mode, { button: text, hover }]) => {
            // the one that cannot be undone looks unlike the others
            const made = button(mode === 'delete' ? 'delete' : 'act', text, () => {
                const items = rows()
                    .filter(({ id }) => selected.has(id))
                    .map(({ id, name }) => ({ id, name }));
                if (items.length && !dialog?.isConnected) {
                    openAction(items, mode);
                }
            });
            made.title = `${MADE_BY}: ${hover}`;
            return made;
        });
        element.append(
            icon(
                'added this bar, the checkboxes and the symbols in the list. The left bell of a symbol is red with an exclamation mark when somebody gets an email about errors and skipped runs; the right bell is green with a tick when somebody gets one about completed runs. A grey bell means nobody does.',
            ),
            label,
            count,
            edit,
            ...acts,
        );
        return { element, box, text, count, edit, acts };
    }

    /**
     * Writes a text into an element, unless it is there already: that would count as a change of
     * the page.
     *
     * @param {HTMLElement} element the element
     * @param {string} text the text
     */
    function say(element, text) {
        if (element.textContent !== text) {
            element.textContent = text;
        }
    }

    /**
     * Keeps the bar above the list in step with the rows.
     *
     * @param {{cell: HTMLTableCellElement}[]} shown the rows
     */
    function syncBar(shown) {
        const left = shown[0]?.cell.closest('.repeater')?.querySelector(TOOLBAR_LEFT);
        if (!left) {
            bar?.element.remove();
            return;
        }
        bar ??= makeBar();
        if (left.nextElementSibling !== bar.element) {
            left.after(bar.element);
        }
        say(bar.text, `Select all ${shown.length} shown`);
        say(bar.count, `${selected.size} selected`);
        bar.box.checked = selected.size === shown.length;
        bar.box.indeterminate = selected.size > 0 && selected.size < shown.length;
        bar.edit.disabled = selected.size === 0;
        for (const act of bar.acts) {
            act.disabled = selected.size === 0;
        }
    }

    /**
     * Puts everything where it belongs in the list as it is now.
     */
    function sync() {
        const shown = rows();
        // another page, folder, search or order: what was ticked may not be in sight any more
        const order = JSON.stringify(shown.map(({ id }) => id));
        if (order !== shownRows) {
            shownRows = order;
            selected.clear();
        }
        const cells = new Set(shown.map(({ cell }) => cell));
        for (const gutter of document.querySelectorAll(GUTTER)) {
            const cell = gutter.parentElement;
            if (cells.has(cell)) {
                continue;
            }

            gutter.remove();
            cell.classList.remove(GUTTER_CELL);
        }
        for (const row of shown) {
            syncRow(row);
        }
        syncHead([...cells]);
        syncBar(shown);
        readWaiting();
    }

    /**
     * Opens an empty dialog of the script.
     *
     * @param {string} title its title
     * @param {string} says what its icon says under the mouse: what the dialog does, in one sentence
     * @returns {{body: HTMLElement, buttons: HTMLElement, close: () => void, isOpen: () => boolean, isBusy: boolean, comeBack: () => void}} the parts to fill; isBusy, which keeps the dialog while it is true; and comeBack, which ends that and shows the dialog again if the browser closed it meanwhile
     */
    function openDialog(title, says) {
        const box = make('dialog', 'dialog');
        const head = make('div', 'head');
        head.append(make('h2', undefined, title), icon(says), make('span', 'by', MADE_BY));
        const body = make('div', 'body');
        const buttons = make('div', 'buttons');
        box.append(head, body, buttons);
        const view = {
            body,
            buttons,
            close: () => box.close(),
            isOpen: () => box.isConnected && box.open,
            isBusy: false,
            comeBack: () => {
                view.isBusy = false;
                if (box.isConnected && !box.open) {
                    box.showModal();
                }
            },
        };
        box.addEventListener('cancel', (event) => {
            if (view.isBusy) {
                event.preventDefault();
            }
        });
        box.addEventListener('close', () => {
            // the browser lets a page keep Esc from closing a dialog only once: while it is busy
            // it comes back at the end, and may be back already when this is told
            if (!view.isBusy && !box.open) {
                box.remove();
            }
        });
        dialog = box;
        document.body.append(box);
        box.showModal();
        return view;
    }

    /**
     * Shows that something is being done, in the place of all other content of a dialog.
     *
     * @param {{body: HTMLElement}} view the dialog
     * @param {string} text what is being done
     * @returns {(text: string) => void} takes how far it is
     */
    function showProgress(view, text) {
        const progress = make('p', undefined, text);
        progress.setAttribute('role', 'status');
        view.body.replaceChildren(progress);
        return (next) => {
            progress.textContent = next;
        };
    }

    /**
     * Builds a list of automations, each by its name and with what is said about it.
     *
     * @param {{name: string, said?: string[]}[]} items the automations, with a line for each text
     * @returns {HTMLUListElement} the list
     */
    function listed(items) {
        const list = make('ul', 'list');
        for (const { name, said = [] } of items) {
            const entry = make('li');
            entry.append(
                make('strong', undefined, name),
                ...said.map((line) => make('div', 'said', line)),
            );
            list.append(entry);
        }
        return list;
    }

    /**
     * Reads what the chosen automations are and which notifications they have.
     *
     * @param {{id: string, name: string}[]} items the automations
     * @param {() => boolean} isWanted false once nobody waits for the rest any more
     * @returns {Promise.<{id: string, name: string, before?: object[], reason?: string}[]>} each with its notifications, and why it is left alone, if so
     */
    async function inspect(items, isWanted) {
        const entries = await readList(async (path) => (await ask(LEGACY + path)).body);
        const byId = new Map(entries?.map((entry) => [entry.id, entry]));
        const inspected = items.map(({ id, name }) => ({
            id,
            // the page cuts long names short
            name: byId.get(id)?.name ?? name,
            reason: entries
                ? rules.refusal(byId.get(id), isSystem)
                : 'The list of automations could not be read, so it cannot be ruled out that Marketing Cloud created it for a feature of its own.',
        }));
        await each([...inspected], async (item) => {
            if (item.reason || !isWanted()) {
                return;
            }

            const { workers, problem } = await readState(item.id);
            item.before = workers;
            item.reason = problem;
        });
        return inspected;
    }

    /**
     * Lists the addresses of the rows that are in one state.
     *
     * @param {{address: string, state: string}[]} rows the rows of a type
     * @param {string} wanted the state
     * @returns {string[]} their addresses
     */
    const addressesIn = (rows, wanted) =>
        rows.filter(({ state }) => state === wanted).map(({ address }) => address);

    // the keys that end an address typed into the field
    const ENDS = new Set(['Enter', ',', ';', ' ']);

    /**
     * Builds the part of the dialog for one type of notification: a row per address, with what
     * is to become of it.
     *
     * @param {{type: string, label: string}} kind the type
     * @param {{address: string, count: number}[]} now the addresses the chosen automations have
     * @param {number} total how many automations are chosen
     * @param {() => void} changed called when what is to become of an address changes
     * @returns {{element: HTMLElement, choice: () => {add: string[], remove: string[], note?: string}}} the part, and what is chosen in it
     */
    function makeField({ type, label }, now, total, changed) {
        const element = make('fieldset', 'field');
        element.dataset.type = type;
        const all = total === 1 ? 'the automation' : `all ${total}`;
        // per address how many automations have it (none: a new one) and what is to become of it:
        // same, add (all are to have it) or remove (none is to have it)
        const rows = now.map(({ address, count }) => ({ address, count, state: 'same' }));
        const list = make('ul', 'rows');
        const nobody = make('p', 'hint', 'Nobody gets this email now.');
        const removeAll = button('remove-all', 'Remove all', () => {
            for (const row of rows) {
                if (row.count) {
                    row.state = 'remove';
                }
            }
            draw();
            input.focus();
        });
        removeAll.title = `Marks every address that ${total === 1 ? 'the automation has' : 'the selected automations have'} now as to be removed.`;
        removeAll.setAttribute('aria-label', `${label}: remove all addresses`);
        const input = make('input', 'address');
        input.type = 'text';
        input.placeholder = `Add an address to ${total === 1 ? all : `${all} automations`}`;
        // the browser and password managers would lay their lists of own addresses over the window
        input.autocomplete = 'off';
        input.dataset['1pIgnore'] = '';
        input.dataset.lpignore = 'true';
        input.dataset.bwignore = 'true';
        input.setAttribute('aria-label', `${label}: an address to add`);

        /**
         * Says how many automations have an address, and what is to become of it.
         *
         * @param {{count: number, state: string}} row the address
         * @returns {string} that
         */
        function shareOf({ count, state }) {
            if (!count) {
                return `new, will be added to ${all}`;
            }
            const has =
                total === 1 ? 'has it' : `in ${count === total ? 'all' : `${count} of`} ${total}`;
            if (state === 'add') {
                return `${has}, will be added to the other ${total - count}`;
            }
            return state === 'remove' ? `${has}, will be removed` : has;
        }

        /**
         * Makes a button of a row, which names the address to a screen reader.
         *
         * @param {{address: string, count: number, state: string}} row the address it belongs to
         * @param {string} part its class
         * @param {string} text what it says
         * @param {string} says what it does to the address
         * @param {() => void} act what it does
         * @returns {HTMLButtonElement} the button
         */
        function rowButton(row, part, text, says, act) {
            const made = button(part, text, () => {
                const place = rows.indexOf(row);
                act();
                draw();
                // the row was drawn anew: the keyboard stays on it, or goes to the field
                const next = rows.includes(row) && list.children[place]?.querySelector('button');
                (next || input).focus();
            });
            made.setAttribute('aria-label', says);
            return made;
        }

        /**
         * Draws the rows of the addresses with their buttons.
         */
        function draw() {
            list.replaceChildren(
                ...rows.map((row) => {
                    const { address, count, state } = row;
                    const item = make('li', 'row');
                    item.dataset.state = state;
                    const name = make('span', 'row-address', address);
                    const isValid = rules.isAddress(address);
                    if (!count && !isValid) {
                        name.classList.add(`${NAME}-invalid`);
                        name.title = 'This is not an email address.';
                        name.prepend('⚠ ');
                    }
                    item.append(name, make('span', 'share', shareOf(row)));
                    if (state !== 'same' || !count) {
                        item.append(
                            rowButton(row, 'undo-row', 'Undo', `Undo for ${address}`, () => {
                                if (count) {
                                    row.state = 'same';
                                } else {
                                    rows.splice(rows.indexOf(row), 1);
                                    // back into the field, to be corrected, unless something
                                    // else is being typed there
                                    if (!input.value.trim()) {
                                        input.value = address;
                                    }
                                }
                            }),
                        );
                        return item;
                    }
                    // an address in use that is none is not spread any further
                    if (isValid && count < total) {
                        item.append(
                            rowButton(
                                row,
                                'to-all',
                                `Add to all ${total}`,
                                `Add ${address} to all ${total} automations`,
                                () => {
                                    row.state = 'add';
                                },
                            ),
                        );
                    }
                    item.append(
                        rowButton(
                            row,
                            'from-all',
                            total === 1 ? 'Remove' : 'Remove from all',
                            `Remove ${address} from ${total === 1 ? all : `${all} automations`}`,
                            () => {
                                row.state = 'remove';
                            },
                        ),
                    );
                    return item;
                }),
            );
            const inUse = rows.filter(({ count }) => count);
            list.hidden = rows.length === 0;
            nobody.hidden = inUse.length > 0;
            removeAll.hidden = inUse.every(({ state }) => state === 'remove');
            changed();
        }
        const take = (text) => {
            for (const address of rules.split(text)) {
                const known = rows.find((row) => rules.same(row.address) === rules.same(address));
                if (!known) {
                    rows.push({ address, count: 0, state: 'add' });
                } else if (known.count) {
                    // all are to have it: those that do not get it, and it is not removed. A stored
                    // one that is no address is not spread
                    const isSpread = known.count < total && rules.isAddress(known.address);
                    known.state = isSpread ? 'add' : 'same';
                }
            }
            draw();
        };
        // what is typed but not yet a row becomes one
        const takeTyped = () => {
            const { value } = input;
            input.value = '';
            // nothing typed: the rows stay the very ones, and so does what the window says
            if (value.trim()) {
                take(value);
            }
        };
        input.addEventListener('keydown', (event) => {
            if (!ENDS.has(event.key)) {
                return;
            }

            event.preventDefault();
            takeTyped();
        });
        // as in a mail program: leaving the field takes what is typed. Not on the way to a button:
        // the rows drawn anew would move it away from under the mouse, and Add and the preview
        // take what is typed themselves
        input.addEventListener('blur', (event) => {
            if (!event.relatedTarget?.closest('button')) {
                takeTyped();
            }
        });
        input.addEventListener('paste', (event) => {
            event.preventDefault();
            // into what is typed already, where the cursor is. The field would drop line breaks and
            // make one address of two, so they become spaces
            input.setRangeText(
                event.clipboardData.getData('text').replaceAll(/\s+/g, ' '),
                input.selectionStart,
                input.selectionEnd,
                'end',
            );
            takeTyped();
        });
        const adder = make('div', 'adder');
        const add = button('add', 'Add', () => {
            takeTyped();
            input.focus();
        });
        add.setAttribute('aria-label', `${label}: add the address to ${all}`);
        adder.append(input, add);
        const noteLabel = make('label', 'note-choice');
        const noteBox = make('input', 'check');
        noteBox.type = 'checkbox';
        noteLabel.append(noteBox, 'Write a new note for everybody who gets this email');
        noteLabel.title = 'Without the tick, the notes stay as they are.';
        const note = make('textarea', 'note');
        note.rows = 2;
        note.hidden = true;
        note.placeholder = 'Leave it empty to remove the note';
        note.setAttribute('aria-label', `${label}: new note`);
        noteBox.addEventListener('change', () => {
            note.hidden = !noteBox.checked;
        });
        element.append(
            make('legend', undefined, label),
            removeAll,
            nobody,
            list,
            adder,
            make(
                'p',
                'hint',
                'Separate several addresses with a comma, a semicolon, a space or Enter.',
            ),
            noteLabel,
            note,
        );
        draw();
        return {
            element,
            choice: () => {
                takeTyped();
                return {
                    add: addressesIn(rows, 'add'),
                    remove: addressesIn(rows, 'remove'),
                    note: noteBox.checked ? note.value.trim() : undefined,
                };
            },
        };
    }

    /**
     * Writes the notifications of one automation, if they still are what was shown, and reads
     * them back.
     *
     * @param {{id: string, before: object[], after: object[]}} item the automation, with the notifications it had when they were shown and those it is to have
     * @param {() => boolean} isWanted false once the dialog is closed
     * @returns {Promise.<{state: string, said: string, now?: object[]}>} what came of it: changed, partly (it has something else now), failed (it has what it had), skipped (nothing was sent) or unknown; now is what it has
     */
    async function write({ id, before, after }, isWanted) {
        const held = await readState(id);
        if (held.problem) {
            return { state: 'skipped', said: `Not changed. ${held.problem}` };
        }
        if (!rules.isSame(held.workers, before)) {
            return { state: 'skipped', said: ELSEWHERE };
        }
        return store({ id, before, after }, isWanted);
    }

    /**
     * Gives an automation back what it had before it was changed, if nobody else changed it since.
     *
     * @param {{id: string, original: object[], expected: object[]}} item the automation, with the notifications it had, and those it has if only this dialog changed it
     * @param {() => boolean} isWanted false once the dialog is closed
     * @returns {Promise.<{state: string, said: string, now?: object[], had?: string}>} as write() tells it, changed when it has again what it had; had names what it had, when it does not
     */
    async function restore({ id, original, expected }, isWanted) {
        const held = await readState(id);
        states.set(id, held);
        sync();
        let result;
        if (held.problem) {
            result = { state: 'skipped', said: `Not changed back. ${held.problem}` };
        } else if (rules.isSame(held.workers, original)) {
            return { state: 'changed', said: RESTORED };
        } else if (rules.isSame(held.workers, expected)) {
            result = await store({ id, before: expected, after: original }, isWanted);
        } else {
            result = { state: 'skipped', said: OTHERS };
        }
        return result.state === 'changed'
            ? { ...result, said: RESTORED }
            : { ...result, had: `Before your change it had: ${rules.summary(original)}.` };
    }

    /**
     * Sends the notifications of one automation and reads them back.
     *
     * @param {{id: string, before: object[], after: object[]}} item see write()
     * @param {() => boolean} isWanted false once the dialog is closed
     * @returns {Promise.<{state: string, said: string, now?: object[]}>} see write()
     */
    async function store({ id, before, after }, isWanted) {
        // without the dialog nobody sees what happens: nothing more is sent
        if (!isWanted()) {
            return { state: 'skipped', said: CLOSED };
        }
        const answer = await ask(NOTIFICATIONS + encodeURIComponent(id), rules.request(id, after));
        writes++;
        const read = await readState(id);
        states.set(id, read);
        sync();
        const why = answer.isOk ? '' : ` ${answer.message}`;
        if (read.problem) {
            return {
                state: 'unknown',
                said: `It is not known which notifications it has now. ${read.problem}${why}`,
            };
        }
        const now = read.workers;
        if (rules.isSame(now, after)) {
            return { state: 'changed', said: 'Changed.', now };
        }
        if (rules.isSame(now, before)) {
            return { state: 'failed', said: `Not changed: it still has what it had.${why}`, now };
        }
        return {
            state: 'partly',
            said: `Only partly changed.${why} Now it has: ${rules.summary(now)}.`,
            now,
        };
    }

    /**
     * Opens the dialog that changes the notifications of the chosen automations.
     *
     * @param {{id: string, name: string}[]} items the automations
     */
    async function editNotifications(items) {
        const view = openDialog(
            'Edit notifications',
            'added this dialog, which changes who gets an email about several automations at once. It shows what will change and asks before anything is changed.',
        );
        const { body, buttons } = view;
        const closeButton = (text) => button('cancel', text, view.close);
        buttons.append(closeButton('Cancel'));
        showProgress(view, `Reading ${automations(items.length)} …`);
        const unit = await readUnit();
        if (!unit) {
            body.replaceChildren(
                make(
                    'p',
                    'warning',
                    'It could not be read which business unit you are in, so nothing can be changed here.',
                ),
            );
            buttons.replaceChildren(closeButton('Close'));
            return;
        }
        const inspected = await inspect(items, view.isOpen);
        if (!view.isOpen()) {
            return;
        }
        const where = make('p', 'unit', `Business unit: ${unit.name}`);
        const open = inspected.filter(({ reason }) => !reason);
        const refused = inspected
            .filter(({ reason }) => reason)
            .map(({ name, reason }) => ({ name, said: [reason] }));
        const refusedPart = refused.length
            ? [make('h3', undefined, `Cannot be changed here (${refused.length})`), listed(refused)]
            : [];
        if (!open.length) {
            body.replaceChildren(where, ...refusedPart);
            buttons.replaceChildren(closeButton('Close'));
            return;
        }
        const used = rules.used(open.map(({ before }) => before));
        const mistake = make('p', 'mistake');
        mistake.setAttribute('role', 'alert');
        const fields = rules.TYPES.map((kind) => ({
            type: kind.type,
            ...makeField(kind, used[kind.type], open.length, () => {
                mistake.textContent = '';
            }),
        }));
        // the automations that do not have again what they had, see restore(), by id; as long as
        // the dialog is there
        const unrestored = new Map();
        let wasUndone = false;
        showForm();

        /**
         * Shows what can be chosen for the two types, as it was left.
         */
        function showForm() {
            mistake.textContent = '';
            body.replaceChildren(
                where,
                make('p', undefined, `For ${automations(open.length)}:`),
                ...fields.map(({ element }) => element),
                mistake,
                ...refusedPart,
            );
            buttons.replaceChildren(
                button('go', 'Show what will change', showPreview),
                closeButton('Cancel'),
            );
        }

        /**
         * Shows for each automation what it has and what it will have, and the button that
         * changes it.
         */
        function showPreview() {
            const choices = Object.fromEntries(fields.map(({ type, choice }) => [type, choice()]));
            const wrong = rules.mistake(choices);
            if (wrong) {
                mistake.textContent = wrong;
                return;
            }
            const changing = [];
            const staying = [];
            for (const { id, name, before } of open) {
                const after = rules.plan(before, choices);
                if (rules.isSame(before, after)) {
                    staying.push({ name });
                    continue;
                }
                const said = rules.TYPES.map(({ type, label }) => {
                    const [old, next] = [before, after].map((list) => rules.written(list, type));
                    return old === next ? `${label}: stays ${old}` : `${label}: ${old} → ${next}`;
                });
                changing.push({ id, name, before, after, said });
            }
            body.replaceChildren(where);
            buttons.replaceChildren(button('cancel', 'Back', showForm), closeButton('Cancel'));
            if (changing.length) {
                body.append(
                    make('h3', undefined, `Will be changed (${changing.length})`),
                    listed(changing),
                );
                buttons.prepend(
                    button('go', `Change ${automations(changing.length)}`, () =>
                        carryOut(changing),
                    ),
                );
            }
            if (staying.length) {
                body.append(
                    make('h3', undefined, `Already as wanted (${staying.length})`),
                    listed(staying),
                );
            }
            body.append(...refusedPart);
        }

        /**
         * Keeps in mind what an automation had, until it has it again.
         *
         * @param {{id: string, name: string, before: object[], after: object[]}} item the automation that was changed, see write()
         * @param {{state: string, now?: object[]}} result what came of it
         */
        function remember({ id, name, before, after }, { state, now = after }) {
            if (state === 'changed' || HALTING.has(state)) {
                unrestored.set(id, { id, name, original: before, expected: now });
            }
        }

        /**
         * Notes what came of giving an automation back what it had.
         *
         * @param {object} item the automation, see restore()
         * @param {{state: string, now?: object[]}} result what came of it
         */
        function settle(item, { state, now }) {
            if (state !== 'changed' && !HALTING.has(state)) {
                return;
            }
            unrestored.delete(item.id);
            if (state !== 'changed') {
                // to the end, so that it does not stop the next try before the others had theirs
                unrestored.set(item.id, { ...item, expected: now ?? item.expected });
            }
        }

        /**
         * Offers to close the dialog, and to undo what is not undone yet.
         */
        function offerUndo() {
            buttons.replaceChildren(closeButton('Close'));
            if (!unrestored.size) {
                return;
            }
            const undo = button('cancel', wasUndone ? 'Try undo again' : 'Undo', () => {
                wasUndone = true;
                carryOut(unrestored.values().toArray());
            });
            undo.title = `Gives ${automations(unrestored.size)} the notifications from before back. One that was changed elsewhere meanwhile is left as it is. Possible until this dialog is closed.`;
            buttons.prepend(undo);
        }

        /**
         * Changes the automations the user confirmed, one after the other, or gives them back
         * what they had once "Undo" was clicked, and shows what came of each. One that was
         * skipped or kept what it had does not stop the rest; one that did not get what it was to
         * have does.
         *
         * @param {object[]} items the automations, see write() and restore()
         */
        async function carryOut(items) {
            view.isBusy = true;
            // why the automations that are left are not changed any more
            let halt;
            const stop = button('cancel', 'Stop after this automation', () => {
                halt ??= STOPPED;
                stop.disabled = true;
            });
            buttons.replaceChildren(stop);
            const tell = showProgress(view, 'Checking the business unit …');
            const current = await readUnit();
            if (current?.mid !== unit.mid) {
                body.replaceChildren(
                    make(
                        'p',
                        'warning',
                        current
                            ? `Nothing was changed: you are in another business unit now, ${current.name}. The selected automations are from ${unit.name}.`
                            : 'Nothing was changed: it could not be read again which business unit you are in.',
                    ),
                );
                offerUndo();
                view.comeBack();
                return;
            }
            const results = [];
            for (const [index, item] of items.entries()) {
                tell(`Changing ${index + 1} of ${items.length}: ${item.name} …`);
                if (!view.isOpen()) {
                    halt ??= CLOSED;
                }
                let result = { state: 'skipped', said: halt };
                if (!halt) {
                    result = await (wasUndone ? restore : write)(item, view.isOpen);
                    (wasUndone ? settle : remember)(item, result);
                }
                if (HALTING.has(result.state)) {
                    halt ??= HALTED;
                }
                results.push({ name: item.name, ...result });
            }
            const summary = Object.entries({
                changed: wasUndone ? 'changed back' : 'changed',
                partly: 'only partly changed',
                failed: 'failed',
                skipped: 'skipped',
                unknown: 'unknown',
            })
                .map(([state, text]) => ({
                    count: results.filter((result) => result.state === state).length,
                    text,
                }))
                .filter(({ count }) => count)
                .map(({ count, text }) => `${count} ${text}`)
                .join(', ');
            const outcome = make('p', 'result', `${summary}.`);
            outcome.setAttribute('role', 'status');
            body.replaceChildren(
                where,
                outcome,
                listed(
                    results.map(({ name, said, had }) => ({
                        name,
                        said: had ? [said, had] : [said],
                    })),
                ),
            );
            offerUndo();
            view.comeBack();
        }
    }

    /**
     * Reads one automation with its status and schedule, as Marketing Cloud holds it now.
     *
     * @param {string} id the automation
     * @returns {Promise.<object|undefined>} what Marketing Cloud answered; nothing when it did not, or answered for another automation
     */
    async function readDetail(id) {
        const { body, isOk } = await ask(DETAIL + encodeURIComponent(id));
        return isOk && body?.id === id ? body : undefined;
    }

    /**
     * Reads the list of automations of the business unit the session is in.
     *
     * @returns {Promise.<object[]|undefined>} the automations as the list has them; nothing when it cannot be read
     */
    const readEntries = () => readList(async (path) => (await ask(LEGACY + path)).body);

    /**
     * Says why an automation cannot be paused, activated or deleted.
     *
     * @param {object} [detail] the automation, see readDetail()
     * @param {string} mode pause, activate or delete
     * @returns {string|undefined} the reason; nothing when it can be done
     */
    const whyNot = (detail, mode) =>
        mode === 'delete' ? rules.deleteRefusal(detail) : rules.scheduleRefusal(detail, mode);

    /**
     * Writes what Marketing Cloud said about a request, to put it behind a sentence.
     *
     * @param {{isOk: boolean, body?: object, message?: string}} answer see ask()
     * @returns {string} a space and its text; nothing when it gave none. It can say what went wrong and still answer that all is well
     */
    function heard(answer) {
        const text = answer.isOk ? told(answer.body) : answer.message;
        return text ? ` ${text}` : '';
    }

    /**
     * Reads what the chosen automations are, and their status and schedule.
     *
     * @param {{id: string, name: string}[]} items the automations
     * @param {() => boolean} isWanted false once nobody waits for the rest any more
     * @returns {Promise.<{id: string, name: string, detail?: object, reason?: string}[]>} each with what Marketing Cloud answered for it, and why it is left alone whatever is to be done, if so
     */
    async function inspectDetails(items, isWanted) {
        const entries = await readEntries();
        const byId = new Map(entries?.map((entry) => [entry.id, entry]));
        const inspected = items.map(({ id, name }) => ({
            id,
            // the page cuts long names short
            name: byId.get(id)?.name ?? name,
            reason: entries ? rules.refusal(byId.get(id), isSystem) : NO_LIST,
        }));
        await each([...inspected], async (item) => {
            if (item.reason || !isWanted()) {
                return;
            }

            item.detail = await readDetail(item.id);
        });
        return inspected;
    }

    /**
     * Reads an automation again right before it is changed.
     *
     * @param {{id: string, detail: object}} item the automation, with what the preview was made of
     * @param {{mode: string, done: string}} act what is to be done, see ACTIONS
     * @returns {Promise.<{now?: object, said?: string}>} the automation as it is now; or, without it, why it is left alone
     */
    async function recheck({ id, detail }, act) {
        const now = await readDetail(id);
        if (!rules.isDetail(now)) {
            return { said: `Not ${act.done}. ${whyNot(now, act.mode)}` };
        }
        if (!rules.isAsShown(detail, now, act.mode)) {
            return { said: `Not ${act.done}, because it was changed elsewhere meanwhile.` };
        }
        const reason = whyNot(now, act.mode);
        return reason ? { said: `Not ${act.done}. ${reason}` } : { now };
    }

    /**
     * Pauses or activates the schedule of one automation, if it still is what was shown, and
     * reads it back.
     *
     * @param {{id: string, detail: object}} item the automation, see recheck()
     * @param {{mode: string, action: string, done: string, ok: string}} act what is to be done, see ACTIONS
     * @returns {Promise.<{state: string, said: string}>} what came of it: done, failed (the schedule is not what it was to be), skipped (nothing was sent) or unknown
     */
    async function switchSchedule(item, act) {
        const { now, said } = await recheck(item, act);
        if (!now) {
            return { state: 'skipped', said };
        }
        const answer = await ask(`${DETAIL}?action=${act.action}`, rules.scheduleRequest(now));
        const why = heard(answer);
        const read = await readDetail(item.id);
        if (!rules.isDetail(read)) {
            return {
                state: 'unknown',
                said: `It is not known whether it was ${act.done}. ${whyNot(read, act.mode)}${why}`,
            };
        }
        if (rules.isDone(read, act.mode)) {
            return { state: 'done', said: act.ok };
        }
        const state = rules.scheduleState(read);
        return {
            state: 'failed',
            said:
                state === rules.scheduleState(now)
                    ? `Not ${act.done}: its schedule is still as it was.${why}`
                    : `Not ${act.done}: its schedule is ${state ? `“${state}”` : 'gone'} now.${why}`,
        };
    }

    /**
     * Asks Marketing Cloud to delete one automation, if it still is what was shown.
     *
     * @param {{id: string, detail: object}} item the automation, see recheck()
     * @param {{mode: string, done: string}} act what is to be done, see ACTIONS
     * @returns {Promise.<{state: string, said?: string, why?: string}>} skipped when nothing was sent; else sent, with what Marketing Cloud said: its answer proves nothing, see settleDeleted()
     */
    async function deleteOne(item, act) {
        const { now, said } = await recheck(item, act);
        if (!now) {
            return { state: 'skipped', said };
        }
        return {
            state: 'sent',
            why: heard(await ask(DELETE + encodeURIComponent(item.id), undefined, 'DELETE')),
        };
    }

    /**
     * Finds out what came of the automations Marketing Cloud was asked to delete, by reading the
     * list once.
     *
     * @param {{id: string, state: string, why?: string}[]} results what came of each automation of the run, see deleteOne()
     * @param {() => Promise.<string|undefined>} whyLost says why the list is not asked, when the session is not in the business unit of the run any more: the list of another one would have none of the automations, as if all were deleted
     * @returns {Promise.<object[]>} the same, where a deletion was sent as done (gone from the list), failed (still in it) or unknown (the list cannot be read, or is that of another business unit)
     */
    async function settleDeleted(results, whyLost) {
        if (results.every(({ state }) => state !== 'sent')) {
            return results;
        }
        const entries = (await whyLost()) ? undefined : await readEntries();
        const left = entries && new Set(entries.map(({ id }) => id));
        return results.map((result) => {
            if (result.state !== 'sent') {
                return result;
            }
            if (!left) {
                return { ...result, state: 'unknown', said: MAYBE_DELETED };
            }
            return left.has(result.id)
                ? { ...result, state: 'failed', said: STILL_THERE + result.why }
                : { ...result, state: 'done', said: DELETED };
        });
    }

    /**
     * Pauses, activates or deletes the automations the user confirmed, one after the other, and
     * shows what came of each. One that fails does not stop the rest; the stop button and a closed
     * dialog do. Afterwards no automation is ticked any more.
     *
     * @param {object} view the dialog, see openDialog()
     * @param {{mid: string, name: string}} unit the business unit the preview was made in
     * @param {{id: string, name: string, detail: object}[]} items the automations, see recheck()
     * @param {object} act what is to be done: its mode and its words, see ACTIONS
     */
    async function runAction(view, unit, items, act) {
        const { body, buttons } = view;
        view.isBusy = true;
        // why the automations that are left are not changed any more
        let halt;
        const stop = button('cancel', 'Stop after this automation', () => {
            halt ??= `Not ${act.done}, because the run was stopped.`;
            stop.disabled = true;
        });
        buttons.replaceChildren(stop);
        const tell = showProgress(view, 'Checking the business unit …');
        /**
         * Shows what came of the run and lets the dialog be closed.
         *
         * @param {...HTMLElement} shown what is said
         */
        const finish = (...shown) => {
            body.replaceChildren(...shown);
            buttons.replaceChildren(button('cancel', 'Close', view.close));
            // what was ticked may be gone, or not be what it was
            selected.clear();
            sync();
            view.comeBack();
        };
        const current = await readUnit();
        if (current?.mid !== unit.mid) {
            finish(
                make(
                    'p',
                    'warning',
                    current
                        ? `Nothing was ${act.done}: you are in another business unit now, ${current.name}. The selected automations are from ${unit.name}.`
                        : `Nothing was ${act.done}: it could not be read again which business unit you are in.`,
                ),
            );
            return;
        }
        /**
         * Reads again which business unit the session is in.
         *
         * @returns {Promise.<string|undefined>} why nothing more can be done; nothing when it is still the one of the run
         */
        const whyLost = async () => {
            const now = await readUnit();
            if (now?.mid === unit.mid) {
                return;
            }
            return now
                ? 'you are in another business unit now.'
                : 'it could not be read again which business unit you are in.';
        };
        let results = [];
        // the business unit was read just now for the first automation, and is read again
        // before each of the others
        let isUnitRead = true;
        for (const [index, item] of items.entries()) {
            // without the dialog nobody sees what happens: nothing more is sent
            if (!view.isOpen()) {
                halt ??= `Not ${act.done}, because the run was stopped: the dialog was closed.`;
            }
            const lost = halt || isUnitRead ? undefined : await whyLost();
            isUnitRead = false;
            if (lost) {
                halt ??= `Not ${act.done}, because the run was stopped: ${lost}`;
            }
            let result = { state: 'skipped', said: halt };
            if (!halt) {
                tell(`${act.doing} ${index + 1} of ${items.length}: ${item.name} …`);
                result = await (act.mode === 'delete' ? deleteOne : switchSchedule)(item, act);
            }
            results.push({ id: item.id, name: item.name, ...result });
        }
        if (act.mode === 'delete') {
            tell('Reading the list of automations …');
            results = await settleDeleted(results, whyLost);
        }
        const summary = Object.entries({
            done: act.done,
            failed: 'failed',
            skipped: 'skipped',
            unknown: 'unknown',
        })
            .map(([state, text]) => ({
                count: results.filter((result) => result.state === state).length,
                text,
            }))
            .filter(({ count }) => count)
            .map(({ count, text }) => `${count} ${text}`)
            .join(', ');
        const outcome = make('p', 'result', `${summary}.`);
        outcome.setAttribute('role', 'status');
        finish(
            make('p', 'unit', `Business unit: ${unit.name}`),
            outcome,
            listed(results.map(({ name, said }) => ({ name, said: [said] }))),
            // the list of the page does not learn of it by itself
            ...(results.some(({ state }) => state === 'done') ? [make('p', 'hint', RELOAD)] : []),
        );
    }

    /**
     * Opens the dialog that pauses, activates or deletes the chosen automations: it shows which
     * ones it will be done to, which are as wanted already and which are left alone, and does
     * nothing before its button is clicked.
     *
     * @param {{id: string, name: string}[]} items the automations
     * @param {string} mode pause, activate or delete
     */
    async function openAction(items, mode) {
        const act = { mode, ...ACTIONS[mode] };
        const view = openDialog(act.title, act.says);
        const { body, buttons } = view;
        const closeButton = (text) => button('cancel', text, view.close);
        buttons.append(closeButton('Cancel'));
        showProgress(view, `Reading ${automations(items.length)} …`);
        const unit = await readUnit();
        if (!unit) {
            body.replaceChildren(make('p', 'warning', NO_UNIT));
            buttons.replaceChildren(closeButton('Close'));
            return;
        }
        const inspected = await inspectDetails(items, view.isOpen);
        if (!view.isOpen()) {
            return;
        }
        const open = [];
        const already = [];
        const refused = [];
        for (const item of inspected) {
            const reason = item.reason ?? whyNot(item.detail, mode);
            if (reason) {
                refused.push({ name: item.name, said: [reason] });
            } else if (mode !== 'delete' && rules.isDone(item.detail, mode)) {
                already.push({ name: item.name });
            } else {
                open.push(item);
            }
        }
        body.replaceChildren(make('p', 'unit', `Business unit: ${unit.name}`));
        buttons.replaceChildren(closeButton(open.length ? 'Cancel' : 'Close'));
        if (open.length) {
            body.append(
                make('h3', undefined, `${act.will} (${open.length})`),
                listed(open),
                ...(mode === 'delete' ? [make('p', 'warning', NOT_UNDONE)] : []),
            );
            buttons.prepend(
                button(
                    mode === 'delete' ? 'danger' : 'go',
                    `${act.button} ${automations(open.length)}`,
                    () => runAction(view, unit, open, act),
                ),
            );
        }
        if (already.length) {
            body.append(
                make('h3', undefined, `${act.already} (${already.length})`),
                listed(already),
            );
        }
        if (refused.length) {
            body.append(
                make('h3', undefined, `${act.cannot} (${refused.length})`),
                listed(refused),
            );
        }
    }

    // a click on a row can open its automation; one in the room of the checkbox must not. It is
    // stopped on its way down, before anything of the page hears of it; the browser still ticks
    // the box
    document.addEventListener(
        'click',
        (event) => {
            if (event.target instanceof Element && event.target.closest(GUTTER)) {
                event.stopPropagation();
            }
        },
        { capture: true },
    );
    // heard here and not on each box, so that a box the page copied along with its row counts too
    document.addEventListener('change', (event) => {
        const box = event.target;
        if (!(box instanceof Element) || !box.matches(ROW_BOX)) {
            return;
        }
        if (box.checked) {
            selected.add(box.value);
        } else {
            selected.delete(box.value);
        }
        sync();
    });
    // an automation that was opened may come back with other notifications: all are read again
    addEventListener('hashchange', () => {
        states.clear();
        sync();
    });
    // the list is filled, sorted, searched and paged without a new page
    new MutationObserver(sync).observe(document.documentElement, {
        childList: true,
        subtree: true,
    });
    sync();
})();
