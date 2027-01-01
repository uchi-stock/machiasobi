import { describe, expect, it } from "vitest";
import { labelOf, mapsLinkOf, timelineOf } from "./streetview";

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

  it("地図のリンクは、鍵が要らず、緯度・経度が入る(#677)", () => {
    const url = new URL(mapsLinkOf(35.6, 139.6));
    expect(url.origin + url.pathname).toBe("https://www.google.com/maps/@");
    expect(url.searchParams.get("map_action")).toBe("pano");
    expect(url.searchParams.get("viewpoint")).toBe("35.6,139.6");
    expect(url.searchParams.has("key")).toBe(false);
  });
});
