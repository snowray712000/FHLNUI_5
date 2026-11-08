/**
 * 新約原文解析 (qp.php) 的 UBS 版本與「版本差異註記」 (docs/z261026a)
 *
 * 後端 qp.php 預設回最新 (UBS6，沒改的節沿用 UBS5 / UBS4)，加 `disubs5=1` 回 UBS4；回應的 `ubs` 欄位 (ubs4 / ubs5 / ubs6)
 * 是這一節的原文取自哪一版。原文分頁固定顯示最新版，UBS4 與最新版有差的節 (約 200 節) 才多抓一次 UBS4 (韋式與 UBS4 的字在那份)，
 * 有差異的地方標出別的版本怎麼寫 (docs/261031a)，使用者不必每節切換。離線的「新約原文」(bible_fhlwh.json.gz) 與它的 SN 仍是 UBS4，所以即時 SN 小視窗固定用 UBS4。
 */

/** qp.php 的查詢字串片段：UBS4 要 `disubs5=1`，最新版是後端預設 (什麼都不加) @param {'ubs4' | 'latest'} which */
export function qpUbsQuery(which) {
    return which === 'ubs4' ? '&disubs5=1' : ''
}

// ---- 原文分頁的「差異標籤」設定 (docs/261031a)：差異顯示什麼、怎麼顯示 ----
const KEY_VIEW = 'fhlUbsView'

/** 顯示哪些差異：off = 不顯示 (只有 UBS6 的字)、all = 全部、w = 只有韋式的差異、u = 只有 UBS4 / UBS5 的差異 */
export const UBS_SCOPES = /** @type {const} */ (['off', 'all', 'w', 'u'])
export const UBS_SCOPE_LABEL = { off: '不顯示差異', all: '全部差異', w: '只韋式差異', u: '只 UBS 差異' }
/** 怎麼顯示：inline = 直接載入 (一開始就展開)、click = 點擊展開 */
export const UBS_HOWS = /** @type {const} */ (['inline', 'click'])
export const UBS_HOW_LABEL = { inline: '直接載入', click: '點擊展開' }

/** @typedef {{ scope: 'off' | 'all' | 'w' | 'u', how: 'click' | 'inline' }} UbsView */

/** @returns {UbsView} 預設全部差異、直接載入 (原本原文區就一直把韋式 / 聯式都畫出來) */
export function getUbsView() {
    try {
        const o = JSON.parse(localStorage.getItem(KEY_VIEW) ?? '{}')
        return {
            scope: UBS_SCOPES.includes(o?.scope) ? o.scope : 'all',
            how: UBS_HOWS.includes(o?.how) ? o.how : 'inline',
        }
    } catch { return { scope: 'all', how: 'inline' } }
}

/** @param {Partial<UbsView>} v 只改有給的 */
export function setUbsView(v) {
    try {
        const cur = { ...getUbsView(), ...v }
        cur.scope == 'all' && cur.how == 'inline' ? localStorage.removeItem(KEY_VIEW) : localStorage.setItem(KEY_VIEW, JSON.stringify(cur))
    } catch { /* 不記也能用 */ }
}
