/**
 * 分享按鈕 (docs/z261212c)：搜尋、原文字典對話框的標題列「分享｜MD」，經文反白按鈕列的第 3 列也用這裡的 copyShare
 * - 分享 = 純文字網址；MD = Markdown 連結 `[標籤](網址)`
 * - 網址前段沿用現在這頁 (shareBaseOf(location))
 */
import { shareBaseOf, buildShareUrl, toMarkdownLink, versionsForUrl } from './shareLink.es2023.js'
import { resolveVersions, verEntriesOf } from './hashQuery.es2023.js'
import { copy_text_to_clipboard } from './copy_text_to_clipboard_es2023.js'

/**
 * @typedef {{ label: string; ref: string; params: [string, string | null | undefined][] }} ShareSpec
 * label：Markdown 連結的文字；ref：經文位置；params：網址參數 (依序)
 */

/** @param {ShareSpec} spec */
export function shareUrlOf(spec) {
    return buildShareUrl(shareBaseOf(location), spec.ref, spec.params)
}

/**
 * 複製分享連結
 * @param {() => ShareSpec | null} getSpec 按下時才取 (取的是當下的狀態)
 * @param {boolean} asMd
 * @returns {Promise<boolean>}
 */
export function copyShare(getSpec, asMd) {
    return copy_text_to_clipboard(async () => {
        const spec = getSpec()
        if (spec == null) return ''
        const url = shareUrlOf(spec)
        return asMd ? toMarkdownLink(spec.label, url) : url
    })
}

/**
 * 譯本代碼 → 網址上的 ver= (能唯一對回的用繁體名稱，例 `和合本2010,ESV`；否則代碼)
 * @param {string[]} codes
 */
export function verParamOf(codes) {
    const abv = window.abvphp
    const entries = verEntriesOf(abv ? [abv.g_bibleversions, abv.g_bibleversionsGb] : [], ['fhlwh'])
    const nameOf = c => c == 'unv' ? '和合本' : (abv?.get_cname_from_book?.(c, false) || c)
    const codeOf = n => resolveVersions([n], 0, entries)[0]
    return versionsForUrl(codes, nameOf, codeOf)
}

/**
 * 標題列加「分享」「MD」兩顆 (已有就不再加)
 * @param {JQuery<HTMLElement>} dlg jQuery UI dialog 的內容 (dlg.parent() 是 .ui-dialog)
 * @param {(withVer: boolean, withPos: boolean) => ShareSpec | null} getSpec 參數 = 「譯本」「位置」勾選狀態 (沒有勾選框的都是 true)
 * @param {boolean} [toggles] 加「位置」「譯本」勾選框 (決定分享時要不要帶目前閱讀位置 / 譯本，記在 localStorage `fhlShareWithPos` / `fhlShareWithVer`，預設勾)
 */
export function addShareButtons(dlg, getSpec, toggles = false) {
    const bar$ = dlg.parent().find('.ui-dialog-titlebar').first()
    if (bar$.children('.dlg-share').length) return
    const checks = []
    /** @type {(key: string, text: string, title: string) => () => boolean} */
    const mkCheck = (key, text, title) => {
        const lab = $(`<label class="dlg-share-ver"><input type="checkbox"> ${text}</label>`).attr('title', title)
            .on('mousedown pointerdown click', e => e.stopPropagation())
        const input = lab.find('input')[0]
        input.checked = localStorage.getItem(key) != '0'
        input.addEventListener('change', () => localStorage.setItem(key, input.checked ? '1' : '0'))
        checks.push(lab[0])
        return () => input.checked
    }
    const withPos = toggles ? mkCheck('fhlShareWithPos', '位置', '分享時是否帶上目前閱讀的經文位置 (不勾：網址只有搜尋，對方的經文位置不動)') : () => true
    const withVer = toggles ? mkCheck('fhlShareWithVer', '譯本', '分享時是否帶上目前的譯本 (ver=)') : () => true
    const mk = (asMd, text, title) => $('<button type="button" class="dlg-share">').toggleClass('dlg-share-md', asMd).text(text).attr('title', title)
        .on('mousedown pointerdown', e => e.stopPropagation()) // 不要開始拖曳標題列
        .on('click', function (e) {
            e.stopPropagation()
            const b = this
            copyShare(() => getSpec(withVer(), withPos()), asMd).then(ok => {
                b.textContent = ok ? '✓' : '✗'
                setTimeout(() => { b.textContent = text }, 1200)
            })
        })
    const close$ = bar$.children('.ui-dialog-titlebar-close')
    const btns = [
        mk(false, '分享', '複製分享連結 (網址)：別人打開就看到一樣的'),
        mk(true, 'MD', '複製分享連結 (Markdown 格式 [標籤](網址))'),
    ]
    btns.unshift(...checks)
    if (close$.length) close$.before(btns); else bar$.append(btns)
}
