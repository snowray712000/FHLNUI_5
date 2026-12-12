// 版本更新資訊 (app_versions.json) 的「主要變更」判斷，純函式。
// 4 以後的 x.奇數.y (三段) 是主要變更 (整理過的正式版，例 8.3.1 = 整理 8.2.1 ~ 8.2.6)；
// x.偶數.y、四段的 7.7.2.5 這類小版本，以及 4 以前的版本，都算詳細變更。
// 不是版本號的 (例 TODOs) 一律顯示。

/**
 * @param {string} na app_versions.json historys[].na
 * @returns {boolean} true = 預設就顯示 (主要變更或不是版本號)
 */
export function isMajorVersion(na) {
  const m = /^\s*(\d+)\.(\d+)(?:\.(\d+))?(\.\d+)*\s*$/.exec(String(na ?? ''))
  if (m == null) return true // TODOs 等
  const major = +m[1], minor = +m[2]
  if (major < 4) return false
  if (m[4] != null) return false // 四段以上：小版本
  return minor % 2 === 1
}
