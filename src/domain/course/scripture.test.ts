import { describe, expect, it } from 'vitest'
import { normalizeScripture, parseReference, passageKeys, referencesIn, unquotedParts } from './scripture'

describe('course scripture references (DECISIONS #164)', () => {
  it('reads a verse block reference in either language', () => {
    expect(parseReference('Rz 8,15', 'pl')).toEqual({ book: 'ROM', chapter: 8, verses: [15] })
    expect(parseReference('1 Kor 13,4.6', 'pl')).toEqual({ book: '1CO', chapter: 13, verses: [4, 6] })
    expect(parseReference('Rz 8,35.38-39', 'pl')).toEqual({ book: 'ROM', chapter: 8, verses: [35, 38, 39] })
    expect(parseReference('1 J 3,1-2', 'pl')).toEqual({ book: '1JN', chapter: 3, verses: [1, 2] })
    expect(parseReference('Romans 8:35, 38-39', 'en')).toEqual({ book: 'ROM', chapter: 8, verses: [35, 38, 39] })
    expect(parseReference('1 John 3:1-2', 'en')).toEqual({ book: '1JN', chapter: 3, verses: [1, 2] })
    expect(parseReference('Psalm 50:14', 'en')).toEqual({ book: 'PSA', chapter: 50, verses: [14] })
  })

  it('refuses what is not one passage', () => {
    expect(parseReference('Rz 8', 'pl')).toBeNull()
    expect(parseReference('Romans 8,15', 'en')).toBeNull()
    expect(parseReference('Hezekiah 1:1', 'en')).toBeNull()
  })

  it('finds the passages cited in running text, including ones continued after a semicolon', () => {
    expect(referencesIn('Shabach (Ps 63,3; Ps 145,4) i halal (Ps 150,4).', 'pl').map((p) => passageKeys(p).join())).toEqual([
      'PSA 63:3',
      'PSA 145:4',
      'PSA 150:4',
    ])
    expect(referencesIn('(Acts 2:38; 8:12) and 1 Corinthians 14:2, 14-15.', 'en').map((p) => passageKeys(p).join())).toEqual([
      'ACT 2:38',
      'ACT 8:12',
      '1CO 14:2,1CO 14:14,1CO 14:15',
    ])
    expect(referencesIn('comes from James 4:7: “Be subject…”', 'en').map((p) => passageKeys(p).join())).toEqual(['JAS 4:7'])
    expect(referencesIn('1 J 3,1 i J 3,16', 'pl').map((p) => p.book)).toEqual(['1JN', 'JHN'])
  })

  it('compares words, not case, punctuation or quotation marks', () => {
    expect(normalizeScripture('Abba, Ojcze!')).toBe('abba ojcze')
    expect(normalizeScripture('Don’t be afraid; ‘Be taken up,’')).toBe("don't be afraid be taken up")
  })

  it('accepts a quotation that leaves words out only where it shows “…”', () => {
    const source = 'Łaską bowiem jesteście zbawieni przez wiarę, i to nie jest z was, jest to dar Boga. Nie z uczynków, aby nikt się nie chlubił.'
    expect(unquotedParts('Łaską bowiem jesteście zbawieni przez wiarę … nie z uczynków', source)).toEqual([])
    expect(unquotedParts('Łaską jesteście zbawieni przez wiarę', source)).toEqual(['Łaską jesteście zbawieni przez wiarę'])
    expect(unquotedParts('nie z uczynków … Łaską bowiem', source)).toEqual(['Łaską bowiem'])
    expect(unquotedParts('zbawieni przez wiar', source)).toEqual(['zbawieni przez wiar'])
  })
})
