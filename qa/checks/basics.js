// ルールの基本：ノーリミットホールデムの決まりどおりに動いているか（レビューの仕組み 案1、2026-10-10）
//   出どころ: research/ノーリミットホールデムのルール.md
//   ショーダウンの配り方は、ゲームとは別に書いた役判定（qa/unit/ref_eval.js）で確かめる
'use strict';
const H = require('../lib/harness');
const { pool } = require('../lib/pool');

// 役の判定（basic:eval）は 2026-10-14 からブラウザを使わない単体テストへ移した：qa/unit/tests/eval.js（別に書いた判定は qa/unit/ref_eval.js）
const REF = require('../unit/ref_eval');
// ブラウザの中で使う別の役判定（PROBE の中だけで使う。ゲームの cmp などは上書きしない）
const EVAL = `const [__ev,__cmp]=(()=>{${REF.five}\n${REF.cmp}\n${REF.ev}\nreturn [ev,cmp]})();`;

// ゲームの関数を包んで、打つたびに決まりを確かめる
const PROBE = `(() => {
  if (window.__bp) return; ${EVAL}
  const P = window.__bp = { acts: 0, raises: 0, minRaiseBad: [], reopenBad: [], blindBad: [], orderBad: [], sd: 0, sdBad: [], errs: [], checkBlinds: true };
  const nm = i => S.players[i] ? S.players[i].name : '?';
  let key = '', closed = {}, closedAt = {}, first = true;
  const _sh = startHand;
  startHand = function () {
    const r = _sh.apply(this, arguments);
    try {
      key = ''; closed = {}; closedAt = {}; first = true; P.order0 = S.players.map(q => q.name).join(',') + '|' + S.dealer;
      const live = p => !p.out, alive = S.players.filter(live).length;
      const sb = alive === 2 ? S.dealer : nextIdx(S.dealer, live), bb = nextIdx(sb, live);
      const p1 = S.players[sb], p2 = S.players[bb];
      if (P.checkBlinds && !CFG.house && alive >= 2 && S.street === 'preflop') {
        if (p1.bet !== Math.min(SB(), p1.hs)) P.blindBad.push('ハンド' + S.handNo + ' SB ' + p1.name + ' ' + p1.bet);
        if (p2.bet !== Math.min(BB(), p2.hs)) P.blindBad.push('ハンド' + S.handNo + ' BB ' + p2.name + ' ' + p2.bet);
      }
    } catch (e) { P.errs.push('startHand: ' + e.message) }
    return r;
  };
  const _act = act;
  act = function (i, type, to) {
    if (!S || S.handOver || i !== S.toAct) return _act.apply(this, arguments);
    let pre = null;
    try {
      const k = S.handNo + ':' + S.street;
      if (k !== key) {
        key = k; closed = {}; closedAt = {};
        // 最初に話す人：プリフロップはBBの左（2人ならボタン＝SB）、フロップ以降はボタンの左
        // 席を選び直して並びが変わったハンド（前の対戦の待ち時間が残ったまま次を始めたとき）は数えない
        if (P.checkBlinds && !CFG.house && !S.scriptAI && P.order0 === S.players.map(q => q.name).join(',') + '|' + S.dealer) {
          const live = p => !p.out, alive = S.players.filter(live).length;
          const sb = alive === 2 ? S.dealer : nextIdx(S.dealer, live), bb = nextIdx(sb, live);
          const exp = S.street === 'preflop' ? nextIdx(bb, canAct) : nextIdx(S.dealer, canAct);
          const can = S.players.filter(canAct).length;
          if (can >= 2 && exp !== i && !(S.street === 'preflop' && S.players.some(q => q.lastAct && /ストラドル/.test(q.lastAct)))) P.orderBad.push('ハンド' + S.handNo + ' ' + S.street + ' ' + nm(i) + '（はず: ' + nm(exp) + '）' + (window.__bpDebug ? ' D' + S.dealer + ' ' + S.players.map(q => q.name + ':' + q.bet + (q.out ? 'x' : '') + (q.allIn ? 'A' : '')).join(' ') : ''));
        }
      }
      const p = S.players[i];
      pre = { cb: S.currentBet, mr: S.minRaise, bet: p.bet, closed: !!closed[i], street: S.street, hand: S.handNo };
    } catch (e) { P.errs.push('act前: ' + e.message) }
    const r = _act.apply(this, arguments);
    try {
      if (pre) {
        P.acts++;
        const p = S.players[i];
        if (p.bet > pre.cb) {
          P.raises++;
          const inc = p.bet - pre.cb, need = pre.cb === 0 ? BB() : pre.mr;
          if (!p.allIn && inc < need) P.minRaiseBad.push('ハンド' + pre.hand + ' ' + p.name + ' ' + pre.cb + '→' + p.bet + '（最低 +' + need + '）');
          if (pre.closed) P.reopenBad.push('ハンド' + pre.hand + ' ' + p.name + ' ' + pre.cb + '→' + p.bet + '（足りないオールインのあとに再レイズ）');
          if (inc >= need) S.players.forEach((q, j) => { if (j !== i) closed[j] = false });
          // 足りないオールインが重なって、話し終えた人が最後に話したときからちゃんとしたレイズの幅に届いたら、その人には権利が戻る（R-10、19b_rules.js の reopen）
          else S.players.forEach((q, j) => { if (j !== i && closed[j] && closedAt[j] != null && p.bet - closedAt[j] >= pre.mr) closed[j] = false });
        }
        closed[i] = true; closedAt[i] = S.players[i].bet;
      }
    } catch (e) { P.errs.push('act後: ' + e.message) }
    return r;
  };
  const _sd = showdown;
  showdown = function () {
    const r = _sd.apply(this, arguments);
    try {
      if (S.board2 || S.board.length < 5) return r;
      P.sd++;
      const cont = S.players.filter(inHand), sc = new Map(cont.map(p => [p, __ev(p.hand.concat(S.board))]));
      // 1. 一番強い手の人は、何かしら受け取る
      const best = cont.reduce((a, b) => __cmp(sc.get(a), sc.get(b)) >= 0 ? a : b);
      if (!(best.won > 0)) P.sdBad.push('ハンド' + S.handNo + ' 一番強い ' + best.name + '（' + sc.get(best).join(',') + '）が0');
      // 賭けた額はゲームと同じく total からアンティ（BBアンティは死に金）を引いたもので比べる
      const bet = p => (p.total || 0) - (p.ante || 0);
      const levels = [...new Set(S.players.map(bet).filter(v => v > 0))];
      const info = () => ' [' + S.players.map(p => p.name + ':total' + p.total + '/ante' + (p.ante || 0) + '/won' + (p.won || 0) + (inHand(p) ? '' : '/降り')).join(' ') + ' board ' + JSON.stringify(S.board) + ']';
      // 2. 自分より強い手で、自分以上に賭けた人がいるなら、受け取れない
      cont.forEach(p => { if (p.won > 0 && cont.some(q => q !== p && __cmp(sc.get(q), sc.get(p)) > 0 && bet(q) >= bet(p))) P.sdBad.push('ハンド' + S.handNo + ' ' + p.name + ' が ' + p.won + ' 受け取ったが、もっと強く・同じ以上賭けた人がいる' + info()) });
      // 3. 同じ強さで同じだけ賭けた人どうしは、ほぼ同じ額（端数は段ごとに100、ボタンの左の人へ行くので 100×段の数まで）
      cont.forEach(p => cont.forEach(q => { if (p !== q && __cmp(sc.get(p), sc.get(q)) === 0 && bet(p) === bet(q) && Math.abs(p.won - q.won) > 100 * levels.filter(v => v <= bet(p)).length) P.sdBad.push('ハンド' + S.handNo + ' 引き分けの ' + p.name + ' ' + p.won + ' と ' + q.name + ' ' + q.won + info()) }));
    } catch (e) { P.errs.push('showdown: ' + e.message) }
    return r;
  };
})();`;

async function session(browser, file, start, policy, hands, opts = {}) {
  const { ctx, page } = await H.openGame(browser, file, { fast: 60, storage: opts.storage, seed: H.seedOf('basics', start, policy) });
  try {
    await page.evaluate(PROBE);
    if (opts.noBlindCheck) await page.evaluate(() => { __bp.checkBlinds = false });
    const t0 = Date.now();
    for (let g = 0; Date.now() - t0 < 200000; g++) {
      await page.evaluate(s => { try { show('title') } catch (e) {} (0, eval)(s) }, start);
      if (g === 0) await H.startBot(page, { policy, maxHands: hands }); else await page.evaluate(() => __bot.restart());
      const r = await H.runUntilDone(page, { timeoutMs: 200000 - (Date.now() - t0), stallMs: 20000 });
      if (r.status !== 'done' || await page.evaluate(() => __bot.result === 'limit' || __bot.hands >= __bot.maxHands)) break;
    }
    return await page.evaluate(() => ({ ...__bp, hands: __bot.hands, errors: __qa.errors }));
  } finally { await ctx.close() }
}

// オールインのまわりの見せ方（PC 版 #348 を移した分。2026-12-27）：決まった手札・場札・賭けを置いて、出る字と額を読む
//   前は、返す分まで足したポットのまま札をめくり、サイドポットも「引き分け」と出し、手持ち全部のコールの額だけでは全部だと分かりにくかった。どの検査も字を見ていなかった
async function allinWords(browser, file) {
  const { ctx, page } = await H.openGame(browser, file, {});
  try {
    if (!(await page.evaluate(() => typeof backOf === 'function' && !!Rules.winGroups))) return null;
    await page.evaluate(`($('freeSize').value='4',$('freeRule').value='',startFree())`);
    await H.startBot(page, { policy: 'call', maxHands: 4 });
    await page.evaluate(() => { const B = __bot, t = B.tick; B.tick = function () { if (S && S.players && !S.handOver && S.toAct === 0 && !$('controls').hidden) { B.done = true; return } t() }; clearInterval(B.timer); B.timer = setInterval(B.tick, 4) });
    for (let k = 0; k < 300 && !(await page.evaluate(() => __bot.done)); k++) await page.waitForTimeout(100);
    return await page.evaluate(async () => {
      if (!__bot.done) return ['自分の番まで進まなかった'];
      clearInterval(__bot.timer); const bad = [], P = S.players, wait = ms => new Promise(f => setTimeout(f, ms));
      const suits = [...new Set(S.deck.map(c => c.s))], mk = t => t.split(' ').map(x => ({ r: { A: 14, K: 13, Q: 12, J: 11 }[x[0]] || +x[0], s: suits[+x[1]] }));
      const want = (n, got, re) => { if (!re.test(String(got))) bad.push(n + '「' + got + '」') };
      // 1. コールで手持ちが全部なくなる：字と確かめ
      P[0].chips = 1500; P[1].bet = P[1].total = S.currentBet = P[0].bet + 4000; render();
      want('全部のコールの字', $('btnCall').innerText.replace(/\n/g, '|'), /オールイン\|コール 1,500/);
      $('btnCall').click(); if (P[0].chips !== 1500) bad.push('全部のコールが 1 回で決まった（オールイン確認が働かない）'); clearArm();
      const crowd = []; { const o = crowdSay; crowdSay = function (t) { crowd.push(t); return o.apply(this, arguments) } }
      const put = (street, board, ps) => { document.querySelectorAll('#table > .vfres').forEach(e => e._dispose && e._dispose());
        P.forEach((p, i) => { const q = ps[i]; Object.assign(p, { out: false, ante: 0, bet: 0, acted: true, lastAct: '', won: 0, show: false, mucked: false, score: null, hname: '', folded: !q, total: q ? q[1] : 0, chips: q ? q[2] : 50000, allIn: !!q && !q[2] }); if (q) p.hand = mk(q[0]) });
        Object.assign(S, { street, board: mk(board), runout: true, reveal: false, toAct: -1, currentBet: 0, handOver: false, crowdHand: -1, board2: null, aggr: -1, riverAggr: -1 }); if (S.vf) S.vf.res = 0; render() };
      // 2. 返す分：ポットに入れず、本人の山に見せる（ゲームの数は変えない）
      put('flop', 'K0 K1 72', [['A2 A1', 80000, 0], ['Q2 Q1', 9000, 0]]);
      if (potV() !== 18000) bad.push('返す分を引いたポットが ' + potV() + '（18000 のはず）'); want('返したあとの自分の山', $('mine').querySelector('.chp').innerText, /71,000/); if (P[0].chips !== 0) bad.push('見せ方だけのはずが、チップの数が変わった');
      if (document.querySelector('#table .ltcrowd')) bad.push('卓の後ろに人影がある');
      // 3. 勝ち負けの帯：引き分け・サイドポット
      const res = () => { const v = document.querySelector('#table > .vfres'); return v ? v.innerText.replace(/\n/g, ' ') : '帯なし' };
      const B = 'K0 K1 72 43 20', end = async (n, ps, re) => { put('river', B, ps); showdown(); await wait(400); want(n, res(), re) };
      await end('引き分け', [['A2 31', 10000, 0], ['A3 32', 10000, 20000]], /引き分け：あなた・.+\+10,000 ずつ/);
      if (crowd.length) bad.push('10BB のポットで周りの客が声を上げた');
      await end('サイドポット', [['71 73', 6000, 0], ['A3 32', 20000, 20000], ['Q3 J2', 20000, 20000]], /あなたの勝ち.+\+18,000.+サイドポット：.+\+28,000/);
      if (!crowd.length) bad.push('大きいオールインで周りの客の声が出ない');
      await end('ほかの 2 人の引き分け', [['Q2 J1', 10000, 20000], ['A3 32', 10000, 20000], ['A2 33', 10000, 20000]], /引き分け：.+・.+\+15,000 ずつ.*あなた：/);
      return bad.concat(__qa.errors.slice(0, 2)) });
  } finally { await ctx.close() }
}

// 2027-01-02 PC 版から移したもの（勝負の終わりの言葉と印）：2 回めくりの役名と光る札・サイドポットだけで「ブラフを見抜いた！」と言わない・
// 「同じ強さ」は本当に同じ強さのときだけ・名前のある主人公でも「あなたの勝ち」・2 人同時の脱落の帯・始めの知らせはその通りだけ・はしごの噂と負けの窓
// 前の検査は「1 回めくりで、1 人が勝つ」道しか見ていなかったので、勝ちが分かれる終わり方・負け方を、画面に出た字で見る（日本語と英語）
async function endWords(browser, file) {
  const { ctx, page } = await H.openGame(browser, file, { lite: false });
  try {
    if (!(await page.evaluate(() => typeof msgView === 'function'))) return null;
    await page.evaluate(`($('freeSize').value='4',$('freeRule').value='straddle',startFree())`);
    await H.startBot(page, { policy: 'call', maxHands: 4 });
    await page.evaluate(() => { const B = __bot, t = B.tick; B.tick = function () { if (S && S.players && !S.handOver && S.toAct === 0 && !$('controls').hidden) { B.done = true; return } t() }; clearInterval(B.timer); B.timer = setInterval(B.tick, 4) });
    for (let k = 0; k < 300 && !(await page.evaluate(() => __bot.done)); k++) await page.waitForTimeout(100);
    return await page.evaluate(async () => {
      if (!__bot.done) return ['自分の番まで進まなかった'];
      clearInterval(__bot.timer); const bad = [], P = S.players, wait = ms => new Promise(f => setTimeout(f, ms));
      const suits = [...new Set(S.deck.map(c => c.s))], mk = t => t.split(' ').map(x => ({ r: { A: 14, K: 13, Q: 12, J: 11 }[x[0]] || +x[0], s: suits[+x[1]] }));
      const want = (n, got, re) => { if (!re.test(String(got))) bad.push(n + '「' + got + '」') }, not = (n, got, re) => { if (re.test(String(got))) bad.push(n + '「' + got + '」') };
      const put = (street, board, ps) => { document.querySelectorAll('#table > .vfres').forEach(e => e._dispose && e._dispose());
        P.forEach((p, i) => { const q = ps[i]; Object.assign(p, { out: false, ante: 0, bet: 0, acted: true, lastAct: '', won: 0, runWon: null, hname2: '', show: false, mucked: false, koSaid: false, score: null, hname: '', folded: !q, total: q ? q[1] : 0, chips: q ? q[2] : 50000, allIn: !!q && !q[2] }); if (q) p.hand = mk(q[0]) });
        Object.assign(S, { street, board: mk(board), runout: true, reveal: false, toAct: -1, currentBet: 0, handOver: false, result: null, crowdHand: -1, twice: false, twiceBase: null, board2: null, aggr: -1, riverAggr: -1, msg: '' }); if (S.vf) S.vf.res = 0; render() };
      const band = () => { const v = document.querySelector('#table > .vfres'); return v ? v.innerText.replace(/\n/g, ' ') : '帯なし' }, line = () => $('resultText').textContent;
      const lit = () => ({ hand: document.querySelectorAll('#mine .card.win').length, b1: [...$('boardCards').children].map(e => +e.classList.contains('win')).join(''), b2: [...$('board2').children].map(e => +e.classList.contains('win')).join('') });
      const B = 'K0 K1 72 43 20', name0 = P[0].name, LD = '7枚のうち一番強い5枚で比べます。';
      // 1. ハンドの始めの知らせ：説明つきで、その通りだけ。ストラドルの人と額は、打つ前の 1 行に
      S.handOver = false; S.street = 'preflop'; S.msg = 'この店のルール：ストラドル'; render(); want('店のルールに説明が無い', $('msg').textContent, /^この店のルール：ストラドル（BBの次の人/);
      for (const h in HOUSE) if (!RULE_WORDS[HOUSE[h].name]) bad.push('説明の無い店のルール「' + HOUSE[h].name + '」');
      for (const t of ['この店のルール：ストラドル', P[1].name + 'がストラドル（4,000）']) { S.street = 'preflop'; S.msg = t; render(); want('始めの知らせがプリフロップで出ない', $('msg').textContent, /ストラドル/); S.street = 'flop'; render(); not('始めの知らせがフロップでも残る', $('msg').textContent, /ストラドル/) }
      { const k = P.findIndex((p, i) => i > 0 && i !== S.sbI && i !== S.bbI), o = { ...P[k] }, sd = S.strdl; Object.assign(P[k], { bet: 4000, lastAct: 'ストラドル 4,000', folded: false }); S.street = 'preflop'; S.strdl = 4000; S.bl = { h: S.handNo, a: [] }; S.msg = ''; S.toAct = 0; render();
        want('ストラドルの人と額が、打つ前の 1 行に無い', $('blRecap') ? $('blRecap').innerText.replace(/\n/g, ' ') : '無い', /ストラドル\s*4,000/); Object.assign(P[k], o); S.strdl = sd }
      // 2. 2 回めくり：回ごとの勝った人と役、両方の回の札が光る。名前のある主人公でも「あなた」
      P[0].name = 'タロウ';
      const twice = async (ps, tail) => { put('river', B, ps); S.twice = true; S.twiceBase = S.board.slice(0, 3); S.deck.push(...mk(tail)); showdown(); await wait(400) };
      await twice([['A2 A1', 20000, 0], ['Q3 Q1', 20000, 0]], 'Q2 51');   // 1 回目は A のツーペア、2 回目（5・Q）は Q のフルハウス
      want('2 回めくりの結果', line(), /^1回目：あなた（ツーペア）\n2回目：[^（]+（フルハウス）$/); { const r = document.createRange(), e = $('resultText'); r.selectNodeContents(e); const n = new Set([...r.getClientRects()].filter(c => c.width > 1).map(c => Math.round(c.top))).size; if (n !== 2) bad.push('2 回めくりの結果が回ごとの 2 行でない（' + n + ' 行）') }
      want('2 回めくりの帯', band(), /1回目：あなた（ツーペア）.*2回目：.+（フルハウス）/);
      { const l = lit(); if (l.hand !== 2 || l.b1 !== '11100' || l.b2 !== '00001') bad.push('2 回めくりの光る札 ' + JSON.stringify(l)) }
      tipShow('showdown'); want('光る札が 5 枚より多いときの案内', $('tipLine') ? $('tipLine').textContent : '無い', new RegExp('^' + LD + '光った札')); tipHide();
      if (msgChopped()) bad.push('2 回めくりを「同じ強さ」と言う');
      await twice([['A2 A1', 20000, 0], ['Q3 J1', 20000, 0]], '52 61'); want('2 回とも勝った帯', band(), /あなたの勝ち.*1回目：あなた（ツーペア）.*2回目：あなた（ツーペア）/); want('2 回とも勝った結果', line(), /^1回目：あなた（ツーペア）\n2回目：あなた（ツーペア）$/);
      await twice([['Q2 J2', 20000, 0], ['A3 A1', 20000, 0]], '52 61'); want('2 回とも負けた帯', band(), /あなたの負け.*1回目：.+（ツーペア）/);
      // 3. 「ブラフを見抜いた！」・「同じ強さ」・「あなたの勝ち」
      const end = async ps => { put('river', B, ps); S.aggr = 1; S.readMsg = true; showdown(); await wait(300) };
      await end([['A2 A1', 20000, 20000], ['Q3 J1', 20000, 20000]]); want('主なポットを取った結果', line() + '｜' + band(), /^ブラフを見抜いた！｜あなたの勝ち/);
      { for (const k in S.nmSeen) S.nmSeen[k].until = 0; render(); const nm = i => { const e = document.querySelector('#plate' + i + ' .nm'); return e && e.getClientRects().length ? e.textContent : '' };   // 動いた時の 1.8 秒が過ぎたあと
        if (!nm(1).includes(who(P[1].name))) bad.push('札を開いた人の名前が名札に無い「' + nm(1) + '」'); if (nm(2)) bad.push('降りた人の名前まで出たまま「' + nm(2) + '」') }
      tipShow('showdown'); want('光る札が 5 枚のときの案内', $('tipLine') ? $('tipLine').textContent : '無い', new RegExp('^' + LD + '光った5枚')); tipHide();
      await end([['A3 32', 20000, 20000], ['71 73', 6000, 0], ['Q3 J2', 20000, 20000]]); want('サイドポットだけ取った帯', band(), /サイドポット：あなた/); not('サイドポットだけなのに', line(), /見抜いた/); if (msgChopped()) bad.push('主なポットとサイドポットを「同じ強さ」と言う');
      await end([['A2 31', 10000, 20000], ['A3 32', 10000, 20000]]); if (!msgChopped()) bad.push('同じ強さの分け合いを見つけられない');
      P[0].name = name0;
      // 4. トーナメントで 2 人が一度に飛ぶ：1 枚の帯に 2 人の名前
      { const lv = CFG.levels; CFG.levels = lv || [[1000, 2000]]; put('river', B, [['A2 A1', 20000, 20000], ['Q3 J1', 20000, 0], ['Q2 J2', 20000, 0]]); showdown(); CFG.levels = lv;
        const t = $('cutin').hidden ? '帯なし' : $('cutin').querySelector('.ctext').innerText.replace(/\n/g, ' '); for (const i of [1, 2]) if (!t.includes(who(P[i].name))) bad.push('2 人の脱落の帯に「' + who(P[i].name) + '」が無い：' + t);
        // 縦の狭い画面で「残り／2人」と折れない（帯の箱を狭めて、どの幅でも同じ行に。2027-01-02）
        const c = $('cutin'), pe = c.querySelector('.ctext p'), h0 = c.hidden; c.hidden = false; const rows = re => { const w = document.createTreeWalker(pe, NodeFilter.SHOW_TEXT), ys = new Set(); for (let n; (n = w.nextNode());) { const m = re.exec(n.data); if (!m) continue; const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); for (const q of r.getClientRects()) if (q.width > 1) ys.add(Math.round(q.top)) } return ys.size };
        for (let w = 300; w >= 90; w -= 10) { pe.style.width = w + 'px'; const k = rows(/残り\s*\d+\s*人/); if (k !== 1) { bad.push('脱落の帯の「残り○人」が幅 ' + w + 'px で ' + k + ' 行に折れる：' + pe.textContent); break } } pe.style.width = ''; c.hidden = h0 }
      // 5. 英語：日本語が残らない
      for (const t of ['1回目：あなた（ツーペア）　2回目：ケンジ（フルハウス）', LD + '光った札が勝った役です', ...Object.values(RUMOR_WORDS).map(w => `ケンジさん、強い手のときは${w}って噂だよ`), ...Object.keys(RULE_WORDS).map(k => `この店のルール：${k}（${RULE_WORDS[k]}）`)]) { I18N.set('en'); const e = tr(t); I18N.set('ja'); not('英語に日本語が残る', e, /[ぁ-んァ-ヶ一-龠]/) }
      // 6. はしご：噂の文と、負けの窓は 1 つ（押さなくても結果まで出る）
      for (const n in TELLS) if (TELLS[n].strong && !RUMOR_WORDS[TELLS[n].strong.cue] && CHAPTERS.slice(0, 6).some(c => c.opps.some(o => o.name === n))) bad.push('噂の言葉が無いクセ「' + n + '」');
      startRun(); await wait(100); $('runBox').hidden = true; RUN.lessons = ['rumor']; let rumor = ''; { const o = playScene; playScene = (c, l, go) => { rumor = l[0][1]; go() }; for (let k = 0; k < 20 && !rumor; k++) runTable(); playScene = o }
      want('噂の文', rumor, /^.+さん、強い手のときは[^「」]+って噂だよ$/);
      $('runBox').hidden = true; S.handOver = true; S.street = 'showdown'; S.result = 'lose'; S.players[0].chips = 0; render();
      for (let k = 0; k < 40 && $('runBox').hidden; k++) await wait(100);
      want('はしごで負けたあとの窓', $('runBox').hidden ? '出ない' : $('runBox').innerText.replace(/\n/g, ' '), /1テーブル目で、チップがなくなった.*回ったテーブル/);
      return bad.concat(__qa.errors.slice(0, 2)) });
  } finally { await ctx.close() }
}

// 2026-12-27 PC 版から移したもの（ハンドの終わり）：ジンの赤ペンが、まだ名乗っていない相手を本当の名前で呼ばない・
// チップの音が額で変わり、分けるポットは一人ずつ鳴る・フリー対戦の終わりに「対局のまとめ」
// 名前は決まった所だけ見ると別の道から漏れるので、打っている間ずっと、画面に見えている字の全部（ハンドの記録・クセの記録も）で探す（吹き出しの中身も）
async function handEnd(browser, file) {
  const { ctx, page } = await H.openGame(browser, file, { lite: false, storage: H.UNLOCKED });   // クリア済みにすると、まだ名乗っていない常連が席に着く
  try {
    if (!(await page.evaluate(() => !!Rules.chipSnd && !!$('recapBox')))) return null;
    await page.evaluate(() => { window.__leak = {}; window.__snd = []; window.__scan = 0;
      const o = Sound.sfx; Sound.sfx = function (...a) { __snd.push(a); return o.apply(this, a) };
      window.__names = () => { if (!S || !S.players || $('game').hidden) return; const un = S.players.filter(p => !p.human && LOOKNAME[p.name] && !knownName(p.name)).map(p => p.name); if (!un.length) return; __scan++;
        const w = document.createTreeWalker($('game'), NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) { const h = un.find(x => n.data.includes(x)); if (h && n.parentElement.getClientRects().length && !n.parentElement.closest('style,script')) __leak[h + '：' + n.data.trim().slice(0, 40) + '（' + (n.parentElement.id || n.parentElement.className || n.parentElement.tagName) + '）'] = n.parentElement.parentElement.outerHTML.slice(0, 200) } } });
    await page.evaluate(`($('freeSize').value='6',$('freeRule').value='',startFree(),S.players.forEach(p=>{p.chips=p.start=5000000}))`);   // 途中で飛ばないよう多めに
    await H.startBot(page, { policy: 'call', maxHands: 99 });
    await page.evaluate(() => { window.__nmT = setInterval(__names, 100); const B = __bot, t = B.tick; B.tick = function () { if (S && S.players && !S.handOver && S.toAct === 0 && !$('controls').hidden) { if (B.hands >= 5) { B.done = true; return } if (S.currentBet - S.players[0].bet > 20 * BB()) { act(0, 'fold'); return } } t() }; clearInterval(B.timer); B.timer = setInterval(B.tick, 4) });   // 大きな賭けには降りる（途中で飛ばない）
    for (let k = 0; k < 600 && !(await page.evaluate(() => __bot.done)); k++) await page.waitForTimeout(100);
    return await page.evaluate(async () => {
      if (!__bot.done) return ['自分の番まで進まなかった'];
      $('logBox').open = true; __names(); $('logBox').open = false;
      clearInterval(__bot.timer); clearInterval(__nmT); const bad = [], P = S.players, wait = ms => new Promise(f => __qaST(f, ms));
      const suits = [...new Set(S.deck.map(c => c.s))], mk = t => t.split(' ').map(x => ({ r: { A: 14, K: 13, Q: 12, J: 11 }[x[0]] || +x[0], s: suits[+x[1]] })), bb = BB();
      // 1. 音：打っている間、賭け・寄せ・押し出しに額が付いている
      for (const k of ['bet', 'collect', 'push']) { const a = __snd.filter(x => x[0] === k); if (!a.length && k !== 'push') bad.push(`音「${k}」が一度も鳴らない`); else if (a.some(x => !(x[1] > 0))) bad.push(`音「${k}」に額が付いていない`) }
      if (!__snd.some(x => x[0] === 'land')) bad.push('寄せた賭けがポットに着く音が無い');
      // 2. 薄いボタン：自分の番でないときは、操作ボタン（前の番の額）を出さない
      S.toAct = 1; render(); if ($('btnCall').getClientRects().length) bad.push('自分の番でないのに「' + $('btnCall').innerText.replace(/\n/g, ' ') + '」が見える'); S.toAct = 0;
      // 3. 赤ペン：名乗っていない相手は呼び名で（ひとことの行・ハンドの記録・終わりの三行から開く行）
      const q = P.find(p => !p.human && LOOKNAME[p.name]); if (!q) bad.push('呼び名のある相手がいない');
      const kn = knownName; knownName = n => q && n === q.name ? false : kn(n);
      const put = (street, board, ps) => { P.forEach((p, i) => { const a = ps[i]; Object.assign(p, { out: false, ante: 0, bet: 0, acted: true, lastAct: '', won: 0, show: false, mucked: false, score: null, hname: '', folded: !a, total: a ? a[1] : 0, chips: a ? a[2] : 50000, allIn: !!a && !a[2] }); if (a) p.hand = mk(a[0]) });
        Object.assign(S, { street, board: mk(board), runout: true, reveal: false, toAct: -1, currentBet: 0, handOver: false, board2: null, aggr: -1, riverAggr: -1 }); if (S.vf) S.vf.res = 0; render() };
      const R0 = JSON.stringify(S.recap || null); if (!S.recap || S.recap.hands < 4) bad.push('対局のまとめの数が付いていない ' + R0);
      const h0 = S.recap ? S.recap.hands : 0; __snd.length = 0;
      put('river', 'K0 K1 72 43 20', [['A2 31', 20 * bb, bb], ['A3 32', 20 * bb, 5 * bb]]); showdown(); await wait(400);
      { const a = __snd.filter(x => x[0] === 'push'); if (a.length !== 2 || !(a[1][3] > 0)) bad.push('分けるポットを一人ずつ押し出す音になっていない ' + JSON.stringify(a)) }
      if ($('recapBox').getClientRects().length) bad.push('対局の途中で「対局のまとめ」が出た');
      if (q) { S.myActs = [{ street: 'turn', type: 'call', toCall: bb, pot: 10 * bb, eq: .9, tell: { name: q.name, m: 'strong' } }]; $('btnPen').onclick();
        if (!/クセが出ていた/.test($('betweenHint').textContent)) bad.push('赤ペンの行が出ない「' + $('betweenHint').textContent + '」');
        $('logBox').open = true; const hd = document.querySelector('#log li.hd[data-h59]'); if (hd) openPen59({ no: +hd.dataset.h59, line: '顔を見ていたか？', x: `（ターンで、${q.name}のクセが出ていた）` }); else bad.push('ハンドの記録の頭が無い');
        { const li = document.querySelector('#log li.pen59'); if ([$('betweenHint'), li].some(e => !e || e.textContent.includes(q.name))) bad.push('赤ペンが本当の名前で呼んだ「' + $('betweenHint').textContent + '｜' + (li ? li.textContent : '記録に行が無い') + '」') } $('logBox').open = false;
        noteTell(q.name, Object.keys(CUE_LABEL)[0], 'strong'); renderNotes(); if ($('notes').textContent.includes(q.name)) bad.push('クセの記録に本当の名前が出た');
        const o = P.find(p => !p.human && p !== q), b = { l: [[o.name, q.name + 'さん、今日も早いね']] }; o.chips = q.chips = 50000; if (bFit(b)) bad.push('名乗っていない相手の名を呼ぶ掛け合いを選ぶ');
        if (whoText('メインイベント' + q.name + 'ー') !== 'メインイベント' + q.name + 'ー') bad.push('長いカタカナの言葉の一部まで呼び名に替えた'); if (!whoText(q.name + 'さん').endsWith('さん') || whoText(q.name + 'さん').includes(q.name)) bad.push('文の中の名前が呼び名に替わらない') }
      // 4. 最後の一人になった：まとめが出て、数が合い、枠からはみ出さない
      put('river', 'K0 K1 K2 43 20', [['K3 A1', 40 * bb, 6000000], ['A3 32', 40 * bb, 0]]); P.forEach((p, i) => { if (i > 1) p.chips = 0 }); showdown(); await wait(400);
      const b = $('recapBox'), tx = [...b.querySelectorAll('div')].map(d => d.innerText.replace(/\s+/g, ' ')).join('｜');
      if (S.result !== 'win' || !b.getClientRects().length) bad.push('勝負が終わっても「対局のまとめ」が出ない（' + S.result + '）');
      else { if (!tx.includes('打ったハンド ' + (h0 + 2)) || !tx.includes('一番強い役 フォーカード') || !tx.includes('一番多かった持ち点 ' + fmt(P[0].chips))) bad.push('まとめの数が合わない「' + tx + '」');
        const r = b.getBoundingClientRect(), w = $('between').getBoundingClientRect(); if (r.left < w.left - 1 || r.right > w.right + 1 || [...b.querySelectorAll('div')].some(d => d.scrollWidth > d.clientWidth + 1)) bad.push('まとめが枠からはみ出した') }
      CFG.run = { t: 0 }; render(); if (b.getClientRects().length) bad.push('はしごで「対局のまとめ」が出た'); CFG.run = null;
      if (!__scan) bad.push('名乗っていない相手のいる卓を一度も見ていない');
      const L = Object.keys(__leak); if (L.length) bad.push('名乗っていない相手の本当の名前が見えた：' + L.slice(0, 5).join(' ／ '));
      return bad.concat(__qa.errors.slice(0, 2)) });
  } finally { await ctx.close() }
}

async function run({ browser, file, quick }) {
  const items = [];
  // 役の判定は qa/unit（unit:eval-fixed・unit:eval-random）へ移した。ここは打ちながら確かめる（ゲームが決まりを正しく呼んでいるか）
  // 2. 打ちながら確かめる
  const H1 = quick ? 30 : 100, F6 = `($('freeSize').value='6',$('freeRule').value='',startFree())`, F4 = `($('freeSize').value='4',$('freeRule').value='',startFree())`;
  const jobs = [[F6, 'random', H1], [F6, 'mix', H1], [F4, 'random', H1], ['startChapter(CHAPTERS[0],true)', 'random', H1, { noBlindCheck: true }]];
  if (!quick) jobs.push(['startChapter(CHAPTERS[5],true)', 'random', H1, { noBlindCheck: true }], ['startP2(PART2[3],true)', 'random', H1, { noBlindCheck: true, storage: H.UNLOCKED }]);
  const res = [];
  res.push(...await pool(jobs.map(j => () => session(browser, file, j[0], j[1], j[2], j[3] || {})), 4));   // 1つ終わったらすぐ次（CIの高速化 案2）
  const sum = k => res.reduce((a, r) => a + (Array.isArray(r[k]) ? r[k].length : +r[k] || 0), 0), ex = k => res.flatMap(r => r[k]).slice(0, 3).join(' / ');
  const hands = sum('hands'), acts = sum('acts'), raises = sum('raises'), sd = sum('sd');
  const row = (id, title, k, ok) => items.push({ id, title, status: sum(k) ? 'fail' : 'ok', detail: sum(k) ? `${sum(k)}回。例: ${ex(k)}` : ok });
  row('basic:minraise', 'レイズは前のレイズ幅以上（オールインを除く）、最初のベットはBB以上', 'minRaiseBad', `${hands}ハンド、レイズ・ベット ${raises}回、違反0`);
  row('basic:reopen', '足りないオールインは、もう話した人にレイズの権利を戻さない', 'reopenBad', `${acts}回の判断、違反0`);
  row('basic:blinds', 'SBとBBが正しい席から正しい額で出る（2人のときはボタンがSB）', 'blindBad', `フリー対戦 ${hands}ハンドで違反0`);
  row('basic:order', '最初に話す人が正しい（プリフロップはBBの左、フロップからはボタンの左）', 'orderBad', '違反0');
  row('basic:pots', 'ショーダウンの配り方が正しい（一番強い手が受け取る、強い手より多く取らない、引き分けは等分）', 'sdBad', `ショーダウン ${sd}回、違反0`);
  { let r; try { r = await allinWords(browser, file) } catch (e) { r = ['測れなかった：' + e.message] }
    if (r) items.push({ id: 'basic:allin-words', title: 'オールインのまわり：全部のコールの字と確かめ・返す分とポットの額・引き分けとサイドポットの帯・小さいポットで声を出さない', status: r.length ? 'fail' : 'ok', detail: r.length ? r.join(' / ') : '6場面すべて期待どおり' }) }
  { let r; try { r = await handEnd(browser, file) } catch (e) { r = ['測れなかった：' + e.message] }
    if (r) items.push({ id: 'basic:hand-end', title: 'ハンドの終わり：名乗っていない相手の名前が漏れない・チップの音は額で変わる・薄いボタンに前の額を残さない・対局のまとめ', status: r.length ? 'fail' : 'ok', detail: r.length ? r.join(' / ') : 'すべて期待どおり' }) }
  { let r; try { r = await endWords(browser, file) } catch (e) { r = ['測れなかった：' + e.message] }
    if (r) items.push({ id: 'basic:end-words', title: '勝負の終わりの言葉：2回めくりの役名と光る札・「ブラフを見抜いた！」「同じ強さ」の条件・2人の脱落・はしごの噂と負けの窓', status: r.length ? 'fail' : 'ok', detail: r.length ? r.join(' / ') : '日本語・英語で違反0' }) }
  const errs = [...new Set(res.flatMap(r => [...(r.errs || []), ...(r.errors || [])]))];
  if (errs.length) items.push({ id: 'basic:probe-errors', title: 'ルールの基本を確かめている間のエラー', status: 'fail', detail: errs.slice(0, 3).join(' / ') });
  return { name: 'ルールの基本（ノーリミットホールデム）', items };
}
module.exports = { run, EVAL, allinWords, handEnd, endWords };
