import { DialogHtml, contentFontK } from './DialogHtml.es2023.js'
import { canonVersions, apoVersionsOf } from './lectureVersions.es2023.js'
import { SearchSession } from './SearchSession_es2023.js'
import { Search_suggestFilter } from './Search_suggestFilter_es2023.js'
import { TPPageState } from './TPPageState.es2023.js'
import { BibleConstantHelper } from './BibleConstantHelper.es2023.js'
import { gbText } from './gbText.es2023.js'
import { queryDictionaryAndShowAtDialogAsync } from './queryDictionaryAndShowAtDialogAsync.es2023.js'
import { SN_Act_Color } from './SN_Act_Color.es2023.js'
import { copy_text_to_clipboard } from './copy_text_to_clipboard_es2023.js'
import { greekLooseRegexSource } from './greekToFhlCode.es2023.js'
import { hebLooseRegexSource, isHebrewKeyword } from './hebCode.es2023.js'
import { cvt_others } from './cvt_others.js'
import { prepareCvtAsync } from './fhlnt.es2023.js'
import { renderVerseGrid, renderVerseGridHeader, effectiveLayout, labelTemplate, readLabelW, addLabelHandle, isMergedWithPrev, extendVerseLabel, mergedPlaceholderDTexts } from './VerseGrid.es2023.js'
import { ColWidth } from './ColWidth.es2023.js'
import { SnFilter } from './SnFilter.es2023.js'
import { queryFootsAsync } from './queryFootsAsync.js'
import { showFootPopupAsync } from './showFootPopupAsync.es2023.js'
import { queryReferenceAndShowAtDialogAsync } from './queryReferenceAndShowAtDialogAsync.es2023.js'
import { showFloatBar } from './RefChooseBar.es2023.js'
import { bindIntroHelp } from './IntroHelp.es2023.js'
import { bindScopeButton, scopeButtonHtml, currentScopeLabel } from './SearchScopeDialog.es2023.js'
import { readScope, scopeBooks, scopeGroups, checkedWithImplicit } from './SearchScope.es2023.js'
import { BookRegistry } from './BookRegistry.es2023.js'
import { searchBookGroups } from './searchBookGroups.es2023.js'
import { corpusOfVersion, isExternalVerse, SEARCH_CORPORA } from './searchCorpora.es2023.js'
import { isApoVersion } from './qsubAsync.es2023.js'
import { gotoAddress } from './gotoAddress.es2023.js'
import { addShareButtons, verParamOf } from './shareButtons.es2023.js'
import { hashTailOfPs } from './PassageState.es2023.js'

/**
 * @typedef {import('./SearchSession_es2023.js').SearchRow} SearchRow
 */

/*
### 搜尋結果 dialog (取代原本下方的 #fhlMidBottomWindow)
- 非模態：點經文位置，主畫面跳過去，dialog 留著
- 同一時間只有一個；再搜尋時，沿用已開的 dialog

<div.search-dlg>
  <form.sd-bar> input 關鍵字、搜尋按鈕、譯本對照、狀態 </form>
  <div.sd-groups> 分類 (整卷聖經、舊約、新約、摩西五經 …)，只列有結果的 </div>
  <div.sd-books> 目前分類下，有結果的書卷 </div>
  <div#searchDlgResults.sd-results>
    <div.verse-grid.vg-head-row> 譯本名 (並排、多譯本時；sticky) </div>
    <div.verse-grid> 一批 (SearchSession.BATCH 節) 一個 grid，與經文區、交互參照共用 VerseGrid (docs/z260930d P6)
      <div.vg-label data-goto>雅 1:2</div>  (標籤欄固定寬，各批才對齊)
      <div.vercol ver> <div.paragraph> <span.lec> … </span> <span.sd-copy/> </div> </div>
    </div>
  </div>
</div>
每列只放「找到關鍵字的譯本」，沒找到的格子留空；勾「譯本對照」時每節列出目前所有譯本 (會記住，localStorage fhlSearchCompare)
*/
export class SearchDialog {
    static #s = null
    /** @returns {SearchDialog} */
    static get s() { if (!this.#s) this.#s = new SearchDialog(); return this.#s }

    /** 至少幾節，才縮小範圍 (同卷 → 同分類 → 同約) */
    static MIN_COUNT_TO_NARROW = 10

    /** @type {DialogHtml | null} */ #dlgHtml = null
    /** @type {SearchSession | null} */ session = null
    /** 目前範圍 @type {{group_name: string, ibook: number | null}} */ filter = { group_name: '整卷聖經', ibook: null }
    /** 取經文中 (每次取都是新的 token，範圍改變時清掉，舊的回來就不會影響新的) @type {object | null} */
    #loadingToken = null
    /** 欄寬：這個範圍還沒量過時才有，第一批載入後 apply 一次 @type {ColWidth | null} */
    #colWidth = null

    /** @returns {JQuery<HTMLElement>} */
    get #dlg() { return this.#dlgHtml?.dlg ?? $() }

    /**
     * 搜尋並顯示
     * @param {string} keyword 例 `摩西`、`G80`、`#羅 1:3|`、`羅1:3`
     * @param {{ within?: string }} [opt] within：分享連結指定的分類 / 書卷 (`保羅書信`、`羅`)，結果出來選它 (見 #withinFilter)
     */
    async searchAsync(keyword, opt = {}) {
        keyword = keyword?.trim() ?? ''
        if (keyword.length == 0) return
        if (/^[GH]?0+$/i.test(keyword)) return // 00000 會造成卡死 2015.08.01

        // 使徒教父的經文位置 (遺訓1:2)：直接跳過去，不開搜尋結果 (新舊約的經文位置照舊，列在搜尋結果裡)
        const afAddr = BookRegistry.parseRef(keyword)
        if (afAddr != null && BookRegistry.has(afAddr.book)) {
            const a = BookRegistry.clampAddr(afAddr.book, afAddr.chap, afAddr.sec)
            gotoAddress(a.book, a.chap, a.sec)
            return
        }

        const ps = TPPageState.s
        this.session?.abort()
        const session = this.session = new SearchSession({
            keyword,
            versions: canonVersions(ps.version), // 次經的文本 (c1933、chdc) 不是搜尋新舊約的譯本；次經由「搜尋範圍」決定
            gb: ps.gb == 1 ? 1 : 0,
            strong: ps.strong == 1 ? 1 : 0,
            // 使徒教父沒有 engs：reference 省略書卷、SN 沒寫 G/H 時要用，借新約 (希臘文) 的
            engs: BibleConstantHelper.getBookNameArrayEnglishNormal()[ps.bookIndex - 1] ?? 'Rom',
            ibookCur: ps.bookIndex - 1,
            scope: currentScope(ps.bookIndex - 1),
            apoVersions: apoVersionsOf(ps.version), // 譯本對照時，次經的節列使用者選的次經文本
        })
        session.compare = readCompare()

        this.#open()
        this.#dlg.dialog('option', 'title', `${gbText('搜尋')}：${keyword}`)
        this.#dlg.find('.sd-input').val(keyword)
        this.#dlg.find('.sd-groups, .sd-books').empty()
        this.#setResultsHtml('<div class="sd-hint"><i class="fa fa-spinner fa-pulse"></i></div>')
        this.#setStatus('')

        try {
            await session.runAsync()
        } catch (e) {
            if (session.isAborted) return
            console.error(e)
            this.#setResultsHtml($('<div class="sd-hint">').text(`${gbText('搜尋失敗')}：${e.message}`))
            return
        }
        if (session !== this.session) return // 期間又搜尋了別的

        if (session.kind == 'reference') {
            this.#renderGroups()
            this.#applyFilterAsync()
            return
        }

        this.filter = this.#withinFilter(session, opt.within) ?? this.#suggestFilter(session)
        this.#renderGroups()
        this.#renderScopeNote()
        this.#applyFilterAsync()
    }

    /**
     * 分享連結指定的分類 (`保羅書信`) 或書卷 (`羅`)：結果選它，沒有結果或不認得就 null (照一般規則)
     * - 新舊約的：這次搜尋改成整本聖經 (不受收到的人自己的搜尋範圍限制，同「全部顯示」)，才看得到跟分享的人一樣的
     * - 次經、使徒教父 (選擇加入)：範圍照收到的人的設定；沒勾就沒有結果 → null
     * @param {SearchSession} session @param {string} [within]
     * @returns {{group_name: string, ibook: number | null} | null}
     */
    #withinFilter(session, within) {
        within = within?.trim()
        if (!within) return null
        const groups = searchBookGroups()
        /** @type {{group_name: string, ibook: number | null} | null} */
        let f = null
        if (within in groups) f = { group_name: within, ibook: null }
        else {
            const id = BookRegistry.idOfName(within)
            if (id < 1) return null
            const ibook = id - 1
            // 書卷放在含它的最小分類下 (書卷按鈕列出那個分類的書)
            const g = Object.entries(groups).filter(([, books]) => books.includes(ibook)).sort((a, b) => a[1].length - b[1].length)[0]
            f = { group_name: g?.[0] ?? ALL_GROUP, ibook }
        }
        const books = f.ibook != null ? [f.ibook] : groups[f.group_name]
        if (books.every(b => BookRegistry.isCanon(b + 1))) session.setScope(null)
        const n = f.group_name == ALL_GROUP && f.ibook == null ? session.verses.length : books.reduce((sum, b) => sum + (session.cntOfBook[b] ?? 0), 0)
        return n > 0 ? f : null
    }

    /**
     * 分享連結 (標題列「分享｜MD」)：目前讀的位置 + 關鍵字 + 選的分類 / 書卷 + 譯本
     * @returns {import('./shareButtons.es2023.js').ShareSpec | null}
     */
    shareSpec(withVer = true, withPos = true) {
        const session = this.session
        if (session == null) return null
        const f = this.filter
        const within = session.kind == 'reference' ? ''
            : f.ibook != null ? BookRegistry.nameShort(f.ibook + 1, false)
            : f.group_name // 全部 / 範圍內全部 也寫 (整卷聖經)：收到的人搜尋範圍設定不同，明確寫出才一樣 (範圍內全部會變成真的全部)
        return {
            label: `${gbText('搜尋')} ${session.keyword}${within ? ' @' + within : ''}`,
            ref: withPos ? hashTailOfPs() : '',
            params: [['q', session.keyword], ['in', within], ['ver', withVer ? verParamOf(TPPageState.s.version) : null]],
        }
    }

    /**
     * 結果一出來先選哪裡
     * - 範圍只有目前這卷：選這卷 (不管幾節)，分類都不選
     * - 範圍有勾別的分類：同以前的規則 (這卷夠多選這卷；否則由小到大選第一個夠多的分類；都不夠，範圍內全部)，只是候選的分類限定在範圍內
     * - 沒有限定 (整本聖經)：同以前的規則
     * @param {SearchSession} session
     */
    #suggestFilter(session) {
        const ibook = session.ibookCur
        if (session.scope != null && session.scope.size == 1) return { group_name: ALL_GROUP, ibook }
        const all = searchBookGroups()
        const groups = session.scope == null ? fhl.g_book_group : scopeGroups(all, checkedWithImplicit(all, readScope(all), ibook))
        return Search_suggestFilter(session.cntOfBook, groups, ibook, SearchDialog.MIN_COUNT_TO_NARROW)
    }

    /** 搜尋範圍設定改了 (⚙)：不重新搜尋，只重新篩選目前這次搜尋的結果 */
    async applyScopeChange() {
        const session = this.session
        if (session == null || session.kind == 'reference' || this.#dlgHtml?.dlg == null) return
        session.setScope(currentScope(session.ibookCur))
        // 這時才勾到使徒教父 / 次經：還沒搜尋過，現在才搜 (每一類一個額外的請求)
        const wanted = session.wantedCorpora
        if (wanted.length) {
            this.#setStatus(`${gbText('搜尋')}${wanted.map(c => gbText(c.group)).join('、')}…`)
            await session.ensureExternalAsync()
            if (session !== this.session) return
        }
        this.filter = this.#suggestFilter(session)
        this.#renderGroups()
        this.#renderScopeNote()
        this.#applyFilterAsync()
    }

    /** 範圍外還有幾節；點了這次搜尋改成整本聖經 (設定不變) */
    #renderScopeNote() {
        const session = this.session
        const n = session?.kind == 'reference' ? 0 : session?.outOfScope ?? 0
        const note$ = this.#dlg.find('.sd-scope-note').empty()
        if (session == null || session.kind == 'reference' || session.scope == null) return // 整本聖經 (或這次已全部顯示) 不必列
        $('<span class="sd-scope-label">').text(`${gbText('範圍')}：${currentScopeLabel(session.ibookCur)}`).appendTo(note$)
        if (n == 0) return
        $('<button type="button" class="sd-scope-more">').text(`${gbText('範圍外還有')} ${n} ${gbText('節')}，${gbText('全部顯示')}`)
            .attr('title', gbText('這次搜尋改成整本聖經 (設定不變)；範圍用旁邊的 ⚙ 設定'))
            .appendTo(note$)
    }

    #open() {
        if (this.#dlgHtml?.dlg != null) {
            this.#dlg.dialog('moveToTop')
            return
        }

        const isNarrow = window.innerWidth < 768
        const dlgHtml = this.#dlgHtml = new DialogHtml()
        dlgHtml.showDialog({
            html: `<div class="search-dlg${readFold() ? ' sd-folded' : ''}">
                <form class="sd-bar">
                    <input class="sd-input" type="search" placeholder="${gbText('關鍵字、G80、#羅 1:3|')}">
                    <button class="sd-go" type="submit"><i class="fa fa-search"></i></button>
                    <button type="button" class="intro-help sd-help" title="${gbText('搜尋怎麼用？')}">?</button>
                    ${scopeButtonHtml()}
                    <label class="sd-compare" title="${gbText('每節都列出目前所有譯本，不只找到關鍵字的')}"><input type="checkbox"${readCompare() ? ' checked' : ''}> ${gbText('譯本對照')}</label>
                    <button class="sd-fold" type="button" hidden></button>
                    <span class="sd-status"></span>
                    <span class="sd-scope-note"></span>
                </form>
                <div class="sd-groups"></div>
                <div class="sd-books"></div>
                <div id="searchDlgResults" class="sd-results"></div>
            </div>`,
            width: isNarrow ? window.innerWidth - 16 : Math.min(window.innerWidth * 0.95, Math.max(window.innerWidth * 0.8, 1100 * contentFontK())),
            sizeKey: isNarrow ? undefined : 'search',
            height: window.innerHeight * (isNarrow ? 0.9 : 0.85),
            maxHeight: window.innerHeight,
            getTitle: () => gbText('搜尋'),
            registerEventWhenShowed: dlg => this.#registerEvents(dlg),
        })
        dlgHtml.dlg.on('dialogclose', () => {
            if (this.#dlgHtml === dlgHtml) this.#dlgHtml = null
        })
    }

    /** @param {JQuery<HTMLElement>} dlg */
    #registerEvents(dlg) {
        const that = this
        bindIntroHelp(dlg, 'search')
        bindScopeButton(dlg, () => this.applyScopeChange())
        addShareButtons(dlg, (withVer, withPos) => this.shareSpec(withVer, withPos), true)
        dlg.on('submit', '.sd-bar', e => {
            e.preventDefault()
            that.searchAsync(dlg.find('.sd-input').val())
        }).on('change', '.sd-compare input', function () {
            writeCompare(this.checked)
            const session = that.session
            if (session == null || session.kind == 'reference') return // 經文查詢本來就列所有譯本
            session.compare = this.checked
            that.#applyFilterAsync()
        }).on('click', '.sd-scope-more', function () {
            const session = that.session
            if (session == null) return
            session.setScope(null)
            that.filter = that.#suggestFilter(session)
            that.#renderGroups()
            that.#renderScopeNote()
            that.#applyFilterAsync()
        }).on('click', '.sd-fold', function () {
            const folded = !dlg.find('.search-dlg').addBack('.search-dlg').first().hasClass('sd-folded')
            dlg.find('.search-dlg').addBack('.search-dlg').toggleClass('sd-folded', folded)
            writeFold(folded)
            that.#renderGroups()
        }).on('click', '.sd-group', function () {
            const group_name = $(this).attr('group_name')
            // 點目前分類：若選了單卷，回到整個分類
            if (group_name == that.filter.group_name && that.filter.ibook == null) return
            that.filter = { group_name, ibook: null }
            that.#renderGroups()
            that.#applyFilterAsync()
        }).on('click', '.sd-book', function () {
            const ibook = parseInt($(this).attr('ibook'))
            if (ibook == that.filter.ibook) return
            that.filter = { group_name: that.filter.group_name, ibook }
            that.#renderGroups()
            that.#applyFilterAsync()
        }).on('click', '[data-goto]', function () {
            // 與交互參照視窗的出處標籤一樣：浮出 上下文｜前往 (z261012b)
            const [book, chap, sec] = JSON.parse($(this).attr('data-goto'))
            showFloatBar(this, [
                {
                    label: '上下文', title: gbText('另開一個視窗，顯示這一章，讀經位置不動'),
                    onPick: () => queryReferenceAndShowAtDialogAsync({
                        addrs: BibleConstantHelper.generateAddressesTpF(book, chap),
                        focusAddr: { book, chap, sec },
                        versions: that.#shownVersions(),
                    }),
                },
                { label: '前往', title: gbText('經文區直接跳到這裡'), onPick: () => that.#goto(book - 1, chap, sec) },
            ])
        }).on('click', '.sd-copy', function () {
            const p = $(this).closest('.paragraph')
            const lec = p.find('.lec')
            const addr = `${bookName(lec.attr('book') - 1)} ${lec.attr('chap')}:${lec.attr('sec')}`
            const text = p.find('.verseContent').get().map(e => e.innerText.trim()).join(' ') // innerText：隱藏的 SN 不算
            copy_text_to_clipboard(async () => `${addr} ${text}`)
        }).on('click', '.ft', e => {
            showFootPopupAsync(e) // 注腳「點擊顯示」：與經文區相同
        }).on('click', '.ref', function (e) {
            // 注腳裡的經文 (中文標準譯本等，「直接載入」時)：與經文區相同，開交互參照
            const desc = $(this).attr('addr-desc')
            const data = $(this).attr('addr-data')
            if (desc?.trim()) queryReferenceAndShowAtDialogAsync({ addrsDescription: desc, event: e })
            else if (data) queryReferenceAndShowAtDialogAsync({ addrs: JSON.parse(data), event: e })
        }).on('click', '.seSN', function (e) {
            // 字典中要高亮的是「這筆搜尋結果」的經文，而不是 ps 目前閱讀位置
            const lec = $(this).closest('.lec')
            const activeAddr = lec.length ? { book: parseInt(lec.attr('book')), chap: lec.attr('chap'), verse: lec.attr('sec') } : undefined
            queryDictionaryAndShowAtDialogAsync({ sn: $(this).attr('sn'), isOld: $(this).attr('tp') == 'H', activeAddr })
            e.stopPropagation()
        }).on('mouseenter', '.sn', function () {
            const ps = TPPageState.s
            ps.snAct = $(this).attr('sn')
            ps.snActTp = $(this).attr('tp') // 'G' or 'H'
            SN_Act_Color.s.act_add(ps.snAct, ps.snActTp)
        }).on('mouseleave', '.sn', function () {
            const ps = TPPageState.s
            SN_Act_Color.s.act_remove()
            ps.snAct = ''
            ps.snActTp = ''
        })

        dlg.find('.sd-results').on('scroll', function () {
            if (this.scrollTop + this.clientHeight + 200 >= this.scrollHeight) {
                that.#loadMoreAsync()
            }
        })
    }

    #setStatus(text) { this.#dlg.find('.sd-status').text(text) }
    /** @param {string | JQuery<HTMLElement>} html */
    #setResultsHtml(html) { this.#dlg.find('.sd-results').empty().append(html).scrollTop(0) }

    /** 分類、書卷 按鈕 */
    #renderGroups() {
        const session = this.session
        const groups$ = this.#dlg.find('.sd-groups').empty()
        const books$ = this.#dlg.find('.sd-books').empty()
        const fold$ = this.#dlg.find('.sd-fold').prop('hidden', true)
        if (session.kind == 'reference' || session.verses.length == 0) return
        const folded = this.#dlg.find('.search-dlg').addBack('.search-dlg').first().hasClass('sd-folded')
        const cur = this.filter.ibook != null ? bookName(this.filter.ibook) : gbText(session.scope != null && this.filter.group_name == ALL_GROUP ? '範圍內全部' : this.filter.group_name)
        fold$.prop('hidden', false).text(`${gbText('篩選')} ${folded ? '▸' : '▾'}` + (folded ? `：${cur}` : ''))

        const cnt = books => books.reduce((sum, b) => sum + (session.cntOfBook[b] ?? 0), 0)
        // 搜尋範圍有限定時，只列範圍內的分類 (全部那顆改叫「範圍內全部」)；範圍只有目前這卷，分類沒有意義，一顆都不列
        const scoped = session.scope != null
        const groups = searchBookGroups()
        const inScope = scoped ? scopeGroups(groups, checkedWithImplicit(groups, readScope(groups), session.ibookCur)) : null
        const onlyCur = scoped && session.scope.size == 1
        for (const [group_name, books] of Object.entries(groups)) {
            if (onlyCur || (scoped && group_name != ALL_GROUP && !(group_name in inScope))) continue
            const n = group_name == ALL_GROUP ? session.verses.length : cnt(books) // 全部：含使徒教父 (不在整卷聖經的書卷裡)
            if (n == 0) continue
            $('<button type="button" class="sd-chip sd-group">')
                .attr('group_name', group_name)
                // 選了單卷、又沒有對應的分類 (全部) 時，只有書卷是選取的
                .toggleClass('selected', group_name == this.filter.group_name && !(this.filter.ibook != null && group_name == ALL_GROUP))
                .append($('<span>').text(gbText(scoped && group_name == ALL_GROUP ? '範圍內全部' : group_name)), $('<small>').text(n))
                .appendTo(groups$)
        }

        const ibookCur = TPPageState.s.bookIndex - 1
        for (const ibook of groups[this.filter.group_name] ?? []) {
            const n = session.cntOfBook[ibook] ?? 0
            if (n == 0) continue
            $('<button type="button" class="sd-chip sd-book">')
                .attr('ibook', ibook)
                .attr('title', ibook == ibookCur ? gbText('目前閱讀的書卷') : null)
                .toggleClass('selected', ibook == this.filter.ibook)
                .toggleClass('sd-cur', ibook == ibookCur)
                .append($('<span>').text(bookName(ibook)), $('<small>').text(n))
                .appendTo(books$)
        }
    }

    /** 依 this.filter 從頭顯示 */
    async #applyFilterAsync() {
        const session = this.session
        if (session.kind != 'reference') {
            // 全部 (null) 不另列書卷：使徒教父不在整卷聖經的書卷裡，列了會被篩掉
            const books = this.filter.ibook != null ? [this.filter.ibook] : this.filter.group_name == ALL_GROUP ? null : searchBookGroups()[this.filter.group_name]
            session.setFilter(books)
        }

        const failed = session.failedVersions.map(a1 => versionName(a1.ver, session.gb == 1))
        const tooMany = session.tooManyBooks.map(engs => bookName(fhl.engs_2_iBook(engs)) || engs)
        const hint = (failed.length ? `（${failed.join('、')} ${gbText('無法搜尋')}）` : '')
            + (tooMany.length ? `（${tooMany.join('、')} ${gbText('原文結果太多，未列入')}）` : '')
        if (session.total == 0) {
            this.#setResultsHtml($('<div class="sd-hint">').text(gbText('查無資料') + hint))
            this.#setStatus('')
            return
        }
        this.#setStatus(`${session.kind == 'reference' ? '' : `${session.verses.length} ${gbText('節')}`}${hint}`)
        this.#setResultsHtml('')
        // 並排、多譯本：譯本名放在捲動區最上面 (sticky)，各批 grid 用同一個欄樣板 (--vg-tpl)
        const opt = gridOpt(session)
        const results = this.#dlg.find('.sd-results')[0]
        results.style.removeProperty('--vg-tpl')
        const savedW = readLabelW()
        if (savedW) results.style.setProperty('--vg-label-w', savedW + 'px'); else results.style.removeProperty('--vg-label-w')
        this.#colWidth = null
        if (effectiveLayout(opt) == 'side') {
            const $head = renderVerseGridHeader(opt)
            $(results).append($head)
            addLabelHandle($head.children('.vg-head').not('[data-ver]')[0], results)
            // 欄寬：第一批載入後量一次 (之後各批沿用，不會一直跳)；自訂紀錄與經文區、交互參照共用 (單一譯本沒有譯本之間的欄寬，只有出處欄可調)
            if (opt.versions.length > 1) this.#colWidth = new ColWidth({
                host: results, varName: '--vg-tpl', versions: opt.versions.map(v => v.version), labelTpl: labelTemplate(opt),
                getHeadCells: () => [...results.querySelectorAll('.vg-head-row .vg-head[data-ver]')], measureRoot: results,
            })
        }
        this.#loadingToken = null
        await this.#loadMoreAsync()
    }

    /** 捲到底時，再取一批 */
    async #loadMoreAsync() {
        const session = this.session
        if (this.#loadingToken != null || session == null || !session.hasMore) return

        const results$ = this.#dlg.find('.sd-results')
        const spinner$ = $('<div class="sd-hint sd-more"><i class="fa fa-spinner fa-pulse"></i></div>').appendTo(results$)
        const token = this.#loadingToken = {}
        let rows, verseRows
        try {
            rows = await session.loadMoreAsync()
            if (rows != null) verseRows = await toVerseRowsAsync(rows)
        } catch (e) {
            if (!session.isAborted) console.error(e)
            rows = null
        } finally {
            spinner$.remove()
        }
        if (session !== this.session || token !== this.#loadingToken) return // 範圍已改變，由新的 applyFilter 負責
        this.#loadingToken = null
        if (rows == null) return

        // 使徒教父是繁體、次經搜尋用繁體 (另有異體字寫法)：簡體關鍵字也要標示轉成繁體後的詞
        const keys = session.kind == 'sn' ? { sns: session.sns } : { words: session.kind == 'keyword' ? `${session.keyword} ${session.extKeyword}` : '' }
        const $grid = renderVerseGrid({ ...gridOpt(session), rows: verseRows })
        $grid.find('.sn').addClass('seSN sebutton') // 搜尋結果的 SN 樣式 (灰、小)、點了開字典
        markSearchKeys($grid, keys)
        // 搜尋的 SN：SN 篩選開著、它又不在篩選內時也要顯示 (例 篩選「連接詞」搜 G80 → 連接詞 + G80)；SnFilter 對 .seKey 一律顯示；
        // SN 關閉時只顯示搜尋的 SN (複製成文字時，才不會冒出一堆原本淡灰色的 SN)
        if (keys.sns != null) SnFilter.s.apply($grid, { offShowsAll: true })
        results$.append($grid)
        if (this.#colWidth) { // 這個範圍的第一批：量欄寬
            this.#colWidth.apply()
            this.#colWidth = null
        }

        // 還沒有捲軸 (內容太少)，繼續取
        const el = results$[0]
        if (el != null && el.scrollHeight <= el.clientHeight + 200) {
            this.#loadMoreAsync()
        }
    }

    /** 結果表頭目前顯示的譯本 (上下文要用同樣的譯本)；交錯排列沒有表頭 → undefined，用目前閱讀的譯本 */
    #shownVersions() {
        const vers = [...new Set(this.#dlg.find('.sd-results .vg-head-row .vg-head[data-ver]').map((i, e) => e.dataset.ver).get())]
        return vers.length ? vers : undefined
    }

    /** 主畫面跳到該節，dialog 保留 */
    #goto(ibook, chap, sec) {
        gotoAddress(ibook + 1, chap, sec)
    }
}

/** 搜尋範圍設定 (⚙)：要搜尋的書卷，null 是整本聖經 @param {number} ibookCur 目前閱讀的書卷 0based */
function currentScope(ibookCur) {
    const groups = searchBookGroups()
    return scopeBooks(groups, readScope(groups), ibookCur)
}

/** 書卷簡稱 (0 起算的 ibook)，含次經、使徒教父；簡繁依目前設定 */
function bookName(ibook) {
    return BookRegistry.nameShort(ibook + 1, TPPageState.s.gb == 1)
}

/** 譯本名稱：使徒教父、次經的文本不在 uiabv.php，自己給 */
function versionName(ver, isGb) {
    return corpusOfVersion(ver)?.name(isGb) ?? (abvphp.get_cname_from_book(ver, isGb) || ver)
}

const ALL_GROUP = '整卷聖經' // fhl.g_book_group 的第一個，全部

const FOLD_KEY = 'fhlSearchFold'
/** 篩選區收合 (會記住) */
function readFold() {
    try { return localStorage.getItem(FOLD_KEY) == '1' } catch { return false }
}
/** @param {boolean} on */
function writeFold(on) {
    try { localStorage.setItem(FOLD_KEY, on ? '1' : '0') } catch { /* 不記也能用 */ }
}

const COMPARE_KEY = 'fhlSearchCompare'
/** 譯本對照 (會記住) */
function readCompare() {
    try { return localStorage.getItem(COMPARE_KEY) == '1' } catch { return false }
}
/** @param {boolean} on */
function writeCompare(on) {
    try { localStorage.setItem(COMPARE_KEY, on ? '1' : '0') } catch { /* 無痕等，不記也能用 */ }
}

/**
 * 搜尋結果的 grid 設定：譯本 (SN 搜尋只有和合本)、並排 / 交錯照目前的顯示模式、標籤欄固定寬 (各批才對齊)
 * @param {SearchSession} session
 * @returns {import('./VerseGrid.es2023.js').GridOpt}
 */
function gridOpt(session) {
    const ps = TPPageState.s
    const failed = new Set(session.failedVersions.map(a => a.ver))
    // 整次搜尋都沒找到的譯本不列欄 (例 中文關鍵字時的 KJV)；經文查詢 (reference) 沒有 verses，全列
    // 譯本對照：列出所有譯本 (無法搜尋的譯本也可能取得到經文)
    const found = session.kind == 'reference' ? null : new Set(session.verses.flatMap(v => v.vers))
    let vers = session.compare && session.kind != 'reference' ? session.compareVersions
        : (session.kind == 'sn' ? ['unv'] : session.versions).filter(v => !failed.has(v) && (found == null || found.has(v)))
    // 使徒教父、次經不是使用者選的譯本：目前篩選的節裡有它才多一欄 (只有它自己的節有字，其它節留空)；
    // 目前篩選的節全是它們 (使徒教父、次經) 時，新舊約譯本整欄都是空的，不列
    if (session.kind != 'reference') {
        const extVers = new Set(session.filtered.filter(isExternalVerse).map(v => v.vers[0]))
        if (extVers.size && session.filtered.every(isExternalVerse)) vers = []
        vers = vers.filter(v => corpusOfVersion(v) == null && !isApoVersion(v))
        for (const c of SEARCH_CORPORA) if (extVers.has(c.version)) vers.push(...session.externalColumns(c))
    }
    return {
        versions: vers.map(ver => ({ version: ver, name: versionName(ver, session.gb == 1), isRtl: ver == 'bhs' })),
        layout: ps.show_mode == 2 || ps.show_mode == 4 ? 'interleaved' : 'side',
        isLabel: true,
        labelWidth: 'var(--vg-label-w, 6.5em)', // 出處欄寬：表頭可拖 (LABEL_W_KEY)，各批 grid 共用才對齊
        snOpt: { offShowsAll: true }, // 搜 SN 時會強制帶 SN；SN 關閉時只顯示搜尋的那些 (SnFilter.apply)
        cellExtra: () => $('<span class="sd-copy" title="copy"><i class="fa fa-files-o"></i></span>'),
    }
}

/**
 * qsb 的經文 → VerseGrid 的列 (一節一列)；每個譯本一次 cvt_others
 * 注腳設定「直接載入」時，先取注腳內容 (與經文區、交互參照相同，例 中文標準譯本)
 * @param {SearchRow[]} rows
 * @returns {Promise<import('./VerseGrid.es2023.js').VerseRow[]>}
 */
async function toVerseRowsAsync(rows) {
    /** @type {Map<string, [number, number, number, string][]>} */
    const recordsOfVer = new Map()
    for (const row of rows) {
        for (const t of row.texts) {
            if (!recordsOfVer.has(t.ver)) recordsOfVer.set(t.ver, [])
            recordsOfVer.get(t.ver).push([row.ibook + 1, row.chap, row.sec, t.bible_text])
        }
    }
    /** @type {Map<string, import('./DText.js').DText[]>} "ver|book.chap.sec" → DText[] */
    const dtextsOf = new Map()
    const isFootLoad = TPPageState.s.foot_note_show_method == 2
    await Promise.all([...recordsOfVer].map(async ([ver, records]) => {
        await prepareCvtAsync(ver, records) // UBS6 (gnt6)、新約原文 (fhlnt) 的 SN 與差異錨點 (docs/z261111a、z261112a)
        const dtexts_with_addr = cvt_others(ver, records)
        // 使徒教父的注腳沒有整章查詢 (AF/rt.php 一則一次請求)，搜尋結果一次太多，所以維持【n】，點了才查 (showFootPopupAsync)；次經沒有注腳
        if (isFootLoad && corpusOfVersion(ver) == null && !isApoVersion(ver)) await queryFootsAsync(dtexts_with_addr, ver).catch(e => console.warn('注腳載入失敗', ver, e)) // 失敗仍顯示經文 (注腳維持【n】)
        for (const [book, chap, sec, dtexts] of dtexts_with_addr) dtextsOf.set(`${ver}|${book}.${chap}.${sec}`, dtexts)
    }))

    const dtextsAt = (ver, book, chap, sec) => dtextsOf.get(`${ver}|${book}.${chap}.${sec}`)
    return rows.map(row => {
        const book = row.ibook + 1
        const cells = {}
        for (const t of row.texts) {
            const dtexts = dtextsAt(t.ver, book, row.chap, row.sec) ?? []
            // 格內也有節碼 (與經文區、交互參照一致，複製對照表時才有)
            // 併入上節 ("a")：這格只寫「（併入上節）」；下一節 (同一批有取到的) 併入這節 → 節碼 20-21
            if (isMergedWithPrev(dtexts)) {
                cells[t.ver] = [{ book, chap: row.chap, sec: row.sec, dtexts: mergedPlaceholderDTexts(), hideVerseNumber: true }]
                continue
            }
            let verseLabel = String(row.sec)
            for (let sec = row.sec + 1; isMergedWithPrev(dtextsAt(t.ver, book, row.chap, sec)); sec++) verseLabel = extendVerseLabel(verseLabel, sec)
            cells[t.ver] = [{ book, chap: row.chap, sec: row.sec, dtexts, verseLabel }]
        }
        // 使徒教父的導論 (chap 0)：標「導論」，前往 / 上下文到第 1 章 (沒有第 0 章可看)
        const isIntro = row.chap == 0 && !BookRegistry.isCanon(book)
        return {
            label: isIntro ? `${bookName(row.ibook)} ${gbText('導論')}` : `${bookName(row.ibook)} ${row.chap}:${row.sec}`,
            labelAttrs: { 'data-goto': JSON.stringify(isIntro ? [book, 1, 1] : [book, row.chap, row.sec]), title: gbText('看上下文，或經文區跳到這裡') },
            cells,
        }
    })
}

/**
 * 查詢的 SN、關鍵字加 .seKey (渲染後在 DOM 上標，SN 的數字不動)
 * @param {JQuery<HTMLElement>} $root
 * @param {{sns?: string[], words?: string}} keys sns 例 `['80', '652a']`；words 以空白分隔
 */
export function markSearchKeys($root, keys) {
    if (keys.sns != null) {
        const sns = new Set(keys.sns)
        $root.find('.sn').each((i, e) => {
            if (sns.has(e.getAttribute('sn')) && !/^WT/.test(e.getAttribute('tp2') ?? '')) e.classList.add('seKey')
        })
    }

    const words = (keys.words ?? '').split(/[\s־]+/)
        .filter(w => w.length > 0 && !/^(and|or|not)$/i.test(w))
    if (words.length == 0) return
    const re = new RegExp(words.map(w => isHebrewKeyword(w) ? hebLooseRegexSource(w) : greekLooseRegexSource(w)).join('|'), 'gi')

    for (const content of $root.find('.verseContent').get()) {
        const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT)
        const nodes = []
        for (let n = walker.nextNode(); n != null; n = walker.nextNode()) nodes.push(n)
        for (const n of nodes) {
            if (n.parentElement?.closest('.sn')) continue
            const matches = [...n.data.matchAll(re)].filter(m => m[0].length > 0)
            if (matches.length == 0) continue
            const frag = document.createDocumentFragment()
            let last = 0
            for (const m of matches) {
                frag.append(n.data.slice(last, m.index), $('<span class="seKey">').text(m[0])[0])
                last = m.index + m[0].length
            }
            frag.append(n.data.slice(last))
            n.replaceWith(frag)
        }
    }
}
