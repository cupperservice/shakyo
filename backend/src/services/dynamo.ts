import { DynamoDBClient, DescribeTableCommand } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  DeleteCommand,
  QueryCommand,
} from "@aws-sdk/lib-dynamodb";

// kakeibon の backend/src/services/dynamo.ts から、shakyo で使う関数だけを持ってきている

const clientConfig: ConstructorParameters<typeof DynamoDBClient>[0] = {
  region: process.env.AWS_REGION || "ap-northeast-1",
};

if (process.env.DYNAMODB_ENDPOINT) {
  clientConfig.endpoint = process.env.DYNAMODB_ENDPOINT;
}

const ddbClient = new DynamoDBClient(clientConfig);
const docClient = DynamoDBDocumentClient.from(ddbClient, {
  marshallOptions: { removeUndefinedValues: true },
});

export const TABLE_NAME = process.env.DYNAMODB_TABLE_NAME || "shakyo";

/** アイテムを取得する */
export async function getItem<T = Record<string, unknown>>(
  pk: string,
  sk: string
): Promise<T | null> {
  const result = await docClient.send(
    new GetCommand({ TableName: TABLE_NAME, Key: { PK: pk, SK: sk } })
  );
  return (result.Item as T) ?? null;
}

/** アイテムを書き込む */
export async function putItem(item: Record<string, unknown>): Promise<void> {
  await docClient.send(new PutCommand({ TableName: TABLE_NAME, Item: item }));
}

/** アイテムを削除する */
export async function deleteItem(pk: string, sk: string): Promise<void> {
  await docClient.send(
    new DeleteCommand({ TableName: TABLE_NAME, Key: { PK: pk, SK: sk } })
  );
}

/**
 * PK でクエリする（SK の前方一致に対応）。
 * 1MB を超える結果も取りこぼさないよう、LastEvaluatedKey がなくなるまで読み続ける。
 */
export async function query<T = Record<string, unknown>>(
  pk: string,
  skPrefix?: string
): Promise<T[]> {
  const items: T[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const result = await docClient.send(
      new QueryCommand({
        TableName: TABLE_NAME,
        KeyConditionExpression: skPrefix
          ? "PK = :pk AND begins_with(SK, :skp)"
          : "PK = :pk",
        ExpressionAttributeValues: {
          ":pk": pk,
          ...(skPrefix ? { ":skp": skPrefix } : {}),
        },
        ExclusiveStartKey: startKey,
      })
    );
    items.push(...((result.Items as T[]) ?? []));
    startKey = result.LastEvaluatedKey;
  } while (startKey);
  return items;
}

/** DynamoDB への接続確認（DescribeTable で疎通チェック） */
export async function checkDynamoDB(): Promise<void> {
  await ddbClient.send(new DescribeTableCommand({ TableName: TABLE_NAME }));
}
