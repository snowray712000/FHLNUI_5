/**
 * 講道逐字稿 (WebVTT 字幕)：解析與查詢。解析是純函式 (tests/preachVtt.test.js)。
 *
 * 檔案由 `npm run gen:preachvtt` (tools/gen_preach_vtt.mjs) 放進 index/preach_vtt/：
 *   index.json                       { "10/59/N59_1_12_1_13": "proofread", … }
 *   10/59/N59_1_12_1_13.vtt          key = 錄音網址 cbolcom/ 之後、去掉 .mp3
 * 錄音網址 https://media.fhl.net/cbolcom/10/59/N59_1_12_1_13.mp3 → key 10/59/N59_1_12_1_13
 */
import { fetchJsonAsync, fetchTextAsync } from './fetchAsync.es2023.js'
import { BookRegistry } from './BookRegistry.es2023.js'

/**
 * @typedef {{id:string, start:number, end:number, text:string}} DVttCue 秒
 * @typedef {{meta:Record<string,string>, cues:DVttCue[]}} DVtt
 */

/** "01:30.220"、"1:02:03.5" → 秒；不合格式回傳 NaN @param {string} s */
export function parseVttTime(s) {
    const m = String(s).trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/)
    if (m == null) return NaN
    return (+(m[1] ?? 0)) * 3600 + (+m[2]) * 60 + (+m[3])
}

/**
 * @param {string} text .vtt 全文
 * @returns {DVtt}
 */
export function parseVtt(text) {
    const blocks = String(text ?? '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)
    /** @type {Record<string,string>} */
    const meta = {}
    /** @type {DVttCue[]} */
    const cues = []
    for (const blk of blocks) {
        const lines = blk.split('\n').filter(a1 => a1 != '')
        if (lines.length == 0 || /^WEBVTT/.test(lines[0])) continue
        if (/^NOTE\b/.test(lines[0])) {
            for (const line of lines.slice(1)) {
                const i = line.indexOf(':')
                if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim()
            }
            continue
        }
        const iTime = lines.findIndex(a1 => a1.includes('-->'))
        if (iTime < 0) continue
        const [a, b] = lines[iTime].split('-->')
        const start = parseVttTime(a)
        const end = parseVttTime(b.trim().split(/\s+/)[0])
        if (isNaN(start)) continue
        cues.push({
            id: iTime > 0 ? lines[0] : String(cues.length + 1),
            start,
            end: isNaN(end) ? start : end,
            text: lines.slice(iTime + 1).join('\n').replace(/<[^>]+>/g, ''),
        })
    }
    return { meta, cues }
}

/**
 * 時間 t 落在哪一段 (start <= t 的最後一段)；在第一段之前回傳 -1
 * @param {DVttCue[]} cues 依 start 排好 @param {number} t 秒
 */
export function cueIndexAt(cues, t) {
    let lo = 0, hi = cues.length - 1, re = -1
    while (lo <= hi) {
        const mid = (lo + hi) >> 1
        if (cues[mid].start <= t) { re = mid; lo = mid + 1 }
        else hi = mid - 1
    }
    return re
}

/** 錄音網址 → index.json 的 key；不是 cbolcom 的網址回傳 null @param {string} url */
export function vttKeyOfUrl(url) {
    return String(url ?? '').match(/\/cbolcom\/(.+)\.mp3$/)?.[1] ?? null
}

const ROOT = './index/preach_vtt/'
/** @type {Promise<Record<string,string>>|null} */
let indexP = null
/** @type {Map<string, Promise<DVtt>>} */
const cache = new Map()

/** 這個錄音有沒有逐字稿 (載入 index.json；失敗當作沒有) @param {string} url */
export async function hasVttAsync(url) {
    const key = vttKeyOfUrl(url)
    if (key == null) return false
    indexP ??= fetchJsonAsync(ROOT + 'index.json', { timeout: 20000 }).catch(err => {
        console.warn('講道逐字稿清單載入失敗', err)
        indexP = null
        return {}
    })
    return key in (await indexP)
}

/** @param {string} url 錄音網址 @returns {Promise<DVtt>} */
export function loadVttAsync(url) {
    const key = vttKeyOfUrl(url)
    if (!cache.has(key)) {
        const p = fetchTextAsync(ROOT + key + '.vtt', { timeout: 20000 }).then(parseVtt)
        p.catch(() => cache.delete(key))
        cache.set(key, p)
    }
    return cache.get(key)
}

/**
 * 秒 → "9:05"；withHour 時一律 "0:09:05" / "1:02:03"。
 * 超過 1 小時的錄音整篇都用 withHour，免得 "1:02:03" 與 "62:03" 混著、[分:秒] 的說明也不對
 * @param {number} sec @param {boolean} [withHour]
 */
export function formatClock(sec, withHour = false) {
    const t = Math.max(0, Math.floor(isFinite(sec) ? sec : 0))
    const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = String(t % 60).padStart(2, '0')
    return h || withHour ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/** 這篇要不要用 時:分:秒 (長度 ≥ 1 小時；NOTE 的 duration，沒有就看最後一段) @param {DVtt} vtt */
export function isLongVtt(vtt) {
    const d = parseVttTime(vtt.meta?.duration ?? '')
    const last = vtt.cues?.at(-1)
    return (isNaN(d) ? Math.max(last?.end ?? 0, last?.start ?? 0) : d) >= 3600
}

/**
 * 逐字稿 → 給人 / AI 看的純文字。連續幾段併成一段落 (段落開始後滿 paraSec 秒才另起)，
 * withTime 時每段落開頭標 [9:05] (該段落在錄音中的開始時間)，比每句都標乾淨，AI 仍可以說「約 9 分處」
 * @param {DVtt} vtt
 * @param {{speaker?:string, title?:string, url?:string, withTime?:boolean, paraSec?:number, passage?:DPassageText|null}} [opt]
 *   passage：講的那段經文，放在逐字稿前面 (給 AI 對照)
 */
export function transcriptText(vtt, opt = {}) {
    const { speaker = '', title = '', url = '', withTime = true, paraSec = 60, passage = null } = opt
    const meta = vtt.meta ?? {}
    const long = isLongVtt(vtt)
    const head = [`講道逐字稿：${[speaker, title].filter(a1 => a1).join('｜')}`]
    if (url) head.push(`錄音：${url}`)
    if (meta.duration) head.push(`長度：${meta.duration.replace(/\.\d+$/, '')}`)
    const notes = [meta.status == 'proofread' ? '語音辨識後經人工校對' : '語音辨識草稿，未校對']
    if (withTime) notes.push(`[${long ? '時:分:秒' : '分:秒'}] 是該段在錄音中開始的時間 (自動對齊，可能差幾秒)`)
    notes.push('「……」表示停頓或未完成句，不是刪節')
    head.push(`說明：${notes.join('；')}。`)

    /** @type {string[]} */
    const paras = []
    let cur = [], start = 0
    const flush = () => {
        if (cur.length) paras.push((withTime ? `[${formatClock(start, long)}] ` : '') + cur.join(''))
        cur = []
    }
    for (const c of vtt.cues ?? []) {
        if (cur.length && c.start - start >= paraSec) flush()
        if (cur.length == 0) start = c.start
        cur.push(c.text.replace(/\n/g, ''))
    }
    flush()
    const parts = [head.join('\n')]
    if (passage?.verses.length) {
        const cross = passage.verses.some(a1 => a1.chap != passage.verses[0].chap)
        parts.push(`經文（${passage.version}）${passage.label}\n`
            + passage.verses.map(a1 => `${cross ? `${a1.chap}:` : ''}${a1.sec} ${a1.text}`).join('\n'))
        parts.push('逐字稿')
    }
    return parts.join('\n\n') + '\n\n' + paras.join('\n\n') + '\n'
}

/**
 * @typedef {{book:number, c1:number, v1:number, c2:number, v2:number}} DPassage
 * @typedef {{version:string, label:string, verses:{chap:number, sec:number, text:string}[]}} DPassageText
 */

/**
 * 錄音檔名 → 經文範圍：N59_1_12_1_13 → 雅各書 1:12 到 1:13。0 章 (書卷導論) 或格式不符回傳 null
 * @param {string} key vttKeyOfUrl 的結果，或檔名
 * @returns {DPassage|null}
 */
export function passageOfKey(key) {
    const m = String(key ?? '').match(/(?:^|\/)[NO](\d+)_(\d+)_(\d+)_(\d+)_(\d+)$/)
    if (m == null) return null
    const [book, c1, v1, c2, v2] = m.slice(1).map(Number)
    if (c1 == 0 || v1 == 0) return null
    return { book, c1, v1, c2, v2 }
}

/** 1:12-13、1:26-2:2、1:1 @param {DPassage} p */
export function passageRangeText(p) {
    if (p.c1 == p.c2) return p.v1 == p.v2 ? `${p.c1}:${p.v1}` : `${p.c1}:${p.v1}-${p.v2}`
    return `${p.c1}:${p.v1}-${p.c2}:${p.v2}`
}

/**
 * 講道錄音那段經文 (FHL和合本，qsb.php)。查不到 / 失敗回傳 null (複製時就不附經文)
 * @param {string} url 錄音網址 @param {boolean} [gb]
 * @returns {Promise<DPassageText|null>}
 */
export async function loadPassageAsync(url, gb = false) {
    const p = passageOfKey(vttKeyOfUrl(url))
    if (p == null || !BookRegistry.isCanon(p.book)) return null
    const range = passageRangeText(p)
    try {
        const root = window.fhl?.urlJSON ?? '/json/'
        const qs = new URLSearchParams({ qstr: BookRegistry.nameShort(p.book, gb) + range, version: 'unv', gb: gb ? 1 : 0, strong: 0 })
        const jo = await fetchJsonAsync(`${root}qsb.php?${qs}`, { timeout: 20000 })
        const verses = (jo?.record ?? [])
            .filter(a1 => a1.bible_text && a1.bible_text != 'a') // 'a' = 併入上節
            .map(a1 => ({ chap: +a1.chap, sec: +a1.sec, text: String(a1.bible_text).trim() }))
        if (verses.length == 0) return null
        return { version: 'FHL和合本', label: `${BookRegistry.nameFull(p.book, gb)} ${range}`, verses }
    } catch (err) {
        console.warn('講道經文載入失敗', err)
        return null
    }
}


// ---- 摘要 (試作)：{key}-summary.md，文中 [mm:ss] 是時間標記，點了跳到那裡 ----
/** @type {Promise<string[]>|null} */
let sumIndexP = null
/** 這個錄音有沒有摘要 @param {string} url */
export async function hasSummaryAsync(url) {
    const key = vttKeyOfUrl(url)
    if (key == null) return false
    sumIndexP ??= fetchJsonAsync(ROOT + 'summaries.json', { timeout: 20000 }).catch(() => { sumIndexP = null; return [] })
    return (await sumIndexP).includes(key)
}
/** @param {string} url @returns {Promise<string>} md 全文 */
export function loadSummaryAsync(url) {
    return fetchTextAsync(ROOT + vttKeyOfUrl(url) + '-summary.md', { timeout: 20000 })
}

/** "[01:24]" 內的 "01:24" / "1:02:03" → 秒；不合格式 NaN @param {string} s */
export function clockToSec(s) {
    return parseVttTime(s.length <= 5 && /^\d+:\d\d$/.test(s) ? '00:' + s.padStart(5, '0') : s)
}

/**
 * 一行文字切成片段：{t:'text'|'b'|'time', v, sec?}。**粗體**、[mm:ss] 時間標記
 * @param {string} line
 */
export function inlineParts(line) {
    /** @type {{t:string, v:string, sec?:number}[]} */
    const re = []
    for (const s of String(line).split(/(\*\*[^*]+\*\*|\[\d{1,2}:\d{2}(?::\d{2})?\])/)) {
        if (s == '') continue
        if (/^\*\*[^*]+\*\*$/.test(s)) re.push({ t: 'b', v: s.slice(2, -2) })
        else if (/^\[\d{1,2}:\d{2}(?::\d{2})?\]$/.test(s)) re.push({ t: 'time', v: s.slice(1, -1), sec: clockToSec(s.slice(1, -1)) })
        else re.push({ t: 'text', v: s })
    }
    return re
}

/**
 * 摘要的時間標記是逐字稿某段開始的秒數取整 ([02:44] ↔ 02:44.780 那段)：取開始時間最接近的一段，差 1.5 秒以上算對不到 (-1)
 * @param {DVttCue[]} cues 依 start 排好 @param {number} sec
 */
export function cueIndexOfMark(cues, sec) {
    if (!(sec >= 0) || !Array.isArray(cues)) return -1
    const i = cueIndexAt(cues, sec)
    let re = -1, best = 1.5
    for (const j of [i, i + 1]) {
        const d = Math.abs((cues[j]?.start ?? Infinity) - sec)
        if (d < best) { best = d; re = j }
    }
    return re
}

/**
 * @typedef {{t:'time', v:string, sec:number, i?:number, at?:number}} DSumTime i 對到逐字稿第幾段 (-1 對不到)；at 點了從幾秒播
 * @typedef {{t:'text'|'b', v:string} | DSumTime | {t:'range', from:DSumTime, to:DSumTime, n:number}} DSumPart
 */
const RANGE_DASH = /^\s*[-–—~～]\s*$/
/**
 * 一行裡接連出現 (中間只隔空白) 的時間標記，對到逐字稿相連的段落就併成範圍：
 * [02:20] [02:44] [02:55] [03:13] [03:29] 是第 8、10、11、12、13 段 → [02:20] [02:44]–[03:29]。
 * 原文已寫成 [02:44]-[03:29] 的也當範圍。時間標記另加 i 與 at (對到的段落開始時間，對不到用標記本身)
 * @param {DSumPart[]} parts inlineParts 的結果 @param {DVttCue[]} cues
 * @returns {DSumPart[]}
 */
export function groupTimeMarks(parts, cues) {
    /** @param {DSumTime} a */
    const mark = a => { const i = cueIndexOfMark(cues, a.sec); return { ...a, i, at: i >= 0 ? cues[i].start : a.sec } }
    const re = []
    for (let k = 0; k < parts.length;) {
        if (parts[k].t != 'time') { re.push(parts[k++]); continue }
        // 收一串：標記之間只能是空白、什麼都沒有、或 - (原文寫的範圍)
        const marks = [mark(/** @type {DSumTime} */(parts[k]))], dash = []
        let j = k + 1
        for (; ;) {
            const sep = parts[j]?.t == 'text' ? parts[j] : null
            const isDash = sep != null && RANGE_DASH.test(sep.v)
            const next = parts[sep == null ? j : j + 1]
            if (next?.t != 'time' || (sep != null && !isDash && !/^\s*$/.test(sep.v))) break
            dash.push(isDash)
            marks.push(mark(/** @type {DSumTime} */(next)))
            j += sep == null ? 1 : 2
        }
        let s = 0
        for (let m = 1; m <= marks.length; m++) {
            const prev = marks[m - 1], cur = marks[m]
            if (cur != null && (dash[m - 1] || (prev.i >= 0 && cur.i == prev.i + 1))) continue
            if (s > 0) re.push({ t: 'text', v: ' ' })
            const from = marks[s]
            re.push(m - s == 1 ? from : { t: 'range', from, to: prev, n: from.i >= 0 && prev.i >= from.i ? prev.i - from.i + 1 : m - s })
            s = m
        }
        k = j
    }
    return re
}

/**
 * 摘要 md → 區塊：標題 `## x`、清單 `- x`、段落
 * @param {string} md
 * @param {DVttCue[]} [cues] 給了就把對到逐字稿相連段落的時間標記併成範圍 (groupTimeMarks)
 * @returns {{kind:'h'|'li'|'p', level?:number, parts:DSumPart[]}[]}
 */
/** 摘要的最後修改日期 (gen 寫在第一行的 <!-- modified: 2026-12-12 -->)，沒有回 '' @param {string} md */
export function summaryModifiedOf(md) {
    return String(md ?? '').match(/^\s*<!--\s*modified:\s*([^\s>]+)\s*-->/)?.[1] ?? ''
}

export function parseSummary(md, cues) {
    const re = []
    const parts = s => cues == null ? inlineParts(s) : groupTimeMarks(inlineParts(s), cues)
    for (const raw of String(md ?? '').replace(/\r\n?/g, '\n').split('\n')) {
        const line = raw.trim()
        if (line == '' || /^<!--.*-->$/.test(line)) continue // gen 寫的 <!-- modified: 日期 -->
        const h = line.match(/^#{1,6}\s+(.*)$/)
        if (h) re.push({ kind: 'h', level: line.match(/^#+/)[0].length, parts: parts(h[1]) })
        else if (/^[-*]\s+/.test(line)) re.push({ kind: 'li', parts: parts(line.replace(/^[-*]\s+/, '')) })
        else re.push({ kind: 'p', parts: parts(line) })
    }
    return re
}
