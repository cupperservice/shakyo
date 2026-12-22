#!/bin/bash

# バックエンドと同じ認証情報を使用
export AWS_ACCESS_KEY_ID=test
export AWS_SECRET_ACCESS_KEY=test
export AWS_DEFAULT_REGION=ap-northeast-1

# 永続化したデータから起動したときは、テーブルがもうある
if awslocal dynamodb describe-table --table-name shakyo >/dev/null 2>&1; then
  echo "DynamoDB table 'shakyo' already exists"
  exit 0
fi

awslocal dynamodb create-table \
  --table-name shakyo \
  --attribute-definitions \
    AttributeName=PK,AttributeType=S \
    AttributeName=SK,AttributeType=S \
  --key-schema \
    AttributeName=PK,KeyType=HASH \
    AttributeName=SK,KeyType=RANGE \
  --billing-mode PAY_PER_REQUEST

echo "DynamoDB table 'shakyo' created"
