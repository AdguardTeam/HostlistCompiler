const _ = require('lodash');

// Prefix for canonical IP/domain patterns
const IP_PREFIX = '||';

/**
 * Regex that matches strings that look like adblock rule modifiers
 * Used to distinguish a real `$modifier` suffix from a `$` that is
 * part of a regex anchor.
 */
const MODIFIER_REGEX = /^[a-zA-Z0-9,=~_.-]+$/;

/**
 * Regex to match a valid IPv4 octet (0-255).
 */
const OCTET_REGEX = /^\d{1,3}$/;

/**
 * Sticky regex to match a URL scheme at the current position.
 */
const URL_SCHEME_REGEX = /[a-z][a-z0-9+.-]*:/iy;

/**
 * Sticky regex to match the slashes or backslashes that follow a URL scheme.
 */
const URL_SLASHES_REGEX = /[/\\]+/y;

/**
 * Regex to match a character that ends the authority component of a URL.
 */
const URL_AUTHORITY_END_REGEX = /[/\\?#]/;

/**
 * Regex to match a character that ends the authority component when it is not
 * part of userinfo. A quote or whitespace inside userinfo is part of the URL,
 * so the scanner decides whether it ends the URL or not.
 */
const URL_AUTHORITY_TERMINATOR_REGEX = /[\s"'<>]/;

/**
 * Regex to match a `token:digits` pair that can be a port in the authority
 * text before the first `@`. The lookahead accepts a terminator or punctuation
 * after the digits. A bracketed IPv6 literal is matched as one token.
 *
 * The lookbehind requires the token to start at a boundary. Without it, the
 * regex retries from every position inside a long token, for example a long
 * password, and the scan becomes quadratic.
 */
const URL_PORT_REGEX = /(?<![^\s"'<>/:])(?:\[[0-9a-f:.]+\]|[^\s"'<>/:]+):\d+(?=[\s"'<>,.;:!?()[\]{}])/gi;

/**
 * Regex to match optional leading whitespace, the scheme, and the slashes or
 * backslashes that start the authority of a URL at the start of a value, up to
 * its path or a backslash separator.
 */
const URL_AUTHORITY_PREFIX_REGEX = /^\s*(?:[a-z][a-z0-9+.-]*:)?[\\/]+[^\\/?#]*/i;

/**
 * Regex to split a URL path into segments and keep the separators.
 */
const URL_PATH_SEGMENT_REGEX = /([/\\])/;

/**
 * Regex to match the end of the path of a URL: its query or fragment.
 */
const URL_PATH_END_REGEX = /[?#]/;

/**
 * Placeholder scheme used to parse a scheme-less path segment as a URL
 * authority.
 */
const PATH_CREDENTIALS_PLACEHOLDER = 'http://';

/**
 * Modes for the authority parser.
 *
 * `VALUE` treats the text before the first `@` as userinfo only when it looks
 * like userinfo, so it does not mangle prose that contains an email address.
 * It also accepts userinfo when the URL has a path, query, or fragment, or when
 * the value is a whole URL. The path or value shape shows that the text is a
 * URL, not prose, so a quote or a space in the username does not hide the
 * password.
 *
 * `STRICT` treats everything before the last `@` in the authority as userinfo,
 * like the downloader does. It also recognizes malformed values where the
 * password contains `?` or `#`, because the authority ends before the at sign
 * there. Use it only for values that must be a URL.
 */
const URL_AUTHORITY_MODE = {
    VALUE: 'value',
    STRICT: 'strict',
};

/**
 * Checks if a string is a valid IPv4 octet (0-255).
 *
 * @param {string} s - The string to check.
 * @returns {boolean} True if valid octet.
 */
function isValidOctet(s) {
    if (!OCTET_REGEX.test(s)) {
        return false;
    }
    const num = Number(s);
    return num >= 0 && num <= 255;
}

/**
 * Parses an IP-like adblock pattern and extracts its structural components.
 * Expects a pattern already stripped of @@ prefix and $modifier suffix
 * (as returned by parseRuleTokens in rule.js).
 *
 * @param {string} pattern - The adblock pattern.
 * @returns {{ prefix: string, octets: string[],
 *             hasTrailingDot: boolean, hasTrailingWildcard: boolean,
 *             hasCaret: boolean, hasCaretPipe: boolean }|null}
 *   Parsed components, or null if the pattern is not a valid IP pattern.
 */
function parseIpPattern(pattern) {
    let remaining = pattern;
    let prefix = '';

    // Extract prefix
    if (remaining.startsWith(IP_PREFIX)) {
        prefix = IP_PREFIX;
        remaining = remaining.slice(2);
    } else if (remaining.startsWith('|')) {
        prefix = '|';
        remaining = remaining.slice(1);
    }

    // Check for ^| or ^ suffix
    let hasCaret = false;
    let hasCaretPipe = false;
    if (remaining.endsWith('^|')) {
        hasCaretPipe = true;
        hasCaret = true;
        remaining = remaining.slice(0, -2);
    } else if (remaining.endsWith('^')) {
        hasCaret = true;
        remaining = remaining.slice(0, -1);
    }

    // Check for trailing wildcard (.*)
    let hasTrailingWildcard = false;
    if (remaining.endsWith('.*')) {
        hasTrailingWildcard = true;
        remaining = remaining.slice(0, -2);
    }

    // Check for trailing dot
    let hasTrailingDot = false;
    if (remaining.endsWith('.')) {
        hasTrailingDot = true;
        remaining = remaining.slice(0, -1);
    }

    // Split into octets
    const parts = remaining.split('.');
    if (parts.length === 0 || parts.length > 4) {
        return null;
    }

    // All parts must be valid octets
    if (!parts.every(isValidOctet)) {
        return null;
    }

    return {
        prefix,
        octets: parts,
        hasTrailingDot,
        hasTrailingWildcard,
        hasCaret,
        hasCaretPipe,
    };
}

/**
 * Extracts a substring between two tags.
 *
 * @param {String} str - original string
 * @param {String} startTag - start tag
 * @param {String} endTag - end tag
 * @returns {String|null} either a substring or null if it cannot be extracted
 */
function substringBetween(str, startTag, endTag) {
    if (!str) {
        return null;
    }

    const start = str.indexOf(startTag) + startTag.length;
    const end = str.indexOf(endTag, start);
    if (end > start && start !== -1) {
        return str.substring(start, end);
    }

    return null;
}

/**
 * Splits the string by the delimiter, ignoring escaped delimiters.
 *
 * @param {String} str - string to split
 * @param {String} delimiter - delimiter
 * @param {String} escapeCharacter - escape character
 * @param {Boolean} preserveAllTokens - if true, preserve empty parts
 * @return {Array<string>} array of string parts
 */
function splitByDelimiterWithEscapeCharacter(
    str,
    delimiter,
    escapeCharacter,
    preserveAllTokens,
) {
    const parts = [];

    if (!str) {
        return parts;
    }

    let sb = [];
    for (let i = 0; i < str.length; i += 1) {
        const c = str.charAt(i);
        if (c === delimiter) {
            if (i === 0) {
                // Ignore
            } else if (str.charAt(i - 1) === escapeCharacter) {
                sb.splice(sb.length - 1, 1);
                sb.push(c);
            } else if (preserveAllTokens || sb.length > 0) {
                const part = sb.join('');
                parts.push(part);
                sb = [];
            }
        } else {
            sb.push(c);
        }
    }

    if (preserveAllTokens || sb.length > 0) {
        parts.push(sb.join(''));
    }

    return parts;
}

/**
 * Checks whether a URL scheme can start after the given character. A scheme
 * cannot start in the middle of a word or another URL, but it can start after
 * a slash, for example in a path such as `/https://example.org`.
 *
 * @param {String|undefined} char - the character before the scheme.
 * @returns {Boolean} true if a scheme can start after the character.
 */
function isSchemeBoundary(char) {
    return char === undefined || !/[a-z0-9_+.-]/i.test(char);
}

/**
 * Checks whether a scheme-relative URL (`//host`) can start after the given
 * character. A double slash inside a path is not a new URL, so the previous
 * character must not be a path or scheme character.
 *
 * @param {String|undefined} char - the character before the double slash.
 * @returns {Boolean} true if a scheme-relative URL can start after it.
 */
function isProtocolRelativeBoundary(char) {
    return char === undefined || !/[a-z0-9_+.:/\\-]/i.test(char);
}

/**
 * Checks whether the character ends the authority component of a URL.
 *
 * @param {String} char - character to check.
 * @returns {Boolean} true if the character ends the authority.
 */
function endsUrlAuthority(char) {
    return URL_AUTHORITY_END_REGEX.test(char);
}

/**
 * Checks whether the character ends the authority component when it is not
 * part of userinfo.
 *
 * @param {String} char - character to check.
 * @returns {Boolean} true if the character ends the authority.
 */
function endsUrlAuthorityBeforeUserinfo(char) {
    return URL_AUTHORITY_TERMINATOR_REGEX.test(char);
}

/**
 * Checks whether a token looks like a host: a dotted name, `localhost`, or an
 * IP literal. The port heuristic uses this to tell a port from a password.
 *
 * @param {String} value - token before a colon.
 * @returns {Boolean} true if the token looks like a host.
 */
function looksLikeHost(value) {
    if (value.startsWith('[') && value.endsWith(']')) {
        const inner = value.slice(1, -1);
        return inner.includes(':') && /^[0-9a-f:.]+$/i.test(inner);
    }

    if (value.toLowerCase() === 'localhost') {
        return true;
    }

    const octets = value.split('.');
    if (octets.length === 4 && octets.every(isValidOctet)) {
        return true;
    }

    // Hostnames can be internationalized and can contain underscores, for
    // example an intranet host such as `my_host.org` or `фильтры.рф`.
    return /^(?:[\p{L}\p{N}_-]+\.)+[\p{L}\p{N}_-]+$/iu.test(value);
}

/**
 * Checks whether the text before the first `@` in an authority contains a
 * port. A port looks like a password, so a URL followed by prose such as
 * `https://example.org:8080 by admin@example.com` must stay unchanged. The
 * port can be followed by a terminator or by punctuation, and the text before
 * the colon must look like a host. Otherwise a numeric password followed by
 * punctuation, such as `https://user:1234, secret@example.org`, would be
 * mistaken for a port.
 *
 * @param {String} value - the authority text before the first `@`.
 * @returns {Boolean} true if the text contains a port followed by a terminator
 * or punctuation.
 */
function looksLikePort(value) {
    const ports = value.match(URL_PORT_REGEX) || [];

    return ports.some((port) => looksLikeHost(port.slice(0, port.lastIndexOf(':'))));
}

/**
 * Finds the colon that can start a password in the authority text before the
 * first `@`. A colon inside a bracketed IPv6 literal is part of the host, not
 * a password.
 *
 * @param {String} text - the string to scan.
 * @param {Number} [start] - the index to start scanning from.
 * @param {Number} [end] - the index to stop scanning at.
 * @returns {Number} the index of the password colon, or -1.
 */
function indexOfPasswordColon(text, start = 0, end = text.length) {
    let inBrackets = false;

    for (let i = start; i < end; i += 1) {
        const char = text[i];

        if (char === '[') {
            inBrackets = true;
        } else if (char === ']') {
            inBrackets = false;
        } else if (char === ':' && !inBrackets) {
            return i;
        }
    }

    return -1;
}

/**
 * Checks whether the text before the first `@` in an authority looks like
 * userinfo rather than prose that follows a URL. Prose can contain whitespace
 * and an email-like `@`, so a colon that starts a password is the signal.
 *
 * `user:p s s` is userinfo, and `https://example.org is maintained by
 * user@example.com` is prose. A colon that is followed by whitespace starts a
 * label in prose, not a password. A colon followed by digits and then a
 * terminator or punctuation is a port, not a password. This is the fast path;
 * `looksLikeValueUserinfo()` handles a password with internal whitespace.
 *
 * @param {String} text - the string being scanned.
 * @param {Number} start - index right after the URL prefix.
 * @param {Number} end - index of the first `@`.
 * @param {Number} firstTerminator - index of the first whitespace, quote, or
 * angle bracket after `start`, bounded by `end`.
 * @returns {Boolean} true if the text looks like userinfo.
 */
function looksLikeUserinfo(text, start, end, firstTerminator) {
    if (firstTerminator >= end) {
        return true;
    }

    const colonIndex = indexOfPasswordColon(text, start, end);

    if (colonIndex === -1 || colonIndex > firstTerminator) {
        return false;
    }

    if (looksLikePort(text.slice(start, firstTerminator + 1))) {
        return false;
    }

    return !/\s/.test(text[colonIndex + 1]);
}

/**
 * Extracts the first word of a value for host checks. Punctuation after a
 * host, for example at the end of a sentence, is ignored. A bracketed IPv6
 * literal is kept intact, because its closing `]` belongs to the host.
 *
 * @param {String} value - the text to check.
 * @returns {String} the first word without trailing punctuation.
 */
function firstWordOf(value) {
    const firstWordMatch = value.trim().split(/\s+/, 1)[0];
    const bracketedHostEnd = firstWordMatch.startsWith('[') ? firstWordMatch.indexOf(']') : -1;

    return bracketedHostEnd === -1
        ? firstWordMatch.replace(/[.,;:!?)\]}"'>]+$/, '')
        : firstWordMatch.slice(0, bracketedHostEnd + 1);
}

/**
 * Checks whether the first word of a value looks like the host of a URL:
 * a dotted name, `localhost`, or an IP literal.
 *
 * @param {String} value - the text to check.
 * @returns {Boolean} true if the first word looks like a host.
 */
function startsWithHost(value) {
    return looksLikeHost(firstWordOf(value));
}

/**
 * Checks whether the first word of a value looks like a single-label intranet
 * host. A dotted name, `localhost`, and an IP literal are handled by
 * `startsWithHost()`. The word must be lowercase, because a capitalized single
 * word is a person's name in a username such as `John Smith` or `J. Smith`.
 *
 * @param {String} value - the text to check.
 * @returns {Boolean} true if the first word looks like an intranet host.
 */
function startsWithIntranetHost(value) {
    return /^\p{Ll}[\p{L}\p{N}_-]*$/u.test(firstWordOf(value));
}

/**
 * Checks whether the text before the first `@` is a URL with userinfo rather
 * than prose. The text must contain a password colon with a value after it. A
 * port, and a host-like first word followed by a label, are prose. A password
 * can contain whitespace, so prose is recognized by the text before the colon
 * rather than by the password. A URL can be followed by prose, so a terminator
 * after the host does not make the text before the `@` prose.
 *
 * This covers `https://o'brien:secret@example.org`,
 * `https://John Smith:secret@example.org`,
 * `https://user: secret@example.org`, a password with internal whitespace such
 * as `https://o'brien:pass phrase@example.org`, and the same values followed by
 * text such as `https://John Smith:secret@example.org by admin@example.com`.
 * Prose such as `https://example.org team: contact@example.com`,
 * `https://example.org or mailto:admin@example.com for support`, and
 * `Homepage "https://example.org". Contact: admin@example.com` stays unchanged.
 *
 * @param {String} text - the string being scanned.
 * @param {Number} start - index right after the URL prefix.
 * @param {Number} firstUserinfoEnd - index of the first `@`.
 * @param {Number} authorityEnd - index where the authority ends.
 * @param {{ nextTerminators: Array<Number>, nextNonWhitespace: Array<Number>,
 * nextSpaces: Array<Number>, previousSpaces: Array<Number> }} scan - lookup
 * tables built by `buildAuthorityScan()`.
 * @returns {Boolean} true if the text looks like a URL with userinfo.
 */
function looksLikeValueUserinfo(text, start, firstUserinfoEnd, authorityEnd, scan) {
    // A port can only be in the host token, which ends at the first
    // terminator. Checking the whole prefix would scan the rest of the string
    // for every URL start.
    const firstTerminator = Math.min(scan.nextTerminators[start], firstUserinfoEnd);
    // Include the terminator so the port lookahead can see it.
    const portCandidateEnd = Math.min(firstTerminator + 1, firstUserinfoEnd);

    if (looksLikePort(text.slice(start, portCandidateEnd))) {
        return false;
    }

    const colonIndex = indexOfPasswordColon(text, start, firstUserinfoEnd);

    if (colonIndex === -1) {
        return false;
    }

    if (scan.nextNonWhitespace[colonIndex + 1] >= firstUserinfoEnd) {
        return false;
    }

    // A host-like first word followed by whitespace before the colon makes the
    // colon a label in prose, whatever follows it. The value starts with the
    // host, so this also keeps `https://example.org or mailto:admin@example.com`
    // and `Homepage "https://example.org". Contact: admin@example.com`
    // unchanged. A username such as `John Smith` does not start with a host,
    // so `https://John Smith: secret@example.org` is still userinfo. A
    // single-label intranet host also requires a label word that does not start
    // with a lowercase letter, so a lowercase username such as
    // `https://admin user:secret@example.org` stays userinfo while
    // `https://x Contact: admin@example.org` and a caseless label such as
    // `https://x 联系: admin@example.org` are prose. A colon that follows a
    // host directly is prose only when a label follows it, so
    // `https://example.org: Contact admin@example.com` stays unchanged and
    // `https://example.org:secret@example.org` is still userinfo. A
    // punctuated host word is prose only when the label colon is followed by
    // whitespace too, so `https://myhost, contact: admin@example.org` stays
    // unchanged while `https://user, name:secret@example.org` is userinfo.
    const firstWordEnd = Math.min(scan.nextSpaces[start], firstUserinfoEnd);
    const firstWord = text.slice(start, firstWordEnd);
    const beforeColon = text.slice(start, colonIndex);
    const beforeColonWord = firstWordOf(beforeColon);
    const rawBeforeColonWord = beforeColon.trim().split(/\s+/, 1)[0];
    const hasPunctuatedHost = beforeColonWord !== rawBeforeColonWord
        && /^[\p{L}\p{N}_-]+$/u.test(beforeColonWord);
    const label = text.slice(scan.previousSpaces[colonIndex] + 1, colonIndex);
    const hasLabelWord = label.length > 0 && !/^\p{Ll}/u.test(label);
    const colonFollowedByWhitespace = /\s/.test(text[colonIndex + 1]);
    const afterColonStart = scan.nextNonWhitespace[colonIndex + 1];
    const afterColonWord = text.slice(
        afterColonStart,
        Math.min(scan.nextSpaces[afterColonStart], firstUserinfoEnd),
    );
    const hasLabelAfterColon = afterColonWord.length > 0 && !/^\p{Ll}/u.test(afterColonWord);
    const isProseHost = startsWithHost(beforeColon)
        || (hasPunctuatedHost && colonFollowedByWhitespace && /^\p{Ll}/u.test(label))
        || (hasLabelWord && startsWithIntranetHost(firstWord))
        || (colonFollowedByWhitespace
            && hasLabelAfterColon
            && startsWithIntranetHost(beforeColon));

    if (isProseHost && (firstWordEnd < colonIndex || colonFollowedByWhitespace)) {
        return false;
    }

    // Prose after the URL starts a terminator after the first `@`. The text
    // between the first `@` and that terminator must not contain another `@`:
    // a second `@` means the first one was not the end of the userinfo. The
    // host cannot contain a path, query, or fragment, so the check stops at
    // the authority end. This keeps a rendered document such as
    // `{"homepage":"https://example.org","exclusions":["@@||good.example^"]}`
    // unchanged.
    const terminator = Math.min(scan.nextTerminators[firstUserinfoEnd + 1], authorityEnd);
    // When the text after the first `@` runs straight into a path, query, or
    // fragment, the whole prefix is a URL and the password can contain a
    // literal `@`. The last `@` before the authority end separates the
    // userinfo from the host, so an intermediate `@` is not prose.
    const runsIntoPath = authorityEnd < text.length
        && scan.nextTerminators[firstUserinfoEnd + 1] >= authorityEnd;

    if (terminator < text.length) {
        const host = text.slice(firstUserinfoEnd + 1, terminator);

        if (host.length === 0 || (host.includes('@') && !runsIntoPath)) {
            return false;
        }
    }

    return true;
}

/**
 * Reads a URL start at the given position.
 *
 * @param {String} text - the string to scan.
 * @param {Number} index - position to check.
 * @returns {{ prefixEnd: Number|null, nextIndex: Number }|null} the index
 * after the URL prefix, the index to resume scanning from when the position
 * starts a scheme that is not a URL, or null when no URL starts here.
 */
function readUrlStartAt(text, index) {
    const previousChar = index > 0 ? text[index - 1] : undefined;

    if (isSchemeBoundary(previousChar)) {
        URL_SCHEME_REGEX.lastIndex = index;
        const schemeMatch = URL_SCHEME_REGEX.exec(text);

        if (schemeMatch) {
            const schemeEnd = index + schemeMatch[0].length;
            URL_SLASHES_REGEX.lastIndex = schemeEnd;
            const slashesMatch = URL_SLASHES_REGEX.exec(text);
            const slashes = slashesMatch ? slashesMatch[0] : '';
            const slashCount = slashes.length;
            const scheme = schemeMatch[0].slice(0, -1).toLowerCase();
            const isHttp = scheme === 'http' || scheme === 'https';
            const hasBackslash = slashes.includes('\\');
            // A single-letter scheme is a Windows drive letter in a local
            // path such as `C:/user@corp/list.txt`, not a URL. No registered
            // URL scheme is a single letter.
            const isWindowsDriveLetter = scheme.length === 1;

            // A scheme without slashes is only a URL for HTTP(S): the URL
            // parser normalizes `https:user:pass@host` to a URL with
            // authority. For other schemes, a colon is not enough to tell a
            // URL from text such as `note:value`. Backslashes are accepted
            // only for HTTP(S), so a Windows path such as `C:\dir` is not
            // treated as a URL.
            if (!isWindowsDriveLetter
                && ((slashCount > 0 && (isHttp || !hasBackslash)) || (slashCount === 0 && isHttp))) {
                return { prefixEnd: schemeEnd + slashCount, nextIndex: schemeEnd + slashCount };
            }

            return { prefixEnd: null, nextIndex: schemeEnd };
        }
    }

    if (text[index] === '/' && text[index + 1] === '/') {
        let end = index + 2;
        while (text[end] === '/') {
            end += 1;
        }

        if (isProtocolRelativeBoundary(previousChar)) {
            return { prefixEnd: end, nextIndex: end };
        }

        return { prefixEnd: null, nextIndex: end };
    }

    return null;
}

/**
 * Finds the next URL start in a string and returns the index right after its
 * scheme and slashes.
 *
 * @param {String} text - the string to scan.
 * @param {Number} from - index to start scanning from.
 * @returns {Number|null} the index after the URL prefix, or null if there is
 * no URL start.
 */
function findUrlStart(text, from) {
    let i = from;

    while (i < text.length) {
        const start = readUrlStartAt(text, i);

        if (start === null) {
            i += 1;
        } else if (start.prefixEnd === null) {
            i = start.nextIndex;
        } else {
            return start.prefixEnd;
        }
    }

    return null;
}

/**
 * Checks that the text after an at sign looks like the host and the rest of
 * a URL. The check tells malformed userinfo from an at sign in a query or a
 * fragment.
 *
 * The host can be followed by a path, a query, a fragment, or the end of the
 * value. A single-label host in these forms is ambiguous with an at sign in
 * the query or fragment of a valid URL whose host has no dot, for example
 * `https://fileserver:?token=a@b`. A credential leak in a published list is
 * worse than a wrong host in a display message, so the ambiguous form is
 * treated as userinfo.
 *
 * @param {String} text - the string being scanned.
 * @param {Number} at - index of the at sign.
 * @param {{ authorityEnds: Array<Number>, nextTerminators: Array<Number>,
 * nextColons: Array<Number>, nextDots: Array<Number> }} scan - lookup tables
 * built by `buildAuthorityScan()`.
 * @returns {Boolean} true if the text after the at sign looks like a URL.
 */
function hasUrlTailAfterAt(text, at, scan) {
    const tailStart = at + 1;
    const tailEnd = scan.nextTerminators[tailStart];

    if (tailStart >= tailEnd) {
        return false;
    }

    const authorityEnd = scan.authorityEnds[tailStart];
    const tailLimit = Math.min(authorityEnd, tailEnd);

    // Matches `/^[^/\\?#:]*[.:]/i` without copying the tail. A dot or colon
    // before the first delimiter makes the tail look like the rest of a URL.
    if (Math.min(scan.nextColons[tailStart], scan.nextDots[tailStart]) < tailLimit) {
        return true;
    }

    // Matches `/^localhost(?=[/\\?#])/i`.
    if (tailStart + 9 < tailEnd
        && text.slice(tailStart, tailStart + 9).toLowerCase() === 'localhost') {
        const nextChar = text[tailStart + 9];

        if (nextChar === '/' || nextChar === '\\' || nextChar === '?' || nextChar === '#') {
            return true;
        }
    }

    // Matches `/^[^/\\?#:.]+(?:[/\\?#]|$)/`. The first delimiter above did
    // not match a dot or colon, so a non-empty run before it is a
    // single-label host.
    if (authorityEnd < tailEnd) {
        return authorityEnd > tailStart;
    }

    return true;
}

/**
 * Builds the lookup tables used by the authority scan, so a long string with
 * many URL starts is scanned in linear time. `authorityEnds[i]` is the first
 * `/`, `\`, `?`, or `#` at or after `i`, `atPositions` holds the sorted
 * positions of every `@`, `nextTerminators[i]` is the first whitespace, quote,
 * or angle bracket at or after `i`, `nextNonWhitespace[i]` is the first
 * non-whitespace character at or after `i`, `nextSpaces[i]` is the first
 * whitespace character at or after `i`, `nextPathSeparators[i]` is the first
 * `/` or `\` at or after `i`, `nextColons[i]`, `nextDots[i]`,
 * `nextOpenBrackets[i]`, and `nextCloseBrackets[i]` are the first matching
 * character at or after `i`, `previousSpaces[i]` is the last whitespace
 * character before `i`, and `previousUrlTailAt[i]` is the last at sign before
 * `i` whose tail looks like the rest of a URL, or -1 if there is none.
 *
 * @param {String} text - the string being scanned.
 * @returns {{ authorityEnds: Array<Number>, atPositions: Array<Number>,
 * nextTerminators: Array<Number>, nextNonWhitespace: Array<Number>,
 * nextSpaces: Array<Number>, nextPathSeparators: Array<Number>,
 * nextColons: Array<Number>, nextDots: Array<Number>,
 * nextOpenBrackets: Array<Number>, nextCloseBrackets: Array<Number>,
 * previousSpaces: Array<Number>, previousUrlTailAt: Array<Number> }} the
 * lookup tables.
 */
function buildAuthorityScan(text) {
    const authorityEnds = new Array(text.length + 1);
    const nextTerminators = new Array(text.length + 1);
    const nextNonWhitespace = new Array(text.length + 1);
    const nextSpaces = new Array(text.length + 1);
    const nextPathSeparators = new Array(text.length + 1);
    const nextColons = new Array(text.length + 1);
    const nextDots = new Array(text.length + 1);
    const nextOpenBrackets = new Array(text.length + 1);
    const nextCloseBrackets = new Array(text.length + 1);
    const previousSpaces = new Array(text.length + 1);
    authorityEnds[text.length] = text.length;
    nextTerminators[text.length] = text.length;
    nextNonWhitespace[text.length] = text.length;
    nextSpaces[text.length] = text.length;
    nextPathSeparators[text.length] = text.length;
    nextColons[text.length] = text.length;
    nextDots[text.length] = text.length;
    nextOpenBrackets[text.length] = text.length;
    nextCloseBrackets[text.length] = text.length;
    previousSpaces[0] = -1;

    for (let i = text.length - 1; i >= 0; i -= 1) {
        const char = text[i];
        authorityEnds[i] = endsUrlAuthority(char) ? i : authorityEnds[i + 1];
        nextTerminators[i] = endsUrlAuthorityBeforeUserinfo(char) ? i : nextTerminators[i + 1];
        nextNonWhitespace[i] = /\s/.test(char) ? nextNonWhitespace[i + 1] : i;
        nextSpaces[i] = /\s/.test(char) ? i : nextSpaces[i + 1];
        nextPathSeparators[i] = char === '/' || char === '\\' ? i : nextPathSeparators[i + 1];
        nextColons[i] = char === ':' ? i : nextColons[i + 1];
        nextDots[i] = char === '.' ? i : nextDots[i + 1];
        nextOpenBrackets[i] = char === '[' ? i : nextOpenBrackets[i + 1];
        nextCloseBrackets[i] = char === ']' ? i : nextCloseBrackets[i + 1];
    }

    for (let i = 0; i < text.length; i += 1) {
        previousSpaces[i + 1] = /\s/.test(text[i]) ? i : previousSpaces[i];
    }

    const atPositions = [];
    for (let i = 0; i < text.length; i += 1) {
        if (text[i] === '@') {
            atPositions.push(i);
        }
    }

    const scan = {
        authorityEnds,
        atPositions,
        nextTerminators,
        nextNonWhitespace,
        nextSpaces,
        nextPathSeparators,
        nextColons,
        nextDots,
        nextOpenBrackets,
        nextCloseBrackets,
        previousSpaces,
    };

    // Precompute the last at sign with a URL-like tail, so the malformed
    // userinfo scan does not walk every later at sign for each URL start.
    const previousUrlTailAt = new Array(text.length + 1);
    previousUrlTailAt[0] = -1;
    for (let i = 0; i < text.length; i += 1) {
        previousUrlTailAt[i + 1] = text[i] === '@' && hasUrlTailAfterAt(text, i, scan)
            ? i
            : previousUrlTailAt[i];
    }
    scan.previousUrlTailAt = previousUrlTailAt;

    return scan;
}

/**
 * Checks whether a host token looks like a host. The token can carry a port,
 * for example `example.org:8080`, and a trailing colon or comma that belongs
 * to prose, for example `example.org:` in `https://example.org: Contact ...`.
 *
 * @param {String} token - the host token.
 * @returns {Boolean} true if the token looks like a host.
 */
function looksLikeHostToken(token) {
    const hostName = firstWordOf(token).replace(/:\d+$/, '');

    return looksLikeHost(hostName);
}

/**
 * Finds the `@` that separates the userinfo from the host in value mode.
 *
 * The URL parser and the downloader accept a literal `@` inside a password, so
 * the first `@` is not always the separator. The function keeps the first `@`
 * when the token after it looks like a host. Otherwise it scans the later `@`
 * positions for the first host-like token, so
 * `https://user:p@ss word@example.org` becomes `https://example.org` instead
 * of the partial `https://ss word@example.org`.
 *
 * A single-label token after the first `@` can be either the rest of a
 * password or an intranet host followed by prose. Trailing punctuation or a
 * label colon after the token shows prose, so the first `@` stays the
 * separator. This keeps `https://user:secret@intranet Contact: admin@...`
 * unchanged.
 *
 * @param {String} text - the string being scanned.
 * @param {Number} firstUserinfoEnd - index of the first `@` in the authority.
 * @param {Number} authorityEnd - index where the authority ends.
 * @param {{ atPositions: Array<Number>, nextTerminators: Array<Number> }} scan -
 * lookup tables built by `buildAuthorityScan()`.
 * @returns {Number} the index of the `@` that separates userinfo from the
 * host.
 */
function findValueUserinfoEnd(text, firstUserinfoEnd, authorityEnd, scan) {
    const firstAtIndex = _.sortedIndex(scan.atPositions, firstUserinfoEnd);
    const atEndIndex = _.sortedIndex(scan.atPositions, authorityEnd);
    let fallback = firstUserinfoEnd;

    for (let i = firstAtIndex; i < atEndIndex; i += 1) {
        const at = scan.atPositions[i];
        const terminator = Math.min(scan.nextTerminators[at + 1], authorityEnd);
        const host = text.slice(at + 1, terminator);

        if (looksLikeHostToken(host)) {
            return at;
        }

        // A token with `@` sits inside the password, so the host still
        // follows. An empty token means two adjacent `@` characters.
        if (host.length > 0 && !host.includes('@')) {
            const nextAt = i + 1 < atEndIndex ? scan.atPositions[i + 1] : authorityEnd;
            const between = text.slice(terminator, nextAt);
            const hasProseLabel = /[.,;:]$/u.test(host) || /\s+\S+:/u.test(between);

            if (hasProseLabel) {
                return firstUserinfoEnd;
            }

            fallback = at;
        }
    }

    return fallback;
}

/**
 * Finds the first colon that is not inside brackets in a part of the text.
 *
 * The bracket state is relative to `start`, like `indexOfPasswordColon()` uses
 * for a slice that starts there. The lookup tables skip a bracket group, so a
 * long text with many URL starts does not rescan the same group for each
 * start.
 *
 * @param {{ nextColons: Array<Number>, nextOpenBrackets: Array<Number>,
 * nextCloseBrackets: Array<Number> }} scan - lookup tables built by
 * `buildAuthorityScan()`.
 * @param {Number} start - index to start the search at.
 * @param {Number} end - index to stop the search at.
 * @returns {Number} the index of the colon, or -1.
 */
function findPasswordColonInRange(scan, start, end) {
    let position = start;

    while (position < end) {
        const colon = scan.nextColons[position];

        if (colon >= end) {
            return -1;
        }

        const openBracket = scan.nextOpenBrackets[position];

        if (openBracket >= colon) {
            return colon;
        }

        const closeBracket = scan.nextCloseBrackets[openBracket];

        if (closeBracket >= end) {
            return -1;
        }

        position = closeBracket + 1;
    }

    return -1;
}

/**
 * Finds the at sign that separates malformed userinfo from the host when the
 * password contains `?` or `#`.
 *
 * The authority ends at the first `?` or `#`, before the at sign, so the
 * normal strict scan does not see the at sign. The downloader recognizes such
 * values for display redaction. Accept the form only when the password colon
 * comes before the first `?`, `#`, or whitespace, the part before the colon is
 * not a host, and the text after the at sign looks like the rest of a URL.
 * A port followed by a path keeps a valid URL with an at sign in the query
 * unchanged, for example `https://myhost:8080/path?email=user@example.com`.
 *
 * The checks on the part before the at sign run once per URL start, and the
 * last at sign with a URL-like tail is precomputed for every position, so a
 * repeated prefix with many at signs stays linear.
 *
 * @param {String} text - the string being scanned.
 * @param {Number} start - index right after the URL prefix.
 * @param {{ nextTerminators: Array<Number>, nextSpaces: Array<Number>,
 * nextPathSeparators: Array<Number>, nextDots: Array<Number>,
 * nextColons: Array<Number>, nextOpenBrackets: Array<Number>,
 * nextCloseBrackets: Array<Number>, previousUrlTailAt: Array<Number> }} scan -
 * lookup tables built by `buildAuthorityScan()`.
 * @param {Number} authorityEnd - index where the authority ends.
 * @returns {Number} the index of the at sign, or -1.
 */
function findMalformedStrictUserinfoEnd(text, start, scan, authorityEnd) {
    // Bound the search by the first value terminator and by the first path
    // separator after the authority end. The library's malformed-userinfo
    // match stops at a `/` or `\`, so an at sign in a later path is not a
    // separator. With the single-label tail rule below, an at sign in the
    // path would otherwise be taken as the separator.
    const limit = Math.min(
        scan.nextTerminators[authorityEnd],
        scan.nextPathSeparators[authorityEnd],
        text.length,
    );

    if (start >= limit) {
        return -1;
    }

    const authorityChar = text[authorityEnd];
    const firstQuestionOrHash = authorityChar === '?' || authorityChar === '#'
        ? authorityEnd
        : text.length;
    const firstAmbiguous = Math.min(scan.nextSpaces[start], firstQuestionOrHash);
    const ambiguousIndex = firstAmbiguous < limit ? firstAmbiguous : -1;
    const colonLimit = ambiguousIndex === -1 ? limit : ambiguousIndex;
    const separatorIndex = findPasswordColonInRange(scan, start, colonLimit);

    if (separatorIndex === -1) {
        return -1;
    }

    // The username cannot contain a dot, cannot be `localhost`, and cannot
    // start with an IPv6 bracket.
    if (scan.nextDots[start] < separatorIndex) {
        return -1;
    }

    const usernameLength = separatorIndex - start;
    if ((usernameLength === 9
            && text.slice(start, separatorIndex).toLowerCase() === 'localhost')
        || text[start] === '[') {
        return -1;
    }

    const at = scan.previousUrlTailAt[limit];

    return at > separatorIndex ? at : -1;
}

/**
 * Reads the authority component of a URL and splits it into the sanitized
 * value and the end of the URL.
 *
 * @param {String} text - the string being scanned.
 * @param {Number} start - index right after the URL prefix.
 * @param {String} mode - one of `URL_AUTHORITY_MODE`.
 * @param {{ authorityEnds: Array<Number>, atPositions: Array<Number>,
 * nextTerminators: Array<Number>, nextNonWhitespace: Array<Number>,
 * nextSpaces: Array<Number>, nextPathSeparators: Array<Number>,
 * previousSpaces: Array<Number> }} scan -
 * lookup tables built by `buildAuthorityScan()`.
 * @returns {{ value: String, rawEnd: Number }} the sanitized authority and the
 * index where it ends.
 */
function readUrlAuthority(text, start, mode, scan) {
    const authorityEnd = scan.authorityEnds[start];
    let userinfoEnd = -1;

    if (mode === URL_AUTHORITY_MODE.STRICT) {
        // The downloader takes everything before the last `@` in the
        // authority as userinfo. Use this only for values that must be a URL,
        // because prose after a URL can also contain an `@`.
        const lastAt = _.sortedLastIndex(scan.atPositions, authorityEnd - 1) - 1;
        userinfoEnd = lastAt >= 0 && scan.atPositions[lastAt] >= start
            ? scan.atPositions[lastAt]
            : -1;

        if (userinfoEnd === -1) {
            userinfoEnd = findMalformedStrictUserinfoEnd(text, start, scan, authorityEnd);
        }
    } else {
        // The first `@` shows where userinfo could end. `looksLikeUserinfo()`
        // rejects prose that follows a URL and contains an email address.
        const firstAt = _.sortedIndex(scan.atPositions, start);
        const firstUserinfoEnd = firstAt < scan.atPositions.length
            && scan.atPositions[firstAt] < authorityEnd
            ? scan.atPositions[firstAt]
            : -1;

        if (firstUserinfoEnd !== -1) {
            const firstTerminator = Math.min(scan.nextTerminators[start], firstUserinfoEnd);
            const isValueUserinfo = mode === URL_AUTHORITY_MODE.VALUE
                && looksLikeValueUserinfo(text, start, firstUserinfoEnd, authorityEnd, scan);
            const isUserinfo = looksLikeUserinfo(
                text,
                start,
                firstUserinfoEnd,
                firstTerminator,
            ) || isValueUserinfo;

            if (isUserinfo) {
                // Userinfo can contain quote, whitespace, and `@` characters,
                // but the host cannot. `findValueUserinfoEnd()` keeps a later
                // email in prose such as `https://host and a@b` intact and
                // also handles a literal `@` in a password.
                userinfoEnd = findValueUserinfoEnd(
                    text,
                    firstUserinfoEnd,
                    authorityEnd,
                    scan,
                );
            }
        }
    }

    const authorityStart = userinfoEnd === -1 ? start : userinfoEnd + 1;
    const rawEnd = Math.min(
        scan.nextTerminators[authorityStart],
        scan.authorityEnds[authorityStart],
    );

    const value = text.slice(authorityStart, rawEnd);

    return { value, rawEnd };
}

/**
 * Removes the userinfo component from every URL in a string, using the given
 * authority parser mode.
 *
 * The function does string surgery on the authority component, so the rest of
 * the URL stays byte-identical. It does not parse and re-serialize the URL
 * with `URL`, because that normalizes the URL. It recognizes an optional
 * scheme followed by any number of slashes or backslashes, a scheme with no
 * slashes for HTTP(S), and scheme-relative URLs that start with two or more
 * slashes.
 *
 * @param {String} url - string that may contain URLs with credentials.
 * @param {String} mode - one of `URL_AUTHORITY_MODE`.
 * @returns {String} the string without the userinfo components, or the input
 * unchanged when it has no URL with userinfo.
 */
function stripUrlCredentialsWithMode(url, mode) {
    if (!_.isString(url)) {
        return url;
    }

    const scan = buildAuthorityScan(url);
    let result = '';
    let copiedUntil = 0;
    let searchFrom = 0;

    while (searchFrom < url.length) {
        const prefixEnd = findUrlStart(url, searchFrom);

        if (prefixEnd === null) {
            break;
        }

        const authority = readUrlAuthority(url, prefixEnd, mode, scan);
        result += url.slice(copiedUntil, prefixEnd);
        result += authority.value;
        // Resume the scan at the end of the authority, not at the end of the
        // URL. A URL can sit inside the path, query, or fragment of another
        // URL, for example a proxy URL with the target in its query. The rest
        // of the outer URL is copied by the next iteration or by the final
        // slice, so nested credentials are not copied verbatim.
        copiedUntil = authority.rawEnd;
        searchFrom = authority.rawEnd;
    }

    result += url.slice(copiedUntil);
    return result;
}

/**
 * Removes the userinfo component (the `user:password@` part) from every URL in
 * a string. Use this for free text and for values of an unknown shape: the
 * function keeps prose that contains an email address unchanged.
 *
 * Do not scan a rendered document with this function, for example
 * `JSON.stringify(configuration)`. A path-less URL can make the text up to a
 * later `@` look like userinfo and corrupt the document. Use
 * `sanitizeConfigurationForLog()` for a configuration dump or a validation
 * error.
 *
 * The parser is a heuristic: it keeps text that reads as prose. Two shapes are
 * lexically ambiguous and stay unresolved. The value
 * `https://john Smith: secret@example.org` is kept as prose, so the password
 * can survive. The value `https://user:secret@intranet by admin@example.com`
 * is read as a credential, so the prose after the intranet host is removed.
 * Use `stripKnownUrlCredentials()` for values that must be a URL.
 *
 * @param {String} url - string that may contain URLs with credentials.
 * @returns {String} the string without the userinfo components, or the input
 * unchanged when it has no URL with userinfo.
 */
function stripUrlCredentials(url) {
    return stripUrlCredentialsWithMode(url, URL_AUTHORITY_MODE.VALUE);
}

/**
 * Removes credentials from a `name:value@host` segment in the path of a URL.
 *
 * `stripUrlCredentials()` does not scan the path of an absolute URL, so a
 * credential-shaped segment that the downloader puts in a path stays. A path
 * segment is scheme-less, so the function parses each segment after a path
 * separator with a placeholder scheme. A file name without a password colon,
 * such as `user@example.txt`, stays unchanged. Leading whitespace before the
 * URL is kept.
 *
 * The scan stops before the query and the fragment, like the downloader's
 * known-URL parser. A username can contain `@`, so the last `@` separates the
 * userinfo from the host.
 *
 * @param {String} value - the URL value after the authority scan.
 * @returns {String} the value without credentials in the path.
 */
function stripPathCredentials(value) {
    const authority = URL_AUTHORITY_PREFIX_REGEX.exec(value);

    if (authority === null || !value.includes('@')) {
        return value;
    }

    const remainder = value.slice(authority[0].length);
    const pathEnd = remainder.search(URL_PATH_END_REGEX);
    const pathname = pathEnd === -1 ? remainder : remainder.slice(0, pathEnd);
    const suffix = pathEnd === -1 ? '' : remainder.slice(pathEnd);

    if (!pathname.includes('@')) {
        return value;
    }

    let changed = false;
    const segments = pathname.split(URL_PATH_SEGMENT_REGEX).map((segment) => {
        if (segment === '/' || segment === '\\') {
            return segment;
        }

        const colonIndex = segment.indexOf(':');
        const atIndex = segment.lastIndexOf('@');

        if (colonIndex === -1 || atIndex === -1 || colonIndex > atIndex) {
            return segment;
        }

        const placeholderValue = `${PATH_CREDENTIALS_PLACEHOLDER}${segment}`;
        const stripped = stripUrlCredentialsWithMode(
            placeholderValue,
            URL_AUTHORITY_MODE.STRICT,
        );

        if (stripped === placeholderValue) {
            return segment;
        }

        changed = true;
        return stripped.slice(PATH_CREDENTIALS_PLACEHOLDER.length);
    });

    if (!changed) {
        return value;
    }

    return value.slice(0, authority[0].length) + segments.join('') + suffix;
}

/**
 * Removes the userinfo component from every URL in a value that must be a URL,
 * such as `homepage`, a configuration key, or a value under an unknown key.
 *
 * Unlike `stripUrlCredentials()`, this function has no prose guard. It treats
 * everything before the last `@` in the authority as userinfo, like the
 * downloader does. It also recognizes malformed values where the password
 * contains `?` or `#`: the authority ends before the at sign there, so the
 * normal strict scan cannot see it. Use this function for known URL values,
 * where a quote or a space in the username must not hide the password.
 *
 * The function does not scan the path: an `@` in a path is usually a file
 * name, for example `File:Logo@2x.png`, not a credential. Use
 * `stripSourceCredentials()` for a source value, where the downloader can put
 * a credential-shaped segment in a path, for example for a resolved
 * `!#include` target.
 *
 * A single-label host with a port and an at sign in the query but no path is
 * lexically identical to a digit-first password. The password form wins, so
 * such a value loses its host to avoid a leak. A path after the port tells the
 * forms apart, so `https://myhost:8080/path?email=user@example.com` stays
 * unchanged.
 *
 * @param {String} url - URL value.
 * @returns {String} the URL without the userinfo component, or the input
 * unchanged when it has no userinfo.
 */
function stripKnownUrlCredentials(url) {
    return stripUrlCredentialsWithMode(url, URL_AUTHORITY_MODE.STRICT);
}

/**
 * Removes credentials from the authority and the path of a value that must be
 * a download source.
 *
 * This is the local pre-pass of `stripSourceCredentials()` in
 * `src/download.js`. It scans the authority and the path of an absolute URL,
 * including a path that uses a backslash or a single slash after the scheme,
 * and a protocol-relative URL with username-only userinfo. The download layer
 * then calls the package known-URL parser when an `@` remains, because that
 * parser covers a scheme-less value and a password that starts with
 * whitespace, for example `user: pa ss@example.org/filter.txt`.
 *
 * The local pre-pass runs first because it is linear. The package parser can
 * leave part of a username that contains whitespace, and it is quadratic on
 * some repeated prefixes.
 *
 * @param {String} source - URL or local file path of the source.
 * @returns {String} the source without the credentials that the local parser
 * recognizes.
 */
function stripSourceValueCredentials(source) {
    return stripPathCredentials(stripKnownUrlCredentials(source));
}

/**
 * Removes the userinfo component from a string value whose shape is not known
 * in advance.
 *
 * The function first tries to parse the whole value as a URL. When the URL has
 * a path, query, or fragment, a quote or a space in the username does not hide
 * the password. A port followed by prose, such as
 * `https://example.org:8080 by admin@example.com`, stays unchanged.
 *
 * Leading whitespace is kept, so a value such as
 * ` https://user:password@example.org/` is sanitized without changing its
 * prefix. When the value does not start with a URL, or when the text before
 * the first `@` looks like prose, the function falls back to the scanner. The
 * scanner also covers any text after the first URL, so prefixed values such as
 * `See https://user:password@example.org/` are sanitized too.
 *
 * Use `stripKnownUrlCredentials()` for other values that must be a URL, and
 * `stripSourceCredentials()` for a download source, because those functions
 * have no prose guard and strip exactly what the downloader treats as
 * userinfo.
 *
 * @param {String} url - string to sanitize.
 * @returns {String} the string without the userinfo component, or the input
 * unchanged when it has no userinfo.
 */
function stripUrlValueCredentials(url) {
    if (!_.isString(url)) {
        return url;
    }

    const valueStart = url.search(/\S/);
    if (valueStart === -1) {
        return url;
    }

    const start = readUrlStartAt(url, valueStart);
    if (start === null || start.prefixEnd === null) {
        return stripUrlCredentials(url);
    }

    const { prefixEnd } = start;
    const authority = readUrlAuthority(
        url,
        prefixEnd,
        URL_AUTHORITY_MODE.VALUE,
        buildAuthorityScan(url),
    );

    const sanitized = url.slice(0, prefixEnd)
        + authority.value
        + url.slice(authority.rawEnd);

    // The value can have more text after the first URL, and the first URL can
    // contain another URL in its path, query, or fragment. The scanner covers
    // both.
    return stripUrlCredentials(sanitized);
}

/**
 * Removes URL credentials from an error and its `cause` and `errors` chains.
 * The error is modified in place, so its type and stack location are
 * preserved.
 *
 * @param {*} error - the error to sanitize.
 * @param {WeakSet<Object>} [seen] - objects that have already been visited.
 * @returns {*} the sanitized error.
 */
function stripErrorCredentials(error, seen = new WeakSet()) {
    if (!_.isObject(error) || seen.has(error)) {
        return error;
    }
    seen.add(error);

    if (_.isString(error.message)) {
        Object.assign(error, { message: stripUrlCredentials(error.message) });
    }
    if (_.isString(error.stack)) {
        Object.assign(error, { stack: stripUrlCredentials(error.stack) });
    }
    if (_.isString(error.path)) {
        Object.assign(error, { path: stripUrlCredentials(error.path) });
    }

    if (Array.isArray(error.errors)) {
        Object.assign(error, {
            errors: error.errors.map((cause) => (
                _.isString(cause)
                    ? stripUrlCredentials(cause)
                    : stripErrorCredentials(cause, seen)
            )),
        });
    }

    if (_.isString(error.cause)) {
        Object.assign(error, { cause: stripUrlCredentials(error.cause) });
    } else {
        stripErrorCredentials(error.cause, seen);
    }

    return error;
}

/**
 * Sanitizes URL-like object keys in place, because `cloneDeepWith` visits
 * values only.
 *
 * @param {*} value - configuration value to walk.
 * @param {WeakSet<Object>} seen - objects that have already been visited.
 */
function sanitizeConfigurationKeys(value, seen) {
    if (!_.isObject(value) || seen.has(value)) {
        return;
    }
    seen.add(value);

    Object.entries(value).forEach(([key, child]) => {
        // Keys are never prose, so use the strict parser: a URL-like key can
        // carry whitespace in the username and in the password, which the
        // prose-tolerant parser would leave untouched.
        const sanitizedKey = stripKnownUrlCredentials(key);

        if (sanitizedKey !== key) {
            Reflect.deleteProperty(value, key);
            Object.defineProperty(value, sanitizedKey, {
                value: child,
                enumerable: true,
                configurable: true,
                writable: true,
            });
        }

        sanitizeConfigurationKeys(child, seen);
    });
}

/**
 * Configuration fields that must contain a URL. A test derives the set from
 * the `x-credential-url` markers in `src/schemas/configuration.schema.js`, so
 * a marked schema property without an entry here fails the test.
 */
const URL_VALUE_FIELDS = new Set([
    'homepage',
    'source',
]);

/**
 * Configuration fields that must contain a URL or a list of URLs. A test
 * derives the set from the `x-credential-url` markers in
 * `src/schemas/configuration.schema.js`.
 */
const URL_LIST_FIELDS = new Set([
    'sources',
    'exclusions_sources',
    'inclusions_sources',
]);

/**
 * Sanitizes a known URL field value or a list of URL field values with the
 * given sanitizer. Other values are left for the recursive walk.
 *
 * @param {*} value - field value.
 * @param {Function} sanitize - sanitizer for a string value.
 * @returns {*} sanitized field value.
 */
function sanitizeKnownUrlField(value, sanitize) {
    if (_.isString(value)) {
        return sanitize(value);
    }

    if (Array.isArray(value)) {
        return value.map((item) => (
            _.isString(item) ? sanitize(item) : item
        ));
    }

    return value;
}

/**
 * Sanitizes known URL fields in place with the strict parser. The generic copy
 * uses a prose guard, so a quote or a space in the username of a `source` or
 * `homepage` value would survive it. The downloader treats such a value as
 * userinfo, so the strict parser runs on these fields. A source field also
 * uses the path scan, because the downloader can put a credential-shaped
 * segment in the path.
 *
 * @param {*} value - configuration value to walk.
 * @param {WeakSet<Object>} seen - objects that have already been visited.
 * @param {Function} sanitizeSource - sanitizer for a source field value.
 */
function sanitizeKnownUrlFields(value, seen, sanitizeSource) {
    if (!_.isObject(value) || seen.has(value)) {
        return;
    }
    seen.add(value);

    Object.entries(value).forEach(([key, child]) => {
        if (URL_VALUE_FIELDS.has(key) || URL_LIST_FIELDS.has(key)) {
            const sanitize = key === 'source' || URL_LIST_FIELDS.has(key)
                ? sanitizeSource
                : stripKnownUrlCredentials;
            Object.assign(value, { [key]: sanitizeKnownUrlField(child, sanitize) });
        }

        sanitizeKnownUrlFields(value[key], seen, sanitizeSource);
    });
}

/**
 * Configuration keys allowed at the root level.
 */
const CONFIGURATION_KEYS = new Set([
    'name',
    'description',
    'homepage',
    'license',
    'version',
    'sources',
    'transformations',
    'exclusions',
    'exclusions_sources',
    'inclusions',
    'inclusions_sources',
]);

/**
 * Configuration keys allowed in a source object.
 */
const SOURCE_KEYS = new Set([
    'name',
    'source',
    'type',
    'transformations',
    'exclusions',
    'exclusions_sources',
    'inclusions',
    'inclusions_sources',
]);

/**
 * Sanitizes every string under a value with the strict parser. Unknown
 * configuration keys are rejected by the schema, so their values are more
 * likely misplaced URLs than prose.
 *
 * @param {*} value - value under an unknown key.
 * @param {WeakSet<Object>} seen - objects that have already been visited.
 * @returns {*} sanitized value.
 */
function sanitizeUnknownValue(value, seen) {
    if (_.isString(value)) {
        return stripKnownUrlCredentials(value);
    }

    if (Array.isArray(value)) {
        value.forEach((item, index) => {
            Object.assign(value, { [index]: sanitizeUnknownValue(item, seen) });
        });
        return value;
    }

    if (_.isObject(value) && !seen.has(value)) {
        seen.add(value);
        Object.entries(value).forEach(([key, child]) => {
            Object.assign(value, { [key]: sanitizeUnknownValue(child, seen) });
        });
    }

    return value;
}

/**
 * Applies the strict parser to strings under keys that the configuration
 * schema does not allow at the current level.
 *
 * @param {*} value - configuration value to walk.
 * @param {Set<String>} allowedKeys - keys allowed at this level.
 * @param {WeakSet<Object>} seen - objects that have already been visited.
 */
function sanitizeUnknownKeyValues(value, allowedKeys, seen) {
    if (Array.isArray(value)) {
        value.forEach((item) => sanitizeUnknownKeyValues(item, allowedKeys, seen));
        return;
    }

    if (!_.isObject(value) || seen.has(value)) {
        return;
    }
    seen.add(value);

    Object.entries(value).forEach(([key, child]) => {
        if (!allowedKeys.has(key)) {
            Object.assign(value, { [key]: sanitizeUnknownValue(child, seen) });
            return;
        }

        if (key === 'sources') {
            if (Array.isArray(child)) {
                child.forEach((item) => sanitizeUnknownKeyValues(item, SOURCE_KEYS, seen));
            } else if (_.isObject(child)) {
                sanitizeUnknownKeyValues(child, SOURCE_KEYS, seen);
            }
            return;
        }

        if (Array.isArray(child)) {
            child.forEach((item) => sanitizeUnknownKeyValues(item, allowedKeys, seen));
        } else {
            sanitizeUnknownKeyValues(child, allowedKeys, seen);
        }
    });
}

/**
 * Checks that a caller passed the source field sanitizer. The source fields
 * must use the same function as the `! Source:` header, which lives in the
 * download layer, so a default would silently weaken the configuration dump.
 *
 * @param {*} sanitizeSource - value to check.
 * @param {String} functionName - caller name for the error message.
 */
function requireSourceSanitizer(sanitizeSource, functionName) {
    if (!_.isFunction(sanitizeSource)) {
        throw new TypeError(`${functionName}() requires a source sanitizer function`);
    }
}

/**
 * Returns a deep copy of a configuration with credentials removed from every
 * string, including strings in malformed configurations and class instances.
 * The copy runs the generic parser on every string, the strict parser on known
 * URL fields and on values under unknown keys, and rewrites URL-like object
 * keys. The original configuration is not modified.
 *
 * @param {*} configuration - compilation configuration.
 * @param {Function} sanitizeSource - sanitizer for a source field value, for
 * example `stripSourceCredentials()` from `src/download.js`.
 * @returns {*} sanitized copy of the configuration.
 */
function stripConfigurationCredentials(configuration, sanitizeSource) {
    requireSourceSanitizer(sanitizeSource, 'stripConfigurationCredentials');

    // Every string goes through the generic parser first: it keeps whitespace
    // and quotes in userinfo for URL values and falls back to the scanner for
    // prefixed values and values with more text after the URL.
    const sanitized = _.cloneDeepWith(configuration, (value) => (
        _.isString(value) ? stripUrlValueCredentials(value) : undefined
    ));

    // Known URL fields use the strict parser: the downloader treats a quote or
    // a space in the username as part of the userinfo. A source field uses the
    // source sanitizer, so the configuration log matches the `! Source:` header
    // for a scheme-less value and for a credential-shaped path segment.
    sanitizeKnownUrlFields(sanitized, new WeakSet(), sanitizeSource);
    // The schema rejects unknown keys, so a value under such a key is more
    // likely a misplaced URL than prose.
    sanitizeUnknownKeyValues(sanitized, CONFIGURATION_KEYS, new WeakSet());
    sanitizeConfigurationKeys(sanitized, new WeakSet());

    return sanitized;
}

/**
 * Returns a JSON-safe copy of a configuration with credentials removed from
 * every string and object key. Use the copy for the configuration log, the
 * verbose CLI dump, and validation errors that render the configuration.
 *
 * `stripConfigurationCredentials()` works on the object graph, so it cannot see
 * the strings that a `toJSON()` method or a `URL` object renders, and
 * `JSON.stringify()` renders object keys without passing them to a replacer.
 * This function serializes the sanitized copy with a replacer, parses the
 * result back into plain data, and sanitizes the parsed copy too. The output is
 * plain JSON data, so a caller can render it without a second scan of the
 * whole document. A second scan would treat the text between a path-less URL
 * and a later `@` as userinfo and corrupt the document.
 *
 * @param {*} configuration - compilation configuration.
 * @param {Function} sanitizeSource - sanitizer for a source field value, for
 * example `stripSourceCredentials()` from `src/download.js`.
 * @returns {*} JSON-safe sanitized copy of the configuration.
 */
function sanitizeConfigurationForLog(configuration, sanitizeSource) {
    requireSourceSanitizer(sanitizeSource, 'sanitizeConfigurationForLog');

    const sanitized = stripConfigurationCredentials(configuration, sanitizeSource);
    // A replacer sees each rendered string after `toJSON()`, so it also covers
    // `URL` objects and class instances. Object keys do not reach the replacer.
    const json = JSON.stringify(sanitized, (key, value) => (
        _.isString(value) ? stripUrlValueCredentials(value) : value
    ));

    if (json === undefined) {
        return sanitized;
    }

    // The parsed copy is plain data. Run the sanitizer again to reach keys and
    // known URL fields that `toJSON()` introduced.
    return stripConfigurationCredentials(JSON.parse(json), sanitizeSource);
}

/**
 * Wildcard is used by the exclusions transformation.
 */
class Wildcard {
    /**
     * Creates an instaance of a Wildcard.
     *
     * Depending on the constructor parameter its behavior may be different:
     * 1. By default, it just checks if "str" is included into the test string.
     * 2. If "str" contains any "*" character, it is used as a "wildcard"
     * 3. If "str" looks like "/regex/" , it is used as a full scale regular expression.
     *
     * @param {String} str plain string, wildcard string or regex string
     */
    constructor(str) {
        if (!str) {
            throw new TypeError('Wildcard cannot be empty');
        }

        /**
         * Regular expression representing this wildcard.
         * Can be null if the wildcard does not contain any special
         * characters.
         */
        this.regex = null;
        /**
         * Plain string. If it does not contain any special characters,
         * we will simply check if the test string contains it.
         */
        this.plainStr = str;

        if (str.startsWith('/') && str.endsWith('/') && str.length > 2) {
            const re = str.substring(1, str.length - 1);
            this.regex = new RegExp(re, 'mi');
        } else if (str.includes('*')) {
            // Creates a RegExp from the given string, converting asterisks to .* expressions,
            // and escaping all other characters.
            this.regex = new RegExp(`^${str.split(/\*+/).map(_.escapeRegExp).join('[\\s\\S]*')}$`, 'i');
        }
    }

    /**
     * Tests if the wildcard matches the specified string.
     *
     * @param {String} str string to test
     * @returns {Boolean} true if matches, otherwise - false
     */
    test(str) {
        if (typeof str !== 'string') {
            throw new TypeError('Invalid argument passed to Wildcard.test');
        }

        if (this.regex != null) {
            return this.regex.test(str);
        }

        return str.includes(this.plainStr);
    }

    /**
     * Wildcard string
     */
    toString() {
        return this.plainStr;
    }
}

/**
 * Classifies an IP-like adblock pattern into categories used by validators and normalizers.
 * Returns null when the pattern cannot be parsed as an IP-like pattern.
 *
 * @param {string} pattern - The adblock pattern to classify.
 * @returns {{ prefix: string, octets: string[],
 *             hasTrailingDot: boolean, hasTrailingWildcard: boolean,
 *             hasCaret: boolean, hasCaretPipe: boolean,
 *             octetCount: number, isFullIp: boolean,
 *             isSubnetWildcard: boolean, isAmbiguous3Octet: boolean,
 *             isTooWide: boolean }|null}
 */
function classifyIpPattern(pattern) {
    const parsed = parseIpPattern(pattern);
    if (!parsed) {
        return null;
    }

    return {
        ...parsed,
        octetCount: parsed.octets.length,
        isFullIp: parsed.octets.length === 4
            && !parsed.hasTrailingDot
            && !parsed.hasTrailingWildcard,
        isSubnetWildcard: parsed.octets.length < 4
            && (parsed.hasTrailingDot || parsed.hasTrailingWildcard),
        isAmbiguous3Octet: parsed.octets.length === 3
            && !parsed.hasTrailingDot
            && !parsed.hasTrailingWildcard
            && !parsed.hasCaret,
        isTooWide: parsed.octets.length <= 2,
    };
}

module.exports = {
    MODIFIER_REGEX,
    parseIpPattern,
    classifyIpPattern,
    Wildcard,
    splitByDelimiterWithEscapeCharacter,
    substringBetween,
    stripUrlCredentials,
    stripUrlValueCredentials,
    stripKnownUrlCredentials,
    stripSourceValueCredentials,
    stripConfigurationCredentials,
    sanitizeConfigurationForLog,
    stripErrorCredentials,
    // Exported so a test can compare them with the `x-credential-url` markers
    // in the configuration schema. A marked schema property without a matching
    // entry would silently change which strings use the strict parser.
    URL_VALUE_FIELDS,
    URL_LIST_FIELDS,
    CONFIGURATION_KEYS,
    SOURCE_KEYS,
};
