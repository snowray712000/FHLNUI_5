// 譯本選擇裡新約原文 / UBS6 / UBS5 / UBS4 / WH 的 ? (docs/新約原文說明.md) 與說明主題字的紫色 (helpTopic.es2023.js)
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { markHelpTopics, HELP_TOPIC_RE } from '../index/helpTopic.es2023.js'
import { renderIntroHtml } from '../index/Resources.es2023.js'

const read = (/** @type {string} */ p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8')
const doc = read('../docs/新約原文說明.md')

describe('docs/新約原文說明.md', () => {
    it('開頭的註解之後依序是：這是什麼、什麼時候用、怎麼用、注意 (給初信者的固定架構)', () => {
        expect(doc.startsWith('<!--')).toBe(true)
        const body = doc.replace(/^<!--[\s\S]*?-->/, '')
        const at = ['**這是什麼**', '**什麼時候用**', '**怎麼用**', '**注意**'].map(k => body.indexOf(k))
        expect(at.every(i => i >= 0)).toBe(true)
        expect(at).toEqual([...at].sort((a, b) => a - b))
    })
    it('各譯本都介紹到，名稱同譯本選擇的按鈕', () => {
        for (const k of ['**新約原文**', '**UBS6**', '**UBS5**', '**UBS4**', '**WH**', '韋式', 'SN']) expect(doc, k).toContain(k)
        expect(doc.replace(/^<!--[\s\S]*?-->/, '')).not.toContain('新約原文1993')
    })
    it('差異標籤怎麼看、在哪裡設定', () => {
        expect(doc).toContain('[u6:')
        expect(doc).toContain('「原文」')
    })
})

describe('接線', () => {
    it('IntroHelp 有 nt 這一種，指向這份說明', () => {
        const src = read('../index/IntroHelp.es2023.js')
        expect(src).toContain("'docs/新約原文說明.md'")
        expect(src).toMatch(/nt: \[NT_HELP_URL, '新約原文', true\]/)
    })
    it('譯本選擇的五個晶片開 nt；? 不會連帶選取；開對話框時綁 IntroHelp', () => {
        const dlg = read('../libs/ijnjs-ui/BibleVersionDialog/BibleVersionDialog.js')
        expect(dlg).toMatch(/var HELPS = \{ fhlnt: 'nt', gnt6: 'nt', ubs5: 'nt', ubs4: 'nt', uwh: 'nt',/)
        expect(dlg).toMatch(/closest\('\.intro-help'\)\.length\) \{ return \}/)
        expect(read('../index/FhlLeftWindow.es2023.js')).toMatch(/bindIntroHelp\(\$\('#bible-version-dialog'\), 'nt'\)/)
    })
    it('build 時複製到 dist (LEGACY_COPY)', () => {
        expect(read('../vite.config.js')).toContain("'docs/新約原文說明.md'")
    })
})

describe('說明的主題字紫色 (help-topic)', () => {
    it('段落開頭的粗體主題字加 class，其他粗體不動', () => {
        const html = '<p><strong>這是什麼</strong>：…</p><p><strong>什麼時候用</strong></p><p><strong>什麼時候用 SN 搜尋</strong>：</p><p><strong>怎麼用</strong></p><p><strong>注意</strong></p><p><strong>UBS4</strong>：第 4 版</p><p>文中 <strong>這是什麼</strong></p>'
        const out = markHelpTopics(html)
        expect(out.match(/class="help-topic"/g)).toHaveLength(5)
        expect(out).toContain('<p><strong>UBS4</strong>')
        expect(out).toContain('<p>文中 <strong>這是什麼</strong></p>')
    })
    it('信望愛資源的說明 (自己轉的 <b>) 也有', () => {
        expect(renderIntroHtml('**什麼時候用**：想…\n\n**怎麼用**：點…')).toBe('<p><b class="help-topic">什麼時候用</b>：想…</p><p><b class="help-topic">怎麼用</b>：點…</p>')
    })
    it('現有說明檔的主題字都認得 (每份至少一個)', () => {
        for (const f of ['新約原文說明', 'UBS版本差異說明', 'SN說明', '同源字說明', '搜尋說明', '本章特色說明', '使徒教父說明', '次經說明', '和合本說明']) {
            const keys = [...read(`../docs/${f}.md`).matchAll(/^\*\*([^*]+)\*\*/gm)].map(m => m[1])
            expect(keys.some(k => HELP_TOPIC_RE.test(k)), f).toBe(true)
        }
    })
    it('顏色用經文小標的 css 變數 --title1-fg', () => {
        expect(read('../index/fhl.css')).toMatch(/\.help-topic \{ color: var\(--title1-fg\); \}/)
    })
})
