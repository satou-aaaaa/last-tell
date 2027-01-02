'use strict';
// main がもう ✅ なのに、閉じ残った CI 失敗の Issue で PR を止めないか（qa/lib/main_red.js。2027-01-02 PR #190）
const { fixedIssues } = require('../../lib/main_red');
module.exports = () => {
  const iss = [{ number: 1, title: 'CI失敗: QA（main）' }], run = (conclusion, h, name = 'QA', head_branch = 'main') => ({ name, conclusion, head_branch, created_at: `2027-01-02T${h}:00:00Z` });
  const cases = [
    ['❌ の後に ✅', iss, [run('failure', '09'), run('success', '10')], '1'],
    ['✅ の後に ❌', iss, [run('success', '09'), run('failure', '10')], ''],
    ['❌ の後に取り消し', iss, [run('failure', '09'), run('cancelled', '10')], ''],
    ['別のワークフローだけ ✅', iss, [run('failure', '09'), run('success', '10', 'Pages')], ''],
    ['PR の枝だけ ✅', iss, [run('failure', '09'), run('success', '10', 'QA', 'x')], ''],
    ['実行が見つからない', iss, [], ''],
    ['題が違う Issue', [{ number: 2, title: 'main の QA が ❌' }], [run('success', '10')], ''],
  ];
  const bad = cases.filter(c => fixedIssues(c[1], c[2]).join() !== c[3]).map(c => c[0]);
  return [{ id: 'unit:main-red', title: '直った main の Issue で PR を止めない', ok: !bad.length, detail: bad.length ? '違う：' + bad.join('、') : `${cases.length} 通り` }];
};
