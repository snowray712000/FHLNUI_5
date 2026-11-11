import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { parseUbsCsv, mergeUbsCsv, ubsVerseIndex } from '../index/ubsVerses.es2023.js'

const rd = rel => new URL(rel, import.meta.url)
const readJson = rel => JSON.parse(fs.readFileSync(rd(rel), 'utf8'))

describe('parseUbsCsv：id|engs|chap|sec', () => {
    it('欄位前後的空白、空行、\\r\\n 都行', () => {
        expect(parseUbsCsv(' 24217 | Mark     |    1 |   1\r\n\r\n 30287 | James    |    1 |  20\n'))
            .toEqual([[41, 1, 1], [59, 1, 20]])
    })
    it('書名含空白 (1 Pet、2 John)', () => {
        expect(parseUbsCsv('1|1 Pet|1|1\n2|2 John|1|3')).toEqual([[60, 1, 1], [63, 1, 3]])
    })
    it('壞掉的行 (欄位不足、不認得的書、章節不是正整數) 略過', () => {
        expect(parseUbsCsv('1|Mark|1\n2|Foo|1|1\n3|Mark|x|1\n4|Mark|0|1\n5|Mark|1|1.5')).toEqual([])
    })
    it('空值不當掉', () => {
        expect(parseUbsCsv('')).toEqual([])
        expect(parseUbsCsv(undefined)).toEqual([])
    })
})

describe('mergeUbsCsv：UBS6 優先、依書卷章節排序', () => {
    it('同一節兩邊都有 → UBS6', () => {
        expect(mergeUbsCsv('1|Mark|1|1\n2|Jude|1|5', '3|Mark|1|1')).toEqual([[41, 1, 1, 6], [65, 1, 5, 5]])
    })
    it('排序', () => {
        const r = mergeUbsCsv('1|Jude|1|5', '2|Rev|2|1\n3|Mark|1|4\n4|Mark|1|1')
        expect(r.map(x => x.join(':'))).toEqual(['41:1:1:6', '41:1:4:6', '65:1:5:5', '66:2:1:6'])
    })
})

describe('ubsVerseIndex：查詢', () => {
    const ix = ubsVerseIndex({ gen: '', src: '', rows: [[41, 1, 1, 6], [41, 1, 4, 6], [59, 1, 20, 5]] })
    it('editionOf：清單裡的 5 / 6，其餘 4', () => {
        expect(ix.editionOf(41, 1, 1)).toBe(6)
        expect(ix.editionOf(59, 1, 20)).toBe(5)
        expect(ix.editionOf(41, 1, 2)).toBe(4)
        expect(ix.editionOf(40, 1, 1)).toBe(4)
    })
    it('hasChap / versesOfChap / chaps', () => {
        expect(ix.hasChap(41, 1)).toBe(true)
        expect(ix.hasChap(41, 2)).toBe(false)
        expect(ix.versesOfChap(41, 1)).toEqual([[1, 6], [4, 6]])
        expect(ix.versesOfChap(41, 2)).toEqual([])
        expect(ix.chaps()).toEqual([[41, 1], [59, 1]])
        expect(ix.size).toBe(3)
    })
    it('沒有資料 (載入失敗) → 全當 UBS4', () => {
        const none = ubsVerseIndex(null)
        expect(none.editionOf(41, 1, 1)).toBe(4)
        expect(none.hasChap(41, 1)).toBe(false)
        expect(none.size).toBe(0)
    })
})

describe('index/ubs_verses.json：產出檔', () => {
    const data = readJson('../index/ubs_verses.json')

    // docs/ubs5.csv、ubs6.csv 在 .gitignore (後端檔案的參考副本)，沒有就略過
    it.skipIf(!fs.existsSync(rd('../docs/ubs5.csv')) || !fs.existsSync(rd('../docs/ubs6.csv')))('跟 docs/ubs5.csv + ubs6.csv 重新合併的結果一樣 (csv 改了要重跑 npm run gen:ubsverses)', () => {
        const rows = mergeUbsCsv(fs.readFileSync(rd('../docs/ubs5.csv'), 'utf8'), fs.readFileSync(rd('../docs/ubs6.csv'), 'utf8'))
        expect(data.rows).toEqual(rows)
    })
    it('180 節：UBS5 29 (雅、彼前後、約壹貳參、猶)、UBS6 151 (可 33、徒 49、啟 69)，共 71 章，每章最多 8 節', () => {
        const ix = ubsVerseIndex(data)
        const count = ed => data.rows.filter(r => r[3] === ed).length
        const byBook = b => data.rows.filter(r => r[0] === b).length
        expect(data.rows.length).toBe(180)
        expect(count(5)).toBe(29)
        expect(count(6)).toBe(151)
        expect([byBook(41), byBook(44), byBook(66)]).toEqual([33, 49, 69])
        expect([...new Set(data.rows.filter(r => r[3] === 5).map(r => r[0]))]).toEqual([59, 60, 61, 62, 63, 64, 65])
        expect(ix.chaps().length).toBe(71)
        expect(Math.max(...ix.chaps().map(([b, c]) => ix.versesOfChap(b, c).length))).toBe(8)
    })
    it('節號在書卷範圍內 (不會有不存在的節)', async () => {
        const { BibleConstant: B } = await import('../index/BibleConstant.es2023.js')
        for (const [b, c, s] of data.rows) {
            expect(c).toBeLessThanOrEqual(B.COUNT_OF_CHAP[b - 1])
            expect(s).toBeLessThanOrEqual(B.COUNT_OF_VERSE[b - 1][c - 1])
        }
    })
})

// 本機才有的掃描快取 (npm run gen:ubsdiff 掃後端 qp.php 的結果，是否有 UBS5 / UBS6 的實測)：清單必須逐節相同
const PATH_SCAN = rd('../tools/.cache/ubs_scan.json')
describe.skipIf(!fs.existsSync(PATH_SCAN))('ubs_verses.json 對照 qp.php 實測掃描', () => {
    it('逐節相同 (節、UBS5 / UBS6)', () => {
        const scan = JSON.parse(fs.readFileSync(PATH_SCAN, 'utf8'))
        const fromScan = Object.entries(scan)
            .map(([k, v]) => [...k.split(':').map(Number), v.ubs === 'ubs5' ? 5 : 6])
            .sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2])
        expect(readJson('../index/ubs_verses.json').rows).toEqual(fromScan)
    })
})
