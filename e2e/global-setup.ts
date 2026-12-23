import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  AdminAddUserToGroupCommand,
  AdminCreateUserCommand,
  AdminGetUserCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
  UserNotFoundException,
} from "@aws-sdk/client-cognito-identity-provider";
import { E2E_EMAIL, NO_ROLE_EMAIL, PASSWORD } from "./tests/users";

const COGNITO_ENDPOINT = process.env.COGNITO_ENDPOINT || "http://localhost:9229";
const AUTH_ENV_FILE = fileURLToPath(new URL("../services/.env.auth", import.meta.url));

/** services/setup-local-auth.sh が書いた .env.auth から、cognito-local の User Pool の ID だけを読む */
function userPoolId(): string {
  let text: string;
  try {
    text = readFileSync(AUTH_ENV_FILE, "utf8");
  } catch {
    throw new Error("services/.env.auth がありません。先に services/setup-local-auth.sh を実行してください。");
  }
  const id = text.match(/^COGNITO_USER_POOL_ID=(.+)$/m)?.[1]?.trim();
  if (!id) throw new Error("services/.env.auth に COGNITO_USER_POOL_ID がありません。");
  return id;
}

/**
 * E2E テスト用の利用者 e2e@example.com（shakyo:user に入れる）を cognito-local に用意する。
 * 開発で使う user@example.com の手書きに触れないよう、テストはこの利用者だけで行う。
 * すでにいればそのまま使う
 */
export default async function globalSetup() {
  const poolId = userPoolId();
  // cognito-local はアクセスキーを検証しないため、ダミーの値でよい
  const cognito = new CognitoIdentityProviderClient({
    endpoint: COGNITO_ENDPOINT,
    region: "ap-northeast-1",
    credentials: { accessKeyId: "test", secretAccessKey: "test" },
  });

  try {
    await cognito.send(new AdminGetUserCommand({ UserPoolId: poolId, Username: E2E_EMAIL }));
  } catch (error) {
    if (!(error instanceof UserNotFoundException) && (error as Error).name !== "UserNotFoundException") throw error;
    await cognito.send(
      new AdminCreateUserCommand({
        UserPoolId: poolId,
        Username: E2E_EMAIL,
        UserAttributes: [
          { Name: "email", Value: E2E_EMAIL },
          { Name: "email_verified", Value: "true" },
          { Name: "name", Value: E2E_EMAIL },
        ],
        MessageAction: "SUPPRESS",
        TemporaryPassword: PASSWORD,
      })
    );
    await cognito.send(
      new AdminSetUserPasswordCommand({ UserPoolId: poolId, Username: E2E_EMAIL, Password: PASSWORD, Permanent: true })
    );
    await cognito.send(
      new AdminAddUserToGroupCommand({ UserPoolId: poolId, Username: E2E_EMAIL, GroupName: "shakyo:user" })
    );
    console.log(`✓ テスト用の利用者 ${E2E_EMAIL} を作りました`);
  }

  // shakyo の権限がない利用者は setup-local-auth.sh が作る
  try {
    await cognito.send(new AdminGetUserCommand({ UserPoolId: poolId, Username: NO_ROLE_EMAIL }));
  } catch {
    throw new Error(`${NO_ROLE_EMAIL} がいません。services/setup-local-auth.sh で作ってください。`);
  }
}
