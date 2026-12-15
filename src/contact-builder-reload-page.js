/*
 * SFMC UX Tools — script of Contact Builder's own world for the Reload button of a data extension.
 *
 * Asked by contact-builder-reload.js, it has the grid of the Records tab, a Fuel UX repeater, read
 * its rows again with its own request, keeping the search and the page that were chosen.
 */
(() => {
    'use strict';

    const RENDER_EVENT = 'sfmc-ux-tools:contact-builder:render';
    const GRID = '.repeater-records';

    document.addEventListener(RENDER_EVENT, () => {
        try {
            const grid = globalThis.jQuery?.(GRID);
            if (grid?.length > 0 && typeof grid.repeater === 'function') {
                grid.repeater('render');
            }
        } catch {
            // a grid that cannot be drawn again stays as it is
        }
    });
})();
