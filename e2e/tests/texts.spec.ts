import { type Page } from "@playwright/test";
import { drawStroke, expect, test } from "./fixtures";

// ログインしていない人の画面なので、authedPage は使わない

const SLUG = "octobers";
const finish = (page: Page) => page.getByRole("button", { name: "書き終えた" });
const clear = (page: Page) => page.getByRole("button", { name: "全部消す" });

/** 端末に残した筆跡の画の数と、最初の画の太さ */
function savedWork(page: Page, slug = SLUG) {
  return page.evaluate((s) => {
    const work = JSON.parse(localStorage.getItem(`textWork:${s}`) ?? "null");
    return work && { strokes: work.strokes.length, width: work.strokes[0].width, finished: work.finished };
  }, slug);
}

test.describe("お試し", () => {
  test("トップの「書いてみる」から、ログインせずに今日のお手本を書く画面へ移る", async ({ page }) => {
    // 2026-12-30 の 23:30 と翌 0:30（日本時間）で、お手本が変わる
    await page.clock.setFixedTime(new Date("2026-12-30T14:30:00Z"));
    await page.goto("/");
    const start = page.getByRole("link", { name: "書いてみる" });
    const today = await start.getAttribute("href");
    await expect(page.getByRole("link", { name: "ログイン" })).toBeVisible();

    await page.clock.setFixedTime(new Date("2026-12-30T15:30:00Z"));
    await page.reload();
    await expect(start).toBeVisible();
    expect(await start.getAttribute("href")).not.toBe(today);

    await start.click();
    await expect(page).toHaveURL(/\/texts\/[a-z-]+$/);
    await expect(page.locator("canvas")).toHaveCount(1);
  });

  test("書いたものは端末に残り、開き直すと続きから書ける。サーバーには送らない", async ({ page }) => {
    const writes: string[] = [];
    page.on("request", (r) => {
      if (r.method() !== "GET" && new URL(r.url()).pathname.startsWith("/api/writings")) writes.push(r.url());
    });
    await page.goto(`/texts/${SLUG}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "I'm so glad I live in a world where there are Octobers."
    );
    await expect(finish(page)).toBeDisabled();
    await drawStroke(page);
    await expect(finish(page)).toBeEnabled();
    await page.reload();
    await expect(finish(page)).toBeEnabled();
    await drawStroke(page, 100);
    expect(await savedWork(page)).toEqual({ strokes: 2, width: 3, finished: false });

    // 元に戻す・全部消すも残す
    await page.getByRole("button", { name: "元に戻す" }).click();
    expect((await savedWork(page))?.strokes).toBe(1);
    await clear(page).click();
    expect(await savedWork(page)).toBeNull();
    expect(writes).toEqual([]);
  });

  test("書き終えると朱印を押し、書けなくなる。もう一度書くと白紙に戻る", async ({ page }) => {
    await page.goto(`/texts/${SLUG}`);
    await drawStroke(page);
    await finish(page).click();
    await expect(page.getByTestId("finished-seal")).toBeVisible();
    await expect(page.getByRole("link", { name: "次のお手本" })).toHaveAttribute("href", "/texts/looking-at-the-stars");
    await drawStroke(page, 100);
    expect(await savedWork(page)).toEqual({ strokes: 1, width: 3, finished: true });

    await page.reload();
    await expect(page.getByTestId("finished-seal")).toBeVisible();

    const again = page.getByRole("button", { name: "もう一度書く" });
    await again.click();
    await page.getByRole("button", { name: "やめる" }).click();
    expect((await savedWork(page))?.strokes).toBe(1);
    await again.click();
    await page.getByRole("button", { name: "白紙に戻す" }).click();
    await expect(page.getByTestId("finished-seal")).toHaveCount(0);
    await expect(finish(page)).toBeDisabled();
    expect(await savedWork(page)).toBeNull();
  });

  test("次のお手本へ移っても、前の筆跡を持ち越さない", async ({ page }) => {
    await page.goto(`/texts/${SLUG}`);
    await drawStroke(page);
    await finish(page).click();
    await page.getByRole("link", { name: "次のお手本" }).click();
    await expect(page).toHaveURL("/texts/looking-at-the-stars");
    await expect(finish(page)).toBeDisabled();
    expect((await savedWork(page))?.strokes).toBe(1);
  });

  test("「なぞる」を入れるとお手本を敷き、筆跡には入れない。フォントは shakyo から読む", async ({ page }) => {
    const fonts: string[] = [];
    page.on("response", (r) => {
      if (r.url().endsWith(".woff2") && r.ok()) fonts.push(new URL(r.url()).origin);
    });
    await page.goto(`/texts/${SLUG}`);
    const canvas = page.locator("canvas");
    await expect(canvas).toBeVisible();
    const pixels = () => canvas.evaluate((el: HTMLCanvasElement) => el.toDataURL());
    const before = await pixels();
    await page.getByRole("switch", { name: "なぞる" }).click();
    await expect.poll(pixels).not.toBe(before);
    expect(fonts).toEqual([new URL(page.url()).origin]);
    await expect(finish(page)).toBeDisabled();

    await page.getByRole("switch", { name: "なぞる" }).click();
    await expect.poll(pixels).toBe(before);
  });

  test("端末に残せないときは知らせ、書くのは続けられる", async ({ page }) => {
    await page.addInitScript(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith("textWork:")) throw new DOMException("full", "QuotaExceededError");
        original.call(this, key, value);
      };
    });
    await page.goto(`/texts/${SLUG}`);
    await drawStroke(page);
    await expect(page.getByText("この端末に残せませんでした")).toBeVisible();
    await drawStroke(page, 100);
    await finish(page).click();
    await expect(page.getByTestId("finished-seal")).toBeVisible();
  });

  test("一覧に10本が並び、書きかけ・書き終えたものに印が付く", async ({ page }) => {
    await page.goto("/texts/to-be");
    await drawStroke(page);
    await page.goto(`/texts/${SLUG}`);
    await drawStroke(page);
    await finish(page).click();

    await page.goto("/texts");
    const items = page.getByRole("main").getByRole("listitem");
    await expect(items).toHaveCount(10);
    await expect(items.filter({ hasText: "Octobers" })).toContainText("書き終えた");
    await expect(items.filter({ hasText: "To be, or not to be" })).toContainText("書きかけ");
    await expect(page.getByText(/^書き(かけ|終えた)$/)).toHaveCount(2);
  });

  test("ないお手本は 404", async ({ page }) => {
    expect((await page.goto("/texts/no-such-text"))?.status()).toBe(404);
  });

  test("ログインしていても開け、「一覧」から戻れる", async ({ authedPage: page }) => {
    await page.goto(`/texts/${SLUG}`);
    await expect(page.locator("canvas")).toBeVisible();
    await page.getByRole("link", { name: "一覧" }).click();
    await expect(page).toHaveURL("/writings");
  });
});

test.describe("お試しの計測", () => {
  /** 画面が送った計測と、その応答・Cookie の有無 */
  function collect(page: Page) {
    const sent: { body: Record<string, unknown>; status: number; cookie: boolean }[] = [];
    page.on("response", async (r) => {
      if (new URL(r.url()).pathname !== "/api/events") return;
      const headers = await r.request().allHeaders();
      sent.push({ body: r.request().postDataJSON(), status: r.status(), cookie: "cookie" in headers });
    });
    return sent;
  }

  test("開いた・書き始めた・書き終えたを1回ずつ送る。ログインしていても Cookie は付けない", async ({
    authedPage: page,
  }) => {
    const sent = collect(page);
    await page.goto(`/texts/${SLUG}`);
    await drawStroke(page);
    await drawStroke(page, 100);
    await finish(page).click();
    await expect.poll(() => sent.length).toBe(3);
    const common = { text: SLUG, returning: false };
    // 応答の届く順は決まらないので、並びは比べない
    expect(sent.map((s) => s.body)).toEqual(
      expect.arrayContaining([
        { event: "text_open", ...common },
        { event: "first_stroke", tool: "mouse", ...common },
        { event: "finish", tool: "mouse", ...common },
      ])
    );
    expect(sent.every((s) => s.status === 204 && !s.cookie)).toBe(true);

    // 書き終えたものを見返しただけでは送らない
    await page.reload();
    await expect(page.getByTestId("finished-seal")).toBeVisible();
    await page.waitForTimeout(300);
    expect(sent).toHaveLength(3);
  });

  test("前の日までに書いたものがあれば、また来た人として送る", async ({ page }) => {
    await page.goto("/texts/to-be");
    await drawStroke(page);
    await page.evaluate(() => {
      const work = JSON.parse(localStorage.getItem("textWork:to-be")!);
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      localStorage.setItem("textWork:to-be", JSON.stringify({ ...work, updatedAt: yesterday }));
    });
    const sent = collect(page);
    await page.goto(`/texts/${SLUG}`);
    // 前の画面で送ったものの応答が遅れて届くことがあるので、このお手本の分だけを見る
    await expect.poll(() => sent.map((s) => s.body).filter((b) => b.text === SLUG)).toEqual([{ event: "text_open", text: SLUG, returning: true }]);
  });

  test("計測を送れなくても、書き終えられる", async ({ page }) => {
    await page.route("**/api/events", (route) => route.abort());
    await page.goto(`/texts/${SLUG}`);
    await drawStroke(page);
    await finish(page).click();
    await expect(page.getByTestId("finished-seal")).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: /./ })).toHaveCount(0);
  });

  test("一覧のお手本は、すべて backend が計測を受け取れる", async ({ page, request }) => {
    await page.goto("/texts");
    const links = page.locator("main a[href^='/texts/']");
    await expect(links).toHaveCount(10);
    for (const href of await links.evaluateAll((all) => all.map((a) => a.getAttribute("href")!))) {
      const text = href.replace("/texts/", "");
      const res = await request.post("/api/events", { data: { event: "text_open", text, returning: false } });
      expect(res.status(), text).toBe(204);
    }
  });
});

test.describe("お試し（スマートフォン）", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 } });

  test("最初から指で書け、線の太さは2倍になる", async ({ page }) => {
    await page.goto(`/texts/${SLUG}`);
    await expect(page.getByRole("button", { name: "指で書く" })).toHaveAttribute("aria-pressed", "true");
    const box = (await page.locator("canvas").boundingBox())!;
    // 開いてすぐ、紙の書き始めが画面の中に見えている
    expect(box.y).toBeLessThan(400);

    const cdp = await page.context().newCDPSession(page);
    const point = (i: number) => ({ x: box.x + 60, y: box.y + 20 + i * 10 });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point(0)] });
    for (let i = 1; i <= 10; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [point(i)] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

    await expect(finish(page)).toBeEnabled();
    expect(await savedWork(page)).toEqual({ strokes: 1, width: 6, finished: false });
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
});
