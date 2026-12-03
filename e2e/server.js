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
  if (url.pathname === "/config.js" || url.pathname === "/machiasobi/config.js") {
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
  // 運営画面の共通フォント。本番(hosting-deploy.yml)と同じ作り方で返す(#217)
  const fontDir = path.join(__dirname, "..", "frontend", "node_modules", "@fontsource", "m-plus-rounded-1c");
  if (url.pathname === "/fonts.css" && fs.existsSync(fontDir)) {
    const css = ["400.css", "700.css"].map((n) => fs.readFileSync(path.join(fontDir, n), "utf-8")).join("\n")
      .replace(/url\(\.\/files\/([^)]*\.woff2)\) format\(.woff2.\), url\([^)]*\.woff\) format\(.woff.\)/g, 'url(/fonts/$1) format("woff2")');
    res.setHeader("Content-Type", "text/css");
    return res.end(css);
  }
  if (url.pathname.startsWith("/fonts/")) {
    const name = path.basename(url.pathname);
    const file = path.join(fontDir, "files", name);
    if (/^[\w.-]+\.woff2$/.test(name) && fs.existsSync(file)) {
      res.setHeader("Content-Type", "font/woff2");
      return res.end(fs.readFileSync(file));
    }
  }
  // 出題の画像(本番は、CloudFrontが /img/ を配る)。E2Eでも同じ場所から返す(#224)
  if (url.pathname.startsWith("/img/")) {
    const file = path.join(__dirname, "..", "site", "img", path.basename(url.pathname));
    if (fs.existsSync(file)) {
      res.setHeader("Content-Type", { ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg" }[path.extname(file)] || "application/octet-stream");
      return res.end(fs.readFileSync(file));
    }
  }
  // 新しい画面(frontend/dist)。ビルド済みのものを /next/ で返す
  if (url.pathname.startsWith("/next/")) {
    const dist = path.join(__dirname, "..", "frontend", "dist");
    const rel = url.pathname.slice("/next/".length) || "index.html";
    const file = path.join(dist, path.normalize(rel).replace(/^(\.\.[/\\])+/, ""));
    const types = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html; charset=utf-8", ".map": "application/json", ".woff2": "font/woff2", ".woff": "font/woff", ".svg": "image/svg+xml" };
    if (file.startsWith(dist) && fs.existsSync(file) && fs.statSync(file).isFile()) {
      res.setHeader("Content-Type", types[path.extname(file)] || "application/octet-stream");
      return res.end(fs.readFileSync(file));
    }
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.end(fs.readFileSync(path.join(dist, "index.html")));
  }
  const f = url.pathname === "/staff.html" ? "staff.html" : "index.html";
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(fs.readFileSync(path.join(__dirname, "..", "site", f)));
}).listen(PORT);
