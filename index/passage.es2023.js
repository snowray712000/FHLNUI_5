/**
 * 多段經文 (經文區不只一章，例如 `可1:3-5;太2:5-7`) 的純函式：網址的切割、段落、字串 (docs/z261121c)
 * - 不碰 DOM、不碰 splitReference (它要全域 Enumerable)，好測試；解析參照字串由呼叫端做完再把位置陣列丟進來
 * - 一段 (Segment) = 同一書同一章、節號連續的一串；照參照的順序，不排序 (`太2;可1` 就先太後可)
 * @typedef {{book:number; chap:number; from:number; to:number}} Segment
 * @typedef {{book:number; chap:number; verse:number}} RefAddr splitReference 的 refAddresses
 */

/**
 * `#/bible/` 後面那段：`@` 之後是 active 那一節；RWD 版用 `.` 代替 `;` (Angular route 的限制)，這裡也接受
 * @param {string} tail 已 decode 的 `可1:3-5;太2:5-7@太2:6`
 * @returns {{ref:string; active:string|null}}
 */
export function splitHashTail(tail) {
    const s = String(tail ?? '').trim()
    const at = s.indexOf('@')
    const ref = (at < 0 ? s : s.slice(0, at)).replace(/[.．]/g, ';').trim()
    const active = at < 0 ? null : s.slice(at + 1).trim() || null
    return { ref, active }
}

/**
 * 位置陣列 → 段落 (同書同章、節號連續才接成一段；重複的位置略過)
 * @param {RefAddr[]} addrs
 * @returns {Segment[]}
 */
export function segmentsOf(addrs) {
    /** @type {Segment[]} */
    const segs = []
    const seen = new Set()
    for (const a of addrs ?? []) {
        const key = `${a.book}.${a.chap}.${a.verse}`
        if (seen.has(key)) continue
        seen.add(key)
        const last = segs.at(-1)
        if (last && last.book == a.book && last.chap == a.chap && last.to + 1 == a.verse) last.to = a.verse
        else segs.push({ book: a.book, chap: a.chap, from: a.verse, to: a.verse })
    }
    return segs
}

/**
 * 整章模式嗎：只有一節 (`可1:3`，舊的分享連結：顯示整章，active 在那節)，或剛好是整章 (`可1`)
 * 其餘 (同一章的範圍 `可1:3-5`、多處) 都是多段模式 (docs/z261121c 已決定 1)
 * @param {Segment[]} segs
 * @param {(book:number, chap:number) => number} countVerse 該章最大節號
 */
export function isChapterMode(segs, countVerse) {
    if (segs.length == 0) return true
    if (segs.length > 1) return false
    const s = segs[0]
    return s.from == s.to || isWholeChap(s, countVerse)
}

/** @param {Segment} s @param {(book:number, chap:number) => number} countVerse */
function isWholeChap(s, countVerse) {
    const n = countVerse(s.book, s.chap)
    return s.from <= 1 && n > 0 && s.to >= n
}

/**
 * 一段的文字：`可1:3-5`、`可1:3`，整章是 `可1`
 * @param {Segment} s
 * @param {(book:number) => string} nameOf 書卷簡稱
 * @param {(book:number, chap:number) => number} countVerse
 */
export function segmentLabel(s, nameOf, countVerse) {
    const head = `${nameOf(s.book)}${s.chap}`
    if (isWholeChap(s, countVerse)) return head
    return s.from == s.to ? `${head}:${s.from}` : `${head}:${s.from}-${s.to}`
}

/**
 * 正規化的參照字串 (網址、瀏覽記錄用)：一段一個，`;` 分隔，每段都寫書名
 * @param {Segment[]} segs
 * @param {(book:number) => string} nameOf
 * @param {(book:number, chap:number) => number} countVerse
 */
export function passageString(segs, nameOf, countVerse) {
    return segs.map(s => segmentLabel(s, nameOf, countVerse)).join(';')
}

/**
 * 這一節在不在範圍內
 * @param {Segment[]} segs
 * @param {{book:number; chap:number; sec:number}} addr
 */
export function containsAddr(segs, addr) {
    return segIndexOf(segs, addr) >= 0
}
/** active 在第幾段 (-1 = 不在) @param {Segment[]} segs @param {{book:number; chap:number; sec:number}} addr */
export function segIndexOf(segs, addr) {
    return segs.findIndex(s => s.book == addr.book && s.chap == addr.chap && s.from <= addr.sec && addr.sec <= s.to)
}

/**
 * 要取資料的章 (照出現順序、不重複)
 * @param {Segment[]} segs
 * @returns {Array<[number, number]>} [book, chap][]
 */
export function chaptersOf(segs) {
    const seen = new Set()
    /** @type {Array<[number, number]>} */
    const r = []
    for (const s of segs) {
        const k = `${s.book}.${s.chap}`
        if (seen.has(k)) continue
        seen.add(k)
        r.push([s.book, s.chap])
    }
    return r
}

/**
 * 多段時網址 `#/bible/` 後面那段：active 是第一段第一節就不寫 `@`
 * @param {string} passage passageString 的結果
 * @param {Segment[]} segs
 * @param {{book:number; chap:number; sec:number}} active
 * @param {(book:number) => string} nameOf
 */
export function passageHashTail(passage, segs, active, nameOf) {
    const f = segs[0]
    if (f == null || (f.book == active.book && f.chap == active.chap && f.from == active.sec)) return passage
    return `${passage}@${nameOf(active.book)}${active.chap}:${active.sec}`
}

/**
 * 段落的鍵 (瀏覽記錄去重、📌 用)：只看位置，不看書名寫法 (繁簡、站名 / 天主教名切換都不影響)
 * @param {Segment[]} segs
 */
export function segsKey(segs) {
    return segs.map(s => `${s.book}.${s.chap}.${s.from}-${s.to}`).join(';')
}

/**
 * 瀏覽記錄一筆多段的顯示 (docs/z261121c 已決定 2)：`可1:3-5; 太2:5-7 #6`，active 所在的那段加粗、後面小字節號
 * @param {Segment[]} segs
 * @param {{book:number; chap:number; sec:number}} active
 * @param {(book:number) => string} nameOf
 * @param {(book:number, chap:number) => number} countVerse
 * @returns {{parts: {text:string; isActive:boolean}[]; sec: number|null; activeText: string}}
 *   sec：active 的節號 (不在範圍內是 null)；activeText：`太2:6` (title 用)
 */
export function passageLabelParts(segs, active, nameOf, countVerse) {
    const iAct = segIndexOf(segs, active)
    return {
        parts: segs.map((s, i) => ({ text: segmentLabel(s, nameOf, countVerse), isActive: i == iAct })),
        sec: iAct >= 0 ? active.sec : null,
        activeText: iAct >= 0 ? `${nameOf(active.book)}${active.chap}:${active.sec}` : '',
    }
}
