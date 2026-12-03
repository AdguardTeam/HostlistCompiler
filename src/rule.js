const _ = require('lodash');
const { domainToASCII } = require('url');
const utils = require('./utils');

// eslint-disable-next-line max-len
const domainRegex = /^(?=.{1,255}$)[0-9A-Za-z](?:(?:[0-9A-Za-z]|-){0,61}[0-9A-Za-z])?(?:\.[0-9A-Za-z](?:(?:[0-9A-Za-z]|-){0,61}[0-9A-Za-z])?)*\.?$/;
// An /etc/hosts line: an address, an optional zone identifier, at least one
// hostname, and an optional comment. The address is a bracketed IPv6 address,
// an IPv6 address with a mandatory colon, or an IPv4 address. Uppercase hex
// digits and an uppercase zone identifier are accepted. A bare hexadecimal
// word such as `BEEF` is not an address, so a line that starts with one is not
// an /etc/hosts line.
const etcHostsRegex = /^(\[[0-9a-f:.]+\]|[0-9a-f:.]*:[0-9a-f:.]+|[0-9.]+)(%[a-z0-9]+)?\s+([^#\s][^#]*?)\s*(#.*)?$/i;
// Matches a complete `||hostname^` adblock rule. Hostnames are
// case-insensitive, so the pattern accepts uppercase and mixed-case letters.
const adblockHostnameRegex = /^\|\|([a-z0-9-.]+)\^$/i;
const domainPatternRegex = /(\*\.|)([^\s^$|=]+(?:\.[^\s^$|=]+)+)/g;
// eslint-disable-next-line no-control-regex
const nonAsciiRegexp = /[^\x00-\x7F]/;

/**
 * Helper utils for working with filtering rules
 */

/**
* @param {String} ruleText - rule to check
* @returns {Boolean} true if rule is a comment
*/
function isComment(ruleText) {
    return _.startsWith(ruleText, '!')
        || _.startsWith(ruleText, '# ')
        || ruleText === '#'
        || _.startsWith(ruleText, '####');
}

// The format header of an Adblock Plus filter list, for example
// `[Adblock Plus 2.0]`. It is metadata, not a filtering rule.
const adblockPlusHeaderRegex = /^\[Adblock Plus \d+(?:\.\d+)*\]$/i;

/**
* @param {String} ruleText - rule to check
* @returns {Boolean} true if the rule text is an Adblock Plus format header
*/
function isAdblockPlusHeader(ruleText) {
    return adblockPlusHeaderRegex.test(ruleText);
}

/**
 * @param {String} ruleText - rule to check
 * @returns {Boolean} true if the rule is "allowing"
 */
function isAllowRule(ruleText) {
    return _.startsWith(ruleText, '@@');
}

/**
 * @param {String} rule - rule to check
 * @returns {Boolean} true if the rule is just the domain name
 */
function isJustDomain(ruleText) {
    return _.includes(ruleText, '.')
        && domainRegex.test(ruleText);
}

/**
 * @param {String} ruleText - rule to check
 * @returns {Boolean} true if this is a /etc/hosts rule
 */
function isEtcHostsRule(ruleText) {
    return etcHostsRegex.test(ruleText);
}

/**
 * Check if the rule contains non-ASCII characters
 * @param {string} ruleText - rule to check
 * @returns {boolean} true if the rule contains non-latin characters
 */
function containsNonAsciiCharacters(ruleText) {
    return nonAsciiRegexp.test(ruleText);
}

/**
 * Function to convert all parts of the string that look like domain names with a possible wildcard (*.)
 * and contain non-Latin characters to Punycode.
 *
 * @param {string} line The original string (adblock rule, regular domain, etc.)
 * @returns {string} String with non-Latin domains converted to Punycode
 */
function convertNonAsciiToPunycode(line) {
    return line.replace(domainPatternRegex, (match, wildcard, domain) => {
        // Check if the domain contains non-ASCII characters
        if (containsNonAsciiCharacters(domain)) {
            // Convert only the domain (without '*.')
            const punycodeDomain = domainToASCII(domain);
            // Return with possible wildcard prefix '*.'
            return wildcard + punycodeDomain;
        }
        // If there are no non-Latin characters, leave the original part
        return match;
    });
}

/**
 * Represents a /etc/hosts rule
 * @typedef {Object} AdblockRuleTokens
 * @property {String} pattern - rule pattern
 * @property {String} options - modifiers
 * @property {Boolean} whitelist - whether the rule is whitelist or not
 */

/**
 * parseRuleTokens splits the rule text in multiple tokens
 * @param {String} ruleText - original rule text
 * @returns {AdblockRuleTokens} rule tokens
 */
function parseRuleTokens(ruleText) {
    const tokens = {
        pattern: null,
        options: null,
        whitelist: false,
    };

    let startIndex = 0;
    if (_.startsWith(ruleText, '@@')) {
        tokens.whitelist = true;
        startIndex = 2;
    }

    if (ruleText.length <= startIndex) {
        throw new TypeError(`the rule is too short: ${ruleText}`);
    }

    // Setting pattern to rule text (for the case of empty options)
    tokens.pattern = ruleText.substring(startIndex);

    // Avoid parsing options inside of a regex rule
    if (_.startsWith(tokens.pattern, '/')
        && _.endsWith(tokens.pattern, '/')
        && tokens.pattern.indexOf('replace=') === -1) {
        return tokens;
    }

    for (let i = ruleText.length; i >= startIndex; i -= 1) {
        const c = ruleText[i];
        if (c === '$') {
            if (i > startIndex && ruleText[i - 1] === '\\') {
                // Escaped, doing nothing
            } else {
                tokens.pattern = ruleText.substring(startIndex, i);
                tokens.options = ruleText.substring(i + 1);
                break;
            }
        }
    }

    return tokens;
}

/**
 * Represents a /etc/hosts rule
 * @typedef {Object} EtcHostsRule
 * @property {String} ruleText - original rule text
 * @property {Array<String>} hostnames - list of hostnames in the rule
 */

/**
 * Extracts rule properties from an /etc/hosts entry.
 *
 * @param {String} ruleText - rule text
 * @returns {EtcHostsRule} - rule properties
 * @throws {TypeError} thrown if it is not a valid /etc/hosts rule
 */
function loadEtcHostsRuleProperties(ruleText) {
    let rule = _.trim(ruleText);
    if (rule.indexOf('#') > 0) {
        rule = rule.substring(0, rule.indexOf('#'));
    }

    const [, ...hostnames] = _.trim(rule).split(/\s+/);
    if (hostnames.length < 1) {
        throw new TypeError(`Invalid /etc/hosts rule: ${ruleText}`);
    }

    return {
        ruleText,
        hostnames,
    };
}

/**
 * Represents an adblock-style rule
 * @typedef {Object} AdblockRule
 * @property {String} ruleText - original rule text
 * @property {String} pattern - matching pattern
 * @property {Array<{{name: string, value: string}}>} options - list of rule modifiers
 * @property {Boolean} whitelist - whether this is an exception rule or not
 * @property {String} hostname - hostname can only be extracted from the rules
 *                               that look like `||[A-Za-z0-9-.]^`
 */

/**
 * Extracts hostname from the adblock rule pattern.
 * Hostnames are case-insensitive, so uppercase and mixed-case hostnames
 * are accepted and returned exactly as written in the rule.
 *
 * @param {String} pattern adblock rule pattern string
 * @returns {String} hostname or null if cannot be extracted
 */
function extractHostname(pattern) {
    const match = pattern.match(adblockHostnameRegex);
    return match ? match[1] : null;
}

/**
 * Extracts rule properties from an adblock-style rule.
 *
 * @param {String} ruleText - rule text
 * @returns {AdblockRule} - rule properties
 */
function loadAdblockRuleProperties(ruleText) {
    const tokens = parseRuleTokens(_.trim(ruleText));
    const rule = {
        ruleText,
        pattern: tokens.pattern,
        whitelist: tokens.whitelist,
        options: null, // to be filled later
        hostname: extractHostname(tokens.pattern),
    };

    if (tokens.options) {
        const optionParts = utils.splitByDelimiterWithEscapeCharacter(tokens.options, ',', '\\', false);
        if (optionParts.length > 0) {
            rule.options = [];

            // eslint-disable-next-line no-restricted-syntax
            for (const option of optionParts) {
                const parts = _.split(option, '=', 2);
                const name = parts[0];
                const value = parts[1] ? parts[1] : null;
                rule.options.push({
                    name,
                    value,
                });
            }
        }
    }

    return rule;
}

/**
 * Finds the specified modifier in the AdblockRule properties
 *
 * @param {AdblockRule} ruleProps - rule properies
 * @param {String} name - modifier name
 * @returns {{name: string, value: string} | null} modifier info or null if not found
 */
function findModifier(ruleProps, name) {
    if (!ruleProps.options) {
        return null;
    }

    // eslint-disable-next-line no-restricted-syntax
    for (const option of ruleProps.options) {
        if (option.name === name) {
            return option;
        }
    }

    return null;
}

/**
 * Removes the specified modifier from the list of the rule modifiers
 *
 * @param {AdblockRule} ruleProps - rule properties
 * @param {String} name - modifier name
 * @returns {Boolean} true if there was such a modifier and it was removed
 */
function removeModifier(ruleProps, name) {
    if (!ruleProps.options) {
        return false;
    }

    let found = false;
    for (let iOptions = ruleProps.options.length - 1; iOptions >= 0; iOptions -= 1) {
        const option = ruleProps.options[iOptions];
        if (option.name === name) {
            ruleProps.options.splice(iOptions, 1);
            found = true;
        }
    }

    return found;
}

/**
 * Converts {@link AdblockRule} to string.
 *
 * @param {AdblockRule} ruleProps - rule properties
 * @returns {String} rule text
 */
function adblockRuleToString(ruleProps) {
    let ruleText = '';
    if (ruleProps.whitelist) {
        ruleText = '@@';
    }
    ruleText += ruleProps.pattern;
    if (!_.isEmpty(ruleProps.options)) {
        ruleText += '$';
        for (let i = 0; i < ruleProps.options.length; i += 1) {
            const option = ruleProps.options[i];
            ruleText += option.name;
            if (option.value) {
                ruleText += '=';
                ruleText += option.value;
            }
            if (i < ruleProps.options.length - 1) {
                ruleText += ',';
            }
        }
    }

    return ruleText;
}

/**
 * Modifier names that mean the same thing. A `$badfilter` rule cancels its
 * target regardless of which alias the rule uses.
 *
 * A `Map` is used so that a modifier named like an `Object` property, for
 * example `constructor`, is not resolved to a prototype member.
 */
const MODIFIER_ALIASES = new Map([
    ['3p', 'third-party'],
    ['doc', 'document'],
    ['frame', 'subdocument'],
]);

/**
 * Returns the canonical name of a modifier. A leading `~` is kept, so a
 * negated alias is normalized too.
 *
 * @param {String} name - modifier name
 * @returns {String} canonical modifier name
 */
function normalizeModifierName(name) {
    const negated = _.startsWith(name, '~');
    const baseName = negated ? name.substring(1) : name;
    const normalizedName = MODIFIER_ALIASES.get(baseName) || baseName;
    return negated ? `~${normalizedName}` : normalizedName;
}

/**
 * Compares two modifiers by name and then by value, so their order is stable.
 *
 * @param {{name: String, value: String|null}} first - first modifier
 * @param {{name: String, value: String|null}} second - second modifier
 * @returns {Number} comparison result
 */
function compareModifiers(first, second) {
    if (first.name !== second.name) {
        return first.name < second.name ? -1 : 1;
    }
    if (first.value === second.value) {
        return 0;
    }
    if (first.value === null) {
        return -1;
    }
    if (second.value === null) {
        return 1;
    }
    return first.value < second.value ? -1 : 1;
}

/**
 * Returns the normalized text of the rule that a `$badfilter` rule cancels.
 *
 * A `$badfilter` rule cancels its target regardless of the modifier order and
 * of the alias used for a modifier, so the returned text is normalized in the
 * same way: the modifiers are renamed to their canonical spelling and sorted
 * by name and value. Non-ASCII domains are converted to Punycode, so a rule
 * that `ConvertToAscii` rewrites still matches its `$badfilter` rule.
 *
 * @param {AdblockRule} ruleProps - rule properties
 * @returns {String} normalized text of the rule without the `badfilter` modifier
 */
function getBadfilterTargetText(ruleProps) {
    const options = ruleProps.options
        ? ruleProps.options
            .filter((option) => option.name !== 'badfilter')
            .map((option) => ({
                name: normalizeModifierName(option.name),
                value: option.value,
            }))
            .sort(compareModifiers)
        : null;
    return convertNonAsciiToPunycode(adblockRuleToString({
        ...ruleProps,
        options,
    }));
}

/**
 * Collects the normalized texts of the rules that `$badfilter` rules in the
 * list cancel.
 *
 * @param {Array<String>} rules - rules to scan
 * @returns {Set<String>} normalized texts of the rules that a `$badfilter` rule cancels
 */
function collectBadfilterTargets(rules) {
    const targets = new Set();
    rules.forEach((rawRuleText) => {
        const ruleText = _.trim(rawRuleText);
        if (_.isEmpty(ruleText)
            || isComment(ruleText)
            || !ruleText.includes('badfilter')) {
            return;
        }

        let props;
        try {
            props = loadAdblockRuleProperties(ruleText);
        } catch {
            return;
        }

        if (findModifier(props, 'badfilter')) {
            targets.add(getBadfilterTargetText(props));
        }
    });
    return targets;
}

module.exports = {
    isComment,
    isAdblockPlusHeader,
    isAllowRule,
    isJustDomain,
    isEtcHostsRule,
    loadEtcHostsRuleProperties,
    loadAdblockRuleProperties,
    containsNonAsciiCharacters,
    convertNonAsciiToPunycode,
    findModifier,
    removeModifier,
    adblockRuleToString,
    getBadfilterTargetText,
    collectBadfilterTargets,
};
