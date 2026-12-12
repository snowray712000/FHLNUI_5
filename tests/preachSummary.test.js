import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { inlineParts, parseSummary, clockToSec, vttKeyOfUrl } from '../index/PreachVtt.es2023.js'

describe('講道摘要', () => {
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
    it('summaries.json 每筆都有對應的 .summary.md 與逐字稿', () => {
        const root = 'index/preach_vtt/'
        const keys = JSON.parse(fs.readFileSync(root + 'summaries.json', 'utf8'))
        const idx = JSON.parse(fs.readFileSync(root + 'index.json', 'utf8'))
        expect(keys.length).toBeGreaterThan(0)
        for (const k of keys) {
            expect(fs.existsSync(root + k + '.summary.md'), k).toBe(true)
            expect(k in idx, k).toBe(true)
            expect(vttKeyOfUrl(`https://media.fhl.net/cbolcom/${k}.mp3`)).toBe(k)
        }
    })
})
