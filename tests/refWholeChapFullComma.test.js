import { test, expect } from 'vitest'
import { VerseRange } from '../index/VerseRange.js'
import { add_reference_in_comment_text } from '../index/AddReferenceInCommentText.js'

test('整章出處「太 27;路 23;約 18」 (tcv95 可15:6)', () => {
  expect(VerseRange.fD('太 27;路 23;約 18', 2)?.toStringChineseShort()).toBe('太27;路23;約18')
  expect(VerseRange.fD('太 27', 2)?.toStringChineseShort()).toBe('太27')
})

test('全形逗號出處 (rcuv 可14:53)', () => {
  const r = add_reference_in_comment_text([{ w: '（#太 26:69-75;路 22:56-62;約 18:15-18，25-27|）' }], { book: 2 })
  const ref = r.find(x => x.isRef)
  expect(ref?.refDescription).toBe('太26:69-75;路22:56-62;約18:15-18,25-27')
})
