"use strict";

const crypto = require("crypto");
const { createGame, HttpError } = require("./game");

// CORSはLambdaで処理する。全メソッドを受けるルート(ANY)では、プリフライト(OPTIONS)が
// API Gatewayの自動処理でなくLambdaへ渡り、認証エラーで失敗するため
// 許可するオリジンは、カンマ区切りで複数指定できる。リクエストのOriginが一覧にあれば、それを返す。無ければ、先頭(既定の許可元)を返す
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGIN || "https://d5i46j27t5ydl.cloudfront.net").split(",").map((o) => o.trim()).filter(Boolean);
const CORS = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGINS[0],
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
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    throw new HttpError(400, "JSONが不正です");
  }
  // どのルートも、オブジェクトのボディだけを受け取る。null・配列・数値・文字列は、ここで断る(500にしない。Issue #563)
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new HttpError(400, "JSONが不正です");
  return parsed;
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

// 運営用のつぶやき・記憶の確認・承認・却下・削除に共通の処理
const requireTweets = (tweets) => {
  if (!tweets) throw new HttpError(503, "つぶやきのテーブルが、まだ使えません");
  return tweets;
};
// 履歴の日付(日本時間, YYYY-MM-DD)。無指定は、きょう
const historyDay = (event) => {
  const d = event.queryStringParameters && event.queryStringParameters.day;
  if (d === undefined || d === "") return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new HttpError(400, "dayは、YYYY-MM-DDです");
  return d;
};
const statusOf = (event) => {
  const status = (event.queryStringParameters && event.queryStringParameters.status) || "review";
  if (!STATUSES.has(status)) throw new HttpError(400, "状態が不正です");
  return status;
};
async function decide(tweets, body, setStatus) {
  if (!body.id) throw new HttpError(400, "idが必要です");
  if (body.decision === "delete") await tweets.remove(body.id);
  else if (DECISIONS[body.decision]) await setStatus(body.id, DECISIONS[body.decision]);
  else throw new HttpError(400, "操作が不正です");
  return json(200, { ok: true });
}

// ルートの表。staff: 運営の認証が要る、player: 参加者のトークンが要る、match: パスが正規表現のとき
function buildRoutes(game, tweets, authorize, lineUser, radar = null) {
  const staff = (method, path, run) => ({ method, path, staff: true, run });
  const player = (method, path, run) => ({ method, path, player: true, run: ({ userId, body }) => run(userId, body) });
  const ok = (data) => json(200, data);
  return [
    // 窓口スタッフ用。STAFF_KEYが未設定のときは、無効にする
    staff("POST", "/staff/redeem", async ({ body }) => ok(await game.redeem(body.code, body.confirm === true))),
    // 運営用: つぶやき・記憶の確認・承認・却下・削除
    staff("GET", "/staff/tweets", async ({ event }) => ok({ tweets: await requireTweets(tweets).listByStatus(statusOf(event)) })),
    staff("GET", "/staff/history", async ({ event }) => {
      const day = historyDay(event);
      return ok({ day, items: await requireTweets(tweets).listHistory(day) });
    }),
    staff("POST", "/staff/tweets/decision", ({ body }) => decide(requireTweets(tweets), body, (id, st) => tweets.setStatus(id, st))),
    staff("GET", "/staff/memories", async ({ event }) => ok({ memories: await requireTweets(tweets).listMemories(statusOf(event)) })),
    staff("POST", "/staff/memories/decision", ({ body }) => decide(requireTweets(tweets), body, (id, st) => tweets.setMemoryStatus(id, st))),
    // スタッフかどうかの確認(画面が、運営メニューを出すかを決める)。スタッフでなくても、401でなく、falseを返す
    { method: "GET", path: "/staff/me", run: async ({ event }) => ok({ staff: Boolean(await authorize(event)) }) },
    staff("GET", "/staff/content", async () => ok(await game.getContent())),
    staff("POST", "/staff/content", async ({ body }) => ok(await game.setContent(body.content))),
    // 運営用: フォームでの1問ずつの編集
    staff("POST", "/staff/spot/delete", async ({ body }) => ok(await game.deleteSpot(body.index))),
    staff("POST", "/staff/spot/move", async ({ body }) => ok(await game.moveSpot(body.index, body.direction))),
    staff("POST", "/staff/meta", async ({ body }) => ok(await game.updateMeta(body.meta))),
    staff("GET", "/staff/players", async () => ok(await game.players())),
    staff("GET", "/staff/stats", async () => {
      const st = await game.stats();
      // つぶやき・記憶の件数(botのテーブル)。取れなければ、省く
      if (tweets && tweets.counts) {
        try {
          st.tweets = await tweets.counts();
        } catch (e) {
          console.error("tweet counts failed", e && e.message); // 集計の一部が出ないだけ
        }
      }
      return ok(st);
    }),
    staff("POST", "/staff/image", async ({ event }) => ok(await game.addImage(parseBody(event).data))),
    // 公開用: 登録した画像(<img>で読む)。idの形式に合わないものは、404
    {
      method: "GET",
      match: /^\/img\/([a-f0-9]{16})$/,
      run: async ({ m }) => {
        const img = await game.getImage(m[1]);
        return { statusCode: 200, isBase64Encoded: true, headers: { "Content-Type": img.contentType, "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff", ...CORS }, body: Buffer.from(img.data).toString("base64") };
      },
    },
    // 公開用: ランディングページ(トップ)の内容。モードと、開催の状態、運営が書いた日時・場所など
    { method: "GET", path: "/landing", run: async () => ok(await game.landing()) },
    // 公開用: ランディングの表示数・「遊ぶ」を押した数(kindは view・go だけ。個人は特定しない)
    // 公開用: 共有アイコン(X・Instagram)を押した数。投稿そのものは数えられない
    { method: "POST", path: "/share/click", run: async ({ body }) => ok(await game.hit("share", body && body.sns, body && body.src)) },
    { method: "POST", path: "/landing/hit", run: async ({ body }) => ok(await game.hit("landing", body && body.kind, body && body.src)) },
    // 公開用: 店先のQRから開く、店主の一言
    { method: "GET", match: /^\/shop\/([a-z0-9-]{1,30})$/, run: async ({ m }) => ok(await game.shop(m[1])) },
    // 公開用: 運営が承認した記憶だけを返す。原文のつぶやきは、返さない
    {
      method: "GET",
      path: "/memories",
      run: async () => {
        const list = tweets ? await tweets.listMemories("approved") : [];
        return ok({ memories: list.map((m) => ({ text: m.text, createdAt: m.createdAt })) });
      },
    },
    { method: "POST", path: "/session", run: async () => ok({ token: crypto.randomBytes(32).toString("base64url") }) },
    // 協力(複数人で、同時に振る)
    player("POST", "/coop/auto/pulse", (u) => game.autoPulse(u).then(ok)),
    player("POST", "/coop/auto/solo", (u) => game.autoSolo(u).then(ok)),
    player("GET", "/coop/auto/state", (u) => game.autoState(u).then(ok)),
    player("POST", "/coop/auto/finish", (u) => game.autoFinish(u).then(ok)),
    player("POST", "/coop/open", (u) => game.coopOpen(u).then(ok)),
    player("POST", "/coop/join", (u, b) => game.coopJoin(u, b.code).then(ok)),
    player("POST", "/coop/pulse", (u) => game.coopPulse(u).then(ok)),
    player("GET", "/coop/state", (u) => game.coopState(u).then(ok)),
    player("POST", "/coop/solo", (u) => game.coopSolo(u).then(ok)),
    player("POST", "/coop/finish", (u) => game.coopFinish(u).then(ok)),
    // radarFull: シェアで、当日のレーダー(距離つき)が解放されているか(#379)。解放されていれば、解いた数に関わらず、距離つきで出す
    player("GET", "/state", async (u) => ok({ ...(await game.getState(u)), radarFull: radar ? await radar.entitled(u).catch(() => false) : false })),
    player("POST", "/feed", (u, b) => game.feed(u, b.since).then(ok)),
    player("POST", "/link", async (u, b) => {
      const r = await game.link(u, b.code);
      if (radar && r && r.linked) await radar.onLinked(u).catch(() => undefined); // 連携の前にシェアしていた権利を、LINE側へ写す
      return ok(r);
    }),
    // LINEの中(ミニアプリ)では、検証済みのアクセストークンで、コード無しに連携する。LINEの外では、連携しない
    {
      method: "POST",
      path: "/link/auto",
      player: true,
      run: async ({ event, userId }) => {
        const who = lineUser ? await lineUser(event) : null;
        const r = who ? await game.linkAuto(userId, who.userId, who.displayName) : { linked: false, reason: "no-line" };
        if (radar && r && r.linked) await radar.onLinked(userId).catch(() => undefined);
        return ok(r);
      },
    },
    player("POST", "/unlink", (u) => game.unlink(u).then(ok)),
    // 不具合の報告(認証なし。1日の件数に上限。個人情報は、受け取らない)
    { method: "POST", path: "/client-error", run: async ({ event, body }) => ok(await game.reportClientError(body, event.headers && (event.headers["user-agent"] || event.headers["User-Agent"]))) },
    staff("GET", "/staff/errors", async () => ok(await game.listClientErrors())),
    player("POST", "/group", (u, b) => game.setGroup(u, b.group).then(ok)),
    player("POST", "/role", (u, b) => game.setRole(u, b.role, b.src).then(ok)),
    // 簡易表示のあいだ距離を返さないため、解放済みかどうかを渡す(#379)。判定に失敗したら未解放として扱う
    player("POST", "/locate", async (u, b) => ok(await game.locate(u, b, radar ? await radar.entitled(u).catch(() => false) : false))),
    player("POST", "/answer", (u, b) => game.answer(u, b.answer).then(ok)),
    player("POST", "/action", (u, b) => game.action(u, b.phase).then(ok)),
    player("POST", "/survey", (u, b) => game.survey(u, b).then(ok)),
    player("POST", "/hint", (u) => game.hint(u).then(ok)),
    player("POST", "/final", (u, b) => game.final(u, b.answer).then(ok)),
    player("POST", "/restart", (u) => game.restart(u).then(ok)),
  ];
}

// エラー通知に載せる、リクエストの場所（メソッドとパスだけ。クエリや本文は載せない）
const describeRequest = (event) => {
  const http = (event.requestContext && event.requestContext.http) || {};
  return `${http.method || "?"} ${String(event.rawPath || "").slice(0, 60)}`;
};

// SES(メール)の呼び出し。SDKは、使うときに読み込む(Lambdaの実行環境に含まれる)
let sesClient = null;
async function sesCall(name, input) {
  const sdk = require("@aws-sdk/client-sesv2");
  if (!sesClient) sesClient = new sdk.SESv2Client({});
  return sesClient.send(new sdk[`${name}Command`](input));
}

function createHandler(game, { staffKey = "", tweets = null, lineStaff = null, lineUser = null, alert = null, share = null, radar = null, mailer = null } = {}) {
  // 運営の認証: 予備の合言葉(STAFF_KEYが設定されたとき)か、LINEログインのスタッフ名簿
  const authorize = async (event) => staffAuthorized(event, staffKey) || (lineStaff ? lineStaff(event) : false);
  const staffRoute = (method, path, run) => ({ method, path, staff: true, run });
  const alertSettings = require("./alert-settings").alertRoutes({ tweets, mailer, staff: staffRoute, ok: (d) => json(200, d), HttpError });
  const mapsRoutes = require("./maps").mapsRoutes({ staff: staffRoute, ok: (d) => json(200, d), HttpError, game });
  const routes = [...buildRoutes(game, tweets, authorize, lineUser, radar), ...alertSettings, ...mapsRoutes, ...(share ? require("./share").shareRoutes(share, json) : [])];
  const find = (method, path) => {
    for (const r of routes) {
      if (r.method !== method) continue;
      if (r.path === path) return { route: r, m: null };
      const m = r.match && path.match(r.match);
      if (m) return { route: r, m };
    }
    return null;
  };
  return async (event) => {
    try {
      const origin = event.headers && (event.headers.origin || event.headers.Origin);
      CORS["Access-Control-Allow-Origin"] = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
      const method = event.requestContext.http.method;
      const path = event.rawPath;
      if (method === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
      const found = find(method, path);
      if (!found) {
        userIdFrom(event); // 未知のパスも、参加者の確認(401)を先にする(これまでの動きのまま)
        return json(404, { message: "not found" });
      }
      const { route, m } = found;
      if (route.staff && !(await authorize(event))) return json(401, { message: "認証が必要です" });
      // 参加者の確認(401)を先にして、そのあとで、本文を読む
      const userId = route.player ? userIdFrom(event) : null;
      const body = method === "POST" && route.path !== "/staff/image" ? parseBody(event) : {};
      return await route.run({ event, body, userId, m });
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { message: e.message });
      console.error("unexpected error", e && e.message);
      if (alert) await alert("API", describeRequest(event));
      return json(500, { message: "サーバーでエラーが起きました" });
    }
  };
}

// プレ参加(SNSシェア)と、レーダーの権利の組み立て。TABLE_NAMEが無いときは、どちらも使わない
function buildShare(gameRepo) {
  if (!process.env.TABLE_NAME) return { share: null, radar: null };
  // 期限は、進捗・引換コードと同じ規則(コース終了後30日。docs/design/privacy.md「保持期間」)
  const expiresAt = async () => require("./retention").retentionSec(((await gameRepo.getCourse()) || {}).meta, Date.now());
  const store = require("./share-store").createDynamoShareStore({ tableName: process.env.TABLE_NAME, expiresAt });
  const radar = require("./radar").createRadar({ store, getLink: (u) => gameRepo.getLink(u) });
  return { share: require("./share").createShare({
    store, radar, verify: require("./share-verify").verifyShare, onGranted: () => gameRepo.incrStat("pre#granted"),
    judge: require("./share-judge").createJudge({ apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || undefined }),
    llmCap: Number(process.env.SHARE_LLM_DAILY_CAP) || 100,
  }), radar };
}

let cached;
exports.handler = async (event) => {
  if (!cached) {
    const { createDynamoRepo } = require("./repo");
    const tweetsRepo = process.env.TWEETS_TABLE ? require("./tweets-repo").createDynamoTweetsRepo({ tableName: process.env.TWEETS_TABLE }) : null;
    const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
    const line = tweetsRepo
      ? {
          consume: (c) => tweetsRepo.consumeLink(c),
          ensureNick: (uid, nick) => tweetsRepo.putNickIfAbsent(require("./line-staff").hashUser(uid, process.env.LINE_CHANNEL_SECRET), nick),
          nick: (uid) => tweetsRepo.getNick(require("./line-staff").hashUser(uid, process.env.LINE_CHANNEL_SECRET)),
          push: async (to, text) => {
            if (!token) return;
            const r = await fetch("https://api.line.me/v2/bot/message/push", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ to, messages: [{ type: "text", text }] }) });
            if (!r.ok) console.error("line push failed", r.status);
          },
        }
      : null;
    const push = line && line.push;
    const mailer = tweetsRepo ? require("./mail").createMailer({ call: sesCall }) : null;
    const alert = tweetsRepo ? require("./admin-alert").createAdminNotifier({ repo: tweetsRepo, push, mailer }) : null;
    const gameRepo = createDynamoRepo({ tableName: process.env.TABLE_NAME, courseId: process.env.COURSE_ID || "main" });
    const { share, radar } = buildShare(gameRepo);
    cached = createHandler(createGame(gameRepo, undefined, line), {
      radar,
      staffKey: process.env.STAFF_KEY || "",
      tweets: tweetsRepo,
      alert,
      mailer,
      share,
      lineUser: require("./line-staff").createLineIdentityResolver({ loginChannelId: process.env.LINE_LOGIN_CHANNEL_ID }),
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
