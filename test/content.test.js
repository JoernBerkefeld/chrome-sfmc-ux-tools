import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const contentScript = read('../src/content.js');
// the texts, as the build ships them: the first script of the manifest entry
// the texts as in a frame of the Marketing Cloud page, which writes the language: jsdom lets nobody
// replace window.top, so the script gets it under its own name
const textScript = `((top) => {
${read('../dist/extension/text.js')}
})({});`;
const german = JSON.parse(read('../dist/extension/lang/de.json'));
const BUTTON = '[data-sfmc-ux-tools-scope-toggle]';

/**
 * Markup of one scope checkbox, mirroring the Installed Packages dialog.
 *
 * @param {string} name scope name
 * @param {string} [attributes] extra attributes for the input
 * @returns {string} html
 */
function checkbox(name, attributes = '') {
    return `<div class="slds-form-element"><div class="slds-form-element__control"><span class="slds-checkbox"><input id="${name}" name="${name}" type="checkbox" ${attributes}><label class="slds-checkbox__label" for="${name}"><span class="slds-checkbox--faux"></span><span class="slds-form-element__label">Read</span></label></span></div></div>`;
}

/**
 * Markup of the component dialog.
 *
 * @param {object} [options] fixture options
 * @param {string} [options.heading] text of the heading bar
 * @param {string} [options.before] html placed before the heading
 * @param {string} [options.boxes] html of the checkboxes below the heading
 * @param {string} [options.dialog] class of the dialog container
 * @param {boolean} [options.hasHeading] false leaves the heading bar out
 * @param {boolean} [options.isWebApp] true adds what a web app or public app has on top: the
 * redirect URIs above the heading and "Offline Access" between the heading and the scopes
 * @returns {string} html
 */
function modalHtml({
    heading = 'Scope',
    before = '',
    boxes = checkbox('email_read') + checkbox('email_write') + checkbox('push_send'),
    dialog = 'mc-packages--components_creation-modal',
    hasHeading = true,
    isWebApp = false,
} = {}) {
    // the real dialog has many categories; a second one keeps the common container realistic
    const assets = boxes ? checkbox('documents_and_images_read', 'disabled') : '';
    const bar = hasHeading ? `<div><div class="css-ozs2lt">${heading}</div></div>` : '';
    const redirect = isWebApp
        ? `<div><div class="css-ozs2lt">Redirect URIs</div></div><div class="css-1t62idy"><input type="text" value="https://"></div>`
        : '';
    const offline = isWebApp
        ? `<div class="css-by4bar">${checkbox('offline')}<span class="css-s6zmbs"></span></div>`
        : '';
    return `<div class="slds-modal slds-fade-in-open"><div class="slds-modal__container ${dialog}"><div class="slds-modal__content"><section>${before}<div class="css-upjinv">${redirect}${bar}${offline}<div class="css-1t62idy"><div class="css-1t62idy"><div class="css-670dbu">Channels</div>${boxes}</div><div class="css-1t62idy"><div class="css-670dbu">Assets</div>${assets}</div></div></div></section></div></div></div>`;
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Creates a page and runs the content script in it.
 *
 * @param {string} bodyHtml initial body content
 * @param {string} [language] the language of the Marketing Cloud user, as its page stored it; none for a page that stored nothing
 * @returns {Promise.<Document>} the page's document, once the script has drawn
 */
async function load(bodyHtml, language) {
    const { window } = new JSDOM(`<!doctype html><body>${bodyHtml}</body>`, {
        runScripts: 'outside-only',
        url: 'https://mc.s7.exacttarget.com/Content/Administration/InstalledPackages.aspx',
    });
    window.chrome = { runtime: { getURL: (path) => `chrome-extension://id/${path}` } };
    if (language) {
        window.chrome.storage = {
            local: { get: () => Promise.resolve({ sfmcUxToolsLanguage: { s7: language } }) },
        };
        window.fetch = (address) => {
            assert.equal(address, 'chrome-extension://id/lang/de.json');
            return Promise.resolve({ json: () => Promise.resolve(german) });
        };
    }
    window.eval(textScript);
    window.eval(contentScript);
    // the script draws once the language of the user is known
    await tick();
    return window.document;
}

const checkedNames = (document) =>
    [...document.querySelectorAll('input:checked')].map((input) => input.name);

test('adds a "Select all" button to the Scope bar of an open dialog', async () => {
    const document = await load(modalHtml());
    const buttons = document.querySelectorAll(BUTTON);
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].textContent, 'Select all');
    assert.equal(buttons[0].type, 'button');
    assert.equal(buttons[0].parentElement.className, 'css-ozs2lt');
});

test('adds the button when the dialog is opened later', async () => {
    const document = await load('<div id="root"></div>');
    assert.equal(document.querySelector(BUTTON), null);
    document.querySelector('#root').innerHTML = modalHtml();
    await tick();
    assert.equal(document.querySelectorAll(BUTTON).length, 1);
});

test('toggles all checkboxes on repeated clicks', async () => {
    const document = await load(modalHtml());
    const button = document.querySelector(BUTTON);

    button.click();
    assert.deepEqual(checkedNames(document), ['email_read', 'email_write', 'push_send']);
    assert.equal(button.textContent, 'Deselect all');

    await tick();
    button.click();
    assert.deepEqual(checkedNames(document), []);
    assert.equal(button.textContent, 'Select all');

    await tick();
    button.click();
    assert.equal(checkedNames(document).length, 3);
    assert.equal(document.querySelectorAll(BUTTON).length, 1);
});

test('selects the remaining checkboxes when only some are checked', async () => {
    const document = await load(modalHtml());
    document.querySelector('#email_write').click();
    document.querySelector(BUTTON).click();
    assert.equal(checkedNames(document).length, 3);
});

test('label follows manual changes', async () => {
    const document = await load(modalHtml());
    const button = document.querySelector(BUTTON);
    for (const input of document.querySelectorAll('input')) {
        input.click();
    }
    assert.equal(button.textContent, 'Deselect all');
    document.querySelector('#push_send').click();
    assert.equal(button.textContent, 'Select all');
});

test('works whatever the language of the heading is, also in the edit dialog', async () => {
    const document = await load(
        modalHtml({ heading: 'Umfang', dialog: 'mc-packages--components_edit-modal' }),
    );
    const button = document.querySelector(BUTTON);
    assert.equal(button.parentElement.className, 'css-ozs2lt');
    assert.equal(button.parentElement.firstChild.textContent, 'Umfang');
    button.click();
    assert.equal(checkedNames(document).length, 3);
});

test('adds its own bar above the checkboxes when the dialog has no heading', async () => {
    const document = await load(modalHtml({ hasHeading: false }));
    await tick();
    const buttons = document.querySelectorAll(BUTTON);
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].parentElement.nextElementSibling.className, 'css-1t62idy');
    buttons[0].click();
    await tick();
    assert.equal(checkedNames(document).length, 3);
    assert.equal(document.querySelectorAll(BUTTON).length, 1);
});

test('web app: the button sits in the Scope bar, above "Offline Access"', async () => {
    const document = await load(modalHtml({ isWebApp: true }));
    const buttons = document.querySelectorAll(BUTTON);
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].parentElement.className, 'css-ozs2lt');
    assert.equal(buttons[0].parentElement.firstChild.textContent, 'Scope');
    buttons[0].click();
    // "Offline Access" decides about refresh tokens; it is not one of the scopes to tick
    assert.deepEqual(checkedNames(document), ['email_read', 'email_write', 'push_send']);
});

test('web app without a Scope bar: own bar, never the bar of the redirect URIs', async () => {
    const document = await load(modalHtml({ isWebApp: true, hasHeading: false }));
    await tick();
    const buttons = document.querySelectorAll(BUTTON);
    assert.equal(buttons.length, 1);
    assert.equal(buttons[0].parentElement.nextElementSibling.className, 'css-1t62idy');
    assert.equal(buttons[0].parentElement.previousElementSibling.className, 'css-by4bar');
    assert.equal(document.querySelector('.css-ozs2lt').children.length, 0);
});

test('leaves disabled checkboxes and checkboxes that are not scopes alone', async () => {
    const document = await load(
        modalHtml({
            before: checkbox('unrelated'),
            boxes: checkbox('email_read') + checkbox('locked', 'disabled'),
        }),
    );
    const button = document.querySelector(BUTTON);
    button.click();
    assert.deepEqual(checkedNames(document), ['email_read']);
    assert.equal(button.textContent, 'Deselect all');
});

test('does nothing for other dialogs or dialogs without scope checkboxes', async () => {
    const document = await load(
        modalHtml({ dialog: 'some-other-modal' }) +
            modalHtml({ boxes: '' }) +
            modalHtml({ boxes: checkbox('agree') }),
    );
    await tick();
    assert.equal(document.querySelector(BUTTON), null);
});

test('in German, the button says Select all and Deselect all in German', async () => {
    const document = await load(modalHtml(), 'de-DE');
    const button = document.querySelector(BUTTON);
    assert.equal(button.textContent, 'Alle auswählen');
    button.click();
    assert.equal(checkedNames(document).length, 3);
    assert.equal(button.textContent, 'Auswahl aufheben');
});

test('manifest and package agree on the version and reference existing files', async () => {
    const manifest = JSON.parse(read('../src/manifest.json'));
    const package_ = JSON.parse(read('../package.json'));
    assert.equal(manifest.version, package_.version);
    assert.equal(manifest.manifest_version, 3);
    assert.ok(manifest.description.length <= 132, 'the store allows 132 characters at most');
    const files = [
        ...manifest.content_scripts.flatMap((entry) => [...entry.js, ...(entry.css ?? [])]),
        ...Object.values(manifest.icons),
    ];
    // the build ships key-rule.js a second time under this name
    const copies = { 'key-rule-page.js': 'key-rule.js' };
    for (const file of files) {
        const source = copies[file] ?? file;
        assert.ok(existsSync(new URL(`../src/${source}`, import.meta.url)), `${file} is missing`);
    }
});
