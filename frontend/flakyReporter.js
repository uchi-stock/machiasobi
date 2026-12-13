/* global process, console */
// やり直し(retry)で通ったテスト(不安定なテスト)を、一覧にして出す。
// CIでは、失敗をやり直して緑にするため、見えなくならないよう、ログとJob Summaryへ必ず残す
import fs from "node:fs";

export default class FlakyReporter {
  onTestRunEnd(testModules) {
    const flaky = [];
    for (const m of testModules) {
      for (const t of m.children.allTests()) {
        const d = t.diagnostic();
        if (d && d.flaky) flaky.push(`${m.moduleId.replace(process.cwd() + "/", "")} > ${t.fullName}（やり直し ${d.retryCount} 回）`);
      }
    }
    if (flaky.length === 0) return;
    const lines = ["## 不安定なテスト（やり直しで通った）", "", ...flaky.map((f) => `- ${f}`), "", "原因を調べて直すこと。やり直しは、応急処置である。"];
    console.log(`\n${lines.join("\n")}\n`);
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`);
  }
}
