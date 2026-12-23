import { expect, test } from "@playwright/test";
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
});
