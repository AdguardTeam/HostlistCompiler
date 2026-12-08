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
        // Pass it as the known URL to redact credentials from the whole error
        // chain, including scheme-less paths, quotes, and whitespace.
        // Keep the local pass for credentials inside a resolved filesystem
        // path or other text that the known-URL pass cannot recognize.
        throw stripErrorCredentials(redactErrorCredentials(error, source));
    }
}

module.exports = {
    download,
    redactErrorCredentials,
    stripSourceCredentials,
};
