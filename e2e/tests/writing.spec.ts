import { drawStroke, expect, listItem, test } from "./fixtures";

test.describe("書く・編集する・削除する", () => {
  test("タイトルを入れて手書きし、罫線を選んで保存すると、一覧に出る", async ({ authedPage: page, api }) => {
    await page.goto("/writings");
    await expect(page.getByText("まだ何も書いていません")).toBeVisible();
    await page.getByRole("link", { name: "新規作成" }).click();
    await expect(page).toHaveURL("/write");

    const save = page.getByRole("button", { name: "保存" });
    await expect(save).toBeDisabled();

    // 手書きだけでは保存できない（タイトルが要る）
    await drawStroke(page);
    await expect(save).toBeDisabled();
    await page.getByLabel("タイトル").fill("E2E の手書き");
    await expect(save).toBeEnabled();

    await page.getByRole("button", { name: "罫線を選ぶ" }).click();
    await page.getByRole("menuitem", { name: "無地" }).click();

    // 本文は gzip で縮めて送る
    const posted = page.waitForRequest((r) => r.method() === "POST" && new URL(r.url()).pathname === "/api/writings");
    await save.click();
    expect((await posted).headers()["content-encoding"]).toBe("gzip");
    await expect(page).toHaveURL("/writings");
    await expect(listItem(page, "E2E の手書き")).toBeVisible();

    const [saved] = await api.writings();
    expect(saved).toMatchObject({ title: "E2E の手書き", ruling: "plain", groupId: null, updatedAt: null });
    // 書いた1画が残っている（縮めて置いた筆跡を読める）
    const detail = await api.call<{ writing: { strokes: unknown[] } }>("GET", `/writings/${saved!.id}`);
    expect(detail.writing.strokes).toHaveLength(1);

    // サムネイルの画像は紙（1200×1680）の半分の大きさ
    const thumbnail = page.getByRole("img", { name: "E2E の手書き" });
    await expect
      .poll(() => thumbnail.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]))
      .toEqual([600, 840]);
  });

  test("全部消すと保存できず、元に戻すで戻せる", async ({ authedPage: page }) => {
    await page.goto("/write");
    await page.getByLabel("タイトル").fill("消してみる");
    await drawStroke(page);
    const save = page.getByRole("button", { name: "保存" });
    await expect(save).toBeEnabled();

    await page.getByRole("button", { name: "全部消す" }).click();
    await expect(save).toBeDisabled();
    await page.getByRole("button", { name: "元に戻す" }).click();
    await expect(save).toBeEnabled();
  });

  test("開いた文章はそのまま編集でき、変えたときだけ保存できる。保存すると一覧へ戻り、更新日時が付く", async ({
    authedPage: page,
    api,
  }) => {
    const writing = await api.createWriting("直す前", { ruling: "lined" });
    await page.goto("/writings");
    await listItem(page, "直す前").click();
    await expect(page).toHaveURL(`/writings/${writing.id}`);

    const title = page.getByLabel("タイトル");
    await expect(title).toHaveValue("直す前");
    const save = page.getByRole("button", { name: "保存" });
    await expect(save).toBeDisabled();

    await title.fill("直したあと");
    await expect(save).toBeEnabled();
    // 元のタイトルに戻すと、変更なしになる
    await title.fill("直す前");
    await expect(save).toBeDisabled();

    await title.fill("直したあと");
    await drawStroke(page, 200);
    const put = page.waitForRequest((r) => r.method() === "PUT" && new URL(r.url()).pathname === `/api/writings/${writing.id}`);
    await save.click();
    expect((await put).headers()["content-encoding"]).toBe("gzip");
    await expect(page).toHaveURL("/writings");
    await expect(listItem(page, "直したあと")).toBeVisible();

    const [updated] = await api.writings();
    expect(updated).toMatchObject({ id: writing.id, title: "直したあと", ruling: "lined" });
    expect(updated!.updatedAt).not.toBeNull();
    // 前の1画（API で縮めずに送ったもの）に、書き足した1画が加わっている
    const detail = await api.call<{ writing: { strokes: unknown[] } }>("GET", `/writings/${writing.id}`);
    expect(detail.writing.strokes).toHaveLength(2);

    await listItem(page, "直したあと").click();
    await expect(page.getByText(/（更新 /)).toBeVisible();
  });

  test("一覧で右クリックしたメニューの「編集」で詳細へ移る", async ({ authedPage: page, api }) => {
    const writing = await api.createWriting("メニューから開く");
    await page.goto("/writings");
    await listItem(page, "メニューから開く").click({ button: "right" });
    await page.getByRole("menuitem", { name: "編集" }).click();
    await expect(page).toHaveURL(`/writings/${writing.id}`);
  });

  test("一覧で右クリックしたメニューの「削除」で、確かめてから消す", async ({ authedPage: page, api }) => {
    await api.createWriting("残すもの");
    await api.createWriting("消すもの");
    await page.goto("/writings");

    await listItem(page, "消すもの").click({ button: "right" });
    await page.getByRole("menuitem", { name: "削除" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("「消すもの」を削除します");

    // やめると残る
    await dialog.getByRole("button", { name: "やめる" }).click();
    await expect(listItem(page, "消すもの")).toBeVisible();

    await listItem(page, "消すもの").click({ button: "right" });
    await page.getByRole("menuitem", { name: "削除" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "削除する" }).click();
    await expect(listItem(page, "消すもの")).toHaveCount(0);
    await expect(listItem(page, "残すもの")).toBeVisible();

    expect((await api.writings()).map((w) => w.title)).toEqual(["残すもの"]);
  });

  test("カード表示とリスト表示を切り替えられ、次に開いたときも同じ表示になる", async ({ authedPage: page, api }) => {
    await api.createWriting("表示の確認");
    await page.goto("/writings");
    await expect(page.locator(".MuiCard-root")).toHaveCount(1);

    await page.getByRole("button", { name: "リストで表示" }).click();
    await expect(page.locator(".MuiCard-root")).toHaveCount(0);
    await expect(listItem(page, "表示の確認")).toBeVisible();

    await page.reload();
    await expect(page.locator(".MuiCard-root")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "リストで表示" })).toHaveAttribute("aria-pressed", "true");
  });
});
