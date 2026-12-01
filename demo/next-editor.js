/*
 * SFMC UX Tools — demo page of the HTML component of Marketing Cloud Next's content editor: a
 * CodeMirror 5 editor in the page's "ampscript-handlebars" mode, with made-up Handlebars for the
 * pictures of the README. A helper is written in the wrong case, and a block is closed with the
 * wrong name.
 */
(() => {
    'use strict';

    // the block is on the first line, so that the box opens above the code and hides none of it
    const CODE = `{{#if Points}}<p>{{Points}} demo points</p>{{/each}}
<p>Hello {{properCase FirstName}}, see you soon!</p>
<p>The Demo Shop team</p>`;

    const library = globalThis.CodeMirror;
    // Marketing Cloud Next brings its own mode by this name; here CodeMirror's Handlebars over HTML
    library.defineMode('ampscript-handlebars', (config) =>
        library.getMode(config, { name: 'handlebars', base: 'text/html' }),
    );
    const editor = library(document.querySelector('#stage'), {
        value: CODE,
        mode: 'ampscript-handlebars',
        lineNumbers: true,
        extraKeys: { 'Ctrl-Space': 'autocomplete' },
    });
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- where the capture script finds the editor
    globalThis.demoEditor = editor;
})();
