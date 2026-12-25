/**
 * 信望愛「聖經物件」網頁 (object/sd.php) → 資料 (經文區「照片」按鈕的預覽用，docs/z261225b)
 * - 上游沒有 JSON API (/json/sobj.php 只有地名清單)，只能讀這個 html；格式是程式產生的兩張表：
 *   第一張是「欄名 | 值」，接著 `Collected Data` 表一列一筆影像紀錄 (編號, 提供者, 位置, 經緯度, 時間, 說明1, 備註, 媒體)
 * - 只取文字與網址，不把上游的 html 放進頁面；不用 DOM (測試在 node 跑)
 * - 欄名繁簡不同 (gb=1)，所以能用連結 / 位置判斷的就不看欄名
 */

/** 圖片、上游網頁的網址前段 (圖片用 <img> 載入，不需要 CORS) */
export const OBJECT_BASE = 'https://bible.fhl.net/object/'

/**
 * sd.php 沒有 CORS 標頭，只能同源讀：正式站 (bible / bkbible) 直接是；開發時由 vite proxy 轉過去 (vite.config.js)
 * @param {number} id @param {number} gb
 */
export const objectPagePath = (id, gb) => `/object/sd.php?gb=${gb == 1 ? 1 : 0}&LIMIT=${Number(id)}`

/** 上游原網頁 (給人點過去看) @param {number} id @param {number} gb */
export const objectPageUrl = (id, gb) => `${OBJECT_BASE}sd.php?gb=${gb == 1 ? 1 : 0}&LIMIT=${Number(id)}`

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

/** @param {string} s */
export function decodeEntities(s) {
    return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, k) => {
        if (k[0] != '#') return ENTITIES[k.toLowerCase()] ?? m
        const n = k[1] == 'x' || k[1] == 'X' ? parseInt(k.slice(2), 16) : Number(k.slice(1))
        return n <= 0x10ffff ? String.fromCodePoint(n) : m
    })
}

/** html 片段 → 純文字 (原始碼的換行、縮排同網頁上一樣只算一個空白，br 才換行；只拿掉像標籤的 <…>，內文的 `a < b` 留著) */
const textOf = h => decodeEntities(h.replace(/[ \t\r\n]+/g, ' ').replace(/ ?<br\s*\/?> ?/gi, '\n').replace(/<\/?[a-z][^>]*>|<!--[\s\S]*?-->/gi, ''))

/** @param {string} href @returns {string|null} 只收 http(s) */
function absUrl(href) {
    try {
        const u = new URL(decodeEntities(href), OBJECT_BASE)
        return u.protocol == 'https:' || u.protocol == 'http:' ? u.href : null
    } catch { return null }
}

/**
 * @typedef {{text:string; obj?:number; sn?:{sn:string; isOld:boolean}; href?:string}} ObjSeg 欄位值的一段：純文字、另一個物件、原文編號、外部連結
 * @typedef {{label:string; segs:ObjSeg[]}} ObjField
 * @typedef {{key:string; type:'img'|'s360'|'surround'; thumb:string; full:string; viewer:string|null}} ObjMedia
 * @typedef {{id:string; provider:string; place:string; map:string|null; date:string; desc:string; note:string; media:ObjMedia[]; videos:number}} ObjRecord
 * @typedef {{id:number; en:string; names:{cuv:string; cunp:string; tcv:string; modern:string}; fields:ObjField[]; records:ObjRecord[]}} ObjPage
 */

/** 欄位值 → 段落 @param {string} cell @returns {ObjSeg[]} */
function segmentsOf(cell) {
    /** @type {ObjSeg[]} */
    const r = []
    const push = (text, more) => { if (text != '') r.push({ text, ...more }) }
    const re = /<a\b[^>]*?\bhref\s*=\s*"([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi
    let last = 0
    for (const m of cell.matchAll(re)) {
        push(textOf(cell.slice(last, m.index)))
        last = m.index + m[0].length
        const href = decodeEntities(m[1]), text = textOf(m[2]).trim()
        const obj = /(?:^|\/)sd\.php\?.*\bLIMIT=(\d+)/i.exec(href)
        const sn = /(?:^|\/)s\.php\?N=([01])&k=0*(\d+[a-z]?)/i.exec(href)
        if (/(?:^|\/)showmap\.php/i.test(href)) continue // 上游自己的地圖頁，旁邊就有 Google map
        else if (obj) push(text, { obj: Number(obj[1]) })
        else if (sn) push(text, { sn: { sn: sn[2], isOld: sn[1] == '1' } })
        else {
            const url = absUrl(m[1])
            push(text, url ? { href: url } : undefined)
        }
    }
    push(textOf(cell.slice(last)))
    // 頭尾的空白、換行 (上游的值常補滿空白)
    while (r.length && r[0].text.trim() == '') r.shift()
    while (r.length && r.at(-1).text.trim() == '') r.pop()
    if (r.length) {
        r[0].text = r[0].text.trimStart()
        r.at(-1).text = r.at(-1).text.trimEnd()
    }
    return r
}

const rowsOf = h => [...h.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)]
    .map(m => [...m[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(c => c[1]))

/** 媒體欄 → 清單 @param {string} cell @returns {ObjMedia[]} */
function mediaOf(cell) {
    const re = /(?:<a\b[^>]*?\bhref\s*=\s*"([^"]*)"[^>]*>\s*)?<img\b[^>]*?\bsrc\s*=\s*"(media\/(img|s360|surround)\/small\/\d+\/([0-9A-Za-z_-]+)\.\w+)"/gi
    return [...cell.matchAll(re)].map(([, href, src, type, stem]) => ({
        key: type == 'img' ? stem : `${type}-${stem}`,
        type: /** @type {ObjMedia['type']} */ (type),
        thumb: OBJECT_BASE + src,
        full: OBJECT_BASE + src.replace('/small/', '/'),
        // qd.php (一般照片) 靠 sd.php 設的 session，直接連過去是空的，所以只留環景的檢視器
        viewer: type == 'img' || !href ? null : absUrl(href),
    }))
}

/**
 * @param {string} html sd.php 的回應
 * @returns {ObjPage|null} 查不到 (「共有 0 筆」) 或不是這種網頁 → null
 */
export function parseObjectPage(html) {
    const s = String(html ?? '').replace(/\r/g, '')
    const cut = s.search(/Collected Data\s*<table/i)
    const head = cut < 0 ? s : s.slice(0, cut)
    const rows = rowsOf(head).filter(c => c.length == 2)
    if (rows.length == 0 || !/^\s*\d+\s*$/.test(rows[0][1])) return null

    const en = textOf(/<title>\s*Search Result\s*:([\s\S]*?)<\/title>/i.exec(s)?.[1] ?? '').trim()
    const names = { cuv: '', cunp: '', tcv: '', modern: '' }
    /** @type {ObjField[]} */
    const fields = []
    for (const [k, v] of rows.slice(1)) {
        const label = textOf(k).trim()
        const value = textOf(v).trim()
        if (label == '和合本') names.cuv = value
        else if (label == '新標點和合本' || label == '新标点和合本') names.cunp = value
        else if (label == '現代中文譯本' || label == '现代中文译本') names.tcv = value
        else if (label == '現代名' || label == '现代名') names.modern = value
        // 名稱已在標題區；型態是內部分類；座標在每筆紀錄上；英文名取自 <title>
        if (['和合本', '新標點和合本', '新标点和合本', '現代中文譯本', '现代中文译本', '現代名', '现代名', '型態', '型态', '英文名'].includes(label)) continue
        const segs = segmentsOf(v)
        if (segs.every(a => a.text.trim() == '')) continue
        if (segs.length == 1 && /^(無原文編號|无原文编号)$/.test(segs[0].text)) continue
        fields.push({ label, segs })
    }

    /** @type {ObjRecord[]} */
    const records = []
    for (const c of cut < 0 ? [] : rowsOf(s.slice(cut))) {
        if (c.length < 8 || !/^\s*\d+\s*$/.test(c[0])) continue
        const geo = /href="(https:\/\/www\.google\.com\/maps\/[^"]*)"/i.exec(c[3])
        records.push({
            id: c[0].trim(),
            provider: textOf(c[1]).trim(),
            place: textOf(c[2]).trim(),
            map: geo ? absUrl(geo[1]) : null,
            date: textOf(c[4]).trim(),
            desc: textOf(c[5]).trim(),
            note: textOf(c[6]).trim(),
            media: mediaOf(c[7]),
            // 影片只有文字連結 (Video1…) 指向 qd.php (靠 session，不能直接連)，所以只記段數，到原網頁看
            videos: [...c[7].matchAll(/<a\b[^>]*>\s*Video\s*\d*\s*<\/a>/gi)].length,
        })
    }
    return { id: Number(rows[0][1]), en, names, fields, records }
}

/** 對話框標題、分享標籤用的名稱 @param {ObjPage} page */
export const objectName = page => page.names.cuv || page.names.tcv || page.names.modern || page.en || `#${page.id}`

/**
 * 所有影像攤平 (看大圖時的上一張 / 下一張)
 * @param {ObjPage} page
 * @returns {{m:ObjMedia; rec:ObjRecord}[]}
 */
export const allMedia = page => page.records.flatMap(rec => rec.media.map(m => ({ m, rec })))

/**
 * 網址參數 → 要開的物件：`obj=1275`、`obj=1275&pic=973_1` (環景 `pic=s360-2321_1`)；不合格回傳 null
 * @param {Record<string,string>} params
 * @returns {{id:number; pic:string|null}|null}
 */
export function objectRequestOf(params) {
    const id = /^\s*#?(\d{1,6})\s*$/.exec(String(params?.obj ?? ''))
    if (id == null || Number(id[1]) == 0) return null
    const pic = String(params?.pic ?? '').trim()
    return { id: Number(id[1]), pic: /^(?:(?:s360|surround)-)?\d+_\d+$/.test(pic) ? pic : null }
}
