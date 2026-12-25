// 譯本選擇已移除的版本，把瀏覽器裡存著的代碼換成接替的版本 (純函式，docs/z261221a)。
// 新約原文1993 (fhlwh) → 新約原文 (fhlnt)。
// 📌 (fhlVersionPins) 由譯本選擇對話框自己存，對話框是 classic script 不能 import，在 BibleVersionDialog.js 的 loadPins 換。

const RENAMED = new Map([['fhlwh', 'fhlnt']])

const isRetired = v => RENAMED.has(v)
const renameAll = list => [...new Set(list.map(v => RENAMED.get(v) ?? v))]

/**
 * 直接改傳入的物件 (localStorage 讀出來的 page state)：目前選的 version、常用 versionOffens、組合 versionSets。
 * 沒有舊代碼的欄位原樣不動。
 * @param {{version?:string[]; versionOffens?:string[]; versionSets?:string[][]}} ps
 */
export function migrateRetiredVersions(ps) {
  const has = list => Array.isArray(list) && list.some(isRetired)
  const renamedSelected = has(ps.version)
  if (renamedSelected) {
    ps.version = renameAll(ps.version)
  }
  if (Array.isArray(ps.versionOffens) && (renamedSelected || has(ps.versionOffens))) {
    // 換名後已經是選取中的，不能留在常用 (對話框還原常用時連點兩次，會把選取取消)
    ps.versionOffens = renameAll(ps.versionOffens).filter(v => !ps.version?.includes(v))
  }
  if (Array.isArray(ps.versionSets) && ps.versionSets.some(has)) {
    // 換名後可能變成一模一樣的兩組，留前面 (較新) 的那組
    const byKey = new Map()
    for (const set of ps.versionSets.filter(Array.isArray).map(renameAll)) {
      if (!byKey.has(set.join(','))) byKey.set(set.join(','), set)
    }
    ps.versionSets = [...byKey.values()]
  }
}
