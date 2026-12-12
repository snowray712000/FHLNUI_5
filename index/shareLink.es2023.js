/**
 * 分享連結 (docs/z261212c)：把「現在看的」寫成網址，貼給別人打開就看到一樣的
 * - 網址前段沿用現在這頁 (origin + pathname)：bible.fhl.net/NUI/、bkbible.fhl.net/NUI/、…/NUI/_dist/ 各自產生自己的
 * - `#/bible/<經文>?k=v&…`：搜尋 `q=`、搜尋的分類 `in=`、字典 `sn=`、譯本 `ver=` (都是 hash_change_on_initial 認得的，只用一次)
 * - 兩種格式：純文字網址、Markdown 連結 `[標籤](網址)`
 * - 中文不編碼 (好讀)；ASCII 只留網址裡安全的字，空白寫成 `+` (hashQuery 把值裡的 + 當空白)，其它 (& # % + ? = | ( ) …) 都編碼
 *   所以 Markdown 的網址裡沒有空白、括號，貼到 .md 不會斷
 *
 * 純函式，不碰 DOM / ps；呼叫端給 location、經文位置、參數
 */

/** 不必編碼的 ASCII (其它 ASCII 一律 %XX；非 ASCII 原樣) */
const SAFE_ASCII = /[A-Za-z0-9\-._~:,;@!*'/]/
/** 非 ASCII 但 hashQuery 會拿來切的全形符號，要編碼 */
const SPLIT_FULLWIDTH = /[？＆＝＿]/

/**
 * 網址裡的一段 (經文或參數值)：好讀為主，只編碼必要的
 * @param {string} s
 * @param {{ space?: string }} [opt] 空白寫成什麼 (參數值 `+`，預設)
 */
export function encodeShareValue(s, { space = '+' } = {}) {
    let r = ''
    for (const ch of String(s ?? '')) {
        if (ch == ' ') r += space
        else if (ch.codePointAt(0) > 0x7f && !SPLIT_FULLWIDTH.test(ch) && !/\s/.test(ch)) r += ch
        else if (SAFE_ASCII.test(ch)) r += ch
        else r += ch.length == 1 && ch < '\x80' ? '%' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0') : encodeURIComponent(ch)
    }
    return r
}

/**
 * 現在這頁的網址前段 (不含 hash、query)：`https://bible.fhl.net/NUI/`、`…/NUI/_dist/index.html`
 * @param {{ origin: string; pathname: string }} loc
 */
export function shareBaseOf(loc) {
    return `${loc.origin}${loc.pathname}`
}

/**
 * @param {string} base shareBaseOf(location)
 * @param {string} ref 經文位置 (`約3:16`、`可1:1-2`、`可1:3-5;太2:5-7@太2:6`)；空字串 = 不指定 (`#/?…`)
 * @param {[string, string | null | undefined][]} params 依序；值是空的略過
 */
export function buildShareUrl(base, ref, params = []) {
    const q = params.filter(([, v]) => v != null && String(v).trim() != '')
        .map(([k, v]) => `${k}=${encodeShareValue(String(v).trim())}`).join('&')
    const path = ref ? `#/bible/${encodeShareValue(ref, { space: '' })}` : '#/'
    return `${base}${path}${q ? '?' + q : ''}`
}

/**
 * Markdown 連結 `[標籤](網址)`：標籤裡的 \ [ ] 跳脫；網址本來就沒有空白、括號 (encodeShareValue)
 * @param {string} label @param {string} url
 */
export function toMarkdownLink(label, url) {
    const l = String(label ?? '').replace(/[\\[\]]/g, m => '\\' + m).replace(/\s*\n\s*/g, ' ').trim()
    const u = String(url).replace(/[ ()<>]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'))
    return `[${l || u}](${u})`
}

/**
 * 譯本代碼 → 網址上的寫法：名稱 (好讀) 能唯一對回這個代碼就用名稱，否則用代碼
 * @param {string[]} codes
 * @param {(code: string) => string} nameOf 代碼 → 名稱 (和合本 unv → 「和合本」)
 * @param {(name: string) => string | undefined} codeOf 名稱 → 代碼 (hashQuery.resolveVersions 的單一版)
 */
export function versionsForUrl(codes, nameOf, codeOf) {
    return codes.map(c => {
        const n = nameOf(c)?.trim()
        return n && !/[,，、_＿&?#=+\s]/.test(n) && codeOf(n) === c ? n : c
    }).join(',')
}
