// 譯本選擇裡「和合本」一家六個按鈕的 ? (docs/和合本說明.md；資料來源 docs/z261113d)
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'

const read = (/** @type {string} */ p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8')
const doc = read('../docs/和合本說明.md')
const dlg = read('../libs/ijnjs-ui/BibleVersionDialog/BibleVersionDialog.js')
const CUV = ['rcuv', 'unv', 'cumv', 'cuwv', 'wlunv', 'cuwve'] // 年代新到舊

describe('docs/和合本說明.md', () => {
    it('開頭註解之後依序是：這是什麼、什麼時候用、怎麼用、注意', () => {
        expect(doc.startsWith('<!--')).toBe(true)
        const body = doc.replace(/^<!--[\s\S]*?-->/, '')
        const at = ['**這是什麼**', '**什麼時候用**', '**怎麼用**', '**注意**'].map(k => body.indexOf(k))
        expect(at.every(i => i >= 0)).toBe(true)
        expect(at).toEqual([...at].sort((a, b) => a - b))
    })
    it('六個譯本都介紹到，名稱同 abvphp_snapshot (譯本選擇按鈕上的字)', () => {
        const snap = read('../static/search_api/abvphp_snapshot.js')
        for (const na of CUV) {
            const name = snap.match(new RegExp(`\\["${na}","([^"]+)"`))?.[1]
            expect(name, na).toBeTruthy()
            expect(doc, name).toContain(`**${name}**`)
        }
    })
    it('和合本2010 就是和合本修訂版、FHL和合本不是新標點和合本、有資料來源', () => {
        expect(doc).toContain('和合本修訂版')
        expect(doc).toContain('FHL和合本 ≠ 新標點和合本')
        expect(doc).toMatch(/### 資料來源 \{收合\}/)
        for (const u of ['fhl.net/nbg/fhl/fhl8.html', 'bstwn.org/chinese-bible', 'hkbs.org.hk/9']) expect(doc, u).toContain(u)
    })
})

describe('接線與順序', () => {
    it('IntroHelp 有 cuv，指向這份說明', () => {
        const src = read('../index/IntroHelp.es2023.js')
        expect(src).toContain("'docs/和合本說明.md'")
        expect(src).toMatch(/cuv: \[CUV_HELP_URL, '和合本', true\]/)
    })
    it('譯本選擇六個和合本晶片都開 cuv', () => {
        for (const na of CUV) expect(dlg, na).toContain(`${na}: 'cuv'`)
    })
    it('NET聖經中譯本 (cnet) 也開 cuv，說明裡寫它以和合本為基礎、恢復本只是參照', () => {
        expect(dlg).toContain("cnet: 'cuv'")
        expect(doc).toContain('**NET聖經中譯本**')
        expect(doc).toContain('主要以和合本為基礎')
        expect(doc).toContain('announce423155')
        expect(doc).toMatch(/\*\*恢復本\*\*[^\n]*按原文重譯[^\n]*不是和合本的修訂/)
    })
    it('六個在 ch 組裡連在一起，順序是年代新到舊', () => {
        const chBlock = dlg.slice(dlg.indexOf("na: 'ch'"), dlg.indexOf("na: 'apo'"))
        const order = [...chBlock.matchAll(/\{ na: '(\w+)'/g)].map(m => m[1])
        const at = CUV.map(k => order.indexOf(k))
        expect(at.every(i => i >= 0)).toBe(true)
        expect(at).toEqual(at.map((_, i) => at[0] + i)) // 連續
    })
    it('build 時複製到 dist (LEGACY_COPY)', () => {
        expect(read('../vite.config.js')).toContain("'docs/和合本說明.md'")
    })
})
