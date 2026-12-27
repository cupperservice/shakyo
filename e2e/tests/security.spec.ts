import { test, expect, SESSION_COOKIE, login } from "./fixtures";

/** CSP の指令を、名前から値への表にする */
function directives(csp: string): Map<string, string> {
  return new Map(
    csp
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [name, ...values] = part.split(/\s+/);
        return [name, values.join(" ")] as const;
      }),
  );
}

test.describe("セキュリティのヘッダー", () => {
  test("画面に CSP と保護のヘッダーを付け、nonce は要求ごとに変える", async ({ request }) => {
    const first = await request.get("/");
    expect(first.status()).toBe(200);
    const headers = first.headers();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("same-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["x-powered-by"]).toBeUndefined();

    const csp = directives(headers["content-security-policy"] ?? "");
    const scriptSrc = csp.get("script-src") ?? "";
    expect(scriptSrc).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
    expect(scriptSrc).toContain("'strict-dynamic'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(csp.get("frame-ancestors")).toBe("'none'");
    expect(csp.get("object-src")).toBe("'none'");
    expect(csp.get("base-uri")).toBe("'self'");

    // HTML のスクリプトに、ヘッダーと同じ nonce が付いている
    const nonce = scriptSrc.match(/'nonce-([^']+)'/)?.[1];
    expect(await first.text()).toContain(`nonce="${nonce}"`);

    const second = await request.get("/");
    const secondNonce = (second.headers()["content-security-policy"] ?? "").match(/'nonce-([^']+)'/)?.[1];
    expect(secondNonce).toBeTruthy();
    expect(secondNonce).not.toBe(nonce);
  });

  test("API の中継の応答にも保護のヘッダーを付け、CSP は付けない", async ({ request }) => {
    // ログインせずに呼ぶので backend は 401 を返す（中継した応答に付くかを見る）
    const res = await request.get("/api/writings");
    expect(res.status()).toBe(401);
    const headers = res.headers();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["content-security-policy"]).toBeUndefined();
  });

  test("CSP の下でも一覧が動き、手書きの画像を表示する", async ({ authedPage: page, api }) => {
    await api.createWriting("画像の確認");

    // CSP で止められたものを集める
    const violations: string[] = [];
    page.on("console", (message) => {
      if (message.text().includes("Content Security Policy")) violations.push(message.text());
    });
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (event) => {
        console.error(`Content Security Policy violation: ${event.violatedDirective} ${event.blockedURI}`);
      });
    });

    await page.goto("/writings");
    // 一覧はスクリプトが API から読んで出すので、出ればスクリプトは動いている
    const image = page.getByRole("img", { name: "画像の確認" });
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

    // 書く画面（キャンバス）も開ける
    await page.goto("/write");
    await expect(page.locator("canvas").first()).toBeVisible();

    expect(violations).toEqual([]);
  });
});

test.describe("CSRF", () => {
  test("別のサイト（Origin）からの書き込みは、Cookie が付いていても中継せずに 403", async ({ request, api }) => {
    const cookie = `${SESSION_COOKIE}=${await login()}`;

    const crossOrigin = await request.post("/api/groups", {
      headers: { Cookie: cookie, Origin: "https://evil.example" },
      data: { name: "別のサイトから" },
    });
    // Origin を付けないブラウザでも、別のサイトからの要求だと分かれば断る
    const crossSite = await request.delete("/api/groups/any", {
      headers: { Cookie: cookie, "Sec-Fetch-Site": "cross-site" },
    });

    expect(crossOrigin.status()).toBe(403);
    expect(crossSite.status()).toBe(403);
    expect(await api.groups()).toEqual([]);
  });

  test("同じサイトからの書き込みは通す", async ({ request, baseURL, api }) => {
    void api; // 作ったグループを次のテストに残さないよう、先に片付けを済ませる
    const cookie = `${SESSION_COOKIE}=${await login()}`;

    const res = await request.post("/api/groups", {
      headers: { Cookie: cookie, Origin: new URL(baseURL!).origin },
      data: { name: "同じサイトから" },
    });

    expect(res.status()).toBe(201);
  });

  test("読み出し（GET）は Origin を確かめない", async ({ request }) => {
    const res = await request.get("/api/writings", {
      headers: { Cookie: `${SESSION_COOKIE}=${await login()}`, Origin: "https://evil.example" },
    });

    expect(res.status()).toBe(200);
  });
});
