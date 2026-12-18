// 画面のテストのモック（stateFixture）が、contract/state.jsonの約束を満たすことを確かめる（#503）。
// 実際のバックエンドの応答は、backend/src/contract.test.jsが、同じ約束で確かめる
import { describe, expect, it } from "vitest";
import contract from "../../contract/state.json";
import locateContract from "../../contract/locate.json";
import { baseState } from "./stateFixture";
import { locateAt, locateFarFull, locateFarSimple, locateFinished, locateLowAccuracy } from "./locateFixture";

function typeOf(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}
const violations = (obj: Record<string, unknown>) =>
  Object.entries(contract.fields as Record<string, string[]>)
    .filter(([k, types]) => !(k in obj) || !types.includes(typeOf(obj[k])))
    .map(([k]) => `${k}: ${k in obj ? typeOf(obj[k]) : "なし"}`);

describe("GET /stateの約束", () => {
  it("テストの見本（baseState）は、約束を満たす", () => {
    expect(violations(baseState)).toEqual([]);
  });

  it("約束の検査自体が、欠けた項目と、違う型を見つける", () => {
    expect(violations({})).toHaveLength(Object.keys(contract.fields).length);
    expect(violations({ ...baseState, rain: "yes" })).toContain("rain: string");
  });
});

// POST /locateの約束。status ごとに、画面が読む項目と型を決めてある
const locateViolations = (res: { status: string } & Record<string, unknown>) => {
  const fields = (locateContract.statuses as Record<string, Record<string, string[]>>)[res.status];
  if (!fields) return [`status: ${res.status}`];
  return Object.entries(fields)
    .filter(([k, types]) => !(k in res) || !types.includes(typeOf(res[k])))
    .map(([k]) => `${k}: ${k in res ? typeOf(res[k]) : "なし"}`);
};

describe("POST /locateの約束", () => {
  it("テストの見本は、すべて約束を満たす", () => {
    for (const fx of [locateAt, locateFarFull, locateFarSimple, locateLowAccuracy, locateFinished]) {
      expect(locateViolations(fx)).toEqual([]);
    }
  });

  it("簡易表示の見本は距離を持たず、解放後の見本は強さを持たない（#379）", () => {
    expect(locateFarSimple).not.toHaveProperty("distance");
    expect(locateFarFull).not.toHaveProperty("strength");
  });

  it("約束の検査自体が、欠けた項目・違う型・知らないstatusを見つける", () => {
    expect(locateViolations({ status: "far" })).toContain("bearing: なし");
    expect(locateViolations({ status: "far", bearing: "x" })).toContain("bearing: string");
    expect(locateViolations({ status: "nothing" })).toEqual(["status: nothing"]);
  });
});
