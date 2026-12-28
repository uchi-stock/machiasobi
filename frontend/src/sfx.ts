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

// 無音のWAV(1秒)を、実行時に組み立てる。audio要素で再生すると、iPhoneが再生用のセッションにして、消音スイッチがオンでも、Web Audioが鳴る。
// 長さ0の音声をループさせると、ページが固まりうる(#220)ので、正しい長さを持たせる
function silentWavUrl(): string {
  const rate = 8000;
  const n = rate; // 1秒
  const buf = new Uint8Array(44 + n);
  const v = new DataView(buf.buffer);
  const tag = (o: number, t: string) => { for (let k = 0; k < 4; k++) buf[o + k] = t.charCodeAt(k); };
  tag(0, "RIFF"); v.setUint32(4, 36 + n, true); tag(8, "WAVE"); tag(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  tag(36, "data"); v.setUint32(40, n, true);
  buf.fill(128, 44); // 8bitの無音は、128
  let bin = "";
  buf.forEach((b) => { bin += String.fromCharCode(b); });
  return "data:audio/wav;base64," + btoa(bin);
}
let silentEl: HTMLAudioElement | null = null;

function playSilentAudio(): void {
  try {
    if (typeof Audio === "undefined") return;
    if (!silentEl) {
      silentEl = new Audio(silentWavUrl());
      silentEl.loop = true;
    }
    void silentEl.play()?.catch(() => undefined);
  } catch {
    /* 音が鳴らないだけ */
  }
}

// 音そのものも、audio要素で鳴らす(#214)。audio要素は、iPhoneの消音スイッチの影響を受けず、Web Audioが止まっても鳴る。
// 振る動作は、ユーザー操作ではないので、解錠(操作の中で再生)した要素を使い回す
const POOL = 3;
let toneEls: HTMLAudioElement[] = [];
let toneNext = 0;
const toneUrls = new Map<string, string>();

function toneUrl(freq: number, dur: number): string {
  const key = `${Math.round(freq)}-${Math.round(dur * 1000)}`;
  const hit = toneUrls.get(key);
  if (hit) return hit;
  const rate = 22050;
  const n = Math.max(1, Math.floor(rate * dur));
  const buf = new Uint8Array(44 + n * 2);
  const v = new DataView(buf.buffer);
  const tag = (o: number, t: string) => { for (let k = 0; k < 4; k++) buf[o + k] = t.charCodeAt(k); };
  tag(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); tag(8, "WAVE"); tag(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  tag(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const env = Math.exp((-5 * i) / n);
    v.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * freq * i) / rate) * env * 12000), true);
  }
  let bin = "";
  buf.forEach((b) => { bin += String.fromCharCode(b); });
  const url = "data:audio/wav;base64," + btoa(bin);
  toneUrls.set(key, url);
  return url;
}

function unlockToneEls(): void {
  try {
    if (typeof Audio === "undefined") return;
    if (toneEls.length === 0) toneEls = Array.from({ length: POOL }, () => new Audio());
    const silent = silentWavUrl();
    toneEls.forEach((el) => {
      el.src = silent;
      void el.play()?.catch(() => undefined);
    });
  } catch {
    /* 音が鳴らないだけ */
  }
}

function playToneEl(freq: number, dur: number, gain: number): void {
  try {
    if (toneEls.length === 0) return;
    const el = toneEls[toneNext++ % toneEls.length];
    el.src = toneUrl(freq, dur);
    el.volume = Math.min(1, gain * 3);
    el.currentTime = 0;
    void el.play()?.catch(() => undefined);
  } catch {
    /* 音が鳴らないだけ */
  }
}

export function unlockAudio(): void {
  primeCorrect();
  playSilentAudio();
  unlockToneEls();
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
  if (!soundOn) return;
  playToneEl(freq, dur, gain);
  if (!audioCtx) return;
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

// 振るたびに、1回ごとに少しずつ高い音が鳴る(回数が、耳でも分かる)。振動は、対応する端末だけ。
// iPhoneのスピーカーは低い音が小さく、短い低音は聞こえにくい(#214)ので、高めの音を、長めに、大きく鳴らす。音階は、5音ごとに1オクターブ上がる(2オクターブまで)
const SHAKE_STEPS = [0, 2, 4, 7, 9];
export function shakeFreq(n: number): number {
  const i = Math.max(0, n - 1);
  const semis = SHAKE_STEPS[i % SHAKE_STEPS.length] + 12 * Math.min(2, Math.floor(i / SHAKE_STEPS.length));
  return 660 * Math.pow(2, semis / 12);
}
export function shakeSfx(n: number): void {
  beep(shakeFreq(n), 0.2, "triangle", 0.4);
  vibrate(30);
}
// 正解したときの効果音(CC0の鈴の音。出典は docs/sengawa/audio-credits.md)。解錠済みのaudio要素を使う。要素が無いときは、合成音で代える
export const CORRECT_URL = "audio/se/correct.mp3";
// 正解の音は、専用のaudio要素を、最初の操作の中で、読み込んで解錠しておく。鳴らすときに、音源を差し替えない(iPhoneで、答えの送信を待ったあとでも鳴らすため)
let correctEl: HTMLAudioElement | null = null;
let correctPrimed = false;
function primeCorrect(): void {
  try {
    if (typeof Audio === "undefined" || correctPrimed) return;
    correctEl ??= new Audio(CORRECT_URL);
    correctEl.preload = "auto";
    correctEl.volume = 0;
    const el = correctEl;
    void Promise.resolve(el.play())
      .then(() => {
        try { el.pause(); el.currentTime = 0; } catch { /* 解錠だけが目的 */ }
        correctPrimed = true;
      })
      .catch(() => undefined);
  } catch {
    /* 音が鳴らないだけ */
  }
}
export function correctSfx(): void {
  if (!soundOn) return;
  try {
    if (correctEl && correctPrimed) {
      correctEl.volume = 1;
      correctEl.currentTime = 0;
      void Promise.resolve(correctEl.play()).catch(() => doneSfx());
      vibrate(200);
      return;
    }
    if (toneEls.length > 0) {
      const el = toneEls[toneNext++ % toneEls.length];
      el.src = CORRECT_URL;
      el.volume = 1;
      el.currentTime = 0;
      void el.play()?.catch(() => doneSfx());
      vibrate(200);
      return;
    }
  } catch {
    /* 合成音で代える */
  }
  doneSfx();
}
export function doneSfx(): void {
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.2, "sine", 0.22), i * 110));
  vibrate(200);
}
export function roundSfx(): void {
  beep(784, 0.15, "sine", 0.25);
  setTimeout(() => beep(1047, 0.2, "sine", 0.25), 120);
}
