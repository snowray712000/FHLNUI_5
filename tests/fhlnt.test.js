// 新約原文 fhlnt (gnt6 + SN + 差異標籤) 的純函式 (docs/z261112a P2)
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import zlib from 'node:zlib'
import { embedFhlnt, expandFhlntLabels } from '../index/fhlnt.es2023.js'
import { cleanUbs6Html } from '../index/ubs6Text.es2023.js'
import { gnt6Words, wordsKey } from '../index/gnt6Sn.es2023.js'
import { qsbVersionOf } from '../index/qsbVersion.es2023.js'

const jo = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../index/gnt6_sn.json.gz', import.meta.url))).toString('utf8'))
const rowOf = (/** @type {string} */ k) => jo.data.find((/** @type {any[]} */ r) => r.slice(0, 3).join(':') == k)
const marksOf = (/** @type {string} */ k) => jo.marks.find((/** @type {any[]} */ r) => r.slice(0, 3).join(':') == k)?.[3]

// 可 1:1 的 qsb gnt6 原樣 (含書名、英文小標)
const MARK_1_1 = '<h1>ΚΑΤΑ ΜΑΡΚΟΝ</h1>\r\n<h3>The Preaching of John the Baptist</h3>\r\n<h3><i>(#Mt 3:1-12; Luke 3:1-9, 15-17; John 1:19-28|)</i></h3>\r\n'
    + 'Ἀρχὴ τοῦ εὐαγγελίου Ἰησοῦ Χριστοῦ υἱοῦ τοῦ θεοῦ,<br/>'

describe('embedFhlnt', () => {
    const html = cleanUbs6Html(MARK_1_1)
    it('資料的雜湊跟這段字一樣 (測試前提)', () => {
        expect(wordsKey(gnt6Words(html).map(a => a.w))).toBe(rowOf('41:1:1')[3])
    })
    it('可 1:1：每個字後面有 SN，υἱοῦ τοῦ θεοῦ 前後各一個哨兵 (結尾的在 SN 後、逗號前)', () => {
        const r = /** @type {NonNullable<ReturnType<typeof embedFhlnt>>} */ (embedFhlnt(html, rowOf('41:1:1'), marksOf('41:1:1')))
        expect(r).not.toBeNull()
        expect(r.slots.map(s => s.role)).toEqual(['open', 'close'])
        expect(r.html).toContain('Χριστοῦ<WG5547> υἱοῦ<WG5207>')
        expect(r.html).toContain('θεοῦ<WG2316>,<br/>')
        expect(r.html.match(/<WG\d+>/g)?.length).toBe(8)
    })
    it('標題 (書名、小標、出處) 留著，標題裡的字不算 SN 的字', () => {
        const r = embedFhlnt(html, rowOf('41:1:1'), marksOf('41:1:1'))
        expect(r?.html).toContain('<h1>ΚΑΤΑ ΜΑΡΚΟΝ</h1>')
        expect(r?.html).toContain('The Preaching of John the Baptist')
        expect(r?.html).not.toMatch(/ΜΑΡΚΟΝ<WG/)
    })
    it('沒有錨點：只嵌 SN', () => {
        const r = embedFhlnt(html, rowOf('41:1:1'), undefined)
        expect(r?.slots).toEqual([])
        expect(r?.html).not.toMatch(/[-]/)
    })
    it('字對不上 (信望愛改了字) 或沒有資料：null', () => {
        expect(embedFhlnt(html.replace('τοῦ ε', 'ε'), rowOf('41:1:1'), marksOf('41:1:1'))).toBeNull()
        expect(embedFhlnt(html, undefined, undefined)).toBeNull()
    })
})

describe('expandFhlntLabels', () => {
    const html = cleanUbs6Html(MARK_1_1)
    const { slots } = /** @type {NonNullable<ReturnType<typeof embedFhlnt>>} */ (embedFhlnt(html, rowOf('41:1:1'), marksOf('41:1:1')))
    // attach_sn_text 之後大概的樣子：哨兵黏在字或標點上
    const stream = () => [
        { w: ' ' },
        { w: 'υἱοῦ', sn: '5207', tp: 'G' }, { w: '<5207>', sn: '5207', tp: 'G', tp2: 'WG' },
        { w: ' ' },
        { w: 'θεοῦ', sn: '2316', tp: 'G' }, { w: '<2316>', sn: '2316', tp: 'G', tp2: 'WG' },
        { w: ',' },
    ]
    it('全部差異：[u6: … ] [u4,u5:(υἱοῦ θεοῦ)] [w:無]，字保留 SN', () => {
        const out = expandFhlntLabels(/** @type {any} */ (stream()), slots, { scope: 'all', how: 'inline' })
        expect(out[1]).toEqual({ w: '[u6:', ubs: { kind: 'bk', text: '[u6:' } })
        expect(out[2]).toEqual({ w: 'υἱοῦ', sn: '5207', tp: 'G' })
        const tail = out.slice(-4)
        expect(tail[0]).toEqual({ w: ']', ubs: { kind: 'bk', text: ']' } })
        expect(tail[1].ubs).toMatchObject({ kind: 'g', vers: ['u4', 'u5'], how: 'inline' })
        expect(tail[2].ubs).toMatchObject({ kind: 'g', vers: ['w'], text: '無' })
        expect(tail[3]).toEqual({ w: ',' })
    })
    it('只韋式：UBS4 / UBS5 那組拿掉', () => {
        const out = expandFhlntLabels(/** @type {any} */ (stream()), slots, { scope: 'w', how: 'click' })
        const gs = out.filter(d => d.ubs?.kind == 'g')
        expect(gs.map(d => d.ubs.vers)).toEqual([['w']])
        expect(gs[0].ubs.how).toBe('click')
    })
    it('不顯示差異：哨兵拿掉，不留標籤', () => {
        const out = expandFhlntLabels(/** @type {any} */ (stream()), slots, { scope: 'off', how: 'inline' })
        expect(out.some(d => d.ubs)).toBe(false)
        expect(out.map(d => d.w).join('')).toBe(' υἱοῦ<5207> θεοῦ<2316>,')
    })
    it('對不上的處 (bad)：u6 那組只寫 u6', () => {
        const bad = slots.map(s => ({ ...s, unit: { ...s.unit, bad: true, groups: [{ ...s.unit.groups[0], vers: /** @type {any} */ (['u6', 'u5']) }, ...s.unit.groups.slice(1)] } }))
        const out = expandFhlntLabels(/** @type {any} */ (stream()), bad, { scope: 'all', how: 'inline' })
        expect(out[1].w).toBe('[u6:')
    })
})

describe('qsbVersionOf', () => {
    it('fhlnt 打 qsb 用 gnt6，其他不變', () => {
        expect(qsbVersionOf('fhlnt')).toBe('gnt6')
        expect(qsbVersionOf('unv')).toBe('unv')
    })
})
