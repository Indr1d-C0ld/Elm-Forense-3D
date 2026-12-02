// Controllo da riga di comando: modello, valutazione, motore 2004, Monte Carlo.
import { DEFAULT_ENV, PRESET_COMMISSION, PRESET_FENCE, PRESET_FOLIAGE, evaluateThesis, plazaOf, selfCheck } from "../src/forense/model.ts";
import { compareWith2004, rateEngine2004, rateReconstruction, rateThesis } from "../src/forense/rating.ts";
import { runMonteCarlo } from "../src/forense/montecarlo.ts";

for (const l of selfCheck()) console.log(l);
const env = DEFAULT_ENV;
const plaza = plazaOf(env);
console.log("realismo ricostruzione", rateReconstruction(env, plaza).index, "| motore 2004", rateEngine2004().index);
for (const t of [PRESET_COMMISSION, PRESET_FENCE]) {
  const r = evaluateThesis(t, env, plaza);
  const rt = rateThesis(t, r, env);
  console.log(`${t.name}: aderenza ${rt.index}, netti fuori ${rt.hardOutside} (Elm: ${r.outside})`);
  for (const c of compareWith2004(r, env))
    console.log(`  Z${c.frame} volo ${c.tofElm.toFixed(3)}/${c.tof2004.toFixed(3)} s  v ${c.speedElm.toFixed(0)}/${c.speed2004.toFixed(0)}  caduta ${c.dropElmIn.toFixed(1)}/${c.drop2004In.toFixed(1)} in  anticipo ${c.leadElmFt.toFixed(2)}/${c.lead2004Ft.toFixed(2)} ft`);
  const t0 = performance.now();
  const mc = runMonteCarlo({ thesis: t, env, runs: 200, seed: 7 });
  console.log(`  MC: chiude ${mc.closed}/${mc.runs} in ${(performance.now() - t0).toFixed(0)} ms`, mc.failures);
}

import { dispersion, traceBodies } from "../src/forense/body.ts";
for (const t of [PRESET_COMMISSION, PRESET_FENCE]) {
  const r = evaluateThesis(t, env, plaza);
  for (const s of r.shots) {
    const b = traceBodies(s, env);
    console.log(`${t.name} Z${s.frame} ${s.aim}: primo ${b.firstHit ?? "nessuno"} ok=${b.firstIsIntended} · ${b.end}`);
    for (const p of b.passages)
      console.log(`   ${p.tMs.toFixed(2)} ms ${p.occupant} · ${p.part}${p.bone ? " (osso)" : ""} ${p.lengthIn.toFixed(1)} in  v ${p.vIn.toFixed(0)}→${p.vOut.toFixed(0)}  E ceduta ${p.depositFtLb.toFixed(0)}  imbardata ${p.yawOutDeg.toFixed(0)}°  σ ${p.sigmaInDeg.toFixed(1)}°${p.lodged ? " FERMO" : ""}`);
    if (b.passages.length) {
      const t0 = performance.now();
      const d = dispersion(s, env);
      console.log(`   dispersione (${d.runs}) in ${(performance.now() - t0).toFixed(0)} ms, fermo ${(d.lodgedShare * 100).toFixed(0)}%:`, d.reach.slice(0, 5).map((x) => `${x.key} ${(x.share * 100).toFixed(0)}% @${x.meanVIn.toFixed(0)}`).join(" | "));
    }
  }
}

import { acousticMap, arrivalsAt, landmarks, perceive, witnesses } from "../src/forense/acoustics.ts";
for (const t of [PRESET_COMMISSION, PRESET_FENCE]) {
  const r = evaluateThesis(t, env, plaza);
  const shot = r.shots[r.shots.length - 1]!;
  console.log(`\nACUSTICA ${t.name} Z${shot.frame} da ${shot.shooterLabel}`);
  for (const w of witnesses(plaza, env, shot.frame)) {
    const p = perceive(w.pos, arrivalsAt(w.pos, shot, plaza, env), shot, landmarks(plaza, env, shot));
    console.log(`  ${w.label.padEnd(44)} → ${p.sector.padEnd(20)} err ${p.errorDeg.toFixed(0).padStart(3)}°  primo ${p.arrivals[0]?.kind} ${(p.firstAfterImpact * 1000).toFixed(0)} ms dopo l'impatto ${p.twoEvents ? "· due eventi" : ""} · ${p.arrivals.length} arrivi`);
  }
  const t0 = performance.now();
  const m = acousticMap(shot, plaza, env, (s) => -s * 0.0571);
  console.log(`  mappa ${m.w}x${m.h} in ${(performance.now() - t0).toFixed(0)} ms:`, m.legend.map((l) => `${l.name} ${(l.share * 100).toFixed(0)}%`).join(" · "));
}

console.log("\nPARABREZZA");
for (const t of [PRESET_COMMISSION, PRESET_FENCE, PRESET_FOLIAGE]) {
  const r = evaluateThesis(t, env, plaza);
  for (const s of r.shots) {
    const b = traceBodies(s, env);
    if (!b.passages.length) continue;
    const d = dispersion(s, env);
    console.log(`${t.name} Z${s.frame} ${s.shooterLabel}: ${b.end}`);
    for (const h of b.carHits) console.log(`   medio: ${h.part} a ${h.v.toFixed(0)} ft/s, ${h.toMarkIn.toFixed(1)} in dal segno, ${h.wouldPierce ? "forerebbe" : "non fora"}`);
    for (const c of d.car) console.log(`   dispersione: ${c.part} ${(c.share * 100).toFixed(0)}% a ${c.meanV.toFixed(0)} ft/s, entro 3 in dal segno ${(c.nearMarkShare * 100).toFixed(0)}%`);
  }
}

import { fragmentStats } from "../src/forense/body.ts";
console.log("\nFRAMMENTI");
for (const t of [PRESET_COMMISSION, PRESET_FENCE]) {
  const r = evaluateThesis(t, env, plaza);
  for (const s of r.shots) {
    const t0 = performance.now();
    const f = fragmentStats(s, env);
    if (!f.breaks) continue;
    const pc = (x: number) => `${(x * 100).toFixed(0)}%`;
    console.log(`${t.name} Z${s.frame} ${s.shooterLabel}: rottura in ${f.where} a ${f.vAtBreak.toFixed(0)} ft/s (${(performance.now() - t0).toFixed(0)} ms, ${f.runs} prove)`);
    console.log(`   incrina ${pc(f.pCrack)} (vicino al segno ${pc(f.pCrackNear)}) · fora ${pc(f.pPierce)} · ammacca ${pc(f.pDent)} (vicino ${pc(f.pDentNear)}) · reperti insieme ${pc(f.pEvidence)}`);
    if (f.glassHits) console.log(`   impatti sul vetro: ${f.glassHits.fromTop.toFixed(1)}±${f.glassHits.sdTop.toFixed(1)} in dall'alto, ${f.glassHits.fromLeft.toFixed(1)}±${f.glassHits.sdLeft.toFixed(1)} in da sinistra (n ${f.glassHits.n}) · Frazier 13,5 / 23`);
    console.log(`   frammenti grandi ${f.bigGrains.map((g) => g.toFixed(1)).join(" + ")} gr · entrambi sul sedile anteriore ${pc(f.pBigOnSeat)} · lati come i reperti ${pc(f.pSidesMatch)}`);
    console.log("   corpi:", f.bodies.slice(0, 4).map((b) => `${b.key} ${pc(b.share)}`).join(" | "));
    const rep = f.representative!;
    console.log("   esempio:", rep.fragments.map((x) => `${x.grains.toFixed(1)}gr→${x.outcome}${Number.isFinite(x.ea) && x.where !== "fuori dall'abitacolo" ? `(${x.ea.toFixed(0)})` : ""}`).join(", "));
  }
}
