/**
 * Ascolto degli arrivi calcolati: ogni arrivo è un evento sintetico (onda N per lo schiocco,
 * colpo di volata come impulso più rumore smorzato) posto nello spazio con un panner HRTF,
 * dal punto di vista di un ascoltatore rivolto verso l'auto. È un'illustrazione dei tempi e delle
 * direzioni, non una registrazione: timbri e livelli sono semplificati.
 */
import type { Arrival } from "@/forense/acoustics";
import type { Vec } from "@/forense/model";

const SR = 48000;

function nWave(ctx: BaseAudioContext): AudioBuffer {
  const dur = 0.0006;
  const n = Math.ceil(dur * SR) + 40;
  const b = ctx.createBuffer(1, n, SR);
  const d = b.getChannelData(0);
  const k = Math.ceil(dur * SR);
  for (let i = 0; i < k; i++) d[i] = 1 - (2 * i) / k;
  return b;
}

function blast(ctx: BaseAudioContext, seed: number): AudioBuffer {
  const dur = 0.12;
  const n = Math.ceil(dur * SR);
  const b = ctx.createBuffer(1, n, SR);
  const d = b.getChannelData(0);
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.exp(-t / 0.018);
    const thump = Math.sin(2 * Math.PI * 70 * t) * Math.exp(-t / 0.03);
    d[i] = (i < 24 ? 1 - i / 24 : 0) + 0.55 * r() * env + 0.5 * thump;
  }
  return b;
}

export async function renderHearing(arrivals: Arrival[], facing: Vec): Promise<AudioBuffer> {
  const last = arrivals.reduce((m, a) => Math.max(m, a.t), 0);
  const pre = 0.08;
  const total = pre + last + 0.35;
  const ctx = new OfflineAudioContext(2, Math.ceil(total * SR), SR);
  ctx.listener.positionX.value = 0;
  ctx.listener.positionY.value = 0;
  ctx.listener.positionZ.value = 0;
  // Sistema dell'ascoltatore: avanti = verso l'auto (orizzontale), su = z.
  const fl = Math.hypot(facing.s, facing.y) || 1;
  const fwd = { s: facing.s / fl, y: facing.y / fl };
  const right = { s: fwd.y, y: -fwd.s };
  const maxL = Math.max(...arrivals.map((a) => a.level));
  const crack = nWave(ctx);
  arrivals.forEach((a, i) => {
    const src = ctx.createBufferSource();
    const isCrack = a.kind === "schiocco" || a.kind === "eco schiocco";
    src.buffer = isCrack ? crack : blast(ctx, 11 + i * 7);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = isCrack ? 9000 : a.kind === "eco volata" ? 1800 : 3500;
    const gain = ctx.createGain();
    // dinamica compressa a metà (dB/40) per sentire anche le eco deboli
    gain.gain.value = 0.9 * Math.pow(10, (a.level - maxL) / 40);
    const pan = new PannerNode(ctx, {
      panningModel: "HRTF",
      distanceModel: "inverse",
      refDistance: 1,
      positionX: a.from.s * right.s + a.from.y * right.y,
      positionY: a.from.z,
      positionZ: -(a.from.s * fwd.s + a.from.y * fwd.y),
    });
    src.connect(lp).connect(gain).connect(pan).connect(ctx.destination);
    src.start(pre + a.t);
  });
  return ctx.startRendering();
}

let live: AudioContext | null = null;

export function play(buffer: AudioBuffer, rate = 1) {
  live ??= new AudioContext();
  void live.resume();
  const src = live.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  src.connect(live.destination);
  src.start();
}
