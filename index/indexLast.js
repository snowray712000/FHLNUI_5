/// <reference path="../libs/jsdoc/linq.d.ts" />
/// <reference path="../libs/jsdoc/jquery.js" />
/// <reference path="../libs/jsdoc/jquery-ui.js" />
/// <reference path="../libs/jsdoc/jquery.ui.touch-punch.js" />
/// <reference path="../libs/ijnjs/ijnjs.d.js" />

// ES module（原本由 index.js 以 ijnjs 下載成文字後 eval）。由 index.js 在頁面骨架插入後呼叫。
import { hashTailOfPs } from './PassageState.es2023.js'
import { isMajorVersion } from './appVersionMajor.es2023.js'

export function runIndexLast() {
  // 原本還有 doLast2~5：從 ijnjs 快取 eval 各元件，清單都已註解成空陣列（元件改成 es2023 module），已移除
  doLast1()
}


function doLast1() {
  addUrlChangedEvents()
  addViewHistoryEvents()
  addVersionInfosDialog()
  return

  function addUrlChangedEvents() {
    $(function () {
      $(window).trigger('hashchange')

      // 多段模式 (可1:3-5;太2:5-7@太2:6) 或整章模式 (可1:3)，見 PassageState.hashTailOfPs、docs/z261121c
      $(document).on('chapchanged', function () {
        history.pushState(null, null, `#/bible/${hashTailOfPs()}`)
      });
      $(document).on('secchanged', function () {
        history.replaceState(null, null, `#/bible/${hashTailOfPs()}`)
      });
      $(document).trigger('secchanged')
    });
  }
  // addViewHistoryEvents 重構至獨立檔案
  function addVersionInfosDialog() {
    // 會動態載入 .css 檔 (open時才會)
    // 會動態讀入 app_versions.json 資訊 (open時)
    testThenDoAsync(() => $('#appVerNum').length != 0)
      .then(() => {
        {
          var r1 = $('#appVerNum') // 工具列上的版本號，窄的時候由 ⋮ 選單的「版本變更」觸發
          var r3 = $('<div id="version-infos"><div class="contents"></div></div>')
          $('body').append(r3)

          var lastScrollTop = 0
          var restoreOnFocus = false
          var cy = $(window).height()
          var cx = $(window).width()
          r3.dialog({
            autoOpen: false,
            resizable: true,
            maxHeight: cy,
            width: cx * 0.9,
            title: 'NUI版本更新資訊',
            modal: true,
            position: {
              my: 'center top',
              at: 'center top',
            },
            show: {
              effect: 'highlight'
            },
            // display:none 會丟掉捲動位置：關閉前記下來，打開 (內容已存在) 時還原
            // jQuery UI 在 show 動畫結束後會 focus 第一個 tabbable (頂端的連結)，瀏覽器為了讓它可見會捲回最上面，
            // 這發生在 open 事件之後，所以 focus 事件再還原一次 (只在剛開啟的那一次)
            beforeClose: function () { lastScrollTop = r3.scrollTop(); restoreOnFocus = false },
            focus: function () {
              if (!restoreOnFocus) return
              restoreOnFocus = false
              r3.scrollTop(lastScrollTop)
            },
            open: function (event, ui) {
              restoreOnFocus = true
              r3.scrollTop(lastScrollTop)
              var r4 = r3.find('.contents')
              if (r4.children().length == 0) {
                setDomVersionInfo()
                // Ijnjs.loadCssSync('index/version-infos-dialog.css')
                loadCssAsync('index/version-infos-dialog.css')
              }
              return;
              function loadCssAsync(url) {
                return new Promise((resolve, reject) => {
                  const link = document.createElement('link');
                  link.rel = 'stylesheet';
                  link.href = url;
                  link.onload = () => resolve();
                  link.onerror = (err) => reject(err);
                  document.head.appendChild(link);
                });
              }
              async function setDomVersionInfo() {
                if (r4.children().length != 0) {
                  return;
                }

                var dataList = await getDataListAsync();
                if (r4.children().length != 0) {
                  return; // 等待下載時又開了一次
                }
                for (var it of dataList) {
                  // 詳細變更 (x.偶數.y、四段小版本、4 以前) 預設隱藏，標題列「詳細變更」打勾才顯示
                  $(gHtml(it)).toggleClass('ver-detail', !isMajorVersion(it.na)).appendTo(r4);
                }
                applyDetail()

                return;
                async function getDataListAsync() {
                  var jo = await getJoAppVersionAsync()

                  return jo.nui.historys
                  async function getJoAppVersionAsync() {
                    try {
                      // 與 AppVersion、checkHtmlVersion 共用同一次下載（不走快取）
                      return JSON.parse(await AppVersion.s.getVersionsTextAsync())
                    } catch (error) {
                      console.error(error)
                      return {
                        nui: {
                          last: '',
                          historys: [{ na: '', na2: ['', ''], img: [''] }, { na: '', na2: [''] }]
                        },
                        rwd: {
                          last: ''
                        }
                      }
                    }
                  }
                }

                function gHtml(it) {
                  function isNullOrEmpty(str) {
                    return str === undefined || str.length === 0;
                  }

                  function gArrayList_UlLi(array) {
                    if (Array.isArray(array)) {

                      var r4a = it.na2.map(function (a1) {
                        return '<li>' + a1 + '</li>';
                      }).join('');
                      const re = '<span><ul>' + r4a + '</ul></span>';
                      return re
                    } else {
                      return undefined;
                    }
                  }
                  // <div>
                  // <span>200529a_點擊節_工具隨著變</span>
                  // youtube、示意圖、
                  // xxxxxxxxxxxxxx<br/>xxxxxxxx
                  // </div>
                  var na = it.na;
                  var r1 = '<span class="na">' + na + '</span><br/>';
                  var r2 = !isNullOrEmpty(it.yt) ? ('<a href="' + it.yt + '" target="_blank">youtube、</a>') : '';
                  // var r3 = !isNullOrEmpty(it.img) ? ('<a href="' + it.img + '" target="_blank">示意圖、</a>') : '';
                  var r3 = doImgs(it.img)
                  var r23 = r2 + r3;
                  if (!isNullOrEmpty(r23)) r23 += '<br/>';

                  var r4 = !isNullOrEmpty(it.na2) ? ('<span class="na2">' + it.na2 + '</span>') : '';
                  if (Array.isArray(it.na2))
                    r4 = gArrayList_UlLi(it.na2);
                  // console.log(r4);

                  return '<div>' + r1 + r23 + r4 + '</div>';

                  /**
                   * 
                   * @param {string|string[]|undefined} imgs 
                   * @returns 
                   */
                  function doImgs(imgs) {
                    if (imgs === undefined) { return '' }
                    // <a href="xxxxx.jpg" target="_blank">示意圖、</a>
                    if (Array.isArray(imgs)) {
                      return imgs.map(doImg).join('')
                    } else if (typeof imgs === 'string') {
                      return doImg(imgs)
                    }
                    return ''

                    function doImg(img) {
                      var url = getServerRootDirectory(img) + img
                      var r2 = generateLink(url, gPicture(url))
                      return r2

                      function getServerRootDirectory(img) {
                        if (/https?:\/\//i.test(img)) {
                          return ''
                        }
                        var r1 = Ijnjs.Path.getDirectoryName(location.pathname)
                        return r1 + '/images/'
                      }
                      function generateLink(url, innerHtml) {
                        return '<a href="' + url + '" target="_blank">' + innerHtml + '</a>'
                      }
                      function gImg(url) {
                        return '<img src="' + url + '" alt="點擊觀看、"  style="height: 8rem;"></img>'
                      }
                      function gPicture(url) {
                        // https://www.infoq.cn/article/animated-gif-without-the-gif

                        var ext = Ijnjs.Path.getExtension(url)
                        if (/(gif)|(mov)|(mp4)/i.test(ext)) {
                          // var r2 = $('<picture></picture>')                  
                          // var mov = Ijnjs.Path.changeExtension(url, '.mov')
                          // var mp4 = Ijnjs.Path.changeExtension(url, '.mp4')
                          // var gif = Ijnjs.Path.changeExtension(url, '.gif')
                          // $('<source type="video/mp4" srcset="' + mp4 + '">').appendTo(r2)
                          // $('<source type="video/mov" srcset="' + mov + '">').appendTo(r2)
                          // $(gImg(gif)).appendTo(r2)
                          // return r2[0].outerHTML
                          // console.log( navigator.userAgent )
                          if (/firefox/i.test(navigator.userAgent)) {
                            return '點擊觀看影片' // firefox 無法正確播放，很怪。
                          }

                          var mp4 = Ijnjs.Path.changeExtension(url, '.mp4')
                          var mov = Ijnjs.Path.changeExtension(url, '.mov')
                          return '<video muted loop controls class="img-thumbnail">' +
                            '<source src="' + mp4 + '" type="video/mp4" />' +
                            '<source src="' + mov + '" type="video/mov" />' +
                            // '<p>Your browser doesnt support HTML5 video. Here is a <a href="' + url + '">link to the video</a> instead.</p>' + 
                            '</video>'
                        } else {
                          var r2 = $('<picture></picture>')
                          $(gImg(url)).appendTo(r2)
                          return r2[0].outerHTML
                        }
                      }

                    }
                  }
                }
              }

            },
          });
          // 開啟時 jQuery UI 預設 focus 內容裡第一個 tabbable (頂端的連結)，會把內容捲到最上面。
          // 改成 focus 視窗本身 (Esc 仍可關閉；連結仍可用 Tab 走到)，就不會動到捲動位置
          r3.dialog('instance')._focusTabbable = function () { this.uiDialog.trigger('focus') }

          // 標題列「詳細變更」：預設只顯示主要變更 (4 以後的 x.奇數.y)，打勾全部顯示；記在 localStorage
          var kDetail = 'fhlVerInfoDetail'
          var detail$ = $('<label class="vi-detail" title="打勾：也顯示小版本 (x.偶數.y、7.7.2.5 這類) 與 4 以前的版本"><input type="checkbox"> 詳細變更</label>')
          detail$.find('input').prop('checked', localStorage.getItem(kDetail) === '1').on('change', function () {
            localStorage.setItem(kDetail, this.checked ? '1' : '0')
            applyDetail()
          })
          // 在標題列按下不要觸發拖曳
          detail$.on('mousedown touchstart', e => e.stopPropagation())
          r3.closest('.ui-dialog').find('.ui-dialog-titlebar').addClass('vi-titlebar')
            .children('.ui-dialog-title').after(detail$)

          function applyDetail() {
            var show = detail$.find('input').prop('checked')
            var r4 = r3.find('.contents')
            r4.children('.ver-detail').prop('hidden', !show)
            // 斑馬紋只算看得到的
            r4.children().removeClass('odd').not('[hidden]').filter(':odd').addClass('odd')
          }
          $(r1).click(() => {
            r3.dialog("open")
          })
        }
      })

  }
}

