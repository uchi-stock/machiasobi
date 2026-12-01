import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
});

// jsdomにはcanvasの描画が無い。既定では「未実装」のエラーが出るため、描画しないものとして扱う
HTMLCanvasElement.prototype.getContext = () => null;

// ビルド時にViteのdefineが埋め込む値。テストでは、固定の値を使う
Object.assign(globalThis, { __APP_VERSION__: "0.0.0", __APP_BUILD_TIME__: "2026-01-01T00:00:00Z", __APP_COMMIT__: "" });
