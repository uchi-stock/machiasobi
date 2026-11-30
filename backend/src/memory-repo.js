"use strict";

// テスト用のin-memory実装（repo.jsと同じインターフェース）
function createMemoryRepo(course) {
  const progress = new Map();
  const rewards = new Map();
  const stats = {};
  return {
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
      return course;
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
