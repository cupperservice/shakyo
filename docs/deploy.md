# デプロイ

shakyo は kappaas のクラスタで動かす。マニフェストは kappaas-apps リポジトリの `services/shakyo/`。Argo CD が同期する。
クラスタでの構成と運用は kappaas-apps の `docs/operations/shakyo.md` を参照。

| 項目 | 本番 | 開発 |
|---|---|---|
| DynamoDB | `shakyo-prod`（スタック `shakyo-dynamodb-prod`） | `shakyo-dev`（スタック `shakyo-dynamodb-dev`） |
| S3 | `shakyo-data-bucket-prod`（スタック `shakyo-s3-prod`） | `shakyo-data-bucket-dev`（スタック `shakyo-s3-dev`） |
| URL | `https://shakyo.kappa-as.com`（Cloudflare Tunnel）、LAN 内は `http://shakyo.local` | `https://shakyo-dev.local`（LAN 内だけ） |

## AWS のリソースを作る

テンプレートは `cloudformation/`。環境ごとにスタックを分ける。

```bash
# [Mac] リポジトリのルートで。<env> は dev か prod
aws cloudformation deploy --region ap-northeast-1 --stack-name shakyo-dynamodb-<env> \
  --template-file cloudformation/dynamodb.yaml --parameter-overrides Environment=<env>
aws cloudformation deploy --region ap-northeast-1 --stack-name shakyo-s3-<env> \
  --template-file cloudformation/s3.yaml --parameter-overrides Environment=<env>
```

- テーブルとバケットはスタックを消しても残る（`DeletionPolicy: Retain`）
- 名前を変えるときは、kappaas-apps の `aws/rolesanywhere.yaml`（backend の権限）と `services/shakyo/overlays/<env>/patches/backend/configmap-patch.yaml` も変える

## イメージを更新する

1. main にマージすると、CI が `ghcr.io/cupperservice/shakyo-backend`・`shakyo-client` を push する（タグは `backend/`・`client/` のツリーハッシュ。`git rev-parse HEAD:backend` で分かる）
2. kappaas-apps の `services/shakyo/base/{backend,client}/deployment.yaml` の `image:` のタグを書き換え、dev 向けの PR を作る
3. 開発で確かめてから、dev → main → release で本番に出す

## 使える利用者

kappaas-auth のロール `shakyo:user`（Cognito のグループ）を持つ利用者だけが使える。管理者が kappaas-auth の API で付ける（`PUT /v1/users/{id}/roles/shakyo`、`{"roles":["user"]}`）。
