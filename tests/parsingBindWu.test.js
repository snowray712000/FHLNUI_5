import { describe, it, expect } from 'vitest'
import { parsing_bind_word_and_wid_and_wu_es2023 as bind } from '../index/parsing_bind_word_and_wid_and_wu_es2023.js'
import { ubsTokens } from '../index/ubsDiff.es2023.js'

// 資料庫的 `;` 是希臘文問號 U+037E，`·` 是 ano teleia U+0387 (docs/261031a)
const Q = ';', DOT = '·'
const words = (/** @type {string} */ s) => bind(s).filter(a => a.wid != null).map(a => `${a.wid}${a.w}`)
const wuOf = (/** @type {string} */ s) => bind(s).filter(a => a.wid != null && a.w != '+').map(a => `${a.w}:${a.wu ?? '-'}`)

describe('parsing_bind_word_and_wid_and_wu：標記 + 與標點', () => {
    it('一般的 + + + 三個一組：w 與 u 兩段', () => {
        expect(wuOf('a + b + c d + e')).toEqual(['a:-', 'b:w', 'c:u', 'd:u', 'e:-'])
    })

    for (const p of [Q, DOT, ';', '·']) {
        it(`結尾的 + 後面黏標點 (+${p}) 也是標記，標點不算字`, () => {
            expect(words(`a + b + c +${p}`)).toEqual(['1a', '2+', '3b', '4+', '5c', '6+'])
            expect(wuOf(`a + b + c +${p} d`)).toEqual(['a:-', 'b:w', 'c:u', 'd:-'])
        })
    }

    it('標記黏在字後面 (資料庫是兩個 wid)：(x)+ 與 x;+', () => {
        expect(words('a + b + (c)+ d')).toEqual(['1a', '2+', '3b', '4+', '5(c)', '6+', '7d'])
        expect(words(`a + b + c b${Q}+ d`)).toEqual(['1a', '2+', '3b', '4+', '5c', '6b' + Q, '7+', '8d'])
    })

    it('單獨的 `)` `-` 不算字 (逗號把 `)` 切出來、破折號)，wid 才對得上資料庫', () => {
        expect(words('a b,) c')).toEqual(['1a', '2b', '3c'])
        expect(words('- a b -')).toEqual(['1a', '2b'])
        expect(words('a ((b c)) d')).toEqual(['1a', '2((b', '3c))', '4d'])
    })

    it('只剩母音符號的希伯來字 (沒有字母) 還是一個字', () => {
        expect(words('a ְָ b')).toEqual(['1a', '2ְָ', '3b'])
    })

    it('空字串不會丟例外', () => {
        expect(bind('')).toEqual([])
    })
})

describe('ubsTokens：括號接回字上', () => {
    it('逗號把 `)` 切出來時，括號接回前一個字', () => {
        expect(ubsTokens('x + + (a b,) + y')).toEqual(['x', '(a', 'b)', 'y'])
    })
    it('標記後面黏標點，後面的字還是聯式那一邊', () => {
        expect(ubsTokens(`x + + (m) +${Q} y`)).toEqual(['x', '(m)', 'y'])
        expect(ubsTokens(`x + + (m) +${Q} y`, 'w')).toEqual(['x', 'y'])
    })
})
