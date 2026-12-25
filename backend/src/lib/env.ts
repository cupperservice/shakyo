/** 必須の環境変数を読む。なければ起動を止められるよう例外にする */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`環境変数 ${name} が設定されていません`);
  }
  return value;
}

/** shakyo のトークンの発行先サービス名（kappaas-auth のアクセストークンの aud） */
export const SERVICE_NAME = "shakyo";

/** shakyo を使うのに必要なロール（Cognito のグループ shakyo:user） */
export const REQUIRED_ROLE = "user";

/** kappaas-auth の接続先（/v1 を含まない。例: http://kappaas-auth:8080） */
export function getKappaasAuthUrl(): string {
  return requireEnv("KAPPAAS_AUTH_URL").replace(/\/+$/, "");
}

/** kappaas-auth のトークンの発行者（iss） */
export function getKappaasIssuer(): string {
  return requireEnv("KAPPAAS_ISSUER");
}

/** kappaas-blob の接続先（/v1 を含まない。例: http://kappaas-blob:8080） */
export function getKappaasBlobUrl(): string {
  return requireEnv("KAPPAAS_BLOB_URL").replace(/\/+$/, "");
}

/** kappaas-blob に送る ServiceAccount token のファイル（Pod にマウントした projected token） */
export function getKappaasBlobTokenPath(): string {
  return requireEnv("KAPPAAS_BLOB_TOKEN_PATH");
}
