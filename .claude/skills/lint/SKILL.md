---
name: lint
description: backend と client の lint を実行して問題を修正する
disable-model-invocation: true
---

backend と client の lint を実行します。

## 手順

1. backend の lint を実行:
   ```bash
   cd backend && pnpm lint
   ```

2. client の lint を実行:
   ```bash
   cd client && pnpm lint
   ```

3. エラーがあれば自動修正を試みる:
   ```bash
   cd backend && pnpm lint --fix
   cd client && pnpm lint --fix
   ```

4. 自動修正できないエラーがあれば、該当ファイルを読み込んで手動修正を提案。
