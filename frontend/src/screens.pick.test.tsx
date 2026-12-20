import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("./api", () => ({ API: "http://x", api: vi.fn(), lsSet: vi.fn(), lsGet: vi.fn(() => null) }));
import { api } from "./api";
import { GroupCard, RoleCard } from "./screens";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("GroupCard・RoleCardの選択送信", () => {
  it("通信に失敗したら案内を出し、選び直せる", async () => {
    vi.mocked(api).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ step: "role" });
    const onPick = vi.fn();
    render(<GroupCard onPick={onPick} />);
    fireEvent.click(screen.getByText("おとな"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("もう一度選んでください"));
    expect(onPick).not.toHaveBeenCalled();
    expect((screen.getByText("こども") as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByText("こども"));
    await waitFor(() => expect(onPick).toHaveBeenCalledWith({ step: "role" }));
    expect(api).toHaveBeenLastCalledWith("/group", "POST", { group: "child" });
  });

  it("送信中はボタンを止めて二重送信しない", async () => {
    let resolveApi: (value: unknown) => void = () => {};
    vi.mocked(api).mockImplementationOnce(() => new Promise((resolve) => { resolveApi = resolve; }));
    const onPick = vi.fn();
    render(<RoleCard roles={["聞き手", "案内人"]} onPick={onPick} />);
    fireEvent.click(screen.getByText("聞き手"));
    await waitFor(() => expect((screen.getByText("案内人") as HTMLButtonElement).disabled).toBe(true));
    fireEvent.click(screen.getByText("案内人"));
    expect(api).toHaveBeenCalledTimes(1);
    resolveApi({ step: "play" });
    await waitFor(() => expect(onPick).toHaveBeenCalledWith({ step: "play" }));
  });

  it("役の通信失敗でも案内を出し、成功扱いにしない", async () => {
    vi.mocked(api).mockRejectedValueOnce(new Error("offline"));
    const onPick = vi.fn();
    render(<RoleCard roles={["聞き手"]} onPick={onPick} />);
    fireEvent.click(screen.getByText("聞き手"));
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(onPick).not.toHaveBeenCalled();
  });
});
