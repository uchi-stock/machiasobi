"use strict";
const crypto = require("crypto");

const { cardFor, triviaCard } = require("./flex");
const { emit } = require("./metric");
const { createHistory } = require("./history");
const { createNicknamer, createResetFlow, introText, nickWithLlm } = require("./nickname");

// LINEミニアプリのURL。LINEの中で開く(外部ブラウザへ飛ばない)
// 流入経路(src)を付ける。botからの案内は line-bot(設計: docs/measurement/traffic-source-design.md、#413)
function withSrc(url, src) {
  try {
    const u = new URL(url);
    if (!u.searchParams.has("src")) u.searchParams.set("src", src);
    return u.toString();
  } catch {
    return url;
  }
}
const APP_URL = withSrc(process.env.APP_URL || "https://miniapp.line.me/2012900620-yzLWV6Jn", "line-bot");

function verify(body, signature) {
  const expected = crypto
    .createHmac("sha256", process.env.LINE_CHANNEL_SECRET || "")
    .update(body)
    .digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature || "");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// 案内の合言葉。これに当たらない発言が、雑談になる
const GUIDE = /スタート|始め|はじめ|ヒント|千の釜/;

function answer(event, name = null) {
  const call = name ? `${name}さん` : "あなた";
  if (event.type === "follow") {
    return `${call}、友だち追加ありがとう。仙川の「千の釜」が弱まり、街の記憶が薄れている。記憶の聴き手として力を貸してほしい。\n\n「スタート」と送ると入口を案内する。\n${APP_URL}`;
  }
  if (event.type !== "message" || !event.message || event.message.type !== "text") return null;
  const text = event.message.text.normalize("NFKC").replace(/\s+/g, "");
  if (/スタート|始め|はじめ/.test(text)) return `${call}、気配をたどる旅へ。ここから始めよう。\n${APP_URL}`;
  if (/ヒント/.test(text)) return "立ち止まって、周りの看板や景色をよく見てみよう。アプリの「ヒントを見る」も使える。";
  if (text.includes("千の釜")) return "その合言葉は、アプリの最後の画面で唱えてほしい。\n" + APP_URL;
  return "「スタート」で入口を案内する。「ヒント」で手がかりを出す。「つぶやく」で、町へのつぶやきを受け付ける。";
}

// 表示名を取得する。ユーザーの呼びかけには、使わない(あだ名を使う)。友だちでない・ブロック済み・グループ等で失敗したらnull（「あなた」と呼ぶ）にする。
// 個人情報のため、保存もログ出力もしない
async function displayName(event) {
  const userId = event.source && event.source.userId;
  if (!userId || event.source.type !== "user") return null;
  try {
    const res = await fetch(`https://api.line.me/v2/bot/profile/${encodeURIComponent(userId)}`, {
      headers: { Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}` },
    });
    if (!res.ok) return null;
    const p = await res.json();
    return (p.displayName || "").slice(0, 30) || null;
  } catch (e) {
    console.error("profile failed", e && e.message); // 名前が取れなくても、「あなた」と呼ぶ
    return null;
  }
}

// あだ名で呼ぶ。本名では呼ばない。作れない・取れないときは、null(「あなた」と呼ぶ)
let sharedStore;
function getStore() {
  if (!sharedStore) {
    const { createDynamoStore } = require("./store");
    sharedStore = createDynamoStore({ tableName: process.env.TABLE_NAME, salt: process.env.LINE_CHANNEL_SECRET });
  }
  return sharedStore;
}

let resetFlow;
function getResetFlow() {
  if (!resetFlow) resetFlow = createResetFlow({ store: getStore() });
  return resetFlow;
}

let nicknamer;
async function nickFor(event) {
  const uid = event.source && event.source.userId;
  if (!uid || event.source.type !== "user") return null;
  try {
    if (!nicknamer) {
      const store = getStore();
      const cap = Number(process.env.LLM_DAILY_CAP || 300);
      nicknamer = createNicknamer({
        store,
        llm: (name) => nickWithLlm(name, { apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || undefined }),
        takeBudget: () => store.takeLlmBudget(new Date().toISOString().slice(0, 10), cap),
      });
    }
    return await nicknamer.ensure(uid, () => displayName(event), (name, nick) => { event.intro = introText(name, nick); });
  } catch (e) {
    console.error("nickname failed", e && e.message);
    emit("NicknameFailed");
    return null;
  }
}

let chat;
function getChat() {
  if (!chat) {
    const { createDynamoStore } = require("./store");
    const { createChat } = require("./chat");
    const store = createDynamoStore({ tableName: process.env.TABLE_NAME, salt: process.env.LINE_CHANNEL_SECRET });
    chat = createChat({ store, apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || undefined, cap: Number(process.env.CHAT_DAILY_CAP || 200) });
  }
  return chat;
}

// 対応外のテキストを、仙川の雑談で返す。失敗したら、従来の案内に倒す
async function smallTalk(ev) {
  try {
    const r = await getChat().handle(ev.message.text);
    // 雑学は、カード(画像・出典つき)で返す。送れないときは、画像とテキストに倒す
    return { text: r.text, image: r.image, flex: triviaCard({ title: r.title, text: r.text, image: r.image, source: r.source }) };
  } catch (e) {
    console.error("chat failed", e && e.message);
    return null;
  }
}

async function postReply(token, messages) {
  return fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}`,
    },
    body: JSON.stringify({ replyToken: token, messages }),
  });
}

// カード(Flex Message)で返す。送れなかったときは、テキストで返し直す(カードが使えない環境の保険)
async function reply(token, text, flexMessage = null, image = null, intro = null) {
  const lead = intro ? [{ type: "text", text: intro }] : []; // 初めてあだ名で呼ぶときの導入を、先に出す
  if (flexMessage) {
    const res = await postReply(token, [...lead, flexMessage]);
    if (res.ok) return;
    console.error("flex reply failed", res.status);
  }
  if (image) {
    const res = await postReply(token, [...lead, { type: "text", text }, { type: "image", originalContentUrl: image, previewImageUrl: image }]);
    if (res.ok) return;
    console.error("image reply failed", res.status); // 画像が送れなければ、テキストだけで返す
  }
  const res = await postReply(token, [...lead, { type: "text", text }]);
  if (!res.ok) {
    console.error("reply failed", res.status);
    emit("ReplyFailed");
  }
}

// 管理者のLINEへ、システムエラーを知らせる。失敗しても、返信は止めない
let adminAlert;
// SES(メール)の呼び出し。SDKは、使うときに読み込む(Lambdaの実行環境に含まれる)
let sesClient = null;
async function sesCall(name, input) {
  const sdk = require("@aws-sdk/client-sesv2");
  if (!sesClient) sesClient = new sdk.SESv2Client({});
  return sesClient.send(new sdk[`${name}Command`](input));
}
async function alertAdmin(kind, where) {
  try {
    if (!adminAlert) {
      const { createAdminNotifier } = require("./admin-alert");
      const store = getStaffFlowStore();
      adminAlert = createAdminNotifier({
        repo: store,
        mailer: require("./mail").createMailer({ call: sesCall }),
        push: async (to, text) => {
          const r = await fetch("https://api.line.me/v2/bot/message/push", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}` }, body: JSON.stringify({ to, messages: [{ type: "text", text }] }) });
          if (!r.ok) console.error("alert push failed", r.status);
        },
      });
    }
    await adminAlert(kind, where);
  } catch (e) {
    console.error("alert failed", e && e.message);
  }
}
function getStaffFlowStore() {
  const { createDynamoStore } = require("./store");
  return createDynamoStore({ tableName: process.env.TABLE_NAME, salt: process.env.LINE_CHANNEL_SECRET });
}

let staffFlow;
function getStaffFlow() {
  if (!staffFlow) {
    const crypto = require("crypto");
    const { createDynamoStore } = require("./store");
    const { createStaffFlow } = require("./staff");
    const store = createDynamoStore({ tableName: process.env.TABLE_NAME, salt: process.env.LINE_CHANNEL_SECRET });
    staffFlow = createStaffFlow({ store, randomCode: () => String(crypto.randomInt(0, 100000000)).padStart(8, "0") });
  }
  return staffFlow;
}

let notifyFlow;
function getNotifyFlow() {
  if (!notifyFlow) {
    const crypto = require("crypto");
    const { createDynamoStore } = require("./store");
    const { createNotifyFlow } = require("./notify");
    const store = createDynamoStore({ tableName: process.env.TABLE_NAME, salt: process.env.LINE_CHANNEL_SECRET });
    notifyFlow = createNotifyFlow({ store, randomCode: () => String(crypto.randomInt(0, 1000000)).padStart(6, "0") });
  }
  return notifyFlow;
}

let flow;
function getFlow() {
  if (!flow) {
    const { createDynamoStore } = require("./store");
    const { moderate } = require("./moderation");
    const { createTweetFlow } = require("./tweets");
    const store = createDynamoStore({ tableName: process.env.TABLE_NAME, salt: process.env.LINE_CHANNEL_SECRET });
    const LLM_DAILY_CAP = Number(process.env.LLM_DAILY_CAP || 300);
    flow = createTweetFlow({
      store,
      // LLMの呼び出しが1日の上限に達したら、キー無しと同じ扱いにして、運営の確認へ回す
      moderate: async (t) => {
        const day = new Date().toISOString().slice(0, 10);
        const ok = await store.takeLlmBudget(day, LLM_DAILY_CAP);
        return moderate(t, { apiKey: ok ? process.env.GEMINI_API_KEY : undefined, model: process.env.GEMINI_MODEL || undefined });
      },
    });
  }
  return flow;
}

// 通知の連携・スタッフ登録・つぶやきの順に試す。どれにも当たらなければ、null
async function handleFlows(uid, text) {
  for (const get of [getResetFlow, getNotifyFlow, getStaffFlow, getFlow]) {
    const t = await get().handle(uid, text);
    if (t !== null) return t;
  }
  return null;
}

// つぶやきの受付を先に試し、関係なければ、従来の返信にする。失敗しても、本文はログに出さない
async function respond(ev) {
  const isText = ev.type === "message" && ev.message && ev.message.type === "text";
  if (isText && ev.source && ev.source.type === "user" && ev.source.userId) {
    try {
      const t = await handleFlows(ev.source.userId, ev.message.text);
      if (t !== null) return { text: t };
    } catch (e) {
      console.error("tweet flow failed", e && e.message);
      emit("FlowFailed");
      await alertAdmin("bot", "つぶやき・スタッフの処理");
      return { text: "ごめんね、いまは受け取れなかった。少し待って、もう一度ね。" };
    }
  }
  if (isText && !GUIDE.test(ev.message.text.normalize("NFKC").replace(/\s+/g, ""))) {
    const talk = await smallTalk(ev);
    if (talk) return talk;
  }
  // 案内の返事は、カード(Flex Message)も添える。送れないときは、テキストで返す
  const name = await nickFor(ev);
  return { text: answer(ev, name), flex: cardFor(ev, name ? `${name}さん` : "あなた", APP_URL), intro: ev.intro };
}

// 入力と返答を、履歴に残す。失敗しても、返信は止めない
let history;
async function recordHistory(ev, replyText) {
  const uid = ev.source && ev.source.userId;
  if (ev.type !== "message" || !ev.message || ev.message.type !== "text" || !uid) return;
  try {
    if (!history) history = createHistory({ store: getStore() });
    await history.record(uid, ev.message.text, replyText);
  } catch (e) {
    console.error("history failed", e && e.message);
    emit("HistoryFailed");
  }
}

exports.handler = async (e) => {
  const body = e.isBase64Encoded ? Buffer.from(e.body || "", "base64").toString() : e.body || "";
  const sig = (e.headers || {})["x-line-signature"];
  if (!verify(body, sig)) return { statusCode: 401, body: "invalid signature" };
  const events = JSON.parse(body).events || [];
  await Promise.allSettled(
    events.map(async (ev) => {
      let r;
      try {
        r = await respond(ev);
      } catch (e) {
        console.error("respond failed", e && e.message);
        await alertAdmin("bot", "返信の作成");
        throw e;
      }
      const { text, flex, image, intro } = r;
      await recordHistory(ev, text);
      return text && ev.replyToken ? reply(ev.replyToken, text, flex || null, image || null, intro || null) : null;
    }),
  );
  return { statusCode: 200, body: "ok" };
};
exports.answer = answer;
exports.verify = verify;
