import { describe, it, expect } from 'vitest'
import { text_like_foot } from '../index/cvt_other_text_like_foot.js'

describe('text_like_foot keeps SN pairs in footContent (7.7.8.2)', () => {
    it('footContent keeps raw pair tags for later SN parsing', () => {
        const w = '光明(［110.3］「聖山上」或譯「聖潔<WH06944I></WH06944I>妝飾中<WH09002I></WH09002I>」。)'.replace('［','[').replace('］',']')
        const rec = [19, 110, 3, [{ w }]]
        text_like_foot(rec, 'rcuv')
        const foot = rec[3].find(a => a.foot)
        expect(foot.foot.footContent[0].w).toContain('<WH06944I></WH06944I>')
    })
})
