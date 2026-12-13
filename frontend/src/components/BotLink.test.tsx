import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { BOT_URL, BotLink } from "./BotLink";

describe("BotLink", () => {
  it("botの友だち追加ページへのリンクを出す", () => {
    render(<BotLink />);
    const a = screen.getByRole("link", { name: "LINE botを友だちに追加する" });
    expect(a).toHaveAttribute("href", BOT_URL);
    expect(a).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });

  it("IDの@は、URLエンコードする", () => {
    expect(BOT_URL).toMatch(/^https:\/\/line\.me\/R\/ti\/p\/%40[0-9a-z]+$/);
  });
});
