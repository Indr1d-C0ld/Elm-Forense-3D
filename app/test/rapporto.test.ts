// Il rapporto PDF: file ben formato, testi tutti scrivibili, numeri e fonti al loro posto.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import test from "node:test";
import { TERMINAL_DEFAULTS, traceBodies } from "../src/forense/body.ts";
import { EVIDENCE } from "../src/forense/evidence.ts";
import { measure } from "../src/forense/misura.ts";
import { DEFAULT_ENV, PRESET_COMMISSION, PRESET_FENCE, evaluateThesis, plazaOf, type Thesis } from "../src/forense/model.ts";
import { PAGE, Pdf, missingGlyphs, textWidth, wrap } from "../src/forense/pdf.ts";
import { rateReconstruction, rateThesis } from "../src/forense/rating.ts";
import { buildReport, paramsOf } from "../src/forense/report.ts";

const env = { ...DEFAULT_ENV, windMph: 5 };
const plaza = plazaOf(env);
const side = (thesis: Thesis) => {
  const result = evaluateThesis(thesis, env, plaza);
  return { thesis, result, bodies: result.shots.map((s) => traceBodies(s, env, TERMINAL_DEFAULTS)) };
};
const long: Thesis = { ...PRESET_FENCE, name: "Una tesi dal nome lunghissimo, scritto apposta per andare a capo più volte nel riquadro 日本", note: "Nota lunga. ".repeat(90) };
const MEASURE = { a: "finestra", b: "jfk-dorso", c: "staccionata" } as const;
const build = (b: Thesis) => buildReport({ a: side(PRESET_COMMISSION), b: side(b), env, terminal: TERMINAL_DEFAULTS, plaza, frame: 313, link: "https://example.org/elm/#s=abc_-(1)", site: "https://example.org/elm/", version: "0.0.0", date: new Date("2026-12-22T12:00:00Z"), picture: null, measure: { points: MEASURE, result: measure(MEASURE, { env, plaza, frame: 186 }) } });

/** Ogni voce della tabella finale punta all'oggetto giusto. */
function check(bytes: Uint8Array) {
  const text = Buffer.from(bytes).toString("latin1");
  assert.ok(text.startsWith("%PDF-1.4") && text.endsWith("%%EOF\n"));
  const at = Number(/startxref\n(\d+)/.exec(text)![1]);
  const rows = text.slice(at).split("\n").slice(3);
  const total = Number(/\/Size (\d+)/.exec(text)![1]);
  for (let i = 1; i < total; i++) assert.ok(text.startsWith(`${i} 0 obj\n`, Number(rows[i - 1]!.slice(0, 10))), `oggetto ${i}`);
  for (const m of text.matchAll(/\/Length (\d+)>>\nstream\n/g)) assert.ok(text.startsWith("\nendstream", m.index + m[0].length + Number(m[1])));
  return text;
}

test("rapporto: file ben formato, fonti cliccabili, niente fuori pagina", () => {
  for (const [name, t] of [["base", PRESET_FENCE], ["lungo", long]] as const) {
    const bytes = build(t);
    if (process.env.PDF_DIR) writeFileSync(`${process.env.PDF_DIR}/${name}.pdf`, bytes);
    const text = check(bytes);
    for (const url of new Set(EVIDENCE.map((e) => e.url).filter((u): u is string => !!u))) assert.ok(text.includes(url.replace(/[()]/g, "\\$&")), url);
    assert.ok(text.includes("/URI(https://example.org/elm/#s=abc_-\\(1\\))"));
    for (const m of text.matchAll(/rg ([\d.-]+) ([\d.-]+) Td/g)) assert.ok(+m[1]! >= 40 && +m[1]! < PAGE.w - 40 && +m[2]! > 20 && +m[2]! < PAGE.h - 40, m[0]);
  }
});

test("rapporto: ogni segno dei testi esiste nei caratteri", () => {
  const r = side(PRESET_COMMISSION);
  const all = JSON.stringify([EVIDENCE, paramsOf(env, TERMINAL_DEFAULTS), rateThesis(r.thesis, r.result, env), rateReconstruction(env, plaza), r.bodies, r.result.shots]);
  assert.deepEqual([...new Set(missingGlyphs(all))], []);
  assert.deepEqual(missingGlyphs("→ − σ è « 日"), ["日"]);
});

test("rapporto: andare a capo", () => {
  const text = "Parole di varia lunghezza per riempire più righe, con unaparolalunghissimachenonstaintera";
  for (const w of [30, 60, 200]) {
    const lines = wrap(text, w, 9);
    for (const l of lines) assert.ok(textWidth(l, 9) <= w, `${l} in ${w}`);
    assert.equal(lines.join("").replaceAll(" ", ""), text.replaceAll(" ", ""));
  }
  const p = new Pdf({ title: "x", author: "y", date: new Date(0) });
  check(p.build());
});
