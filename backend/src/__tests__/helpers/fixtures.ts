// 1x1 の PNG
export const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

export function validWritingBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    title: "練習 1",
    width: 800,
    height: 400,
    pageHeight: 400,
    ruling: "lined",
    strokes: [
      {
        color: "#1565c0",
        width: 6,
        points: [
          { x: 10, y: 20, t: 0, p: 0.5 },
          { x: 12, y: 24, t: 16, p: 0.6 },
        ],
      },
    ],
    image: PNG_BASE64,
    ...overrides,
  };
}
