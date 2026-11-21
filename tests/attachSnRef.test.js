import { test, expect } from 'vitest'
import { attach_sn_text } from '../index/attach_sn_text.js'
import { add_reference_in_comment_text } from '../index/AddReferenceInCommentText.js'

// 和合本2010 可12:1 小標下的平行經文 `（#太 21:33-46;路 20:9-19|）`：attach_sn_text 的標點切分不能把 : ; 切碎 (docs 7.7.8.3)
test('rcuv 小標平行經文不被標點切碎，能偵測成 ref', () => {
  const d = [{ w: '惡園戶的比喻', isTitle1: 1 }, { w: '（#太 21:33-46;路 20:9-19|）' }, { isBr: 1 }, { w: ' 耶穌說：「好」' }]
  const re = add_reference_in_comment_text(attach_sn_text(d, 'rcuv'), { book: 41, chap: 12, verse: 1 })
  const refs = re.filter(x => x.isRef)
  expect(refs.length).toBe(1)
  expect(refs[0].w).toBe('#太 21:33-46;路 20:9-19|')
  expect(refs[0].refDescription).toBe('太21:33-46;路20:9-19')
})
