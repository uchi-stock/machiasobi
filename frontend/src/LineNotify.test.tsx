import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("./api", () => ({ API: "http://x", api: vi.fn() }));
import { api } from "./api";
import { LineNotify } from "./LineNotify";

afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); delete (window as unknown as { liff?: unknown }).liff; });
const inLine = () => { (window as unknown as { liff: unknown }).liff = { isLoggedIn: () => true, getAccessToken: () => "tok" }; };

describe("LineNotify", () => {
  it("始める前は出さない", () => {
    render(<LineNotify started={false} acked />);
    expect(document.getElementById("line-notify")).toBeNull();
  });
  it("コードでつなぎ、やめられる", async () => {
    vi.mocked(api).mockResolvedValueOnce({ linked: true }).mockResolvedValueOnce({ linked: false });
    render(<LineNotify started acked />);
    fireEvent.change(document.getElementById("line-code")!, { target: { value: "123456" } });
    fireEvent.click(screen.getByText("つなぐ"));
    await waitFor(() => expect(document.getElementById("line-unlink")).not.toBeNull());
    expect(api).toHaveBeenCalledWith("/link", "POST", { code: "123456" });
    fireEvent.click(screen.getByText("通知をやめる"));
    await waitFor(() => expect(document.getElementById("line-link")).not.toBeNull());
  });
  it("違うコードは、理由を出す", async () => {
    vi.mocked(api).mockResolvedValueOnce({ linked: false, reason: "invalid" });
    render(<LineNotify started acked />);
    fireEvent.change(document.getElementById("line-code")!, { target: { value: "000000" } });
    fireEvent.click(screen.getByText("つなぐ"));
    await waitFor(() => expect(document.getElementById("line-msg")?.textContent).toContain("コードが違う"));
  });
  it("LINEの中では、コード無しで自動で連携する", async () => {
    inLine();
    vi.mocked(api).mockResolvedValueOnce({ linked: true });
    render(<LineNotify started acked />);
    await waitFor(() => expect(document.getElementById("line-unlink")).not.toBeNull());
    expect(api).toHaveBeenCalledWith("/link/auto", "POST", {}, { "X-Line-Access-Token": "tok" });
  });
  it("自分でやめた人・LINEの外では、自動で連携しない", async () => {
    inLine();
    localStorage.setItem("lineNotify", "0");
    render(<LineNotify started acked />);
    expect(api).not.toHaveBeenCalled();
    cleanup();
    localStorage.clear();
    delete (window as unknown as { liff?: unknown }).liff;
    render(<LineNotify started acked />);
    expect(api).not.toHaveBeenCalled();
    expect(document.getElementById("line-code")).not.toBeNull();
  });
});
