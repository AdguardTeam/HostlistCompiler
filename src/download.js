const path = require('path');
const {
    FiltersDownloader,
    redactErrorCredentials,
    stripKnownUrlCredentials: stripPackageKnownUrlCredentials,
} = require('@adguard/filters-downloader');
const { stripErrorCredentials, stripSourceValueCredentials } = require('./utils');

/**
 * Removes credentials from a value that must be a download source.
 *
 * The local strict parser scans the authority and the path of an absolute URL
 * first. The package known-URL parser then covers a scheme-less value and a
 * password that starts with whitespace. If an `@` remains, the package string
 * redaction pass covers leak-safe malformed forms, for example a dotted or
 * email-style username whose password starts with `?` or `#`. All three
 * passes are needed: the local one handles a username with whitespace,
 * username-only protocol-relative userinfo, and repeated prefixes in linear
 * time, and the package passes recognize values whose password a text-only
 * pass would mistake for prose.
 *
 * @param {String} source - URL or local file path of the source.
 * @returns {String} the source without credentials.
 */
function stripSourceCredentials(source) {
    const sanitized = stripSourceValueCredentials(source);

    // The package passes are only needed while an `@` remains. Once the
    // local pass has removed every `@`, no credential is left, and the
    // package pass would be quadratic on a long repeated prefix.
    if (typeof sanitized !== 'string' || !sanitized.includes('@')) {
        return sanitized;
    }

    const packageSanitized = stripPackageKnownUrlCredentials(sanitized);

    if (typeof packageSanitized !== 'string' || !packageSanitized.includes('@')) {
        return packageSanitized;
    }

    return redactErrorCredentials(packageSanitized, source);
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

    if (sanitizedSource === source) {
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
