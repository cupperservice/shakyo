# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# 言語
回答は全て日本語でする

---
## コード修正時のルール（必ず守る）

コードを修正したときは、次をすべて行う。

1. **テストを追加・修正する**
   - unit test: `backend/src/__tests__/` に、変更した処理のテストを追加・修正する（Vitest）。
   - e2e test: `e2e/tests/` に、画面や API の動きが変わる部分のテストを追加・修正する（Playwright）。e2e test を変えたときは [docs/e2e-tests.md](docs/e2e-tests.md) の確認内容も更新する。
2. **テストを実行して、すべて通ることを確認する**
   - unit test: `cd backend && pnpm test`
   - e2e test: ローカル環境（`services/` の docker-compose）を起動してから `cd e2e && pnpm test`
   - lint とビルド: `backend/` と `client/` でそれぞれ `pnpm lint`、`pnpm build`
   - 失敗したら原因を直して、再実行する。実行できなかったテストがある場合は、その理由を報告する。
3. **仕様の変更をドキュメントに反映する**
   - 機能の変更は [docs/spec.md](docs/spec.md)
   - API の変更は [backend/openapi.yaml](backend/openapi.yaml)
   - DynamoDB のアイテム・kappaas-blob のキーの変更は [docs/dynamodb.md](docs/dynamodb.md)
   - 構成やコマンドの変更は、この CLAUDE.md と [README.md](README.md)

## Gitルール

- ブランチ名: `feature/<topic>`, `fix/<topic>`, `chore/<topic>`
- コミットメッセージ: `<type>: <概要>` 形式（例: `feat: ユーザー一覧APIを追加`）
- PR はレビュー承認後にマージする。main への直接 push 禁止
  - リモートは https://github.com/cupperservice/shakyo 。ブランチを push して main 向けの PR を作り、ユーザーが GitHub でマージする（ローカルで main にマージしない）
  - マージされたら、作業ブランチにいるまま `git fetch origin main:main` で main を進めてから `git switch main` する（docker の bind mount が消えないよう、古い main には切り替えない）
- シークレット・認証情報をコミットしない（`.env` は `.gitignore` に含める。`services/.env.auth` も）
- 依存の更新は Dependabot（`.github/dependabot.yml`）。週1回、backend・client・e2e の npm（minor・patch はまとめて1つの PR）、Dockerfile と Dockerfile.dev のベースイメージ（Node のメジャー更新は除く）、`services/docker-compose.yml` のイメージ（LocalStack・cognito-local）、GitHub Actions の PR が来る
  - GitHub Actions はコミットの SHA、ベースイメージ・LocalStack・cognito-local はダイジェストで固定している（タグを付け替えられても中身が変わらないように）。Dependabot は SHA・ダイジェストごと上げる
  - CI の E2E が使う LocalStack・cognito-local は `docker-compose.yml` と同じものにする。Dependabot は workflow の `docker run` を上げないので、`docker-compose.yml` が上がったら手で合わせる
  - client の依存が変わる PR を取り込んだら、client のイメージを作り直す（node_modules はイメージの中にある）

## 仕様

- 機能仕様: [docs/spec.md](docs/spec.md)
- E2E テストの確認内容: [docs/e2e-tests.md](docs/e2e-tests.md)
- API 仕様: [backend/openapi.yaml](backend/openapi.yaml)
- DynamoDB・kappaas-blob のデータ構造: [docs/dynamodb.md](docs/dynamodb.md)

## コマンド

### バックエンド (`backend/`)
```bash
pnpm dev          # tsx watch で開発サーバー起動（ホットリロード）
pnpm build        # tsc でコンパイル（出力: dist/。src/__tests__ は除く）
pnpm start        # node dist/index.js で起動
pnpm test         # vitest run（ユニットテスト）
pnpm test:watch   # vitest（ウォッチモード）
pnpm lint         # eslint src/
```

### クライアント (`client/`)
```bash
pnpm dev        # Next.js 開発サーバー起動（port 3000）
pnpm build      # next build（standalone 出力）
pnpm lint       # eslint src/
```

### CI（`.github/workflows/build.yaml`。kakeibon と同じ形）
- main 向けの PR と main への push で動く。`backend/`・`client/` のツリーハッシュをイメージのタグにし、GHCR にそのタグのイメージがもうあれば何もしない
- backend に変更があれば lint とユニットテスト、client に変更があれば lint
- 本番用の Dockerfile（`backend/Dockerfile`・`client/Dockerfile`）でイメージを作り、LocalStack・cognito-local（版とダイジェストで固定）・kappaas-auth（`ghcr.io/cupperservice/kappaas-auth:latest`）・kappaas-blob（`ghcr.io/cupperservice/kappaas-blob:latest`）と並べて E2E テストを流す。cognito-local の準備は `services/init-cognito.sh`、kappaas-blob の鍵とトークンは `services/init-blob.sh`（どちらもローカルと同じもの）
- main への push で E2E が通ったら、`ghcr.io/cupperservice/shakyo-backend:<ツリーハッシュ>`・`shakyo-client:<ツリーハッシュ>` を push する
- 要る設定: Secret `LOCALSTACK_AUTH_TOKEN`。kappaas-auth と kappaas-blob のパッケージの「Manage Actions access」で shakyo に Read
- `e2e/` だけを変えたときは、イメージが変わらないので E2E は動かない（手元で流す）

### デプロイ（`docs/deploy.md`）
- kappaas-apps の `services/shakyo/` を Argo CD が同期する。イメージのタグを上げるのは kappaas-apps への PR
- AWS のテーブルは `cloudformation/`（`shakyo-<env>`）。筆跡と画像は kappaas-blob に置くので、shakyo のバケットはない

### E2E テスト（`e2e/`）
```bash
pnpm install && pnpm exec playwright install chromium   # 初回だけ
pnpm test         # playwright test（ローカル環境を起動しておく）
pnpm test:ui      # playwright test --ui（UIモード）
pnpm test:report  # playwright show-report
```
- テスト用の利用者 `e2e@example.com`（shakyo:user あり）を global-setup が cognito-local に作り、テストはこの利用者だけで行う（開発で使う `user@example.com` の手書きには触れない）。各テストの前に、この利用者の手書きとグループをすべて消す

### ローカル開発環境（`services/`）
```bash
# 初回だけ: cognito-local に User Pool と利用者を作り、kappaas-auth の設定を .env.auth に、kappaas-blob の鍵とトークンを .env.blob・kappaas-blob-token に書く
./services/setup-local-auth.sh

# 全サービス起動（LocalStack + cognito-local + kappaas-auth + kappaas-blob + backend + client）
# 環境変数 LOCALSTACK_AUTH_TOKEN が必要
cd services && docker-compose up
```
- kappaas-auth は `../kappaas-auth`、kappaas-blob は `../kappaas-blob`（shakyo と同じフォルダ）からビルドする。kappaas-blob は LocalStack の S3（バケット `kappaas-blob-local`）を使う
- ローカルの利用者: `user@example.com`（shakyo:user あり）、`norole@example.com`（なし）。パスワードは `shakyo-local-password`
- ポート: client 3000、backend 8080、kappaas-auth 8081、kappaas-blob 8082、LocalStack 4566、cognito-local 9229
- iPad から開くときは、`services/.env` に `ALLOWED_DEV_ORIGINS=<Mac の IP>`（Next.js の開発サーバーが別の端末に開発用のファイルを配るため。`client/next.config.ts` の allowedDevOrigins）と `S3_PUBLIC_ENDPOINT=http://<Mac の IP>:4566`（kappaas-blob が発行する画像のプリサインド URL のホスト。既定は localhost）を書く。client の CSP は画像の取得元に `S3_PUBLIC_ENDPOINT` を使う（`IMAGE_ORIGINS`）ので、変えたら client も作り直す（`docker-compose up -d client`）

### スキル（`.claude/skills/`。ユーザーが打ったときだけ動く）
```
/dev              # ローカル開発環境を起動する
/test [パターン]  # backend のユニットテストを実行（パターンで絞り込み可）。失敗したら修正案を出す
/lint             # backend と client の lint を実行し、エラーは --fix で自動修正を試す
/check            # lint・ビルド・テストをまとめて実行（マージ前のチェック）
```

---

## アーキテクチャ

### 全体構成
- **backend**: Hono（Node.js 24）、port 8080
- **client**: Next.js 16 App Router + React 19 + MUI v7、port 3000
- **データストア**: DynamoDB（手書きの一覧の情報）+ kappaas-blob（筆跡の JSON と PNG 画像。S3 の保管サービス）
- **ログイン**: kappaas-auth（Cognito を包んだ認証サービス）
- **ローカル環境**: LocalStack（DynamoDB と、kappaas-blob が使う S3）と cognito-local（`services/docker-compose.yml`）
- TypeScript は 6 系にとどめる（typescript-eslint が TypeScript 7 に未対応のため）
- backend は ESM（`module: NodeNext`）。相対 import には `.js` を付ける

### クライアント → バックエンド プロキシ
`client/src/lib/api.ts` のベース URL は `/api`。
`client/src/app/api/[...path]/route.ts` が `/api/*` へのリクエストを
環境変数 `BACKEND_BASE_URL`（デフォルト: `http://localhost:8080`）にプロキシする（kakeibon と同じ）。

### セキュリティのヘッダー（client）
- `client/src/proxy.ts` が画面（HTML）に Content-Security-Policy を付ける。スクリプトは要求ごとの nonce（`'strict-dynamic'`）を持つものだけを動かす。トークンはブラウザに置いていない（HttpOnly の Cookie にセッション ID だけ）が、XSS の穴があれば利用者になりすまして API を呼べてしまうため
  - Next.js は要求の CSP から nonce を読んで自分のスクリプトに付けるので、画面は要求ごとに描く（`app/layout.tsx` の `connection()`）。ビルドのときに作った画面には nonce を付けられない
  - スタイルはインラインを許す（MUI が style 属性と、動きながら足す `<style>` を使うため）
  - 画像は kappaas-blob の署名付き URL（S3）から読むので、取得元を環境変数 `IMAGE_ORIGINS` で渡す（起動した環境の値を読む。ないと画像が止まる）
  - 開発サーバー（`NODE_ENV=development`）だけ `'unsafe-eval'` を足す（React がエラーの表示に使う）
  - 外部のスクリプト・フォント・接続先を足すときは、CSP も直す
- `client/next.config.ts` の `headers()` が、API の中継を含むすべての応答に `X-Content-Type-Options: nosniff`・`X-Frame-Options: DENY`・`Referrer-Policy: same-origin`・`Permissions-Policy` を付ける。`X-Powered-By` は出さない

### 認証（kappaas-auth）
- kappaas-auth はインターネットに出ていないため、ブラウザからは呼ばず、backend の `/auth/*` が代わりに呼ぶ（`services/kappaas-auth.ts`）
  - ログインには `service: "shakyo"` を付ける。トークンの `aud` が `shakyo` になる
  - 利用者の IP を `X-Forwarded-For` に入れて送る（kappaas-auth のレート制限に使う）。IP は `lib/client-ip.ts` で決める（`TRUSTED_PROXY_COUNT`）
- ブラウザにはトークンを渡さない（BFF）。ログインで kappaas-auth の `/v1/sessions` にセッションを作らせ、セッション ID だけを HttpOnly の Cookie に置く（`lib/session-cookie.ts`）
  - Cookie は `__Host-shakyo-session`（HttpOnly・Secure・SameSite=Strict・Path=/・30日）。ローカル・CI は http なので、`SESSION_COOKIE_SECURE=false` で `shakyo-session`・Secure なしにする
  - backend の `middleware/auth.ts` が Cookie を読み、`services/session.ts` がセッション ID から利用者を決める。アクセストークンはメモリに覚え（`lib/token-cache.ts`。期限の1分前まで、1,000件まで）、なければ kappaas-auth の `/v1/sessions/token` で取り直す。同じセッションの取り直しは1回にまとめる
  - kappaas-auth が 401 ならセッションが切れたので、401 を返して Cookie を消す。kappaas-auth に届かなければ 503（Cookie は消さない）
  - `Authorization: Bearer` は受け付けない
  - `/auth/login`（204 と Set-Cookie）・`/auth/logout`（セッションを消して Cookie を消す。切れていても 204）・`/auth/session`（ログインしていれば 204）。`/auth/refresh` はない
  - CSRF には、SameSite=Strict と、client の中継（`app/api/[...path]/route.ts`）が書き込みの要求（POST・PUT・PATCH・DELETE）の `Origin` のホストを `Host` と比べることで備える。違えば 403
- backend の `lib/access-token.ts` が、kappaas-auth から受け取ったアクセストークンを検証する
  - 公開鍵は kappaas-auth の `/.well-known/jwks.json` から取る（jose の `createRemoteJWKSet`）
  - `iss`（`KAPPAAS_ISSUER`）・`aud=shakyo`・`typ=at+jwt`・ES256 を確かめる。kappaas-auth が出したばかりのトークンを検証できないのは設定の誤りなので 503
  - `roles` に `user`（Cognito のグループ `shakyo:user`）がなければ 403。ログインのときにも確かめる
  - `sub` を利用者 ID にする
- client はトークンを扱わない。401 が返ればログイン画面へ移す。ログインしているかは `/api/auth/session` で確かめる（Cookie は JavaScript から読めない）。前の版が sessionStorage に置いたトークンは、開いたときに消す
- 環境変数: `KAPPAAS_AUTH_URL`（例: `http://kappaas-auth:8080`。`/v1` は付けない）、`KAPPAAS_ISSUER`、`SESSION_COOKIE_SECURE`（http のローカル・CI だけ `false`）

### 筆跡と画像の保管（kappaas-blob）
- backend の `services/blob.ts` が kappaas-blob の `/v1/objects`・`/v1/download-urls` を呼ぶ（時間切れ 10 秒）。S3 を直接は使わない
- 認証は shakyo-backend の ServiceAccount token（audience `kappaas-blob`）。クラスタでは projected token を、ローカル・CI では `services/init-blob.sh` が作るトークンを `KAPPAAS_BLOB_TOKEN_PATH` に置く。kubelet が入れ替えるので、リクエストのたびにファイルから読み直す
- 画像はブラウザに kappaas-blob が発行するプリサインド URL（15分）で見せる
- 保存・編集の本文は、client が gzip で縮めて送る（`Content-Encoding: gzip`。`CompressionStream` がなければ縮めない）。backend は gzip と縮めないものの両方を受け取り、ほどいた大きさにも 20 MB の上限を掛ける（`lib/gzip.ts`）
- 筆跡は gzip で縮めて置く（`application/gzip`、キーは `strokes.json` のまま）。縮めていない前のものも読めるよう、先頭の2バイトで見分ける。筆跡と画像は同時に置く
- 画像は一覧のサムネイルにしか使わないので、紙の半分（600×840）で作る（`client/src/lib/handwriting.ts` の `THUMBNAIL_SCALE`）

### 処理ごとの時間のログ（調べもの用）
- 環境変数 `TIMING_LOG=true` のとき、`/writings` の要求ごとに処理ごとの時間を1行のログに出す（`lib/timing.ts`。AsyncLocalStorage で要求ごとに集める）。クラスタでは開発だけで有効にする
- 測りたい処理は `timed("名前", () => …)`（同期なら `timedSync`）で囲む。測っていない要求ではそのまま呼ぶだけ
- 名前の一覧は [docs/deploy.md](docs/deploy.md)
- 環境変数: `KAPPAAS_BLOB_URL`（例: `http://kappaas-blob:8080`。`/v1` は付けない）、`KAPPAAS_BLOB_TOKEN_PATH`

### DynamoDB・kappaas-blob のデータ構造
[docs/dynamodb.md](docs/dynamodb.md) を参照。
- DynamoDB テーブル `shakyo`: `USER#{userId}` / `WRITING#{id}`（id は ULID）
- kappaas-blob のキー: `writings/{userId}/{id}/strokes.json` と `image.png`（S3 では kappaas-blob が先頭に `shakyo/` を付ける）

### バックエンド構成
```
backend/src/
├── index.ts              # 起動（必須の環境変数を確かめてから待ち受ける）
├── app.ts                # Hono アプリ、ルート登録、ヘルスチェック、エラー処理
├── metrics.ts            # Prometheus のカウンターと /metrics（外から見えないよう、別のポート 9464 で待ち受ける）
├── middleware/
│   ├── auth.ts           # セッションの Cookie から利用者を決める（authMiddleware）
│   └── logger.ts         # 構造化JSONロギング（kakeibon と同じ）
├── routes/
│   ├── auth.ts           # /auth/*（login, logout, session。kappaas-auth のセッションを使う）
│   ├── writings.ts       # /writings/*（一覧・保存・1件・編集・グループへの移動・削除）
│   ├── events.ts         # /events（お試しの計測。ログインなしで受け取り、Prometheus の数を増やす）
│   └── groups.ts         # /groups/*（グループの一覧・作成・名前の変更・削除）
├── services/
│   ├── kappaas-auth.ts   # kappaas-auth の /v1 を呼ぶ（時間切れ 10 秒）
│   ├── session.ts        # セッションを作る・利用者を決める（アクセストークンを取り直す）・消す
│   ├── writing.ts        # 手書きの保存・一覧・取得・編集・グループへの移動・削除（DynamoDB と kappaas-blob）
│   ├── group.ts          # グループ（1段だけ）。消すときは中の手書きを未分類に戻す
│   ├── dynamo.ts         # DynamoDB クライアント（kakeibon から必要な関数だけ）
│   └── blob.ts           # kappaas-blob の /v1 を呼ぶ（筆跡と画像の保存・取得・削除、画像の URL）
├── config/
│   ├── writing-validation.ts # 手書きの入力検証（上限、PNG の確認、ID の形）
│   ├── event-validation.ts   # 計測で受け取る出来事・お手本の slug（client の lib/texts.ts と同じにする）
│   └── group-validation.ts   # グループの名前・移動先の検証、グループの数の上限
├── lib/
│   ├── env.ts            # 環境変数、サービス名 shakyo、必要なロール user
│   ├── access-token.ts   # kappaas-auth のアクセストークンの検証（verifyAccessToken）
│   ├── session-cookie.ts # セッションの Cookie を読む・置く・消す
│   ├── token-cache.ts    # セッションごとのアクセストークン（の利用者）をメモリに覚える
│   ├── rate-limit.ts     # 鍵（IP）ごとの回数の制限（メモリの中だけ）
│   └── client-ip.ts      # 利用者の IP（kappaas-auth と同じ考え方）
├── __tests__/            # Vitest ユニットテスト（DynamoDB・kappaas-blob・kappaas-auth はモック。blob.test.ts は偽の kappaas-blob を立てる）
│   ├── helpers/tokens.ts # テスト用の鍵とアクセストークン、ログイン済みの Cookie（sessionCookie）
│   ├── helpers/fixtures.ts
│   ├── auth-middleware.test.ts
│   ├── auth-routes.test.ts
│   ├── writing-validation.test.ts
│   ├── writings.test.ts
│   ├── events.test.ts
│   └── groups.test.ts
└── types/index.ts        # 共通型定義（Point, Stroke, WritingItem など）
```

### クライアント構成
```
client/src/
├── app/
│   ├── api/[...path]/route.ts  # バックエンドへのプロキシ
│   ├── login/                  # ログイン
│   ├── page.tsx                # トップ（写経をイメージした画面。ログインしていれば /writings へ）
│   ├── texts/page.tsx          # お手本の一覧（ログインは要らない）
│   ├── texts/[slug]/           # お手本を見ながら1枚書く（ログインは要らない。書いたものは端末の中だけに残す）
│   ├── write/                  # 手書き
│   ├── writings/page.tsx       # 一覧（左にグループのツリー、カード表示・リスト表示の切り替え、長押し・右クリックのメニューで編集・削除、引きずってグループへ移す）
│   ├── writings/[id]/          # 詳細（開いたらそのまま編集できる）
│   ├── health/                 # ヘルスチェック
│   └── readyz/                 # レディネスチェック（backend の /health を見る）
├── components/
│   ├── HandwritingCanvas.tsx   # 手書きの紙（ページを縦に並べ、書くと自動で増やす。ペン・マウスで書き・消し、指はスクロールか、「指で書く」を入れていれば書く）
│   ├── PenToolbar.tsx          # ペンと消しゴム・「指で書く」の切り替え、色（6色とカラーピッカー）、太さ（細・中・太）
│   ├── RulingIcon.tsx          # 罫線の模様を紙の形で描いたアイコン
│   ├── RulingPicker.tsx        # 罫線のアイコンを押すと模様の一覧を出して選ぶ
│   ├── WritingEditor.tsx       # タイトルと手書きを入れる画面の本体（新規作成と詳細で使う）
│   ├── TextWriter.tsx          # お手本を書く画面の本体（なぞる・書き終えた・もう一度書く）
│   ├── EraserIcon.tsx          # 消しゴムのアイコン（MUI にないため）
│   ├── PageCanvas.tsx          # 1ページの canvas（画面の近くにあるときだけ作る。iPad の canvas メモリの上限のため）
│   ├── GroupTree.tsx           # 一覧の左のツリー（すべて・未分類・グループ。開くと中の文章、引きずった文章の置き場所）
│   ├── WritingCalendar.tsx     # 一覧のカレンダー（作った日に朱印と件数。日にカーソルを当てるか押すと文章の一覧）
│   ├── Header.tsx              # ナビゲーション、ダークモード切替、ログアウト
│   ├── PageLayout.tsx          # ログインが要る画面の枠（ログインしていなければ /login へ）
│   ├── Seal.tsx                # ロゴの朱印「写」
│   └── ShakyoBrush.tsx         # トップの行書の「写経」（衡山毛筆フォント行書の輪郭を SVG で持つ）
├── context/ColorModeContext.tsx # テーマ（ライトは和紙と墨、ダークは墨の地に生成りの文字）
└── lib/
    ├── api.ts                  # API クライアント（tokenManager, authApi, writingsApi, groupsApi）
    ├── handwriting.ts          # 筆跡の型（画ごとの色・太さ）、ペンの色と太さ、筆圧で太さが変わる線の描画（均した筆圧・曲線で補う）、ページの描画、消しゴムの当たり判定、1ページ目の PNG の作成
    ├── format.ts               # 日時の表示
    ├── finger-setting.ts       # 「指で書く」の切り替えを localStorage に残す（ペンで書いたら自動で切る）
    ├── pen-settings.ts         # 選んだペンの色と太さを localStorage に残す
    ├── item-menu.ts            # 一覧の1件に、長押し（iPad）・右クリックでメニューを開く操作と、引きずって移す操作を付ける
    ├── list-view.ts            # 一覧の分け方（グループ・カレンダー）、表示の形（カード・リスト）、ツリーで選んだものを localStorage に残す
    ├── calendar.ts             # カレンダーの日・月の計算（端末の時間帯で見る）
    ├── stroke-history.ts       # 筆跡と、元に戻すための履歴（WritingEditor と TextWriter で使う）
    ├── texts.ts                # お手本の英文・訳、今日のお手本
    ├── text-works.ts           # お手本を写したものを localStorage に残す
    ├── trial-events.ts         # お試しの計測を送る（同じ画面では1回ずつ）
    ├── trace-font.ts           # なぞる字のフォント（Andika）を要るときに読む
    ├── ruling-settings.ts      # 最後に選んだ罫線を localStorage に残す（新規作成の最初の罫線）
    ├── washi.ts                # 和紙と墨のスタイルの色・字体・和紙のざらつき
    └── use-require-auth.ts     # ログインしていなければ /login へ移す
```
