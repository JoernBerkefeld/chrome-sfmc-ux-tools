/*
 * SFMC UX Tools — demo page of an open data extension in Email Studio: answers what the built
 * script asks the Marketing Cloud page about the data extension, and tells it which view is open,
 * as Email Studio's own page would. Everything below is made up for the pictures of the README.
 */
(() => {
    'use strict';

    const ID = '00000000-0000-4000-8000-000000000010';
    // the type of a data extension synchronized from Salesforce, as Marketing Cloud numbers it
    const SYNCHRONIZED = 911;
    const isSynced = new URLSearchParams(location.search).get('kind') === 'synced';
    // what the Marketing Cloud page reads of the data extension: a retention that deletes rows one
    // by one after six months and starts again on import, or the type of a synchronized one
    const ANSWER = isSynced
        ? { type: SYNCHRONIZED }
        : { type: 1, retention: { kind: 'rows', length: 6, unit: 5, isReset: true } };

    globalThis.chrome.runtime.sendMessage = async () => ANSWER;

    addEventListener('DOMContentLoaded', () => {
        if (!isSynced) {
            return;
        }
        document.querySelector('.demo-de-name').textContent = 'Contact_Salesforce';
        document.querySelector('.demo-de-key').textContent = 'Contact_Salesforce';
        document.querySelector('.demo-de-description').textContent =
            'Contacts synchronized from the demo Salesforce org';
        document.querySelector('.demo-used-for-sending .carb-box-text').textContent = 'No';
        document.querySelector('.demo-used-for-sending .carb-list-box:last-child').remove();
    });
    // what Email Studio's page tells once the data extension is open, after the scripts are there
    addEventListener('load', () => {
        document.dispatchEvent(
            new CustomEvent('sfmc-ux-tools:email-studio:state', { detail: `de-pages/de/${ID}` }),
        );
    });
})();
