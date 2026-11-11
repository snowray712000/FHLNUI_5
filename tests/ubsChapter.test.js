import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import fs from 'node:fs'

// isRDLocation 讀 location：測試環境沒有，先放一個開發環境的
vi.stubGlobal('location', { origin: 'http://127.0.0.1:5173', hostname: '127.0.0.1' })
const { ubsChapterUrl, ubsChapterAsync, ubs4WordAsync, parseUbsChapter, resetUbsChapterCache } = await import('../index/UbsChapter.es2023.js')

const LIST = fs.readFileSync(new URL('../index/ubs_verses.json', import.meta.url), 'utf8')

/** 一節的整章回應 (parsing=0：只有 wid=0 那筆) */
const verse = (sec, ubs, word, ubs4Word) => ({
    sec, ubs, ...(ubs4Word != null ? { ubs4Word } : {}), record_count: 1, record: [{ id: 24216 + sec, wid: 0, sec, word }],
})
const chapterJson = verses => ({ status: 'success', scope: 'chapter', N: 0, engs: 'Mark', chap: 1, verses })
const MARK1 = chapterJson([
    verse(1, 'ubs6', 'u6-1', 'u4-1'), verse(2, 'ubs6', 'u6-2', 'u4-2'), verse(3, 'ubs4', 'u4-3'), verse(4, 'ubs6', 'u6-4', 'u4-4'),
])

/** fetch 假貨：清單檔回真的，qp-nui 照 handler 回 */
function stubFetch(handler) {
    const calls = []
    vi.stubGlobal('fetch', vi.fn(async url => {
        url = String(url)
        if (url.includes('ubs_verses.json')) return new Response(LIST)
        calls.push(url)
        return handler(url)
    }))
    return calls
}
const ok = jo => new Response(JSON.stringify(jo))

beforeEach(() => resetUbsChapterCache())
afterEach(() => vi.restoreAllMocks())

describe('ubsChapterUrl', () => {
    it('開發時走本機 proxy，整章、parsing=0、gb=0', () => {
        expect(ubsChapterUrl(41, 1)).toBe('http://127.0.0.1:15600/json/qp-nui.php?engs=Mark&chap=1&gb=0&parsing=0')
    })
    it('書名含空白要編碼', () => {
        expect(ubsChapterUrl(46, 1)).toContain('engs=1%20Cor&')
    })
})

describe('parseUbsChapter', () => {
    it('只留 ubs5 / ubs6 的節，附 word 與 ubs4Word', () => {
        const m = parseUbsChapter(MARK1)
        expect([...m.keys()]).toEqual([1, 2, 4])
        expect(m.get(1)).toEqual({ ubs: 'ubs6', word: 'u6-1', ubs4Word: 'u4-1' })
    })
    it('不是整章的成功回應 (舊後端把整章當 sec=0) 丟錯', () => {
        expect(() => parseUbsChapter({ status: 'success', record_count: 0, record: [] })).toThrow(/整章/)
    })
    it('status 不是 success 丟錯', () => {
        expect(() => parseUbsChapter({ status: 'fail' })).toThrow()
    })
    it('壞掉的節 (沒有 word) 略過，不讓整章失敗', () => {
        const m = parseUbsChapter(chapterJson([{ sec: 1, ubs: 'ubs6', record: [] }, verse(2, 'ubs6', 'x', 'y')]))
        expect([...m.keys()]).toEqual([2])
    })
})

describe('ubsChapterAsync', () => {
    it('清單裡沒有的章不打後端，回空 Map', async () => {
        const calls = stubFetch(() => ok(MARK1))
        const m = await ubsChapterAsync(40, 1) // 太 1
        expect(m.size).toBe(0)
        expect(calls).toEqual([])
    })
    it('不是新約、章不合理也不打', async () => {
        const calls = stubFetch(() => ok(MARK1))
        expect((await ubsChapterAsync(1, 1)).size).toBe(0)
        expect((await ubsChapterAsync(41, 0)).size).toBe(0)
        expect(calls).toEqual([])
    })
    it('同一章同時多處要只打一次，之後從快取', async () => {
        const calls = stubFetch(() => ok(MARK1))
        const [a, b] = await Promise.all([ubsChapterAsync(41, 1), ubsChapterAsync(41, 1)])
        await ubsChapterAsync(41, 1)
        expect(a).toBe(b)
        expect(a.get(4).word).toBe('u6-4')
        expect(calls.length).toBe(1)
    })
    it('不同章各打一次', async () => {
        const calls = stubFetch(() => ok(MARK1))
        await ubsChapterAsync(41, 1)
        await ubsChapterAsync(41, 2)
        expect(calls.length).toBe(2)
        expect(calls[1]).toContain('chap=2')
    })
    it('後端沒有 qp-nui.php (404)：回 null，之後整個網頁期間不再試', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => { })
        const calls = stubFetch(() => new Response('not found', { status: 404, statusText: 'Not Found' }))
        expect(await ubsChapterAsync(41, 1)).toBeNull()
        expect(await ubsChapterAsync(41, 2)).toBeNull()
        expect(await ubsChapterAsync(44, 1)).toBeNull()
        expect(calls.length).toBe(1)
    })
    it('舊後端 (成功但沒有 scope)：同樣當作不支援', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => { })
        const calls = stubFetch(() => ok({ status: 'success', record_count: 0, N: 0, record: [] }))
        expect(await ubsChapterAsync(41, 1)).toBeNull()
        expect(await ubsChapterAsync(41, 2)).toBeNull()
        expect(calls.length).toBe(1)
    })
    it('暫時失敗 (503)：這一章 30 秒內不重打，過了再試；其他章不受影響', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => { })
        vi.useFakeTimers()
        try {
            let fail = true
            const calls = stubFetch(() => fail ? new Response('busy', { status: 503, statusText: 'Service Unavailable' }) : ok(MARK1))
            expect(await ubsChapterAsync(41, 1)).toBeNull()
            expect(await ubsChapterAsync(41, 1)).toBeNull()
            expect(calls.length).toBe(1)
            fail = false
            expect((await ubsChapterAsync(41, 2)).size).toBe(3) // 別章照打
            vi.advanceTimersByTime(31000)
            expect((await ubsChapterAsync(41, 1)).size).toBe(3)
            expect(calls.length).toBe(3)
        } finally { vi.useRealTimers() }
    })
    it('網路錯誤 (fetch 丟例外) 也回 null，不丟出去', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => { })
        stubFetch(() => { throw new TypeError('Failed to fetch') })
        await expect(ubsChapterAsync(41, 1)).resolves.toBeNull()
    })
})

describe('ubs4WordAsync', () => {
    it('UBS5 / UBS6 的節回 UBS4 原文', async () => {
        stubFetch(() => ok(MARK1))
        expect(await ubs4WordAsync(41, 1, 2)).toBe('u4-2')
    })
    it('UBS4 的節、拿不到整章：null (呼叫端退回逐節 qp.php)', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => { })
        stubFetch(() => ok(MARK1))
        expect(await ubs4WordAsync(41, 1, 3)).toBeNull()
        resetUbsChapterCache()
        stubFetch(() => new Response('x', { status: 404, statusText: 'Not Found' }))
        expect(await ubs4WordAsync(41, 1, 2)).toBeNull()
    })
})
