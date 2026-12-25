#!/bin/bash
# kappaas-blob をローカル・CI で動かすための鍵とトークンを作る。
# クラスタでは kube-apiserver が ServiceAccount token を発行し、kappaas-blob はその公開鍵で検証する。
# ローカルにはそれがないので、ここで RSA の鍵を作り、
#   - kappaas-blob に渡す公開鍵（SA_JWKS_JSON）を <env ファイル> に
#   - shakyo の backend が送るトークン（shakyo-backend の ServiceAccount token と同じ形）を <トークンのファイル> に
# 書き出す。ローカルは setup-local-auth.sh から（あとから足すときは直接）、CI は .github/workflows/build.yaml から呼ぶ。
#
# 使い方: init-blob.sh [env ファイル（既定 .env.blob）] [トークンのファイル（既定 kappaas-blob-token）]
# やり直すときは、2 つのファイルを消してから実行し、kappaas-blob を作り直す（docker-compose up -d --force-recreate kappaas-blob）
set -euo pipefail

cd "$(dirname "$0")"

ENV_FILE=${1:-.env.blob}
TOKEN_FILE=${2:-kappaas-blob-token}
# docker-compose.yml・build.yaml の kappaas-blob の SA_ISSUER・BLOB_CLIENTS と合わせる
ISSUER="https://kubernetes.default.svc.cluster.local"
SUBJECT="system:serviceaccount:shakyo:shakyo-backend"
AUDIENCE="kappaas-blob"
KEY_ID="local-key"
# ローカル専用の鍵で署名するので、作り直さずに済むよう長くする（クラスタのトークンは 10 分程度で入れ替わる）
TOKEN_TTL_SECONDS=$((10 * 365 * 24 * 60 * 60))

if [ -f "$ENV_FILE" ] && [ -f "$TOKEN_FILE" ]; then
  echo "$ENV_FILE と $TOKEN_FILE はもうあります（作り直すときは消してから実行してください）"
  exit 0
fi

for command in openssl xxd; do
  if ! command -v "$command" >/dev/null; then
    echo "$command が見つかりません。インストールしてから実行してください。"
    exit 1
  fi
done

base64url() {
  openssl base64 -A | tr '+/' '-_' | tr -d '='
}

KEY_FILE=$(mktemp)
trap 'rm -f "$KEY_FILE"' EXIT
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$KEY_FILE" 2>/dev/null

# JWKS の n（モジュラス）と e（公開指数 65537 = AQAB）
MODULUS=$(openssl rsa -in "$KEY_FILE" -noout -modulus | cut -d= -f2 | xxd -r -p | base64url)
JWKS="{\"keys\":[{\"kty\":\"RSA\",\"n\":\"$MODULUS\",\"e\":\"AQAB\",\"kid\":\"$KEY_ID\",\"alg\":\"RS256\",\"use\":\"sig\"}]}"

NOW=$(date +%s)
HEADER="{\"alg\":\"RS256\",\"kid\":\"$KEY_ID\",\"typ\":\"JWT\"}"
PAYLOAD="{\"iss\":\"$ISSUER\",\"sub\":\"$SUBJECT\",\"aud\":[\"$AUDIENCE\"],\"iat\":$NOW,\"nbf\":$NOW,\"exp\":$((NOW + TOKEN_TTL_SECONDS))}"
SIGNING_INPUT="$(printf '%s' "$HEADER" | base64url).$(printf '%s' "$PAYLOAD" | base64url)"
SIGNATURE=$(printf '%s' "$SIGNING_INPUT" | openssl dgst -sha256 -sign "$KEY_FILE" | base64url)

# docker の --env-file は引用符を外さないので、空白のない 1 行のまま書く
echo "SA_JWKS_JSON=$JWKS" > "$ENV_FILE"
printf '%s\n' "$SIGNING_INPUT.$SIGNATURE" > "$TOKEN_FILE"
# トークンがあれば shakyo として kappaas-blob を使えるので、自分だけが読めるようにする
chmod 600 "$ENV_FILE" "$TOKEN_FILE"

echo "kappaas-blob の鍵を $ENV_FILE に、トークンを $TOKEN_FILE に書きました"
