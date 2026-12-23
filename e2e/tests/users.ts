/** E2E テスト用の利用者。global-setup.ts が cognito-local に作る（shakyo:user に入れる） */
export const E2E_EMAIL = "e2e@example.com";
/** shakyo:user に入っていない利用者（services/setup-local-auth.sh が作る） */
export const NO_ROLE_EMAIL = "norole@example.com";
/** setup-local-auth.sh と同じパスワード（cognito-local の中だけで使う） */
export const PASSWORD = "shakyo-local-password";
