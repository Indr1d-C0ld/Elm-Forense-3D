/**
 * Visita guidata: tappe dell'evento con inquadratura, istante e tratto da rivedere. I testi usano solo misure e
 * istanti già citati nel registro dei reperti e nelle camere (evidence.ts, cameras.ts); gli indici valgono per le
 * due tesi predefinite, che la visita carica all'inizio e toglie alla fine.
 */

/** Inquadrature disponibili nel secondo riquadro e nella visita; `ev:` = camera di un filmato o di una foto. */
export type FixedView = "insieme" | "finestra" | "mirino" | "staccionata" | "zapruder" | "auto" | `ev:${string}`;
export type SplitView = "uguale" | FixedView;

export interface TourStop {
  title: string;
  text: string;
  view: FixedView;
  /** tratto da riprodurre: da, a, velocità; se da = a la tappa è ferma */
  from: number;
  to: number;
  speed: number;
  show: "a" | "b" | "entrambi";
  xray?: boolean;
  split?: { view: SplitView; theses: boolean };
}

export const TOUR: TourStop[] = [
  {
    title: "La piazza",
    text: "Dealey Plaza, Dallas, 22 novembre 1963, ore 12:30. Edifici e strade seguono la pianta di OpenStreetMap; la posizione dell'auto su Elm Street viene dal rilievo dell'FBI del 1964. Le etichette indicano anche chi filmava e chi fotografava.",
    view: "insieme",
    from: 200,
    to: 200,
    speed: 1,
    show: "entrambi",
  },
  {
    title: "Il corteo arriva da Main",
    text: "L'auto svolta su Houston circa 31 secondi prima del colpo al capo. È la vista ricostruita dal punto in cui filmava Robert Hughes. In questo tratto la posizione dell'auto è stimata dagli istanti dei filmati.",
    view: "ev:hughes",
    from: -290,
    to: -170,
    speed: 1,
    show: "entrambi",
  },
  {
    title: "La svolta su Elm",
    text: "Circa 17,7 secondi prima del colpo al capo l'auto gira su Elm Street, davanti al deposito di libri. Tina Towner la riprende dal lato sud della strada.",
    view: "ev:towner",
    from: -30,
    to: 90,
    speed: 1,
    show: "entrambi",
  },
  {
    title: "L'orologio dell'evento",
    text: "Da qui filma Abraham Zapruder, in piedi su un piedistallo. Ogni istante porta il numero di un suo fotogramma, come Z133 o Z313: a circa 18,3 fotogrammi al secondo il filmato fa da orologio a tutta la ricostruzione. Per un attimo il cartello stradale copre l'auto.",
    view: "zapruder",
    from: 133,
    to: 235,
    speed: 1,
    show: "entrambi",
  },
  {
    title: "La finestra del sesto piano",
    text: "Da questa finestra partono tutti i colpi della tesi A. Secondo il rilievo del 1964, fra Z166 e Z210 la chioma di una quercia copre la linea di mira: il banco controlla che nessun colpo la attraversi.",
    view: "finestra",
    from: 160,
    to: 215,
    speed: 0.25,
    show: "a",
  },
  {
    title: "Il colpo al dorso",
    text: "Nella tesi A il Presidente è colpito a Z210, nella tesi B a Z223. Con i corpi trasparenti si vede il percorso: il banco calcola in quali corpi entra il proiettile, quanto rallenta e da dove esce.",
    view: "auto",
    from: 208,
    to: 224,
    speed: 0.05,
    show: "entrambi",
    xray: true,
  },
  {
    title: "Il colpo mancato",
    text: "Nella tesi A un colpo manca l'auto e arriva sul cordolo sud di Main Street, vicino a James Tague. Intorno a Z255 James Altgens scatta una fotografia: questa è la vista dal suo posto. Dallo sparo precedente passano 2,25 secondi, appena sotto i 2,3 minimi dell'otturatore, e il banco lo segnala.",
    view: "ev:altgens",
    from: 246,
    to: 256,
    speed: 0.05,
    show: "a",
  },
  {
    title: "Z313, due direzioni",
    text: "È il colpo al capo, visto dalle due postazioni. Nel primo riquadro la tesi A: lo sparo arriva dalla finestra, alle spalle dell'auto. Nel secondo la tesi B: lo sparo arriva dalla staccionata, davanti e a destra.",
    view: "finestra",
    from: 304,
    to: 313,
    speed: 0.05,
    show: "entrambi",
    split: { view: "staccionata", theses: true },
  },
  {
    title: "Il segno sul parabrezza",
    text: "Robert Frazier dell'FBI trovò piombo sulla faccia interna del vetro e crepe su quella esterna, senza fori. I frammenti simulati della tesi A incrinano il vetro all'altezza giusta, ma circa 30 pollici più a destra del segno. È un punto ancora aperto.",
    view: "auto",
    from: 313,
    to: 313,
    speed: 0.05,
    show: "a",
  },
  {
    title: "Che cosa misura il banco",
    text: "La tesi A ottiene 85 su 100, la tesi B 78. L'indice dice quanto una ricostruzione rispetta misure e reperti, non quanto è probabile che sia vera, e nessuna delle due torna su tutto. Le schede sotto la scena mostrano ogni criterio con il suo riferimento.",
    view: "insieme",
    from: 313,
    to: 313,
    speed: 0.25,
    show: "entrambi",
  },
];
