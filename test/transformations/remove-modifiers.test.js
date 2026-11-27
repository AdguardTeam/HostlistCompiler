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

    it('removes $frame and $subdocument modifiers', () => {
        const actual = [
            '||wetching.ru^$doc,frame',
            '||ads1.google.*.com^$doc,frame',
            '||example.org^$frame',
            '||example.org^$doc,frame,important',
            '||example.org^$subdocument',
            '||example.org^$subdocument,important',
            '||example.org^$frame,doc',
            '||example.org^$frame,doc,important',
        ];

        const expected = [
            '||wetching.ru^',
            '||ads1.google.*.com^',
            '||example.org^',
            '||example.org^$important',
            '||example.org^',
            '||example.org^$important',
            '||example.org^',
            '||example.org^$important',
        ];

        expect(removeModifiers(actual)).toStrictEqual(expected);
    });

    it('keeps the domain after RemoveModifiers and Validate', async () => {
        const actual = ['||wetching.ru^$doc,frame'];

        const result = await transform(actual, {}, ['RemoveModifiers', 'Validate']);

        expect(result).toStrictEqual(['||wetching.ru^']);
    });
});
