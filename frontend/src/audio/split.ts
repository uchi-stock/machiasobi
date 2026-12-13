// シーンを、自動で鳴らす部分(効果音・環境音)と、ボタンで鳴らす部分(声の読み上げ・BGM)に分ける(#276, #381)
// BGMは、デフォルトでオフ。ユーザーがオンにしたときだけ鳴らす
import type { Scene } from "./scene";

const VOICE_GAP_MS = 6000; // 読み上げは、続けて鳴らす(元の時刻は、使わない)

// BGMの部分: BGMを鳴らす・止める手順だけ。止める手順は、BGMのIDを指すものだけ
export function bgmIdsOf(scene: Scene): string[] {
  return [...new Set(scene.steps.filter((s) => s.kind === "bgm" && s.id).map((s) => s.id as string))];
}

const BGM_HOLD_MS = 60 * 60 * 1000; // BGMは、ユーザーが止めるまで流す(最後の手順から1時間を上限にする)

// BGMの手順を、押した瞬間から始まるようにずらす。最後まで流れたら、止めずに残す
function bgmScene(scene: Scene, steps: Scene["steps"]): Scene {
  const base = steps.length ? steps[0].at : 0;
  const shifted = steps.map((s) => ({ ...s, at: s.at - base }));
  const last = shifted.length ? shifted[shifted.length - 1].at : 0;
  return { ...scene, scene: scene.scene + "-bgm", durationMs: last + BGM_HOLD_MS, steps: shifted };
}

export function splitScene(scene: Scene): { auto: Scene; voice: Scene; bgm: Scene } {
  const voices = scene.steps.filter((s) => s.kind === "voice");
  const bgmIds = bgmIdsOf(scene);
  const isBgmStep = (s: Scene["steps"][number]) => s.kind === "bgm" || (s.kind === "stop" && Boolean(s.id) && bgmIds.includes(s.id as string));
  return {
    auto: { ...scene, steps: scene.steps.filter((s) => s.kind !== "voice" && !isBgmStep(s)) },
    bgm: bgmScene(scene, scene.steps.filter(isBgmStep)),
    voice: { ...scene, scene: scene.scene + "-voice", durationMs: voices.length * VOICE_GAP_MS, steps: voices.map((s, i) => ({ ...s, at: i * VOICE_GAP_MS })) },
  };
}
