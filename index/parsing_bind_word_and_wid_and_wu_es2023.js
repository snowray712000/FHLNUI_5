import { splitStringByRegex } from "./splitStringByRegex.es2023.js";

/**
 * ### 有這個函式， parsing 中 top 的繪圖就不會難
 * - 使用前提，已將舊約的順序交換了。已將舊約中沒必要的 \r 拿掉了。
 * - 使用前提，record 的數量 - 1，會等於 wid 原文數量
 * @param {string} word 
 * @returns {{w:string, wid?: number, wu?: 'w'|'u'}[]}
 */
export function parsing_bind_word_and_wid_and_wu_es2023(word){
    // ### 把每一個與對應的資料綁在一起
    // - 前提，word 還包含換行符號。
    // - 產生，{wid: 1, w: '原文1'}, {w:' '}, {wid: 2, w: '原文2'}, ... 的格式
    // - 將原文，與符號分開。使用 splitStringByRegex 中 { .exec } 不是 null 表示是原文
    // - 標記 + 一定自己成一個字：`+;` `+·` (標記後面黏標點；資料庫用的是希臘文問號 U+037E 與 ano teleia U+0387，不是 ASCII `;` `·`)、`(αὐτῶν)+` `προφήτην;+` (標記黏在字上，資料庫是兩個 wid) 都要拆開，
    //   不然標記認不出來 (wu 錯位)，黏在字上的還少算一個 wid (後面的字全錯位)。
    const wordArray = splitPlusFromPunctuation(splitStringByRegex(word, /\+[;·\u037E\u0387]*|[^ \n\r־,.+]+/g))
    let wid = 1
    for (let i = 0; i < wordArray.length; i++) {
        let w = wordArray[i]
        if (Object.hasOwn(w, 'exec')) {
           w['wid'] = wid++;
           delete w['exec']; // 刪除 exec 屬性
        }
    }
    // - 韋式，聯式 wu: w or u ... 
    // - {+}{wu:w}{wu:w}{+}{wu:u}{wu:u}{+}
    // - 假設 + + + 是合理的 3 個一組，有錯直接畫錯
    // - 有 2 類， 太3:2, 1:25
    for (let i = 0; i < wordArray.length; i++) {
        if (wordArray[i].w == '+') {
            // 這是 + 符號
            i++
            for(;i<wordArray.length;i++){
                if (wordArray[i].w == '+') {
                    break
                }
                wordArray[i].wu = 'w' // 韋式;
            }
            i++
            for(;i<wordArray.length;i++){
                if (wordArray[i].w == '+') {
                    break
                }
                wordArray[i].wu = 'u' // 聯式;
            }
        }
    }
    // console.log(wordArray);
    return wordArray
}

/**
 * 把「不是字」的東西從字裡拿掉，wid 才會和資料庫的字列一一對上：
 * - `+;` `+·` 拆成 `+` 與一般文字
 * - 沒有任何字母 / 附加符號 (希伯來文有只剩母音符號的字，資料庫算一個字)、又不是 `+` 的 (單獨的 `)` `))` `-` `(`，例如 `δώδεκα,)` 逗號把 `)` 切出來、` - ` 破折號) 不算字，沒有 wid
 * @param {{w:string, exec?: RegExpExecArray}[] | null} arr 沒有任何字 (空字串) 時 splitStringByRegex 回 null
 */
function splitPlusFromPunctuation(arr) {
    const r = []
    for (const a of arr ?? []) {
        if (!Object.hasOwn(a, 'exec') || a.w == '+') { r.push(a); continue }
        const m = /^\+([;·\u037E\u0387]+)$/.exec(a.w)
        if (m) r.push({ w: '+', exec: a.exec }, { w: m[1] })
        else if (!/[\p{L}\p{M}]/u.test(a.w)) r.push({ w: a.w })
        else r.push(a)
    }
    return r
}
