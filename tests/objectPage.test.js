import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import { parseObjectPage, objectName, allMedia, objectRequestOf, decodeEntities, OBJECT_BASE } from '../index/objectPage.es2023.js'
import { splitHashQuery, restQueryOf } from '../index/hashQuery.es2023.js'
import { buildShareUrl } from '../index/shareLink.es2023.js'

// 真實的 sd.php 回應 (只裁掉部分影像紀錄)
const page = n => parseObjectPage(fs.readFileSync(path.join(import.meta.dirname, 'fixtures', `sd_${n}.html`), 'utf8'))

describe('parseObjectPage', () => {
    it('驢駒 1275：名稱、原文編號、一筆照片', () => {
        const p = page(1275)
        expect([p.id, p.en, objectName(p), p.names.tcv]).toEqual([1275, 'colt', '驢駒', '小驢'])
        // 「無原文編號」的希伯來文欄、空白的梁天樞欄不列
        expect(p.fields).toEqual([{ label: '希臘文編號', segs: [{ text: '04454', sn: { sn: '4454', isOld: false } }] }])
        const [r] = p.records
        expect([r.id, r.provider, r.date, r.desc]).toEqual(['973', '陳鳳翔', '2011.02.05', '在現代仍是當地人的交通工具'])
        expect(r.map).toBe('https://www.google.com/maps/search/?api=1&query=30.324871,35.447346')
        expect(r.media).toEqual([{ key: '973_1', type: 'img', thumb: OBJECT_BASE + 'media/img/small/0/973_1.jpg', full: OBJECT_BASE + 'media/img/0/973_1.jpg', viewer: null }])
    })
    it('相關連結裡的其它物件變成 obj', () => {
        const rel = page(1244).fields.find(f => f.label == '相關連結')
        expect(rel.segs.filter(s => s.obj != null).map(s => s.obj)).toEqual([1156, 1196, 34])
        expect(rel.segs[0].text).toMatch(/^耶路撒冷雞鳴堂/)
        expect(rel.segs.some(s => s.text.includes('\n'))).toBe(true) // br → 換行
    })
    it('環景：key 帶類型、檢視器用上游網頁', () => {
        const media = allMedia(page(2)).map(a => a.m)
        const surround = media.find(m => m.type == 'surround')
        expect(surround).toMatchObject({ key: 'surround-145_1', full: OBJECT_BASE + 'media/surround/0/145_1.jpg', viewer: OBJECT_BASE + 'srr.php?k=media/surround/0/145_1.jpg' })
        const s360 = media.find(m => m.type == 's360')
        expect(s360.key).toBe('s360-2321_1')
        expect(s360.viewer).toContain('show360.php?fn=media/s360/2/2321_1.jpg&n=')
    })
    it('影片紀錄 (只有 Video1… 連結) 記段數', () => {
        const row = '<tr><td>1680</td><td>郭懷恩</td><td>拉億</td><td></td><td>2012.05.07</td><td></td><td></td><td><a href="qd.php?qcnt=50&amp;gb=0">Video1</a> <a href="qd.php?qcnt=51&amp;gb=0">Video2</a> </td></tr>'
        const [r] = parseObjectPage(`<tr><td>編號</td><td>462</td></tr></table>Collected Data<table>${row}</table>`).records
        expect([r.videos, r.media]).toEqual([2, []])
        expect(page(1275).records[0].videos).toBe(0)
    })
    it('查不到、不是這種網頁 → null', () => {
        expect(parseObjectPage('<html><head></head>共有 0 筆，可能是鍵值設定有問題')).toBeNull()
        expect(parseObjectPage('')).toBeNull()
        expect(parseObjectPage('<table><tr><td>a</td><td>b</td></tr></table>')).toBeNull()
    })
    it('上游的 javascript: 連結不收、實體與 < 保留成文字', () => {
        const p = parseObjectPage('<tr><td>編號</td><td>5</td></tr><tr><td>備註</td><td><a href="javascript:alert(1)">x</a> a &lt;b&gt; 1 < 2</td></tr>')
        expect(p.fields[0].segs.map(s => [s.text, s.href])).toEqual([['x', undefined], [' a <b> 1 < 2', undefined]])
        expect(decodeEntities('&#x4E00;&nbsp;&zzz;')).toBe('一 &zzz;')
    })
})

describe('?obj= / &pic=', () => {
    const req = tail => objectRequestOf(splitHashQuery(tail).params)
    it('obj、obj + pic', () => {
        expect(req('可11:7?obj=1275')).toEqual({ id: 1275, pic: null })
        expect(req('可11:7?obj=1275&pic=973_1')).toEqual({ id: 1275, pic: '973_1' })
        expect(req('?obj=2&pic=surround-139_1')).toEqual({ id: 2, pic: 'surround-139_1' })
    })
    it('不合格', () => {
        for (const t of ['?obj=0', '?obj=abc', '?obj=', '?pic=973_1', '可11:7']) expect(req(t)).toBeNull()
        expect(req('?obj=1&pic=../x').pic).toBeNull()
    })
    it('只用一次：restQueryOf 拿掉', () => expect(restQueryOf({ obj: '1', pic: '1_1', x: '2' })).toBe('?x=2'))
    it('分享網址來回', () => {
        const url = buildShareUrl('https://bible.fhl.net/NUI/', '可11:7', [['obj', '1275'], ['pic', '973_1'], ['ver', null]])
        expect(url).toBe('https://bible.fhl.net/NUI/#/bible/可11:7?obj=1275&pic=973_1')
    })
})
