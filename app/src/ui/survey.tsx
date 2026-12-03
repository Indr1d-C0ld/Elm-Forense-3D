import { useLayoutEffect, useRef, useState } from "react";
import {
  type Environment,
  type Plaza,
  type ShotResult,
  type ThesisResult,
  anteriorePoint,
  capoPoint,
  curbPoint,
  dorsoPoint,
} from "@/forense/model";
import { OSM_PLAZA } from "@/forense/osmplaza";
import { TSBD_CORNER, TSBD_PTS } from "@/forense/plazaosm";

const S0 = -130;
const S1 = 540;
const Y0 = -96;
const Y1 = 130;

function mapOf(w: number, h: number) {
  const pad = 28;
  return {
    pad,
    to(s: number, y: number): [number, number] {
      return [
        pad + ((s - S0) / (S1 - S0)) * (w - pad * 2),
        pad + ((Y1 - y) / (Y1 - Y0)) * (h - pad * 2),
      ];
    },
    from(px: number, py: number): [number, number] {
      return [
        S0 + ((px - pad) / (w - pad * 2)) * (S1 - S0),
        Y1 - ((py - pad) / (h - pad * 2)) * (Y1 - Y0),
      ];
    },
  };
}

function pathOf(
  shots: ShotResult[],
  to: (s: number, y: number) => [number, number],
  axis: "y" | "z",
): string {
  return shots
    .map((shot) =>
      shot.samples
        .map((sample, i) => {
          const p = to(sample.pos.s, axis === "y" ? sample.pos.y : sample.pos.z);
          return `${i === 0 ? "M" : "L"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
        })
        .join(" "),
    )
    .join(" ");
}

export function SurveyMap({
  env,
  plaza,
  frame,
  a,
  b,
  show,
  placing,
  onPlace,
}: {
  env: Environment;
  plaza: Plaza;
  frame: number;
  a: ThesisResult;
  b: ThesisResult;
  show: "a" | "b" | "entrambi";
  placing: boolean;
  onPlace: (s: number, y: number) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 640, h: 380 });

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const apply = () => {
      const w = el.clientWidth;
      setSize({ w, h: Math.max(260, Math.min(440, Math.round(w * 0.62))) });
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const m = mapOf(size.w, size.h);
  const to = m.to.bind(m);
  // sagome OSM: il deposito con l'angolo sud-est sulla volata, il Dal-Tex com'è
  const poly = (pts: [number, number][]) => {
    const q = pts.map(([s, y]) => to(s, y));
    const cx = q.reduce((a, p) => a + p[0], 0) / q.length;
    const cy = q.reduce((a, p) => a + p[1], 0) / q.length;
    return { points: q.map((p) => p.join(",")).join(" "), cx, cy };
  };
  const depot = poly(TSBD_PTS.map(([s, y]) => [s + plaza.muzzle.s - TSBD_CORNER[0], y + plaza.muzzle.y - TSBD_CORNER[1]]));
  const dal = poly(OSM_PLAZA.buildings.find((b) => b.name === "Dal-Tex")!.pts);
  const box = (s0: number, y0: number, s1: number, y1: number) => {
    const p = to(s0, y1);
    const q = to(s1, y0);
    return { x: p[0], y: p[1], width: q[0] - p[0], height: q[1] - p[1] };
  };
  const rear = dorsoPoint(frame, env);
  const limo = box(rear.s - 7, -3.3, rear.s + 14, 3.3);
  const crown = to(plaza.crown.center.s, plaza.crown.center.y);
  const crownR = Math.abs(to(plaza.crown.center.s + plaza.crown.r, plaza.crown.center.y)[0] - crown[0]);
  const grids = [0, 100, 200, 300, 400, 500];
  const mark = (s: number, y: number, label: string, fill: string) => {
    const p = to(s, y);
    return { x: p[0], y: p[1], label, fill };
  };
  const marks = [
    mark(0, 0, "stazione C", "var(--color-ink)"),
    mark(plaza.muzzle.s, plaza.muzzle.y, "volata", "var(--color-brass)"),
    mark(plaza.camera.pos.s, plaza.camera.pos.y, "cinepresa", "var(--color-ink)"),
    mark(plaza.fence.pos.s, plaza.fence.pos.y, "staccionata", "var(--color-ink)"),
    mark(curbPoint(env).s, curbPoint(env).y, "cordolo", "var(--color-mute)"),
    mark(env.daltexS, env.daltexY, "", "var(--color-brass)"),
    mark(env.tagueS, env.tagueY, "Main", "var(--color-mute)"),
    mark(rear.s, rear.y, "", "var(--color-ink)"),
    mark(anteriorePoint(frame, env).s, anteriorePoint(frame, env).y, "", "var(--color-brass)"),
    mark(capoPoint(frame, env).s, capoPoint(frame, env).y, "", "var(--color-oxide)"),
  ];
  const az = (env.elmAzimuthDeg * Math.PI) / 180;
  const n0 = to(36, 108);
  const n1 = to(36 + Math.cos(az) * 22, 108 - Math.sin(az) * 22);
  const under0 = to(plaza.overpassS, -36);
  const under1 = to(plaza.overpassS, 36);
  const road = (y: number) => {
    const p0 = to(-8, y);
    const p1 = to(plaza.overpassS, y);
    return `M${p0[0]} ${p0[1]} L${p1[0]} ${p1[1]}`;
  };

  return (
    <div ref={wrap} className="w-full">
      <svg
        viewBox={`0 0 ${size.w} ${size.h}`}
        className={`block w-full font-sans ${placing ? "cursor-crosshair" : ""}`}
        style={{ height: size.h }}
        role="img"
        aria-label="Pianta schematica di Elm Street, in piedi dalla stazione C"
        onClick={(event) => {
          if (!placing) return;
          const rect = event.currentTarget.getBoundingClientRect();
          const [s, y] = m.from(
            ((event.clientX - rect.left) / rect.width) * size.w,
            ((event.clientY - rect.top) / rect.height) * size.h,
          );
          onPlace(s, y);
        }}
      >
        <rect width={size.w} height={size.h} fill="var(--color-sheet)" />
        {grids.map((s) => {
          const x = to(s, 0)[0];
          return (
            <g key={s}>
              <line x1={x} y1={m.pad} x2={x} y2={size.h - m.pad} stroke="var(--color-rule)" />
              <text x={x + 4} y={size.h - 12} fill="var(--color-mute)" fontSize="12">
                {s}
              </text>
            </g>
          );
        })}
        <rect {...box(-8, 30, plaza.overpassS, 120)} fill="var(--color-paper)" />
        <rect {...box(-8, -46, plaza.overpassS, -30)} fill="var(--color-paper)" />
        <rect {...box(-8, -20, plaza.overpassS, 20)} fill="var(--color-paper)" />
        <path d={`${road(20)} ${road(-20)}`} fill="none" stroke="var(--color-ink)" strokeWidth="1.25" />
        <polygon points={depot.points} fill="var(--color-sheet)" stroke="var(--color-ink)" />
        <text x={depot.cx - 24} y={depot.cy + 4} fill="var(--color-ink)" fontSize="12">
          Deposito
        </text>
        <polygon points={dal.points} fill="none" stroke="var(--color-brass)" />
        <text x={dal.cx - 20} y={dal.cy + 4} fill="var(--color-brass)" fontSize="12">
          Dal-Tex
        </text>
        <circle cx={crown[0]} cy={crown[1]} r={Math.max(2, crownR)} fill="none" stroke="var(--color-mute)" strokeDasharray="4 3" />
        <text x={crown[0] + 8} y={crown[1]} fill="var(--color-mute)" fontSize="12">
          chioma
        </text>
        <line x1={under0[0]} y1={under0[1]} x2={under1[0]} y2={under1[1]} stroke="var(--color-ink)" strokeWidth="2" />
        <text x={under0[0] - 86} y={under0[1] + 4} fill="var(--color-ink)" fontSize="12">
          sottopasso
        </text>
        {show !== "b" && (
          <path d={pathOf(a.shots, to, "y")} fill="none" stroke="var(--color-brass)" strokeWidth="1.5" />
        )}
        {show !== "a" && (
          <path d={pathOf(b.shots, to, "y")} fill="none" stroke="var(--color-ink)" strokeWidth="1.5" strokeDasharray="6 4" />
        )}
        {show !== "b" &&
          a.shots.map((shot) => {
            const p = to(shot.target.s, shot.target.y);
            return <circle key={`a-${shot.id}`} cx={p[0]} cy={p[1]} r="3.5" fill={shot.occlusion === "ostruita" ? "var(--color-oxide)" : "var(--color-brass)"} />;
          })}
        {show !== "a" &&
          b.shots.map((shot) => {
            const p = to(shot.target.s, shot.target.y);
            return <circle key={`b-${shot.id}`} cx={p[0]} cy={p[1]} r="3.5" fill={shot.occlusion === "ostruita" ? "var(--color-oxide)" : "var(--color-ink)"} />;
          })}
        <rect {...limo} fill="none" stroke="var(--color-ink)" strokeWidth="1.5" />
        {marks.map((item, i) => (
          <g key={`${item.label}-${i}`}>
            <rect x={item.x - 3} y={item.y - 3} width="6" height="6" fill={item.fill} />
            {item.label ? (
              <text x={item.x + 6} y={item.y - 4} fill="var(--color-ink)" fontSize="12">
                {item.label}
              </text>
            ) : null}
          </g>
        ))}
        <line x1={n0[0]} y1={n0[1]} x2={n1[0]} y2={n1[1]} stroke="var(--color-ink)" />
        <text x={n1[0] + 4} y={n1[1]} fill="var(--color-ink)" fontSize="12">
          N
        </text>
      </svg>
    </div>
  );
}

export function SurveySection({
  env,
  plaza,
  frame,
  a,
  b,
  show,
}: {
  env: Environment;
  plaza: Plaza;
  frame: number;
  a: ThesisResult;
  b: ThesisResult;
  show: "a" | "b" | "entrambi";
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const height = 240;

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const apply = () => setWidth(el.clientWidth);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pad = 28;
  const z0 = -24;
  const z1 = 80;
  const to = (s: number, z: number): [number, number] => [
    pad + ((s - S0) / (S1 - S0)) * (width - pad * 2),
    pad + ((z1 - z) / (z1 - z0)) * (height - pad * 2),
  ];
  const hs = (width - pad * 2) / (S1 - S0);
  const vs = (height - pad * 2) / (z1 - z0);
  const tanGrade = (env.hRef - dorsoPoint(313, env).z) / 230.8;
  let ground = "";
  for (let i = 0; i <= 70; i++) {
    const s = -8 + ((plaza.overpassS + 8) * i) / 70;
    const p = to(s, -s * tanGrade);
    ground += `${i === 0 ? "M" : "L"}${p[0].toFixed(1)} ${p[1].toFixed(1)} `;
  }
  const win = to(plaza.muzzle.s, plaza.muzzle.z);
  const rear = dorsoPoint(frame, env);
  const car = to(rear.s, rear.z);

  return (
    <div ref={wrap} className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block w-full font-sans"
        style={{ height }}
        role="img"
        aria-label="Sezione verticale lungo Elm, con sopraelevazione dichiarata"
      >
        <rect width={width} height={height} fill="var(--color-sheet)" />
        <text x={pad} y={16} fill="var(--color-mute)" fontSize="12">
          {`Sezione · sopraelevazione ×${(vs / hs).toFixed(1)}`}
        </text>
        <path d={ground} fill="none" stroke="var(--color-ink)" strokeWidth="1.5" />
        {show !== "b" && <path d={pathOf(a.shots, to, "z")} fill="none" stroke="var(--color-brass)" strokeWidth="1.5" />}
        {show !== "a" && (
          <path d={pathOf(b.shots, to, "z")} fill="none" stroke="var(--color-ink)" strokeWidth="1.5" strokeDasharray="6 4" />
        )}
        <rect x={win[0] - 3} y={win[1] - 3} width="6" height="6" fill="var(--color-brass)" />
        <rect x={car[0] - 3} y={car[1] - 3} width="6" height="6" fill="var(--color-ink)" />
        <text x={car[0] + 6} y={car[1] - 6} fill="var(--color-ink)" fontSize="12">
          {`Z${frame}`}
        </text>
      </svg>
    </div>
  );
}
