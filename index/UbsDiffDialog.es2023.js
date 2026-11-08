import { DialogHtml } from './DialogHtml.es2023.js'
import { Ubs_diff_json } from './Ubs_diff_json.es2023.js'
import { BibleConstant } from './BibleConstant.es2023.js'
import { TPPageState } from './TPPageState.es2023.js'
import { gbText } from './gbText.es2023.js'
import { cellsOf, countKinds, defaultBook } from './ubsDiff.es2023.js'
import { queryReferenceAndShowAtDialogAsync } from './queryReferenceAndShowAtDialogAsync.es2023.js'

/** 新約節數 (比例用) */
const NT_VERSES = 7957

/** @type {DialogHtml | null} */
let dlgOpen = null

/** @param {string} t */
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

/**
 * 列出所有差異的對話框：經文位置 | 韋式 | UBS4 | UBS5 | UBS6，打開時捲到目前讀的書卷附近
 * @returns {Promise<void>}
 */
export async function showUbsDiffDialogAsync() {
    const t = (/** @type {string} */ s) => gbText(s, TPPageState.s.gb)
    const j = Ubs_diff_json.s
    await j.loadAsync()
    const data = j.filecontent
    dlgOpen?.dlg?.dialog('close')
    const dlgHtml = dlgOpen = new DialogHtml()
    if (!data) {
        dlgHtml.showDialog({ html: `<div>${t('差異清單載入失敗，請稍後再試。')}</div>`, width: 360, getTitle: () => t('UBS 版本差異清單'), registerEventWhenShowed: () => { } })
        return
    }

    const ps = TPPageState.s
    const abbr = ps.gb == 1 ? BibleConstant.CHINESE_BOOK_ABBREVIATIONS_GB : BibleConstant.CHINESE_BOOK_ABBREVIATIONS
    const verses = { w: new Set(), 5: new Set(), 6: new Set() }
    for (const r of data.rows) verses[r[3]].add(`${r[0]}:${r[1]}:${r[2]}`)
    const pct = n => (n * 100 / NT_VERSES).toFixed(n * 100 / NT_VERSES < 10 ? 1 : 0)
    const sum = k => `${verses[k].size} 節 (${pct(verses[k].size)}%)`

    const body = data.rows.map(([b, c, s, kind, before, after, x, y]) => {
        const cells = cellsOf(kind, before, after, x, y)
        return `<tr data-k="${kind}" data-b="${b}"><td class="ubs-ref"><a href="#" data-b="${b}" data-c="${c}" data-s="${s}">${esc(abbr[b - 1])}${c}:${s}</a></td>` +
            cells.map(a => `<td class="greek-char">${a}</td>`).join('') + '</tr>'
    }).join('')
    const book0 = defaultBook(data.rows, ps.bookIndex)
    const names = ps.gb == 1 ? BibleConstant.CHINESE_BOOK_NAMES_GB : BibleConstant.CHINESE_BOOK_NAMES
    const booksWith = [...new Set(data.rows.map(r => r[0]))].sort((a, b) => a - b)
    const bookOpts = `<option value="0">${t('全部書卷')} (${data.rows.length})</option>` +
        booksWith.map(b => `<option value="${b}"${b == book0 ? ' selected' : ''}>${esc(names[b - 1])} (${countKinds(data.rows, b).all})</option>`).join('')
    const chip = (/** @type {string} */ k, /** @type {string} */ label) => `<button type="button" class="btn btn-sm btn-outline-secondary ubs-chip${k == '' ? ' active' : ''}" data-f="${k}"><span>${label}</span> <span class="ubs-n"></span></button>`
    const html = `<div class="ubs-dlg">
        <div class="ubs-sum">${t('新約共')} ${NT_VERSES} ${t('節')}：${t('韋式與 UBS4 不同')} <b>${sum('w')}</b>；${t('UBS5 改了')} <b>${sum('5')}</b>；${t('UBS6 改了')} <b>${sum('6')}</b>。
            ${t('其餘的節 UBS4、UBS5、UBS6 都一樣。')}</div>
        <div class="ubs-filters"><select class="ubs-book form-select form-select-sm" title="${t('只看某一卷書；預設是正在讀的那一卷')}">${bookOpts}</select>
            <span class="ubs-chips">${chip('', t('全部'))}${chip('w', t('韋式'))}${chip('5', 'UBS5')}${chip('6', 'UBS6')}</span></div>
        <div class="ubs-scroll"><table class="ubs-tbl">
            <thead><tr><th>${t('經文')}</th><th>${t('韋式')}</th><th>UBS4</th><th>UBS5</th><th>UBS6</th></tr></thead>
            <tbody>${body}</tbody></table></div>
        <div class="ubs-note-foot">${t('粗體是不一樣的字，前後各一個字是為了找位置；＝ 表示與左邊相同。點經文位置可預覽、前往。')}</div></div>`

    dlgHtml.showDialog({
        sizeKey: 'ubsdiff',
        html,
        width: Math.min(window.innerWidth - 16, 980),
        height: Math.round(window.innerHeight * 0.85),
        maxHeight: window.innerHeight - 16,
        position: { my: 'center', at: 'center', of: window, collision: 'fit' },
        getTitle: () => t('UBS 版本差異清單'),
        registerEventWhenShowed: dlg => {
            dlg.on('dialogclose', () => { if (dlgOpen == dlgHtml) dlgOpen = null })
            // 篩選：書卷 (下拉) × 種類 (chip)；chip 的數字是這一卷的筆數，沒有的種類停用
            let kind = ''
            const rowsEl = [...dlg.find('.ubs-tbl tbody tr')]
            const apply = () => {
                const book = +(dlg.find('.ubs-book').val() ?? 0)
                for (const r of rowsEl) r.hidden = !((!book || +r.dataset.b == book) && (kind == '' || r.dataset.k == kind))
                const n = countKinds(data.rows, book)
                dlg.find('.ubs-chip').each((_, el) => {
                    const k = el.dataset.f ?? ''
                    const c = k == '' ? n.all : n[/** @type {'w'|'5'|'6'} */ (k)]
                    el.querySelector('.ubs-n').textContent = `${c} ${t('處')}`
                    el.disabled = c == 0
                })
                dlg.find('.ubs-scroll')[0].scrollTop = 0
            }
            dlg.on('click', '.ubs-chip', e => {
                kind = e.currentTarget.dataset.f ?? ''
                dlg.find('.ubs-chip').removeClass('active')
                $(e.currentTarget).addClass('active')
                apply()
            })
            dlg.on('change', '.ubs-book', () => {
                // 這一卷沒有目前選的種類就改回全部，不然是空表
                const n = countKinds(data.rows, +(dlg.find('.ubs-book').val() ?? 0))
                if (kind != '' && n[/** @type {'w'|'5'|'6'} */ (kind)] == 0) { kind = ''; dlg.find('.ubs-chip').removeClass('active').first().addClass('active') }
                apply()
            })
            apply()
            dlg.on('click', '.ubs-ref a', e => {
                e.preventDefault()
                const a = e.currentTarget.dataset
                queryReferenceAndShowAtDialogAsync({ addrs: [{ book: +a.b, chap: +a.c, verse: +a.s }], event: /** @type {any} */ (e.originalEvent ?? e) })
            })
        },
    })
}
