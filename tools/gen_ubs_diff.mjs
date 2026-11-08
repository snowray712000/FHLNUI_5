// 產生「UBS 版本差異」清單 (原文分頁「UBS 差異 ?」說明裡的「列出」對話框用，見 docs/z261026a)
// - index/ubs_diff.json.gz：{ ver, src, rows }，row = [book, chap, sec, kind, before, after, x, y]
//   - kind 'w'：韋式 (Westcott–Hort) 與聯式 (UBS4) 不同。x = 韋式的字、y = UBS4 (聯式) 的字
//   - kind '5'：UBS5 與 UBS4 不同 (天主教書信)。x = UBS4 的字、y = UBS5 的字 (UBS6 沒再改)
//   - kind '6'：UBS6 與 UBS4 不同 (可、徒、啟)。x = UBS4 的字、y = UBS6 的字 (UBS5 在這些節與 UBS4 相同)
//   - before / after：前後各一個沒變的字，x / y 是字陣列 (可以是空：新增 / 刪除)
// 執行：npm run gen:ubsdiff
// - 韋式：本機 tools/.cache/bible_parsing.db (npm run gen:orig 下載) 的 fhlwhparsing wid=0，`+ 韋 + 聯 +` 標記，離線、不用網路
// - UBS5 / UBS6：後端 qp.php 逐節比對 (沒有 UBS5 / UBS6 的離線資料)，只掃改過的書卷 (雅～猶、可、徒、啟，2520 節)，
//   回應的 `ubs` 不是 ubs4 的節，再用 `disubs5=1` 取 UBS4 (回的就是 UBS4)。掃描結果快取在 tools/.cache/ubs_scan.json，
//   後端資料更新後要重掃：npm run gen:ubsdiff -- --rescan；怕別的書卷也改了：--all (7957 節，很久)
import fs from 'node:fs'
import zlib from 'node:zlib'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { ubsTokens, diffTokens } from '../index/ubsDiff.es2023.js'
import { BibleConstant as B } from '../index/BibleConstant.es2023.js'

const DIR_CACHE = new URL('./.cache/', import.meta.url)
const PATH_DB = new URL('bible_parsing.db', DIR_CACHE)
const PATH_SCAN = new URL('ubs_scan.json', DIR_CACHE)
const PATH_OUT = new URL('../index/ubs_diff.json.gz', import.meta.url)
const NT_ENGS = ['Matt', 'Mark', 'Luke', 'John', 'Acts', 'Rom', '1 Cor', '2 Cor', 'Gal', 'Eph', 'Phil', 'Col',
    '1 Thess', '2 Thess', '1 Tim', '2 Tim', 'Titus', 'Philem', 'Heb', 'James', '1 Pet', '2 Pet', '1 John',
    '2 John', '3 John', 'Jude', 'Rev']
const bookOf = engs => NT_ENGS.indexOf(engs) + 40
const KIND_ORDER = { w: 0, 5: 1, 6: 2 }
const args = process.argv.slice(2)

if (!fs.existsSync(fileURLToPath(PATH_DB))) {
    console.error('找不到 tools/.cache/bible_parsing.db，請先 npm run gen:orig')
    process.exit(1)
}
const db = new DatabaseSync(fileURLToPath(PATH_DB), { readOnly: true })
const ver = db.prepare('SELECT dt FROM version').get()?.dt ?? ''

/** @type {any[][]} */
const rows = []
const push = (book, chap, sec, kind, hunks) => { for (const h of hunks) rows.push([book, chap, sec, kind, h.before, h.after, h.old, h.now]) }

// 1. 韋式 vs 聯式 (UBS4)：x (old) = 韋式、y (now) = 聯式
let nW = 0
for (const r of db.prepare("SELECT engs, chap, sec, uword FROM fhlwhparsing WHERE wid = 0").all()) {
    if (!r.uword.includes('+')) continue
    const h = diffTokens(ubsTokens(r.uword, 'u'), ubsTokens(r.uword, 'w'))
    if (h.length) { push(bookOf(r.engs), r.chap, r.sec, 'w', h); nW++ }
}
db.close()
console.log('韋式 / 聯式不同的節', nW)

// 2. UBS5 / UBS6 (後端)
const scan = await scanAsync()
let n5 = 0, n6 = 0
for (const [key, v] of Object.entries(scan)) {
    const [b, c, s] = key.split(':').map(Number)
    const kind = v.ubs == 'ubs5' ? '5' : '6'
    // diffTokens(新, 舊)：now = 新版、old = UBS4
    const h = diffTokens(ubsTokens(v.new), ubsTokens(v.old))
    if (h.length == 0) continue // 只差標點
    push(b, c, s, kind, h)
    kind == '5' ? n5++ : n6++
}
console.log('UBS5 改的節', n5, 'UBS6 改的節', n6)

rows.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || KIND_ORDER[a[3]] - KIND_ORDER[b[3]])
const out = { ver, gen: new Date().toISOString().slice(0, 10), rows }
fs.writeFileSync(PATH_OUT, zlib.gzipSync(JSON.stringify(out)))
console.log(`寫入 index/ubs_diff.json.gz：${rows.length} 筆 (${fs.statSync(PATH_OUT).size} bytes)`)

/** @returns {Promise<Record<string, {ubs: string, new: string, old: string}>>} */
async function scanAsync() {
    if (!args.includes('--rescan') && !args.includes('--all') && fs.existsSync(PATH_SCAN)) {
        console.log('用快取 tools/.cache/ubs_scan.json (要重掃加 --rescan)')
        return JSON.parse(fs.readFileSync(PATH_SCAN, 'utf8'))
    }
    const books = args.includes('--all') ? Array.from({ length: 27 }, (_, i) => i + 40) : [41, 44, 59, 60, 61, 62, 63, 64, 65, 66]
    const jobs = []
    for (const b of books) for (let c = 1; c <= B.COUNT_OF_CHAP[b - 1]; c++) for (let s = 1; s <= B.COUNT_OF_VERSE[b - 1][c - 1]; s++) jobs.push([b, c, s])
    console.log('掃描', jobs.length, '節 (qp.php)…')
    const get = async (e, c, s, ubs4) => {
        const u = `https://bible.fhl.net/json/qp.php?engs=${encodeURIComponent(e)}&chap=${c}&sec=${s}&gb=0${ubs4 ? '&disubs5=1' : ''}`
        for (let t = 0; t < 5; t++) {
            try {
                // 後端 bug：徒 7:7 有 `"wform":,` (空值沒加引號)，不是合法 JSON；補成空字串 (要回報後端，見 docs/z261026a)
                const text = (await (await fetch(u)).text()).replace(/("\w+"):\s*,/g, '$1:"",')
                const d = JSON.parse(text)
                if (d?.record?.[0]) return d
            } catch { /* 重試 */ }
            await new Promise(r => setTimeout(r, 500 * (t + 1)))
        }
        throw new Error(`qp.php 失敗：${e} ${c}:${s}`)
    }
    const out = {}
    let i = 0, done = 0
    await Promise.all(Array.from({ length: 4 }, async () => {
        while (i < jobs.length) {
            const [b, c, s] = jobs[i++]
            const e = B.ENGLISH_BOOK_ABBREVIATIONS[b - 1]
            const d = await get(e, c, s, false)
            if (d.ubs !== 'ubs4') out[`${b}:${c}:${s}`] = { ubs: d.ubs, new: d.record[0].word, old: (await get(e, c, s, true)).record[0].word }
            if (++done % 500 == 0) console.log(done)
        }
    }))
    fs.mkdirSync(DIR_CACHE, { recursive: true })
    fs.writeFileSync(PATH_SCAN, JSON.stringify(out))
    return out
}
