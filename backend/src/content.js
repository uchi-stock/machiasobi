"use strict";

// コンテンツ（スポット・問題・答え）の検証と、DynamoDBのアイテムへの変換。
// APIの保存（POST /staff/content）と、シードのスクリプトで、共通に使う
function validate(content) {
  const m = content && content.meta;
  if (!m || !Array.isArray(m.roles) || m.roles.length === 0) throw new Error("meta.rolesが必要です");
  if (!Array.isArray(m.finalAnswers) || m.finalAnswers.length === 0) throw new Error("meta.finalAnswersが必要です");
  if (!Array.isArray(content.spots) || content.spots.length === 0) throw new Error("spotsが必要です");
  content.spots.forEach((s, i) => {
    const where = `spots[${i}]`;
    if (!s.name || !s.question) throw new Error(`${where}: nameとquestionが必要です`);
    if (typeof s.lat !== "number" || typeof s.lng !== "number") throw new Error(`${where}: lat/lngが必要です`);
    if (!Array.isArray(s.answers) || s.answers.length === 0) throw new Error(`${where}: answersが必要です`);
  });
}

function buildItems(content, courseId = "main") {
  validate(content);
  const PK = `COURSE#${courseId}`;
  return [
    { PK, SK: "META", ...content.meta },
    ...content.spots.map((s, i) => ({ PK, SK: `SPOT#${String(i + 1).padStart(3, "0")}`, ...s })),
  ];
}

module.exports = { validate, buildItems };
