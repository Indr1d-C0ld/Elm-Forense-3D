// La versione inglese: ogni testo ha la sua traduzione, con le stesse parti variabili e gli stessi numeri.
import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import test from "node:test";
import { frasi, inglese, parole, uguali } from "../lang/en.ts";
import { daSegnalare, traduci, type Testo } from "../lang/testi.ts";

const ROOT = new URL("..", import.meta.url).pathname;
const files = globSync("src/**/*.{ts,tsx}", { cwd: ROOT }).sort();
const read = (f: string) => readFileSync(ROOT + f, "utf8");

test("inglese: nessun testo senza traduzione, nessuna traduzione inutile", () => {
  const used = new Set<string>();
  const missing: string[] = [];
  for (const f of files) {
    const found: Testo[] = [];
    traduci(read(f), f, inglese, found);
    for (const t of found) {
      if (parole[f]?.[t.key] !== undefined) used.add(`${f}§${t.key}`);
      else if (frasi[t.key] !== undefined) used.add(t.key);
      else if (daSegnalare(t) && !uguali.some((r) => r.test(t.key))) missing.push(`${f}:${t.line} ${t.key}`);
    }
  }
  assert.deepEqual(missing, []);
  const all = [...Object.keys(frasi), ...Object.entries(parole).flatMap(([f, m]) => Object.keys(m).map((k) => `${f}§${k}`))];
  assert.deepEqual(all.filter((k) => !used.has(k)), []);
});

test("inglese: senza dizionario il codice resta identico", () => {
  for (const f of files) assert.equal(traduci(read(f), f), read(f), f);
});

test("inglese: stesse parti variabili e stessi numeri", () => {
  const holes = (s: string) => (s.match(/\{\d+\}/g) ?? []).sort();
  // le ore passano da 13 a 1 pm
  const digits = (s: string) => (s.replace(/\{\d+\}/g, " ").replace(/\b1 pm/g, "13").replace("All'una", "13").match(/\d+/g) ?? []).sort();
  const pairs = [...Object.entries(frasi), ...Object.values(parole).flatMap((m) => Object.entries(m))];
  for (const [it, en] of pairs) {
    assert.deepEqual(holes(en), holes(it), it);
    assert.deepEqual(digits(en), digits(it), it);
    assert.equal(/^\s*/.exec(en)![0] + "|" + /\s*$/.exec(en)![0], /^\s*/.exec(it)![0] + "|" + /\s*$/.exec(it)![0], it);
    assert.doesNotMatch(en, /[«»]|\d,\d(?!\d\d)/, en);
  }
});
