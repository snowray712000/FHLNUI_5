# 信望愛聖經工具 (FHL NUI)

信望愛站 ([bible.fhl.net](https://bible.fhl.net/)) 的網頁版聖經研讀工具，線上版：<https://bible.fhl.net/NUI/>

## 功能

- 多譯本對照閱讀：逐節／段落 × 並排／交錯，共 4 種顯示模式
- 原文：新約希臘文、舊約希伯來文、七十士譯本，Strong Number (SN) 即時字典、Parsing、同源字
- 註釋、串珠 (交互參照)、講道、典藏
- 搜尋：依目前閱讀的書卷自動選範圍，支援希臘文／希伯來文原文搜尋
- 地圖 (Leaflet)
- RWD，手機可用

## 開發

需要 Node.js (建議 24 以上)。

```bash
npm install
```

```bash
npm run dev
```

開啟 <http://127.0.0.1:5173/>。其實不用 build 也能跑：`index.html` 直接用瀏覽器的原生 ES module 載入 `index/index.js`，任何靜態伺服器都行。

| 指令 | 用途 |
|------|------|
| `npm run dev` | Vite 開發伺服器 (5173) |
| `npm run build` | 打包到 `dist/` |
| `npm run preview` | 預覽 `dist/` (5175) |
| `npm test` | Vitest 單元測試 (`tests/**/*.test.js`) |
| `npm run depgraph` | 重新產生模組依賴圖 `docs/dependency-graph.mmd` |
| `npm run check:data` | 檢查由 `bible_parsing.zip` 產生的資料檔是否已過期，只送 HEAD 不下載；過期 exit 1 |
| `npm run gen:*` | 重新產生 `index/` 裡的資料檔，見下一節 |

部署時上傳 `dist/` 的內容，注意事項見 [docs/z260925b(dev、build與上傳注意事項).md](docs/z260925b(dev、build與上傳注意事項).md)。

### 資料更新 (gen) 與完整的發版流程

**gen 產生的檔要 commit，`dist/` 不要。** 兩者的差別：

- `dist/` 是 build 產物，隨時可以從原始碼重做，已列在 `.gitignore`，不進 git。
- `npm run gen:*` 產生的 `index/*.json(.gz)`、`static/search_api/abvphp_snapshot.js`、`index/theme/apple-color-ios.css` 是 build 的**輸入**，要進 git：
  - 不 build 也要能跑 (`index.html` 直接以原生 ES module 載入，伺服器上沒有 node)，少了這些檔就沒資料
  - gen 要連網、打幾百到幾千個請求，結果還會隨信望愛後端資料改變，不是每次都能重做出一樣的東西
  - 有些來源不在 repo (`docs/ubs5.csv`、`ubs6.csv` 在 `.gitignore`)，clone 下來的人跑不了
  - commit 後才看得到資料的 diff (例如後端改了哪幾節)
- 下載的原始資料與掃描快取在 `tools/.cache/` (`.gitignore`)，刪掉就會重新下載。

所以 `npm run build` 不會自動跑 gen。gen 是「上游資料有變時」才做的另一步，平常發版只要 build。

**完整的發版流程**

1. 需要時更新資料 (下表)，`npm test` 通過後 commit 資料檔
2. 改版本號 (見下方「發版」)
3. `npm run build` → `npm run preview` 檢查 → 上傳 `dist/`

**gen 指令與順序** (上面的步驟要先做；同一步驟裡的指令沒有先後)

| 步驟 | 指令 | 產生 | 來源 / 前提 | 重抓 |
|---|---|---|---|---|
| 0 | `check:data` | — | HEAD `bible_parsing.zip`，看步驟 1 要不要重跑 | — |
| 1 | `gen:orig` | `bible_fhlwh.json.gz`、`bible_bhs.json.gz`、`bible_bhs_code.json.gz` | 信望愛 `bible_parsing.zip` (約 40MB，解成 `tools/.cache/bible_parsing.db`) | zip 的 Last-Modified 變了自動重下載 |
| 2 | `gen:snpos` | `sn_pos.json.gz` | 步驟 1 的 db (離線) | — |
| 2 | `gen:snmorph` | `sn_morph_nt.json.gz`、`sn_morph_ot.json.gz` | 步驟 1 的 db (離線) | — |
| 2 | `gen:lxx` | `bible_lxx.json.gz` | 步驟 1 的 db + qsb.php `lxx` | 刪 `tools/.cache/lxx_qsb.json` |
| 2 | `gen:ubsverses` | `ubs_verses.json` | `docs/ubs5.csv`、`ubs6.csv` (後端給的清單，不在 repo；離線) | 換新的 csv |
| 3 | `gen:tvm` | `tvm_table.json` | 步驟 2 的 `sn_morph` + 和合本 qsb.php | 刪 `tools/.cache/unv_qsb.json` |
| 3 | `gen:ubsdiff` | `ubs_diff.json.gz` | 步驟 1 的 db (韋式) + 逐節 `qp.php` (UBS5 / UBS6，約 2520 個請求) | `npm run gen:ubsdiff -- --rescan` |
| 3 | `gen:gnt6sn` | `gnt6_sn.json.gz` | 步驟 1 的 `bible_fhlwh` + 步驟 2 的 `ubs_verses` + qsb.php `gnt6` + `qp-nui.php` | `npm run gen:gnt6sn -- --refetch` |
| 獨立 | `gen:uiabv` | `static/search_api/abvphp_snapshot.js` | `uiabv.php` (2 個請求)；新譯本上架時跑 | 每次都重抓 |
| 獨立 | `gen:audio` | `audio_bible_index.json` | `new/audio_hb.php` (約 44 個請求) | 每次都重抓 |
| 獨立 | `gen:af` | `af_books.json` | `api/qaf.php` (約 300 個請求) | 每次都重抓 |
| 獨立 | `gen:apo` | `apo_books.json` | `api/qsub.php` (約 450 個請求) | 每次都重抓 |
| 獨立 | `gen:s2t` | `s2t.json` | 和合本、新譯本繁簡 (約 4800 個請求，4–6 分鐘，可中斷續跑) | 刪 `tools/.cache/s2t_chapters.json` |
| 獨立 | `gen:preachvtt` | `index/preach_vtt/` (講道逐字稿 .vtt + `index.json`) | 本機 `../語音辨識/信望愛/講道` (離線；可 `-- 其它資料夾`)，新書卷逐字稿完成後跑 | — |
| 獨立 | `gen:theme` | `index/theme/apple-color-ios.css` | `node_modules/@fhlnet/color-apple` (升級套件後跑；離線) | — |

步驟 1 重跑後，步驟 2、3 依賴 db 的都要跟著重跑。後端 UBS5 / UBS6 有改時，跑 `gen:ubsdiff -- --rescan` 與 `gen:gnt6sn -- --refetch` (清單增減還要先換 csv 再 `gen:ubsverses`)。各指令的細節寫在 `tools/gen_*.mjs` 檔頭與 [CLAUDE.md](CLAUDE.md) 的 Data Files。

## 發版

1. 修改 `index.html` 中的 `currentSWVer`
2. 在 `app_versions.json` 加上這一版的更新說明 (`nui.last` 也要改)

**版號規則** (3 碼 `主.次.修`，8.1.1 起；之前是 4 碼 `7.7.8.x`)：第 2 碼是偶數 = 開發中，奇數 = 發佈；正式發佈通常是 `奇數.1` (例如 8.1.1)；`奇數.2` 以後是發佈後緊急發現 bug、緊急修復才出現的。開發中的小版本匯整成一個發佈版時，把這些版的更新說明合併成一筆 (如 7.7.8.1–7.7.8.7 → 8.1.1)。

## 目錄

| 路徑 | 內容 |
|------|------|
| `index.html` | 進入點 |
| `index/` | 主要程式碼 (`*.es2023.js` ES module)、資料檔 (`*.json.gz`) |
| `libs/` | ijnjs 核心函式庫與 FHL 擴充 |
| `static/` | 舊元件 (classic script)，build 時合併成一個 legacy bundle |
| `tests/` | Vitest 測試；`*.html` 是舊的瀏覽器手動測試 |
| `tools/` | 資料產生腳本 |
| `docs/` | 規格、設計紀錄 (中文) |

## 文件

- [docs/使用說明.md](docs/使用說明.md)：給使用者的操作說明，依「想做什麼」介紹各功能
- [CLAUDE.md](CLAUDE.md)：架構、慣例、build 限制 (給 AI 也給人看)
- [docs/z260221a(給ai的總綱).md](docs/z260221a(給ai的總綱).md)：專案總綱
- [docs/z260925a(vite化緣由與過程).md](docs/z260925a(vite化緣由與過程).md)：為何與如何加入 Vite
- [docs/dependency-graph.mmd](docs/dependency-graph.mmd)：模組依賴圖

## 相關連結

- 信望愛站：<https://bible.fhl.net/>
- 問題回報表單：<https://forms.gle/BmuPe2rmKKWgMUr5A>
