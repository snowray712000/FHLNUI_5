/**
 * 原文字典內文裡的 SN 引用 → 可點的 SN (docs/z261225a)
 * - 中文：`源自 SNG00071`、`+ SNG444` → G71 (SNG / SNH 帶新舊約，數字去掉前導 0)
 * - 英文：`from 71`、`the same as 0127` → 沒有 G / H：中英文內容一致，先看中文那段有沒有寫同一個號碼的 SNG / SNH (hints)，沒有才用這個字典條目的新舊約
 * - 中文舊約 `與 0127 同` 也算
 * 只處理純文字 DText (`w`，沒有 isBr / refAddresses / sn 等)，其餘原樣保留
 */

const RE = new RegExp([
    'SN([GH])(\\d{1,5})(?!\\d)', // 1,2: 中文資料的 SNG00071
    '(?<=\\bfrom |\\bthe same as )()(\\d{1,5})(?![\\d:]|\\s*[A-Za-z])', // 3: 英文 from 71 (後面是字母 / 冒號的不算，例如 from 2 Cor、from 3:4)
    '(?<=與 )()(\\d{1,5})(?= 同)', // 中文舊約 與 0127 同
].join('|'), 'g')

/**
 * @param {string} w
 * @param {boolean} isOld 這個字典條目是舊約 (H) 嗎？沒寫 G / H 的引用跟著它
 * @param {Map<string, 'G'|'H'>} [hints] 號碼 → G / H (來自中文那段)，優先於 isOld
 * @returns {{ w: string; isSnRef?: 1; sn?: string; tp?: 'G' | 'H' }[]}
 */
export function splitSnRefsOfText(w, isOld, hints) {
    const out = []
    let last = 0
    for (const m of w.matchAll(RE)) {
        const sn = String(Number(m[2] ?? m[4] ?? m[6])) // 去前導 0
        const tp = m[1] || hints?.get(sn) || (isOld ? 'H' : 'G')
        if (m.index > last) out.push({ w: w.slice(last, m.index) })
        out.push({ w: `${tp}${sn}`, isSnRef: 1, sn, tp })
        last = m.index + m[0].length
    }
    if (out.length == 0) return [{ w }]
    if (last < w.length) out.push({ w: w.slice(last) })
    return out
}

/**
 * 已轉好的 DText 裡的 SN 引用 → 號碼對 G / H (給另一種語言當提示)
 * @param {import('./DText.js').DText[]} dtexts
 * @param {Map<string, 'G'|'H'>} [map]
 */
export function snTpHintsOf(dtexts, map = new Map()) {
    for (const it of dtexts) {
        if (it.children != null) snTpHintsOf(it.children, map)
        else if (it.isSnRef == 1 && !map.has(it.sn)) map.set(it.sn, it.tp)
    }
    return map
}

/**
 * @param {import('./DText.js').DText[]} dtexts
 * @param {boolean} isOld
 * @param {Map<string, 'G'|'H'>} [hints]
 * @returns {import('./DText.js').DText[]}
 */
export function linkSnRefs(dtexts, isOld, hints) {
    const re = []
    for (const it of dtexts) {
        if (it.children != null) {
            re.push({ ...it, children: linkSnRefs(it.children, isOld, hints) })
        } else if (typeof it.w == 'string' && it.isBr == null && it.isHr == null && it.refAddresses == null && it.sn == null) {
            for (const p of splitSnRefsOfText(it.w, isOld, hints)) re.push(p.isSnRef ? p : { ...it, w: p.w })
        } else re.push(it)
    }
    return re
}
