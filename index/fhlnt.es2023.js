/**
 * 新約原文 `fhlnt` (最新版，docs/z261112a P2)：qsb.php 的 UBS6 經文 (`gnt6`) 當底，
 * 嵌入 SN (gnt6_sn.json.gz 的 data) 與差異標籤 `[u6,w:字][u4,u5:字]` (同一個檔的 marks，P1)。
 *
 * 做法：在 HTML 字串上一次插好兩種東西，之後走 cvt_others 一般的流程 (換行、DOMParser、attach_sn_text)
 * - 每個字後面插 `<WG123>` (同 embedGnt6Sn)
 * - 每一處差異的開頭 / 結尾插一個私用區字元 (哨兵，U+E000 起，第 k 個 = slots[k])；
 *   attach_sn_text 之後 `expandFhlntLabels` 把哨兵換成標籤的 DText (格式同左欄 composeUbsDTexts，所以 dtexts_render、ubsFold、
 *   fhlUbsView 的設定都不用改)
 *
 * 退路 (一節一節判斷，`fhlntOfVerse`)：
 * - gnt6 這節的字與 gnt6_sn 的雜湊對不上 (信望愛改了字)、沒有資料 (gnt6_sn 沒載入) → 用新約原文1993 (離線 fhlwh) 的這節，
 *   照舊版最新版畫法 (UBS4 + UBS5 / UBS6 改過的字 + 標籤，composeUbsDTexts)，SN 才不會整節不見
 * - 離線資料也沒有 (還沒載入) → gnt6 原文照畫，沒有 SN、沒有標籤
 * - gnt6 這節沒有字 → 照畫 (空的)
 * 呼叫端要先 `await prepareCvtAsync(ver, records)` (cvt_others 是同步的)
 */
import { Gnt6Sn_json, gnt6Words, wordsKey, gnt6Units } from './gnt6Sn.es2023.js'
import { cleanUbs6Html } from './ubs6Text.es2023.js'
import { Bible_fhlwh_json } from './Bible_fhlwh_json.es2023.js'
import { ubsChapterAsync } from './UbsChapter.es2023.js'
import { visibleGroups } from './ubsUnits.es2023.js'
import { bk, groupDt } from './ubsDTexts.es2023.js'

/** @typedef {import('./DText.js').DText} DText */
/** @typedef {ReturnType<typeof gnt6Units>[number]} FhlntUnit */
/** @typedef {{ unit: FhlntUnit, role: 'open' | 'close' | 'insBefore' | 'insAfter' }} FhlntSlot 哨兵 k 代表的位置 */
/** @typedef {{ scope: 'off' | 'all' | 'w' | 'u', how: 'click' | 'inline' }} UbsView */

export const FHLNT = 'fhlnt'

const SENT0 = 0xE000
const RE_SENT = /[-]/
const RE_SENT_SPLIT = /([-])/

/** 標題 (書名、英文小標、出處) 整段拿掉：新約原文不顯示 (UBS6 譯本 gnt6 才顯示)，連後面的換行 @param {string} html */
export function stripHeadings(html) {
    return String(html ?? '').replace(/<h([1-6])\b[^>]*>[\s\S]*?<\/h\1\s*>\s*/gi, '')
}

/**
 * 在 gnt6 一節的 HTML 插入 SN 標記與差異哨兵 (純函式)
 * @param {string} html cleanUbs6Html + stripHeadings 之後
 * @param {import('./gnt6Sn.es2023.js').DGnt6SnRow | undefined} row gnt6_sn 這節
 * @param {import('./gnt6Sn.es2023.js').DGnt6Mark[] | undefined} marks gnt6_sn 這節的錨點 (沒有差異是 undefined)
 * @returns {{ html: string, slots: FhlntSlot[] } | null} 字對不上 (雜湊、SN 個數) 或沒有資料回 null
 */
export function embedFhlnt(html, row, marks) {
    const words = gnt6Words(html)
    if (row == null || words.length == 0) return null
    const ws = words.map(a => a.w)
    if (wordsKey(ws) !== row[3]) return null
    const sns = row[4].split(' ')
    if (sns.length !== words.length) return null

    /** @type {{ pos: number, ord: number, text: string }[]} ord：同一個位置時的先後 (開頭哨兵 → SN → 結尾哨兵) */
    const ins = []
    words.forEach((a, i) => { if (sns[i] !== '-') ins.push({ pos: a.end, ord: 0, text: `<WG${sns[i]}>` }) })
    /** @type {FhlntSlot[]} */
    const slots = []
    const slot = (/** @type {FhlntUnit} */ unit, /** @type {FhlntSlot['role']} */ role) => {
        slots.push({ unit, role })
        return String.fromCharCode(SENT0 + slots.length - 1)
    }
    // 字前面緊接的開括號 `[ὁ` `(υἱοῦ`、字 (含 SN) 後面緊接的關括號一起包進標籤裡
    const startOf = (/** @type {number} */ i) => {
        let p = words[i].end - words[i].w.length
        while (p > 0 && /[[(⟦]/.test(html[p - 1])) p--
        return p
    }
    const endOf = (/** @type {number} */ i) => {
        let q = words[i].end
        while (q < html.length && /[\])⟧]/.test(html[q])) q++
        return q
    }
    for (const u of gnt6Units(marks, ws)) {
        if (u.to > u.from) {
            ins.push({ pos: startOf(u.from), ord: -1, text: slot(u, 'open') })
            ins.push({ pos: endOf(u.to - 1), ord: 1, text: slot(u, 'close') })
        } else if (u.from < words.length) {
            ins.push({ pos: startOf(u.from), ord: -1, text: slot(u, 'insBefore') })
        } else {
            ins.push({ pos: endOf(words.length - 1), ord: 1, text: slot(u, 'insAfter') })
        }
    }
    ins.sort((a, b) => a.pos - b.pos || a.ord - b.ord)
    let out = '', from = 0
    for (const a of ins) { out += html.slice(from, a.pos) + a.text; from = a.pos }
    return { html: out + html.slice(from), slots }
}

/**
 * 哨兵換成標籤的 DText (純函式)。設定 off、或過濾後沒有差異的處，哨兵直接拿掉
 * @param {DText[]} dtexts attach_sn_text 之後
 * @param {FhlntSlot[]} slots
 * @param {UbsView} view getUbsView()
 * @returns {DText[]}
 */
export function expandFhlntLabels(dtexts, slots, view) {
    if (slots.length == 0) return dtexts
    const show = { w: view.scope == 'all' || view.scope == 'w', u: view.scope == 'all' || view.scope == 'u' }
    /** @param {FhlntSlot} s @returns {DText[]} */
    const labelsOf = s => {
        if (view.scope == 'off') return []
        // gnt6 的字跟後端 u6 的字對不上 (P1 的 bad)：字是 gnt6 的，u6 那組不宣稱別的版本跟它一樣
        const unit = s.unit.bad ? { ...s.unit, groups: [{ ...s.unit.groups[0], vers: /** @type {any} */ (['u6']) }, ...s.unit.groups.slice(1)] } : s.unit
        const gs = visibleGroups(/** @type {any} */ (unit), show)
        if (gs == null) return []
        const [mine, ...others] = gs
        const tail = others.map(g => groupDt(g, view.how))
        const v = mine.vers.join(',')
        if (s.role == 'open') return [bk(`[${v}:`)]
        if (s.role == 'close') return [bk(']'), ...tail]
        if (s.role == 'insBefore') return [bk(`[${v}:無]`), ...tail, { w: ' ' }]
        return [{ w: ' ' }, bk(`[${v}:無]`), ...tail]
    }
    /** @param {DText[]} arr @returns {DText[]} */
    const walk = arr => arr.flatMap(dt => {
        if (dt.children != null) return [{ ...dt, children: walk(dt.children) }]
        if (typeof dt.w !== 'string' || !RE_SENT.test(dt.w)) return [dt]
        /** @type {DText[]} */
        const out = []
        for (const part of dt.w.split(RE_SENT_SPLIT)) {
            if (part === '') continue
            if (RE_SENT.test(part)) { const s = slots[part.charCodeAt(0) - SENT0]; if (s) out.push(...labelsOf(s)); continue }
            out.push(/^\s+$/.test(part) ? { w: part } : { ...dt, w: part }) // 只有空白的那段不要帶 SN (不然會是一個空白的 sn-text)
        }
        return out
    })
    return walk(dtexts)
}

/** @type {Map<string, string> | null} */
let fhlwhByAddr = null
/** @type {any} */
let fhlwhSrc = null
/** 新約原文1993 (離線 fhlwh) 這一節，沒載入是 undefined @param {number} book @param {number} chap @param {number} sec */
function fhlwhTextOf(book, chap, sec) {
    const fc = Bible_fhlwh_json.s.filecontent
    if (fc == null) return undefined
    if (fhlwhSrc !== fc) { fhlwhSrc = fc; fhlwhByAddr = new Map(fc.data.map(r => [`${r[0]}:${r[1]}:${r[2]}`, r[3]])) }
    return fhlwhByAddr?.get(`${book}:${chap}:${sec}`)
}

/** 這節沒有字可畫 (空的、「併入上節」的 `a`) @param {string} raw */
function hasNoWords(raw) {
    const t = String(raw ?? '').trim()
    return t === 'a' || gnt6Words(stripHeadings(cleanUbs6Html(t))).length == 0
}

/**
 * 一節要怎麼畫
 * @param {[number, number, number, string]} rec [book, chap, sec, qsb gnt6 的 bible_text]
 * @returns {{ kind: 'fhlnt', html: string, slots: FhlntSlot[] } | { kind: 'fallback', text: string } | { kind: 'plain', html: string }}
 *   fhlnt = 正常；fallback = 用新約原文1993 這節 (text 是離線資料)；plain = gnt6 照畫 (沒 SN)
 */
export function fhlntOfVerse(rec) {
    const [book, chap, sec, raw] = rec
    const html = stripHeadings(cleanUbs6Html(raw))
    if (hasNoWords(raw)) return { kind: 'plain', html } // 這節沒有字、或「併入上節」的 a (VerseGrid 的 isMergedWithPrev 要看到原樣的 a)
    const r = embedFhlnt(html, Gnt6Sn_json.s.rowOf(book, chap, sec), Gnt6Sn_json.s.marksOf(book, chap, sec))
    if (r) return { kind: 'fhlnt', ...r }
    const text = fhlwhTextOf(book, chap, sec)
    return text ? { kind: 'fallback', text } : { kind: 'plain', html }
}

/**
 * cvt_others 之前要先載入的資料 (cvt_others 是同步的)。經文區、交互參照、搜尋結果共用
 * - gnt6：SN (gnt6_sn.json.gz)
 * - fhlnt：SN 與錨點；有要退回 1993 畫法的節，再載入離線新約原文與那幾章的最新版字 (UbsChapter)
 * @param {string} ver @param {[number, number, number, string][]} records
 */
export async function prepareCvtAsync(ver, records) {
    if (ver === 'gnt6') { await Gnt6Sn_json.s.loadAsync(); return }
    if (ver !== FHLNT) return
    await Gnt6Sn_json.s.loadAsync().catch(e => console.warn('gnt6_sn 載入失敗，新約原文退回新約原文1993', e))
    const fb = records.filter(r => fhlntOfVerse(r).kind != 'fhlnt' && !hasNoWords(r[3]))
    if (fb.length == 0) return
    await Bible_fhlwh_json.s.loadAsync()
    const chaps = [...new Set(fb.map(r => `${r[0]}:${r[1]}`))].map(k => k.split(':').map(Number))
    await Promise.all(chaps.map(([b, c]) => ubsChapterAsync(b, c)))
}
