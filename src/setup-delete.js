/*
 * SFMC UX Tools — help when roles or business units are deleted in Marketing Cloud Setup.
 *
 * Marketing Cloud's lists of roles and of business units only ask "N item(s) are selected. Are
 * you sure you want to delete the selected item(s)?". A role is then deleted even while users
 * still have it; a business unit with users is refused, with an error that names only its id.
 *
 * This script adds to that question the names of the ticked rows and what the list itself says
 * about their users, with a link to "Manage Assignments" or "Manage Users". And it adds that link
 * to the error about a business unit that still has users.
 *
 * It only reads the page and adds to it: nothing is sent, and Marketing Cloud's own buttons do
 * what they always did. The confirming button is called "Delete" and is red; it is hidden when
 * each ticked business unit still has users, because Marketing Cloud would refuse them all.
 */
(() => {
    'use strict';

    const pages = globalThis.sfmcUxToolsManageUsersRule;
    const rule = globalThis.sfmcUxToolsSetupDeleteRule;
    const here = pages.pageOf(location);
    if (here?.page !== 'roles' && here?.page !== 'units') {
        return;
    }
    const isRoles = here.page === 'roles';
    const MADE_BY = 'SFMC UX Tools';
    const NAME = 'sfmc-ux-tools-setup-delete';
    // on everything this script adds
    const MARK = 'data-sfmc-ux-tools-setup-delete';
    const ICON = chrome.runtime.getURL('icons/icon.svg');
    // Marketing Cloud's own question: its text, and the button only a question has
    const QUESTION = 'mc-alert-text';
    const CANCEL = 'mc-alert-cancel-btn';
    const CONFIRM = 'mc-alert-ok-btn';
    // on Marketing Cloud's confirming button while it is changed, with what it said before
    const WAS = 'data-sfmc-ux-tools-setup-delete-was';
    const NOTE = 'notification';
    const ROWS = 'tr[id^="grid1_row_"]';
    // the toolbar of the list, and the picture of its button that deletes: the button's text
    // follows the language of the user, the picture does not
    const TOOLBAR = '#toolbar1';
    const DELETE_ICON = /(?:^|\/)delete\.png(?:[?#]|$)/i;
    // the business units with users that were unticked for the question that is open
    let left = [];

    /**
     * Creates an element of this script.
     *
     * @param {string} tag name of the element
     * @param {string} part what it is, for the stylesheet
     * @param {string} [text] its text
     * @returns {HTMLElement} the element
     */
    function make(tag, part, text) {
        const element = document.createElement(tag);
        element.setAttribute(MARK, part);
        element.className = `${NAME}-${part}`;
        if (text !== undefined) {
            element.textContent = text;
        }
        return element;
    }

    /**
     * Creates the icon of the extension, with a mouse-over.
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
     * Creates the link to the page on which the users of a role or a business unit are managed.
     *
     * @param {string} id of the role or the business unit
     * @returns {HTMLAnchorElement} the link
     */
    function link(id) {
        const made = make('a', 'link', isRoles ? 'Manage Assignments' : 'Manage Users');
        made.href = pages.addressOf(isRoles ? 'role' : 'unit', { id });
        return made;
    }

    /**
     * Writes a number with its noun.
     *
     * @param {number} count the number
     * @param {string} one the noun for one
     * @returns {string} for example "1 user" or "3 users"
     */
    const some = (count, one) => `${count} ${one}${count === 1 ? '' : 's'}`;

    /**
     * Says who still has a ticked role, or who is still in a ticked business unit.
     *
     * @param {{users?: number, units?: number}} row what the list says of it
     * @returns {string|undefined} the sentence; nothing when the list counts nobody or could not be read
     */
    function held({ users, units }) {
        if (!isRoles) {
            return users > 0
                ? `${some(users, 'user')} ${users === 1 ? 'is' : 'are'} still in it.`
                : undefined;
        }
        const who = [
            users > 0 ? some(users, 'user') : undefined,
            units > 0 ? some(units, 'business unit') : undefined,
        ].filter(Boolean);
        return who.length > 0
            ? `${who.join(' and ')} still ${(users || 0) + (units || 0) === 1 ? 'has' : 'have'} it.`
            : undefined;
    }

    /**
     * Adds the names of the ticked rows to Marketing Cloud's question.
     */
    function explain() {
        const text = document.querySelector(`#${QUESTION}`);
        if (
            !text ||
            !document.querySelector(`#${CANCEL}`) ||
            text.parentElement.querySelector(`[${CSS.escape(MARK)}]`)
        ) {
            return;
        }
        const ticked = rule.tickedOf(document);
        if (!rule.isDeleteQuestion(text.textContent, ticked.length)) {
            return;
        }
        const box = make('div', 'box');
        /**
         * Adds one list of ticked rows under its heading.
         *
         * @param {string} heading what becomes of them
         * @param {object[]} rows the rows
         * @param {string} [part] what the heading is, for the stylesheet
         */
        const add = (heading, rows, part = 'title') => {
            const title = make('p', part);
            title.append(
                icon(
                    'added this list of what you ticked, and what the list says about their users.',
                ),
                ` ${heading}`,
            );
            const list = make('ul', 'list');
            for (const row of rows) {
                const item = make('li', 'item');
                item.append(make('strong', 'name', row.name || '(name not read)'));
                const says = held(row);
                if (says) {
                    item.append(make('span', 'held', ` ${says}`));
                    if (row.id) {
                        item.append(' ', link(row.id));
                    }
                }
                list.append(item);
            }
            box.append(title, list);
        };
        // a business unit with users is refused by Marketing Cloud. Those that leaveOut()
        // unticked are no longer among the ticked ones
        const skipped = isRoles
            ? []
            : [...left.map(({ row }) => row), ...ticked.filter((row) => row.users > 0)];
        const going = ticked.filter((row) => !skipped.includes(row));
        const isBlocked = going.length === 0;
        if (isRoles) {
            add('Roles you ticked:', ticked);
            if (ticked.some((row) => held(row))) {
                box.append(
                    make(
                        'p',
                        'why',
                        'Marketing Cloud deletes a role without asking again, even while someone still has it.',
                    ),
                );
            }
        } else {
            if (going.length > 0) {
                add(`Will be deleted (${going.length}):`, going);
            }
            if (skipped.length > 0) {
                add(
                    `Will not be deleted, because users are still in ${skipped.length === 1 ? 'it' : 'them'} (${skipped.length}):`,
                    skipped,
                    'skipped',
                );
                box.append(
                    make(
                        'p',
                        'why',
                        isBlocked
                            ? 'Nothing can be deleted: Marketing Cloud does not delete a business unit while it has users. Remove them first.'
                            : left.length > 0
                              ? `${MADE_BY} unticked ${left.length === 1 ? 'it' : 'them'}: Marketing Cloud does not delete a business unit while it has users. Remove them first, then delete it.`
                              : 'Marketing Cloud does not delete a business unit while it has users. Remove them first, then delete it.',
                    ),
                );
            }
        }
        text.after(box);
        const confirm = document.querySelector(`#${CONFIRM}`);
        if (!confirm || confirm.hasAttribute(WAS)) {
            return;
        }

        confirm.setAttribute(WAS, confirm.textContent);
        if (isBlocked) {
            confirm.hidden = true;
        } else {
            confirm.textContent = 'Delete';
            confirm.title = `${MADE_BY}: renamed this button from “${confirm.getAttribute(WAS)}” and made it red. It deletes what you ticked.`;
            confirm.classList.add(`${NAME}-confirm`);
        }
    }

    /**
     * Gives Marketing Cloud's confirming button back as it was, once its dialog asks something
     * else than the delete question this script added to.
     */
    function restore() {
        const confirm = document.querySelector(`#${CONFIRM}[${CSS.escape(WAS)}]`);
        if (!confirm) {
            return;
        }
        const box = document.querySelector(`.${CSS.escape(NAME)}-box`);
        const text = document.querySelector(`#${QUESTION}`);
        const isAsking =
            box && text && rule.isDeleteQuestion(text.textContent, rule.tickedOf(document).length);
        if (isAsking) {
            return;
        }
        // what was added belongs to the question that is gone
        box?.remove();
        left = [];
        confirm.hidden = false;
        confirm.textContent = confirm.getAttribute(WAS);
        confirm.removeAttribute('title');
        confirm.classList.remove(`${NAME}-confirm`);
        confirm.removeAttribute(WAS);
    }

    /**
     * Adds the way out to Marketing Cloud's error about a business unit that still has users.
     */
    function help() {
        const note = document.querySelector(`#${NOTE}`);
        if (!note || note.querySelector(`[${CSS.escape(MARK)}]`)) {
            return;
        }
        const refused = rule.refusedOf(document);
        if (!refused) {
            return;
        }
        const hint = make('span', 'hint');
        hint.append(
            ' ',
            icon('added this hint and the link.'),
            ` ${refused.name || 'It'} has ${some(refused.users, 'user')}. Remove ${refused.users === 1 ? 'that user' : 'them'} with `,
            link(refused.id),
            ', then delete it again.',
        );
        note.append(hint);
    }

    /**
     * Looks at the page again, whenever it changed.
     */
    function look() {
        restore();
        explain();
        if (!isRoles) {
            help();
        }
    }

    /**
     * Takes the business units with users out of what is ticked, the moment Delete of the toolbar
     * is pressed: Marketing Cloud then asks about the others only, and shows no error. When each
     * ticked one has users, all stay ticked, and its question comes without a confirming button.
     *
     * @param {Event} event a press on the page
     */
    function leaveOut(event) {
        const bar = event.target.closest?.(TOOLBAR);
        if (isRoles || !bar) {
            return;
        }
        // the pressed button: the smallest part of the toolbar around the press with a picture
        let item = event.target;
        while (item !== bar && item.localName !== 'img' && !item.querySelector('img')) {
            item = item.parentElement;
        }
        const icons = item.localName === 'img' ? [item] : [...item.querySelectorAll('img')];
        if (item === bar || icons.length !== 1 || !DELETE_ICON.test(icons[0].getAttribute('src'))) {
            return;
        }
        const ticks = [...document.querySelectorAll(ROWS)]
            .map((row) => row.cells[0]?.querySelector('input[type="checkbox"]'))
            .filter((tick) => tick?.checked === true);
        const rows = rule.tickedOf(document);
        const held = rows
            .map((row, index) => ({ row, tick: ticks[index] }))
            .filter(({ row }) => row.users > 0);
        left = [];
        if (held.length === 0 || held.length === rows.length) {
            return;
        }
        for (const { tick } of held) {
            // a click, so that the list itself takes note of it
            tick.click();
        }
        left = held;
    }

    /**
     * Ticks the business units again that were left out, when the question is cancelled.
     *
     * @param {Event} event a click on the page
     */
    function tickAgain(event) {
        if (!event.target.closest?.(`#${CANCEL}`)) {
            return;
        }
        for (const { tick } of left) {
            if (tick.isConnected && !tick.checked) {
                tick.click();
            }
        }
        left = [];
    }

    // before Marketing Cloud's own handlers: the first event of a press on the toolbar
    document.addEventListener('pointerdown', leaveOut, { capture: true });
    document.addEventListener('click', tickAgain, { capture: true });
    look();
    new MutationObserver(look).observe(document.body, {
        attributes: true,
        attributeFilter: ['class', 'style'],
        childList: true,
        subtree: true,
    });
})();
