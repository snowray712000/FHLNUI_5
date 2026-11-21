import { describe, it, expect } from 'vitest'
import { splitHashTail, segmentsOf, isChapterMode, segmentLabel, passageString, containsAddr, segIndexOf, chaptersOf, passageHashTail, segsKey, passageLabelParts } from '../index/passage.es2023.js'

const NAMES = { 1: '創', 40: '太', 41: '可', 45: '羅' }
const nameOf = b => NAMES[b] ?? `#${b}`
const VERSES = { '41.1': 45, '40.2': 23, '40.3': 17, '1.3': 24 }
const countVerse = (b, c) => VERSES[`${b}.${c}`] ?? 0
const A = (book, chap, from, to = from) => Array.from({ length: to - from + 1 }, (_, i) => ({ book, chap, verse: from + i }))

describe('splitHashTail', () => {
    it('沒有 @', () => expect(splitHashTail('可1:3-5;太2:5-7')).toEqual({ ref: '可1:3-5;太2:5-7', active: null }))
    it('@ 後面是 active', () => expect(splitHashTail('可1:3-5;太2:5-7@太2:6')).toEqual({ ref: '可1:3-5;太2:5-7', active: '太2:6' }))
    it('RWD 的 . 分隔', () => expect(splitHashTail('Ro1:1-5.創3:1').ref).toBe('Ro1:1-5;創3:1'))
    it('空的 @', () => expect(splitHashTail('可1@').active).toBe(null))
})

describe('segmentsOf', () => {
    it('連續的節接成一段，照順序不排序', () => {
        expect(segmentsOf([...A(41, 1, 3, 5), ...A(40, 2, 5, 7)])).toEqual([
            { book: 41, chap: 1, from: 3, to: 5 }, { book: 40, chap: 2, from: 5, to: 7 }])
    })
    it('同章不連續分兩段', () => {
        expect(segmentsOf([...A(41, 1, 3), ...A(41, 1, 5)])).toHaveLength(2)
    })
    it('跨章在章界分段', () => {
        expect(segmentsOf([...A(40, 2, 22, 23), ...A(40, 3, 1, 2)])).toEqual([
            { book: 40, chap: 2, from: 22, to: 23 }, { book: 40, chap: 3, from: 1, to: 2 }])
    })
    it('重複的略過', () => expect(segmentsOf([...A(41, 1, 3, 4), ...A(41, 1, 4, 5)])).toEqual([{ book: 41, chap: 1, from: 3, to: 5 }]))
})

describe('isChapterMode', () => {
    it('單節 = 整章模式 (舊連結)', () => expect(isChapterMode(segmentsOf(A(41, 1, 3)), countVerse)).toBe(true))
    it('整章', () => expect(isChapterMode(segmentsOf(A(41, 1, 1, 45)), countVerse)).toBe(true))
    it('同章範圍 = 多段模式', () => expect(isChapterMode(segmentsOf(A(41, 1, 3, 5)), countVerse)).toBe(false))
    it('多處', () => expect(isChapterMode(segmentsOf([...A(41, 1, 3), ...A(40, 2, 5)]), countVerse)).toBe(false))
    it('空的當整章', () => expect(isChapterMode([], countVerse)).toBe(true))
})

describe('字串', () => {
    it('segmentLabel', () => {
        expect(segmentLabel({ book: 41, chap: 1, from: 3, to: 5 }, nameOf, countVerse)).toBe('可1:3-5')
        expect(segmentLabel({ book: 41, chap: 1, from: 3, to: 3 }, nameOf, countVerse)).toBe('可1:3')
        expect(segmentLabel({ book: 41, chap: 1, from: 1, to: 45 }, nameOf, countVerse)).toBe('可1')
    })
    it('passageString', () => {
        expect(passageString(segmentsOf([...A(41, 1, 3, 5), ...A(40, 2, 5, 7)]), nameOf, countVerse)).toBe('可1:3-5;太2:5-7')
    })
    it('passageHashTail：active 是第一節就不寫 @', () => {
        const segs = segmentsOf([...A(41, 1, 3, 5), ...A(40, 2, 5, 7)])
        const p = passageString(segs, nameOf, countVerse)
        expect(passageHashTail(p, segs, { book: 41, chap: 1, sec: 3 }, nameOf)).toBe('可1:3-5;太2:5-7')
        expect(passageHashTail(p, segs, { book: 40, chap: 2, sec: 6 }, nameOf)).toBe('可1:3-5;太2:5-7@太2:6')
    })
})

describe('範圍', () => {
    const segs = segmentsOf([...A(41, 1, 3, 5), ...A(40, 2, 5, 7), ...A(41, 1, 9)])
    it('containsAddr / segIndexOf', () => {
        expect(containsAddr(segs, { book: 40, chap: 2, sec: 6 })).toBe(true)
        expect(containsAddr(segs, { book: 40, chap: 2, sec: 8 })).toBe(false)
        expect(segIndexOf(segs, { book: 41, chap: 1, sec: 9 })).toBe(2)
    })
    it('chaptersOf 不重複、照順序', () => expect(chaptersOf(segs)).toEqual([[41, 1], [40, 2]]))
})

describe('瀏覽記錄的顯示', () => {
    const segs = segmentsOf([...A(41, 1, 3, 5), ...A(40, 2, 5, 7)])
    it('segsKey', () => expect(segsKey(segs)).toBe('41.1.3-5;40.2.5-7'))
    it('passageLabelParts：active 那段、節號', () => {
        expect(passageLabelParts(segs, { book: 40, chap: 2, sec: 6 }, nameOf, countVerse)).toEqual({
            parts: [{ text: '可1:3-5', isActive: false }, { text: '太2:5-7', isActive: true }], sec: 6, activeText: '太2:6' })
    })
    it('active 不在範圍內', () => {
        const r = passageLabelParts(segs, { book: 1, chap: 1, sec: 1 }, nameOf, countVerse)
        expect(r.sec).toBe(null)
        expect(r.parts.every(p => !p.isActive)).toBe(true)
    })
})
