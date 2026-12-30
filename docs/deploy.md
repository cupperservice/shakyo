# デプロイ

shakyo は kappaas のクラスタで動かす。マニフェストは kappaas-apps リポジトリの `services/shakyo/`。Argo CD が同期する。
クラスタでの構成と運用は kappaas-apps の `docs/operations/shakyo.md` を参照。

| 項目 | 本番 | 開発 |
|---|---|---|
| DynamoDB | `shakyo-prod`（スタック `shakyo-dynamodb-prod`） | `shakyo-dev`（スタック `shakyo-dynamodb-dev`） |
| 筆跡と画像 | kappaas-blob（クラスタ内の `http://kappaas-blob.kappaas-blob.svc.cluster.local:8080`）。shakyo のバケットはない | ← |
| URL | `https://shakyo.kappa-as.com`（Cloudflare Tunnel）、LAN 内は `https://shakyo.local` | `https://shakyo-dev.local`（LAN 内だけ） |

## AWS のリソースを作る

テンプレートは `cloudformation/`。環境ごとにスタックを分ける。

```bash
# [Mac] リポジトリのルートで。<env> は dev か prod
aws cloudformation deploy --region ap-northeast-1 --stack-name shakyo-dynamodb-<env> \
  --template-file cloudformation/dynamodb.yaml --parameter-overrides Environment=<env>
```

- テーブルはスタックを消しても残る（`DeletionPolicy: Retain`）
- 筆跡と画像は kappaas-blob に置く。kappaas-blob の `BLOB_CLIENTS` に shakyo-backend の ServiceAccount が登録されている必要がある（kappaas-apps の `docs/operations/kappaas-blob.md`）
- 名前を変えるときは、kappaas-apps の `aws/rolesanywhere.yaml`（backend の権限）と `services/shakyo/overlays/<env>/patches/backend/configmap-patch.yaml` も変える

## client の環境変数

| 変数 | 内容 |
|---|---|
| `BACKEND_BASE_URL` | `/api/*` の中継先（backend の Service） |
| `IMAGE_ORIGINS` | 手書きの画像を読む取得元（CSP の img-src に足す。空白かカンマ区切り）。kappaas-blob が出す署名付き URL のホストで、`https://kappaas-blob-<env>-391726422976.s3.ap-northeast-1.amazonaws.com`。ないと一覧の画像が CSP で止まる |

kappaas-apps の `services/shakyo/overlays/<env>/` で環境ごとに入れる。kappaas-blob のバケットを変えたときは、ここも変える。

## backend の調べもの用の環境変数

| 変数 | 内容 |
|---|---|
| `TIMING_LOG` | `true` のとき、手書きの API（`/writings`）の要求ごとに、処理ごとの時間（ミリ秒）を1行のログに出す（`message` が `… timing`）。開発（kappaas-apps の `overlays/dev`）だけで有効にする |

ログの `timings_ms` の名前:

| 名前 | 処理 |
|---|---|
| `readBody` | 本文を受け取り終わるまで（ブラウザからの送信を含む） |
| `gunzipBody`・`parseJson`・`validate` | 本文をほどく・JSON を読む・入力を確かめる |
| `encodeStrokes` | 置く筆跡を gzip で縮める |
| `gunzipStrokes`・`parseStrokes` | 読んだ筆跡をほどく・JSON を読む |
| `blob.putStrokes`・`blob.putImage`・`blob.getStrokes`・`blob.downloadUrl` | kappaas-blob の呼び出し（S3 と、サイドカーで AWS の認証情報を取る時間を含む）。筆跡と画像は同時に置く |
| `dynamo.getItem`・`dynamo.putItem`・`dynamo.query` | DynamoDB の呼び出し |

- 同じ名前を何度も呼んだとき（一覧の `blob.downloadUrl` など）は足した値。同時に動いたものも足すので、`total_ms` を超えることがある
- `total_ms` から各処理の合計を引いた残りは、認証（トークンの検証）など
- 利用者の ID と手書きの ID は出さない（パスの ID は `:id` にする）

## お試しの計測を数える

お試しの画面（`/texts/[slug]`）の計測は、backend が Prometheus のカウンター `shakyo_trial_events_total` に数える（中身は [spec.md](spec.md) の「計測」）。

| ラベル | 値 |
|---|---|
| `event` | `text_open`・`first_stroke`・`finish` |
| `text` | お手本の slug |
| `tool` | `finger`・`pen`・`mouse`。分からないときは `none` |
| `returning` | 前の日までに書いたものが端末にあれば `true` |

- `/metrics` は、アプリのポート（8080）とは別の 9464 番（環境変数 `METRICS_PORT` で変えられる）に出す。client が `/api/*` を 8080 番へそのまま中継するので、同じポートに置くと外から見えてしまうため
- 集める設定（PodMonitor）と、Prometheus からの通信の許可（NetworkPolicy）は kappaas-apps の `services/shakyo/base/backend/`

Grafana の Explore で見る。`7d` は見たい期間に変える。

```promql
# 出来事ごとの数
sum by (event) (increase(shakyo_trial_events_total[7d]))

# 書き終えた割合（目安は 0.3）
sum(increase(shakyo_trial_events_total{event="finish"}[7d])) / sum(increase(shakyo_trial_events_total{event="text_open"}[7d]))

# お手本ごとの、書き終えた割合
sum by (text) (increase(shakyo_trial_events_total{event="finish"}[7d])) / sum by (text) (increase(shakyo_trial_events_total{event="text_open"}[7d]))

# 開いた人のうち、前の日までに書いたものがある割合
sum(increase(shakyo_trial_events_total{event="text_open",returning="true"}[7d])) / sum(increase(shakyo_trial_events_total{event="text_open"}[7d]))
```

- Pod が入れ替わっても数は続く。Pod が止まる直前の、まだ集められていない分だけは抜ける
- `increase()` は前後の値から見積もるので、整数にならないことがある
- 残るのは Prometheus の保持期間まで（本番 15日・開発 7日。kappaas-apps の `charts/kube-prometheus-stack`）。それより前と比べたいときは、数を控えておく

## イメージを更新する

1. main にマージすると、CI が `ghcr.io/cupperservice/shakyo-backend`・`shakyo-client` を push する（タグは `backend/`・`client/` のツリーハッシュ。`git rev-parse HEAD:backend` で分かる）
2. kappaas-apps の `services/shakyo/base/{backend,client}/deployment.yaml` の `image:` のタグを書き換え、dev 向けの PR を作る
3. 開発で確かめてから、dev → main → release で本番に出す

## 使える利用者

kappaas-auth のロール `shakyo:user`（Cognito のグループ）を持つ利用者だけが使える。管理者が kappaas-auth の API で付ける（`PUT /v1/users/{id}/roles/shakyo`、`{"roles":["user"]}`）。
