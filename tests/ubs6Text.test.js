import { describe, it, expect } from 'vitest'
import { cleanUbs6Html, ubsRefToShortEnglish, splitUbsRefs } from '../index/ubs6Text.es2023.js'

describe('UBS6 經文整理', () => {
    it('<css style="…-bmc-usfm-tag: em"> 換成 span.usfm-em，其餘 css 只留文字', () => {
        const s = '<css style="font-style: italic; -bmc-usfm-tag: em;">τὸ</span> γὰρ <css style="color: x">ὄνομα</span>'
        expect(cleanUbs6Html(s)).toBe('<span class="usfm-em">τὸ</span> γὰρ ὄνομα')
    })
    it('<br/> 後面的換行拿掉，標題後的換行保留', () => {
        expect(cleanUbs6Html('ἀμήν.<br/>\r\n<h3>Doxology</h3>\r\nx')).toBe('ἀμήν.<br/><h3>Doxology</h3>\r\nx')
    })
    it('英文書名換成縮寫，沒有書名的原樣', () => {
        expect(ubsRefToShortEnglish('Mark 1:12-13; Luke 3:1-9, 15-17; 2:1')).toBe('Mr 1:12-13; Lu 3:1-9, 15-17; 2:1')
        expect(ubsRefToShortEnglish('Mt 3:1-12; 1 Cor 2:3; Matthew 5-7; Acts 1:1')).toBe('Mt 3:1-12; 1Co 2:3; Mt 5-7; Ac 1:1')
    })
    it('小標的 #…| 切成 ref，顯示依串珠模式', () => {
        const src = [{ w: '(#Mark 1:12-13; Luke 4:1-13|)', isTitle1: 1, isItalic: 1 }]
        const m1 = splitUbsRefs(src, { isgb: false, showMode: 1 })
        expect(m1.map(d => d.w)).toEqual(['(', '可 1:12-13; 路 4:1-13', ')'])
        expect(m1[1]).toMatchObject({ isRef: 1, refDescription: '可 1:12-13; 路 4:1-13', isItalic: 1, isTitle1: 1 })
        expect(m1[0].isRef).toBeUndefined()
        expect(splitUbsRefs(src, { isgb: false, showMode: 0 })[1].w).toBe('Mark 1:12-13; Luke 4:1-13')
        expect(splitUbsRefs(src, { isgb: false, showMode: 2 })[1].w).toContain('馬可福音')
    })
})
