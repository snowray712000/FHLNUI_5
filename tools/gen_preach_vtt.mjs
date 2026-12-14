// 講道逐字稿 (字幕) 與摘要收進專案：index/preach_vtt/{講員book}/{書卷號}/{mp3 檔名}.vtt、{mp3 檔名}-summary.md
//   + index.json (key → status) + summaries.json (有摘要的 key)
//
// 來源：語音辨識的輸出資料夾 (預設 ../語音辨識/信望愛/講道)，結構 {講員名}/{N59_雅各書}/
//   - 逐字稿 N59_1_12_1_13.vtt (舊名 N59_1_12_1_13-ver1.vtt 也認)；不取 .orig.vtt (草稿)
//     以 NOTE 裡的 `audio: N59_1_12_1_13.mp3` 對應錄音，同一個錄音有幾個檔時取最後修改的
//   - 摘要 N59_1_12_1_13-summary.md (舊名 -ver-summary.md、-ver1-summary.md 也認)
//   - 輸出時寫入最後修改日期 (來源檔的修改時間，本機日期 YYYY-MM-DD)：
//     .vtt 在 NOTE 加 `modified: 2026-11-02`，-summary.md 第一行加 `<!-- modified: 2026-12-12 -->`
//   - 錄音網址 https://media.fhl.net/cbolcom/{講員book}/{書卷號}/{mp3}，與 sc.php com_text 的 [media$59/N59_1_12_1_13.m3u] 對應
//
// 用法：npm run gen:preachvtt [-- 來源資料夾]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** sc.php 的講道 book 編號 (index/PreachSermon.es2023.js PREACH_BOOKS) */
const SPEAKERS = { 蔡茂堂: 8, 盧俊義: 9, 康來昌: 10 }

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.resolve(process.argv[2] ?? path.join(repo, '..', '語音辨識', '信望愛', '講道'))
const out = path.join(repo, 'index', 'preach_vtt')

if (!fs.existsSync(src)) {
    console.error(`找不到來源資料夾：${src}`)
    process.exit(1)
}

/** @param {string} text */
function noteOf(text) {
    const m = text.match(/^NOTE\n([\s\S]*?)\n\n/m)
    const re = {}
    for (const line of (m?.[1] ?? '').split('\n')) {
        const i = line.indexOf(':')
        if (i > 0) re[line.slice(0, i).trim()] = line.slice(i + 1).trim()
    }
    return re
}

/** 檔案最後修改日期 (本機時區) @param {string} file */
function modifiedOf(file) {
    const d = fs.statSync(file).mtime
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 在第一個 NOTE 區塊寫入 (或改掉) modified: 日期 @param {string} text 已轉成 \n */
function withVttModified(text, date) {
    const m = text.match(/^NOTE\n[\s\S]*?(?=\n\n|(?![\s\S]))/m)
    if (m == null) return text.replace(/^WEBVTT[^\n]*\n/, h => `${h}\nNOTE\nmodified: ${date}\n`)
    const block = /^modified:.*$/m.test(m[0]) ? m[0].replace(/^modified:.*$/m, `modified: ${date}`) : `${m[0]}\nmodified: ${date}`
    return text.slice(0, m.index) + block + text.slice(m.index + m[0].length)
}

/** 摘要第一行寫入 (或改掉) <!-- modified: 日期 --> @param {string} md 已轉成 \n */
function withMdModified(md, date) {
    return `<!-- modified: ${date} -->\n` + md.replace(/^<!--\s*modified:.*?-->\n?/, '')
}

/** 同一個錄音有幾個檔時取最後修改的 @template {{mtime:number}} T @param {Map<string, T>} map @param {T} v */
function keepNewest(map, key, v) {
    const old = map.get(key)
    if (old == null || v.mtime > old.mtime) map.set(key, v)
}

/** @type {Map<string, {file:string, mtime:number, status:string}>} key = 10/59/N59_1_12_1_13 */
const picked = new Map()
/** @type {Map<string, {file:string, mtime:number}>} key → 摘要 md 檔 */
const summaries = new Map()
for (const speaker of fs.readdirSync(src)) {
    const bookid = SPEAKERS[speaker]
    if (bookid == null) continue
    for (const dir of fs.readdirSync(path.join(src, speaker))) {
        const m = dir.match(/^[NO]?(\d+)_/)
        if (m == null) continue
        const abs = path.join(src, speaker, dir)
        if (!fs.statSync(abs).isDirectory()) continue
        for (const f of fs.readdirSync(abs)) {
            const file = path.join(abs, f)
            const mtime = fs.statSync(file).mtimeMs
            // 摘要 N59_1_1_1_1-summary.md：對應同名錄音，時間用 [mm:ss] 標記
            const sm = f.match(/^(.+?)(?:-ver\d*)?-summary\.md$/)
            if (sm != null) { keepNewest(summaries, `${bookid}/${+m[1]}/${sm[1]}`, { file, mtime }); continue }
            if (!f.endsWith('.vtt') || f.endsWith('.orig.vtt')) continue
            const text = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n')
            const note = noteOf(text)
            const audio = (note.audio ?? f.replace(/(-ver\d+)?\.vtt$/, '.mp3')).replace(/\.mp3$/, '')
            keepNewest(picked, `${bookid}/${+m[1]}/${audio}`, { file, mtime, status: note.status ?? '' })
        }
    }
}

// 不用 fs.rmSync：Node 24 在 Windows 含中文的路徑會原生崩潰 (見 CLAUDE.md Build constraints)
await fs.promises.rm(out, { recursive: true, force: true })
const index = {}
for (const key of [...picked.keys()].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
    const { file, status } = picked.get(key)
    const to = path.join(out, key + '.vtt')
    fs.mkdirSync(path.dirname(to), { recursive: true })
    const text = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n')
    fs.writeFileSync(to, withVttModified(text, modifiedOf(file)))
    index[key] = status
}
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index, null, 1) + '\n')
const sumKeys = [...summaries.keys()].filter(k => k in index).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
for (const k of sumKeys) {
    const { file } = summaries.get(k)
    const md = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n')
    fs.writeFileSync(path.join(out, k + '-summary.md'), withMdModified(md, modifiedOf(file)))
}
fs.writeFileSync(path.join(out, 'summaries.json'), JSON.stringify(sumKeys, null, 1) + '\n')
console.log(`${sumKeys.length} 篇摘要`)
console.log(`${Object.keys(index).length} 篇逐字稿 → ${path.relative(repo, out)}`)
