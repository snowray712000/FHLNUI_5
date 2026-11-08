import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { getUbsView, setUbsView, qpUbsQuery } from '../index/UbsVersion.es2023.js'
import { ubsTokens, diffHunks, cellsOf, countKinds, defaultBook } from '../index/ubsDiff.es2023.js'

function fakeStorage(throwing = false) {
    const m = new Map()
    return {
        getItem: k => { if (throwing) throw new Error('blocked'); return m.has(k) ? m.get(k) : null },
        setItem: (k, v) => { if (throwing) throw new Error('blocked'); m.set(k, String(v)) },
        removeItem: k => { if (throwing) throw new Error('blocked'); m.delete(k) },
    }
}
afterEach(() => vi.unstubAllGlobals())

describe('UbsVersion：差異標籤的設定', () => {
    beforeEach(() => vi.stubGlobal('localStorage', fakeStorage()))

    it('預設全部差異、直接載入，改回預設就不留紀錄', () => {
        expect(getUbsView()).toEqual({ scope: 'all', how: 'inline' })
        setUbsView({ scope: 'w' })
        expect(getUbsView()).toEqual({ scope: 'w', how: 'inline' })
        setUbsView({ how: 'click' })
        expect(getUbsView()).toEqual({ scope: 'w', how: 'click' })
        setUbsView({ scope: 'all', how: 'inline' })
        expect(localStorage.getItem('fhlUbsView')).toBeNull()
    })

    it('存了不認識的值就用預設', () => {
        localStorage.setItem('fhlUbsView', JSON.stringify({ scope: 'x', how: 5 }))
        expect(getUbsView()).toEqual({ scope: 'all', how: 'inline' })
        localStorage.setItem('fhlUbsView', '壞掉')
        expect(getUbsView()).toEqual({ scope: 'all', how: 'inline' })
    })

    it('qp.php 參數：UBS4 要 disubs5=1，最新版是後端預設', () => {
        expect(qpUbsQuery('ubs4')).toBe('&disubs5=1')
        expect(qpUbsQuery('latest')).toBe('')
    })

    it('localStorage 讀寫會丟錯 (無痕) 也不影響', () => {
        vi.stubGlobal('localStorage', fakeStorage(true))
        expect(getUbsView()).toEqual({ scope: 'all', how: 'inline' })
        expect(() => setUbsView({ scope: 'off' })).not.toThrow()
    })
})

describe('ubsDiff：最新版與 UBS4 的差異字', () => {
    it('ubsTokens：+ 不算字、韋式那段不算', () => {
        expect(ubsTokens('Ἀρχὴ τοῦ + + υἱοῦ θεοῦ +.')).toEqual(['Ἀρχὴ', 'τοῦ', 'υἱοῦ', 'θεοῦ'])
        expect(ubsTokens('α + β + γ + δ')).toEqual(['α', 'γ', 'δ'])
        expect(ubsTokens('')).toEqual([])
    })

    it('一字之差：前後各帶一個沒變的字', () => {
        const h = diffHunks('ἐν αὐτῇ ἔργα οὐχ εὑρεθήσεται.', 'ἐν αὐτῇ ἔργα εὑρεθήσεται.')
        expect(h).toEqual([{ before: 'ἔργα', now: ['οὐχ'], old: [], after: 'εὑρεθήσεται' }])
    })

    it('替換、新增、刪除各自成 hunk；沒差就是空陣列', () => {
        expect(diffHunks('a b c', 'a b c')).toEqual([])
        expect(diffHunks('a X c', 'a Y c')).toEqual([{ before: 'a', now: ['X'], old: ['Y'], after: 'c' }])
        expect(diffHunks('a b c d e', 'a c d X e')).toEqual([
            { before: 'a', now: ['b'], old: [], after: 'c' },
            { before: 'd', now: [], old: ['X'], after: 'e' },
        ])
        expect(diffHunks('a b', '')).toEqual([{ before: '', now: ['a', 'b'], old: [], after: '' }])
    })

    it('舊版有韋式 / 聯式標記、新版沒有 (雅 2:3 那種)：韋式字不算差異', () => {
        // 舊：x + 韋 + 聯 + y；新：x 聯 y
        expect(diffHunks('x u y', 'x + w + u + y')).toEqual([])
        // 聯式不同才算
        expect(diffHunks('x U y', 'x + w + u + y')).toEqual([{ before: 'x', now: ['U'], old: ['u'], after: 'y' }])
    })

    it('實例 (可 1:1)：UBS6 比 UBS4 多一個 τοῦ，括號也是字的一部分', () => {
        const h = diffHunks('Ἀρχὴ τοῦ εὐαγγελίου Ἰησοῦ Χριστοῦ + + υἱοῦ τοῦ θεοῦ +.', 'Ἀρχὴ τοῦ εὐαγγελίου Ἰησοῦ Χριστοῦ + + (υἱοῦ θεοῦ) +.')
        expect(h.length).toBe(1)
        expect(h[0].now.join(' ')).toContain('υἱοῦ')
        expect(h[0].old.join(' ')).toContain('(υἱοῦ')
    })
})

describe('cellsOf：一筆差異放進哪幾格', () => {
    it('韋式 / UBS5 / UBS6 各自放在對的欄，沒改的欄寫「＝」', () => {
        const w = cellsOf('w', 'a', 'c', ['W'], ['U'])
        expect(w[0]).toContain('W'); expect(w[1]).toContain('U'); expect(w[2]).toContain('＝'); expect(w[3]).toContain('＝')
        const f5 = cellsOf('5', 'a', 'c', ['old'], ['new'])
        expect(f5[0]).toBe(''); expect(f5[1]).toContain('old'); expect(f5[2]).toContain('new'); expect(f5[3]).toContain('＝')
        const f6 = cellsOf('6', 'a', 'c', [], ['new'])
        expect(f6[1]).toContain('（無）'); expect(f6[2]).toContain('＝'); expect(f6[3]).toContain('new')
    })

    it('字會跳脫，不會把原文裡的 < & 當 html', () => {
        expect(cellsOf('5', '<a>', '&', ['x<y'], ['z'])[1]).toContain('&lt;a&gt;')
        expect(cellsOf('5', '<a>', '&', ['x<y'], ['z'])[1]).toContain('x&lt;y')
    })
})

describe('countKinds / defaultBook：書卷篩選', () => {
    const rows = [[41, 1, 1, '6'], [41, 1, 2, '6'], [41, 2, 1, 'w'], [61, 3, 10, '5'], [61, 3, 10, 'w']]
    it('筆數：全部書卷與某一卷', () => {
        expect(countKinds(rows)).toEqual({ all: 5, w: 2, 5: 1, 6: 2 })
        expect(countKinds(rows, 41)).toEqual({ all: 3, w: 1, 5: 0, 6: 2 })
        expect(countKinds(rows, 99)).toEqual({ all: 0, w: 0, 5: 0, 6: 0 })
    })
    it('預設是正在讀的那卷；沒有差異 (或舊約) 就是全部書卷 (0)', () => {
        expect(defaultBook(rows, 61)).toBe(61)
        expect(defaultBook(rows, 43)).toBe(0)
        expect(defaultBook(rows, 1)).toBe(0)
    })
})
