/**
 * Filmati originali aperti dal computer di chi guarda e allineati alla linea del tempo dell'evento.
 * Qui c'è solo la matematica (controllata da test/filmati.test.ts): nessuna immagine è inclusa né caricata altrove.
 *
 * Una cinepresa si ferma e riparte: ogni filmato è fatto di riprese. Dentro una ripresa il tempo del video e il
 * fotogramma Zapruder (l'orologio del sito, anche fuori dal filmato) si corrispondono con una retta; bastano un punto di
 * riferimento e la cadenza della copia, oppure due punti.
 */
export const Z_FPS = 18.3;

export interface FilmKey {
  z: number;
  label: string;
}

export interface Take {
  id: string;
  label: string;
  /** estremi della ripresa in fotogrammi Zapruder */
  from: number;
  to: number;
  keys: FilmKey[];
}

export interface FilmProfile {
  id: string;
  label: string;
  /** cadenza della cinepresa, fotogrammi al secondo */
  fps: number;
  takes: Take[];
  /** camera corrispondente nella scena: modo o identificativo in cameras.ts */
  camera: { mode: "zapruder" } | { event: string };
  rights: string;
  links: { label: string; url: string }[];
}

/** Riferimento messo da chi guarda: a questo istante del video corrisponde questo fotogramma Zapruder. */
export interface Anchor {
  t: number;
  z: number;
}

const s = (sec: number) => Math.round(313 - sec * Z_FPS);
const MUSEUM = { label: "Collezione del Sixth Floor Museum", url: "https://emuseum.jfk.org/" };

export const FILMS: FilmProfile[] = [
  {
    id: "zapruder",
    label: "Zapruder",
    fps: 18.3,
    camera: { mode: "zapruder" },
    takes: [
      {
        id: "auto",
        label: "Ripresa dell'auto (Z133–Z486)",
        from: 133,
        to: 486,
        keys: [
          { z: 313, label: "Z313: il colpo al capo" },
          { z: 133, label: "Z133: compare l'auto, dopo le moto" },
          { z: 225, label: "Z225: il Presidente esce da dietro il cartello" },
          { z: 486, label: "Z486: ultimo fotogramma" },
        ],
      },
    ],
    rights: "Diritti del Sixth Floor Museum; l'originale è agli Archivi Nazionali, che lasciano consultare e scaricare copie per studio.",
    links: [{ label: "Archivi Nazionali: come avere il filmato Zapruder", url: "https://www.archives.gov/research/jfk/faqs#zapruder-film" }, MUSEUM],
  },
  {
    id: "nix",
    label: "Nix",
    fps: 18.5,
    camera: { event: "nix" },
    takes: [
      { id: "elm", label: "Sequenza su Elm (Z291–Z411)", from: 291, to: 411, keys: [{ z: 313, label: "Nix 24 = Z313: il colpo al capo" }, { z: 291, label: "inizio della sequenza ≈ Z291" }, { z: 411, label: "fine della sequenza ≈ Z411" }] },
    ],
    rights: "Diritti del Sixth Floor Museum.",
    links: [{ label: "Scheda del filmato Nix nella collezione del museo", url: "https://emuseum.jfk.org/objects/32262/orville-nix-film" }],
  },
  {
    id: "muchmore",
    label: "Muchmore",
    fps: 18.5,
    camera: { event: "muchmore" },
    takes: [
      { id: "elm", label: "Sequenza su Elm (Z272–Z337)", from: 272, to: 337, keys: [{ z: 313, label: "Muchmore 42 = Z313: il colpo al capo" }, { z: 272, label: "inizio della sequenza ≈ Z272" }, { z: 337, label: "fine della sequenza ≈ Z337" }] },
    ],
    rights: "Diritti dell'archivio video dell'Associated Press.",
    links: [{ label: "Scheda su Marie Muchmore e il filmato", url: "https://en.wikipedia.org/wiki/Marie_Muchmore" }],
  },
  {
    id: "bronson",
    label: "Bronson",
    fps: 12,
    camera: { event: "bronson" },
    takes: [{ id: "elm", label: "Bronson 243–268 (Z296–Z334)", from: 296, to: 334, keys: [{ z: 296, label: "Bronson 243 ≈ Z296" }, { z: 313, label: "il colpo al capo, Z313" }, { z: 334, label: "Bronson 268 ≈ Z334" }] }],
    rights: "Diritti dei titolari del filmato.",
    links: [MUSEUM],
  },
  {
    id: "hughes",
    label: "Hughes",
    fps: 18.3,
    camera: { event: "hughes" },
    takes: [{ id: "svolte", label: "Dalla svolta su Houston a quella su Elm", from: s(31), to: 150, keys: [{ z: s(31), label: "l'auto svolta su Houston" }, { z: s(17.5), label: "l'auto svolta su Elm (H526–535)" }, { z: 150, label: "Hughes 648 = Z150" }] }],
    rights: "Diritti dei titolari del filmato.",
    links: [MUSEUM],
  },
  {
    id: "towner",
    label: "Tina Towner",
    fps: 22.8,
    camera: { event: "towner" },
    takes: [{ id: "elm", label: "Svolta su Elm (T001–T160)", from: -15, to: 118, keys: [{ z: -15, label: "T001: inizio della ripresa" }, { z: 118, label: "T160: fine della ripresa" }] }],
    rights: "Diritti dei titolari del filmato.",
    links: [MUSEUM],
  },
  {
    id: "dorman",
    label: "Dorman",
    fps: 16.8,
    camera: { event: "dorman" },
    takes: [
      { id: "houston", label: "Svolta su Houston (D001–D046)", from: s(31) - 48, to: s(31) + 1, keys: [{ z: s(31), label: "D045: l'auto svolta su Houston" }] },
      { id: "elm", label: "Svolta su Elm (D204–D307)", from: s(15), to: s(15) + 112, keys: [{ z: s(15), label: "D204: inizio della ripresa" }] },
    ],
    rights: "Diritti dei titolari del filmato.",
    links: [MUSEUM],
  },
];

export const takeAt = (f: FilmProfile, z: number): Take | null => f.takes.find((t) => z >= t.from - 0.5 && z <= t.to + 0.5) ?? null;

/** Secondi di video per fotogramma Zapruder se la copia scorre a copyFps fotogrammi di pellicola al secondo. */
export const nominalSlope = (f: FilmProfile, copyFps: number) => f.fps / Z_FPS / copyFps;

/** I riferimenti della ripresa, in ordine; null se il tempo del video non cresce insieme all'evento. */
export function anchorsOf(take: Take, all: Anchor[]): Anchor[] | null {
  const a = all.filter((k) => k.z >= take.from - 0.5 && k.z <= take.to + 0.5).sort((p, q) => p.z - q.z);
  for (let i = 1; i < a.length; i++) if (a[i]!.z - a[i - 1]!.z < 0.01 || a[i]!.t - a[i - 1]!.t <= 0) return null;
  return a;
}

export interface SyncPoint {
  /** istante del video, secondi */
  t: number;
  /** secondi di video per fotogramma Zapruder in quel punto */
  slope: number;
}

/** Istante del video per il fotogramma z, o null se in quella ripresa manca un riferimento valido. */
export function videoTime(f: FilmProfile, all: Anchor[], copyFps: number, z: number): SyncPoint | null {
  const take = takeAt(f, z);
  if (!take) return null;
  const a = anchorsOf(take, all);
  if (!a || a.length === 0) return null;
  if (a.length === 1) {
    const k = nominalSlope(f, copyFps);
    return { t: a[0]!.t + (z - a[0]!.z) * k, slope: k };
  }
  let i = 1;
  while (i < a.length - 1 && z > a[i]!.z) i++;
  const [p, q] = [a[i - 1]!, a[i]!];
  const slope = (q.t - p.t) / (q.z - p.z);
  return { t: p.t + (z - p.z) * slope, slope };
}

/** Aggiunge un riferimento; uno già presente per lo stesso fotogramma viene sostituito. */
export const withAnchor = (all: Anchor[], k: Anchor): Anchor[] => [...all.filter((a) => Math.abs(a.z - k.z) > 0.01), k].sort((p, q) => p.z - q.z);

/** Riproduzione: velocità del video per seguire la scena, o null se fuori dai limiti del browser (si va a salti). */
export function playRate(slope: number, speed: number, envFps: number): number | null {
  const r = slope * speed * envFps;
  return r >= 0.0625 && r <= 8 ? r : null;
}
