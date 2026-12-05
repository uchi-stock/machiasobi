// 試作用の仮のplayer。素材ができるまで、合成音(sfx.tsのbeep)で代わりに鳴らす。bgm・ambient・voiceは、素材が来るまで、鳴らさない
import { beep } from "../sfx";
import type { Player, StepKind } from "./scene";

const SE_TONES: Record<string, [number, number]> = {
  "radar-ping": [880, 0.15],
  reveal: [1047, 0.4],
};

export const tonePlayer: Player = {
  play(kind: StepKind, id: string) {
    if (kind !== "se") return;
    const t = SE_TONES[id];
    if (t) beep(t[0], t[1], "sine", 0.22);
  },
  stop() {
    /* 合成音は、短いので、止めない */
  },
};
