import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("./api", () => ({ API: "http://x", api: vi.fn() }));
import { api } from "./api";
import { LineNotify } from "./LineNotify";

afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); });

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
});
