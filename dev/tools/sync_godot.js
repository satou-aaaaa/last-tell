// PC 版（Godot）の game/data/*.json を「元」として、ブラウザ版の src/js の表（const/let/var の初めの値）を書き換える。
// 2026-11-26 satou「ブラウザ版も PC 版に合わせて更新」「共通化」：文・会話・名前・訳の表は Godot 側の 1 か所で直し、ここで Web に写す。
//   node sync_godot.js <godot の game/data> <src のフォルダ> <いまの Web から抜いた表（extract_data.js の出力）> [--check]
// やり方：表ごとに Godot の値と「いまの Web の値」を比べ、同じ所は元のソースの字をそのまま残し、違う所だけ JSON で書き換える。
//   Web にしかない関数（メソッド・アロー関数）は残す（Godot の JSON は関数を持てない）。
//   --check … 書き換えず、違う表の名前を出して違いがあれば 1 で終わる。
// 写さない表は SKIP（動いている間の状態・版・Godot だけの表）。
const fs = require('fs'), path = require('path');
const espree = require(path.join(__dirname, 'lint/node_modules/espree'));
const [GD, SRC, WEB] = process.argv.slice(2); const CHECK = process.argv.includes('--check');
const SKIP = new Set(['LT', 'c35PT', 'llSeatChkAt', 'APP_VERSION', '_has_functions', 'LT_PLATFORM']);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isFn = n => n && /Function|ArrowFunction/.test(n.type);
const keyOf = p => p.key.type === 'Identifier' ? p.key.name : String(p.key.value);
function emit(gv, wv, node, code) {
  const src = node ? code.slice(node.range[0], node.range[1]) : null;
  if (node && eq(gv, wv)) return src;               // 同じ → 元の字のまま
  if (node && isFn(node)) return src;               // 関数は Web のまま
  if (node && typeof gv === 'string' && gv.startsWith('__fn__:')) return src; // Godot の表で関数だった所（extract_data.js の印）
  if (gv && typeof gv === 'object' && !Array.isArray(gv) && node && node.type === 'ObjectExpression'
      && !node.properties.some(p => p.type !== 'Property' || p.computed)) {
    const props = new Map(node.properties.map(p => [keyOf(p), p])); const out = [];
    for (const k of Object.keys(gv)) {
      const p = props.get(k);
      if (p && (p.method || isFn(p.value))) { out.push(code.slice(p.range[0], p.range[1])); continue }
      out.push(JSON.stringify(k) + ':' + emit(gv[k], wv && typeof wv === 'object' ? wv[k] : undefined, p && p.value, code));
    }
    for (const [k, p] of props) if (!(k in gv) && (p.method || isFn(p.value))) out.push(code.slice(p.range[0], p.range[1]));
    return '{' + out.join(',') + '}';
  }
  if (Array.isArray(gv) && node && node.type === 'ArrayExpression' && !node.elements.some(e => !e || e.type === 'SpreadElement')) {
    return '[' + gv.map((x, i) => emit(x, Array.isArray(wv) ? wv[i] : undefined, node.elements[i], code)).join(',') + ']';
  }
  return JSON.stringify(gv);
}
const order = JSON.parse(fs.readFileSync(path.join(SRC, 'order.json'), 'utf8')).filter(f => f.endsWith('.js'));
const decl = {};   // 表の名前 → 最初に決めているファイル
const parsed = {};
for (const f of order) {
  if (!fs.existsSync(path.join(SRC, f))) continue;
  const code = fs.readFileSync(path.join(SRC, f), 'utf8');
  let ast; try { ast = espree.parse(code, { ecmaVersion: 'latest', range: true }) } catch (e) { continue }
  parsed[f] = { code, ast };
  for (const st of ast.body) if (st.type === 'VariableDeclaration') for (const d of st.declarations)
    if (d.id.type === 'Identifier' && d.init && !(d.id.name in decl)) decl[d.id.name] = { f, d };
}
// 抜き直した Web の値を Godot の形にそろえて比べる：.__godot（関数の代わりに入れた Godot の値）を戻し、
// 両方とも関数の所（"__fn__:…"）は同じと見る
function norm(w, g) {
  if (Array.isArray(w)) return w.map((x, i) => norm(x, Array.isArray(g) ? g[i] : undefined));
  if (w && typeof w === 'object') { const o = {}; const gg = w.__godot || {};
    for (const k of Object.keys(w)) if (k !== '__godot') o[k] = k in gg ? gg[k] : norm(w[k], g && typeof g === 'object' ? g[k] : undefined);
    return o }
  if (typeof w === 'string' && w.startsWith('__fn__:') && typeof g === 'string' && g.startsWith('__fn__:')) return g;
  return w;
}
// --base <dir>：Godot が表を取り出したときの Web の表（3 方向でまとめる）。Web がその後に直した所は Web を残す。
//   両方が同じ所を違う形に直していたら Godot を取り、「ぶつかり」に名前を出す（手で見る）
const BASE = (i => i > 0 ? process.argv[i + 1] : null)(process.argv.indexOf('--base'));
const MERGED = {}, CONFLICT = [];
// ぶつかりを手でまとめた答え（表.キー → 値）。dev/tools/sync_godot_resolve.json
const RESOLVE = (p => fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {})(path.join(__dirname, 'sync_godot_resolve.json'));
function merge3(b, w, g, at) {
  const J = JSON.stringify; if (J(w) === J(b)) return g; if (J(g) === J(b) || J(w) === J(g)) return w;
  const ob = x => x && typeof x === 'object' && !Array.isArray(x);
  if (ob(b) && ob(w) && ob(g)) { const o = {}; for (const k of new Set([...Object.keys(g), ...Object.keys(w)])) {
      if (!(k in g)) { if (k in b && J(b[k]) === J(w[k])) continue; if (!(k in b)) { o[k] = w[k]; continue } }
      if (!(k in w)) { if (k in b && J(b[k]) === J(g[k])) continue; if (!(k in b)) { o[k] = g[k]; continue } }
      o[k] = merge3(b[k], w[k], g[k], at + '.' + k) } return o }
  if (Array.isArray(b) && Array.isArray(w) && Array.isArray(g) && b.length === w.length && w.length === g.length) return g.map((x, i) => merge3(b[i], w[i], x, at + '[' + i + ']'));
  if (at in RESOLVE) return RESOLVE[at];
  CONFLICT.push(at); return g;
}
const changed = [], missing = [];
const edits = {};
for (const fn of fs.readdirSync(GD).filter(x => x.endsWith('.json'))) {
  const name = fn.slice(0, -5); if (SKIP.has(name)) continue;
  const wp = path.join(WEB, fn); if (!fs.existsSync(wp)) { missing.push(name); continue }
  let g = JSON.parse(fs.readFileSync(path.join(GD, fn), 'utf8'));
  if (BASE && fs.existsSync(path.join(BASE, fn))) g = merge3(JSON.parse(fs.readFileSync(path.join(BASE, fn), 'utf8')), JSON.parse(fs.readFileSync(wp, 'utf8')), g, name);
  MERGED[name] = g;
  const w = norm(JSON.parse(fs.readFileSync(wp, 'utf8')), g);
  if (eq(g, w)) continue;
  const hit = decl[name]; if (!hit) { missing.push(name + '(宣言なし)'); continue }
  changed.push(name);
  const { code } = parsed[hit.f];
  (edits[hit.f] = edits[hit.f] || []).push([hit.d.init.range[0], hit.d.init.range[1], emit(g, w, hit.d.init, code)]);
}
// --save-merged <dir>：3 方向でまとめた表を書き出す（2 回目の --late はこれを <game/data> の代わりに渡す）
{const i = process.argv.indexOf('--save-merged'); if (i > 0) { const d = process.argv[i + 1]; fs.mkdirSync(d, { recursive: true });
  for (const f of fs.readdirSync(GD).filter(x => x.endsWith('.json'))) { const n = f.slice(0, -5);
    fs.writeFileSync(path.join(d, f), n in MERGED ? JSON.stringify(MERGED[n]) : fs.readFileSync(path.join(GD, f))) } } }
if (CONFLICT.length) console.log('⚠ ぶつかり（Godot を取った）:', CONFLICT.slice(0, 30).join(' '));
console.log('違う表', changed.length + ':', changed.join(' '));
console.log('Web に無い表（Godot だけ。手で移す）', missing.join(' '));
// 余分があってもよい表（訳の辞書：Godot で消えた文の訳が残っても害がない）、Web の関数が Godot に無い表
// DIVERSE_REAL は REAL に混ぜて使う（同じ物）。Godot は REAL だけ直すので、こちらは見ない
const SUPERSET_OK = new Set(['EN_DICT', 'EN_TPL', 'Rules', 'DIVERSE_REAL']);
// Web の関数が残って Godot の値が入らない所は t.__godot[キー] に置く（js/98b_godot_glue.js で手で使う）
if (process.argv.includes('--late')) {
  const LATE = path.join(SRC, 'js/98_godot_sync.js');
  const prev = fs.existsSync(LATE) ? [...fs.readFileSync(LATE, 'utf8').matchAll(/^__gs\((\w+),/mg)].map(m => m[1]) : [];
  const names = [...new Set([...prev, ...changed])].filter(n => !SUPERSET_OK.has(n)).sort();
  let out = '// 自動で作るファイル（dev/tools/sync_godot.js --late）。手で直さない。\n// PC 版（Godot）の game/data を元に、後のファイルが足す表をその場で置き換える（Web だけの関数は残す）。\n'
    + 'function __gs(t,v){const o=x=>x&&typeof x==="object";if(Array.isArray(t)&&Array.isArray(v)){const r=v.map((x,i)=>typeof t[i]==="function"?t[i]:(o(t[i])&&o(x)&&Array.isArray(t[i])===Array.isArray(x)?__gs(t[i],x):x));t.length=0;t.push(...r);return t}'
    + 'if(o(t)&&o(v)){for(const k of Object.keys(t))if(!(k in v)&&typeof t[k]!=="function")delete t[k];for(const k of Object.keys(v))t[k]=typeof t[k]==="function"||String(v[k]).startsWith("__fn__:")&&k in t?(typeof v[k]!=="function"&&v[k]!=null&&!String(v[k]).startsWith("__fn__:")&&((t.__godot=t.__godot||{})[k]=v[k]),t[k]):(o(t[k])&&o(v[k])&&Array.isArray(t[k])===Array.isArray(v[k])?__gs(t[k],v[k]):v[k]);return t}return v}\n';
  for (const n of names) out += '__gs(' + n + ',' + JSON.stringify(n in MERGED ? MERGED[n] : JSON.parse(fs.readFileSync(path.join(GD, n + '.json'), 'utf8'))) + ');\n';
  fs.writeFileSync(LATE, out);
  const op = path.join(SRC, 'order.json'), ord = JSON.parse(fs.readFileSync(op, 'utf8'));
  if (!ord.includes('js/98_godot_sync.js')) { ord.splice(ord.indexOf('99_tail.html'), 0, 'js/98_godot_sync.js'); fs.writeFileSync(op, JSON.stringify(ord, null, 1) + '\n') }
  console.log('後から置き換える表:', names.join(' ')); process.exit(0);
}
if (CHECK) { const bad = changed.filter(n => !SUPERSET_OK.has(n)); console.log(bad.length ? '❌ 合わない表: ' + bad.join(' ') : '✅ 表は Godot と同じ'); process.exit(bad.length ? 1 : 0) }
for (const [f, es] of Object.entries(edits)) {
  let code = parsed[f].code; es.sort((a, b) => b[0] - a[0]);
  for (const [s, e, t] of es) code = code.slice(0, s) + t + code.slice(e);
  fs.writeFileSync(path.join(SRC, f), code);
}
// ---- 後から書き足す表（--late）----
// 表の初めの値を書き換えても、後のファイルが push や代入で足す表は合わない。そういう表は
// 最後のファイル js/98_godot_sync.js で、その場で Godot の値に置き換える（関数は残す）。
// node sync_godot.js <game/data> <src> <書き換えたあと抜き直した表> --late
