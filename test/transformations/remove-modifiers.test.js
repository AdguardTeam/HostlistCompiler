const removeModifiers = require('../../src/transformations/remove-modifiers');
const { transform } = require('../../src/transformations/transform');

describe('Remove modifiers', () => {
    it('simple test', () => {
        const actual = `! test comment
! next line should have whitespaces. do not remove them. AG-23720

||example.org$third-party,important
||example.net$domain=ya.ru,3p
||islandofadvert.com^$document,popup
||example.com$document
||example.com$doc
||example.com$all
||example.com$network
||example.org^`.split(/\r?\n/);

        const expected = [
            '! test comment',
            '! next line should have whitespaces. do not remove them. AG-23720',
            // whitespaces should be trimmed
            '',
            '||example.org$important',
            '||example.net$domain=ya.ru',
            '||islandofadvert.com^',
            '||example.com',
            '||example.com',
            '||example.com',
            '||example.com',
            '||example.org^',
        ];

        expect(removeModifiers(actual)).toStrictEqual(expected);
    });

    it('removes $frame and $subdocument together with a document modifier', () => {
        const actual = [
            '||wetching.ru^$doc,frame',
            '||ads1.google.*.com^$doc,frame',
            '||example.org^$document,frame',
            '||example.org^$all,subdocument',
            '||example.org^$doc,frame,subdocument',
            '||example.org^$doc,frame,important',
            '||example.org^$subdocument,important,doc',
            '||example.org^$frame,doc',
            '||example.org^$frame,doc,important',
            '||example.org^$frame,subdocument,all',
        ];

        const expected = [
            '||wetching.ru^',
            '||ads1.google.*.com^',
            '||example.org^',
            '||example.org^',
            '||example.org^',
            '||example.org^$important',
            '||example.org^$important',
            '||example.org^',
            '||example.org^$important',
            '||example.org^',
        ];

        expect(removeModifiers(actual)).toStrictEqual(expected);
    });

    it('keeps $frame and $subdocument without a document modifier', () => {
        const actual = [
            '||example.org^$frame',
            '||example.org^$subdocument',
            '||example.org^$frame,subdocument',
            '||example.org^$subdocument,important',
            '||example.org^$~frame,third-party',
            '||example.org^$~subdocument,third-party',
            // A negated document modifier is not a document modifier.
            '||example.org^$~doc,frame',
        ];

        const expected = [
            '||example.org^$frame',
            '||example.org^$subdocument',
            '||example.org^$frame,subdocument',
            '||example.org^$subdocument,important',
            '||example.org^$~frame',
            '||example.org^$~subdocument',
            '||example.org^$~doc,frame',
        ];

        expect(removeModifiers(actual)).toStrictEqual(expected);
    });

    it('keeps $frame and $subdocument in $badfilter rules', () => {
        const actual = [
            '||example.org^$document,subdocument,badfilter',
            '||example.org^$doc,frame,badfilter',
        ];

        const expected = [
            '||example.org^$subdocument,badfilter',
            '||example.org^$frame,badfilter',
        ];

        expect(removeModifiers(actual)).toStrictEqual(expected);
    });

    it('keeps $frame and $subdocument on the rule a $badfilter rule cancels', () => {
        const actual = [
            // The `$badfilter` rule comes first.
            '||example.org^$document,subdocument,badfilter',
            '||example.org^$document,subdocument',
            // The rule comes first.
            '||example.net^$doc,frame',
            '||example.net^$doc,frame,badfilter',
            // The `$badfilter` rule does not match this rule.
            '||example.com^$doc,frame',
            '||other.example^$doc,frame,badfilter',
            // The modifier order and the aliases differ between the pair.
            '||example.io^$subdocument,document',
            '||example.io^$doc,frame,badfilter',
        ];

        const expected = [
            '||example.org^$subdocument,badfilter',
            '||example.org^$subdocument',
            '||example.net^$frame',
            '||example.net^$frame,badfilter',
            '||example.com^',
            '||other.example^$frame,badfilter',
            '||example.io^$subdocument',
            '||example.io^$frame,badfilter',
        ];

        expect(removeModifiers(actual)).toStrictEqual(expected);
    });

    it('uses the $badfilter targets from the shared context', () => {
        const context = {
            badfilterTargets: new Set(['||example.org^$document,subdocument']),
        };

        expect(removeModifiers(['||example.org^$document,subdocument'], context))
            .toStrictEqual(['||example.org^$subdocument']);
    });

    it('matches a $badfilter target after ConvertToAscii', () => {
        const context = {
            badfilterTargets: new Set(['||пример.рф^$document,subdocument']),
        };

        expect(removeModifiers(['||xn--e1afmkfd.xn--p1ai^$document,subdocument'], context))
            .toStrictEqual(['||xn--e1afmkfd.xn--p1ai^$subdocument']);
    });

    it('does not widen exception rules', () => {
        const actual = [
            '@@||example.org^$frame',
            '@@||example.org^$doc,frame',
            '@@||example.org^$document,subdocument',
        ];

        const expected = [
            '@@||example.org^$frame',
            // `doc` is already on the removal list; `frame` stays for Validate.
            '@@||example.org^$frame',
            '@@||example.org^$subdocument',
        ];

        expect(removeModifiers(actual)).toStrictEqual(expected);
    });

    it('keeps the domain after RemoveModifiers and Validate', async () => {
        const actual = [
            '||wetching.ru^$doc,frame',
            '||ads1.google.*.com^$doc,frame',
        ];

        const result = await transform(actual, {}, ['RemoveModifiers', 'Validate']);

        expect(result).toStrictEqual([
            '||wetching.ru^',
            '||ads1.google.*.com^',
        ]);
    });

    it('keeps the rule a $badfilter rule cancels disabled after RemoveModifiers and Validate', async () => {
        const actual = [
            '||example.org^$document,subdocument',
            '||example.org^$document,subdocument,badfilter',
            // The modifier order and the aliases differ between the pair.
            '||example.net^$subdocument,document',
            '||example.net^$doc,frame,badfilter',
        ];

        const result = await transform(actual, {}, ['RemoveModifiers', 'Validate']);

        expect(result).toStrictEqual([]);
    });

    it('drops rules that keep $frame or $subdocument in Validate', async () => {
        const actual = [
            '||sina.com.tw^$subdocument',
            '||bongacams.com^$subdocument,third-party',
            '@@||pass.1688.com^$subdocument',
            '||exacttarget.com^$~subdocument,third-party',
            '||redirect-ads.com^$~subdocument,third-party',
            '@@||example.org^$frame',
            '@@||example.org^$doc,frame',
            '||example.org^$document,subdocument,badfilter',
            '||example.org^$doc,frame,badfilter',
        ];

        const result = await transform(actual, {}, ['RemoveModifiers', 'Validate']);

        expect(result).toStrictEqual([]);
    });

    it('keeps an unparseable whitelist rule and processes the rest', () => {
        const actual = ['@@', '||example.org^$third-party'];
        const expected = ['@@', '||example.org^'];

        expect(removeModifiers(actual)).toStrictEqual(expected);
    });

    it('does not throw in the transformation pipeline', async () => {
        const actual = ['||example.org^', '@@'];
        const expected = ['||example.org^', '@@'];

        await expect(transform(actual, {}, ['RemoveModifiers'])).resolves.toStrictEqual(expected);
    });
});
