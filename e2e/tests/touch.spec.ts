import type { CDPSession, Page } from "@playwright/test";
import { expect, listItem, test, treeNode } from "./fixtures";

// iPad の指の操作（長押し）を、Chromium の CDP でタッチイベントとして送る
test.use({ hasTouch: true });

async function center(page: Page, locator: ReturnType<Page["locator"]>) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("要素が見つかりません");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function touch(cdp: CDPSession, type: "touchStart" | "touchMove" | "touchEnd", point?: { x: number; y: number }) {
  await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: point ? [point] : [] });
}

test.describe("指の操作（iPad）", () => {
  test("文章を長押しして離すとメニューを出し、詳細へは移らない", async ({ authedPage: page, api }) => {
    await api.createWriting("長押しする文章");
    await page.goto("/writings");
    const cdp = await page.context().newCDPSession(page);

    const point = await center(page, listItem(page, "長押しする文章"));
    await touch(cdp, "touchStart", point);
    await page.waitForTimeout(800);
    await touch(cdp, "touchEnd");

    await expect(page.getByRole("menuitem", { name: "編集" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "削除" })).toBeVisible();
    await expect(page).toHaveURL("/writings");
  });

  test("文章を長押しして持ち上げ、グループの上まで動かして離すと、そのグループに入る", async ({
    authedPage: page,
    api,
  }) => {
    const group = await api.createGroup("詩");
    await api.createWriting("指で移す文章");
    await page.goto("/writings");
    const cdp = await page.context().newCDPSession(page);

    const from = await center(page, listItem(page, "指で移す文章"));
    const to = await center(page, treeNode(page, group.id));
    await touch(cdp, "touchStart", from);
    await page.waitForTimeout(700);
    for (let i = 1; i <= 10; i++) {
      await touch(cdp, "touchMove", { x: from.x + ((to.x - from.x) * i) / 10, y: from.y + ((to.y - from.y) * i) / 10 });
    }
    await touch(cdp, "touchEnd");

    await expect.poll(async () => (await api.writings())[0]!.groupId).toBe(group.id);
    await expect(page).toHaveURL("/writings");
    await expect(page.getByRole("menuitem", { name: "編集" })).toHaveCount(0);
  });

  test("カレンダーの日をタップすると文章の一覧が出て、タップで編集へ移る", async ({ authedPage: page, api }) => {
    const writing = await api.createWriting("カレンダーの文章");
    await page.goto("/writings");
    await page.getByRole("button", { name: "カレンダーで表示" }).tap();
    const today = page.getByRole("table").getByRole("button", { name: /1件$/ });

    await today.tap();
    const link = page.getByRole("dialog").getByRole("link", { name: "カレンダーの文章" });
    await expect(link).toBeVisible();
    await today.tap();
    await expect(link).toHaveCount(0);

    await today.tap();
    await link.tap();
    await expect(page).toHaveURL(`/writings/${writing.id}`);
  });

  test("短くタップすると詳細へ移る", async ({ authedPage: page, api }) => {
    const writing = await api.createWriting("タップする文章");
    await page.goto("/writings");
    await listItem(page, "タップする文章").tap();
    await expect(page).toHaveURL(`/writings/${writing.id}`);
  });
});
