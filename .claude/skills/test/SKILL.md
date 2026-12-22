---
name: test
description: ユニットテストを実行する（vitest）
disable-model-invocation: true
argument-hint: [test-file-pattern]
---

ユニットテストを実行します。

## 手順

1. 引数が指定された場合、そのパターンに一致するテストのみ実行:
   ```bash
   pnpm test $ARGUMENTS
   ```

2. 引数なしの場合、全テストを実行:
   ```bash
   pnpm test
   ```

3. テストが失敗した場合:
   - エラーメッセージを分析
   - 関連するソースコードとテストコードを読み込み
   - 失敗原因を特定して修正案を提示
