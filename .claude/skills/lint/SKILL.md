---
name: lint
description: lint を実行して問題を修正する
disable-model-invocation: true
---

lint を実行します。

## 手順

1. lint を実行:
   ```bash
   pnpm lint
   ```

2. エラーがあれば自動修正を試みる:
   ```bash
   pnpm lint --fix
   ```

3. 自動修正できないエラーがあれば、該当ファイルを読み込んで手動修正を提案。
