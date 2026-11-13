# 表格複製：Excel 格內換行不要多一列 (7.7.6.1)

## 問題

複製「表格」(text/html `<table>`) 貼到 Excel，若一格經文裡有換行，Excel 會把那個換行當成「換到下一列」：一格經文被拆成好幾列，同一列其它譯本的格子與下面各列都跟著錯位。

希望：經文的一格 = Excel 的一格；格內有換行時，用 Excel 自己的格內換行 (Alt+Enter 那種)。

什麼時候格內會有換行：`rangeRuns` 遇到 `<br>` 或區塊元素 (例：mode 1 一節一個 div、段落標題與經文同格、多節併成一格) 會產生 `{ t: '\n' }`，`runsHtml` 原本把它寫成 `<br>`。

## 做法

`index/LecCopyTable.es2023.js`：`runsHtml` 的換行改成常數 `BR_SAME_CELL`

```html
<br style="mso-data-placement:same-cell">
```

`mso-data-placement: same-cell` 是 Excel 讀 html (Office 的 html 匯入) 認得的私有樣式，表示這個換行留在同一格內，等同 Alt+Enter。Excel 自己存成網頁時格內換行也是這樣寫。

- Word / PowerPoint / Pages / Keynote 不認 `mso-*`，照常當 `<br>` 換行，所以不影響其它軟體。
- 並排 (`toClipboardData`) 與交錯 (`interleavedData`) 都走 `runsHtml`，兩種都改到。
- `text/plain` (tab 分隔) 不動：並排的純文字本來就把格內換行接成空白；Excel 有 `text/html` 時以 html 為準。

## 驗證

- `npm test` 全過。
- 瀏覽器：在一節經文裡暫時插一個 `<br>`，跨格選取後觸發 copy 事件 (自建 `DataTransfer`)，`text/html` 內是 `<br style="mso-data-placement:same-cell">`，`<tr>` 數仍是每節一列。
- 沒有實際貼進 Excel 測 (開發機沒裝 Excel)；待使用者在 Windows / Mac Excel 確認。

## 沒做的

- `text/plain` 改成 Excel 的引號寫法 (`"第一行\n第二行"`)：Excel 貼純文字時對引號內換行的處理不一致，且有 html 時用不到，不做。
