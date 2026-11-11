import { describe, it, expect } from 'vitest'
import { composeUbsDTexts } from '../index/ubsDTexts.es2023.js'
import { split_wu_plus } from '../index/cvt_others_wu_plus.js'
import { attach_sn_text } from '../index/attach_sn_text.js'

/** 離線資料 (`word<WG123>`，換行) → cvt_others 做完 DOM 解析後的 DText 串：文字、SN 標記 (tp2)、換行 (isBr) */
function raw2dt(raw) {
    const out = []
    const push = t => t.split(/(\n)/).forEach(p => { if (p === '\n') out.push({ isBr: 1 }); else if (p !== '') out.push({ w: p }) })
    let last = 0
    for (const m of raw.matchAll(/<W([AT]?)([HG])(\d+)([a-z]?)>/g)) {
        if (m.index > last) push(raw.slice(last, m.index))
        out.push({ w: `<${m[3]}>`, sn: m[3], tp: m[2], tp2: `W${m[1]}${m[2]}` })
        last = m.index + m[0].length
    }
    if (last < raw.length) push(raw.slice(last))
    return out
}
/** cvt_others 的順序：split_wu_plus → attach_sn_text → (這裡) */
const stream = raw => attach_sn_text(split_wu_plus(raw2dt(raw)), 'fhlwh')
const ALL = { scope: 'all', how: 'inline' }
/** 畫出來的字：標籤 `[u6:` `]` 照寫，其他版本的一組寫成 `{[u4,u5:字]}`，SN 標記不寫，換行寫 ⏎ */
const show = dts => dts.map(d => d.ubs ? (d.ubs.kind == 'bk' ? d.ubs.text : `{${d.w}}`) : d.isBr ? '⏎' : d.tp2 ? '' : d.w).join('')
const run = (raw, entry, view = ALL) => { const r = composeUbsDTexts(stream(raw), { entry, view }); return r && show(r) }

describe('composeUbsDTexts：UBS4 的節 (只有韋式不一樣)', () => {
    const RAW = 'Ἰωαθὰμ<WG2488> δὲ<WG1161> ἐγέννησεν<WG1080> τὸν<WG3588> + Ἀχάς<WG881> + Ἀχάζ<WG881> +, '
    it('畫 UBS4 的字 + [u6,u4,u5:字][w:字]，韋式那段不再原樣畫出來', () => {
        expect(run(RAW)).toBe('Ἰωαθὰμ δὲ ἐγέννησεν τὸν [u6,u4,u5:Ἀχάζ,]{[w:Ἀχάς,]} ')
    })
    it('差異不顯示：只有 UBS4 的字', () => {
        expect(run(RAW, undefined, { scope: 'off', how: 'inline' })).toBe('Ἰωαθὰμ δὲ ἐγέννησεν τὸν Ἀχάζ, ')
    })
    it('只顯示 UBS 差異：韋式的差異不畫標籤', () => {
        expect(run(RAW, undefined, { scope: 'u', how: 'inline' })).toBe('Ἰωαθὰμ δὲ ἐγέννησεν τὸν Ἀχάζ, ')
    })
    it('括號是編者的意見，也比：可1:7 [u6,u4,u5:μου][w:(μου)]', () => {
        const s = run('Ἔρχεται<WG2064> ὁ<WG3588> ἰσχυρότερός<WG2478> μου<WG1473> ὀπίσω<WG3694> + (μου<WG1473>) + μου<WG1473> +, ')
        expect(s).toBe('Ἔρχεται ὁ ἰσχυρότερός μου ὀπίσω [u6,u4,u5:μου,]{[w:(μου),]} ')
    })
    it('韋式那段是空的 (多了字)：[u6,u4,u5:字][w:無]', () => {
        expect(run('ἐν<WG1722> τῷ<WG3588> + + ὕδατι<WG5204> +,')).toBe('ἐν τῷ [u6,u4,u5:ὕδατι,]{[w:無]}')
    })
    it('一點差異都沒有：原封不動', () => {
        const s = stream('Καθὼς<WG2531> γέγραπται<WG1125> ἐν<WG1722> τῷ<WG3588> προφήτῃ<WG4396>,')
        expect(composeUbsDTexts(s, { view: ALL })).toBe(s)
    })
})

describe('composeUbsDTexts：UBS5 / UBS6 的節 (最新版的字來自後端)', () => {
    it('可1:1：u6 多了字，UBS4 / UBS5 是 (υἱοῦ θεοῦ)，韋式沒有', () => {
        const s = run('Ἀρχὴ<WG746> τοῦ<WG3588> εὐαγγελίου<WG2098> Ἰησοῦ<WG2424> Χριστοῦ<WG5547> + + (υἱοῦ<WG5207> θεοῦ<WG2316>) +.',
            { ubs: 'ubs6', word: 'Ἀρχὴ τοῦ εὐαγγελίου Ἰησοῦ Χριστοῦ + + υἱοῦ τοῦ θεοῦ +.' })
        expect(s).toBe('Ἀρχὴ τοῦ εὐαγγελίου Ἰησοῦ Χριστοῦ [u6:υἱοῦ τοῦ θεοῦ.]{[u4,u5:(υἱοῦ θεοῦ).]}{[w:無]}')
    })
    it('可1:1 差異不顯示：就是最新版的字，標點也是最新版的', () => {
        const s = run('Ἀρχὴ<WG746> τοῦ<WG3588> εὐαγγελίου<WG2098> Ἰησοῦ<WG2424> Χριστοῦ<WG5547> + + (υἱοῦ<WG5207> θεοῦ<WG2316>) +.',
            { ubs: 'ubs6', word: 'Ἀρχὴ τοῦ εὐαγγελίου Ἰησοῦ Χριστοῦ + + υἱοῦ τοῦ θεοῦ +.' }, { scope: 'off', how: 'inline' })
        expect(s).toBe('Ἀρχὴ τοῦ εὐαγγελίου Ἰησοῦ Χριστοῦ υἱοῦ τοῦ θεοῦ.')
    })
    it('可2:12：換字，UBS4 / UBS5 / 韋式相同寫在一起；換行不受影響', () => {
        const raw = 'καὶ<WG2532> ἠγέρθη<WG1453> \nἐξῆλθεν<WG1831> ἔμπροσθεν<WG1715> πάντων<WG3956>, \nκαὶ<WG2532> δοξάζειν<WG1392> τὸν<WG3588> θεὸν<WG2316> + (λέγοντας<WG3004>) + λέγοντας<WG3004> + ὅτι<WG3754>'
        const word = 'καὶ ἠγέρθη \nἐξῆλθεν ἐναντίον πάντων, \nκαὶ δοξάζειν τὸν θεὸν + (λέγοντας) + λέγοντας + ὅτι'
        expect(run(raw, { ubs: 'ubs6', word })).toBe('καὶ ἠγέρθη ⏎ἐξῆλθεν [u6:ἐναντίον]{[u4,u5,w:ἔμπροσθεν]} πάντων, ⏎καὶ δοξάζειν τὸν θεὸν [u6,u4,u5:λέγοντας]{[w:(λέγοντας)]} ὅτι')
    })
    it('可3:20：最新版少一個字 (ὁ)：[u6:無] 放在前一個字後面，收尾括號與下一個字在同一個 DText 也切得開', () => {
        const raw = 'καὶ<WG2532> συνέρχεται<WG4905> πάλιν<WG3825> (ὁ<WG3588>) ὄχλος<WG3793>, \nὥστε<WG5620> μὴ<WG3361>'
        const word = 'καὶ συνέρχεται πάλιν ὄχλος, \nὥστε μὴ'
        expect(run(raw, { ubs: 'ubs6', word })).toBe('καὶ συνέρχεται πάλιν [u6:無]{[u4,u5,w:(ὁ)]} ὄχλος, ⏎ὥστε μὴ')
    })
    it('UBS5 的節：u5 = u6，UBS4 與韋式一組', () => {
        const raw = 'ὃς<WG3739> ἂν<WG302> λέγῃ<WG3004> αὐτῷ<WG846>'
        expect(run(raw, { ubs: 'ubs5', word: 'ὃς ἐὰν λέγῃ αὐτῷ' })).toBe('ὃς [u6,u5:ἐὰν]{[u4,w:ἂν]} λέγῃ αὐτῷ')
    })
    it('字沒變的地方保留帶 SN 的 DText (可以點)；u6 改過的字是純文字', () => {
        const r = composeUbsDTexts(stream('ἐν<WG1722> τῷ<WG3588> ἔμπροσθεν<WG1715> πάντων<WG3956>'), { entry: { ubs: 'ubs6', word: 'ἐν τῷ ἐναντίον πάντων' }, view: ALL })
        const dt = w => r.find(d => d.w?.trim() == w)
        expect(dt('ἐν').sn).toBe('1722')
        expect(dt('πάντων').sn).toBe('3956')
        expect(dt('ἐναντίον').sn).toBeUndefined()
        expect(r.some(d => d.w?.trim() == 'ἔμπροσθεν' && d.sn != null)).toBe(false)
    })
    it('只顯示 UBS 差異 / 只顯示韋式差異：關掉的版本從標籤拿掉，只剩一組就不畫', () => {
        const raw = 'ἐξῆλθεν<WG1831> ἔμπροσθεν<WG1715> πάντων<WG3956>'
        const entry = { ubs: 'ubs6', word: 'ἐξῆλθεν ἐναντίον πάντων' }
        expect(run(raw, entry, { scope: 'u', how: 'inline' })).toBe('ἐξῆλθεν [u6:ἐναντίον]{[u4,u5:ἔμπροσθεν]} πάντων')
        // 韋式與 UBS4 相同，只看韋式差異時 u6 以外只剩 w 一組，標籤照畫
        expect(run(raw, entry, { scope: 'w', how: 'inline' })).toBe('ἐξῆλθεν [u6:ἐναντίον]{[w:ἔμπροσθεν]} πάντων')
    })
    it('點擊展開：DText 帶 how', () => {
        const r = composeUbsDTexts(stream('ἐξῆλθεν<WG1831> ἔμπροσθεν<WG1715> πάντων<WG3956>'), { entry: { ubs: 'ubs6', word: 'ἐξῆλθεν ἐναντίον πάντων' }, view: { scope: 'all', how: 'click' } })
        const g = r.find(d => d.ubs?.kind == 'g')
        expect(g.ubs).toEqual({ kind: 'g', vers: ['u4', 'u5', 'w'], text: 'ἔμπροσθεν', how: 'click' })
    })
    it('輸入的 DText 不會被改 (退回舊畫法時要用)', () => {
        const s = stream('τὸν<WG3588> + Ἀχάς<WG881> + Ἀχάζ<WG881> +,')
        const copy = JSON.stringify(s)
        composeUbsDTexts(s, { view: ALL })
        expect(JSON.stringify(s)).toBe(copy)
    })
})

describe('composeUbsDTexts：處理不了就回 null (呼叫端退回舊畫法)', () => {
    it('有 children (巢狀) 的 DText', () => {
        const s = stream('τὸν<WG3588> + Ἀχάς<WG881> + Ἀχάζ<WG881> +,')
        s.splice(1, 0, { children: [{ w: 'x' }] })
        expect(composeUbsDTexts(s, { view: ALL })).toBeNull()
    })
    it('後端回的最新版是空的：不亂畫', () => {
        const s = stream('ἐν<WG1722> τῷ<WG3588>')
        expect(composeUbsDTexts(s, { entry: { ubs: 'ubs6', word: '' }, view: ALL })).toBeNull()
    })
})
