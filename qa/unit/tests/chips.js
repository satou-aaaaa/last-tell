// チップの音の名前と大きさを額で決める（19b_rules.js の Rules.chipSnd・chipGain。PC 版 tests/check_chips.gd と同じ境目。2026-12-27）
'use strict';
module.exports = G => {
  const R = G.Rules, T = 'チップの音：額で変わる（1BB まで・オールイン・大きいポット）';
  if (!R || !R.chipSnd) return [{ id: 'unit:chip-snd', title: T, ok: null, detail: 'このゲームのファイルには Rules.chipSnd がまだ無い' }];
  const bad = [], eq = (n, got, want) => { if (got !== want) bad.push(`${n}（期待 ${want || 'ふだんの音'}、実際 ${got || 'ふだんの音'}）`) };
  eq('1BB の賭け', R.chipSnd('bet', 1000, 1000), 'bet_one'); eq('1BB を越える賭け', R.chipSnd('bet', 1100, 1000), '');
  eq('1BB でもオールイン', R.chipSnd('bet', 900, 1000, true), 'allin');
  eq('20BB 未満を寄せる', R.chipSnd('collect', 19900, 1000), ''); eq('20BB を寄せる', R.chipSnd('collect', 20000, 1000), 'collect_big');
  eq('30BB 未満を押し出す', R.chipSnd('push', 29900, 1000), ''); eq('30BB を押し出す', R.chipSnd('push', 30000, 1000), 'push_big');
  const db = a => Math.round(200 * Math.log10(R.chipGain(a, 1000))) / 10;
  eq('4BB の大きさ', db(4000), 0); eq('8BB', db(8000), 2); eq('とても大きい額は +3dB まで', db(1e7), 3); eq('とても小さい額は -4dB まで', db(100), -4);
  eq('額が分からないとき', R.chipGain(0, 1000), 1);
  // 名前を足して音の元（01t_chip_snd.js）を足し忘れると、黙って前の音に戻る
  const m = G.text.match(/const CHIP_SND=(\{[^\n]*\});/), have = m ? Object.keys(JSON.parse(m[1])) : [];
  ['bet_one', 'allin', 'collect_big', 'push_big', 'pot_land', 'bet_slide', 'bet_place', 'bet_drop', 'bet_toss', 'collect', 'push', 'stack'].forEach(k => { if (!have.includes(k)) bad.push(`音「${k}」が CHIP_SND に無い`) });
  return [{ id: 'unit:chip-snd', title: T, ok: !bad.length, detail: bad.length ? bad.join(' / ') : '境目 12・音の元 12 すべて期待どおり' }];
};
