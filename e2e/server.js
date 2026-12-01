// 回帰テスト用の簡易サーバー。静的サイトと、メモリ上のAPI(実装と同じhandler)を1つのポートで返す
const http = require("http");
const fs = require("fs");
const path = require("path");
const B = path.join(__dirname, "..", "backend", "src");
const { createGame } = require(path.join(B, "game"));
const { createMemoryRepo } = require(path.join(B, "memory-repo"));
const { createHandler } = require(path.join(B, "handler"));

const content = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "backend", "content.sample.json"), "utf-8"));
const handler = createHandler(createGame(createMemoryRepo(content)), { staffKey: "testkey" });
const PORT = 8788;

http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/config.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(`window.APP_CONFIG={apiUrl:"http://localhost:${PORT}/api"};`);
  }
  if (url.pathname.startsWith("/api")) {
    const r = await handler({
      requestContext: { http: { method: req.method } },
      rawPath: url.pathname.slice(4),
      headers: req.headers,
      queryStringParameters: Object.fromEntries(url.searchParams),
      body: Buffer.concat(chunks).toString() || undefined,
    });
    res.writeHead(r.statusCode, r.headers);
    return res.end(r.isBase64Encoded ? Buffer.from(r.body, "base64") : r.body);
  }
  const f = url.pathname === "/staff.html" ? "staff.html" : "index.html";
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(fs.readFileSync(path.join(__dirname, "..", "site", f)));
}).listen(PORT);
