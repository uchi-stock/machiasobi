import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { StreetViewPast } from "./StreetViewPast";

// ストリートビューの過去画像の切替（#291）。Google Mapsは、代役を置いて確かめる
function stubMaps(status: string) {
  const setPano = vi.fn();
  const data = {
    location: { pano: "new" },
    time: [
      { pano: "new", date: new Date(2024, 4, 1) },
      { pano: "old", date: new Date(2019, 9, 1) },
    ],
  };
  (window as unknown as { google: unknown }).google = {
    maps: {
      StreetViewService: class {
        getPanorama(_req: unknown, cb: (d: unknown, s: string) => void) {
          cb(data, status);
        }
      },
      StreetViewPanorama: class {
        setPano = setPano;
      },
    },
  };
  return setPano;
}

describe("StreetViewPast", () => {
  afterEach(() => {
    delete (window as unknown as { google?: unknown }).google;
  });

  it("最新の撮影から出し、「前の撮影を見る」で過去へ切り替える", async () => {
    const setPano = stubMaps("OK");
    render(<StreetViewPast lat={35.6} lng={139.6} apiKey="k" />);
    expect(await screen.findByText("2024年5月ごろ")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "新しい撮影へ" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "前の撮影を見る" }));
    expect(setPano).toHaveBeenCalledWith("old");
    expect(screen.getByText("2019年10月ごろ")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "前の撮影を見る" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "新しい撮影へ" }));
    expect(setPano).toHaveBeenCalledWith("new");
    expect(screen.getByText("2024年5月ごろ")).toBeInTheDocument();
  });

  it("撮影が無い場所では、その旨を出す", async () => {
    stubMaps("ZERO_RESULTS");
    render(<StreetViewPast lat={35.6} lng={139.6} apiKey="k" />);
    expect(await screen.findByText("この場所には、ストリートビューがありません")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "前の撮影を見る" })).not.toBeInTheDocument();
  });
  it("埋め込みの読み込みに失敗したら、地図のリンクに切り替わる(#677)", async () => {
    render(<StreetViewPast lat={35.6} lng={139.6} apiKey="k" />);
    const script = document.head.querySelector('script[src*="maps.googleapis.com"]') as HTMLScriptElement;
    fireEvent.error(script);
    const link = await screen.findByRole("link", { name: "ストリートビューを開く" });
    expect(link).toHaveAttribute("href", expect.stringContaining("viewpoint=35.6,139.6"));
    expect(document.getElementById("streetview")).toBeNull();
    script.remove();
  });

  it("鍵の誤り(認証の失敗)をGoogleが知らせたら、地図のリンクに切り替わる(#677)", async () => {
    stubMaps("OK");
    render(<StreetViewPast lat={35.6} lng={139.6} apiKey="bad" />);
    expect(await screen.findByText("2024年5月ごろ")).toBeInTheDocument();
    act(() => (window as unknown as { gm_authFailure: () => void }).gm_authFailure());
    expect(await screen.findByRole("link", { name: "ストリートビューを開く" })).toBeInTheDocument();
  });
});
