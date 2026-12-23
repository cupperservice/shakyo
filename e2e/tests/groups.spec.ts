import { drawStroke, expect, listItem, mouseDrag, test, treeNode } from "./fixtures";

test.describe("グループ", () => {
  test("ツリーからグループを作ると、名前順に並ぶ", async ({ authedPage: page, api }) => {
    await page.goto("/writings");
    const nav = page.getByRole("navigation", { name: "グループ" });
    await expect(nav.getByText("すべて")).toBeVisible();
    await expect(nav.getByText("未分類")).toBeVisible();

    for (const name of ["物語", "詩"]) {
      await page.getByRole("button", { name: "グループを作る" }).click();
      await page.getByLabel("グループの名前").fill(name);
      await page.getByLabel("グループの名前").press("Enter");
      await expect(nav.getByText(name)).toBeVisible();
    }
    const expected = ["物語", "詩"].sort((a, b) => a.localeCompare(b, "ja"));
    expect((await api.groups()).map((g) => g.name)).toEqual(expected);

    // Esc でやめると作らない
    await page.getByRole("button", { name: "グループを作る" }).click();
    await page.getByLabel("グループの名前").fill("作らない");
    await page.getByLabel("グループの名前").press("Escape");
    await expect(nav.getByText("作らない")).toHaveCount(0);
    expect(await api.groups()).toHaveLength(2);
  });

  test("グループを選ぶと、そのグループの文章だけを出す。選んだものは次に開いたときも同じ", async ({
    authedPage: page,
    api,
  }) => {
    const poems = await api.createGroup("詩");
    await api.createWriting("詩の文章", { groupId: poems.id });
    await api.createWriting("未分類の文章");
    await page.goto("/writings");

    await treeNode(page, poems.id).click();
    await expect(listItem(page, "詩の文章")).toBeVisible();
    await expect(listItem(page, "未分類の文章")).toHaveCount(0);

    await page.reload();
    await expect(listItem(page, "詩の文章")).toBeVisible();
    await expect(listItem(page, "未分類の文章")).toHaveCount(0);

    await treeNode(page, "none").click();
    await expect(listItem(page, "未分類の文章")).toBeVisible();
    await expect(listItem(page, "詩の文章")).toHaveCount(0);

    await page.getByRole("navigation", { name: "グループ" }).getByText("すべて").click();
    await expect(listItem(page, "詩の文章")).toBeVisible();
    await expect(listItem(page, "未分類の文章")).toBeVisible();
  });

  test("グループを開くと、中の文章のタイトルが並ぶ", async ({ authedPage: page, api }) => {
    const poems = await api.createGroup("詩");
    await api.createWriting("中の文章", { groupId: poems.id });
    await page.goto("/writings");
    const nav = page.getByRole("navigation", { name: "グループ" });

    await expect(nav.getByText("中の文章")).toHaveCount(0);
    await page.getByRole("button", { name: "詩を開く", exact: true }).click();
    await expect(nav.getByText("中の文章")).toBeVisible();
    await page.getByRole("button", { name: "詩を閉じる", exact: true }).click();
    await expect(nav.getByText("中の文章")).toHaveCount(0);
  });

  test("文章をマウスで引きずってグループに入れ、ツリーの中から未分類へ戻せる。更新日時は変わらない", async ({
    authedPage: page,
    api,
  }) => {
    const poems = await api.createGroup("詩");
    const writing = await api.createWriting("移す文章");
    await page.goto("/writings");

    await mouseDrag(page, listItem(page, "移す文章"), treeNode(page, poems.id));
    await expect(treeNode(page, poems.id)).toContainText("1");
    await expect(page).toHaveURL("/writings");
    await expect.poll(async () => (await api.writings())[0]!.groupId).toBe(poems.id);

    await page.getByRole("button", { name: "詩を開く", exact: true }).click();
    const leaf = page.getByRole("navigation", { name: "グループ" }).getByRole("link", { name: "移す文章" });
    await expect(leaf).toBeVisible();
    // 開く動き（Collapse）が終わってから位置を測る
    await page.waitForTimeout(400);
    await mouseDrag(page, leaf, treeNode(page, "none"));
    await expect.poll(async () => (await api.writings())[0]!.groupId).toBeNull();
    expect((await api.writings())[0]).toMatchObject({ id: writing.id, updatedAt: null });
  });

  test("グループのメニューで名前を変えられる", async ({ authedPage: page, api }) => {
    const group = await api.createGroup("詩");
    await page.goto("/writings");

    await treeNode(page, group.id).click({ button: "right" });
    await page.getByRole("menuitem", { name: "名前を変える" }).click();
    const field = page.getByLabel("グループの名前");
    await expect(field).toBeFocused();
    await field.fill("英詩");
    await field.press("Enter");

    await expect(treeNode(page, group.id)).toContainText("英詩");
    expect((await api.groups())[0]!.name).toBe("英詩");
  });

  test("グループを削除すると、中の文章は未分類に戻る", async ({ authedPage: page, api }) => {
    const group = await api.createGroup("詩");
    await api.createWriting("中の文章", { groupId: group.id });
    await page.goto("/writings");
    await treeNode(page, group.id).click();

    await treeNode(page, group.id).click({ button: "right" });
    await page.getByRole("menuitem", { name: "削除" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("グループ「詩」を削除します");
    await dialog.getByRole("button", { name: "削除する" }).click();

    await expect(treeNode(page, group.id)).toHaveCount(0);
    // 選んでいたグループがなくなったので、すべてを出す
    await expect(listItem(page, "中の文章")).toBeVisible();
    expect(await api.groups()).toHaveLength(0);
    expect((await api.writings())[0]!.groupId).toBeNull();
  });

  test("グループを選んで「新規作成」すると、そのグループに保存する", async ({ authedPage: page, api }) => {
    const group = await api.createGroup("詩");
    await page.goto("/writings");
    await treeNode(page, group.id).click();

    await page.getByRole("link", { name: "新規作成" }).click();
    await expect(page.getByText("グループ「詩」に保存します")).toBeVisible();
    await page.getByLabel("タイトル").fill("グループに書く");
    await drawStroke(page);
    await page.getByRole("button", { name: "保存" }).click();

    await expect(page).toHaveURL("/writings");
    await expect(listItem(page, "グループに書く")).toBeVisible();
    expect((await api.writings())[0]).toMatchObject({ title: "グループに書く", groupId: group.id });
  });

  test("グループのメニューの「新規作成」で、そのグループに保存する書く画面へ移る", async ({ authedPage: page, api }) => {
    const group = await api.createGroup("詩");
    await page.goto("/writings");

    await treeNode(page, group.id).click({ button: "right" });
    await page.getByRole("menuitem", { name: "新規作成" }).click();
    await expect(page).toHaveURL(`/write?group=${group.id}`);
    await expect(page.getByText("グループ「詩」に保存します")).toBeVisible();
  });

  test("「すべて」を選んで「新規作成」すると、未分類で保存する", async ({ authedPage: page }) => {
    await page.goto("/writings");
    await page.getByRole("link", { name: "新規作成" }).click();
    await expect(page).toHaveURL("/write");
    await expect(page.getByText(/に保存します/)).toHaveCount(0);
  });
});
