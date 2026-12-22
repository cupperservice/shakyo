# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# 言語
回答は全て日本語でする

---
## コード修正時のルール（必ず守る）

コードを修正したときは、次をすべて行う。

1. **テストを追加・修正する**
   - unit test: `src/__tests__/` に、変更した処理のテストを追加・修正する（Vitest）。
2. **テストを実行して、すべて通ることを確認する**
   - unit test: `pnpm test`
   - lint とビルド: `pnpm lint`、`pnpm build`
   - 失敗したら原因を直して、再実行する。実行できなかったテストがある場合は、その理由を報告する。
3. **仕様の変更をドキュメントに反映する**
   - 機能の変更は `docs/spec.md`（まだない。仕様を書き始めるときに作る）
   - 構成やコマンドの変更は、この CLAUDE.md と [README.md](README.md)

## Gitルール

- ブランチ名: `feature/<topic>`, `fix/<topic>`, `chore/<topic>`
- コミットメッセージ: `<type>: <概要>` 形式（例: `feat: ユーザー一覧APIを追加`）
- PR はレビュー承認後にマージする。main への直接 push 禁止
  - GitHub のリモートがまだない間は、ブランチで作業し、ユーザーの承認を得てからローカルで main にマージする
- シークレット・認証情報をコミットしない（`.env` は `.gitignore` に含める）

## コマンド

```bash
pnpm dev          # tsx watch で src/index.ts を起動（ホットリロード）
pnpm build        # tsc でコンパイル（出力: dist/。src/__tests__ は除く）
pnpm start        # node dist/index.js で起動
pnpm test         # vitest run（ユニットテスト）
pnpm test:watch   # vitest（ウォッチモード）
pnpm lint         # eslint src/
```

### スキル（`.claude/skills/`。ユーザーが打ったときだけ動く）
```
/test [パターン]  # ユニットテストを実行（パターンで絞り込み可）。失敗したら修正案を出す
/lint             # lint を実行し、エラーは --fix で自動修正を試す
/check            # lint・ビルド・テストをまとめて実行（マージ前のチェック）
```

---

## 構成

- Node.js 24 / TypeScript 6（ESM、`module: NodeNext`。相対 import には `.js` を付ける）
- パッケージ管理は pnpm
- TypeScript は 6 系にとどめる（typescript-eslint が TypeScript 7 に未対応のため）

```
src/
├── index.ts          # エントリポイント
├── greet.ts          # あいさつ文を返す（雛形のサンプル）
└── __tests__/        # Vitest ユニットテスト
    └── greet.test.ts
```
