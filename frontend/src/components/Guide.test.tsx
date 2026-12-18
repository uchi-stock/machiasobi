import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Guide } from "./Guide";

// 遊び方（Guide）は初回だけ開いておき、閉じたら次からは閉じたままにする。
// 未テストだったコンポーネントの回帰テスト（issue #462の品質強化）。
describe("Guide", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("初回は開いた状態で、手順が読める", () => {
    render(<Guide />);
    const details = screen.getByText("気配の聞き方").closest("details");
    expect(details).not.toBeNull();
    expect(details?.open).toBe(true);
    expect(screen.getByText("役を選び、記憶の聴き手になる。")).toBeInTheDocument();
  });

  it("閉じると既読として保存され、次回は閉じた状態で出る", () => {
    const { unmount } = render(<Guide />);
    const details = screen.getByText("気配の聞き方").closest("details");
    if (!details) throw new Error("detailsが見つかりません");
    details.open = false;
    fireEvent(details, new Event("toggle"));
    expect(localStorage.getItem("machiasobi-guide-seen")).toBe("1");
    unmount();

    render(<Guide />);
    const reopened = screen.getByText("気配の聞き方").closest("details");
    expect(reopened?.open).toBe(false);
  });

  it("既読でも開き直せて、開いただけでは既読は消えない", () => {
    localStorage.setItem("machiasobi-guide-seen", "1");
    render(<Guide />);
    const details = screen.getByText("気配の聞き方").closest("details");
    if (!details) throw new Error("detailsが見つかりません");
    expect(details.open).toBe(false);
    details.open = true;
    fireEvent(details, new Event("toggle"));
    expect(details.open).toBe(true);
    expect(localStorage.getItem("machiasobi-guide-seen")).toBe("1");
  });
});
