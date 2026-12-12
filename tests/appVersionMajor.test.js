import { describe, it, expect } from 'vitest'
import { isMajorVersion } from '../index/appVersionMajor.es2023.js'

describe('isMajorVersion', () => {
  it('4 以後 x.奇數.y 是主要變更', () => {
    for (const v of ['8.3.1', '8.1.1', '7.7.3', '7.1.1', '6.11.13', '5.7.1', '4.5.11', '4.1.2']) {
      expect(isMajorVersion(v), v).toBe(true)
    }
  })
  it('x.偶數.y、四段小版本是詳細變更', () => {
    for (const v of ['8.2.6', '8.2.1', '7.0.12', '7.2.0', '6.10.11', '4.4.9', '7.7.2.5', '7.5.11.1', '7.6.4.1']) {
      expect(isMajorVersion(v), v).toBe(false)
    }
  })
  it('4 以前全部是詳細變更', () => {
    for (const v of ['3.7.6', '3.5.1', '2.7.5', '1.16.3', '1.6.5.6', '1.4']) {
      expect(isMajorVersion(v), v).toBe(false)
    }
  })
  it('不是版本號的一律顯示', () => {
    expect(isMajorVersion('TODOs')).toBe(true)
    expect(isMajorVersion('')).toBe(true)
    expect(isMajorVersion(undefined)).toBe(true)
  })
})
