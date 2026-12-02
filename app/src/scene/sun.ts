/**
 * Posizione del sole a Dallas il 22 novembre 1963 (algoritmo NOAA semplificato).
 * Restituisce la direzione verso il sole nel sistema del banco: s lungo Elm, y verso il knoll, z in alto.
 */
const LAT = 32.7787;
const LON = -96.8083;
const RAD = Math.PI / 180;

export interface Sun {
  elevationDeg: number;
  azimuthDeg: number;
  /** versore verso il sole nel sistema (s, y, z) */
  s: number;
  y: number;
  z: number;
}

/** @param hourCST ora locale (CST = UTC−6), es. 12.5 per le 12:30 */
export function sunAt(hourCST: number, elmAzimuthDeg: number): Sun {
  const dayOfYear = 326; // 22 novembre 1963
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (hourCST + 6 - 12) / 24);
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);
  const trueSolarMin = hourCST * 60 + eqTime + 4 * LON + 360;
  const ha = (trueSolarMin / 4 - 180) * RAD;
  const lat = LAT * RAD;
  const cosZen = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha);
  const zen = Math.acos(Math.max(-1, Math.min(1, cosZen)));
  const el = Math.PI / 2 - zen;
  // azimut da nord, in senso orario
  let az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat)) + Math.PI;
  az = (az + 2 * Math.PI) % (2 * Math.PI);
  const e = Math.cos(el) * Math.sin(az);
  const n = Math.cos(el) * Math.cos(az);
  const sAz = elmAzimuthDeg * RAD;
  const yAz = sAz + Math.PI / 2;
  // L'asse y del banco punta a nord-ovest (azimut di Elm + 90°): il knoll.
  return {
    elevationDeg: el / RAD,
    azimuthDeg: az / RAD,
    s: e * Math.sin(sAz) + n * Math.cos(sAz),
    y: e * Math.sin(yAz) + n * Math.cos(yAz),
    z: Math.sin(el),
  };
}
