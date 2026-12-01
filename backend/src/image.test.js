"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { parseImage, sniff, MAX_BYTES } = require("./image");
const { createGame } = require("./game");
const { createMemoryRepo } = require("./memory-repo");
const { createHandler } = require("./handler");

const jpeg = (n = 50) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(n, 1)]);
const png = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20, 2)]);
const webp = () => Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP"), Buffer.alloc(8)]);

test("画像の種類は、先頭のバイト列で判定する", () => {
  assert.equal(sniff(jpeg()), "image/jpeg");
  assert.equal(sniff(png()), "image/png");
  assert.equal(sniff(webp()), "image/webp");
  assert.equal(sniff(Buffer.from("<svg onload=alert(1)>")), null); // SVG・HTMLは、受け付けない
  assert.equal(sniff(Buffer.from("GIF89a....")), null);
});

test("検査: 不正なbase64・空・大きすぎる・画像でないものは、拒否する", () => {
  assert.throws(() => parseImage("!!!"), /不正/);
  assert.throws(() => parseImage(""), /不正|空/);
  assert.throws(() => parseImage(Buffer.alloc(MAX_BYTES + 1, 1).toString("base64")), /大きすぎ/);
  assert.throws(() => parseImage(Buffer.from("hello world, not an image").toString("base64")), /JPEG/);
  const ok = parseImage(jpeg().toString("base64"));
  assert.match(ok.id, /^[a-f0-9]{16}$/);
  assert.equal(ok.contentType, "image/jpeg");
});

const course = { meta: { roles: ["A役"], finalAnswers: ["x"] }, spots: [{ name: "s", lat: 35, lng: 139, question: "q", answers: ["a"] }] };
const handler = createHandler(createGame(createMemoryRepo(course)), { staffKey: "k" });
const call = (method, path, headers, body) => handler({ requestContext: { http: { method } }, rawPath: path, headers: headers || {}, body: body ? JSON.stringify(body) : undefined });

test("画像API: スタッフだけが登録でき、公開のGETで、バイナリを返す。不正なものは400", async () => {
  const data = jpeg(100).toString("base64");
  assert.equal((await call("POST", "/staff/image", {}, { data })).statusCode, 401);
  const reg = await call("POST", "/staff/image", { "x-staff-key": "k" }, { data });
  assert.equal(reg.statusCode, 200);
  const { image } = JSON.parse(reg.body);
  assert.match(image, /^u\/[a-f0-9]{16}$/);
  const got = await call("GET", "/img/" + image.slice(2));
  assert.equal(got.statusCode, 200);
  assert.equal(got.isBase64Encoded, true);
  assert.equal(got.headers["Content-Type"], "image/jpeg");
  assert.equal(got.headers["X-Content-Type-Options"], "nosniff");
  assert.equal(got.body, data);
  assert.equal((await call("POST", "/staff/image", { "x-staff-key": "k" }, { data: Buffer.from("not an image at all").toString("base64") })).statusCode, 400);
  assert.equal((await call("GET", "/img/0000000000000000")).statusCode, 404);
  assert.equal((await call("GET", "/img/NOT-VALID")).statusCode, 401); // idの形式に合わない: 通常の認証経路へ
});

test("コンテンツ: 登録した画像（u/…）を、出題の画像に指定できる", () => {
  const { validate } = require("../scripts/seed");
  const spot = (image) => ({ meta: { roles: ["A"], finalAnswers: ["x"] }, spots: [{ name: "x", question: "q", lat: 1, lng: 1, answers: ["a"], image }] });
  assert.doesNotThrow(() => validate(spot("u/0123456789abcdef")));
  assert.throws(() => validate(spot("u/xyz")), /image/);
});
