/**
 * 前端組出來的譯本，打 qsb.php 時要換成後端真的有的代碼 (docs/z261112a)
 * - `fhlnt` 新約原文 (最新版)：經文就是 UBS6 (`gnt6`)，SN 與差異標籤由前端嵌入 (fhlnt.es2023.js)
 * 不 import 任何東西，api/qsb.js、SearchApi 等都能用
 */
const QSB_ALIAS = /** @type {Record<string, string>} */ ({ fhlnt: 'gnt6' })

/** @param {string} ver @returns {string} 送給 qsb.php 的 version */
export function qsbVersionOf(ver) {
    return QSB_ALIAS[ver] ?? ver
}
