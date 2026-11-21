import { ViewHistory } from './ViewHistory.es2023.js';
import { BookRegistry } from './BookRegistry.es2023.js'
import { DocEvent } from './DocEvent.es2023.js';
import { FhlLecture } from './FhlLecture.es2023.js';
import { BookSelect } from './BookSelect.es2023.js';
import { FhlInfo } from './FhlInfo.es2023.js';
import { TPPageState } from './TPPageState.es2023.js';
import { testThenDoAsync, testThenDo } from './testThenDo.es2023.js';
import { triggerGoEventWhenPageStateAddressChange } from './triggerGoEventWhenPageStateAddressChange.es2023.js';
import { assert } from './assert_es2023.js';
import { DocumentCustomListenerState } from './DocumentCustomListenerState_es2023.js';
import { ViewHistoryData } from './ViewHistoryData_es2023.js';
import { BibleConstant } from './BibleConstant.es2023.js';
import { currentPassage, applyHistoryItem } from './PassageState.es2023.js';
export function makeSure_ps_history_not_empty(){
    assert(TPPageState.s != null && TPPageState.s.history != null, "TPPageState.s.history is null");
    // 舊的預設值是 { chineses: "創", chap: 1 } 沒有 book，清單會顯示 NaN，所以用 chineses 補上 book，補不了的就丟掉
    TPPageState.s.history = TPPageState.s.history.map(a1 => {
        let book = parseInt(a1.book, 10);
        if (BookRegistry.corpusOf(book) == null && a1.chineses != null) {
            let idx = BibleConstant.CHINESE_BOOK_ABBREVIATIONS.indexOf(a1.chineses);
            if (idx == -1) idx = BibleConstant.CHINESE_BOOK_ABBREVIATIONS_GB.indexOf(a1.chineses);
            book = idx + 1;
        }
        const chap = parseInt(a1.chap, 10);
        const sec = parseInt(a1.sec, 10) || 1;
        const pin = Number(a1.pin) > 0 ? { pin: Number(a1.pin) } : {};
        const segs = validSegs(a1.segs) ? { segs: a1.segs } : {}; // 多段模式那一筆 (docs/z261121c)
        return { book, chap, sec, ...pin, ...segs };
    }).filter(a1 => BookRegistry.corpusOf(a1.book) != null && a1.chap >= 1); // 只看編號範圍：使徒教父的書卷表此時可能還沒載入

    if (TPPageState.s.history.length == 0) {
        TPPageState.s.history = [{
            book: parseInt(TPPageState.s.bookIndex, 10) || 1,
            chap: parseInt(TPPageState.s.chap, 10) || 1,
            sec: parseInt(TPPageState.s.sec, 10) || 1
        }];
    }
}
/** @param {any} segs */
function validSegs(segs) {
    return Array.isArray(segs) && segs.length > 0 && segs.every(s => s != null && [s.book, s.chap, s.from, s.to].every(n => Number.isInteger(n) && n >= 0))
}
function trigger_init() {
    const _datas = ViewHistoryData.s.datas;
    const _idx = ViewHistoryData.s.idx;

    testThenDoAsync({
        cbTest: () => DocumentCustomListenerState.s.vh_init.length > 0
    }).then(()=>{
        $(document).trigger('vh_init', { datas: _datas, idx: _idx });
    
        trigger_vh_idxchanged();
        trigger_vh_itemschanged();
    })
}
function trigger_vh_idxchanged() {
    const _datas = ViewHistoryData.s.datas;
    const _idx = ViewHistoryData.s.idx;
    $(document).trigger('vh_idxchanged', { datas: _datas, idx: _idx });
}
function trigger_vh_itemschanged() {
    const _datas = ViewHistoryData.s.datas;
    const _idx = ViewHistoryData.s.idx;
    $(document).trigger('vh_itemschanged', { datas: _datas, idx: _idx });
}
export function addViewHistoryEvents(){
    // viewHistory 主界面, 按下其中一個選項的時候, 觸發 idx changed
    ViewHistory.s.when_liclick(function (e, p1) {
        ViewHistoryData.s.idx = p1.idx;
        trigger_vh_idxchanged();
    })
    // viewHistory 主界面, 按下清除所有的時候, 觸發 items changed
    ViewHistory.s.when_clearall(function (e) {
        ViewHistoryData.s.main_clear_keep_pinned(); // 釘住的留著
        trigger_vh_itemschanged();
    });
    // viewHistory 主界面, 按下 📌 的時候 (釘的是章, 見 viewHistoryPins.es2023.js)
    ViewHistory.s.when_pintoggle(function (e, p1) {
        ViewHistoryData.s.main_toggle_pin(p1);
        trigger_vh_itemschanged();
    });

    // 當別的地方切換章節的時候, 要新增到 datas, 並觸發事件
    DocEvent.s.when_go(function (e, p1) {   
        
        // 初始化 
        if (ViewHistoryData.s.idx == -1) {
            ViewHistoryData.s.main_initial_async().then(()=>{
                trigger_init();
            })
            return;
        }

        // 更新清單資料 (多段模式：記那組段落，同範圍換節是同一筆，docs/z261121c)
        const segs = currentPassage();
        ViewHistoryData.s.main_new_address(segs ? { ...p1, segs } : p1);
        
        // render
        trigger_vh_itemschanged();
    });

    // 當 history 改變的時候, 要儲存 ps (其實這個不知道放到哪個class較好, 就先放在這)
    DocEvent.s.when_vh_itemschanged(function (e, p1) {
        TPPageState.s.history = p1.datas;
        pageState.history = p1.datas;
        TPPageState.s.saveToLocalStorage();
    });
    function render3(){
        BookSelect.s.render();
        FhlLecture.s.render();
        FhlInfo.s.render(TPPageState.s);
    }
    function change_address_of_ps_via_vh_idxchanged() {
        applyHistoryItem(ViewHistoryData.s.current_address); // 多段那一筆回到那組段落
    }

    // 當 fhlLecture 中的 bclick 或 nclick 被按下的時候
    FhlLecture.s.when_bclick_or_nclick( () => {
        if (ViewHistoryData.s.idx < ViewHistoryData.s.datas.length - 1) {
            ViewHistoryData.s.idx++;
            trigger_vh_idxchanged();

            change_address_of_ps_via_vh_idxchanged()
            
            render3()
        }
    }, () => {
        if (ViewHistoryData.s.idx > 0) {
            ViewHistoryData.s.idx--;
            trigger_vh_idxchanged();

            change_address_of_ps_via_vh_idxchanged()

            render3()
        }
    });

    // 等待 ps.history ok 就觸發觸始化
    $(()=>{
        testThenDoAsync({
            cbTest: () => TPPageState.s != null && TPPageState.s.history != null            
        }).then(() =>{    
            // 有時候， history 壞掉了，一直都是空的，就要加一個預設的給它
            makeSure_ps_history_not_empty();

            triggerGoEventWhenPageStateAddressChange(TPPageState.s)
        })        
    })
}