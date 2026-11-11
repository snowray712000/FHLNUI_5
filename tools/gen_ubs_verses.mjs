// 產生 index/ubs_verses.json：後端用 UBS5 / UBS6 的節清單 (前端判斷哪些章要打 qp-nui.php，見 docs/z261026a)
// 來源：docs/ubs5.csv、docs/ubs6.csv (後端 qp.php 讀的兩個清單，每行 `id|engs|chap|sec`)；後端清單增減時，更新這兩個檔再重跑
// 執行：npm run gen:ubsverses (離線)
// 輸出：{ gen, src, rows: [[book, chap, sec, 5|6]…] }，同一節兩邊都有時 UBS6 優先 (同 qp.php)
import fs from 'node:fs'
import { mergeUbsCsv, parseUbsCsv } from '../index/ubsVerses.es2023.js'

const PATH_5 = new URL('../docs/ubs5.csv', import.meta.url)
const PATH_6 = new URL('../docs/ubs6.csv', import.meta.url)
const PATH_OUT = new URL('../index/ubs_verses.json', import.meta.url)

for (const p of [PATH_5, PATH_6]) {
    if (!fs.existsSync(p)) {
        console.error('找不到', p.pathname, '(後端的 ubs5.csv / ubs6.csv 要放在 docs/)')
        process.exit(1)
    }
}
const text5 = fs.readFileSync(PATH_5, 'utf8')
const text6 = fs.readFileSync(PATH_6, 'utf8')
const nonEmpty = t => t.split(/\r?\n/).filter(l => l.trim()).length
const rows = mergeUbsCsv(text5, text6)

// 有行被略過 (不認得的書名 / 欄位壞掉) 就停下來，不要悄悄產出少一節的清單
const nLines = nonEmpty(text5) + nonEmpty(text6)
const nParsed = parseUbsCsv(text5).length + parseUbsCsv(text6).length
if (nParsed !== nLines) { console.error(`有 ${nLines - nParsed} 行讀不懂 (書名不是新約英文縮寫，或章節不是數字)`); process.exit(1) }
const dup = nParsed - rows.length
console.log(`ubs5.csv ${nonEmpty(text5)} 行、ubs6.csv ${nonEmpty(text6)} 行 → ${rows.length} 節`)
if (dup > 0) console.warn(`注意：有 ${dup} 節重複出現 (兩個 csv 都有，或同一個 csv 重複)，已合併，UBS6 優先`)

const out = { gen: new Date().toISOString().slice(0, 10), src: 'docs/ubs5.csv + docs/ubs6.csv', rows }
// 每節一行，diff 好讀
const body = rows.map(r => '  ' + JSON.stringify(r)).join(',\n')
fs.writeFileSync(PATH_OUT, `{\n "gen": ${JSON.stringify(out.gen)},\n "src": ${JSON.stringify(out.src)},\n "rows": [\n${body}\n ]\n}\n`)
const n5 = rows.filter(r => r[3] === 5).length, n6 = rows.length - n5
console.log(`寫入 index/ubs_verses.json：UBS5 ${n5} 節、UBS6 ${n6} 節 (${fs.statSync(PATH_OUT).size} bytes)`)
