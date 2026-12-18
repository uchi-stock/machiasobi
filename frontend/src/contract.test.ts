// 画面のテストのモック（stateFixture）が、contract/state.jsonの約束を満たすことを確かめる（#503）。
// 実際のバックエンドの応答は、backend/src/contract.test.jsが、同じ約束で確かめる
import { describe, expect, it } from "vitest";
import contract from "../../contract/state.json";
import { baseState } from "./stateFixture";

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
