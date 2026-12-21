/*
 * SFMC UX Tools — content script for the Marketing Cloud page around Setup, for "Manage
 * Assignments" and "Manage Users" (manage-users.js), whose pages are on the members host of the
 * same stack and cannot ask Marketing Cloud's API themselves. Read only.
 *
 * - It tells those pages who is signed in, in which business unit, and the names of the roles.
 * - A link to the details of a role, a user or a business unit is the route of the list in Setup
 *   with one more field: #app/Setup/Roles?ux-tools=role.<id>, Users?ux-tools=user.<id> or
 *   BusinessUnits?ux-tools=unit.<id>. Seen live: the route opens the list with it as without, and
 *   what stands behind the # is kept over a login. The list asks here whether such a link is
 *   waiting, once, and goes on to the details. None of the three belongs to one business unit, so
 *   the link names none.
 * - The address follows what is open: the details tell here which item they show, and the address
 *   gets that field; when the list is shown again, it loses it. It is written over the entry that
 *   is there, only while the address is the route of that very list.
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
    const SHOWN = 'sfmc-ux-tools:manage-users:shown';
    // the routes of the lists in Setup, by what the address calls one of their items
    const ROUTES = {
        role: '#app/Setup/Roles',
        user: '#app/Setup/Users',
        unit: '#app/Setup/BusinessUnits',
    };
    const FUEL = '/cloud/fuelapi/';
    const CONTEXT = 'platform/v1/tokenContext';
    const ME = 'legacy/v1/beta/organization/user/@me';
    const ROLES = 'platform/v1/setup/quickflow/data';
    const GUID = String.raw`[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}`;
    const LINK = new RegExp(
        String.raw`^#app/Setup/\w+\?ux-tools=(?:(role)\.(${GUID})|(unit|user)\.(\d{1,15}))$`,
        'i',
    );

    // the address whose item was opened already, or was told by the details: when the list comes
    // again with it, the user went back to the list
    let done = '';
    // the user opened another address, or went through the browser's history: not by this script
    addEventListener('hashchange', () => {
        done = '';
    });

    /**
     * Writes the address of this page while it is the route of a list, with an item or without.
     *
     * @param {string} kind what the list has: role, user or unit
     * @param {string} [id] the item that is open; the list itself without it
     */
    function write(kind, id) {
        const route = ROUTES[kind];
        const address = id ? `${route}?ux-tools=${kind}.${id}` : route;
        const isThere = location.hash.split('?', 1)[0].toLowerCase() === route?.toLowerCase();
        if (!isThere || (id && !LINK.test(address))) {
            return;
        }
        if (location.hash !== address) {
            history.replaceState(history.state, '', location.pathname + location.search + address);
        }
        done = id ? address : '';
    }

    /**
     * Reads the link in the address of this page for the list that it opened. When the list comes
     * again, the link is taken out of the address.
     *
     * @param {string} list the list that asks: role, user or unit
     * @returns {{page: string, id: string}|undefined} the link, if one to an item of that list is waiting
     */
    function takeLink(list) {
        const { hash } = location;
        const [, role, guid, other, number] = LINK.exec(hash) ?? [];
        const page = (role ?? other)?.toLowerCase();
        if (!page || page !== list || hash === done) {
            write(list);
            return;
        }
        done = hash;
        return { page, id: (guid ?? number).toLowerCase() };
    }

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
        if (origin === MEMBERS && data?.type === SHOWN && Object.hasOwn(ROUTES, data.page)) {
            write(data.page, String(data.id));
            return;
        }
        if (origin !== MEMBERS || data?.type !== ABOUT || typeof data.id !== 'string') {
            return;
        }
        if (typeof data.list === 'string') {
            source.postMessage({ type: TOLD, id: data.id, link: takeLink(data.list) }, MEMBERS);
            return;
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
            },
            MEMBERS,
        );
    });
})();
