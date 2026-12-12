import { beforeEach, describe, expect, it } from "vitest";
import { allowLiffInit, MAX_LOADS, recentLoads } from "./liffGuard";

describe("liffGuard", () => {
  beforeEach(() => sessionStorage.clear());
  it("短時間の読み込みが上限を超えたら止める", () => {
    const t = 1_000_000;
    const results = Array.from({ length: MAX_LOADS + 1 }, (_, i) => allowLiffInit(t + i * 100));
    expect(results).toEqual([true, true, true, true, false]);
  });
  it("時間が空けば、数え直す", () => {
    for (let i = 0; i < MAX_LOADS + 1; i++) allowLiffInit(1_000_000 + i);
    expect(allowLiffInit(1_000_000 + 60_000)).toBe(true);
  });
  it("壊れた記録は、空として扱う", () => {
    expect(recentLoads("{bad", 1)).toEqual([]);
    expect(recentLoads('"x"', 1)).toEqual([]);
  });
});
