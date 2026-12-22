# shakyo

Node.js / TypeScript のプロジェクト。

## コマンド

| コマンド | 内容 |
| --- | --- |
| `pnpm install` | 依存パッケージを入れる |
| `pnpm dev` | `src/index.ts` を tsx で動かす（変更を見て再起動） |
| `pnpm build` | `dist/` にビルドする |
| `pnpm start` | ビルドした `dist/index.js` を動かす |
| `pnpm test` | vitest でテストを流す |
| `pnpm lint` | eslint で `src/` を調べる |

## Claude Code のスキル

`.claude/skills/` に、Claude Code で使うスキルを置いている。

| スキル | 内容 |
| --- | --- |
| `/test [パターン]` | ユニットテストを実行する |
| `/lint` | lint を実行し、エラーは自動修正を試す |
| `/check` | lint・ビルド・テストをまとめて実行する |
