// 產生 UBS6 (qsb.php gnt6) 每個字的 SN：index/gnt6_sn.json.gz (只存 SN，不存經文；docs/z261111a)
// 執行：npm run gen:gnt6sn (需要網路；下載的資料快取在 tools/.cache/，要重抓就刪 gnt6_qsb.json / gnt6_qpnui.json，或加 -- --refetch)
//
// - gnt6 經文：qsb.php version=gnt6 逐章取 (260 章)，用 index/gnt6Sn.es2023.js 的 gnt6Words 切字 (執行時同一個函式)
// - 有 SN 的字 (參考)：
//   - 一般的節 (UBS4 = UBS5 = UBS6)：離線新約原文 index/bible_fhlwh.json.gz 的 UBS4 那一條 (`+ 韋 + 聯 +` 的韋式拿掉)
//   - UBS5 / UBS6 改過的 180 節 (index/ubs_verses.json)：qp-nui.php?parsing=1 的逐字分析 (後端 fhlwhparsing_gnt6 / _ubs5 表) 優先，
//     其次同一節的 UBS4。後端表有些節的 SN 整串錯位 (可 1:2 ἀποστέλλω:3588 τὸν:32…，2026-11 約 30 節)：
//     同一個字跟 UBS4 的 SN 不一樣超過 1 個的節不信後端，只用 UBS4 + 字形表 (報告列出這些節)
// - 對齊：以字為單位的最長共同子序列，字一樣 (去重音氣號) 優先，其次拼法接近 (αλλ’ / ἀλλά、πᾶσι / πᾶσιν、資料錯字)
// - 對不上的字 (UBS4 解析沒收的 ⟦ ⟧ 段落：可 16:8 短結尾、太 17:21…；後端 UBS6 表較舊的地方) 用「字形 → SN」表補：
//   整本離線新約原文同字形 (先比保留重音的，再比去重音的) 只有一個 SN，或最多的佔 90% 以上
// - UBS5 / UBS6 的節另外存「qp-nui 最新版 word 切出的字」(ubsTokenInfos(word, 'u', true)) 的 SN，給左欄新約原文最新版的字用
// - 統計與對不上的字：tools/.cache/gen_gnt6_sn_report.txt
import fs from 'node:fs'
import zlib from 'node:zlib'
import { BibleConstant as B } from '../index/BibleConstant.es2023.js'
import { cleanUbs6Html } from '../index/ubs6Text.es2023.js'
import { gnt6Words, normWord, wordsKey } from '../index/gnt6Sn.es2023.js'
import { ubsTokenInfos } from '../index/ubsDiff.es2023.js'

const DIR_CACHE = new URL('./.cache/', import.meta.url)
const PATH_QSB = new URL('gnt6_qsb.json', DIR_CACHE)
const PATH_QP = new URL('gnt6_qpnui.json', DIR_CACHE)
const PATH_REPORT = new URL('gen_gnt6_sn_report.txt', DIR_CACHE)
const PATH_FHLWH = new URL('../index/bible_fhlwh.json.gz', import.meta.url)
const PATH_UBS_VERSES = new URL('../index/ubs_verses.json', import.meta.url)
const PATH_OUT = new URL('../index/gnt6_sn.json.gz', import.meta.url)
const URL_QSB = 'https://bible.fhl.net/json/qsb.php'
const URL_QP = 'https://bible.fhl.net/json/qp-nui.php'
const RATIO_MAJOR = 0.9
const refetch = process.argv.includes('--refetch')

fs.mkdirSync(DIR_CACHE, { recursive: true })
const fhlwh = JSON.parse(zlib.gunzipSync(fs.readFileSync(PATH_FHLWH)).toString('utf8'))
const ubsList = JSON.parse(fs.readFileSync(PATH_UBS_VERSES, 'utf8')).rows
const gnt6 = await ensureQsbAsync()
const qp = await ensureQpAsync()

/** @typedef {{ w: string, sn: string | null }} RefWord */

/** 離線新約原文一節 → UBS4 那一條的字 (帶 SN) */
const whOf = new Map(fhlwh.data.map(r => [`${r[0]}:${r[1]}:${r[2]}`, refWordsOfText(r[3])]))
const formTable = buildFormTable()

const cnt = { verse: 0, word: 0, exact: 0, near: 0, form: 0, none: 0, versesFull: 0, u6Verse: 0, u6Word: 0, u6None: 0, qpDistrust: 0 }
/** @type {string[]} 後端 SN 跟 UBS4 對不上、不採用的節 */
const distrusted = []
/** @type {Map<string, number>} 沒有 SN 的字 → 次數 */
const missing = new Map()
/** @type {string[]} */
const missingAt = []
const data = []
for (const [book, chap, sec, raw] of gnt6.data) {
    const key = `${book}:${chap}:${sec}`
    const words = gnt6Words(cleanUbs6Html(raw)).map(a => a.w)
    if (words.length == 0) continue
    cnt.verse++
    const q = qp.verses[key]
    const ub4 = whOf.get(key) ?? []
    /** @type {RefWord[][]} 依優先順序 */
    const refs = [ub4]
    if (q) {
        const qr = refWordsOfRows(q.rows)
        const bad = disagreements(qr, ub4)
        if (bad.length <= 1) refs.unshift(qr)
        else { cnt.qpDistrust++; distrusted.push(`${key}\t${bad.length}\t${bad.slice(0, 6).join(' ')}`) }
    }
    const sns = assignSns(words, refs, key)
    if (sns.every(a => a != null)) cnt.versesFull++
    const row = [book, chap, sec, wordsKey(words), sns.map(a => a ?? '-').join(' ')]
    if (q) {
        // 左欄新約原文最新版的字：切法同 composeUbsDTexts
        const u6 = ubsTokenInfos(q.word, 'u', true).map(a => a.t)
        const u6Sns = assignSns(u6, refs, null)
        cnt.u6Verse++
        cnt.u6Word += u6.length
        cnt.u6None += u6Sns.filter(a => a == null).length
        row.push(wordsKey(u6), u6Sns.map(a => a ?? '-').join(' '))
    }
    data.push(row)
}

const src = {
    text: { url: `${URL_QSB}?version=gnt6`, fetched: gnt6.fetched },
    ubs: { url: `${URL_QP}?parsing=1`, fetched: qp.fetched },
    fhlwh: fhlwh.src,
}
const out = { col: ['book', 'chap', 'sec', 'key', 'sns', 'u6key', 'u6sns'], gen: new Date().toISOString().slice(0, 10), src, data }
fs.writeFileSync(PATH_OUT, zlib.gzipSync(JSON.stringify(out), { level: 9 }))

const pct = n => `${(n / cnt.word * 100).toFixed(2)}%`
const report = [
    `gnt6 取得於 ${gnt6.fetched}，qp-nui 取得於 ${qp.fetched}，離線新約原文 ${fhlwh.ver}`,
    JSON.stringify(cnt),
    `字 ${cnt.word}：對齊同字 ${pct(cnt.exact)}、對齊拼法接近 ${pct(cnt.near)}、字形表 ${pct(cnt.form)}、沒有 SN ${pct(cnt.none)}`,
    `每個字都有 SN 的節 ${cnt.versesFull} / ${cnt.verse}`,
    `UBS5 / UBS6 的節 ${cnt.u6Verse}，最新版的字 ${cnt.u6Word}，沒有 SN ${cnt.u6None}；後端 SN 跟 UBS4 對不上不採用的節 ${cnt.qpDistrust}`,
    '', '## 後端 (qp-nui parsing) SN 跟 UBS4 對不上、不採用的節 (節 不一樣的字數 字:後端≠UBS4)',
    ...distrusted,
    '', '## 沒有 SN 的字 (字 次數)',
    ...[...missing].sort((a, b) => b[1] - a[1]).map(([w, n]) => `${w}\t${n}`),
    '', '## 沒有 SN 的位置',
    ...missingAt,
]
fs.writeFileSync(PATH_REPORT, report.join('\n'))
console.log(report.slice(0, 5).join('\n'))
console.log(`→ ${PATH_OUT.pathname} (${fs.statSync(PATH_OUT).size} bytes)，報告 ${PATH_REPORT.pathname}`)

/**
 * 後端的字與 UBS4 的字對齊後，同一個字 SN 不一樣的 (後端表整串錯位時會很多)
 * @param {RefWord[]} qr @param {RefWord[]} ub4 @returns {string[]}
 */
function disagreements(qr, ub4) {
    const a = qr.map(r => normWord(r.w)), b = ub4.map(r => normWord(r.w))
    const out = []
    for (const [i, j] of align(a, b)) if (a[i] === b[j] && qr[i].sn != null && ub4[j].sn != null && qr[i].sn !== ub4[j].sn) out.push(`${qr[i].w}:${qr[i].sn}≠${ub4[j].sn}`)
    return out
}

/**
 * 每個字的 SN：依序對齊各個參考 (前面的優先)，都對不上的查字形表
 * @param {string[]} words @param {RefWord[][]} refs @param {string | null} key 統計用 (null = 不計入字數統計)
 * @returns {(string | null)[]}
 */
function assignSns(words, refs, key) {
    const a = words.map(normWord)
    // `κρ[αυγ]άζοντα`：UBS4 可能是不含括號那幾個字母的拼法 (κράζοντα)，兩種都比
    const alt = words.map(w => /\[/.test(w) ? normWord(w.replace(/\[[^\]]*\]/g, '')) : null)
    const found = refs.map(ref => ({ ref, pairs: align(a, ref.map(r => normWord(r.w)), alt) }))
    return a.map((w, i) => {
        let sn = null, how = ''
        // 先找同字的，再找拼法接近的
        for (const pass of ['exact', 'near']) {
            for (const { ref, pairs } of found) {
                const j = pairs.get(i)
                if (j == null || ref[j].sn == null) continue
                const same = a[i] === normWord(ref[j].w) || alt[i] === normWord(ref[j].w)
                if ((pass == 'exact') != same) continue
                sn = ref[j].sn; how = pass
                break
            }
            if (sn != null) break
        }
        if (sn == null) {
            sn = formTable.get(formKey(words[i])) ?? formTable.get(w) ?? null
            if (sn != null) how = 'form'
        }
        if (key != null) {
            cnt.word++
            if (sn == null) {
                cnt.none++
                missing.set(words[i], (missing.get(words[i]) ?? 0) + 1)
                missingAt.push(`${key}\t${words[i]}`)
            } else cnt[how]++
        }
        return sn
    })
}

/** 拼法接近：長度夠的字差 1–2 個字母 (αλλ / αλλα、πασι / πασιν、資料錯字 υυμεισ) */
function isNear(x, y) {
    const n = Math.min(x.length, y.length)
    if (n < 3) return false
    const d = lev(x, y, 2)
    return d <= 1 || (d <= 2 && n >= 5)
}
function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1
    let p = Array.from({ length: b.length + 1 }, (_, i) => i)
    for (let i = 1; i <= a.length; i++) {
        const q = [i]
        for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
        p = q
    }
    return p[b.length]
}

/**
 * 最長共同子序列 (同字 3 分、拼法接近 2 分，取總分最高)
 * @param {string[]} a @param {string[]} b @param {(string | null)[]} [alt] a 的另一種拼法
 * @returns {Map<number, number>} a 的索引 → b 的索引
 */
function align(a, b, alt = []) {
    const m = a.length, n = b.length
    const D = Array.from({ length: m + 1 }, () => new Int32Array(n + 1))
    const score1 = (x, y) => x === y ? 3 : isNear(x, y) ? 2 : 0
    const score = (i, j) => Math.max(score1(a[i], b[j]), alt[i] ? score1(alt[i], b[j]) : 0)
    for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) {
        const s = score(i, j)
        D[i][j] = Math.max(D[i + 1][j], D[i][j + 1], s > 0 ? D[i + 1][j + 1] + s : 0)
    }
    const pairs = new Map()
    let i = 0, j = 0
    while (i < m && j < n) {
        const s = score(i, j)
        if (s > 0 && D[i][j] === D[i + 1][j + 1] + s) { pairs.set(i, j); i++; j++ }
        else if (D[i][j] === D[i + 1][j]) i++
        else j++
    }
    return pairs
}

/**
 * 離線新約原文的一節 (`Ἀρχὴ<WG746> … + + (υἱοῦ<WG5207> θεοῦ<WG2316>) +.`) → UBS4 那一條的字
 * @param {string} text @returns {RefWord[]}
 */
function refWordsOfText(text) {
    /** @type {RefWord[]} */
    const out = []
    let state = 0 // `+` 的次數 mod 3：1 = 韋式那一段 (不要)，2 = 聯式那一段
    /** @type {RefWord | null} */
    let last = null
    for (const m of text.matchAll(/<WG(\d+[a-z]?)>|\+|[\p{L}\p{M}]+[’᾽ʼ']?/gu)) {
        if (m[1] != null) { if (last && last.sn == null) last.sn = normSn(m[1]); continue }
        if (m[0] === '+') { state = (state + 1) % 3; last = null; continue }
        last = { w: m[0], sn: null }
        if (state !== 1) out.push(last)
    }
    return out
}

/** qp-nui 的逐字分析 [[word, sn], …] (含 `+` 那幾列) → 聯式那一條的字 @returns {RefWord[]} */
function refWordsOfRows(rows) {
    /** @type {RefWord[]} */
    const out = []
    let state = 0
    for (const [w, sn] of rows) {
        if (w.trim() === '+') { state = (state + 1) % 3; continue }
        if (state === 1 || !/\p{L}/u.test(w)) continue
        out.push({ w, sn: normSn(sn) })
    }
    return out
}

/** 保留重音氣號的字形 (小寫、grave 當 acute、ς → σ、只留字母與符號)：εἰ / εἶ 分得開。前面加 `=` 跟去重音的鍵分開 @param {string} w */
function formKey(w) {
    return '=' + w.normalize('NFD').toLowerCase().replace(/\u0300/g, '\u0301').replace(/ς/g, 'σ').replace(/[^\p{L}\p{M}]/gu, '').normalize('NFC')
}

/** SN 去掉前面的 0，保留字尾字母 (3608a、5067b，同離線新約原文)；0 / 空的是 null @param {string} sn */
function normSn(sn) {
    const m = /^0*(\d+)([a-z]?)$/i.exec(String(sn ?? '').trim())
    return m && Number(m[1]) > 0 ? `${Number(m[1])}${m[2].toLowerCase()}` : null
}

/** 整本離線新約原文：字形 (先比保留重音的，再比去重音的) → SN (唯一，或最多的佔 90% 以上) */
function buildFormTable() {
    /** @type {Map<string, Map<string, number>>} */
    const m = new Map()
    for (const ws of whOf.values()) for (const r of ws) {
        if (r.sn == null) continue
        for (const k of [formKey(r.w), normWord(r.w)]) {
            if (!m.has(k)) m.set(k, new Map())
            const c = m.get(k)
            c.set(r.sn, (c.get(r.sn) ?? 0) + 1)
        }
    }
    /** @type {Map<string, string>} */
    const re = new Map()
    for (const [k, c] of m) {
        const total = [...c.values()].reduce((a, b) => a + b, 0)
        const [sn, n] = [...c].sort((a, b) => b[1] - a[1])[0]
        if (n / total >= RATIO_MAJOR) re.set(k, sn)
    }
    return re
}

/** 逐章打 qsb.php 取 gnt6 (有快取就用快取) */
async function ensureQsbAsync() {
    if (!refetch && fs.existsSync(PATH_QSB)) return JSON.parse(fs.readFileSync(PATH_QSB, 'utf8'))
    const jobs = []
    for (let b = 40; b <= 66; b++) for (let c = 1; c <= B.COUNT_OF_CHAP[b - 1]; c++) jobs.push([b, c])
    const rows = []
    const worker = async () => {
        while (jobs.length) {
            const [b, c] = jobs.shift()
            const jo = await fetchJsonRetryAsync(`${URL_QSB}?gb=0&version=gnt6&qstr=${encodeURIComponent(B.CHINESE_BOOK_ABBREVIATIONS[b - 1] + c)}`)
            for (const r of jo.record ?? []) rows.push([b, +r.chap, +r.sec, r.bible_text ?? ''])
        }
    }
    console.log(`下載 gnt6 ${jobs.length} 章`)
    await Promise.all(Array.from({ length: 4 }, worker))
    rows.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
    const re = { fetched: new Date().toISOString().slice(0, 10), data: rows }
    fs.writeFileSync(PATH_QSB, JSON.stringify(re))
    return re
}

/** ubs_verses.json 的 71 章打 qp-nui.php?parsing=1，留 UBS5 / UBS6 的節 */
async function ensureQpAsync() {
    if (!refetch && fs.existsSync(PATH_QP)) return JSON.parse(fs.readFileSync(PATH_QP, 'utf8'))
    const chaps = [...new Set(ubsList.map(a => `${a[0]}:${a[1]}`))].map(s => s.split(':').map(Number))
    const verses = {}
    console.log(`下載 qp-nui ${chaps.length} 章`)
    for (const [b, c] of chaps) {
        const jo = await fetchJsonRetryAsync(`${URL_QP}?engs=${encodeURIComponent(B.ENGLISH_BOOK_ABBREVIATIONS[b - 1])}&chap=${c}&gb=0&parsing=1`)
        if (jo.scope !== 'chapter') throw new Error(`qp-nui.php 不是整章回應 ${b}:${c}`)
        for (const v of jo.verses) {
            if (v.ubs !== 'ubs5' && v.ubs !== 'ubs6') continue
            const rec = v.record ?? []
            verses[`${b}:${c}:${v.sec}`] = { ubs: v.ubs, word: rec.find(r => r.wid == 0)?.word ?? '', rows: rec.filter(r => r.wid > 0).map(r => [r.word, r.sn]) }
        }
    }
    const re = { fetched: new Date().toISOString().slice(0, 10), verses }
    fs.writeFileSync(PATH_QP, JSON.stringify(re))
    return re
}

async function fetchJsonRetryAsync(url) {
    for (let i = 0; ; i++) {
        try {
            const res = await fetch(url, { signal: AbortSignal.timeout(30000) })
            if (!res.ok) throw new Error(`${res.status}`)
            return await res.json()
        } catch (e) {
            if (i >= 3) throw new Error(`GET ${url} ${e.message}`)
            await new Promise(r => setTimeout(r, 2000 * (i + 1)))
        }
    }
}
