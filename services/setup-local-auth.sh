#!/bin/bash
# ローカルでログインできるようにする（最初に1回だけ実行する）
#
# 1. cognito-local を起動し、User Pool・クライアント・グループ shakyo:user・テスト用の利用者を作る
# 2. kappaas-auth に渡す設定（User Pool・クライアントの ID、署名鍵、暗号化鍵）を .env.auth に書く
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

# cognito-local はアクセスキーを検証しないため、ダミーの値でよい
export AWS_ACCESS_KEY_ID=test
export AWS_SECRET_ACCESS_KEY=test
export AWS_DEFAULT_REGION=ap-northeast-1
export AWS_PAGER=""

cognito() {
  aws --endpoint-url "$ENDPOINT" cognito-idp "$@"
}

# .env.auth がまだないと docker compose が設定を読めないため、空のファイルで cognito-local だけを起動する
# compose ファイル全体を読むため、ここで使わない LocalStack の認証トークンにも仮の値を入れる
touch "$ENV_FILE"
LOCALSTACK_AUTH_TOKEN="${LOCALSTACK_AUTH_TOKEN:-unused}" docker compose up -d cognito-local

echo "cognito-local の起動を待っています..."
for _ in $(seq 1 30); do
  if cognito list-user-pools --max-results 1 >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

# kappaas-auth の結合テスト（tests/global-setup.ts）と同じ設定にする
USER_POOL_ID=$(cognito create-user-pool \
  --pool-name shakyo-local \
  --username-attributes email \
  --auto-verified-attributes email \
  --schema Name=sessions_revoked_at,AttributeDataType=String,Mutable=true \
  --user-attribute-update-settings AttributesRequireVerificationBeforeUpdate=email \
  --policies 'PasswordPolicy={MinimumLength=15,RequireUppercase=false,RequireLowercase=false,RequireNumbers=false,RequireSymbols=false}' \
  --query UserPool.Id --output text)

CLIENT_ID=$(cognito create-user-pool-client \
  --user-pool-id "$USER_POOL_ID" \
  --client-name shakyo-local \
  --explicit-auth-flows ALLOW_ADMIN_USER_PASSWORD_AUTH ALLOW_REFRESH_TOKEN_AUTH \
  --no-generate-secret \
  --query UserPoolClient.ClientId --output text)

cognito create-group --user-pool-id "$USER_POOL_ID" --group-name shakyo:user >/dev/null

create_user() {
  local email=$1
  cognito admin-create-user \
    --user-pool-id "$USER_POOL_ID" \
    --username "$email" \
    --user-attributes Name=email,Value="$email" Name=email_verified,Value=true Name=name,Value="$email" \
    --message-action SUPPRESS \
    --temporary-password "$TEST_PASSWORD" >/dev/null
  cognito admin-set-user-password \
    --user-pool-id "$USER_POOL_ID" \
    --username "$email" \
    --password "$TEST_PASSWORD" \
    --permanent
}

create_user "$USER_EMAIL"
cognito admin-add-user-to-group --user-pool-id "$USER_POOL_ID" --username "$USER_EMAIL" --group-name shakyo:user
# shakyo:user に入っていない利用者（ログインすると 403 になることを確かめる用）
create_user "$NO_ROLE_EMAIL"

# kappaas-auth のトークンの署名鍵（ES256、PKCS#8）。改行は \n にして1行で渡す（kappaas-auth が戻す）
SIGNING_KEY=$(openssl ecparam -name prime256v1 -genkey -noout | openssl pkcs8 -topk8 -nocrypt | awk '{printf "%s\\n", $0}')
ENCRYPTION_KEY=$(openssl rand -base64 32)

cat > "$ENV_FILE" <<ENV
COGNITO_USER_POOL_ID=$USER_POOL_ID
COGNITO_CLIENT_ID=$CLIENT_ID
KAPPAAS_SIGNING_KEY=$SIGNING_KEY
KAPPAAS_TOKEN_ENCRYPTION_KEY=$ENCRYPTION_KEY
ENV
# 鍵が入っているので、自分だけが読めるようにする
chmod 600 "$ENV_FILE"

echo
echo "準備ができました。docker-compose up で起動し、次の利用者でログインできます。"
echo "  shakyo を使える利用者:     ${USER_EMAIL} / ${TEST_PASSWORD}"
echo "  shakyo の権限がない利用者: ${NO_ROLE_EMAIL} / ${TEST_PASSWORD}（ログインすると 403）"
