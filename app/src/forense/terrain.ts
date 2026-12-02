/** Quota del terreno nel sistema del banco (senza dipendenze dalla grafica, usabile nei worker). */
import { ANCHORS } from "./model.ts";
import { elmAtChord } from "./elmcurve.ts";

export const STREET_HALF = 20;

export function smooth(e0: number, e1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Quota del terreno nel sistema del banco. Elm è un piano inclinato; il knoll è uno schema. */
export function terrainZ(s: number, y0: number, overpassS: number): number {
  const street = -s * ANCHORS.tanGrade;
  // distanza dall'asse della strada curva (Elm segue la curva vera; il resto della piazza è uno schema)
  const y = y0 - elmAtChord(s).y;
  if (Math.abs(y) <= STREET_HALF + 6) return street;
  if (y > 0) {
    const knollTop = 4;
    const along = smooth(110, 210, s) * (1 - smooth(overpassS - 10, overpassS + 30, s) * 0.3);
    const plateau = street + 1 + (knollTop - street - 1) * along;
    return street + (plateau - street) * smooth(STREET_HALF + 6, 95, y);
  }
  // Sud: prato fino a Main, poi Main scende verso il sottopasso come Elm.
  return street - 0.5 * smooth(STREET_HALF + 6, 40, -y);
}

