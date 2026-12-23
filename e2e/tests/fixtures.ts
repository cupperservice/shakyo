import { test as base, expect, type Page } from "@playwright/test";
import { E2E_EMAIL, PASSWORD } from "./users";

const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:8080";

// 1x1 の PNG（API で手書きを入れるときの画像）
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export interface WritingSummary {
  id: string;
  title: string | null;
  ruling: string;
  groupId: string | null;
  createdAt: string;
  updatedAt: string | null;
}

export interface Group {
  id: string;
  name: string;
}

/** backend の /auth/login でトークンを取る */
export async function login(email = E2E_EMAIL, password = PASSWORD): Promise<Tokens> {
  const res = await fetch(`${BACKEND_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`ログインできませんでした: ${res.status} ${await res.text()}`);
  return (await res.json()) as Tokens;
}

/** テスト用の利用者として backend の API を呼ぶ */
export class Api {
  constructor(private readonly token: string) {}

  async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${BACKEND_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        ...(body !== undefined && { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
    return (res.status === 204 ? undefined : await res.json()) as T;
  }

  async writings(): Promise<WritingSummary[]> {
    return (await this.call<{ writings: WritingSummary[] }>("GET", "/writings")).writings;
  }

  async groups(): Promise<Group[]> {
    return (await this.call<{ groups: Group[] }>("GET", "/groups")).groups;
  }

  /** 1画だけの手書きを入れる */
  async createWriting(title: string, extra: { groupId?: string; ruling?: string } = {}): Promise<WritingSummary> {
    return (
      await this.call<{ writing: WritingSummary }>("POST", "/writings", {
        title,
        width: 1200,
        height: 1680,
        pageHeight: 1680,
        ruling: extra.ruling ?? "four-line",
        groupId: extra.groupId ?? null,
        strokes: [
          {
            color: "#1a1a1a",
            width: 3,
            points: [
              { x: 100, y: 150, t: 0, p: 0.5 },
              { x: 400, y: 200, t: 100, p: 0.5 },
            ],
          },
        ],
        image: PNG_BASE64,
      })
    ).writing;
  }

  async createGroup(name: string): Promise<Group> {
    return (await this.call<{ group: Group }>("POST", "/groups", { name })).group;
  }

  /** テスト用の利用者の手書きとグループを、すべて消す */
  async reset(): Promise<void> {
    for (const w of await this.writings()) await this.call("DELETE", `/writings/${w.id}`);
    for (const g of await this.groups()) await this.call("DELETE", `/groups/${g.id}`);
  }
}

/**
 * ログインした状態のページを用意する。トークンは sessionStorage に置く（client と同じ）。
 * 各テストの前に、テスト用の利用者の手書きとグループを消し、一覧の表示の設定を初めの状態にする
 */
export const test = base.extend<{ api: Api; authedPage: Page }>({
  api: async ({}, use) => {
    const tokens = await login();
    const api = new Api(tokens.accessToken);
    await api.reset();
    await use(api);
  },
  authedPage: async ({ page, api }, use) => {
    void api; // api の準備（データの片付け）を先に済ませる
    const tokens = await login();
    await page.addInitScript((t) => {
      if (!sessionStorage.getItem("accessToken")) {
        sessionStorage.setItem("accessToken", t.accessToken);
        sessionStorage.setItem("refreshToken", t.refreshToken);
        localStorage.setItem("colorMode", "light");
        localStorage.setItem("writingListView", "card");
        localStorage.setItem("writingListGroup", "all");
      }
    }, tokens);
    await use(page);
  },
});

/** 書く画面の紙（1ページ目）に、マウスで1画書く */
export async function drawStroke(page: Page, offsetY = 0): Promise<void> {
  const canvas = page.locator("canvas").first();
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw new Error("紙が見つかりません");
  const x = box.x + 80;
  const y = box.y + 120 + offsetY;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(x + i * 20, y + Math.sin(i) * 10);
  await page.mouse.up();
}

/** 一覧の右側（カード・行）の、タイトルの文章 */
export function listItem(page: Page, title: string) {
  return page.locator("a[href^='/writings/']:not(nav a)").filter({ hasText: title }).first();
}

/** 一覧の左のツリーの行。グループは ID、未分類は "none" */
export function treeNode(page: Page, dropTarget: string) {
  return page.locator(`[data-drop-target='${dropTarget}']`);
}

/** 要素から要素へ、マウスで引きずる */
export async function mouseDrag(page: Page, from: { boundingBox(): Promise<{ x: number; y: number; width: number; height: number } | null> }, to: typeof from): Promise<void> {
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  if (!a || !b) throw new Error("引きずる要素が見つかりません");
  const start = { x: a.x + a.width / 2, y: a.y + a.height / 2 };
  const end = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  // 人が動かすように、少しずつ間を置いて動かす（引きずり始めと置き場所の判定は、ポインターの動きごとに行う）
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(start.x + ((end.x - start.x) * i) / 10, start.y + ((end.y - start.y) * i) / 10);
    await page.waitForTimeout(20);
  }
  await page.mouse.up();
}

export { expect };
