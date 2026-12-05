// 音源ファイル(BGM・環境音・ボイス)と合成音の効果音を、まとめて鳴らす(#276)。
// ボイスが鳴る間は、BGM・環境音の音量を下げる(ダッキング)。素材一覧に無いIDは、鳴らさない(例外も出さない)
import type { Player, StepKind } from "./scene";

export interface Entry {
  kind: StepKind;
  file?: string; // 音源ファイルのURL。無ければ、合成音(synth)で鳴らす
  volume?: number; // 0〜1
  loop?: boolean;
}
export type Manifest = Record<string, Entry>;

// audio要素の、使う部分だけ(テストで差し替える)
export interface El {
  src: string;
  volume: number;
  loop: boolean;
  onended: (() => void) | null;
  play(): Promise<void> | void;
  pause(): void;
}

const DUCK = 0.3; // ボイス中の、BGM・環境音の倍率

export interface ManagerDeps {
  manifest: Manifest;
  createEl: () => El;
  synth: (id: string) => void; // fileの無い効果音を鳴らす
}

export function createAudioManager({ manifest, createEl, synth }: ManagerDeps): Player & { setMuted(m: boolean): void; setVolume(v: number): void } {
  const active = new Map<string, { el: El; kind: StepKind; base: number }>();
  let muted = false;
  let master = 1;
  let voices = 0;

  const level = (kind: StepKind, base: number) => {
    const duck = voices > 0 && (kind === "bgm" || kind === "ambient") ? DUCK : 1;
    return muted ? 0 : Math.min(1, Math.max(0, base * master * duck));
  };
  const relevel = () => active.forEach((a) => { a.el.volume = level(a.kind, a.base); });
  const drop = (id: string) => {
    const a = active.get(id);
    if (!a) return;
    a.el.onended = null;
    try { a.el.pause(); } catch { /* 音が止まらないだけ */ }
    active.delete(id);
    if (a.kind === "voice") voices = Math.max(0, voices - 1);
  };

  return {
    play(kind, id) {
      const e = manifest[id];
      if (!e || e.kind !== kind) return;
      try {
        if (!e.file) {
          if (kind === "se" && !muted) synth(id);
          return;
        }
        drop(id);
        const el = createEl();
        el.src = e.file;
        el.loop = e.loop ?? (kind === "bgm" || kind === "ambient");
        if (kind === "voice") voices += 1;
        const base = e.volume ?? 1;
        active.set(id, { el, kind, base });
        el.volume = level(kind, base);
        if (kind === "voice") {
          el.onended = () => { drop(id); relevel(); };
        }
        relevel();
        void Promise.resolve(el.play()).catch(() => undefined);
      } catch {
        /* 音が鳴らないだけ */
      }
    },
    stop(id) {
      if (id) drop(id);
      else [...active.keys()].forEach(drop);
      relevel();
    },
    setMuted(m) { muted = m; relevel(); },
    setVolume(v) { master = v; relevel(); },
  };
}
