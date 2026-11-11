/**
 * 新約原文：把韋式 (w)、UBS4 (u4)、UBS5 (u5)、UBS6 (u6) 一節的四條字陣列逐字對齊，分成一處一處的差異 (docs/261031a)。
 * 純函式，不碰 DOM、網路；畫面在 parsing_render_top.es2023.js。
 *
 * 做法 (規則見文件「規則」一節)：
 * 1. 比對用的 key：NFC、小寫、不含標點；**括號要比**，重音氣息也要比。括號包住好幾個字的 `(υἱοῦ θεοῦ)` 整段當一個詞。
 * 2. 本節沒有成對的括號 (跨節的 `[[ ]]`) 先拿掉，不畫也不比 (`balanceBrackets`)。
 * 3. 以 u6 為底，把 u4、u5、w 各自對齊上去 (編輯距離，換字算同一欄，所以 λυπηθέντας / λυπηθέντες 在同一欄)。
 * 4. 逐欄看四版內容怎麼分組；連續有差異、分組相容 (相同，或一邊把另一邊再細分) 的欄成一處。
 * 5. 某字搬了位置 (甲處某版有、另一版沒有，乙處剛好反過來)，甲到乙合成一處 (可6:22、雅2:3、猶1:5…)。
 */

import { ubsTokens } from './ubsDiff.es2023.js'

/** 四個版本。順序也是標籤裡沒有 u6 的各組的排列順序 */
export const UBS_VERSIONS = /** @type {const} */ (['u4', 'u5', 'u6', 'w'])
/** @typedef {'u4' | 'u5' | 'u6' | 'w'} UbsVer */

/**
 * 沒有配到對的括號拿掉 (跨節的 `[[ ]]`：開在這節、關在別節)，成對的留著。逐字元掃，不分 ( 和 [
 * @param {string[]} tokens 括號可以黏在字的前後
 * @returns {string[]} 字的個數不變
 */
export function balanceBrackets(tokens) {
    /** @type {{ t: number, c: number }[]} */
    const open = []
    /** @type {Set<string>} 要拿掉的 `字序:字元序` */
    const drop = new Set()
    tokens.forEach((tk, t) => {
        for (let c = 0; c < tk.length; c++) {
            const ch = tk[c]
            if (ch == '(' || ch == '[') open.push({ t, c })
            else if (ch == ')' || ch == ']') { if (open.length) open.pop(); else drop.add(`${t}:${c}`) }
        }
    })
    for (const o of open) drop.add(`${o.t}:${o.c}`)
    if (drop.size == 0) return tokens
    return tokens.map((tk, t) => [...tk].filter((_, c) => !drop.has(`${t}:${c}`)).join(''))
}

/** 比對用的 key：不比標點與大小寫，比重音、氣息與括號 (NFC 會把 oxia 與 tonos 合成同一個) @param {string} t */
export const keyOf = t => t.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}()[\] ]/gu, '')

/** @typedef {{ raw: string, key: string, from: number, to: number }} Atom from / to = 這個詞在字陣列裡的範圍 [from, to) */

/**
 * 括號包住好幾個字的合成一個詞 (括號已經成對)
 * @param {string[]} tokens
 * @returns {Atom[]}
 */
export function toAtoms(tokens) {
    /** @type {Atom[]} */
    const out = []
    let from = -1, depth = 0
    const fin = (/** @type {number} */ to) => {
        const raw = tokens.slice(from, to).join(' ')
        out.push({ raw, key: keyOf(raw), from, to })
        from = -1; depth = 0
    }
    tokens.forEach((t, i) => {
        const o = (t.match(/[([]/g) ?? []).length, c = (t.match(/[)\]]/g) ?? []).length
        if (from >= 0) { depth += o - c; if (depth <= 0) fin(i + 1); return }
        if (o > c) { from = i; depth = o - c; return }
        from = i; fin(i + 1)
    })
    if (from >= 0) fin(tokens.length)
    return out
}

/** @param {string} a @param {string} b */
function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
    for (let j = 0; j <= b.length; j++) d[0][j] = j
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    return d[a.length][b.length]
}
const GAP = 0.7
/** 換字的代價：字越像越便宜，最貴 1.3 (比一刪一增 1.4 便宜一點點，所以完全不像的字也會被當成換字) @param {string} a @param {string} b */
const sub = (a, b) => a === b ? 0 : Math.min(1.3, 1.3 * lev(a, b) / Math.max(a.length, b.length))

/**
 * 把 other 對齊到 base 上
 * @param {Atom[]} base @param {Atom[]} other
 * @returns {{ at: (Atom | null)[], ins: Atom[][] }} at[i] = 對到 base[i] 的字 (沒有就是 null，表示這版少了)、ins[i] = 插在 base[i] 前面 (i = n 是最後面) 的字
 */
function align(base, other) {
    const n = base.length, m = other.length
    const D = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
    for (let i = 1; i <= n; i++) D[i][0] = i * GAP
    for (let j = 1; j <= m; j++) D[0][j] = j * GAP
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
        D[i][j] = Math.min(D[i - 1][j - 1] + sub(base[i - 1].key, other[j - 1].key), D[i - 1][j] + GAP, D[i][j - 1] + GAP)
    /** @type {(Atom | null)[]} */
    const at = Array(n).fill(null)
    /** @type {Atom[][]} */
    const ins = Array.from({ length: n + 1 }, () => [])
    let i = n, j = m
    while (i > 0 || j > 0) {
        if (i > 0 && j > 0 && Math.abs(D[i][j] - (D[i - 1][j - 1] + sub(base[i - 1].key, other[j - 1].key))) < 1e-9) { at[i - 1] = other[j - 1]; i--; j-- }
        else if (i > 0 && Math.abs(D[i][j] - (D[i - 1][j] + GAP)) < 1e-9) { i-- }
        else { ins[i].unshift(other[j - 1]); j-- }
    }
    return { at, ins }
}

/** @typedef {Record<UbsVer, Atom[]>} Cont 一欄 / 一處裡，各版的詞 */

/** 這一欄四版怎麼分組：`u4,u5 | u6 | w` @param {Cont} cont */
const partOf = cont => {
    /** @type {Map<string, string[]>} */
    const m = new Map()
    for (const v of UBS_VERSIONS) {
        const k = cont[v].map(a => a.key).join(' ')
        if (!m.has(k)) m.set(k, [])
        m.get(k)?.push(v)
    }
    return [...m.values()].map(g => g.join(',')).sort().join(' | ')
}
const blocks = (/** @type {string} */ p) => p.split(' | ').map(s => new Set(s.split(',')))
/** p 把 q 再細分 (p 的每一組都落在 q 的某一組裡) */
const refines = (/** @type {string} */ p, /** @type {string} */ q) => blocks(p).every(b => blocks(q).some(c => [...b].every(x => c.has(x))))
/** 這幾個詞裡出現過的字 (拿掉括號) @param {Atom[]} arr */
const wordsOf = arr => new Set(arr.flatMap(a => a.key.replace(/[()[\]]/g, '').split(' ')).filter(Boolean))

/**
 * @typedef {object} UbsUnit 一處差異
 * @property {number} from u6 字陣列裡這一處的範圍 [from, to)；to == from 是 u6 沒有字 (別的版多了字)，插在 from 前面
 * @property {number} to
 * @property {Record<UbsVer, string[]>} words 各版的字 (已拿掉不成對的括號)，空陣列 = 該版沒有字
 * @property {UbsGroup[]} groups 內容相同的版本寫在一起；含 u6 的那一組在最前面，其餘依 u4、u5、w
 * @property {string} cat 文件的 A~G 類
 */
/** @typedef {{ vers: UbsVer[], words: string[], text: string }} UbsGroup text = 空時是「無」 */

/**
 * 四版逐字對齊，分成一處一處的差異
 * @param {Record<UbsVer, string[]>} tokens 各版的字 (`ubsTokens`)，u6 是底
 * @returns {UbsUnit[]} 四版都一樣就是空陣列
 */
export function buildUnits(tokens) {
    const bal = /** @type {Record<UbsVer, string[]>} */ (Object.fromEntries(UBS_VERSIONS.map(v => [v, balanceBrackets(tokens[v])])))
    const at = /** @type {Record<UbsVer, Atom[]>} */ (Object.fromEntries(UBS_VERSIONS.map(v => [v, toAtoms(bal[v])])))
    const base = at.u6, n = base.length
    const al = { u4: align(base, at.u4), u5: align(base, at.u5), w: align(base, at.w) }
    /** @type {{ c: Cont, u6: number }[]} u6 = 這一欄之前有幾個 u6 詞 */
    const cols = []
    for (let k = 0; k <= n; k++) {
        cols.push({ u6: k, c: { u6: [], u4: al.u4.ins[k], u5: al.u5.ins[k], w: al.w.ins[k] } })
        if (k < n) cols.push({
            u6: k, c: { u6: [base[k]], u4: al.u4.at[k] ? [/** @type {Atom} */ (al.u4.at[k])] : [], u5: al.u5.at[k] ? [/** @type {Atom} */ (al.u5.at[k])] : [], w: al.w.at[k] ? [/** @type {Atom} */ (al.w.at[k])] : [] },
        })
    }
    // 第 1 步：連續有差異、分組相容的欄成一處
    /** @type {{ r: [number, number], last: string }[]} */
    const spans = []
    /** @type {{ r: [number, number], last: string } | null} */
    let cur = null
    let gap = 0
    cols.forEach((col, idx) => {
        if (UBS_VERSIONS.every(v => col.c[v].length == 0)) return
        const P = partOf(col.c)
        if (!P.includes('|')) { if (cur) gap++; return } // 四版相同的欄，把前後隔開
        if (cur && gap == 0 && (refines(P, cur.last) || refines(cur.last, P))) { cur.r[1] = idx; cur.last = P }
        else { cur = { r: [idx, idx], last: P }; spans.push(cur) }
        gap = 0
    })
    /** @type {[number, number][]} */
    let rng = spans.map(x => x.r)
    const contOf = (/** @type {number} */ a, /** @type {number} */ b) => /** @type {Cont} */ (Object.fromEntries(UBS_VERSIONS.map(v => [v, cols.slice(a, b + 1).flatMap(c => c.c[v])])))
    // 第 2 步：搬位置
    let again = true
    while (again) {
        again = false
        outer: for (let i = 0; i < rng.length; i++) for (let j = i + 1; j < rng.length; j++) {
            const ci = contOf(...rng[i]), cj = contOf(...rng[j])
            for (const a of UBS_VERSIONS) for (const b of UBS_VERSIONS) {
                if (a == b) continue
                const wi = wordsOf(ci[a]), wi2 = wordsOf(ci[b]), wj = wordsOf(cj[a]), wj2 = wordsOf(cj[b])
                for (const x of wi) if (!wi2.has(x) && wj2.has(x) && !wj.has(x)) {
                    rng.splice(i, j - i + 1, [rng[i][0], rng[j][1]]); again = true; break outer
                }
            }
        }
    }
    return rng.map(([a, b]) => {
        const cont = contOf(a, b)
        const u6s = cont.u6
        const from = u6s.length ? u6s[0].from : (cols[a].u6 > 0 ? base[cols[a].u6 - 1].to : 0)
        const to = u6s.length ? u6s[u6s.length - 1].to : from
        const words = /** @type {Record<UbsVer, string[]>} */ (Object.fromEntries(UBS_VERSIONS.map(v => [v, cont[v].map(x => x.raw)])))
        const groups = groupVersions(cont, words)
        return { from, to, words, groups, cat: catOf(groups) }
    })
}

/** @param {Cont} cont @param {Record<UbsVer, string[]>} words @returns {UbsGroup[]} */
function groupVersions(cont, words) {
    /** @type {Map<string, UbsGroup>} */
    const m = new Map()
    for (const v of ['u6', 'u4', 'u5', 'w']) { // 含 u6 的那一組最前面
        const k = cont[/** @type {UbsVer} */ (v)].map(a => a.key).join(' ')
        const g = m.get(k)
        if (g) g.vers.push(/** @type {UbsVer} */ (v))
        else m.set(k, { vers: [/** @type {UbsVer} */ (v)], words: words[/** @type {UbsVer} */ (v)], text: textOf(words[/** @type {UbsVer} */ (v)]) })
    }
    for (const g of m.values()) g.vers.sort((a, b) => UBS_VERSIONS_SHOW.indexOf(a) - UBS_VERSIONS_SHOW.indexOf(b))
    return [...m.values()]
}
/** 標籤裡版本名的順序：u6 u4 u5 w */
const UBS_VERSIONS_SHOW = ['u6', 'u4', 'u5', 'w']
/** @param {string[]} ws */
const textOf = ws => ws.length ? ws.join(' ') : '無'

/**
 * 文件的 A~G 類 (只用在測試與說明；畫面不分類)
 * @param {UbsGroup[]} groups
 */
function catOf(groups) {
    const of = (/** @type {UbsVer} */ v) => groups.findIndex(g => g.vers.includes(v))
    const u4 = of('u4'), u5 = of('u5'), u6 = of('u6'), w = of('w')
    if (u4 == u5 && u5 == u6) return w == u4 ? '-' : 'G'
    if (u4 == u5 && u6 != u4) return w == u4 ? 'B' : w == u6 ? 'C' : 'A'
    if (u5 == u6 && u4 != u5) return w == u4 ? 'D' : w == u5 ? 'E' : 'F'
    return '?'
}

/**
 * 設定 3 / 4 的過濾：關掉的版本從標籤拿掉 (u6 永遠在)；拿掉後只剩一組 = 全部都和 u6 一樣，這一處不顯示
 * @param {UbsUnit} unit
 * @param {{ w: boolean, u: boolean }} show w = 顯示韋式的差異、u = 顯示 UBS4 / UBS5 的差異
 * @returns {UbsGroup[] | null} 不顯示是 null
 */
export function visibleGroups(unit, show) {
    const keep = (/** @type {UbsVer} */ v) => v == 'u6' || (v == 'w' ? show.w : show.u)
    const gs = unit.groups.map(g => ({ ...g, vers: g.vers.filter(keep) })).filter(g => g.vers.length > 0)
    return gs.length > 1 ? gs : null
}

/**
 * 一節的四個版本 (字陣列)：u6 是最新版 (qp.php 預設)、w 與 u4 在 UBS4 那份有 `+ 韋 + 聯 +` 標記的字裡
 * - ubs4 的節：四版都在 `word` 裡 (沒有標記的字 w = u4，u5 = u6 = u4)
 * - ubs5 的節 (天主教書信)：u5 = u6；ubs6 的節 (可、徒、啟)：u5 = u4；w、u4 在 `ubs4Word` (disubs5=1)
 * @param {{ ubs?: string, word: string, ubs4Word?: string }} p
 * @returns {Record<UbsVer, string[]> | null} 沒有 UBS4 那份 (沒抓到) 時是 null
 */
export function versionsOfVerse(p) {
    const tokensOf = ubsTokens
    const latest = tokensOf(p.word, 'u')
    if (!p.ubs || p.ubs == 'ubs4') return { w: tokensOf(p.word, 'w'), u4: latest, u5: latest, u6: latest }
    if (!p.ubs4Word) return null
    const u4 = tokensOf(p.ubs4Word, 'u')
    return { w: tokensOf(p.ubs4Word, 'w'), u4, u5: p.ubs == 'ubs5' ? latest : u4, u6: latest }
}
