// 画面のテストのモック（stateFixture）が、contract/state.jsonの約束を満たすことを確かめる（#503）。
// 実際のバックエンドの応答は、backend/src/contract.test.jsが、同じ約束で確かめる
import { describe, expect, it } from "vitest";
import contract from "../../contract/state.json";
import locateContract from "../../contract/locate.json";
import answerContract from "../../contract/answer.json";
import shareContract from "../../contract/share.json";
import { baseState } from "./stateFixture";
import { answerSolved, answerWrong, shareCampaign, shareCampaigns, shareManualReview, sharePending, shareRejected, shareSuccess } from "./answerShareFixture";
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

// 回答・シェアの約束
const fieldViolations = (fields: Record<string, string[]>, obj: Record<string, unknown>) =>
  Object.entries(fields)
    .filter(([k, types]) => !(k in obj) || !types.includes(typeOf(obj[k])))
    .map(([k]) => `${k}: ${k in obj ? typeOf(obj[k]) : "なし"}`);

describe("POST /answer と シェアの約束", () => {
  it("回答の見本は、約束を満たす", () => {
    expect(fieldViolations(answerContract.correct, answerWrong)).toEqual([]);
    expect(fieldViolations(answerContract.solved, answerSolved)).toEqual([]);
  });

  it("シェアの見本は、約束を満たす", () => {
    expect(fieldViolations(shareContract.campaigns, shareCampaigns)).toEqual([]);
    expect(fieldViolations(shareContract.campaign, shareCampaign)).toEqual([]);
    const sub = shareContract.submit as Record<string, Record<string, string[]>>;
    expect(fieldViolations(sub.SUCCESS, shareSuccess)).toEqual([]);
    expect(fieldViolations(sub.PENDING, sharePending)).toEqual([]);
    expect(fieldViolations(sub.REJECTED, shareRejected)).toEqual([]);
    expect(fieldViolations(sub.MANUAL_REVIEW, shareManualReview)).toEqual([]);
  });

  it("約束の検査自体が、欠けた項目と、違う型を見つける", () => {
    expect(fieldViolations(answerContract.correct, {})).toEqual(["correct: なし"]);
    expect(fieldViolations(answerContract.solved, { ...answerSolved, index: "1" })).toContain("index: string");
  });
});
