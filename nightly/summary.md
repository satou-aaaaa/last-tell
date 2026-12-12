# 検査のまとめ v0.98.16

対象: index.html（APP_VERSION 0.98.16）、短い版、GitHub 6ca1c5c、2026-12-12 09:25 UTC

**✅ 合格**　✅ 10　❌ 0　⚠️ 3　🟡 修正待ち・前からある 0

## ⚠️ 気にかけること

- 通しで遊ぶ：第2章：10回打って勝てなかった（ボットの弱さ）。11回目（相手を減らして）勝った（5ハンド）。締めまで通った。進み 第1章 → 第2章まで
- 通しで遊ぶ：第5章：10回打って勝てなかった（ボットの弱さ）。11回目（相手を減らして）勝った（2ハンド）。締めまで通った。進み 第4章 → 第5章まで
- main の CI が ❌ のままかの確認：CI 失敗の Issue を読めなかった：Command failed: curl -sfS --max-time 20 -H Accept: application/vnd.github+json https://api.github.com/repos/satou-aaaaa/


全部の結果は report.md、基準を書き直すときは baseline_候補.json（qa/baseline.json に写す。本線だけ、satou さんの OK のあと）。
