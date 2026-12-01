import { useShake } from "./hooks/useShake";

// 移行の足場。画面は、ゲーム画面、運営画面の順に、ここへ移す
export function App() {
  const { supported } = useShake(() => {});
  return (
    <main className="container py-4">
      <h1 className="h4">仙川 千の釜の謎</h1>
      <p className="text-secondary">新しい画面へ移行中です。</p>
      <p className="small">端末の加速度センサー: {supported ? "使えます" : "使えません"}</p>
    </main>
  );
}
