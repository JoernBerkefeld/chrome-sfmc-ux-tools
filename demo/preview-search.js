/*
 * SFMC UX Tools — demo page of Content Builder: the picker of Preview and Test with the rows of a
 * data extension, which the built scripts of its search that load after this one take for the
 * picker of Content Builder. Everything shown is made up for the pictures of the README.
 *
 * This script runs first: it puts a stand-in for the server's requests in place before the built
 * scripts wrap them. Once the page is read, it draws the picker and asks for the fields and the
 * first page of rows of the data extension, as the picker does, and shows the rows it gets.
 */
(() => {
    'use strict';

    const ID = '0a1b2c3d-0000-4000-8000-000000000002';
    const NAME = 'Demo_Subscribers';
    const SENDABLE = 'SubscriberKey';
    const FIELDS = [
        { name: 'SubscriberKey', isPrimaryKey: false, type: 'Text' },
        { name: 'EmailAddress', isPrimaryKey: false, type: 'EmailAddress' },
        { name: 'FirstName', isPrimaryKey: false, type: 'Text' },
        { name: 'City', isPrimaryKey: false, type: 'Text' },
        { name: 'SignupDate', isPrimaryKey: false, type: 'Date' },
    ];
    // the rows in the order the data extension got them, the oldest first, as the picker's own
    // route lists them
    const ROWS = [
        ['DEMO-0001', 'jane.doe@example.com', 'Jane', 'Springfield', '2026-01-15'],
        ['DEMO-0002', 'john.roe@example.com', 'John', 'Riverton', '2026-02-03'],
        ['DEMO-0003', 'alex.demo@example.com', 'Alex', 'Lakeside', '2026-03-21'],
        ['DEMO-0004', 'sam.sample@example.com', 'Sam', 'Hill Valley', '2026-04-09'],
        ['DEMO-0005', 'kim.test@example.com', 'Kim', 'Springfield', '2026-05-30'],
        ['DEMO-0006', 'lee.example@example.com', 'Lee', 'Riverton', '2026-06-12'],
    ].map((values, index) => ({
        customObjectKey: index + 1,
        ...Object.fromEntries(FIELDS.map((field, column) => [field.name, values[column]])),
    }));
    // the picker's own entries of its menu, meant for lists
    const LIST_FIELDS = ['Subscriber Key', 'Email Address'];
    const PAGE_SIZE = 25;
    const DONE = 4;
    const FOUND = 200;
    const MISSING = 404;
    const BASE = '/fuelapi/';

    /**
     * Gives a page of the rows, the oldest first, as the picker's own route does.
     *
     * @param {URL} address address of the request
     * @returns {{count: number, page: number, pageSize: number, items: object[]}} the page
     */
    function rowsPage(address) {
        const page = Number(address.searchParams.get('$page')) || 1;
        const size = Number(address.searchParams.get('$pagesize')) || PAGE_SIZE;
        const search = address.searchParams.get('$search') ?? '';
        const rows = ROWS.filter((row) => row[SENDABLE].startsWith(search));
        return {
            count: rows.length,
            page,
            pageSize: size,
            items: rows.slice((page - 1) * size, page * size),
        };
    }

    /**
     * Tells what the server would answer to a request of the page.
     *
     * @param {string} url address of the request
     * @returns {object | null} the answer; null for an address the picker does not know
     */
    function answerTo(url) {
        const address = new URL(url, location.href);
        const path = address.pathname.replace(/\/$/, '').toLowerCase();
        if (path === `${BASE}internal/v1/customobjects/${ID}/fields`) {
            return { fieldCount: FIELDS.length, fields: FIELDS };
        }
        if (path === `${BASE}internal/v1/customobjects/${ID}`) {
            return { id: ID, name: NAME, sendableCustomObjectField: SENDABLE };
        }
        if (path === `${BASE}data-internal/v1/customobjectdata/${ID}`) {
            return rowsPage(address);
        }
        return null;
    }

    /**
     * Stand-in for the browser's requests: each one is answered in the page, and nothing leaves it.
     */
    class DemoRequest extends EventTarget {
        static DONE = DONE;

        #url = '';

        #text = '';

        readyState = 0;

        status = 0;

        responseType = '';

        /**
         * The answer as text.
         *
         * @returns {string} the answer
         */
        get responseText() {
            return this.#text;
        }

        /**
         * The answer as the page asked for it.
         *
         * @returns {string | object} the answer
         */
        get response() {
            return this.responseType === 'json' ? JSON.parse(this.#text) : this.#text;
        }

        /**
         * Notes where the request goes.
         *
         * @param {string} method method of the request
         * @param {string | URL} url address of the request
         */
        open(method, url) {
            this.#url = String(url);
            this.readyState = 1;
        }

        /**
         * Answers the request a moment later, as the server would.
         */
        send() {
            setTimeout(() => {
                const answer = answerTo(this.#url);
                this.#text = JSON.stringify(answer ?? {});
                this.status = answer === null ? MISSING : FOUND;
                this.readyState = DONE;
                this.dispatchEvent(new Event('readystatechange'));
                this.dispatchEvent(new Event('load'));
                this.dispatchEvent(new Event('loadend'));
            }, 0);
        }

        /**
         * Gives the request up; the demo has nothing to stop.
         */
        abort() {
            this.readyState = 0;
        }
    }

    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the built scripts wrap and read the page's requests
    globalThis.XMLHttpRequest = DemoRequest;
    // the built scripts read the fields and the rows with fetch; they get the same answers
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the built scripts read the routes with fetch
    globalThis.fetch = async (url) => {
        const answer = answerTo(String(url));
        return answer === null ? new Response('', { status: MISSING }) : Response.json(answer);
    };

    /**
     * Builds an element.
     *
     * @param {string} tag tag name
     * @param {string} [className] its classes
     * @param {string} [text] its text
     * @returns {HTMLElement} the element
     */
    function element(tag, className = '', text = '') {
        const made = document.createElement(tag);
        made.className = className;
        made.textContent = text;
        return made;
    }

    /**
     * Builds the bar of the picker's search as Content Builder draws it for a data extension: the
     * menu for the fields of a list, hidden, then the search box.
     *
     * @returns {HTMLDivElement} the bar
     */
    function buildBar() {
        const bar = element('div', 'repeater-header');
        const type = element('div', 'btn-group gridsearch-type-button no-dropdown');
        const toggle = element('button', 'btn btn-default dropdown-toggle');
        toggle.type = 'button';
        toggle.dataset.toggle = 'dropdown';
        toggle.append(element('span', 'search-type', LIST_FIELDS[0]), element('span', 'caret'));
        const menu = element('ul', 'dropdown-menu gridsearch-type-selector');
        menu.setAttribute('role', 'menu');
        for (const name of LIST_FIELDS) {
            const entry = element('li');
            entry.dataset.value = name;
            entry.append(element('a', '', name));
            menu.append(entry);
        }
        type.append(toggle, menu);
        // Bootstrap opens the menu in Content Builder; here a click on its button does
        toggle.addEventListener('click', () => type.classList.toggle('open'));
        const search = element('div', 'repeater-search');
        const group = element('div', 'search input-group');
        const input = element('input', 'form-control');
        input.type = 'search';
        input.placeholder = 'Search';
        const button = element('button', 'btn btn-default', 'Search');
        button.type = 'button';
        group.append(input, button);
        search.append(group);
        bar.append(type, search);
        return bar;
    }

    /**
     * Shows the rows the picker got.
     *
     * @param {HTMLTableSectionElement} body body of the table
     * @param {object[]} items rows of the answer
     */
    function showRows(body, items) {
        body.replaceChildren();
        for (const item of items) {
            const row = element('tr');
            const radio = element('input');
            radio.type = 'radio';
            radio.name = 'subscriber';
            const choice = element('td', 'demo-preview-choice');
            choice.append(radio);
            row.append(choice);
            for (const field of FIELDS) {
                row.append(element('td', '', item[field.name]));
            }
            body.append(row);
        }
    }

    /**
     * Draws the picker and reads the data extension, as Content Builder does.
     */
    function draw() {
        const app = document.querySelector('#app');
        const dialog = element('section', 'demo-preview-dialog');
        const title = element('header', 'demo-preview-title', 'Select a Subscriber');
        const path = element('p', 'demo-preview-path');
        path.append(element('span', '', 'Data Extensions'), ' › ', element('strong', '', NAME));
        const grid = element('div', 'repeater subscriberselector-grid');
        const table = element('table', 'demo-preview-grid');
        const head = element('tr');
        head.append(element('th'));
        for (const field of FIELDS) {
            head.append(element('th', '', field.name));
        }
        table.createTHead().append(head);
        const body = table.createTBody();
        grid.append(buildBar(), table);
        const footer = element('footer', 'demo-preview-footer');
        footer.append(
            element('button', 'btn btn-default', 'Cancel'),
            element('button', 'btn btn-primary', 'Select'),
        );
        dialog.append(title, path, grid, footer);
        app.append(dialog);
        const fields = new XMLHttpRequest();
        fields.open('GET', `${BASE}internal/v1/customobjects/${ID}/fields?$pagesize=50`, true);
        fields.send();
        const rows = new XMLHttpRequest();
        rows.addEventListener('load', () => {
            showRows(body, JSON.parse(rows.responseText).items ?? []);
        });
        rows.open(
            'GET',
            `${BASE}data-internal/v1/customObjectData/${ID}?$page=1&$pagesize=${PAGE_SIZE}`,
            true,
        );
        rows.send();
    }

    document.addEventListener('DOMContentLoaded', draw);
})();
