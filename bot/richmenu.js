"use strict";

// LINEのリッチメニューを作り、全員の既定にする。何度実行しても、同じ名前のメニューは1つだけ残る。
//   左: スタート（アプリを開く）／中: つぶやく（メッセージを送る）／右: ヒント（メッセージを送る）
const fs = require("fs");
const path = require("path");

const NAME = "machiasobi-main";
const API = "https://api.line.me/v2/bot";
const DATA = "https://api-data.line.me/v2/bot";
const W = 2500;
const H = 843;

function menuBody(startUrl) {
  const third = Math.floor(W / 3);
  const area = (i, action) => ({ bounds: { x: i * third, y: 0, width: i === 2 ? W - 2 * third : third, height: H }, action });
  return {
    size: { width: W, height: H },
    selected: true,
    name: NAME,
    chatBarText: "メニュー",
    areas: [
      area(0, { type: "uri", label: "スタート", uri: startUrl }),
      area(1, { type: "message", label: "つぶやく", text: "つぶやく" }),
      area(2, { type: "message", label: "ヒント", text: "ヒント" }),
    ],
  };
}

async function deployRichMenu({ fetch: f = fetch, token, png, startUrl }) {
  const auth = { Authorization: `Bearer ${token}` };
  const json = { ...auth, "Content-Type": "application/json" };
  const must = async (res, what) => {
    if (!res.ok) throw new Error(`${what}: HTTP ${res.status} ${await res.text()}`);
    return res;
  };
  const before = await (await must(await f(`${API}/richmenu/list`, { headers: auth }), "一覧")).json();
  const created = await (await must(await f(`${API}/richmenu`, { method: "POST", headers: json, body: JSON.stringify(menuBody(startUrl)) }), "作成")).json();
  const id = created.richMenuId;
  await must(await f(`${DATA}/richmenu/${id}/content`, { method: "POST", headers: { ...auth, "Content-Type": "image/png" }, body: png }), "画像のアップロード");
  await must(await f(`${API}/user/all/richmenu/${id}`, { method: "POST", headers: auth }), "既定に設定");
  // 古い同名のメニューを消す（新しいものを既定にしたあと）
  for (const m of before.richmenus || []) {
    if (m.name === NAME && m.richMenuId !== id) await must(await f(`${API}/richmenu/${m.richMenuId}`, { method: "DELETE", headers: auth }), "古いメニューの削除");
  }
  return id;
}

async function main() {
  const token = (process.env.LINE_TOKEN || "").trim();
  const startUrl = process.env.RICHMENU_START_URL || "https://miniapp.line.me/2012900620-yzLWV6Jn?src=line-richmenu"; // リッチメニューの経路(#413)
  const png = fs.readFileSync(path.join(__dirname, "richmenu.png"));
  const id = await deployRichMenu({ token, png, startUrl });
  console.log(`リッチメニューを設定しました: ${id}`);
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });
module.exports = { deployRichMenu, menuBody, NAME };
