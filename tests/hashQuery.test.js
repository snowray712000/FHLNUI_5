import { describe, it, expect } from 'vitest'
import { splitHashQuery, resolveVersions, verEntriesOf, queryOnlyOf } from '../index/hashQuery.es2023.js'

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
