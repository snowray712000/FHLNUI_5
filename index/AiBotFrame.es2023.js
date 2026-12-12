/**
 * 右側「AI助手」分頁：把信望愛 AI 聖經助手 (https://sai.fhl.net/bible_bot/) 以 iframe 嵌入 (docs/z261212b)。
 * 和手機 app 的 webkit 嵌入同一個網頁，不直接呼叫背後的 API。
 *
 * iframe 從 DOM 拿掉再放回會重新載入、對話就沒了，所以 iframe 常駐在 #fhlInfo 底下
 * (放在 #fhlInfoContent 之外，其它分頁清空內容時不受影響)，切走時只是隱藏。
 */
import { TPPageState } from './TPPageState.es2023.js'
import { BookRegistry } from './BookRegistry.es2023.js'

export const AI_BOT_URL = 'https://sai.fhl.net/bible_bot/'
export const AI_BOT_TAB_ID = 'fhlAiBot'

/** @type {HTMLIFrameElement|null} */
let frame = null
let loaded = false
let timer = 0

/**
 * 把目前讀的位置傳給助手 (postMessage)。注意：bible_bot 目前沒有 message 監聽 (2026-12-12 查 bundle)，
 * 這邊先送，等助手端加上就會生效。格式見 docs/z261212b。
 * targetOrigin 固定為助手的網域，不用 '*'。
 */
export function postContextToAiBot() {
    if (!frame || !loaded || frame.hidden) return
    const ps = TPPageState.s
    const book = ps.bookIndex
    const msg = {
        type: 'fhl:context',
        v: 1,
        book, chap: ps.chap, sec: ps.sec ?? null,
        bookName: BookRegistry.nameFull(book, ps.gb == 1),
        versions: [].concat(ps.version ?? []),
    }
    frame.contentWindow?.postMessage(msg, new URL(AI_BOT_URL).origin)
}
function scheduleContext() {
    clearTimeout(timer)
    timer = setTimeout(postContextToAiBot, 300)
}

function ensureFrame() {
    if (frame?.isConnected) return frame
    const host = document.getElementById('fhlInfo')
    if (host == null) return null
    frame = document.createElement('iframe')
    frame.className = 'aibot-frame'
    frame.title = '信望愛 AI 聖經助手'
    frame.src = AI_BOT_URL
    frame.allow = 'clipboard-write; clipboard-read'
    frame.referrerPolicy = 'strict-origin-when-cross-origin'
    frame.hidden = true
    frame.addEventListener('load', () => { loaded = true; scheduleContext() })
    $(document).on('go', scheduleContext)
    host.append(frame)
    return frame
}

/** 切到 AI助手 分頁。第一次才建立 iframe (才下載) */
export function showAiBot() {
    const f = ensureFrame()
    if (f) f.hidden = false
    scheduleContext()
}

/** 切到其它分頁：隱藏但不移除，對話保留 */
export function hideAiBot() {
    if (frame) frame.hidden = true
}
