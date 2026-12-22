/**
 * Rapporto in PDF: le due tesi con valutazione, criteri, balistica sui corpi, parametri cambiati e fonti.
 * I numeri sono gli stessi della pagina: qui si impaginano soltanto.
 */
import { WEAPONS, weaponOf } from "./armi.ts";
import { REST_MIL, SHOOTERS_1964, TARGETS, compareWeapons, hitProbability, milToIn, shotUncertainty, speedCheck, terminalChecks } from "./balistica.ts";
import { TERMINAL_DEFAULTS, type BodyTrace, type TerminalParams } from "./body.ts";
import { EVIDENCE } from "./evidence.ts";
import { ENV_FIELDS, TERMINAL_FIELDS } from "./fields.ts";
import { measureRows, placeOf, pointName, sightOf, sightText, type Measure, type MeasureResult } from "./misura.ts";
import { DEFAULT_ENV, ballisticsOf, formatDeg, n, type Environment, type Plaza, type Thesis, type ThesisResult } from "./model.ts";
import { STATUS_NAME } from "./nomi.ts";
import { PAGE, Pdf, textWidth, wrap, type Font, type Rgb } from "./pdf.ts";
import { rateReconstruction, thesisRating, type Criterion, type Rating } from "./rating.ts";

export interface ReportInput {
  a: { thesis: Thesis; result: ThesisResult; bodies: BodyTrace[] };
  b: { thesis: Thesis; result: ThesisResult; bodies: BodyTrace[] };
  env: Environment;
  terminal: TerminalParams;
  plaza: Plaza;
  frame: number;
  link: string;
  /** indirizzo del sito, scritto per esteso */
  site: string;
  version: string;
  date: Date;
  /** misura aperta nella scena, se c'è */
  measure?: { points: Measure; result: MeasureResult } | null;
  picture: { data: Uint8Array; w: number; h: number; caption: string } | null;
}

const INK: Rgb = [27, 25, 20];
const MUTE: Rgb = [92, 86, 76];
const RULE: Rgb = [201, 191, 174];
const SHEET: Rgb = [243, 238, 229];
const OXIDE: Rgb = [141, 59, 44];
const BRASS: Rgb = [128, 94, 40];
const M = 48;
const W = PAGE.w - 2 * M;
const BOTTOM = PAGE.h - 56;

const toneOf = (s: Criterion["status"]): Rgb => (s === "fuori" ? OXIDE : s === "bordo" ? BRASS : INK);
const indexTone = (i: number): Rgb => (i >= 85 ? INK : i >= 60 ? BRASS : OXIDE);
const hard = (r: Rating) => (r.hardOutside === 0 ? "Nessun vincolo netto fuori fascia." : `${r.hardOutside === 1 ? "1 vincolo netto" : `${r.hardOutside} vincoli netti`} fuori fascia: la tesi così non chiude.`);
/** Un parametro con le cifre che servono e non di più. */
const plain = (x: number) => x.toLocaleString("it-IT", { maximumFractionDigits: 3, useGrouping: false }).replace("-", "−");

const withUnit = (x: number, unit: string) => (unit === "Z" ? `Z${plain(x)}` : unit === "°" ? `${plain(x)}°` : `${plain(x)} ${unit === "0–1" ? "" : unit}`.trim());

interface Cell {
  t: string;
  color?: Rgb;
  font?: Font;
}
interface Col {
  head: string;
  w: number;
  right?: boolean;
}

/** Cursore verticale sopra il PDF: paragrafi, titoli e tabelle che continuano a pagina nuova. */
class Sheet {
  y = M;
  readonly pdf: Pdf;
  constructor(pdf: Pdf) {
    this.pdf = pdf;
  }

  need(h: number) {
    if (this.y + h <= BOTTOM) return false;
    this.pdf.addPage();
    this.y = M;
    return true;
  }

  para(text: string, o: { size?: number; font?: Font; color?: Rgb; x?: number; w?: number; after?: number; url?: string } = {}) {
    const { size = 9.5, font = "testo", color = INK, x = M, w = W, after = 5, url } = o;
    const lead = size * 1.38;
    for (const line of wrap(text, w, size, font)) {
      this.need(lead);
      this.pdf.text(x, this.y + size, line, size, font, color);
      if (url) {
        const tw = textWidth(line, size, font);
        this.pdf.line(x, this.y + size + 1.5, x + tw, this.y + size + 1.5, color, 0.4);
        this.pdf.link(x, this.y, tw, lead, url);
      }
      this.y += lead;
    }
    this.y += after;
  }

  h1(text: string, keep = 90) {
    if (this.y > M) this.y += 14;
    this.need(keep);
    this.pdf.bookmark(text, this.y - 6);
    this.para(text, { size: 17, font: "titolo", after: 5 });
  }

  h2(text: string, keep = 60) {
    this.y += 5;
    this.need(keep);
    this.para(text, { size: 10.5, font: "grassetto", after: 3 });
  }

  table(cols: Col[], rows: Cell[][], size = 8) {
    const lead = size * 1.32;
    const pad = 5;
    const xs = cols.map((_, i) => M + cols.slice(0, i).reduce((a, c) => a + c.w * W, 0));
    const row = (cells: Cell[]) => {
      const lines = cells.map((c, i) => wrap(c.t, cols[i]!.w * W - pad * 2, size, c.font));
      return { cells, lines, h: Math.max(...lines.map((l) => l.length)) * lead + 5 };
    };
    const draw = (r: ReturnType<typeof row>) => {
      r.cells.forEach((c, i) =>
        r.lines[i]!.forEach((l, k) => {
          const x = cols[i]!.right ? xs[i]! + cols[i]!.w * W - pad - textWidth(l, size, c.font) : xs[i]! + pad;
          this.pdf.text(x, this.y + 2 + size + k * lead, l, size, c.font, c.color);
        }),
      );
      this.y += r.h;
      this.pdf.line(M, this.y, M + W, this.y, RULE);
    };
    const head = row(cols.map((c) => ({ t: c.head, color: MUTE })));
    const header = () => {
      this.pdf.rect(M, this.y, W, head.h, SHEET);
      draw(head);
    };
    const all = rows.map(row);
    this.need(head.h + (all[0]?.h ?? 0));
    header();
    for (const r of all) {
      if (this.need(r.h)) header();
      draw(r);
    }
    this.y += 8;
  }
}

const muzzleText = (s: ThesisResult["shots"][number]) => (s.shooter === "libero" || s.shooter === "daltex" ? `${s.shooterLabel} (${n(s.muzzle.s, 0)}, ${n(s.muzzle.y, 0)}, ${n(s.muzzle.z, 0)} ft)` : s.shooterLabel);

function shotsOf(sh: Sheet, side: ReportInput["a"]) {
  sh.table(
    [
      { head: "Arrivo", w: 0.08 },
      { head: "Da", w: 0.2 },
      { head: "Verso", w: 0.14 },
      { head: "Gittata", w: 0.1, right: true },
      { head: "Declinazione", w: 0.13, right: true },
      { head: "Volo", w: 0.09, right: true },
      { head: "All'arrivo", w: 0.1, right: true },
      { head: "Chioma", w: 0.16 },
    ],
    side.result.shots.map((s) => [
      { t: `Z${plain(s.frame)}`, font: "grassetto" },
      { t: muzzleText(s) + (s.weapon === "carcano" ? "" : ` · ${weaponOf(s.weapon).name}`) },
      { t: s.aimLabel },
      { t: `${n(s.slantFt, 1)} ft` },
      { t: formatDeg(s.declinationDeg) },
      { t: `${n(s.tof, 3)} s` },
      { t: `${n(s.impactSpeed, 0)} ft/s` },
      s.occlusion === "libera" ? { t: "libera" } : { t: s.occlusion === "bordo" ? "sul bordo" : `ostruita, ${n(Math.abs(s.gapFt), 1)} ft dentro`, color: s.occlusion === "bordo" ? BRASS : OXIDE },
    ]),
  );
  for (const s of side.result.shots) {
    if (!s.solved) sh.para(`Z${plain(s.frame)}: la traiettoria non raggiunge il bersaglio, i valori di questa riga non sono affidabili.`, { size: 8.5, color: OXIDE, after: 2 });
    if (s.throughBuilding) sh.para(`Z${plain(s.frame)}: il raggio attraversa un edificio.`, { size: 8.5, color: OXIDE, after: 2 });
  }
  for (const b of side.result.bolts)
    sh.para(
      `Otturatore ${b.a} → ${b.b}: ${n(b.dt, 2)} s fra gli spari; fra 18,0 e 18,5 fotogrammi al secondo ${n(Math.min(b.dtFast, b.dtSlow), 2)}–${n(Math.max(b.dtFast, b.dtSlow), 2)} s. ${b.status === "sopra" ? "Sopra la soglia." : b.status === "sotto" ? "Sotto la soglia." : "A cavallo della soglia."}`,
      { size: 8.5, color: b.status === "sotto" ? OXIDE : b.status === "cavallo" ? BRASS : INK, after: 2 },
    );
  sh.y += 4;
}

function criteriaOf(sh: Sheet, r: Rating) {
  const cols: Col[] = [
    { head: "Criterio", w: 0.3 },
    { head: "Valore", w: 0.24 },
    { head: "Riferimento", w: 0.32 },
    { head: "Esito", w: 0.14 },
  ];
  const groups = [...new Set(r.criteria.map((c) => c.group))];
  for (const g of groups) {
    sh.h2(g);
    sh.table(
      cols,
      r.criteria
        .filter((c) => c.group === g)
        .map((c) => [
          { t: c.label + (c.hard ? " (netto)" : ""), color: toneOf(c.status) },
          { t: c.value },
          { t: c.reference + (c.note ? ` · ${c.note}` : ""), color: MUTE },
          { t: c.status === "dentro" ? "nella fascia" : c.status === "bordo" ? "sul bordo" : "fuori fascia", color: toneOf(c.status), font: c.status === "dentro" ? "testo" : "grassetto" },
        ]),
    );
  }
}

function bodiesOf(sh: Sheet, traces: BodyTrace[]) {
  for (const t of traces) {
    sh.h2(`Z${plain(t.frame)}: ${t.firstHit ? `primo corpo ${t.firstHit}` : "nessun occupante sul percorso"}`);
    if (!t.firstIsIntended) sh.para(`Il bersaglio mirato era ${t.intended}.`, { size: 8.5, color: OXIDE, after: 3 });
    if (t.passages.length)
      sh.table(
        [
          { head: "Corpo e parte", w: 0.44 },
          { head: "Tratto", w: 0.1, right: true },
          { head: "Velocità, ft/s", w: 0.18, right: true },
          { head: "Energia ceduta", w: 0.16, right: true },
          { head: "Imbardata", w: 0.12, right: true },
        ],
        t.passages.map((p) => [
          { t: `${p.occupant} · ${p.part}${p.bone ? " · osso" : p.rib ? " · costola" : ""}${p.schema ? " · schema" : ""}${p.fragmentRisk ? " · frammentazione probabile" : ""}` },
          { t: `${n(p.lengthIn, 1)} in` },
          { t: `${n(p.vIn, 0)} → ${p.lodged ? "fermo" : n(p.vOut, 0)}` },
          { t: `${n(p.depositFtLb, 0)} ft·lb` },
          { t: `${n(p.yawOutDeg, 0)}°` },
        ]),
      );
    sh.para(`Il proiettile ${t.end}.`, { size: 8.5, color: MUTE, after: 3 });
  }
}

/** Il volo dei colpi, le altre armi, la precisione e il confronto con le prove del 1964. */
function ballisticsPart(sh: Sheet, r: ReportInput) {
  const size = 8.5;
  sh.h1("Balistica esterna", 160);
  sh.para("Volo di ogni colpo, dalla volata al bersaglio. Le fasce sono il 5% e il 95% di 200 varianti con velocità iniziale, resistenza dell'aria e vento dentro la loro incertezza. «Capo» è la probabilità di colpire un cerchio di 4 in mirando al centro, con l'errore dei tiratori esperti del 1964 in serie rapida: non dice chi sparò.", { size: 9, color: MUTE });
  const mil = SHOOTERS_1964.find((x) => x.id === "terzo")!.mil;
  for (const [title, side] of [["Tesi A", r.a], ["Tesi B", r.b]] as const) {
    sh.h2(`${title}: ${side.thesis.name}`);
    sh.table(
      [
        { head: "Arrivo", w: 0.09 },
        { head: "Arma", w: 0.23 },
        { head: "Volata", w: 0.1, right: true },
        { head: "All'arrivo, ft/s", w: 0.17, right: true },
        { head: "Energia", w: 0.12, right: true },
        { head: "Caduta", w: 0.1, right: true },
        { head: "Vento", w: 0.1, right: true },
        { head: "Capo", w: 0.09, right: true },
      ],
      side.thesis.shots.map((x) => {
        const s = side.result.shots.find((q) => q.id === x.id)!;
        const u = shotUncertainty(x, r.env, r.plaza);
        const inch = (moa: number) => (moa * Math.PI * s.slantFt * 12) / 10800;
        return [
          { t: `Z${plain(s.frame)}`, font: "grassetto" as const },
          { t: weaponOf(s.weapon).name },
          { t: `${n(s.v0, 0)}` },
          { t: `${n(s.impactSpeed, 0)} (${n(u.v.p5, 0)}–${n(u.v.p95, 0)})` },
          { t: `${n(s.energyFtLb, 0)} ft·lb` },
          { t: `${n(inch(s.holdoverMoa), 1)} in` },
          { t: `${n(inch(s.windMoa), 1)} in` },
          { t: s.aim === "cordolo" ? "—" : `${n(hitProbability(TARGETS.capo, milToIn(mil, s.slantFt)) * 100, 0)}%` },
        ];
      }),
    );
  }
  const pick = r.a.thesis.shots.find((x) => x.aim === "capo") ?? r.a.thesis.shots[0]!;
  sh.h2(`Lo stesso colpo con altre armi: tesi A, Z${plain(pick.frame)}`, 110);
  sh.para("Cambia solo l'arma. A queste distanze la caduta varia di pochi pollici: a distinguere le armi sono i reperti. CE 399, 567 e 569 furono attribuiti all'arma C2766 a esclusione di ogni altra (Nicol).", { size, color: MUTE, after: 3 });
  sh.table(
    [
      { head: "Arma e munizione", w: 0.42 },
      { head: "Volata", w: 0.1, right: true },
      { head: "Arrivo", w: 0.1, right: true },
      { head: "Energia", w: 0.13, right: true },
      { head: "Volo", w: 0.09, right: true },
      { head: "Caduta", w: 0.08, right: true },
      { head: "Stabilità", w: 0.08, right: true },
    ],
    compareWeapons(pick, r.env, r.env, r.plaza, r.terminal).map((w) => [
      { t: `${w.weapon.name} · ${w.weapon.ammo}`, font: w.weapon.id === (pick.weapon ?? "carcano") ? ("grassetto" as const) : ("testo" as const) },
      { t: n(w.shot.v0, 0) },
      { t: n(w.shot.impactSpeed, 0) },
      { t: `${n(w.shot.energyFtLb, 0)} ft·lb` },
      { t: `${n(w.shot.tof, 3)} s` },
      { t: `${n(w.dropIn, 1)} in` },
      { t: n(w.sg, 1) },
    ]),
  );
  sh.para(`Dati: ${WEAPONS.slice(1).map((w) => `${w.name}, ${w.source}`).join(" ")} Dispersione su cavalletto ${n(REST_MIL, 2)} mil, misurata solo sull'arma C2766.`, { size: 8, color: MUTE });
  const esito = { dentro: "torna", bordo: "al limite", fuori: "non torna" };
  const colore = { dentro: INK, bordo: BRASS, fuori: OXIDE };
  sh.h2("Il banco contro le prove del 1964", 110);
  sh.table(
    [
      { head: "Prova", w: 0.4 },
      { head: "Misurato", w: 0.22 },
      { head: "Banco", w: 0.18 },
      { head: "Fonte", w: 0.2 },
    ],
    [
      ...speedCheck(ballisticsOf("carcano", r.env, r.plaza).drag).map((t) => [
        { t: `${t.label}, ${t.ft} ft (${t.shots})` },
        { t: `${t.v0} → ${t.v} ft/s` },
        { t: `${n(t.model, 0)} ft/s`, color: Math.abs(t.diff) <= 25 ? INK : Math.abs(t.diff) <= 50 ? BRASS : OXIDE },
        { t: t.source, color: MUTE },
      ]),
      ...terminalChecks(r.terminal).map((c) => [{ t: c.label }, { t: c.measured }, { t: `${c.model}: ${esito[c.verdict]}`, color: colore[c.verdict] }, { t: c.source, color: MUTE }]),
    ],
  );
}

/** La misura aperta nella scena: punti, linee e che cosa c'è in mezzo. */
function measurePart(sh: Sheet, r: ReportInput) {
  if (!r.measure) return;
  const { points, result } = r.measure;
  sh.h1("Misura nella piazza", 190);
  sh.para(`Al fotogramma Z${n(r.frame, 1)}, fra i punti scelti. La linea di vista tiene conto di edifici, sottopasso, terreno, staccionata, pergole, quercia, cartello Stemmons e di chi è sull'auto; non di pubblico, lampioni, altri alberi e altri veicoli.`, { size: 8.5, color: MUTE, after: 3 });
  const list = [["A", points.a], ["B", points.b], ...(points.c === null ? [] : [["C", points.c] as const])] as const;
  sh.table(
    [{ head: "Punto", w: 0.1 }, { head: "Luogo", w: 0.6 }, { head: "Posizione", w: 0.3 }],
    list.map(([k, p]) => {
      const place = placeOf(p);
      return [{ t: k, font: "grassetto" as const }, { t: pointName(p) }, { t: place ? STATUS_NAME[place.status] : "scelta a mano", color: MUTE }];
    }),
  );
  for (const [to, l] of [["B", result.ab], ["C", result.ac]] as const) {
    if (!l) continue;
    sh.h2(`Da A a ${to}`, 130);
    const sight = sightOf(l);
    sh.para(`Linea di vista. ${sightText(l)}`, { font: "grassetto", color: sight === "fermata" ? OXIDE : sight === "fogliame" ? BRASS : INK });
    sh.table([{ head: "Misura", w: 0.35 }, { head: "Valore", w: 0.65 }], measureRows(l, to).map((x) => [{ t: x.k, color: MUTE }, { t: x.v }]));
  }
  if (result.angleDeg !== null) sh.para(`Angolo in A fra B e C: ${n(result.angleDeg, 1)}°.`, { font: "grassetto" });
}

interface Param {
  label: string;
  unit: string;
  value: number;
  base: number;
}

export function paramsOf(env: Environment, tp: TerminalParams): Param[] {
  return [
    ...ENV_FIELDS.map((f) => ({ label: f.label, unit: f.unit, value: env[f.key] ?? f.def ?? 0, base: DEFAULT_ENV[f.key] ?? f.def ?? 0 })),
    ...TERMINAL_FIELDS.map((f) => ({ label: f.label, unit: f.unit, value: tp[f.key], base: TERMINAL_DEFAULTS[f.key] })),
  ];
}

export function buildReport(r: ReportInput): Uint8Array<ArrayBuffer> {
  const ra = thesisRating(r.a.thesis, r.a.result, r.env, r.terminal);
  const rb = thesisRating(r.b.thesis, r.b.result, r.env, r.terminal);
  const day = r.date.toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
  const pdf = new Pdf({ title: `Elm Forense 3D: rapporto del ${day}`, author: "Elm Forense 3D", date: r.date });
  const sh = new Sheet(pdf);

  sh.para("Elm Forense 3D", { size: 26, font: "titolo", after: 0 });
  sh.para("Rapporto di ricostruzione. Dealey Plaza, Dallas, 22 novembre 1963", { size: 11, color: MUTE, after: 3 });
  sh.para(`${day} · versione ${r.version}`, { size: 9, color: MUTE, after: 10 });

  // le due tesi, una accanto all'altra
  const cw = (W - 14) / 2;
  const cards = ([["Tesi A", r.a.thesis, ra], ["Tesi B", r.b.thesis, rb]] as const).map(([side, t, k]) => ({
    side,
    k,
    name: wrap(t.name, cw - 82, 14, "titolo"),
    note: wrap(t.note, cw - 20, 8.5),
    out: wrap(hard(k), cw - 20, 8.5, "grassetto"),
  }));
  const ch = Math.min(320, Math.max(...cards.map((c) => 30 + Math.max(26, c.name.length * 17) + c.note.length * 11.7 + 6 + c.out.length * 11.7 + 8)));
  cards.forEach((c, i) => {
    const x = M + i * (cw + 14);
    pdf.rect(x, sh.y, cw, ch, SHEET);
    pdf.text(x + 10, sh.y + 18, c.side.toUpperCase(), 8, "testo", MUTE);
    const idx = String(c.k.index);
    pdf.text(x + cw - 10 - textWidth(idx, 28, "titolo"), sh.y + 32, idx, 28, "titolo", indexTone(c.k.index));
    pdf.text(x + cw - 10 - textWidth("su 100", 7.5), sh.y + 43, "su 100", 7.5, "testo", MUTE);
    let y = sh.y + 36;
    for (const l of c.name) (pdf.text(x + 10, y, l, 14, "titolo"), (y += 17));
    y = Math.max(y, sh.y + 58);
    // una nota lunghissima si ferma dove finisce il riquadro
    const room = Math.floor((sh.y + ch - y - c.out.length * 11.7 - 10) / 11.7);
    for (const [k, l] of c.note.slice(0, room).entries()) (pdf.text(x + 10, y, k === room - 1 && c.note.length > room ? `${l}…` : l, 8.5), (y += 11.7));
    y += 6;
    for (const l of c.out) (pdf.text(x + 10, y, l, 8.5, "grassetto", c.k.hardOutside ? OXIDE : INK), (y += 11.7));
  });
  sh.y += ch + 10;
  sh.para("L'indice dice quanto la ricostruzione rispetta le misure e i reperti scelti, non quanto è probabile che sia vera. Il banco misura, non dichiara un colpevole.", { size: 8.5, color: MUTE, after: 10 });

  if (r.picture) {
    const h = Math.min(300, (W * r.picture.h) / r.picture.w);
    const w = (h * r.picture.w) / r.picture.h;
    sh.need(h + 24);
    pdf.image(r.picture, M, sh.y, w, h);
    sh.y += h + 4;
    sh.para(`Z${n(r.frame, 1)} (${r.frame < 313 ? "−" : "+"}${n(Math.abs(r.frame - 313) / r.env.fps, 2)} s da Z313). ${r.picture.caption}.`, { size: 8.5, color: MUTE, after: 8 });
  }
  sh.para("Riapri questa ricostruzione nel sito", { size: 10, font: "grassetto", url: r.link, after: 2 });
  sh.para(`Il collegamento contiene tesi, parametri, istante e inquadratura. Sito: ${r.site}`, { size: 8.5, color: MUTE });

  for (const [title, side, rating] of [["Tesi A", r.a, ra], ["Tesi B", r.b, rb]] as const) {
    sh.h1(`${title}: ${side.thesis.name}`, 150);
    sh.para(`Indice ${rating.index} su 100. ${hard(rating)}`, { font: "grassetto", color: rating.hardOutside ? OXIDE : INK });
    sh.h2("Colpi");
    shotsOf(sh, side);
    criteriaOf(sh, rating);
  }

  ballisticsPart(sh, r);

  sh.h1("Balistica sui corpi", 160);
  sh.para("Percorso medio nel riferimento dell'auto, attraverso volumi semplici che stanno al posto degli occupanti, con la perdita di velocità nei tessuti e nell'osso. Sono entrate, uscite, velocità ed energia, non ferite. «Schema» indica un volume senza misura documentata.", { size: 9, color: MUTE });
  for (const [title, side] of [["Tesi A", r.a], ["Tesi B", r.b]] as const) {
    sh.para(`${title}: ${side.thesis.name}`, { size: 12.5, font: "titolo", after: 0 });
    bodiesOf(sh, side.bodies);
    sh.y += 6;
  }

  measurePart(sh, r);

  const recon = rateReconstruction(r.env, r.plaza);
  sh.h1("Quanto il modello rispetta i rilievi", 150);
  sh.para(`Indice ${recon.index} su 100: distanze, angoli, velocità e posizioni di questa ricostruzione, confrontati con i rilievi. Vale per entrambe le tesi.`);
  criteriaOf(sh, recon);

  const params = paramsOf(r.env, r.terminal);
  const changed = params.filter((p) => p.value !== p.base);
  const cell = (p: Param): Cell[] => [{ t: p.label }, { t: withUnit(p.value, p.unit), font: p.value !== p.base ? "grassetto" : "testo", color: p.value !== p.base ? OXIDE : INK }, { t: withUnit(p.base, p.unit), color: MUTE }];
  const cols: Col[] = [{ head: "Parametro", w: 0.6 }, { head: "Usato qui", w: 0.2, right: true }, { head: "Predefinito", w: 0.2, right: true }];
  sh.h1("Parametri", 110);
  if (changed.length) {
    sh.para(changed.length === 1 ? "Un parametro è diverso dal valore predefinito." : `${changed.length} parametri sono diversi dai valori predefiniti.`);
    sh.table(cols, changed.map(cell));
    sh.h2("Tutti i parametri");
  } else sh.para("Tutti i parametri hanno il valore predefinito.");
  sh.table(cols, params.map(cell));

  sh.h1("Reperti, misure e fonti", 130);
  sh.para("«Documentato»: il valore è scritto nella fonte. «Schema»: è una scelta della ricostruzione, dove la fonte non dà una misura. «Misto»: in parte l'uno, in parte l'altro.", { size: 9, color: MUTE });
  for (const e of EVIDENCE) {
    sh.need(52);
    sh.para(`${e.title} (${STATUS_NAME[e.status]})`, { font: "grassetto", size: 9, after: 0, color: e.status === "schema" ? OXIDE : e.status === "misto" ? BRASS : INK });
    sh.para(e.what, { size: 8.5, after: 0 });
    sh.para(`Uso: ${e.use}`, { size: 8, color: MUTE, after: 0 });
    sh.para(e.source, { size: 8, color: MUTE, url: e.url, after: 7 });
  }

  const count = pdf.pageCount;
  for (let i = 0; i < count; i++)
    pdf.onPage(i, () => {
      const label = `${i + 1} di ${count}`;
      pdf.line(M, PAGE.h - 40, M + W, PAGE.h - 40, RULE);
      pdf.text(M, PAGE.h - 28, `Elm Forense 3D · A: ${r.a.thesis.name.slice(0, 40)} · B: ${r.b.thesis.name.slice(0, 40)}`, 7.5, "testo", MUTE);
      pdf.text(M + W - textWidth(label, 7.5), PAGE.h - 28, label, 7.5, "testo", MUTE);
    });
  return pdf.build();
}
