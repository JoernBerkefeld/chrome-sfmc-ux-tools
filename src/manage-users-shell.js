/*
 * SFMC UX Tools — content script for the Marketing Cloud page around Setup, for "Manage
 * Assignments" and "Manage Users" (manage-users.js), whose pages are on the members host of the
 * same stack and cannot ask Marketing Cloud's API themselves. Read only.
 *
 * - It tells those pages who is signed in, in which business unit, and the names of the roles.
 * - A link to the page of a role or of a business unit has the field "sfmc-ux-tools-setup" in this
 *   page's address, in front of Setup's own route: role.<role id>.<mid> or unit.<id>.<mid>. The
 *   route opens the list; the list asks here whether such a link is waiting, once, and goes on to
 *   the page itself.
 */
(() => {
    'use strict';

    const stack = /^mc\.([a-z\d-]+)\.exacttarget\.com$/i.exec(location.hostname)?.[1];
    if (!stack) {
        return;
    }
    const MEMBERS = `https://members.${stack}.exacttarget.com`;
    const ABOUT = 'sfmc-ux-tools:manage-users:about';
    const TOLD = 'sfmc-ux-tools:manage-users:told';
    const FUEL = '/cloud/fuelapi/';
    const CONTEXT = 'platform/v1/tokenContext';
    const ME = 'legacy/v1/beta/organization/user/@me';
    const ROLES = 'platform/v1/setup/quickflow/data';
    const FIELD = 'sfmc-ux-tools-setup';
    const GUID = String.raw`[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}`;
    const LINK = new RegExp(
        String.raw`^(?:(role)\.(${GUID})|(unit)\.(\d{1,15}))\.(\d{1,15})$`,
        'i',
    );

    /**
     * Reads the link this page was opened with. Marketing Cloud takes the field out of the
     * address, but the browser still knows what was opened.
     *
     * @returns {{page: string, id: string, mid: string}|undefined} the link, if there is one
     */
    function readLink() {
        const opened = performance.getEntriesByType?.('navigation')[0]?.name;
        for (const address of [location.href, opened]) {
            const value = URL.canParse(address ?? '')
                ? new URL(address).searchParams.get(FIELD)
                : undefined;
            const found = LINK.exec(value ?? '');
            if (found) {
                return {
                    page: (found[1] ?? found[3]).toLowerCase(),
                    id: (found[2] ?? found[4]).toLowerCase(),
                    mid: found[5],
                };
            }
        }
    }

    let link = readLink();

    /**
     * Asks Marketing Cloud's API. It never throws.
     *
     * @param {string} path address below the API
     * @returns {Promise.<object>} the answer; an empty object when there is none
     */
    async function ask(path) {
        try {
            const response = await fetch(FUEL + path, {
                cache: 'no-store',
                credentials: 'same-origin',
                headers: { Accept: 'application/json' },
            });
            return (response.ok && (await response.json())) || {};
        } catch {
            return {};
        }
    }

    addEventListener('message', async (event) => {
        const { data, source, origin } = event;
        if (origin !== MEMBERS || data?.type !== ABOUT || typeof data.id !== 'string') {
            return;
        }
        // a link is handed out once, to the list that it opens
        let wanted;
        if (link && data.list === link.page) {
            wanted = link;
            link = undefined;
        }
        const [context, me, setup] = await Promise.all([ask(CONTEXT), ask(ME), ask(ROLES)]);
        const users = [context.user, me];
        source.postMessage(
            {
                type: TOLD,
                id: data.id,
                mid: String(context.organization?.id ?? ''),
                me: {
                    ids: users.map((user) => user?.id),
                    names: users.flatMap((user) => [user?.username, user?.userName]),
                },
                roles: (Array.isArray(setup.roles) ? setup.roles : []).map((role) => ({
                    id: role?.roleID,
                    name: role?.roleName,
                })),
                link: wanted,
            },
            MEMBERS,
        );
    });
})();
