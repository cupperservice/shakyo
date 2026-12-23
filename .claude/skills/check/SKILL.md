---
name: check
description: lint・ビルド・テストをまとめて実行する（マージ前のチェック）
disable-model-invocation: true
---

マージ前の品質チェックを一括実行します。

## 手順

1. クライアントの lint:
   ```bash
   cd client && pnpm lint
   ```

2. クライアントのビルド:
   ```bash
   cd client && pnpm build
   ```

3. バックエンドの lint:
   ```bash
   cd backend && pnpm lint
   ```

4. バックエンドのビルド:
   ```bash
   cd backend && pnpm build
   ```

5. バックエンドのユニットテスト:
   ```bash
   cd backend && pnpm test
   ```

6. E2E テスト（ローカル環境が動いているときだけ。動いていなければ、実行しなかったことを報告する）:
   ```bash
   cd e2e && pnpm test
   ```

7. 全て成功したら「チェック完了」と報告。失敗があれば原因を分析して修正案を提示。
