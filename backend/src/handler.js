"use strict";

const crypto = require("crypto");
const { createGame, HttpError } = require("./game");

// CORSはLambdaで処理する。全メソッドを受けるルート(ANY)では、プリフライト(OPTIONS)が
// API Gatewayの自動処理でなくLambdaへ渡り、認証エラーで失敗するため
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "https://uchi-stock.github.io";
const CORS = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "Authorization, Content-Type, X-Staff-Key, X-Line-Access-Token",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Max-Age": "3600",
  Vary: "Origin",
};

const json = (status, body) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json; charset=utf-8", ...CORS },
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

function staffAuthorized(event, staffKey) {
  const given = String((event.headers && event.headers["x-staff-key"]) || "");
  const a = Buffer.from(given);
  const b = Buffer.from(staffKey || "");
  return b.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

const STATUSES = new Set(["review", "approved", "rejected"]);
const DECISIONS = { approve: "approved", reject: "rejected" };

function createHandler(game, { staffKey = "", tweets = null, lineStaff = null } = {}) {
  // 運営の認証: 予備の合言葉（STAFF_KEYが設定されたとき）か、LINEログインのスタッフ名簿
  const authorize = async (event) => staffAuthorized(event, staffKey) || (lineStaff ? lineStaff(event) : false);
  return async (event) => {
    try {
      const method = event.requestContext.http.method;
      const path = event.rawPath;
      if (method === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
      // 窓口スタッフ用。STAFF_KEYが未設定のときは、無効にする
      if (method === "POST" && path === "/staff/redeem") {
        if (!(await authorize(event))) return json(401, { message: "認証が必要です" });
        const body = parseBody(event);
        return json(200, await game.redeem(body.code, body.confirm === true));
      }
      // 運営用: つぶやきの確認・承認・却下・削除。窓口用と同じ合言葉で保護する
      if (path === "/staff/tweets" && method === "GET") {
        if (!(await authorize(event))) return json(401, { message: "認証が必要です" });
        if (!tweets) return json(503, { message: "つぶやきのテーブルが、まだ使えません" });
        const status = (event.queryStringParameters && event.queryStringParameters.status) || "review";
        if (!STATUSES.has(status)) throw new HttpError(400, "状態が不正です");
        return json(200, { tweets: await tweets.listByStatus(status) });
      }
      if (path === "/staff/tweets/decision" && method === "POST") {
        if (!(await authorize(event))) return json(401, { message: "認証が必要です" });
        if (!tweets) return json(503, { message: "つぶやきのテーブルが、まだ使えません" });
        const body = parseBody(event);
        if (!body.id) throw new HttpError(400, "idが必要です");
        if (body.decision === "delete") await tweets.remove(body.id);
        else if (DECISIONS[body.decision]) await tweets.setStatus(body.id, DECISIONS[body.decision]);
        else throw new HttpError(400, "操作が不正です");
        return json(200, { ok: true });
      }
      // スタッフかどうかの確認（画面が、運営メニューを出すかを決める）。スタッフでなくても、401でなく、falseを返す
      if (method === "GET" && path === "/staff/me") return json(200, { staff: Boolean(await authorize(event)) });
      if (path === "/staff/content" && (method === "GET" || method === "POST")) {
        if (!(await authorize(event))) return json(401, { message: "認証が必要です" });
        if (method === "GET") return json(200, await game.getContent());
        const body = parseBody(event);
        return json(200, await game.setContent(body.content));
      }
      // 運営用: フォームでの1問ずつの編集
      if (method === "POST" && ["/staff/spot", "/staff/spot/delete", "/staff/spot/move", "/staff/meta"].includes(path)) {
        if (!(await authorize(event))) return json(401, { message: "認証が必要です" });
        const body = parseBody(event);
        if (path === "/staff/spot") return json(200, await game.upsertSpot(body.index === undefined ? null : body.index, body.spot));
        if (path === "/staff/spot/delete") return json(200, await game.deleteSpot(body.index));
        if (path === "/staff/spot/move") return json(200, await game.moveSpot(body.index, body.direction));
        return json(200, await game.updateMeta(body.meta));
      }
      if (method === "GET" && path === "/staff/players") {
        if (!(await authorize(event))) return json(401, { message: "認証が必要です" });
        return json(200, await game.players());
      }
      if (method === "GET" && path === "/staff/stats") {
        if (!(await authorize(event))) return json(401, { message: "認証が必要です" });
        const st = await game.stats();
        // つぶやき・記憶の件数（botのテーブル）。取れなければ、省く
        if (tweets && tweets.counts) { try { st.tweets = await tweets.counts(); } catch (e) { /* 集計の一部が出ないだけ */ } }
        return json(200, st);
      }
      // 公開用: 登録した画像（<img>で読む）。idの形式に合わないものは、404
      const imgMatch = method === "GET" && path.match(/^\/img\/([a-f0-9]{16})$/);
      if (imgMatch) {
        const img = await game.getImage(imgMatch[1]);
        return { statusCode: 200, isBase64Encoded: true, headers: { "Content-Type": img.contentType, "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff", ...CORS }, body: Buffer.from(img.data).toString("base64") };
      }
      // 運営用: 画像の登録
      if (method === "POST" && path === "/staff/image") {
        if (!(await authorize(event))) return json(401, { message: "認証が必要です" });
        return json(200, await game.addImage(parseBody(event).data));
      }
      // 公開用: 店先のQRから開く、店主の一言
      const shopMatch = method === "GET" && path.match(/^\/shop\/([a-z0-9-]{1,30})$/);
      if (shopMatch) return json(200, await game.shop(shopMatch[1]));
      // 公開用: 運営が承認した記憶だけを返す。原文のつぶやきは、返さない
      if (method === "GET" && path === "/memories") {
        const list = tweets ? await tweets.listMemories("approved") : [];
        return json(200, { memories: list.map((m) => ({ text: m.text, createdAt: m.createdAt })) });
      }
      // 運営用: 記憶（要約の下書き）の確認・承認・却下・削除
      if (path === "/staff/memories" && method === "GET") {
        if (!(await authorize(event))) return json(401, { message: "認証が必要です" });
        if (!tweets) return json(503, { message: "つぶやきのテーブルが、まだ使えません" });
        const status = (event.queryStringParameters && event.queryStringParameters.status) || "review";
        if (!STATUSES.has(status)) throw new HttpError(400, "状態が不正です");
        return json(200, { memories: await tweets.listMemories(status) });
      }
      if (path === "/staff/memories/decision" && method === "POST") {
        if (!(await authorize(event))) return json(401, { message: "認証が必要です" });
        if (!tweets) return json(503, { message: "つぶやきのテーブルが、まだ使えません" });
        const body = parseBody(event);
        if (!body.id) throw new HttpError(400, "idが必要です");
        if (body.decision === "delete") await tweets.remove(body.id);
        else if (DECISIONS[body.decision]) await tweets.setMemoryStatus(body.id, DECISIONS[body.decision]);
        else throw new HttpError(400, "操作が不正です");
        return json(200, { ok: true });
      }
      if (method === "POST" && path === "/session") return json(200, { token: crypto.randomBytes(32).toString("base64url") });
      const userId = userIdFrom(event);
      const body = method === "POST" ? parseBody(event) : {};
      // 協力（複数人で、同時に振る）
      if (method === "POST" && path === "/coop/open") return json(200, await game.coopOpen(userId));
      if (method === "POST" && path === "/coop/join") return json(200, await game.coopJoin(userId, body.code));
      if (method === "POST" && path === "/coop/pulse") return json(200, await game.coopPulse(userId));
      if (method === "GET" && path === "/coop/state") return json(200, await game.coopState(userId));
      if (method === "POST" && path === "/coop/solo") return json(200, await game.coopSolo(userId));
      if (method === "POST" && path === "/coop/finish") return json(200, await game.coopFinish(userId));
      if (method === "GET" && path === "/state") return json(200, await game.getState(userId));
      if (method === "POST" && path === "/role") return json(200, await game.setRole(userId, body.role));
      if (method === "POST" && path === "/locate") return json(200, await game.locate(userId, body));
      if (method === "POST" && path === "/answer") return json(200, await game.answer(userId, body.answer));
      if (method === "POST" && path === "/action") return json(200, await game.action(userId, body.phase));
      if (method === "POST" && path === "/survey") return json(200, await game.survey(userId, body));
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
    const tweetsRepo = process.env.TWEETS_TABLE ? require("./tweets-repo").createDynamoTweetsRepo({ tableName: process.env.TWEETS_TABLE }) : null;
    cached = createHandler(createGame(createDynamoRepo({ tableName: process.env.TABLE_NAME, courseId: process.env.COURSE_ID || "main" })), {
      staffKey: process.env.STAFF_KEY || "",
      tweets: tweetsRepo,
      lineStaff: tweetsRepo
        ? require("./line-staff").createLineStaffVerifier({
            loginChannelId: process.env.LINE_LOGIN_CHANNEL_ID,
            salt: process.env.LINE_CHANNEL_SECRET,
            getStaff: (h) => tweetsRepo.getStaff(h),
          })
        : null,
    });
  }
  return cached(event);
};
exports.createHandler = createHandler;
