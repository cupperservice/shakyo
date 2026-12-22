import { describe, expect, it } from "vitest";
import { greet } from "../greet.js";

describe("greet", () => {
  it("名前を入れたあいさつを返す", () => {
    expect(greet("shakyo")).toBe("Hello, shakyo!");
  });
});
