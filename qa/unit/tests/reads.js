// 「ブラフを見抜いた！」を出す条件（19b_rules.js の Rules.readCaught）。v0.97.12 レビュー：引き分けで出て、称号・読み勝ちの数にも入っていた
'use strict';
module.exports = G => {
  if (!G.Rules || !G.Rules.readCaught) return [{ id: 'unit:reads', title: '見抜いたの条件', ok: null, detail: 'このゲームのファイルには Rules.readCaught がまだ無い' }];
  const R = G.Rules, bad = [];
  const eq = (name, got, want) => { if (got !== want) bad.push(`${name}（期待 ${want}、実際 ${got}）`) };
  eq('ブラフをコールして自分だけが勝った → 出す', R.readCaught(4000, 0, true), true);
  eq('引き分け（自分も相手も取った） → 出さない', R.readCaught(2000, 2000, true), false);
  eq('途中ブラフで最後に役ができて分けた → 出さない', R.readCaught(1500, 1500, true), false);
  eq('自分の負け → 出さない', R.readCaught(0, 4000, true), false);
  eq('相手がブラフでなかった → 出さない', R.readCaught(4000, 0, false), false);
  const out = [];
  // 勝った人を役の強い順の組にする（Rules.winGroups）：サイドポットを「引き分け」と出していた（2026-12-27）
  if (R.winGroups) { const hi = [4, 9], lo = [1, 7, 9, 8, 6], p = (won, score) => ({ won, score }), g = ps => JSON.stringify(R.winGroups(ps)), b2 = [];
    const e2 = (n, ps, want) => { if (g(ps) !== want) b2.push(`${n}（期待 ${want}、実際 ${g(ps)}）`) };
    e2('1人の勝ち', [p(0, lo), p(5, hi)], '[[1]]');
    e2('同じ役で分けた → 1組', [p(5, hi), p(0, lo), p(5, hi)], '[[0,2]]');
    e2('役が違う2人が取った → 強い人が先の2組（サイドポット）', [p(9, lo), p(5, hi)], '[[1],[0]]');
    e2('メインを1人、サイドを2人で分けた', [p(5, lo), p(9, hi), p(5, lo)], '[[1],[0,2]]');
    e2('役の無い勝ち（全員が降りた）は入れない', [p(5, null), p(0, null)], '[]');
    out.push({ id: 'unit:win-groups', title: '勝った人の組分け：引き分けとサイドポットを取り違えない', ok: !b2.length, detail: b2.length ? b2.join(' / ') : '5場面すべて期待どおり' }) }
  return [...out, { id: 'unit:reads', title: '「ブラフを見抜いた！」は、コールした自分だけが勝ったときだけ（引き分け・負けでは出さない）', ok: !bad.length, detail: bad.length ? bad.join(' / ') : '5場面すべて期待どおり' }];
};
