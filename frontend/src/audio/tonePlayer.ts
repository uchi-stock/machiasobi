// 試作用の仮の効果音。素材ができるまで、合成音(sfx.tsのbeep)で鳴らす。実音源は、manager.tsが鳴らす
import { beep } from "../sfx";
import { createAudioManager, type El, type Manifest } from "./manager";
import manifestJson from "./manifest.json";

type Note = [delayMs: number, freq: number, dur: number, type: OscillatorType, gain: number];
const SE_NOTES: Record<string, Note[]> = {
  "radar-ping": [[0, 880, 0.15, "sine", 0.22], [140, 1320, 0.12, "sine", 0.12]],
  reveal: [[0, 523, 0.2, "sine", 0.22], [120, 659, 0.2, "sine", 0.22], [240, 784, 0.2, "sine", 0.22], [360, 1047, 0.45, "sine", 0.22]],
};

export function synthSe(id: string): void {
  (SE_NOTES[id] ?? []).forEach(([d, f, dur, type, g]) => setTimeout(() => beep(f, dur, type, g), d));
}

function createEl(): El {
  return new Audio() as unknown as El;
}

export const audioManager = createAudioManager({ manifest: manifestJson as Manifest, createEl, synth: synthSe });
