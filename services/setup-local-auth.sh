#!/bin/bash
# ローカルでログインできるようにする（最初に1回だけ実行する）
#
# 1. cognito-local を起動し、User Pool・クライアント・グループ shakyo:user・テスト用の利用者を作る
# 2. kappaas-auth に渡す設定（User Pool・クライアントの ID、署名鍵、暗号化鍵）を .env.auth に書く
# （1 の後半と 2 は init-cognito.sh。CI でも同じものを使う）
# 3. kappaas-blob の鍵とトークンを .env.blob・kappaas-blob-token に書く（init-blob.sh）
#
# やり直すときは、docker-compose down してから .env.auth と cognito-local/data を消して実行する
set -euo pipefail

cd "$(dirname "$0")"

ENV_FILE=.env.auth
ENDPOINT=http://localhost:9229
TEST_PASSWORD="shakyo-local-password"
USER_EMAIL="user@example.com"
NO_ROLE_EMAIL="norole@example.com"

if [ -f "$ENV_FILE" ]; then
  echo "$ENV_FILE はもうあります。やり直すときは、docker-compose down してから $ENV_FILE と cognito-local/data を消してください。"
  exit 1
fi

for command in aws docker openssl; do
  if ! command -v "$command" >/dev/null; then
    echo "$command が見つかりません。インストールしてから実行してください。"
    exit 1
  fi
done

# .env.auth・.env.blob がまだないと docker compose が設定を読めないため、空のファイルで cognito-local だけを起動する
# compose ファイル全体を読むため、ここで使わない LocalStack の認証トークンにも仮の値を入れる
touch "$ENV_FILE" .env.blob
LOCALSTACK_AUTH_TOKEN="${LOCALSTACK_AUTH_TOKEN:-unused}" docker compose up -d cognito-local

./init-cognito.sh "$ENV_FILE" "$ENDPOINT"
./init-blob.sh

echo
echo "準備ができました。docker-compose up で起動し、次の利用者でログインできます。"
echo "  shakyo を使える利用者:     ${USER_EMAIL} / ${TEST_PASSWORD}"
echo "  shakyo の権限がない利用者: ${NO_ROLE_EMAIL} / ${TEST_PASSWORD}（ログインすると 403）"
