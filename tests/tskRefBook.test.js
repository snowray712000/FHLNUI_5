import { describe, it, expect } from 'vitest'
import { parseTsk } from '../index/tsks/parseTsk.js'
import { cvt_tsk_blocks_to_dtexts } from '../index/tsks/cvt_tsk_blocks_to_dtexts.js'

const refDescOf = (raw, addr) =>
    cvt_tsk_blocks_to_dtexts(parseTsk(raw, addr), addr).find(d => d.isRef)?.refDescription

describe('串珠「本節相關」參照的書卷縮寫', () => {
    it('參照本身已有書卷名時不再補本書縮寫 (可 11:2 → Mt 21:2,3，不是 Mr Mt …)', () => {
        expect(refDescOf('\n # Mt 21:2,3; Lu 19:30,31|\n\n', [41, 11, 2])).toBe('Mt 21:2,3; Lu 19:30,31')
    })
    it('數字開頭的書卷 (1Co) 也算有書卷名', () => {
        expect(refDescOf('# 1Co 3:2|', [41, 11, 2])).toBe('1Co 3:2')
    })
    it('只有節時補上本書與本章 (傳 9:11 的 `11` → Ec 9:11)', () => {
        expect(refDescOf('# 11|', [21, 9, 3])).toBe('Ec 9:11')
    })
})
