import { describe, expect, it } from "vitest";
import { fitSize, shrinkImage } from "./screenshot";

describe("screenshot", () => {
  it("長い辺が上限を超えるときだけ、縦横比を保って縮める", () => {
    expect(fitSize(2000, 1000)).toEqual({ w: 1000, h: 500 });
    expect(fitSize(1000, 3000)).toEqual({ w: 333, h: 1000 });
    expect(fitSize(800, 600)).toEqual({ w: 800, h: 600 });
    expect(fitSize(1, 1)).toEqual({ w: 1, h: 1 });
  });
  it("画像を扱えない端末では、理由を投げる(例外のまま落とさない)", async () => {
    const orig = (globalThis as { createImageBitmap?: unknown }).createImageBitmap;
    (globalThis as { createImageBitmap?: unknown }).createImageBitmap = undefined;
    await expect(shrinkImage(new File(["x"], "a.png"))).rejects.toThrow(/縮められません/);
    (globalThis as { createImageBitmap?: unknown }).createImageBitmap = orig;
  });
});
