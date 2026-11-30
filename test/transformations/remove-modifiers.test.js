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
            '||example.org^$subdocument,important',
            '||example.org^$~frame,third-party',
            '||example.org^$~subdocument,third-party',
            // A negated document modifier is not a document modifier.
            '||example.org^$~doc,frame',
        ];

        const expected = [
            '||example.org^$frame',
            '||example.org^$subdocument',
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
});
