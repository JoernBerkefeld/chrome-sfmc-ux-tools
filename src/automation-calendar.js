/*
 * SFMC UX Tools — Automation Studio shows when one automation runs, on that automation's page.
 * It has no view of all schedules together. This adds one: a calendar with a day, a week and a
 * month view that shows the planned runs of every automation with an active schedule of the
 * business unit, like meetings.
 *
 * It runs on the Marketing Cloud page and opens when the button "Calendar" in Automation Studio
 * (automation-schedule.js, in the app's frame) asks for it. It reads through the page's own
 * address of Marketing Cloud's API, with the session of the page: the user (for the time zone),
 * the list of automations and each scheduled automation, once per opening of the page unless
 * "Read again" is clicked. It reads only.
 *
 * The runs are the ones each schedule's rule plans (automation-schedule-rule.js). A schedule whose
 * rule or time zone is not understood is not drawn but named below the calendar.
 */
(() => {
    'use strict';

    const zones = globalThis.sfmcUxToolsAutomationZones;
    const rules = globalThis.sfmcUxToolsAutomationRule;
    const loader = globalThis.sfmcUxToolsAutomationLoad;
    const stack = /^mc\.([a-z\d]+)\.exacttarget\.com$/.exec(location.hostname)?.[1];
    if (!stack || window.top !== globalThis) {
        return;
    }
    const MADE_BY = 'SFMC UX Tools';
    const APP = `https://mc.${stack}.marketingcloudapps.com`;
    const APP_PATH = '/AutomationStudioFuel3';
    const API = '/cloud/fuelapi/legacy/v1/beta/';
    const USER = 'organization/user/@me';
    const OPEN = 'sfmc-ux-tools:automation-calendar:open';
    const SHOW = 'sfmc-ux-tools:automation-calendar:show';
    const NAME = 'sfmc-ux-tools-calendar';
    const TITLE = 'Automation calendar';
    const ACTIVE = 'active';
    const PAUSED = 'paused';
    const BROWSER_ZONE = "your browser's time zone";
    // marks an automation that runs more often than once an hour
    const OFTEN_MARK = '⚠ ';
    const OFTEN_NOTE =
        'Runs more often than once an hour. That can use up the automation runs of the account quickly.';
    const DAY = 86_400_000;
    const HOURS_OF_DAY = 24;
    const MINUTES_OF_HOUR = 60;
    const SECONDS_OF_MINUTE = 60;
    const DAYS_OF_WEEK = 7;
    const WHOLE = 100;
    // a full turn of the colour wheel, and the number each character of an id is multiplied in
    // with: a prime, so that ids that differ little get colours that differ much
    const HUES = 360;
    const SPREAD = 31;
    // the day and week views, in pixels: the height of an hour and of a line of text. A run is
    // drawn one line high, which is the smallest block that can be read
    const HOUR_HEIGHT = 44;
    const LINE_HEIGHT = 18;
    // the time a block of one line covers at that scale
    const BLOCK = (LINE_HEIGHT / HOUR_HEIGHT) * (DAY / HOURS_OF_DAY);
    const VIEWS = new Map([
        ['day', 'Day'],
        ['week', 'Week'],
        ['month', 'Month'],
    ]);
    // without a locale of the user, dates are written as Automation Studio writes them
    const OWN_LOCALE = 'en-US';
    // dates are calculated as days since 1970 and written as if they were UTC
    const TITLES = {
        day: { weekday: 'short', month: 'short', day: 'numeric' },
        week: { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' },
        longDay: { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' },
        month: { month: 'long', year: 'numeric' },
        weekday: { weekday: 'short' },
    };

    let dialog;
    let body;
    let note;
    let range;
    let below;
    let dateField;
    let viewButtons;
    let view = 'week';
    // the day the calendar is at, in days since 1970
    let anchor;
    // what was read: the automations, and the zone the times are shown in
    let data;
    let shown;
    // counts the readings, so that a late answer of an earlier one is dropped
    let reading = 0;

    /**
     * Creates an element of the calendar.
     *
     * @param {string} tag its tag
     * @param {string} [part] the part of the calendar it is, for its class
     * @param {string} [content] its text
     * @returns {HTMLElement} the element
     */
    function make(tag, part, content) {
        const element = document.createElement(tag);
        if (part) {
            element.className = `${NAME}-${part}`;
        }
        if (content !== undefined) {
            element.textContent = content;
        }
        return element;
    }

    /**
     * Creates a button of the calendar.
     *
     * @param {string} part the part of the calendar it is, for its class
     * @param {string} content its text
     * @param {string} title its mouse-over
     * @param {() => void} act what a click does
     * @returns {HTMLButtonElement} the button
     */
    function button(part, content, title, act) {
        const element = make('button', part, content);
        element.type = 'button';
        element.title = title;
        element.addEventListener('click', act);
        return element;
    }

    /**
     * The colour of an automation: calculated from its id, so that an automation has the same
     * colour in every view, on every day and for every user, without anything being stored.
     *
     * @param {string} id the automation's id
     * @returns {number} a hue of the colour wheel, from 0 to 359
     */
    function hueOf(id) {
        let hue = 0;
        for (const character of id) {
            hue = (hue * SPREAD + character.codePointAt(0)) % HUES;
        }
        return hue;
    }

    /**
     * Creates the button of a run or of the runs of a day, in the colour of its automation.
     *
     * @param {string} part the part of the calendar it is, for its class
     * @param {string} content its text
     * @param {string} title its mouse-over
     * @param {{id: string}} automation the automation it opens
     * @returns {HTMLButtonElement} the button
     */
    function runButton(part, content, title, automation) {
        const element = button(part, content, title, () => openAutomation(automation.id));
        element.style.setProperty(`--${NAME}-hue`, String(hueOf(automation.id)));
        return element;
    }

    /**
     * Asks Marketing Cloud's API through the page's own address for it.
     *
     * @param {string} path what follows the address of the API
     * @returns {Promise.<object|undefined>} the answer; nothing if there is none
     */
    async function ask(path) {
        try {
            const response = await fetch(API + path, { headers: { Accept: 'application/json' } });
            return response.ok ? await response.json() : undefined;
        } catch {
            // no answer: the calendar says that it could not read
        }
    }

    /**
     * Writes a day in the way of the user's locale.
     *
     * @param {string} kind which of the titles
     * @param {number} day the day
     * @param {number} [until] a later day, for a span of days
     * @returns {string} for example "Mon, Dec 14", or "Mon 14 Dec" for "en-GB"
     */
    function dayText(kind, day, until) {
        const format = new Intl.DateTimeFormat(shown.locale ?? OWN_LOCALE, {
            timeZone: 'UTC',
            ...TITLES[kind],
        });
        return until === undefined
            ? format.format(day * DAY)
            : format.formatRange(day * DAY, until * DAY);
    }

    /**
     * The number of a day: days since 1970 of a date.
     *
     * @param {{year: number, month: number, day: number}} date the date; month from 1
     * @returns {number} its number
     */
    const dayNumber = ({ year, month, day }) => Date.UTC(year, month - 1, day) / DAY;

    /**
     * The date of a day number.
     *
     * @param {number} day the day
     * @returns {{year: number, month: number, day: number}} its date; month from 1
     */
    function dateOf(day) {
        const at = new Date(day * DAY);
        return { year: at.getUTCFullYear(), month: at.getUTCMonth() + 1, day: at.getUTCDate() };
    }

    /**
     * The moment a day begins in the zone the times are shown in.
     *
     * @param {number} day the day
     * @returns {number} the point in time
     */
    const startOf = (day) =>
        zones.instant({ ...dateOf(day), hour: 0, minute: 0, second: 0 }, shown.zone);

    /**
     * The day it is in the zone the times are shown in.
     *
     * @returns {number} the day
     */
    const today = () => dayNumber(zones.wall(Date.now(), shown.zone));

    /**
     * The day of the week of a day, from Monday.
     *
     * @param {number} day the day
     * @returns {number} 0 for Monday to 6 for Sunday
     */
    const weekdayOf = (day) => (((day + 3) % DAYS_OF_WEEK) + DAYS_OF_WEEK) % DAYS_OF_WEEK;

    /**
     * The first day of the month a day is in, and of the month after it.
     *
     * @param {number} day the day
     * @returns {number[]} the two days
     */
    function monthOf(day) {
        const { year, month } = dateOf(day);
        return [dayNumber({ year, month, day: 1 }), dayNumber({ year, month: month + 1, day: 1 })];
    }

    /**
     * The days the view shows.
     *
     * @returns {{first: number, after: number}} the first day, and the day after the last
     */
    function span() {
        if (view === 'day') {
            return { first: anchor, after: anchor + 1 };
        }
        if (view === 'week') {
            const first = anchor - weekdayOf(anchor);
            return { first, after: first + DAYS_OF_WEEK };
        }
        // whole weeks around the month
        const [start, next] = monthOf(anchor);
        return {
            first: start - weekdayOf(start),
            after: next + ((DAYS_OF_WEEK - weekdayOf(next)) % DAYS_OF_WEEK),
        };
    }

    /**
     * What the view shows, in words.
     *
     * @returns {string} for example "December 2026"
     */
    function spanTitle() {
        if (view === 'day') {
            return dayText('longDay', anchor);
        }
        if (view === 'month') {
            return dayText('month', anchor);
        }
        const { first, after } = span();
        return dayText('week', first, after - 1);
    }

    /**
     * Moves the calendar by one view: a day, a week or a month.
     *
     * @param {number} direction 1 for later, -1 for earlier
     */
    function move(direction) {
        if (view === 'month') {
            const { year, month } = dateOf(anchor);
            anchor = dayNumber({ year, month: month + direction, day: 1 });
        } else {
            anchor += direction * (view === 'week' ? DAYS_OF_WEEK : 1);
        }
        render();
    }

    /**
     * Shows one day.
     *
     * @param {number} day the day
     */
    function showDay(day) {
        anchor = day;
        view = 'day';
        render();
    }

    /**
     * Opens an automation in Automation Studio and closes the calendar.
     *
     * @param {string} id the automation
     */
    function openAutomation(id) {
        const frame = [...document.querySelectorAll('iframe')].find((candidate) =>
            candidate.src.startsWith(APP + APP_PATH),
        );
        frame?.contentWindow.postMessage({ type: SHOW, id }, APP);
        dialog.close();
    }

    /**
     * The automations whose runs are drawn, each with its runs in the view and its mouse-over.
     *
     * @param {number} from the moment the view begins
     * @param {number} to the moment it ends
     * @returns {{automation: object, times: number[], words: string, hover: string}[]} the automations that have a run in the view
     */
    function planned(from, to) {
        const context = { zones, ...shown, now: Date.now() };
        const found = [];
        for (const automation of data.automations) {
            const schedule = automation.scheduleObject;
            const times =
                schedule.scheduleStatus === ACTIVE && rules.runs(schedule, { zones, from, to });
            if (!times?.length) {
                continue;
            }
            const line = rules.describe(automation, context);
            const rule = rules.parse(schedule.iCalRecur);
            const isOften = rules.isSubHourly(rule);
            found.push({
                automation,
                times,
                // the name as the runs show it
                label: (isOften ? OFTEN_MARK : '') + automation.name,
                words: rules.cadence(rule),
                hover: [
                    automation.name,
                    ...(isOften ? [OFTEN_MARK + OFTEN_NOTE] : []),
                    line.text,
                    'Click to open the automation.',
                ].join('\n'),
            });
        }
        return found;
    }

    /**
     * Where a moment is in the column of its day.
     *
     * @param {number} time the point in time
     * @returns {number} the part of the day before it, in percent
     */
    function place(time) {
        const { hour, minute, second } = zones.wall(time, shown.zone);
        const minutes = hour * MINUTES_OF_HOUR + minute + second / SECONDS_OF_MINUTE;
        return (minutes / (HOURS_OF_DAY * MINUTES_OF_HOUR)) * WHOLE;
    }

    /**
     * The blocks of one day: each run one line high. Runs of one automation that follow each
     * other so closely that their blocks would touch are one block from the first to the last,
     * which is drawn striped: it stands for many runs, not for one long one.
     *
     * @param {{automation: object, times: number[], label: string, words: string, hover: string}[]} plans the automations with their runs of the day
     * @param {number} to the moment the day ends
     * @returns {{automation: object, label: string, start: number, top: number, end: number, count: number, words: string, hover: string, lane: number}[]} the blocks, in order, each with its first run, the moments it is drawn from and to, how many runs it stands for, and the lane it is drawn in
     */
    function blocksOf(plans, to) {
        const blocks = [];
        for (const { automation, times, label, words, hover } of plans) {
            let open;
            for (const time of times) {
                // a run late in the evening is drawn a line above the end of the day
                const top = Math.min(time, to - BLOCK);
                if (open && top <= open.end) {
                    open.end = top + BLOCK;
                    open.count++;
                    continue;
                }
                open = { automation, label, start: time, top, end: top + BLOCK, count: 1 };
                blocks.push(Object.assign(open, { words, hover }));
            }
        }
        blocks.sort((a, b) => a.top - b.top || a.automation.name.localeCompare(b.automation.name));
        // side by side where they would cover each other: each in the first lane that is free
        const lanes = [];
        for (const block of blocks) {
            const free = lanes.findIndex((end) => end <= block.top);
            block.lane = free === -1 ? lanes.length : free;
            lanes[block.lane] = block.end;
        }
        return blocks;
    }

    /**
     * Builds the day or week view: a column per day with an hour grid, the runs as blocks.
     *
     * @returns {HTMLElement} the view
     */
    function timeGrid() {
        const { first, after } = span();
        const plans = planned(startOf(first), startOf(after));
        const grid = make('div', 'time');
        const head = make('div', 'days');
        head.append(make('span', 'corner'));
        const scroll = make('div', 'scroll');
        const hours = make('div', 'hours');
        for (let hour = 0; hour < HOURS_OF_DAY; hour++) {
            const half = HOURS_OF_DAY / 2;
            hours.append(
                make(
                    'span',
                    'hour',
                    shown.is24Hour
                        ? `${String(hour).padStart(2, '0')}:00`
                        : `${hour % half || half} ${hour < half ? 'AM' : 'PM'}`,
                ),
            );
        }
        scroll.append(hours);
        let firstTop;
        for (let day = first; day < after; day++) {
            const title = button('day-title', dayText('day', day), 'Shows this day', () =>
                showDay(day),
            );
            title.classList.toggle(`${NAME}-is-today`, day === today());
            head.append(title);
            const from = startOf(day);
            const to = startOf(day + 1);
            const column = make('div', 'column');
            const onDay = plans
                .map((plan) => ({
                    ...plan,
                    times: plan.times.filter((time) => time >= from && time < to),
                }))
                .filter(({ times }) => times.length);
            const blocks = blocksOf(onDay, to);
            const lanes = Math.max(0, ...blocks.map(({ lane }) => lane)) + 1;
            for (const block of blocks) {
                const { automation, start, end, count } = block;
                const time = zones.timeOfDay(start, shown.zone, shown.locale);
                const item = runButton(
                    'block',
                    count === 1
                        ? `${time} ${block.label}`
                        : `${block.label} · ${block.words} (${count}×)`,
                    block.hover,
                    automation,
                );
                item.classList.toggle(`${NAME}-is-many`, count > 1);
                // by what the clocks show, so that a day with a clock change keeps its hour lines
                const top = place(block.top);
                item.style.top = `${top}%`;
                item.style.height = `${(end < to ? place(end) : WHOLE) - top}%`;
                item.style.left = `${(block.lane / lanes) * WHOLE}%`;
                item.style.width = `${WHOLE / lanes}%`;
                column.append(item);
                // a block of many runs covers much of the day: it does not say where to look
                if (count === 1) {
                    firstTop = Math.min(firstTop ?? top, top);
                }
            }
            scroll.append(column);
        }
        grid.style.setProperty(`--${NAME}-hour`, `${HOUR_HEIGHT}px`);
        grid.append(head, scroll);
        // the first run of the view is in sight, with an hour above it
        grid.dataset.firstTop = String(firstTop ?? 0);
        return grid;
    }

    /**
     * Builds the month view: a cell per day, the runs as lines; several runs of one automation
     * on a day are one line that says how many.
     *
     * @returns {HTMLElement} the view
     */
    function monthGrid() {
        const { first, after } = span();
        const plans = planned(startOf(first), startOf(after));
        const [monthStart, nextMonth] = monthOf(anchor);
        const grid = make('div', 'month');
        for (let day = first; day < first + DAYS_OF_WEEK; day++) {
            grid.append(make('span', 'weekday', dayText('weekday', day)));
        }
        for (let day = first; day < after; day++) {
            const cell = make('div', 'cell');
            cell.classList.toggle(`${NAME}-is-other`, day < monthStart || day >= nextMonth);
            cell.classList.toggle(`${NAME}-is-today`, day === today());
            const { day: number } = dateOf(day);
            cell.append(button('day-number', String(number), 'Shows this day', () => showDay(day)));
            const from = startOf(day);
            const to = startOf(day + 1);
            const lines = [];
            for (const { automation, times, label, hover } of plans) {
                const onDay = times.filter((time) => time >= from && time < to);
                if (onDay.length) {
                    lines.push({ automation, label, hover, start: onDay[0], count: onDay.length });
                }
            }
            lines.sort(
                (a, b) => a.start - b.start || a.automation.name.localeCompare(b.automation.name),
            );
            for (const { automation, label, hover, start, count } of lines) {
                cell.append(
                    runButton(
                        'chip',
                        count === 1
                            ? `${zones.timeOfDay(start, shown.zone, shown.locale)} ${label}`
                            : `${count}× ${label}`,
                        hover,
                        automation,
                    ),
                );
            }
            grid.append(cell);
        }
        return grid;
    }

    /**
     * Says below the calendar which zone the times are in and which schedules are not drawn.
     */
    function renderBelow() {
        const paused = [];
        const unclear = [];
        const often = [];
        let active = 0;
        for (const { name, scheduleObject } of data.automations) {
            if (scheduleObject.scheduleStatus === PAUSED) {
                paused.push(name);
            } else if (scheduleObject.scheduleStatus === ACTIVE) {
                const isClear = rules.runs(scheduleObject, { zones, from: 0, to: 0 });
                active += isClear ? 1 : 0;
                if (isClear && rules.isSubHourly(rules.parse(scheduleObject.iCalRecur))) {
                    often.push(name);
                }
                if (!isClear) {
                    unclear.push(name);
                }
            }
        }
        const lines = [
            `${active} of ${data.total} automations have an active schedule that is drawn. Times are in ${shown.zoneLabel}.`,
            often.length &&
                `${OFTEN_MARK}Run more often than once an hour (${often.length}): ${often.join(', ')}. They can use up the automation runs of the account quickly.`,
            paused.length && `Paused, not drawn (${paused.length}): ${paused.join(', ')}`,
            unclear.length &&
                `Schedule or time zone not understood, not drawn (${unclear.length}): ${unclear.join(', ')}`,
            data.unread.length &&
                `Could not be read (${data.unread.length}): ${data.unread.join(', ')}`,
        ];
        below.replaceChildren(...lines.filter(Boolean).map((line) => make('p', 'line', line)));
    }

    /**
     * Draws the view the calendar is at.
     */
    function render() {
        if (!data) {
            return;
        }
        range.textContent = spanTitle();
        const { year, month, day } = dateOf(anchor);
        dateField.value = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        for (const [id, item] of viewButtons) {
            item.setAttribute('aria-pressed', String(id === view));
        }
        const grid = view === 'month' ? monthGrid() : timeGrid();
        body.replaceChildren(grid);
        const scroll = grid.querySelector(`.${NAME}-scroll`);
        if (scroll) {
            const top = (Number(grid.dataset.firstTop) / WHOLE) * HOURS_OF_DAY * HOUR_HEIGHT;
            scroll.scrollTop = Math.max(0, top - HOUR_HEIGHT);
        }
        renderBelow();
    }

    /**
     * Reads the automations and draws them.
     */
    async function read() {
        const mine = ++reading;
        data = undefined;
        body.replaceChildren();
        below.replaceChildren();
        note.textContent = 'Reading the automations of this business unit …';
        const [user, result] = await Promise.all([
            ask(USER),
            loader.load(ask, (done, of) => {
                if (mine === reading) {
                    note.textContent = `Reading the scheduled automations: ${done} of ${of}`;
                }
            }),
        ]);
        if (mine !== reading) {
            return;
        }
        if (!result) {
            note.textContent =
                'The automations could not be read. Your session may have ended: reload the page and try again.';
            return;
        }
        const zone = zones.zoneOf(user?.timeZone?.key);
        shown = zone
            ? { zone, zoneLabel: user.timeZone.name ?? user.timeZone.key }
            : {
                  zone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
                  zoneLabel: BROWSER_ZONE,
              };
        // dates and times are written in the way of the user's own setting in Marketing Cloud
        shown.locale = zones.localeOf(user?.locale);
        shown.is24Hour = zones.is24Hour(user?.locale);
        data = result;
        anchor ??= today();
        note.textContent = '';
        render();
    }

    /**
     * Builds the calendar once.
     */
    function build() {
        dialog = make('dialog', 'panel');
        dialog.setAttribute('aria-label', TITLE);
        const head = make('header', 'head');
        const madeBy = make('span', 'made-by', MADE_BY);
        const icon = make('span', 'icon');
        icon.title = `${MADE_BY}: added this calendar. It shows the planned runs of every automation of this business unit that has an active schedule. It reads only.`;
        madeBy.prepend(icon);
        const close = button('close', '×', 'Close', () => dialog.close());
        close.setAttribute('aria-label', 'Close');
        head.append(make('h2', undefined, TITLE), madeBy, close);
        const bar = make('div', 'bar');
        range = make('strong', 'range');
        dateField = make('input', 'date');
        dateField.type = 'date';
        dateField.title = 'Go to a date';
        dateField.setAttribute('aria-label', 'Go to a date');
        dateField.addEventListener('change', () => {
            const [year, month, day] = dateField.value.split('-').map(Number);
            if (!(data && year && month && day)) {
                return;
            }

            anchor = dayNumber({ year, month, day });
            render();
        });
        const views = make('span', 'views');
        viewButtons = new Map();
        for (const [id, title] of VIEWS) {
            const item = button('view', title, `Shows one ${id}`, () => {
                view = id;
                render();
            });
            viewButtons.set(id, item);
            views.append(item);
        }
        bar.append(
            button('step', '‹', 'Earlier', () => data && move(-1)),
            button('step', 'Today', 'Goes to today', () => {
                if (!data) {
                    return;
                }

                anchor = today();
                render();
            }),
            button('step', '›', 'Later', () => data && move(1)),
            range,
            dateField,
            views,
            button('step', 'Read again', 'Reads the automations and their schedules again', read),
        );
        note = make('p', 'note');
        // read out by a screen reader when it changes: that it is reading, or why nothing shows
        note.setAttribute('role', 'status');
        body = make('div', 'body');
        below = make('div', 'below');
        dialog.append(head, bar, note, body, below);
        document.body.append(dialog);
    }

    /**
     * Opens the calendar; what was read stays until the page is left or it is read again.
     */
    function open() {
        if (!dialog) {
            build();
        }
        if (!dialog.open) {
            dialog.showModal();
        }
        if (data) {
            render();
        } else {
            read();
        }
    }

    // only Automation Studio of the same stack opens the calendar
    window.addEventListener('message', (event) => {
        if (event.origin === APP && event.data?.type === OPEN) {
            open();
        }
    });
})();
