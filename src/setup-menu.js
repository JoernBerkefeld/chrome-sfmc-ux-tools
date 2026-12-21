/*
 * SFMC UX Tools — content script for Marketing Cloud Setup: a click on "Roles", "Users" or
 * "Business Units" in the menu leads back to the list, also while one of their items is open.
 *
 * Without it such a click does nothing: for the menu that entry is open already, and only the
 * path at the top of the page led back. The menu is on the host mc-setup.<stack>, the page beside
 * it in a frame on the members host. So this script runs in both: the menu tells the page the
 * address of the list, which the frame still has, and the page goes there unless it is that list.
 * The menu entry is found by its marks (role="treeitem", aria-selected), never by its text.
 */
(() => {
    'use strict';

    const GO = 'sfmc-ux-tools:setup-menu:go';
    const [, menuStack] =
        /^mc-setup\.([a-z\d-]+)\.marketingcloudapps\.com$/i.exec(location.hostname) ?? [];

    if (menuStack) {
        // before Setup itself marks another entry as the open one
        addEventListener(
            'click',
            ({ target }) => {
                const entry = target.closest?.('[role="treeitem"]');
                const frame = document.querySelector(
                    'iframe.mc-setup-container--main-panel__content-iframe',
                );
                if (
                    frame &&
                    entry?.getAttribute('aria-selected') === 'true' &&
                    /^\/(?:Roles|Users|BusinessUnits)\/?$/i.test(location.pathname)
                ) {
                    frame.contentWindow.postMessage(
                        { type: GO, address: frame.src },
                        `https://members.${menuStack}.exacttarget.com`,
                    );
                }
            },
            true,
        );
        return;
    }

    const [, stack] = /^members\.([a-z\d-]+)\.exacttarget\.com$/i.exec(location.hostname) ?? [];
    const MENU = `https://mc-setup.${stack}.marketingcloudapps.com`;
    if (!stack || location.ancestorOrigins?.[0] !== MENU) {
        return;
    }
    addEventListener('message', ({ data, origin }) => {
        if (origin !== MENU || data?.type !== GO || !URL.canParse(data.address)) {
            return;
        }
        const list = new URL(data.address);
        if (
            list.origin !== location.origin ||
            list.pathname.toLowerCase() === location.pathname.toLowerCase()
        ) {
            return;
        }
        location.assign(list.href);
    });
})();
