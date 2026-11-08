import { describe, it, expect } from 'vitest'
import { balanceBrackets, toAtoms, buildUnits, visibleGroups, versionsOfVerse } from '../index/ubsUnits.es2023.js'

// 字陣列：空白隔開 (標點跟在字後面也行，比對時不算)
const T = s => s.split(/\s+/).filter(Boolean)
const tk = (w, u4, u5, u6) => ({ w: T(w), u4: T(u4), u5: T(u5), u6: T(u6) })
/** 標籤的字：`[u6:xxx][u4,u5:yyy]` */
const label = u => u.groups.map(g => `[${g.vers.join(',')}:${g.text}]`).join('')

describe('balanceBrackets：本節沒有成對的括號就拿掉 (跨節的 [[ ]])', () => {
    it('成對的留著', () => {
        expect(balanceBrackets(['a', '(b', 'c)', 'd'])).toEqual(['a', '(b', 'c)', 'd'])
    })
    it('只有關沒有開 (路22:19 後半)：關括號拿掉', () => {
        expect(balanceBrackets(['a', 'b))', 'c'])).toEqual(['a', 'b', 'c'])
    })
    it('只有開沒有關：開括號拿掉', () => {
        expect(balanceBrackets(['((a', 'b', 'c'])).toEqual(['a', 'b', 'c'])
    })
    it('開 1 關 3 (約8:11)：成對的那組留著，多的 2 個關括號拿掉', () => {
        expect(balanceBrackets(['(a', 'b)', 'c)', 'd)'])).toEqual(['(a', 'b)', 'c', 'd'])
    })
    it('括號在字的前後、一個字裡有好幾個都行', () => {
        expect(balanceBrackets(['(a)', ')b', '(c'])).toEqual(['(a)', 'b', 'c'])
    })
})

describe('toAtoms：括號包住好幾個字的當一個詞', () => {
    it('(υἱοῦ θεοῦ) 一個詞，範圍是字陣列的 [from, to)', () => {
        const a = toAtoms(['x', '(υἱοῦ', 'θεοῦ)', 'y'])
        expect(a.map(x => x.raw)).toEqual(['x', '(υἱοῦ θεοῦ)', 'y'])
        expect(a[1]).toMatchObject({ from: 1, to: 3 })
    })
    it('key 不含標點、不分大小寫，但括號與重音、氣息都在', () => {
        const [a, b, c, d] = toAtoms(['Καὶ', 'καὶ,', '(μου)', 'αὐτῷ', 'αὑτῷ']).map(x => x.key)
        expect(a).toBe(b)
        expect(c).toBe('(μου)')
        expect(d).not.toBe(toAtoms(['αὑτῷ'])[0].key)
    })
})

describe('buildUnits：文件裡的實例', () => {
    it('四版都一樣 → 沒有差異 (可1:3)', () => {
        const x = 'Καὶ ἐκήρυσσεν λέγων'
        expect(buildUnits(tk(x, x, x, x))).toEqual([])
    })

    it('可1:1 A：u6 加了 υἱοῦ τοῦ θεοῦ，u4 是 (υἱοῦ θεοῦ)，w 沒有 → 1 處', () => {
        const us = buildUnits(tk(
            'Ἀρχὴ τοῦ εὐαγγελίου Ἰησοῦ Χριστοῦ',
            'Ἀρχὴ τοῦ εὐαγγελίου Ἰησοῦ Χριστοῦ (υἱοῦ θεοῦ)',
            'Ἀρχὴ τοῦ εὐαγγελίου Ἰησοῦ Χριστοῦ (υἱοῦ θεοῦ)',
            'Ἀρχὴ τοῦ εὐαγγελίου Ἰησοῦ Χριστοῦ υἱοῦ τοῦ θεοῦ'))
        expect(us).toHaveLength(1)
        expect(us[0].cat).toBe('A')
        expect(label(us[0])).toBe('[u6:υἱοῦ τοῦ θεοῦ][u4,u5:(υἱοῦ θεοῦ)][w:無]')
        expect([us[0].from, us[0].to]).toEqual([5, 8]) // u6 的第 5~7 個字
    })

    it('可1:2 B：只有 u6 多了 ἐγὼ，u4、u5、w 一樣', () => {
        const us = buildUnits(tk('Ἰδοὺ ἀποστέλλω τὸν', 'Ἰδοὺ ἀποστέλλω τὸν', 'Ἰδοὺ ἀποστέλλω τὸν', 'ἰδοὺ ἐγὼ ἀποστέλλω τὸν'))
        expect(us).toHaveLength(1)
        expect(us[0].cat).toBe('B')
        expect(label(us[0])).toBe('[u6:ἐγὼ][u4,u5,w:無]')
        expect([us[0].from, us[0].to]).toEqual([1, 2])
    })

    it('可1:4：2 處 (第 1 處 (ὁ) 的三種寫法，第 2 處 καὶ 只有 w 沒有)', () => {
        const us = buildUnits(tk(
            'ἐγένετο Ἰωάννης ὁ βαπτίζων ἐν τῇ ἐρήμῳ κηρύσσων',
            'ἐγένετο Ἰωάννης (ὁ) βαπτίζων ἐν τῇ ἐρήμῳ καὶ κηρύσσων',
            'ἐγένετο Ἰωάννης (ὁ) βαπτίζων ἐν τῇ ἐρήμῳ καὶ κηρύσσων',
            'ἐγένετο Ἰωάννης βαπτίζων ἐν τῇ ἐρήμῳ καὶ κηρύσσων'))
        expect(us.map(label)).toEqual(['[u6:無][u4,u5:(ὁ)][w:ὁ]', '[u6,u4,u5:καὶ][w:無]'])
        expect(us.map(u => u.cat)).toEqual(['A', 'G'])
    })

    it('可1:7 G：只差括號也是差異', () => {
        const us = buildUnits(tk('ὀπίσω (μου) οὗ', 'ὀπίσω μου οὗ', 'ὀπίσω μου οὗ', 'ὀπίσω μου οὗ'))
        expect(us.map(label)).toEqual(['[u6,u4,u5:μου][w:(μου)]'])
        expect(us[0].cat).toBe('G')
    })

    it('可1:7 標點與大小寫不算差異', () => {
        expect(buildUnits(tk('καὶ ἐκήρυσσεν λέγων,', 'Καὶ ἐκήρυσσεν λέγων·', 'Καὶ ἐκήρυσσεν λέγων·', 'Καὶ ἐκήρυσσεν λέγων·'))).toEqual([])
    })

    it('可3:11 C：u6 變得跟 w 一樣', () => {
        const us = buildUnits(tk('ἔκραζον λέγοντα ὅτι', 'ἔκραζον λέγοντες ὅτι', 'ἔκραζον λέγοντες ὅτι', 'ἔκραζον λέγοντα ὅτι'))
        expect(us.map(label)).toEqual(['[u6,w:λέγοντα][u4,u5:λέγοντες]'])
        expect(us[0].cat).toBe('C')
    })

    it('可3:16 C：u4 多一段 (καὶ ἐποίησεν τοὺς δώδεκα,)，插在最前面 (from = to = 0)', () => {
        const us = buildUnits(tk('καὶ ἐπέθηκεν', '(καὶ ἐποίησεν τοὺς δώδεκα,) καὶ ἐπέθηκεν', '(καὶ ἐποίησεν τοὺς δώδεκα,) καὶ ἐπέθηκεν', 'καὶ ἐπέθηκεν'))
        expect(us.map(label)).toEqual(['[u6,w:無][u4,u5:(καὶ ἐποίησεν τοὺς δώδεκα,)]'])
        expect([us[0].from, us[0].to]).toEqual([0, 0])
    })

    it('可6:22：εἶπεν 搬位置，中間的 δὲ βασιλεὺς 一起併進來 → 1 處', () => {
        const a = 'τοῖς συνανακειμένοις ὁ δὲ βασιλεὺς εἶπεν τῷ κορασίῳ'
        const b = 'τοῖς συνανακειμένοις εἶπεν ὁ βασιλεὺς τῷ κορασίῳ'
        const us = buildUnits(tk(a, b, b, a))
        expect(us.map(label)).toEqual(['[u6,w:ὁ δὲ βασιλεὺς εἶπεν][u4,u5:εἶπεν ὁ βασιλεὺς]'])
    })

    it('雅2:3 E：ἐκεῖ 搬位置 → 1 處', () => {
        const a = 'στῆθι ἢ κάθου ἐκεῖ ὑπὸ', b = 'στῆθι ἐκεῖ ἢ κάθου ὑπὸ'
        const us = buildUnits(tk(a, b, a, a))
        expect(us).toHaveLength(1)
        expect(us[0].cat).toBe('E')
        expect(label(us[0])).toBe('[u6,u5,w:ἢ κάθου ἐκεῖ][u4:ἐκεῖ ἢ κάθου]')
    })

    it('彼前1:6：(ἐστὶν) 與 λυπηθέντες/ας 緊貼但分組不相容 → 2 處', () => {
        const us = buildUnits(tk(
            'εἰ δέον λυπηθέντες ἐν',
            'εἰ δέον (ἐστὶν) λυπηθέντες ἐν',
            'εἰ δέον (ἐστὶν) λυπηθέντας ἐν',
            'εἰ δέον (ἐστὶν) λυπηθέντας ἐν'))
        expect(us.map(label)).toEqual(['[u6,u4,u5:(ἐστὶν)][w:無]', '[u6,u5:λυπηθέντας][u4,w:λυπηθέντες]'])
        expect(us.map(u => u.cat)).toEqual(['G', 'D'])
    })

    it('彼前1:16：2 處 (ὅτι 與 (εἰμι))', () => {
        const us = buildUnits(tk(
            'γέγραπται ὅτι ἅγιοι ἔσεσθε ὅτι ἐγὼ ἅγιος',
            'γέγραπται ὅτι ἅγιοι ἔσεσθε ὅτι ἐγὼ ἅγιος (εἰμι)',
            'γέγραπται ἅγιοι ἔσεσθε ὅτι ἐγὼ ἅγιος',
            'γέγραπται ἅγιοι ἔσεσθε ὅτι ἐγὼ ἅγιος'))
        expect(us.map(label)).toEqual(['[u6,u5:無][u4,w:ὅτι]', '[u6,u5,w:無][u4:(εἰμι)]'])
    })

    it('彼前5:9 F：u5,u6 沒有、u4 是 (τῷ)、w 是 τῷ', () => {
        const us = buildUnits(tk('ἐν τῷ κόσμῳ', 'ἐν (τῷ) κόσμῳ', 'ἐν κόσμῳ', 'ἐν κόσμῳ'))
        expect(us.map(label)).toEqual(['[u6,u5:無][u4:(τῷ)][w:τῷ]'])
        expect(us[0].cat).toBe('F')
    })

    it('猶1:5 F：ἅπαξ 在三版各在不同位置，整段 1 處，不需要特例', () => {
        const us = buildUnits(tk(
            'εἰδότας ἅπαξ πάντα ὅτι Κύριος λαὸν',
            'εἰδότας (ὑμᾶς) πάντα ὅτι (ὁ) κύριος ἅπαξ λαὸν',
            'εἰδότας ὑμᾶς ἅπαξ πάντα ὅτι Ἰησοῦς λαὸν',
            'εἰδότας ὑμᾶς ἅπαξ πάντα ὅτι Ἰησοῦς λαὸν'))
        expect(us).toHaveLength(1)
        expect(us[0].cat).toBe('F')
        expect(label(us[0])).toBe('[u6,u5:ὑμᾶς ἅπαξ πάντα ὅτι Ἰησοῦς][u4:(ὑμᾶς) πάντα ὅτι (ὁ) κύριος ἅπαξ][w:ἅπαξ πάντα ὅτι Κύριος]')
    })

    it('徒2:20 (定案算 2 處)：中間夾著兩版相同的 ἐλθεῖν', () => {
        const us = buildUnits(tk('πρὶν ἐλθεῖν μεγάλην', 'πρὶν ἐλθεῖν μεγάλην', 'πρὶν ἐλθεῖν μεγάλην', 'πρὶν ἢ ἐλθεῖν τὴν μεγάλην'))
        expect(us).toHaveLength(2)
    })

    it('括號只差一邊跨節 (路22:19)：不畫括號，所以只差括號的差異也沒了', () => {
        expect(buildUnits(tk('a b c', 'a b)) c', 'a b)) c', 'a b c'))).toEqual([])
    })
})

describe('visibleGroups：設定 3 / 4 的過濾', () => {
    const c311 = buildUnits(tk('ἔκραζον λέγοντα ὅτι', 'ἔκραζον λέγοντες ὅτι', 'ἔκραζον λέγοντες ὅτι', 'ἔκραζον λέγοντα ὅτι'))[0]
    const g17 = buildUnits(tk('ὀπίσω (μου) οὗ', 'ὀπίσω μου οὗ', 'ὀπίσω μου οὗ', 'ὀπίσω μου οὗ'))[0]
    const a11 = buildUnits(tk('Χριστοῦ', 'Χριστοῦ (υἱοῦ θεοῦ)', 'Χριστοῦ (υἱοῦ θεοῦ)', 'Χριστοῦ υἱοῦ τοῦ θεοῦ'))[0]
    const lab = gs => gs && gs.map(g => g.vers.join(',')).join(' ')

    it('全部顯示', () => {
        expect(lab(visibleGroups(c311, { w: true, u: true }))).toBe('u6,w u4,u5')
        expect(lab(visibleGroups(a11, { w: true, u: true }))).toBe('u6 u4,u5 w')
    })
    it('只顯示 w 的差異：u4 u5 拿掉；可3:11 拿掉後只剩一組 → 不顯示', () => {
        expect(visibleGroups(c311, { w: true, u: false })).toBeNull()
        expect(lab(visibleGroups(a11, { w: true, u: false }))).toBe('u6 w')
    })
    it('只顯示 u 的差異：w 拿掉；可1:7 只有 w 不同 → 不顯示', () => {
        expect(visibleGroups(g17, { w: false, u: true })).toBeNull()
        expect(lab(visibleGroups(a11, { w: false, u: true }))).toBe('u6 u4,u5')
    })
})

describe('versionsOfVerse：四個版本從哪來', () => {
    const word = 'a + (b) + b + c' // 韋 (b)、聯 b
    it('ubs4 的節：全在 word 裡，u5 = u6 = u4', () => {
        const v = versionsOfVerse({ ubs: 'ubs4', word })
        expect(v).toEqual({ w: ['a', '(b)', 'c'], u4: ['a', 'b', 'c'], u5: ['a', 'b', 'c'], u6: ['a', 'b', 'c'] })
    })
    it('ubs6 的節：u6 是最新版，u5 = u4，w / u4 在 ubs4Word', () => {
        const v = versionsOfVerse({ ubs: 'ubs6', word: 'a x c', ubs4Word: word })
        expect(v).toEqual({ w: ['a', '(b)', 'c'], u4: ['a', 'b', 'c'], u5: ['a', 'b', 'c'], u6: ['a', 'x', 'c'] })
    })
    it('ubs5 的節：u5 = u6', () => {
        const v = versionsOfVerse({ ubs: 'ubs5', word: 'a x c', ubs4Word: word })
        expect(v?.u5).toEqual(['a', 'x', 'c'])
        expect(v?.u4).toEqual(['a', 'b', 'c'])
    })
    it('ubs5 / ubs6 的節沒抓到 UBS4 → null', () => {
        expect(versionsOfVerse({ ubs: 'ubs6', word: 'a x c' })).toBeNull()
    })
})
