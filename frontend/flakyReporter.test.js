/* global process, console */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import FlakyReporter from "./flakyReporter.js";

// #462 の品質強化の一環。CIでやり直し(retry)により通った不安定なテストを
// ログとJob Summaryへ残すreporterに直接のテストが無かったため、
// 不安定なテストがある場合だけ一覧を出す契約を固定する。
function testModule(moduleId, tests) {
  return {
    moduleId,
    children: { allTests: () => tests },
  };
}

function testCase(fullName, diagnostic) {
  return { fullName, diagnostic: () => diagnostic };
}

describe("FlakyReporter", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.GITHUB_STEP_SUMMARY;
  });

  it("やり直しで通ったテストが無ければ何も出さない", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const reporter = new FlakyReporter();
    reporter.onTestRunEnd([
      testModule(`${process.cwd()}/src/a.test.ts`, [
        testCase("通常に通る", { flaky: false, retryCount: 0 }),
        testCase("診断情報が無い", undefined),
      ]),
    ]);
    expect(log).not.toHaveBeenCalled();
  });

  it("やり直しで通ったテストを相対パス・回数付きでログとJob Summaryへ出す", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const summary = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), "flaky-reporter-")),
      "summary.md"
    );
    process.env.GITHUB_STEP_SUMMARY = summary;
    const reporter = new FlakyReporter();
    reporter.onTestRunEnd([
      testModule(`${process.cwd()}/src/a.test.ts`, [
        testCase("たまに落ちる", { flaky: true, retryCount: 2 }),
        testCase("通常に通る", { flaky: false, retryCount: 0 }),
      ]),
    ]);
    expect(log).toHaveBeenCalledTimes(1);
    const logged = log.mock.calls[0][0];
    expect(logged).toContain("## 不安定なテスト（やり直しで通った）");
    expect(logged).toContain("- src/a.test.ts > たまに落ちる（やり直し 2 回）");
    expect(logged).not.toContain("通常に通る");
    const written = fs.readFileSync(summary, "utf8");
    expect(written).toContain("- src/a.test.ts > たまに落ちる（やり直し 2 回）");
    fs.rmSync(path.dirname(summary), { recursive: true, force: true });
  });
});
