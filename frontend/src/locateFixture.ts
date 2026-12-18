// テスト用: POST /locateの応答の見本。contract/locate.jsonの約束を、すべて満たす形にしてある（#503）
export const locateAt = {
  status: "at",
  spotName: "湧き水",
  intro: "導入",
  question: "ここは？",
  textAnswer: true,
  hintLevel: 0,
  hints: [] as string[],
};
// 解放後の「遠い」: 距離を返す
export const locateFarFull = { status: "far", distance: 500, bearing: 1 };
// 解放前の簡易表示の「遠い」: 強さの段階だけ。距離は返さない（#379）
export const locateFarSimple = { status: "far", strength: 1, bearing: 1 };
export const locateLowAccuracy = { status: "low_accuracy", maxAccuracy: 100 };
export const locateFinished = { status: "finished" };
