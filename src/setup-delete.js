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
 * what they always did.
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
    const NOTE = 'notification';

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
        const title = make('p', 'title');
        title.append(
            icon('added this list of what you ticked, and what the list says about their users.'),
            ` ${isRoles ? 'Roles' : 'Business units'} you ticked:`,
        );
        const list = make('ul', 'list');
        let isHeld = false;
        for (const row of ticked) {
            const item = make('li', 'item');
            item.append(make('strong', 'name', row.name || '(name not read)'));
            const says = held(row);
            if (says) {
                isHeld = true;
                item.append(make('span', 'held', ` ${says}`));
                if (row.id) {
                    item.append(' ', link(row.id));
                }
            }
            list.append(item);
        }
        box.append(title, list);
        if (isHeld) {
            box.append(
                make(
                    'p',
                    'why',
                    isRoles
                        ? 'Marketing Cloud deletes a role without asking again, even while someone still has it.'
                        : 'Marketing Cloud does not delete a business unit while it has users: remove them first.',
                ),
            );
        }
        text.after(box);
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
        explain();
        if (!isRoles) {
            help();
        }
    }

    look();
    new MutationObserver(look).observe(document.body, {
        attributes: true,
        attributeFilter: ['class', 'style'],
        childList: true,
        subtree: true,
    });
})();
