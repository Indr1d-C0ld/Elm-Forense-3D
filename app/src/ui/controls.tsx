import { useRef, useState, type ReactNode } from "react";

/** Gruppo di opzioni con titolo. */
export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="border-rule flex min-w-0 flex-col gap-2 border-t pt-3 first:border-t-0 first:pt-0">
      <legend className="contents">
        <span className="font-medium">{title}</span>
      </legend>
      {children}
    </fieldset>
  );
}

export function Toggle({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="flex min-h-8 items-center gap-2 pointer-coarse:min-h-11">
      <input type="checkbox" className="accent-ink size-4" checked={on} onChange={(e) => set(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function Slider({ label, value, min, max, step, set }: { label: ReactNode; value: number; min: number; max: number; step: number; set: (v: number) => void }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-mute">{label}</span>
      <input type="range" className="accent-ink pointer-coarse:h-9" min={min} max={max} step={step} value={value} onChange={(e) => set(Number(e.target.value))} />
    </label>
  );
}

/** Leva per camminare col dito: f avanti/indietro, r destra/sinistra, fra −1 e 1. */
export function Joystick({ onMove }: { onMove: (f: number, r: number) => void }) {
  const base = useRef<HTMLDivElement>(null);
  const [p, setP] = useState({ x: 0, y: 0 });
  const track = (e: React.PointerEvent) => {
    const b = base.current!.getBoundingClientRect();
    const R = b.width / 2;
    let x = (e.clientX - b.left - R) / R;
    let y = (e.clientY - b.top - R) / R;
    const d = Math.hypot(x, y);
    if (d > 1) [x, y] = [x / d, y / d];
    setP({ x, y });
    onMove(-y, x);
  };
  const stop = () => {
    setP({ x: 0, y: 0 });
    onMove(0, 0);
  };
  return (
    <div
      ref={base}
      role="application"
      aria-label="Leva per camminare"
      className="absolute right-4 bottom-4 size-28 touch-none rounded-full border border-white/50 bg-black/35"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        track(e);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && track(e)}
      onPointerUp={stop}
      onPointerCancel={stop}
    >
      <span className="pointer-events-none absolute top-1/2 left-1/2 size-11 rounded-full bg-white/70" style={{ transform: `translate(calc(-50% + ${p.x * 34}px), calc(-50% + ${p.y * 34}px))` }} />
    </div>
  );
}
