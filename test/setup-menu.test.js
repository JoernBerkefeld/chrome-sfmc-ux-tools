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
 * @returns {{went: string[], tell: function(object, string=): void}} where it went, and what tells it something
 */
function open(url, parent = MENU) {
    const { window } = new JSDOM('<input id="Name">', { runScripts: 'outside-only', url });
    const went = [];
    window.URL.canParse ??= URL.canParse;
    window.testLocation = {
        hostname: window.location.hostname,
        origin: window.location.origin,
        pathname: window.location.pathname,
        search: window.location.search,
        ancestorOrigins: [parent],
        assign: (address) => void went.push(address),
    };
    window.eval(script.replaceAll(/\blocation\b/g, 'testLocation'));
    const tell = (data, origin = MENU) =>
        window.dispatchEvent(
            new window.MessageEvent('message', {
                origin,
                data: { type: 'sfmc-ux-tools:setup-menu:go', address: LIST, ...data },
            }),
        );
    return { went, tell };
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
