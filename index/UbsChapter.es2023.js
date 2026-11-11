import { BibleConstant as B } from './BibleConstant.es2023.js'
import { isRDLocation } from './isRDLocation.es2023.js'
import { fetchJsonAsync } from './fetchAsync.es2023.js'
import { loadUbsVersesAsync } from './ubsVerses.es2023.js'

/**
 * UBS5 / UBS6 的「整章快取」 (docs/z261026a)：一章打一次後端 `qp-nui.php` (整章、`parsing=0` 只要每節的文字)，
 * 取代原本逐節打 `qp.php` (UBS5 / UBS6 的節要打兩次，第二次 `disubs5=1` 取 UBS4)。
 *
 * - 只有 `index/ubs_verses.json` 清單裡的章才會打後端；其餘章全是 UBS4，離線的新約原文 (韋式 + UBS4) 就是最新版
 * - 回傳的 Map 只放「不是 UBS4」的節 (sec → { ubs, word, ubs4Word })：沒有的節就是 UBS4，離線資料已經對
 *   - `word`：這一節最新版的原文 (含 `+ 韋 + 聯 +` 標記)，跟 `qp.php` 的 `record[0].word` 一樣
 *   - `ubs4Word`：同一節 UBS4 的原文，跟 `qp.php?…&disubs5=1` 的 `record[0].word` 一樣
 * - 同一章同時多處要，只打一次 (快取的是 Promise)
 * - 傳回 null = 這一章拿不到 (後端還沒有 qp-nui.php、網路失敗…)：呼叫端要退回逐節的 `qp.php`
 *   - 後端沒有 qp-nui.php (404，或回應沒有 `scope: "chapter"` = 舊後端把整章當成 sec=0)：這次網頁開著期間不再試
 *   - 其他失敗 (網路、逾時、503…)：`RETRY_MS` 之後才會再試，不是每點一節就重打整章
 */

/** @typedef {{ ubs: 'ubs5' | 'ubs6', word: string, ubs4Word?: string }} DUbsVerse */

const TIMEOUT_MS = 20000
const RETRY_MS = 30000

/** @type {Map<string, Promise<Map<number, DUbsVerse> | null>>} "book:chap" → 查詢中 / 已完成的結果 */
const chapters = new Map()
/** @type {Map<string, Map<number, DUbsVerse>>} "book:chap" → 已經拿到的結果 (給同步的地方用，ubsVerseIfLoaded) */
const loaded = new Map()
/** @type {Map<string, number>} "book:chap" → 失敗的時間 (之後 RETRY_MS 內不重試) */
const failedAt = new Map()
let backendHasChapterApi = true

/** 測試用：清掉所有快取與「後端不支援」的記憶 */
export function resetUbsChapterCache() {
    chapters.clear()
    loaded.clear()
    failedAt.clear()
    backendHasChapterApi = true
}

/**
 * 整章查詢的網址。開發時走本機 proxy (VirtualApi，同 rtAsync)，正式站同源
 * @param {number} book 40–66
 * @param {number} chap
 */
export function ubsChapterUrl(book, chap) {
    const engs = encodeURIComponent(B.ENGLISH_BOOK_ABBREVIATIONS[book - 1]) // '1 Cor' 有空白
    const domain = isRDLocation() ? 'http://127.0.0.1:15600' : ''
    return `${domain}/json/qp-nui.php?engs=${engs}&chap=${chap}&gb=0&parsing=0`
}

/**
 * 解析整章回應。不是 `scope: "chapter"` 的成功回應就丟 NoChapterApiError (舊後端)
 * @param {any} jo
 * @returns {Map<number, DUbsVerse>}
 */
export function parseUbsChapter(jo) {
    if (jo?.status !== 'success') throw new Error(`qp-nui 失敗 ${jo?.status}`)
    if (jo.scope !== 'chapter' || !Array.isArray(jo.verses)) throw new NoChapterApiError()
    /** @type {Map<number, DUbsVerse>} */
    const m = new Map()
    for (const v of jo.verses) {
        if (v?.ubs !== 'ubs5' && v?.ubs !== 'ubs6') continue // ubs4：離線資料已經對
        const word = v.record?.[0]?.word
        if (typeof word !== 'string') continue
        /** @type {DUbsVerse} */
        const o = { ubs: v.ubs, word }
        if (typeof v.ubs4Word === 'string') o.ubs4Word = v.ubs4Word
        m.set(Number(v.sec), o)
    }
    return m
}

class NoChapterApiError extends Error {
    constructor() { super('後端沒有整章查詢 (qp-nui.php)'); this.name = 'NoChapterApiError' }
}

/**
 * 這一章 UBS5 / UBS6 的節。清單裡沒有的章不打後端，直接回空的 Map (全是 UBS4)
 * @param {number} book 40–66 以外回空的 Map
 * @param {number} chap
 * @returns {Promise<Map<number, DUbsVerse> | null>} null = 拿不到，要退回逐節 qp.php
 */
export async function ubsChapterAsync(book, chap) {
    if (!(book >= 40 && book <= 66) || !(chap >= 1)) return new Map()
    const list = await loadUbsVersesAsync()
    if (!list.hasChap(book, chap)) return new Map()
    if (!backendHasChapterApi) return null

    const key = `${book}:${chap}`
    const t = failedAt.get(key)
    if (t != null) {
        if (Date.now() - t < RETRY_MS) return null
        failedAt.delete(key)
        chapters.delete(key)
        loaded.delete(key)
    }
    if (!chapters.has(key)) {
        chapters.set(key, fetchJsonAsync(ubsChapterUrl(book, chap), { timeout: TIMEOUT_MS }).then(parseUbsChapter).then(m => { loaded.set(key, m); return m }).catch(err => {
            if (err instanceof NoChapterApiError || /^404\b/.test(String(err?.message))) backendHasChapterApi = false
            else failedAt.set(key, Date.now())
            console.warn('取得整章 UBS 失敗，改逐節查詢：', err?.message ?? err)
            return null
        }))
    }
    return chapters.get(key)
}

/**
 * 某一節的 UBS4 原文 (取代逐節 `qp.php?…&disubs5=1`)。這節不是 UBS5 / UBS6、或整章拿不到都回 null
 * @param {number} book
 * @param {number} chap
 * @param {number} sec
 * @returns {Promise<string | null>}
 */
export async function ubs4WordAsync(book, chap, sec) {
    const m = await ubsChapterAsync(book, chap)
    return m?.get(sec)?.ubs4Word ?? null
}

/**
 * 同步取某一節的 UBS5 / UBS6 資料 (cvt_others 是同步的)：這一章整章快取已經拿到、而且這節是 UBS5 / UBS6 才有，否則 undefined
 * (沒抓過 / 抓不到 / 這節是 UBS4 都是 undefined：呼叫端用離線的 UBS4)。要先 await ubsChapterAsync(book, chap)
 * @param {number} book @param {number} chap @param {number} sec
 * @returns {DUbsVerse | undefined}
 */
export function ubsVerseIfLoaded(book, chap, sec) {
    return loaded.get(`${book}:${chap}`)?.get(sec)
}
