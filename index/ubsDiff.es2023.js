/**
 * UBS 版本差異註記用的純函式 (docs/z261026a)：把「最新版 (UBS6)」與「UBS4」整節原文比對，只取有差的字。
 *
 * 輸入是 qp.php wid=0 那筆的 `word`：空白 / 換行分隔的字，新約有 `+ 韋式 + 聯式 +` 三個一組的標記，
 * 括號 `( )` 是編者標的 (韋式用 [ ])。比對時：`+` 不算字；韋式那段 (`wu == 'w'`) 不算，
 * 因為 UBS5 / UBS6 的節沒有韋式 / 聯式對照 (只剩單一文本)，不然整段韋式字都會被當成差異。
 */
import { parsing_bind_word_and_wid_and_wu_es2023 } from './parsing_bind_word_and_wid_and_wu_es2023.js'

/**
 * 同 ubsTokens，但每個字帶著它在 `word` 裡的詞索引 (wid)，畫面上要把差異標在對的字上才用得到
 * @param {string} word
 * @param {'u' | 'w'} [side]
 * @param {boolean} [keepPunct] `+.` 這種標記後面黏的標點 (切成不是字的一段) 接回前一個字；預設丟掉 (比對用，標點不算)，要畫在畫面上時才接回 (左欄新約原文，ubsDTexts)
 * @returns {{ t: string, wid: number }[]}
 */
export function ubsTokenInfos(word, side = 'u', keepPunct = false) {
    if (!word?.trim()) return []
    const skip = side == 'u' ? 'w' : 'u'
    /** @type {{ t: string, wid: number }[]} */
    const out = []
    let open = ''
    for (const a of parsing_bind_word_and_wid_and_wu_es2023(word)) {
        if (a.wu == skip) continue
        if (a.wid != null) {
            if (a.w != '+') { out.push({ t: open + a.w, wid: a.wid }); open = '' }
        } else if (/^[)\]]+$/.test(a.w)) { // `δώδεκα,)` 逗號把 `)` 切成不是字的一段，括號要接回前一個字
            if (out.length) out[out.length - 1].t += a.w
        } else if (/^[(\[]+$/.test(a.w)) open += a.w
        else if (keepPunct && !/[\p{L}\s+]/u.test(a.w) && out.length) out[out.length - 1].t += a.w
    }
    return out
}

/**
 * @param {string} word
 * @param {'u' | 'w'} [side] u = 聯式 (UBS) 那一條 (預設)，w = 韋式那一條；沒有 `+` 標記的字兩條都有
 * @returns {string[]}
 */
export function ubsTokens(word, side = 'u') {
    return ubsTokenInfos(word, side).map(a => a.t)
}

/**
 * @typedef {{ before: string, now: string[], old: string[], after: string }} UbsHunk
 * before / after 是前後各一個沒變的字 (給讀者找位置)；now 是新版的字，old 是舊版的字，其一可以是空 (新增 / 刪除)
 */

/**
 * 以字為單位的最長共同子序列，連續不同的地方成一個 hunk
 * @param {string} nowWord 新版 (最新) 的 wid=0 word
 * @param {string} oldWord 舊版 (UBS4) 的 wid=0 word
 * @returns {UbsHunk[]} 兩版相同就是空陣列
 */
export function diffHunks(nowWord, oldWord) {
    return diffTokens(ubsTokens(nowWord), ubsTokens(oldWord))
}

/**
 * 同 diffHunks，但直接比字陣列 (韋式 vs 聯式是同一節的兩條，用 `diffTokens(ubsTokens(w), ubsTokens(w, 'w'))`)
 * @param {string[]} a 新版 (now) @param {string[]} b 舊版 (old)
 * @returns {UbsHunk[]}
 */
export function diffTokens(a, b) {
    const n = a.length, m = b.length
    // lcs[i][j] = a[i..] 與 b[j..] 的最長共同子序列長度
    const lcs = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
    for (let i = n - 1; i >= 0; i--)
        for (let j = m - 1; j >= 0; j--)
            lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])

    /** @type {UbsHunk[]} */
    const hunks = []
    /** @type {UbsHunk | null} */
    let cur = null
    let i = 0, j = 0, prev = ''
    const close = (/** @type {string} */ next) => { if (cur) { cur.after = next; hunks.push(cur); cur = null } }
    while (i < n || j < m) {
        if (i < n && j < m && a[i] === b[j]) {
            close(a[i]); prev = a[i]; i++; j++
        } else {
            cur ??= { before: prev, now: [], old: [], after: '' }
            // 先走舊版多出來的 (刪除)，再走新版的，同一個 hunk 內的順序不影響呈現
            if (j < m && (i >= n || lcs[i][j + 1] >= lcs[i + 1][j])) cur.old.push(b[j++])
            else cur.now.push(a[i++])
        }
    }
    close('')
    return hunks
}

/** 哪一版改的：後端 qp.php 的 `ubs` 欄位 → 顯示名；ubs4 = 沒有差異 */
export const UBS_EDITION_NAME = { ubs5: 'UBS5', ubs6: 'UBS6' }

/** @param {string} t */
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

/**
 * 不同的字前後各帶一個沒變的字，不同的字粗體加底色
 * @param {string} before @param {string[]} ws @param {string} after
 */
const snippet = (before, ws, after) => `${esc(before)} <b>${ws.length ? esc(ws.join(' ')) : '（無）'}</b> ${esc(after)}`
const same = (/** @type {string} */ as) => `<span class="ubs-eq" title="${as}">＝</span>`

/**
 * 「列出所有差異」表格的一列：一筆差異 → 4 格 [韋式, UBS4, UBS5, UBS6] 的 html
 * (kind 的意思見 tools/gen_ubs_diff.mjs：w = x 韋式 / y UBS4；5 / 6 = x UBS4 / y UBS5 或 UBS6)
 * @param {'w'|'5'|'6'} kind @param {string} before @param {string} after @param {string[]} x @param {string[]} y
 * @returns {string[]}
 */
export function cellsOf(kind, before, after, x, y) {
    if (kind == 'w') return [snippet(before, x, after), snippet(before, y, after), same('與 UBS4 相同'), same('與 UBS4 相同')]
    if (kind == '5') return ['', snippet(before, x, after), snippet(before, y, after), same('與 UBS5 相同')]
    return ['', snippet(before, x, after), same('與 UBS4 相同'), snippet(before, y, after)]
}

/**
 * 各種類的筆數 (chip 的數字)，可只算某一卷
 * @param {Array<[number, number, number, 'w'|'5'|'6', ...any[]]>} rows
 * @param {number} [book] 0 / 沒給 = 全部書卷
 * @returns {{ all: number, w: number, 5: number, 6: number }}
 */
export function countKinds(rows, book = 0) {
    const n = { all: 0, w: 0, 5: 0, 6: 0 }
    for (const r of rows) if (!book || r[0] == book) { n.all++; n[r[3]]++ }
    return n
}

/**
 * 「列出所有差異」預設篩的書卷：正在讀的那一卷，它沒有任何差異 (或讀的不是新約) 就是 0 (全部書卷)
 * @param {Array<[number, ...any[]]>} rows @param {number} bookIndex ps.bookIndex
 * @returns {number}
 */
export function defaultBook(rows, bookIndex) {
    return rows.some(r => r[0] == bookIndex) ? bookIndex : 0
}
