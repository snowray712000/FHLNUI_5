import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { inlineParts, parseSummary, clockToSec, vttKeyOfUrl, cueIndexOfMark, groupTimeMarks, parseVtt, summaryModifiedOf } from '../index/PreachVtt.es2023.js'

// 雅1:1 (康來昌) 逐字稿前 14 段的開始時間
const CUES = [1.12, 28.96, 43.2, 61.48, 84.96, 100.6, 119.92, 140.24, 150.76, 164.78, 175.8, 193.64, 209.34, 223.88]
    .map((start, i, a) => ({ id: 's' + (i + 1), start, end: a[i + 1] ?? start + 10, text: '' }))
/** 併完的片段 → 好比對的字串：範圍 a–b、單一 [a]、文字原樣 */
const show = parts => parts.map(a => a.t == 'range' ? `${a.from.v}–${a.to.v}(${a.n})` : a.t == 'time' ? `[${a.v}]` : a.v).join('')

describe('講道摘要', () => {
    it('cueIndexOfMark: 標記是段落開始取整的秒，取最接近的一段', () => {
        expect(cueIndexOfMark(CUES, 164)).toBe(9) // 02:44 ↔ 02:44.780，不是時間落在的前一段 (02:30.760)
        expect(cueIndexOfMark(CUES, 1)).toBe(0) // 第一段之前
        expect(cueIndexOfMark(CUES, 209)).toBe(12)
        expect(cueIndexOfMark(CUES, 170)).toBe(-1) // 差太遠
        expect(cueIndexOfMark(CUES, NaN)).toBe(-1)
        expect(cueIndexOfMark([], 5)).toBe(-1)
    })
    it('groupTimeMarks: 對到相連段落的併成範圍 (雅1:1 的例子)', () => {
        const a = groupTimeMarks(inlineParts('是一種榮譽。[02:20] [02:44] [02:55] [03:13] [03:29]'), CUES)
        expect(show(a)).toBe('是一種榮譽。[02:20] 02:44–03:29(4)')
        const r = a.find(x => x.t == 'range')
        expect([r.from.at, r.to.at]).toEqual([164.78, 209.34]) // 從那段開頭播
        expect(a.find(x => x.t == 'time').at).toBe(140.24)
        expect(show(groupTimeMarks(inlineParts('[00:01] [00:28]'), CUES))).toBe('00:01–00:28(2)')
        expect(show(groupTimeMarks(inlineParts('[00:01] [00:43]'), CUES))).toBe('[00:01] [00:43]') // 跳過一段
    })
    it('groupTimeMarks: 中間有文字就不併、原文的 - 當範圍、對不到的照舊', () => {
        expect(show(groupTimeMarks(inlineParts('[02:44] 與 [02:55]'), CUES))).toBe('[02:44] 與 [02:55]')
        expect(show(groupTimeMarks(inlineParts('[02:44]-[03:29] 之後'), CUES))).toBe('02:44–03:29(4) 之後')
        expect(show(groupTimeMarks(inlineParts('[00:01][00:28]'), CUES))).toBe('00:01–00:28(2)')
        const x = groupTimeMarks(inlineParts('[02:50] [02:55]'), CUES) // 02:50 對不到
        expect(show(x)).toBe('[02:50] [02:55]')
        expect(x[0].at).toBe(170)
        expect(show(groupTimeMarks(inlineParts('**粗體** [02:44]'), []))).toBe('粗體 [02:44]')
    })
    it('全部摘要的時間標記都對得到逐字稿的段落', () => {
        const root = 'index/preach_vtt/'
        for (const k of JSON.parse(fs.readFileSync(root + 'summaries.json', 'utf8'))) {
            const { cues } = parseVtt(fs.readFileSync(root + k + '.vtt', 'utf8'))
            const marks = parseSummary(fs.readFileSync(root + k + '-summary.md', 'utf8'), cues)
                .flatMap(b => b.parts).flatMap(a => a.t == 'range' ? [a.from, a.to] : a.t == 'time' ? [a] : [])
            expect(marks.length, k).toBeGreaterThan(0)
            for (const m of marks) expect(m.i, `${k} [${m.v}]`).toBeGreaterThanOrEqual(0)
        }
    })
    it('clockToSec: mm:ss 與 h:mm:ss', () => {
        expect(clockToSec('01:24')).toBe(84)
        expect(clockToSec('1:02:03')).toBe(3723)
    })
    it('inlineParts: 粗體與時間標記', () => {
        const a = inlineParts('講者說 **僕人** 很好。[00:43] [01:01]')
        expect(a.map(x => x.t)).toEqual(['text', 'b', 'text', 'time', 'text', 'time'])
        expect(a.filter(x => x.t == 'time').map(x => x.sec)).toEqual([43, 61])
    })
    it('parseSummary: 標題層級、清單、段落', () => {
        const b = parseSummary('## 重點\n\n### 小標\n\n- 項目 [00:01]\n\n普通段落')
        expect(b.map(x => x.kind)).toEqual(['h', 'h', 'li', 'p'])
        expect(b.map(x => x.level)).toEqual([2, 3, undefined, undefined])
    })
    it('gen 寫的 <!-- modified: 日期 --> 不顯示', () => {
        const b = parseSummary('<!-- modified: 2026-12-12 -->\n## 重點\n- 項目')
        expect(b.map(x => x.kind)).toEqual(['h', 'li'])
    })
    it('summaryModifiedOf 讀第一行的日期', () => {
        expect(summaryModifiedOf('<!-- modified: 2026-12-12 -->\n## 重點')).toBe('2026-12-12')
        expect(summaryModifiedOf('## 重點\n<!-- modified: 2026-12-12 -->')).toBe('')
        expect(summaryModifiedOf(undefined)).toBe('')
    })
    it('逐字稿 NOTE 與摘要第一行都有最後修改日期', () => {
        const root = 'index/preach_vtt/'
        const idx = JSON.parse(fs.readFileSync(root + 'index.json', 'utf8'))
        for (const k of Object.keys(idx)) {
            const vtt = parseVtt(fs.readFileSync(root + k + '.vtt', 'utf8'))
            expect(vtt.meta?.modified, k).toMatch(/^\d{4}-\d\d-\d\d$/)
        }
        for (const k of JSON.parse(fs.readFileSync(root + 'summaries.json', 'utf8')))
            expect(fs.readFileSync(root + k + '-summary.md', 'utf8'), k).toMatch(/^<!-- modified: \d{4}-\d\d-\d\d -->\n/)
    })
    it('summaries.json 每筆都有對應的 -summary.md 與逐字稿', () => {
        const root = 'index/preach_vtt/'
        const keys = JSON.parse(fs.readFileSync(root + 'summaries.json', 'utf8'))
        const idx = JSON.parse(fs.readFileSync(root + 'index.json', 'utf8'))
        expect(keys.length).toBeGreaterThan(0)
        for (const k of keys) {
            expect(fs.existsSync(root + k + '-summary.md'), k).toBe(true)
            expect(k in idx, k).toBe(true)
            expect(vttKeyOfUrl(`https://media.fhl.net/cbolcom/${k}.mp3`)).toBe(k)
        }
    })
})
