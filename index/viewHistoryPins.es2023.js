/**
 * 歷史記錄的 📌 釘選 (純函式，不碰 DOM，好測試)
 * - 釘的單位是「章」(book + chap)；sec 只是那章最後看到的節，所以釘了雅5:1，看到雅5:2，仍是同一個釘，節會跟著更新
 * - 釘住的不被「超過上限」擠掉、不被「清除記錄」清掉
 * - 資料存在歷史的每一筆 `pin: number` (釘的時間，只當「有釘」的旗標；順序不看它，釘住的之間仍照瀏覽順序)
 * - 多段模式 (docs/z261121c) 的一筆多 `segs` (段落)；釘、去重的單位是那組段落，sec 是那組裡最後看的那節 (active)
 * @typedef {{book:number; chap:number; sec:number; pin?:number; segs?:Segment[]}} HistoryItem
 * @typedef {import('./passage.es2023.js').Segment} Segment
 */
import { segsKey } from './passage.es2023.js'

export const HISTORY_MAX = 24

/**
 * 一筆的鍵：整章模式是「章」，多段模式 (有 segs，docs/z261121c) 是「那組段落」(同範圍換 active 仍是同一筆)
 * @param {{book:number; chap:number; segs?:Segment[]}} a
 */
export const historyKey = a => a.segs?.length ? `p:${segsKey(a.segs)}` : `c:${a.book}.${a.chap}`
/** @param {HistoryItem} a @param {{book:number; chap:number; segs?:Segment[]}} b */
const sameChap = (a, b) => historyKey(a) == historyKey(b)

/**
 * 新到一個位置：同章舊的拿掉 (釘住的狀態帶過來，節更新)，放到最前面，
 * 超過上限時從最舊的「沒釘」開始丟
 * @param {HistoryItem[]} datas
 * @param {{book:number; chap:number; sec:number; segs?:Segment[]}} addr
 * @param {number} [max]
 * @returns {HistoryItem[]}
 */
export function pushAddress(datas, addr, max = HISTORY_MAX) {
    const old = datas.find(a => sameChap(a, addr))
    /** @type {HistoryItem} */
    const item = { book: addr.book, chap: addr.chap, sec: addr.sec }
    if (addr.segs?.length) item.segs = addr.segs.map(x => ({ book: x.book, chap: x.chap, from: x.from, to: x.to }))
    if (old?.pin) item.pin = old.pin
    const r = [item, ...datas.filter(a => !sameChap(a, addr))]
    for (let i = r.length - 1; i >= 1 && r.length > max; i--) {
        if (!r[i].pin) r.splice(i, 1)
    }
    return r
}

/**
 * 釘 / 拔掉 某章
 * @param {HistoryItem[]} datas
 * @param {{book:number; chap:number}} addr
 * @param {number} [now] 釘的時間 (測試用)
 * @returns {HistoryItem[]} 新陣列 (順序不變，所以 idx 不變)
 */
export function togglePin(datas, addr, now = Date.now()) {
    const used = new Set(datas.map(a => a.pin))
    return datas.map(a => {
        if (!sameChap(a, addr)) return a
        const { pin, ...rest } = a
        if (pin) return rest
        let t = now
        while (used.has(t)) t++ // 同一毫秒不會有，保險
        return { ...rest, pin: t }
    })
}

/**
 * 清除記錄：只留目前這個 ([0]) 與釘住的，順序不變 (目前的仍是 [0])
 * @param {HistoryItem[]} datas
 */
export function clearKeepPinned(datas) {
    return datas.filter((a, i) => i == 0 || a.pin)
}

/**
 * 顯示順序：釘住的在前，其餘在後；兩群各自照原順序 (最近看的在前)，所以釘住的之間，剛看過的會浮到釘住群的最上面。idx 是在 datas 中的位置 (點擊時要用，因為顯示順序不等於 datas 順序)
 * @param {HistoryItem[]} datas
 * @returns {{item: HistoryItem; idx: number}[]}
 */
export function displayOrder(datas) {
    const all = datas.map((item, idx) => ({ item, idx }))
    const pinned = all.filter(a => a.item.pin)
    return [...pinned, ...all.filter(a => !a.item.pin)]
}
