import { BaseJson } from './BaseJson.es2023.js'

/**
 * UBS6 (qsb.php `gnt6`) 經文的 SN (docs/z261111a)
 *
 * gnt6 沒有 SN，信望愛也還沒有 UBS6 的 SN 版。`npm run gen:gnt6sn` (tools/gen_gnt6_sn.mjs) 把 gnt6 的每個字
 * 對到已經有 SN 的字 (離線新約原文 UBS4 那一條；UBS5 / UBS6 改過的 180 節用 qp-nui.php 的逐字分析)，
 * 只存「第幾個字 → SN」，不存經文 (經文仍即時抓 qsb.php)。
 *
 * 每節存字數與字的雜湊：信望愛之後改了這一節的字，雜湊對不上，這一節就不嵌 SN (不會嵌錯字)。
 *
 * 純函式 (gnt6Words / embedGnt6Sn / wordsKey) 給產生腳本與執行時共用，切字規則必須一樣。
 */

/**
 * @typedef {[number, number, number, string, string] | [number, number, number, string, string, string, string]} DGnt6SnRow
 * [book, chap, sec, 雜湊, SN 串] (+ [u6 雜湊, u6 SN 串]：UBS5 / UBS6 的節，左欄新約原文 composeUbsDTexts 的最新版字用)
 * SN 串以空白隔開，`-` = 這個字沒有 SN
 * @typedef {[number, number, string, [string, string][], 1?]} DGnt6Mark 差異標籤的一處 (docs/z261112a P1)：
 *   [gnt6 字陣列的 from, to (to == from = gnt6 這裡沒有字，標籤插在 from 前面), u6 那組的版本 `u6,w`,
 *    其他組 [[版本 `u4,u5`, 字 (`無` = 沒有字)], …], 1 = gnt6 的字跟後端 u6 的字對不上 (後端資料不一致)]
 * @typedef {[number, number, number, DGnt6Mark[]]} DGnt6MarksRow [book, chap, sec, 這節的每一處]
 * @typedef {{ col: string[], gen: string, src: any, data: DGnt6SnRow[], marks?: DGnt6MarksRow[] }} DGnt6SnJson
 */

/**
 * 字：字母 (含重音等組合符號)，後面可接省略號 (`δι’`、`παρ᾽`)，SN 標在省略號後面 (同離線新約原文)。
 * 字裡的 `[ ]` 是 UBS 不確定的字母 (`κρ[αυγ]άζοντα`、`πιστεύ[σ]ητε`、`ἐάν[περ]`、`[ἀπο]λάβῃ`)，算同一個字；
 * 字頭的 `[` 只有字裡有 `]`、字尾的 `]` 只有字裡有 `[` 才算 (`[λόγοις]` 是 `λόγοις`)
 */
const RE_WORD = /\[?[\p{L}\p{M}](?:[\p{L}\p{M}\[\]]*[\p{L}\p{M}\]])?[’᾽ʼ']?/gu
/** @param {string} w @returns {[string, number]} 字、開頭去掉幾個字元 */
function trimWord(w) {
    let lead = 0
    if (w.startsWith('[') && !w.includes(']')) { w = w.slice(1); lead = 1 }
    if (w.endsWith(']') && !w.includes('[')) w = w.replace(/\]+$/, '')
    if (w.startsWith('[') && w.endsWith(']') && w.indexOf(']') == w.length - 1) { w = w.slice(1, -1); lead++ }
    return [w, lead]
}

/** 比對用：去掉重音氣號、小寫、ς → σ、只留字母 @param {string} w */
export function normWord(w) {
    return w.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ').replace(/[^\p{L}]/gu, '')
}

/**
 * gnt6 一節 (cleanUbs6Html 之後) 的字與它在字串中結束的位置。標籤 `<…>` 本身與標題 `<h1>…</h1>` ~ `<h6>` 裡的字 (小標、英文出處) 不算
 * @param {string} html
 * @returns {{ w: string, end: number }[]}
 */
export function gnt6Words(html) {
    /** @type {{ w: string, end: number }[]} */
    const out = []
    const s = String(html ?? '')
    // 先找出不算的區段：標題整段、其它標籤
    /** @type {[number, number][]} */
    const skips = []
    for (const m of s.matchAll(/<h([1-6])\b[^>]*>[\s\S]*?<\/h\1\s*>|<[^>]*>/gi)) skips.push([m.index, m.index + m[0].length])
    let k = 0
    let from = 0
    const scan = (/** @type {number} */ a, /** @type {number} */ b) => {
        const part = s.slice(a, b)
        for (const m of part.matchAll(RE_WORD)) {
            const [w, lead] = trimWord(m[0])
            if (/\p{L}/u.test(w)) out.push({ w, end: a + m.index + lead + w.length })
        }
    }
    for (; k < skips.length; k++) {
        scan(from, skips[k][0])
        from = skips[k][1]
    }
    scan(from, s.length)
    return out
}

/** FNV-1a 32 bit，base36 @param {string} s */
function hash36(s) {
    let h = 0x811c9dc5
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i)
        h = Math.imul(h, 0x01000193) >>> 0
    }
    return h.toString(36)
}

/** 一串字的雜湊 (字數也在裡面) @param {string[]} words */
export function wordsKey(words) {
    return `${words.length}.${hash36(words.map(normWord).join(' '))}`
}

/**
 * 把 SN 嵌回 gnt6 的一節：每個字後面加 `<WG123>` (格式同離線新約原文，後面走一樣的 sn-text 流程)
 * @param {string} html cleanUbs6Html 之後
 * @param {DGnt6SnRow | undefined} row
 * @returns {string} 對不上 (沒有資料、字變了) 就原樣傳回
 */
export function embedGnt6Sn(html, row) {
    if (row == null) return html
    const words = gnt6Words(html)
    if (wordsKey(words.map(a => a.w)) !== row[3]) return html
    const sns = row[4].split(' ')
    if (sns.length !== words.length) return html
    let out = ''
    let from = 0
    words.forEach((a, i) => {
        out += html.slice(from, a.end)
        if (sns[i] !== '-') out += `<WG${sns[i]}>`
        from = a.end
    })
    return out + html.slice(from)
}

/**
 * 左欄新約原文最新版 (u6) 的字的 SN：`u6Words` 是 composeUbsDTexts 從 qp-nui 的 word 切出來的字 (ubsTokenInfos(word, 'u', true))
 * @param {DGnt6SnRow | undefined} row
 * @param {string[]} u6Words
 * @returns {(string | null)[] | null} 每個字的 SN (沒有的是 null)；對不上回 null
 */
export function u6SnsOf(row, u6Words) {
    if (row == null || row.length < 7) return null
    if (wordsKey(u6Words) !== row[5]) return null
    const sns = /** @type {string} */ (row[6]).split(' ')
    if (sns.length !== u6Words.length) return null
    return sns.map(a => a === '-' ? null : a)
}

/**
 * 差異標籤錨點 → 跟 ubsUnits 的 UbsUnit 同形狀 (from / to / groups)，可以直接給 visibleGroups 過濾、照左欄的畫法畫標籤。
 * from / to 是 gnt6Words 的字索引 (不是 u6 的)；u6 那組的字取自 gnt6 本身
 * @param {DGnt6Mark[] | undefined} marks 這一節的錨點 (marksOf)
 * @param {string[]} words 這一節 gnt6 的字 (gnt6Words(...).map(a => a.w))；呼叫端要先確認雜湊 (DGnt6SnRow[3]) 對得上
 * @returns {{ from: number, to: number, groups: import('./ubsUnits.es2023.js').UbsGroup[], bad: boolean }[]}
 */
export function gnt6Units(marks, words) {
    if (!marks) return []
    const splitVers = (/** @type {string} */ s) => /** @type {import('./ubsUnits.es2023.js').UbsVer[]} */ (s.split(','))
    return marks.map(([from, to, mine, others, bad]) => {
        const ws = words.slice(from, to)
        return {
            from, to, bad: bad === 1,
            groups: [
                { vers: splitVers(mine), words: ws, text: ws.length ? ws.join(' ') : '無' },
                ...others.map(([v, text]) => ({ vers: splitVers(v), words: text === '無' ? [] : text.split(' '), text })),
            ],
        }
    })
}

export class Gnt6Sn_json extends BaseJson {
    /** @type {Gnt6Sn_json} */
    static get s() { return BaseJson._getInstance(Gnt6Sn_json) }
    get path_json() { return './index/gnt6_sn.json.gz' }
    /** @type {DGnt6SnJson | null} */
    get filecontent() { return super._filecontent }

    /** @type {Map<string, DGnt6SnRow> | null} */
    #byAddr = null
    /**
     * 同步取一節 (要先 await loadAsync；沒載入回 undefined)
     * @param {number} book @param {number} chap @param {number} sec
     * @returns {DGnt6SnRow | undefined}
     */
    rowOf(book, chap, sec) {
        const fc = this.filecontent
        if (fc == null) return undefined
        if (this.#byAddr == null) this.#byAddr = new Map(fc.data.map(r => [`${r[0]}:${r[1]}:${r[2]}`, r]))
        return this.#byAddr.get(`${book}:${chap}:${sec}`)
    }

    /** @type {Map<string, DGnt6Mark[]> | null} */
    #marksByAddr = null
    /**
     * 同步取一節的差異標籤錨點 (docs/z261112a P1；要先 await loadAsync)。沒有差異、沒載入都是 undefined
     * @param {number} book @param {number} chap @param {number} sec
     * @returns {DGnt6Mark[] | undefined}
     */
    marksOf(book, chap, sec) {
        const fc = this.filecontent
        if (fc == null) return undefined
        if (this.#marksByAddr == null) this.#marksByAddr = new Map((fc.marks ?? []).map(r => [`${r[0]}:${r[1]}:${r[2]}`, r[3]]))
        return this.#marksByAddr.get(`${book}:${chap}:${sec}`)
    }
}
