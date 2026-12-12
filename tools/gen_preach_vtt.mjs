// 講道逐字稿 (字幕) 收進專案：index/preach_vtt/{講員book}/{書卷號}/{mp3 檔名}.vtt + index.json
//
// 來源：語音辨識的輸出資料夾 (預設 ../語音辨識/信望愛/講道)，結構 {講員名}/{N59_雅各書}/*.vtt
//   - 只取 .vtt (校對後)，不取 .orig.vtt (草稿)
//   - 檔名可能帶 -ver1、-ver2；以 NOTE 裡的 `audio: N59_1_12_1_13.mp3` 對應錄音，同一個錄音取 ver 最大的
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

/** @type {Map<string, {file:string, ver:number, status:string}>} key = 10/59/N59_1_12_1_13 */
const picked = new Map()
/** @type {Map<string, string>} key → 摘要 md 檔 */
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
            // 摘要 N59_1_1_1_1-ver-summary.md：對應同名錄音，時間用 [mm:ss] 標記 (試作)
            const sm = f.match(/^(.+?)(?:-ver\d*)?-ver-summary\.md$/)
            if (sm != null) { summaries.set(`${bookid}/${+m[1]}/${sm[1]}`, path.join(abs, f)); continue }
            if (!f.endsWith('.vtt') || f.endsWith('.orig.vtt')) continue
            const file = path.join(abs, f)
            const text = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n')
            const note = noteOf(text)
            const audio = (note.audio ?? f.replace(/(-ver\d+)?\.vtt$/, '.mp3')).replace(/\.mp3$/, '')
            const ver = +(f.match(/-ver(\d+)\.vtt$/)?.[1] ?? 0)
            const key = `${bookid}/${+m[1]}/${audio}`
            const old = picked.get(key)
            if (old == null || ver > old.ver) picked.set(key, { file, ver, status: note.status ?? '' })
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
    fs.copyFileSync(file, to)
    index[key] = status
}
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index, null, 1) + '\n')
const sumKeys = [...summaries.keys()].filter(k => k in index).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
for (const k of sumKeys) fs.copyFileSync(summaries.get(k), path.join(out, k + '.summary.md'))
fs.writeFileSync(path.join(out, 'summaries.json'), JSON.stringify(sumKeys, null, 1) + '\n')
console.log(`${sumKeys.length} 篇摘要`)
console.log(`${Object.keys(index).length} 篇逐字稿 → ${path.relative(repo, out)}`)
