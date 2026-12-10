import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const manifest = JSON.parse(read('../src/manifest.json'));
const PAGE_ICON = 'icons/icon.svg';
const SOURCE = new URL('../src/', import.meta.url);
// the pages where the extension marks what it added with its icon
const PAGE_HOSTS = [
    'https://*.exacttarget.com/*',
    'https://*.marketingcloudapps.com/*',
    'https://*.lightning.force.com/*',
];

test('the icon in Marketing Cloud pages is the vector one, so it stays sharp on high-resolution screens', () => {
    // every script and style sheet that puts the icon into a page loads icon.svg, never a small PNG
    // that the browser has to blow up on a 4K monitor or a tablet
    const pageFiles = readdirSync(SOURCE).filter((name) => /\.(js|css)$/.test(name));
    const users = pageFiles.filter((name) => read(`../src/${name}`).includes(PAGE_ICON));
    assert.ok(users.length > 0);
    for (const name of pageFiles) {
        assert.doesNotMatch(read(`../src/${name}`), /icons\/icon\d+\.png/, name);
    }
    // the pages may load it
    const entry = manifest.web_accessible_resources.find((item) =>
        item.resources.includes(PAGE_ICON),
    );
    assert.deepEqual(entry.matches, PAGE_HOSTS);
    // the toolbar and the store keep their PNGs in the sizes Chrome picks from
    assert.deepEqual(Object.keys(manifest.icons), ['16', '48', '128']);
});

test('icon.svg is a square vector of the natural size of the old 16 pixel PNG, and ships in the build', () => {
    const svg = read('../src/icons/icon.svg');
    assert.match(
        svg,
        /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="16" height="16" viewBox="0 0 1 1">/,
    );
    // the orange of the magnifying glass, the peach of its lens and the white code brackets
    for (const colour of ['rgb(221,122,1)', 'rgb(255,186,144)', 'rgb(255,255,255)']) {
        assert.ok(svg.includes(colour), colour);
    }
    assert.doesNotMatch(svg, /<image|<script|href=/);
    // npm test builds first (pretest)
    assert.ok(existsSync(new URL('../dist/extension/icons/icon.svg', import.meta.url)));
});
