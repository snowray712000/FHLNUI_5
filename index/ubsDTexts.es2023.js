/**
 * 左欄「新約原文」(fhlwh) 的 UBS / 韋式差異標籤 (docs/z261026a、docs/261031a)：跟原文分頁同一套規則 (ubsUnits)，但作用在 DText[] 上。
 * 純函式，不碰 DOM、網路。
 *
 * 輸入是 cvt_others 做完 split_wu_plus (`+ 韋 + 聯 +` 的字標上 wu: 'w' | 'u'，`+` 拿掉) 與 attach_sn_text (字綁上 SN) 的那串 DText：
 * - 韋式那一條 = 沒有 wu 的 + wu 'w'、UBS4 那一條 = 沒有 wu 的 + wu 'u'
 * - 最新版 (u6) 是離線資料沒有的：ubs5 / ubs6 的節由後端整章快取 (UbsChapter) 給 `entry.word`；其餘節 UBS5 = UBS6 = UBS4
 *
 * 結果跟原文分頁一樣：畫 u6 (最新版) 的字，有差異的地方前後加 `[u6,w:字][u4,u5:字]` 標籤。
 * - 字沒變的地方 (u6 = UBS4) 保留原本帶 SN 的 DText，可以點；u6 改過的字是後端的純文字，
 *   SN 從 gnt6_sn.json.gz 的 u6 欄補上 (opt.gnt6Sn，docs/z261111a)；沒有資料或字對不上就沒有 SN
 * - 韋式那一條拿掉，只在標籤裡
 * - 對不上 (字數、分界落在同一個 DText 中間…) 一律回 null，呼叫端退回舊的 `(韋：)(聯：)` 畫法，不會讓這節壞掉
 */

import { ubsTokenInfos } from './ubsDiff.es2023.js'
import { balanceBrackets, buildUnits, keyOf, visibleGroups } from './ubsUnits.es2023.js'
import { u6SnsOf } from './gnt6Sn.es2023.js'

/**
 * @typedef {import('./DText.js').DText} DText
 * @typedef {{ t: string, first: number, last: number }} Tok 一個字：文字、在 DText 串裡的範圍 [first, last]
 * @typedef {{ scope: 'off' | 'all' | 'w' | 'u', how: 'click' | 'inline' }} UbsView
 */

const isMarker = (/** @type {DText} */ dt) => dt.tp2 != null
const isSpaceOnly = (/** @type {string} */ s) => /^\s+$/.test(s)

/**
 * 沒綁 SN 的多字文字 (例如 `Καὶ ἦλθεν` 中間沒有 <WG>) 一個字一個 DText，這樣差異的分界才切得開。綁了 SN 的 (sn-text) 不動
 * @param {DText[]} dtexts @returns {DText[]}
 */
function splitPlain(dtexts) {
    /** @type {DText[]} */
    const out = []
    for (const dt of dtexts) {
        // `(ὁ<WG3588>) ὄχλος<WG3793>` 的 `) ὄχλος` 是同一個 (帶 SN 的) DText：前一個字的收尾括號 / 標點先切出來，不然切不開兩個字。SN 是後面那個字的
        const tailOfPrev = dt.w != null && dt.sn != null && dt.tp2 == null ? /^([)\]]+[^\s\p{L}]*)(\s+\S[\s\S]*)$/u.exec(dt.w) : null
        if (tailOfPrev) { out.push({ w: tailOfPrev[1] }, { ...dt, w: tailOfPrev[2] }); continue }
        if (dt.w == null || dt.sn != null || dt.tp2 != null || dt.isBr == 1 || dt.children != null || !/\s/.test(dt.w) || isSpaceOnly(dt.w)) { out.push(dt); continue }
        for (const part of dt.w.split(/(\s+)/)) if (part !== '') out.push({ ...dt, w: part })
    }
    return out
}

/**
 * 把 DText 串切成字 (空白隔開，標點黏在字上；SN 標記屬於前一個字)。wu 等於 skipWu 的 DText 不算
 * @param {DText[]} stream @param {'w' | 'u'} skipWu
 * @returns {Tok[] | null} 遇到不認得的 DText (有 children…) 回 null
 */
function scanTokens(stream, skipWu) {
    /** @type {Tok[]} */
    const toks = []
    /** @type {Tok | null} */
    let cur = null
    let open = '' // 單獨一個 `(` 要接到下一個字
    let openFirst = -1
    for (let i = 0; i < stream.length; i++) {
        const dt = stream[i]
        if (dt.wu === skipWu) continue
        if (dt.isBr == 1) { cur = null; continue }
        if (isMarker(dt)) continue
        if (dt.w == null || dt.children != null) return null
        for (const part of dt.w.split(/(\s+)/)) {
            if (part === '') continue
            if (isSpaceOnly(part)) { cur = null; continue }
            if (cur) { cur.t += part; cur.last = i; continue }
            // 新的一段。只有括號的：`(` 接到下一個字，`)` 接回前一個字 (同 ubsTokenInfos)
            if (/^[(\[]+$/.test(part)) { if (!open) openFirst = i; open += part; continue }
            if (/^[)\]]+$/.test(part)) { const prev = toks[toks.length - 1]; if (prev) { prev.t += part; prev.last = i } continue }
            if (!/\p{L}/u.test(part)) { const prev = toks[toks.length - 1]; if (prev) { prev.t += part; prev.last = i } continue } // 單獨的標點
            cur = { t: open + part, first: open ? openFirst : i, last: i }
            open = ''
            toks.push(cur)
        }
    }
    return toks
}

/** 這個字之後緊接著的 SN 標記也算這個字的 @param {DText[]} stream @param {number} idx */
function extEnd(stream, idx) {
    while (idx + 1 < stream.length && isMarker(stream[idx + 1])) idx++
    return idx
}

/** @param {string} text @returns {DText} 標籤的括號 / 版本名 (`[u6,w:`、`]`) */
export const bk = text => ({ w: text, ubs: { kind: 'bk', text } })
/** @param {import('./ubsUnits.es2023.js').UbsGroup} g @param {'click' | 'inline'} how @returns {DText} 其他版本的一組 `[u4,u5:字]` */
export const groupDt = (g, how) => ({ w: `[${g.vers.join(',')}:${g.text}]`, ubs: { kind: 'g', vers: g.vers, text: g.text, how } })

/**
 * u6 改過的字 (u6 字陣列 [from, to)) → DText：有 SN 的字後面接 SN 標記，格式同 cvt_others 解析 `字<WG123>` 的結果
 * @param {string[]} u6 要畫的 u6 字 (不成對的括號已拿掉) @param {number} from @param {number} to @param {(string | null)[] | null} sns
 * @param {string[]} fallback unit.words.u6 (沒有 SN 時照舊整串一個 DText)
 * @returns {DText[]}
 */
function u6Dtexts(u6, from, to, sns, fallback) {
    if (sns == null || !sns.slice(from, to).some(a => a != null)) return [{ w: fallback.join(' ') }]
    /** @type {DText[]} */
    const out = []
    for (let i = from; i < to; i++) {
        if (i > from) out.push({ w: ' ' })
        const sn = sns[i]
        const m = /^([\s\S]*?[\p{L}\p{M}’᾽ʼ])([^\p{L}\p{M}’᾽ʼ]*)$/u.exec(u6[i]) // 字 + 後面的標點 (`θεοῦ.`)，SN 標在字後面、標點前面
        if (sn == null || m == null) { out.push({ w: u6[i] }); continue }
        out.push({ w: m[1], sn, tp: 'G' }, { w: `<${sn}>`, sn, tp: 'G', tp2: 'WG' })
        if (m[2]) out.push({ w: m[2] })
    }
    return out
}

/**
 * @param {DText[]} dtexts split_wu_plus + attach_sn_text 之後的 DText
 * @param {{ entry?: { ubs: 'ubs5' | 'ubs6', word: string }, view: UbsView, gnt6Sn?: import('./gnt6Sn.es2023.js').DGnt6SnRow }} opt
 *   entry = 後端整章快取裡這一節 (ubs5 / ubs6 才有)；gnt6Sn = gnt6_sn.json.gz 這一節 (u6 的字的 SN)
 * @returns {DText[] | null} null = 這節處理不了，用舊畫法
 */
export function composeUbsDTexts(dtexts, opt) {
    const { entry, view } = opt
    if (!entry && !dtexts.some(d => d.wu != null)) return dtexts // 沒有任何差異
    const stream = splitPlain(dtexts)

    const wToks = scanTokens(stream, 'u') // 韋式那一條：只要字 (標籤裡的文字)，不需要對回 DText
    // UBS4 那一條：拿掉韋式的 DText，wu 清掉。之後所有索引都是這串的
    const uStream = stream.filter(d => d.wu !== 'w').map(d => { if (d.wu == null) return d; const c = { ...d }; delete c.wu; return c })
    const uToks = scanTokens(uStream, 'w')
    if (!wToks || !uToks) return null

    const w = wToks.map(t => t.t), u4 = uToks.map(t => t.t)
    const u6 = entry ? ubsTokenInfos(entry.word, 'u', true).map(a => a.t) : u4 // 畫在畫面上，標點接回字上
    if (u6.length == 0 || u4.length == 0) return null
    const u5 = entry?.ubs == 'ubs5' ? u6 : u4
    const u6Sns = entry ? u6SnsOf(opt.gnt6Sn, u6) : null
    const u6Show = balanceBrackets(u6) // 畫的字同 unit.words.u6 (不成對的括號拿掉)

    const units = buildUnits({ w, u4, u5, u6 })
    if (units.length == 0 && !entry) return uStream
    // u6 與 UBS4 在差異之外必須一個字一個字對得上 (括號不成對的會被拿掉，兩邊都先處理再比)
    const b4 = balanceBrackets(u4).map(keyOf), b6 = balanceBrackets(u6).map(keyOf)

    /** @type {{ unit: import('./ubsUnits.es2023.js').UbsUnit, a: number, b: number }[]} */
    const ranges = []
    let shift = 0, pos6 = 0
    for (const unit of units) {
        if (unit.from < pos6 || unit.to < unit.from) return null
        for (let i = pos6; i < unit.from; i++) if (b6[i] !== b4[i + shift]) return null
        const n4 = unit.words.u4.reduce((n, s) => n + s.split(' ').length, 0)
        ranges.push({ unit, a: unit.from + shift, b: unit.from + shift + n4 })
        shift += n4 - (unit.to - unit.from)
        pos6 = unit.to
    }
    for (let i = pos6; i < b6.length; i++) if (b6[i] !== b4[i + shift]) return null
    if (u6.length + shift !== u4.length) return null

    const show = { w: view.scope == 'all' || view.scope == 'w', u: view.scope == 'all' || view.scope == 'u' }
    const space = () => ({ w: ' ' })
    /** @type {DText[]} */
    const out = uStream.slice()
    // 後面的先改，前面的索引才不會跑掉
    for (let r = ranges.length - 1; r >= 0; r--) {
        const { unit, a, b } = ranges[r]
        if (b > uToks.length || a > uToks.length) return null
        const groups = view.scope == 'off' ? null : visibleGroups(unit, show)
        const hasU6 = unit.to > unit.from
        const keepOrig = unit.groups[0].vers.includes('u4') // u6 的字和 UBS4 一樣：保留原本帶 SN 的 DText

        if (b > a) { // UBS4 在這一處有字：換掉這段
            if (a > 0 && uToks[a - 1].last === uToks[a].first) return null
            if (b < uToks.length && uToks[b - 1].last === uToks[b].first) return null
            const start = uToks[a].first, end = extEnd(uStream, uToks[b - 1].last)
            // 第一個 DText 開頭的空白 (` ἔμπροσθεν`) 留在標籤外面，不然會黏在前一個字後面
            const lead = uStream[start].tp2 == null ? /^\s+/.exec(uStream[start].w ?? '')?.[0] : undefined
            const orig = uStream.slice(start, end + 1)
            if (lead) orig[0] = { ...orig[0], w: /** @type {string} */ (orig[0].w).slice(lead.length) }
            /** @type {DText[]} */
            const base = !hasU6 ? [] : keepOrig ? orig : u6Dtexts(u6Show, unit.from, unit.to, u6Sns, unit.words.u6)
            out.splice(start, end - start + 1, ...(lead ? [{ w: lead }] : []), ...labelled(base, unit, groups, hasU6, view.how))
        } else { // UBS4 在這裡沒有字 (別的版本多了字)：插在前一個字後面
            const base = hasU6 ? u6Dtexts(u6Show, unit.from, unit.to, u6Sns, unit.words.u6) : []
            const ins = labelled(base, unit, groups, hasU6, view.how)
            if (ins.length == 0) continue
            if (a > 0 && a < uToks.length && uToks[a - 1].last === uToks[a].first) return null
            if (a == 0) out.splice(0, 0, ...ins, ...(uToks.length ? [space()] : []))
            else out.splice(extEnd(uStream, uToks[a - 1].last) + 1, 0, space(), ...ins)
        }
    }
    return out
}

/**
 * 一處差異要放進去的 DText：有標籤 `[u6:字][u4,u5:字]`，沒有標籤 (差異不顯示 / 過濾掉) 就只有 u6 的字
 * @param {DText[]} base u6 的字 @param {import('./ubsUnits.es2023.js').UbsUnit} unit
 * @param {import('./ubsUnits.es2023.js').UbsGroup[] | null} groups @param {boolean} hasU6 @param {'click' | 'inline'} how
 * @returns {DText[]}
 */
function labelled(base, unit, groups, hasU6, how) {
    if (!groups) return base
    const [mine, ...others] = groups
    const tail = others.map(g => groupDt(g, how))
    if (!hasU6) return [bk(`[${mine.vers.join(',')}:無]`), ...tail]
    return [bk(`[${mine.vers.join(',')}:`), ...base, bk(']'), ...tail]
}
