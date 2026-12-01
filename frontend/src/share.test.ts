import { describe, expect, it } from "vitest";
import { buildShareMessage } from "./share";

describe("buildShareMessage", () => {
  it("誘いのカードを作り、ボタンはミニアプリのURLを指す", () => {
    const m = buildShareMessage("https://example.com/x");
    expect(m.type).toBe("flex");
    expect(m.contents.footer.contents[0].action.uri).toBe("https://example.com/x");
  });

  it("答えや引換コードにあたる文言を含まない", () => {
    const s = JSON.stringify(buildShareMessage());
    expect(s).not.toMatch(/引換コード|reward|千の釜に水が戻った/);
  });

  it("httpsでないURLは、受け付けない", () => {
    expect(() => buildShareMessage("http://x")).toThrow();
  });
});
