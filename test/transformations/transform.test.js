const {
    transform,
    DEFAULT_TRANSFORMATIONS,
    TRANSFORMATIONS_IN_ORDER,
} = require('../../src/transformations/transform');
const { TRANSFORMATIONS } = require('../../src/transformations/enum');

describe('DEFAULT_TRANSFORMATIONS', () => {
    it('is frozen', () => {
        expect(Object.isFrozen(DEFAULT_TRANSFORMATIONS)).toBe(true);
    });

    it('contains the default pipeline for the quick conversion mode', () => {
        expect(DEFAULT_TRANSFORMATIONS).toEqual([
            TRANSFORMATIONS.RemoveComments,
            TRANSFORMATIONS.Deduplicate,
            TRANSFORMATIONS.Compress,
            TRANSFORMATIONS.Validate,
            TRANSFORMATIONS.TrimLines,
            TRANSFORMATIONS.InsertFinalNewLine,
        ]);
    });

    it('converts /etc/hosts rules to a valid adblock list', async () => {
        const rules = [
            '0.0.0.0 example.com',
            '0.0.0.0 example.com',
            '! comment',
            '',
        ];

        const filtered = await transform(rules, {}, DEFAULT_TRANSFORMATIONS);

        expect(filtered).toEqual(['||example.com^', '']);
    });
});

describe('Transform', () => {
    it('dispatches every transformation declared in the TRANSFORMATIONS enum', () => {
        const dispatched = TRANSFORMATIONS_IN_ORDER.map(([name]) => name);

        expect(new Set(dispatched)).toEqual(new Set(Object.values(TRANSFORMATIONS)));
    });

    it('pins the fixed execution order of TRANSFORMATIONS_IN_ORDER', () => {
        // A literal list, independent of the implementation: the dispatch
        // order IS the execution order and MUST match the order list in
        // README.md. Unlike Set equality, toEqual also catches reorders and
        // duplicate entries.
        const expectedOrder = [
            'ConvertToAscii',
            'TrimLines',
            'RemoveComments',
            'Compress',
            'RemoveModifiers',
            'InvertAllow',
            'Validate',
            'ValidateAllowIp',
            'ValidateAllowPublicSuffix',
            'ValidateAllowIpAndPublicSuffix',
            'Deduplicate',
            'RemoveEmptyLines',
            'InsertFinalNewLine',
        ];

        expect(TRANSFORMATIONS_IN_ORDER.map(([name]) => name)).toEqual(expectedOrder);
    });

    it('no transformations', async () => {
        const rules = `! test comment
rule1
rule2
# another comment`.split(/\r?\n/);
        const filtered = await transform(rules, {}, []);
        expect(filtered).toHaveLength(4);
        expect(filtered).toEqual(rules);
    });

    it('simple transformations', async () => {
        const rules = `! test comment
rule1
rule2
! dup1 comment
dupl1
dupl1
# another comment`.split(/\r?\n/);
        const exclusions = [
            'rule2',
            '', // empty exclusions are ignored
        ];
        const inclusions = [
            'rule1',
            'dupl1',
        ];
        const configuration = {
            exclusions,
            inclusions,
        };
        const filtered = await transform(rules, configuration, ['RemoveComments', 'Validate', 'Deduplicate']);
        expect(filtered).toHaveLength(2);
        expect(filtered).toEqual(['rule1', 'dupl1']);
    });
    it('does not throw on a bare @@ rule with ValidateAllowIp', async () => {
        await expect(transform(['@@'], {}, ['ValidateAllowIp'])).resolves.toEqual([]);
    });

    it('simple transformations with ValidateAllowIp', async () => {
        const rules = `! test comment
rule1
rule2
! dup1 comment
dupl1
dupl1
||185.149.120.173^
# another comment`.split(/\r?\n/);
        const exclusions = [
            'rule2',
            '', // empty exclusions are ignored
        ];
        const configuration = {
            exclusions,
        };
        const filtered = await transform(rules, configuration, ['RemoveComments', 'ValidateAllowIp', 'Deduplicate']);
        expect(filtered).toHaveLength(3);
        expect(filtered).toEqual(['rule1', 'dupl1', '||185.149.120.173^']);
    });

    it.each([
        ['Validate + ValidateAllowIp', ['Validate', 'ValidateAllowIp']],
        ['Validate + ValidateAllowPublicSuffix', ['Validate', 'ValidateAllowPublicSuffix']],
        ['Validate + ValidateAllowIpAndPublicSuffix', ['Validate', 'ValidateAllowIpAndPublicSuffix']],
        ['ValidateAllowIp + ValidateAllowPublicSuffix', ['ValidateAllowIp', 'ValidateAllowPublicSuffix']],
        ['ValidateAllowIp + ValidateAllowIpAndPublicSuffix', ['ValidateAllowIp', 'ValidateAllowIpAndPublicSuffix']],
        [
            'ValidateAllowPublicSuffix + ValidateAllowIpAndPublicSuffix',
            ['ValidateAllowPublicSuffix', 'ValidateAllowIpAndPublicSuffix'],
        ],
        [
            'Validate + ValidateAllowIp + ValidateAllowPublicSuffix',
            ['Validate', 'ValidateAllowIp', 'ValidateAllowPublicSuffix'],
        ],
    ])('throws when incompatible validation transformations are combined: %s', async (_name, transformations) => {
        const rules = [
            '||185.149.120.173^',
            '||hl.cn^',
            '||example.com^',
        ];

        await expect(transform(rules, {}, transformations))
            .rejects.toThrow(`Validation transformations cannot be combined: ${transformations.join(', ')}.`);
    });

    it('simple transformations with removeModifiers', async () => {
        const rules = `! test comment
rule1
rule2
||185.149.120.173^$network
||example.com^$document`.split(/\r?\n/);
        const exclusions = [
            'rule2',
            '', // empty exclusions are ignored
        ];
        const configuration = {
            exclusions,
        };
        const filtered = await transform(rules, configuration, ['RemoveModifiers', 'ValidateAllowIp']);
        expect(filtered).toHaveLength(4);
        expect(filtered).toEqual(['! test comment', 'rule1', '||185.149.120.173^', '||example.com^']);
    });

    it('keeps trailing-dot and prefix-mask || rules after removing unsupported modifiers', async () => {
        // `||roblox.com.$all` becomes `||roblox.com.` after RemoveModifiers.
        // The trailing dot is a valid "name under any TLD" rule, and the
        // trailing hyphen is a label-prefix mask. Validate keeps both together
        // with the comment and empty line above them.
        const rules = `! Badware risks

||roblox.com.$all
||re-captha-version-$all
||kmspico-$doc
||example.org^`.split(/\r?\n/);
        const filtered = await transform(rules, {}, ['RemoveModifiers', 'Validate']);

        expect(filtered).toEqual([
            '! Badware risks',
            '',
            '||roblox.com.',
            '||re-captha-version-',
            '||kmspico-',
            '||example.org^',
        ]);
    });

    it('simple transformations with ConvertToAscii', async () => {
        const rules = `! test comment
||*.рус^
||*.कॉम^
||*.セール^
||*.佛山^
||*.ಭಾರತ^
||*.慈善^
||*.集团^
||*.在线^`.split(/\r?\n/);
        const exclusions = [
            '', // empty exclusions are ignored
            '||*.セール^',
        ];
        const configuration = {
            exclusions,
        };
        const filtered = await transform(rules, configuration, ['ConvertToAscii']);
        expect(filtered).toHaveLength(8);
        expect(filtered).toEqual([
            '! test comment',
            '||*.xn--p1acf^',
            '||*.xn--11b4c3d^',
            '||*.xn--1qqw23a^',
            '||*.xn--2scrj9c^',
            '||*.xn--30rr7y^',
            '||*.xn--3bst00m^',
            '||*.xn--3ds443g^',
        ]);
    });
});
