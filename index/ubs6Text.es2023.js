import { BibleConstant } from './BibleConstant.es2023.js'
import { cvt_ref_to_chinese } from './tsks/cvt_ref_to_chinese.js'

/**
 * UBS6 (qsb.php `gnt6`) 經文的整理 (docs/z261026b)
 * - `<css style="font-style: italic; -bmc-usfm-tag: em;">…</span>`：標籤開頭是 css、結尾是 span，DOMParser 看不懂；
 *   換成 `<span class="usfm-em">`，樣式走 css 變數 (fhl.css `--usfm-em-style`)。沒有 `-bmc-usfm-tag` 的就只留文字
 * - 字面的 `\r\n` (反斜線 r 反斜線 n，太 1:23) 當成換行
 * - `<br/>` 後面再接一個換行 (`<br/>\r\n`)：cvt_others 會把換行也當成 br，變成兩行，所以 br 後面的換行拿掉
 * - 小標 `<h3><i>(#Mt 3:1-12; Luke 3:1-9, 15-17|)</i></h3>` 是英文書名的交互參照：splitUbsRefs 轉成跟串珠一樣的 ref
 */

/**
 * @param {string} html
 * @returns {string}
 */
export function cleanUbs6Html(html) {
    return String(html ?? '')
        .replace(/\\r\\n|\\n/g, '\n') // 太 1:23 的資料是字面的 `\r\n` (反斜線)，當成真的換行
        .replace(/<css\s+style="([^"]*)">([\s\S]*?)<\/span>/gi, (_, style, inner) => {
            const tag = /-bmc-usfm-tag:\s*([\w-]+)/.exec(style)?.[1]
            return tag ? `<span class="usfm-${tag}">${inner}</span>` : inner
        })
        .replace(/(<br\s*\/?>)[ \t]*\r?\n/gi, '$1')
}

const normName = (/** @type {string} */ s) => s.replace(/[\s.]+/g, '').toLowerCase()

/** @type {Map<string, string> | undefined} 英文書名 (Matthew / Matt / Mt / Mark / Mr / 1 Cor / First Corinthians…) → cvt_ref_to_chinese 認得的縮寫 (Mt / Mr / 1Co…) */
let nameToShort
function nameTable() {
    if (nameToShort) return nameToShort
    nameToShort = new Map()
    const { ENGLISH_BOOK_SHORT_ABBREVIATIONS: shorts, ENGLISH_BOOK_ABBREVIATIONS: abbrs, ENGLISH_BOOK_NAMES: names } = BibleConstant
    for (let i = 0; i < shorts.length; i++) {
        const spelled = names[i]?.replace(/^First /, '1 ').replace(/^Second /, '2 ').replace(/^Third /, '3 ')
        for (const n of [shorts[i], abbrs[i], names[i], spelled]) if (n) nameToShort.set(normName(n), shorts[i])
    }
    return nameToShort
}

/**
 * `Mark 1:12-13; Luke 4:1-13` → `Mr 1:12-13; Lu 4:1-13` (書名換成串珠轉中文用的縮寫；認不得的、沒有書名的 `2:1` 原樣保留)
 * @param {string} inner
 * @returns {string}
 */
export function ubsRefToShortEnglish(inner) {
    const table = nameTable()
    return inner.split(';').map(clause => {
        const m = /^\s*(\d?\s*[A-Za-z][A-Za-z.]*)\s*(\d.*)$/.exec(clause)
        const short = m && table.get(normName(m[1]))
        return short ? `${short} ${m[2].trim()}` : clause.trim()
    }).join('; ')
}

/**
 * 把 DText 裡的 `#…|` 切出來，變成 isRef。顯示跟串珠一樣 (ps.tsk_show_mode：0 英文原樣 / 1 中文縮寫 / 2 中文全名)，
 * refDescription 一律中文縮寫 (英文書名會解析錯，同串珠)，點下去走一般交互參照
 * @param {import('./DText.js').DText[]} dtexts
 * @param {{isgb: boolean, showMode: number}} opt
 * @returns {import('./DText.js').DText[]}
 */
export function splitUbsRefs(dtexts, { isgb, showMode }) {
    const re = /** @type {import('./DText.js').DText[]} */ ([])
    for (const dt of dtexts) {
        if (dt.w == null || dt.children != null || !/#[^|]+\|/.test(dt.w)) { re.push(dt); continue }
        let last = 0
        const push = (/** @type {string} */ w, /** @type {object} */ extra) => { if (w !== '' || extra) re.push({ ...structuredClone(dt), w, ...extra }) }
        for (const m of dt.w.matchAll(/#([^|]+)\|/g)) {
            push(dt.w.slice(last, m.index), null)
            const inner = m[1].trim()
            const short = ubsRefToShortEnglish(inner)
            const zh = cvt_ref_to_chinese(short, isgb, false)
            push(showMode == 0 ? inner : showMode == 2 ? cvt_ref_to_chinese(short, isgb, true) : zh, { isRef: 1, refDescription: zh })
            last = m.index + m[0].length
        }
        push(dt.w.slice(last), null)
    }
    return re
}
