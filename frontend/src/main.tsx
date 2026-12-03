import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// 共通フォント(M PLUS Rounded 1c)は、npmでバンドルする。Google Fonts CDNは使わない（開発共通 frontend-ui-conventions.md）
import "@fontsource/m-plus-rounded-1c/400.css";
import "@fontsource/m-plus-rounded-1c/700.css";
import "bootstrap/dist/css/bootstrap.min.css";
// 開発共通のテーマ(common-theme.cssを含む)。アプリ固有の色は、styles.cssで上書きする
import "../../dev-standards/shared/ui/bootstrap-theme.css";
import "./styles.css";
import { App } from "./App";
import { installGlobalErrorReporting } from "./report";

installGlobalErrorReporting();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
