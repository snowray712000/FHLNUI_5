import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import zlib from 'node:zlib'
import { gnt6Words, embedGnt6Sn, wordsKey, u6SnsOf, normWord, gnt6Units } from '../index/gnt6Sn.es2023.js'
import { cleanUbs6Html } from '../index/ubs6Text.es2023.js'
import { composeUbsDTexts } from '../index/ubsDTexts.es2023.js'
import { split_wu_plus } from '../index/cvt_others_wu_plus.js'
import { attach_sn_text } from '../index/attach_sn_text.js'
import { ubsTokenInfos } from '../index/ubsDiff.es2023.js'

// UBS6 (gnt6) 的 SN (docs/z261111a)。希臘文用 \u 跳脫比較保險 (編輯器可能正規化)，但這裡的字只拿來切字與比雜湊，正規化不影響 (normWord 去重音)

/** 用一節的字做出一筆資料 (同 tools/gen_gnt6_sn.mjs 的格式) */
const rowOf = (html, sns) => /** @type {any} */ ([40, 1, 1, wordsKey(gnt6Words(html).map(a => a.w)), sns.join(' ')])

describe('gnt6Words：切字', () => {
    it('標題 h1 / h3 裡的字 (書名、英文小標、出處) 不算；標籤本身不算', () => {
        const html = '<h1>ΚΑΤΑ ΜΑΡΚΟΝ</h1>\n<h3>The Preaching</h3>\n<h3><i>(#Mt 3:1-12|)</i></h3>\nἈρχὴ τοῦ <span class="usfm-em">εὐαγγελίου</span>,<br/>'
        expect(gnt6Words(html).map(a => a.w)).toEqual(['Ἀρχὴ', 'τοῦ', 'εὐαγγελίου'])
    })
    it('省略號接在字上 (SN 標在後面，同離線新約原文)', () => {
        expect(gnt6Words('ὑπ’ αὐτοῦ, ἀλλ’ ἐν').map(a => a.w)).toEqual(['ὑπ’', 'αὐτοῦ', 'ἀλλ’', 'ἐν'])
    })
    it('字裡的 [ ] (UBS 不確定的字母) 算同一個字；整個字包在 [ ] 裡的不含括號', () => {
        expect(gnt6Words('κρ[αυγ]άζοντα πειθοῖ[ς] σοφίας [λόγοις] [ἀπο]λάβῃ ἐάν[περ].').map(a => a.w))
            .toEqual(['κρ[αυγ]άζοντα', 'πειθοῖ[ς]', 'σοφίας', 'λόγοις', '[ἀπο]λάβῃ', 'ἐάν[περ]'])
    })
    it('end 是字結束的位置', () => {
        const html = 'καὶ [λόγοις] ἀλλ’'
        for (const a of gnt6Words(html)) expect(html.slice(0, a.end).endsWith(a.w)).toBe(true)
    })
})

describe('embedGnt6Sn：把 SN 嵌回去', () => {
    const html = 'Ἀρχὴ τοῦ <span class="usfm-em">εὐαγγελίου</span> [λόγοις] ἀλλ’,<br/>'
    it('每個字後面加 <WG…>，標點、標籤、括號留在原位；- 是沒有 SN', () => {
        expect(embedGnt6Sn(html, rowOf(html, ['746', '3588', '2098', '-', '235'])))
            .toBe('Ἀρχὴ<WG746> τοῦ<WG3588> <span class="usfm-em">εὐαγγελίου<WG2098></span> [λόγοις] ἀλλ’<WG235>,<br/>')
    })
    it('字變了 (信望愛改了經文)：雜湊對不上，不嵌', () => {
        const row = rowOf(html, ['746', '3588', '2098', '3056', '235'])
        const changed = html.replace('τοῦ', 'τῆς')
        expect(embedGnt6Sn(changed, row)).toBe(changed)
    })
    it('沒有資料：原樣', () => {
        expect(embedGnt6Sn(html, undefined)).toBe(html)
    })
    it('雜湊不管重音 (oxia / tonos、NFC 與否)', () => {
        const a = 'ἐγένετο ἐγένετο', b = 'ἐγένετο ἐγένετο'
        expect(wordsKey(gnt6Words(a).map(x => x.w))).toBe(wordsKey(gnt6Words(b).map(x => x.w)))
        expect(normWord('έ')).toBe(normWord('έ'))
    })
})

describe('cleanUbs6Html：太 1:23 字面的 \\r\\n', () => {
    it('當成換行 (br 後面的換行再拿掉)', () => {
        expect(cleanUbs6Html('υἱόν,<br/>\\r\\nκαὶ')).toBe('υἱόν,<br/>καὶ')
    })
})

describe('composeUbsDTexts：最新版改過的字也有 SN (gnt6Sn 的 u6 欄)', () => {
    const raw2dt = raw => {
        const out = []
        let last = 0
        for (const m of raw.matchAll(/<WG(\d+)>/g)) {
            if (m.index > last) out.push({ w: raw.slice(last, m.index) })
            out.push({ w: `<${m[1]}>`, sn: m[1], tp: 'G', tp2: 'WG' })
            last = m.index + m[0].length
        }
        if (last < raw.length) out.push({ w: raw.slice(last) })
        return out
    }
    const stream = raw => attach_sn_text(split_wu_plus(raw2dt(raw)), 'fhlwh')
    const raw = 'Ἀρχὴ<WG746> τοῦ<WG3588> εὐαγγελίου<WG2098> Ἰησοῦ<WG2424> Χριστοῦ<WG5547> + + (υἱοῦ<WG5207> θεοῦ<WG2316>) +.'
    const entry = { ubs: /** @type {'ubs6'} */ ('ubs6'), word: 'Ἀρχὴ τοῦ εὐαγγελίου Ἰησοῦ Χριστοῦ + + υἱοῦ τοῦ θεοῦ +.' }
    const u6 = ubsTokenInfos(entry.word, 'u', true).map(a => a.t)
    const gnt6Sn = /** @type {any} */ ([41, 1, 1, 'x', 'x', wordsKey(u6), '746 3588 2098 2424 5547 5207 3588 2316'])
    const view = { scope: /** @type {'all'} */ ('all'), how: /** @type {'inline'} */ ('inline') }

    it('可1:1 υἱοῦ τοῦ θεοῦ：字帶 SN，後面接 SN 標記，標點在標記後面', () => {
        const r = composeUbsDTexts(stream(raw), { entry, view, gnt6Sn })
        const i = r.findIndex(d => d.w == 'υἱοῦ')
        expect(r[i]).toMatchObject({ sn: '5207', tp: 'G' })
        expect(r[i + 1]).toMatchObject({ w: '<5207>', sn: '5207', tp2: 'WG' })
        const j = r.findIndex(d => d.w == 'θεοῦ' && d.tp2 == null)
        expect(r[j].sn).toBe('2316')
        expect(r[j + 2].w).toBe('.')
    })
    it('u6 欄的字對不上 (後端改了字)：照舊是純文字', () => {
        const bad = /** @type {any} */ ([41, 1, 1, 'x', 'x', '8.zzz', '746 3588 2098 2424 5547 5207 3588 2316'])
        const r = composeUbsDTexts(stream(raw), { entry, view, gnt6Sn: bad })
        expect(r.some(d => d.w == 'υἱοῦ τοῦ θεοῦ.')).toBe(true)
        expect(u6SnsOf(bad, u6)).toBeNull()
    })
})

describe('index/gnt6_sn.json.gz', () => {
    const jo = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../index/gnt6_sn.json.gz', import.meta.url))).toString('utf8'))
    it('每一筆的 SN 個數 = 字數 (雜湊開頭)', () => {
        for (const r of jo.data) {
            expect(r[4].split(' ').length, `${r[0]}:${r[1]}:${r[2]}`).toBe(Number(r[3].split('.')[0]))
            if (r.length > 5) expect(r[6].split(' ').length).toBe(Number(r[5].split('.')[0]))
        }
    })
    it('新約每一卷都有；UBS5 / UBS6 的 180 節有 u6 欄', () => {
        const books = new Set(jo.data.map(r => r[0]))
        for (let b = 40; b <= 66; b++) expect(books.has(b)).toBe(true)
        expect(jo.data.filter(r => r.length == 7).length).toBe(180)
    })
    it('後端 UBS6 表 SN 錯位的節不採用後端：可 1:2 ἰδοὺ ἐγὼ ἀποστέλλω τὸν ἄγγελόν = 2400 1473 649 3588 32', () => {
        const r = jo.data.find(r => r[0] == 41 && r[1] == 1 && r[2] == 2)
        expect(r[4].split(' ').slice(7, 12).join(' ')).toBe('2400 1473 649 3588 32')
    })
    it('SN 是數字 (可帶字尾字母 3608a) 或 -', () => {
        for (const r of jo.data) for (const s of r[4].split(' ')) expect(s).toMatch(/^([1-9]\d*[a-z]?|-)$/)
    })
})

describe('差異標籤錨點 marks (docs/z261112a P1)', () => {
    const jo = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../index/gnt6_sn.json.gz', import.meta.url))).toString('utf8'))
    // 資料是信望愛的 oxia (U+1F7x)，測試裡的希臘文可能被編輯器存成 tonos：都轉 NFC 再比 (CLAUDE.md「Greek text」)
    const marksOf = (/** @type {string} */ k) => JSON.parse(JSON.stringify(jo.marks.find((/** @type {any[]} */ r) => r.slice(0, 3).join(':') == k)?.[3] ?? null).normalize('NFC'))
    const nfc = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x).normalize('NFC'))
    const wordCount = new Map(jo.data.map((/** @type {any[]} */ r) => [r.slice(0, 3).join(':'), Number(r[3].split('.')[0])]))
    it('每一處：0 <= from <= to <= 這節 gnt6 字數、處與處不重疊、版本名合法、每節 u6 在第一組', () => {
        for (const [b, c, s, ms] of jo.marks) {
            const k = `${b}:${c}:${s}`, n = wordCount.get(k)
            expect(n, k).toBeGreaterThan(0)
            let last = 0
            for (const [from, to, mine, others, bad] of ms) {
                expect(from, k).toBeGreaterThanOrEqual(last)
                expect(to, k).toBeGreaterThanOrEqual(from)
                expect(to, k).toBeLessThanOrEqual(/** @type {number} */ (n))
                last = to
                expect(mine.split(',')).toContain('u6')
                expect(others.length, k).toBeGreaterThan(0)
                const all = [mine, ...others.map((/** @type {any[]} */ g) => g[0])].flatMap(v => v.split(','))
                expect(all.sort(), k).toEqual(['u4', 'u5', 'u6', 'w'])
                expect(bad === undefined || bad === 1).toBe(true)
            }
        }
    })
    it('對不上的處 (後端資料不一致) 很少', () => {
        expect(jo.marks.flatMap((/** @type {any[]} */ r) => r[3]).filter((/** @type {any[]} */ m) => m[4] === 1).length).toBeLessThanOrEqual(5)
    })
    it('可 1:1：gnt6 的 υἱοῦ τοῦ θεοῦ 上標 [u4,u5:(υἱοῦ θεοῦ)] 與 [w:無]', () => {
        expect(marksOf('41:1:1')).toEqual(nfc([[5, 8, 'u6', [['u4,u5', '(υἱοῦ θεοῦ)'], ['w', '無']]]]))
    })
    it('UBS5 的節後端掉了韋聯標記，韋式仍來自離線資料：雅 2:3', () => {
        const ms = marksOf('59:2:3')
        expect(ms.some((/** @type {any[]} */ m) => m[2].split(',').includes('w'))).toBe(true)
        expect(ms[0][3]).toEqual(nfc([['u4', 'ἐκεῖ ἢ κάθου']]))
    })
    it('一般的韋式節也有：路 22:43', () => {
        expect(marksOf('42:22:43')?.[0][3]).toEqual(nfc([['w', 'ἀπὸ τοῦ']]))
    })
    it('gnt6Units：轉成 UbsUnit 形狀，u6 那組的字取自 gnt6', () => {
        const words = ['Ἀρχὴ', 'τοῦ', 'εὐαγγελίου', 'Ἰησοῦ', 'Χριστοῦ', 'υἱοῦ', 'τοῦ', 'θεοῦ']
        const [u] = gnt6Units(marksOf('41:1:1'), words)
        expect(u.from).toBe(5)
        expect(u.to).toBe(8)
        expect(u.bad).toBe(false)
        expect(u.groups[0]).toEqual({ vers: ['u6'], words: ['υἱοῦ', 'τοῦ', 'θεοῦ'], text: 'υἱοῦ τοῦ θεοῦ' })
        expect(u.groups[2]).toEqual({ vers: ['w'], words: [], text: '無' })
        expect(gnt6Units(undefined, words)).toEqual([])
    })
})
