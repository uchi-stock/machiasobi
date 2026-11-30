"use strict";

const crypto = require("crypto");
const { createGame, HttpError } = require("./game");

const json = (status, body) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify(body),
});

function parseBody(event) {
  if (!event.body) return {};
  const raw = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString() : event.body;
  try {
    return JSON.parse(raw);
  } catch (e) {
    throw new HttpError(400, "JSONが不正です");
  }
}

// 参加者の識別: /sessionで発行した推測できないトークンのハッシュをユーザーIDにする。
// LINEログイン（LIFF）との紐づけは、別Issueで扱う
function userIdFrom(event) {
  const auth = (event.headers && (event.headers.authorization || event.headers.Authorization)) || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (token.length < 32) throw new HttpError(401, "認証が必要です");
  return crypto.createHash("sha256").update(token).digest("hex");
}

function createHandler(game) {
  return async (event) => {
    try {
      const method = event.requestContext.http.method;
      const path = event.rawPath;
      if (method === "POST" && path === "/session") return json(200, { token: crypto.randomBytes(32).toString("base64url") });
      const userId = userIdFrom(event);
      const body = method === "POST" ? parseBody(event) : {};
      if (method === "GET" && path === "/state") return json(200, await game.getState(userId));
      if (method === "POST" && path === "/role") return json(200, await game.setRole(userId, body.role));
      if (method === "POST" && path === "/locate") return json(200, await game.locate(userId, body));
      if (method === "POST" && path === "/answer") return json(200, await game.answer(userId, body.answer));
      if (method === "POST" && path === "/hint") return json(200, await game.hint(userId));
      if (method === "POST" && path === "/final") return json(200, await game.final(userId, body.answer));
      return json(404, { message: "not found" });
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { message: e.message });
      console.error("unexpected error", e && e.message);
      return json(500, { message: "サーバーでエラーが起きました" });
    }
  };
}

let cached;
exports.handler = async (event) => {
  if (!cached) {
    const { createDynamoRepo } = require("./repo");
    cached = createHandler(createGame(createDynamoRepo({ tableName: process.env.TABLE_NAME, courseId: process.env.COURSE_ID || "main" })));
  }
  return cached(event);
};
exports.createHandler = createHandler;
