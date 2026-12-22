/**
 * Lingua di questa copia del sito. L'italiano è il sorgente e sta nella radice; l'inglese nasce durante la build
 * (vedi lang/testi.ts), sta in `en/` e usa modelli e immagini della radice.
 */
export const LANG: "it" | "en" = typeof __LANG__ === "undefined" ? "it" : __LANG__;

const HERE = import.meta.env.BASE_URL;
/** Radice del sito, dove stanno modelli e immagini. */
export const ASSETS = LANG === "en" ? HERE.replace(/en\/$/, "") : HERE;
export const OTHER_LANG = LANG === "en" ? { code: "it", name: "Italiano", url: ASSETS } : { code: "en", name: "English", url: `${ASSETS}en/` };
export const REPORT_FILE = "elm-forense-rapporto";

const SWITCH = "elm-forense-cambio-lingua";

/** Lascia il lavoro in corso alla pagina nell'altra lingua, nella stessa scheda del browser. */
export function saveSwitch(code: string) {
  try {
    sessionStorage.setItem(SWITCH, code);
  } catch {
    /* senza sessionStorage si riparte dall'ultima ricostruzione salvata */
  }
}

let taken: string | null | undefined;
/** Il lavoro lasciato dall'altra lingua; vale una volta sola, un ricaricamento riparte da quello salvato. */
export function takeSwitch(): string | null {
  if (taken !== undefined) return taken;
  try {
    taken = sessionStorage.getItem(SWITCH);
    sessionStorage.removeItem(SWITCH);
  } catch {
    taken = null;
  }
  return taken;
}
