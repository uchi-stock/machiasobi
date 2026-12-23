"use strict";

// テスト用のin-memory実装（repo.jsと同じインターフェース）
function createMemoryRepo(course) {
  const progress = new Map();
  const rewards = new Map();
  const stats = {};
  const images = new Map();
  const rooms = new Map();
  const clientErrors = [];
  const events = [];
  const links = new Map();
  let current = course;
  return {
    async replaceCourse(items) {
      const strip = ({ PK, SK, ...rest }) => rest;
      const meta = items.find((i) => i.SK === "META");
      const spots = items.filter((i) => i.SK.startsWith("SPOT#")).sort((a, b) => a.SK.localeCompare(b.SK));
      current = { meta: strip(meta), spots: spots.map(strip) };
    },
    async createRoom(room, nowMs = Date.now()) {
      const old = rooms.get(room.code);
      if (old && old.expiresAtMs >= nowMs) return false;
      rooms.set(room.code, JSON.parse(JSON.stringify(room)));
      return true;
    },
    async getRoom(code) {
      return rooms.has(code) ? JSON.parse(JSON.stringify(rooms.get(code))) : null;
    },
    async updateRoom(room, expectedV) {
      const cur = rooms.get(room.code);
      if (!cur || cur.v !== expectedV) return false;
      rooms.set(room.code, JSON.parse(JSON.stringify({ ...room, v: expectedV + 1 })));
      return true;
    },
    async putImage(id, contentType, data) {
      images.set(id, { contentType, data });
    },
    async getImage(id) {
      return images.get(id) || null;
    },
    async incrStat(name) {
      stats[name] = (stats[name] || 0) + 1;
    },
    async takeDaily(name, cap) { // 3つ目の引数(ttlSec)は、メモリ上では要らない
      if ((stats[name] || 0) >= cap) return false;
      stats[name] = (stats[name] || 0) + 1;
      return true;
    },
    async putEvent(e) {
      events.push({ ...e });
    },
    async listEvents(sinceMs) {
      return events.filter((e) => e.at > sinceMs).map((e) => ({ ...e }));
    },
    async putLink(player, link) {
      links.set(player, { ...link });
    },
    async getLink(player) {
      return links.has(player) ? { ...links.get(player) } : null;
    },
    async delLink(player) {
      links.delete(player);
    },
    async listLinks() {
      return [...links].map(([player, l]) => ({ player, ...l }));
    },
    async putClientError(item) {
      clientErrors.unshift({ ...item });
    },
    async listClientErrors(limit = 50) {
      return clientErrors.slice(0, limit).map((e) => ({ ...e }));
    },
    async getStats() {
      return { ...stats };
    },
    async putReward(code, data) {
      rewards.set(code, { ...data });
    },
    async getReward(code) {
      return rewards.has(code) ? { ...rewards.get(code) } : null;
    },
    // 未使用のときだけ、使用済みにする。すでに使用済みなら、falseを返す
    async markRewardUsed(code, usedAt) {
      const r = rewards.get(code);
      if (!r || r.usedAt) return false;
      r.usedAt = usedAt;
      return true;
    },
    async getCourse() {
      return current;
    },
    async getProgress(id) {
      return progress.get(id) ? JSON.parse(JSON.stringify(progress.get(id))) : null;
    },
    async listProgress() {
      return [...progress.entries()].map(([userId, p]) => ({ userId, progress: JSON.parse(JSON.stringify(p)), updatedAt: p.updatedAt || null }));
    },
    async putProgress(id, p) {
      progress.set(id, JSON.parse(JSON.stringify(p)));
    },
  };
}

module.exports = { createMemoryRepo };
