import { PREACH_BOOKS, parseSermon } from './PreachSermon.es2023.js'
import { BibleConstant } from './BibleConstant.es2023.js'
import { fetchTextAsync } from './fetchAsync.es2023.js'
import { TPPageState } from './TPPageState.es2023.js'
import { formatTime } from './AudioBibleVersions.es2023.js'
import { MediaNowPlaying } from './MediaNowPlaying.es2023.js'
import { el, icon } from './auDom.es2023.js'
import { hasVttAsync, loadVttAsync, cueIndexAt, transcriptText, loadPassageAsync, formatClock, isLongVtt, hasSummaryAsync, loadSummaryAsync, parseSummary, summaryModifiedOf, vttKeyOfUrl } from './PreachVtt.es2023.js'
import { copy_text_to_clipboard } from './copy_text_to_clipboard_es2023.js'
import { copyShare } from './shareButtons.es2023.js'
import { BookRegistry } from './BookRegistry.es2023.js'
import { preachUrlOfKey, preachShareParams, preachShareLabel, peekPreachRequest, clearPreachRequest } from './preachLink.es2023.js'

/**
 * 講道分頁 (FhlInfoContent 的 fhlInfoPreach，第一次切到時才載入)。取代舊的 static/preach_api/preach_api.js。
 *
 * - 與有聲聖經同一套外觀 (index/AudioBible.css，.au-* 與 .pr-*)
 * - PreachPlayer 常駐：<audio> 放在 body 下的 holder，切到別的分頁不中斷；迷你播放列、
 *   同時只播一個 (播講道時有聲聖經暫停，反之亦然) 在 MediaNowPlaying
 * - 每位講員一張卡片：講員、經文範圍、大綱、錄音 (台語 / 華語…)、上一段 / 下一段 (該講員的)
 * - 讀經換節時整個重建，但正在播的不會停；若它不在新的卡片裡，上方顯示「正在播放」
 * - 有逐字稿 (index/preach_vtt/，PreachVtt.es2023.js) 的錄音多一個「逐字稿」按鈕，展開在錄音下方：
 *   點某段從那裡播、播放時目前那段反白並跟著捲 (使用者自己捲動後暫停跟隨幾秒)
 * - 講員旁「分享」「分享 MD」：複製 `#/bible/雅1:12?preach=10/59/N59_1_12_1_13&t=330` (正在聽的那篇、聽到的秒數)；
 *   別人打開，hash_change_on_initial 切到這個分頁，卡片載入後 #playRequest 從那一秒播 (preachLink.es2023.js)
 */

const TAB_ID = 'fhlInfoPreach'
const RATES = [0.75, 1, 1.25, 1.5, 2]
/** localStorage：逐字稿要不要自動展開 ('1' / '0')、跟著播放捲動 ('1' / '0') */
/** 逐字稿 / 摘要要不要顯示 (全部講道共用，點卡片標題旁的徽章切換) */
const VIEW = { tx: true, sum: true }
try { VIEW.tx = localStorage.getItem('fhlPreachShowTx') != '0'; VIEW.sum = localStorage.getItem('fhlPreachShowSum') != '0' } catch { /* 不可用就用預設 */ }
/**
 * 卡片標題旁的小徽章：有逐字稿 / 摘要就會出現，點了切換顯示
 * 建立時就帶目前狀態：卡片要等每位講員都查完才放進畫面，逐字稿 / 摘要先載好時 applyAllViews 找不到還沒放進去的徽章
 * @param {string} name @param {'tx'|'sum'} key
 */
function badge(name, key) {
    const b = el('button', { class: 'au-chip pr-badge', type: 'button', 'data-key': key, title: `顯示 / 隱藏${name}`, onclick: () => {
        VIEW[key] = !VIEW[key]
        try { localStorage.setItem(key == 'tx' ? 'fhlPreachShowTx' : 'fhlPreachShowSum', VIEW[key] ? '1' : '0') } catch { /* 略 */ }
        applyAllViews()
    } }, name)
    b.classList.toggle('on', VIEW[key])
    b.setAttribute('aria-pressed', String(VIEW[key]))
    return b
}
/** 摘要與逐字稿的分隔：寬夠就左右併排 (--pr-sum-w %)，窄就上下排 (--pr-sum-h %)，兩者分開記，全部講道共用 */
const SUM_KEYS = { w: 'fhlPreachSumW', h: 'fhlPreachSumH' }
try {
    for (const k of ['w', 'h']) {
        const v = +localStorage.getItem(SUM_KEYS[k])
        if (v >= 15 && v <= 85) document.documentElement.style.setProperty(`--pr-sum-${k}`, v + '%')
    }
} catch { /* 略 */ }
/** 中間的拖曳條：拖動調大小，雙擊 (滑鼠) / 長按 (觸控) 不做，雙擊還原 50% @param {HTMLElement} cols */
function splitHandle(cols) {
    const h = el('div', { class: 'pr-split', role: 'separator', title: '拖曳調整摘要與逐字稿的大小，雙擊還原' })
    const vertical = () => getComputedStyle(cols).flexDirection == 'column' // 上下排
    const set = (k, pct) => document.documentElement.style.setProperty(`--pr-sum-${k}`, pct.toFixed(1) + '%')
    h.addEventListener('pointerdown', e => {
        e.preventDefault()
        h.setPointerCapture(e.pointerId)
        const r = cols.getBoundingClientRect()
        const k = vertical() ? 'h' : 'w'
        const move = ev => set(k, Math.min(85, Math.max(15, (k == 'h' ? (ev.clientY - r.top) / r.height : (ev.clientX - r.left) / r.width) * 100)))
        const up = () => {
            h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up)
            try { localStorage.setItem(SUM_KEYS[k], String(parseFloat(document.documentElement.style.getPropertyValue(`--pr-sum-${k}`)) || 50)) } catch { /* 略 */ }
        }
        h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up)
    })
    h.addEventListener('dblclick', () => {
        const k = vertical() ? 'h' : 'w'
        set(k, 50)
        try { localStorage.removeItem(SUM_KEYS[k]) } catch { /* 略 */ }
    })
    return h
}
function applyAllViews() {
    for (const b of document.querySelectorAll('.pr-badge')) {
        b.classList.toggle('on', VIEW[b.dataset.key])
        b.setAttribute('aria-pressed', String(VIEW[b.dataset.key]))
    }
    for (const tx of document.querySelectorAll('.pr-tx')) tx._applyViews?.()
}
const LS_TX_FOLLOW = 'fhlPreachTxFollow'
/** localStorage：複製逐字稿時要不要標時間 ('1' / '0') */
const LS_TX_COPY_TIME = 'fhlPreachTxCopyTime'
const lsGet = (k, def) => { try { return localStorage.getItem(k) ?? def } catch { return def } }
const lsSet = (k, v) => { try { localStorage.setItem(k, v) } catch { } }
/** 使用者自己捲逐字稿後，暫停跟隨幾毫秒 */
const FOLLOW_PAUSE_MS = 6000

/** @type {Map<string, Promise<import('./PreachSermon.es2023.js').DPreachSermon|null>>} */
const cache = new Map()
/**
 * @param {number} bookid @param {string} engs @param {number} chap @param {number} sec @param {number} gb
 */
function querySermonAsync(bookid, engs, chap, sec, gb) {
    const key = [bookid, engs, chap, sec, gb].join('|')
    if (!cache.has(key)) {
        const root = window.fhl?.urlJSON ?? '/json/'
        const qs = new URLSearchParams({ engs, chap, sec, book: bookid, gb })
        const p = fetchTextAsync(`${root}sc.php?${qs}`, { timeout: 20000 })
            .then(text => parseSermon(JSON.parse(text), bookid))
        p.catch(() => cache.delete(key)) // 失敗的不留，下次再試
        cache.set(key, p)
    }
    return cache.get(key)
}

/** @typedef {{url:string, label:string, speaker:string, title:string, ref?:string, nav?:{bookid:number, gb:number, prev:any, next:any, go:(lk:any)=>void}}} DPreachNow ref：分享連結的經文位置 (查到這篇的那節，`雅1:12`) */

/**
 * sc.php 的查詢位置 (卡片、上一段 / 下一段) → 網址的經文位置 `雅1:12` (繁體簡稱，hash 認得)；查不到書卷就空字串 (分享連結改用 `#/?preach=`)
 * @param {{engs:string, chap:number|string, sec:number|string}} link
 */
function refOfLink(link) {
    const book = BibleConstant.ENGLISH_BOOK_ABBREVIATIONS.indexOf(link?.engs) + 1
    const name = book > 0 ? BookRegistry.nameShort(book, false) : ''
    return name ? `${name}${+link.chap}:${+link.sec}` : ''
}

export class PreachPlayer {
    static #s = null
    /** @returns {PreachPlayer} */
    static get s() { if (!this.#s) this.#s = new PreachPlayer(); return this.#s }

    /** @type {HTMLAudioElement} */
    media
    /** @type {DPreachNow|null} 目前載入的錄音 */
    cur = null
    /** @type {number|null} 換錄音後，metadata 載入時要跳到的秒數 (點逐字稿某段) */
    pendingSeek = null
    rate = 1
    hasError = false
    /** @type {(() => void)|null} 目前分頁畫面的更新函式 */
    onChange = null
    onTime = null

    constructor() {
        this.rate = TPPageState.s.preachRate ?? 1
        const holder = el('div', { class: 'au-holder', 'aria-hidden': 'true' })
        this.media = el('audio', { preload: 'metadata' })
        holder.append(this.media)
        document.body.append(holder)

        const m = this.media
        const changed = () => { this.onChange?.(); MediaNowPlaying.s.update() }
        m.addEventListener('play', changed)
        m.addEventListener('pause', changed)
        m.addEventListener('ended', changed)
        m.addEventListener('loadedmetadata', () => {
            m.playbackRate = this.rate
            if (this.pendingSeek != null) { m.currentTime = this.pendingSeek; this.pendingSeek = null }
            this.onTime?.()
        })
        m.addEventListener('timeupdate', () => this.onTime?.())
        // 拖進度條 / 點逐字稿跳過去：逐字稿 (分頁內與專注視窗) 立刻捲到那段，即使剛剛自己捲過
        m.addEventListener('seeked', () => FhlInfoPreach.s.syncTxAfterSeek())
        m.addEventListener('error', () => { if (m.getAttribute('src')) { this.hasError = true; changed() } })

        MediaNowPlaying.s.register({
            tabId: TAB_ID,
            media: m,
            miniText: () => `講道・${this.cur?.speaker ?? ''} ${this.cur?.title ?? ''}`,
            meta: () => ({ title: `${this.cur?.title ?? ''} ${this.cur?.label ?? ''}`.trim(), artist: this.cur?.speaker ?? '', album: '信望愛講道' }),
        })
    }

    get isPlaying() { return !this.media.paused && !this.media.ended }

    /**
     * 點某個錄音：同一個就播放 / 暫停，不同就換過去並播放
     * @param {DPreachNow} now
     * @returns {Promise<boolean>} 有沒有開始播 (暫停 = false；瀏覽器不讓自動播放也是 false)
     */
    playTrack(now) {
        if (this.cur?.url == now.url) {
            if (!this.isPlaying) return this.#play()
            this.media.pause()
            return Promise.resolve(false)
        }
        this.cur = now
        this.hasError = false
        this.media.src = now.url
        this.media.playbackRate = this.rate
        const r = this.#play()
        this.onChange?.()
        return r
    }
    /**
     * 從某個時間點播 (逐字稿點某段、分享連結)
     * @param {DPreachNow} now @param {number} t 秒
     * @returns {Promise<boolean>} 有沒有開始播；沒有時仍停在 t (按 ▶ 就從那裡播)
     */
    playAt(now, t) {
        if (this.cur?.url == now.url) {
            if (this.media.readyState >= 1) this.media.currentTime = t
            else this.pendingSeek = t
            const r = this.#play()
            this.onTime?.()
            return r
        }
        this.pendingSeek = t
        return this.playTrack(now)
    }
    toggle() {
        if (this.isPlaying) this.media.pause()
        else this.#play()
    }
    setRate(rate) {
        this.rate = rate
        this.media.playbackRate = rate
        const ps = TPPageState.s
        ps.preachRate = rate
        ps.saveToLocalStorage()
        this.onChange?.()
    }
    /** @param {number} ratio 0~1 */
    seek(ratio) {
        const d = this.media.duration
        if (isFinite(d)) this.media.currentTime = Math.min(d - 0.5, Math.max(0, ratio * d))
    }
    /** @returns {Promise<boolean>} 有沒有開始播。開頁沒點過頁面時，瀏覽器不讓自動播放 (NotAllowedError)，不算錯 */
    #play() {
        if (!this.media.getAttribute('src')) return Promise.resolve(false)
        return this.media.play().then(() => true, err => {
            if (err.name != 'AbortError' && err.name != 'NotAllowedError') console.warn('講道播放失敗', err)
            return false
        })
    }
}

export class FhlInfoPreach {
    static #s = null
    /** @returns {FhlInfoPreach} */
    static get s() { if (!this.#s) this.#s = new FhlInfoPreach(); return this.#s }
    /** @type {ResizeObserver|null} 目前講道分頁的 #fhlInfoContent */
    #ro = null

    /**
     * @param {TPPageState} ps
     * @param {JQuery<HTMLElement>} dom #fhlInfoContent
     */
    render(ps, dom) {
        const p = PreachPlayer.s
        const engs = BibleConstant.ENGLISH_BOOK_ABBREVIATIONS[ps.bookIndex - 1]
        const gb = ps.gb == 1 ? 1 : 0

        const r = {}
        r.now = el('div', { class: 'pr-now' })
        r.cards = el('div', { class: 'pr-cards' }, el('div', { class: 'au-empty', text: '載入中…' }))
        r.rates = el('div', { class: 'au-seg', role: 'group', 'aria-label': '播放速度' },
            ...RATES.map(v => el('button', { class: 'au-chip', type: 'button', 'data-rate': v, onclick: () => p.setRate(v) }, `${v}×`)))
        // 速度放最上面：展開逐字稿後卡片很長，放下面會看不到
        const root = el('div', { class: 'au-panel pr-panel' },
            el('div', { class: 'au-row' }, el('span', { class: 'au-label', text: '速度' }), r.rates),
            r.now,
            r.cards,
            el('div', { class: 'au-foot' }, '講道錄音來源 ',
                el('a', { href: 'https://bible.fhl.net/', target: '_blank', rel: 'noopener', text: '信望愛站' })),
        )
        root._r = r
        dom[0].replaceChildren(root)
        // 右側變高 / 變寬 (拖分隔條、視窗)：摘要 / 逐字稿框重新配高度
        this.#ro?.disconnect()
        this.#ro = root._ro = new ResizeObserver(() => {
            if (root.isConnected) for (const tx of root.querySelectorAll('.pr-tx')) this.#fitCols(tx)
        })
        this.#ro.observe(dom[0])
        p.onChange = () => { if (root.isConnected) this.#update(p, root) }
        p.onTime = () => { if (root.isConnected) this.#updateTime(p, root) }
        this.#update(p, root)

        // 網址帶的講道 (?preach=…&t=…)：卡片都回來後播。先看不取走，這次畫面若被下一次 render 取代，留給下一次
        const req = peekPreachRequest()
        // 每位講員各自查；全部回來才決定要不要顯示「沒有講道」
        const slots = PREACH_BOOKS.map(() => el('div', { class: 'pr-slot' }))
        Promise.allSettled(PREACH_BOOKS.map((bookid, i) =>
            this.#loadCardAsync(slots[i], bookid, { engs, chap: ps.chap, sec: ps.sec }, gb, root)))
            .then(results => {
                if (!root.isConnected) return
                const n = results.filter(a1 => a1.status == 'fulfilled' && a1.value).length
                const failed = results.some(a1 => a1.status == 'rejected')
                if (n) {
                    r.cards.replaceChildren(...slots)
                    // 逐字稿 / 摘要比其他講員先載好時，那時卡片還沒放進來，框高 (#fitCols) 沒量到：放進來後補量
                    for (const tx of root.querySelectorAll('.pr-tx')) this.#fitCols(tx)
                }
                else r.cards.replaceChildren(el('div', { class: 'au-empty' },
                    failed ? '講道資料載入失敗，請檢查網路後再切換一次。' : '這節經文沒有講道錄音。'))
                this.#update(p, root)
                if (req != null && peekPreachRequest() === req) {
                    clearPreachRequest(req)
                    this.#playRequest(req, root)
                }
            })
    }

    /**
     * 分享連結要播的：在卡片裡找到這個錄音就用它 (講員、經文、逐字稿都在)，找不到 (經文位置對不上) 也照播，顯示在上方「正在播放」
     * - 有逐字稿：同時按下「放大」，停在那一段 (使用者把逐字稿關了的話這次打開，不記住)
     * - 瀏覽器不讓自動播放時，錄音已停在 t 秒，錄音列下方 (放大視窗是播放列下方) 提示按 ▶
     * @param {import('./preachLink.es2023.js').DPreachRequest} req @param {HTMLElement} root
     */
    async #playRequest(req, root) {
        const p = PreachPlayer.s
        const url = preachUrlOfKey(req.key)
        const row = [...root._r.cards.querySelectorAll('.pr-track')].find(a1 => a1.dataset.url == url)
        /** @type {DPreachNow} */
        const now = row?._now ?? { url, label: '', speaker: '', title: '講道錄音', ref: '' }
        const started = p.playAt(now, req.t)
        if (await hasVttAsync(url).catch(() => false) && root.isConnected) {
            if (!VIEW.tx) { VIEW.tx = true; applyAllViews() }
            this.#openFocus(now)
        }
        if (await started || !root.isConnected) return
        const hint = () => el('div', { class: 'pr-link-hint', role: 'status' },
            `瀏覽器不讓網頁自己開始播放：已停在 ${formatTime(req.t)}，按 `, icon('play'), ' 就從這裡聽。')
        const hints = [hint()]
        ;(root._r.cards.querySelector(`.pr-track[data-url="${CSS.escape(url)}"]`) ?? root._r.now).after(hints[0])
        const ctl = document.querySelector('.pr-focus .pr-focus-ctl')
        if (ctl != null) { hints.push(hint()); ctl.after(hints[1]) }
        const off = () => { for (const h of hints) h.remove(); p.media.removeEventListener('play', off) }
        p.media.addEventListener('play', off)
    }

    /**
     * 查一位講員的某段講道，畫在 slot 裡。上一段 / 下一段只換這張卡片
     * @returns {Promise<boolean>} 有沒有資料
     */
    async #loadCardAsync(slot, bookid, link, gb, root) {
        const sermon = await querySermonAsync(bookid, link.engs, link.chap, link.sec, gb)
        if (!root.isConnected) return false
        if (sermon == null) { slot.replaceChildren(); return false }
        const go = lk => {
            slot.classList.add('pr-loading')
            this.#loadCardAsync(slot, bookid, { engs: lk.engs, chap: +lk.chap, sec: +lk.sec }, gb, root)
                .finally(() => slot.classList.remove('pr-loading'))
        }
        slot.replaceChildren(this.#card(sermon, go, { bookid, gb, link }))
        this.#update(PreachPlayer.s, root)
        return true
    }

    /** @param {import('./PreachSermon.es2023.js').DPreachSermon} s */
    #card(s, go, q) {
        const badges = el('span', { class: 'pr-badges' })
        const ref = refOfLink(q.link)
        /** @type {DPreachNow[]} */
        const nows = s.tracks.map(t => ({ url: t.url, label: t.label, speaker: s.speaker, title: s.title, ref, nav: { bookid: q.bookid, gb: q.gb, prev: s.prev, next: s.next, go } }))
        const tools = this.#shareButtons(nows) // 「放大」在有逐字稿時插到最前面 (#addExpand)
        return el('section', { class: 'pr-card' },
            el('div', { class: 'pr-card-head', onclick: e => { if (!e.target.closest('.pr-badge, .pr-headbtn')) e.currentTarget.parentElement.classList.toggle('pr-open') } },
                el('div', { class: 'pr-who' }, el('span', { class: 'pr-speaker', text: s.speaker }), badges, tools),
                el('div', { class: 'pr-range', text: s.title })),
            s.outline.length ? el('div', { class: 'pr-outline' }, ...s.outline.map(a1 => el('div', { text: a1 }))) : null,
            el('div', { class: 'pr-tracks' }, ...nows.map(now => this.#trackWithTx(now, badges, tools))),
            (s.prev || s.next) ? el('div', { class: 'pr-nav' },
                el('button', { class: 'au-link', type: 'button', disabled: s.prev == null, onclick: () => go(s.prev) }, icon('angle-left'), ' 上一段'),
                el('button', { class: 'au-link', type: 'button', disabled: s.next == null, onclick: () => go(s.next) }, '下一段 ', icon('angle-right'))) : null,
        )
    }

    /**
     * 「分享」「分享 MD」：複製這篇講道的連結，打開就切到講道分頁從那一秒播
     * - 這張卡片 (或放大視窗) 的錄音正在播 / 暫停在某處 → 那個錄音、那一秒；否則第一個錄音、從頭
     * - MD：`[康來昌_雅各書1:12-13_5分30秒](…#/bible/雅1:12?preach=10/59/N59_1_12_1_13&t=330)`
     * @param {DPreachNow[]} nows
     */
    #shareButtons(nows) {
        const spec = () => {
            const p = PreachPlayer.s
            const cur = nows.find(a1 => a1.url == p.cur?.url)
            const now = cur ?? nows[0]
            const key = vttKeyOfUrl(now?.url)
            if (key == null) return null
            const t = cur != null ? Math.floor(p.media.currentTime || 0) : 0
            return { label: preachShareLabel(now, t), ref: now.ref ?? '', params: preachShareParams(key, t) }
        }
        const mk = (asMd, text, title) => {
            const txt = el('span', { text })
            const b = el('button', { class: 'au-chip pr-headbtn pr-share', type: 'button', title }, icon('share-alt'), ' ', txt)
            b.addEventListener('click', e => {
                e.stopPropagation() // 不要收合 / 展開卡片
                copyShare(spec, asMd).then(ok => {
                    txt.textContent = ok ? '已複製' : '複製失敗'
                    clearTimeout(b._t)
                    b._t = setTimeout(() => { txt.textContent = text }, 1500)
                })
            })
            return b
        }
        return el('span', { class: 'pr-head-tools' },
            mk(false, '分享', '複製分享連結 (網址)：別人打開就切到講道分頁，從你現在聽到的地方播 (沒在聽就從頭)'),
            mk(true, '分享 MD', '複製分享連結 (Markdown 格式)，例 [康來昌_雅各書1:12-13_5分30秒](…#/bible/雅1:12?preach=…&t=330)'))
    }

    /**
     * 講員名字旁的「放大」(有逐字稿才有)：開專注視窗。放在標題列，逐字稿 / 摘要關著、卡片縮小時也看得到
     * 一張卡片只放一顆；幾個錄音都有逐字稿 (台語 / 華語) 時，開正在播的那個，否則第一個
     * @param {HTMLElement} tools 標題列的 .pr-head-tools (分享鈕那組) @param {DPreachNow} now
     */
    #addExpand(tools, now) {
        (tools._txNows ??= []).push(now)
        if (tools.querySelector('.pr-expand')) return
        tools.prepend(el('button', { class: 'au-chip pr-headbtn pr-expand', type: 'button', title: '放大成接近全畫面，專心看講道 (逐字稿、摘要)', onclick: e => {
            e.stopPropagation() // 不要收合 / 展開卡片
            const list = tools._txNows
            this.#openFocus(list.find(a1 => a1.url == PreachPlayer.s.cur?.url) ?? list[0])
        } }, icon('expand'), ' 放大'))
    }

    /**
     * 錄音列 + (有逐字稿時) 逐字稿按鈕與展開區。逐字稿清單非同步查，查到才加按鈕
     * @param {DPreachNow} now
     */
    #trackWithTx(now, badges, tools) {
        const row = this.#trackRow(now)
        const wrap = el('div', { class: 'pr-track-wrap' }, row)
        hasVttAsync(now.url).then(has => {
            if (!has) return
            const tx = el('div', { class: 'pr-tx', 'data-url': now.url, hidden: true })
            tx._badges = badges
            tx._applyViews = () => this.#applyViews(tx)
            badges.append(badge('逐字稿', 'tx'))
            if (tools != null) this.#addExpand(tools, now)
            wrap.append(tx)
            this.#fillTxAsync(tx, now)
        })
        return wrap
    }

    /**
     * 載入並畫出逐字稿
     * @param {HTMLElement} tx @param {DPreachNow} now
     */
    async #fillTxAsync(tx, now) {
        tx.replaceChildren(el('div', { class: 'au-empty', text: '逐字稿載入中…' }))
        tx._loading = true
        let vtt
        try { vtt = await loadVttAsync(now.url) }
        catch (err) {
            console.warn('逐字稿載入失敗', err) // tx._cues 仍是 null，收合再展開會重試
            tx.replaceChildren(el('div', { class: 'au-empty', text: '逐字稿載入失敗，收合後再展開一次試試。' }))
            return
        }
        finally { tx._loading = false }
        const p = PreachPlayer.s
        const follow = el('button', { class: 'au-chip pr-tx-follow', type: 'button', title: '播放時，逐字稿跟著目前講到的地方捲動' }, '跟著捲動')
        const setFollow = on => { tx._follow = on; follow.classList.toggle('on', on); follow.setAttribute('aria-pressed', String(on)) }
        follow.addEventListener('click', () => {
            setFollow(!tx._follow)
            lsSet(LS_TX_FOLLOW, tx._follow ? '1' : '0')
            tx._userAt = 0
            this.#updateTx(p, tx, true)
        })
        setFollow(lsGet(LS_TX_FOLLOW, '1') == '1')

        const long = isLongVtt(vtt) // 超過 1 小時：時間欄一律 時:分:秒，對齊
        const body = el('div', { class: 'pr-tx-body', tabindex: '0', 'aria-label': '逐字稿' },
            ...vtt.cues.map((c, i) => el('p', { class: 'pr-cue', 'data-i': i },
                el('button', { class: 'pr-cue-t', type: 'button', title: '從這裡播放', onclick: () => { tx._userAt = 0; p.playAt(now, c.start) } }, formatClock(c.start, long)),
                el('span', { class: 'pr-cue-text', text: c.text }))))
        // 使用者自己捲 (滾輪 / 觸控 / 拖捲軸)：暫停跟隨一下。我們自己捲的 (tx._autoAt 之後 1 秒內) 不算
        body.addEventListener('scroll', () => { if (Date.now() - (tx._autoAt ?? 0) > 1000) tx._userAt = Date.now() }, { passive: true })
        // 點文字 (不是選取) 也從那裡播
        body.addEventListener('click', e => {
            const cue = e.target.closest('.pr-cue')
            if (cue == null || e.target.closest('.pr-cue-t') || String(getSelection()) != '') return
            tx._userAt = 0
            p.playAt(now, vtt.cues[+cue.dataset.i].start)
        })

        const m = vtt.meta
        const note = [m.status == 'proofread' ? '語音辨識後經人工校對' : '語音辨識草稿，未校對', '時間為自動對齊，可能差幾秒']
        tx._cues = vtt.cues
        tx._body = body
        tx._idx = -2
        // 複製全文 (給 AI 當上下文)：預設每段落 (約 1 分鐘) 開頭標 [分:秒]；⏱ 切換要不要時間
        const timeBtn = el('button', { class: 'au-chip pr-tx-time', type: 'button', title: '複製時每段落開頭標 [分:秒]，AI 回答時可以指出「約 9 分處」' }, icon('clock-o'))
        const setTime = on => { timeBtn.classList.toggle('on', on); timeBtn.setAttribute('aria-pressed', String(on)); timeBtn.setAttribute('aria-label', on ? '複製含時間' : '複製不含時間') }
        setTime(lsGet(LS_TX_COPY_TIME, '1') == '1')
        timeBtn.addEventListener('click', () => {
            const on = timeBtn.getAttribute('aria-pressed') != 'true'
            setTime(on)
            lsSet(LS_TX_COPY_TIME, on ? '1' : '0')
        })
        const copyText = el('span', { text: ' 複製' })
        const copyBtn = el('button', { class: 'au-chip pr-tx-copy', type: 'button', title: '複製逐字稿全文，前面附上這段經文 (FHL和合本)，可貼給 AI 當討論的上下文' }, icon('copy'), copyText)
        copyBtn.addEventListener('click', async () => {
            const withTime = timeBtn.getAttribute('aria-pressed') == 'true'
            // 經文要網路查；copy_text_to_clipboard 讓 Safari 在手勢內延遲取資料
            const ok = await copy_text_to_clipboard(async () => {
                const passage = await loadPassageAsync(now.url, TPPageState.s.gb == 1)
                return transcriptText(vtt, { speaker: now.speaker, title: now.title, url: now.url, withTime, passage })
            })
            copyText.textContent = ok === false ? ' 複製失敗' : ' 已複製'
            clearTimeout(copyBtn._t)
            copyBtn._t = setTimeout(() => { copyText.textContent = ' 複製' }, 1500)
        })
        const copyGrp = el('span', { class: 'pr-tx-copygrp' }, copyBtn, timeBtn)
        const head = el('div', { class: 'pr-tx-head' }, el('span', { class: 'pr-tx-note', text: note.join('；'), title: note.join('；') }),
            // 最後修改日期 (gen 由來源檔修改時間寫進 NOTE modified)：獨立一塊不縮，說明列太窄時縮的是前面的說明
            m.modified ? el('span', { class: 'pr-tx-date', text: `最後修改 ${m.modified}` }) : null,
            el('span', { class: 'pr-tx-tools' }, copyGrp, follow)) // 「放大」在講員名字旁 (#addExpand)
        const cols = el('div', { class: 'pr-tx-cols' }, body)
        tx.replaceChildren(head, cols)
        tx._head = head
        tx._cols = cols
        this.#addSummaryAsync(tx, now, head, body).finally(() => { this.#applyViews(tx); applyAllViews() })
    }

    /**
     * 有摘要 (試作) 時，在逐字稿上方加「逐字稿｜摘要」切換；摘要裡的 [mm:ss] 點了跳到那裡播
     * @param {HTMLElement} tx @param {DPreachNow} now @param {HTMLElement} head @param {HTMLElement} body
     */
    async #addSummaryAsync(tx, now, head, body) {
        if (!await hasSummaryAsync(now.url)) return
        let md
        try { md = await loadSummaryAsync(now.url) } catch (err) { console.warn('摘要載入失敗', err); return }
        const p = PreachPlayer.s
        // 時間標記從對到的那段逐字稿開頭播 (標記是取整的秒)；逐字稿相連的幾段併成一顆 02:44–03:29，兩端各自可點
        const tBtn = a => el('button', { class: 'pr-sum-t', type: 'button', title: '從這裡播放', onclick: () => { tx._userAt = 0; p.playAt(now, a.at ?? a.sec) } }, a.v)
        const box = el('div', { class: 'pr-sum', tabindex: '0', 'aria-label': '摘要', hidden: true },
            ...parseSummary(md, tx._cues).map(b => {
                const kids = b.parts.map(a => a.t == 'b' ? el('b', { text: a.v })
                    : a.t == 'time' ? tBtn(a)
                        : a.t == 'range' ? el('span', { class: 'pr-sum-range', title: `逐字稿連續 ${a.n} 段` }, tBtn(a.from), '–', tBtn(a.to))
                            : document.createTextNode(a.v))
                return el(b.kind == 'h' ? (b.level <= 2 ? 'h3' : 'h4') : 'p', { class: b.kind == 'li' ? 'pr-sum-li' : 'pr-sum-p' }, ...kids)
            }))
        const date = summaryModifiedOf(md)
        if (date) box.append(el('p', { class: 'pr-sum-date', text: `摘要最後修改 ${date}` }))
        tx._box = box
        const handle = splitHandle(tx._cols)
        tx._handle = handle
        tx._cols.prepend(box, handle)
        if (tx._badges != null && !tx._badges.querySelector('[data-key=sum]')) tx._badges.append(badge('摘要', 'sum'))
    }

    /** 依 VIEW 顯示 / 隱藏逐字稿本文與摘要 @param {HTMLElement} tx */
    #applyViews(tx) {
        if (tx._body == null) return
        const showTx = VIEW.tx, showSum = VIEW.sum && tx._box != null
        tx._body.hidden = !showTx
        tx._head.hidden = !showTx
        if (tx._box) tx._box.hidden = !showSum
        if (tx._handle) tx._handle.hidden = !(showTx && showSum)
        tx._cols.classList.toggle('both', showTx && showSum)
        tx.hidden = !showTx && !showSum
        this.#fitCols(tx)
        if (showTx) this.#updateTx(PreachPlayer.s, tx, true)
    }

    /**
     * 摘要 / 逐字稿框的高度：從錄音列到框底剛好放得進右側可見高度 (#fhlInfoContent)。
     * 框比可見範圍高時，會有一截藏在外層捲動下面，內層捲到底還看不到最後幾段 (兩層捲軸)。
     * 放大視窗不在 #fhlInfoContent 裡，不用 (它自己撐滿)
     * @param {HTMLElement} tx
     */
    #fitCols(tx) {
        const cols = tx._cols
        const sc = tx.closest('#fhlInfoContent')
        if (cols == null || sc == null || tx.hidden) return
        const ro = tx.closest('.pr-panel')?._ro
        if (ro != null && !tx._fitWatch) { tx._fitWatch = true; ro.observe(tx._head) } // 說明列換行、字變大
        const row = tx.parentElement?.querySelector(':scope > .pr-track') ?? tx
        const above = cols.getBoundingClientRect().top - row.getBoundingClientRect().top
        const h = Math.max(220, Math.floor(sc.clientHeight - above - 12))
        if (cols._h != h) { cols._h = h; cols.style.setProperty('--pr-cols-h', h + 'px') }
    }

    /**
     * 開始播放時：這張卡片從錄音列到摘要 / 逐字稿框底，若不是整個在右側可見範圍內，捲外層讓它整個看得到
     * @param {HTMLElement} card
     */
    #revealCard(card) {
        const sc = card.closest('#fhlInfoContent')
        const row = card.querySelector('.pr-track.on')
        if (sc == null || row == null) return
        const cols = row.parentElement.querySelector('.pr-tx:not([hidden]) .pr-tx-cols')
        const r = sc.getBoundingClientRect()
        const top = row.getBoundingClientRect().top
        const bottom = (cols ?? row).getBoundingClientRect().bottom
        if (top >= r.top && bottom <= r.bottom) return
        sc.scrollTo({ top: sc.scrollTop + top - r.top - 6, behavior: 'smooth' })
    }

    /**
     * 放大視窗標題旁的 上一段 / 下一段：換成同一位講員的前 / 後一段講道，並讓背後的卡片也跟著換
     * @param {DPreachNow} now
     */
    #focusNav(now) {
        const nav = now.nav
        if (nav == null || (nav.prev == null && nav.next == null)) return null
        const step = async (lk, btn) => {
            btn.disabled = true
            try {
                const sermon = await querySermonAsync(nav.bookid, lk.engs, +lk.chap, +lk.sec, nav.gb)
                const t = sermon?.tracks?.[0]
                if (t == null) return
                nav.go(lk)
                document.querySelector('.pr-focus')?._close?.()
                this.#openFocus({ url: t.url, label: t.label, speaker: sermon.speaker, title: sermon.title, ref: refOfLink(lk),
                    nav: { ...nav, prev: sermon.prev, next: sermon.next } })
            } catch (err) { console.warn('換講道失敗', err) }
            finally { btn.disabled = false }
        }
        const prev = el('button', { class: 'au-chip pr-focus-nav', type: 'button', disabled: nav.prev == null, onclick: e => step(nav.prev, e.currentTarget) }, icon('angle-left'), ' 上一段')
        const next = el('button', { class: 'au-chip pr-focus-nav', type: 'button', disabled: nav.next == null, onclick: e => step(nav.next, e.currentTarget) }, '下一段 ', icon('angle-right'))
        return el('span', { class: 'pr-badges' }, prev, next)
    }

    /**
     * 專注模式：逐字稿放進接近全畫面的視窗 (上方有播放、進度、速度)，Esc / ✕ / 點外面關閉。
     * 放在 body 下 (不受 #fhlInfoContent 寬度限制)，自己聽 media 事件更新，不靠分頁的 onTime
     * @param {DPreachNow} now
     */
    #openFocus(now) {
        document.querySelector('.pr-focus')?._close?.()
        // 逐字稿、摘要都關著時按「放大」：打開逐字稿 (這次，不記住)，不然視窗是空的
        if (!VIEW.tx && !VIEW.sum) { VIEW.tx = true; applyAllViews() }
        const p = PreachPlayer.s
        const m = p.media
        const isCur = () => p.cur?.url == now.url
        const lastFocus = document.activeElement

        const tx = el('div', { class: 'pr-tx pr-tx-focus', 'data-url': now.url })
        // 標題旁的 逐字稿 / 摘要 徽章 (與卡片上的共用同一個開關；摘要徽章等摘要載入後才加)
        const fbadges = el('span', { class: 'pr-badges' }, badge('逐字稿', 'tx'))
        tx._badges = fbadges
        tx._applyViews = () => this.#applyViews(tx)
        const playBtn = el('button', { class: 'pr-play', type: 'button', onclick: () => isCur() ? p.toggle() : p.playTrack(now) })
        const cur = el('span', { class: 'au-time' })
        const remain = el('span', { class: 'au-time' })
        const bar = el('input', { class: 'au-bar', type: 'range', min: 0, max: 1000, step: 1, value: 0, 'aria-label': '播放進度' })
        let seeking = false
        bar.addEventListener('input', () => { seeking = true; cur.textContent = formatTime(bar.value / 1000 * (m.duration || 0)) })
        bar.addEventListener('change', () => { seeking = false; if (isCur()) p.seek(bar.value / 1000) })
        const rates = el('div', { class: 'au-seg', role: 'group', 'aria-label': '播放速度' },
            ...RATES.map(v => el('button', { class: 'au-chip', type: 'button', 'data-rate': v, onclick: () => p.setRate(v) }, `${v}×`)))
        const closeBtn = el('button', { class: 'au-link pr-focus-close', type: 'button', title: '關閉 (Esc)', 'aria-label': '關閉' }, icon('times'))

        const box = el('div', { class: 'au-panel pr-focus', role: 'dialog', 'aria-modal': 'true', 'aria-label': `逐字稿：${now.speaker} ${now.title}` },
            el('div', { class: 'pr-focus-head' },
                el('div', { class: 'pr-focus-title' },
                    el('span', { class: 'pr-speaker', text: now.speaker }),
                    fbadges,
                    this.#shareButtons([now]),
                    this.#focusNav(now),
                    el('span', { class: 'pr-range', text: `${now.title}${now.label ? `（${now.label}）` : ''}` })),
                closeBtn),
            el('div', { class: 'pr-focus-ctl' },
                playBtn,
                el('div', { class: 'au-prog pr-prog' }, cur, bar, remain),
                rates),
            tx)
        const back = el('div', { class: 'pr-focus-back' }, box)

        const refresh = () => {
            const on = isCur()
            const playing = on && p.isPlaying
            playBtn.replaceChildren(icon(playing ? 'pause' : 'play'))
            playBtn.setAttribute('aria-label', playing ? '暫停' : '播放')
            const d = on ? m.duration : NaN
            if (!seeking) {
                cur.textContent = formatTime(on ? m.currentTime : 0)
                bar.value = isFinite(d) && d > 0 ? Math.round(m.currentTime / d * 1000) : 0
            }
            remain.textContent = isFinite(d) ? '-' + formatTime(d - m.currentTime) : '-:--'
            bar.disabled = !isFinite(d)
            for (const b of rates.children) b.classList.toggle('on', +b.dataset.rate == p.rate)
            this.#updateTx(p, tx)
        }
        const EVS = ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata', 'ratechange', 'emptied']
        for (const ev of EVS) m.addEventListener(ev, refresh)
        // capture：先於 jQuery UI 對話框 / 全螢幕的 Esc
        const onKey = e => { if (e.key == 'Escape') { e.stopPropagation(); e.preventDefault(); close() } }
        document.addEventListener('keydown', onKey, true)
        const close = () => {
            for (const ev of EVS) m.removeEventListener(ev, refresh)
            document.removeEventListener('keydown', onKey, true)
            back.remove()
            lastFocus?.focus?.()
        }
        box._close = close
        closeBtn.addEventListener('click', close)
        back.addEventListener('click', e => { if (e.target == back) close() })

        document.body.append(back)
        refresh()
        closeBtn.focus()
        this.#fillTxAsync(tx, now).then(() => this.#updateTx(p, tx, true))
    }

    /** 跳到別的時間後 (seeked)：正在播的錄音的逐字稿，取消「使用者捲過暫停跟隨」，立刻捲到那段 */
    syncTxAfterSeek() {
        const p = PreachPlayer.s
        for (const tx of document.querySelectorAll('.pr-tx')) {
            if (tx.dataset.url != p.cur?.url) continue
            tx._userAt = 0
            this.#updateTx(p, tx, true)
        }
    }

    /**
     * 目前那段反白，必要時捲過去
     * @param {PreachPlayer} p @param {HTMLElement} tx @param {boolean} [force] 不管有沒有換段都捲
     */
    #updateTx(p, tx, force = false) {
        if (tx.hidden || tx._cues == null) return
        const on = p.cur?.url == tx.dataset.url
        const idx = on && (p.media.currentTime > 0 || p.isPlaying) ? cueIndexAt(tx._cues, p.media.currentTime) : -1
        if (idx == tx._idx && !force) return
        const body = tx._body
        body.querySelector('.pr-cue.on')?.classList.remove('on')
        tx._idx = idx
        if (idx < 0) return
        const cue = body.children[idx]
        cue.classList.add('on')
        if (!tx._follow || Date.now() - (tx._userAt ?? 0) < FOLLOW_PAUSE_MS) return
        // 只捲逐字稿自己的框，目前那段放在上面約 1/4 處 (不用 scrollIntoView，免得整個分頁跟著捲)
        const top = cue.offsetTop - body.clientHeight / 4 // body 是 position: relative
        const to = Math.max(0, Math.min(top, body.scrollHeight - body.clientHeight))
        // 離很遠 (點了別段、拖了進度) 直接跳；附近才平滑捲。平滑捲有時不動 (分頁在背景)，過一下補正
        const far = force || Math.abs(to - body.scrollTop) > body.clientHeight
        tx._autoAt = Date.now()
        body.scrollTo({ top: to, behavior: far ? 'auto' : 'smooth' })
        if (!far) setTimeout(() => { if (tx._idx == idx && Math.abs(body.scrollTop - to) > 2) { tx._autoAt = Date.now(); body.scrollTop = to } }, 700)
    }

    /** 一個錄音：播放鍵、名稱、(播放中) 進度、下載 @param {DPreachNow} now */
    #trackRow(now, isNowBlock = false) {
        const p = PreachPlayer.s
        const bar = el('input', { class: 'au-bar', type: 'range', min: 0, max: 1000, step: 1, value: 0, 'aria-label': '播放進度' })
        const cur = el('span', { class: 'au-time pr-cur' })
        const remain = el('span', { class: 'au-time pr-remain' })
        bar.addEventListener('input', () => { row._seeking = true; cur.textContent = formatTime(bar.value / 1000 * (p.media.duration || 0)) })
        bar.addEventListener('change', () => { row._seeking = false; p.seek(bar.value / 1000) })
        const label = isNowBlock ? `正在播放：${now.speaker} ${now.title}${now.label ? `（${now.label}）` : ''}` : (now.label || '講道錄音')
        const row = el('div', { class: 'pr-track', 'data-url': now.url },
            el('button', { class: 'pr-play', type: 'button', onclick: () => p.playTrack(now) }),
            el('div', { class: 'pr-track-main' },
                el('div', { class: 'pr-track-label' }, label, el('span', { class: 'pr-err', text: '：載入失敗', hidden: true })),
                el('div', { class: 'au-prog pr-prog' }, cur, bar, remain)),
            el('a', { class: 'au-link pr-dl', href: now.url, target: '_blank', rel: 'noopener', download: true, title: '下載 mp3', 'aria-label': '下載 mp3' }, icon('download')),
        )
        row._bar = bar; row._cur = cur; row._remain = remain
        row._now = now
        return row
    }

    /** @param {PreachPlayer} p @param {HTMLElement} root */
    #update(p, root) {
        const r = root._r
        for (const b of r.rates.children) b.classList.toggle('on', +b.dataset.rate == p.rate)

        // 正在播的若不在目前的卡片裡 (換了經文)，放在最上面
        const inCards = p.cur != null && [...r.cards.querySelectorAll('.pr-track')].some(a1 => a1.dataset.url == p.cur.url)
        const needNow = p.cur != null && !inCards && (p.isPlaying || p.media.currentTime > 0)
        if (!needNow) r.now.replaceChildren()
        else if (r.now.firstChild?.dataset.url != p.cur.url) r.now.replaceChildren(this.#trackRow(p.cur, true))

        for (const row of root.querySelectorAll('.pr-track')) {
            const on = row.dataset.url == p.cur?.url
            const playing = on && p.isPlaying
            row.classList.toggle('on', on)
            const btn = row.querySelector('.pr-play')
            btn.replaceChildren(icon(playing ? 'pause' : 'play'))
            btn.setAttribute('aria-label', playing ? '暫停' : '播放')
            row.querySelector('.pr-prog').hidden = !on
            row.querySelector('.pr-err').hidden = !(on && p.hasError)
        }
        this.#updateTime(p, root)
    }

    /** @param {PreachPlayer} p @param {HTMLElement} root */
    #updateTime(p, root) {
        const m = p.media
        // 播放時，沒在播的另一位講員的卡片縮到只剩標題 (點標題可展開)
        const playingCard = p.cur != null && (p.isPlaying || p.media.currentTime > 0) ? [...root._r.cards.querySelectorAll('.pr-card')].find(c => c.querySelector('.pr-track.on')) : null
        for (const c of root._r.cards.querySelectorAll('.pr-card')) c.classList.toggle('pr-min', playingCard != null && c != playingCard)
        if (playingCard !== (root._playingCard ?? null)) { // 換了在播的卡片 (開始播放)
            root._playingCard = playingCard
            if (playingCard != null) this.#revealCard(playingCard)
        }
        const d = m.duration
        for (const row of root.querySelectorAll('.pr-track.on')) {
            if (!row._seeking) {
                row._cur.textContent = formatTime(m.currentTime)
                row._bar.value = isFinite(d) && d > 0 ? Math.round(m.currentTime / d * 1000) : 0
            }
            row._remain.textContent = isFinite(d) ? '-' + formatTime(d - m.currentTime) : '-:--'
            row._bar.disabled = !isFinite(d)
        }
        for (const tx of root.querySelectorAll('.pr-tx')) this.#updateTx(p, tx)
    }
}
