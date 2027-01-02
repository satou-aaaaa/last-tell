'use strict';
// 開いている CI 失敗の Issue「CI失敗: <ワークフロー>（main）」のうち、main の最新の実行がもう ✅ のもの。
// Issue を立てる仕組みが 2 つあり（qa.yml の「main の QA が ❌」と、ci-failure-issue.yml の見回り）、qa.yml が ✅ で閉じるのは前の題だけ。
// 後の題は次の見回り（6 時間ごと）まで残り、直った後の別の PR が ❌ で止まった（2027-01-02 PR #190、Issue #189）。
//   runs: main の終わった実行（新しい順でなくてもよい）。返り値: 直っている Issue の番号
//   最新の実行が分からない・❌・題が違うものは直ったことにしない（今までどおり ❌）
function fixedIssues(issues, runs) {
  const out = [];
  for (const i of issues) {
    const m = /^CI失敗: (.+)（main）$/.exec(String(i.title)); if (!m) continue;
    const r = runs.filter(x => x.name === m[1] && x.head_branch === 'main' && /^(success|failure|timed_out|startup_failure)$/.test(x.conclusion))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
    if (r && r.conclusion === 'success') out.push(i.number);
  }
  return out;
}
module.exports = { fixedIssues };
