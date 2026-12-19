import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ClosedCard } from "./screens";

// 開催前・終了後の案内（issue #462の品質強化）。開始日時は日本時間で出し、
// サーバー設定の日時が壊れていても「Invalid Date」を利用者に見せない。
describe("ClosedCard", () => {
  it("開催前は開始日時を日本時間で案内する", () => {
    render(<ClosedCard status="before" opensAt="2026-12-20T00:00:00Z" />);
    expect(screen.getByText("まだ、始まっていません")).toBeInTheDocument();
    expect(screen.getByText(/12\/20 9:00 から、遊べます/)).toBeInTheDocument();
  });

  it("開始日時が無ければ開催日とだけ案内する", () => {
    render(<ClosedCard status="before" opensAt={null} />);
    expect(screen.getByText("開催日に、遊べます。もう少しだけ、お待ちください。")).toBeInTheDocument();
  });

  it("開始日時が不正な文字列でもInvalid Dateを表示しない", () => {
    render(<ClosedCard status="before" opensAt="not-a-date" />);
    expect(screen.getByText("開催日に、遊べます。もう少しだけ、お待ちください。")).toBeInTheDocument();
    expect(screen.queryByText(/Invalid Date/)).not.toBeInTheDocument();
  });

  it("終了後は開始日時に関わらず終了を案内する", () => {
    render(<ClosedCard status="closed" opensAt="2026-12-20T00:00:00Z" />);
    expect(screen.getByText("今回の開催は、終了しました")).toBeInTheDocument();
    expect(screen.getByText("ご参加ありがとうございました。次の開催を、お楽しみに。")).toBeInTheDocument();
  });
});
