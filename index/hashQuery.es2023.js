/**
 * `#/bible/` 後面附帶的參數 (docs/z261212c)：純函式，不碰 DOM / abvphp，好測試
 *
 * 格式：`<經文>[_譯本[_譯本…]][?key=value&key=value…]`
 * - `可15:2_和合本2010`：`_` 後面是譯本，跟「含出處」複製出來的 `(可15:2_和合本2010)` 一樣，可整段貼上 (括號也接受)
 * - `可15:2_和合本_ESV`：多個譯本
 * - `可15:2?ver=和合本,ESV`：通用寫法，`?` 之後像 http GET 的查詢字串，search 等功能也放這裡
 * - 兩種寫法的譯本會合併 (`_` 的在前)
 *
 * - 沒有經文時路徑可省略：`#/?ver=ESV`、`#?ver=ESV`、`#/bible?ver=ESV`、`#/bible/?ver=ESV` → 經文停在原位置 (上次讀的)，只套參數
 *   路徑 = 在讀哪裡 (永遠一個)；`?` = 怎麼顯示、開了哪些對話框 (可組合)。search / sn 字典是開在經文上的對話框，不另開路徑
 *
 * 譯本只用一次：套用到 ps.version，網址之後照舊由經文位置改寫 (hashTailOfPs)，瀏覽記錄不記譯本
 *
 * - `?search=愛` (或 `?q=愛`)：開頁後開搜尋對話框搜這個關鍵字 (同右上搜尋框按 Enter)，也只用一次
 *   - 可傳未 decode 的 hash：`?` `&` `=` 先切再逐段 decode，所以關鍵字裡的 `&` 寫成 `%26` 就不會被切開 (`G25%26G26`)
 *   - 值裡的 `+` 是空白 (`信心+愛` = `信心 愛`)，`%2B` 才是 `+`
 * - `?sn=G25` / `?sn=H3303`：開頁後開原文字典對話框 (同點經文的 SN)，也只用一次
 *   - 只寫數字 (`?sn=25`) 看讀的書卷：舊約 = H，其它 = G；`G25,H3303` 多個各開一個 (最多 SN_MAX 個)
 * - `?q=G1042+or+G1043&in=保羅書信`：搜尋結果選哪個分類 (或單卷 `in=羅`)，分享連結用；也可寫在關鍵字後面 `?q=G1042 or G1043@保羅書信`
 * - `?preach=10/59/N59_1_12_1_13&t=330`：切到講道分頁、從第 330 秒播這個錄音 (preachLink.es2023.js)，也只用一次
 * - `?obj=1275` / `?obj=1275&pic=973_1`：開照片預覽對話框 (給 pic 就直接看那張大圖；objectPage.es2023.js)，也只用一次
 */

/** 只用一次的參數：用完從網址列拿掉 */
export const ONE_SHOT_KEYS = ['ver', 'search', 'q', 'sn', 'in', 'preach', 't', 'obj', 'pic']

/** decodeURIComponent，不合法就原樣 (已 decode 過的字串再 decode 也安全) */
function safeDecode(s) {
    try { return decodeURIComponent(s) } catch { return s }
}
/** 編碼過的全形 ？ ＆ ＝ → 半形，才切得到 */
const fullWidthEncodedToAscii = s => String(s ?? '').replace(/%EF%BC%9F/gi, '?').replace(/%EF%BC%86/gi, '&').replace(/%EF%BC%9D/gi, '=')

/**
 * @param {string} tail `#/bible/` 之後那段 (decode 過或沒 decode 都可)
 * @returns {{ref:string; vers:string[]; params:Record<string,string>}}
 */
export function splitHashQuery(tail) {
    let s = fullWidthEncodedToAscii(tail).trim()
    /** @type {Record<string,string>} */
    const params = {}
    const q = s.search(/[?？]/)
    if (q >= 0) {
        for (const kv of s.slice(q + 1).split(/[&＆]/)) {
            if (!kv) continue
            const eq = kv.search(/[=＝]/)
            const k = safeDecode(eq < 0 ? kv : kv.slice(0, eq)).trim().toLowerCase()
            // 值裡的 + = 空白 (http 查詢字串慣例，URLSearchParams 也這樣寫)；真的要 + 寫 %2B (先切後 decode，不會被換掉)
            if (k) params[k] = eq < 0 ? '' : safeDecode(kv.slice(eq + 1).replace(/\+/g, ' ')).trim()
        }
        s = s.slice(0, q)
    }
    s = safeDecode(s).trim()
    // 整段從「含出處」貼上：(可15:2_和合本2010) 或全形括號
    const m = /^[(（](.*)[)）]$/.exec(s)
    if (m) s = m[1].trim()

    const parts = s.split(/[_＿]/)
    const ref = parts.shift().trim()
    const vers = [...parts, ...(params.ver ?? '').split(/[,，、_＿]/)]
        .map(x => x.trim()).filter(x => x.length > 0)
    return { ref, vers, params }
}

/**
 * 只有參數、沒有經文的 hash：回傳 `?` 之後的部分 (含 `?`)，否則 null
 * @param {string} hash location.hash (已 decode)，例如 `#/?ver=ESV`
 * @returns {string|null}
 */
export function queryOnlyOf(hash) {
    const m = /^#(?:\/(?:bible\/?)?)?([?？].*)$/.exec(fullWidthEncodedToAscii(hash).trim())
    return m ? m[1] : null
}

/**
 * 網址要搜尋的關鍵字：`search=` 或 `q=`，沒有就空字串
 * @param {Record<string,string>} params
 */
export function searchOf(params) {
    return splitWithin(String(params?.search ?? params?.q ?? '')).keyword
}

/**
 * 搜尋結果要選的分類 / 書卷：`in=保羅書信`、`in=羅`，或關鍵字後面的 `@保羅書信`；沒有就空字串
 * @param {Record<string,string>} params
 */
export function withinOf(params) {
    const v = String(params?.in ?? '').trim()
    return v || splitWithin(String(params?.search ?? params?.q ?? '')).within
}

/** `G1042 or G1043 @保羅書信` → 關鍵字與分類 (`@` 後面不能有空白；全形 ＠ 也可) @param {string} s */
function splitWithin(s) {
    const m = /^(.*?)\s*[@＠]([^@＠\s]+)\s*$/.exec(s.trim())
    return m && m[1].trim() ? { keyword: m[1].trim(), within: m[2] } : { keyword: s.trim(), within: '' }
}

/** ?sn= 一次最多開幾個字典對話框 */
export const SN_MAX = 5

/**
 * 網址要開字典的 SN：`sn=G25`、`sn=H3303`、`sn=25` (看書卷)、`sn=G25,H3303`
 * - 分隔：`, ， 、 ; ； |` 或空白；前導 0 去掉 (`H03303` = `H3303`)，不認得的略過，去重
 * @param {Record<string,string>} params
 * @param {number} book 正在讀的書卷 id (1–39 舊約 → 只寫數字時當 H)
 * @returns {{sn:string; isOld:boolean}[]}
 */
export function snsOf(params, book) {
    const isOT = book >= 1 && book <= 39
    /** @type {{sn:string; isOld:boolean}[]} */
    const r = []
    for (const tok of String(params?.sn ?? '').split(/[,，、;；|｜\s]+/)) {
        const m = /^([GH])?0*(\d+)([a-z]?)$/i.exec(tok.trim())
        if (m == null || m[2] === '' || Number(m[2]) === 0) continue
        const isOld = m[1] ? m[1].toUpperCase() === 'H' : isOT
        const sn = m[2] + m[3].toLowerCase()
        if (r.some(a => a.sn === sn && a.isOld === isOld)) continue
        r.push({ sn, isOld })
        if (r.length >= SN_MAX) break
    }
    return r
}

/**
 * 拿掉只用一次的參數後剩下的查詢字串 (含 `?`，沒剩就空字串)，值重新 encode
 * @param {Record<string,string>} params
 */
export function restQueryOf(params) {
    const rest = Object.entries(params ?? {}).filter(([k]) => !ONE_SHOT_KEYS.includes(k))
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')
    return rest ? '?' + rest : ''
}

/**
 * @typedef {{code:string; names:string[]; ntonly?:number|string; otonly?:number|string}} VerEntry
 * names: 繁體、簡體名稱 (代碼本身也接受，不必列)
 */

/** 不分大小寫、不管空白 */
const norm = s => String(s).replace(/\s+/g, '').toLowerCase()

/**
 * 譯本名稱 → 代碼
 * - 名稱 (繁 / 簡) 或代碼都可，不分大小寫：`和合本2010`、`rcuv`、`ESV`、`esv`
 * - 特例：`和合本` = FHL和合本 (unv)；`原文` 舊約 = 舊約馬索拉原文 (bhs)、新約 = 新約原文 (fhlnt)
 * - 不認得的 (例如 NIV) 略過；只有新約 / 只有舊約的譯本，不涵蓋這卷書也略過 (不然整欄空白)
 * @param {string[]} names
 * @param {number} book 書卷 id (1–39 舊約、40–66 新約；其它 (次經、使徒教父) 不篩新舊約)
 * @param {VerEntry[]} dict
 * @returns {string[]} 代碼，去重、照原順序；全都不認得就是空陣列 (呼叫端就不動譯本)
 */
export function resolveVersions(names, book, dict) {
    const isOT = book >= 1 && book <= 39
    const isNT = book >= 40 && book <= 66
    /** @type {Map<string, VerEntry>} */
    const byKey = new Map()
    for (const e of dict) {
        byKey.set(norm(e.code), e)
        for (const n of e.names ?? []) if (!byKey.has(norm(n))) byKey.set(norm(n), e)
    }
    const special = { [norm('和合本')]: 'unv', [norm('原文')]: isOT ? 'bhs' : 'fhlnt' }

    /** @type {string[]} */
    const r = []
    for (const name of names) {
        const k = norm(name)
        const code = special[k] ?? byKey.get(k)?.code
        if (code == null || r.includes(code)) continue
        const e = byKey.get(norm(code))
        if (isOT && e && Number(e.ntonly) == 1) continue
        if (isNT && e && Number(e.otonly) == 1) continue
        r.push(code)
    }
    return r
}

/**
 * abvphp 的兩個字典 ({名稱: {book, ntonly, otonly}}) → VerEntry[]
 * @param {Record<string, {book:string; ntonly?:any; otonly?:any}>[]} dicts
 * @param {string[]} [hidden] 不給選的代碼 (已從譯本選擇移除的 fhlwh 新約原文1993)
 * @returns {VerEntry[]}
 */
export function verEntriesOf(dicts, hidden = []) {
    /** @type {Map<string, VerEntry>} */
    const m = new Map()
    for (const d of dicts) {
        for (const [name, o] of Object.entries(d ?? {})) {
            if (!o?.book || hidden.includes(o.book)) continue
            const e = m.get(o.book) ?? { code: o.book, names: [], ntonly: o.ntonly, otonly: o.otonly }
            e.names.push(name)
            m.set(o.book, e)
        }
    }
    return [...m.values()]
}
