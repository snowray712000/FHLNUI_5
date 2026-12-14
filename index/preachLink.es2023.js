/**
 * 講道分享連結：`#/bible/雅1:12?preach=10/59/N59_1_12_1_13&t=330` 打開就切到講道分頁、從第 330 秒播 (docs/z261212c)
 * - preach = 錄音的 key (錄音網址 cbolcom/ 之後、去掉 .mp3，同逐字稿的 key)；整個 mp3 網址也接受
 * - t = 從第幾秒開始：330、330s、5:30、1:02:03、5m30s、5分30秒 都可；沒寫 = 從頭
 * - 沒寫經文 (`#/?preach=…`)：經文位置由錄音檔名推 (N59_1_12_1_13 → 雅1:12)
 * - 跟 ver / search / sn 一樣只用一次：用完從網址列拿掉 (hashQuery ONE_SHOT_KEYS)
 *
 * 純函式 (好測試) + 一個「開頁時要播哪個」的暫存：hash_change_on_initial 設，講道分頁 (FhlInfoPreach) 載入卡片後取用
 */
import { PREACH_MEDIA_ROOT } from './PreachSermon.es2023.js'

/**
 * 網址參數 preach= 的值 → 錄音 key；不合格回傳 null
 * - `10/59/N59_1_12_1_13`、`10/59/N59_1_12_1_13.mp3`、`https://media.fhl.net/cbolcom/10/59/N59_1_12_1_13.mp3`
 * - 只收英數、底線、斜線 (錄音一律放在 PREACH_MEDIA_ROOT 下，不會被拿去組別的網址)
 * @param {string|null|undefined} v
 */
export function preachKeyOf(v) {
    let s = String(v ?? '').trim()
    const m = /\/cbolcom\/(.+)$/i.exec(s)
    if (m) s = m[1]
    s = s.replace(/\.mp3$/i, '').replace(/^\/+/, '')
    return /^\d+(?:\/[0-9A-Za-z_]+)+$/.test(s) ? s : null
}

/** 錄音 key → mp3 網址 @param {string} key */
export function preachUrlOfKey(key) {
    return `${PREACH_MEDIA_ROOT}${key}.mp3`
}

/**
 * t= → 秒 (整數)；不合格、負的 = 0 (從頭)
 * - `330`、`330.6`、`330s`；`5:30`、`1:02:03` (全形冒號也可)；`5m30s`、`1h2m3s`；`5分30秒`、`1小時2分`
 * @param {string|number|null|undefined} v
 */
export function parseStartSec(v) {
    const s = String(v ?? '').trim().toLowerCase().replace(/：/g, ':')
    if (s === '') return 0
    if (/^\d+(?:\.\d+)?s?$/.test(s)) return Math.floor(parseFloat(s))
    if (/^\d+(?::\d{1,2}){1,2}(?:\.\d+)?$/.test(s)) return Math.floor(s.split(':').reduce((a, x) => a * 60 + Number(x), 0))
    const m = /^(?:(\d+)(?:h|小時|時))?(?:(\d+)(?:m|分鐘|分))?(?:(\d+(?:\.\d+)?)(?:s|秒))?$/.exec(s)
    if (m) return Math.floor(Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0))
    return 0
}

/**
 * 秒 → 「5分30秒」「30秒」「5分」「1小時2分3秒」 (分享的 Markdown 標籤用)
 * @param {number} sec
 */
export function formatSecZh(sec) {
    const t = Math.max(0, Math.floor(sec || 0))
    const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60
    return `${h ? `${h}小時` : ''}${m ? `${m}分` : ''}${s || t == 0 ? `${s}秒` : ''}`
}

/**
 * 錄音 key → 開頁要停的經文位置 (網址沒寫經文時用)
 * - `10/59/N59_1_12_1_13` → 雅 1:12；`8/N01_001_001_001_001_t` (蔡茂堂，尾巴 _t / _m 是台語 / 華語) → 創 1:1
 * - 0 章 (書卷導論) → 1:1；不是 1–66 卷或格式不符回傳 null
 * @param {string} key
 * @returns {{book:number, chap:number, sec:number}|null}
 */
export function preachAddrOfKey(key) {
    const m = /(?:^|\/)[NO](\d+)_(\d+)_(\d+)_\d+_\d+(?:_[a-z]+)?$/i.exec(String(key ?? ''))
    if (m == null) return null
    const [book, chap, sec] = m.slice(1, 4).map(Number)
    if (!(book >= 1 && book <= 66)) return null
    return chap == 0 ? { book, chap: 1, sec: 1 } : { book, chap, sec: Math.max(1, sec) }
}

/**
 * @typedef {{key:string, t:number}} DPreachRequest 網址要播的講道：錄音 key、從第幾秒
 */

/**
 * 網址參數 → 要播的講道；沒有 preach= 或不合格回傳 null
 * @param {Record<string,string>} params splitHashQuery 的 params
 * @returns {DPreachRequest|null}
 */
export function preachRequestOf(params) {
    const key = preachKeyOf(params?.preach)
    return key == null ? null : { key, t: parseStartSec(params?.t) }
}

/**
 * 分享連結的網址參數 (給 shareLink.buildShareUrl)：t 是 0 就不寫
 * @param {string} key @param {number} t 秒
 * @returns {[string, string][]}
 */
export function preachShareParams(key, t) {
    const sec = Math.max(0, Math.floor(t || 0))
    return sec > 0 ? [['preach', key], ['t', String(sec)]] : [['preach', key]]
}

/**
 * 分享 Markdown 連結的文字：`康來昌_雅各書1:12-13_5分30秒`
 * - 講員名去掉「牧師」(sc.php 是「康來昌牧師講道」)；錄音有台語 / 華語時加在經文後；t 是 0 不寫時間
 * @param {{speaker?:string, title?:string, label?:string}} now
 * @param {number} t 秒
 */
export function preachShareLabel(now, t) {
    const title = `${now?.title ?? ''}${now?.label ? `（${now.label}）` : ''}`.replace(/\s+/g, '')
    const parts = [String(now?.speaker ?? '').trim().replace(/牧師$/, ''), title]
    if (Math.floor(t || 0) > 0) parts.push(formatSecZh(t))
    return parts.filter(a1 => a1 != '').join('_')
}

// ---- 開頁時要播的講道 (hash_change_on_initial 設，講道分頁卡片載入後取用) ----

/** 暫存多久沒被取用就作廢 (例如經文是使徒教父，講道分頁不會畫卡片)，免得之後切到講道分頁才突然播 */
export const PREACH_REQUEST_TTL_MS = 60000
/** @type {(DPreachRequest & {at:number})|null} */
let pending = null

/** @param {DPreachRequest|null} req @param {number} [now] */
export function setPreachRequest(req, now = Date.now()) {
    pending = req == null ? null : { ...req, at: now }
}
/** 目前要播的 (不取走；過期回傳 null) @param {number} [now] */
export function peekPreachRequest(now = Date.now()) {
    if (pending != null && now - pending.at > PREACH_REQUEST_TTL_MS) pending = null
    return pending
}
/** 取用了：還是同一個才清掉 (期間又來了新的就留著) @param {object|null} req */
export function clearPreachRequest(req) {
    if (pending === req) pending = null
}
