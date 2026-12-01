/*
 * SFMC UX Tools — content script for Email Studio's frame: the folder in the Copy dialog.
 *
 * The dialog that copies an open data extension or list asks for a folder and selects none, so
 * every copy starts with a search for the folder one came from. This script selects the folder of
 * the original: it reads the path that Email Studio shows above the open thing and walks the
 * dialog's folder tree along it, with the clicks a user would make: on a folder to open it, which
 * makes Email Studio load its subfolders, and on the name of the last one to select it.
 *
 * It asks nothing of Marketing Cloud itself and changes nothing: the copy is only made when the
 * user clicks Copy, and any other folder can still be chosen. A folder that the user selected, or
 * a click of the user in the tree, ends it for that dialog. Where the path and the tree do not
 * fit, nothing is selected, as without the extension.
 */
(() => {
    'use strict';

    // the path above an open data extension or list: its folders from the top, then its name
    const STEPS = '.op-head .lg-head-breadcrumb > .breadcrumb-step';
    // the folder tree of the Copy dialog, a folder in it and the parts of a folder
    const TREE = '#op-copy-tree';
    const FOLDER = '.tree-folder';
    const NAME = '.tree-folder-name';
    const OPENER = '.tree-folder-header';
    const SELECTOR = '.tree-folder-sel-name';
    const SUBFOLDERS = '.tree-folder-content';
    const SELECTED = '.tree-folder-sel-name-selected';
    // a folder that only holds others, such as Shared Items
    const NOT_SELECTABLE = 'unselectable';
    // the icon of a folder that shows its subfolders
    const OPEN_ICON = '.icon-folder-open';
    // the tree that is being walked, the folders of it that this script opened, and whether the
    // walk has ended
    let tree;
    let opened = new WeakSet();
    let isDone = false;
    // true while this script clicks in the tree itself
    let isOwnClick = false;

    /**
     * Clicks a part of the tree the way the user would, and marks the click as this script's own.
     *
     * @param {Element | null} part what to click
     */
    function press(part) {
        isOwnClick = true;
        try {
            part?.click();
        } finally {
            isOwnClick = false;
        }
    }

    /**
     * Reads the folders of the open data extension or list, from the top.
     *
     * @returns {string[]} the names of the folders; empty when the page shows no path
     */
    function folderPath() {
        const steps = [...document.querySelectorAll(STEPS)].map((step) => step.textContent.trim());
        // the last step is the name of the open thing
        return steps.slice(0, -1);
    }

    /**
     * Finds a folder by its name among the folders directly inside a part of the tree.
     *
     * @param {Element} within the tree, or the subfolders of a folder
     * @param {string} name the name of the folder
     * @returns {Element | undefined} the folder, if it is drawn
     */
    function folderIn(within, name) {
        return [...within.children].find(
            (child) =>
                child.matches(FOLDER) &&
                child.querySelector(`:scope > ${SELECTOR} > ${NAME}`)?.textContent.trim() === name,
        );
    }

    /**
     * Walks the tree along the path as far as it is drawn: opens the next folder that is still
     * closed, or selects the last one. Runs again whenever the page changes, which is how it
     * learns that the subfolders of a folder have arrived.
     */
    function walk() {
        const shown = document.querySelector(TREE);
        if (shown !== tree) {
            tree = shown ?? undefined;
            opened = new WeakSet();
            isDone = false;
        }
        if (!tree || isDone) {
            return;
        }
        if (tree.querySelector(SELECTED)) {
            // the user was faster, or the dialog selects a folder itself one day
            isDone = true;
            return;
        }
        const path = folderPath();
        let within = tree;
        for (const [index, name] of path.entries()) {
            const folder = folderIn(within, name);
            if (!folder) {
                // not drawn yet, or the path and the tree do not fit
                return;
            }
            if (index === path.length - 1) {
                isDone = true;
                if (!folder.classList.contains(NOT_SELECTABLE)) {
                    press(folder.querySelector(`:scope > ${SELECTOR}`));
                }
                return;
            }
            // a folder is clicked once only: a second click would close it again, and its
            // subfolders are waited for
            if (!folder.querySelector(`:scope > ${OPENER} ${OPEN_ICON}`) && !opened.has(folder)) {
                opened.add(folder);
                press(folder.querySelector(`:scope > ${OPENER}`));
            }
            within = folder.querySelector(`:scope > ${SUBFOLDERS}`);
            if (!within) {
                return;
            }
        }
    }

    /**
     * Ends the walk when the user clicks in the tree: from then on the folder is the user's choice.
     *
     * @param {MouseEvent} event a click anywhere on the page
     */
    function onClick(event) {
        if (!isOwnClick && tree && event.target instanceof Node && tree.contains(event.target)) {
            isDone = true;
        }
    }

    document.addEventListener('click', onClick, { capture: true });
    new MutationObserver(walk).observe(document, { childList: true, subtree: true });
    walk();
})();
