"use strict";

// テスト用のin-memory実装（repo.jsと同じインターフェース）
function createMemoryRepo(course) {
  const progress = new Map();
  const rewards = new Map();
  const stats = {};
  const images = new Map();
  let current = course;
  return {
    async replaceCourse(items) {
      const strip = ({ PK, SK, ...rest }) => rest;
      const meta = items.find((i) => i.SK === "META");
      const spots = items.filter((i) => i.SK.startsWith("SPOT#")).sort((a, b) => a.SK.localeCompare(b.SK));
      current = { meta: strip(meta), spots: spots.map(strip) };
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
    async putProgress(id, p) {
      progress.set(id, JSON.parse(JSON.stringify(p)));
    },
  };
}

module.exports = { createMemoryRepo };
