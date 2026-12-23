"use strict";
// WebhookのURLをLINEへ設定し、疎通を確認する。トークンの前後の空白は除く
// 公開リポジトリのActionsログとJob Summaryに出るため、成功のときは、状態だけを出す(応答の中身は出さない。#550)
const token = (process.env.LINE_TOKEN || "").trim();
const endpoint = (process.argv[2] || "").trim();
const base = "https://api.line.me/v2/bot";

async function call(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const line = describeResult(method, path, res, await res.text());
  console.log(line);
  console.log(`::notice::${line}`);
  return res.ok;
}

// 失敗のときだけ、原因をたどれるよう、応答の先頭300文字を付ける。長い英数字(トークンの形)は伏せる
function describeResult(method, path, res, text) {
  const head = `${method} ${path} -> HTTP ${res.status}`;
  if (res.ok) return head;
  return `${head} ${String(text).slice(0, 300).replace(/[A-Za-z0-9._/+=-]{24,}/g, "<伏せた>")}`;
}

async function main() {
  console.log(`トークンの長さ: ${token.length}`);
  const okInfo = await call("GET", "/info");
  const okSet = await call("PUT", "/channel/webhook/endpoint", { endpoint });
  const okTest = await call("POST", "/channel/webhook/test", { endpoint });
  if (!(okInfo && okSet && okTest)) process.exit(1);
}

if (require.main === module) main();

module.exports = { describeResult };
