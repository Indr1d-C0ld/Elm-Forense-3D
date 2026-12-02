/**
 * Curva di Elm Street nel sistema del banco.
 *
 * Il banco usa come asse s la corda fra le posizioni dell'auto a Z225 e Z313, ricavate dal rilievo FBI (distanze e
 * angoli dalla finestra). La strada vera non è dritta: lascia Houston verso sud-ovest (rotta ~235°), piega a sinistra
 * fino a ~212° nel tratto degli spari, poi a destra fino a ~255° verso il sottopasso.
 *
 * Fonte del tracciato: asse stradale di Elm Street in OpenStreetMap (© OpenStreetMap contributors, ODbL,
 * https://www.openstreetmap.org/copyright), vie 143940200, 102686403, 102686354, 9991197, scaricate il 2 dicembre 2026.
 * Le due distanze del rilievo (Z225 e Z313) posano la corsia sulla curva: corsia 3,1 ft a destra dell'asse OSM,
 * e la finestra cade a 0,7 ft da quella ricavata dal banco con la strada dritta. Dealey Plaza è un monumento storico
 * nazionale: la carreggiata di Elm è quella del 1963.
 *
 * Righe: [stazione s (ft), s sulla corda − s, scarto laterale dalla corda (ft, + verso la finestra, cioè a destra
 * dell'auto), rotta rispetto alla corda (gradi, + verso destra)]. Stazioni come nel rilievo, ogni 5 ft.
 */
export const ELM_CHORD_BEARING_DEG = 212.5;

export const ELM_CURVE: [number, number, number, number][] = [
  [-35, 6.72, -49.77, 23.62],
  [-30, 6.29, -47.77, 23.81],
  [-25, 5.87, -45.75, 23.82],
  [-20, 5.44, -43.73, 23.76],
  [-15, 5.03, -41.72, 23.65],
  [-10, 4.62, -39.72, 23.48],
  [-5, 4.22, -37.73, 23.25],
  [0, 3.84, -35.76, 22.95],
  [5, 3.46, -33.81, 22.56],
  [10, 3.1, -31.9, 22.25],
  [15, 2.77, -30.02, 21.66],
  [20, 2.49, -28.2, 20.56],
  [25, 2.23, -26.46, 19.64],
  [30, 2.0, -24.8, 18.72],
  [35, 1.78, -23.21, 18.08],
  [40, 1.58, -21.68, 17.29],
  [45, 1.4, -20.21, 16.58],
  [50, 1.23, -18.8, 15.96],
  [55, 1.07, -17.43, 15.55],
  [60, 0.91, -16.11, 15.09],
  [65, 0.77, -14.82, 14.64],
  [70, 0.62, -13.56, 14.4],
  [75, 0.48, -12.33, 14.2],
  [80, 0.37, -11.12, 13.42],
  [85, 0.28, -9.98, 12.78],
  [90, 0.2, -8.9, 11.99],
  [95, 0.14, -7.89, 11.23],
  [100, 0.1, -6.94, 10.4],
  [105, 0.05, -6.06, 9.82],
  [110, 0.0, -5.22, 9.36],
  [115, -0.04, -4.42, 9.03],
  [120, -0.08, -3.65, 8.65],
  [125, -0.1, -2.92, 8.02],
  [130, -0.11, -2.24, 7.38],
  [135, -0.11, -1.63, 6.64],
  [140, -0.08, -1.09, 5.65],
  [145, -0.06, -0.62, 4.77],
  [150, -0.02, -0.24, 3.88],
  [155, 0.03, 0.06, 2.77],
  [160, 0.07, 0.27, 1.91],
  [165, 0.11, 0.4, 1.09],
  [170, 0.14, 0.48, 0.6],
  [175, 0.16, 0.51, 0.23],
  [180, 0.17, 0.52, -0.03],
  [185, 0.18, 0.51, -0.2],
  [190, 0.18, 0.49, -0.23],
  [195, 0.17, 0.47, -0.09],
  [200, 0.2, 0.46, -0.49],
  [205, 0.25, 0.37, -1.57],
  [210, 0.28, 0.21, -2.12],
  [215, 0.27, 0.02, -1.96],
  [220, 0.22, -0.11, -1.08],
  [225, 0.14, -0.14, 0.38],
  [230, 0.04, -0.03, 2.18],
  [235, -0.02, 0.21, 3.19],
  [240, -0.07, 0.51, 3.88],
  [245, -0.11, 0.87, 4.37],
  [250, -0.15, 1.27, 4.97],
  [255, -0.2, 1.72, 5.43],
  [260, -0.25, 2.22, 5.92],
  [265, -0.32, 2.76, 6.56],
  [270, -0.39, 3.35, 7.29],
  [275, -0.47, 4.01, 7.96],
  [280, -0.57, 4.73, 8.73],
  [285, -0.68, 5.52, 9.71],
  [290, -0.81, 6.39, 10.57],
  [295, -0.95, 7.34, 11.62],
  [300, -1.11, 8.38, 12.46],
  [305, -1.29, 9.49, 13.41],
  [310, -1.47, 10.67, 14.12],
  [315, -1.65, 11.91, 14.67],
  [320, -1.85, 13.19, 15.22],
  [325, -2.07, 14.52, 15.87],
  [330, -2.31, 15.92, 16.61],
  [335, -2.57, 17.37, 17.47],
  [340, -2.87, 18.9, 18.46],
  [345, -3.2, 20.51, 19.59],
  [350, -3.58, 22.22, 20.9],
  [355, -4.01, 24.05, 22.32],
  [360, -4.49, 25.98, 23.88],
  [365, -4.99, 28.02, 25.07],
  [370, -5.54, 30.16, 26.16],
  [375, -6.13, 32.38, 27.29],
  [380, -6.74, 34.68, 28.1],
  [385, -7.37, 37.04, 28.76],
  [390, -8.03, 39.46, 29.3],
  [395, -8.68, 41.91, 29.55],
  [400, -9.38, 44.37, 30.25],
  [405, -10.12, 46.9, 31.17],
  [410, -10.94, 49.5, 32.53],
  [415, -11.81, 52.2, 33.73],
  [420, -12.73, 54.99, 34.87],
  [425, -13.69, 57.85, 35.68],
  [430, -14.67, 60.78, 36.31],
  [435, -15.65, 63.74, 36.42],
  [440, -16.65, 66.71, 36.69],
  [445, -17.66, 69.69, 37.09],
  [450, -18.7, 72.71, 37.46],
  [455, -19.76, 75.75, 37.87],
  [460, -20.86, 78.82, 38.46],
  [465, -21.97, 81.93, 38.91],
  [470, -23.1, 85.07, 39.21],
  [475, -24.26, 88.24, 39.65],
  [480, -25.44, 91.42, 40.08],
  [485, -26.63, 94.64, 40.35],
  [490, -27.84, 97.88, 40.61],
  [495, -29.06, 101.14, 40.86],
  [500, -30.31, 104.41, 41.16],
  [505, -31.56, 107.71, 41.42],
  [510, -32.83, 111.01, 41.62],
  [515, -34.1, 114.33, 41.79],
  [520, -35.38, 117.67, 41.86],
  [525, -36.66, 121.0, 41.98],
  [530, -37.95, 124.35, 42.04],
  [535, -39.24, 127.69, 42.13],
  [540, -40.54, 131.05, 42.17],
  [545, -41.84, 134.4, 42.25],
  [550, -43.14, 137.77, 42.28],
  [555, -44.44, 141.13, 42.31],
  [560, -45.75, 144.5, 42.37],
  [565, -47.06, 147.86, 42.39],
  [570, -48.37, 151.24, 42.43],
  [575, -49.68, 154.61, 42.45],
  [580, -50.99, 157.98, 42.46],
  [585, -52.3, 161.36, 42.49],
  [590, -53.62, 164.74, 42.5],
  [595, -54.93, 168.11, 42.52],
  [600, -56.25, 171.49, 42.52],
  [605, -57.56, 174.87, 42.52],
  [610, -58.88, 178.25, 42.52],
  [615, -60.19, 181.63, 42.5],
  [620, -61.5, 185.01, 42.47],
  [625, -62.82, 188.38, 42.67],
  [630, -64.16, 191.77, 42.84],
  [635, -65.51, 195.17, 43.12],
  [640, -66.89, 198.58, 43.48],
  [645, -68.28, 202.02, 43.79],
  [650, -69.68, 205.48, 43.98],
  [655, -71.08, 208.96, 43.83],
  [660, -72.43, 212.43, 43.24],
  [665, -73.72, 215.86, 42.17],
  [670, -74.96, 219.22, 41.49],
  [675, -76.19, 222.53, 41.08],
  [680, -77.39, 225.81, 40.6],
  [685, -78.55, 229.07, 40.07],
  [690, -79.68, 232.29, 39.48],
  [695, -80.77, 235.47, 38.75],
  [700, -81.83, 238.6, 38.12],
];

export interface ElmPose {
  /** posizione sulla corda (sistema del banco) */
  s: number;
  y: number;
  /** rotta rispetto all'asse s, radianti (+ verso destra) */
  psi: number;
}

/** Punto della corsia dell'auto alla stazione s: scarto dalla retta del banco e rotta. Fuori tabella prosegue dritta. */
export function elmPose(s: number): ElmPose {
  const T = ELM_CURVE;
  const R = Math.PI / 180;
  const first = T[0]!;
  const last = T[T.length - 1]!;
  const lin = (r: [number, number, number, number], ds: number): ElmPose => {
    const psi = r[3] * R;
    return { s: r[0] + r[1] + ds * Math.cos(psi), y: r[2] + ds * Math.sin(psi), psi };
  };
  if (s <= first[0]) return lin(first, s - first[0]);
  if (s >= last[0]) return lin(last, s - last[0]);
  const i = Math.min(T.length - 2, Math.floor((s - first[0]) / 5));
  const a = T[i]!;
  const b = T[i + 1]!;
  const k = (s - a[0]) / (b[0] - a[0]);
  return { s: s + a[1] + (b[1] - a[1]) * k, y: a[2] + (b[2] - a[2]) * k, psi: (a[3] + (b[3] - a[3]) * k) * R };
}

/** Inversa: la stazione il cui punto sulla corda ha ascissa sc (per disegnare la strada nel sistema del banco). */
export function elmAtChord(sc: number): ElmPose & { station: number } {
  let lo = -400;
  let hi = 1400;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (elmPose(mid).s < sc) lo = mid;
    else hi = mid;
  }
  const st = (lo + hi) / 2;
  return { ...elmPose(st), station: st };
}

/** Punto a distanza y (verso destra dell'auto) dall'asse della corsia, alla stazione s: per strada, marciapiedi, folla. */
export function onElm(s: number, y: number, curve = true): { s: number; y: number; psi: number } {
  if (!curve) return { s, y, psi: 0 };
  const e = elmPose(s);
  return { s: e.s - y * Math.sin(e.psi), y: e.y + y * Math.cos(e.psi), psi: e.psi };
}
