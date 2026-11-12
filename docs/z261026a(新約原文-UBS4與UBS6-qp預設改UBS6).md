# 新約原文：UBS4 / UBS6（qp.php 預設改 UBS6 後的處理）

2026-10-26，後端同事釋出 UBS5 / UBS6 的字彙分析輸出：

- `qp.php`：預設回 **UBS6**；加 `disubs5=1`（文件寫「不顯示 UBS5 或 UBS6」）回 **UBS4**。回應多一個 `ubs` 欄位（`ubs4` / `ubs5` / `ubs6`，舊約沒有）。
- `qsb.php?version=gnt6`：UBS6 純經文（abv.php 的名稱 `UBS6`，`strong:0`，沒有 SN）。程式早就有 `gnt6`（`abvphp_snapshot.js`、譯本選擇「希伯來、希臘」）。

## 為什麼要處理

離線的「新約原文」(`bible_fhlwh.json.gz`) 與它的 SN 來自 `bible_parsing.zip`，**仍是 UBS4**（2026-10-22 重新下載驗證：馬可 1:1 還是 `(υἱοῦ θεοῦ)`）。
qp.php 預設改成 UBS6 後，原文分頁的字 / 字序 / 字形與旁邊的「新約原文」欄就對不上了（馬可 1:1：UBS4 `+ (υἱοῦ θεοῦ) +`，UBS6 `+ υἱοῦ τοῦ θεοῦ +`），即時 SN 小視窗用 SN 查 qp 也可能找不到同一個字。

## 做法（定案：原文固定最新版，差異當註記）

最初做過「UBS4｜UBS6」切換按鈕，但 UBS4 / 5 / 6 在絕大多數節文字相同，使用者要逐節切換很不實用，改成像譯本注腳：**原文固定顯示最新版 (qp.php 預設)，只有 UBS4 與最新版有差的節才多一段註記，使用者可設定顯示方式。**

| 情境 | 用哪一版 | qp.php |
|---|---|---|
| 原文分頁 (`parsing_api_async`) | 最新版；回應 `ubs` 不是 `ubs4` 的節 (約 180 節) 再抓一次 UBS4 放進 `jsonObj.ubs4Word` | 最新版什麼都不加，UBS4 加 `&disubs5=1` |
| 即時 SN 小視窗 (`FhlLecture` `get_parsing_async`) | 固定 UBS4 (SN 來自離線的 UBS4，字序 / 字形一致) | `&disubs5=1` |
| AI 分頁 (`ai_parsing_get_data_async`) | 最新版 (沒改) | 預設 |

- **註記**：原文區最前面 (上列工具列下面，不放最後面是因為原文區高度有限，常被捲出去看不到) 一個 `<details class="ubs-note">`：「UBS5 修訂：與 UBS4 不同 N 處」，每一處列 `UBS5｜UBS6 … / UBS4 …`，前後各帶一個沒變的字找位置，差異字用 `<b>`。純函式 `diffHunks` (`index/ubsDiff.es2023.js`，字級 LCS)；比對時 `+` 不算字、韋式那段不算 (UBS5 / UBS6 的節沒有韋聯對照，不然整段韋式字都變差異)；標點 (`, . ·`) 不比。
- **設定**：上列工具列的下拉「UBS 差異：顯示｜收合｜隱藏」，存 localStorage `fhlUbsNote`：顯示 = 直接展開 (預設)、收合 = 點 summary 展開、隱藏 = 不顯示也不多抓 UBS4。`UbsVersion.es2023.js`。
- **韋式 / 聯式**：本來就在原文裡 (`(韋：…)(聯：…)`、標記底色)，不在註記重複。
- **說明與「列出所有差異」**：下拉旁有 `?` (`IntroHelp` 的 `'ubs'`，`docs/UBS版本差異說明.md`，近滿版)，說明最上面有「列出所有差異」按鈕 (`addUbsListButton`)，開 `UbsDiffDialog.es2023.js`：表格 `經文位置｜韋式｜UBS4｜UBS5｜UBS6`，上面一行摘要 (各佔新約幾節幾 %)；篩選：**書卷下拉** (只列有差異的書卷，括號是筆數；**預設是正在讀的那一卷**，那卷沒有差異或讀的是舊約就是「全部書卷」；原本做的「捲到目前書卷附近」被它取代，因為韋式差異多達 1404 節，全部列出來還是很長) × 種類 chip (全部 / 韋式 / UBS5 / UBS6，數字是這一卷的筆數，沒有的停用；換書卷時目前選的種類在新書卷是 0 就回到全部)，用 `row.hidden` 切換；表格字跟內容大小 (`--fontsize`)、希臘文跟 `--fontsize-greek` (`.greek-char`)，按鈕 / 下拉的字也跟內容 (Bootstrap `.btn-sm` 是固定字大小，用 `font-size: inherit` 蓋掉)；純函式 `countKinds` / `defaultBook` 在 `ubsDiff.es2023.js`；點經文位置走交互參照 (`queryReferenceAndShowAtDialogAsync`，預覽 / 前往)。差異字粗體加底色 (韋式黃、UBS 紅)，沒改的格寫 `＝`。
- **資料** `index/ubs_diff.json.gz` (約 34KB)：`npm run gen:ubsdiff`，`tools/gen_ubs_diff.mjs`。韋式從 `tools/.cache/bible_parsing.db` (先 `gen:orig`) 的 `+ 韋 + 聯 +` 標記算 (離線)，UBS5 / UBS6 從後端 `qp.php` 掃雅～猶、可、徒、啟 2520 節 (快取 `tools/.cache/ubs_scan.json`，後端更新後 `-- --rescan`；`-- --all` 掃全新約)。row = `[book, chap, sec, kind, before, after, x, y]`，kind `w` (x 韋式 / y UBS4)、`5` / `6` (x UBS4 / y UBS5 或 UBS6)。目前 (2026-11-12 `--rescan`) 1911 筆：韋式 1403 節 1693 處、UBS5 29 節 37 處、UBS6 150 節 181 處 (只差標點的啟 13:18 不列，所以比上面掃描的 151 節少 1 節)。11-11 以前後端 UBS6 表是舊的，當時只有 124 節 142 處 (26 節的 UBS6 跟 UBS4 一字不差，見下方「同步後的後端資料」)。
- 舊約沒有這個差別，不顯示下拉與註記。
- 沒有「UBS5 單獨顯示」：UBS5 改的節 (天主教書信) 最新版就是 UBS5，註記標「UBS5 修訂」；UBS6 改的節標「UBS6 修訂」，這些節的 UBS5 與 UBS4 相同 (兩批書卷不重疊)。
- 注意：沒有 `sec` (整章) 時 qp.php 回 0 筆且 `ubs` 固定是 `ubs4`，這時的 `ubs` 不可信。

## 後端是逐節疊上去的（2026-10-26 實測）

「舊資料就是 UBS5」**不成立**：舊資料（`disubs5=1`）是 UBS4。`qp.php` 的 `ubs` 欄位是**這一節的原文取自哪一版**，各版只存有改的節：

| 回的 `ubs` | 哪些節 | 例 |
|---|---|---|
| `ubs4` | UBS5、UBS6 都沒改的節（絕大多數） | 約 3:16、羅 1:1、太 5:3 |
| `ubs5` | UBS5 改的節，集中在**天主教書信**（雅、彼、約壹、猶） | 雅 1:20 `οὐκ ἐργάζεται`→`οὐ κατεργάζεται`、彼後 3:10 `εὑρεθήσεται`→`οὐχ εὑρεθήσεται`、猶 5 |
| `ubs6` | UBS6 改的節，集中在 Editio Critica Maior 做過的**馬可、使徒行傳、啟示錄** | 可 1:1 / 1:2 / 1:4、徒 1:10 / 1:15 / 1:26 / 2:3 / 2:5 / 2:20 / 2:33、啟 1:9 / 1:13 / 2:3 / 2:13 / 2:25 |

- 不加 `disubs5` = 「最新」：UBS6 沒改的節沿用 UBS5 的修訂、UBS5 也沒改的節是 UBS4，所以 UBS6 的版本在雅 / 彼 / 猶的節會回 `ubs5`（內容與 UBS6 相同）。
- 抽樣（可 1、徒 1–2、啟 1–2、雅 1–2、彼後 1 / 3、猶、約壹 1、太 1，共 319 節）：`ubs4` 293、`ubs5` 11、`ubs6` 15；`ubs4` 的節兩邊文字都相同。
- 所以現在**無法單獨指定 UBS5**（文字取自 UBS5 的節就是 UBS5，其它節不需要）：實測 `ubs=ubs5`、`ubs=5`、`version=ubs5` / `gnt5` 都被忽略；`qsb.php?version=gnt5` / `ubs5` 後端沒有這個表。「UBS5」按鈕沒有意義，不做。

### 完整清單（2026-10-26，後端資料全掃）

掃描雅～猶、可、徒、啟共 2520 節（`qp.php` 預設版，`ubs` 不是 `ubs4` 的再抓 `disubs5=1`；其餘書卷依文獻沒有改）。共 **180 節**：UBS5 改 29 節、UBS6 改 151 節（可 33、徒 49、啟 69；後端的 `ubs5.csv` / `ubs6.csv` 與這份掃描逐節相同）。與文獻吻合：UBS5 對 UBS4 在天主教書信有 33 處 (Voss 2014)；UBS6 對 UBS5 有 165 處，可 33 / 徒 52 / 啟 80 (Themelios 書評，完整清單在 UBS6 紙本附錄 pp. 621–26)，一節可能有多處所以節數較少，可福音的 33 節剛好相同。

- 雅 (UBS5, 5 節)：1:20、2:3、2:4、2:15、4:10
- 彼前 (UBS5, 7 節)：1:6、1:16、2:5、4:16、5:1、5:9、5:10
- 彼後 (UBS5, 8 節)：2:6、2:11、2:18、2:20、3:6、3:10、3:16、3:18
- 約壹 (UBS5, 4 節)：1:7、3:7、5:10、5:18
- 約貳 (UBS5, 2 節)：1:5、1:12
- 約參 (UBS5, 1 節)：1:4
- 猶 (UBS5, 2 節)：1:5、1:18
- 可 (UBS6, 33 節)：1:1、1:2、1:4、2:12、3:11、3:14、3:16、3:20、3:32、4:15、4:16、4:31、6:22、6:23、6:40、7:6、7:9、7:12、7:35、7:37、8:35、9:1、10:25、10:28、11:3、11:23、11:32、12:36、14:31、14:44、15:12、16:14、16:19
- 徒 (UBS6, 49 節)：1:10、1:15、1:26、2:3、2:5、2:20、2:33、3:13、4:4、5:26、5:31、5:33、7:7、7:22、8:31、9:8、9:12、9:21、10:9、10:40、11:22、12:11、13:11、13:33、14:3、14:10、15:4、15:17、15:37、15:41、16:11、16:12、16:13、16:17、16:27、16:28、18:7、19:14、19:15、20:5、20:6、20:21、23:1、23:5、23:10、25:18、27:8、27:23、28:5
- 啟 (UBS6, 69 節)：1:9、1:13、2:3、2:13、2:25、3:7、3:17、4:7、4:8、4:9、5:1、5:6、5:9、6:4、6:11、6:17、7:1、8:1、8:6、9:2、9:4、9:5、9:14、9:20、11:5、11:11、11:15、11:18、12:2、12:5、12:8、12:10、12:12、13:1、13:3、13:10、13:12、13:18、14:8、14:18、16:1、16:6、16:18、17:3、17:8、18:2、18:3、18:4、18:6、18:7、18:14、18:19、18:21、19:12、19:20、20:2、20:5、20:6、20:9、21:4、21:6、21:12、21:14、21:16、21:18、22:5、22:11、22:12、22:21


網路上**沒有**免費的逐節完整差異表：UBS5 只有 Voss 文章列 6 個代表例（彼前 4:16、彼後 2:18 / 3:10、約壹 5:10 / 5:18、猶 5），UBS6 的清單在紙本。所以用後端資料當來源，之後後端資料更新要重掃（腳本見 git 歷史 / 本節描述，邏輯很簡單：逐節打 `qp.php` 看 `ubs`）。

### 韋式 / 聯式標記（`+ 韋 + 聯 +`、`exp` 的 `(韋: )(聯: )`）

- 韋式 (Westcott–Hort) 是 FHL 在 UBS4 文本上另外標的差異，不是 UBS 的一部分（見 z261003a）。
- **UBS6 的節仍有標記**：可 1:1 `+ + υἱοῦ τοῦ θεοῦ +`（韋式那段是空的 `(韋: )`，聯式那段換成 UBS6 的）、可 1:4、徒 1:10 / 1:15 / 2:5、啟 2:13 / 2:25 都有；UBS4 版本有標記的 `ubs6` 節，UBS6 也都有。
- **`ubs5` 的節標記會掉**：29 節 UBS5 節裡，UBS4 版有 `+` 標記的有 16 節（雅 2:3、彼前 1:6 / 1:16 / 2:5 / 5:9 / 5:10、彼後 2:6 / 2:11 / 2:20 / 3:18、約壹 5:10、約貳 1:5 / 1:12、約參 1:4、猶 5 / 18），`ubs5` 版都沒有（只剩單一文本，沒有韋聯對照）；UBS6 的節則是 74 節有標記、全保留。也就是說，最新版在這 16 節少了韋式 / 聯式的差異提示。可能是後端有意（UBS5 修訂後兩者已不分？）也可能是資料還沒補，要問後端。

參考（德國聖經公會 / 經銷商說明，沒有逐節差異表）：

- UBS6 文本納入 Editio Critica Maior（使徒行傳、馬可福音、啟示錄）的修訂，與 UBS5 在 100 多處不同；文本與 NA29（預定 2026）一致，只差標點 / 分段。見 [Hendrickson UBS6](https://www.hendricksonpublishers.com/p/greek--testament-ubs6-with-greek-english-dictionary/9783438053138/)、[Accordance UBS6](https://www.accordancebible.com/?p=1339411)、[Themelios 書評](https://www.thegospelcoalition.org/themelios/review/the-greek-new-testament-6th-revised-edition/)。
- 德國聖經公會 (Deutsche Bibelgesellschaft) 自己的 UBS6 說明才有完整修訂清單，還沒找到可直接引用的頁面。

## TODO

- [ ] **回報後端**：`qp.php?engs=Acts&chap=7&sec=7` 回的 JSON 不合法（`"wform":,` 空值沒加引號），前端 `response.json()` 會失敗，原文分頁讀到徒 7:7 會顯示「找不到資料」；`gen_ubs_diff.mjs` 掃描時先暫時補成空字串。其它節沒發現。

- [ ] **問後端**：`bible_parsing.zip`（ftp.fhl.net/FHL/COBS/data，10/22 更新後仍是 UBS4）會不會出 UBS5 / UBS6 版？UBS6 是否授權離線？決定後再看 `gen:orig` 要不要改、`npm run check:data` 目前顯示 fhlwh / bhs 已過期（遠端 10/21，本機 9/23），重跑 `npm run gen:orig` 前先確認內容有沒有變。
- [ ] **問後端**：上面 16 個 `ubs5` 節的韋式 / 聯式 `+` 標記為什麼沒有了，是有意還是資料還沒補？
- [ ] **後端的 [`ubs5.csv`](ubs5.csv) / [`ubs6.csv`](ubs6.csv)**(2026-11-09 補)：`id|engs|chap|sec`，id 就是全書節號(可1:1 = 24217、啟22:21 = 31104)，也證實 `qp.php` 的 prev / next 用 id ± 1 查 `unv` 成立。共 29 + 151 = 180 節，分布在新約 71 章，**每章最多 8 節**(啟18)，其餘 190 章沒有任何 UBS5 / UBS6 的改動。⇒ 前端可以內嵌這份清單：不在清單的節，離線的新約原文 (韋式 + UBS4) 就是最新版，不必打 qp.php；在清單的章，逐節打也最多 8 次。整章 API 因此是「更好」而不是「必要」。
  - **已做 (2026-11-11)**：`npm run gen:ubsverses` (`tools/gen_ubs_verses.mjs`) 把兩個 csv 合併成 [`index/ubs_verses.json`](../index/ubs_verses.json) (`rows:[[book,chap,sec,5|6]…]`，180 節 2.8 KB，同一節兩邊都有時 UBS6 優先)；`index/ubsVerses.es2023.js` 有 `parseUbsCsv` / `mergeUbsCsv` / `ubsVerseIndex` (`editionOf` / `hasChap` / `versesOfChap` / `chaps`) 與 `loadUbsVersesAsync()` (載入失敗當作清單是空的，全當 UBS4，等於退回離線資料)。`tests/ubsVerses.test.js` 檢查：清單與 csv 重新合併相同 (csv 在 .gitignore，沒有就略過)、與 `tools/.cache/ubs_scan.json` 的 qp.php 實測逐節相同 (有快取才跑)、180 節 / 71 章 / 每章最多 8 節、節號在書卷範圍內。後端清單增減時：更新 `docs/ubs5.csv` / `ubs6.csv` → `npm run gen:ubsverses` → 若有新的差異再 `npm run gen:ubsdiff -- --rescan`。
- [ ] **[`docs/qp-nui.php`](qp-nui.php)**(2026-11-09 寫，2026-11-11 先上傳 `bkbible.fhl.net`，當天稍晚已同步到 `bible.fhl.net` (VirtualApi 的 proxy 也改回預設 urlbase；比對過 `bible.fhl.net` 與 proxy 的整章 JSON 內容相同)；定稿比草稿只多了 `ubs_ping` 的 SSRF 防護：連線固定 `127.0.0.1`，Host 過白名單後放進標頭)。開發用的 proxy (VirtualApi，port 15600) 已加 `/json/qp-nui.php` → bkbible，快取 `./data/qp_nui/`。已實測：馬可 1 整章 45 節、1/2/4 節是 ubs6 且附 `ubs4Word`，馬太 1 全 ubs4，`disubs5=1` 全 ubs4。原本的備註：：沒帶 `sec` 回整章 `verses:[{sec, ubs, ubs4Word?, record}]` + `scope:"chapter"`，`parsing=0` 只要每節文字，單節輸出同 qp.php。等後端上線並確認 `record` 每筆欄位 / `ubs4Word` 後，前端再做整章快取與左欄綜合顯示。
  - **整章快取已做 (2026-11-11)**：[`index/UbsChapter.es2023.js`](../index/UbsChapter.es2023.js) `ubsChapterAsync(book, chap)`：清單 (`ubs_verses.json`) 裡的章才打 `qp-nui.php?engs=…&chap=…&gb=0&parsing=0` (一章一次，快取的是 Promise，同時多處要只打一次)，回 `Map<sec, {ubs, word, ubs4Word?}>`，**只放 ubs5 / ubs6 的節**，沒有的節就是 UBS4、離線資料已經對。回 `null` = 拿不到，呼叫端退回逐節 `qp.php`：後端沒有 qp-nui.php (404，或成功但沒有 `scope:"chapter"` = 舊後端把整章當 sec=0) → 這次網頁期間不再試；其他失敗 (網路 / 503 / 逾時 20 秒) → 同一章 30 秒內不重打。網址：開發走 VirtualApi (`http://127.0.0.1:15600`，同 `rtAsync`)，正式站同源。`ubs4WordAsync(book, chap, sec)` 取代原本 `parsing_api_async` 對 UBS5 / UBS6 的節多打一次 `disubs5=1`；整章拿不到時 `parsing_api_async` 仍退回那一次。`tests/ubsChapter.test.js`：16 個 (mock fetch)。
  - **左欄「新約原文」綜合標籤已做 (2026-11-11)**：左欄 (`fhlwh`) 也畫最新版的字 + 同原文分頁的 `[u6,w:字][u4,u5:字]` 標籤，跟著原文分頁工具列的 `fhlUbsView` (不顯示 / 全部 / 只韋式 / 只 UBS；直接載入 / 點擊展開)，改設定時左欄一起重畫 (`rerenderLectureIfFhlwh`)。**「UBS6 譯本」(gnt6) 不動**：純 UBS6、不標差異。
    - 流程：`FhlLecture_render_core` 在 `cvt_others` 之前 `await ubsChapterAsync` (`fhlwh` 的每一章，清單內才打) → `cvt_one` 的 `split_wu_plus` → `add_sn_text` 之後呼叫 [`composeUbsDTexts`](../index/ubsDTexts.es2023.js)，取代舊的 `add_wu_label` `(韋：)(聯：)`；舊畫法只在 compose 回 null 時保留當退路。同步取資料用 `ubsVerseIfLoaded(book, chap, sec)` (cvt_others 是同步的，所以由呼叫端先 await)。
    - `composeUbsDTexts`：離線資料的 `+ 韋 + 聯 +` 給 w 與 u4 (沒有 + 的字兩條都有)，最新版 u6 = 後端整章快取的 `word` (ubs5 / ubs6 的節)，其餘節 u5 = u6 = u4；用原文分頁同一套 `buildUnits` 找出一處處差異，再對回 DText：字沒變 (u6 = UBS4) 的保留原本帶 SN 的 DText，u6 改過的字是純文字 (**沒有 SN**)，韋式那一條只在標籤裡。切字時要處理：多字沒綁 SN 的文字先一字一個 DText (`splitPlain`)、`(ὁ<WG3588>) ὄχλος<WG3793>` 的 `) ὄχλος` 先把收尾括號切出來、第一個 DText 開頭的空白留在標籤外面、`+.` 後面黏的標點接回前一個字 (`ubsTokenInfos(word, side, keepPunct)`，預設仍丟掉，因為比對不比標點)。
    - 標籤的 DText：`{ w: 可讀文字, ubs: { kind: 'bk', text } | { kind: 'g', vers, text, how } }`；`dtexts_render` 畫成 `span.ubs-bk` / `span.ubs-g` (同原文分頁的 `mk` / `groupEl`)；`add_parenttheses_unv_ncv` 要跳過有 `ubs` 的 DText (標籤文字有括號，會被當譯本註解拆成好幾份)；「點擊展開」改成 `ubsFold.es2023.js` 在 document 上統一綁 (原本只綁 `#parsingTop`)；css 的標籤樣式加上 `.lec`。
    - 退路：compose 回 null (字對不上、有巢狀 DText、最新版是空的…) → 舊的 `(韋：)(聯：)` 畫法，整節不會壞。拿不到整章 (後端沒有 qp-nui.php / 網路失敗) → 全當 UBS4，等於舊行為只是標籤換了寫法。
    - **驗證 (瀏覽器，全部 7959 個新約節 × 4 種設定)**：沒有任何一節退回舊畫法、沒有錯誤；畫出來的底 (去掉標籤與 SN 標記) 的字與預期的最新版逐節相同，只有路 24:3 不同 (資料本身 `+` 只有 2 個，不是 3 的倍數，一直是這樣)；標籤開關成對；全部差異 1486 節有標籤 (只韋式 1451、只 UBS 179)。`tests/ubsDTexts.test.js` 17 個。
    - 已知限制：u6 改過的字沒有 SN (不能點、SN 顯示被篩掉) → 已補 (`gnt6_sn.json.gz` 的 u6 欄，docs/z261111a)；標籤裡其他版本的字也沒有；交互參照預覽、搜尋結果的新約原文用同一個 `cvt_others`，但不會先抓整章，所以沒有最新版的字 (只有韋式 / UBS4 的標籤)；`qp-nui.php` 還沒同步前 (404) 會當作拿不到、退回舊行為 (同步後已不會發生，保留當退路)。
  - **實測 (proxy → bkbible)**：馬可 1、徒 7、啟 18、雅 2、猶 1 共 18 節，`ubs4Word` 與 `qp.php?…&disubs5=1` 全部相同；ubs 欄位全相同；最新版的 `word` 有 3 節不同 (徒 7:22、啟 18:6、啟 18:19)，原因是**兩台後端的 UBS6 資料不一樣**，不是程式問題：bible.fhl.net 的 `qp.php` 還是舊的 (徒 7:22 `Μωϋσῆς + +  + πάσῃ`、啟 18:19 少一個 `καὶ`)，bkbible 的 `qp.php` 與 `qp-nui.php` 已是修過的 (`Μωϋσῆς πάσῃ`、`καὶ λέγοντες`)。bible.fhl.net 同步後這 3 節的右側原文分頁 (逐節 `qp.php`) 與整章會一致。
  - **同步後的後端資料 (2026-11-11 晚)**：`bible.fhl.net` 的 `qp-nui.php` 已上線，但它與 `qp.php` 用的 UBS6 資料表 (`fhlwhparsing_gnt6`) **還是舊的**：徒 7:22 仍是 `Μωϋσῆς + +  + πάσῃ`、啟 18:19 仍少一個 `καὶ`，與 bkbible 修過的版本不同 (整章 JSON 的 `word` 與 bkbible 有差，其餘欄位相同)。這是後端資料還沒同步，前端不用改；同步後 proxy 的快取 (`./data/qp_nui/v1`) 要清 / 把 `QP_CACHE_VERSION` 加 1，不然會一直拿到舊資料。
  - **後端 UBS6 表更新 (2026-11-12)**：重跑 `gen:ubsdiff -- --rescan` 與 `gen:gnt6sn -- --refetch` 確認 `bible.fhl.net` 已是修過的版本：徒 7:22 `Μωϋσῆς πάσῃ`、啟 18:19 `καὶ λέγοντες`、啟 20:9 補上 `ἀπὸ τοῦ θεοῦ`。`qp.php` 掃描有 31 節的 UBS6 文字跟 11-11 不同：
    - 26 節原本 UBS6 = UBS4、現在才有差異 (可 16:14、徒 16:12、徒 23:1，其餘在啟 3、11–14、18–22，例：啟 14:18 `φωνῇ` → `κραυγῇ`、啟 22:11 `ῥυπανθήτω` → `ῥυπαρευθήτω`)；`ubs_diff` UBS6 從 124 節變 150 節
    - 其餘只是大小寫、拿掉 `\r\n` 或 `+ + +` 標記 (可 7:6、徒 10:40、徒 14:3…)
    - UBS6 逐字表的 SN 錯位也修好了 (docs/z261111a)
  - **[ ] 看起來可疑、待問後端** (沒對照 UBS6 印刷本)：啟 13:10 `+ ἀποκτενεῖ, δεῖ + ἀποκτενεῖ, δεῖ +` 兩邊一樣卻還有標記；啟 20:5 前半節 `οἱ λοιποὶ τῶν νεκρῶν … ἔτη` 不見了，只剩 `αὕτη ἡ ἀνάστασις ἡ πρώτη.`；啟 21:6 `γέγονα` 後沒句點、`ἄλφα` `ὦ` 小寫；啟 22:21 結尾 `… ἀμήν+.` 標記黏在字上。前端照後端顯示。
- [ ] **若 UBS6 不授權離線**(以下是當初的規格想法，實作見上一條)：需要像 `rt-nui.php`（見 [z261011a](z261011a(rt-nui.php與rt.php的差別).md)）那樣的「一次取整章」API —— **`qp-nui.php`**，因為現在逐節打 qp.php：
  - 沒帶 `sec`（或 `sec=0`）→ 整章，現行 qp.php 回 0 筆。
  - 輸出：同 qp.php 的 `record`，但多個節的資料要能分開，建議 `record` 改成 `verses: [{sec, record:[…]}]`（或每筆 record 都帶 `sec`，現在已有 `sec` 欄位，只要把 wid=0 的整節也一起回），並帶 `scope: "chapter"`（讓新前端偵測舊後端：舊後端回 success、0 筆、沒有 `scope`）。
  - 參數沿用 `engs` / `chap` / `gb` / `disubs5`（或日後的 UBS 參數），回應帶 `ubs`；白名單檢查 `engs`、失敗回 `"status":"fail"` 不要把 SQL 給使用者。
  - 前端：`parsing_api_async` / `ai_parsing_get_data_async`（AI 一次要多節）改成整章快取，換節不必再打；即時 SN 小視窗也能用同一份快取。
- [ ] 註記目前只比字、不比標點；若要標出 UBS5 / UBS6 的標點 / 分段修訂 (UBS6 與 NA29 差在標點與分段) 要改 `ubsTokens`。
- [x] 「UBS6 譯本」(`gnt6`) 的 SN：`gen:gnt6sn` 把每個字對到 UBS4 / qp 的 UBS6 字彙分析，只存 SN (`index/gnt6_sn.json.gz`)，見 docs/z261111a。
