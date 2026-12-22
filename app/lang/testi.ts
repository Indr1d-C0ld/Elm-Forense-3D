/**
 * La versione inglese nasce dal codice italiano: durante la build ogni testo (stringa, modello con parti variabili,
 * contenuto JSX) si sostituisce con quello del dizionario. Nel codice non c'è nessuna funzione di traduzione, e i
 * segnaposto {0}, {1}… si possono spostare, così l'inglese ha il suo ordine delle parole.
 */
import ts from "typescript";

export interface Testo {
  file: string;
  line: number;
  key: string;
  /** contenuto di un elemento della pagina: si legge di sicuro */
  jsx: boolean;
}

/** Parole che non si traducono: unità, sigle, nomi. Un testo fatto solo di queste non ha bisogno del dizionario. */
const NEUTRE = new Set("ft in s ms mm cm m mph fps lb gr moa cst z jfk hsca fbi osm deg px w wasd png pdf mp4 https http www ev".split(" "));

/** Un testo che di sicuro non è una frase: indirizzo, colore, percorso, classi, variabile CSS, operatore. */
const FORMA_TECNICA = /^(https?:\/\/\S+|#[\da-f]{3,8}|@?[\w-]+(\/[\w.-]+)+|(rgba?|var|calc|translate|bold)\b.*[()].*|[a-z]+[A-Z]\w*|\(.*: .*\)|<\/?\w+.*)$/s;
const CLASSI = /(^|[ :])-?(border|bg|text|min|max|absolute|relative|flex|grid|w|h|px|py|gap|top|pointer-events)-[\w./[\]%-]+/;

export function daTradurre(key: string): boolean {
  if (FORMA_TECNICA.test(key) || CLASSI.test(key)) return false;
  const words = key.replace(/\{\d+\}/g, " ").match(/[\p{L}]{2,}/gu) ?? [];
  // anche «1904 ft/s a 180 ft»: preposizioni e congiunzioni di una lettera
  return words.some((w) => !NEUTRE.has(w.toLowerCase())) || /(^|\s)[aeoiè](\s|$)/.test(key);
}

/** Contenuto di un testo JSX secondo le regole di JSX: le andate a capo con i rientri valgono uno spazio. */
function jsxText(raw: string): string {
  const lines = raw.split("\n");
  const out = lines.map((l, i) => {
    let t = l;
    if (i > 0) t = t.trimStart();
    if (i < lines.length - 1) t = t.trimEnd();
    return t;
  });
  return out.filter((l) => l.length > 0).join(" ");
}

type Parte = { text: string } | { node: ts.Node };

/** Figli JSX come una frase sola: testo e segnaposto. */
function figli(children: readonly ts.JsxChild[]): Parte[] {
  const out: Parte[] = [];
  const push = (t: string) => {
    const last = out[out.length - 1];
    if (last && "text" in last) last.text += t;
    else if (t) out.push({ text: t });
  };
  for (const c of children) {
    if (ts.isJsxText(c)) push(jsxText(c.text));
    else if (ts.isJsxExpression(c) && !c.expression) continue;
    else if (ts.isJsxExpression(c) && c.expression && ts.isStringLiteral(c.expression)) push(c.expression.text);
    else out.push({ node: c });
  }
  return out;
}

function chiave(parti: Parte[]): string {
  let i = 0;
  return parti.map((p) => ("text" in p ? p.text : `{${i++}}`)).join("");
}

/** Testi che non sono per chi legge: classi, percorsi, chiavi, tipi, messaggi della console. */
function tecnico(n: ts.Node): boolean {
  for (let p: ts.Node | undefined = n; p; p = p.parent) {
    if (ts.isJsxAttribute(p)) return /^(className|key|type|role|id|href|rel|target|style|d|viewBox|fill|stroke|transform|points|preserveAspectRatio|textAnchor|strokeDasharray|accept|name|value)$/.test(p.name.getText());
    if (ts.isCallExpression(p) && /^console\./.test(p.expression.getText())) return true;
    if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isTypeNode(p)) return true;
    if (ts.isCallExpression(p) && p.expression.kind === ts.SyntaxKind.ImportKeyword) return true;
    if (ts.isStatement(p) && !ts.isExpressionStatement(p) && !ts.isReturnStatement(p)) break;
  }
  const p = n.parent;
  if (ts.isPropertyAssignment(p) && p.name === n) return true;
  if (ts.isElementAccessExpression(p)) return true;
  return false;
}

/**
 * Un testo senza traduzione è da segnalare? Le parole singole tutte minuscole no: sono quasi sempre identificativi
 * ("finestra", "capo"…) e quelle che si leggono stanno in `parole` nel dizionario, file per file.
 * Nella scena 3D i nomi di maglie e materiali non si vedono: contano solo etichette e messaggi, che iniziano maiuscoli.
 */
export function daSegnalare(t: Testo): boolean {
  if (t.jsx) return true;
  if (/^[\p{Ll}\d'_:.-]+$/u.test(t.key)) return false;
  if (/^src\/scene\//.test(t.file)) return /^\p{Lu}\p{Ll}.* /u.test(t.key);
  return true;
}

export type Cerca = (key: string, file: string) => string | undefined;

/** Dati copiati da fuori, con i nomi usati come chiavi: la traduzione avviene dove si mostrano. */
const ESCLUSI = /osmplaza\.ts$/;

/** Traduce un file; senza `cerca` elenca soltanto i testi trovati. */
export function traduci(code: string, file: string, cerca?: Cerca, trovati?: Testo[]): string {
  if (ESCLUSI.test(file)) return code;
  const src = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const find = (key: string, n: ts.Node, jsx = false): string | undefined => {
    if (!daTradurre(key)) return undefined;
    trovati?.push({ file, line: src.getLineAndCharacterOfPosition(n.getStart()).line + 1, key, jsx });
    return cerca?.(key, file);
  };
  /** Pezzi della traduzione: testo e numeri di segnaposto. */
  const pezzi = (en: string) => en.split(/(\{\d+\})/).filter(Boolean).map((x) => (/^\{\d+\}$/.test(x) ? Number(x.slice(1, -1)) : x));

  const emit = (n: ts.Node): string => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      const en = tecnico(n) ? undefined : find(n.text, n);
      if (en === undefined) return n.getText();
      return ts.isJsxAttribute(n.parent) ? `{${JSON.stringify(en)}}` : JSON.stringify(en);
    }
    if (ts.isTemplateExpression(n) && !tecnico(n)) {
      const en = find(n.head.text + n.templateSpans.map((s, i) => `{${i}}${s.literal.text}`).join(""), n);
      if (en !== undefined)
        return `\`${pezzi(en)
          .map((p) => (typeof p === "number" ? `\${${emit(n.templateSpans[p]!.expression)}}` : p.replace(/[`\\]|\$\{/g, "\\$&")))
          .join("")}\``;
    }
    if (ts.isJsxElement(n) || ts.isJsxFragment(n)) {
      const parti = figli(n.children);
      const nodi = parti.flatMap((p) => ("node" in p ? [p.node] : []));
      const key = chiave(parti);
      const en = find(key, n, true);
      if (en !== undefined) {
        const [a, b] = ts.isJsxElement(n) ? [n.openingElement, n.closingElement] : [n.openingFragment, n.closingFragment];
        return `${emit(a)}${pezzi(en)
          .map((p) => (typeof p === "number" ? emit(nodi[p]!) : `{${JSON.stringify(p)}}`))
          .join("")}${b.getText()}`;
      }
    }
    // il resto resta com'è, con i figli tradotti
    let out = "";
    let at = n.getStart();
    ts.forEachChild(n, (c) => {
      const s = c.getStart();
      if (s < at) return;
      out += code.slice(at, s) + emit(c);
      at = c.getEnd();
    });
    return out + code.slice(at, n.getEnd());
  };
  return code.slice(0, src.getStart()) + emit(src) + code.slice(src.getEnd());
}
