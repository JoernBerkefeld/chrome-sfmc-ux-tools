import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const script = readFileSync(new URL('../src/setup-menu.js', import.meta.url), 'utf8');
const MENU = 'https://mc-setup.s7.marketingcloudapps.com';
const HOST = 'https://members.s7.exacttarget.com';
const LIST = `${HOST}/Content/Administration/Roles/RoleListing.aspx`;
const DETAILS = `${HOST}/Content/Administration/Roles/RoleDetails.aspx?id=1`;

/**
 * Opens the menu of Setup, in German, and clicks one of its entries.
 *
 * @param {string} route the open page of Setup
 * @param {string} entry the id of the entry
 * @returns {object[]} what the page beside the menu was told
 */
function click(route, entry) {
    const { window } = new JSDOM(
        `<div class="mc-setup-container"><ul role="tree">
            <li role="treeitem" aria-expanded="true" id="group"><div><span>Benutzer</span></div>
                <ul role="group">
                    <li role="treeitem" aria-selected="true" id="open"><div><span>Rollen</span></div></li>
                    <li role="treeitem" aria-selected="false" id="other"><div><span>Benutzer</span></div></li>
                </ul>
            </li>
        </ul><iframe class="mc-setup-container--main-panel__content-iframe"></iframe></div>`,
        { runScripts: 'outside-only', url: `${MENU}/${route}` },
    );
    const told = [];
    const frame = window.document.querySelector('iframe');
    Object.defineProperty(frame, 'contentWindow', {
        value: { postMessage: (data, target) => void told.push({ address: data.address, target }) },
    });
    frame.setAttribute('src', LIST);
    window.eval(script);
    window.document
        .querySelector(`#${entry} span`)
        .dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    return told;
}

/**
 * Opens the page beside the menu.
 *
 * @param {string} url its address
 * @param {string} [parent] the host around it
 * @param {string} [kept] the address whose changes were not saved
 * @returns {{window: object, went: string[], tell: function(object, string=): void}} the page, where it went, and what tells it something
 */
function open(url, parent = MENU, kept = '') {
    const { window } = new JSDOM(
        '<input id="Name"><div class="TreeView"><b id="t_0_icon"></b><b id="t_0_cell"></b></div><div class="sfmc-ux-tools-bar"><input id="own"></div>',
        { runScripts: 'outside-only', url },
    );
    const went = [];
    window.sessionStorage.setItem('sfmc-ux-tools:setup-menu:changed', kept);
    window.URL.canParse ??= URL.canParse;
    window.testLocation = {
        hostname: window.location.hostname,
        origin: window.location.origin,
        pathname: window.location.pathname,
        search: window.location.search,
        ancestorOrigins: [parent],
        assign: (address) => void went.push(address),
    };
    // a script cannot make an event that counts as the user's
    window.eval(
        script
            .replaceAll(/\blocation\b/g, 'testLocation')
            .replace('{ isTrusted,', '{ isTest: isTrusted,'),
    );
    const tell = (data, origin = MENU) =>
        window.dispatchEvent(
            new window.MessageEvent('message', {
                origin,
                data: { type: 'sfmc-ux-tools:setup-menu:go', address: LIST, ...data },
            }),
        );
    return { window, went, tell };
}

/**
 * Types into a field of the details, then has them go to the list.
 *
 * @param {string} id the field
 * @param {string} [type] what the user does there
 * @returns {boolean} whether the browser asks before it leaves them
 */
function isAsking(id, type = 'input') {
    const { window, tell } = open(DETAILS);
    const event = new window.Event(type, { bubbles: true });
    event.isTest = true;
    window.document.querySelector(id).dispatchEvent(event);
    tell();
    const leaving = new window.Event('beforeunload', { cancelable: true });
    window.dispatchEvent(leaving);
    return leaving.defaultPrevented;
}

test('only a click on the open entry of roles, users or business units tells the page', () => {
    for (const route of ['Roles?ux-tools=role.1', 'Users', 'BusinessUnits']) {
        assert.deepEqual(click(route, 'open'), [{ address: LIST, target: HOST }]);
    }
    assert.deepEqual(click('Roles', 'other'), []);
    assert.deepEqual(click('Roles', 'group'), []);
    assert.deepEqual(click('SecuritySettings', 'open'), []);
});

test('the details go to the list, the list stays as it is', () => {
    const details = open(DETAILS);
    details.tell();
    assert.deepEqual(details.went, [LIST]);
    const list = open(`${LIST}?x=1`);
    list.tell();
    assert.deepEqual(list.went, []);
});

test('nobody else can send the page away', () => {
    const { went, tell } = open(DETAILS);
    tell({}, 'https://example.com');
    tell({ type: 'other' });
    tell({ address: 'https://example.com/' });
    tell({ address: 'nothing' });
    const elsewhere = open(DETAILS, 'https://example.com');
    elsewhere.tell();
    assert.deepEqual([...went, ...elsewhere.went], []);
});

test('the browser asks when something was typed, but not for the fields of the extension', () => {
    assert.equal(isAsking('#Name'), true);
    assert.equal(isAsking('#own'), false);
    // a business unit chosen in a tree counts, a tree that is only unfolded does not
    assert.equal(isAsking('#t_0_cell', 'click'), true);
    assert.equal(isAsking('#t_0_icon', 'click'), false);
    assert.equal(isAsking('#Name', 'click'), false);
});

test('after a refused save, which brings the same page again, the browser still asks', () => {
    for (const [kept, expected] of [
        ['/Content/Administration/Roles/RoleDetails.aspx?id=1', true],
        ['/Content/Administration/Roles/RoleDetails.aspx?id=2', false],
    ]) {
        const { window, tell } = open(DETAILS, MENU, kept);
        tell();
        const leaving = new window.Event('beforeunload', { cancelable: true });
        window.dispatchEvent(leaving);
        assert.equal(leaving.defaultPrevented, expected);
        window.dispatchEvent(new window.Event('pagehide'));
        const now = window.sessionStorage.getItem('sfmc-ux-tools:setup-menu:changed');
        assert.equal(now, expected ? kept : null);
    }
});
