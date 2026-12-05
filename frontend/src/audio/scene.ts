// シーン定義に沿って、音を時間どおりに鳴らす(#276)。音の出し方(player)は、差し替えられる。
// 試作は、合成音(tonePlayer)。素材ができたら、実音源のplayerへ替える。非対応の環境では、鳴らないだけで例外を出さない
export type StepKind = "bgm" | "se" | "voice" | "ambient" | "stop";
export interface Step {
  at: number; // シーン開始からのミリ秒
  kind: StepKind;
  id: string; // 素材ID(stopは、止める種類の素材ID。省略時は全部)
}
export interface Scene {
  scene: string;
  durationMs: number;
  steps: Step[];
}
export interface Player {
  play(kind: StepKind, id: string): void;
  stop(id?: string): void;
}

const KINDS: StepKind[] = ["bgm", "se", "voice", "ambient", "stop"];

// 定義の誤りを、再生の前に見つける。問題があれば、メッセージの配列を返す
export function validateScene(s: Scene): string[] {
  const errs: string[] = [];
  if (!s.scene) errs.push("sceneが空");
  if (!Number.isFinite(s.durationMs) || s.durationMs <= 0) errs.push("durationMsが0以下");
  let last = -1;
  s.steps.forEach((st, i) => {
    if (!KINDS.includes(st.kind)) errs.push(`steps[${i}]: kindが不正`);
    if (!Number.isFinite(st.at) || st.at < 0 || st.at > s.durationMs) errs.push(`steps[${i}]: atが範囲外`);
    if (st.at < last) errs.push(`steps[${i}]: atが昇順でない`);
    last = st.at;
  });
  return errs;
}

type Timers = { set: (fn: () => void, ms: number) => unknown; clear: (h: unknown) => void };
const realTimers: Timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) };

// シーンを再生し、取り消し関数を返す。定義が不正なときは、鳴らさない
export function playScene(scene: Scene, player: Player, timers: Timers = realTimers): () => void {
  if (validateScene(scene).length > 0) return () => undefined;
  const handles = scene.steps.map((st) =>
    timers.set(() => {
      try {
        if (st.kind === "stop") player.stop(st.id || undefined);
        else player.play(st.kind, st.id);
      } catch {
        /* 音が鳴らないだけ */
      }
    }, st.at),
  );
  const end = timers.set(() => player.stop(), scene.durationMs);
  return () => {
    handles.forEach((h) => timers.clear(h));
    timers.clear(end);
    try {
      player.stop();
    } catch {
      /* 音が鳴らないだけ */
    }
  };
}
