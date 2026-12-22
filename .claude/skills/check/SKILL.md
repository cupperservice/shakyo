---
name: check
description: lint・ビルド・テストをまとめて実行する（マージ前のチェック）
disable-model-invocation: true
---

マージ前の品質チェックを一括実行します。

## 手順

1. lint:
   ```bash
   pnpm lint
   ```

2. ビルド:
   ```bash
   pnpm build
   ```

3. ユニットテスト:
   ```bash
   pnpm test
   ```

4. 全て成功したら「チェック完了」と報告。失敗があれば原因を分析して修正案を提示。
