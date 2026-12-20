import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const script = read('../src/email-studio-copy-folder.js');
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
// more turns than the deepest path of these tests needs to be walked
const ROUNDS = 10;

/**
 * Draws a folder the way the tree of the Copy dialog does.
 *
 * @param {string} name the name of the folder
 * @param {string} [extra] a further class of the folder
 * @returns {string} its markup, closed and without subfolders
 */
const folder = (name, extra = '') =>
    `<div class="tree-folder${extra}" style="display: block;">` +
    '<div class="tree-folder-header"><i class="icon-folder-close"></i><i class="carb-folders-chevron"></i></div>' +
    `<div class="tree-folder-sel-name"><div class="tree-folder-name"><span>${name}</span></div></div>` +
    '<div class="tree-folder-content"></div></div>';
// the folder Email Studio keeps in every tree as a pattern for new ones
const PATTERN = folder('').replace('display: block', 'display:none');
const DIALOG =
    '<div id="carbonModal"><div class="op-copy-wrap"><div id="op-copy-tree" class="tree">' +
    `${PATTERN}${folder('Data Extensions')}${folder('Shared Items', ' unselectable')}` +
    '</div></div></div>';

/**
 * Draws the path above an open data extension or list.
 *
 * @param {string[]} steps the folders from the top, then the name of the open thing
 * @returns {string} its markup
 */
const head = (steps) =>
    `<div class="op-head"><div class="lg-head-breadcrumb clearfix">${steps
        .map((step) => `<div class="breadcrumb-step pull-left">${step}</div>`)
        .join('<div class="breadcrumb-separator pull-left">&gt;</div>')}</div></div>`;

/**
 * Reads the name of the folder that a part of the tree belongs to.
 *
 * @param {Element} element a part of a folder
 * @returns {string} the name of that folder
 */
const nameOf = (element) =>
    element.closest('.tree-folder').querySelector('.tree-folder-name').textContent;

/**
 * Runs the script in a page of Email Studio whose tree behaves like the real one: a click on a
 * folder opens or closes it and draws its subfolders a moment later, and a click on a name
 * selects that folder.
 *
 * @param {string[]} steps the path above the open thing
 * @param {Object.<string, string[]>} [subfolders] the names of the subfolders, by folder
 * @returns {{document: Document, open: () => void, selected: () => string[], clicks: string[]}} the page, a way to open the dialog, the selected folders and every click on a folder
 */
function page(steps, subfolders = {}) {
    const { window } = new JSDOM(
        `<!doctype html><body>${head(steps)}<div id="modal"></div></body>`,
        {
            runScripts: 'outside-only',
            url: 'https://members.s7.exacttarget.com/C12/Default.aspx#Subscribers',
        },
    );
    const { document } = window;
    const clicks = [];
    document.addEventListener('click', (event) => {
        const opener = event.target.closest('.tree-folder-header');
        const name = event.target.closest('.tree-folder-sel-name');
        if (opener) {
            clicks.push(`open ${nameOf(opener)}`);
            const icon = opener.querySelector('i');
            const isOpen = icon.className === 'icon-folder-open';
            icon.className = isOpen ? 'icon-folder-close' : 'icon-folder-open';
            const content = opener.parentElement.querySelector(':scope > .tree-folder-content');
            if (!isOpen && content.childElementCount === 0) {
                setTimeout(() => {
                    content.innerHTML = (subfolders[nameOf(opener)] ?? [])
                        .map((sub) => folder(sub))
                        .join('');
                }, 0);
            }
        } else if (name) {
            clicks.push(`select ${nameOf(name)}`);
            for (const other of document.querySelectorAll('.tree-folder-sel-name-selected')) {
                other.classList.remove('tree-folder-sel-name-selected');
            }
            name.classList.add('tree-folder-sel-name-selected');
        }
    });
    window.eval(script);
    return {
        document,
        open: () => {
            document.querySelector('#modal').innerHTML = DIALOG;
        },
        selected: () =>
            [...document.querySelectorAll('.tree-folder-sel-name-selected')].map((element) =>
                element.textContent.trim(),
            ),
        clicks,
    };
}

/**
 * Lets the page and the script answer each other until nothing more happens.
 */
async function settle() {
    for (let round = 0; round < ROUNDS; round += 1) {
        await tick();
    }
}

/**
 * Finds a folder of the open dialog by its name.
 *
 * @param {Document} document the page
 * @param {string} name the name of the folder
 * @returns {Element} the folder
 */
const find = (document, name) =>
    [...document.querySelectorAll('.tree-folder')].find(
        (item) => item.querySelector('.tree-folder-name').textContent === name,
    );

test('the folder of a data extension in the top folder is selected when the Copy dialog opens', async () => {
    const { open, selected, clicks } = page(['Data Extensions', 'Orders']);
    await settle();
    assert.deepEqual(clicks, []);
    open();
    await settle();
    assert.deepEqual(selected(), ['Data Extensions']);
    assert.deepEqual(clicks, ['select Data Extensions']);
});

test('a folder further down is reached by opening each folder above it once, and only it is selected', async () => {
    const { open, selected, clicks } = page(
        ['Shared Items', 'Shared Data Extensions', 'test', 'Orders'],
        {
            'Shared Items': ['Shared Data Extensions'],
            'Shared Data Extensions': ['other', 'test', 'test 2'],
        },
    );
    open();
    await settle();
    assert.deepEqual(selected(), ['test']);
    assert.deepEqual(clicks, ['open Shared Items', 'open Shared Data Extensions', 'select test']);
});

test('a folder that is open already is not clicked, which would close it', async () => {
    const { document, open, selected, clicks } = page([
        'Shared Items',
        'Shared Data Extensions',
        'Orders',
    ]);
    open();
    const shared = find(document, 'Shared Items');
    shared.querySelector('i').className = 'icon-folder-open';
    shared.querySelector('.tree-folder-content').innerHTML = folder('Shared Data Extensions');
    await settle();
    assert.deepEqual(selected(), ['Shared Data Extensions']);
    assert.deepEqual(clicks, ['select Shared Data Extensions']);
});

test('where the path and the tree do not fit, nothing is selected and no folder is opened twice', async () => {
    const missing = page(['Shared Items', 'Gone', 'Orders'], { 'Shared Items': ['Other'] });
    missing.open();
    await settle();
    assert.deepEqual(missing.selected(), []);
    assert.deepEqual(missing.clicks, ['open Shared Items']);
    // a top folder the tree does not have, a folder that cannot be selected, and no path at all
    for (const steps of [['My Lists', 'Newsletter'], ['Shared Items', 'Orders'], []]) {
        const other = page(steps);
        other.open();
        await settle();
        assert.deepEqual(other.selected(), [], steps.join('/'));
        assert.deepEqual(other.clicks, [], steps.join('/'));
    }
});

test('a folder that is selected already stays', async () => {
    const { document, open, selected, clicks } = page(
        ['Shared Items', 'Shared Data Extensions', 'Orders'],
        { 'Shared Items': ['Shared Data Extensions'] },
    );
    open();
    find(document, 'Data Extensions')
        .querySelector('.tree-folder-sel-name')
        .classList.add('tree-folder-sel-name-selected');
    await settle();
    assert.deepEqual(selected(), ['Data Extensions']);
    assert.deepEqual(clicks, []);
});

test("a click of the user in the tree ends the walk: the folder is the user's choice from then on", async () => {
    const { document, open, selected, clicks } = page(
        ['Shared Items', 'Shared Data Extensions', 'test', 'Orders'],
        { 'Shared Items': ['Shared Data Extensions'], 'Shared Data Extensions': ['test'] },
    );
    open();
    // the script has opened the first folder; before its subfolders are drawn, the user closes it
    await tick();
    find(document, 'Shared Items').querySelector('.tree-folder-header').click();
    await settle();
    assert.deepEqual(selected(), []);
    assert.deepEqual(clicks, ['open Shared Items', 'open Shared Items']);
});

test('each opening of the dialog is walked anew', async () => {
    const { document, open, selected, clicks } = page(['Data Extensions', 'Orders']);
    open();
    await settle();
    document.querySelector('#modal').replaceChildren();
    await settle();
    open();
    await settle();
    assert.deepEqual(selected(), ['Data Extensions']);
    assert.deepEqual(clicks, ['select Data Extensions', 'select Data Extensions']);
});

test('the manifest runs the script in the frame of Email Studio, and the script asks nothing of Marketing Cloud or the extension', () => {
    const manifest = JSON.parse(read('../src/manifest.json'));
    const entries = manifest.content_scripts.filter((item) =>
        item.js.includes('email-studio-copy-folder.js'),
    );
    assert.deepEqual(entries, [
        {
            matches: ['https://*.exacttarget.com/C12/Default.aspx*'],
            js: ['text.js', 'email-studio-copy-folder.js'],
            all_frames: true,
            run_at: 'document_idle',
        },
    ]);
    assert.equal(/\bchrome\.|fetch\(|XMLHttpRequest/.test(script), false);
});
