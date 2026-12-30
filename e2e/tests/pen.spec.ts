import type { CDPSession, Page } from "@playwright/test";
import { drawStroke, expect, test, type Api } from "./fixtures";

// 端末がペンと見分けるもの・指の入力を、Chromium の CDP で送る（実機の代わり）
test.use({ hasTouch: true });

interface XY {
  x: number;
  y: number;
}

interface SavedPoint extends XY {
  p: number;
}

/** 紙の1ページ目の左上あたりから、縦に長い線の点の並び（縦に動かすとスクロールと取り合う） */
async function verticalLine(page: Page): Promise<XY[]> {
  const canvas = page.locator("canvas").first();
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw new Error("紙が見つかりません");
  const top = Math.max(box.y, 0) + 330;
  return Array.from({ length: 16 }, (_, i) => ({ x: box.x + 150, y: top + i * 20 }));
}

async function finger(cdp: CDPSession, points: XY[]): Promise<void> {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [points[0]!] });
  for (const point of points.slice(1)) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [point] });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

async function penEvent(cdp: CDPSession, type: "mousePressed" | "mouseMoved" | "mouseReleased", point: XY, force = 0) {
  await cdp.send("Input.dispatchMouseEvent", {
    type,
    ...point,
    pointerType: "pen",
    force,
    button: "left",
    buttons: type === "mouseReleased" ? 0 : 1,
    clickCount: 1,
  });
}

async function pen(cdp: CDPSession, points: XY[], force: number): Promise<void> {
  await penEvent(cdp, "mousePressed", points[0]!, force);
  for (const point of points.slice(1)) await penEvent(cdp, "mouseMoved", point, force);
  await penEvent(cdp, "mouseReleased", points[points.length - 1]!);
}

async function saveAndRead(page: Page, api: Api): Promise<{ points: SavedPoint[] }[]> {
  await page.getByLabel("タイトル").fill("ペンの確認");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page).toHaveURL("/writings");
  const [saved] = await api.writings();
  const detail = await api.call<{ writing: { strokes: { points: SavedPoint[] }[] } }>("GET", `/writings/${saved!.id}`);
  return detail.writing.strokes;
}

const fingerToggle = (page: Page) => page.getByRole("button", { name: "指で書く" });
const undoButton = (page: Page) => page.getByRole("button", { name: "元に戻す" });

test.describe("ペンと指で書く", () => {
  test("最初は指で書けずスクロールになり、「指で書く」を入れると線が途切れずに書ける", async ({
    authedPage: page,
    api,
  }) => {
    await page.goto("/write");
    const cdp = await page.context().newCDPSession(page);
    await expect(fingerToggle(page)).toHaveAttribute("aria-pressed", "false");

    const up = (await verticalLine(page)).reverse();
    await finger(cdp, up);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50);
    await expect(undoButton(page)).toBeDisabled();

    // 指を離したあとの慣性のスクロールが止まるのを待つ
    let last = -1;
    await expect
      .poll(async () => {
        const previous = last;
        last = await page.evaluate(() => window.scrollY);
        return last === previous;
      }, { intervals: [200] })
      .toBe(true);

    await fingerToggle(page).click();
    const line = await verticalLine(page);
    const before = await page.evaluate(() => window.scrollY);
    await finger(cdp, line);
    await expect(undoButton(page)).toBeEnabled();
    expect(await page.evaluate(() => window.scrollY)).toBe(before);

    const strokes = await saveAndRead(page, api);
    expect(strokes).toHaveLength(1);
    const { points } = strokes[0]!;
    // 途中でスクロールに取られず、終わりまで残っている（紙は 1200px を画面の幅に縮めているので、300px より長くなる）
    expect(points[points.length - 1]!.y - points[0]!.y).toBeGreaterThanOrEqual(295);
    expect(points.every((point) => point.p === 0.5)).toBe(true);
  });

  test("選んだ「指で書く」は、開き直しても残る", async ({ authedPage: page }) => {
    await page.goto("/write");
    await fingerToggle(page).click();
    await expect(fingerToggle(page)).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(fingerToggle(page)).toHaveAttribute("aria-pressed", "true");
  });

  test("ペンは「指で書く」を切っていても、筆圧付きで書ける", async ({ authedPage: page, api }) => {
    await page.goto("/write");
    await expect(fingerToggle(page)).toBeVisible();
    const cdp = await page.context().newCDPSession(page);
    await pen(cdp, await verticalLine(page), 0.8);

    const strokes = await saveAndRead(page, api);
    expect(strokes).toHaveLength(1);
    expect(strokes[0]!.points.length).toBeGreaterThan(10);
    expect(strokes[0]!.points[5]!.p).toBeCloseTo(0.8, 1);
  });

  test("ペンで書いている間だけ、タッチの既定の動き（スクロール）を止める", async ({ authedPage: page }) => {
    await page.goto("/write");
    await expect(fingerToggle(page)).toBeVisible();
    const cdp = await page.context().newCDPSession(page);
    const canvas = page.locator("canvas").first();
    // ペンの入力をタッチイベントとしても送るブラウザ（Android など）の代わりに、touchmove を作って送る
    const isPrevented = () =>
      canvas.evaluate((el) => {
        const event = new TouchEvent("touchmove", { bubbles: true, cancelable: true });
        el.dispatchEvent(event);
        return event.defaultPrevented;
      });

    const [start, next] = await verticalLine(page);
    expect(await isPrevented()).toBe(false);
    await penEvent(cdp, "mousePressed", start!, 0.5);
    await penEvent(cdp, "mouseMoved", next!, 0.5);
    expect(await isPrevented()).toBe(true);
    await penEvent(cdp, "mouseReleased", next!);
    expect(await isPrevented()).toBe(false);
  });

  test("指で線を引きかけていても、ペンが触れたらペンの線だけを残す", async ({ authedPage: page, api }) => {
    await page.goto("/write");
    await fingerToggle(page).click();
    const cdp = await page.context().newCDPSession(page);
    const line = await verticalLine(page);
    const palm = line.slice(0, 3).map(({ x, y }) => ({ x: x + 400, y }));

    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [palm[0]!] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [palm[2]!] });
    await pen(cdp, line, 0.8);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    // 自分で入れた「指で書く」は、ペンで書いても切れない
    await expect(fingerToggle(page)).toHaveAttribute("aria-pressed", "true");

    const strokes = await saveAndRead(page, api);
    expect(strokes).toHaveLength(1);
    expect(strokes[0]!.points[5]!.p).toBeCloseTo(0.8, 1);
  });

  test("「指で書く」を入れると、消しゴムも指で使える", async ({ authedPage: page }) => {
    await page.goto("/write");
    await fingerToggle(page).click();
    const cdp = await page.context().newCDPSession(page);
    const line = await verticalLine(page);
    const clear = page.getByRole("button", { name: "全部消す" });
    await finger(cdp, line);
    await expect(clear).toBeEnabled();
    await page.getByRole("button", { name: "消しゴム" }).click();
    await finger(cdp, line);
    await expect(clear).toBeDisabled();
  });
});

test.describe("タッチが使えない端末", () => {
  test.use({ hasTouch: false });

  test("「指で書く」を出さず、マウスで書ける", async ({ authedPage: page }) => {
    await page.goto("/write");
    await drawStroke(page);
    await expect(undoButton(page)).toBeEnabled();
    await expect(fingerToggle(page)).toHaveCount(0);
  });
});
