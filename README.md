# Elm-Forense-3D

**Sala di ricostruzione forense di Dealey Plaza, 22 novembre 1963.** Una piattaforma 3D nel browser per esplorare l'evento in prima persona, ricreare qualunque ipotesi di sparo e misurare, criterio per criterio, quanto ogni simulazione si discosta dai rilievi e dai reperti documentati.

Il banco non dichiara un colpevole. Mette due tesi (o qualunque postazione tu scelga) davanti agli stessi vincoli pubblicati e dice dove reggono e dove no.

![Vista dalla finestra del sesto piano del deposito di libri a Z313](app/docs/copertina.png)

**Online:** <https://timrouter.dns.army/elm-forense-3d/> · in inglese: <https://timrouter.dns.army/elm-forense-3d/en/> · serve un browser con WebGL (Chrome, Firefox, Edge su desktop).

## Cosa fa

- **Scena 3D esplorabile** (Babylon.js): prima persona con collisioni, orbita libera e camere sui punti di vista documentati (finestra del sesto piano, mirino 4×, Zapruder, staccionata, dietro l'auto, testimoni, segui il proiettile). Sole calcolato per Dallas all'ora dell'evento, ombre a cascata, PBR, profondità di campo, modalità «pellicola 1963».
- **Traiettorie esterne**: integrazione RK4 con resistenza dell'aria tarata sui dati FBI (2160 → 1904 ft/s a 180 ft) e vento; la piazza è costruita dai numeri del rilievo FBI del 1964, e l'auto segue la curva vera di Elm Street presa da OpenStreetMap e posata sul rilievo.
- **Studio balistico**: per ogni colpo velocità, energia, caduta, deriva, anticipo e stabilità; lo stesso colpo rifatto con sei armi (Carcano, Mauser 7,65, M1 Garand, Winchester 94, AR-15, Remington XP-100); probabilità di colpire con l'errore dei tiratori esperti del 1964, disegnata anche nella scena; fascia d'incertezza su 200 varianti. In fondo il banco si confronta con le prove di tiro del 1963–1964 e dice dove non torna.
- **Piazza reale**: edifici del 1963, strade, prati, pergole, vasche, staccionata e Triple Underpass da OpenStreetMap, con texture fotografiche CC0 di Poly Haven. Le stesse sagome danno le ostruzioni del calcolo e le facciate degli echi; staccionata (punto acustico dell'HSCA), cordolo di Tague e postazione Dal-Tex stanno sulla piazza vera.
- **L'evento intero**: la barra del tempo segue il corteo da Main, lungo Houston e su Elm fino al sottopasso, tarata sugli istanti dei filmati (svolta su Houston ~31 s e su Elm ~17,7 s prima del colpo al capo).
- **Filmati e foto come camere**: Nix, Muchmore, Bronson, Hughes, Dorman, Tina Towner, Altgens, Moorman, Willis, Betzner e Croft, ciascuno nella sua posizione, con la focale del suo obiettivo e gli istanti sincronizzati con il filmato Zapruder. Ogni camera dichiara se la posizione è documentata, ricavata da un ricercatore o stimata, e cita la fonte. Le immagini originali non sono incluse: si vede la ricostruzione da quel punto.
- **Il filmato originale accanto alla scena**: apri la tua copia ufficiale del filmato Zapruder (gli Archivi Nazionali lasciano scaricarla per studio) o di Nix, Muchmore, Bronson, Hughes, Towner e Dorman, segna uno o due istanti e il video segue riproduzione, rallentatore e barra del tempo, accanto o sovrapposto alla scena. Il file resta sul tuo computer: il sito non lo riceve e non lo distribuisce.
- **Visita guidata**: dieci tappe, dall'arrivo del corteo su Main al segno sul parabrezza, con l'inquadratura e il tratto di filmato giusti per ognuna. Alla fine tesi e impostazioni di prima tornano al loro posto.
- **Misura**: distanza, dislivello, angoli e linea di vista fra due punti qualunque, scelti da un elenco o toccando la scena. Dice se la linea è libera o che cosa la ferma: a Z217, per esempio, fra Zapruder e il Presidente c'è il cartello Stemmons.
- **Link che riapre tutto**: «Copia il link» mette nell'indirizzo tesi, parametri, istante e inquadratura. Chi lo apre vede la stessa scena, e la sua ricostruzione salvata non si tocca finché non lo decide.
- **Italiano e inglese**: tutta l'applicazione, visita guidata e rapporto PDF compresi. Un link creato in una lingua si apre anche nell'altra.
- **Rapporto PDF**: valutazione delle due tesi, criteri uno per uno, balistica esterna, balistica sui corpi, parametri cambiati e fonti cliccabili, con l'immagine della scena e il link per riaprirla.
- **Vista affiancata**: due inquadrature dello stesso istante, per esempio la finestra e la cinepresa di Zapruder, oppure la stessa inquadratura con una tesi per parte.
- **Scena in primo piano**: riempie lo schermo appena si apre e passa a schermo intero con un tasto (F). La barra del tempo sta sotto la scena, con gli spari e i momenti dell'evento segnati; tutto il resto è raccolto nel pannello «Opzioni». Le schede di valutazione mostrano subito ciò che non torna e aprono il resto a richiesta.
- **Anche dal telefono**: un dito ruota o guarda intorno, due dita ingrandiscono, una leva sullo schermo fa camminare in prima persona.
- **Leggera e adattabile**: si apre subito e scarica il motore 3D in sottofondo, disegna solo quando qualcosa cambia, ha tre livelli di grafica con scelta automatica.
- **Modelli costruiti in Blender** da script Python (`app/blender/`): l'auto presidenziale SS-100-X sulle misure del banco (calandra, fasce bianche, portiere, sedili trapuntati), l'auto di scorta, le moto della polizia, gli alberi con il fogliame, i lampioni e le facciate. Pubblico, agenti, occupanti e fotografi sono figure umane generate con [MakeHuman/MPFB](https://static.makehumancommunity.org/mpfb.html) (risorse CC0): volti generici, nessuna persona reale è ritratta.
- **Balistica sui corpi**: volumi anatomici per ogni occupante dell'auto e la quinta costola del Governatore, tratti attraversati, perdita di velocità, imbardata, deformazione sull'osso, primo corpo colpito. Segue il colpo al dorso attraverso Presidente e Governatore fino a polso e coscia.
- **Colpo alla testa**: postura della testa, ingresso e uscita anatomici, rosa dei frammenti, effetti su parabrezza e cornice cromata, rimbalzi, confronto con il segno misurato da Frazier e con i frammenti trovati sul sedile anteriore.
- **Esplora qualunque postazione**: una griglia di punti di sparo, con ostacoli degli edifici, valutata per compatibilità con le ferite e i reperti.
- **Testimoni e acustica**: cono di Mach, echi sugli edifici, effetto di precedenza, ascolto in cuffia (HRTF) dal punto di ogni testimone, mappa acustica della piazza.
- **Rating**: ogni criterio misura lo scarto in unità d'incertezza (dentro, bordo, fuori); un indice 0–100 e un Monte Carlo dicono quanto la tesi resiste alle incertezze.
- **Registro dei reperti**: ogni valore usato porta la sua fonte e lo stato *documentato*, *misto* o *schema* (scelta nostra dove la fonte non dà una misura).

![Frammenti del colpo alla testa e retroproiezione dalla traccia sul parabrezza](app/docs/parabrezza.png)

| | |
|---|---|
| ![Scheda Balistica: colpo in esame, traiettorie a confronto e tavola di tiro](app/docs/balistica-esterna.png) | ![I cerchi con metà e nove decimi dei colpi, disegnati sul bersaglio](app/docs/cerchi-colpi.png) |
| ![La vista ricostruita dalla posizione di Altgens a Z255](app/docs/camera-altgens.png) | ![Pubblico, moto e auto di scorta dal piedistallo di Zapruder](app/docs/pubblico-zapruder.png) |
| ![La piazza da OpenStreetMap](app/docs/piazza-osm.png) | ![L'auto presidenziale nella scena](app/docs/ss100x-scena.png) |
| ![Gli occupanti dell'auto](app/docs/persone-blender.png) | ![Il filmato aperto dal proprio computer, sincronizzato con la scena (qui un video di prova numerato)](app/docs/filmato-sincronizzato.png) |
| ![Moto della polizia e auto di scorta](app/docs/veicoli-blender.png) | ![Occupanti visti da dietro](app/docs/occupanti-dietro.png) |
| ![Balistica sui corpi](app/docs/balistica-terminale.png) | ![Frammenti](app/docs/frammenti.png) |
| ![Postura della testa](app/docs/testa-postura.png) | ![Esplorazione delle postazioni](app/docs/esplora-postazioni.png) |
| ![La pagina con il pannello delle opzioni aperto](app/docs/interfaccia.png) | <img src="app/docs/telefono.png" alt="Prima persona sul telefono, con la leva per camminare" width="260"> |
| ![Z313 visto dalla finestra con la tesi A e dalla staccionata con la tesi B](app/docs/affiancata.png) | ![Una tappa della visita guidata](app/docs/visita.png) |
| ![Le prime due pagine del rapporto PDF](app/docs/rapporto.png) | ![Una ricostruzione aperta da un link](app/docs/link.png) |
| ![Misura da Zapruder al Presidente a Z217, fermata dal cartello Stemmons](app/docs/misura.png) | ![Vista dal piedistallo di Zapruder a Z217, con il cartello davanti all'auto](app/docs/cartello-z217.png) |
| ![Mappa acustica](app/docs/mappa-acustica.png) | ![Inquadrature](app/docs/inquadrature-realismo.png) |

## Cosa dice oggi il banco

Con i valori predefiniti, la tesi della Commissione (tre colpi dalla finestra sud-est del sesto piano) ottiene un indice di aderenza di 85, contro 78 per un colpo alla testa dalla staccionata. Restano aperti alcuni punti precisi, dichiarati nel banco e nel [README tecnico](app/README.md):

- **la traccia di piombo sul parabrezza**: i frammenti simulati incrinano il vetro all'altezza giusta (13,4 in dall'alto contro 13,5), ma ~30 in più a destra del segno di Frazier, con qualunque misura plausibile del vetro;
- **l'otturatore fra Z210 e Z255**: con il segno di Tague nel punto documentato (cordolo sud di Main, 23 ft 4 in dal sottopasso) il colpo mancato vola più a lungo, e fra i due spari restano 2,25 s contro un minimo di 2,3 s; con il colpo mancato a Z257 (variante selezionabile) l'intervallo è 2,36 s e l'indice 88;
- **la ferita alla coscia del Governatore**: il percorso arriva nel punto documentato, ma a ~1000 ft/s, contro i 118–138 ft/s compatibili con una puntura che si ferma subito dopo la pelle.

## Avvio in locale

Serve Node.js 22.18 o successivo (`selfcheck` esegue direttamente i sorgenti TypeScript).

```bash
cd app
npm install
npm run dev        # http://127.0.0.1:5317
npm test           # controlli con asserzioni: rilievo, indici, piazza, misura, contorni, modelli 3D, visi, filmati, visita, balistica, inglese
npm run selfcheck  # stampa il dettaglio dei numeri del modello
npm run build      # build statica in app/dist/
LINGUA=en npx vite build   # versione inglese in app/dist/en/ (dopo quella italiana)
```

Per condividere il proprio lavoro c'è «Copia il link», sotto la scena. Per aprire una vista precisa bastano i parametri nell'indirizzo: `?cam=finestra&frame=313`, `?cam=auto&frame=313&frammenti=1&retta=1`, `?tab=testimoni`, `?esplora=1`, `?visita=1` (tutti i parametri nel [README tecnico](app/README.md)).

## Struttura

| Percorso | Contenuto |
|---|---|
| `app/src/forense/` | modello: traiettorie, corpi, frammenti, testa, acustica, valutazione, reperti, analisi |
| `app/lang/` | dizionario inglese e modulo che traduce i sorgenti durante la build |
| `app/src/scene/` | scena Babylon.js: piazza OSM, auto, persone, sole, camere, caricamento dei modelli |
| `app/blender/` | script Blender (eseguiti senza interfaccia) che costruiscono auto, persone, veicoli, alberi e dettagli |
| `app/public/models/`, `app/public/tex/` | modelli esportati dagli script Blender; texture CC0 di Poly Haven |
| `app/test/` | controlli automatici (`npm test`), eseguiti anche prima di ogni pubblicazione |
| `app/scripts/` | controlli numerici, screenshot, generatore della piazza da OpenStreetMap |
| `app/src/ui/` | pannelli React: valutazione, banco, testimoni, postazioni |
| `app/docs/` | immagini |
| `deploy/` | build e pubblicazione sul server (Apache, sito statico) |
| `ANALISI.md`, `work/` | analisi tecnica di JFK Reloaded 1.1 (2004) e strumenti di lettura dei suoi archivi |

## Origini

- **Elm Forense**: il banco di traiettoria di partenza, generato con Grok (`elm.zip`): modello balistico, tesi e vincoli pubblicati. È stato integrato e ampliato.
- **JFK Reloaded 1.1** (Traffic Management, 2004): il motore è stato studiato con Ghidra e radare2 solo per leggerne le costanti fisiche, ricostruite in `engine2004.ts` per un confronto numerico. Il repository **non contiene né ridistribuisce** eseguibili, modelli, texture o altri asset del gioco.

## Fonti principali

- [Rapporto della Commissione Warren, cap. III](https://www.archives.gov/research/jfk/warren-commission-report/chapter-3.html) (National Archives)
- [Deposizione di Robert A. Frazier, FBI](https://www.jfk-assassination.net/russ/testimony/frazr2.htm), udienze della Commissione Warren, vol. V
- [Deposizione di Alfred G. Olivier, Edgewood Arsenal](https://www.jfk-assassination.net/russ/testimony/olivier.htm), vol. V: velocità in volo e prove su gelatina, carne e osso
- [Deposizione di Ronald Simmons, Ballistic Research Laboratory](https://www.jfk-assassination.net/russ/testimony/simmons.htm), vol. III: dispersione dell'arma C2766 ed errore dei tiratori
- Larry M. Sturdivan, udienze dell'HSCA, vol. I: comportamento del proiettile nella gelatina e nell'osso
- [The Henry Ford, 1961 Lincoln Continental Presidential Limousine (SS-100-X)](https://www.thehenryford.org/collections/explore/artifact/375708)
- [HSCA, Final Report](https://www.archives.gov/research/jfk/select-committee-report/part-1b.html) e vol. VI (gruppo fotografico, analisi della traiettoria)
- [Deposizione di Lyndal L. Shaneyfelt, FBI](https://www.jfk-assassination.net/russ/testimony/shaneyf2.htm), vol. V: filmati Nix e Muchmore, rilievo
- Dale K. Myers, [*Secrets of a Homicide*](https://jfkfiles.com/jfk/html/acoustics_9.htm): posizioni e sincronie dei filmati (ricercatore, dichiarato come tale)

- Tracciato di Elm Street, edifici e strade della piazza: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL
- Texture: [Poly Haven](https://polyhaven.com), CC0
- Figure umane: [MakeHuman](https://static.makehumancommunity.org/) e la sua estensione per Blender MPFB, risorse di sistema CC0
- Filmato Zapruder: [come averne una copia dagli Archivi Nazionali](https://www.archives.gov/research/jfk/faqs#zapruder-film); i diritti sono del [Sixth Floor Museum](https://emuseum.jfk.org/), come per il filmato Nix. Nessun filmato è incluso in questo repository.

L'elenco completo, valore per valore, è nel registro dei reperti (`app/src/forense/evidence.ts`) e nella scheda «Valutazione» dell'applicazione.

## Limiti

È un modello, non una perizia. Per le armi diverse dal Carcano alcuni dati vengono da cataloghi o schede e non da fonti primarie: la scheda «Balistica» li segna come ipotesi, e il loro passaggio nei corpi è indicativo. I corpi del calcolo sono volumi semplici, non anatomie (le figure modellate li vestono soltanto); auto, persone ed edifici da Blender sono proporzioni generiche, non rilievi; alcune misure non sono documentate (dimensioni del parabrezza, posizioni esatte sui sedili, direzioni anatomiche nel cranio) e sono marcate come *schema* nel banco, con un intervallo provato nell'analisi di sensibilità. Il dettaglio è nella sezione «Limiti dichiarati» del [README tecnico](app/README.md).

## Licenza

[GNU General Public License v3.0 o successiva](LICENSE). Le fonti citate restano dei rispettivi autori.
