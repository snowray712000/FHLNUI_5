# UBS6 經文 (gnt6)：字型、`<css>` 斜體、br、小標交互參照

譯本「UBS6」(`qsb.php` / `qb.php` `version=gnt6`，沒有 SN) 的四個問題，2026-10-28。

## 1. 字型
經文區原文欄的字型規則 `#lecMain .lec[ver="fhlwh"], …[ver="lxx"]` (COBSGreekWeb、`--fontsize-greek`) 沒有 `gnt6`，UBS6 一直用一般經文字型。加上 `gnt6` 後與新約原文一致 (fhl.css)。

## 2. `<css style="…">` 的 pattern (全新約 qb.php 掃過，約 7800 節)
- 只有**一種**：`<css style="font-style: italic; -bmc-usfm-tag: em;">…</span>` (688 處，開頭是 `css`、結尾是 `span`，每節都成對、沒有巢狀)。USFM 的 `em`，UBS 用來標舊約引文 (例 羅 2:24)。
- 其它 tag：`<h1>` 書名 (希臘文)、`<h2>` (只有可 16:8 一處)、`<h3>` 英文小標與 `<h3><i>(#…|)</i></h3>` 交互參照、`<br/>`。
- DOMParser 不認得 `css`，原本整段變成原始 html 顯示。
- 做法 (`index/ubs6Text.es2023.js` `cleanUbs6Html`)：`-bmc-usfm-tag: X` → `<span class="usfm-X">`，`cvt_others.js` 的 DOM 步驟把 `span.usfm-*` 的 class 帶到 DText (`class`)；沒有 usfm tag 的 css 只留文字。樣式在 fhl.css：`--usfm-em-style: italic` → `.usfm-em { font-style: var(--usfm-em-style) }`，之後有新 tag 照 `.usfm-<tag>` 加。

## 3. br
資料是 `…<br/>\r\n`，cvt_others 又把換行當 br，一個換行變兩行。`cleanUbs6Html` 把 `<br/>` 後面的換行拿掉；`</h3>\r\n` 的換行保留 (標題後要換行)。

## 4. 小標的交互參照
`(#Mark 1:12-13; Luke 4:1-13|)` 是英文書名 (Mt / Mark / Luke / John / Acts / Matthew / 1 Cor…)，`VerseRange` 解析英文會錯 (同串珠)。`splitUbsRefs`：書名換成串珠用的縮寫 → `cvt_ref_to_chinese`；顯示依串珠的 ⚙ (`ps.tsk_show_mode`：0 英文原樣 / 1 中文縮寫 / 2 中文全名，換了之後下次畫經文生效)，`refDescription` 一律中文縮寫，點下去走一般交互參照 (預覽 / 前往浮出列)。`(` `)` 留在文字裡。

沒有 `#…|` 的 `<h3><i>Matthew 5-7</i></h3>` (馬太 5:1 一處) 目前是純斜體文字，沒有轉成 ref。

測試：`tests/ubs6Text.test.js`。

## 補：出處的字型與 1:1 點不了 (同日)
- COBSGreekWeb 是原文內碼字型，英文小標與出處裡的 `;` `:` 數字畫不對 (`;` 不見、`:` 變 `I`)。`.lec[ver="gnt6"] .isTitle1` / `.ref` 改用一般字型與內容字大小 (fhl.css)；希臘文正文維持 COBSGreekWeb。
- 可 1:1 的小標出處點不了：切成 ref 後又跑了通用的 `addReference`，它的 `setRefScriptation` 用 `VerseRange.fD` 解析，遇到 `3:1-9, 15-17` (逗號後有空白) 回 null 就把 `isRef` 拿掉了 (沒逗號的 1:9 沒事)。gnt6 不再走 `addReference`。
