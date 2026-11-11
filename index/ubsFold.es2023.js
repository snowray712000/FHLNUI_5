/**
 * 「點擊展開」的差異標籤 (`.ubs-fold`)：點一下展開 / 收合那一組的字 (docs/261031a)。
 * 原文分頁和左欄新約原文都有這種標籤，所以在 document 上綁一次，不用各自綁。import 就會綁 (只綁一次)
 */
const FLAG = '__fhlUbsFoldBound'
if (typeof document !== 'undefined' && !(/** @type {any} */ (window))[FLAG]) {
    /** @type {any} */ (window)[FLAG] = true
    document.addEventListener('click', ev => {
        const t = /** @type {Element | null} */ (ev.target)?.closest?.('.ubs-fold')
        if (!t) return
        t.classList.toggle('ubs-open')
        ev.stopPropagation() // 不要順便選到那一節 / 點到 SN
    }, true)
}
