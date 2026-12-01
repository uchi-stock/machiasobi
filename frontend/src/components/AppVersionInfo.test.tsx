import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AppVersionInfo, formatBuildTime } from "./AppVersionInfo";

describe("AppVersionInfo", () => {
  it("バージョン・コミット・更新日時を出す", () => {
    render(<AppVersionInfo version="1.2.3" commit="abc1234" buildTime="2026-12-01T03:04:00Z" />);
    expect(screen.getByText(/v1\.2\.3 \(abc1234\) \/ 更新日時: 2026\/12\/01/)).toBeInTheDocument();
  });

  it("コミットが無いとき(手元のビルド)は、括弧を出さない", () => {
    render(<AppVersionInfo version="0.0.0" commit="" buildTime="2026-12-01T03:04:00Z" />);
    expect(screen.getByText(/^v0\.0\.0 \/ 更新日時/)).toBeInTheDocument();
  });

  it("日時が読めないときは、ハイフンにする", () => {
    expect(formatBuildTime("x")).toBe("-");
  });
});
