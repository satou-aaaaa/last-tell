// 台本：キャラの話し方がそろっているか、同じセリフの使い回し、英語に訳せない行（レビューの仕組み 案1、2026-10-10）
//   話し方の決まり: story/キャラクター作りこみ案.md「7. 話し方の早見表」
//   機械で見つけられるのは「候補」まで。新しく増えたものは ⚠️ にして、交代レビュー（物語・台本）で目で見る
'use strict';
const fs = require('fs');
const H = require('../lib/harness');

// 一人称（話し方の早見表）。ここに無いキャラは一人称を見ない
const FIRST = { 'ジン': '俺', 'ハヤト': '俺', 'クロウ': '私', 'ゲン': '俺', 'ロク': '俺', 'セキ': '私', 'レイカ': 'わたし', 'ソウ': '僕', '店主': 'あたし' };
const FP = ['俺', '僕', '私', 'わたし', 'あたし', 'わし'];
// 呼び方の決まり（言ってはいけない言い方）
const NEVER = [
  ['ハヤト', /(?<!お前の)師匠/, 'ハヤトはジンを「師匠」と呼ばない'],   // 「お前の師匠」は第五部の主人公（タロウ）の師匠＝二代目のことで、ジンではない（2027-01-02）
  ['クロウ', /俺|お前|だろ[！!]?$/, 'クロウは丁寧語を崩さない'],
  ['ジン', /〈主〉/, 'ジンは主人公の名前を呼ばない（第7章の「一人前だ」のあとだけ）'],
];
// 英語に訳せるかを、話す人の名前に関わらず全部見る物語の表（地の文・知らない人の台詞も）。正規表現の [話す人, 台詞] だけでは、
//   話す人が空の行と、ここに名前の無い人（クロダ）の行を数えず、章の地の文が日本語まじりのまま残っていた（2027-01-02）
const STORY_TABLES = ['CHAPTERS', 'PART2', 'PARTX', 'EPILOGUE', 'DUEL', 'OUTRO_ALT59', 'DOOR_DAYS', 'PREVIEW', 'INTRO', 'PROFILE', 'PROTECTORS', 'CONFRONT_HIT'];
const LONG = 70; // 吹き出しで3行を超えそうな長さ

// ゲームのファイルから台詞を全部取り出す：[話す人, 日本語, 英語にしたとき日本語が残るか]（lines_diff.js も使う）
async function collect(browser, file) {
  const all = fs.readFileSync(file, 'utf8');
  // PC 版の表で後から置き換える部分（web/tools/sync_godot.js --late の __gs(…)）は、前のファイルの同じ表の写し。
  // 両方を数えると同じ台詞が 2 倍になり「使い回し」が数百件に増える（2026-11-26 #166）。置き換えの部分は別に数え、前より多い分だけ足す
  const gs = all.indexOf('\nfunction __gs('); let src = all, late = '';
  if (gs >= 0) { let e = gs + 1; for (;;) { const n = all.indexOf('\n', e); if (n < 0) { e = all.length; break } const nx = all.slice(n + 1, n + 16); if (!/^(__gs\(|Object\.assign\()/.test(nx)) { e = n; break } e = n + 1 } late = all.slice(gs, e); src = all.slice(0, gs) + all.slice(e) }
  const { ctx, page } = await H.openGame(browser, file, { storage: H.UNLOCKED, lang: 'en' });
  let speakers, lines;
  try {
    speakers = await page.evaluate(() => [...new Set([...Object.keys(typeof INTRO !== 'undefined' ? INTRO : {}), 'ジン', '師匠', '店主', 'ディーラー', 'アオ', '老人'])]);
    const set = new Set(speakers);
    const re = /\[\s*(['"])([^'"\]\n]{1,8})\1\s*,\s*(['"])((?:(?!\3)[^\n]){2,400})\3\s*\]/g;
    const raw = []; let m;
    // 後ろの __gs(表, …) で丸ごと差し替えた表の、もう画面に出ない古い行は数えない（2027-01-02：訳せない 36 件のうち 21 件が、消えたはずの台詞だった）
    const live = await page.evaluate(names => { const r = {}; for (const n of names) try { r[n] = JSON.stringify((0, eval)(n)) } catch (e) {} return r }, [...new Set([...late.matchAll(/__gs\((\w+),/g)].map(x => x[1]))]);
    const heads = [...src.matchAll(/^(?:const|let|var) (\w+)\s*=/gm)]; let hi = -1;
    const dead = (at, t) => { while (hi + 1 < heads.length && heads[hi + 1].index < at) hi++; const j = hi >= 0 && live[heads[hi][1]]; return !!j && !j.includes(JSON.stringify(t).slice(1, -1)) };
    while ((m = re.exec(src))) if (set.has(m[2])) { const t = m[4].replace(/\\(['"])/g, '$1'); if (!dead(m.index, t)) raw.push([m[2], t]) }
    if (late) { const cnt = {}; raw.forEach(([w, t]) => cnt[w + '\u0000' + t] = (cnt[w + '\u0000' + t] || 0) + 1); re.lastIndex = 0; const lc = {};
      while ((m = re.exec(late))) if (set.has(m[2])) { const t = m[4].replace(/\\(['"])/g, '$1'), k = m[2] + '\u0000' + t; lc[k] = (lc[k] || 0) + 1; if (lc[k] > (cnt[k] || 0)) raw.push([m[2], t]) } }
    // 章の扉の添え文 {door:1,cap:'…'}（改善提案 第5回 §1。v83 で追加）
    const reCap = /\{\s*door\s*:\s*\d+\s*,\s*cap\s*:\s*(['"])((?:(?!\1)[^\n]){2,200})\1/g;
    while ((m = reCap.exec(src))) raw.push(['扉の添え文', m[2]]);
    // {"who": "ロク", "ja": "…"} の形（v63 の決着の一手・章の締めの差し替えなど）と、一騎打ちの相手役（boss）の flop/turn/river/lose（交代レビュー v63 で追加）
    const reWho = /\{\s*"who"\s*:\s*"([^"]{1,8})"\s*,\s*"ja"\s*:\s*"((?:[^"\\\n]|\\.){2,400})"/g;
    while ((m = reWho.exec(src))) if (set.has(m[1])) raw.push([m[1], m[2].replace(/\\(['"])/g, '$1')]);
    raw.push(...await page.evaluate(() => { const r = []; if (typeof FINAL_DUEL59 === 'undefined') return r;
      for (const d of Object.values(FINAL_DUEL59)) for (const k of ['flop', 'turn', 'river', 'lose']) if (d && d.boss && d[k] && d[k].ja) r.push([d.boss, d[k].ja]); return r }));
    // 行動のひとこと（LINES：降りる・上げる・勝ったときなど。交代レビュー v73 で追加。v72 までは読んでいなかった）
    raw.push(...await page.evaluate(() => { const r = []; if (typeof LINES === 'undefined') return r;
      for (const [who, o] of Object.entries(LINES)) for (const [k, v] of Object.entries(o || {})) if (Array.isArray(v)) v.forEach(t => { if (typeof t === 'string' && t.length > 1) r.push([who, t]) }); return r }));
    // テルを主軸に（js/39_tell_win.js）：見せ札の一言（話すのはその時の相手）と、ジンの三行の1行目（twLine。クセの言葉と 1回／複数回の形を全部作る）（改善提案 2026-10-14b §1）
    raw.push(...await page.evaluate(() => { const r = []; try {
      if (typeof TW_SHOW_LINES !== 'undefined') TW_SHOW_LINES.forEach(t => r.push(['相手（見せ札）', t]));
      // より面白く（js/41_more_fun.js）：ジンの一言・アオの心の声（v85 交代レビューで追加）
      if (typeof MF_LINES !== 'undefined') Object.values(MF_LINES).forEach(t => typeof t === 'string' && r.push(['ジン', t]));
      if (typeof MF_RECALL !== 'undefined') (function walk(o) { for (const v of Object.values(o || {})) typeof v === 'string' ? r.push(['アオ（心の声）', v]) : Array.isArray(v) ? v.forEach(t => typeof t === 'string' && r.push(['アオ（心の声）', t])) : typeof v === 'object' && walk(v) })(MF_RECALL);
      if (typeof MF_RECALL_DOUBT === 'string') r.push(['アオ（心の声）', MF_RECALL_DOUBT]);
      // 卓の因縁（js/43_grudge.js）と人だかりの声（js/43b_crowd.js）（v88 レビューで追加）
      if (typeof MF_GRUDGE !== 'undefined') for (const [who, o] of Object.entries(MF_GRUDGE)) for (const t of Object.values(o || {})) typeof t === 'string' && r.push([who === '_' ? '相手（因縁）' : who, t]);
      if (typeof CROWD !== 'undefined') (CROWD.lines || []).forEach(t => r.push(['人だかり', t]));
      if (typeof READ_SCOPE_LINE_JA !== 'undefined') r.push(['ジン', READ_SCOPE_LINE_JA]);   // クセの読める範囲の師匠のひとこと（v94 レビュー 6）
      if (typeof twLine === 'function' && typeof TW_CUE_WORD !== 'undefined') { const keep = S;
        try { for (const c of Object.keys(TW_CUE_WORD).concat(['?'])) for (const [w, v] of [[1, 1], [2, 1], [1, 2], [2, 2], [1, 0], [2, 0], [0, 1], [0, 2]]) { S = { tw: { won: w, saved: v, cue: { [c]: 1 } } }; const t = twLine(); if (t && !r.some(x => x[1] === t)) r.push(['ジン', t]) } } finally { S = keep } }
    } catch (e) {} return r }));
    // 物語の表の字を全部（同じ字がもうあれば足さない）。英語の抜けだけに使うので、話す人は「表 ○○」にする
    { const have = new Set(raw.map(x => x[1]));
      const more = await page.evaluate(names => { const r = [], miss = [], JP = /[぀-ヿ㐀-鿿]/;
        for (const n of names) { let v; try { v = (0, eval)(n) } catch (e) { miss.push(n); continue }
          (function w(o, d) { if (typeof o === 'string') { if (JP.test(o) && !o.startsWith('__fn__')) r.push(['表 ' + n, o]) } else if (o && typeof o === 'object' && d < 12) for (const k of Object.keys(o)) if (!/^_|^(note|noact)$/.test(k)) w(o[k], d + 1) })(v, 0) }
        return { r, miss } }, STORY_TABLES);
      if (more.miss.length) raw.push(['検査', `表が無い：${more.miss.join('、')}（STORY_TABLES を直す）`]);
      for (const x of more.r) if (!have.has(x[1])) { have.add(x[1]); raw.push(x) } }
    // 吹き出しは（しぐさ）を外して出す（sayText）。外した形も英語にできるか見る（2027-01-02：「（トントン）……いや、ベットだ」の訳はあるのに、外した「……いや、ベットだ」が「...いや, Bet だ」になった）。「表 …」は地の文が多いので、頭が（…）の行だけ
    { const have = new Set(raw.map(x => x[1]));
      const bare = await page.evaluate(ts => typeof sayText === 'function' ? ts.map(t => sayText(t)) : null, raw.map(x => x[1]));
      if (!bare) raw.push(['検査', '関数 sayText が無い（吹き出しの（しぐさ）の外し方が変わった。ここを直す）']);
      else bare.forEach((b, i) => { if (/^表 /.test(raw[i][0]) && !/^（/.test(raw[i][1])) return; if (b && !have.has(b)) { have.add(b); raw.push(['表 しぐさを外した形', b]) } }) }
    // 英語にしたとき、日本語が残る行
    lines = await page.evaluate(raw => raw.map(([who, t]) => { let en = ''; try { en = I18N.tr(t.split('〈主〉').join('Ao').split('〈呼〉').join('Ao')) } catch (e) { en = '' } return [who, t, /[぀-ヿ㐀-鿿]/.test(en)] }), raw);
  } finally { await ctx.close() }
  return lines;
}

async function run({ browser, file, baseline }) {
  const items = [], lines = await collect(browser, file);
  const strip = t => t.replace(/「[^」]*」/g, ''); // かぎかっこの中は、誰かの言葉の引用なので見ない
  const voice = [], never = [], long = [], enMiss = [];
  for (const [who, t, jp] of lines) {
    const own = FIRST[who];
    if (own) { const s = strip(t), other = FP.filter(w => w !== own && s.includes(w) && !(own === 'わたし' && w === 'わし') && !(own === 'あたし' && w === 'わし')); if (other.length) voice.push(`${who}「${t.slice(0, 40)}」（${other.join('・')}）`) }
    for (const [w, re, why] of NEVER) if (who === w && re.test(strip(t))) never.push(`${who}「${t.slice(0, 40)}」（${why}）`);
    if (t.length > LONG && !who.startsWith('表 ')) long.push(`${who}「${t.slice(0, 30)}…」${t.length}字`);
    if (jp) enMiss.push(`${who}「${t.slice(0, 40)}」`);
  }
  const cnt = {}; lines.forEach(([w, t]) => { const k = `${w}「${t.slice(0, 40)}」`; cnt[k] = (cnt[k] || 0) + 1 });
  const dupes = Object.keys(cnt).filter(k => cnt[k] >= 3).map(k => `${k}×${cnt[k]}`);

  const B = (baseline && baseline.script) || {};
  const row = (id, title, list, key, okText) => {
    const old = new Set(B[key] || []), fresh = list.filter(x => !old.has(x)), kept = list.filter(x => old.has(x));
    items.push({ id, title, status: fresh.length ? 'warn' : kept.length ? 'known' : 'ok',
      detail: fresh.length ? `新しく ${fresh.length}件: ` + fresh.slice(0, 5).join('、') : kept.length ? `前からある ${kept.length}件（交代レビューで中身を見る）: ` + kept.slice(0, 2).join('、') : okText, list });
  };
  row('script:first-person', '一人称が話し方の早見表どおり（ジン・ゲン・ロク・ハヤト「俺」、クロウ・セキ「私」、レイカ「わたし」、ソウ「僕」）', voice, 'voice', `${lines.length}行を確認、ずれ0`);
  row('script:never', '言ってはいけない言い方がない（ハヤトの「師匠」、クロウの崩れた言葉、ジンが名前を呼ぶ）', never, 'never', 'なし');
  row('script:dupes', '同じセリフを3回以上使い回していない', dupes, 'dupes', 'なし');
  row('script:long', `長すぎるセリフがない（${LONG}字まで）`, long, 'long', 'なし');
  row('script:en', 'セリフが全部英語に訳せる（訳したあとに日本語が残らない）', enMiss, 'enMiss', `${lines.length}行、全部訳せる`);
  items.push(...await require('./parts').run({ browser, file }));
  return { name: '台本', items, baselineOut: { script: { voice, never, dupes, long, enMiss } } };
}
module.exports = { run, collect, FIRST, FP, NEVER };
