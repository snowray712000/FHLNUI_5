/**
 * `#/bible/` 後面附帶的參數 (docs/z261212c)：純函式，不碰 DOM / abvphp，好測試
 *
 * 格式：`<經文>[_譯本[_譯本…]][?key=value&key=value…]`
 * - `可15:2_和合本2010`：`_` 後面是譯本，跟「含出處」複製出來的 `(可15:2_和合本2010)` 一樣，可整段貼上 (括號也接受)
 * - `可15:2_和合本_ESV`：多個譯本
 * - `可15:2?ver=和合本,ESV`：通用寫法，`?` 之後像 http GET 的查詢字串，之後 search 等功能也放這裡
 * - 兩種寫法的譯本會合併 (`_` 的在前)
 *
 * - 沒有經文時路徑可省略：`#/?ver=ESV`、`#?ver=ESV`、`#/bible?ver=ESV`、`#/bible/?ver=ESV` → 經文停在原位置 (上次讀的)，只套參數
 *   路徑 = 在讀哪裡 (永遠一個)；`?` = 怎麼顯示、開了哪些對話框 (可組合)。search / sn 字典是開在經文上的對話框，不另開路徑
 *
 * 譯本只用一次：套用到 ps.version，網址之後照舊由經文位置改寫 (hashTailOfPs)，瀏覽記錄不記譯本
 */

/**
 * @param {string} tail 已 decode 的 `#/bible/` 之後那段
 * @returns {{ref:string; vers:string[]; params:Record<string,string>}}
 */
export function splitHashQuery(tail) {
    let s = String(tail ?? '').trim()
    /** @type {Record<string,string>} */
    const params = {}
    const q = s.search(/[?？]/)
    if (q >= 0) {
        for (const kv of s.slice(q + 1).split(/[&＆]/)) {
            if (!kv) continue
            const eq = kv.indexOf('=')
            const k = (eq < 0 ? kv : kv.slice(0, eq)).trim().toLowerCase()
            if (k) params[k] = eq < 0 ? '' : kv.slice(eq + 1).trim()
        }
        s = s.slice(0, q).trim()
    }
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
    const m = /^#(?:\/(?:bible\/?)?)?([?？].*)$/.exec(String(hash ?? '').trim())
    return m ? m[1] : null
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
 * @param {string[]} [hidden] 不給選的代碼 (後端沒資料表的 ubs4 / ubs5)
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
