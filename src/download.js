const path = require('path');
const {
    FiltersDownloader,
    redactErrorCredentials,
    stripUrlCredentials,
} = require('@adguard/filters-downloader');
const { stripErrorCredentials, stripKnownUrlCredentials } = require('./utils');

/**
 * Removes credentials from a known source for logs, headers, and errors.
 *
 * The strict local parser runs first to keep its existing handling of malformed
 * URLs and to scan the path of an absolute URL. The downloader's scheme-less
 * mode then covers local paths and values with path prefixes without running on
 * arbitrary rule text.
 *
 * @param {String} source - URL or local file path of the source.
 * @returns {String} the source without credentials.
 */
function stripSourceCredentials(source) {
    return stripUrlCredentials(stripKnownUrlCredentials(source), true);
}

/**
 * Builds the raw and sanitized forms of a source for error redaction.
 *
 * A source with leading whitespace is a local path for the downloader, which
 * resolves it and collapses the double slash. Include the resolved form too,
 * so an `fs` error path is redacted as well.
 *
 * @param {String} source - URL or local file path of the source.
 * @returns {Array<Array<String>>} pairs of a raw value and its sanitized
 * replacement.
 */
function getSourceReplacements(source) {
    const sanitizedSource = stripSourceCredentials(source);

    if (typeof source !== 'string' || sanitizedSource === source) {
        return [];
    }

    const replacements = [[source, sanitizedSource]];
    const resolvedSource = path.resolve(source);

    if (resolvedSource !== source) {
        replacements.push([resolvedSource, path.resolve(sanitizedSource)]);
    }

    return replacements;
}

/**
 * Downloads the specified source (a URL or a local file path) and
 * resolves all `!#include` directives in it.
 *
 * @param {String} source - URL or local file path of the source.
 * @returns {Promise<Array<String>>} array with the source rules.
 */
async function download(source) {
    try {
        return await FiltersDownloader.download(source, {}, { allowEmptyResponse: true });
    } catch (error) {
        // The downloader gets the original source so it can send Basic auth.
        // Pass the raw and resolved source forms so the known-URL pass redacts
        // credentials from the whole error chain, including scheme-less paths,
        // quotes, whitespace, and a resolved filesystem path.
        const replacements = getSourceReplacements(source);

        throw stripErrorCredentials(redactErrorCredentials(error, replacements));
    }
}

module.exports = {
    download,
    redactErrorCredentials,
    stripSourceCredentials,
};
