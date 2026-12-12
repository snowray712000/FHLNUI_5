import { describe, it, expect } from 'vitest'
import { encodeShareValue, shareBaseOf, buildShareUrl, toMarkdownLink, versionsForUrl } from '../index/shareLink.es2023.js'
import { splitHashQuery, searchOf, withinOf, snsOf } from '../index/hashQuery.es2023.js'

const BASE = 'https://bible.fhl.net/NUI/'

describe('encodeShareValue', () => {
    it('中文、: , ; - @ 原樣', () => expect(encodeShareValue('可1:1-2;太2:5@太2:6')).toBe('可1:1-2;太2:5@太2:6'))
    it('空白 → +', () => expect(encodeShareValue('G1042 or G1043')).toBe('G1042+or+G1043'))
    it('& # % + ? = | ( ) 編碼', () => expect(encodeShareValue('a&b#c%d+e?f=g|h(i)')).toBe('a%26b%23c%25d%2Be%3Ff%3Dg%7Ch%28i%29'))
    it('全形 ？ ＆ ＝ ＿ 編碼 (hashQuery 會拿來切)', () => expect(encodeShareValue('愛？＆＝＿')).toBe('愛%EF%BC%9F%EF%BC%86%EF%BC%9D%EF%BC%BF'))
})

describe('shareBaseOf', () => {
    it('bible.fhl.net/NUI/', () => expect(shareBaseOf({ origin: 'https://bible.fhl.net', pathname: '/NUI/' })).toBe(BASE))
    it('bkbible', () => expect(shareBaseOf({ origin: 'https://bkbible.fhl.net', pathname: '/NUI/' })).toBe('https://bkbible.fhl.net/NUI/'))
    it('_dist/index.html', () => expect(shareBaseOf({ origin: 'https://bible.fhl.net', pathname: '/NUI/_dist/index.html' })).toBe('https://bible.fhl.net/NUI/_dist/index.html'))
})

describe('buildShareUrl', () => {
    it('搜尋 + 分類 + 譯本', () => expect(buildShareUrl(BASE, '可1:1', [['q', 'G1042 or G1043'], ['in', '保羅書信'], ['ver', '和合本,ESV']]))
        .toBe('https://bible.fhl.net/NUI/#/bible/可1:1?q=G1042+or+G1043&in=保羅書信&ver=和合本,ESV'))
    it('空值略過、沒參數就沒有 ?', () => expect(buildShareUrl(BASE, '約3:16', [['in', ''], ['ver', null]])).toBe(BASE + '#/bible/約3:16'))
    it('沒有經文 → #/', () => expect(buildShareUrl(BASE, '', [['sn', 'G25']])).toBe(BASE + '#/?sn=G25'))
    it('來回：網址 → splitHashQuery 拿回一樣的', () => {
        const url = buildShareUrl(BASE, '可1:3-5;太2:5-7@太2:6', [['q', 'G25 & G26 +x'], ['in', '羅'], ['sn', 'H3303']])
        const q = splitHashQuery(url.slice(url.indexOf('#/bible/') + 8))
        expect([q.ref, searchOf(q.params), withinOf(q.params), snsOf(q.params, 40)]).toEqual(['可1:3-5;太2:5-7@太2:6', 'G25 & G26 +x', '羅', [{ sn: '3303', isOld: true }]])
    })
})

describe('toMarkdownLink', () => {
    it('一般', () => expect(toMarkdownLink('可1:1-2_和合本', BASE + '#/bible/可1:1-2?ver=和合本')).toBe('[可1:1-2_和合本](https://bible.fhl.net/NUI/#/bible/可1:1-2?ver=和合本)'))
    it('標籤的 [ ] \\ 跳脫', () => expect(toMarkdownLink('a[b]\\c', 'u')).toBe('[a\\[b\\]\\\\c](u)'))
    it('網址的空白、括號編碼', () => expect(toMarkdownLink('x', 'a b(c)')).toBe('[x](a%20b%28c%29)'))
})

describe('versionsForUrl', () => {
    const names = { unv: '和合本', rcuv: '和合本2010', esv: 'ESV', x: 'A,B' }
    const codeOf = n => Object.entries(names).find(([, v]) => v == n)?.[0]
    it('能對回的用名稱，否則代碼', () => expect(versionsForUrl(['unv', 'rcuv', 'esv', 'x', 'kjv'], c => names[c], codeOf)).toBe('和合本,和合本2010,ESV,x,kjv'))
})

describe('withinOf (?in= 或 @分類)', () => {
    const p = h => splitHashQuery(h).params
    it('in=', () => expect([searchOf(p('?q=G25&in=保羅書信')), withinOf(p('?q=G25&in=保羅書信'))]).toEqual(['G25', '保羅書信']))
    it('關鍵字後面 @', () => expect([searchOf(p('?q=G1042 or G1043 @保羅書信')), withinOf(p('?q=G1042 or G1043 @保羅書信'))]).toEqual(['G1042 or G1043', '保羅書信']))
    it('全形 ＠、+ 空白', () => expect([searchOf(p('?q=愛+＠羅')), withinOf(p('?q=愛+＠羅'))]).toEqual(['愛', '羅']))
    it('in= 優先', () => expect(withinOf(p('?q=愛@羅&in=約'))).toBe('約'))
    it('只有 @ 沒關鍵字：不拆', () => expect(searchOf(p('?q=@羅'))).toBe('@羅'))
    it('沒有 = 空', () => expect(withinOf(p('?q=愛'))).toBe(''))
})
