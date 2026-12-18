/*
 * SFMC UX Tools — demo page of a running journey in Journey Builder, for the button and the window
 * "Failed sends". It loads before the built scripts: it sets the clock of the page to a fixed
 * moment, and answers the requests that the page and the built scripts make to Marketing Cloud
 * with made-up content in the shape of the real answers. Nothing leaves the page.
 *
 * - The page asks for the journey version, with the token X-CSRF-Token, as Journey Builder does;
 *   journey-builder.js learns the version and the token from that request.
 * - The search of the journey history answers with the failed sends of the last 30 days, page by
 *   page, filtered by period and version like the real one.
 * - `?partial` makes the history say it has more failed sends than it hands out, so that the
 *   window says that not everything could be read.
 */
(() => {
    'use strict';

    const NOW = Date.parse('2026-12-18T09:30:00Z');
    const RealDate = Date;
    const shift = NOW - RealDate.now();
    const HOUR = 60 * 60 * 1000;

    /**
     * A clock that runs from NOW on; dates that are given are taken as they are.
     */
    class DemoDate extends RealDate {
        /**
         * @returns {number} the time of the demo's clock
         */
        static now() {
            return super.now() + shift;
        }

        /**
         * @param {...unknown} parts as for Date
         */
        constructor(...parts) {
            super(...(parts.length > 0 ? parts : [RealDate.now() + shift]));
        }
    }
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the scripts of the extension read the clock of the page
    globalThis.Date = DemoDate;

    const isPartial = new URLSearchParams(location.search).has('partial');
    const JOURNEY = {
        id: '7d3a1c52-0b4e-4f6a-9c21-5e8f0a6b2d41',
        key: 'Demo_Welcome_Series',
        name: 'Demo Welcome Series',
        version: 2,
        definitionId: 'b2e94f17-6c3d-4a58-8e0f-1a7c9d2b5e63',
        status: 'Published',
    };
    const INTERACTIONS = '/fuelapi/interaction/v1/interactions';
    const SEARCH = `${INTERACTIONS}/journeyhistory/search`;
    const USER = '/fuelapi/legacy/v1/beta/organization/user/@me';
    const ACTIVITIES = {
        welcome: {
            activityId: 'c41f0e9a-2d7b-4b13-a6e5-3f8d1c0b7a92',
            activityName: 'Demo Welcome Email',
        },
        reminder: {
            activityId: 'e8a25d73-9f1c-4e06-b4d2-6c3a0f9e1b57',
            activityName: 'Demo Reminder Email',
        },
    };
    // the reasons, as Marketing Cloud writes them into result.messages
    const INVALID = [
        { level: 'Info', message: 'Email send requested' },
        {
            level: 'Error',
            message: 'Error Code: {errorCodeID} - This email address is not written correctly.',
            parameters: [
                { key: 'errorCode', value: 'TriggeredSendSubscriberProcessingError' },
                { key: 'errorCodeID', value: '5' },
            ],
        },
    ];
    const NO_ADDRESS = [{ level: 'Error', message: 'The contact has no email address.' }];
    const MISSING_FIELD = [
        {
            level: 'Error',
            message:
                'The email could not be built: it uses the field {{field}}, which the data extension does not have.',
            parameters: [{ key: 'field', value: 'FirstName' }],
        },
    ];
    // a message as the history writes it into a file: one text, its parts after "Message:"
    const SUPPRESSED =
        'Type:Send;Level:Error;ErrorCode:9;Message:The email address is on the suppression list {list}.;Parameters:[list=Demo Suppression List]';
    // the failed sends: how many hours ago, whose, which email, why
    const FAILED = [
        [3, 'DEMO-1042', 'welcome', INVALID],
        [9, 'DEMO-1038', 'reminder', MISSING_FIELD],
        [20, 'DEMO-1031', 'welcome', NO_ADDRESS],
        [2 * 24 + 5, 'DEMO-1019', 'reminder', MISSING_FIELD],
        [3 * 24 + 2, 'DEMO-1007', 'welcome', SUPPRESSED],
        [5 * 24 + 7, 'DEMO-0996', 'welcome', INVALID],
        [9 * 24 + 1, 'DEMO-0981', 'reminder', NO_ADDRESS],
        [14 * 24 + 6, 'DEMO-0964', 'welcome', INVALID],
        [19 * 24 + 3, 'DEMO-0952', 'reminder', SUPPRESSED],
        [23 * 24 + 8, 'DEMO-0940', 'welcome', NO_ADDRESS],
        [27 * 24 + 4, 'DEMO-0927', 'reminder', INVALID],
    ].map(([hours, contactKey, activity, messages], index) => ({
        // the contact's id, as in the history: not the row's
        id: `5a0c${String(index).padStart(4, '0')}-1d2e-4f30-8a41-b5c6d7e8f9a0`,
        definitionId: JOURNEY.definitionId,
        contactKey,
        ...ACTIVITIES[activity],
        activityType: 'EMAILV2',
        status: 'Failed',
        transactionTime: new RealDate(NOW - hours * HOUR - index * 61_000).toISOString(),
        message: '',
        result: { messages },
    }));
    // with ?partial, the history says there are more than it hands out
    const MISSING = 3;

    /**
     * Answers the search of the journey history like Marketing Cloud: the failed email sends of
     * the version in the period, newest first, one page of them.
     *
     * @param {URL} address the address, with the page and its size
     * @param {{start: string, end: string, definitionIds: string[], statuses: string[], activityTypes: string[]}} search the body
     * @returns {{count: number, page: number, pageSize: number, items: object[]}} the page
     */
    function history(address, search) {
        const page = Number(address.searchParams.get('$page'));
        const size = Number(address.searchParams.get('$pageSize'));
        const from = Date.parse(search.start);
        const to = Date.parse(search.end);
        const found = FAILED.filter(
            (row) =>
                search.definitionIds.includes(row.definitionId) &&
                search.statuses.includes(row.status) &&
                search.activityTypes.includes(row.activityType) &&
                Date.parse(row.transactionTime) >= from &&
                Date.parse(row.transactionTime) <= to,
        );
        return {
            count: found.length + (isPartial ? MISSING : 0),
            page,
            pageSize: size,
            items: found.slice((page - 1) * size, page * size),
        };
    }

    const passOn = fetch;
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- the extension's scripts ask the page's fetch
    globalThis.fetch = async (url, options) => {
        const address = new URL(url, location.href);
        if (address.pathname === USER) {
            return Response.json({
                timeZone: { key: 'GMT Standard Time', name: '(GMT) London' },
                locale: 'en-GB',
            });
        }
        if (address.pathname === SEARCH && options?.method === 'POST') {
            return Response.json(history(address, JSON.parse(options.body)));
        }
        return passOn(url, options);
    };

    // the requests of the page to Marketing Cloud, answered here instead of being sent; the built
    // script of the page's own world wraps these, as it wraps the browser's own
    const opened = new WeakMap();
    const { open, send } = XMLHttpRequest.prototype;
    XMLHttpRequest.prototype.open = new Proxy(open, {
        apply: (real, request, parameters) => {
            opened.set(request, new URL(String(parameters[1]), location.href));
            return Reflect.apply(real, request, parameters);
        },
    });
    XMLHttpRequest.prototype.send = new Proxy(send, {
        apply: (real, request, parameters) => {
            const address = opened.get(request);
            if (address?.pathname !== `${INTERACTIONS}/${JOURNEY.id}`) {
                return Reflect.apply(real, request, parameters);
            }
            const text = JSON.stringify(JOURNEY);
            const answered = { readyState: 4, status: 200, responseText: text, response: text };
            for (const [name, value] of Object.entries(answered)) {
                Object.defineProperty(request, name, { value });
            }
            setTimeout(() => {
                request.dispatchEvent(new Event('readystatechange'));
                request.dispatchEvent(new ProgressEvent('load'));
                request.dispatchEvent(new ProgressEvent('loadend'));
            }, 0);
            return undefined;
        },
    });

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
     * Builds an entry of the journey's details.
     *
     * @param {string} title what the entry is
     * @param {string} value what it says
     * @param {string} [className] classes besides those of an entry
     * @returns {HTMLLIElement} the entry
     */
    function detail(title, value, className = '') {
        const entry = element('li', `slds-page-header__detail-block ${className}`);
        entry.append(
            element('p', 'slds-text-title slds-truncate slds-m-bottom_xx-small', title),
            element('p', 'slds-text-body_regular', value),
        );
        return entry;
    }

    /**
     * Shows the running journey: its header with the toolbar, the row of its details and the
     * canvas with its activities.
     */
    function showJourney() {
        const app = document.querySelector('#app');
        const header = element('header', 'demo-journey-header');
        const title = element('div', 'demo-journey-title');
        const editor = element('div', 'name-editor');
        editor.append(element('div', 'readonly-text', JOURNEY.name));
        const naming = element('div', 'demo-journey-naming');
        naming.append(element('p', 'demo-journey-kind', 'Multi-Step Journey · Running'), editor);
        const toggle = element('span', 'toggle-detail-icon');
        toggle.setAttribute('aria-label', 'Show details');
        title.append(element('span', 'demo-journey-icon'), naming, toggle);
        const controls = element('div', 'demo-journey-controls');
        for (const [label, className] of [
            ['Health', 'control-health'],
            ['Stop', 'control-stop'],
            ['New Version', 'control-new-version demo-button-brand'],
        ]) {
            const button = element('button', `demo-button ${className}`, label);
            button.type = 'button';
            controls.append(button);
        }
        header.append(title, controls);
        const row = element('ul', 'slds-page-header__detail-row');
        row.append(
            detail('Description', 'Welcomes new demo subscribers', 'description-block'),
            detail('Status', 'Running'),
            detail('Version', String(JOURNEY.version)),
            detail('Entry Source', 'API Event'),
        );
        toggle.addEventListener('click', () => row.classList.toggle('detail-visible'));
        const canvas = element('div', 'demo-journey-canvas demo-failed-canvas');
        for (const [kind, name] of [
            ['entry', 'Demo Signup Event'],
            ['email', ACTIVITIES.welcome.activityName],
            ['wait', 'Wait 2 days'],
            ['email', ACTIVITIES.reminder.activityName],
            ['exit', 'Exit'],
        ]) {
            const step = element('div', `demo-failed-step demo-failed-step--${kind}`);
            step.append(element('span', 'demo-failed-step-icon'), element('span', '', name));
            canvas.append(step);
        }
        app.replaceChildren(header, row, canvas);
    }

    /**
     * Asks for the journey version of the address, as Journey Builder does when it opens one.
     */
    function readJourney() {
        const request = new XMLHttpRequest();
        request.open('GET', `${INTERACTIONS}/${JOURNEY.id}?versionNumber=${JOURNEY.version}`);
        request.setRequestHeader('Accept', 'application/json');
        request.setRequestHeader('X-CSRF-Token', 'demo-made-up-token');
        request.send();
    }

    document.addEventListener('DOMContentLoaded', () => {
        if (!location.hash) {
            location.hash = `#${JOURNEY.id}/${JOURNEY.version}`;
        }
        showJourney();
        readJourney();
    });
})();
