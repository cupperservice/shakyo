#!/bin/bash
# cognito-local に User Pool・クライアント・グループ shakyo:user・テスト用の利用者を作り、
# kappaas-auth に渡す設定（User Pool・クライアントの ID、署名鍵、暗号化鍵）を書き出す。
# ローカルは setup-local-auth.sh から、CI は .github/workflows/build.yaml から呼ぶ。
#
# 使い方: init-cognito.sh <書き出すファイル> [cognito-local の URL（既定 http://localhost:9229）]
set -euo pipefail

ENV_FILE=${1:?書き出すファイルを指定してください}
ENDPOINT=${2:-http://localhost:9229}
TEST_PASSWORD="shakyo-local-password"
USER_EMAIL="user@example.com"
NO_ROLE_EMAIL="norole@example.com"

# cognito-local はアクセスキーを検証しないため、ダミーの値でよい
export AWS_ACCESS_KEY_ID=test
export AWS_SECRET_ACCESS_KEY=test
export AWS_DEFAULT_REGION=ap-northeast-1
export AWS_PAGER=""

cognito() {
  aws --endpoint-url "$ENDPOINT" cognito-idp "$@"
}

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
