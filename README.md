# shakyo

英文を手書きで書き写し（写経）、書いたものをサーバーに保存して見返すアプリ。

- client: Next.js 16 + React 19 + MUI v7
- backend: Hono（Node.js 24）
- データ: DynamoDB（一覧の情報）+ kappaas-blob（筆跡と画像。中身は S3）
- ログイン: kappaas-auth

仕様は [docs/spec.md](docs/spec.md)、API は [backend/openapi.yaml](backend/openapi.yaml)、データ構造は [docs/dynamodb.md](docs/dynamodb.md) を参照。

## ローカルで動かす

必要なもの: Docker、AWS CLI、openssl、LocalStack の認証トークン（`LOCALSTACK_AUTH_TOKEN`）、shakyo と同じフォルダにある kappaas-auth と kappaas-blob のリポジトリ（`../kappaas-auth`・`../kappaas-blob`）

```bash
# 初回だけ: ローカルの Cognito（cognito-local）に利用者を作り、kappaas-auth の設定を services/.env.auth に、
# kappaas-blob の鍵とトークンを services/.env.blob・services/kappaas-blob-token に書く
./services/setup-local-auth.sh
# kappaas-blob を足す前に setup-local-auth.sh を済ませていた場合は、代わりにこれだけを実行する
./services/init-blob.sh

# 起動
cd services
LOCALSTACK_AUTH_TOKEN=... docker-compose up
```

http://localhost:3000 を開き、次の利用者でログインする。

| メールアドレス | パスワード | 内容 |
| --- | --- | --- |
| `user@example.com` | `shakyo-local-password` | shakyo を使える |
| `norole@example.com` | `shakyo-local-password` | shakyo の権限がない（ログインすると 403） |

### iPad から開く

同じネットワークにつないだ iPad から `http://<Mac の IP>:3000` を開く。その前に、`services/.env` に次を書いてから `docker-compose up -d` する。

```
# 開発サーバーが、localhost 以外から開いた画面にも開発用のファイルを配るようにする（ないと読み込み中のまま止まる）
ALLOWED_DEV_ORIGINS=<Mac の IP>
# 一覧のサムネイルの URL（kappaas-blob が発行するプリサインド URL）を Mac の IP にする
S3_PUBLIC_ENDPOINT=http://<Mac の IP>:4566
```

client の CSP も `S3_PUBLIC_ENDPOINT` の取得元からだけ画像を読むので、変えたら client を作り直す（`docker-compose up -d client`）。

Mac の IP は `ipconfig getifaddr en0` で調べる。

やり直すときは、`docker-compose down` してから `services/.env.auth`・`services/.env.blob`・`services/kappaas-blob-token` と `services/cognito-local/data`・`services/valkey-sessions/data` を消し、`setup-local-auth.sh` を実行し直す。

| サービス | ポート |
| --- | --- |
| client | 3000 |
| backend | 8080 |
| kappaas-auth | 8081 |
| kappaas-blob | 8082 |
| LocalStack | 4566 |
| cognito-local | 9229 |
| valkey-sessions（kappaas-auth のログインのセッション） | なし（compose の中だけ） |

## コマンド

### backend（`backend/`）

| コマンド | 内容 |
| --- | --- |
| `pnpm dev` | 開発サーバーを起動する（変更を見て再起動） |
| `pnpm build` | `dist/` にビルドする |
| `pnpm start` | ビルドした `dist/index.js` を動かす |
| `pnpm test` | vitest でユニットテストを流す |
| `pnpm lint` | eslint で `src/` を調べる |

backend を単独で動かすときは、環境変数 `KAPPAAS_AUTH_URL`（kappaas-auth の URL。`/v1` は付けない）と `KAPPAAS_ISSUER`（kappaas-auth のトークンの発行者）が要る。http で開くときは `SESSION_COOKIE_SECURE=false` も要る（ないとセッションの Cookie に Secure が付き、ブラウザが送らない）。

### client（`client/`）

| コマンド | 内容 |
| --- | --- |
| `pnpm dev` | 開発サーバーを起動する（port 3000） |
| `pnpm build` | ビルドする |
| `pnpm lint` | eslint で `src/` を調べる |

### E2E テスト（`e2e/`）

ローカル環境（`services/` の docker-compose）を起動してから動かす。確かめていることは [docs/e2e-tests.md](docs/e2e-tests.md) にまとめている。

| コマンド | 内容 |
| --- | --- |
| `pnpm exec playwright install chromium` | テストに使う Chromium を入れる（初回だけ） |
| `pnpm test` | Playwright で E2E テストを流す |
| `pnpm test:ui` | UI モードで動かす |
| `pnpm test:report` | 結果のレポートを開く |

テストは専用の利用者 `e2e@example.com` で行う（初回に自動で cognito-local に作る）。`user@example.com` の手書きには触れない。

## CI

`.github/workflows/build.yaml` が、main 向けの PR と main への push で、テストとイメージの作成を行う。

1. backend の lint・ユニットテスト、client の lint（変更があった方だけ）
2. 本番用の Dockerfile でイメージを作り、LocalStack・cognito-local・kappaas-auth・kappaas-blob と並べて E2E テストを流す
3. main への push で E2E が通ったら、`ghcr.io/cupperservice/shakyo-backend`・`shakyo-client` に push する（タグは `backend/`・`client/` のツリーハッシュ）

リポジトリの Secret `LOCALSTACK_AUTH_TOKEN` と、kappaas-auth・kappaas-blob のコンテナのパッケージを shakyo から読める設定が要る。

## デプロイ

kappaas のクラスタに、kappaas-apps リポジトリのマニフェスト（`services/shakyo/`）で載せる。AWS のリソース（`cloudformation/`）とイメージの更新は [docs/deploy.md](docs/deploy.md) を参照。

## Claude Code のスキル

`.claude/skills/` に、Claude Code で使うスキルを置いている。

| スキル | 内容 |
| --- | --- |
| `/dev` | ローカル開発環境を起動する |
| `/test [パターン]` | backend のユニットテストを実行する |
| `/lint` | backend と client の lint を実行し、エラーは自動修正を試す |
| `/check` | lint・ビルド・テストをまとめて実行する |
