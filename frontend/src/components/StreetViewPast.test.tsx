import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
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
});
