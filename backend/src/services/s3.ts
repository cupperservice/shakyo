import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectsCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// kakeibon の backend/src/services/s3.ts から、shakyo で使う関数だけを持ってきている

const s3ClientConfig: ConstructorParameters<typeof S3Client>[0] = {
  region: process.env.AWS_REGION || "ap-northeast-1",
};

if (process.env.S3_ENDPOINT) {
  s3ClientConfig.endpoint = process.env.S3_ENDPOINT;
  s3ClientConfig.forcePathStyle = true;
}

const s3Client = new S3Client(s3ClientConfig);

export const DATA_BUCKET = process.env.S3_DATA_BUCKET_NAME || "shakyo-data-bucket";

export async function putObjectBinary(
  bucket: string,
  key: string,
  body: Uint8Array,
  contentType: string
): Promise<void> {
  await s3Client.send(
    new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType })
  );
}

export async function getObjectBinary(
  bucket: string,
  key: string
): Promise<{ data: Uint8Array; contentType: string } | null> {
  try {
    const response = await s3Client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    const data = await response.Body?.transformToByteArray();
    if (!data) return null;
    return { data, contentType: response.ContentType || "application/octet-stream" };
  } catch (error: unknown) {
    if ((error as { name?: string }).name === "NoSuchKey") return null;
    throw error;
  }
}

/**
 * 複数のオブジェクトをまとめて削除する（1回のリクエストで最大1,000件）。
 * 存在しないキーはエラーにならない。削除に失敗したキーがあれば例外にする。
 */
export async function deleteObjects(bucket: string, keys: string[]): Promise<void> {
  for (let i = 0; i < keys.length; i += 1000) {
    const chunk = keys.slice(i, i + 1000);
    const response = await s3Client.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: chunk.map((Key) => ({ Key })), Quiet: true },
      })
    );
    if (response.Errors && response.Errors.length > 0) {
      const failed = response.Errors.map((e) => `${e.Key}: ${e.Code}`).join(", ");
      throw new Error(`S3 の削除に失敗しました: ${failed}`);
    }
  }
}

/**
 * Presigned URL を生成する（デフォルト有効期限: 15分）
 *
 * Docker 環境では S3_ENDPOINT（例: http://localstack:4566）がコンテナ内ホスト名のため
 * ブラウザからアクセスできない。S3_PUBLIC_ENDPOINT が設定されている場合は
 * 生成された URL のホスト部分をブラウザからアクセス可能な URL に差し替える。
 */
export async function getPresignedUrl(
  bucket: string,
  key: string,
  expiresIn: number = 900
): Promise<string> {
  let url = await getSignedUrl(s3Client, new GetObjectCommand({ Bucket: bucket, Key: key }), {
    expiresIn,
  });

  const publicEndpoint = process.env.S3_PUBLIC_ENDPOINT;
  const internalEndpoint = process.env.S3_ENDPOINT;
  if (publicEndpoint && internalEndpoint) {
    url = url.replace(internalEndpoint, publicEndpoint);
  }

  return url;
}
