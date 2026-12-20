/*
 * Reads the translations of the extension's texts: src/lang/<tag>/<area>.json, each a table from
 * the English text to the translated one, and src/lang/<tag>/language.json with the name of the
 * language. A tag is a language ("de"), the baseline, or a language with a region ("fr-CH"), which
 * holds only the texts that differ from its baseline.
 *
 * Used by the build, which ships one merged table per tag, and by the check of the texts.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

// the file of a language folder that is no table
export const LABEL_FILE = 'language.json';

/**
 * Says which language a tag belongs to.
 *
 * @param {string} tag a tag such as "fr-CH" or "de"
 * @returns {string} the language alone, such as "fr" or "de"
 */
export const baselineOf = (tag) => tag.split('-', 1)[0];

/**
 * Reads the language folders.
 *
 * @param {string} directory the folder that holds one folder per tag
 * @returns {Object.<string, {label?: string, areas: Object.<string, Object.<string, string>>}>} per tag its name and its tables by area; empty when the folder does not exist
 */
export function readLanguages(directory) {
    const languages = {};
    if (!existsSync(directory)) {
        return languages;
    }
    const folders = readdirSync(directory, { withFileTypes: true }).filter((entry) =>
        entry.isDirectory(),
    );
    for (const { name: tag } of folders) {
        const areas = {};
        let label;
        const files = readdirSync(path.join(directory, tag)).filter((file) =>
            file.endsWith('.json'),
        );
        for (const file of files) {
            const content = JSON.parse(readFileSync(path.join(directory, tag, file), 'utf8'));
            if (file === LABEL_FILE) {
                ({ label } = content);
            } else {
                areas[path.basename(file, '.json')] = content;
            }
        }
        languages[tag] = { label, areas };
    }
    return languages;
}

/**
 * Merges the tables of each tag into one; a tag with a region gets its baseline below its own.
 *
 * @param {Object.<string, {areas: Object.<string, Object.<string, string>>}>} languages the folders, from readLanguages
 * @returns {Object.<string, Object.<string, string>>} per tag the table that is shipped
 */
export function mergeLanguages(languages) {
    /**
     * Merges the areas of one folder.
     *
     * @param {string} tag the folder
     * @returns {Object.<string, string>} its texts
     */
    const own = (tag) => Object.assign({}, ...Object.values(languages[tag]?.areas ?? {}));
    return Object.fromEntries(
        Object.keys(languages).map((tag) => [tag, { ...own(baselineOf(tag)), ...own(tag) }]),
    );
}
