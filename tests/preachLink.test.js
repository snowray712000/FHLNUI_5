import { describe, it, expect } from 'vitest'
import { preachKeyOf, preachUrlOfKey, parseStartSec, formatSecZh, preachAddrOfKey, preachRequestOf, preachShareParams, preachShareLabel,
    setPreachRequest, peekPreachRequest, clearPreachRequest, PREACH_REQUEST_TTL_MS } from '../index/preachLink.es2023.js'
import { splitHashQuery, restQueryOf } from '../index/hashQuery.es2023.js'
import { buildShareUrl, toMarkdownLink } from '../index/shareLink.es2023.js'
import { vttKeyOfUrl } from '../index/PreachVtt.es2023.js'

const KEY = '10/59/N59_1_12_1_13'
const BASE = 'https://bible.fhl.net/NUI/'

describe('preachKeyOf', () => {
    it('key 原樣', () => expect(preachKeyOf(KEY)).toBe(KEY))
    it('尾巴 .mp3、整個錄音網址', () => {
        expect(preachKeyOf(KEY + '.mp3')).toBe(KEY)
        expect(preachKeyOf('https://media.fhl.net/cbolcom/10/59/N59_1_12_1_13.mp3')).toBe(KEY)
    })
    it('蔡茂堂 (沒有書卷資料夾、尾巴 _t)', () => expect(preachKeyOf('8/N01_001_001_001_001_t')).toBe('8/N01_001_001_001_001_t'))
    it('不合格 → null (只收英數底線斜線，開頭是講員編號)', () => {
        for (const v of ['', null, undefined, 'N59_1_12_1_13', '10/../x', '10/59/a.b', 'javascript:alert(1)', '10/59/N59?x', 'x/59/N59'])
            expect(preachKeyOf(v)).toBeNull()
    })
    it('preachUrlOfKey 與 vttKeyOfUrl 互逆', () => {
        expect(preachUrlOfKey(KEY)).toBe('https://media.fhl.net/cbolcom/10/59/N59_1_12_1_13.mp3')
        expect(vttKeyOfUrl(preachUrlOfKey(KEY))).toBe(KEY)
    })
})

describe('parseStartSec', () => {
    it.each([
        ['330', 330], ['330.9', 330], ['330s', 330], ['5:30', 330], ['05:30', 330], ['5：30', 330], ['1:02:03', 3723],
        ['5m30s', 330], ['5m', 300], ['1h2m3s', 3723], ['5分30秒', 330], ['5分鐘', 300], ['1小時2分', 3720], ['45秒', 45],
        ['', 0], [null, 0], ['abc', 0], ['-5', 0], ['5:3x', 0], [90, 90],
    ])('%s → %i', (v, sec) => expect(parseStartSec(v)).toBe(sec))
})

describe('formatSecZh', () => {
    it.each([[330, '5分30秒'], [30, '30秒'], [300, '5分'], [3723, '1小時2分3秒'], [3600, '1小時'], [0, '0秒'], [330.8, '5分30秒']])
        ('%d → %s', (t, s) => expect(formatSecZh(t)).toBe(s))
})

describe('preachAddrOfKey', () => {
    it('起始的章節', () => expect(preachAddrOfKey(KEY)).toEqual({ book: 59, chap: 1, sec: 12 }))
    it('盧俊義 9/40/N40_5_1_5_3', () => expect(preachAddrOfKey('9/40/N40_5_1_5_3')).toEqual({ book: 40, chap: 5, sec: 1 }))
    it('蔡茂堂 三位數、尾巴 _t', () => expect(preachAddrOfKey('8/N01_001_001_001_001_t')).toEqual({ book: 1, chap: 1, sec: 1 }))
    it('書卷導論 0 章 → 1:1', () => expect(preachAddrOfKey('10/59/N59_0_0_0_0')).toEqual({ book: 59, chap: 1, sec: 1 }))
    it('不是 1–66 或格式不符 → null', () => {
        expect(preachAddrOfKey('10/99/N99_1_1_1_1')).toBeNull()
        expect(preachAddrOfKey('10/59/x')).toBeNull()
    })
})

describe('網址 ↔ 要播的講道', () => {
    it('preachRequestOf', () => {
        expect(preachRequestOf({ preach: KEY, t: '330' })).toEqual({ key: KEY, t: 330 })
        expect(preachRequestOf({ preach: KEY })).toEqual({ key: KEY, t: 0 })
        expect(preachRequestOf({ t: '330' })).toBeNull()
        expect(preachRequestOf({ preach: 'bad' })).toBeNull()
    })
    it('分享網址：/ 不編碼，splitHashQuery 拿回一樣的，t=0 不寫', () => {
        const url = buildShareUrl(BASE, '雅1:12', preachShareParams(KEY, 330.7))
        expect(url).toBe(BASE + '#/bible/雅1:12?preach=10/59/N59_1_12_1_13&t=330')
        const q = splitHashQuery(url.slice(url.indexOf('#/bible/') + 8))
        expect(q.ref).toBe('雅1:12')
        expect(preachRequestOf(q.params)).toEqual({ key: KEY, t: 330 })
        expect(buildShareUrl(BASE, '雅1:12', preachShareParams(KEY, 0))).toBe(BASE + '#/bible/雅1:12?preach=10/59/N59_1_12_1_13')
    })
    it('preach、t 只用一次：網址列拿掉', () => expect(restQueryOf({ preach: KEY, t: '330', x: '1' })).toBe('?x=1'))
    it('Markdown 標籤', () => {
        const now = { speaker: '康來昌', title: '雅各書 1:12-13', label: '' }
        expect(preachShareLabel(now, 330)).toBe('康來昌_雅各書1:12-13_5分30秒')
        expect(preachShareLabel(now, 0)).toBe('康來昌_雅各書1:12-13')
        expect(preachShareLabel({ speaker: '蔡茂堂', title: '創世記 1:1', label: '台語' }, 75)).toBe('蔡茂堂_創世記1:1（台語）_1分15秒')
        expect(preachShareLabel({ speaker: '康來昌牧師', title: '雅各書 1:12-13' }, 330)).toBe('康來昌_雅各書1:12-13_5分30秒') // sc.php 的講員名帶「牧師」
        expect(toMarkdownLink(preachShareLabel(now, 330), buildShareUrl(BASE, '雅1:12', preachShareParams(KEY, 330))))
            .toBe('[康來昌_雅各書1:12-13_5分30秒](https://bible.fhl.net/NUI/#/bible/雅1:12?preach=10/59/N59_1_12_1_13&t=330)')
    })
})

describe('開頁時要播的暫存', () => {
    it('peek 不取走、clear 同一個才清、過期作廢', () => {
        setPreachRequest({ key: KEY, t: 5 }, 1000)
        const a = peekPreachRequest(1000)
        expect(a).toMatchObject({ key: KEY, t: 5 })
        expect(peekPreachRequest(2000)).toBe(a)
        clearPreachRequest({ key: KEY, t: 5 }) // 不是同一個物件
        expect(peekPreachRequest(2000)).toBe(a)
        clearPreachRequest(a)
        expect(peekPreachRequest(2000)).toBeNull()
        setPreachRequest({ key: KEY, t: 5 }, 1000)
        expect(peekPreachRequest(1000 + PREACH_REQUEST_TTL_MS + 1)).toBeNull()
        setPreachRequest(null)
        expect(peekPreachRequest()).toBeNull()
    })
})
