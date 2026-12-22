type P2 = [number, number];

export function inPolygon(s: number, y: number, p: P2[]): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [si, yi] = p[i]!;
    const [sj, yj] = p[j]!;
    if (yi > y !== yj > y && s < ((sj - si) * (y - yi)) / (yj - yi) + si) inside = !inside;
  }
  return inside;
}

/**
 * Come inPolygon, ma preparato per molte domande sullo stesso contorno: i lati sono divisi in fasce di y
 * e si guardano solo quelli che attraversano la fascia del punto.
 */
export function polygonTest(p: P2[], band = 5): (s: number, y: number) => boolean {
  const ys = p.map((q) => q[1]);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const rows: [P2, P2][][] = Array.from({ length: Math.floor((y1 - y0) / band) + 1 }, () => []);
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = [p[i]!, p[j]!];
    const last = Math.floor((Math.max(a[1], b[1]) - y0) / band);
    for (let k = Math.floor((Math.min(a[1], b[1]) - y0) / band); k <= last; k++) rows[k]!.push([a, b]);
  }
  return (s, y) => {
    if (!(y >= y0 && y <= y1)) return false;
    let inside = false;
    for (const [[si, yi], [sj, yj]] of rows[Math.floor((y - y0) / band)]!) if (yi > y !== yj > y && s < ((sj - si) * (y - yi)) / (yj - yi) + si) inside = !inside;
    return inside;
  };
}
