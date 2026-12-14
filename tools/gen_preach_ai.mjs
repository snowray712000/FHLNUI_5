// (試作) 講道逐字稿 / 摘要 → 給 AI agent 當上下文的 Markdown，壓成一個 zip
//
// 輸入：index/preach_vtt/ (npm run gen:preachvtt 的輸出)
// 輸出：tools/.cache/preach_ai/ 與 tools/.cache/preach_ai.zip
//   README.md                         說明 + 全部錄音的目錄
//   摘要合集.md                        所有摘要接成一份 (一次放進上下文用)
//   {講員book}/{書卷號}/{mp3 檔名}-transcript.md   逐字稿：每約 60 秒一段、段首 [分:秒]，前面附 FHL和合本經文
//   {講員book}/{書卷號}/{mp3 檔名}-summary.md      摘要
// 每份檔案開頭有 YAML front matter (講員、經文、錄音網址、最後修改日期…)，RAG 切塊時可帶著
// 逐字稿正文沿用 index/PreachVtt.es2023.js 的 transcriptText (與講道分頁「複製」相同)
//
// 用法：node tools/gen_preach_ai.mjs
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { parseVtt, transcriptText, passageOfKey, passageRangeText, summaryModifiedOf } from '../index/PreachVtt.es2023.js'
import { BookRegistry } from '../index/BookRegistry.es2023.js'

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = path.join(repo, 'index/preach_vtt')
const CACHE = path.join(repo, 'tools/.cache')
const OUT = path.join(CACHE, 'preach_ai')
const ZIP = path.join(CACHE, 'preach_ai.zip')
const PASSAGE_CACHE = path.join(CACHE, 'preach_ai_passages.json')
const AUDIO_ROOT = 'https://media.fhl.net/cbolcom/'

/** @type {Record<string, any>} */
const passageCache = fs.existsSync(PASSAGE_CACHE) ? JSON.parse(fs.readFileSync(PASSAGE_CACHE, 'utf8')) : {}

/** 同 loadPassageAsync，但在 node 直接打 bible.fhl.net 並快取 @param {string} key */
async function passageOf(key) {
    const p = passageOfKey(key)
    if (p == null || !BookRegistry.isCanon(p.book)) return null
    const range = passageRangeText(p)
    const qstr = BookRegistry.nameShort(p.book) + range
    if (!(qstr in passageCache)) {
        const qs = new URLSearchParams({ qstr, version: 'unv', gb: '0', strong: '0' })
        const res = await fetch(`https://bible.fhl.net/json/qsb.php?${qs}`)
        if (!res.ok) throw new Error(`qsb ${qstr} ${res.status}`)
        const jo = await res.json()
        passageCache[qstr] = (jo?.record ?? [])
            .filter(a1 => a1.bible_text && a1.bible_text != 'a')
            .map(a1 => ({ chap: +a1.chap, sec: +a1.sec, text: String(a1.bible_text).trim() }))
    }
    const verses = passageCache[qstr]
    return verses.length ? { version: 'FHL和合本', label: `${BookRegistry.nameFull(p.book)} ${range}`, verses } : null
}

/** YAML front matter；值一律加雙引號 @param {Record<string, string|number|undefined>} o */
function frontMatter(o) {
    const lines = Object.entries(o).filter(([, v]) => v != null && v !== '')
        .map(([k, v]) => `${k}: ${typeof v == 'number' ? v : JSON.stringify(String(v))}`)
    return `---\n${lines.join('\n')}\n---\n\n`
}

const index = JSON.parse(fs.readFileSync(path.join(SRC, 'index.json'), 'utf8'))
const summaries = new Set(JSON.parse(fs.readFileSync(path.join(SRC, 'summaries.json'), 'utf8')))
// 依書卷、章、節排序
const keys = Object.keys(index).sort((a, b) => {
    const pa = passageOfKey(a), pb = passageOfKey(b)
    return (pa?.book ?? 0) - (pb?.book ?? 0) || (pa?.c1 ?? 0) - (pb?.c1 ?? 0) || (pa?.v1 ?? 0) - (pb?.v1 ?? 0) || a.localeCompare(b)
})

fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })

const rows = []
const allSummaries = []
for (const key of keys) {
    const vtt = parseVtt(fs.readFileSync(path.join(SRC, key + '.vtt'), 'utf8'))
    const m = vtt.meta
    const p = passageOfKey(key)
    const passage = await passageOf(key)
    const title = passage?.label ?? (p ? `${BookRegistry.nameFull(p.book)} ${passageRangeText(p)}` : key)
    const url = AUDIO_ROOT + key + '.mp3'
    const base = {
        speaker: m.speaker,
        book: p ? BookRegistry.nameFull(p.book) : m.book,
        passage: title,
        audio: url,
        duration: m.duration?.replace(/\.\d+$/, ''),
        source: '信望愛 講道 (bible.fhl.net)',
        key,
    }
    const dir = path.join(OUT, path.dirname(key))
    fs.mkdirSync(dir, { recursive: true })
    const name = path.basename(key)

    const tx = transcriptText(vtt, { speaker: m.speaker, title, url, passage })
    fs.writeFileSync(path.join(dir, name + '-transcript.md'),
        frontMatter({ type: '講道逐字稿', ...base, status: m.status == 'proofread' ? '經人工校對' : '未校對草稿', modified: m.modified })
        + tx) // transcriptText 第一行就是標題，不另加 # 標題

    let sumModified = ''
    if (summaries.has(key)) {
        const md = fs.readFileSync(path.join(SRC, key + '-summary.md'), 'utf8')
        sumModified = summaryModifiedOf(md)
        const body = md.replace(/^\s*<!--.*?-->\s*\n/, '').trim()
        const head = `# ${m.speaker}｜${title}｜講道摘要\n\n`
            + `> [mm:ss] 是錄音中的時間，可對照同名逐字稿 (${name}-transcript.md) 段首的 [分:秒]。\n\n`
        fs.writeFileSync(path.join(dir, name + '-summary.md'),
            frontMatter({ type: '講道摘要', ...base, modified: sumModified, transcript: `${name}-transcript.md` }) + head + body + '\n')
        allSummaries.push(`## ${m.speaker}｜${title}\n\n`
            + `- 錄音：${url}\n- 逐字稿：${key}-transcript.md\n- 摘要最後修改：${sumModified}\n\n`
            + body.replace(/^(#{1,5}) /gm, '#$1 ') + '\n') // 標題全部降一級，接在 ## 篇名之下
    }
    rows.push(`| ${title} | ${m.speaker} | ${base.duration ?? ''} | ${key}-transcript.md | ${summaries.has(key) ? key + '-summary.md' : '—'} | ${m.modified ?? ''} / ${sumModified || '—'} |`)
}

const today = new Date().toLocaleDateString('sv-SE')
fs.writeFileSync(path.join(OUT, '摘要合集.md'),
    frontMatter({ type: '講道摘要合集', source: '信望愛 講道 (bible.fhl.net)', generated: today, count: allSummaries.length })
    + `# 講道摘要合集\n\n每篇的 [mm:ss] 是該篇錄音中的時間；細節請看對應的逐字稿檔。\n\n`
    + allSummaries.join('\n---\n\n'))

fs.writeFileSync(path.join(OUT, 'README.md'), `# 信望愛講道：逐字稿與摘要 (給 AI 當上下文)

產生日期：${today}，共 ${keys.length} 篇錄音，其中 ${allSummaries.length} 篇有摘要。

## 建議用法

1. 先讀 \`摘要合集.md\` (或各篇 \`-summary.md\`)，判斷問題跟哪一篇、哪個時間點有關。
2. 再讀那一篇的 \`-transcript.md\`，找段首 [分:秒] 接近摘要時間的段落，引用原文。
3. 回答時附上出處：講員、經文、錄音時間 (例：康來昌，雅各書 1:12-13，約 7:20 處)，錄音網址在每份檔案開頭。

## 檔案格式

- 每份檔案開頭是 YAML front matter：speaker 講員、passage 經文、audio 錄音網址、duration 長度、modified 最後修改日期、key 錄音代號。
- 逐字稿：語音辨識後經人工校對的口語講道，不是書面文章。前面附該段經文 (FHL和合本)，正文每約 60 秒一段，段首 [分:秒] 是該段在錄音中開始的時間 (自動對齊，可能差幾秒)。「……」表示停頓或未完成句，不是刪節。
- 摘要：由逐字稿整理的重點，每點後面的 [mm:ss] 是錄音中的時間。
- 路徑 \`{講員代號}/{書卷號}/{錄音檔名}\`：錄音檔名 N59_1_12_1_13 = 第 59 卷 (雅各書) 1:12 到 1:13。

## 目錄

| 經文 | 講員 | 長度 | 逐字稿 | 摘要 | 最後修改 (逐字稿 / 摘要) |
|---|---|---|---|---|---|
${rows.join('\n')}
`)

fs.writeFileSync(PASSAGE_CACHE, JSON.stringify(passageCache))
fs.rmSync(ZIP, { force: true })
execFileSync('zip', ['-r', '-q', '-X', ZIP, '.'], { cwd: OUT })
console.log(`${keys.length} 篇，摘要 ${allSummaries.length} 篇 → ${path.relative(repo, ZIP)} (${(fs.statSync(ZIP).size / 1024).toFixed(1)} KB)`)
