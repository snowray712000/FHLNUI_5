import { describe, it, expect } from 'vitest'
import { splitSnRefsOfText, linkSnRefs, snTpHintsOf } from '../index/snRefsInDict.es2023.js'

const refs = (w, isOld = false, hints) => splitSnRefsOfText(w, isOld, hints).map(p => p.isSnRef ? `[${p.w}]` : p.w).join('')

describe('字典內文的 SN 引用', () => {
    it('中文 SNG00071 → G71', () => expect(refs('源自 SNG00071; 陽性名詞')).toBe('源自 [G71]; 陽性名詞'))
    it('SNH 與 + SNG444', () => expect(refs('Son of Man + SNG444\u300087 and SNH0127')).toBe('Son of Man + [G444]\u300087 and [H127]'))
    it('英文 from 71 (新約 = G)', () => expect(refs('from 71;; n m')).toBe('from [G71];; n m'))
    it('英文 from 舊約 = H', () => expect(refs('from 0127;', true)).toBe('from [H127];'))
    it('the same as', () => expect(refs('the same as 0127;; n pr loc', true)).toBe('the same as [H127];; n pr loc'))
    it('與 0127 同', () => expect(refs('與 0127 同; 專有名詞')).toBe('與 [G127] 同; 專有名詞'))
    it('英文沒有 G / H：用中文那段同號碼的前綴 (新約字源自希伯來字)', () => {
        const ch = linkSnRefs([{ w: '源自 SNH0123' }], false)
        const hints = snTpHintsOf(ch)
        expect(refs('from 123;', false, hints)).toBe('from [H123];')
        expect(refs('from 456;', false, hints)).toBe('from [G456];') // 中文沒提到的號碼 → 條目的新舊約
    })
    it('不是 SN 的不動', () => {
        expect(refs('from 2 Cor 3:4')).toBe('from 2 Cor 3:4')
        expect(refs('from 3:4')).toBe('from 3:4')
        expect(refs('AV - field 22, country 8; 36')).toBe('AV - field 22, country 8; 36')
    })
    it('linkSnRefs 保留 br、遞迴 children', () => {
        const r = linkSnRefs([{ isBr: 1 }, { w: 'from 71' }, { children: [{ w: '源自 SNG00071' }] }], false)
        expect(r[0]).toEqual({ isBr: 1 })
        expect(r[2]).toMatchObject({ w: 'G71', isSnRef: 1, sn: '71', tp: 'G' })
        expect(r[3].children[1]).toMatchObject({ w: 'G71', isSnRef: 1 })
    })
})
