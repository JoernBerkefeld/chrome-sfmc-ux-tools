/*
 * Takes the pictures of the README: `npm run screenshots` builds the extension and runs this.
 *
 * No Marketing Cloud page is used. The demo pages in ./demo load the built scripts from
 * dist/extension with made-up content, a local server serves them, and the installed Edge (or the
 * browser in the environment variable SCREENSHOT_BROWSER) opens them without a window. Every
 * request that does not go to that local server is refused. Each picture is cut to the feature it
 * shows, and each capture checks first that the feature is on screen; if one is not, the run fails
 * and names it. What moves (hover, suggestions, parameter help, readable keys, Select all) becomes an
 * animated GIF.
 */
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import gifenc from 'gifenc';
import puppeteer from 'puppeteer-core';

const { GIFEncoder, applyPalette, quantize } = gifenc;
const root = fileURLToPath(new URL('..', import.meta.url));
const OUTPUT = path.join(root, 'images');
const BROWSER =
    process.env.SCREENSHOT_BROWSER ||
    String.raw`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`;
// the only folders the server hands out
const SERVED = [
    'demo/',
    'dist/extension/',
    'node_modules/ace-builds/src-noconflict/',
    'node_modules/codemirror/',
];
// the extension acts as in Marketing Cloud Next only under an address of Salesforce's Lightning
// pages. The demo page of that editor is opened under this one, and every request to it is answered
// with the file of the local server; nothing goes to Salesforce
const NEXT_ORIGIN = 'https://demo.lightning.force.com';
// the comparison of the settings of all business units starts only under an address of Marketing
// Cloud's own page; the demo page of the panel is opened under this one, answered the same way
const MC_ORIGIN = 'https://mc.demo.exacttarget.com';
// Automation Studio is a frame of that page under this address of the same stack; the demo page
// of its list is opened there, answered the same way
const AUTOMATION_STUDIO = 'https://mc.demo.marketingcloudapps.com/AutomationStudioFuel3';
// Contact Builder is a frame of that page under this address of the same stack; the demo page of
// its list of data extensions is opened there, answered the same way
const CONTACT_BUILDER = 'https://mc.demo.marketingcloudapps.com/contactsmeta';
// Journey Builder is a frame of that page under a host of its own on the same stack; the demo page
// of a running journey is opened there, answered the same way
const JOURNEY_BUILDER = 'https://jbinteractions.s99.marketingcloudapps.com';
// the address of Email Studio's page, where the demo page of an open data extension is served
const EMAIL_STUDIO = 'C12/Default.aspx';
// Setup's classic pages are a frame of Marketing Cloud's page under the members host of the same
// stack; the demo page of "Manage Assignments" and "Manage Users" is served at each of their paths
const MEMBERS_ORIGIN = 'https://members.demo.exacttarget.com';
const MANAGE_USERS_PAGES = new Set(
    [
        'Roles/RoleListing.aspx',
        'Roles/RoleAssignment.aspx',
        'BusinessUnits/BusinessUnitsListing.aspx',
        'BusinessUnits/BusinessUnitUsers.aspx',
        'Users/UserListing.aspx',
        'Users/UserBusinessUnits.aspx',
    ].map((page) => `Content/Administration/${page}`),
);
// the links to the extension's panels (deep-link-shell.js) are taken at the path of Marketing
// Cloud's own page only: there the demo page of the panel that a link names is served, the one of
// Transactional Messages without a link, and the rest of that path is demo/
const CLOUD = 'cloud/';
const CLOUD_PAGES = {
    'transactional-messages': 'panel.html',
    'audit-trail': 'audit-trail.html',
    'business-rules': 'business-rules.html',
    'automation-calendar': 'automation-studio.html',
};
const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.json': 'application/json',
};
// pictures are taken at twice the size, so that they stay sharp on a high-resolution screen;
// GIFs at the normal size, to keep them small
const SHARP = 2;
const PLAIN = 1;
const VIEWPORT = { width: 1280, height: 860 };
// room around a feature in a picture; less around a field with an open list, which the next field follows closely
const MARGIN = 12;
const LIST_MARGIN = 6;
// how long a feature may take to appear
const WAIT = 10_000;
// how long one frame of a GIF stands, the first one and the last one
const FRAME_TIME = 120;
const FIRST_FRAME_TIME = 800;
const LAST_FRAME_TIME = 2500;

/**
 * Writes a line of progress.
 *
 * @param {string} text what to say
 */
function say(text) {
    process.stdout.write(`${text}\n`);
}

/**
 * Waits a moment.
 *
 * @param {number} time milliseconds
 * @returns {Promise.<void>} settles after that time
 */
const pause = (time) =>
    new Promise((resolve) => {
        setTimeout(resolve, time);
    });

/**
 * Starts a server for the demo pages and the built extension, on a free port of this computer.
 *
 * @returns {Promise.<{origin: string, close: () => void}>} its address, and what stops it
 */
async function serve() {
    const server = createServer(async (request, response) => {
        const { pathname, searchParams } = new URL(request.url, 'http://localhost');
        let asked = path.posix.normalize(decodeURIComponent(pathname)).replace(/^\/+/, '');
        if (asked.startsWith(CLOUD)) {
            const linked = searchParams.get('ux-tools-panel')?.split('.', 2)[1];
            asked = `demo/${asked.slice(CLOUD.length) || (CLOUD_PAGES[linked] ?? CLOUD_PAGES['transactional-messages'])}`;
        }
        // the scripts of an open data extension run at Email Studio's address only
        let relative = asked === EMAIL_STUDIO ? 'demo/data-extension.html' : asked;
        if (MANAGE_USERS_PAGES.has(relative)) {
            relative = 'demo/manage-users-setup.html';
        }
        if (SERVED.every((folder) => !relative.startsWith(folder))) {
            response.writeHead(404).end();
            return;
        }
        try {
            const content = await readFile(path.join(root, relative));
            response
                .writeHead(200, {
                    'Content-Type': TYPES[path.extname(relative)] ?? 'application/octet-stream',
                })
                .end(content);
        } catch {
            response.writeHead(404).end();
        }
    });
    await new Promise((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });
    return {
        origin: `http://127.0.0.1:${server.address().port}`,
        close: () => server.close(),
    };
}

/**
 * Answers a request of a page with what the local server gives for the same path.
 *
 * @param {object} request the request, which is held until it is answered
 * @param {string} local the same path on the local server
 * @param {string[]} problems what went wrong, for the end of the run
 */
async function answerLocally(request, local, problems) {
    try {
        const response = await fetch(local);
        await request.respond({
            status: response.status,
            contentType: response.headers.get('content-type') ?? 'application/octet-stream',
            body: Buffer.from(await response.arrayBuffer()),
        });
    } catch (ex) {
        problems.push(`${request.url()} could not be answered: ${ex.message}`);
        await request.abort();
    }
}

/**
 * Opens a page that may reach the local server only. What it tries to reach elsewhere, its
 * script errors and the errors in its console are noted, and fail the run at the end.
 *
 * @param {object} browser the browser
 * @param {string} origin address of the local server
 * @param {string[]} problems what went wrong, for the end of the run
 * @param {number} scale device pixels per CSS pixel
 * @returns {Promise.<object>} the page
 */
async function openPage(browser, origin, problems, scale) {
    const page = await browser.newPage();
    await page.setViewport({ ...VIEWPORT, deviceScaleFactor: scale });
    await page.emulateTimezone('UTC');
    await page.setRequestInterception(true);
    page.on('request', (request) => {
        const url = request.url();
        // asked for by the options page, which has no icon of its own
        if (url === `${origin}/favicon.ico`) {
            request.respond({ status: 204 });
            return;
        }
        if (url.startsWith(`${origin}/`) || url.startsWith('data:')) {
            request.continue();
            return;
        }
        const mapped = [
            NEXT_ORIGIN,
            MC_ORIGIN,
            AUTOMATION_STUDIO,
            JOURNEY_BUILDER,
            CONTACT_BUILDER,
            MEMBERS_ORIGIN,
        ].find((other) => url.startsWith(`${other}/`));
        if (mapped) {
            answerLocally(request, `${origin}${url.slice(mapped.length)}`, problems);
            return;
        }
        problems.push(`a request to ${url} was refused`);
        request.abort();
    });
    page.on('pageerror', (ex) => {
        problems.push(`script error: ${ex.message}`);
    });
    page.on('console', (message) => {
        if (message.type() === 'error') {
            problems.push(`console: ${message.text()}`);
        }
    });
    return page;
}

/**
 * Waits until a condition holds in the page, and fails with the name of the feature otherwise.
 *
 * @param {object} page the page
 * @param {string} feature what is waited for, for the message
 * @param {(...parameters: unknown[]) => unknown} condition runs in the page; true once the feature is on screen
 * @param {...unknown} parameters handed to the condition
 */
async function expect(page, feature, condition, ...parameters) {
    try {
        await page.waitForFunction(condition, { timeout: WAIT }, ...parameters);
    } catch {
        throw new Error(`not on screen: ${feature}`);
    }
}

/**
 * Measures the room the given elements take together, with a margin, inside the viewport.
 *
 * @param {object} page the page
 * @param {string[]} selectors elements to cover; each one must be on the page
 * @param {{margin?: number, below?: number, above?: number, right?: number, within?: string}} [extra] room around them, more room below, above or to the right, and an element the region must not leave, such as the part of a panel that scrolls
 * @returns {Promise.<{x: number, y: number, width: number, height: number}>} the region, in CSS pixels
 */
async function regionOf(page, selectors, extra = {}) {
    const { margin = MARGIN, below = 0, above = 0, right: wider = 0, within } = extra;
    const bounds = within
        ? await page.$eval(within, (element) => {
              const { left, top, right, bottom } = element.getBoundingClientRect();
              return { left, top, right, bottom };
          })
        : { left: 0, top: 0, right: VIEWPORT.width, bottom: VIEWPORT.height };
    const box = await page.evaluate((list) => {
        const rects = list.map((selector) => {
            const element = document.querySelector(selector);
            if (!element) {
                throw new Error(`missing: ${selector}`);
            }
            return element.getBoundingClientRect();
        });
        return {
            left: Math.min(...rects.map((rect) => rect.left)),
            top: Math.min(...rects.map((rect) => rect.top)),
            right: Math.max(...rects.map((rect) => rect.right)),
            bottom: Math.max(...rects.map((rect) => rect.bottom)),
        };
    }, selectors);
    const left = Math.max(0, bounds.left, Math.floor(box.left - margin));
    const top = Math.max(0, bounds.top, Math.floor(box.top - margin - above));
    const right = Math.min(VIEWPORT.width, bounds.right, Math.ceil(box.right + margin + wider));
    const bottom = Math.min(VIEWPORT.height, bounds.bottom, Math.ceil(box.bottom + margin + below));
    return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * Takes a picture of a region of the page and writes it to ./images.
 *
 * @param {object} page the page
 * @param {string} name file name, without folder
 * @param {object} clip the region, in CSS pixels
 */
async function picture(page, name, clip) {
    await page.screenshot({ path: path.join(OUTPUT, name), clip });
    say(`images/${name}`);
}

/**
 * Turns pictures into pixels, in a page of their own; Node has no PNG decoder of its own.
 *
 * @param {object} helper an empty page
 * @param {string[]} pictures PNG files, base64-encoded
 * @returns {Promise.<{width: number, height: number, data: Uint8Array}[]>} the pixels of each, as RGBA
 */
async function decode(helper, pictures) {
    const frames = [];
    for (const png of pictures) {
        const { width, height, rgba } = await helper.evaluate(async (base64) => {
            const image = new Image();
            image.src = `data:image/png;base64,${base64}`;
            await image.decode();
            const canvas = new OffscreenCanvas(image.width, image.height);
            const context = canvas.getContext('2d');
            context.drawImage(image, 0, 0);
            const { data } = context.getImageData(0, 0, image.width, image.height);
            let binary = '';
            for (let index = 0; index < data.length; index += 0x80_00) {
                binary += String.fromCodePoint(...data.subarray(index, index + 0x80_00));
            }
            return { width: image.width, height: image.height, rgba: btoa(binary) };
        }, png);
        frames.push({ width, height, data: new Uint8Array(Buffer.from(rgba, 'base64')) });
    }
    return frames;
}

/**
 * Writes frames as an animated GIF to ./images: one palette for all of them, so that colours do
 * not flicker, and a frame that repeats the one before it only makes that one stand longer.
 *
 * @param {object} helper an empty page
 * @param {string} name file name, without folder
 * @param {string[]} pictures the frames, as PNG files, base64-encoded; all of one size
 */
async function animation(helper, name, pictures) {
    const shown = [];
    for (const png of pictures) {
        if (shown.at(-1)?.png === png) {
            shown.at(-1).delay += FRAME_TIME;
        } else {
            shown.push({ png, delay: FRAME_TIME });
        }
    }
    shown[0].delay = Math.max(shown[0].delay, FIRST_FRAME_TIME);
    shown.at(-1).delay = LAST_FRAME_TIME;
    const frames = await decode(
        helper,
        shown.map(({ png }) => png),
    );
    const all = new Uint8Array(frames.reduce((sum, frame) => sum + frame.data.length, 0));
    let offset = 0;
    for (const frame of frames) {
        all.set(frame.data, offset);
        offset += frame.data.length;
    }
    const palette = quantize(all, 256);
    const gif = GIFEncoder();
    for (const [index, frame] of frames.entries()) {
        gif.writeFrame(applyPalette(frame.data, palette), frame.width, frame.height, {
            palette,
            delay: shown[index].delay,
        });
    }
    gif.finish();
    await writeFile(path.join(OUTPUT, name), gif.bytes());
    say(`images/${name} (${frames.length} frames)`);
}

/**
 * Puts two pictures one above the other, each with a label, and writes the result to ./images.
 *
 * @param {object} helper an empty page
 * @param {string} name file name, without folder
 * @param {{label: string, png: string}[]} parts the pictures, base64-encoded, from the top
 * @param {number} scale device pixels per CSS pixel of the pictures
 */
async function stacked(helper, name, parts, scale) {
    const png = await helper.evaluate(
        async (list, ratio) => {
            const LABEL = 28 * ratio;
            const images = await Promise.all(
                list.map(async ({ png: base64 }) => {
                    const image = new Image();
                    image.src = `data:image/png;base64,${base64}`;
                    await image.decode();
                    return image;
                }),
            );
            const width = Math.max(...images.map((image) => image.width));
            const height = images.reduce((sum, image) => sum + LABEL + image.height, 0);
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const context = canvas.getContext('2d');
            context.fillStyle = '#f3f3f3';
            context.fillRect(0, 0, width, height);
            context.fillStyle = '#1f1f1f';
            context.font = `600 ${15 * ratio}px "Segoe UI", Arial, sans-serif`;
            context.textBaseline = 'middle';
            let top = 0;
            for (const [index, image] of images.entries()) {
                context.fillText(list[index].label, 12 * ratio, top + LABEL / 2 + 2 * ratio);
                top += LABEL;
                context.drawImage(image, 0, top);
                top += image.height;
            }
            return canvas.toDataURL('image/png').split(',', 2)[1];
        },
        parts,
        scale,
    );
    await writeFile(path.join(OUTPUT, name), Buffer.from(png, 'base64'));
    say(`images/${name}`);
}

/**
 * Opens the demo page of the code editor and waits until the extension has set the editor up.
 *
 * @param {object} context browser, origin and problems
 * @param {Object.<string, string>} query what the page is told in its address
 * @param {number} scale device pixels per CSS pixel
 * @returns {Promise.<object>} the page
 */
async function editorPage(context, query, scale) {
    const page = await openPage(context.browser, context.origin, context.problems, scale);
    await page.goto(`${context.origin}/demo/editor.html?${new URLSearchParams(query)}`);
    await expect(
        page,
        'the colours of the extension in the editor',
        () =>
            Object.hasOwn(document.documentElement.dataset, 'sfmcUxToolsTheme') &&
            document.querySelector(
                '.CodeMirror .cm-sfmc-delimiter, .CodeMirror .cm-sfmc-ssjs-object',
            ),
    );
    return page;
}

/**
 * Where the mouse rests on a word of the editor: a few characters into it, in window coordinates.
 *
 * @param {object} page the page
 * @param {string} text text to find; its first occurrence
 * @returns {Promise.<{x: number, y: number}>} the middle of that character
 */
async function placeOf(page, text) {
    const place = await page.evaluate((wanted) => {
        const cm = globalThis.demoEditor;
        const index = cm.getValue().indexOf(wanted);
        if (index === -1) {
            return null;
        }
        const INTO = 4;
        const coords = cm.charCoords(cm.posFromIndex(index + INTO), 'window');
        return { x: (coords.left + coords.right) / 2, y: (coords.top + coords.bottom) / 2 };
    }, text);
    if (!place) {
        throw new Error(`the demo code has no "${text}"`);
    }
    return place;
}

/**
 * Puts the cursor of the editor at a place of its text.
 *
 * @param {object} page the page
 * @param {number} line line, counted from 0
 * @param {number} ch character of the line
 */
async function cursorAt(page, line, ch) {
    await page.evaluate(
        (atLine, atCh) => {
            globalThis.demoEditor.focus();
            globalThis.demoEditor.setCursor({ line: atLine, ch: atCh });
        },
        line,
        ch,
    );
}

/**
 * Collects the frames of an animation: pictures of one region of a page.
 *
 * @param {object} page the page
 * @param {object} clip the region, in CSS pixels
 * @returns {{frames: string[], frame: () => Promise.<void>}} the frames so far, as PNG files, base64-encoded, and what takes the next one
 */
function recorder(page, clip) {
    const frames = [];
    return {
        frames,
        frame: async () => {
            frames.push(await page.screenshot({ clip, encoding: 'base64' }));
        },
    };
}

/**
 * Colours and theme: the same code in the light and in the dark theme.
 *
 * @param {object} context browser, origin and problems
 */
async function colours(context) {
    for (const [theme, name] of [
        ['light', 'colours.png'],
        ['dark', 'theme-dark.png'],
    ]) {
        const page = await editorPage(context, { editorTheme: theme }, SHARP);
        await expect(
            page,
            `the ${theme} theme with colours for AMPscript and SSJS`,
            (wanted) =>
                document.documentElement.dataset.sfmcUxToolsTheme === wanted &&
                document.querySelector('.CodeMirror .cm-sfmc-function') &&
                document.querySelector('.CodeMirror .cm-sfmc-ssjs-object'),
            theme,
        );
        await picture(page, name, await regionOf(page, ['.CodeMirror']));
        await page.close();
    }
}

/**
 * Suggestions while typing, as an animation: a name is typed, the list narrows, one is picked.
 *
 * @param {object} context browser, origin, problems and the helper page
 */
async function completion(context) {
    const page = await editorPage(context, { sample: 'typing' }, PLAIN);
    await cursorAt(page, 2, 0);
    // room above for the parameter help that follows the pick
    const clip = await regionOf(page, ['.CodeMirror'], { above: 100, below: 150 });
    const { frames, frame } = recorder(page, clip);
    await frame();
    for (const character of 'SET @lastName = Look') {
        await page.keyboard.type(character);
        await pause(250);
        await frame();
    }
    await expect(
        page,
        'the list of suggestions',
        () => document.querySelectorAll('.CodeMirror-hints li').length > 1,
    );
    await frame();
    await frame();
    await page.keyboard.press('Enter');
    await expect(page, 'the picked suggestion', () =>
        globalThis.demoEditor.getLine(2).endsWith('Lookup('),
    );
    await pause(300);
    await frame();
    await animation(context.helper, 'completion.gif', frames);
    await page.close();
}

/**
 * Parameter help, as an animation: the box follows the input that is being typed.
 *
 * @param {object} context browser, origin, problems and the helper page
 */
async function signature(context) {
    const page = await editorPage(context, { sample: 'typing' }, PLAIN);
    await cursorAt(page, 2, 0);
    // the box follows the cursor to the right, past the end of the editor
    const clip = await regionOf(page, ['.CodeMirror'], { above: 110, below: 40, right: 100 });
    const { frames, frame } = recorder(page, clip);
    // typed without the keyboard, so that no list of suggestions comes in the way
    const typed = async (text) => {
        for (const character of text) {
            await page.evaluate(
                (added) => globalThis.demoEditor.replaceSelection(added),
                character,
            );
            await pause(200);
            await frame();
        }
    };
    await frame();
    await typed('SET @reminder = DateAdd(');
    await expect(
        page,
        'the parameter help',
        () => document.querySelector('.sfmc-signature strong')?.textContent,
    );
    // the call stays open, so that the last frame shows the box on the last input
    await typed('Now(), 3, "D"');
    await expect(page, 'the parameter help on the last input', () =>
        document.querySelector('.sfmc-signature strong')?.textContent.startsWith('unitToAdd'),
    );
    await pause(300);
    await frame();
    await animation(context.helper, 'signature.gif', frames);
    await page.close();
}

/**
 * Explanations, as an animation: the mouse comes to rest on a function and its box opens.
 *
 * @param {object} context browser, origin, problems and the helper page
 */
async function hover(context) {
    const page = await editorPage(context, { sample: 'typing', pointer: 'on' }, PLAIN);
    const target = await placeOf(page, 'AttributeValue');
    const clip = await regionOf(page, ['.CodeMirror'], { below: 270 });
    const { frames, frame } = recorder(page, clip);
    const start = { x: target.x + 260, y: target.y + 70 };
    const steps = 10;
    await page.mouse.move(start.x, start.y);
    await frame();
    for (let step = 1; step <= steps; step++) {
        await page.mouse.move(
            start.x + ((target.x - start.x) * step) / steps,
            start.y + ((target.y - start.y) * step) / steps,
        );
        await frame();
    }
    await expect(page, 'the explanation box', () =>
        document.querySelector('.sfmc-hover')?.textContent.includes('AttributeValue'),
    );
    await pause(300);
    await frame();
    await animation(context.helper, 'hover.gif', frames);
    await page.close();
}

/**
 * Underlined mistakes: the mouse rests on one, and the box says what is wrong.
 *
 * @param {object} context browser, origin and problems
 */
async function diagnostics(context) {
    const page = await editorPage(context, { sample: 'mistakes', pointer: 'on' }, SHARP);
    await expect(page, 'an underlined mistake', () =>
        document.querySelector('.CodeMirror .sfmc-diagnostic-error'),
    );
    const place = await placeOf(page, 'ProperCse');
    await page.mouse.move(place.x, place.y);
    await expect(page, 'the box that says what is wrong', () =>
        document.querySelector('.sfmc-hover .sfmc-problem')?.textContent.includes('ProperCse'),
    );
    await pause(300);
    await picture(page, 'diagnostics.png', await regionOf(page, ['.CodeMirror', '.sfmc-hover']));
    await page.close();
}

/**
 * One-click fixes: Ctrl+. on a mistake opens its fixes.
 *
 * @param {object} context browser, origin and problems
 */
async function quickFix(context) {
    const page = await editorPage(context, { sample: 'fix' }, SHARP);
    await expect(page, 'an underlined mistake', () =>
        document.querySelector('.CodeMirror .sfmc-diagnostic'),
    );
    await cursorAt(page, 1, 4);
    await page.keyboard.down('Control');
    await page.keyboard.press('Period');
    await page.keyboard.up('Control');
    await expect(page, 'the button of a fix', () =>
        document.querySelector('.sfmc-hover .sfmc-fix'),
    );
    await pause(300);
    await picture(page, 'quick-fix.png', await regionOf(page, ['.CodeMirror', '.sfmc-hover']));
    await page.close();
}

/**
 * Formatting: the same code before and after a click on the button.
 *
 * @param {object} context browser, origin, problems and the helper page
 */
async function format(context) {
    const page = await editorPage(context, { sample: 'format' }, SHARP);
    await expect(page, 'the format button', () => document.querySelector('.sfmc-format-button'));
    const before = await page.screenshot({
        clip: await regionOf(page, ['.CodeMirror']),
        encoding: 'base64',
    });
    const text = await page.evaluate(() => globalThis.demoEditor.getValue());
    await page.click('.sfmc-format-button');
    await expect(
        page,
        'the formatted code',
        (old) => globalThis.demoEditor.getValue() !== old,
        text,
    );
    // without the blinking cursor the button leaves behind
    await page.evaluate(() => document.activeElement?.blur());
    await pause(300);
    const after = await page.screenshot({
        clip: await regionOf(page, ['.CodeMirror']),
        encoding: 'base64',
    });
    await stacked(
        context.helper,
        'format.png',
        [
            { label: 'Before', png: before },
            { label: 'After a click on { }', png: after },
        ],
        SHARP,
    );
    await page.close();
}

const PANEL = 'dialog';
const FORM = `${PANEL} form`;

/**
 * Opens the demo page of the panel "Transactional Messages" on the list of a kind of message,
 * once all its details are read.
 *
 * @param {object} context browser, origin and problems
 * @param {string} kind sms or push
 * @returns {Promise.<object>} the page
 */
async function panelPage(context, kind) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(`${context.origin}/demo/panel.html`);
    await expect(page, 'the menu entry Transactional Messages', () =>
        document.querySelector('[data-sfmc-ux-tools-transactional] a'),
    );
    await page.click('[data-sfmc-ux-tools-transactional] a');
    if (kind !== 'sms') {
        await expect(page, 'the tabs of the panel', () =>
            document.querySelector('dialog [role="tab"]'),
        );
        await page.click(`${PANEL} [role="tab"][data-kind="${kind}"]`);
    }
    await expect(page, `the list of ${kind} messages with all their details`, () => {
        const rows = [...document.querySelectorAll('dialog tbody tr')];
        return (
            rows.length > 0 &&
            rows.every((row) => [...row.cells].every((cell) => cell.textContent.trim()))
        );
    });
    return page;
}

/**
 * Clicks a button of the panel by its text.
 *
 * @param {object} page the page
 * @param {string} text what the button says
 */
async function press(page, text) {
    const found = await page.evaluate((wanted) => {
        const button = [...document.querySelectorAll('dialog button')].find(
            (item) => item.textContent.trim() === wanted,
        );
        button?.click();
        return Boolean(button);
    }, text);
    if (!found) {
        throw new Error(`not on screen: the button "${text}"`);
    }
}

/**
 * Opens the list below a field of a form and waits for its entries.
 *
 * @param {object} page the page
 * @param {string} name name of the field
 * @returns {Promise.<string>} the selector of the field with its list
 */
async function openList(page, name) {
    const field = `${FORM} [name="${name}"]`;
    // the field and the list that opens below it in the middle of the panel
    await page.$eval(field, (element) =>
        element.closest('.sfmc-ux-tools-transactional-field').scrollIntoView({ block: 'center' }),
    );
    // the field of that name is out of sight; the one on show in its place takes the click
    await page.click(`.sfmc-ux-tools-transactional-field:has([name="${name}"]) [role="combobox"]`);
    await expect(
        page,
        `the list below the field ${name}`,
        (selector) =>
            document
                .querySelector(selector)
                ?.closest('.sfmc-ux-tools-transactional-field')
                ?.querySelector('[role="listbox"]')?.children.length > 0,
        field,
    );
    await pause(200);
    return `.sfmc-ux-tools-transactional-field:has([name="${name}"])`;
}

/**
 * The list of SMS messages, with the counts per status.
 *
 * @param {object} context browser, origin and problems
 */
async function panelList(context) {
    const page = await panelPage(context, 'sms');
    await expect(page, 'the counts per status', () =>
        [...document.querySelectorAll('dialog select option')].some((option) =>
            option.textContent.startsWith('All ('),
        ),
    );
    await picture(page, 'panel-list.png', await regionOf(page, [PANEL], { margin: 0 }));
    await page.close();
}

/**
 * The form of an SMS: the code editor with the list for personalization, and the link boxes
 * that the account has switched off.
 *
 * @param {object} context browser, origin and problems
 */
async function smsForm(context) {
    const page = await panelPage(context, 'sms');
    await page.click(`${PANEL} tbody tr`);
    await expect(page, 'the details of a message', () => document.querySelector('dialog dl'));
    await press(page, 'Edit');
    await expect(page, 'the code editor of the message', () =>
        document.querySelector('dialog form .CodeMirror .cm-sfmc-personalization'),
    );
    // the line of the field, the editor below it and the helpers below that
    const message = [
        '.sfmc-ux-tools-transactional-field:has([name="sms_content.message"])',
        `${FORM} .sfmc-ux-tools-transactional-code`,
        `${FORM} .sfmc-ux-tools-transactional-tools`,
    ];
    await page.$eval(message[0], (element) => element.scrollIntoView({ block: 'center' }));
    await page.click(`${FORM} .sfmc-ux-tools-transactional-person`);
    // the list that opened, marked for the picture
    await expect(page, 'the list for personalization', () => {
        const list = [...document.querySelectorAll('dialog form [role="listbox"]')].find(
            (item) => item.checkVisibility() && item.textContent.includes('FirstName'),
        );
        list?.setAttribute('data-capture', 'personalization');
        return list;
    });
    await pause(200);
    await picture(
        page,
        'sms-editor.png',
        await regionOf(page, [...message, '[data-capture="personalization"]'], {
            margin: LIST_MARGIN,
            within: PANEL,
        }),
    );
    await page.keyboard.press('Escape');
    const links = `.sfmc-ux-tools-transactional-field:has([name="sms_options.urlShortenerOptions.isLinkShorteningEnabled"])`;
    const note = `${FORM} .sfmc-ux-tools-transactional-account-note`;
    await expect(
        page,
        'the link boxes that cannot be ticked',
        (selector) =>
            document.querySelector(
                'dialog form [name="sms_options.urlShortenerOptions.isLinkShorteningEnabled"]',
            )?.disabled && document.querySelector(selector),
        note,
    );
    await page.$eval(links, (element) => element.scrollIntoView({ block: 'center' }));
    await pause(200);
    await picture(
        page,
        'sms-links.png',
        await regionOf(page, [links, note], { margin: LIST_MARGIN, within: PANEL }),
    );
    await page.close();
}

/**
 * The form of a push message: the list of apps with one that cannot push, and the list of
 * contents with their folders.
 *
 * @param {object} context browser, origin and problems
 */
async function pushForm(context) {
    const page = await panelPage(context, 'push');
    await page.click(`${PANEL} .sfmc-ux-tools-transactional-new`);
    await expect(page, 'the form of a new push message', () =>
        document.querySelector('dialog form [name="push_applicationId"]'),
    );
    const app = await openList(page, 'push_applicationId');
    await expect(page, 'an app without push credentials', () =>
        document.querySelector('dialog form')?.textContent.includes('no push credentials set up'),
    );
    await picture(
        page,
        'push-app.png',
        await regionOf(page, [app, `${app} [role="listbox"]`], {
            margin: LIST_MARGIN,
            within: PANEL,
        }),
    );
    await page.keyboard.press('Escape');
    const content = await openList(page, 'push_content.customerKey');
    await expect(page, 'the folders of the contents', () =>
        document.querySelector('dialog form')?.textContent.includes('Demo Push Messages'),
    );
    await picture(
        page,
        'push-content.png',
        await regionOf(page, [content, `${content} [role="listbox"]`], {
            margin: LIST_MARGIN,
            within: PANEL,
        }),
    );
    await page.close();
}

/**
 * The details of a push message: its app and content by name, what the content says, and its
 * custom keys.
 *
 * @param {object} context browser, origin and problems
 */
async function pushDetails(context) {
    const page = await panelPage(context, 'push');
    await page.click(`${PANEL} tbody tr`);
    await expect(page, 'the details with the texts of the content and the custom keys', () => {
        const text = document.querySelector('dialog dl')?.textContent ?? '';
        return text.includes('Welcome to Demo App') && text.includes('promo_code');
    });
    await pause(200);
    await picture(page, 'push-details.png', await regionOf(page, [PANEL], { margin: 0 }));
    await page.close();
}

/**
 * The Email tab: the transactional emails, read only, with the note that sends to Journey
 * Builder.
 *
 * @param {object} context browser, origin and problems
 */
async function emailList(context) {
    const page = await panelPage(context, 'email');
    await expect(page, 'the note that the tab is read only', () =>
        document.querySelector('dialog')?.textContent.includes('Journey Builder'),
    );
    await pause(200);
    await picture(page, 'email-list.png', await regionOf(page, [PANEL], { margin: 0 }));
    await page.close();
}

/**
 * The details of a transactional email: its content by name and the links to it, to the data
 * extension it sends to and to the folder of its list.
 *
 * @param {object} context browser, origin and problems
 */
async function emailDetails(context) {
    const page = await panelPage(context, 'email');
    await page.click(`${PANEL} tbody tr`);
    await expect(page, 'the details with their three links', () => {
        const text = document.querySelector('dialog dl')?.textContent ?? '';
        return (
            text.includes('Order Receipt') &&
            text.includes('Open in Content Builder') &&
            text.includes('Open in Contact Builder') &&
            text.includes('Open its folder in Email Studio')
        );
    });
    await pause(200);
    await picture(page, 'email-details.png', await regionOf(page, [PANEL], { margin: 0 }));
    await page.close();
}

// the button "Copy link" in the head of a panel (deep-link-shell.js), and the link it copies to
// the push messages of the panel "Transactional Messages" in the demo's business unit
const COPY_LINK = '.sfmc-ux-tools-deep-link-copy';
const PUSH_LINK = 'ux-tools-panel=100000001.transactional-messages.push';

/**
 * The button "Copy link" of the panel "Transactional Messages", after a click on it, under the
 * address of Marketing Cloud's own page. The link it copied opens the panel again, on its tab.
 *
 * @param {object} context browser, origin and problems
 */
async function copyLink(context) {
    // the button writes the link to the clipboard; the check reads it back
    await context.browser
        .defaultBrowserContext()
        .overridePermissions(MC_ORIGIN, ['clipboard-read', 'clipboard-sanitized-write']);
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(`${MC_ORIGIN}/cloud/`);
    await expect(page, 'the menu entry Transactional Messages', () =>
        document.querySelector('[data-sfmc-ux-tools-transactional] a'),
    );
    await page.click('[data-sfmc-ux-tools-transactional] a');
    await expect(page, 'the tabs of the panel', () =>
        document.querySelector('dialog [role="tab"]'),
    );
    await page.click(`${PANEL} [role="tab"][data-kind="push"]`);
    await expect(
        page,
        'the link to the push messages in the address',
        (wanted) => {
            const rows = [...document.querySelectorAll('dialog tbody tr')];
            return (
                location.search.includes(wanted) &&
                rows.length > 0 &&
                rows.every((row) => [...row.cells].every((cell) => cell.textContent.trim()))
            );
        },
        PUSH_LINK,
    );
    await page.click(COPY_LINK);
    await expect(
        page,
        'the button saying the link was copied',
        (selector) => document.querySelector(selector)?.textContent === 'Link copied',
        COPY_LINK,
    );
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    if (copied !== `${MC_ORIGIN}/cloud/?${PUSH_LINK}`) {
        throw new Error(`not copied: the link to the push messages, but ${copied}`);
    }
    await pause(200);
    // as picture() does, but without the change of the viewport for the picture, which takes the
    // mouse off the button and so turns it back to "Copy link"
    await page.screenshot({
        path: path.join(OUTPUT, 'copy-link.png'),
        clip: await regionOf(page, [`${PANEL} > header`, `${PANEL} [role="tablist"]`]),
        captureBeyondViewport: false,
    });
    say('images/copy-link.png');
    await expect(
        page,
        'the button still saying the link was copied',
        (selector) => document.querySelector(selector)?.textContent === 'Link copied',
        COPY_LINK,
    );
    await page.close();
    // the link opens the panel by itself, on the same tab, and closing it takes it out again
    const opened = await openPage(context.browser, context.origin, context.problems, SHARP);
    await opened.goto(copied);
    await expect(opened, 'the panel opened by the link, on its push messages', () =>
        document
            .querySelector('dialog[open] [role="tab"][data-kind="push"]')
            ?.matches('[aria-selected="true"]'),
    );
    await opened.click(`${PANEL} > header button[title="Close"]`);
    await expect(
        opened,
        'the address without the panel once it is closed',
        () => !location.search.includes('ux-tools-panel'),
    );
    await opened.close();
}

/**
 * Opens the demo page of an open data extension in Email Studio, once the extension's box is on it.
 *
 * @param {object} context browser, origin and problems
 * @param {string} kind synced for a synchronized data extension, retention for one with a retention policy
 * @param {string} added selector of what the extension adds
 * @returns {Promise.<object>} the page
 */
async function dataExtensionPage(context, kind, added) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(`${context.origin}/${EMAIL_STUDIO}?kind=${kind}`);
    await expect(
        page,
        `the box of the extension on a ${kind} data extension`,
        (selector) => document.querySelector(selector),
        added,
    );
    await pause(200);
    return page;
}

/**
 * Email Studio: the Data Retention box below Used for Sending, with Edit.
 *
 * @param {object} context browser, origin and problems
 */
async function dataRetention(context) {
    const section = '.sfmc-ux-tools-de-info-section';
    const page = await dataExtensionPage(context, 'retention', section);
    await expect(page, 'the retention period and the button Edit', () => {
        const text = document.querySelector('.sfmc-ux-tools-de-info-section')?.textContent ?? '';
        return text.includes('6 months') && text.includes('Edit');
    });
    await picture(page, 'data-retention.png', await regionOf(page, ['.op-view']));
    await page.close();
}

/**
 * Email Studio: the box on a data extension synchronized from Salesforce.
 *
 * @param {object} context browser, origin and problems
 */
async function syncedDataExtension(context) {
    const page = await dataExtensionPage(context, 'synced', '.sfmc-ux-tools-de-info-box');
    await expect(
        page,
        'no retention box on a synchronized data extension',
        () => !document.querySelector('.sfmc-ux-tools-de-info-section'),
    );
    await picture(page, 'synced-data-extension.png', await regionOf(page, ['.op-view']));
    await page.close();
}

/**
 * The options page, as the popup of the extension shows it.
 *
 * @param {object} context browser, origin and problems
 */
async function options(context) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.setViewport({ width: 800, height: VIEWPORT.height, deviceScaleFactor: SHARP });
    await page.evaluateOnNewDocument(
        await readFile(path.join(root, 'demo', 'chrome-stub.js'), 'utf8'),
    );
    await page.goto(`${context.origin}/dist/extension/options.html`);
    await expect(page, 'the options with their defaults ticked', () =>
        document.querySelector('input[name="editorTheme"]:checked'),
    );
    await picture(page, 'options.png', await regionOf(page, ['main', 'footer']));
    await page.close();
}

/**
 * Moves the mouse in steps from one place to another, with a frame after each step.
 *
 * @param {object} page the page
 * @param {{x: number, y: number}} from where the mouse starts
 * @param {{x: number, y: number}} to where it stops
 * @param {() => Promise.<void>} frame what takes a frame
 */
async function glide(page, from, to, frame) {
    const steps = 10;
    await page.mouse.move(from.x, from.y);
    await frame();
    for (let step = 1; step <= steps; step++) {
        await page.mouse.move(
            from.x + ((to.x - from.x) * step) / steps,
            from.y + ((to.y - from.y) * step) / steps,
        );
        await frame();
    }
}

/**
 * The middle of an element, in window coordinates.
 *
 * @param {object} page the page
 * @param {string} selector the element
 * @returns {Promise.<{x: number, y: number}>} its middle
 */
async function middleOf(page, selector) {
    return page.$eval(selector, (element) => {
        const { left, top, width, height } = element.getBoundingClientRect();
        return { x: left + width / 2, y: top + height / 2 };
    });
}

/**
 * Readable keys, as an animation: a name with spaces, accents and other characters is typed into
 * the dialog of a new script activity, and the key follows it.
 *
 * @param {object} context browser, origin, problems and the helper page
 */
async function readableKeys(context) {
    const name = 'Nightly import: Café & Bäckerei #2';
    const key = 'Nightly_import_Cafe_Backerei_2';
    const page = await openPage(context.browser, context.origin, context.problems, PLAIN);
    await page.goto(`${context.origin}/demo/script-activity.html`);
    const { frames, frame } = recorder(page, await regionOf(page, ['.demo-dialog']));
    await page.focus('#scriptName');
    await frame();
    for (const character of name) {
        await page.keyboard.type(character);
        await pause(100);
        await frame();
    }
    await expect(
        page,
        'the key made from the name',
        (wanted) => document.querySelector('#scriptExternalKey').value === wanted,
        key,
    );
    await frame();
    await animation(context.helper, 'readable-keys.gif', frames);
    await page.close();
}

// where Journey Builder draws a journey that was never saved
const NEW_JOURNEY = '#00000000-0000-0000-0000-000000000000/';
const JOURNEY_HEADER = ['.demo-journey-header', '.slds-page-header__detail-row'];

/**
 * Journey Builder: the key field among the details of a new journey, filled from its name.
 *
 * @param {object} context browser, origin and problems
 */
async function journeyKey(context) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    const name = 'Spring Sale – Café Newsletter';
    await page.goto(
        `${context.origin}/demo/journey.html?${new URLSearchParams({ name })}${NEW_JOURNEY}`,
    );
    await expect(
        page,
        'the key field among the opened details of the journey',
        () =>
            document.querySelector('.slds-page-header__detail-row.detail-visible') &&
            document.querySelector('.sfmc-ux-tools-journey-key input')?.value ===
                'Spring_Sale_Cafe_Newsletter',
    );
    await picture(page, 'journey-key.png', await regionOf(page, JOURNEY_HEADER, { margin: 0 }));
    await page.close();
}

/**
 * Journey Builder: Save is held back while the journey has the name Journey Builder made up.
 *
 * @param {object} context browser, origin and problems
 */
async function journeyName(context) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(`${context.origin}/demo/journey.html${NEW_JOURNEY}`);
    await expect(page, 'the journey with its made-up name', () =>
        document
            .querySelector('.name-editor .readonly-text')
            ?.textContent.startsWith('New Journey'),
    );
    await page.click('.control-save');
    await expect(page, 'the name field with the message of the extension', () =>
        document
            .querySelector('.name-editor input.editable-text')
            ?.validationMessage.startsWith('SFMC UX Tools'),
    );
    await pause(300);
    await picture(
        page,
        'journey-name.png',
        // the message opens over the details
        await regionOf(page, JOURNEY_HEADER, { margin: 0, below: 8 }),
    );
    await page.close();
}

// the button and the window "Failed sends" of Journey Builder
const FAILED_SENDS_BUTTON = '.sfmc-ux-tools-failed-sends-button';
const FAILED_SENDS = '.sfmc-ux-tools-failed-sends-panel';

/**
 * Journey Builder: the button "Failed sends" next to Health on a running journey version, and
 * the window it opens with the failed emails of the last 30 days, their reasons and the filters.
 *
 * @param {object} context browser, origin and problems
 */
async function journeyFailedSends(context) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(
        `${JOURNEY_BUILDER}/demo/journey-failed-sends.html#7d3a1c52-0b4e-4f6a-9c21-5e8f0a6b2d41/2`,
    );
    await expect(
        page,
        'the button Failed sends right after Health',
        (button) =>
            document.querySelector(button)?.previousElementSibling?.textContent === 'Health',
        FAILED_SENDS_BUTTON,
    );
    await page.click(FAILED_SENDS_BUTTON);
    await expect(
        page,
        'the 11 failed sends of 2 email activities, all read, with their reasons',
        (panel) => {
            const open = document.querySelector(`${panel}[open]`);
            const rows = open?.querySelectorAll(':scope tbody tr') ?? [];
            return (
                rows.length === 11 &&
                open.querySelector('.sfmc-ux-tools-failed-sends-note').textContent ===
                    '11 of 11 failed email sends read. Last 30 days.' &&
                open.querySelectorAll('select')[1].options.length === 3 &&
                [...rows].some((row) => row.textContent.includes('suppression list'))
            );
        },
        FAILED_SENDS,
    );
    await pause(200);
    await picture(
        page,
        'journey-failed-sends.png',
        await regionOf(page, [FAILED_SENDS_BUTTON, FAILED_SENDS]),
    );
    await page.close();
}

/**
 * Installed packages, as an animation: Select all ticks every scope, also those further down.
 *
 * @param {object} context browser, origin, problems and the helper page
 */
async function scopes(context) {
    const page = await openPage(context.browser, context.origin, context.problems, PLAIN);
    await page.goto(`${context.origin}/demo/packages.html?pointer=on`);
    const button = '[data-sfmc-ux-tools-scope-toggle]';
    await expect(
        page,
        'the button Select all',
        (selector) => document.querySelector(selector)?.textContent === 'Select all',
        button,
    );
    const { frames, frame } = recorder(page, await regionOf(page, ['.demo-dialog']));
    const target = await middleOf(page, button);
    await glide(page, { x: target.x - 260, y: target.y + 200 }, target, frame);
    await page.mouse.click(target.x, target.y);
    await expect(
        page,
        'every scope ticked and the button Deselect all',
        (selector) =>
            document.querySelector(selector).textContent === 'Deselect all' &&
            [...document.querySelectorAll('#scopes input')].every((box) => box.checked),
        button,
    );
    await frame();
    await frame();
    await frame();
    // down the list, to the scopes that were out of view
    const steps = 12;
    for (let step = 1; step <= steps; step++) {
        await page.$eval(
            '.demo-scopes-body',
            (body, part) => {
                body.scrollTop = (body.scrollHeight - body.clientHeight) * part;
            },
            step / steps,
        );
        await frame();
    }
    await animation(context.helper, 'scopes.gif', frames);
    await page.close();
}

/**
 * SQL query activity: Marketing Cloud's check underlines an unknown field while you type, the box
 * says what is wrong where the mouse rests, and the status next to { } counts the errors.
 *
 * @param {object} context browser, origin and problems
 */
async function sqlCheck(context) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(`${context.origin}/demo/sql-query.html?pointer=on#ActivityModal/300/new`);
    await expect(
        page,
        'the underlined field and the status "1 error" in place of "Validate Syntax"',
        () =>
            document.querySelector('.ace_editor .sfmc-diagnostic-error') &&
            document.querySelector('.sfmc-check-status-error')?.textContent === '1 error' &&
            document.querySelector('.sfmc-format-beside') &&
            getComputedStyle(document.querySelector('#queryValidateBtn')).display === 'none',
    );
    const place = await page.evaluate((wanted) => {
        const editor = globalThis.demoEditor;
        const lines = editor.getSession().getDocument().getAllLines();
        const row = lines.findIndex((line) => line.includes(wanted));
        const INTO = 4;
        const { pageX, pageY } = editor.renderer.textToScreenCoordinates(
            row,
            lines[row].indexOf(wanted) + INTO,
        );
        return { x: pageX + 3, y: pageY + editor.renderer.lineHeight / 2 };
    }, 'FavouriteColour');
    await page.mouse.move(place.x, place.y);
    await expect(page, 'the box that says what is wrong', () =>
        document.querySelector('.sfmc-hover')?.textContent.includes('FavouriteColour'),
    );
    await pause(300);
    await picture(
        page,
        'sql-check.png',
        await regionOf(page, [
            '.demo-query-dialog .demo-dialog-header',
            '#queryEditor',
            '.sfmc-hover',
        ]),
    );
    await page.close();
}

/**
 * Contact Builder: the search of the Records tab of a data extension, with its menu open on every
 * field, the primary key on top, the hint in the search box, and the Reload button right after
 * Clear Record.
 *
 * @param {object} context browser, origin and problems
 */
async function recordSearch(context) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(`${context.origin}/demo/record-search.html`);
    await expect(
        page,
        'the hint in the search box and the icon of the extension',
        () =>
            document.querySelector('input[data-testid="records-search-input"]')?.placeholder ===
                'Starts with… (% = any text)' &&
            document.querySelector('.repeater-search + .sfmc-ux-tools-record-search-icon'),
    );
    await expect(
        page,
        'the Reload button right after Clear Record',
        () =>
            document.querySelector('.clear-record + .sfmc-ux-tools-reload svg') &&
            document.querySelector('#row-count')?.textContent === '5',
    );
    await page.click('.de-search-dropdown .dropdown-toggle');
    await expect(
        page,
        'the open menu with the primary key on top and every other field below a line',
        () => {
            const menu = document.querySelector('.de-search-dropdown .open > .dropdown-menu');
            const entries = [...(menu?.querySelectorAll(':scope > li') ?? [])];
            return (
                entries.map((entry) => entry.dataset.value).join(',') ===
                    'SubscriberKey,City,EmailAddress,FirstName,Points,SignupDate' &&
                entries[0].classList.contains('sfmc-ux-tools-record-search-key') &&
                entries[1].classList.contains('sfmc-ux-tools-record-search-first')
            );
        },
    );
    await pause(200);
    await picture(
        page,
        'record-search.png',
        await regionOf(page, [
            '.demo-records-header',
            '.repeater-records',
            '.de-search-dropdown .dropdown-menu',
        ]),
    );
    await page.close();
}

/**
 * Mobile Studio: the dialog for the messages ticked in MobileConnect's list, which names those
 * that will be deleted and, with the reason, those that will not.
 *
 * @param {object} context browser, origin and problems
 */
async function mobileDelete(context) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(`${context.origin}/demo/mobile-delete.html`);
    const row = 'input[data-sfmc-ux-tools-mobile-delete="row"]';
    const ticked = ['101', '102', '103', '104', '105'];
    await expect(
        page,
        'a checkbox in front of each message of the list',
        (selector) => document.querySelectorAll(selector).length === 6,
        row,
    );
    for (const id of ticked) {
        await page.click(`${row}[value="${id}"]`);
    }
    const button = '[data-sfmc-ux-tools-mobile-delete="selected"]';
    await expect(
        page,
        'the button Delete selected (5)',
        (selector) => document.querySelector(selector)?.textContent === 'Delete selected (5)',
        button,
    );
    await page.click(button);
    await expect(page, 'the dialog with the messages that will and will not be deleted', () => {
        const dialog = document.querySelector('dialog.sfmc-ux-tools-mobile-delete-dialog[open]');
        const headings = [...(dialog?.querySelectorAll('h3') ?? [])].map(
            (heading) => heading.textContent,
        );
        return (
            headings.includes('Will be deleted (3)') &&
            headings.includes('Will not be deleted (2)') &&
            [...dialog.querySelectorAll('button')].some(
                (item) => item.textContent === 'Delete 3 messages',
            )
        );
    });
    await pause(200);
    await picture(
        page,
        'mobile-delete.png',
        await regionOf(page, ['.demo-mobile-repeater', 'dialog[open]']),
    );
    await page.close();
}

/**
 * Links to a Content Builder asset: the dialog about a link of another business unit, over the
 * greyed-out Marketing Cloud page.
 *
 * @param {object} context browser, origin and problems
 */
async function linkDialog(context) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(`${context.origin}/demo/link-dialog.html`);
    await expect(
        page,
        'the dialog about the link to another business unit',
        () =>
            document.querySelector('dialog.sfmc-ux-tools-deep-link-dialog')?.open &&
            document
                .querySelector('dialog.sfmc-ux-tools-deep-link-dialog p')
                ?.textContent.includes('Demo Brand EU (100000002)'),
    );
    await pause(300);
    await picture(
        page,
        'link-dialog.png',
        // some of the greyed-out page around the dialog
        await regionOf(page, ['dialog.sfmc-ux-tools-deep-link-dialog'], { margin: 48 }),
    );
    await page.close();
}

/**
 * Content Builder: a script for the browser in an email, underlined in red because Marketing Cloud
 * removes it when it saves, with the box that says so.
 *
 * @param {object} context browser, origin and problems
 */
async function lostScript(context) {
    const page = await editorPage(context, { sample: 'lost', pointer: 'on' }, SHARP);
    await expect(page, 'the red underline on the <script> tag of the email', () =>
        [...document.querySelectorAll('.CodeMirror .sfmc-diagnostic-error')].some((mark) =>
            mark.textContent.includes('script'),
        ),
    );
    const place = await placeOf(page, '<script>');
    await page.mouse.move(place.x, place.y);
    await expect(page, 'the box that says the script is removed on save', () =>
        document
            .querySelector('.sfmc-hover .sfmc-problem')
            ?.textContent.includes('removes this <script> when you save'),
    );
    await pause(300);
    await picture(page, 'lost-script.png', await regionOf(page, ['.CodeMirror', '.sfmc-hover']));
    await page.close();
}

/**
 * Content Builder: a tag typed into the text editor of a free form block, underlined in yellow,
 * and the note above the editor.
 *
 * @param {object} context browser, origin and problems
 */
async function richText(context) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(`${context.origin}/demo/rich-text.html`);
    await expect(page, 'the note above the text editor', () =>
        document
            .querySelector('.sfmc-rich-text-notice')
            ?.textContent.includes('saved as plain text'),
    );
    await expect(
        page,
        'the underline on the typed tag',
        () =>
            document
                .querySelector('#editor iframe')
                .contentWindow.CSS.highlights.get('sfmc-typed-tag')?.size > 0,
    );
    await pause(300);
    await picture(
        page,
        'rich-text.png',
        await regionOf(page, ['.block-tabs', '.sfmc-rich-text-notice', '#editor']),
    );
    await page.close();
}

/**
 * Marketing Cloud Next: Handlebars in the HTML component of the content editor. A helper in the
 * wrong case and a block closed with the wrong name are underlined, and the mouse rests on the
 * closing tag, whose box says what is wrong.
 *
 * @param {object} context browser, origin and problems
 */
async function nextHandlebars(context) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(`${NEXT_ORIGIN}/demo/next-editor.html?pointer=on`);
    await expect(
        page,
        'the underlines on the helper in the wrong case and the wrong closing tag',
        () => document.querySelectorAll('.CodeMirror .sfmc-diagnostic').length >= 2,
    );
    const place = await placeOf(page, '{{/each}}');
    await page.mouse.move(place.x, place.y);
    await expect(page, 'the box that says the block is closed with the wrong name', () =>
        document.querySelector('.sfmc-hover .sfmc-problem')?.textContent.includes('each'),
    );
    await pause(300);
    await picture(
        page,
        'next-handlebars.png',
        await regionOf(page, ['.next-component-header', '.CodeMirror', '.sfmc-hover']),
    );
    await page.close();
}

/**
 * Opens the demo page of the panel "Audit Trail" on one of its tabs, once its events are read.
 *
 * @param {object} context browser, origin and problems
 * @param {string} tab text of the tab: Changes or Sign-ins
 * @returns {Promise.<object>} the page
 */
async function auditPage(context, tab) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    // the times in the table follow the browser's time zone; the pictures show UTC
    await page.emulateTimezone('UTC');
    await page.goto(`${context.origin}/demo/audit-trail.html`);
    await expect(page, 'the menu entry Audit Trail', () =>
        document.querySelector('[data-sfmc-ux-tools-audit] a'),
    );
    await page.click('[data-sfmc-ux-tools-audit] a');
    await press(page, tab);
    await expect(
        page,
        `the events of the tab ${tab}`,
        (wanted) =>
            document
                .querySelector('dialog [aria-selected="true"]')
                ?.textContent.trim()
                .startsWith(wanted) && document.querySelectorAll('dialog tbody tr').length > 0,
        tab,
    );
    await pause(200);
    return page;
}

/**
 * The Audit Trail: the changes made in the account.
 *
 * @param {object} context browser, origin and problems
 */
async function auditChanges(context) {
    const page = await auditPage(context, 'Changes');
    await picture(page, 'audit-changes.png', await regionOf(page, [PANEL], { margin: 0 }));
    await page.close();
}

/**
 * The Audit Trail: sign-ins and sign-outs.
 *
 * @param {object} context browser, origin and problems
 */
async function auditSignIns(context) {
    const page = await auditPage(context, 'Sign-ins');
    await picture(page, 'audit-sign-ins.png', await regionOf(page, [PANEL], { margin: 0 }));
    await page.close();
}

/**
 * The Business Rules: the switches and limits of the business unit, from the user menu.
 *
 * @param {object} context browser, origin and problems
 */
async function businessRules(context) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    // the dates in the table follow the browser's time zone; the pictures show UTC
    await page.emulateTimezone('UTC');
    await page.goto(`${context.origin}/demo/business-rules.html`);
    await expect(page, 'the menu entry Business Rules & Settings', () =>
        document.querySelector('[data-sfmc-ux-tools-rules] a'),
    );
    await page.click('[data-sfmc-ux-tools-rules] a');
    await expect(
        page,
        'the rules, a changed one and one not decoded',
        () =>
            document.querySelectorAll('dialog tbody tr').length === 5 &&
            document.querySelector('dialog')?.textContent.includes('BUSINESS_UNIT_LIMIT') &&
            document.querySelector('dialog')?.textContent.includes('Demo Business Unit'),
    );
    await pause(200);
    await picture(page, 'business-rules.png', await regionOf(page, [PANEL], { margin: 0 }));
    await page.close();
}

/**
 * One comparison of all business units in the panel "Business Rules & Settings", kept in the
 * tab from a made-up run.
 *
 * @param {object} context browser, origin and problems
 * @param {string} view the panel's tab: 'all' for the business rules, 'security' for the
 * Security Settings
 * @param {string} file the picture
 * @param {string} shows what the picture must show, in the words of the check
 * @param {function(): boolean} isShown whether the comparison is drawn
 */
async function compared(context, view, file, shows, isShown) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.emulateTimezone('UTC');
    await page.goto(`${MC_ORIGIN}/demo/business-rules.html?compared`);
    await expect(page, 'the menu entry Business Rules & Settings', () =>
        document.querySelector('[data-sfmc-ux-tools-rules] a'),
    );
    await page.click('[data-sfmc-ux-tools-rules] a');
    await expect(page, 'the tabs of the comparisons', () =>
        document.querySelector('dialog [role="tab"][data-view="security"]:not([hidden])'),
    );
    await page.click(`dialog [role="tab"][data-view="${view}"]`);
    await expect(page, shows, isShown);
    // the icon comes through the made-up address, which is answered a little later
    await expect(page, 'the icon of the panel', () =>
        [...document.querySelectorAll('dialog img')].every((image) => image.naturalWidth > 0),
    );
    await pause(200);
    await picture(page, file, await regionOf(page, [PANEL], { margin: 0 }));
    await page.close();
}

/**
 * The business rules of all business units side by side.
 *
 * @param {object} context browser, origin and problems
 */
async function businessRulesAll(context) {
    await compared(
        context,
        'all',
        'business-rules-all.png',
        'the rules that differ, one column per business unit',
        () =>
            document.querySelectorAll('dialog thead th').length > 4 &&
            document.querySelector('dialog')?.textContent.includes('WrapHttpGetUrls'),
    );
}

/**
 * The Security Settings of all business units side by side, with the Login IP Allowlist.
 *
 * @param {object} context browser, origin and problems
 */
async function securitySettingsAll(context) {
    await compared(
        context,
        'security',
        'security-settings-all.png',
        'the settings that differ and the allowlist entries',
        () =>
            document.querySelector('dialog')?.textContent.includes('Session Timeout') &&
            document.querySelector('dialog')?.textContent.includes('192.0.2.0'),
    );
}

/**
 * Setup > Installed Packages: Last Auth Call and Client Secret Expires in coloured bubbles, an
 * expired secret with its alert sign, and the time written for a web app instead of N/A.
 *
 * @param {object} context browser, origin and problems
 */
async function installedPackages(context) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(`${context.origin}/demo/installed-packages.html`);
    await expect(page, 'the bubbles of every colour, the expired secret and a written time', () => {
        const count = (level) =>
            document.querySelectorAll(`table .sfmc-ux-tools-health--${level}`).length;
        const written = document.querySelector('table [data-sfmc-ux-tools-wrote]');
        return (
            count('good') > 0 &&
            count('warn') > 0 &&
            count('bad') > 0 &&
            count('expired') === 1 &&
            count('none') > 0 &&
            written?.textContent.trim() === '2 months ago'
        );
    });
    await pause(200);
    await picture(page, 'installed-packages.png', await regionOf(page, ['.demo-setup']));
    await page.close();
}

/**
 * Setup > Users: Last Login in coloured bubbles, MFA "Not Enrolled" with its alert sign, and a
 * disabled user greyed out.
 *
 * @param {object} context browser, origin and problems
 */
async function users(context) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(`${context.origin}/demo/users.html`);
    await expect(page, 'the last logins, the missing MFA and the disabled user', () => {
        const count = (level) =>
            document.querySelectorAll(`#grid1 .sfmc-ux-tools-health--${level}`).length;
        return (
            count('good') > 0 &&
            count('warn') > 0 &&
            count('bad') > 0 &&
            count('expired') > 0 &&
            document.querySelectorAll('#grid1 tr.sfmc-ux-tools-user--disabled').length === 1
        );
    });
    await pause(200);
    await picture(page, 'users.png', await regionOf(page, ['.demo-setup']));
    await page.close();
}

// what the extension adds to the pages of a role and of a business unit
const MANAGE_USERS = '.sfmc-ux-tools-manage-users';
const MANAGE_USERS_DIALOG = `${MANAGE_USERS}-dialog`;

/**
 * Opens the demo Marketing Cloud page with Setup in its frame, at a list, and goes on with a click
 * on its renamed button to the page of the selected role or business unit, once every entry
 * there shows who it is. The frame fills the page, so that its places are those of the page.
 *
 * @param {object} context browser, origin and problems
 * @param {string} list roles or units
 * @param {string} renamed the new name of the button
 * @param {number} people how many entries there name users
 * @returns {Promise.<{page: object, frame: object}>} the page and Setup's frame
 */
async function manageUsersPage(context, list, renamed, people) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(`${MC_ORIGIN}/demo/manage-users.html?page=${list}`);
    const frame = await page.waitForFrame((one) => one.url().startsWith(MEMBERS_ORIGIN));
    await expect(
        frame,
        `the button ${renamed}`,
        (text) => document.querySelector('.ToolbarItem button')?.textContent === text,
        renamed,
    );
    await Promise.all([frame.waitForNavigation(), frame.click('.ToolbarItem button')]);
    await expect(
        frame,
        'the username behind every user, the disabled user grey and the installed package marked',
        (count, prefix) =>
            document.querySelectorAll(`${prefix}-said`).length === count &&
            document.querySelectorAll(`${prefix}-entry${prefix}-off`).length === 1 &&
            document.querySelectorAll(`${prefix}-said ${prefix}-badge`).length === 1,
        people,
        MANAGE_USERS,
    );
    return { page, frame };
}

/**
 * Clicks Save in the dialog of the extension and waits until every user was saved and read back.
 *
 * @param {object} frame Setup's frame
 * @param {number} count how many changes are saved
 */
async function manageUsersSave(frame, count) {
    await frame.click(`${MANAGE_USERS_DIALOG} ${MANAGE_USERS}-save`);
    await expect(
        frame,
        `${count} users saved and read back`,
        (text, prefix, done) =>
            document.querySelector(`${prefix}-progress`)?.textContent === text &&
            document.querySelectorAll(`${prefix}-list ${prefix}-done`).length === done,
        `${count} of ${count} saved and read back.`,
        MANAGE_USERS,
        count,
    );
}

/**
 * Setup > Roles > Manage Assignments: the page of a role with a checkbox in front of every user,
 * the username behind each name, the disabled user grey, and the user of an installed package
 * labelled and left out by Select all. Then the ticked users are removed, as the video shows it.
 *
 * @param {object} context browser, origin and problems
 */
async function manageAssignments(context) {
    const { page, frame } = await manageUsersPage(context, 'roles', 'Manage Assignments', 5);
    await frame.click(`${MANAGE_USERS}-all input`);
    await expect(
        frame,
        'every user ticked except the one of the installed package',
        (prefix) => {
            const boxes = [...document.querySelectorAll(`li > input${prefix}-check`)];
            return (
                boxes.filter((box) => box.checked).length === 4 &&
                boxes.find((box) => !box.checked)?.parentElement.textContent.includes('App User') &&
                document.querySelector(`${prefix}-button`)?.textContent === 'Remove selected (4)'
            );
        },
        MANAGE_USERS,
    );
    await pause(200);
    await picture(
        page,
        'manage-assignments.png',
        await regionOf(frame, [`${MANAGE_USERS}-bar > img`, '.demo-names']),
    );
    await frame.click(`${MANAGE_USERS}-button`);
    await expect(
        frame,
        'the dialog with the 4 removals',
        (prefix) =>
            document.querySelector(`${prefix}-dialog ${prefix}-save`)?.textContent ===
            'Save 4 changes',
        MANAGE_USERS,
    );
    await manageUsersSave(frame, 4);
    // the page loads again once the dialog is closed; then one user is added in one business unit
    await Promise.all([
        frame.waitForNavigation(),
        frame.click(`${MANAGE_USERS_DIALOG} ${MANAGE_USERS}-cancel`),
    ]);
    await expect(
        frame,
        'the role page after the save, with the user of the installed package only',
        (prefix) => document.querySelectorAll(`li > input${prefix}-check`).length === 1,
        MANAGE_USERS,
    );
    await frame.click(`${MANAGE_USERS}-bar > ${MANAGE_USERS}-button:nth-of-type(2)`);
    await expect(
        frame,
        'the users that can be added',
        (prefix) =>
            [...document.querySelectorAll(`${prefix}-option`)].some((option) =>
                option.textContent.includes('Taylor Mock'),
            ),
        MANAGE_USERS,
    );
    await frame.click(`${MANAGE_USERS}-option ::-p-text(Taylor Mock)`);
    const where = `${MANAGE_USERS}-panel select`;
    await expect(
        frame,
        'where the picked user gets the role',
        (selector) => document.querySelector(selector)?.options.length === 4,
        where,
    );
    await frame.select(where, '100000002');
    await frame.click(`${MANAGE_USERS}-panel ${MANAGE_USERS}-save`);
    await expect(
        frame,
        'the dialog with the addition',
        (prefix) =>
            document.querySelector(`${prefix}-dialog ${prefix}-save`)?.textContent ===
            'Save 1 change',
        MANAGE_USERS,
    );
    await manageUsersSave(frame, 1);
    await page.close();
}

/**
 * Setup > Business Units > Manage Users: the dialog before the save, with the new default business
 * unit chosen for the user whose default business unit this is, the other removal, and the own
 * user, who is not removed. Then the changes are saved, as the video shows it.
 *
 * @param {object} context browser, origin and problems
 */
async function manageUsersPreview(context) {
    const { page, frame } = await manageUsersPage(context, 'units', 'Manage Users', 7);
    for (const name of ['Alex Example', 'Kim Placeholder', 'Sam Sample']) {
        await frame.click(`input[aria-label="Select ${name}"]`);
    }
    await frame.click(`${MANAGE_USERS}-button`);
    await expect(
        frame,
        'the choice of the new default business unit',
        (prefix) => document.querySelectorAll(`${prefix}-move option`).length === 4,
        MANAGE_USERS,
    );
    await frame.select(`${MANAGE_USERS}-move select`, '100000003');
    await expect(
        frame,
        'the new default business unit, the other removal and the own user not changed',
        (prefix) => {
            const text = document.querySelector(`${prefix}-body`)?.textContent ?? '';
            return (
                text.includes(
                    'New default business unit: Demo Sales (MID 100000003), which the user is added to',
                ) &&
                text.includes('Will be changed (1)') &&
                text.includes('This is your own user.') &&
                document.querySelector(`${prefix}-dialog ${prefix}-save`)?.disabled === false
            );
        },
        MANAGE_USERS,
    );
    await pause(200);
    await picture(page, 'manage-users-preview.png', await regionOf(frame, [MANAGE_USERS_DIALOG]));
    await manageUsersSave(frame, 2);
    await page.close();
}

/**
 * Content Builder: the picker of Preview and Test on a data extension, with the menu of every
 * field open next to the search box, the sendable field marked, the hint, the icon of the
 * extension, and the newest rows first.
 *
 * @param {object} context browser, origin and problems
 */
async function previewSearch(context) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(`${context.origin}/demo/preview-search.html`);
    await expect(
        page,
        'the hint in the search box, the icon of the extension and the newest row first',
        () =>
            document.querySelector('.repeater-search input[type="search"]')?.placeholder ===
                'Starts with… (% = any text)' &&
            document.querySelector('.search.input-group + .sfmc-ux-tools-preview-search-icon') &&
            document.querySelector('.demo-preview-grid tbody tr td:nth-child(2)')?.textContent ===
                'DEMO-0006',
    );
    await page.click('.gridsearch-type-button .dropdown-toggle');
    await expect(page, 'the open menu with every field, the sendable one marked', () => {
        const menu = document.querySelector('.gridsearch-type-button.open .dropdown-menu');
        const entries = [
            ...(menu?.querySelectorAll(':scope > .sfmc-ux-tools-preview-search-field') ?? []),
        ];
        return (
            entries.map((entry) => entry.dataset.value).join(',') ===
                'City,EmailAddress,FirstName,SignupDate,SubscriberKey' &&
            entries.at(-1).classList.contains('sfmc-ux-tools-preview-search-sendable') &&
            menu.querySelectorAll(':scope > li:not(.sfmc-ux-tools-preview-search-hidden)')
                .length === entries.length
        );
    });
    await pause(200);
    await picture(
        page,
        'preview-search.png',
        await regionOf(page, ['.demo-preview-dialog', '.gridsearch-type-button .dropdown-menu']),
    );
    await page.close();
}

// the calendar of Automation Studio, and its part that scrolls through the hours of a day
const CALENDAR = '.sfmc-ux-tools-calendar-panel';
const CALENDAR_HOURS = '.sfmc-ux-tools-calendar-scroll';

/**
 * Opens the demo Marketing Cloud page with Automation Studio in its frame, once the list shows a
 * schedule line under each scheduled automation. The frame fills the page, so that its places
 * are those of the page.
 *
 * @param {object} context browser, origin and problems
 * @param {string} [query] added to the address of the page, such as `?all`
 * @returns {Promise.<{page: object, frame: object}>} the page and Automation Studio's frame
 */
async function automationStudioPage(context, query = '') {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(`${MC_ORIGIN}/demo/automation-studio.html${query}`);
    const frame = await page.waitForFrame((one) => one.url().startsWith(AUTOMATION_STUDIO));
    await expect(
        frame,
        'a schedule line under each of the 10 scheduled automations',
        () => document.querySelectorAll('.sfmc-ux-tools-automation-schedule').length === 10,
    );
    return { page, frame };
}

/**
 * Automation Studio: how often each automation runs and when next, under its description.
 *
 * @param {object} context browser, origin and problems
 */
async function automationSchedule(context) {
    // the list on its own, not in the frame: a browser without a window draws a frame of another
    // address at the wrong size in a picture
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(`${AUTOMATION_STUDIO}/demo/automation-studio-list.html`);
    await expect(page, 'the lines of an hourly, a paused and a one-time schedule', () => {
        const lines = [...document.querySelectorAll('.sfmc-ux-tools-automation-schedule')].map(
            (line) => line.textContent,
        );
        return (
            lines.length === 10 &&
            lines.some((line) => line.startsWith('Every hour · next')) &&
            lines.some((line) => line.startsWith('Paused · ')) &&
            lines.some((line) => line.startsWith('Once · '))
        );
    });
    await pause(200);
    await picture(
        page,
        'automation-schedule.png',
        await regionOf(page, ['.repeater-list thead', '.repeater-list tbody tr:nth-child(6)']),
    );
    await page.close();
}

/**
 * Opens the calendar of Automation Studio from its button, at a view, once the runs that
 * happened are read.
 *
 * @param {object} context browser, origin and problems
 * @param {string} view Day or Month
 * @returns {Promise.<object>} the page
 */
async function automationCalendarPage(context, view) {
    const { page, frame } = await automationStudioPage(context);
    await expect(frame, 'the button Calendar', () =>
        document.querySelector('.sfmc-ux-tools-automation-calendar-button'),
    );
    // clicked in the page: a frame of another address is drawn at the wrong size without a window
    await frame.$eval('.sfmc-ux-tools-automation-calendar-button', (button) => button.click());
    await expect(
        page,
        'the calendar',
        (selector) => document.querySelector(selector)?.open,
        CALENDAR,
    );
    await page.$$eval(
        `${CALENDAR} .sfmc-ux-tools-calendar-view`,
        (buttons, name) => buttons.find((one) => one.textContent === name).click(),
        view,
    );
    await expect(
        page,
        `the ${view.toLowerCase()} view with the runs that happened`,
        (name) =>
            document.querySelector('.sfmc-ux-tools-calendar-range')?.textContent &&
            document.querySelector('.sfmc-ux-tools-calendar-view[aria-pressed="true"]')
                ?.textContent === name &&
            document.querySelector('.sfmc-ux-tools-calendar-note')?.textContent === '' &&
            document.querySelector('.sfmc-ux-tools-calendar-is-failed'),
        view,
    );
    return page;
}

/**
 * Automation Studio: today in the calendar, with the runs that happened before now (one failed,
 * one missing), the red line of now, the plan after it and the striped block of the ⚠ automation
 * that runs every 5 minutes. The day reads better than the week, whose columns cut the names.
 *
 * @param {object} context browser, origin and problems
 */
async function automationCalendarDay(context) {
    const page = await automationCalendarPage(context, 'Day');
    // the morning of the day, from half past six on: the hours the user scrolls to
    await page.$eval(CALENDAR_HOURS, (scroll) => {
        scroll.scrollTop = 6.5 * 132;
    });
    await expect(page, 'the line of now, a failed run and the ⚠ striped block', () => {
        const blocks = [...document.querySelectorAll('.sfmc-ux-tools-calendar-block')];
        return (
            document.querySelector('.sfmc-ux-tools-calendar-now') &&
            blocks.some((block) => block.textContent.includes('Error')) &&
            blocks.some(
                (block) =>
                    block.textContent.startsWith('⚠ Five_Minute_Feed_Demo') &&
                    block.classList.contains('sfmc-ux-tools-calendar-is-many'),
            )
        );
    });
    await pause(200);
    await picture(
        page,
        'automation-calendar-day.png',
        await regionOf(page, [CALENDAR], { margin: 0 }),
    );
    await page.close();
}

/**
 * Automation Studio: the month of the calendar, with three lines a day, "+N more" and the red
 * badge of a day with a run that failed.
 *
 * @param {object} context browser, origin and problems
 */
async function automationCalendarMonth(context) {
    const page = await automationCalendarPage(context, 'Month');
    await expect(page, 'the line above the month, "+2 more" and a failed badge', () => {
        const panel = document.querySelector('.sfmc-ux-tools-calendar-panel');
        return (
            panel.querySelector('.sfmc-ux-tools-calendar-every-day') &&
            [...panel.querySelectorAll('.sfmc-ux-tools-calendar-more')].some(
                (more) => more.textContent === '+2 more',
            ) &&
            panel.querySelector('.sfmc-ux-tools-calendar-badge')?.textContent === '1 failed'
        );
    });
    await pause(200);
    await picture(
        page,
        'automation-calendar-month.png',
        await regionOf(page, [CALENDAR], { margin: 0 }),
    );
    await page.close();
}

/**
 * Automation Studio: the calendar of all business units in the week, with the runs counted per
 * start time (⚠ on 6:00 AM, where more than 10 start), the strip that sets the runs per year
 * against the editions, the tick boxes of the business units, and the panel of the busiest start
 * time of today, sorted by business unit. The run that reads all business units is kept in the
 * tab by the demo page (`?all`), in the shape all-bus-run.js keeps it.
 *
 * @param {object} context browser, origin and problems
 */
async function automationCalendarAll(context) {
    const { page, frame } = await automationStudioPage(context, '?all');
    await expect(page, 'all business units kept in the tab', () =>
        sessionStorage.getItem('sfmcUxToolsCalendarAll'),
    );
    await expect(frame, 'the button Calendar', () =>
        document.querySelector('.sfmc-ux-tools-automation-calendar-button'),
    );
    await frame.$eval('.sfmc-ux-tools-automation-calendar-button', (button) => button.click());
    await expect(
        page,
        'the calendar',
        (selector) => document.querySelector(selector)?.open,
        CALENDAR,
    );
    await page.$$eval(`${CALENDAR} .sfmc-ux-tools-calendar-view`, (buttons) =>
        buttons.find((one) => one.textContent === 'All business units').click(),
    );
    await page.$$eval(`${CALENDAR} .sfmc-ux-tools-calendar-view`, (buttons) =>
        buttons.find((one) => one.textContent === 'Week').click(),
    );
    await expect(page, 'the counts per start time, ⚠ 15 runs, the strip and the tick boxes', () => {
        const panel = document.querySelector('.sfmc-ux-tools-calendar-panel');
        const counts = [...panel.querySelectorAll('.sfmc-ux-tools-calendar-is-count')];
        return (
            counts.some((count) => count.textContent.startsWith('⚠ 15 runs')) &&
            document
                .querySelector('.sfmc-ux-tools-calendar-limit:not([hidden])')
                ?.textContent.includes('Enterprise') &&
            document.querySelectorAll('.sfmc-ux-tools-calendar-filter input').length === 6
        );
    });
    // the morning, from half past three on: the ⚠ count of 6:00 AM and the hourly ones around it
    await page.$eval(CALENDAR_HOURS, (scroll) => {
        scroll.scrollTop = 3.5 * 132;
    });
    // today's 6:00 AM, the busiest start time, one run of which failed
    await page.$$eval('.sfmc-ux-tools-calendar-is-count', (counts) =>
        counts
            .findLast((count) => count.title.startsWith('6:00 AM: 15 runs · 1 did not complete'))
            .click(),
    );
    await expect(page, 'the panel of 6:00 AM, sorted by business unit', () => {
        const detail = document.querySelector('.sfmc-ux-tools-calendar-detail');
        return (
            detail?.querySelectorAll('.sfmc-ux-tools-calendar-detail-unit').length === 6 &&
            detail.textContent.includes('Demo France')
        );
    });
    await pause(200);
    await picture(
        page,
        'automation-calendar-all.png',
        await regionOf(page, [CALENDAR], { margin: 0 }),
    );
    await page.close();
}

// Automation Studio's list with the checkboxes, symbols and buttons of automation-list.js, see
// demo/automation-studio-list.html; its cells with a name, and the dialog of the buttons
const AUTOMATION_LIST = `${AUTOMATION_STUDIO}/demo/automation-studio-list.html?select`;
const LIST_NAME = '.repeater-list td.overviewName';
const LIST_DIALOG = '.sfmc-ux-tools-automation-list-dialog';

/**
 * Opens the demo list of Automation Studio with `?select`, once each of its 14 rows has its
 * checkbox and a symbol read from the notifications, and the bar above it is there.
 *
 * @param {object} context browser, origin and problems
 * @returns {Promise.<object>} the page
 */
async function automationListPage(context) {
    const page = await openPage(context.browser, context.origin, context.problems, SHARP);
    await page.goto(AUTOMATION_LIST);
    await expect(
        page,
        'a checkbox and a known symbol in each of the 14 rows, and the bar above the list',
        (cell) =>
            document.querySelectorAll(`${cell} input[data-sfmc-ux-tools-automation-list="row"]`)
                .length === 14 &&
            document.querySelectorAll(`${cell} .sfmc-ux-tools-automation-list-symbol`).length ===
                14 &&
            document.querySelector('.repeater-header-left + .sfmc-ux-tools-automation-list-bar'),
        LIST_NAME,
    );
    return page;
}

/**
 * Ticks the checkboxes of automations of the list with the mouse.
 *
 * @param {object} page the page
 * @param {string[]} names the names of the automations
 */
async function tickAutomations(page, names) {
    for (const name of names) {
        const box = await page.evaluateHandle(
            (cell, wanted) =>
                [...document.querySelectorAll(cell)]
                    .find((one) => one.querySelector('a').textContent === wanted)
                    ?.querySelector('input[data-sfmc-ux-tools-automation-list="row"]'),
            LIST_NAME,
            name,
        );
        if (!box.asElement()) {
            throw new Error(`not on screen: the checkbox of ${name}`);
        }
        await box.asElement().click();
    }
}

/**
 * Clicks a button by its text with the mouse.
 *
 * @param {object} page the page
 * @param {string} scope where the button is
 * @param {string} text what it says
 */
async function clickButton(page, scope, text) {
    const button = await page.evaluateHandle(
        (selector, wanted) =>
            [...document.querySelectorAll(`${selector} button`)].find(
                (one) => one.textContent.trim() === wanted,
            ),
        scope,
        text,
    );
    if (!button.asElement()) {
        throw new Error(`not on screen: the button "${text}"`);
    }
    await button.asElement().click();
}

/**
 * Waits until the dialog of the list has the given headings.
 *
 * @param {object} page the page
 * @param {string} feature what is waited for, for the message
 * @param {string[]} headings the headings, in their order
 */
async function expectHeadings(page, feature, headings) {
    await expect(
        page,
        feature,
        (dialog, wanted) =>
            JSON.stringify(
                [...(document.querySelector(dialog)?.querySelectorAll('h3') ?? [])].map(
                    (heading) => heading.textContent,
                ),
            ) === JSON.stringify(wanted),
        LIST_DIALOG,
        headings,
    );
}

/**
 * Waits until the dialog of the list says what came of a run.
 *
 * @param {object} page the page
 * @param {string} result what it says, such as "3 changed."
 */
async function expectResult(page, result) {
    await expect(
        page,
        `the result "${result}"`,
        (dialog, wanted) =>
            document.querySelector(`${dialog} .sfmc-ux-tools-automation-list-result`)
                ?.textContent === wanted,
        LIST_DIALOG,
        result,
    );
}

/**
 * Automation Studio: the symbols of who gets an email about errors (red) and completed runs (blue)
 * in front of each automation, the checkboxes, two of them ticked, and the bar with Select all,
 * Edit notifications, Pause, Activate and Delete; with the mouse-over of a symbol.
 *
 * @param {object} context browser, origin and problems
 */
async function automationNotifications(context) {
    const page = await automationListPage(context);
    await expect(page, 'symbols with both halves, one half each, and none', () => {
        // the lit halves of each symbol, such as "error,-"
        const shown = new Set(
            [...document.querySelectorAll('.sfmc-ux-tools-automation-list-symbol')].map((symbol) =>
                ['error', 'complete']
                    .map((half) =>
                        symbol.querySelector(`.sfmc-ux-tools-automation-list-${half}`) ? half : '-',
                    )
                    .join(','),
            ),
        );
        return ['error,complete', 'error,-', '-,complete', '-,-'].every((kind) => shown.has(kind));
    });
    await tickAutomations(page, ['Daily_Import_Demo', 'Hourly_Sync_Demo']);
    await expect(
        page,
        '2 selected, and the buttons on',
        () =>
            document.querySelector('.sfmc-ux-tools-automation-list-count')?.textContent ===
                '2 selected' &&
            !document.querySelector('.sfmc-ux-tools-automation-list-edit').disabled,
    );
    await page.hover(`${LIST_NAME} .sfmc-ux-tools-automation-list-symbol`);
    await expect(page, 'the mouse-over of the first symbol', () => {
        const tip = document.querySelector('.demo-tooltip');
        return (
            !tip.hidden &&
            tip.textContent.includes('Runtime Error or Skipped Run: data-team@example.com') &&
            tip.textContent.includes('The orders are loaded.')
        );
    });
    await pause(200);
    await picture(
        page,
        'automation-notifications.png',
        await regionOf(page, [
            '.repeater-header',
            '.repeater-list tbody tr:nth-child(6)',
            '.demo-tooltip',
        ]),
    );
    await page.close();
}

/**
 * Automation Studio: Edit notifications for five automations, with an address added for errors:
 * the preview of what each has now and will have, the one that has it already, and the one
 * Marketing Cloud made for itself, which is left alone. The change and its undo then run to their
 * end against the demo's answers.
 *
 * @param {object} context browser, origin and problems
 */
async function automationNotificationsPreview(context) {
    const page = await automationListPage(context);
    await tickAutomations(page, [
        'Daily_Import_Demo',
        'Hourly_Sync_Demo',
        'Paused_Report_Demo',
        'Year_End_Send_Demo',
        'Einstein_Scoring_Demo',
    ]);
    await clickButton(page, '.sfmc-ux-tools-automation-list-bar', 'Edit notifications');
    const field = `${LIST_DIALOG} fieldset[data-type="Error"]`;
    await expect(
        page,
        'the form of Edit notifications',
        (selector) => document.querySelector(selector),
        field,
    );
    await page.select(`${field} select`, 'add');
    await page.type(`${field} input`, 'oncall@example.com');
    await page.keyboard.press('Enter');
    await clickButton(page, LIST_DIALOG, 'Show what will change');
    await expectHeadings(page, 'the preview of Edit notifications', [
        'Will be changed (3)',
        'Already as wanted (1)',
        'Cannot be changed here (1)',
    ]);
    await pause(200);
    await picture(
        page,
        'automation-notifications-preview.png',
        await regionOf(page, [LIST_DIALOG], { margin: 0 }),
    );
    await clickButton(page, LIST_DIALOG, 'Change 3 automations');
    await expectResult(page, '3 changed.');
    await clickButton(page, LIST_DIALOG, 'Undo');
    await expectResult(page, '3 changed back.');
    await page.close();
}

/**
 * Automation Studio: Pause for seven automations: which will be paused, which is paused already,
 * and which are left alone and why (no schedule, a schedule that ended, made by Marketing Cloud).
 * Pausing, and deleting two of them afterwards, then run to their end against the demo's answers.
 *
 * @param {object} context browser, origin and problems
 */
async function automationBulkPreview(context) {
    const page = await automationListPage(context);
    await tickAutomations(page, [
        'Daily_Import_Demo',
        'Hourly_Sync_Demo',
        'Paused_Report_Demo',
        'Manual_Upload_Demo',
        'Big_Segment_Demo',
        'Autumn_Sale_Send_Demo',
        'Einstein_Scoring_Demo',
    ]);
    await clickButton(page, '.sfmc-ux-tools-automation-list-bar', 'Pause');
    await expectHeadings(page, 'the preview of Pause', [
        'Will be paused (3)',
        'Already paused (1)',
        'Cannot be paused here (3)',
    ]);
    await pause(200);
    await picture(
        page,
        'automation-bulk-actions.png',
        await regionOf(page, [LIST_DIALOG], { margin: 0 }),
    );
    await clickButton(page, LIST_DIALOG, 'Pause 3 automations');
    await expectResult(page, '3 paused.');
    await clickButton(page, LIST_DIALOG, 'Close');
    await tickAutomations(page, ['Daily_Import_Demo', 'Paused_Report_Demo', 'Big_Segment_Demo']);
    await clickButton(page, '.sfmc-ux-tools-automation-list-bar', 'Delete');
    await expectHeadings(page, 'the preview of Delete', [
        'Will be deleted (2)',
        'Cannot be deleted here (1)',
    ]);
    await clickButton(page, LIST_DIALOG, 'Delete 2 automations');
    await expectResult(page, '2 deleted.');
    await page.close();
}

/**
 * Contact Builder: the list of data extensions, where Marketing Cloud writes the dates of the
 * summer half of the year an hour early, with those dates corrected and the mouse-over of one that
 * says what Marketing Cloud wrote.
 *
 * Contact Builder is a frame of another address, which a browser without a window draws at the
 * wrong size, and to which it sends the page's mouse at the wrong place, once the page has more
 * pixels than CSS pixels. So the page is taken with one pixel per CSS pixel at twice the size, the
 * frame is zoomed to fill it (the zoom reaches into the frame), and the mouse is moved in the frame.
 *
 * @param {object} context browser, origin and problems
 */
async function datesContactBuilder(context) {
    const page = await openPage(context.browser, context.origin, context.problems, PLAIN);
    await page.setViewport({
        width: VIEWPORT.width * SHARP,
        height: VIEWPORT.height * SHARP,
        deviceScaleFactor: PLAIN,
    });
    await page.goto(`${MC_ORIGIN}/demo/contact-builder.html?pointer=on`);
    await page.addStyleTag({
        content: `.demo-app { width: ${VIEWPORT.width}px; height: ${VIEWPORT.height}px; zoom: ${SHARP}; }`,
    });
    const frame = await page.waitForFrame((one) => one.url().startsWith(CONTACT_BUILDER));
    await expect(
        frame,
        'the summer dates an hour later and the winter dates as Contact Builder wrote them',
        () => {
            const shown = [...document.querySelectorAll('#demo-data-extensions td:last-child')].map(
                (cell) => cell.textContent,
            );
            return (
                shown.includes('24/07/2026, 13:41') &&
                shown.includes('01/06/2026, 0:30') &&
                shown.includes('10/12/2026, 9:15') &&
                document.querySelectorAll('[data-sfmc-ux-tools-date]').length === 3
            );
        },
    );
    await frame.$$eval('#demo-data-extensions td:last-child', (cells) => {
        const cell = cells.find((one) => one.textContent === '01/06/2026, 0:30');
        // just after the date, so that the pointer does not hide it
        const text = document.createRange();
        text.selectNodeContents(cell);
        const { right, top, height } = text.getBoundingClientRect();
        const at = { bubbles: true, clientX: right + 4, clientY: top + height / 2 };
        cell.dispatchEvent(new MouseEvent('mousemove', at));
        cell.dispatchEvent(new MouseEvent('mouseover', at));
    });
    await expect(
        frame,
        'the mouse-over with what Marketing Cloud wrote',
        () =>
            !document.querySelector('.demo-tip').hidden &&
            document
                .querySelector('.demo-tip')
                .textContent.endsWith('Marketing Cloud wrote: 31/05/2026, 23:30'),
    );
    // the room of the list and the mouse-over in the frame, in CSS pixels of the frame
    const box = await frame.evaluate(() => {
        const rects = ['.demo-contacts-list', '.demo-tip'].map((selector) =>
            document.querySelector(selector).getBoundingClientRect(),
        );
        return {
            left: Math.min(...rects.map((rect) => rect.left)),
            top: Math.min(...rects.map((rect) => rect.top)),
            right: Math.max(...rects.map((rect) => rect.right)),
            bottom: Math.max(...rects.map((rect) => rect.bottom)),
        };
    });
    const left = Math.max(0, Math.floor(box.left - MARGIN));
    const top = Math.max(0, Math.floor(box.top - MARGIN));
    const right = Math.min(VIEWPORT.width, Math.ceil(box.right + MARGIN));
    const bottom = Math.min(VIEWPORT.height, Math.ceil(box.bottom + MARGIN));
    await picture(page, 'dates-corrected.png', {
        x: left * SHARP,
        y: top * SHARP,
        width: (right - left) * SHARP,
        height: (bottom - top) * SHARP,
    });
    await page.close();
}

const CAPTURES = {
    datesContactBuilder,
    colours,
    completion,
    signature,
    hover,
    diagnostics,
    lostScript,
    richText,
    nextHandlebars,
    quickFix,
    format,
    panelList,
    smsForm,
    pushForm,
    pushDetails,
    emailList,
    emailDetails,
    copyLink,
    dataRetention,
    syncedDataExtension,
    businessRules,
    businessRulesAll,
    securitySettingsAll,
    readableKeys,
    journeyKey,
    journeyName,
    journeyFailedSends,
    scopes,
    sqlCheck,
    recordSearch,
    previewSearch,
    mobileDelete,
    auditChanges,
    auditSignIns,
    linkDialog,
    installedPackages,
    users,
    manageAssignments,
    manageUsersPreview,
    automationSchedule,
    automationCalendarDay,
    automationCalendarMonth,
    automationCalendarAll,
    automationNotifications,
    automationNotificationsPreview,
    automationBulkPreview,
    options,
};

/**
 * Takes all pictures, or those named on the command line.
 */
async function main() {
    const wanted = process.argv.slice(2);
    const unknown = wanted.filter((name) => !Object.hasOwn(CAPTURES, name));
    if (unknown.length > 0) {
        throw new Error(
            `unknown: ${unknown.join(', ')}; known: ${Object.keys(CAPTURES).join(', ')}`,
        );
    }
    await mkdir(OUTPUT, { recursive: true });
    const server = await serve();
    const browser = await puppeteer.launch({
        executablePath: BROWSER,
        headless: true,
        args: ['--lang=en-US', '--force-color-profile=srgb', '--hide-scrollbars'],
    });
    const problems = [];
    try {
        const helper = await openPage(browser, server.origin, problems, PLAIN);
        const context = { browser, origin: server.origin, problems, helper };
        for (const [name, capture] of Object.entries(CAPTURES)) {
            if (wanted.length === 0 || wanted.includes(name)) {
                await capture(context);
            }
        }
    } finally {
        await browser.close();
        server.close();
    }
    if (problems.length > 0) {
        throw new Error(`the demo pages had problems:\n${problems.join('\n')}`);
    }
}

try {
    await main();
} catch (ex) {
    process.stderr.write(`screenshots failed: ${ex.message}\n`);
    process.exitCode = 1;
}
