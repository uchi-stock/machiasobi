// テスト用: GET /stateの応答の見本。contract/state.jsonの約束を、すべて満たす形にしてある（#503）。
// 各テストは、`{ ...baseState, 変えたい項目 }`で、場面を作る
export const baseState = {
  group: "child",
  event: { status: "open", opensAt: null, closesAt: null },
  eventMode: "day",
  rain: false,
  radarSimpleUntil: 0,
  radarFull: false,
  role: null,
  roles: ["語り部", "探し手"],
  texts: {},
  index: 0,
  total: 2,
  finished: false,
  done: false,
  surveyed: false,
  rewardCode: null,
  testMode: false,
  testSpot: null,
};
