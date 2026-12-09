/* eslint-disable class-methods-use-this, max-classes-per-file */
const utils = require('../src/utils');
const { stripSourceCredentials } = require('../src/download');
const configurationSchema = require('../src/schemas/configuration.schema');

const { Wildcard } = utils;

describe('Wildcard', () => {
    it('compile a simple URL source', () => {
        let w = new Wildcard('test');
        expect(w.test('1test1')).toBe(true);
        expect(w.test('trara')).toBe(false);

        w = new Wildcard('t*est');
        expect(w.test('test')).toBe(true);
        expect(w.test('t123est')).toBe(true);
        expect(w.test('t12\n3est')).toBe(true);

        w = new Wildcard('/t.*est/');
        expect(w.test('test')).toBe(true);
        expect(w.test('t123est')).toBe(true);
    });
});

describe('stripUrlCredentials', () => {
    it.each([
        [
            'https://example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://user:secret@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://user@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://user%40name:p%40ss%3Aword@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            '//user:secret@example.org/list.txt',
            '//example.org/list.txt',
        ],
        [
            'http:/user:secret@example.org/list.txt',
            'http:/example.org/list.txt',
        ],
        [
            'https:user:secret@example.org/list.txt',
            'https:example.org/list.txt',
        ],
        [
            'https:\\user:secret@example.org\\list.txt',
            'https:\\example.org\\list.txt',
        ],
        [
            'https:\\\\user:secret@example.org\\list.txt',
            'https:\\\\example.org\\list.txt',
        ],
        [
            'HTTPS://user:secret@example.org/list.txt',
            'HTTPS://example.org/list.txt',
        ],
        [
            'See https://user:secret@example.org/list.txt and https://other:secret@example.net/other.txt',
            'See https://example.org/list.txt and https://example.net/other.txt',
        ],
        [
            'https://proxy.example.org/fetch?u=https://user:secret@raw.example.org/list.txt',
            'https://proxy.example.org/fetch?u=https://raw.example.org/list.txt',
        ],
        [
            'https://proxy.example.org/r/https://user:secret@raw.example.org/list.txt',
            'https://proxy.example.org/r/https://raw.example.org/list.txt',
        ],
        [
            'https://example.org/a,https://user:secret@raw.example.org/list.txt',
            'https://example.org/a,https://raw.example.org/list.txt',
        ],
        [
            'https://user:secret@example.org:8443/list.txt',
            'https://example.org:8443/list.txt',
        ],
        [
            'https://user:secret@[2001:db8::1]:8443/list.txt?query=1#fragment',
            'https://[2001:db8::1]:8443/list.txt?query=1#fragment',
        ],
        [
            'https://user:secret@example.org?query=1#fragment',
            'https://example.org?query=1#fragment',
        ],
        [
            'https://user:secret@example.org#fragment',
            'https://example.org#fragment',
        ],
        [
            'https://example.org/list@with@at.txt',
            'https://example.org/list@with@at.txt',
        ],
        [
            'https://example.org/a//b@c',
            'https://example.org/a//b@c',
        ],
        [
            "https://user:p'ss@example.org/list.txt",
            'https://example.org/list.txt',
        ],
        [
            "https://o'brien:p@ssw0rd@example.org/list.txt",
            'https://example.org/list.txt',
        ],
        [
            "https://o'brien:p@ssw0rd@example.org",
            'https://example.org',
        ],
        [
            'https://John Smith:p@ss@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://John Smith:p@ss@example.org',
            'https://example.org',
        ],
        [
            'https://J. Smith:secret@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://J. Smith:secret@example.org',
            'https://example.org',
        ],
        [
            'https://admin user:secret@example.org',
            'https://example.org',
        ],
        [
            'https://john smith:secret@example.org',
            'https://example.org',
        ],
        [
            '"https://o\'brien:secret@example.org"',
            '"https://example.org"',
        ],
        [
            '<https://John Smith:secret@example.org>',
            '<https://example.org>',
        ],
        [
            'https://user:p"s@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://user:p<s@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://user:p>s@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://user:p s@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'user:secret@example.org/list.txt',
            'user:secret@example.org/list.txt',
        ],
        [
            'test/dir/list.txt',
            'test/dir/list.txt',
        ],
        [
            'C:\\user:secret@example.org\\list.txt',
            'C:\\user:secret@example.org\\list.txt',
        ],
        [
            'C:/user@corp/list.txt',
            'C:/user@corp/list.txt',
        ],
        [
            'c:/user:secret@corp/list.txt',
            'c:/user:secret@corp/list.txt',
        ],
        [
            'ftp:/user:secret@example.org/list.txt',
            'ftp:/example.org/list.txt',
        ],
        [
            'ftp://user:secret@example.org/list.txt',
            'ftp://example.org/list.txt',
        ],
        [
            'https://user:p s s@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            ' https:///user:p s s@example.invalid/list.txt',
            ' https:///example.invalid/list.txt',
        ],
        [
            'https://user:p"s s@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://user:p"q"@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://example.org is maintained by user@example.com',
            'https://example.org is maintained by user@example.com',
        ],
        [
            'Сайт https://фильтры.рф Контакты: пишите на admin@example.org',
            'Сайт https://фильтры.рф Контакты: пишите на admin@example.org',
        ],
        [
            'List for https://intranet Contact: admin@example.org',
            'List for https://intranet Contact: admin@example.org',
        ],
        [
            'List for https://intranet Contact:admin@example.org',
            'List for https://intranet Contact:admin@example.org',
        ],
        [
            'List for https://my_host.org Contact: admin@example.org',
            'List for https://my_host.org Contact: admin@example.org',
        ],
        [
            'List for https://x Contact: admin@example.org',
            'List for https://x Contact: admin@example.org',
        ],
        [
            'List for https://x 联系: admin@example.org',
            'List for https://x 联系: admin@example.org',
        ],
        [
            'https://example.org, see foo@bar.com',
            'https://example.org, see foo@bar.com',
        ],
        [
            'https://user:secret@example.org and a@b',
            'https://example.org and a@b',
        ],
        [
            'https://user:secret@example.org and https://other:secret@example.net/x',
            'https://example.org and https://example.net/x',
        ],
        [
            'https://user:secret@example.org and https://other:secret@example.net',
            'https://example.org and https://example.net',
        ],
        [
            'https://user:secret@example.org and a@b',
            'https://example.org and a@b',
        ],
        [
            'https://John Smith: secret@example.org',
            'https://example.org',
        ],
        [
            'See https://John Smith: secret@example.org',
            'See https://example.org',
        ],
        [
            'https://user:1234, secret@example.org',
            'https://example.org',
        ],
        [
            'https://user:1234, secret@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'See https://user:1234, secret@example.org/list.txt',
            'See https://example.org/list.txt',
        ],
        [
            'https://example.org:8080 by admin@example.com',
            'https://example.org:8080 by admin@example.com',
        ],
        [
            'https://example.org:8080 by admin@example.com/path',
            'https://example.org:8080 by admin@example.com/path',
        ],
        [
            'https://localhost:8080, contact admin@example.com',
            'https://localhost:8080, contact admin@example.com',
        ],
        [
            'https://192.168.1.1:8080, contact admin@example.com',
            'https://192.168.1.1:8080, contact admin@example.com',
        ],
        [
            'Mirror at https://example.org:8080, contact admin@example.com',
            'Mirror at https://example.org:8080, contact admin@example.com',
        ],
        [
            'Mirror at https://example.org:8080, contact admin@example.com/path',
            'Mirror at https://example.org:8080, contact admin@example.com/path',
        ],
        [
            'Mirror at https://example.org:8080. Contact admin@example.com/path',
            'Mirror at https://example.org:8080. Contact admin@example.com/path',
        ],
        [
            'Mirror at https://example.org:8080; contact admin@example.com/path',
            'Mirror at https://example.org:8080; contact admin@example.com/path',
        ],
        [
            'Mirror at https://example.org:8080) contact admin@example.com/path',
            'Mirror at https://example.org:8080) contact admin@example.com/path',
        ],
        [
            'Maintained at https://example.org by john@example.com. Forum: https://forum.example.org/',
            'Maintained at https://example.org by john@example.com. Forum: https://forum.example.org/',
        ],
        [
            'https://John Smith:sekret@example.org by admin@example.com',
            'https://example.org by admin@example.com',
        ],
        [
            "https://o'brien:sekret@example.org by admin@example.com",
            'https://example.org by admin@example.com',
        ],
        [
            "https://o'brien:pass phrase@example.org",
            'https://example.org',
        ],
        [
            'https://John Smith:pass phrase@example.org',
            'https://example.org',
        ],
        [
            "https://o'brien:pass phrase@example.org by admin@example.com",
            'https://example.org by admin@example.com',
        ],
        [
            'https://example.org for more info, contact admin@example.org/help.',
            'https://example.org for more info, contact admin@example.org/help.',
        ],
        [
            'See https://example.org or mailto:admin@example.com for support',
            'See https://example.org or mailto:admin@example.com for support',
        ],
        [
            'See https://example.org or e-mail:admin@example.com for support',
            'See https://example.org or e-mail:admin@example.com for support',
        ],
        [
            'See https://example.org or Email:admin@example.com for support',
            'See https://example.org or Email:admin@example.com for support',
        ],
        [
            'Homepage "https://example.org". Contact: admin@example.com. Thanks!',
            'Homepage "https://example.org". Contact: admin@example.com. Thanks!',
        ],
        [
            'Filter list for Corp. Homepage: https://example.org. Contact: admin@example.com',
            'Filter list for Corp. Homepage: https://example.org. Contact: admin@example.com',
        ],
        [
            'Mirror of https://example.org, maintainer: admin@example.com',
            'Mirror of https://example.org, maintainer: admin@example.com',
        ],
        [
            '(https://example.org) Contact: admin@example.com',
            '(https://example.org) Contact: admin@example.com',
        ],
        [
            'https://[2001:db8::1] by admin@example.com',
            'https://[2001:db8::1] by admin@example.com',
        ],
        [
            'https://[2001:db8::1]. Contact: admin@example.com',
            'https://[2001:db8::1]. Contact: admin@example.com',
        ],
        [
            'https://user:secret@[2001:db8::1] by admin@example.com',
            'https://[2001:db8::1] by admin@example.com',
        ],
        [
            'https://user:secret@[2001:db8::1]. Contact: admin@example.com',
            'https://[2001:db8::1]. Contact: admin@example.com',
        ],
        [
            'https://user:p@ss word@example.org',
            'https://example.org',
        ],
        [
            'https://user:p@ss"word@example.org',
            'https://example.org',
        ],
        [
            'https://user:p@ss<word@example.org',
            'https://example.org',
        ],
        [
            'https://user:p@ss word@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://user:p@ss word@example.org by admin@example.com',
            'https://example.org by admin@example.com',
        ],
        [
            'https://example.org: Contact admin@example.com',
            'https://example.org: Contact admin@example.com',
        ],
        [
            'https://myhost, contact: admin@example.org',
            'https://myhost, contact: admin@example.org',
        ],
        [
            'https://user, name:secret@example.org',
            'https://example.org',
        ],
    ])('strips credentials from %s', (url, expected) => {
        expect(utils.stripUrlCredentials(url)).toBe(expected);
    });

    it('returns a non-string value unchanged', () => {
        expect(utils.stripUrlCredentials(undefined)).toBeUndefined();
        expect(utils.stripUrlCredentials(null)).toBeNull();
    });

    it('does not treat a double slash inside a path as a new URL', () => {
        const text = 'https://example.org/a//b@c';

        expect(utils.stripUrlCredentials(text)).toBe(text);
        expect(utils.stripUrlCredentials(`${text} and https://user:secret@example.net/x`))
            .toBe(`${text} and https://example.net/x`);
    });

    it('does not change a rendered configuration that has no credentials', () => {
        const configuration = {
            homepage: 'https://example.org',
            exclusions: ['@@||good.example^'],
            sources: [{ source: 'lists/a.txt' }],
        };
        const dump = JSON.stringify(configuration);

        expect(utils.stripUrlCredentials(dump)).toBe(dump);
    });

    it('handles long strings in linear time', () => {
        // Jest does not fail a synchronous test that runs past its timeout,
        // so the test needs a wall-clock bound. The bound is generous: a
        // quadratic scan needs about 19 seconds for this input, while a linear
        // scan takes milliseconds. A loaded runner cannot fail the bound.
        // The credentialed URL reaches the port heuristic, which used to retry
        // from every position inside the long password.
        const plainText = 'a'.repeat(200_000);
        const longPassword = 'b'.repeat(200_000);
        const credentialedUrl = `https://reader:${longPassword}@example.org/list.txt`;
        // Every URL start used to rescan the rest of the string for the
        // authority end, and the strict parser scanned back to index 0 when
        // the input had no `@`. Both scans must use the lookup tables.
        const repeatedUrlStarts = 'https:a '.repeat(20_000);
        // The value parser must not scan the text up to a far `@` for every
        // URL start.
        const proseWithEmail = `${'https:example.org '.repeat(10_000)}admin@example.com`;
        // The strict malformed-userinfo scan must stay within the value. It
        // used to walk back to the last `@` in the whole string for every URL
        // start, which is quadratic on many at signs.
        const manyAtSigns = 'https:x#a@b '.repeat(20_000);
        const startedAt = Date.now();

        expect(utils.stripUrlCredentials(plainText)).toBe(plainText);
        expect(utils.stripUrlCredentials(credentialedUrl)).toBe('https://example.org/list.txt');
        expect(utils.stripUrlCredentials(repeatedUrlStarts)).toBe(repeatedUrlStarts);
        expect(utils.stripKnownUrlCredentials(repeatedUrlStarts)).toBe(repeatedUrlStarts);
        expect(utils.stripUrlCredentials(proseWithEmail)).toBe(proseWithEmail);
        expect(utils.stripKnownUrlCredentials(manyAtSigns)).toBe(manyAtSigns);
        expect(Date.now() - startedAt).toBeLessThan(3000);
    });
});

describe('stripUrlValueCredentials', () => {
    it.each([
        [
            'https://user:secret@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://user:p s s@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://user:p"s@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            "https://user:p'ss@example.org/list.txt",
            'https://example.org/list.txt',
        ],
        [
            '//user:p s s@example.org/list.txt',
            '//example.org/list.txt',
        ],
        [
            'https:user:p s s@example.org/list.txt',
            'https:example.org/list.txt',
        ],
        [
            'https:\\user:p s s@example.org\\list.txt',
            'https:\\example.org\\list.txt',
        ],
        [
            'https://example.org/a//b@c',
            'https://example.org/a//b@c',
        ],
        [
            'C:\\user:secret@example.org\\list.txt',
            'C:\\user:secret@example.org\\list.txt',
        ],
        [
            'C:/user@corp/list.txt',
            'C:/user@corp/list.txt',
        ],
        [
            ' https://user:secret@example.org/list.txt',
            ' https://example.org/list.txt',
        ],
        [
            '\thttps://user:secret@example.org/list.txt',
            '\thttps://example.org/list.txt',
        ],
        [
            '<https://user:secret@example.org/>',
            '<https://example.org/>',
        ],
        [
            '"https://user:secret@example.org/"',
            '"https://example.org/"',
        ],
        [
            'See https://user:secret@example.org/list.txt',
            'See https://example.org/list.txt',
        ],
        [
            'https://user:p"s s@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://user:p"q"@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://user:p\t s@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://example.org is maintained by user@example.com',
            'https://example.org is maintained by user@example.com',
        ],
        [
            'Сайт https://фильтры.рф Контакты: пишите на admin@example.org',
            'Сайт https://фильтры.рф Контакты: пишите на admin@example.org',
        ],
        [
            'List for https://intranet Contact: admin@example.org',
            'List for https://intranet Contact: admin@example.org',
        ],
        [
            'List for https://intranet Contact:admin@example.org',
            'List for https://intranet Contact:admin@example.org',
        ],
        [
            'List for https://my_host.org Contact: admin@example.org',
            'List for https://my_host.org Contact: admin@example.org',
        ],
        [
            'List for https://x Contact: admin@example.org',
            'List for https://x Contact: admin@example.org',
        ],
        [
            'List for https://x 联系: admin@example.org',
            'List for https://x 联系: admin@example.org',
        ],
        [
            'https://example.org, see foo@bar.com',
            'https://example.org, see foo@bar.com',
        ],
        [
            "https://o'brien:secret@example.org/list.txt",
            'https://example.org/list.txt',
        ],
        [
            'https://John Smith:secret@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            "https://o'brien:p@ssw0rd@example.org/list.txt",
            'https://example.org/list.txt',
        ],
        [
            "https://o'brien:p@ssw0rd@example.org",
            'https://example.org',
        ],
        [
            'https://John Smith:p@ss@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://John Smith:p@ss@example.org',
            'https://example.org',
        ],
        [
            'https://J. Smith:secret@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://user: secret@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            "https://o'brien:secret@example.org",
            'https://example.org',
        ],
        [
            'https://John Smith:secret@example.org',
            'https://example.org',
        ],
        [
            'https://J. Smith:secret@example.org',
            'https://example.org',
        ],
        [
            'https://admin user:secret@example.org',
            'https://example.org',
        ],
        [
            'https://john smith:secret@example.org',
            'https://example.org',
        ],
        [
            'https://J. Smith:secret@example.org by admin@example.com',
            'https://example.org by admin@example.com',
        ],
        [
            'https://user: secret@example.org',
            'https://example.org',
        ],
        [
            'https://example.org team: contact@example.com',
            'https://example.org team: contact@example.com',
        ],
        [
            'https://John Smith: secret@example.org',
            'https://example.org',
        ],
        [
            'See https://John Smith: secret@example.org',
            'See https://example.org',
        ],
        [
            'https://user:1234, secret@example.org',
            'https://example.org',
        ],
        [
            'https://user:1234, secret@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'See https://user:1234, secret@example.org/list.txt',
            'See https://example.org/list.txt',
        ],
        [
            'https://example.org:8080 by admin@example.com',
            'https://example.org:8080 by admin@example.com',
        ],
        [
            'https://example.org:8080 by admin@example.com/path',
            'https://example.org:8080 by admin@example.com/path',
        ],
        [
            'https://localhost:8080, contact admin@example.com',
            'https://localhost:8080, contact admin@example.com',
        ],
        [
            'https://192.168.1.1:8080, contact admin@example.com',
            'https://192.168.1.1:8080, contact admin@example.com',
        ],
        [
            'Mirror at https://example.org:8080, contact admin@example.com',
            'Mirror at https://example.org:8080, contact admin@example.com',
        ],
        [
            'Mirror at https://example.org:8080, contact admin@example.com/path',
            'Mirror at https://example.org:8080, contact admin@example.com/path',
        ],
        [
            'Mirror at https://example.org:8080. Contact admin@example.com/path',
            'Mirror at https://example.org:8080. Contact admin@example.com/path',
        ],
        [
            'Mirror at https://example.org:8080; contact admin@example.com/path',
            'Mirror at https://example.org:8080; contact admin@example.com/path',
        ],
        [
            'Mirror at https://example.org:8080) contact admin@example.com/path',
            'Mirror at https://example.org:8080) contact admin@example.com/path',
        ],
        [
            'Maintained at https://example.org by john@example.com. Forum: https://forum.example.org/',
            'Maintained at https://example.org by john@example.com. Forum: https://forum.example.org/',
        ],
        [
            'https://John Smith:sekret@example.org by admin@example.com',
            'https://example.org by admin@example.com',
        ],
        [
            "https://o'brien:sekret@example.org by admin@example.com",
            'https://example.org by admin@example.com',
        ],
        [
            "https://o'brien:pass phrase@example.org",
            'https://example.org',
        ],
        [
            'https://John Smith:pass phrase@example.org',
            'https://example.org',
        ],
        [
            "https://o'brien:pass phrase@example.org by admin@example.com",
            'https://example.org by admin@example.com',
        ],
        [
            'https://example.org for more info, contact admin@example.org/help.',
            'https://example.org for more info, contact admin@example.org/help.',
        ],
        [
            'See https://example.org or mailto:admin@example.com for support',
            'See https://example.org or mailto:admin@example.com for support',
        ],
        [
            'See https://example.org or e-mail:admin@example.com for support',
            'See https://example.org or e-mail:admin@example.com for support',
        ],
        [
            'See https://example.org or Email:admin@example.com for support',
            'See https://example.org or Email:admin@example.com for support',
        ],
        [
            'Homepage "https://example.org". Contact: admin@example.com. Thanks!',
            'Homepage "https://example.org". Contact: admin@example.com. Thanks!',
        ],
        [
            'Filter list for Corp. Homepage: https://example.org. Contact: admin@example.com',
            'Filter list for Corp. Homepage: https://example.org. Contact: admin@example.com',
        ],
        [
            'Mirror of https://example.org, maintainer: admin@example.com',
            'Mirror of https://example.org, maintainer: admin@example.com',
        ],
        [
            '(https://example.org) Contact: admin@example.com',
            '(https://example.org) Contact: admin@example.com',
        ],
        [
            'https://[2001:db8::1] by admin@example.com',
            'https://[2001:db8::1] by admin@example.com',
        ],
        [
            'https://[2001:db8::1]. Contact: admin@example.com',
            'https://[2001:db8::1]. Contact: admin@example.com',
        ],
        [
            'https://user:secret@[2001:db8::1] by admin@example.com',
            'https://[2001:db8::1] by admin@example.com',
        ],
        [
            'https://user:secret@[2001:db8::1]. Contact: admin@example.com',
            'https://[2001:db8::1]. Contact: admin@example.com',
        ],
        [
            'https://user:secret@example.org and a@b',
            'https://example.org and a@b',
        ],
        [
            'https://proxy.example.org/fetch?u=https://user:secret@raw.example.org/list.txt',
            'https://proxy.example.org/fetch?u=https://raw.example.org/list.txt',
        ],
        [
            'https://proxy.example.org/r/https://user:secret@raw.example.org/list.txt',
            'https://proxy.example.org/r/https://raw.example.org/list.txt',
        ],
        [
            'https://example.org/a,https://user:secret@raw.example.org/list.txt',
            'https://example.org/a,https://raw.example.org/list.txt',
        ],
        [
            'https://user:p@ss word@example.org',
            'https://example.org',
        ],
        [
            'https://user:p@ss"word@example.org',
            'https://example.org',
        ],
        [
            'https://user:p@ss<word@example.org',
            'https://example.org',
        ],
        [
            'https://user:p@ss word@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://user:p@ss word@example.org by admin@example.com',
            'https://example.org by admin@example.com',
        ],
        [
            'https://example.org: Contact admin@example.com',
            'https://example.org: Contact admin@example.com',
        ],
        [
            'https://myhost, contact: admin@example.org',
            'https://myhost, contact: admin@example.org',
        ],
        [
            'https://user, name:secret@example.org',
            'https://example.org',
        ],
    ])('strips credentials from %s', (url, expected) => {
        expect(utils.stripUrlValueCredentials(url)).toBe(expected);
    });

    it('returns a non-string value unchanged', () => {
        expect(utils.stripUrlValueCredentials(undefined)).toBeUndefined();
        expect(utils.stripUrlValueCredentials(null)).toBeNull();
    });

    it('strips credentials when the path contains @', () => {
        expect(utils.stripUrlValueCredentials('https://John Smith:secret@example.org/list@with@at.txt'))
            .toBe('https://example.org/list@with@at.txt');
        expect(utils.stripUrlValueCredentials("https://o'brien:secret@example.org/list@with@at.txt"))
            .toBe('https://example.org/list@with@at.txt');
    });
});

describe('credential sanitizer prose families', () => {
    // One row per host shape and separator. A prose tail after a path-less URL
    // must stay unchanged, while the same value with userinfo must lose only
    // the userinfo. The cross product closes the class that single rows missed:
    // `https://example.org: Contact ...` and
    // `https://myhost, contact: ...` both regressed while their neighbours
    // passed.
    const hosts = [
        'example.org',
        'intranet',
        'my_host.org',
        'фильтры.рф',
        '[2001:db8::1]',
        '127.0.0.1',
    ];
    const separators = [' ', ':', ',', ';', '.'];
    const rows = hosts.flatMap((host) => separators.map((separator) => {
        const prose = `https://${host}${separator} Contact: admin@example.org`;
        const credentialed = `https://user:secret@${host}${separator} Contact: admin@example.org`;

        return [host, separator, prose, credentialed];
    }));

    it.each(rows)('keeps prose after a %s host with the %j separator', (host, separator, prose) => {
        expect(utils.stripUrlCredentials(prose)).toBe(prose);
        expect(utils.stripUrlValueCredentials(prose)).toBe(prose);
    });

    it.each(rows)('redacts userinfo before a %s host with the %j separator', (host, separator, prose, credentialed) => {
        expect(utils.stripUrlCredentials(credentialed)).toBe(prose);
        expect(utils.stripUrlValueCredentials(credentialed)).toBe(prose);
    });
});

describe('stripKnownUrlCredentials', () => {
    it.each([
        [
            'https://user:secret@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://user:secret@example.org',
            'https://example.org',
        ],
        [
            "https://o'brien:secret@example.org/list.txt",
            'https://example.org/list.txt',
        ],
        [
            "https://o'brien:secret@example.org",
            'https://example.org',
        ],
        [
            'https://John Smith:secret@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://John Smith:secret@example.org',
            'https://example.org',
        ],
        [
            "https://o'brien:p@ssw0rd@example.org/list.txt",
            'https://example.org/list.txt',
        ],
        [
            "https://o'brien:p@ssw0rd@example.org",
            'https://example.org',
        ],
        [
            'https://John Smith:p@ss@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://John Smith:p@ss@example.org',
            'https://example.org',
        ],
        [
            'https://J. Smith:secret@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://J. Smith:secret@example.org',
            'https://example.org',
        ],
        [
            'https://admin user:secret@example.org',
            'https://example.org',
        ],
        [
            'https://john smith:secret@example.org',
            'https://example.org',
        ],
        [
            'https://user: secret@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://user: secret@example.org',
            'https://example.org',
        ],
        [
            'https://user:p@s s@example.invalid/list.txt',
            'https://example.invalid/list.txt',
        ],
        [
            ' https://user:p s s@example.invalid/list.txt',
            ' https://example.invalid/list.txt',
        ],
        [
            '<https://user:p"s s@example.org/>',
            '<https://example.org/>',
        ],
        [
            'See https://user:p"q"@example.org/list.txt',
            'See https://example.org/list.txt',
        ],
        [
            'https://example.org:8080/list.txt',
            'https://example.org:8080/list.txt',
        ],
        [
            'C:\\user:secret@example.org\\list.txt',
            'C:\\user:secret@example.org\\list.txt',
        ],
        [
            'C:/user@corp/list.txt',
            'C:/user@corp/list.txt',
        ],
        [
            'https://proxy.example.org/fetch?u=https://user:secret@raw.example.org/list.txt',
            'https://proxy.example.org/fetch?u=https://raw.example.org/list.txt',
        ],
        [
            'https://proxy.example.org/r/https://user:secret@raw.example.org/list.txt',
            'https://proxy.example.org/r/https://raw.example.org/list.txt',
        ],
        [
            'https://example.org/a,https://user:secret@raw.example.org/list.txt',
            'https://example.org/a,https://raw.example.org/list.txt',
        ],
    ])('strips credentials from %s', (url, expected) => {
        expect(utils.stripKnownUrlCredentials(url)).toBe(expected);
    });

    it.each([
        [
            'https://user:pa?ss@example.org/f.txt',
            'https://example.org/f.txt',
        ],
        [
            'https://user:pa#ss@example.org/f.txt',
            'https://example.org/f.txt',
        ],
        [
            'http://admin:#Secret1@localhost/f.txt',
            'http://localhost/f.txt',
        ],
        [
            'http://admin:?Secret1@localhost/f.txt',
            'http://localhost/f.txt',
        ],
        [
            'https://admin:2024#Secret1@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://admin:2024?Secret1@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'https://admin:2024#Secret1@b',
            'https://b',
        ],
        [
            'http://user:#Secret1@fileserver?format=adblock',
            'http://fileserver?format=adblock',
        ],
        [
            'http://user:?Secret1@fileserver',
            'http://fileserver',
        ],
        [
            'http://user:#Secret1@fileserver#section',
            'http://fileserver#section',
        ],
        [
            'https://admin:2024#Secret1@fileserver/list.txt',
            'https://fileserver/list.txt',
        ],
        [
            'https://admin:2024#Secret1@example.org/path@x',
            'https://example.org/path@x',
        ],
        [
            'https://proxy.example.org/fetch?u=https://user:pa?ss@raw.example.org/list.txt',
            'https://proxy.example.org/fetch?u=https://raw.example.org/list.txt',
        ],
    ])('strips a malformed password that contains ? or #: %s', (url, expected) => {
        expect(utils.stripKnownUrlCredentials(url)).toBe(expected);
    });

    it.each([
        'https://example.org:8080#contact@example.org',
        'https://example.org:8080?x@y',
        'https://example.org:?email=user@example.com',
        'https://localhost:8080#contact@example.org',
        'https://[::1]:8080#contact@example.org',
        'https://myhost:8080/path?email=user@example.com',
        'https://myhost:8080/path#contact@example.org',
    ])('keeps a valid url with a port and an at sign in the query or fragment: %s', (url) => {
        expect(utils.stripKnownUrlCredentials(url)).toBe(url);
    });

    it('treats a single-label port with a query at sign as userinfo', () => {
        // A digit-first password and a port are lexically identical. The
        // query form has no path to tell them apart, so the password form
        // wins to avoid a leak. The path form is kept by the path bound in
        // the malformed-userinfo scan.
        expect(utils.stripKnownUrlCredentials('https://myhost:8080?email=user@example.com'))
            .toBe('https://example.com');
    });

    it('keeps a path file name with an at sign but no password', () => {
        const url = 'https://example.org/dir/user@example.net/list.txt';

        expect(utils.stripKnownUrlCredentials(url)).toBe(url);
    });

    it('does not scan a credential-shaped query or fragment in a known URL', () => {
        const url = 'https://example.org/?q=user:secret@example.net';

        expect(utils.stripKnownUrlCredentials(url)).toBe(url);
    });

    it('does not scan a credential-shaped path in a known URL', () => {
        // A path segment is usually a file name, not userinfo, so the
        // authority-only parser keeps it. Source values use
        // `stripSourceCredentials()` and scan the path.
        const url = 'https://commons.wikimedia.org/wiki/File:Logo@2x.png';

        expect(utils.stripKnownUrlCredentials(url)).toBe(url);
    });

    it('does not scan credential-shaped path segments in a known URL', () => {
        const url = 'https://example.org/dir/user:secret@example.net/missing.txt';

        expect(utils.stripKnownUrlCredentials(url)).toBe(url);
    });

    it('returns a non-string value unchanged', () => {
        expect(utils.stripKnownUrlCredentials(undefined)).toBeUndefined();
        expect(utils.stripKnownUrlCredentials(null)).toBeNull();
    });
});

describe('stripSourceValueCredentials', () => {
    it.each([
        [
            'the authority',
            'https://user:secret@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'the path',
            'https://example.org/dir/user:secret@example.net/missing.txt',
            'https://example.org/dir/example.net/missing.txt',
        ],
        [
            'the path with a query and a fragment',
            'https://example.org/dir/user:secret@example.net/missing.txt?x=1#top',
            'https://example.org/dir/example.net/missing.txt?x=1#top',
        ],
        [
            'the path after a leading space',
            ' https://example.org/dir/user:secret@example.net/x',
            ' https://example.org/dir/example.net/x',
        ],
        [
            'the path after a leading tab',
            '\thttps://example.org/dir/user:secret@example.net/x',
            '\thttps://example.org/dir/example.net/x',
        ],
        [
            'a local path',
            '/tmp/dir/user:secret@example.org/list.txt',
            '/tmp/dir/example.org/list.txt',
        ],
        [
            'a path with a username that contains @',
            'https://example.org/dir/email@example.com:secret@example.net/x',
            'https://example.org/dir/example.net/x',
        ],
        [
            'a path with a backslash separator',
            'https://host\\dir\\user:secret@host\\file',
            'https://host\\dir\\host\\file',
        ],
        [
            'a path after a single slash',
            'https:/host/dir/user:secret@host/file',
            'https:/host/dir/host/file',
        ],
        [
            'a path after a single slash and a file scheme',
            'file:/dir/user:secret@host/file',
            'file:/dir/host/file',
        ],
        [
            'two credentials in one path',
            'https://example.org/user:a@host/dir/user:b@host/file',
            'https://example.org/host/dir/host/file',
        ],
    ])('removes credentials from %s of a source', (_, source, sanitized) => {
        expect(utils.stripSourceValueCredentials(source)).toBe(sanitized);
    });

    it('leaves a scheme-less value for the package pass', () => {
        expect(utils.stripSourceValueCredentials('user:secret@example.org/list.txt'))
            .toBe('user:secret@example.org/list.txt');
    });

    it('keeps a path file name with an at sign but no password', () => {
        const source = 'https://example.org/dir/user@example.net/list.txt';

        expect(utils.stripSourceValueCredentials(source)).toBe(source);
    });

    it('scans a long path in linear time when the credential is in the last segment', () => {
        const longPath = '/x'.repeat(20000);
        const url = `https://example.org${longPath}/user:secret@example.net/x`;
        const expected = `https://example.org${longPath}/example.net/x`;
        const start = process.hrtime.bigint();

        const sanitized = utils.stripSourceValueCredentials(url);

        const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
        expect(sanitized).toBe(expected);
        // The previous whole-remainder scan was quadratic: this input took
        // about 30 seconds, so a generous bound still catches a regression.
        expect(elapsedMs).toBeLessThan(1000);
    });
});

describe('stripConfigurationCredentials', () => {
    it('returns a sanitized copy without changing the original configuration', () => {
        const configuration = {
            name: 'Test filter',
            homepage: 'https://user:secret@example.org/',
            exclusions_sources: ['https://user:secret@example.org/exclusions.txt'],
            inclusions_sources: ['https://user:secret@example.org/inclusions.txt'],
            sources: [
                {
                    name: 'source 1',
                    source: 'https://user:secret@example.org/list.txt',
                    exclusions_sources: ['https://user:secret@example.org/source-exclusions.txt'],
                    inclusions_sources: ['https://user:secret@example.org/source-inclusions.txt'],
                },
            ],
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized).not.toBe(configuration);
        expect(sanitized).not.toEqual(configuration);
        expect(sanitized.name).toBe('Test filter');
        expect(sanitized.homepage).toBe('https://example.org/');
        expect(sanitized.exclusions_sources).toEqual(['https://example.org/exclusions.txt']);
        expect(sanitized.inclusions_sources).toEqual(['https://example.org/inclusions.txt']);
        expect(sanitized.sources[0].source).toBe('https://example.org/list.txt');
        expect(sanitized.sources[0].exclusions_sources).toEqual(['https://example.org/source-exclusions.txt']);
        expect(sanitized.sources[0].inclusions_sources).toEqual(['https://example.org/source-inclusions.txt']);

        expect(configuration.homepage).toBe('https://user:secret@example.org/');
        expect(configuration.sources[0].source).toBe('https://user:secret@example.org/list.txt');
    });

    it('sanitizes known URL fields with whitespace and quotes in userinfo', () => {
        const configuration = {
            homepage: 'https://user:p s s@example.org/',
            sources: [
                {
                    source: 'https://user:p s s@example.org/list.txt',
                    exclusions_sources: ['https://user:p s s@example.org/exclusions.txt'],
                    inclusions_sources: ['https://user:p"s@example.org/inclusions.txt'],
                },
            ],
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized.homepage).toBe('https://example.org/');
        expect(sanitized.sources[0].source).toBe('https://example.org/list.txt');
        expect(sanitized.sources[0].exclusions_sources).toEqual(['https://example.org/exclusions.txt']);
        expect(sanitized.sources[0].inclusions_sources).toEqual(['https://example.org/inclusions.txt']);
        expect(configuration.homepage).toBe('https://user:p s s@example.org/');
    });

    it('sanitizes known URL fields with a quote or space in the username', () => {
        const configuration = {
            homepage: "https://o'brien:secret@example.org",
            sources: [
                {
                    source: 'https://John Smith:secret@example.org/list.txt',
                },
            ],
            exclusions_sources: ['https://user: secret@example.org/exclusions.txt'],
            inclusions_sources: 'https://user:p@s s@example.org/inclusions.txt',
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized.homepage).toBe('https://example.org');
        expect(sanitized.sources[0].source).toBe('https://example.org/list.txt');
        expect(sanitized.exclusions_sources).toEqual(['https://example.org/exclusions.txt']);
        expect(sanitized.inclusions_sources).toBe('https://example.org/inclusions.txt');
        expect(configuration.homepage).toBe("https://o'brien:secret@example.org");
        expect(configuration.sources[0].source).toBe('https://John Smith:secret@example.org/list.txt');
    });

    it('sanitizes path-less known URL fields with a literal @ in the password', () => {
        const configuration = {
            homepage: 'https://user:p@s s@example.org',
            sources: [
                {
                    source: 'https://user:p@s s@example.org',
                    exclusions_sources: ['https://user:p@s s@example.org'],
                    inclusions_sources: 'https://user:p@s s@example.org',
                },
            ],
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized.homepage).toBe('https://example.org');
        expect(sanitized.sources[0].source).toBe('https://example.org');
        expect(sanitized.sources[0].exclusions_sources).toEqual(['https://example.org']);
        expect(sanitized.sources[0].inclusions_sources).toBe('https://example.org');
        expect(configuration.homepage).toBe('https://user:p@s s@example.org');
    });

    it('keeps prose that looks like a port', () => {
        const configuration = {
            description: 'https://example.org:8080 by admin@example.com',
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized.description).toBe(configuration.description);
    });

    it('keeps prose with a port on a host-like token and punctuation', () => {
        const configuration = {
            description: 'Mirror at https://example.org:8080, contact admin@example.com',
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized.description).toBe(configuration.description);
    });

    it('keeps prose that starts a label after a URL', () => {
        const configuration = {
            description: 'https://example.org team: contact@example.com',
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized.description).toBe(configuration.description);
    });

    it('sanitizes a description with a space in the username and after the password colon', () => {
        const configuration = {
            description: 'Mirror https://John Smith: secret@example.org',
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized.description).toBe('Mirror https://example.org');
    });

    it('sanitizes a description with a numeric password followed by punctuation', () => {
        const configuration = {
            description: 'Mirror https://user:1234, secret@example.org/list.txt',
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized.description).toBe('Mirror https://example.org/list.txt');
    });

    it('sanitizes values under unknown keys with the strict parser', () => {
        const configuration = {
            name: 'test',
            sources: [
                {
                    url: 'https://John Smith: secret@example.org',
                },
            ],
            unknown: 'https://user:1234, secret@example.org/list.txt',
            // A path-less value with a literal `@` and a space in the password
            // is sanitized only by the strict parser.
            unknownLiteralAt: 'https://user:p@s s@example.org',
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized.sources[0].url).toBe('https://example.org');
        expect(sanitized.unknown).toBe('https://example.org/list.txt');
        expect(sanitized.unknownLiteralAt).toBe('https://example.org');
        expect(configuration.sources[0].url).toBe('https://John Smith: secret@example.org');
        expect(configuration.unknown).toBe('https://user:1234, secret@example.org/list.txt');
        expect(configuration.unknownLiteralAt).toBe('https://user:p@s s@example.org');
    });

    it('sanitizes nested values under unknown keys', () => {
        const configuration = {
            unknown: {
                nested: ['https://John Smith: secret@example.org'],
            },
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized.unknown.nested).toEqual(['https://example.org']);
    });

    it('sanitizes URL object keys', () => {
        const configuration = {
            'https://user:secret@example.org/key.txt': 'value',
            'https://user:p"s@example.org/other.txt': 'value',
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized['https://example.org/key.txt']).toBe('value');
        expect(sanitized['https://example.org/other.txt']).toBe('value');
        expect(configuration['https://user:secret@example.org/key.txt']).toBe('value');
    });

    it('sanitizes URL object keys with whitespace in userinfo', () => {
        // Keys are never prose, so the strict parser must handle a whitespace
        // in the username and in the password.
        const configuration = {
            'https:John Smith:pa ss@example.org': 'value',
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized).toEqual({ 'https:example.org': 'value' });
        expect(configuration['https:John Smith:pa ss@example.org']).toBe('value');
    });

    it('sanitizes every string in malformed configuration shapes', () => {
        const configuration = {
            homepage: ['https://user:secret@example.org/'],
            exclusions_sources: 'https://user:secret@example.org/exclusions.txt',
            sources: [
                'https://user:secret@example.org/source.txt',
                {
                    url: 'https://user:secret@example.org/misspelled.txt',
                    source: ['https://user:secret@example.org/source-array.txt'],
                },
            ],
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized).toEqual({
            homepage: ['https://example.org/'],
            exclusions_sources: 'https://example.org/exclusions.txt',
            sources: [
                'https://example.org/source.txt',
                {
                    url: 'https://example.org/misspelled.txt',
                    source: ['https://example.org/source-array.txt'],
                },
            ],
        });
        expect(configuration.homepage[0]).toBe('https://user:secret@example.org/');
        expect(configuration.sources[1].url).toBe('https://user:secret@example.org/misspelled.txt');
    });

    it('sanitizes a malformed source string with whitespace in userinfo', () => {
        const configuration = {
            sources: ['https://user:p s s@example.org/source.txt'],
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized.sources).toEqual(['https://example.org/source.txt']);
        expect(configuration.sources[0]).toBe('https://user:p s s@example.org/source.txt');
    });

    it('does not change prose that starts with a URL', () => {
        const configuration = {
            description: 'https://example.org is maintained by user@example.com',
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized.description).toBe(configuration.description);
    });

    it('sanitizes strings in class instances', () => {
        class Source {
            constructor(source) {
                this.source = source;
            }
        }

        const configuration = {
            sources: [new Source('https://user:secret@example.org/list.txt')],
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized.sources[0].source).toBe('https://example.org/list.txt');
        expect(configuration.sources[0].source).toBe('https://user:secret@example.org/list.txt');
    });

    it('sanitizes a configuration that is itself a class instance', () => {
        class Configuration {
            constructor() {
                this.sources = [
                    { source: 'https://user:secret@example.org/list.txt' },
                ];
            }
        }

        const configuration = new Configuration();
        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized).toBeInstanceOf(Configuration);
        expect(sanitized.sources[0].source).toBe('https://example.org/list.txt');
        expect(configuration.sources[0].source).toBe('https://user:secret@example.org/list.txt');
    });
});

describe('sanitizeConfigurationForLog', () => {
    it('requires a source sanitizer', () => {
        expect(() => utils.sanitizeConfigurationForLog({})).toThrow(TypeError);
        expect(() => utils.stripConfigurationCredentials({})).toThrow(TypeError);
    });

    it('does not change a configuration with a path-less URL and a later email', () => {
        // Re-scanning the rendered document treated the text between the
        // path-less homepage and the email as userinfo. The description key
        // disappeared and the homepage changed.
        const configuration = {
            homepage: 'https://example.org',
            description: 'admin@example.com',
            sources: [{ source: 'list.txt' }],
        };

        const sanitized = utils.sanitizeConfigurationForLog(configuration, stripSourceCredentials);
        const dump = JSON.stringify(sanitized, 0, 4);

        expect(dump).toBe(JSON.stringify(configuration, 0, 4));
    });

    it('does not change a rendered configuration that has no credentials', () => {
        const configuration = {
            homepage: 'https://example.org',
            exclusions: ['@@||good.example^'],
            sources: [{ source: 'lists/a.txt' }],
        };

        const dump = JSON.stringify(utils.sanitizeConfigurationForLog(configuration, stripSourceCredentials), 0, 4);

        expect(dump).toBe(JSON.stringify(configuration, 0, 4));
    });

    it('sanitizes a credentialed source in a rendered configuration with exclusions', () => {
        const configuration = {
            homepage: 'https://example.org',
            exclusions: ['@@||good.example^'],
            sources: [{ source: 'https://user:secret@example.org/list.txt' }],
        };

        const dump = JSON.stringify(utils.sanitizeConfigurationForLog(configuration, stripSourceCredentials), 0, 4);

        expect(dump).toContain('"homepage": "https://example.org"');
        expect(dump).toContain('"@@||good.example^"');
        expect(dump).toContain('"source": "https://example.org/list.txt"');
        expect(dump).not.toContain('secret');
    });

    it('sanitizes a credential-shaped path in a source but not in a homepage', () => {
        const configuration = {
            homepage: 'https://commons.wikimedia.org/wiki/File:Logo@2x.png',
            sources: [{ source: 'https://commons.wikimedia.org/wiki/File:Logo@2x.png' }],
        };

        const dump = JSON.stringify(utils.sanitizeConfigurationForLog(configuration, stripSourceCredentials), 0, 4);

        // A path `name@` is usually a file name, so only a source value scans
        // it.
        expect(dump).toContain('"homepage": "https://commons.wikimedia.org/wiki/File:Logo@2x.png"');
        expect(dump).toContain('"source": "https://commons.wikimedia.org/wiki/2x.png"');
    });

    it('sanitizes a scheme-less source in a rendered configuration', () => {
        const configuration = {
            sources: [{ source: 'user:secret@example.org/list.txt' }],
        };

        const dump = JSON.stringify(utils.sanitizeConfigurationForLog(configuration, stripSourceCredentials), 0, 4);

        expect(dump).toContain('"source": "example.org/list.txt"');
        expect(dump).not.toContain('secret');
    });

    it('sanitizes a scheme-less source password that starts with whitespace', () => {
        const configuration = {
            sources: [{ source: 'user: secret@example.org/list.txt' }],
        };

        const dump = JSON.stringify(utils.sanitizeConfigurationForLog(configuration, stripSourceCredentials), 0, 4);

        expect(dump).toContain('"source": "example.org/list.txt"');
        expect(dump).not.toContain('secret');
    });

    it('sanitizes a credentialed source path in a rendered configuration', () => {
        const configuration = {
            sources: [{ source: 'https://example.org/dir/user:secret@example.net/list.txt' }],
        };

        const dump = JSON.stringify(utils.sanitizeConfigurationForLog(configuration, stripSourceCredentials), 0, 4);

        expect(dump).toContain('"source": "https://example.org/dir/example.net/list.txt"');
        expect(dump).not.toContain('secret');
    });

    it('sanitizes a credentialed source path after a leading space in a rendered configuration', () => {
        const configuration = {
            sources: [{ source: ' https://example.org/dir/user:secret@example.net/list.txt' }],
        };

        const dump = JSON.stringify(utils.sanitizeConfigurationForLog(configuration, stripSourceCredentials), 0, 4);

        expect(dump).toContain('"source": " https://example.org/dir/example.net/list.txt"');
        expect(dump).not.toContain('secret');
    });

    it('sanitizes a URL object, a serialized value, and URL-like keys', () => {
        class Serialized {
            toJSON() {
                return 'https://user:secret@example.org/serialized.txt';
            }
        }

        const configuration = {
            homepage: new URL('https://user:secret@example.org/'),
            description: new Serialized(),
            'https://user:secret@example.org/key.txt': 'value',
            sources: [{ source: 'https://example.org/list.txt' }],
        };

        const dump = JSON.stringify(utils.sanitizeConfigurationForLog(configuration, stripSourceCredentials));

        expect(dump).toContain('"homepage":"https://example.org/"');
        expect(dump).toContain('"description":"https://example.org/serialized.txt"');
        expect(dump).toContain('"https://example.org/key.txt":"value"');
        expect(dump).not.toContain('secret');
    });

    it('sanitizes URL-like keys introduced by toJSON', () => {
        class Configuration {
            toJSON() {
                return {
                    'https://user:secret@example.org/key.txt': 'value',
                };
            }
        }

        const dump = JSON.stringify(utils.sanitizeConfigurationForLog(new Configuration(), stripSourceCredentials));

        expect(dump).toContain('"https://example.org/key.txt":"value"');
        expect(dump).not.toContain('secret');
    });

    it('does not change the original configuration', () => {
        const configuration = {
            homepage: new URL('https://user:secret@example.org/'),
        };

        utils.sanitizeConfigurationForLog(configuration, stripSourceCredentials);

        expect(configuration.homepage.href).toBe('https://user:secret@example.org/');
    });
});

describe('stripErrorCredentials', () => {
    it('sanitizes the message, stack, and cause chain in place', () => {
        const aggregateError = new global.AggregateError([
            new Error('aggregate https://user:secret@example.net/aggregate.txt'),
        ]);
        const innerError = new Error('inner https:///user:secret@example.org/inner.txt');
        innerError.cause = aggregateError;

        const error = new Error('outer https://user:secret@example.org/outer.txt');
        error.stack = 'Error: outer https://user:secret@example.org/outer.txt\n    at test';
        error.cause = innerError;

        const sanitized = utils.stripErrorCredentials(error);

        expect(sanitized).toBe(error);
        expect(error.message).toBe('outer https://example.org/outer.txt');
        expect(error.stack).toBe('Error: outer https://example.org/outer.txt\n    at test');
        expect(error.cause.message).toBe('inner https:///example.org/inner.txt');
        expect(error.cause.cause.errors[0].message).toBe('aggregate https://example.net/aggregate.txt');
        expect(JSON.stringify(error, Object.getOwnPropertyNames(error))).not.toContain('secret');
    });

    it('sanitizes a string cause and a string in the errors array', () => {
        const error = new Error('outer');
        error.cause = 'cause https://user:secret@example.org/cause.txt';
        error.errors = ['aggregate https://user:secret@example.net/aggregate.txt'];

        utils.stripErrorCredentials(error);

        expect(error.cause).toBe('cause https://example.org/cause.txt');
        expect(error.errors).toEqual(['aggregate https://example.net/aggregate.txt']);
    });

    it('returns primitive values unchanged', () => {
        expect(utils.stripErrorCredentials('https://user:secret@example.org/')).toBe('https://user:secret@example.org/');
        expect(utils.stripErrorCredentials(undefined)).toBeUndefined();
        expect(utils.stripErrorCredentials(null)).toBeNull();
    });
});

describe('substringBetween', () => {
    it('works', () => {
        let substr = utils.substringBetween('<a>test</a>', '<a>', '</a>');
        expect(substr).toBe('test');

        substr = utils.substringBetween('<a>test</a', '<a>', '</a>');
        expect(substr).toBe(null);

        substr = utils.substringBetween('</a><a>test', '<a>', '</a>');
        expect(substr).toBe(null);

        substr = utils.substringBetween('</a>test', '<a>', '</a>');
        expect(substr).toBe(null);
    });
});

describe('stripConfigurationCredentials with nested URLs', () => {
    it('sanitizes a URL nested in another URL with the strict parser', () => {
        const configuration = {
            homepage: 'https://proxy.example.org/fetch?u=https://user:secret@raw.example.org/list.txt',
            sources: [
                {
                    source: 'https://proxy.example.org/r/https://user:secret@raw.example.org/list.txt',
                },
            ],
        };

        const sanitized = utils.stripConfigurationCredentials(configuration, stripSourceCredentials);

        expect(sanitized.homepage).toBe('https://proxy.example.org/fetch?u=https://raw.example.org/list.txt');
        expect(sanitized.sources[0].source).toBe(
            'https://proxy.example.org/r/https://raw.example.org/list.txt',
        );
        expect(configuration.homepage).toBe(
            'https://proxy.example.org/fetch?u=https://user:secret@raw.example.org/list.txt',
        );
    });
});

describe('credential field sets', () => {
    /**
     * Collects the fields marked with `x-credential-url` in the configuration
     * schema. The marker is the schema-side source of truth for the strict
     * credential parser: a new URL property must carry it, and this helper then
     * requires the matching entry in `src/utils.js`.
     *
     * @param {Object} schema - the configuration schema.
     * @returns {{ value: Array<String>, list: Array<String> }} sorted field
     * names grouped by marker kind.
     */
    function collectCredentialUrlFields(schema) {
        const value = new Set();
        const list = new Set();
        const propertyGroups = [
            schema.properties,
            schema.definitions.source.properties,
        ];

        propertyGroups.forEach((properties) => {
            Object.entries(properties).forEach(([key, property]) => {
                if (property['x-credential-url'] === 'value') {
                    value.add(key);
                }
                if (property['x-credential-url'] === 'list') {
                    list.add(key);
                }
            });
        });

        return {
            value: [...value].sort(),
            list: [...list].sort(),
        };
    }

    it('matches the configuration schema key sets', () => {
        expect([...utils.CONFIGURATION_KEYS].sort())
            .toEqual(Object.keys(configurationSchema.properties).sort());
        expect([...utils.SOURCE_KEYS].sort())
            .toEqual(Object.keys(configurationSchema.definitions.source.properties).sort());
    });

    it('matches the URL fields marked in the configuration schema', () => {
        const marked = collectCredentialUrlFields(configurationSchema);

        expect([...utils.URL_VALUE_FIELDS].sort()).toEqual(marked.value);
        expect([...utils.URL_LIST_FIELDS].sort()).toEqual(marked.list);
    });
});
