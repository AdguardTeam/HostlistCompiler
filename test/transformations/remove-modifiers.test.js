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
