// 効果音(Web Audio)。iPhoneは、ユーザー操作の中で解錠しないと鳴らない。非対応の環境では、鳴らないだけで例外は出さない
let audioCtx: AudioContext | null = null;
let soundOn = true;

type AudioCtor = typeof AudioContext;

export function isSoundOn(): boolean {
  return soundOn;
}
export function setSoundOn(v: boolean): void {
  soundOn = v;
}

// 無音の短いWAV。audio要素で再生すると、iPhoneが再生用のセッションにして、消音スイッチがオンでも、Web Audioが鳴る
const SILENT_WAV =
  "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
let silentEl: HTMLAudioElement | null = null;

function playSilentAudio(): void {
  try {
    if (typeof Audio === "undefined") return;
    if (!silentEl) {
      silentEl = new Audio(SILENT_WAV);
      silentEl.loop = true;
    }
    void silentEl.play()?.catch(() => undefined);
  } catch {
    /* 音が鳴らないだけ */
  }
}

export function unlockAudio(): void {
  playSilentAudio();
  try {
    const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
    const AC = w.AudioContext ?? w.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") void audioCtx.resume();
    const src = audioCtx.createBufferSource();
    src.buffer = audioCtx.createBuffer(1, 1, 22050);
    src.connect(audioCtx.destination);
    src.start(0); // 無音で解錠
  } catch {
    /* 音が鳴らないだけ */
  }
}

export function beep(freq: number, dur: number, type: OscillatorType = "sine", gain = 0.2): void {
  if (!soundOn || !audioCtx) return;
  try {
    // センサーの許可ダイアログのあとなど、止まっていたら再開を試みる(予約した音は、再開すると鳴る)
    if (audioCtx.state !== "running") void audioCtx.resume();
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start(t);
    o.stop(t + dur);
  } catch {
    /* 音が鳴らないだけ */
  }
}

export function vibrate(ms: number): void {
  if (typeof navigator.vibrate === "function") navigator.vibrate(ms);
}

// 振るたびに、1回ごとに少しずつ高い音が鳴る(回数が、耳でも分かる)。振動は、対応する端末だけ
export function shakeSfx(n: number): void {
  beep(440 * Math.pow(2, (n - 1) / 6), 0.13, "triangle", 0.25);
  vibrate(30);
}
export function doneSfx(): void {
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.2, "sine", 0.22), i * 110));
  vibrate(200);
}
export function roundSfx(): void {
  beep(784, 0.15, "sine", 0.25);
  setTimeout(() => beep(1047, 0.2, "sine", 0.25), 120);
}
