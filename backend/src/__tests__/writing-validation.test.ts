import { describe, expect, test } from "vitest";
import {
  MAX_CANVAS_SIZE,
  MAX_IMAGE_BYTES,
  MAX_PAGES,
  MAX_STROKES,
  MAX_TITLE_LENGTH,
  MAX_TOTAL_POINTS,
  isValidWritingId,
  parsePngBase64,
  validateWritingInput,
} from "../config/writing-validation.js";
import { PNG_BASE64, validWritingBody } from "./helpers/fixtures.js";

function expectError(body: unknown) {
  const result = validateWritingInput(body);
  expect(result.ok).toBe(false);
  return result.ok ? "" : result.error;
}

describe("validateWritingInput", () => {
  test("正しい入力を受け付ける", () => {
    const result = validateWritingInput(validWritingBody());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.title).toBe("練習 1");
    expect(result.value.width).toBe(800);
    expect(result.value.strokes).toHaveLength(1);
    expect(result.value.image[0]).toBe(0x89);
  });

  test("知らない項目（以前のお手本の英文 text など）は無視する", () => {
    const result = validateWritingInput(validWritingBody({ text: "The quick brown fox" }));
    expect(result.ok).toBe(true);
    expect(result.ok && result.value).not.toHaveProperty("text");
  });

  test("タイトルがない・空・空白だけなら断る", () => {
    for (const title of [undefined, null, "", "   "]) {
      expect(expectError(validWritingBody({ title }))).toBe("タイトルを入力してください");
    }
  });

  test("タイトルが文字列でなければ断る", () => {
    expect(expectError(validWritingBody({ title: 123 }))).toBe("タイトルを入力してください");
  });

  test("タイトルの前後の空白を取る", () => {
    const result = validateWritingInput(validWritingBody({ title: "  Hello  " }));
    expect(result.ok && result.value.title).toBe("Hello");
  });

  test("タイトルは上限の文字数まで（前後の空白は数えない）", () => {
    expect(validateWritingInput(validWritingBody({ title: "a".repeat(MAX_TITLE_LENGTH) })).ok).toBe(true);
    expect(
      validateWritingInput(validWritingBody({ title: ` ${"a".repeat(MAX_TITLE_LENGTH)} ` })).ok
    ).toBe(true);
    expect(expectError(validWritingBody({ title: "a".repeat(MAX_TITLE_LENGTH + 1) }))).toBe(
      `タイトルは${MAX_TITLE_LENGTH}文字以内にしてください`
    );
  });

  test("大きさは1以上の整数で、上限まで", () => {
    for (const width of [0, -1, 1.5, "800", MAX_CANVAS_SIZE + 1, undefined]) {
      expectError(validWritingBody({ width }));
    }
    expectError(validWritingBody({ height: 0 }));
    expect(validateWritingInput(validWritingBody({ width: MAX_CANVAS_SIZE })).ok).toBe(true);
  });

  test("1ページの高さは1以上の整数で、上限まで", () => {
    for (const pageHeight of [0, -1, 1.5, "400", MAX_CANVAS_SIZE + 1, undefined]) {
      expectError(validWritingBody({ pageHeight }));
    }
    const result = validateWritingInput(
      validWritingBody({ pageHeight: MAX_CANVAS_SIZE, height: MAX_CANVAS_SIZE })
    );
    expect(result.ok).toBe(true);
  });

  test("高さは1ページの高さの倍数で、ページ数を受け取れる", () => {
    const result = validateWritingInput(validWritingBody({ pageHeight: 400, height: 1200 }));
    expect(result.ok && result.value).toMatchObject({ height: 1200, pageHeight: 400 });
    expectError(validWritingBody({ pageHeight: 400, height: 1000 }));
    expectError(validWritingBody({ pageHeight: 400, height: 1.5 }));
  });

  test("ページは上限まで", () => {
    expect(
      validateWritingInput(validWritingBody({ pageHeight: 100, height: 100 * MAX_PAGES })).ok
    ).toBe(true);
    expect(expectError(validWritingBody({ pageHeight: 100, height: 100 * (MAX_PAGES + 1) }))).toBe(
      `ページは${MAX_PAGES}ページまでにしてください`
    );
  });

  test("何も書かれていなければ断る", () => {
    expect(expectError(validWritingBody({ strokes: [] }))).toBe("何も書かれていません");
  });

  test("筆跡の形がおかしければ断る", () => {
    const point = { x: 1, y: 1, t: 0, p: 0.5 };
    const bad = [
      "x",
      [[]],
      [["x"]],
      [[{ ...point, x: "1" }]],
      [[{ ...point, y: Number.NaN }]],
      [[{ ...point, t: -1 }]],
      [[{ ...point, p: 1.5 }]],
      [[{ x: 1, y: 1, t: 0 }]],
    ];
    for (const strokes of bad) expectError(validWritingBody({ strokes }));
  });

  test("点に余計な属性があっても保存しない", () => {
    const result = validateWritingInput(
      validWritingBody({ strokes: [[{ x: 1, y: 2, t: 0, p: 0.5, extra: "x" }]] })
    );
    expect(result.ok && result.value.strokes).toEqual([[{ x: 1, y: 2, t: 0, p: 0.5 }]]);
  });

  test("画数が多すぎれば断る", () => {
    const stroke = [{ x: 1, y: 1, t: 0, p: 0.5 }];
    expect(expectError(validWritingBody({ strokes: Array(MAX_STROKES + 1).fill(stroke) }))).toBe(
      "画数が多すぎます"
    );
  });

  test("点が多すぎれば断る", () => {
    const stroke = Array(MAX_TOTAL_POINTS / 2 + 1).fill({ x: 1, y: 1, t: 0, p: 0.5 });
    expect(expectError(validWritingBody({ strokes: [stroke, stroke] }))).toBe("筆跡が長すぎます");
  });

  test("オブジェクトでなければ断る", () => {
    expectError(null);
    expectError("x");
  });
});

describe("parsePngBase64", () => {
  test("data URL でも受け付ける", () => {
    expect(parsePngBase64(`data:image/png;base64,${PNG_BASE64}`).ok).toBe(true);
  });

  test("PNG でなければ断る", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0]).toString("base64");
    expect(parsePngBase64(jpeg).ok).toBe(false);
  });

  test("base64 でなければ断る", () => {
    expect(parsePngBase64("not base64!").ok).toBe(false);
    expect(parsePngBase64(undefined).ok).toBe(false);
  });

  test("大きすぎれば断る", () => {
    const big = "A".repeat(Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 4);
    const result = parsePngBase64(big);
    expect(!result.ok && result.error).toBe("画像が大きすぎます");
  });
});

describe("isValidWritingId", () => {
  test("ULID だけを受け付ける", () => {
    expect(isValidWritingId("01JFZ8Y8Q2C3D4E5F6G7H8J9K0")).toBe(true);
    expect(isValidWritingId("01jfz8y8q2c3d4e5f6g7h8j9k0")).toBe(false);
    expect(isValidWritingId("../../etc")).toBe(false);
    expect(isValidWritingId("01JFZ8Y8Q2C3D4E5F6G7H8J9KU")).toBe(false);
  });
});
