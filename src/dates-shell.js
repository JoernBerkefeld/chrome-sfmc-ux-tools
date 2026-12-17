/*
 * SFMC UX Tools — tells the frames of Marketing Cloud's apps the time zone and the locale of the
 * signed-in user, so that dates-show.js can write dates accordingly. It runs on the Marketing Cloud
 * page, where "organization/user/@me" was seen to answer, and asks it once while the page is open.
 *
 * Only frames of Marketing Cloud's own hosts of the same stack get an answer.
 */
(() => {
    'use strict';

    const stack = /^mc\.([a-z\d]+)\.exacttarget\.com$/.exec(location.hostname)?.[1];
    if (!stack) {
        return;
    }
    const USER = '/cloud/fuelapi/legacy/v1/beta/organization/user/@me';
    const USER_MESSAGE = 'sfmc-ux-tools:dates:user';
    const APP = new RegExp(
        String.raw`^https://(?:[\w-]+\.${stack}\.marketingcloudapps|members\.${stack}\.exacttarget)\.com$`,
    );
    let asked;

    /**
     * Reads the signed-in user. It never throws.
     *
     * @returns {Promise.<{timeZone: {key?: string}, locale?: string, utcOffset?: string}|undefined>} what dates are written by; nothing if there is no answer
     */
    async function read() {
        try {
            const response = await fetch(USER, { headers: { Accept: 'application/json' } });
            if (response.ok) {
                const { timeZone, locale, utcOffset } = await response.json();
                return { timeZone: { key: timeZone?.key }, locale, utcOffset };
            }
        } catch {
            // no answer: the next frame asks again
        }
        asked = undefined;
    }

    addEventListener('message', async (event) => {
        const { data, origin, source } = event;
        if (data?.type !== USER_MESSAGE || !APP.test(origin)) {
            return;
        }
        asked ??= read();
        source.postMessage({ type: USER_MESSAGE, user: await asked }, origin);
    });
})();
