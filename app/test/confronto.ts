// Confronto fra i risultati del modello italiano e di quello tradotto, per i test della versione inglese.
import assert from "node:assert/strict";

/** Tutti i numeri di un risultato, compresi quelli scritti nei testi (la virgola decimale vale il punto). */
function flat(x: unknown, path = "", out: [string, string][] = []): [string, string][] {
  if (typeof x === "number") out.push([path, String(x)]);
  else if (typeof x === "string") out.push([path, (x.replace(/https?:\S+/g, "").replace(/\b1 pm/g, "13").replace("All'una", "13").replace(/(\d),(?=\d)/g, "$1.").match(/\d+(\.\d+)?/g) ?? []).sort().join(" ")]);
  else if (Array.isArray(x)) x.forEach((y, i) => flat(y, `${path}[${i}]`, out));
  else if (x && typeof x === "object") for (const [i, y] of Object.values(x).entries()) flat(y, `${path}.${Object.keys(x)[i]}`, out);
  return out;
}
function texts(x: unknown, path = "", out: [string, string][] = []): [string, string][] {
  if (typeof x === "string") out.push([path, x]);
  else if (Array.isArray(x)) x.forEach((y, i) => texts(y, `${path}[${i}]`, out));
  else if (x && typeof x === "object") for (const [k, y] of Object.entries(x)) texts(y, `${path}.${k}`, out);
  return out;
}

const ITALIAN = /[àèìòù«»]|\b(il|lo|gli|della?|dell|dei(?!-)|degli|delle|nella?|nell|dal(?!-)|dalla|sul|sulla|con|una|che|non|di(?!Maio)|da|del|alle|colpo|tesi|capo|dorso|cordolo|staccionata|finestra|deposito|destr[ao]|sinistr[ao]|libera|sottopasso|chioma|vetro|torace|polso|coscia|parabrezza|schema|quota)\b/i;
/** Nomi interni che il lettore non vede. */
const INTERNAL = /\.(id|key|status|whereStatus|source|shooter|aim|occlusion|kind|view|mode|event|anchor|url|q|f|t|split)$|\.shots\[\d+\]\.id|\.camera\./;

/** Stessi numeri, cifra per cifra, anche dentro i testi. */
export function sameNumbers(it: unknown, en: unknown, atLeast: number) {
  const [x, y] = [flat(it), flat(en)];
  assert.ok(x.length >= atLeast, `${x.length} numeri`);
  assert.equal(x.length, y.length);
  for (let i = 0; i < x.length; i++) if (x[i]![1] !== y[i]![1]) assert.fail(`${x[i]![0]}: ${x[i]![1]} diventa ${y[i]![1]}`);
}

export function noItalian(en: unknown) {
  const left = texts(en).filter(([p, t]) => ITALIAN.test(t) && (!INTERNAL.test(p) || t.includes(" ")));
  assert.deepEqual([...new Set(left.map(([p, t]) => `${p}: ${t.slice(0, 120)}`))].slice(0, 20), []);
}
