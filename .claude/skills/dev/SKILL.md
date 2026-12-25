---
name: dev
description: ローカル開発環境を起動する（LocalStack + cognito-local + kappaas-auth + kappaas-blob + backend + client）
disable-model-invocation: true
---

ローカル開発環境を起動します。

## 手順

1. 初回の準備ができているか確認:
   ```bash
   ls services/.env.auth services/.env.blob services/kappaas-blob-token
   ```
   `.env.auth` がなければ `./services/setup-local-auth.sh` を実行する（cognito-local に利用者を作り、kappaas-auth の設定と kappaas-blob の鍵・トークンを書く）。
   `.env.auth` はあって kappaas-blob のものだけがなければ `./services/init-blob.sh` を実行する。

2. 環境変数 `LOCALSTACK_AUTH_TOKEN` が設定されているか確認する。なければユーザーに設定を頼む。

3. docker-compose で全サービスを起動:
   ```bash
   cd services && docker-compose up -d
   ```

4. 起動状態を確認:
   - Backend: http://localhost:8080/health と http://localhost:8080/readyz
   - Client: http://localhost:3000/health
   - ログイン: `user@example.com` / `shakyo-local-password`
