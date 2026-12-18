const mock = require('mock-fs');
const path = require('path');
const mockHttp = require('./helpers/http-mock');
const { download, stripSourceCredentials } = require('../src/download');

const testDirPath = path.resolve(__dirname, 'dir');

describe('Download', () => {
    afterEach(() => {
        // make sure FS is restored after running tests
        mock.restore();
    });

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
            ' https://example.org/dir/user:secret@example.net/missing.txt',
            ' https://example.org/dir/example.net/missing.txt',
        ],
        [
            'the path after a leading tab',
            '\thttps://example.org/dir/user:secret@example.net/missing.txt',
            '\thttps://example.org/dir/example.net/missing.txt',
        ],
        [
            'a scheme-less value',
            'user:secret@example.invalid/list.txt',
            'example.invalid/list.txt',
        ],
        [
            'a local path',
            '/tmp/dir/user:secret@example.org/list.txt',
            '/tmp/dir/example.org/list.txt',
        ],
        [
            'a scheme-less password that starts with whitespace',
            'user: secret@example.org/list.txt',
            'example.org/list.txt',
        ],
        [
            'a username and a password that start with whitespace',
            'https://John Smith: secret@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'a path with a username that contains whitespace',
            'https://example.org/dir/John Smith:secret@example.net/x',
            'https://example.org/dir/example.net/x',
        ],
        [
            'a protocol-relative source with username-only userinfo',
            '//user@example.org/list.txt',
            '//example.org/list.txt',
        ],
        [
            'a dotted username and a password that starts with #',
            'https://first.last:#Secret1@example.org/list.txt',
            'https://example.org/list.txt',
        ],
        [
            'an email-style username and a password that starts with ?',
            'https://user@example.com:?Secret1@example.org/list.txt',
            'https://example.org/list.txt',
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
            'file:/dir/user:secret@host/file',
            'file:/dir/host/file',
        ],
        [
            'two credentials in one path',
            'https://example.org/user:a@host/dir/user:b@host/file',
            'https://example.org/host/dir/host/file',
        ],
    ])('removes credentials from %s of a source display value', (_, source, sanitized) => {
        expect(stripSourceCredentials(source)).toBe(sanitized);
    });

    it('keeps a path file name with an at sign but no password', () => {
        const source = 'https://example.org/dir/user@example.net/list.txt';

        expect(stripSourceCredentials(source)).toBe(source);
    });

    it('removes credentials from a scheme-less source', () => {
        expect(stripSourceCredentials('user:secret@example.org/list.txt'))
            .toBe('example.org/list.txt');
    });

    it('removes credentials from a credential-shaped path segment of a source', () => {
        expect(stripSourceCredentials('https://commons.wikimedia.org/wiki/File:Logo@2x.png'))
            .toBe('https://commons.wikimedia.org/wiki/2x.png');
    });

    it('scans a long path in linear time when the credential is in the last segment', () => {
        const longPath = '/x'.repeat(20000);
        const url = `https://example.org${longPath}/user:secret@example.net/x`;
        const expected = `https://example.org${longPath}/example.net/x`;
        const start = process.hrtime.bigint();

        const sanitized = stripSourceCredentials(url);

        const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
        expect(sanitized).toBe(expected);
        // The previous whole-remainder scan was quadratic: this input took
        // about 30 seconds, so a generous bound still catches a regression.
        expect(elapsedMs).toBeLessThan(1000);
    });

    it('scans repeated prefixes in linear time', () => {
        const source = `${'http:a:1?@'.repeat(20000)}x`;
        const start = process.hrtime.bigint();

        const sanitized = stripSourceCredentials(source);

        const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
        expect(sanitized).toBe('http:x');
        // The package parser alone is quadratic on this input and took about
        // six seconds, so a generous bound still catches a regression.
        expect(elapsedMs).toBeLessThan(1000);
    });

    it.each([
        ['a question mark before the at sign', 'http:a?@', 'x'],
        ['a question mark after the at sign', 'http:a:1?@?', '?x'],
        ['a fragment after the at sign', 'http:a:1?@#', '#x'],
    ])('scans repeated prefixes with %s in linear time', (_, chunk, expected) => {
        const source = `${chunk.repeat(8000)}x`;
        const start = process.hrtime.bigint();

        const sanitized = stripSourceCredentials(source);

        const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
        expect(sanitized).toBe(expected);
        // The local pre-pass alone was quadratic on the shapes with a question
        // mark or fragment after the at sign, so a generous bound still catches
        // a regression.
        expect(elapsedMs).toBeLessThan(1000);
    });

    it('redacts path credentials from an error for a source with leading whitespace', async () => {
        mock({});

        const error = await download(' https://example.org/dir/user:secret@example.net/missing.txt')
            .catch((ex) => ex);

        expect(error.message).toContain('example.net/missing.txt');
        expect(error.message).not.toContain('secret');
        expect(error.path).not.toContain('secret');
        expect(error.stack).not.toContain('secret');
    });

    it('redacts credentials from an error for a source with a leading-whitespace password', async () => {
        mock({});

        const error = await download('user: secret@example.invalid/list.txt')
            .catch((ex) => ex);

        expect(error.message).toContain('example.invalid/list.txt');
        expect(error.message).not.toContain('secret');
        expect(error.stack).not.toContain('secret');
        expect(String(error.cause && (error.cause.message || error.cause))).not.toContain('secret');
    });

    it('redacts a username with whitespace from a source error', async () => {
        mock({});

        const error = await download('https://John Smith: secret@example.invalid/list.txt')
            .catch((ex) => ex);

        expect(error.message).toContain('https://example.invalid/list.txt');
        expect(error.message).not.toContain('John');
        expect(error.message).not.toContain('secret');
        expect(error.stack).not.toContain('secret');
        expect(String(error.cause && (error.cause.message || error.cause))).not.toContain('secret');
    });

    it.each([
        [
            'a password that starts with whitespace',
            'user: secret@example.invalid/list.txt',
        ],
        [
            'a username that contains @ in a path',
            'https://example.invalid/dir/email@example.com:secret@example.net/x',
        ],
        [
            'a backslash path',
            'https://host\\dir\\user:secret@host\\file',
        ],
        [
            'a single-slash path',
            'https:/host/dir/user:secret@host/file',
        ],
    ])('redacts credentials from an error for a source with %s', async (_, source) => {
        mock({});

        const error = await download(source).catch((ex) => ex);

        expect(error.message).not.toContain('secret');
        expect(error.stack).not.toContain('secret');
        expect(String(error.cause && (error.cause.message || error.cause))).not.toContain('secret');
    });

    it('downloads a remote URL source', async () => {
        const scope = mockHttp('https://example.org')
            .get('/filter.txt')
            .reply(200, 'rule1\nrule2\nrule3\n', {
                'Content-Type': 'text/plain',
            });

        const rules = await download('https://example.org/filter.txt');

        expect(rules).toEqual(['rule1', 'rule2', 'rule3']);

        // Make sure scope URLs were requested
        scope.done();
    });

    it('downloads a source with credentials in the URL', async () => {
        const credentials = Buffer.from('user:password').toString('base64');
        const scope = mockHttp('https://example.org')
            .get('/filter.txt', {
                authorization: `Basic ${credentials}`,
            })
            .reply(200, 'rule1\nrule2\n', {
                'Content-Type': 'text/plain',
            });

        const rules = await download('https://user:password@example.org/filter.txt');

        expect(rules).toEqual(['rule1', 'rule2']);

        // Make sure scope URLs were requested
        scope.done();
    });

    it('keeps a JSON-looking body as plain text', async () => {
        const scope = mockHttp('https://example.org')
            .get('/list.json')
            .reply(200, '[]', {
                'Content-Type': 'text/plain',
            });

        expect(await download('https://example.org/list.json')).toEqual(['[]']);

        // Make sure scope URLs were requested
        scope.done();
    });

    it('does not leak the password into error messages', async () => {
        const scope = mockHttp('https://example.org')
            .get('/missing.txt')
            .reply(404, 'Not Found', {
                'Content-Type': 'text/plain',
            });

        const error = await download('https://user:secret@example.org/missing.txt')
            .catch((ex) => ex);

        // Follow `errors` as well as `cause`: a dual-stack failure is an
        // `AggregateError`, and its messages are in `errors`. This is the same
        // traversal that `logError()` in `src/cli.js` uses.
        const messages = [];
        const logged = new Set();
        const collect = (current) => {
            if (current === null || current === undefined || logged.has(current)) {
                return;
            }

            if (typeof current === 'object') {
                logged.add(current);
            }

            messages.push(String(current.message || current));

            if (Array.isArray(current.errors)) {
                current.errors.forEach(collect);
            }

            collect(current.cause);
        };
        collect(error);

        expect(error.message).toBe(
            'Response status for url https://example.org/missing.txt is invalid: 404',
        );
        expect(messages.join('\n')).not.toContain('secret');

        // Make sure scope URLs were requested
        scope.done();
    });

    it.each([
        [
            'a triple slash',
            'https:///user:secret@example.invalid/list.txt',
            'https://example.invalid/list.txt',
        ],
        [
            'a single slash',
            'http:/user:secret@example.invalid/list.txt',
            'http:/example.invalid/list.txt',
        ],
        [
            'no slashes',
            'https:user:secret@example.invalid/list.txt',
            'https:example.invalid/list.txt',
        ],
        [
            'backslashes',
            'https:\\user:secret@example.invalid\\list.txt',
            'https:\\example.invalid\\list.txt',
        ],
        [
            'a quote in the username',
            "https:///o'brien:secret@example.invalid/list.txt",
            'https://example.invalid/list.txt',
        ],
        [
            'a space in the username',
            'https:///John Smith:secret@example.invalid/list.txt',
            'https://example.invalid/list.txt',
        ],
        [
            'a password that starts with a space',
            'https:///user: secret@example.invalid/list.txt',
            'https://example.invalid/list.txt',
        ],
    ])('does not leak credentials from a source with %s into the error chain', async (_, source, sanitizedSource) => {
        const error = await download(source).catch((ex) => ex);

        const messages = [];
        const logged = new Set();
        const collect = (current) => {
            if (current === null || current === undefined || logged.has(current)) {
                return;
            }

            if (typeof current === 'object') {
                logged.add(current);
            }

            messages.push(String(current.message || current));

            if (Array.isArray(current.errors)) {
                current.errors.forEach(collect);
            }

            collect(current.cause);
        };
        collect(error);

        expect(error.message).not.toContain('secret');
        // The sanitized URL must still be present, so a change that drops the
        // whole message cannot pass this test.
        expect(error.message).toContain(sanitizedSource);
        expect(error.stack).not.toContain('secret');
        expect(messages.join('\n')).not.toContain('secret');
    });

    it.each([
        ['spaces', 'https:///user:p s s@example.invalid/list.txt', 'p s s'],
        ['a quote and a space', 'https:///user:p"s s@example.invalid/list.txt', 'p"s s'],
        ['two quotes', 'https:///user:p"q"@example.invalid/list.txt', 'p"q"'],
        ['a tab and a space', 'https:///user:p\t s@example.invalid/list.txt', 'p\t s'],
    ])('does not leak a password with %s from a malformed source into the error chain', async (_, source, password) => {
        const error = await download(source).catch((ex) => ex);

        expect(error.message).not.toContain(password);
        expect(error.message).toContain('https://example.invalid/list.txt');
        expect(error.stack).not.toContain(password);
        expect(String(error.cause && (error.cause.message || error.cause))).not.toContain(password);
    });

    it('does not leak the part of a password after a literal @ and a space', async () => {
        // The generic scanner uses the first `@` with a prose guard, so it
        // leaves `s s@...` behind. The exact source replacement must run first.
        const source = 'https:///user:p@s s@example.invalid/list.txt';
        const error = await download(source).catch((ex) => ex);

        expect(error.message).not.toContain('s s');
        expect(error.message).toContain('https://example.invalid/list.txt');
        expect(error.stack).not.toContain('s s');
    });

    it('redacts credentials from a scheme-less source error', async () => {
        mock({});

        const error = await download('user:secret@example.invalid/list.txt').catch((ex) => ex);

        expect(error.message).toContain('example.invalid/list.txt');
        expect(error.message).not.toContain('secret');
        expect(error.stack).not.toContain('secret');
    });

    it('redacts credentials from a URL path in a download error', async () => {
        const scope = mockHttp('https://example.org')
            .get('/dir/user:secret@example.net/missing.txt')
            .reply(404, 'Not Found', {
                'Content-Type': 'text/plain',
            });

        const error = await download('https://example.org/dir/user:secret@example.net/missing.txt')
            .catch((ex) => ex);

        expect(error.message).toContain('https://example.org/dir/example.net/missing.txt');
        expect(error.message).not.toContain('secret');
        expect(error.stack).not.toContain('secret');
        scope.done();
    });

    it('rejects a scheme-less include target with userinfo', async () => {
        mock({
            [testDirPath]: {
                'main.txt': 'rule1\n!#include user:secret@example.org/included.txt',
            },
        });

        const error = await download(path.join(testDirPath, 'main.txt')).catch((ex) => ex);

        expect(error.message).toContain('Invalid !#include target');
        expect(error.message).toContain('!#include example.org/included.txt');
        expect(error.message).not.toContain('secret');
        expect(error.stack).not.toContain('secret');
    });

    it('ignores an include that leaves the containing directory', async () => {
        mock({
            [testDirPath]: {
                'main.txt': 'rule1\n!#include ../outside.txt',
            },
            [path.resolve(testDirPath, '../outside.txt')]: 'rule2',
        });

        const rules = await download(path.join(testDirPath, 'main.txt'));

        expect(rules).toEqual(['rule1']);
    });

    it('downloads a local file source', async () => {
        mock({
            [testDirPath]: {
                'rules.txt': 'rule1\nrule2\n',
            },
        });

        const rules = await download(path.join(testDirPath, 'rules.txt'));

        expect(rules).toEqual(['rule1', 'rule2']);
    });

    it('resolves !#include directives in a local file source', async () => {
        mock({
            [testDirPath]: {
                'main.txt': 'rule1\n!#include included.txt',
                'included.txt': 'rule2\n',
            },
        });

        const rules = await download(path.join(testDirPath, 'main.txt'));

        expect(rules).toEqual(['rule1', 'rule2']);
    });

    it('downloads an empty local file source', async () => {
        mock({
            [testDirPath]: {
                'empty.txt': '',
            },
        });

        const rules = await download(path.join(testDirPath, 'empty.txt'));

        expect(rules).toEqual(['']);
    });

    it('downloads an empty remote source', async () => {
        const scope = mockHttp('https://example.org')
            .get('/empty.txt')
            .reply(200, '', {
                'Content-Type': 'text/plain',
            });

        const rules = await download('https://example.org/empty.txt');

        expect(rules).toEqual(['']);

        // Make sure scope URLs were requested
        scope.done();
    });

    it('throws an error when the source cannot be downloaded', async () => {
        const scope = mockHttp('https://example.org')
            .get('/missing.txt')
            .reply(404, 'Not Found', {
                'Content-Type': 'text/plain',
            });

        await expect(download('https://example.org/missing.txt')).rejects.toThrow();

        // Make sure scope URLs were requested
        scope.done();
    });
});
