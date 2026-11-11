/**
 * 原文分頁 (parsing top) 的 UBS / 韋式差異標籤：把 buildUnits 找出的一處一處差異，標在 u6 (最新版) 的字上 (docs/261031a)
 *
 * 原文區原本把 `+ 韋 + 聯 +` 三段都畫出來 (韋：…)(聯：…)。現在固定只畫 u6 那一條 (有 wid、可點 SN 的字都在)，
 * 韋式那一段的字與 `+` 拿掉；有差異的地方在 u6 的字前後加標籤：
 *   `[u6,w:λέγοντα][u4,u5:λέγοντες]`  內容相同的版本寫在同一個標籤，含 u6 的那一組就是原文的字本身
 * 點擊方式：其他版本的標籤先只寫版本名 `[u4,u5]`，點一下展開字；直接載入：一開始就展開。
 */
import { parsing_bind_word_and_wid_and_wu_es2023 } from './parsing_bind_word_and_wid_and_wu_es2023.js'
import { ubsTokenInfos } from './ubsDiff.es2023.js'
import { balanceBrackets, buildUnits, versionsOfVerse, visibleGroups } from './ubsUnits.es2023.js'

/** 版本名的白話，給標籤的 title */
export const UBS_VER_TITLE = { u4: 'UBS4 (聯合聖經公會第 4 版)', u5: 'UBS5 (第 5 版)', u6: 'UBS6 (第 6 版，最新)', w: '韋式 (Westcott–Hort)' }

/**
 * @param {Node[]} children `$(word2).toArray()`：每個原文字是 `span[wid]`，其餘是空白 / 標點 / br。已經加好 class sn-btn
 * @param {{ word: string, ubs?: string, ubs4Word?: string }} p 這節最新版的 word (qp.php 預設)、它是哪一版 (ubs4 / ubs5 / ubs6)、UBS4 的 word (只有 ubs5 / ubs6 的節才有)
 * @param {{ scope: 'off' | 'all' | 'w' | 'u', how: 'click' | 'inline' }} view 差異怎麼顯示 (UbsVersion.getUbsView)
 * @returns {Node[]} 新的 children
 */
export function applyUbsView(children, p, view) {
    const bound = parsing_bind_word_and_wid_and_wu_es2023(p.word)
    /** 不畫的字：`+` 與韋式那一段 */
    const hide = new Set(bound.filter(a => a.wid != null && (a.w == '+' || a.wu == 'w')).map(a => a.wid))
    const widOf = (/** @type {Node} */ n) => n.nodeType == 1 && /** @type {Element} */ (n).hasAttribute('wid') ? Number(/** @type {Element} */ (n).getAttribute('wid')) : null
    /** @type {Map<number, Element>} */
    const spanOfWid = new Map()
    for (const n of children) { const w = widOf(n); if (w != null) spanOfWid.set(w, /** @type {Element} */ (n)) }

    const infos = ubsTokenInfos(p.word, 'u')
    const spans = infos.map(a => spanOfWid.get(a.wid))
    if (spans.some(s => !s)) return children.filter(n => !hide.has(/** @type {number} */ (widOf(n)))) // 對不上 (不該發生)：只畫 u6

    // 本節沒有成對的括號 (跨節的 [[ ]]) 不畫
    const tokens = infos.map(a => a.t)
    const shown = balanceBrackets(tokens)
    shown.forEach((t, i) => { const s = /** @type {Element} */ (spans[i]); if (t != tokens[i] && s.textContent == tokens[i]) s.textContent = t })

    /** @type {Map<Node, Node[]>} */
    const before = new Map(), after = new Map()
    /** @type {Node[]} */
    const head = []
    const put = (/** @type {Map<Node, Node[]>} */ m, /** @type {Node} */ at, /** @type {Node} */ el) => { if (!m.has(at)) m.set(at, []); m.get(at)?.push(el) }

    const versions = view.scope == 'off' ? null : versionsOfVerse(p)
    if (versions) {
        const show = { w: view.scope == 'all' || view.scope == 'w', u: view.scope == 'all' || view.scope == 'u' }
        for (const unit of buildUnits(versions)) {
            const groups = visibleGroups(unit, show)
            if (!groups) continue
            const [mine, ...others] = groups
            const hasU6 = unit.to > unit.from
            /** @type {Node[]} */
            const tail = []
            if (hasU6) {
                put(before, /** @type {Element} */ (spans[unit.from]), mk('ubs-bk', `[${mine.vers.join(',')}:`))
                tail.push(mk('ubs-bk', ']'))
            } else { // u6 這裡沒有字 (別的版多了字)：寫「無」，放在前一個字後面
                tail.push(mk('ubs-bk', `[${mine.vers.join(',')}:無]`))
            }
            for (const g of others) tail.push(groupEl(g, view.how))
            if (hasU6) tail.forEach(el => put(after, /** @type {Element} */ (spans[unit.to - 1]), el))
            else if (unit.from > 0) tail.forEach(el => put(after, /** @type {Element} */ (spans[unit.from - 1]), el))
            else head.push(...tail)
        }
    }

    /** @type {Node[]} */
    const out = [...head]
    for (const n of children) {
        if (hide.has(/** @type {number} */ (widOf(n)))) continue
        out.push(...(before.get(n) ?? []), n, ...(after.get(n) ?? []))
    }
    return out
}

/** 標籤裡的一小段 (版本名、括號…)，原文分頁與左欄新約原文共用 @param {string} cls @param {string} text */
export function mk(cls, text) {
    const e = document.createElement('span')
    e.className = cls
    e.textContent = text
    return e
}

/**
 * u6 以外的一組：`[u4,u5:字]`，點擊方式先只寫 `[u4,u5]`
 * @param {import('./ubsUnits.es2023.js').UbsGroup} g @param {'click' | 'inline'} how
 */
export function groupEl(g, how) {
    const e = document.createElement('span')
    e.className = `ubs-g ${g.vers.includes('w') ? 'ubs-g-w' : 'ubs-g-u'}${how == 'click' ? ' ubs-fold' : ''}`
    e.dataset.vers = g.vers.join(',')
    e.title = g.vers.map(v => /** @type {any} */ (UBS_VER_TITLE)[v]).join('、') + (how == 'click' ? '：點一下展開 / 收合' : '')
    // 版本名、冒號、括號用介面字型 (希臘文字型會把 u / w 畫成 υ / ω)，只有 ubs-g-text 是原文字
    e.append(mk('ubs-g-name', `[${g.vers.join(',')}`), mk('ubs-g-colon', ':'), mk('ubs-g-text', g.text), mk('ubs-g-end', ']'))
    return e
}
