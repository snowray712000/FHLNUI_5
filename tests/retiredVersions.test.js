import { describe, it, expect } from 'vitest'
import { migrateRetiredVersions } from '../index/retiredVersions.es2023.js'

describe('migrateRetiredVersions', () => {
  it('目前選的：fhlwh → fhlnt，不重複', () => {
    const ps = { version: ['fhlwh', 'unv', 'fhlnt'] }
    migrateRetiredVersions(ps)
    expect(ps.version).toEqual(['fhlnt', 'unv'])
  })
  it('常用：換名，且不含已選取的', () => {
    const ps = { version: ['fhlwh'], versionOffens: ['fhlnt', 'kjv', 'fhlwh'] }
    migrateRetiredVersions(ps)
    expect(ps.versionOffens).toEqual(['kjv'])
    const ps2 = { version: ['unv'], versionOffens: ['fhlwh', 'kjv', 'fhlnt'] }
    migrateRetiredVersions(ps2)
    expect(ps2.versionOffens).toEqual(['fhlnt', 'kjv'])
  })
  it('組合：換名，組內與組間都不重複，順序不同視為不同組', () => {
    const ps = { versionSets: [['unv', 'fhlnt'], ['unv', 'fhlwh'], ['fhlwh', 'unv'], ['fhlwh', 'fhlnt']] }
    migrateRetiredVersions(ps)
    expect(ps.versionSets).toEqual([['unv', 'fhlnt'], ['fhlnt', 'unv'], ['fhlnt']])
  })
  it('只有目前選的是舊代碼時，常用裡原有的 fhlnt 也要拿掉', () => {
    const ps = { version: ['fhlwh', 'unv'], versionOffens: ['fhlnt', 'kjv'] }
    migrateRetiredVersions(ps)
    expect(ps.versionOffens).toEqual(['kjv'])
  })
  it('組合裡有異常資料時不丟例外', () => {
    for (const bad of [null, 'unv']) {
      expect(() => migrateRetiredVersions({ versionSets: [bad] })).not.toThrow()
      const ps = { versionSets: [bad, ['fhlwh']] }
      migrateRetiredVersions(ps)
      expect(ps.versionSets).toEqual([['fhlnt']])
    }
  })
  it('沒有舊代碼、或沒有這些欄位時不動', () => {
    const offens = ['unv']
    const ps = { version: ['unv'], versionOffens: offens }
    migrateRetiredVersions(ps)
    expect(ps.versionOffens).toBe(offens)
    const empty = {}
    migrateRetiredVersions(empty)
    expect(empty).toEqual({})
  })
})
