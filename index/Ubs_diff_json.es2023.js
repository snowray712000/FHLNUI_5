import { BaseJson } from './BaseJson.es2023.js';

/**
 * UBS 版本差異清單 (韋式 / UBS4 / UBS5 / UBS6)，原文分頁「UBS 差異 ?」說明的「列出」對話框用。
 * 由 npm run gen:ubsdiff 產生，見 docs/z261026a
 */
export class Ubs_diff_json extends BaseJson {
  /** @type {Ubs_diff_json} */
  static get s() { return BaseJson._getInstance(Ubs_diff_json); }
  get path_json() { return "./index/ubs_diff.json.gz"; }
  /** @type {DUbsDiffJson} */
  get filecontent() { return super._filecontent; }

  /**
   * @typedef {Object} DUbsDiffJson
   * @property {string} ver bible_parsing.db 的 version.dt
   * @property {string} gen 產生日期
   * @property {Array<[number, number, number, 'w'|'5'|'6', string, string, string[], string[]]>} rows
   *   [book, chap, sec, kind, before, after, x, y]：kind 'w' = x 韋式 / y UBS4 (聯式)；'5' / '6' = x UBS4 / y UBS5 或 UBS6；
   *   before / after 是前後各一個沒變的字，x / y 是不同的字 (可以是空)
   */
}
