import { el } from './auDom.es2023.js'
import { historyLabel } from './viewHistoryLabel.es2023.js'
import { TPPageState } from './TPPageState.es2023.js'
import { ViewHistoryData } from './ViewHistoryData_es2023.js'
import { displayOrder } from './viewHistoryPins.es2023.js'

/**
 * 長按讀經區右上角的 ← → (#viewHistoryButton) 跳出歷史記錄清單，不用開左側面板就能點。
 * 滑鼠右鍵也一樣。點清單的一項 = 點左側歷史記錄的同一項 (直接觸發那個 li 的 click，跳轉邏輯只有一份)。
 * 點空白處、Esc、捲動別處、縮放視窗都會收掉。
 */

/** 長按幾毫秒算數；手指 / 滑鼠移動超過幾 px 就當作不是長按 */
const LONG_PRESS_MS = 500, LONG_PRESS_MOVE = 8

/** @type {{ pop: HTMLElement, close: () => void } | null} */
let current = null

export function closeViewHistoryPopup() {
    current?.close()
}

/**
 * @param {HTMLElement} anchor 浮在它下方、右緣對齊
 */
export function showViewHistoryPopup(anchor) {
    closeViewHistoryPopup()

    const { datas, idx: curIdx } = ViewHistoryData.s
    const gb = TPPageState.s.gb == 1
    const rows = displayOrder(datas).map(({ item: a, idx }) => {
        const cls = 'vh-pop-item' + (idx == curIdx ? ' current' : '') + (a.pin ? ' pinned' : '')
        // 左側清單的 li 一直都在 DOM 裡 (面板收起來也有)，直接觸發它，跳轉 / 釘選邏輯就只有一份 (ViewHistory.init)
        const $li = () => $(`#viewHistory li[didx="${idx}"]`).first()
        return el('div', { class: cls },
            el('button', {
                type: 'button', class: 'vh-pop-go', title: idx == curIdx ? '目前這一筆' : '',
                onclick: () => { close(); $li().trigger('click') },
            }, historyLabel(a, gb)), // 多段那一筆：active 那段加粗 + 節號 (docs/z261121c)
            el('button', {
                type: 'button', class: 'vh-pop-pin', title: a.pin ? '拔掉釘選' : (a.segs?.length ? '釘住這一組經文' : '釘住這一章') + ' (換節仍會更新，不會被擠掉、也不被清除)',
                onclick: () => {
                    $li().find('.vh-pin').trigger('click') // 釘 / 拔掉，左側清單也跟著重畫
                    const top = pop.scrollTop
                    showViewHistoryPopup(anchor) // 釘住的排前面，順序變了，重畫並留在原來捲到的位置
                    if (current) current.pop.scrollTop = top
                },
            }, '📌'))
    })
    if (rows.length == 0) return

    const pop = el('div', {
        class: 'vh-pop', role: 'menu',
        onpointerdown: e => e.stopPropagation(), // 不被「點空白收掉」吃掉
    }, ...rows)
    document.body.append(pop)
    place()
    pop.querySelector('.current')?.scrollIntoView({ block: 'nearest' }) // 重畫時外面會再設回原來的捲動位置

    const onDown = e => { if (!pop.contains(e.target)) close() }
    const onKey = e => { if (e.key == 'Escape') close() }
    const onScroll = e => { if (!pop.contains(e.target)) close() }
    // 開啟這一下的 pointer 事件還在傳，晚一點再掛，免得自己被收掉
    const t = setTimeout(() => {
        document.addEventListener('pointerdown', onDown, true)
        document.addEventListener('keydown', onKey, true)
        document.addEventListener('scroll', onScroll, true)
        window.addEventListener('resize', close)
    }, 0)

    function close() {
        clearTimeout(t)
        document.removeEventListener('pointerdown', onDown, true)
        document.removeEventListener('keydown', onKey, true)
        document.removeEventListener('scroll', onScroll, true)
        window.removeEventListener('resize', close)
        pop.remove()
        if (current?.pop == pop) current = null
    }
    current = { pop, close }

    function place() {
        const GAP = 4, M = 8
        const r = anchor.getBoundingClientRect()
        const top = r.bottom + GAP
        pop.style.maxHeight = Math.max(120, window.innerHeight - top - M) + 'px'
        const w = pop.offsetWidth
        const left = Math.min(Math.max(M, r.right - w), window.innerWidth - w - M)
        pop.style.left = left + 'px'
        pop.style.top = top + 'px'
    }
}

/**
 * 讓 button 長按 (或右鍵) 就跳出歷史清單。長按放開後那一下 click 會被吃掉，不會連帶變成 ← / →。
 * @param {HTMLElement} button
 */
export function bindViewHistoryLongPress(button) {
    let suppressClick = false
    let timer = 0
    let pointerId = -1, x0 = 0, y0 = 0

    const cancel = () => {
        clearTimeout(timer)
        button.removeEventListener('pointermove', onMove)
        button.removeEventListener('pointerup', cancel)
        button.removeEventListener('pointercancel', cancel)
    }
    const onMove = (/** @type {PointerEvent} */ e) => {
        if (e.pointerId == pointerId && Math.hypot(e.clientX - x0, e.clientY - y0) > LONG_PRESS_MOVE) cancel()
    }
    button.addEventListener('pointerdown', e => {
        if (e.pointerType == 'mouse' && e.button != 0) return
        suppressClick = false
        cancel()
        pointerId = e.pointerId; x0 = e.clientX; y0 = e.clientY
        timer = setTimeout(() => {
            cancel()
            suppressClick = true
            try { navigator.vibrate?.(30) } catch { /* 不支援就算了 */ }
            showViewHistoryPopup(button)
        }, LONG_PRESS_MS)
        button.addEventListener('pointermove', onMove)
        button.addEventListener('pointerup', cancel)
        button.addEventListener('pointercancel', cancel)
    })
    // capture：比 ← / → 自己的 click 早，吃掉長按放開後的那一下
    button.addEventListener('click', e => {
        if (!suppressClick) return
        suppressClick = false
        e.stopPropagation()
        e.preventDefault()
    }, true)
    // 右鍵 / 觸控長按的系統選單不要跳，改跳歷史清單 (長按已開了就不重開)
    button.addEventListener('contextmenu', e => {
        e.preventDefault()
        if (!suppressClick) showViewHistoryPopup(button)
    })
}
