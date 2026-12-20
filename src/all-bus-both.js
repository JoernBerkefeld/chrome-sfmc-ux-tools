/*
 * SFMC UX Tools — the one run that reads the business rules and the Security Settings of all
 * business units, for the panel "Business Rules & Settings" (business-rules.js). Read only:
 * nothing is changed in any business unit.
 *
 * The run of all-bus-run.js switches this tab to each business unit the user has access to, once,
 * and reads both there at the same time: the business rules through the page (business-rules.js),
 * the Security Settings through a hidden frame (security-settings-all.js). A business unit fails
 * as a whole only when both reads fail; when one fails, its tab says that business unit was not
 * read, and the other tab keeps what was read.
 *
 * At the end, each part is kept as its own comparison, in the tab's session storage, in the shape
 * its tab shows (business-rules-all.js, security-settings-all.js), until the browser tab is
 * closed. Nothing is kept anywhere else.
 */
(() => {
    'use strict';

    const shared = globalThis.sfmcUxToolsBusinessRules;
    const engine = globalThis.sfmcUxToolsAllBus;
    // the kind of the run (all-bus-run.js), and where the run is kept, in the tab's session storage
    const KIND = 'both';
    const RUN = 'sfmcUxToolsCompareRun';
    // the texts in the language of the user, from text.js; English without it
    const { t, ready } = globalThis.sfmcUxToolsText ?? {
        t: (english) => english,
        ready: Promise.resolve(),
    };
    // what one run reads: each part, where its comparison is kept, its tab, and how it is read
    const PARTS = [
        {
            id: 'rules',
            key: 'sfmcUxToolsRulesCompared',
            view: () => globalThis.sfmcUxToolsBusinessRulesAll,
            read: () => shared.ask(),
        },
        {
            id: 'security',
            key: 'sfmcUxToolsSecurityCompared',
            view: () => globalThis.sfmcUxToolsSecuritySettingsAll,
            read: () => {
                const view = globalThis.sfmcUxToolsSecuritySettingsAll;
                if (!view) {
                    throw new Error(
                        t('SFMC UX Tools cannot read the Security Settings on this page.'),
                    );
                }
                return view.read();
            },
        },
    ];

    // the tab of the panel the start of the run was opened from
    let from = 'one';

    /**
     * Reads the business rules and the Security Settings of the business unit the session is in,
     * at the same time.
     *
     * @returns {Promise.<{rules?: object[], security?: object, errors: object}>} what was read, and
     * why a part could not be read, by part; an error with both reasons when neither was read
     */
    async function read() {
        const outcomes = await Promise.allSettled(PARTS.map(async (part) => part.read()));
        const data = {};
        const errors = {};
        for (const [index, outcome] of outcomes.entries()) {
            const { id } = PARTS[index];
            if (outcome.status === 'fulfilled') {
                data[id] = outcome.value;
            } else {
                errors[id] = String(outcome.reason?.message ?? outcome.reason);
            }
        }
        if (Object.keys(data).length === 0) {
            const failure = new Error([...new Set(Object.values(errors))].join(' '));
            failure.parts = errors;
            throw failure;
        }
        return { ...data, errors };
    }

    /**
     * Keeps what was read in one business unit in the run: the values of the rules (each
     * description once), the settings, and why a part could not be read.
     *
     * @param {object} run the run
     * @param {string} mid the MID of the business unit
     * @param {{rules?: object[], security?: object, errors?: object}} data what was read
     */
    function store(run, mid, data) {
        run.extra.from ??= from;
        run.extra.descriptions ??= {};
        run.extra.errors ??= [];
        const kept = {};
        if (data.rules) {
            kept.rules = PARTS[0].view().valuesOf(data.rules, run.extra.descriptions);
        }
        if (data.security) {
            kept.security = data.security;
        }
        run.results[mid] = kept;
        if (Object.keys(data.errors ?? {}).length === 0) {
            return;
        }
        const unit = run.units.find((item) => item.mid === mid);
        run.extra.errors.push({ mid, name: unit?.name ?? '', parts: data.errors });
    }

    /**
     * Keeps a comparison in the tab's session storage.
     *
     * @param {string} key where
     * @param {object} value the comparison
     * @returns {boolean} true when it was kept; false when the storage refused it as full
     */
    function isKept(key, value) {
        try {
            sessionStorage.setItem(key, JSON.stringify(value));
            return true;
        } catch {
            return false;
        }
    }

    /**
     * The comparison of one part, in the shape its tab shows.
     *
     * @param {object} result the comparison of the run
     * @param {string} id the part
     * @returns {object} the comparison of the part
     */
    function partOf(result, id) {
        const units = result.units.filter((unit) => result.results[unit.mid]?.[id] !== undefined);
        const failed = [
            ...result.failed.map((item) => ({
                mid: item.mid,
                name: item.name,
                reason: item.parts?.[id] ?? item.reason,
            })),
            ...(result.errors ?? [])
                .filter((item) => item.parts[id] !== undefined)
                .map((item) => ({ mid: item.mid, name: item.name, reason: item.parts[id] })),
        ];
        return {
            at: result.at,
            enterprise: result.enterprise,
            start: result.start,
            units,
            results: Object.fromEntries(
                units.map((unit) => [unit.mid, result.results[unit.mid][id]]),
            ),
            // Marketing Cloud's descriptions only for the rules
            ...(id === 'rules' && { descriptions: result.descriptions ?? {} }),
            failed,
            isHome: result.isHome,
        };
    }

    /**
     * Keeps the comparison of each part in place of the one before; one too large for the tab is
     * said on its tab instead.
     *
     * @param {object} [result] the comparison of the run; nothing when the run was too large
     * @returns {boolean} true when the comparison of any part was kept
     */
    function hasKept(result) {
        // the comparisons before go first, so that they take no room from the new ones
        for (const part of PARTS) {
            sessionStorage.removeItem(part.key);
        }
        let isAnyKept = false;
        for (const part of PARTS) {
            const isSaved = Boolean(result) && isKept(part.key, partOf(result, part.id));
            // a run too large as a whole is told by the engine; a part too large, on its tab
            part.view()?.renew(
                isSaved || !result
                    ? undefined
                    : result.isHome
                      ? t('The tab is back in the business unit you started in.')
                      : engine.notHome(result),
            );
            isAnyKept ||= isSaved;
        }
        return isAnyKept;
    }

    /**
     * Shows, in the panel, what the run does, and warns about the other tabs of Marketing Cloud,
     * with a button to bring each to the front. Nothing switches before "Start".
     *
     * @param {'one'|'all'|'security'} view the tab of the panel it was opened from
     * @param {boolean} [isFromSetup] whether the panel was opened for it by the button on one of
     * Marketing Cloud's own pages
     */
    function prepare(view, isFromSetup = false) {
        from = view;
        const { body, say, unitLine, about, close } = shared.panel();
        // the line on the rules of this business unit does not fit what follows
        unitLine.hidden = true;
        about.hidden = true;
        // in a place of its own: the business units are read first, and an answer that comes after
        // the user went to another tab of the panel must not replace what that one shows
        const place = shared.make('div');
        body.replaceChildren(place);
        engine.prepare(place, KIND, {
            say: (...said) => {
                if (place.isConnected) {
                    say(...said);
                }
            },
            // back to where it was opened from: the Security Settings only while one is kept
            onCancel: () => {
                if (view === 'security' && PARTS[1].view()?.hasComparison()) {
                    shared.open('security');
                } else if (isFromSetup) {
                    close();
                } else {
                    shared.open('one');
                }
            },
        });
    }

    // a read of the open business unit that is under way, and whether one more was asked for
    let refreshing;
    let isAskedAgain = false;
    // a run that just ended read everything: the panel it opens needs no read
    let isJustRead = false;

    /**
     * Reads the business unit the session is in again, and puts what changed into the comparisons
     * kept, each marked with the time. Nothing while a run is under way, while no comparison is
     * kept, or for a business unit that is not in it. A part that could not be read, or only in
     * part, keeps what it had.
     */
    async function refreshOnce() {
        if (engine.hasOwnRun()) {
            return;
        }
        const mid = await engine.currentMid();
        const isIn = (result) => result?.units?.some((unit) => unit.mid === mid);
        if (!mid || PARTS.every((part) => !isIn(engine.loadResult(part.key)))) {
            return;
        }
        let data;
        try {
            data = await read();
        } catch {
            return;
        }
        // the user may have started a run or switched the business unit meanwhile
        if (engine.hasOwnRun() || (await engine.currentMid()) !== mid) {
            return;
        }
        for (const part of PARTS) {
            const result = engine.loadResult(part.key);
            const read = data[part.id];
            const isWhole = read && !read.allowlistError && !read.accountError;
            if (!isWhole || !isIn(result)) {
                continue;
            }
            result.descriptions ??= {};
            const value =
                part.id === 'rules' ? part.view().valuesOf(read, result.descriptions) : read;
            if (JSON.stringify(value) === JSON.stringify(result.results[mid])) {
                continue;
            }
            result.results[mid] = value;
            result.updated = { ...result.updated, [mid]: new Date().toISOString() };
            if (isKept(part.key, result)) {
                shared.redraw(part.id === 'rules' ? 'all' : 'security');
            }
        }
    }

    /**
     * Brings the business unit the session is in up to date in the comparisons kept: one read at
     * a time, and one more after it when asked meanwhile.
     *
     * @returns {Promise.<void>} done when no read is left
     */
    function refresh() {
        if (isJustRead) {
            isJustRead = false;
            return Promise.resolve();
        }
        if (refreshing) {
            isAskedAgain = true;
            return refreshing;
        }
        refreshing = (async () => {
            try {
                do {
                    isAskedAgain = false;
                    await refreshOnce();
                } while (isAskedAgain);
            } finally {
                refreshing = undefined;
            }
        })();
        return refreshing;
    }

    /**
     * Says which business units of a comparison were read again since, and when.
     *
     * @param {object} result the comparison kept
     * @returns {string} the line; empty when none was
     */
    function updatedLine(result) {
        const said = result.units
            .filter((unit) => result.updated?.[unit.mid])
            .map(
                (unit) =>
                    `${unit.name} (${new Date(result.updated[unit.mid]).toLocaleTimeString()})`,
            );
        return said.length
            ? t('Read again since, after a change: {units}.', { units: said.join(', ') })
            : '';
    }

    // what the views use of this script
    // eslint-disable-next-line unicorn/no-global-object-property-assignment -- content scripts of one world share nothing but their global object
    globalThis.sfmcUxToolsAllBusBoth = { prepare, refresh, updatedLine };

    // the run (all-bus-run.js); a run that this tab holds goes on here
    engine.register(KIND, {
        // looked up when they are shown: this script runs before the language is known
        texts: () => ({
            running: t('Comparing the business rules and settings of all business units'),
            about: t(
                'SFMC UX Tools: compares the business rules and settings of all business units.',
            ),
            otherTab: t(
                'Another tab is reading the business rules and settings of all business units.',
            ),
            tooLarge: t(
                'The business rules and the settings of all business units are more than this browser tab can keep, so there is no comparison.',
            ),
            what: t('the business rules and the settings'),
        }),
        keys: { run: RUN },
        read,
        store,
        save: hasKept,
        // the tab the run was started from: the Security Settings, else the business rules
        onFinished: (result) => {
            isJustRead = true;
            shared.open(result.from === 'security' ? 'security' : 'all');
        },
        onStartFailed: (message) => {
            shared.open('one');
            shared.panel().say(message, true);
        },
    });

    // a link to the panel is followed only from here on, when all its tabs have their scripts,
    // and once the language of the user is known: nothing is drawn before
    globalThis.sfmcUxToolsDeepLink?.panels.register('business-rules', async (view) => {
        await ready;
        shared.open(view);
    });
})();
