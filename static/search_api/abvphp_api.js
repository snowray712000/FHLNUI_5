/// <reference path="fhl_api.js" />
/// <reference path="../../jsdoc/jquery.js" />
/// <reference path="../../jsdoc/linq.d.ts" />
var fhl = fhl || {};
var abvphp = abvphp || {};

// 小雪 常常要用到 聖經版本資訊 但是不斷的 abv.php 是沒必要的. 查一次就好. 然後存到全域變數
// "和合本": {A}, "原文直譯(參考用)":{A}, "KJV": {A} .....
// A.book: "unv", A.ntonly: "0", A.otonly: "0", strong: "0"

/**
 * @type {{string:string}}
 */
abvphp.g_bibleversions = {};
abvphp.g_bibleversionsGb = {};

// uiabv.php 沒有的文本：次經 (qsub.php，只有讀次經時才有資料，docs/z261019b)。譯本名稱的字典要有，
// 譯本選擇對話框、複製、搜尋結果的表頭才查得到名稱。格式同快照：[book, 繁體名, 簡體名, ntonly, otonly, strong]
// 新約原文 fhlnt：前端組的最新版 (qsb 的 gnt6 經文 + 前端嵌 SN 與差異標籤，docs/z261112a)；舊的 fhlwh 改名「新約原文1993」(下面 renamedVersions)
abvphp.extraVersions = [
  ["c1933", "1933年聖公會出版", "1933年圣公会出版", 0, 0, 0],
  ["chdc", "1933年次經全書", "1933年次经全书", 0, 0, 0],
  ["fhlnt", "新約原文", "新约原文", 1, 0, 0]
]
// 前端改顯示名稱的譯本 (uiabv.php 的名稱不動，只換本站顯示的)：[book, 繁體名, 簡體名]
// fhlwh 的離線資料是 UBS4 (+ 韋式)，「新約原文」這個名稱之後留給最新版 (UBS6 為底)，舊的先標年份 (docs/z261112a)
abvphp.renamedVersions = [
  ["fhlwh", "新約原文1993", "新约原文1993"]
]
function renameIn(dict, book, name) {
  Object.keys(dict).forEach(function (k) {
    if (dict[k].book == book && k != name) { dict[name] = dict[k]; delete dict[k] }
  })
}
function addExtraVersions() {
  // 改名也在這裡做 (快照、uiabv.php 回來換掉字典後都會呼叫)；要先改名再加：fhlnt 用的是 fhlwh 原本的名稱「新約原文」，字典的鍵是名稱
  abvphp.renamedVersions.forEach(function (a) {
    renameIn(abvphp.g_bibleversions, a[0], a[1])
    renameIn(abvphp.g_bibleversionsGb, a[0], a[2])
  })
  abvphp.extraVersions.forEach(function (a) {
    abvphp.g_bibleversions[a[1]] = { book: a[0], ntonly: a[3], otonly: a[4], strong: a[5] }
    abvphp.g_bibleversionsGb[a[2]] = { book: a[0], ntonly: a[3], otonly: a[4], strong: a[5] }
  })
}

// 先用快照填 (abvphp_snapshot.js，npm run gen:uiabv 產生)，開頁就有譯本名稱；uiabv.php 回來後再覆蓋
if (typeof abvphpSnapshot != "undefined") {
  abvphpSnapshot.rows.forEach(function (a) {
    abvphp.g_bibleversions[a[1]] = { book: a[0], ntonly: a[3], otonly: a[4], strong: a[5] }
    abvphp.g_bibleversionsGb[a[2]] = { book: a[0], ntonly: a[3], otonly: a[4], strong: a[5] }
  })
}
addExtraVersions()

/**
 * index.js 裡會用, 因為它要確定抓過了嗎
 * @returns {boolean}
 */
abvphp.isReadyGlobalBibleVersions = function () {
  return Object.keys(abvphp.g_bibleversions).length != 0 &&
    Object.keys(abvphp.g_bibleversionsGb).length != 0
}
// obj[和合本].book = unv
var abvphpReadyPromise = null
abvphp.init_g_bibleversions = function init_g_bibleversions() {
  if (abvphpReadyPromise != null) { return abvphpReadyPromise }

  // 兩支都完成 (成功或失敗) 才 resolve；失敗時字典是空的，呼叫端要自己退回譯本代碼
  abvphpReadyPromise = Promise.all([
    fhl.json_api_text("uiabv.php?gb=0", fn2),
    fhl.json_api_text("uiabv.php?gb=1", fn3)
  ]).catch(function (er) { console.error(er) })
  return abvphpReadyPromise

  /// dict 可能是 abvphp.g_bibleversions 或 abvphp.g_bibleversionsGb
  function fnCore(r1, dict) {
    var r2 = JSON.parse(r1)
    var r3 = r2["record"]
    r3.forEach(function (it) {
      var obj = {
        book: it["book"],
        ntonly: it["ntonly"],
        otonly: it["otonly"],
        strong: it["strong"]
      }
      dict[it["cname"]] = obj
    })
  }
  function fn2(r1) {
    abvphp.g_bibleversions = {};
    fnCore(r1, abvphp.g_bibleversions)
    addExtraVersions() // uiabv.php 沒有的文本 (次經)，字典被換掉後要補回去
    console.log('完成 abvphp.')
  }
  function fn3(r1) {
    abvphp.g_bibleversionsGb = {};
    fnCore(r1, abvphp.g_bibleversionsGb)
    addExtraVersions()
    console.log('完成 abvphpGb.')
  }

};//init g_bibleversions

$(function () {
  abvphp.init_g_bibleversions();
});

/**
 * 確定 books 的譯本名稱查得到。快照裡有就馬上 resolve；有查不到的 (快照之後 FHL 新加的譯本) 才等 uiabv.php，
 * 最多等 timeoutMs，逾時或失敗都照樣 resolve，此時 get_cname_from_book 回傳 ""
 * @param {string[]} books 例如 ["unv", "kjv"]
 * @param {boolean} isgb
 * @param {number} [timeoutMs=5000]
 * @returns {Promise<void>}
 */
abvphp.readyAsync = function (books, isgb, timeoutMs) {
  var isAllFound = books.every(function (book) { return abvphp.get_cname_from_book(book, isgb) != "" })
  if (isAllFound) { return Promise.resolve() }
  var timeout = new Promise(function (res) { setTimeout(res, timeoutMs == null ? 5000 : timeoutMs) })
  return Promise.race([abvphp.init_g_bibleversions(), timeout]).then(function () { })
};

/// <summary> unv 取得 '和合本' </summary>
/// <param type="string" name="book" parameterArray="false">Ex: unv</param>
/// <param type="bool" name="isgb" parameterArray="false">0 or 1</param>
abvphp.get_cname_from_book = function (book, isgb) {
  /// <summary> unv 取得 '和合本' </summary>
  /// <param type="string" name="book" parameterArray="false">Ex: unv</param>
  /// <param type="bool" name="isgb" parameterArray="false">0 or 1</param>
  var dict = isgb == false ? abvphp.g_bibleversions : abvphp.g_bibleversionsGb
  var ret = "";
  $.each(dict, function (key, obj) {
    if (obj.book.localeCompare(book) == 0) {
      ret = key;
      return;
    }
  });//foreach
  return ret;
};

/**
 * 
 * @param {string} cname 
 * @param {boolean} isgb 
 * @returns {string?}
 */
abvphp.get_book_from_cname = function (cname, isgb) {
  if (isgb == undefined) {
    isgb = pageState.gb != 0
  }
  var dict = isgb == false ? abvphp.g_bibleversions : abvphp.g_bibleversionsGb

  var r1 = dict[cname]
  if (r1 == undefined) { return undefined }
  return r1.book
}
