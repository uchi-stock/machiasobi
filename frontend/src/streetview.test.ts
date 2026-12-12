import { describe, expect, it } from "vitest";
import { labelOf, timelineOf } from "./streetview";

describe("streetview", () => {
  it("Date型の値を日付として拾い、古い順に並べる", () => {
    const list = timelineOf([
      { pano: "new", zz: new Date(2022, 4, 1) },
      { pano: "old", ab: new Date(2009, 2, 1) },
      { pano: "nodate" },
      { nope: 1 },
    ]);
    expect(list.map((s) => s.pano)).toEqual(["nodate", "old", "new"]);
    expect(labelOf(list[1])).toBe("2009年3月ごろ");
    expect(labelOf(list[0])).toBe("");
  });
  it("配列でなければ空", () => {
    expect(timelineOf(undefined)).toEqual([]);
  });
});
