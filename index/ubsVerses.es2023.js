import { BibleConstant as B } from './BibleConstant.es2023.js'
import { fetchJsonAsync } from './fetchAsync.es2023.js'

/**
 * 後端 qp.php / qp-nui.php 用 UBS5 / UBS6 的節清單 (後端的 ubs5.csv / ubs6.csv)，見 docs/z261026a。
 * - 不在清單裡的節都是 UBS4：離線的新約原文 (韋式 + UBS4) 就是最新版，不必問後端
 * - 清單裡的章才需要打 qp-nui.php 取 UBS5 / UBS6 的字
 * 由 npm run gen:ubsverses (tools/gen_ubs_verses.mjs) 從 docs/ubs5.csv、docs/ubs6.csv 產生 index/ubs_verses.json
 *
 * @typedef {5|6} UbsEd 這一節用 UBS5 或 UBS6
 * @typedef {{ gen: string, src: string, rows: Array<[number, number, number, UbsEd]> }} DUbsVerses
 *   rows：[book, chap, sec, 5|6]，book 是 40–66，依書卷、章、節排序；同一節兩個 csv 都有時 UBS6 優先 (同後端)
 */

/** 新約英文書名 (qp.php 的 engs) → book 40–66 */
const NT_BOOK_OF = new Map(B.ENGLISH_BOOK_ABBREVIATIONS.slice(39).map((e, i) => [e, 40 + i]))

/**
 * 解析 csv：每行 `id|engs|chap|sec` (欄位前後有空白)。壞掉的行 (欄位不足、不認得的書、章節不是正整數) 略過。
 * @param {string} text
 * @returns {Array<[number, number, number]>} [book, chap, sec]
 */
export function parseUbsCsv(text) {
    const out = []
    for (const line of String(text ?? '').split(/\r?\n/)) {
        const d = line.split('|').map(s => s.trim())
        if (d.length < 4) continue
        const book = NT_BOOK_OF.get(d[1])
        const chap = Number(d[2]), sec = Number(d[3])
        if (!book || !Number.isInteger(chap) || !Number.isInteger(sec) || chap < 1 || sec < 1) continue
        out.push([book, chap, sec])
    }
    return out
}

/**
 * 合併兩個 csv：同一節兩邊都有時 UBS6 優先 (同 qp.php)
 * @param {string} csv5 ubs5.csv 的內容
 * @param {string} csv6 ubs6.csv 的內容
 * @returns {DUbsVerses['rows']}
 */
export function mergeUbsCsv(csv5, csv6) {
    /** @type {Map<string, [number, number, number, UbsEd]>} */
    const m = new Map()
    for (const [b, c, s] of parseUbsCsv(csv5)) m.set(`${b}:${c}:${s}`, [b, c, s, 5])
    for (const [b, c, s] of parseUbsCsv(csv6)) m.set(`${b}:${c}:${s}`, [b, c, s, 6])
    return [...m.values()].sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2])
}

/**
 * 清單的查詢表
 * @param {DUbsVerses | null | undefined} data
 */
export function ubsVerseIndex(data) {
    /** @type {Map<string, UbsEd>} */
    const verses = new Map()
    /** @type {Map<string, Array<[number, UbsEd]>>} "book:chap" → [[sec, ed]…] */
    const chaps = new Map()
    for (const [b, c, s, ed] of data?.rows ?? []) {
        verses.set(`${b}:${c}:${s}`, ed)
        const key = `${b}:${c}`
        if (!chaps.has(key)) chaps.set(key, [])
        chaps.get(key).push([s, ed])
    }
    return {
        /** 這一節是 UBS5 / UBS6，其餘 (UBS4) 回 4 */
        editionOf: (book, chap, sec) => verses.get(`${book}:${chap}:${sec}`) ?? 4,
        /** 這一章有沒有 UBS5 / UBS6 的節 (要不要打 qp-nui.php) */
        hasChap: (book, chap) => chaps.has(`${book}:${chap}`),
        /** 這一章 UBS5 / UBS6 的節 [[sec, 5|6]…] (沒有就空陣列) */
        versesOfChap: (book, chap) => chaps.get(`${book}:${chap}`) ?? [],
        /** 全部有 UBS5 / UBS6 節的章 [[book, chap]…] */
        chaps: () => [...chaps.keys()].map(k => k.split(':').map(Number)),
        size: verses.size,
    }
}

/** @type {Promise<ReturnType<typeof ubsVerseIndex>> | null} */
let loading = null

/**
 * 載入 index/ubs_verses.json (只載一次，失敗時下次再試)。路徑相對於頁面 (dist/ 也是)。
 * 載入失敗回空的查詢表：全當 UBS4，等於退回離線資料，不會讓閱讀壞掉。
 * @returns {Promise<ReturnType<typeof ubsVerseIndex>>}
 */
export function loadUbsVersesAsync() {
    loading ??= fetchJsonAsync('./index/ubs_verses.json')
        .then(ubsVerseIndex)
        .catch(err => {
            console.error('取得 ubs_verses.json 失敗', err)
            loading = null
            return ubsVerseIndex(null)
        })
    return loading
}
