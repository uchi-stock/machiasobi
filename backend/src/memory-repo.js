"use strict";

// テスト用のin-memory実装（repo.jsと同じインターフェース）
function createMemoryRepo(course) {
  const progress = new Map();
  return {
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
