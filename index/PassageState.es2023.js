/**
 * 經文區的「多段模式」狀態 (docs/z261121c)
 * - `ps.passage`：正規化的參照字串 (`可1:3-5;太2:5-7`)，`null` = 整章模式
 * - `ps.passageSegs`：它的段落 (Segment[])，跟著 ps 存 localStorage
 * - active 仍是 ps.bookIndex / chap / sec 一節。active 跑出範圍 (選書、選章、右側分頁跳到別處……) 就自動離開多段模式，
 *   所以那幾十處改 ps.chap 的地方不用一一改
 */
import { TPPageState } from './TPPageState.es2023.js'
import { BookRegistry } from './BookRegistry.es2023.js'
import { splitReference } from './splitReference.es2023.js'
import { segmentsOf, isChapterMode, passageString, containsAddr, passageHashTail } from './passage.es2023.js'

const nameOf = book => BookRegistry.nameShort(book, TPPageState.s.gb == 1)
const countVerse = (book, chap) => BookRegistry.countVerse(book, chap)

/**
 * 參照字串 → 位置，照順序
 * - 新舊約交給 splitReference (連續的幾段一起給，`可1:3-5;9` 的 9 才知道是可9)
 * - 使徒教父、次經 splitReference 不認得，一段一段用 BookRegistry.parseRefRange (`遺訓1:2-4`、`多比傳3`)
 * @param {string} str
 * @returns {Array<{book:number; chap:number; verse:number}>}
 */
export function refToAddrs(str) {
    const ps = TPPageState.s
    /** @type {Array<{book:number; chap:number; verse:number}>} */
    const r = []
    /** @type {string[]} 還沒交給 splitReference 的新舊約那幾段 */
    let canon = []
    const flush = () => {
        if (canon.length == 0) return
        const x = splitReference(canon.join(';'), { book: ps.bookIndex, chap: ps.chap, sec: ps.sec })
        r.push(...(x?.[0]?.refAddresses ?? []))
        canon = []
    }
    for (const part of String(str).split(/[;；]/)) {
        const g = BookRegistry.parseRefRange(part)
        if (g == null) { if (part.trim()) canon.push(part); continue }
        flush()
        for (let v = g.from; v <= g.to; v++) r.push({ book: g.book, chap: g.chap, verse: v })
    }
    flush()
    return r
}

/**
 * 目前的多段 (active 不在範圍內就清掉、回 null)
 * @returns {import('./passage.es2023.js').Segment[] | null}
 */
export function currentPassage() {
    const ps = TPPageState.s
    const segs = ps.passageSegs
    if (!ps.passage || !Array.isArray(segs) || segs.length == 0) return null
    if (!containsAddr(segs, { book: +ps.bookIndex, chap: +ps.chap, sec: +ps.sec })) {
        clearPassage()
        return null
    }
    return segs
}

export function clearPassage() {
    const ps = TPPageState.s
    ps.passage = null
    ps.passageSegs = null
}

/**
 * 進入多段模式 (或段落其實是整章 / 單節時回到整章模式)，並設 active
 * @param {import('./passage.es2023.js').Segment[]} segs
 * @param {{book:number; chap:number; sec:number}} [active] 不在範圍內就用第一段第一節
 * @returns {boolean} 是不是多段模式
 */
export function setPassage(segs, active) {
    const ps = TPPageState.s
    // 一次只顯示一類書卷 (新舊約 / 次經 / 使徒教父)：各類的「譯本」不同 (lectureVersions)，混在一起欄位對不上，只留第一段那一類
    const corpus = BookRegistry.corpusOf(segs[0]?.book)
    segs = segs.filter(s => BookRegistry.corpusOf(s.book) == corpus)
    if (segs.length == 0) return false
    const first = { book: segs[0].book, chap: segs[0].chap, sec: segs[0].from }
    const act = active != null && containsAddr(segs, active) ? active : first
    ps.bookIndex = act.book
    ps.chap = act.chap
    ps.sec = act.sec
    if (isChapterMode(segs, countVerse)) {
        clearPassage()
        return false
    }
    ps.passage = passageString(segs, nameOf, countVerse)
    ps.passageSegs = segs.map(s => ({ ...s }))
    return true
}

/**
 * 參照字串 (可含 `@active`) → 設定狀態；交互參照「前往」等用
 * @param {Array<{book:number; chap:number; verse:number}>} addrs
 * @param {{book:number; chap:number; sec:number}} [active]
 */
export function setPassageByAddrs(addrs, active) {
    return setPassage(segmentsOf(addrs), active)
}

/** 網址 `#/bible/` 後面那段 (整章模式是 `可1:3`) */
export function hashTailOfPs() {
    const ps = TPPageState.s
    const segs = currentPassage()
    if (segs == null) return `${nameOf(ps.bookIndex)}${ps.chap}:${ps.sec}`
    return passageHashTail(passageString(segs, nameOf, countVerse), segs, { book: +ps.bookIndex, chap: +ps.chap, sec: +ps.sec }, nameOf)
}

/**
 * 瀏覽記錄的一筆 → ps (多段那一筆回到那組段落、active 在記下的那節；整章的離開多段模式)
 * @param {{book:number; chap:number; sec?:number; segs?:import('./passage.es2023.js').Segment[]}} item
 */
export function applyHistoryItem(item) {
    const ps = TPPageState.s
    const sec = item.sec || 1
    if (item.segs?.length && setPassage(item.segs, { book: item.book, chap: item.chap, sec })) return
    clearPassage()
    ps.bookIndex = item.book
    ps.chap = item.chap
    ps.sec = sec
}
