import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
});

// jsdomにはcanvasの描画が無い。既定では「未実装」のエラーが出るため、描画しないものとして扱う
HTMLCanvasElement.prototype.getContext = () => null;
