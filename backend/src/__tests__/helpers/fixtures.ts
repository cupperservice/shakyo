// 1x1 の PNG
export const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

export function validWritingBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    text: "The quick brown fox",
    width: 800,
    height: 400,
    strokes: [
      [
        { x: 10, y: 20, t: 0, p: 0.5 },
        { x: 12, y: 24, t: 16, p: 0.6 },
      ],
    ],
    image: PNG_BASE64,
    ...overrides,
  };
}
