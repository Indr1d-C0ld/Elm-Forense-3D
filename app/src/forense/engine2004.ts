/**
 * Il modello balistico di JFK Reloaded 1.1 (2005), ricostruito con Ghidra
 * dall'eseguibile originale. Si usano solo i numeri, nessun asset del gioco.
 *
 *   FUN_0059ef40  sparo: velocità iniziale 563,88 m/s (1850 ft/s), 40 slot proiettile
 *   FUN_005a0910  integrazione a passo fisso dt = 0,02 s:
 *                   d    = dir·v·dt − (v_drop·dt + g/2·dt²)   (solo sulla verticale)
 *                   v_drop += g·dt,  dir = d/|d|
 *                 nessuna resistenza dell'aria e nessun vento; v cala solo agli impatti
 *   FUN_005a1ca0  riarmo: lo stato del fucile torna "pronto" 1,5 s dopo lo sparo
 *   FUN_00598ca0  la sessione si chiude 60 s dopo il primo colpo
 */
import type { Vec } from "./model.ts";

export const ENGINE_2004 = {
  v0Fps: 563.88 / 0.3048,
  gFps2: 9.80665 / 0.3048,
  dt: 0.02,
  boltS: 1.5,
  sessionS: 60,
  drag: false,
  wind: false,
};

export interface Shot2004 {
  tof: number;
  impactSpeed: number;
  energyFtLb: number;
  /** Punto in cui il proiettile attraversa il piano del bersaglio, mirando dritto al bersaglio. */
  arrival: Vec;
  /** Scarto verticale all'arrivo, in pollici: negativo = sotto il punto mirato. */
  dropIn: number;
  path: Vec[];
}

function sub(a: Vec, b: Vec): Vec {
  return { s: a.s - b.s, y: a.y - b.y, z: a.z - b.z };
}
function len(a: Vec): number {
  return Math.hypot(a.s, a.y, a.z);
}
function dot(a: Vec, b: Vec): number {
  return a.s * b.s + a.y * b.y + a.z * b.z;
}

/** Spara come il gioco: mirino sul bersaglio, nessun alzo. */
export function shot2004(muzzle: Vec, target: Vec): Shot2004 {
  const { v0Fps: v, gFps2: g, dt } = ENGINE_2004;
  const los = sub(target, muzzle);
  const L = len(los);
  const u = { s: los.s / L, y: los.y / L, z: los.z / L };
  let dir = { ...u };
  let pos = { ...muzzle };
  let vDrop = 0;
  const path: Vec[] = [{ ...pos }];
  let t = 0;
  for (let i = 0; i < 200; i++) {
    const step = v * dt;
    const d = {
      s: dir.s * step,
      y: dir.y * step,
      z: dir.z * step - (vDrop * dt + 0.5 * g * dt * dt),
    };
    vDrop += g * dt;
    const along0 = dot(sub(pos, muzzle), u);
    const next = { s: pos.s + d.s, y: pos.y + d.y, z: pos.z + d.z };
    const along1 = dot(sub(next, muzzle), u);
    if (along1 >= L) {
      const f = (L - along0) / (along1 - along0);
      const arrival = { s: pos.s + d.s * f, y: pos.y + d.y * f, z: pos.z + d.z * f };
      path.push(arrival);
      t += dt * f;
      const miss = sub(arrival, target);
      return {
        tof: t,
        impactSpeed: v,
        energyFtLb: (v * v * 160) / 450437,
        arrival,
        dropIn: miss.z * 12,
        path,
      };
    }
    const dl = len(d);
    dir = { s: d.s / dl, y: d.y / dl, z: d.z / dl };
    pos = next;
    path.push({ ...pos });
    t += dt;
  }
  return { tof: NaN, impactSpeed: v, energyFtLb: NaN, arrival: pos, dropIn: NaN, path };
}
