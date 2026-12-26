# 検査のまとめ v0.98.17

対象: index.html（APP_VERSION 0.98.17）、短い版、GitHub 1d6d501、2026-12-26 21:35 UTC

**✅ 合格**　✅ 11　❌ 0　⚠️ 2　🟡 修正待ち・前からある 0

## ⚠️ 気にかけること

- 通しで遊ぶ：第7章：10回打って勝てなかった（ボットの弱さ）。11回目（相手を減らして）勝った（2ハンド）。締めまで通った。進み 第6章 → 第7章まで
- main の CI が ❌ のままかの確認：CI 失敗の Issue を読めなかった：Command failed: curl -sfS --max-time 20 -H Accept: application/vnd.github+json https://api.github.com/repos/satou-aaaaa/


全部の結果は report.md、基準を書き直すときは baseline_候補.json（qa/baseline.json に写す。本線だけ、satou さんの OK のあと）。
