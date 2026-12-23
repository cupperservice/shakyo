import { describe, expect, test } from "vitest";
import {
  MAX_CANVAS_SIZE,
  MAX_IMAGE_BYTES,
  MAX_PAGES,
  MAX_STROKE_WIDTH,
  MIN_STROKE_WIDTH,
  MAX_STROKES,
  MAX_TITLE_LENGTH,
  MAX_TOTAL_POINTS,
  isValidWritingId,
  normalizeStoredStroke,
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

  test("罫線（four-line・lined・plain）を受け付ける", () => {
    for (const ruling of ["four-line", "lined", "plain"]) {
      const result = validateWritingInput(validWritingBody({ ruling }));
      expect(result.ok && result.value.ruling).toBe(ruling);
    }
  });

  test("罫線を送ってこなければ（罫線を選べるようにする前の画面）、4線にする", () => {
    const result = validateWritingInput(validWritingBody({ ruling: undefined }));
    expect(result.ok && result.value.ruling).toBe("four-line");
  });

  test("知らない罫線なら断る", () => {
    for (const ruling of ["grid", "", null, 1]) {
      expect(expectError(validWritingBody({ ruling }))).toBe("罫線が正しくありません");
    }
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
    const stroke = (points: unknown[]) => ({ color: "#000000", width: 3, points });
    const bad = [
      "x",
      ["x"],
      [stroke([])],
      [stroke(["x"])],
      [stroke([{ ...point, x: "1" }])],
      [stroke([{ ...point, y: Number.NaN }])],
      [stroke([{ ...point, t: -1 }])],
      [stroke([{ ...point, p: 1.5 }])],
      [stroke([{ x: 1, y: 1, t: 0 }])],
      [{ color: "#000000", width: 3 }],
      [{ color: "#000000", width: 3, points: "x" }],
    ];
    for (const strokes of bad) expect(expectError(validWritingBody({ strokes }))).toBe("筆跡の形式が正しくありません");
  });

  test("画ごとの色と太さを受け取る（色は小文字にそろえる）", () => {
    const points = [{ x: 1, y: 2, t: 0, p: 0.5 }];
    const result = validateWritingInput(
      validWritingBody({ strokes: [{ color: "#D32F2F", width: 1.5, points }] })
    );
    expect(result.ok && result.value.strokes).toEqual([{ color: "#d32f2f", width: 1.5, points }]);
  });

  test("色は # と16進6桁", () => {
    const points = [{ x: 1, y: 2, t: 0, p: 0.5 }];
    for (const color of ["#fff", "red", "#12345g", "1565c0", 0x1565c0, undefined]) {
      expectError(validWritingBody({ strokes: [{ color, width: 3, points }] }));
    }
  });

  test("太さは下限から上限まで", () => {
    const points = [{ x: 1, y: 2, t: 0, p: 0.5 }];
    for (const width of [MIN_STROKE_WIDTH, MAX_STROKE_WIDTH]) {
      expect(validateWritingInput(validWritingBody({ strokes: [{ color: "#000000", width, points }] })).ok).toBe(true);
    }
    for (const width of [MIN_STROKE_WIDTH - 0.1, MAX_STROKE_WIDTH + 0.1, "3", Number.NaN, undefined]) {
      expectError(validWritingBody({ strokes: [{ color: "#000000", width, points }] }));
    }
  });

  test("点の配列だけの古い形も受け付け、黒・中のペンにする", () => {
    const points = [{ x: 1, y: 2, t: 0, p: 0.5 }];
    const result = validateWritingInput(validWritingBody({ strokes: [points] }));
    expect(result.ok && result.value.strokes).toEqual([{ color: "#1a1a1a", width: 3, points }]);
  });

  test("画や点に余計な属性があっても保存しない", () => {
    const result = validateWritingInput(
      validWritingBody({
        strokes: [{ color: "#000000", width: 3, extra: 1, points: [{ x: 1, y: 2, t: 0, p: 0.5, extra: "x" }] }],
      })
    );
    expect(result.ok && result.value.strokes).toEqual([
      { color: "#000000", width: 3, points: [{ x: 1, y: 2, t: 0, p: 0.5 }] },
    ]);
  });

  test("画数が多すぎれば断る", () => {
    const stroke = { color: "#000000", width: 3, points: [{ x: 1, y: 1, t: 0, p: 0.5 }] };
    expect(expectError(validWritingBody({ strokes: Array(MAX_STROKES + 1).fill(stroke) }))).toBe(
      "画数が多すぎます"
    );
  });

  test("点が多すぎれば断る", () => {
    const points = Array(MAX_TOTAL_POINTS / 2 + 1).fill({ x: 1, y: 1, t: 0, p: 0.5 });
    const stroke = { color: "#000000", width: 3, points };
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

describe("normalizeStoredStroke", () => {
  test("点の配列だけの古い形を、黒・中のペンにする", () => {
    const points = [{ x: 1, y: 2, t: 0, p: 0.5 }];
    expect(normalizeStoredStroke(points)).toEqual({ color: "#1a1a1a", width: 3, points });
  });

  test("いまの形はそのまま返す", () => {
    const stroke = { color: "#1565c0", width: 6, points: [{ x: 1, y: 2, t: 0, p: 0.5 }] };
    expect(normalizeStoredStroke(stroke)).toEqual(stroke);
  });
});
