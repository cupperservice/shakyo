import type { Page } from "@playwright/test";
import { drawStroke, expect, listItem, test, type Api } from "./fixtures";

// 日の区切りを確かめるので、時間帯を決めておく
test.use({ timezoneId: "Asia/Tokyo" });

const NOW = new Date("2027-03-15T12:00:00+09:00");

/** 今日を 2027-03-15 にし、API で入れた文章の作成日時を、タイトルごとに決めたものに変えて返す */
async function withDates(
  page: Page,
  api: Api,
  dates: Record<string, string>,
  groupIds: Record<string, string> = {}
): Promise<void> {
  await page.clock.setFixedTime(NOW);
  for (const title of Object.keys(dates)) await api.createWriting(title, { groupId: groupIds[title] });
  await page.route("**/api/writings", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const response = await route.fetch();
    const body = (await response.json()) as { writings: { title: string; createdAt: string }[] };
    for (const w of body.writings) w.createdAt = dates[w.title] ?? w.createdAt;
    await route.fulfill({ response, json: body });
  });
}

const calendar = (page: Page, name: string) => page.getByRole("table", { name: `${name}のカレンダー` });
const day = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const showCalendar = (page: Page) => page.getByRole("button", { name: "カレンダーで表示" }).click();

test.describe("カレンダー", () => {
  test("グループとカレンダーを切り替えられ、次に開いたときも同じ表示になる", async ({ authedPage: page, api }) => {
    await api.createWriting("文章");
    await page.goto("/writings");
    const tree = page.getByRole("navigation", { name: "グループ" });
    await expect(tree).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(0);

    await showCalendar(page);
    await expect(page.getByRole("table")).toBeVisible();
    await expect(tree).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("table")).toBeVisible();
    await expect(page.getByRole("button", { name: "カレンダーで表示" })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "グループで表示" }).click();
    await expect(tree).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(0);
  });

  test("作った日に朱印と件数を出し、日を押すとその日の文章だけを並べる", async ({ authedPage: page, api }) => {
    await withDates(page, api, {
      三日の朝: "2027-03-03T00:30:00+09:00", // UTC では前の日
      三日の夜: "2027-03-03T23:30:00+09:00",
      十日: "2027-03-10T10:00:00+09:00",
      先月: "2027-02-28T10:00:00+09:00",
    });
    await page.goto("/writings");
    await showCalendar(page);

    const table = calendar(page, "2027年3月");
    await expect(table.getByRole("button")).toHaveCount(2);
    await expect(day(page, "3月3日 2件")).toContainText("写");
    await expect(day(page, "3月3日 2件")).toContainText("2件");
    await expect(day(page, "3月10日 1件")).toBeVisible();
    await expect(table.locator("td[aria-current='date']")).toHaveText("15");
    // 3月1日は月曜
    await expect(table.locator("tbody tr").first().locator("td").nth(1)).toHaveText("1");

    // 日を選ばなければ、その月の全部
    await expect(page.getByText("3月に書いた文章 3件")).toBeVisible();
    await expect(listItem(page, "先月")).toHaveCount(0);

    await day(page, "3月3日 2件").click();
    await expect(page.getByText("3月3日に書いた文章 2件")).toBeVisible();
    await expect(listItem(page, "三日の朝")).toBeVisible();
    await expect(listItem(page, "三日の夜")).toBeVisible();
    await expect(listItem(page, "十日")).toHaveCount(0);

    // もう一度押すと、月全体に戻る
    await day(page, "3月3日 2件").click();
    await expect(listItem(page, "十日")).toBeVisible();
  });

  test("前の月へ移って文章を開いても、戻ると同じ月と日が出る。今月より先へは進めない", async ({
    authedPage: page,
    api,
  }) => {
    await withDates(page, api, { 年末: "2026-12-31T10:00:00+09:00", 今月: "2027-03-01T10:00:00+09:00" });
    await page.goto("/writings");
    await showCalendar(page);
    await expect(page.getByRole("button", { name: "次の月" })).toBeDisabled();

    const previous = page.getByRole("button", { name: "前の月" });
    await previous.click();
    await expect(page.getByText("2月に書いた文章はありません")).toBeVisible();
    await previous.click();
    await previous.click();
    await expect(calendar(page, "2026年12月")).toBeVisible();
    await day(page, "12月31日 1件").click();
    await listItem(page, "年末").click();
    await expect(page).toHaveURL(/\/writings\/.+/);
    await expect(page.locator("canvas").first()).toBeVisible();

    await page.goBack();
    await expect(day(page, "12月31日 1件")).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "今月" }).click();
    await expect(calendar(page, "2027年3月")).toBeVisible();
  });

  test("グループに関わらず数え、消すと件数が減って朱印も消える", async ({ authedPage: page, api }) => {
    const group = await api.createGroup("詩");
    await withDates(
      page,
      api,
      { 未分類の文章: "2027-03-05T10:00:00+09:00", 詩の文章: "2027-03-05T11:00:00+09:00" },
      { 詩の文章: group.id }
    );
    await page.goto("/writings");
    await page.locator(`[data-drop-target='${group.id}']`).click();
    await showCalendar(page);
    await day(page, "3月5日 2件").click();
    await page.getByRole("button", { name: "リストで表示" }).click();

    for (const left of [1, 0]) {
      await page.locator("a[href^='/writings/']").first().click({ button: "right" });
      await page.getByRole("menuitem", { name: "削除" }).click();
      await page.getByRole("button", { name: "削除する" }).click();
      if (left > 0) await expect(day(page, `3月5日 ${left}件`)).toBeVisible();
    }
    await expect(page.getByText("まだ何も書いていません")).toBeVisible();
    await expect(page.getByRole("table").getByRole("button")).toHaveCount(0);
  });

  test("カレンダーから新規作成すると未分類で保存し、戻ると今日に朱印が付いている", async ({
    authedPage: page,
    api,
  }) => {
    const group = await api.createGroup("詩");
    await page.goto("/writings");
    await page.locator(`[data-drop-target='${group.id}']`).click();
    await showCalendar(page);
    await page.getByRole("button", { name: "前の月" }).click();

    await page.getByRole("link", { name: "新規作成" }).click();
    await page.getByLabel("タイトル").fill("今日の文章");
    await drawStroke(page);
    await page.getByRole("button", { name: "保存" }).click();

    await expect(page).toHaveURL("/writings");
    await expect(page.locator("td[aria-current='date']").getByRole("button", { name: /1件$/ })).toBeVisible();
    expect((await api.writings())[0]).toMatchObject({ title: "今日の文章", groupId: null });
  });

  test("スマートフォンの幅でも、横にはみ出さない", async ({ authedPage: page, api }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await withDates(page, api, { 三日: "2027-03-03T10:00:00+09:00" });
    await page.goto("/writings");
    await showCalendar(page);
    await expect(day(page, "3月3日 1件")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
});
