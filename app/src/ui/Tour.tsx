import { TOUR } from "@/forense/tour";

/** Striscia della visita guidata, fra la scena e la barra del tempo. */
export function TourStrip({ index, onGo, onReplay, onClose, onRating }: { index: number; onGo: (i: number) => void; onReplay: () => void; onClose: () => void; onRating: () => void }) {
  const s = TOUR[index]!;
  const last = index === TOUR.length - 1;
  const btn = "border-rule min-h-10 border px-3 text-sm pointer-coarse:min-h-11";
  return (
    <div role="region" aria-label="Visita guidata" className="border-ink bg-sheet flex shrink-0 flex-col-reverse gap-x-8 gap-y-3 border border-t-0 px-4 py-3 lg:min-h-30 lg:flex-row lg:items-center lg:justify-between">
      <div className="max-w-[80ch]" aria-live="polite">
        <h2 className="flex items-baseline gap-3">
          <span className="font-serif text-xl">{s.title}</span>
          <span className="text-mute text-sm tabular-nums">
            {index + 1} di {TOUR.length}
          </span>
        </h2>
        <p className="mt-1 text-sm text-pretty">{s.text}</p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        <button type="button" className={`${btn} disabled:opacity-40`} disabled={index === 0} onClick={() => onGo(index - 1)}>
          Indietro
        </button>
        {s.from !== s.to && (
          <button type="button" className={btn} onClick={onReplay}>
            Rivedi
          </button>
        )}
        {last ? (
          <button type="button" className="border-ink bg-ink text-paper min-h-10 border px-3 text-sm pointer-coarse:min-h-11" onClick={onRating}>
            Vai alla valutazione
          </button>
        ) : (
          <button type="button" className="border-ink bg-ink text-paper min-h-10 border px-3 text-sm pointer-coarse:min-h-11" onClick={() => onGo(index + 1)}>
            Avanti
          </button>
        )}
        <button type="button" className={btn} onClick={onClose}>
          Esci
        </button>
      </div>
    </div>
  );
}
