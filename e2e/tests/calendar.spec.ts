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
const popup = (page: Page, name: string) => page.getByRole("dialog", { name: `${name}に書いた文章` });
const showCalendar = (page: Page) => page.getByRole("button", { name: "カレンダーで表示" }).click();

test.describe("カレンダー", () => {
  test("グループとカレンダーを切り替えられ、次に開いたときも同じ表示になる", async ({ authedPage: page, api }) => {
    await api.createWriting("文章");
    await page.goto("/writings");
    const tree = page.getByRole("navigation", { name: "グループ" });
    await expect(tree).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(0);
    const layout = page.getByRole("group", { name: "表示の切り替え", exact: true });
    await expect(layout).toBeVisible();
    const before = await page.getByRole("button", { name: "カレンダーで表示" }).boundingBox();

    // 分け方の切り替えは左端、カードとリストの切り替えは右の「新規作成」の隣
    const button = (await page.getByRole("link", { name: "新規作成" }).boundingBox())!;
    const box = (await layout.boundingBox())!;
    expect(before!.x).toBeLessThan(150);
    expect(button.x - (box.x + box.width)).toBeLessThan(20);

    await showCalendar(page);
    await expect(page.getByRole("table")).toBeVisible();
    await expect(tree).toHaveCount(0);
    // カードとリストの切り替えも、文章の一覧も出さない。切り替えのボタンは動かない
    await expect(layout).toHaveCount(0);
    await expect(listItem(page, "文章")).toHaveCount(0);
    expect(await page.getByRole("button", { name: "カレンダーで表示" }).boundingBox()).toEqual(before);
    await page.reload();
    await expect(page.getByRole("table")).toBeVisible();
    await expect(page.getByRole("button", { name: "カレンダーで表示" })).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "グループで表示" }).click();
    await expect(tree).toBeVisible();
    await expect(layout).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(0);
  });

  test("作った日に朱印と件数を出し、カーソルを当てるとその日の文章の一覧が出て、選ぶと編集へ移る", async ({ authedPage: page, api }) => {
    await withDates(page, api, {
      三日の朝: "2027-03-03T00:30:00+09:00", // UTC では前の日
      三日の夜: "2027-03-03T23:30:00+09:00",
      十二日: "2027-03-12T10:00:00+09:00",
      先月: "2027-02-28T10:00:00+09:00",
    });
    await page.goto("/writings");
    await showCalendar(page);

    const table = calendar(page, "2027年3月");
    await expect(table.getByRole("button")).toHaveCount(2);
    await expect(day(page, "3月3日 2件")).toContainText("写");
    await expect(day(page, "3月3日 2件")).toContainText("2件");
    await expect(day(page, "3月12日 1件")).toBeVisible();
    await expect(table.locator("td[aria-current='date']")).toHaveText("15");
    // 3月1日は月曜
    await expect(table.locator("tbody tr").first().locator("td").nth(1)).toHaveText("1");

    const third = popup(page, "3月3日");
    await day(page, "3月3日 2件").hover();
    await expect(third.getByRole("link")).toHaveCount(2);
    await expect(third.getByRole("link", { name: "三日の朝" })).toContainText("00:30");
    await expect(third.getByRole("link", { name: "三日の夜" })).toContainText("23:30");

    // 別の日に当てると入れ替わり、離れると閉じる（真下の日は一覧に隠れるので、離れた日で見る）
    await day(page, "3月12日 1件").hover();
    await expect(popup(page, "3月12日").getByRole("link", { name: "十二日" })).toBeVisible();
    await expect(third).toHaveCount(0);
    await page.getByRole("button", { name: "前の月" }).hover();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // 一覧へカーソルを移しても閉じない
    await day(page, "3月3日 2件").hover();
    await third.getByRole("link", { name: "三日の夜" }).hover();
    await page.waitForTimeout(500);
    await third.getByRole("link", { name: "三日の夜" }).click();
    await expect(page).toHaveURL(/\/writings\/.+/);
    await expect(page.getByLabel("タイトル")).toHaveValue("三日の夜");
  });

  test("日を押すと一覧が開いたままになり、もう一度押す・外を押す・Esc で閉じる", async ({
    authedPage: page,
    api,
  }) => {
    await withDates(page, api, { 三日: "2027-03-03T10:00:00+09:00", 十二日: "2027-03-12T10:00:00+09:00" });
    await page.goto("/writings");
    await showCalendar(page);
    const third = day(page, "3月3日 1件");
    const list = popup(page, "3月3日");

    await third.click();
    await page.getByRole("link", { name: "新規作成" }).hover();
    await page.waitForTimeout(500);
    await expect(list).toBeVisible();
    await third.click();
    await expect(list).toHaveCount(0);

    await third.click();
    await day(page, "3月12日 1件").click();
    await expect(list).toHaveCount(0);
    await expect(popup(page, "3月12日")).toBeVisible();
    await page.getByRole("heading", { name: "2027年3月" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // キーボードだけでも開いて選べる
    await third.focus();
    await page.keyboard.press("Enter");
    await expect(list).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(list).toHaveCount(0);
    await expect(third).toBeFocused();
  });

  test("前の月へ移って文章を開いても、戻ると同じ月が出る。今月より先へは進めない", async ({
    authedPage: page,
    api,
  }) => {
    await withDates(page, api, { 年末: "2026-12-31T10:00:00+09:00", 今月: "2027-03-01T10:00:00+09:00" });
    await page.goto("/writings");
    await showCalendar(page);
    await expect(page.getByRole("button", { name: "次の月" })).toBeDisabled();

    const previous = page.getByRole("button", { name: "前の月" });
    await previous.click();
    await expect(calendar(page, "2027年2月").getByRole("button")).toHaveCount(0);
    await previous.click();
    await previous.click();
    await expect(calendar(page, "2026年12月")).toBeVisible();
    await day(page, "12月31日 1件").click();
    await popup(page, "12月31日").getByRole("link", { name: "年末" }).click();
    await expect(page).toHaveURL(/\/writings\/.+/);
    await expect(page.locator("canvas").first()).toBeVisible();

    await page.goBack();
    await expect(day(page, "12月31日 1件")).toBeVisible();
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
    await expect(day(page, "3月5日 2件")).toBeVisible();

    // 消すのはグループの表示で行う
    for (const left of [1, 0]) {
      await page.getByRole("button", { name: "グループで表示" }).click();
      await page.getByRole("button", { name: /^すべて/ }).click();
      await page.locator("a[href^='/writings/']:not(nav a)").first().click({ button: "right" });
      await page.getByRole("menuitem", { name: "削除" }).click();
      await page.getByRole("button", { name: "削除する" }).click();
      await expect(page.locator("a[href^='/writings/']:not(nav a)")).toHaveCount(left);
      await showCalendar(page);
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
    // 3月6日は土曜（右端）、7日は日曜（左端）
    await withDates(page, api, { 右端: "2027-03-06T10:00:00+09:00", 左端: "2027-03-07T10:00:00+09:00" });
    await page.goto("/writings");
    await showCalendar(page);
    for (const date of ["3月6日", "3月7日"]) {
      await day(page, `${date} 1件`).click();
      await expect(popup(page, date).getByRole("link")).toBeInViewport({ ratio: 1 });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
});
