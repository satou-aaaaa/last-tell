// PC 版（Godot）のデータを、Web の関数が残っている所へつなぐ（手で書くファイル。2026-11-26）
// 98_godot_sync.js は Web の関数を残し、入らなかった Godot の値を .__godot に置く。ここで使う。
(()=>{try{
  // 第二部 第5章の終わり：Godot は outroRead（読み切った）/ outroBust（全部取った）＋ outro（共通の後半）
  const c=PART2.find(c=>c.p2===5);
  if(c&&c.__godot&&Array.isArray(c.__godot.outro)&&c.outroRead){const tail=c.__godot.outro;
    c.outro=function(){return [].concat(S&&S.finalRead?c.outroRead:(c.outroBust||[]),tail)}}
}catch(e){console.warn('godot glue',e)}})();

// 第二部の主人公（汐見の若者）の名前を自分で付ける（PC 版 2026-11-23 指摘 #35。PART2 の {askDeshi:1}）。
// 空なら「タロウ」。付けた名前は、画面に出る字の「タロウ」を置きかえて使う（PC 版 core/i18n.gd の swap と同じ考え）。
const DESHI_JA='タロウ',DESHI_EN='Taro';
function deshiName(){return (SETTINGS&&SETTINGS.deshi)||DESHI_JA}
{const _pl=p2Line;p2Line=function(l){
  if(l&&l.askDeshi){setStage('タロウ');SC.askPending=true;const bx=$('box');
    bx.innerHTML=`<div class="askname"><label class="askl" for="askHero">名前</label><input id="askHero" type="text" autocomplete="off" enterkeyhint="done" data-noi18n value="${esc(deshiName())}" aria-label="第二部の主人公の名前"><button class="primary" id="askGo">決める</button></div>`;
    const inp=$('askHero'),go=e=>{if(e)e.stopPropagation();const v=cleanNick(inp.value);SETTINGS.deshiAsked=1;SETTINGS.deshi=v&&v!==DESHI_JA&&v!==DESHI_EN?v:'';saveSettings();SC.askPending=false;deshiSwapAll();advance()};
    bx.querySelector('.askname').onclick=e=>e.stopPropagation();
    $('askGo').onclick=go;inp.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter'&&!e.isComposing){e.preventDefault();go()}};
    if(!(matchMedia&&matchMedia('(pointer:coarse)').matches))setTimeout(()=>{if($('askHero'))$('askHero').focus({preventScroll:true})},0);
    return true}
  return _pl.apply(this,arguments)}}
{const _rl=renderLine;renderLine=function(){_rl.apply(this,arguments);const l=SC&&SC.lines[SC.i];if(l&&l.askDeshi&&SC.askPending)$('btnAdv').hidden=true}}
{const _ad=advance;advance=function(){if(SC){const l=SC.lines[SC.i];if(l&&l.askDeshi&&SC.askPending)return}return _ad.apply(this,arguments)}
 // 次へボタンは前の advance のまま（噂を聞く場面の「聞かずに進む」を残す）。名前を決める間だけ止める
 const _oc=$('btnAdv').onclick;$('btnAdv').onclick=function(){const l=SC&&SC.lines[SC.i];if(l&&l.askDeshi&&SC.askPending)return;return _oc.apply(this,arguments)}}
// 画面の字の「タロウ」を付けた名前に（入力欄・data-noi18n の中は替えない）
function deshiSwapText(n){const d=SETTINGS&&SETTINGS.deshi;if(!d||!n.nodeValue||n.nodeValue.indexOf(DESHI_JA)<0)return;
  const p=n.parentElement;if(p&&(p.closest('[data-noi18n]')||p.tagName==='SCRIPT'||p.tagName==='STYLE'))return;
  n.nodeValue=n.nodeValue.split(DESHI_JA).join(d)}
function deshiSwapAll(root){try{const w=document.createTreeWalker(root||document.body,NodeFilter.SHOW_TEXT);let n;while((n=w.nextNode()))deshiSwapText(n)}catch(e){}}
try{new MutationObserver(ms=>{if(!(SETTINGS&&SETTINGS.deshi))return;for(const m of ms){if(m.type==='characterData')deshiSwapText(m.target);else m.addedNodes.forEach(a=>a.nodeType===3?deshiSwapText(a):a.nodeType===1&&deshiSwapAll(a))}})
  .observe(document.body,{subtree:true,childList:true,characterData:true})}catch(e){}

// 師匠の教えを卓で 1 回だけ心の声で（PC 版 features/talk/mentor.gd、2026-10-25 テストプレイ 36）。
// 会話の途中の長い説明をやめ、CHAPTERS の章の lesson {lesson, body, at} を、その場面が来た自分の番に出す。
// at：pre 最初のプリフロップ・late 最初にレイトの席・weak 役なしで賭けられていないフロップ以降・tell 相手のクセが出た番・start 最初の番・level ブラインドが上がったあと
function lessonDue(at){const me=S.players[0];if(!me||!me.hand||me.hand.length<2||S.toAct!==0||S.handOver)return false;
  switch(at){case'start':return true;case'pre':return S.street==='preflop';case'late':return S.street==='preflop'&&isLatePos();
    case'weak':return S.street!=='preflop'&&isWeak(me.hand,S.board)&&S.currentBet-me.bet<=0;
    case'tell':return S.players.some(q=>!q.human&&!q.folded&&q.tell&&q.tell.street===S.street);
    case'level':return Array.isArray(CFG.levels)&&CFG.levels.length>0&&CFG.blinds!==CFG.levels[0]}return false}
function lessonNow(){const c=CFG&&CFG.ch;if(!S||!c||!c.lesson||typeof c.lesson!=='object'||CFG.flashback||uraLv()>0)return'';
  if(!S.tLessonDone&&lessonDue(String(c.lesson.at||''))){S.tLessonDone=true;S.tLessonAt=S.myTurnKey||''}
  return S.tLessonAt&&S.tLessonAt===(S.myTurnKey||'')&&S.toAct===0&&!S.handOver?String(c.lesson.body||''):''}
{const _sl=senseiLine;senseiLine=function(){try{const ls=lessonNow();if(ls)return ls}catch(e){}return _sl.apply(this,arguments)}}
// ジンのノート「店のルール」にも章の教えを並べる（会話から卓へ移したので intro には無い）
{const _sn=showNotebook;showNotebook=function(){const r=_sn.apply(this,arguments);try{if(noteTab==='rules')document.querySelectorAll('#noteBody .rcard').forEach(a=>{const m=(a.querySelector('h4')||{}).textContent||'';const no=+(m.match(/第(\d+)章/)||[])[1];const c=CHAPTERS.find(x=>x.no===no);
  if(c&&c.lesson&&c.lesson.lesson&&!a.querySelector('details[data-ls]')){const d=document.createElement('details');d.dataset.ls=1;d.innerHTML=`<summary>${esc(c.lesson.lesson)}</summary><p>${esc(c.lesson.body)}</p>`;const h=a.querySelector('.hr');(h||a.querySelector('h4')).after(d)}})}catch(e){}return r}}

// 登場人物を全員日本人に（PC 版 2026-10-22 satou・tools/cast_jp.json）。古い保存の常連の数を新しい名前へ移す
(()=>{try{const M={"アデ": "ダイチ", "マリア": "チヅル", "ハンナ": "フミ", "ラジ": "コウタ", "ウォルター": "ノボル", "スミン": "カナデ", "ルカ": "ワタル", "アイシャ": "トモエ", "ベン": "イワオ", "ミン": "ジュン", "ソフィア": "マドカ"};const k='shisho-mob',s=JSON.parse(localStorage.getItem(k)||'null');if(!s||!s.h)return;let ch=0;
  for(const [a,b] of Object.entries(M))if(a in s.h){s.h[b]=(s.h[b]||0)+s.h[a];delete s.h[a];ch=1}
  if(ch)localStorage.setItem(k,JSON.stringify(s))}catch(e){}})();
