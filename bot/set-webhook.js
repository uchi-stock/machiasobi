"use strict";
// WebhookのURLをLINEへ設定し、疎通を確認する。トークンの前後の空白は除く
const token = (process.env.LINE_TOKEN || "").trim();
const endpoint = (process.argv[2] || "").trim();
const base = "https://api.line.me/v2/bot";

async function call(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const line = `${method} ${path} -> HTTP ${res.status} ${text}`;
  console.log(line);
  console.log(`::notice::${line}`);
  return res.ok;
}

(async () => {
  console.log(`トークンの長さ: ${token.length}`);
  const okInfo = await call("GET", "/info");
  const okSet = await call("PUT", "/channel/webhook/endpoint", { endpoint });
  const okTest = await call("POST", "/channel/webhook/test", { endpoint });
  if (!(okInfo && okSet && okTest)) process.exit(1);
})();
