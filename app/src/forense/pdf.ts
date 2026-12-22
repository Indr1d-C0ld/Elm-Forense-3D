/**
 * Scrittore di PDF ridotto all'osso: testo selezionabile nei caratteri standard, linee, riquadri, immagini JPEG,
 * collegamenti e segnalibri. Basta per il rapporto ed evita una libreria da centinaia di kB.
 * Coordinate in punti dall'angolo in alto a sinistra della pagina.
 */
import { HELVETICA, HELVETICA_BOLD, SYMBOL, TIMES } from "./pdfwidths.ts";

export const PAGE = { w: 595.28, h: 841.89 };
export type Font = "testo" | "grassetto" | "titolo";
export type Rgb = [number, number, number];

const FONTS: Record<Font, { id: string; widths: number[] }> = {
  testo: { id: "F1", widths: HELVETICA },
  grassetto: { id: "F2", widths: HELVETICA_BOLD },
  titolo: { id: "F3", widths: TIMES },
};
const SYMBOL_ID = "F4";

/** Segni di WinAnsi che non hanno lo stesso codice in Unicode. */
const WIN: Record<string, number> = { "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "‰": 0x89, "Š": 0x8a, "‹": 0x8b, "Œ": 0x8c, "Ž": 0x8e, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "™": 0x99, "š": 0x9a, "›": 0x9b, "œ": 0x9c, "ž": 0x9e, "Ÿ": 0x9f };

function winCode(ch: string): number | null {
  const c = ch.codePointAt(0)!;
  if ((c >= 32 && c < 127) || (c >= 160 && c < 256)) return c;
  return WIN[ch] ?? null;
}

/** Codice di un segno e carattere che lo contiene; quelli che non esistono perdono l'accento o diventano «?». */
function glyph(ch: string): { code: number; symbol: boolean } {
  const w = winCode(ch);
  if (w !== null) return { code: w, symbol: false };
  const s = SYMBOL[ch];
  if (s) return { code: s[0], symbol: true };
  if (/\s/.test(ch)) return { code: 32, symbol: false };
  const base = winCode(ch.normalize("NFKD")[0]!);
  return { code: base ?? 63, symbol: false };
}

/** Segni di un testo che il PDF non sa scrivere (per i controlli). */
export function missingGlyphs(text: string): string[] {
  return [...text].filter((ch) => winCode(ch) === null && !SYMBOL[ch] && !/\s/.test(ch));
}

export function textWidth(text: string, size: number, font: Font = "testo"): number {
  let w = 0;
  for (const ch of text) {
    const g = glyph(ch);
    w += g.symbol ? SYMBOL[ch]![1] : FONTS[font].widths[g.code - 32]!;
  }
  return (w * size) / 1000;
}

/** Va a capo fra le parole; una parola più larga della riga si spezza. */
export function wrap(text: string, width: number, size: number, font: Font = "testo"): string[] {
  const out: string[] = [];
  for (const par of text.split("\n")) {
    let line = "";
    for (let word of par.split(/[ \t]+/)) {
      const next = line ? `${line} ${word}` : word;
      if (textWidth(next, size, font) <= width) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      while (textWidth(word, size, font) > width && word.length > 1) {
        const chars = [...word];
        let k = chars.length - 1;
        while (k > 1 && textWidth(chars.slice(0, k).join(""), size, font) > width) k--;
        out.push(chars.slice(0, k).join(""));
        word = chars.slice(k).join("");
      }
      line = word;
    }
    out.push(line);
  }
  return out;
}

const f2 = (x: number) => String(+x.toFixed(2));
const rgb = (c: Rgb) => c.map((x) => f2(x / 255)).join(" ");
const hex = (x: number) => x.toString(16).padStart(2, "0");
/** Testo dei metadati: UTF-16 con ordine dei byte. */
const meta = (s: string) => `<feff${Array.from({ length: s.length }, (_, i) => s.charCodeAt(i).toString(16).padStart(4, "0")).join("")}>`;

interface Page {
  ops: string[];
  links: { x: number; y: number; w: number; h: number; url: string }[];
}

export class Pdf {
  private pages: Page[] = [];
  private images: { data: Uint8Array; w: number; h: number }[] = [];
  private marks: { title: string; page: number; y: number }[] = [];
  private cur!: Page;

  private info: { title: string; author: string; date: Date };

  constructor(info: { title: string; author: string; date: Date }) {
    this.info = info;
    this.addPage();
  }

  get pageCount() {
    return this.pages.length;
  }

  addPage() {
    this.cur = { ops: [], links: [] };
    this.pages.push(this.cur);
  }

  /** Torna a scrivere su una pagina già fatta (numeri di pagina). */
  onPage(i: number, draw: () => void) {
    const keep = this.cur;
    this.cur = this.pages[i]!;
    draw();
    this.cur = keep;
  }

  /** Una riga di testo; `y` è la linea di base. */
  text(x: number, y: number, text: string, size: number, font: Font = "testo", color: Rgb = [27, 25, 20]) {
    let out = "";
    let run = "";
    let symbol: boolean | null = null;
    const flush = () => {
      if (run) out += `/${symbol ? SYMBOL_ID : FONTS[font].id} ${f2(size)} Tf <${run}> Tj `;
      run = "";
    };
    for (const ch of text) {
      const g = glyph(ch);
      if (g.symbol !== symbol) {
        flush();
        symbol = g.symbol;
      }
      run += hex(g.code);
    }
    flush();
    if (out) this.cur.ops.push(`BT ${rgb(color)} rg ${f2(x)} ${f2(PAGE.h - y)} Td ${out}ET`);
  }

  line(x1: number, y1: number, x2: number, y2: number, color: Rgb, width = 0.5) {
    this.cur.ops.push(`${rgb(color)} RG ${f2(width)} w ${f2(x1)} ${f2(PAGE.h - y1)} m ${f2(x2)} ${f2(PAGE.h - y2)} l S`);
  }

  rect(x: number, y: number, w: number, h: number, color: Rgb) {
    this.cur.ops.push(`${rgb(color)} rg ${f2(x)} ${f2(PAGE.h - y - h)} ${f2(w)} ${f2(h)} re f`);
  }

  /** JPEG a colori. */
  image(jpeg: { data: Uint8Array; w: number; h: number }, x: number, y: number, w: number, h: number) {
    this.images.push(jpeg);
    this.cur.ops.push(`q ${f2(w)} 0 0 ${f2(h)} ${f2(x)} ${f2(PAGE.h - y - h)} cm /I${this.images.length} Do Q`);
  }

  link(x: number, y: number, w: number, h: number, url: string) {
    this.cur.links.push({ x, y, w, h, url });
  }

  bookmark(title: string, y: number) {
    this.marks.push({ title, page: this.pages.length - 1, y });
  }

  build(): Uint8Array<ArrayBuffer> {
    const enc = new TextEncoder();
    const chunks: Uint8Array[] = [];
    const offsets: number[] = [];
    let size = 0;
    const put = (d: string | Uint8Array) => {
      const b = typeof d === "string" ? enc.encode(d) : d;
      chunks.push(b);
      size += b.length;
    };
    const obj = (n: number, body: string, stream?: Uint8Array) => {
      offsets[n] = size;
      put(`${n} 0 obj\n`);
      if (stream) {
        put(`<<${body}/Length ${stream.length}>>\nstream\n`);
        put(stream);
        put("\nendstream");
      } else put(body);
      put("\nendobj\n");
    };
    // 1 catalogo, 2 pagine, 3 dati, 4 segnalibri, 5–8 caratteri; poi immagini, pagine e contenuti, voci dei segnalibri
    const img0 = 9;
    const page0 = img0 + this.images.length;
    const mark0 = page0 + 2 * this.pages.length;
    const total = mark0 + this.marks.length;
    put("%PDF-1.4\n");
    put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
    obj(1, `<</Type/Catalog/Pages 2 0 R/Lang(it)${this.marks.length ? "/Outlines 4 0 R/PageMode/UseOutlines" : ""}>>`);
    obj(2, `<</Type/Pages/Count ${this.pages.length}/Kids[${this.pages.map((_, i) => `${page0 + 2 * i} 0 R`).join(" ")}]>>`);
    const d = this.info.date.toISOString().replace(/[-:T]/g, "").slice(0, 14);
    obj(3, `<</Title ${meta(this.info.title)}/Author ${meta(this.info.author)}/Creator ${meta("Elm Forense 3D")}/CreationDate(D:${d}Z)>>`);
    obj(4, this.marks.length ? `<</Type/Outlines/First ${mark0} 0 R/Last ${total - 1} 0 R/Count ${this.marks.length}>>` : "<</Type/Outlines/Count 0>>");
    const face = (n: number, name: string, win: boolean) => obj(n, `<</Type/Font/Subtype/Type1/BaseFont/${name}${win ? "/Encoding/WinAnsiEncoding" : ""}>>`);
    face(5, "Helvetica", true);
    face(6, "Helvetica-Bold", true);
    face(7, "Times-Roman", true);
    face(8, "Symbol", false);
    this.images.forEach((im, i) => obj(img0 + i, `/Type/XObject/Subtype/Image/Width ${im.w}/Height ${im.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode`, im.data));
    const xobj = this.images.map((_, i) => `/I${i + 1} ${img0 + i} 0 R`).join("");
    this.pages.forEach((p, i) => {
      const annots = p.links.map((l) => `<</Type/Annot/Subtype/Link/Border[0 0 0]/Rect[${f2(l.x)} ${f2(PAGE.h - l.y - l.h)} ${f2(l.x + l.w)} ${f2(PAGE.h - l.y)}]/A<</S/URI/URI(${encodeURI(decodeURI(l.url)).replace(/[()\\]/g, "\\$&")})>>>>`);
      obj(page0 + 2 * i, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PAGE.w} ${PAGE.h}]/Resources<</Font<</F1 5 0 R/F2 6 0 R/F3 7 0 R/F4 8 0 R>>/XObject<<${xobj}>>>>/Contents ${page0 + 2 * i + 1} 0 R${annots.length ? `/Annots[${annots.join("")}]` : ""}>>`);
      obj(page0 + 2 * i + 1, "", enc.encode(p.ops.join("\n")));
    });
    this.marks.forEach((m, i) => {
      const next = i < this.marks.length - 1 ? `/Next ${mark0 + i + 1} 0 R` : "";
      const prev = i ? `/Prev ${mark0 + i - 1} 0 R` : "";
      obj(mark0 + i, `<</Title ${meta(m.title)}/Parent 4 0 R${prev}${next}/Dest[${page0 + 2 * m.page} 0 R/XYZ 0 ${f2(PAGE.h - m.y)} 0]>>`);
    });
    const xref = size;
    put(`xref\n0 ${total}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`);
    put(`trailer\n<</Size ${total}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) {
      out.set(c, at);
      at += c.length;
    }
    return out;
  }
}
