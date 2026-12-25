/**
 * 「照片」預覽對話框 (docs/z261225b)：經文地名 / 事物旁的相機按鈕 → 在頁面內看縮圖、說明，點縮圖看大圖；
 * 標題列「位置」「譯本」勾選框 + 分享｜MD (`?obj=1275`、看大圖時再加 `&pic=973_1`)
 * - 同時只開一個 (再點別的相機就換掉內容的那一個)
 * - 資料是上游 object/sd.php 的網頁 (objectPage.es2023.js)；讀不到時留「在信望愛開啟」連結
 */
import { DialogHtml, contentFontK } from './DialogHtml.es2023.js'
import { el } from './auDom.es2023.js'
import { fetchTextAsync } from './fetchAsync.es2023.js'
import { gbText } from './gbText.es2023.js'
import { TPPageState } from './TPPageState.es2023.js'
import { hashTailOfPs } from './PassageState.es2023.js'
import { addShareButtons, verParamOf } from './shareButtons.es2023.js'
import { queryDictionaryAndShowAtDialogAsync } from './queryDictionaryAndShowAtDialogAsync.es2023.js'
import { parseObjectPage, objectPagePath, objectPageUrl, objectName, allMedia } from './objectPage.es2023.js'

/** @typedef {import('./objectPage.es2023.js').ObjPage} ObjPage */

/** 開著的那一個 @type {{ close: () => void } | null} */
let current = null

/** @type {Map<string, ObjPage>} 看過的物件 (含繁簡) */
const cache = new Map()

/** @param {number} id @param {number} gb @returns {Promise<ObjPage|null>} */
async function loadAsync(id, gb) {
    const key = `${gb == 1 ? 1 : 0}:${id}`
    if (cache.has(key)) return cache.get(key)
    const page = parseObjectPage(await fetchTextAsync(objectPagePath(id, gb), { timeout: 20000 }))
    if (page) cache.set(key, page)
    return page
}

const t = s => gbText(s, TPPageState.s.gb)

/** 新分頁連結 */
const extLink = (href, text, attrs = {}) => el('a', { href, target: '_blank', rel: 'noopener noreferrer', ...attrs }, text)

/** 寬的環景圖：滑鼠按著左右拖 (手指本來就能捲) @param {HTMLElement} box */
function dragToPan(box) {
    let from = null
    box.addEventListener('pointerdown', e => {
        if (e.pointerType != 'mouse' || e.button != 0) return
        from = { x: e.clientX, left: box.scrollLeft }
        box.setPointerCapture(e.pointerId)
        e.preventDefault() // 不要變成拖圖片
    })
    box.addEventListener('pointermove', e => { if (from) box.scrollLeft = from.left - (e.clientX - from.x) })
    for (const type of ['pointerup', 'pointercancel']) box.addEventListener(type, () => { from = null })
}

/**
 * @param {{ id: number; pic?: string | null }} req pic：直接看那一張大圖
 */
export function showObjectDialog({ id, pic = null }) {
    current?.close()
    const gb = TPPageState.s.gb
    const dlgHtml = new DialogHtml()
    /** @type {ObjPage | null} */
    let page = null
    /** 正在看的大圖 key；null = 縮圖清單 */
    let viewing = null
    let closed = false
    /** 清單捲到哪 (看完大圖回來) */
    let listTop = 0

    dlgHtml.showDialog({
        html: '<div class="obj-dlg" tabindex="-1"></div>',
        sizeKey: 'obj',
        width: Math.min(window.innerWidth - 16, 640 * contentFontK()),
        height: Math.min(window.innerHeight - 16, Math.max(420, window.innerHeight * 0.8)),
        getTitle: () => t('照片'),
        registerEventWhenShowed: dlg => {
            const root = dlg.find('.obj-dlg')[0] ?? dlg[0]
            const me = { close: () => { if (!closed) dlg.dialog('close') } }
            current = me
            dlg.on('dialogclose', () => { closed = true; if (current === me) current = null })

            addShareButtons(dlg, (withVer, withPos) => {
                const media = page && viewing != null ? allMedia(page).find(a => a.m.key == viewing) : null
                const name = page ? objectName(page) : `#${id}`
                const desc = media ? (media.rec.desc || media.rec.place).replace(/\s+/g, ' ').slice(0, 30) : ''
                return {
                    label: `${t('照片')}：${name}${desc ? ` (${desc})` : ''}`,
                    ref: withPos ? hashTailOfPs() : '',
                    params: [['obj', String(id)], ['pic', viewing], ['ver', withVer ? verParamOf(TPPageState.s.version) : null]],
                }
            }, true)

            dlg.parent().on('keydown', e => {
                if (viewing == null || e.target.matches('input, textarea, select')) return
                if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return // Alt / ⌘ + 方向鍵是瀏覽器的上一頁、下一頁
                if (e.key == 'ArrowLeft') step(-1)
                else if (e.key == 'ArrowRight') step(1)
                else return
                e.preventDefault()
            })

            load()

            async function load() {
                root.replaceChildren(el('p', { class: 'obj-msg', text: t('載入中…') }))
                try {
                    page = await loadAsync(id, gb)
                } catch (ex) {
                    console.error(ex)
                    if (!closed) fail(`${t('讀取失敗')} (${ex.message})`, true)
                    return
                }
                if (closed) return
                if (page == null) return fail(`${t('查不到這筆資料')} (#${id})`, false)
                dlg.dialog('option', 'title', `${t('照片')}：${objectName(page)}`)
                if (pic != null && allMedia(page).some(a => a.m.key == pic)) viewing = pic
                render()
            }

            /** @param {string} msg @param {boolean} canRetry */
            function fail(msg, canRetry) {
                root.replaceChildren(el('p', { class: 'obj-msg', text: msg }),
                    el('p', { class: 'obj-msg' },
                        canRetry ? el('button', { type: 'button', class: 'obj-btn', text: t('重試'), onclick: load }) : null,
                        ' ', extLink(objectPageUrl(id, gb), t('在信望愛開啟') + ' ↗')))
            }

            function render() {
                // 資料慢慢回來時，使用者可能已經在搜尋框打字或開了字典：焦點原本在這個對話框 (或沒有) 才拿
                const active = document.activeElement
                const isMine = active == null || active == document.body || dlg.parent()[0].contains(active)
                if (viewing == null) renderList(); else renderViewer()
                if (isMine) root.focus({ preventScroll: true }) // 方向鍵、Esc 要焦點在對話框裡
            }

            function open(key) {
                if (viewing == null) listTop = root.querySelector('.obj-list')?.scrollTop ?? 0
                viewing = key
                render()
            }
            function back() {
                viewing = null
                render()
                const list = root.querySelector('.obj-list')
                if (list) list.scrollTop = listTop
            }
            function step(d) {
                const all = allMedia(page)
                const i = all.findIndex(a => a.m.key == viewing)
                const next = all[i + d]
                if (next) open(next.m.key)
            }

            /** 欄位值的一段 */
            function segNode(seg) {
                if (seg.obj != null) return el('a', { href: objectPageUrl(seg.obj, gb), class: 'obj-ref', text: seg.text, onclick: e => { e.preventDefault(); showObjectDialog({ id: seg.obj }) } })
                if (seg.sn != null) return el('a', {
                    href: '#', class: 'obj-ref', title: t('原文字典'), text: (seg.sn.isOld ? 'H' : 'G') + seg.sn.sn,
                    onclick: e => { e.preventDefault(); queryDictionaryAndShowAtDialogAsync({ sn: seg.sn.sn, isOld: seg.sn.isOld ? 1 : 0 }) },
                })
                if (seg.href != null) return extLink(seg.href, seg.text)
                return document.createTextNode(seg.text)
            }

            function renderList() {
                const total = allMedia(page).length
                const n = page.names
                const names = [...new Set([n.cuv, n.cunp, n.tcv, n.modern, page.en].filter(a => a != ''))].join('　')
                root.replaceChildren(el('div', { class: 'obj-list' },
                    el('p', { class: 'obj-names', text: names }),
                    el('dl', { class: 'obj-fields' }, ...page.fields.flatMap(f => [
                        el('dt', { text: f.label }),
                        el('dd', {}, ...f.segs.flatMap((s, i) => [i > 0 && (s.obj != null || s.sn != null || s.href != null) && ' ', segNode(s)])),
                    ])),
                    el('p', { class: 'obj-src' }, total == 0 && !page.records.some(r => r.videos) ? t('這一項沒有照片。') + ' ' : '', extLink(objectPageUrl(id, gb), t('在信望愛開啟') + ' ↗')),
                    ...page.records.filter(r => r.media.length || r.videos).map(rec => el('section', { class: 'obj-rec' },
                        captionOf(rec),
                        rec.videos ? el('div', {}, extLink(objectPageUrl(id, gb), `${t('影片')} ${rec.videos} ${t('段')}：${t('在信望愛開啟')} ↗`)) : null,
                        el('div', { class: 'obj-thumbs' }, ...rec.media.map(m => el('button', {
                            type: 'button', class: 'obj-thumb', 'data-type': m.type, title: rec.desc || rec.place, onclick: () => open(m.key),
                        },
                        el('img', { src: m.thumb, alt: rec.desc || rec.place || objectName(page), loading: 'lazy' }),
                        m.type == 'img' ? null : el('span', { class: 'obj-badge', text: t('環景') })))))),
                ))
            }

            /** 一筆紀錄的說明、位置、提供者 */
            function captionOf(rec) {
                const meta = [rec.place, rec.provider && `${t('提供')}：${rec.provider}`, rec.date].filter(Boolean).join('　')
                return el('div', { class: 'obj-cap' },
                    rec.desc ? el('div', { class: 'obj-desc', text: rec.desc }) : null,
                    rec.note ? el('div', { class: 'obj-desc', text: rec.note }) : null,
                    el('div', { class: 'obj-meta' }, meta, rec.map ? ' ' : null, rec.map ? extLink(rec.map, t('地圖') + ' ↗') : null))
            }

            function renderViewer() {
                const all = allMedia(page)
                const i = all.findIndex(a => a.m.key == viewing)
                const { m, rec } = all[i]
                const isPano = m.type != 'img'
                // 原圖常有幾 MB：先放縮圖，原圖下載好再換
                const img = el('img', { src: m.thumb, alt: rec.desc || rec.place || objectName(page), class: 'obj-loading' })
                const note = el('span', { class: 'obj-note', text: t('載入原圖…') })
                const full = new Image()
                full.onload = () => { img.src = m.full; img.classList.remove('obj-loading'); note.remove() }
                full.onerror = () => { note.textContent = t('原圖讀取失敗') }
                full.src = m.full

                const nav = (d, text, title) => el('button', { type: 'button', class: 'obj-btn', title: t(title), text, disabled: !all[i + d], onclick: () => step(d) })
                const stage = el('div', { class: isPano ? 'obj-stage obj-pano' : 'obj-stage' }, img)
                if (isPano) dragToPan(stage)
                root.replaceChildren(
                    el('div', { class: 'obj-bar' },
                        el('button', { type: 'button', class: 'obj-btn', text: `← ${t('全部')}`, onclick: back }),
                        nav(-1, '‹', '上一張'),
                        el('span', { text: `${i + 1} / ${all.length}` }),
                        nav(1, '›', '下一張'),
                        isPano ? el('span', { class: 'obj-note', text: t('左右拖曳看全景') }) : null,
                        note,
                        el('span', { class: 'obj-links' },
                            m.viewer ? extLink(m.viewer, t('360°檢視') + ' ↗') : null,
                            extLink(m.full, t('原圖') + ' ↗'),
                            extLink(objectPageUrl(id, gb), t('在信望愛開啟') + ' ↗'))),
                    stage,
                    captionOf(rec))
            }
        },
    })
}
