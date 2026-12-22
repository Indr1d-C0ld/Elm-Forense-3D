import { PLACES, measureRows, placeOf, pointName, sightOf, sightText, type Measure, type MeasureLine, type MeasurePoint, type MeasureResult } from "@/forense/misura";
import { n } from "@/forense/model";
import { STATUS_NAME } from "@/forense/nomi";

const GROUPS = [...new Set(PLACES.map((p) => p.group))];
const button = "border-rule bg-paper min-h-10 border px-2.5 disabled:opacity-50";
export type MeasureSlot = "a" | "b" | "c";

function PointRow({ slot, point, picking, onPoint, onPick }: { slot: MeasureSlot; point: MeasurePoint; picking: boolean; onPoint: (p: MeasurePoint) => void; onPick: () => void }) {
  const place = placeOf(point);
  const letter = slot.toUpperCase();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex min-w-0 gap-1.5">
        <label className="flex min-w-0 flex-1 items-center gap-2">
          <span className="w-3 font-medium" aria-hidden>
            {letter}
          </span>
          <select aria-label={`Punto ${letter}`} className="border-rule bg-paper min-h-10 min-w-0 flex-1 border px-2" value={typeof point === "string" ? point : ""} onChange={(e) => onPoint(e.target.value)}>
            {typeof point !== "string" && <option value="">{pointName(point)}</option>}
            {GROUPS.map((g) => (
              <optgroup key={g} label={g}>
                {PLACES.filter((p) => p.group === g).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <button type="button" aria-pressed={picking} className={`min-h-10 shrink-0 border px-2.5 ${picking ? "border-brass text-brass" : "border-rule bg-paper"}`} onClick={onPick}>
          {picking ? "Tocca un punto…" : "Nella scena"}
        </button>
      </div>
      <p className="text-mute pl-5 text-xs">{place ? `Stato: ${STATUS_NAME[place.status]}` : "Punto scelto a mano"}</p>
    </div>
  );
}

function Line({ from, to, line }: { from: string; to: string; line: MeasureLine }) {
  const sight = sightOf(line);
  return (
    <section className="min-w-0 flex-[1_1_15rem]" aria-label={`Da ${from} a ${to}`}>
      <h3 className="font-medium">
        Da {from} a {to}
      </h3>
      <p className={`mt-1 border-l-4 py-0.5 pl-2 text-pretty ${sight === "fermata" ? "border-oxide" : sight === "fogliame" ? "border-brass" : "border-[#2f7d46]"}`}>
        <span className="text-mute">Linea di vista:</span> {sightText(line, from)}
      </p>
      <dl className="mt-2">
        {measureRows(line, to).map((r) => (
          <div key={r.k} className="border-rule flex justify-between gap-4 border-b py-1">
            <dt className="text-mute">{r.k}</dt>
            <dd className="text-right tabular-nums">{r.v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Pannello dello strumento di misura: due punti, un terzo se serve l'angolo fra due linee, e i risultati. */
export function MeasurePanel({
  measure: m,
  result,
  picking,
  onChange,
  onPick,
  onLook,
}: {
  measure: Measure;
  result: MeasureResult;
  picking: MeasureSlot | null;
  onChange: (m: Measure | null) => void;
  onPick: (slot: MeasureSlot) => void;
  onLook: (from: MeasureSlot, to: MeasureSlot) => void;
}) {
  const row = (slot: MeasureSlot, point: MeasurePoint) => <PointRow slot={slot} point={point} picking={picking === slot} onPoint={(p) => onChange({ ...m, [slot]: p })} onPick={() => onPick(slot)} />;
  return (
    <section aria-label="Misura" className="border-rule bg-sheet flex flex-col gap-4 border p-3 text-sm">
      <div className="flex flex-wrap gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-[1_1_20rem] flex-col gap-2">
          {row("a", m.a)}
          {row("b", m.b)}
          {m.c !== null && row("c", m.c)}
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={button} onClick={() => onChange({ ...m, a: m.b, b: m.a })}>
              Scambia A e B
            </button>
            {m.c === null ? (
              <button type="button" className={button} title="Misura anche la linea da A a C e l'angolo fra le due" onClick={() => onChange({ ...m, c: m.b === "staccionata" || m.a === "staccionata" ? "zapruder" : "staccionata" })}>
                Aggiungi C
              </button>
            ) : (
              <button type="button" className={button} onClick={() => onChange({ ...m, c: null })}>
                Togli C
              </button>
            )}
            <button type="button" className={button} title="Mette la camera in A, rivolta verso B" onClick={() => onLook("a", "b")}>
              Guarda da A verso B
            </button>
            <button type="button" className={button} title="Mette la camera in B, rivolta verso A" onClick={() => onLook("b", "a")}>
              Da B verso A
            </button>
          </div>
        </div>
        <div className="flex min-w-0 flex-[2_1_24rem] flex-wrap gap-x-6 gap-y-4">
          <Line from="A" to="B" line={result.ab} />
          {result.ac && <Line from="A" to="C" line={result.ac} />}
        </div>
      </div>
      {result.angleDeg !== null && (
        <p>
          <span className="text-mute">Angolo in A fra B e C:</span> <span className="font-medium tabular-nums">{n(result.angleDeg, 1)}°</span>
        </p>
      )}
      <p className="text-mute text-pretty">
        La linea di vista tiene conto di edifici, sottopasso, terreno, staccionata, pergole, quercia, cartello Stemmons e di chi è sull'auto. Non considera pubblico, lampioni, altri alberi e altri veicoli. I punti sull'auto si
        spostano col tempo. Una misura vale quanto la posizione dei suoi due punti: dove è uno schema o una stima, lo è anche il risultato.
      </p>
    </section>
  );
}
