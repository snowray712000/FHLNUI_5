/**
 * 瀏覽記錄一筆的文字 (左側清單 li 與長按 ← → 的清單共用)
 * - 整章：`可1:3`
 * - 多段 (docs/z261121c 已決定 2)：`可1:3-5; 太2:5-7 #6`，active 所在那段加粗 (.vh-seg.act)，後面小字節號 (.vh-act)，title「目前在 太2:6」
 */
import { BookRegistry } from './BookRegistry.es2023.js'
import { passageLabelParts } from './passage.es2023.js'

/**
 * @param {{book:number; chap:number; sec?:number; segs?:import('./passage.es2023.js').Segment[]}} item
 * @param {boolean} gb
 * @returns {HTMLSpanElement} span.vh-label
 */
export function historyLabel(item, gb) {
    const nameOf = b => BookRegistry.nameShort(b, gb)
    const sec = item.sec || 1
    const span = document.createElement('span')
    span.className = 'vh-label'
    if (!item.segs?.length) {
        span.textContent = `${nameOf(item.book)}${item.chap}:${sec}`
        return span
    }
    const r = passageLabelParts(item.segs, { book: item.book, chap: item.chap, sec }, nameOf, (b, c) => BookRegistry.countVerse(b, c))
    span.classList.add('vh-passage')
    r.parts.forEach((p, i) => {
        if (i > 0) span.append('; ')
        const s = document.createElement('span')
        s.className = 'vh-seg' + (p.isActive ? ' act' : '')
        s.textContent = p.text
        span.append(s)
    })
    if (r.sec != null) {
        const small = document.createElement('small')
        small.className = 'vh-act'
        small.textContent = ` #${r.sec}`
        span.append(small)
    }
    span.title = r.parts.map(p => p.text).join('; ') + (r.activeText ? `\n目前在 ${r.activeText}` : '')
    return span
}
