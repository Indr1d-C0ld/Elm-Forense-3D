/**
 * Registro dei reperti fisici usati dal banco, con la fonte di ogni valore.
 * "documentato" = scritto nella fonte citata; "schema" = scelta nostra dove la fonte non dà una misura.
 */
export interface EvidenceItem {
  id: string;
  title: string;
  what: string;
  status: "documentato" | "schema" | "misto";
  source: string;
  url?: string;
  /** come il banco lo usa */
  use: string;
}

const WCR3 = "Rapporto della Commissione Warren, cap. III (sezioni «The Presidential Automobile» e sul proiettile uscito dal collo)";
const WCR3_URL = "https://www.archives.gov/research/jfk/warren-commission-report/chapter-3.html";
const FRAZIER = "Udienze della Commissione Warren, vol. V, deposizione di Robert A. Frazier (FBI)";
const FRAZIER_URL = "https://www.jfk-assassination.net/russ/testimony/frazr2.htm";

const AUT = "Referto d'autopsia (Bethesda, 22 novembre 1963; Humes, Boswell, Finck), CE 387, Appendice IX del Rapporto Warren";
const AUT_URL = "https://www.archives.gov/research/jfk/warren-commission-report/appendix9.html";

const HF = "The Henry Ford, scheda del 1961 Lincoln Continental Presidential Limousine (SS-100-X)";
const HF_URL = "https://www.thehenryford.org/collections/explore/artifact/375708";

export const EVIDENCE: EvidenceItem[] = [
  {
    id: "car",
    title: "Auto: 21 ft di lunghezza, passo 156 in, larghezza 80 in",
    what: "Lincoln Continental 1961 allungata di 3 ½ ft da Hess & Eisenhardt; altezza 5,08 ft; larghezza 80 in più 12 in di pedane. Le misure del museo descrivono l'auto in servizio più tardo e potrebbero differire di poco dal 1963.",
    status: "documentato",
    source: HF,
    url: HF_URL,
    use: "Lunghezza, passo e larghezza dell'auto della scena. Le dimensioni del parabrezza non sono indicate (vedi la voce sul vetro).",
  },
  {
    id: "wsglass",
    title: "Vetro del parabrezza: misure non documentate, grezzo 30 × 66 in",
    what:
      "Nessuna fonte consultata (Rapporto Warren, deposizione di Frazier, scheda del museo, schede tecniche della Continental 1961–63) dà larghezza e altezza del vetro. Un ricambio moderno per le Continental 1961–63 è venduto come «30 × 66 in» di grezzo (il rettangolo da cui si taglia il vetro curvo): il vetro finito è più piccolo in entrambe le direzioni. Frazier descrive un vetro stratificato a due lastre con un sottile strato plastico.",
    status: "schema",
    source: "Inserzione di ricambio per Lincoln Continental 1961–63 (eBay, 297588326769); deposizione di Frazier",
    url: "https://www.ebay.com/itm/297588326769",
    use: "Larghezza 64 in e altezza 24 in lungo l'inclinazione (grezzo meno i bordi). Bordo superiore e linea di cintura fissi: l'altezza dà l'inclinazione (~47° dalla verticale). Intervallo provato 60–66 × 17,4–28 in nell'analisi dello scarto.",
  },
  {
    id: "elmcurve",
    title: "Elm Street: curva doppia, rotta ~212° nel tratto degli spari",
    what: "Asse stradale di Elm Street in OpenStreetMap (vie 143940200, 102686403, 102686354, 9991197): da Houston la strada va verso sud-ovest (~235°), piega a sinistra fino a ~212° e poi a destra fino a ~255° verso il sottopasso. Dealey Plaza è un monumento storico nazionale: la carreggiata è quella del 1963.",
    status: "misto",
    source: "© OpenStreetMap contributors, ODbL; posa sulla curva con le distanze del rilievo FBI a Z225 e Z313",
    url: "https://www.openstreetmap.org/copyright",
    use: "Posizione laterale e rotta dell'auto a ogni fotogramma (corsia 3,1 ft a destra dell'asse OSM); azimut della corda Z225–Z313 per sole e vento (212,5°). Controllo: la finestra ricavata cade a 0,7 ft da quella del banco; le misure del rilievo a Z161, Z207 e Z210 migliorano.",
  },
  {
    id: "osmplaza",
    title: "Piazza da OpenStreetMap: edifici del 1963, strade, staccionata",
    what: "Sagome e altezze degli edifici presenti nel 1963 (deposito, Dal-Tex e isolato, County Records, isolato all'angolo sud-est di Elm e Houston, Old Red, Purse Building), strade, pergole, vasche e staccionata in OSM. Posa: angolo sud-est del deposito sulla volata, rotta della corda 212,5°; l'asse di Elm in OSM cade sulla curva del banco con uno scarto medio di 1,2 ft. Old Red non ha altezza in OSM (schema 80 ft); l'edificio all'angolo sud-est di Elm e Houston non ha nome in OSM.",
    status: "misto",
    source: "© OpenStreetMap contributors, ODbL, dati del 3 dicembre 2026",
    url: "https://www.openstreetmap.org/copyright",
    use: "Ostacoli alla linea di tiro (prismi sulle sagome), attraversamento del deposito dal sesto piano, facciate degli echi nell'acustica, scena 3D.",
  },
  {
    id: "knollhsca",
    title: "Staccionata: punto acustico dell'HSCA, ~8 ft a ovest dell'angolo",
    what: "L'analisi acustica dell'HSCA (Weiss e Aschkenasy) colloca lo sparo dal poggio dietro la staccionata, circa 8 ft (±5) a ovest dell'angolo, a ~30,5 m dal Presidente. La quota della volata (5 ft dal suolo del poggio) è uno schema; il suolo del poggio è quello schematico di terrain.ts. L'analisi acustica è contestata (National Research Council, 1982): qui fissa solo il luogo da provare.",
    status: "misto",
    source: "HSCA, Final Report (parte I B) e vol. VIII (Weiss e Aschkenasy); angolo e tratto della staccionata da OpenStreetMap",
    url: "https://www.archives.gov/research/jfk/select-committee-report/part-1b.html",
    use: "Postazione «staccionata» di tutte le tesi. Prima del 3 dicembre 2026 era un punto cercato a 98 ft dal capo e 43 ft dalla linea della cinepresa: cadeva dentro la pergola, 22 ft davanti alla staccionata. Controllo: il nuovo punto sta a 102 ft dal capo a Z313.",
  },
  {
    id: "taguecurb",
    title: "Segno sul cordolo sud di Main, 23 ft 4 in dal sottopasso",
    what: "Il segno attribuito al colpo che ferì James Tague era sul cordolo sud di Main Street, circa 23 ft 4 in a est del sottopasso (altre fonti: 23 ft 6 in). La faccia est del sottopasso su Main è dove OSM porta Main sotto il ponte; la mezza larghezza di Main (24 ft) è uno schema.",
    status: "misto",
    source: "Rapporto della Commissione Warren, cap. III («The Shot that Missed»: cordolo sud di Main); distanza dal sottopasso da fonti secondarie",
    url: "https://www.archives.gov/research/jfk/warren-commission-report/chapter-3.html",
    use: "Bersaglio dei colpi mirati al cordolo. Prima del 3 dicembre 2026 il punto (s 420, y −20) stava in carreggiata, 70 ft più vicino. Effetto: il volo dalla finestra si allunga e l'intervallo dell'otturatore Z210→Z255 della tesi della Commissione scende a 2,25 s.",
  },
  {
    id: "daltexwindow",
    title: "Dal-Tex: finestra schematica sulla facciata ovest",
    what: "Nessuna fonte dà una finestra di sparo nel Dal-Tex. Schema: facciata ovest (su Houston), 10 ft dall'angolo sud-ovest, 1,5 ft dentro il muro, quota dell'ambiente (24 ft, secondo piano).",
    status: "schema",
    source: "Sagoma del Dal-Tex da OpenStreetMap",
    url: "https://www.openstreetmap.org/copyright",
    use: "Postazione «Dal-Tex». Prima del 3 dicembre 2026 il punto stava 32 ft fuori dall'edificio.",
  },
  {
    id: "seating",
    title: "Posti: Presidente all'estrema destra, strapuntino destro a 6 in dalla porta",
    what: "«Il Presidente sedeva all'estrema destra»; «il bordo destro dello strapuntino in cui sedeva il Governatore è a 6 pollici dalla porta destra»; il Governatore sedeva subito davanti al Presidente; entrambi eretti (busto con corsetto il Presidente, poco spazio per le gambe il Governatore). CE 697.",
    status: "misto",
    source: WCR3,
    url: WCR3_URL,
    use: "Asse dell'auto 2,25 ft a sinistra del punto dorso (schema derivato da «estrema destra»: ~10 in dal pannello porta su un interno di ~74 in); passeggero anteriore 0,5 ft più a sinistra e 2 ft più avanti.",
  },
  {
    id: "headwounds",
    title: "Capo del Presidente: ingresso dietro a destra, grande difetto parietale destro",
    what: "Referto d'autopsia: ferita lacera di 15 × 6 mm nel cuoio capelluto posteriore, ~2,5 cm a destra e poco sopra la protuberanza occipitale esterna, con smussatura interna dell'osso (ingresso); grande difetto di cuoio capelluto e osso a destra, soprattutto parietale ma esteso a temporale e occipitale, ~13 cm. Il riesame HSCA collocò l'ingresso ~10 cm più in alto.",
    status: "misto",
    source: `${AUT}; ${WCR3}`,
    url: AUT_URL,
    use: "Direzioni anatomiche di ingresso e uscita nel sistema della testa (autopsy.ts), con la protuberanza occipitale 10° sotto il centro del capo e il centro del difetto a destra, 10° dietro e 30° in alto (punti di repere stimati). Tre varianti dell'ingresso (parametro entryHigh): 0 = referto; 1 = gruppo HSCA, accettato da Humes in udienza nel 1978 (9,0 cm sopra la protuberanza, 1,8 cm a destra); 2 = Humes al gruppo dell'HSCA il 16 settembre 1977 («a destra e inferiore» alla protuberanza: 2 cm sotto, schema). Coerenza dell'ingresso per ogni postura; asse della rosa dei frammenti.",
  },
  {
    id: "parkland",
    title: "Rapporti di Parkland: grande ferita occipito-parietale destra, nessun ingresso descritto nel capo",
    what: "Appendice VIII del Rapporto Warren: «grande ferita nella regione occipito-parietale destra» (Clark), «del cranio posteriore destro», ossa temporale e occipitale destre mancanti, tessuto cerebellare esposto; piccola ferita penetrante sulla linea mediana del collo, nel terzo inferiore. I medici non girarono il Presidente e non descrissero un ingresso nel capo. La nota di McClelland indica come causa di morte una ferita «della tempia sinistra»: è una menzione isolata, di solito ritenuta un errore.",
    status: "misto",
    source: "Rapporto Warren, Appendice VIII, rapporti medici del Parkland Memorial Hospital",
    url: "https://www.jfk-assassination.net/russ/jfkinfo/app8.htm",
    use: "Variante 3 dell'ingresso nel capo, «lettura di Parkland»: grande ferita come uscita, a destra 50° dietro il piano frontale e 15° in alto; ingresso alla tempia sinistra, 55° davanti e 10° in alto (direzioni: schema).",
  },
  {
    id: "throatperry",
    title: "Ferita alla gola: per Perry un ingresso (22 novembre), poi «l'una o l'altra»",
    what: "Conferenza stampa di Parkland, 22 novembre 1963: piccola ferita «quasi sulla linea mediana», «sotto il pomo d'Adamo»; «c'era una ferita d'ingresso nel collo», il proiettile «sembrava venirgli contro». Davanti alla Commissione (vol. III pp. 366–389): ferita di ~5 mm, circa circolare, bordi «puliti», né frastagliati né a stampo; dal solo aspetto non poteva dire se fosse ingresso o uscita, «poteva essere l'una o l'altra».",
    status: "documentato",
    source: "Trascrizione della conferenza stampa di Parkland; udienze della Commissione Warren, vol. III, deposizione di Malcolm Perry",
    url: "https://www.jfk-assassination.net/russ/testimony/perry_m1.htm",
    use: "Analisi «Ferita al collo come ingresso»: linee di tiro dalle postazioni frontali (staccionata, sottopasso) alla gola fra Z190 e Z225, con ostacoli (parabrezza, cornice, altri occupanti). Gola sulla linea mediana, ~2 in sotto la ferita al dorso (schema).",
  },
  {
    id: "backwound",
    title: "Ferita al dorso: 14 cm sotto la mastoide, 14 cm dall'acromion",
    what: "Referto d'autopsia: ferita ovale di 7 × 4 mm sul dorso superiore destro, appena sopra il margine superiore della scapola, a 14 cm dalla punta dell'acromion destro e 14 cm sotto la punta della mastoide destra. Uscita presunta nel collo anteriore basso, al livello del 3° e 4° anello tracheale; contusione dell'apice della pleura destra. Statura 72 ½ in.",
    status: "misto",
    source: AUT,
    url: AUT_URL,
    use: "Centro del capo 18,5 cm sopra la ferita e linea mediana 5,8 cm a sinistra, con mastoide e acromion in posizioni stimate per quella statura. Corpo del Presidente centrato sulla linea mediana; base del collo larga ~11 in. Criterio: uscita dal collo sulla linea mediana.",
  },
  {
    id: "jumpseat",
    title: "Strapuntino del Governatore: a 6 in dalla porta, 3 in più basso, 8 ½ in davanti al sedile posteriore",
    what: "Thomas J. Kelley (Servizi Segreti): 6 in di spazio fra il bordo destro dello strapuntino destro e la porta; 8 ½ in fra lo schienale dello strapuntino e il bordo anteriore del sedile posteriore; strapuntino 3 in più basso del sedile posteriore, che era nella posizione più bassa (si alzava di 10 ½ in). Larghezza 20,5 in e profondità 22 in dal disegno di carrozzeria Hess & Eisenhardt, letto da terzi.",
    status: "misto",
    source: "Udienze della Commissione Warren, vol. V pp. 131–132, deposizione di Thomas J. Kelley; disegno Hess & Eisenhardt (seconda mano)",
    url: "https://www.jfk-assassination.net/russ/testimony/kelley1.htm",
    use: "Strapuntino da 10,9 a 31,4 in a destra dell'asse dell'auto (interno ~74,8 in, schema); con il bacino a ±7 in, linea mediana del Governatore fra 17,9 e 24,4 in. Criterio «Governatore seduto sullo strapuntino». Posizione ristimata a 18 in. Lungo l'auto: dorsi a 27,6 in (sedile posteriore ~18 in, non documentato, + 8 ½ + 1), criterio con fascia 25,5–30,5 in. Ferita del Governatore 6 in più bassa: 3 in di sedile + ~3 in perché più in basso sul corpo (quinta costola).",
  },
  {
    id: "hscaposition",
    title: "Posizione relativa dei due uomini secondo l'HSCA",
    what: "HSCA, vol. VI, analisi della traiettoria (Zapruder 182–207, foto Croft e Betzner, coppie stereo e analisi Itek): strapuntino a poco meno di 15 cm dalla porta; Governatore 10,2–20,3 cm a sinistra di una linea in avanti dal Presidente, spalle contro lo schienale, busto girato a destra di 30° o poco più; ~60 cm dalla ferita al collo del Presidente a quella al dorso del Governatore; ferita del Presidente 22,5 cm più alta rispetto all'auto (14,5 cm di anatomia, ferita del Governatore 18 cm sotto la prima vertebra toracica; 8 cm perché il Presidente sedeva più in alto); pendenza 22° rispetto all'auto, 25° rispetto all'orizzontale; direzione 19,7° da destra a sinistra rispetto all'auto (linea tracciata a 12,7°). Ingresso nel capo 9,0 cm sopra la protuberanza occipitale e 1,8 cm a destra.",
    status: "documentato",
    source: "House Select Committee on Assassinations, vol. VI, «The Trajectory Analysis»",
    url: "https://www.jfk-assassination.net/russ/infojfk/jfk6/traj.htm",
    use: "Busto del Governatore girato di 30°; criterio «Posizione relativa dei due uomini (HSCA)» su spostamento laterale, distanza e dislivello fra le ferite; variante «ingresso alto» del capo con le misure HSCA.",
  },
  {
    id: "connallytestimony",
    title: "Il Governatore nella sua deposizione: rivolto un po' a sinistra del centro",
    what: "Al primo colpo si girò a destra per guardare indietro sopra la spalla destra; non vide il Presidente e stava tornando a girarsi per guardare sopra la spalla sinistra, ma fu colpito quando era all'incirca rivolto in avanti, «un po' a sinistra del centro». Sedile posteriore «circa 6 pollici» più alto degli strapuntini, probabilmente sollevato.",
    status: "documentato",
    source: "Udienze della Commissione Warren, vol. IV pp. 129–146, deposizione di John B. Connally",
    url: "https://www.jfk-assassination.net/russ/testimony/conn_j.htm",
    use: "Variante «Secondo Connally» nel banco: busto 5° a sinistra, ferita 9 in più bassa di quella del Presidente (6 in di sedile + 3 di anatomia). Kelley e l'HSCA danno invece 3 in / 8 cm di sedile, con il sedile posteriore abbassato.",
  },
  {
    id: "connallypose",
    title: "Postura del Governatore al colpo al dorso",
    what: "Frazier: fra Z207 e Z225 il Governatore era in posizione per ricevere le ferite; nella ricostruzione il suo sostituto «girato leggermente a destra». I 25° furono misurati «da seduto eretto»; la Commissione spiega la differenza con la traiettoria con una deviazione sulla quinta costola o un'inclinazione all'indietro. Foro sul dorso della giacca a 7 ¼ in a destra della mediana.",
    status: "misto",
    source: WCR3,
    url: WCR3_URL,
    use: "Postura e posizione stimate insieme, con l'auto sulla curva vera di Elm e dentro lo strapuntino, per entrambe le tesi: busto 20° a destra, 5° all'indietro; ferita 0,15 ft a sinistra del dorso del Presidente, linea mediana 18 in a destra dell'asse dell'auto.",
  },
  {
    id: "wristthigh",
    title: "Polso destro e coscia sinistra del Governatore",
    what: "Polso: ingresso sul dorso dell'avambraccio ~2 in sopra l'articolazione, lato del pollice; uscita sul palmo ¾ in sopra la piega; dal dorso al palmo, con frammenti di metallo sull'osso. Coscia: puntura di 1 cm, 5–6 in sopra il ginocchio sinistro, poco danno: colpo tangente o proiettile «a bassa velocità» fermato dopo la pelle. Prove dell'esercito: un proiettile intatto perde ~400 ft/s nel torace del Governatore; il polso sarebbe stato più devastato a ~1500 ft/s, quindi il proiettile imbardava già fra i due uomini e perse più di 400 ft/s nel torace.",
    status: "misto",
    source: WCR3,
    url: WCR3_URL,
    use: "Imbardata dopo un corpo (il proiettile ondeggia: ~11° all'ingresso nel Governatore, contro i ~20° suggeriti dal foro della giacca); perdita di velocità nel torace, con il colpo radente sulla quinta costola tarato sulle capre; polso collocato sul tragitto (posizione non documentata: dedotta e controllata con la distanza dalla spalla); postura delle gambe e deviazione sull'osso del polso dedotte perché il tragitto entri nella coscia sinistra 5–6 in sopra il ginocchio; velocità all'arrivo sulla coscia.",
  },
  {
    id: "ce399",
    title: "Proiettile della barella: 158,6 grani, poco deformato",
    what: "Un proiettile intero pesava 160–161 grani; quello trovato sulla barella 158,6. Il proiettile delle prove che attraversò carne animale risultò più appiattito di quello che presumibilmente colpì la costola del Governatore.",
    status: "documentato",
    source: WCR3,
    url: WCR3_URL,
    use: "Vincolo sulla deformazione sull'osso: un assorbimento d'energia molto alto sul polso implicherebbe una deformazione forte, non documentata.",
  },
  {
    id: "neckpath",
    title: "Collo del Presidente: tragitto di ~5 ½ in",
    what: "Ingresso alla base del retro del collo, leggermente a destra della colonna; le prove simularono il collo con ~5 ½ in (13,5–14,5 cm) di materiale, «la distanza percorsa dal proiettile»; uscita nella zona del nodo della cravatta.",
    status: "documentato",
    source: WCR3,
    url: WCR3_URL,
    use: "Volume «torace alto» ridotto perché il tragitto sia ~6 in; taratura del Cd stabile (0,26) sull'uscita a 1772–1779 ft/s.",
  },
  {
    id: "connally",
    title: "Torace del Governatore: declinazione di 25°",
    what: "Il proiettile attraversò il torace in discesa, fratturando la quinta costola, e uscì sotto il capezzolo destro; il dottor Shaw misurò col calibro 25° dall'ingresso sul dorso all'uscita. Ferite anche al polso destro e alla coscia sinistra, 5–6 in sopra il ginocchio.",
    status: "documentato",
    source: WCR3,
    url: WCR3_URL,
    use: "Criteri sul colpo al dorso: declinazione rispetto al corpo (~25° da seduto eretto), ingresso 7 ¼ in a destra della mediana (foro della giacca), uscita sotto il capezzolo destro, poi polso e coscia.",
  },
  {
    id: "nose",
    title: "Frammento di punta, 44,6 grani",
    what: "Trovato sul sedile anteriore, accanto all'autista. Porzione di punta di un proiettile.",
    status: "documentato",
    source: WCR3,
    url: WCR3_URL,
    use: "Massa del frammento grande; zona d'arrivo «sedile anteriore, lato autista» nel confronto con la frammentazione simulata.",
  },
  {
    id: "base",
    title: "Frammento di base, 21,0 grani",
    what: "Trovato lungo il lato destro del sedile anteriore. Porzione di base di un proiettile.",
    status: "documentato",
    source: WCR3,
    url: WCR3_URL,
    use: "Massa del secondo frammento grande (44,6 + 21,0 = 65,6 grani in tutto); zona d'arrivo «sedile anteriore, lato destro».",
  },
  {
    id: "jumpseatlead",
    title: "Tre particelle di piombo, 0,7–0,9 grani",
    what: "Sul tappeto sotto lo strapuntino sinistro (CE 840).",
    status: "documentato",
    source: WCR3,
    url: WCR3_URL,
    use: "Mostrato come riferimento; la simulazione non segue particelle sotto 1 grano.",
  },
  {
    id: "windshield",
    title: "Parabrezza: piombo all'interno, crepe a stella all'esterno, nessun foro",
    what:
      "Residuo di piombo sulla faccia interna, «13 ½ pollici dal bordo superiore, 23 pollici dal lato sinistro, cioè dal lato guida», proprio davanti a un piccolo schema di crepe a stella nello strato esterno. Strato interno integro, nessuna penetrazione: colpito dall'interno. Foto CE 350 e 351, residuo CE 841.",
    status: "documentato",
    source: `${FRAZIER}; ${WCR3}`,
    url: FRAZIER_URL,
    use: "Posizione del segno sul vetro (misurata dal bordo superiore e dal bordo sinistro, sul vetro del modello: 64 × 24 in, stima dal grezzo); tipo di danno «incrina senza forare».",
  },
  {
    id: "dent",
    title: "Ammaccatura della cornice cromata",
    what:
      "Una sola ammaccatura nella striscia cromata sopra il parabrezza, colpita dalla faccia interna, da un frammento a «velocità piuttosto alta» e non da un proiettile intero. Il Rapporto la colloca «a sinistra del supporto dello specchietto»; Frazier, descrivendo la sua foto CE 349, «appena a destra» del supporto: la differenza può dipendere dal punto di ripresa. Incertezza se fosse già presente prima.",
    status: "misto",
    source: `${WCR3}; ${FRAZIER}`,
    url: FRAZIER_URL,
    use: "Lato dell'auto dal Rapporto (sinistra), distanza non indicata: schema −2 in. Reperto incerto nel criterio.",
  },
  {
    id: "neckexit",
    title: "Velocità all'uscita dal collo: 1772–1779 ft/s",
    what:
      "Stima della Commissione per il proiettile uscito, dopo un canale fasciale, dal terzo inferiore anteriore del collo. A quella velocità, secondo Frazier, avrebbe forato il parabrezza (foro da 3/8 a 1 pollice con crepe radiali) o strappato la cornice.",
    status: "documentato",
    source: `${WCR3}; ${FRAZIER}`,
    url: WCR3_URL,
    use: "Taratura del modello terminale: velocità d'uscita del colpo al dorso dal primo corpo.",
  },
  {
    id: "wholebullet",
    title: "Proiettile intero: 160–161 grani",
    what: "Peso di un proiettile intero di questo tipo; il proiettile trovato sulla barella pesava 158,6 grani.",
    status: "documentato",
    source: WCR3,
    url: WCR3_URL,
    use: "Massa del proiettile nel modello (160 grani).",
  },
];

export const EVIDENCE_REF = {
  noseGrains: 44.6,
  baseGrains: 21.0,
  neckExitLo: 1772,
  neckExitHi: 1779,
};
