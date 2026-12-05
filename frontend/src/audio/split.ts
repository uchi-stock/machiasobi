// シーンを、自動で鳴らす部分(効果音・BGM・環境音)と、ボタンで鳴らす部分(声の読み上げ)に分ける(#276)
import type { Scene } from "./scene";

const VOICE_GAP_MS = 6000; // 読み上げは、続けて鳴らす(元の時刻は、使わない)

export function splitScene(scene: Scene): { auto: Scene; voice: Scene } {
  const voices = scene.steps.filter((s) => s.kind === "voice");
  return {
    auto: { ...scene, steps: scene.steps.filter((s) => s.kind !== "voice") },
    voice: { ...scene, scene: scene.scene + "-voice", durationMs: voices.length * VOICE_GAP_MS, steps: voices.map((s, i) => ({ ...s, at: i * VOICE_GAP_MS })) },
  };
}
