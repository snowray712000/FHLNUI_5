import { test, expect } from 'vitest'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'

// fhl (static/search_api/fhl_api.js) 是全域，這裡只借書名表
const src = readFileSync(fileURLToPath(new URL('../static/search_api/fhl_api.js', import.meta.url)), 'utf8')
globalThis.fhl = {
  g_book_all: JSON.parse(/fhl\.g_book_all = JSON\.parse\('(.*?)'\);/.exec(src)[1]),
  g_book_allGb: JSON.parse(/fhl\.g_book_allGb = JSON\.parse\('(.*?)'\);/.exec(src)[1]),
}
const { normalizeBookNamesInQstr } = await import('../index/SearchApi_es2023.js')

test('qsb 只認簡稱：完整書名換成簡稱', () => {
  expect(normalizeBookNamesInQstr('彼得前書2:10', 0)).toBe('彼前2:10')
  expect(normalizeBookNamesInQstr('彼得前書 2:10;約翰福音3:16', 0)).toBe('彼前 2:10;約3:16')
  expect(normalizeBookNamesInQstr('約翰壹書 2:1', 0)).toBe('約一 2:1')
  expect(normalizeBookNamesInQstr('彼前2:10', 0)).toBe('彼前2:10')
  expect(normalizeBookNamesInQstr('彼得前书2:10', 1)).toBe('彼前2:10')
})
