import { expect, test } from "@playwright/test";
import { Api, login } from "./fixtures";
import { E2E_EMAIL, NO_ROLE_EMAIL, PASSWORD } from "./users";

/** 署名のない、期限（exp）だけを持つ JWT の形の文字列。backend に送れば 401 になる */
function fakeAccessToken(expiresInSeconds: number): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  return `${encode({ alg: "ES256", typ: "at+jwt" })}.${encode({ sub: "e2e", exp })}.invalid`;
}

test.describe("ログイン", () => {
  test("トップの「ログイン」からログインすると一覧へ移り、ログアウトでトップへ戻る", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "ログイン" }).click();
    await expect(page).toHaveURL("/login");

    await page.getByLabel("メールアドレス").fill(E2E_EMAIL);
    await page.getByLabel("パスワード").fill(PASSWORD);
    await page.getByRole("button", { name: "ログイン" }).click();
    await expect(page).toHaveURL("/writings");
    await expect(page.getByRole("link", { name: "新規作成" })).toBeVisible();

    // ログインしていればトップは一覧へ移す
    await page.goto("/");
    await expect(page).toHaveURL("/writings");

    // ログアウトするとトップへ戻る
    await page.getByRole("button", { name: "ログアウト" }).click();
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("link", { name: "ログイン" })).toBeVisible();
    await page.goto("/writings");
    await expect(page).toHaveURL("/login");
  });

  test("ログインしていなければ、一覧・書く画面はログイン画面へ移す", async ({ page }) => {
    await page.goto("/writings");
    await expect(page).toHaveURL("/login");
    await page.goto("/write");
    await expect(page).toHaveURL("/login");
  });

  test("パスワードが違うとエラーを出す", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("メールアドレス").fill(E2E_EMAIL);
    await page.getByLabel("パスワード").fill("wrong-password-123");
    await page.getByRole("button", { name: "ログイン" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page).toHaveURL("/login");
  });

  test("shakyo の権限がない利用者は、ログインできずにエラーを出す", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("メールアドレス").fill(NO_ROLE_EMAIL);
    await page.getByLabel("パスワード").fill(PASSWORD);
    await page.getByRole("button", { name: "ログイン" }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page).toHaveURL("/login");
  });

  test("アクセストークンが切れかけていれば、API を呼ぶ前に取り直し、401 を受けない", async ({ page }) => {
    const tokens = await login();
    const api = new Api(tokens.accessToken);
    await api.reset();
    await api.createWriting("取り直しの確認");

    // 残り 30 秒のアクセストークン（このまま送ると 401）と、本物のリフレッシュトークンを置く
    const expiring = fakeAccessToken(30);
    await page.addInitScript(
      ({ accessToken, refreshToken }) => {
        if (!sessionStorage.getItem("accessToken")) {
          sessionStorage.setItem("accessToken", accessToken);
          sessionStorage.setItem("refreshToken", refreshToken);
        }
      },
      { accessToken: expiring, refreshToken: tokens.refreshToken },
    );
    const unauthorized: string[] = [];
    page.on("response", (res) => {
      if (res.status() === 401) unauthorized.push(res.url());
    });
    const refreshed = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/auth/refresh");

    await page.goto("/writings");

    expect((await refreshed).status()).toBe(200);
    await expect(page.getByRole("img", { name: "取り直しの確認" })).toBeVisible();
    expect(unauthorized).toEqual([]);
    expect(await page.evaluate(() => sessionStorage.getItem("accessToken"))).not.toBe(expiring);
  });
});
