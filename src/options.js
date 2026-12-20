/*
 * SFMC UX Tools — options page. Each setting is a group of radio buttons named after its key in
 * chrome.storage.sync; the first button of a group is the default. The group of preview features
 * is hidden until the copyright sign is clicked with Alt held, or one of them is switched on. One
 * button removes the business units that the links to an asset keep in chrome.storage.local.
 *
 * The page is written in English in options.html. It has no Marketing Cloud page around it, so it
 * is shown in the language Marketing Cloud was last seen in (text.js, loaded before this script):
 * each element with the attribute data-text holds one text, which is the key of its translation.
 */
(() => {
    'use strict';

    // where deep-link-shell.js keeps the business units this browser has seen, in
    // chrome.storage.local
    const BUSINESS_UNITS_KEY = 'deepLinkBusinessUnits';
    // the texts in the language of the user, from text.js. Without it the English texts are
    // shown as they are written. The texts of the page are not written in this script, so they
    // are filled in under another name than the one the check of the texts looks for in scripts:
    // it reads them in options.html itself
    const {
        t,
        parts: fill,
        ready,
    } = globalThis.sfmcUxToolsText ?? {
        t: (english) => english,
        parts: (english) => [english],
        ready: Promise.resolve(),
    };
    // an element of the page that holds one text, and the name of an element inside such a text
    const TEXTS = '[data-text]';
    const SPACE = /\s+/g;
    const BRACES = /[{}]/g;
    const radios = [...document.querySelectorAll('input[type="radio"]')];
    // the unfinished features, which the page does not show by itself
    const preview = document.querySelector('#preview');
    const defaults = {};
    for (const radio of radios) {
        defaults[radio.name] ??= radio.value;
    }

    /**
     * Ticks the radio buttons that match the given settings.
     *
     * @param {Object.<string, string>} values settings by key
     */
    function show(values) {
        for (const radio of radios) {
            radio.checked = values[radio.name] === radio.value;
            // a preview feature that is switched on can be seen, and so switched off again
            if (radio.checked && radio.value !== defaults[radio.name] && preview.contains(radio)) {
                preview.hidden = false;
            }
        }
    }

    /**
     * Shows the saved settings.
     */
    async function load() {
        try {
            show(await chrome.storage.sync.get(defaults));
        } catch {
            // the defaults stay ticked
        }
    }

    /**
     * Reads the text of an element of the page as it is written in ICU MessageFormat, which is
     * the key of its translation: the element's own text on one line, with `{name}` for each
     * element inside of it. scripts/check-texts.js reads the page the same way.
     *
     * @param {Element} element an element with the attribute data-text
     * @returns {{key: string, values: Object.<string, Element>}} the text, and the elements inside of it by their names
     */
    function textOf(element) {
        const values = {};
        let key = '';
        for (const node of element.childNodes) {
            if (node.nodeType === Node.TEXT_NODE) {
                // a brace of the text itself is no argument
                key += node.data.replaceAll(BRACES, "'$&'");
            } else if (node.nodeType === Node.ELEMENT_NODE) {
                values[node.dataset.textName] = node;
                key += `{${node.dataset.textName}}`;
            }
        }
        return { key: key.replaceAll(SPACE, ' ').trim(), values };
    }

    /**
     * Writes the texts of the page in the language of the user, once that is known.
     */
    async function translate() {
        // read before anything is written: a text may stand inside another one
        const texts = [...document.querySelectorAll(TEXTS)].map((element) => ({
            element,
            ...textOf(element),
        }));
        const language = await ready;
        if (typeof language === 'string') {
            document.documentElement.lang = language;
        }
        for (const { element, key, values } of texts) {
            element.replaceChildren(...fill(key, values));
        }
    }

    show(defaults);
    load();
    translate();
    document.querySelector('#copyright').addEventListener('click', (event) => {
        if (event.altKey) {
            preview.hidden = false;
        }
    });
    document.querySelector('#forgetBusinessUnits').addEventListener('click', async () => {
        const done = document.querySelector('#forgetBusinessUnitsDone');
        try {
            await chrome.storage.local.remove(BUSINESS_UNITS_KEY);
            done.textContent = t('Forgotten.');
        } catch {
            done.textContent = t('Could not be forgotten. Please try again.');
        }
    });
    document.addEventListener('change', (event) => {
        const { name, value, type } = event.target;
        if (type === 'radio' && Object.hasOwn(defaults, name)) {
            chrome.storage.sync.set({ [name]: value });
        }
    });
})();
