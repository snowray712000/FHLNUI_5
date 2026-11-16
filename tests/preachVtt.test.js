import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { parseVtt, parseVttTime, cueIndexAt, vttKeyOfUrl } from '../index/PreachVtt.es2023.js'

const SAMPLE = `WEBVTT

NOTE
book: 雅各書 (N59)
audio: N59_1_12_1_13.mp3
status: proofread

s001
00:00.000 --> 00:32.780
第一段

s002
00:32.780 --> 01:02:03.500
第二段
第二行
`

describe('PreachVtt', () => {
    it('parseVttTime', () => {
        expect(parseVttTime('01:30.220')).toBeCloseTo(90.22)
        expect(parseVttTime('1:02:03.5')).toBeCloseTo(3723.5)
        expect(parseVttTime('x')).toBeNaN()
    })
    it('parseVtt meta + cues', () => {
        const v = parseVtt(SAMPLE)
        expect(v.meta.audio).toBe('N59_1_12_1_13.mp3')
        expect(v.meta.status).toBe('proofread')
        expect(v.cues.map(a1 => a1.id)).toEqual(['s001', 's002'])
        expect(v.cues[1].start).toBeCloseTo(32.78)
        expect(v.cues[1].end).toBeCloseTo(3723.5)
        expect(v.cues[1].text).toBe('第二段\n第二行')
    })
    it('cueIndexAt', () => {
        const { cues } = parseVtt(SAMPLE)
        expect(cueIndexAt(cues, 0)).toBe(0)
        expect(cueIndexAt(cues, 32.77)).toBe(0)
        expect(cueIndexAt(cues, 32.78)).toBe(1)
        expect(cueIndexAt(cues, 9999)).toBe(1)
        expect(cueIndexAt([], 3)).toBe(-1)
    })
    it('vttKeyOfUrl', () => {
        expect(vttKeyOfUrl('https://media.fhl.net/cbolcom/10/59/N59_1_12_1_13.mp3')).toBe('10/59/N59_1_12_1_13')
        expect(vttKeyOfUrl('https://x/y.mp3')).toBeNull()
    })
    it('index.json 每一筆都有檔案，且 NOTE audio 與檔名一致', () => {
        const root = new URL('../index/preach_vtt/', import.meta.url)
        const index = JSON.parse(fs.readFileSync(new URL('index.json', root), 'utf8'))
        expect(Object.keys(index).length).toBeGreaterThan(0)
        for (const key of Object.keys(index)) {
            const v = parseVtt(fs.readFileSync(new URL(key + '.vtt', root), 'utf8'))
            expect(v.meta.audio).toBe(key.split('/').pop() + '.mp3')
            expect(v.cues.length).toBeGreaterThan(0)
        }
    })
})

import { transcriptText, formatClock } from '../index/PreachVtt.es2023.js'
describe('transcriptText', () => {
    const vtt = parseVtt(`WEBVTT

NOTE
duration: 17:23.722
status: proofread

1
00:00.000 --> 00:30.000
甲。

2
00:30.000 --> 01:05.000
乙。

3
01:05.000 --> 01:20.000
丙
丁。
`)
    it('formatClock', () => {
        expect(formatClock(545.9)).toBe('9:05')
        expect(formatClock(3723)).toBe('1:02:03')
    })
    it('含時間：滿 60 秒另起段落，段首標時間', () => {
        const t = transcriptText(vtt, { speaker: '康來昌牧師', title: '雅各書 1:12-13', url: 'u.mp3' })
        expect(t).toContain('講道逐字稿：康來昌牧師｜雅各書 1:12-13\n錄音：u.mp3\n長度：17:23\n')
        expect(t).toContain('\n\n[0:00] 甲。乙。\n\n[1:05] 丙丁。\n')
    })
    it('不含時間', () => {
        const t = transcriptText(vtt, { withTime: false })
        expect(t).not.toContain('[')
        expect(t).toContain('\n\n甲。乙。\n\n丙丁。\n')
    })
})

import { passageOfKey, passageRangeText } from '../index/PreachVtt.es2023.js'
describe('經文範圍', () => {
    it('passageOfKey / passageRangeText', () => {
        const p = passageOfKey('10/59/N59_1_12_1_13')
        expect(p).toEqual({ book: 59, c1: 1, v1: 12, c2: 1, v2: 13 })
        expect(passageRangeText(p)).toBe('1:12-13')
        expect(passageRangeText(passageOfKey('N59_1_26_2_2'))).toBe('1:26-2:2')
        expect(passageRangeText(passageOfKey('N59_1_1_1_1'))).toBe('1:1')
        expect(passageOfKey('N01_001_001_001_001_t')).toBeNull()
        expect(passageOfKey('N59_0_0_0_0')).toBeNull()
    })
    it('transcriptText 附經文 (跨章時節號帶章)', () => {
        const vtt = parseVtt('WEBVTT\n\n1\n00:00.000 --> 00:05.000\n講。\n')
        const one = transcriptText(vtt, { withTime: false, passage: { version: 'FHL和合本', label: '雅各書 1:12-13', verses: [{ chap: 1, sec: 12, text: '甲' }, { chap: 1, sec: 13, text: '乙' }] } })
        expect(one).toContain('\n\n經文（FHL和合本）雅各書 1:12-13\n12 甲\n13 乙\n\n逐字稿\n\n講。\n')
        const cross = transcriptText(vtt, { withTime: false, passage: { version: 'FHL和合本', label: 'x', verses: [{ chap: 1, sec: 27, text: '甲' }, { chap: 2, sec: 1, text: '乙' }] } })
        expect(cross).toContain('1:27 甲\n2:1 乙')
    })
})

import { isLongVtt } from '../index/PreachVtt.es2023.js'
describe('超過 1 小時', () => {
    const long = parseVtt('WEBVTT\n\nNOTE\nduration: 1:05:00.000\n\n1\n00:00.000 --> 00:30.000\n甲。\n\n2\n59:50.000 --> 1:00:20.000\n乙。\n\n3\n1:02:03.000 --> 1:02:30.000\n丙。\n')
    it('formatClock withHour', () => {
        expect(formatClock(545, true)).toBe('0:09:05')
        expect(formatClock(3723, true)).toBe('1:02:03')
    })
    it('isLongVtt：duration 或最後一段', () => {
        expect(isLongVtt(long)).toBe(true)
        expect(isLongVtt(parseVtt('WEBVTT\n\nNOTE\nduration: 17:23.722\n\n1\n00:00.000 --> 00:30.000\n甲\n'))).toBe(false)
        expect(isLongVtt(parseVtt('WEBVTT\n\n1\n1:00:00.000 --> 1:00:30.000\n甲\n'))).toBe(true)
    })
    it('transcriptText 整篇都用 時:分:秒', () => {
        const t = transcriptText(long)
        expect(t).toContain('[時:分:秒]')
        expect(t).toContain('[0:00:00] 甲。')
        expect(t).toContain('[0:59:50] 乙。')
        expect(t).toContain('[1:02:03] 丙。')
    })
})
