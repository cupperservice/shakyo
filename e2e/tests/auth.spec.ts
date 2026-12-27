import { expect, test } from "@playwright/test";
import { Api, CLIENT_URL, SESSION_COOKIE, login } from "./fixtures";
import { E2E_EMAIL, NO_ROLE_EMAIL, PASSWORD } from "./users";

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

  test("ログインすると、セッション ID を HttpOnly の Cookie に置き、トークンはブラウザのどこにも置かない", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("メールアドレス").fill(E2E_EMAIL);
    await page.getByLabel("パスワード").fill(PASSWORD);
    const loginResponse = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/auth/login");
    await page.getByRole("button", { name: "ログイン" }).click();
    await expect(page).toHaveURL("/writings");

    // 応答の本文にもトークンを載せない
    const res = await loginResponse;
    expect(res.status()).toBe(204);
    expect(await res.text()).toBe("");

    const cookies = await page.context().cookies();
    const session = cookies.find((c) => c.name === SESSION_COOKIE);
    expect(session).toBeDefined();
    expect(session!.httpOnly).toBe(true);
    expect(session!.sameSite).toBe("Strict");
    expect(session!.path).toBe("/");

    // JavaScript からは Cookie もトークンも読めない
    const stored = await page.evaluate(() => ({
      cookie: document.cookie,
      local: Object.keys(localStorage),
      session: Object.keys(sessionStorage),
    }));
    expect(stored.cookie).not.toContain(SESSION_COOKIE);
    expect(stored.session).toEqual([]);
    expect(stored.local.filter((key) => /token/i.test(key))).toEqual([]);
  });

  test("前の版で sessionStorage に置いたトークンが残っていれば消す", async ({ page }) => {
    await page.addInitScript(() => {
      if (!sessionStorage.getItem("legacy-checked")) {
        sessionStorage.setItem("legacy-checked", "1");
        sessionStorage.setItem("accessToken", "old-access-token");
        sessionStorage.setItem("refreshToken", "old-refresh-token");
      }
    });

    await page.goto("/login");

    await expect
      .poll(() => page.evaluate(() => [sessionStorage.getItem("accessToken"), sessionStorage.getItem("refreshToken")]))
      .toEqual([null, null]);
  });

  test("ログアウトしたら、同じセッション ID では API を使えない", async ({ page }) => {
    const sessionId = await login();
    await page.context().addCookies([
      { name: SESSION_COOKIE, value: sessionId, url: CLIENT_URL, httpOnly: true, sameSite: "Strict" },
    ]);
    const api = new Api(sessionId);
    await api.writings();

    await page.goto("/writings");
    // 一覧を読み終える前にログアウトすると、読み込みが 401 になってログイン画面へ移るので、読み終えるのを待つ
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "ログアウト" }).click();
    await expect(page).toHaveURL("/");

    // Cookie は消え、手元に取っておいた ID でも使えない（kappaas-auth のセッションが消えている）
    expect((await page.context().cookies()).find((c) => c.name === SESSION_COOKIE)).toBeUndefined();
    await expect(api.writings()).rejects.toThrow(/401/);
  });

  test("切れた・知らないセッション ID の Cookie なら、ログイン画面へ移し、Cookie を消す", async ({ page }) => {
    await page.context().addCookies([
      { name: SESSION_COOKIE, value: "x".repeat(43), url: CLIENT_URL, httpOnly: true, sameSite: "Strict" },
    ]);

    await page.goto("/writings");

    await expect(page).toHaveURL("/login");
    expect((await page.context().cookies()).find((c) => c.name === SESSION_COOKIE)).toBeUndefined();
  });
});
