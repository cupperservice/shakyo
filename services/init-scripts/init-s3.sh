#!/bin/bash

# バックエンドと同じ認証情報を使用
export AWS_ACCESS_KEY_ID=test
export AWS_SECRET_ACCESS_KEY=test
export AWS_DEFAULT_REGION=ap-northeast-1

# 筆跡と画像は kappaas-blob が置く。そのバケット（docker-compose.yml の kappaas-blob の S3_BUCKET）
BUCKET=kappaas-blob-local

# 永続化したデータから起動したときは、バケットがもうある
if awslocal s3api head-bucket --bucket "$BUCKET" >/dev/null 2>&1; then
  echo "S3 bucket '$BUCKET' already exists"
  exit 0
fi

awslocal s3 mb "s3://$BUCKET"

echo "S3 bucket '$BUCKET' created"
