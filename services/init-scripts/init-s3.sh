#!/bin/bash

# バックエンドと同じ認証情報を使用
export AWS_ACCESS_KEY_ID=test
export AWS_SECRET_ACCESS_KEY=test
export AWS_DEFAULT_REGION=ap-northeast-1

# 永続化したデータから起動したときは、バケットがもうある
if awslocal s3api head-bucket --bucket shakyo-data-bucket >/dev/null 2>&1; then
  echo "S3 bucket 'shakyo-data-bucket' already exists"
  exit 0
fi

# 筆跡と画像の置き場所
awslocal s3 mb s3://shakyo-data-bucket

echo "S3 bucket 'shakyo-data-bucket' created"
