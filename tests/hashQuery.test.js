import { describe, it, expect } from 'vitest'
import { splitHashQuery, resolveVersions, verEntriesOf, queryOnlyOf, searchOf, restQueryOf, snsOf, SN_MAX } from '../index/hashQuery.es2023.js'

describe('splitHashQuery', () => {
    it('沒有譯本', () => expect(splitHashQuery('可15:2')).toEqual({ ref: '可15:2', vers: [], params: {} }))
    it('_ 一個譯本', () => expect(splitHashQuery('可15:2_和合本2010')).toMatchObject({ ref: '可15:2', vers: ['和合本2010'] }))
    it('_ 多個譯本', () => expect(splitHashQuery('可15:2_和合本_ESV').vers).toEqual(['和合本', 'ESV']))
    it('?ver= 逗號分隔', () => expect(splitHashQuery('可15:2?ver=和合本,ESV')).toEqual({ ref: '可15:2', vers: ['和合本', 'ESV'], params: { ver: '和合本,ESV' } }))
    it('兩種合併，_ 在前', () => expect(splitHashQuery('可15:2_rcuv?ver=esv').vers).toEqual(['rcuv', 'esv']))
    it('其它參數留著給之後用', () => expect(splitHashQuery('可15:2?search=愛&Ver=kjv').params).toEqual({ search: '愛', ver: 'kjv' }))
    it('含出處整段貼上 (括號)', () => expect(splitHashQuery('(可15:2_和合本2010)')).toMatchObject({ ref: '可15:2', vers: ['和合本2010'] }))
    it('全形括號', () => expect(splitHashQuery('（雅5:3-4_和合本）')).toMatchObject({ ref: '雅5:3-4', vers: ['和合本'] }))
    it('名稱裡有括號', () => expect(splitHashQuery('(可1:1_原文直譯(參考用))').vers).toEqual(['原文直譯(參考用)']))
    it('多段 + active', () => expect(splitHashQuery('可1:3-5;太2:5-7@太2:6_ESV').ref).toBe('可1:3-5;太2:5-7@太2:6'))
})

const DICT = verEntriesOf([
    { 'FHL和合本': { book: 'unv' }, '和合本2010': { book: 'rcuv' }, 'ESV': { book: 'esv' }, '舊約馬索拉原文': { book: 'bhs', otonly: 1 }, '新約原文': { book: 'fhlnt', ntonly: 1 }, 'UBS4': { book: 'ubs4', ntonly: 1 } },
    { 'FHL和合本': { book: 'unv' }, '和合本2010': { book: 'rcuv' }, '旧约马索拉原文': { book: 'bhs', otonly: 1 } },
], ['ubs4'])

describe('resolveVersions', () => {
    it('名稱', () => expect(resolveVersions(['和合本2010'], 41, DICT)).toEqual(['rcuv']))
    it('代碼、不分大小寫', () => expect(resolveVersions(['RCUV', 'esv'], 41, DICT)).toEqual(['rcuv', 'esv']))
    it('和合本 = FHL和合本', () => expect(resolveVersions(['和合本'], 41, DICT)).toEqual(['unv']))
    it('原文：新約', () => expect(resolveVersions(['原文'], 41, DICT)).toEqual(['fhlnt']))
    it('原文：舊約', () => expect(resolveVersions(['原文'], 1, DICT)).toEqual(['bhs']))
    it('簡體名稱', () => expect(resolveVersions(['旧约马索拉原文'], 1, DICT)).toEqual(['bhs']))
    it('不認得的略過', () => expect(resolveVersions(['NIV', 'ESV'], 41, DICT)).toEqual(['esv']))
    it('全不認得 = 空', () => expect(resolveVersions(['NIV'], 41, DICT)).toEqual([]))
    it('不涵蓋這卷書的略過', () => expect(resolveVersions(['新約原文', 'ESV'], 1, DICT)).toEqual(['esv']))
    it('重複的去掉', () => expect(resolveVersions(['和合本', 'unv', 'FHL和合本'], 41, DICT)).toEqual(['unv']))
    it('藏起來的不給', () => expect(resolveVersions(['UBS4'], 41, DICT)).toEqual([]))
})

describe('queryOnlyOf (沒有經文，只有參數)', () => {
    it('#/?', () => expect(queryOnlyOf('#/?ver=ESV')).toBe('?ver=ESV'))
    it('#?', () => expect(queryOnlyOf('#?ver=ESV')).toBe('?ver=ESV'))
    it('#/bible?', () => expect(queryOnlyOf('#/bible?ver=ESV')).toBe('?ver=ESV'))
    it('#/bible/?', () => expect(queryOnlyOf('#/bible/?ver=ESV&search=愛')).toBe('?ver=ESV&search=愛'))
    it('有經文就不是', () => expect(queryOnlyOf('#/bible/可15:2?ver=ESV')).toBe(null))
    it('沒參數也不是', () => expect(queryOnlyOf('#/bible/可15:2')).toBe(null))
    it('交給 splitHashQuery', () => expect(splitHashQuery(queryOnlyOf('#/?ver=和合本,ESV'))).toMatchObject({ ref: '', vers: ['和合本', 'ESV'] }))
})

describe('search 參數 (?search=、?q=)', () => {
    it('search=', () => expect(searchOf(splitHashQuery('可15:2?search=愛').params)).toBe('愛'))
    it('q= 也可', () => expect(searchOf(splitHashQuery('?q=G25').params)).toBe('G25'))
    it('沒有 = 空字串', () => expect(searchOf(splitHashQuery('可15:2?ver=ESV').params)).toBe(''))
    it('沒 decode 的 hash：經文與值都 decode', () => {
        const r = splitHashQuery('%E5%8F%AF15:2?search=%E6%84%9B')
        expect(r.ref).toBe('可15:2')
        expect(searchOf(r.params)).toBe('愛')
    })
    it('%26 是關鍵字裡的 &，不切開', () => expect(searchOf(splitHashQuery('?search=G25%26G26&ver=esv').params)).toBe('G25&G26'))
    it('%20 空白 (SN and)', () => expect(searchOf(splitHashQuery('?search=G25%20G26').params)).toBe('G25 G26'))
    it('+ 是空白 (查詢字串慣例)', () => expect(searchOf(splitHashQuery('?search=G25+or+G26').params)).toBe('G25 or G26'))
    it('%2B 才是 +', () => expect(searchOf(splitHashQuery('?search=a%2Bb').params)).toBe('a+b'))
    it('URLSearchParams 寫出來的也認得', () => expect(searchOf(splitHashQuery('?' + new URLSearchParams({ search: '信心 愛&G25' })).params)).toBe('信心 愛&G25'))
    it('中文含空白', () => expect(searchOf(splitHashQuery('?search=%E4%BF%A1%E5%BF%83%20%E6%84%9B').params)).toBe('信心 愛'))
    it('編碼過的全形 ？', () => expect(searchOf(splitHashQuery('%E5%8F%AF15:2%EF%BC%9Fsearch=%E6%84%9B').params)).toBe('愛'))
    it('queryOnlyOf 認得沒 decode 的', () => expect(queryOnlyOf('#/%EF%BC%9Fsearch=%E6%84%9B')).toBe('?search=%E6%84%9B'))
    it('值裡有 % 但不是編碼：原樣', () => expect(searchOf(splitHashQuery('?search=100%').params)).toBe('100%'))
    it('restQueryOf 拿掉只用一次的', () => expect(restQueryOf({ ver: 'esv', search: '愛', q: 'x', sn: 'G25', k: '1' })).toBe('?k=1'))
    it('restQueryOf 沒剩 = 空', () => expect(restQueryOf({ search: '愛' })).toBe(''))
    it('restQueryOf 重新 encode', () => expect(restQueryOf({ k: 'a&b' })).toBe('?k=a%26b'))
})

describe('sn 參數 (?sn=G25)', () => {
    const sns = (h, book = 43) => snsOf(splitHashQuery(h).params, book)
    it('G25', () => expect(sns('約3:16?sn=G25')).toEqual([{ sn: '25', isOld: false }]))
    it('H3303 小寫、前導 0', () => expect(sns('?sn=h03303')).toEqual([{ sn: '3303', isOld: true }]))
    it('只寫數字：新約書卷 = G', () => expect(sns('?sn=25', 43)).toEqual([{ sn: '25', isOld: false }]))
    it('只寫數字：舊約書卷 = H', () => expect(sns('?sn=25', 1)).toEqual([{ sn: '25', isOld: true }]))
    it('多個、各種分隔、去重', () => expect(sns('?sn=G25,H3303%20G26%E3%80%81G25;H3303')).toEqual([
        { sn: '25', isOld: false }, { sn: '3303', isOld: true }, { sn: '26', isOld: false }]))
    it('+ 是空白', () => expect(sns('?sn=G25+G26').length).toBe(2))
    it('不認得的略過', () => expect(sns('?sn=愛,G,0,G25x1,H7225')).toEqual([{ sn: '7225', isOld: true }]))
    it('後綴字母 (H8675a)', () => expect(sns('?sn=H8675A')).toEqual([{ sn: '8675a', isOld: true }]))
    it('最多 SN_MAX 個', () => expect(sns('?sn=1,2,3,4,5,6,7').length).toBe(SN_MAX))
    it('沒有 sn = 空', () => expect(sns('?search=愛')).toEqual([]))
    it('與 search、ver 並用', () => {
        const q = splitHashQuery('羅5:8?ver=ESV&search=信心&sn=G4102')
        expect([q.ref, q.vers, searchOf(q.params), snsOf(q.params, 45)]).toEqual(['羅5:8', ['ESV'], '信心', [{ sn: '4102', isOld: false }]])
        expect(restQueryOf(q.params)).toBe('')
    })
})
