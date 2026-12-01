"use strict";

const crypto = require("crypto");

const MAX_BYTES = 300 * 1024; // 画面側で、長辺1024pxのJPEGに縮小して送る。DynamoDBの1アイテムの上限(400KB)に収める

// ファイルの先頭のバイト列で、画像の種類を確かめる（申告された種類は、信用しない）
function sniff(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length > 12 && buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "image/webp";
  return null;
}

// base64の画像を検査して、保存用のデータにする。不正なら、メッセージつきで投げる
function parseImage(base64) {
  if (typeof base64 !== "string" || !/^[A-Za-z0-9+/=]+$/.test(base64)) throw new Error("画像のデータが不正です");
  const buf = Buffer.from(base64, "base64");
  if (buf.length === 0) throw new Error("画像が空です");
  if (buf.length > MAX_BYTES) throw new Error("画像が大きすぎます（300KBまで）");
  const type = sniff(buf);
  if (!type) throw new Error("画像は、JPEG・PNG・WebPのいずれかにしてください");
  return { id: crypto.randomBytes(8).toString("hex"), contentType: type, data: buf };
}

module.exports = { parseImage, sniff, MAX_BYTES };
