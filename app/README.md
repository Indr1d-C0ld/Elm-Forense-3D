# Elm Forense 3D

Sala di ricostruzione forense di Dealey Plaza (22 novembre 1963). Unisce:

- il **banco di traiettoria Elm Forense**, il progetto di partenza generato con Grok (`../elm.zip`): modello balistico, tesi e vincoli pubblicati;
- una **scena 3D esplorabile** in Babylon.js, con camere libere e camere sui punti di vista documentati;
- la **valutazione** di ogni simulazione: quanto si discosta dai dati reali e se la tesi regge alle incertezze;
- la **balistica sui modelli 3D dei corpi**, la meccanica d'analisi tratta dal gioco del 2004 e rifatta con volumi propri: entrate, uscite, tratti attraversati, primo corpo colpito;
- il **confronto con il motore di JFK Reloaded 1.1**, ricostruito dalle costanti lette nell'eseguibile con Ghidra (vedi `../ANALISI.md`).

Non usa né ridistribuisce asset del gioco del 2004. La piazza è costruita dai numeri del rilievo FBI del 1964 e dalle misure pubblicate, e gli elementi senza misura sono dichiarati come schema.

## Avvio

```bash
cd app
npm install
npm run dev        # http://127.0.0.1:5317
npm run selfcheck  # controlli numerici da riga di comando
npm run build      # build statica in dist/
LINGUA=en npx vite build   # versione inglese in dist/en/, dopo quella italiana
```

## Perché Babylon.js

È un motore da videogioco completo che gira nel browser e in TypeScript. Il modello balistico di Elm Forense si usa così com'è, senza riscriverlo. Babylon offre già:
- camera in prima persona con collisioni e gravità;
- ombre a cascata;
- cielo fisico, con il sole calcolato per Dallas all'ora scelta;
- PBR;
- post-processing: profondità di campo, grana, vignettatura, curve colore;
- screenshot in alta risoluzione.

Se servirà il fotorealismo, la scena può essere esportata in glTF e portata in Unreal Engine 5 o Godot 4. Il modello di calcolo resta lo stesso.

## Struttura

| File | Ruolo |
|---|---|
| `src/forense/model.ts` | modello di Elm Forense, esteso ad altre armi e ad altre misure della resistenza dell'aria |
| `src/forense/armi.ts` | sei armi con proiettile, velocità, coefficiente balistico, passo e fonte; legge di resistenza G1; stabilità |
| `src/forense/balistica.ts` | tavole di tiro, probabilità di colpire, incertezze, confronto con le prove del 1963–1964 |
| `src/ui/BallisticsPanel.tsx` | scheda «Balistica» |
| `lang/`, `src/lang.ts`, `src/forense/nomi.ts` | traduzione in inglese durante la build, lingua corrente, nomi mostrati al posto di quelli interni |
| `src/forense/engine2004.ts` | fisica del proiettile di JFK Reloaded 1.1, ricostruita con Ghidra |
| `src/forense/rating.ts` | indici di realismo e di aderenza, e confronto con il 2004 |
| `src/forense/body.ts` | volumi degli occupanti e attraversamento dei corpi nel riferimento dell'auto |
| `src/forense/montecarlo.ts`, `mc.worker.ts` | robustezza delle tesi su varianti dell'ambiente, calcolata in un Web Worker |
| `src/forense/piazza.ts` | sagome della piazza (terreno, pergole, staccionata, sottopasso, quercia, cartello), usate sia dalla scena sia dalla misura |
| `src/forense/misura.ts`, `src/ui/MeasurePanel.tsx` | misura fra punti scelti: distanze, angoli, linea di vista; pannello «Misura» |
| `src/scene/plaza3d.ts` | scena Babylon: terreno, edifici, quercia, corteo, traiettorie, camere |
| `src/scene/sun.ts` | posizione del sole (algoritmo NOAA) il 22/11/1963 a Dallas |
| `src/ui/Viewport.tsx` | palco: viste, scena, pannello «Opzioni», schermo intero |
| `src/ui/Timeline.tsx` | barra del tempo sotto la scena, con spari e momenti segnati |
| `src/ui/Tour.tsx`, `src/forense/tour.ts` | visita guidata: striscia dei comandi; tappe, testi e inquadrature |
| `src/ui/ShareBar.tsx`, `src/forense/share.ts` | link che riapre tutto: pulsanti e avvisi; codifica, lettura e controllo dei valori |
| `src/forense/report.ts`, `pdf.ts`, `pdfwidths.ts` | rapporto PDF: impaginazione, scrittore di PDF, larghezze dei caratteri standard |
| `src/forense/fields.ts` | campi modificabili con etichetta e unità, usati da banco, link e rapporto |
| `src/ui/controls.tsx` | gruppi, interruttori, cursori e leva per camminare col dito |
| `src/ui/RatingPanel.tsx` | schede di valutazione |
| `src/App.tsx` | pagina: stato, schede, banco originale |

### Coordinate

Il banco lavora in piedi: `s` corre lungo Elm dalla stazione C, `y` punta verso il knoll, `z` verso l'alto. Visto dall'alto, `y` sta a destra di `s`. Per non ottenere la piazza specchiata, la conversione nel mondo di Babylon (sinistrorso, con y in alto) è `x = s, y = z, z = −y`.

### Curva di Elm Street

`src/forense/elmcurve.ts`. Fino al 2 dicembre 2026 il banco trattava Elm come una retta: la corda fra le posizioni dell'auto a Z225 e Z313, ricavate dal rilievo FBI. La strada vera è una curva doppia. Lascia Houston verso sud-ovest (rotta ~235°), piega a sinistra fino a ~212° nel tratto degli spari, poi a destra fino a ~255° verso il sottopasso.

- **Fonte del tracciato**: asse stradale di Elm Street in [OpenStreetMap](https://www.openstreetmap.org/copyright) (© OpenStreetMap contributors, ODbL), vie 143940200, 102686403, 102686354 e 9991197. Dealey Plaza è un monumento storico nazionale e la carreggiata è quella del 1963.
- **Posa sul rilievo**: le due misure del rilievo (distanze e angoli dalla finestra a Z225 e Z313) fissano la corsia sulla curva, 3,1 ft a destra dell'asse OSM. Controllo: la finestra (angolo SE del deposito in OSM, 5 ft verso ovest) cade a 0,7 ft da quella che il banco ricava con la strada dritta.
- **Controlli indipendenti**: le misure del rilievo non usate per tarare il banco migliorano tutte.

| Controllo | Misura | Retta | Curva |
|---|---|---|---|
| Distanza a Z161 | 137,4 ft | 135,62 | **136,98** |
| Angolo a Z161 | 26,967° | 27,419 | **27,125** |
| Distanza a Z207 | 174,9 ft | 174,09 | 174,15 |
| Angolo a Z210 | 21,567° | 21,583 | 21,578 |

- **Nel modello**: due sistemi di riferimento (`model.ts`). Corpi, parabrezza e abitacolo stanno nel sistema dell'auto, che procede lungo +s come prima. I bersagli dei colpi, i testimoni e la scena stanno nella piazza, dove l'auto è spostata di lato e ruotata della rotta della curva. I percorsi dei proiettili passano dalla piazza all'auto istante per istante (`approach` in `body.ts`). La curva si spegne nel banco con «Curva di Elm» = 0.
- **Rotta dell'auto rispetto alla retta**: ~11° a destra a Z161, ~6° a Z210, ~3° a Z225, ~2° a Z313. Lo scarto laterale è ~8 ft a Z161 e meno di 1 ft fra Z210 e Z313.
- **Azimut di Elm**: la corda Z225–Z313 ha rotta 212,5°, non 240° come nel valore precedente. L'azimut orienta sole, ombre e vento; il vento sul colpo mancato passa da 2,1 a 4,6 MOA. Chi aveva salvato 240° nel browser viene portato al nuovo valore.
- **Scena 3D**: Elm, marciapiedi, corsie, lampioni, pubblico lungo Elm e terreno ai lati seguono la curva. L'auto, i corpi, le ferite e i frammenti sono posati sulla curva con la rotta della corsia. Il resto della piazza (Houston, Main, edifici, staccionata, pergola) resta uno schema nel sistema del banco.

Effetti principali (tesi A):

| | Retta | Curva |
|---|---|---|
| Indice tesi A / tesi B | 85 / 77 | **82 / 75** |
| Ingresso nel dorso del Governatore, a destra della linea mediana (giacca: 7 ¼ in) | 4,4 in | 1,5 in |
| Perdita di velocità nel torace del Governatore (prove: ~400 ft/s) | 373 ft/s | 430 ft/s |
| Deviazione dedotta sull'osso del polso per arrivare alla coscia | ~24° | ~14° |
| Scarto di direzione dei frammenti verso la traccia sul parabrezza | 22,0° | 19,9° |

Questi effetti sono calcolati con la postura del Governatore stimata sulla retta. La postura ristimata con la curva riporta gli indici a 85 e 77: vedi «Postura del Governatore».

**Lettura**: a Z210 l'auto è ruotata di ~6° verso destra rispetto alla retta, quindi il proiettile dal deposito attraversa l'abitacolo un po' più da destra verso sinistra. Con la postura del Governatore stimata sulla retta (busto 15° a destra, 5° indietro) il proiettile entra nel dorso più vicino alla linea mediana. Per tornare ai 7 ¼ in della giacca servirebbe un Governatore più girato, oppure seduto ~5 in più a sinistra (la larghezza dello strapuntino è uno schema). Polso e coscia diventano invece più facili, e la direzione dei frammenti verso il parabrezza migliora di 2°.

## Resa grafica

- **Luce**: sole calcolato per l'ora scelta, ombre a cascata, luce ambientale ricavata dal cielo (sonda cubica che illumina i materiali PBR), occlusione ambientale (SSAO2), tone mapping ACES.
- **Auto presidenziale da Blender**: la carrozzeria della SS-100-X è costruita da zero con uno script Python per Blender (`blender/ss100x.py`, eseguito senza interfaccia: `blender -b -P app/blender/ss100x.py -- app/public/models/ss100x`). Usa le misure del registro (21 ft, passo 156 in, larghezza 80 in) e quelle del calcolo: linea di cintura 3,45 ft, pianale 1,6 ft, apertura dell'abitacolo da x −6,0 alla base del parabrezza, binari delle portiere a ±3,2 ft, sedile anteriore come in `carGlass`, schienale posteriore subito dietro il dorso del Presidente. Così quello che si vede coincide con i volumi del calcolo. Muso, calandra a griglia, fari doppi, paraurti, fanali, giunture e maniglie delle portiere, sedili trapuntati, ruote con fascia bianca e predellini degli agenti sono una ricostruzione dalle proporzioni del modello 1961, non un rilievo. Lo script scrive un JSON (parti e materiali) e un binario (posizioni, normali, indici) in `public/models`, che la scena carica senza loader esterni (`scene/carmodel.ts`). Fino al 22 dicembre 2026 l'esportatore scriveva i triangoli con il verso opposto e i modelli mostravano le facce interne: corretto, con un test che lo controlla. Parabrezza, cornice cromata, specchietto, strapuntini e bandierine restano costruiti dalla scena. Finché il file non è arrivato, o se manca, resta l'auto procedurale.

  ![La SS-100-X nella scena, Z200](docs/ss100x-scena.png)

- **Persone da MakeHuman**: 23 figure generate senza interfaccia con Blender e l'estensione MPFB (`blender/umani.py`, descrizioni in `blender/umani_figure.py`): dieci per il pubblico (tre tinte d'abito ciascuna, statura e rotta variate), quattro fotografi, due agenti sulle pedane, il poliziotto in moto e i sei occupanti dell'auto. Corpi, pelli, capelli e abiti sono le risorse di sistema CC0 di MakeHuman; i volti sono generici, nessuna persona reale è ritratta. `blender/umani_atlante.py` riunisce le texture in un atlante per figura e scrive `public/models/umani.*`. Per rigenerare tutto: `bash app/blender/umani.sh <risorse MakeHuman> <cartella di lavoro>`.
  - **Visi**: la testa si semplifica a parte e molto meno del vestito, risparmiando i lineamenti (circa 2.900 triangoli anche nel pubblico): con una sola riduzione per tutto il corpo occhi e bocca si spostavano e i volti venivano storti.
  - **Occupanti**: ogni figura si adatta ai volumi del calcolo (`scene/fit.ts`). La testa si muove rigida e sta sulla sfera del capo, con la sua rotazione; la differenza d'altezza la assorbe il busto. `test/persone.test.ts` controlla che nessun punto del viso si sposti rispetto al cranio di più di un ottavo di pollice, in tre posture. I volumi del calcolo non cambiano e si vedono con «Corpi trasparenti».

  ![Gli occupanti dell'auto, Z200](docs/persone-blender.png)

  ![Pubblico, moto, auto di scorta e alberi dal piedistallo di Zapruder, Z200](docs/pubblico-zapruder.png)

  ![Gli occupanti vestiti, da dietro l'auto, Z150](docs/occupanti-dietro.png)

- **Auto di scorta e moto da Blender**: `blender/veicoli.py` costruisce l'auto di scorta (decappottabile del 1956 dei Servizi Segreti: pinne, paraurti a proiettile, parabrezza, sedili trapuntati, pedane e maniglie per gli agenti) e la moto della polizia (ruote a raggi, parabrezza, borse). Le parti comuni con la SS-100-X, cioè ruote con fascia bianca e coppe nervate, sedili, giunture, maniglie e griglie, stanno in `blender/parti.py`. Sono proporzioni generiche, non rilievi dei veicoli reali.
- **Alberi**: `blender/alberi.py` (solo Python) genera querce con rami e fogliame a piani sagomati. La quercia davanti al deposito ha la chioma dentro la sfera di calcolo tarata sui frame 166–210.
- **Cielo e riflessi**: la volta è una sfumatura disegnata dalla scena, che illumina i materiali attraverso una sonda; nella sonda ci sono anche suolo e orizzonte, così il cromo riflette qualcosa.

  ![Moto della polizia e auto di scorta, Z200](docs/veicoli-blender.png)

- **Dettagli da Blender** (`blender/arredi.py`): pezzi modulari che la scena ripete sulle facciate OSM.
  - **Deposito e Dal-Tex**: lesene in mattoni ogni due campate (20 ft) dagli spigoli; marcapiani in pietra sopra il piano terra e sotto l'ultimo piano; sul deposito, archivolti in pietra con chiave sulle finestre dell'ultimo piano. Sono forme dell'architettura commerciale di inizio Novecento, non i serramenti veri.
  - **Scala antincendio del Dal-Tex**: ballatoio con ringhiera e rampa per ogni piano, al centro della facciata ovest. La posizione è uno schema.
  - **Lampioni** lungo Elm: palo con base sagomata, braccio curvo verso la strada e lanterna.
  - **Fotografi**: figure con la cinepresa (filmati) o la macchina fotografica (foto) davanti al viso, nel punto di ogni camera (`blender/umani.py`).

  ![Lesene, marcapiani e scala antincendio sul deposito e sul Dal-Tex](docs/facciate-blender.png)

- **Corteo**: auto scoperte costruite in codice da un profilo laterale estruso. Hanno cofano, baule, fiancate e abitacolo aperto con sedili, cromature, fari, ruote con coppe; la presidenziale ha le bandierine sui parafanghi, la scorta ha le pedane con gli agenti in piedi. Le moto della scorta hanno ruote, serbatoio, parabrezza e agente con casco. Sono proporzioni, non modelli dei veicoli reali.
- **Piazza da OpenStreetMap**: sagome e altezze degli edifici, strade intorno alla piazza (Houston, Main, Commerce, Elm a est di Houston, Record, Pacific), prati del parco, piazzali dietro la staccionata, pergole, vasche lungo Houston e staccionata vengono da OSM (© OpenStreetMap contributors, ODbL). `scripts/osm-plaza.py` li porta nel sistema del banco con la stessa posa della curva di Elm: l'angolo sud-est del deposito sta sulla volata e la corda di Elm ha la rotta di 212,5°. Con questa posa l'asse di Elm in OSM cade sulla curva del banco con uno scarto medio di 1,2 ft (massimo 1,9 ft). Restano solo gli edifici che esistevano nel 1963: deposito, Dal-Tex e il suo isolato, County Records, Criminal Courts, Old Red Courthouse, Purse Building. Mancano il museo dell'Olocausto, l'Hyatt, il tribunale Allen (1966), il memoriale (1970) e il centro visitatori del deposito. Old Red non ha un'altezza in OSM: il corpo principale è uno schema a 80 ft, senza torre.
- **Materiali**: texture fotografiche CC0 di [Poly Haven](https://polyhaven.com) (asfalto, mattoni rossi e chiari, arenaria, marciapiede, prato, sterrato, tetto in ghiaia, cemento), a 1k con mappa normale e AO/rugosità/metallo, in `public/tex`. Le facciate sono disegnate in un canvas: mattone o pietra con una finestra per campata (10 ft) e per piano. Sono finestre generiche, non i serramenti veri di ogni edificio.
- **Deposito**: sagoma OSM con le finestre dei sette piani, pile di scatoloni dietro la finestra e struttura dell'insegna sul tetto, senza marchio.
- **Contesto**: corsie tratteggiate su Elm, alberi di contorno, pubblico lungo i marciapiedi di Elm e lungo Houston fra Main ed Elm, ai lati della carreggiata OSM (istanze con colori variati, posizioni schematiche, nessuna figura nominata).
- **Cartello «Stemmons Freeway»**: non è posizionato a occhio. Sta sulla linea dalla cinepresa all'auto e i suoi bordi cadono sulle due viste estreme: copre il Presidente da Z210 a Z225, l'intervallo in cui a Zapruder risulta nascosto. Ne viene un pannello largo ~2,8 ft; fino alla 0.7.0 era più largo e nascondeva l'auto circa da Z205 a Z230. La scritta guarda il traffico che arriva, quindi Zapruder ne vede il retro. Vale come posizione calibrata, non come rilievo.

Gli alberi e il pubblico aggiunti stanno solo dove non tagliano le linee di vista usate dal banco (finestra–auto, staccionata–auto, cinepresa–auto). Così ciò che si vede non contraddice il calcolo dell'occlusione, che considera soltanto la quercia.

Dal 3 dicembre 2026 la piazza di OSM entra anche nel calcolo (`forense/plazaosm.ts`):

- **ostacoli**: prismi sulle sagome degli edifici del 1963 con le altezze di OSM, al posto delle scatole schematiche (deposito 78 × 58 ft, Dal-Tex attorno alla postazione, County Records, Criminal Courts, annesso);
- **attraversamento del deposito** dal sesto piano: sagoma OSM, ruotata di ~45° rispetto a Elm, con l'angolo sud-est sulla volata;
- **echi**: le facciate dell'acustica sono i lati delle sagome OSM (deposito, Dal-Tex, County Records, isolato all'angolo sud-est di Elm e Houston), non più piani allineati agli assi.

Il profilo del terreno resta quello di `terrain.ts`; a est di Houston la scena tiene il suolo in piano.

### Punti del banco sulla piazza reale

Tre punti sono stati spostati sulla piazza vera:

| Punto | Prima | Ora | Fonte |
|---|---|---|---|
| Staccionata | cercato a 98 ft dal capo e 43 ft dalla linea della cinepresa: cadeva dentro la pergola di Bryan, 22 ft davanti alla staccionata, e 2,3 ft sotto il suolo | punto acustico dell'HSCA, 8 ft a ovest dell'angolo della staccionata OSM, volata a 5 ft dal suolo; 102 ft dal capo a Z313 (HSCA ~30,5 m) | HSCA, analisi di Weiss e Aschkenasy (contestata dal National Research Council nel 1982) |
| Cordolo di Tague | s 420, y −20: in carreggiata su Main | cordolo sud di Main, 23 ft 4 in a est del sottopasso: s 491,7, y 23,0 | Rapporto Warren, cap. III (cordolo sud); distanza da fonti secondarie |
| Dal-Tex | s −90, y 8: 32 ft fuori dall'edificio | finestra schematica sulla facciata ovest, 10 ft dall'angolo sud-ovest: s −95,6, y −34,7 | nessuna fonte per la finestra: schema |

Chi aveva salvato i vecchi valori predefiniti di cordolo e Dal-Tex passa ai nuovi al caricamento.

**Effetto sulla tesi della Commissione.** Il cordolo vero è più lontano: da ~450 a ~524 ft dalla finestra, e il volo passa da 0,248 a 0,294 s. Col colpo mancato a Z255 lo sparo parte prima, e l'intervallo dell'otturatore Z210→Z255 scende da 2,30 a 2,25 s, sotto la soglia di 2,3 s a 18,0 e a 18,5 fps. L'indice passa da 86 a 85 e il Monte Carlo da 139/200 a 0/200. Con il colpo mancato a Z256 l'intervallo è 2,31 s (a cavallo) e l'indice 86; da Z257 è 2,36 s e l'indice 88. Il fotogramma del colpo mancato è una scelta della tesi e resta Z255. Il Rapporto Warren non dice quale colpo mancò né quando. La variante «Commissione, mancato a Z257» (pulsante nel pannello delle tesi) sposta solo quell'impatto: otturatore 2,36 s (2,33–2,40 fra 18,5 e 18,0 fps), nessun vincolo netto fuori fascia, indice 88, Monte Carlo 139/200. La tesi della staccionata resta a 78 (Monte Carlo da 163 a 165/200).

Il raggio fra staccionata e linea della cinepresa vale ora 5,7 ft contro i 43 ft del vincolo di Elm Forense. Il vincolo non è stato ritrovato in una fonte e resta solo come confronto.

![La piazza da OpenStreetMap con le texture di Poly Haven, Z313](docs/piazza-osm.png)

### Prestazioni e caricamento

- **Pagina prima, motore 3D dopo.** Babylon.js sta in un file a parte (1,7 MB, con importazioni mirate in `scene/babylon.ts`; prima era un unico file da 6,5 MB) e si scarica in sottofondo con una barra di avanzamento. La scena si monta una volta sola, quando i quattro modelli sono arrivati; se uno manca restano le forme semplici.
- **Montaggio più rapido.** I contorni di prato e parcheggi si provano a fasce (`scene/polygon.ts`, stesso esito della prova completa: `test/contorni.test.ts`), dietro la schermata di caricamento non si disegna e la valutazione si calcola dopo il primo disegno della pagina. I modelli si scaricano compressi (`.binz`, creati dalla build e aperti nel browser): 10,9 MB in tutto invece di 14,1. Due misure alternate per versione, stesso computer sotto carico, file in locale: la pagina compare in ~0,75 s invece di ~2,9 e la scena è pronta in ~11 s invece di ~16.
- **Due riquadri, un motore.** La vista affiancata disegna due volte la stessa scena con lo stesso contesto WebGL e copia il primo disegno in una tela 2D; le tesi si separano con le maschere di strato delle mesh. Il costo per fotogramma raddoppia, solo finché è aperta.
- **Meno chiamate di disegno.** Le mesh statiche con lo stesso materiale si uniscono (`mergeStatic`), auto e veicoli hanno una mesh per materiale, occupanti, agenti e moto sono istanze di campioni comuni, il pubblico usa figure alleggerite. Nella vista d'insieme si passa da ~2.770 a ~500 chiamate per fotogramma, e il tempo di processore da ~93 a ~30 ms, misurati sullo stesso computer, sotto carico.
- **Si disegna solo quando serve.** A scena ferma non si disegna nulla; camera, comandi e riproduzione la tengono sveglia.
- **Grafica**: alta, media, bassa o automatica (scende di un livello se per due finestre di 3 s resta sotto 30 fotogrammi al secondo; nella stessa scheda del browser riparte dal livello trovato). Cambiano ombre, occlusione ambientale, risoluzione e bagliore; il calcolo mai.
- **Etichette**: l'interruttore vale per tutte, quelle sovrapposte si nascondono in ordine d'importanza. Ferite, percorsi e coni di un colpo si vedono attorno al suo istante, o sempre con i corpi trasparenti.

### Controlli

`npm test` confronta il modello con i numeri pubblicati e fallisce se qualcosa si sposta: rilievo FBI, indici predefiniti (85, 88, 78), otturatore, piazza reale, continuità del percorso, camere e reperti, robustezza con seme fisso, il verso delle facce nei modelli esportati da Blender, i visi degli occupanti e l'allineamento dei filmati, i contorni del terreno, le tappe e i numeri della visita guidata, il link (andata e ritorno, valori impossibili) e il rapporto PDF. `deploy/pubblica.sh` lo esegue prima di pubblicare. `npm run selfcheck` stampa invece il dettaglio dei numeri, senza verificarli.

Verifica visiva: `OUT=docs scripts/shots.sh nome "cam=zapruder&frame=218"` usa Chromium headless con SwiftShader (lento). Con una GPU: `chromium --headless=new --use-angle=vulkan --enable-features=Vulkan --ignore-gpu-blocklist`.

## L'evento intero e le camere di filmati e foto

La barra del tempo copre tutto il passaggio del corteo, dal tratto di Main prima di Houston fino al sottopasso (fotogrammi da −420 a 640 dell'orologio del filmato Zapruder, esteso prima e dopo). I pulsanti «Evento» portano ai momenti principali; sopra la scena si legge se l'istante è prima, dentro o dopo il filmato Zapruder e quando la posizione è stimata.

**Percorso** (`forense/route.ts`). Su Elm, dalla stazione 0 in poi, vale la posa del banco. Prima l'auto segue le mezzerie di Main e Houston in OpenStreetMap, con le svolte raccordate. Il tempo è tarato su due istanti dei filmati ricavati da D. Myers (*Secrets of a Homicide*): la svolta da Main su Houston ~31 s prima di Z313 (Dorman D045, Hughes, Muchmore) e l'inizio della svolta su Elm ~17,7 s prima (Towner T006). Fra questi istanti la velocità è costante a tratti: ne risultano ~14 mph su Houston e ~7 mph dalla svolta su Elm fino alla stazione 0. Nella svolta Myers misura 6,8–7,9 mph sul filmato Towner; Clint Hill stimò ~9–10 mph (Rapporto Warren, cap. II). Auto di scorta, moto e camere seguono lo stesso percorso; il calcolo degli spari resta sul banco.

**Camere** (`forense/cameras.ts`). La vista «Filmati e foto» mette la camera nella posizione di chi filmava o fotografava, con la focale equivalente del suo obiettivo. I pulsanti «Vai a» portano agli istanti sincronizzati con il filmato Zapruder. Ogni camera dice da dove viene la posizione (documentata, ricercatore, stima) e cita la fonte. Le immagini originali non sono incluse: è la vista ricostruita da quel punto. Nella scena ogni fotografo è una figura col suo nome.

| Camera | Posizione | Sincronia |
|---|---|---|
| Nix (filmato) | cordolo sud di Main, 40 ft a ovest di Houston (Trask: 20–60 ft): stima | Nix 24 = colpo al capo (Shaneyfelt); sequenza 2 = Z291–Z411 (Myers) |
| Muchmore (filmato) | prato, ~138 ft dall'auto a Z313: stima | Muchmore 42 = colpo al capo (Shaneyfelt); Z272–Z337 (Myers) |
| Bronson (filmato) | piedistallo all'angolo sud-ovest di Main e Houston (memoria Groden, HSCA): stima | Z296–Z334 (Myers) |
| Hughes (filmato) | 8,83 ft a sud di Main e 15,5 ft a ovest di Houston (Myers, adattamento 3D) | svolte su Houston e su Elm; H648 = Z150 (Myers) |
| Dorman (filmato) | finestra del 4° piano del deposito, facciata sud: stima | svolte su Houston e su Elm (Myers) |
| Tina Towner (filmato) | angolo sud-ovest di Elm e Houston: stima | svolta su Elm, T160 ≈ Z118 (Myers) |
| Altgens (foto 6, 7) | cordolo sud di Elm, punto 3 di CE 354, ~30 ft dall'auto nella foto 6 (deposizione) | Altgens 6 ≈ Z255 (Rapporto Warren) |
| Moorman (Polaroid 5) | cordolo sud di Elm di fronte alla pergola (HSCA), sulla linea da Zapruder | ≈ Z313–Z315 (HSCA) |
| Willis (diapositiva 5) | lato sud di Elm vicino a Houston (HSCA): stazione stimata | Z202 (HSCA) o Z210 (Rapporto Warren) |
| Betzner (foto 3) | dietro e a sinistra dell'auto (HSCA): stazione stimata | Z186 (HSCA) |
| Croft (foto) | cordolo sud di Elm (stampa locale, HSCA): stazione stimata | Z161 (HSCA) |

Mark Bell, Wilma Bond e Jim Towner non hanno una posizione documentata o immagini sincronizzate con gli spari, e restano fuori. Il filmato Zapruder ha la sua camera, «Zapruder». Altgens dichiarò ~15 ft dall'auto al colpo al capo; il punto del cordolo che rispetta anche i ~30 ft della foto 6 ne dà 30, perché la corsia dell'auto è a ~25 ft dal cordolo sud.

![Vista ricostruita dalla posizione di Altgens a Z255](docs/camera-altgens.png)

**Filmato originale** (`forense/films.ts`, `ui/Film.tsx`). I filmati sono protetti da diritti e non sono nel sito né nel repository. Il pulsante «Filmato» apre la copia che ognuno si è procurato, per esempio il filmato Zapruder [dagli Archivi Nazionali](https://www.archives.gov/research/jfk/faqs#zapruder-film): il browser la legge dal disco, nessun dato viene inviato. Poi:

1. si cerca nel video un istante noto (per Zapruder: Z313, Z133, Z225, Z486; per Nix il fotogramma 24, per Muchmore il 42) e lo si segna;
2. con un solo riferimento vale la cadenza della copia (velocità reale o 16, 18, 24, 29,97 fotogrammi di pellicola al secondo); con due o più la cadenza si ricava dai riferimenti, tratto per tratto;
3. «Segui la scena» aggancia il video a riproduzione, velocità e barra del tempo. Può stare accanto alla scena, in un riquadro o sovrapposto con opacità regolabile; «Stessa vista nella scena» porta la camera dove stava chi filmava.

Una cinepresa si ferma e riparte: ogni filmato è diviso in riprese e un riferimento vale solo per la sua. Fuori dalle riprese il riquadro lo dice, senza inventare immagini. I riferimenti si salvano nel browser. Provato con un video sintetico numerato: da fermo il fotogramma coincide, in riproduzione lo scarto resta sotto un fotogramma. Con una copia ufficiale vera non è ancora stato provato. Se il browser non legge il formato, va convertito in MP4 (H.264).

![Il lettore accanto alla scena, con un video di prova numerato](docs/filmato-sincronizzato.png)

## Interfaccia

La scena occupa quasi tutto lo schermo; sotto c'è la barra del tempo, sopra una riga con le viste.

- **Barra del tempo**: riproduzione, un fotogramma avanti o indietro (anche con le frecce), velocità, «Vai a…» per momenti e spari. Le tacche sopra il cursore sono gli spari delle due tesi e si possono cliccare.
- **Opzioni**: tesi mostrate e colpo attivo, postazione, cosa mostrare (etichette, corpi trasparenti, motore 2004, chioma, ora del sole), obiettivo, movimento, grafica e «Salva fotogramma».
- **Visita**: dieci tappe con titolo, testo, inquadratura e un tratto da rivedere (`?visita=1` la apre subito). Carica le due tesi predefinite, perché i testi citano i loro numeri, e all'uscita rimette tesi, ambiente e impostazioni com'erano; intanto non salva nulla. Chi ha chiesto meno movimento al sistema vede le tappe ferme e può avviare i tratti a mano.
- **Affianca**: un secondo riquadro nello stesso istante. «Stessa vista» segue la camera del primo; le altre sono fisse e inseguono l'auto: postazioni, dietro l'auto, dall'alto, Zapruder e gli altri undici filmati e foto. «Una tesi per parte» mostra i segni della tesi A nel primo e della B nel secondo. Si alterna con il lettore del filmato, e «Salva fotogramma» salva i due riquadri insieme.
- **Misura**: distanze, angoli e linea di vista fra due o tre punti: vedi «Misurare nella piazza».
- **Copia il link** (sul telefono «Condividi il link»), sotto la scena: vedi «Link e rapporto».
- **Scarica il rapporto PDF**, sotto la scena.
- **Schermo intero**: pulsante o tasto F, Esc per uscire. Dove il browser non concede lo schermo intero vero, la scena riempie comunque la pagina.
- **Telefono e tablet**: un dito ruota o guarda intorno, due dita ingrandiscono e spostano; in prima persona la leva in basso a destra fa camminare.
- **Schede**: in vista restano i criteri fuori fascia o sul bordo; quelli nella fascia, i reperti con le fonti e i parametri si aprono a richiesta.

![La pagina con le opzioni aperte](docs/interfaccia.png)

<img src="docs/telefono.png" alt="Prima persona sul telefono, con la leva per camminare" width="260">

![Z313 dalla finestra con la tesi A e dalla staccionata con la tesi B](docs/affiancata.png)

![Una tappa della visita guidata](docs/visita.png)

## Misurare nella piazza

![Da Zapruder al Presidente a Z217: la linea si ferma sul cartello Stemmons](docs/misura.png)

Il pulsante «Misura» apre un pannello sotto la barra del tempo.
- **Punti**: due, A e B, più un terzo facoltativo, C. Si prendono dall'elenco (postazioni, occupanti dell'auto, fotografi e cineoperatori, testimoni) o con «Nella scena», toccando un punto qualunque. Ogni punto dell'elenco dichiara se è documentato, misto, stimato o schema. Quelli sull'auto si spostano con lei quando cambia il fotogramma.
- **Risultati**: distanza, distanza in pianta, dislivello, angolo sull'orizzontale e sul piano di Elm, direzione rispetto al nord e, se uno dei punti è sull'auto, la provenienza rispetto al suo asse. Con C c'è anche l'angolo in A.
- **Linea di vista**: dice se è libera, se passa nella chioma della quercia e per quanto, o dove si ferma e contro che cosa. Nella scena la parte libera è verde e quella oltre l'ostacolo rossa.
- **Che cosa ferma la linea**: edifici, sottopasso, terreno, staccionata, pergole, tronco della quercia, cartello Stemmons, occupanti, portiere e sedile anteriore dell'auto. Non contano pubblico, lampioni, altri alberi e altri veicoli.
- **«Guarda da A verso B»** porta la camera nel punto e la gira verso l'altro.
- **Controllo**: dalla finestra al dorso del Presidente, a Z161 e Z207, la misura dà 137,0 e 174,1 ft; il rilievo dell'FBI del 1964 dava 137,4 e 174,9. Le stazioni Z225 e Z313 servono a tarare il modello, quindi lì l'accordo non è una prova. Quando la linea scelta è una di quelle del rilievo, il pannello mostra i due valori.

La misura entra nel link e nel rapporto PDF. Durante la visita guidata è nascosta.

## Italiano e inglese

I sorgenti restano in italiano. Con `LINGUA=en` un modulo di Vite (`lang/modulo.ts`) sostituisce i testi con quelli di `lang/en.ts` e scrive la versione inglese in `dist/en/`. Se manca una traduzione i test si fermano, e con loro la pubblicazione. I nomi interni non cambiano, quindi un link vale in tutte e due le lingue. I test controllano che i calcoli diano gli stessi risultati cifra per cifra e che nei testi inglesi non resti italiano.

## Link e rapporto

![Una ricostruzione aperta da un link](docs/link.png)

**Link.** Tutto sta nell'indirizzo dopo `#s=`: il browser quella parte non la manda al server, quindi nessuno riceve le tesi di chi condivide. Si scrivono solo le differenze dai valori predefiniti, e un link normale resta sotto i 500 caratteri.
- **Dentro**: le due tesi, ambiente e balistica terminale, istante, vista con posizione della camera e obiettivo, secondo riquadro, scheda aperta, cosa mostrare, frammenti e retta a ritroso disegnati, punti della misura.
- **Fuori**: il filmato aperto dal disco, la qualità grafica, i risultati delle ricerche lunghe (esplorazione delle postazioni, robustezza), che si rifanno con un clic.
- **Chi lo apre** vede un avviso sopra la scena. La sua ricostruzione salvata resta com'era: «Tieni questa» la sostituisce, «Torna alla mia» la riapre.
- **Se il modello cambia** in una versione successiva, il link se ne accorge: porta con sé velocità ed energie di quando è stato creato e, se quelle di oggi differiscono, l'avviso lo dice.
- **Valori controllati**: numeri, tesi e viste si verificano uno per uno; un codice rovinato o con valori impossibili non si apre.

![Le prime due pagine del rapporto PDF](docs/rapporto.png)

**Rapporto PDF.** Una dozzina di pagine in A4 con testo selezionabile e segnalibri: indici, scena com'è inquadrata (o i due riquadri), colpi, criteri uno per uno, balistica esterna, balistica sui corpi, misura nella piazza (se è aperta), accordo con i rilievi, parametri cambiati e completi, registro dei reperti con le fonti cliccabili. I numeri sono quelli della pagina. Il file si crea nel browser con uno scrittore di PDF interno (`pdf.ts`), senza librerie né server.

## Camere

- **Orbita**: per ruotare attorno alla scena.
- **Prima persona**: WASD, Q/E, mouse catturato; col dito, leva e trascinamento; si cammina con la gravità oppure si vola.
- **Finestra** (sesto piano) e **Mirino 4×**: dalla volata.
- **Zapruder**: dal piedistallo, in telefoto.
- **Staccionata**: dal punto acustico dell'HSCA sulla staccionata (l'occhio ad almeno 5 ft dal suolo).
- **Dietro l'auto**: camera solidale all'auto.
- **Proiettile**: da usare al rallentatore 1/20× o 1/100×.
- **Filmati e foto**: dalla posizione di chi filmava o fotografava (vedi sopra).

Per l'inquadratura si regolano focale (in mm equivalenti 35 mm), diaframma e profondità di campo con fuoco automatico sull'auto, esposizione e un look "pellicola 1963". Il pulsante "Salva fotogramma" esporta un PNG a 1920×1080.

## Balistica esterna e armi

![Scheda Balistica: colpo in esame, traiettorie e tavola di tiro](docs/balistica-esterna.png)

La scheda «Balistica» studia un colpo alla volta, scelto fra quelli delle due tesi.

- **Il colpo in esame**: velocità ed energia alla volata e all'arrivo, numero di Mach, tempo di volo, caduta, deriva di vento, anticipo e stabilità giroscopica (regola di Miller). «Mostra nella scena» porta la barra del tempo a quel fotogramma.
- **Resistenza dell'aria**: quella predefinita è tarata sulla prova di Edgewood (2160 → 1904 ft/s a 180 ft). Si può scegliere la misura di Simmons (2200 → 2000 ft/s a 200 ft, BC G1 0,26) o un coefficiente qualunque nei parametri.
- **Altre armi**: Carcano C2766, Mauser 7,65, M1 Garand, Winchester 94, AR-15 e Remington XP-100 dalla stessa postazione, sullo stesso bersaglio. «Usa» mette l'arma nella tesi: scena, corpi, suoni, otturatore, valutazione, link e rapporto si ricalcolano. A queste distanze la caduta cambia di pochi pollici, quindi la geometria non distingue le armi: le distinguono i reperti, e la valutazione ne tiene conto con il criterio «Arma e proiettili recuperati».
- **Probabilità di colpire**: la dispersione dell'arma su cavalletto (0,29 mil) e l'errore dei tre tiratori esperti del 1964, con la legge di Rayleigh usata da Simmons. Rifà la sua tabella entro 0,01, tranne un valore: a 240 ft il verbale dà 0,74, più che a 175 ft. Il calcolo dà 0,47, e le cifre sembrano scambiate nella trascrizione. Si può aggiungere lo spostamento del mirino trovato dall'FBI. Non dice chi sparò, né se ne era capace.
- **Incertezza**: 200 varianti con velocità alla volata (±25 ft/s, dai sette colpi misurati nel 1963), coefficiente balistico (0,18–0,27) e vento.

![I cerchi con metà e nove decimi dei colpi, sul bersaglio](docs/cerchi-colpi.png)

**Il confronto con le prove del 1963–1964** è nella scheda e nel rapporto PDF:

| Prova | Misurato | Banco |
|---|---|---|
| Edgewood, 180 ft (Olivier, 5 H 77) | 1904 ft/s | 1904 ft/s, è la taratura |
| Edgewood, 210 ft, torace di capra (5 H 79) | 1929 ft/s | 1864 ft/s |
| Edgewood, 210 ft, polso (5 H 81–82) | 1858 ft/s | 1864 ft/s |
| Ballistic Research Laboratory, 200 ft (Simmons, 3 H 443) | ~2000 ft/s | 1912 ft/s |
| Collo simulato: gelatina, cavallo, capra (5 H 77) | esce a 1772–1798 ft/s | 1785 ft/s |
| Polso, tiro diretto (5 H 81–82) | esce a 1776 ft/s | 1754 ft/s |
| Torace di capra con una costola colpita (5 H 80) | da 1929 a 1664 ft/s | 1665 ft/s, è la taratura |
| Come esce dalla capra (5 H 80) | di traverso o in rotazione | a 62°, fino a 145° nel primo piede |
| 38 cm di gelatina, Carcano (Sturdivan, 1 HSCA 393–395) | quasi nessuna imbardata | 10°, è la taratura |
| Gelatina, 7,62 mm M80 (Sturdivan, 1 HSCA 393–395) | di traverso a circa 10 in | a 10 in, è la taratura |

Le misure di velocità non vanno d'accordo fra loro: nessun coefficiente le spiega tutte. Fino alla 0.8.0 il proiettile del Carcano usciva dalla gelatina girato di 96°: vedi «Imbardata tarata sulla gelatina».

**Dati senza fonte primaria.** Il passo di rigatura del Carcano (8,47 in) viene da fonti di collezionisti; velocità e coefficienti delle altre armi da cataloghi e schede delle cartucce. La scheda li elenca con la fonte e segna quelli ipotizzati.

**Una correzione al calcolo.** Fino alla 0.6.0 il punto più vicino al bersaglio si cercava solo alla fine di ogni passo d'integrazione, e in alcune varianti il colpo risultava a torto «non risolto». Ora si cerca anche dentro il passo. Indici e vincoli delle tesi predefinite non cambiano; la robustezza sale (su 300 varianti con lo stesso seme, il colpo dalla staccionata da 238 a 289, la Commissione con il mancato a Z257 da 198 a 231).

## Balistica sui corpi

È la parte ripresa dalla simulazione del 2004, che analizzava i colpi su parti del corpo modellate come sfere e scatole. Qui ogni occupante è un insieme di volumi (capo, collo, torace, addome, braccia, cosce; per il passeggero anteriore anche il polso destro). Gli stessi volumi sono i manichini visibili nella scena.

Il percorso viene trasformato nel riferimento dell'auto: i corpi restano fermi al fotogramma d'impatto e la direzione tiene conto della velocità dell'auto. Dal primo ingresso in un corpo il proiettile vola a passi di 0,02 ft con un modello terminale (`src/forense/body.ts`):

- **Velocità**: dv/dx = −ρ·Cd·A/(2m)·v, con ρ dei tessuti (1,06 g/cm³) o dell'osso (1,9). L'osso è la teca cranica (0,25 in per lato) e il polso.
- **Imbardata**: nel tessuto cresce in proporzione a sin(imbardata), cioè piano finché il proiettile è dritto e in fretta quando si gira; in aria, dopo un corpo, il proiettile ondeggia. Il Cd passa da 0,25 (stabile) a 1,1 (di traverso) con sin². Vedi «Imbardata tarata sulla gelatina».
- **Arresto**: sotto 120 ft/s si ferma nel tessuto. Per perforare la pelle serve un'energia per area presentata di 19,1 J/cm² (1,95 kgf·m/cm², DiMaio e Copeland 1982: un .38 da 113 grani perfora a 58 m/s). Per questo proiettile vuol dire ~118 ft/s di punta o di base e ~284 ft/s di traverso; per i frammenti vale la stessa densità d'energia, con la loro massa e area.
- **Energia ceduta** in ogni parte.
- **Frammentazione**: osso attraversato sopra 1500 ft/s viene segnalato come "frammentazione probabile". I frammenti non sono simulati.
- **Deviazione**: non è deterministica. Il percorso disegnato è quello medio. L'incertezza cresce come passeggiata casuale nel tessuto (0,6°/√in, moltiplicata con l'imbardata) più 4° per strato d'osso. Nella scena è il cono arancio (2σ) all'uscita dal primo corpo; nelle schede, "Calcola la dispersione" ripete il volo con 150 deviazioni casuali e dà la quota di casi in cui il proiettile raggiunge ciascun corpo successivo.

Tutti i parametri sono ipotesi tipiche per un proiettile blindato a punta tonda da 160 grani, modificabili in "Parametri della balistica terminale". Non si simulano ferite: solo entrate, uscite, velocità ed energia. Nella scena, con "Corpi trasparenti", il percorso è colorato per velocità (chiaro veloce, rosso lento), le entrate sono rosse e le uscite verdi.

Link diretti alle inquadrature: `?cam=finestra|mirino|zapruder|staccionata|auto|libera|orbita|proiettile&frame=313.5&xray=1&chioma=1`.

## Parabrezza e cornice cromata

Sono due reperti fisici dell'auto: un'incrinatura sul lato interno del parabrezza, senza foro, e un'ammaccatura sulla cornice cromata superiore. Il volo terminale (`carGlass` in `body.ts`) ora intercetta parabrezza, cornice e specchietto, con la stessa geometria disegnata nella scena: centro 3,5 ft davanti al punto dorso, vetro inclinato di 0,38 rad, largo 5,8 ft.

Per ogni colpo, dopo il primo corpo, si ottiene:
- dove il percorso medio tocca vetro, cornice o specchietto, a che velocità e con quanta energia;
- se un proiettile intero a quella velocità forerebbe il vetro (soglia `vGlass`, 600 ft/s). Un reperto senza foro raggiunto a velocità più alta è compatibile solo con un frammento lento;
- se i segni documentati cadono nel cono 3σ di dispersione;
- con "Calcola la dispersione", la quota di deviazioni che toccano parabrezza e cornice, e quante cadono entro 3 in dal segno.

Nella valutazione, il criterio "Parabrezza e cornice cromata" chiede che i segni stiano nel cono di almeno un colpo. Le posizioni dei segni sono uno schema regolabile in "Parametri della balistica terminale" (pollici rispetto allo specchietto), per cui il criterio arriva al massimo a "bordo" finché non si inseriscono le misure dei reperti.

Nella scena il vetro è trasparente, con cornice e montanti cromati e lo specchietto. L'incrinatura è disegnata come una stella bianca e l'ammaccatura come un punto rosso. I punti toccati dal percorso calcolato sono gialli, oppure magenta se un proiettile intero forerebbe il vetro.

Nello stesso passaggio autista e agente anteriore sono stati spostati da 7,5 a 4,6 ft davanti al punto dorso, cioè sul sedile anteriore e dietro il parabrezza. Prima finivano sul cofano.

## Frammenti del colpo alla testa

Quando il proiettile attraversa un osso sopra `vFrag` (1500 ft/s) si rompe (`fragmentStats` in `body.ts`):

- **Masse**: il 70% della massa esce dalla rottura, il resto resta come polvere di piombo. Il 55% di questa massa va in due frammenti grandi (base e punta); gli altri 10 frammenti hanno masse casuali.
- **Velocità e direzione**: 0,9 volte la velocità del proiettile, con una rosa di 12° (1σ) per i frammenti piccoli e la metà per i grandi.
- **Resistenza**: sfera equivalente di piombo, irregolare (forma 1,2, Cd 0,6), nei tessuti, nell'osso e in aria.
- **Parabrezza**: decide la densità d'energia d'impatto. Sotto 25 ft·lb/in² resta un segno lieve, fra 25 e 400 il vetro si incrina, oltre 400 viene forato.
- **Cornice cromata**: si ammacca sopra 60 ft·lb/in².

"Calcola dispersione e frammenti" ripete la rottura 80 volte. Restituisce la probabilità che un frammento incrini il vetro senza forarlo, che lo fori, che ammacchi la cornice, che entrambi i reperti compaiano insieme, e dove finiscono i frammenti nei corpi. La rottura rappresentativa viene disegnata nella scena, con un colore per esito; il link diretto è `frammenti=1`.

Nella valutazione, "Frammenti sul parabrezza e sulla cornice" chiede che almeno un frammento incrini il vetro senza forarlo; usa 30 rotture.

Con i valori predefiniti, il colpo alla testa dal deposito incrina il vetro senza forarlo in circa un quarto delle rotture. Dalla staccionata nessun frammento raggiunge vetro o cornice. Tutte le soglie sono ipotesi modificabili.

## Reperti documentati e taratura

`src/forense/evidence.ts` raccoglie i reperti con la loro fonte, che la scheda Valutazione mostra in "Reperti e misure usate". La fonte è il [Rapporto Warren, cap. III](https://www.archives.gov/research/jfk/warren-commission-report/chapter-3.html) (National Archives):

- **Frammenti sul sedile anteriore**: punta da 44,6 grani accanto all'autista; base da 21,0 grani lungo il lato destro. Tre particelle da 0,7–0,9 grani sotto lo strapuntino sinistro.
- **Parabrezza**: piombo sulla faccia interna, crepe a stella sullo strato esterno, nessuna penetrazione, strato interno integro. La posizione la dà la deposizione di Frazier (udienze, vol. V; [trascrizione](https://www.jfk-assassination.net/russ/testimony/frazr2.htm)): «13 ½ pollici dal bordo superiore, 23 pollici dal lato sinistro o lato guida», guardando la faccia interna. Le foto sono i reperti CE 350 e 351, il residuo di piombo il CE 841.
- **Cornice cromata**: il Rapporto la colloca **a sinistra** del supporto dello specchietto; Frazier, descrivendo la sua foto CE 349, «appena a destra», forse per il punto di ripresa. È stata colpita dall'interno da un frammento, non da un proiettile a piena velocità, ed è possibile che fosse preesistente. La distanza non è indicata: lo schema predefinito è −2 in (lato sinistro). Prima era a destra, il lato sbagliato.
- **Velocità all'uscita dal collo**: 1772–1779 ft/s. Proiettile intero: 160–161 grani.

Dimensioni e posti (aggiornamento):
- **Auto**: 21 ft di lunghezza, passo 156 in, larghezza 80 in ([The Henry Ford](https://www.thehenryford.org/collections/explore/artifact/375708)). Le dimensioni del parabrezza non sono documentate: vedi «Dimensioni del parabrezza».
- **Posti**: il Presidente sedeva «all'estrema destra», e il bordo destro dello strapuntino del Governatore era a 6 in dalla porta destra (Rapporto, cap. III, CE 697). L'asse dell'auto è quindi 2,25 ft a sinistra del punto dorso, e gli altri occupanti sono riposizionati di conseguenza.
- **Collo**: tragitto documentato di ~5 ½ in. Il volume "torace alto" è stato ridotto a ~6 in di tragitto e il Cd stabile ritarato a 0,26: uscita a 1774 ft/s.
- **Torace del Governatore**: declinazione di 25° misurata col calibro (dott. Shaw). Il modello dà ~18,6° rispetto all'auto, esito "bordo".
- **Effetto sul parabrezza**: con il Presidente all'estrema destra, i frammenti del colpo alla testa dal deposito incrinano il vetro in media a ~55 in dal lato sinistro, contro i 23 misurati da Frazier, cioè 33 in di scarto: il criterio esce dalla fascia. Le dimensioni plausibili del vetro (60–66 × 17,4–28 in) non cambiano lo scarto in modo rilevante (29–32 in).

Cosa ne deriva nel modello:
- **Taratura**: con un volume "torace alto" alla base del collo, dove sta la ferita al dorso, il tragitto è di 7,2 in. Con Cd stabile 0,21 il colpo al dorso esce a 1778 ft/s, dentro la forchetta documentata. Il criterio "Velocità all'uscita dal primo corpo" controlla questa taratura.
- **Punto d'impatto sul vetro**: il segno del modello usa la misura di Frazier sul vetro della scena, che però ha dimensioni stimate (64 × 24 in, dal grezzo di un ricambio). La frammentazione registra dove i frammenti incrinano il vetro, e il criterio "Punto d'impatto sul parabrezza" misura la distanza media dal segno in unità di dispersione. Con i valori predefiniti, il colpo alla testa dal deposito incrina il vetro in media a ~13 in dall'alto e ~54 in da sinistra (±8), cioè circa 31 in più a destra della traccia misurata: è una tensione aperta fra modello e reperto. Dipende dalla posizione laterale del capo, dalla larghezza del vetro e dalla rosa dei frammenti.
- **Masse dei frammenti**: la quota dei due frammenti grandi è tarata su 44,6 + 21,0 = 65,6 grani.
- **Sedile anteriore**: seduta e schienale fermano i frammenti, con il lato registrato. Il criterio "Frammenti grandi sul sedile anteriore" confronta la simulazione con dove furono trovati.
- **Postura del passeggero anteriore**: da Z290 è piegato a sinistra e in basso. È un'**ipotesi**, non una misura, regolabile nel Banco ("Anteriore piegato dal frame"; 9999 la disattiva). Cambia molto l'esito dei frammenti del colpo alla testa.

## Analisi dello scarto sul parabrezza

La scheda "Analisi dello scarto sul parabrezza" (in Valutazione; codice in `src/forense/analysis.ts`) confronta il colpo al capo con il piombo misurato da Frazier. Usa tre strumenti: retroproiezione, deviazione richiesta e sensibilità.

Risultati per la tesi Commissione a Z313, con i valori predefiniti:

- **Deviazione richiesta**: per arrivare dalla testa alla traccia, un frammento deve scostarsi di **22°** dalla direzione del proiettile, 21,8° verso sinistra e 5,6° verso l'alto. Per un frammento grande (rosa 6°) la probabilità è ~0,1%; per uno piccolo (rosa 12°) ~19%.
- **Retroproiezione** (tubo magenta nella scena, link `retta=1`): la retta dritta dalla traccia attraverso la testa sale di ~10° verso nord-est. Passa a ~99 ft dalla finestra del 6° piano e non incontra nessuna postazione nota: finisce nel cielo o su un edificio di contorno schematico. Un frammento che sia arrivato dritto alla traccia non viene quindi da una postazione plausibile; la traccia richiede una deviazione dentro la testa.
- **400 rotture**: un frammento incrina il vetro entro 6 in dalla traccia nello 0,3% dei casi. Il vetro viene incrinato da qualche parte nel 44% dei casi e mai forato.
- **Sensibilità** (200 rotture per riga): nessun parametro da solo chiude lo scarto della media.
  - La **rottura all'uscita dal cranio** è esclusa dai reperti: farebbe forare il vetro nel ~77% dei casi.
  - La combinazione più favorevole (rosa 25°, vetro largo 60 in, JFK a 1,6 ft dall'asse) porta la media a ~17 in dalla traccia e la probabilità entro 6 in al ~2%, senza forature.
  - Spostare l'auto di mezzo piede sulla strada o cambiare fotogramma (Z312–Z314) non cambia nulla.

**Lettura**: la traccia è compatibile con un piccolo frammento molto deviato, ma nel modello attuale è un evento poco probabile (0,3–3,5% secondo le ipotesi). La media dei frammenti grandi non dice nulla sulla traccia: quei frammenti, secondo i reperti, finirono sul sedile anteriore. Il criterio "Traccia nel punto misurato da Frazier" ha sostituito quello sul punto medio. Restano non modellate la rotazione e l'inclinazione della testa, la forma reale del cranio tutte capaci di spostare la rosa di molti gradi.

### Direzione dei frammenti

`directionBudget` in `src/forense/analysis.ts`, riquadro «Direzione dei frammenti» nell'Analisi dello scarto. Scompone la direzione nel sistema dell'auto (azimut: 0 = dritto avanti) e chiede che cosa servirebbe per mandare la rosa sulla traccia.

![Bilancio della direzione dei frammenti](docs/direzione-frammenti.png)

Colpo alla testa dal deposito a Z313, valori predefiniti:

| Direzione | Azimut |
|---|---|
| Proiettile all'impatto | 3,9° a sinistra |
| Percorso ingresso → uscita nel cranio (uscita a destra) | 28° a destra |
| Asse della rosa (piega 0,1) | 0,9° a sinistra |
| **Verso la traccia di Frazier** | **23° a sinistra** |

La testa del Presidente è 27 in a destra dell'asse dell'auto, la traccia 9 in a sinistra e 7,1 ft più avanti. Un frammento che prosegue con il proiettile incrina il vetro davanti alla testa: lo scarto di ~30 in sul vetro è uno scarto di **~22° di direzione**, non di misura del vetro.

Che cosa servirebbe per chiuderlo, una leva alla volta:

| Leva | Valore necessario | Prezzo |
|---|---|---|
| Presidente più verso il centro | testa 8 in a sinistra dell'asse (35 in più a sinistra) | oltre lo spazio del sedile destro |
| Rotazione della testa, piega attuale | anche a 90° chiude solo ~8° | ingresso a ~97° dal foro anatomico |
| Rotazione e piega verso l'uscita | testa 50° a sinistra, piega 0,95 | ingresso a ~58° dal foro; i frammenti grandi non arrivano più sul sedile anteriore |
| Auto non parallela a Elm | muso ~22° verso destra | incompatibile con un'auto che procede lungo la strada |

**Lettura**: nessuna leva geometrica plausibile porta la rosa sulla traccia. L'anatomia documentata spinge anzi i frammenti a destra (uscita sul lato destro). Anche il frammento di punta, trovato sul sedile accanto all'autista, sta a sinistra della traiettoria. Nel modello i due frammenti grandi arrivano sul sedile anteriore solo nel ~2% delle rotture, e mai con la punta a sinistra e la base a destra (0%). Restano tre spiegazioni, nessuna geometrica:
- un frammento piccolo deviato per caso, cioè la coda della dispersione (≤ 0,5% entro 6 in);
- un rimbalzo dentro l'abitacolo;
- un frammento di un altro colpo.

Il modello non contiene ancora una fisica che pieghi sistematicamente i frammenti verso sinistra, per esempio una rottura asimmetrica del cranio. È il punto aperto più netto della ricostruzione.

### Dimensioni del parabrezza

Nessuna fonte consultata dà larghezza e altezza del vetro dell'SS-100-X:
- il Rapporto Warren (cap. III) e la deposizione di Frazier danno solo la posizione del segno (13 ½ in dal bordo superiore, 23 in dal lato guida) e il tipo di vetro (stratificato, due lastre);
- la scheda del museo Henry Ford e le schede tecniche della Continental 1961–63 non riportano il vetro.

L'unico numero trovato è il **grezzo di un ricambio moderno per le Continental 1961–63: 30 × 66 in**, cioè il rettangolo da cui si taglia il vetro curvo. Il vetro finito è più piccolo, e il vecchio schema da 69,6 in era più largo del grezzo stesso.

Il modello ora usa:
- **64 × 24 in** (grezzo meno i bordi), con due nuovi parametri nel banco: larghezza e altezza lungo l'inclinazione;
- bordo superiore (cornice cromata) e linea di cintura fissi: l'altezza dà l'inclinazione (24 in → ~47° dalla verticale; 17,4 in → ~19°);
- la scena 3D ridisegna vetro, montanti e segni dagli stessi valori del calcolo.

Effetto sui reperti (colpo alla testa dal deposito, 300 rotture per riga):

| Vetro | Media dall'alto | Media dal lato guida | Crepa | Entro 6 in dalla traccia |
|---|---|---|---|---|
| 69,6 × 17,4 (vecchio schema) | ~10 in | ~58 in | 63% | 0% |
| 64 × 17,4 | 9,9 in | 54,2 in | 61% | 0% |
| **64 × 24 (nuovo)** | **13,4 in** | **53,8 in** | 50% | 0,3% |
| 64 × 28 | 15,8 in | 52,8 in | 47% | 0,7% |
| 60 × 24 | 13,1 in | 51,7 in | 43% | 0% |
| 66 × 24 | 13,2 in | 55,2 in | 54% | 0% |
| Frazier | 13,5 in | 23 in | incrinato, non forato | — |

**Lettura**:
- In verticale, il vetro più alto chiude lo scarto: la media dall'alto passa da ~10 a ~13,4 in, contro i 13,5 misurati. La differenza di prima dipendeva dal vetro troppo basso del vecchio schema.
- In orizzontale, nessuna dimensione plausibile chiude lo scarto: i frammenti incrinano il vetro ~30 in più a destra della traccia, davanti al Presidente. Lo scarto viene dalla direzione dei frammenti, non dalla misura del vetro.
- Con il vetro inclinato i frammenti grandi arrivano meno sul sedile anteriore (~2% invece di ~8–12%), perché i rimbalzi sul vetro inclinato vanno più in alto. Anche questo dipende dall'inclinazione, che non è documentata.

## Ferite dal referto d'autopsia

`src/forense/autopsy.ts`. Fonte: referto d'autopsia di Bethesda (Humes, Boswell, Finck), CE 387, riprodotto nell'[Appendice IX del Rapporto Warren](https://www.archives.gov/research/jfk/warren-commission-report/appendix9.html) (lettura dalla [trascrizione](https://www.jfk-assassination.net/russ/jfkinfo/app9.htm)). È un documento del governo federale.

**Misure del referto** (documentate):
- **Capo**: ferita lacera di 15 × 6 mm nel cuoio capelluto posteriore, ~2,5 cm a destra e «leggermente sopra» la protuberanza occipitale esterna. L'osso è smussato dall'interno, quindi è un ingresso. Grande difetto a destra, soprattutto parietale ma esteso a temporale e occipitale, ~13 cm.
- **Dorso**: ferita ovale di 7 × 4 mm sul dorso superiore destro, appena sopra il margine superiore della scapola, a 14 cm dalla punta dell'acromion destro e 14 cm sotto la punta della mastoide destra.
- **Collo**: uscita presunta nel collo anteriore basso, al livello del 3° e 4° anello tracheale (poi tracheotomia). Contusione dell'apice della pleura destra.
- **Statura**: 72 ½ in.

**Punti di repere stimati** (schema, non nel referto, per un uomo di 72 ½ in, in `LANDMARKS`):
- protuberanza occipitale 10° sotto il centro del capo;
- «leggermente sopra» = 1 cm;
- punta della mastoide 4,5 cm sotto il centro del capo e 5 cm a destra della mediana;
- punta dell'acromion 19,5 cm a destra della mediana e 17 cm sotto la mastoide;
- centro del difetto a destra, 10° dietro il piano frontale e 30° in alto.

**Che cosa cambia nel modello**:

| | Prima (schema) | Dal referto |
|---|---|---|
| Centro del capo sopra la ferita al dorso | 0,85 ft (26 cm) | **0,61 ft (18,5 cm)** |
| Ferita al dorso a destra della linea mediana | 0 (capo sopra la ferita) | **5,8 cm** |
| Ingresso nel capo (avanti, destra, alto) | −0,95, 0,15, −0,10 | −0,96, 0,26, −0,07 |
| Centro del grande difetto (avanti, destra, alto) | +0,25, 0,75, 0,45 (davanti all'orecchio) | −0,15, 0,85, 0,50 (dietro l'orecchio) |
| Variante a ingresso alto | schema | HSCA: 9,0 cm sopra la protuberanza, 1,8 cm a destra |

- Il corpo del Presidente è centrato sulla linea mediana, 5,8 cm a sinistra della ferita, che resta il bersaglio del colpo al dorso.
- La base del collo e il torace alto sono più larghi (~11 × 5,5 in, due capsule): con la ferita a destra della mediana il tragitto resta di ~6 in (Rapporto: ~5½) e l'uscita a 1777 ft/s (Commissione: 1772–1779).
- **Nuovo criterio**: «Uscita dal collo sulla linea mediana». Il proiettile esce ~1 in a destra della mediana nella tesi A e ~1,4 in nella tesi B, coerente con gli anelli tracheali.
- Le altezze degli altri occupanti non cambiano (`headUp`).

**Effetti**:
- **Indici**: 85 e 77, invariati.
- **Tesi A, colpo alla testa dal deposito**: a testa diritta l'ingresso è a 19° dal foro. La postura più coerente è testa girata di 10° verso destra e flessa di 15° (2°).
- **Tesi B, colpo alla testa dalla staccionata**: a testa diritta lo scarto scende da 113° a 69°. Un ingresso coerente (2°) ora esiste, ma solo con la testa girata di ~70° verso sinistra. Prima il minimo era 25°, con la testa girata di 90°.
- **Parabrezza**: la testa è 24,7 in a destra dell'asse dell'auto (prima 27) e lo scarto di direzione verso la traccia scende a ~19°. I due frammenti grandi arrivano entrambi sul sedile anteriore nel ~6% delle rotture (prima ~2%).

**Limiti**: il referto misura le distanze sul corpo disteso. Le posizioni dei punti di repere sono stime, e l'ingresso nel capo è oggetto di controversia (Bethesda contro HSCA): il banco permette di provarle entrambe.

### Ingresso nel capo: le tre versioni

`anatomyFor` in `src/forense/head.ts`; nel banco è il parametro terminale «Ingresso nel capo» (0, 1, 2). Humes cambiò versione due volte. Le fonti sono il [rapporto del gruppo medico dell'HSCA](https://www.jfk-assassination.net/russ/jfkinfo/hscv7c.htm) (vol. VII) e la [deposizione di Humes all'ARRB](https://www.jfk-assassination.net/russ/testimony/humesa.htm) (1996), che riporta le sue parole del 1977 e del 1978.

| Versione | Fonte | Ingresso | Valore nel banco |
|---|---|---|---|
| 0 · Referto di Bethesda (1963) | CE 387 | ~2,5 cm a destra e «leggermente sopra» la protuberanza occipitale | 1 cm sopra, 2,5 cm a destra |
| 2 · Humes al gruppo dell'HSCA (16 settembre 1977) | scambio con il dottor Petty, citato nella deposizione all'ARRB; HSCA vol. VII, fig. 22 | sotto la protuberanza, «a destra e inferiore»; non visibile sulla radiografia | 2 cm sotto (schema: nessuna misura), 2,5 cm a destra |
| 1 · Gruppo HSCA, accettato da Humes in udienza (7 settembre 1978) | HSCA vol. I p. 327; vol. VI e VII | zona del «cowlick», 9,0 cm sopra la protuberanza e 1,8 cm a destra, misurati sulle radiografie. In udienza Humes chiamò l'oggetto più basso «molto sotto la protuberanza», non compatibile con il referto | 9,0 cm sopra, 1,8 cm a destra |

Nelle risposte scritte all'ARRB (1996) Humes confermò che, quando firmò il referto, riteneva l'ingresso 2,5 cm a destra e poco sopra la protuberanza.

Coerenza dell'ingresso (colpo alla testa a Z313):

| Versione | Deposito, a testa diritta | Deposito, postura più coerente | Staccionata, postura più coerente |
|---|---|---|---|
| referto di Bethesda | 19° | 2°, testa flessa di 15°, girata di 10° a destra | 2°, testa flessa di 10°, girata di 70° a sinistra |
| Humes all'HSCA, 1977 | 36° | 1°, testa flessa di 35°, girata di 10° a destra | 1°, testa flessa di 30°, girata di 70° a sinistra |
| HSCA (Humes in udienza, 1978) | 32° | 3°, testa piegata indietro di 30°, girata di 5° a destra | 9°, testa piegata indietro di 30°, girata di 75° a sinistra |

**Lettura di Parkland** (valore 3). I [rapporti di Parkland](https://www.jfk-assassination.net/russ/jfkinfo/app8.htm) (Appendice VIII) non descrivono un ingresso nel capo: i medici non girarono il Presidente. Descrivono una grande ferita «occipito-parietale destra», dietro e a destra, con cervelletto esposto, e una piccola ferita penetrante sulla linea mediana del collo. L'unico accenno a un ingresso è la «tempia sinistra» nella nota di McClelland, menzione isolata e di solito ritenuta un errore.

La variante prende la grande ferita come uscita (a destra, 50° dietro il piano frontale, 15° in alto) e la tempia sinistra come ingresso (55° davanti, 10° in alto); le direzioni sono uno schema. Con la testa girata fino a 90° da una parte o dall'altra, nessuna postura rende coerente l'ingresso:

| Tesi | A testa diritta | Postura più coerente (rotazione ±90°) |
|---|---|---|
| Deposito | 143° | 52°, testa girata di 90° a sinistra e piegata indietro di 30° |
| Staccionata | 130° | 41°, testa girata di 90° a destra |

L'ingresso alla tempia sinistra è lontano da tutte e due le postazioni: dal deposito il proiettile arriva da dietro a destra, dalla staccionata da davanti a destra.

Le versioni basse chiedono una testa flessa in avanti: 15° per il referto, 35° per Humes nel 1977. Quella alta (HSCA) chiede una testa piegata indietro di 30°. Dalla staccionata ogni versione richiede la testa girata di 70–75° verso sinistra. Il valore predefinito resta il referto di Bethesda.

## Postura della testa

`src/forense/head.ts`. Dal Rapporto Warren (cap. III, «The President's Head Wounds»): ingresso nel foro piccolo nella parte posteriore del cranio, uscita nella grande apertura sul lato destro, colpo «da dietro e dall'alto». Le direzioni anatomiche vengono ora dal referto d'autopsia (vedi «Ferite dal referto d'autopsia»); la variante a ingresso alto è quella del riesame HSCA.

- **Postura** (parametri terminali o mappa nella scheda di analisi): rotazione (+ verso la sua sinistra), flessione (+ mento in basso), inclinazione. Nella scena la testa mostra il volto e i due fori.
- **Coerenza dell'ingresso**: angolo fra il punto in cui la traiettoria entra nel capo e il foro anatomico. È il criterio "Ingresso nel cranio coerente con l'autopsia".
- **Rosa dei frammenti**: il suo asse va dalla direzione del proiettile (peso 0) al percorso anatomico ingresso → uscita (peso 1). Il valore predefinito 0,1 è stimato sui reperti dell'auto (vedi «Rimbalzi dei frammenti»).
- **Mappa rotazione × flessione** nell'"Analisi dello scarto": per ogni postura mostra la coerenza dell'ingresso e quanto l'asse della rosa arriva vicino alla traccia sul vetro. Un clic sulla mappa applica la postura.

Risultati con i valori predefiniti:
- **Dal deposito**: l'ingresso coincide con il foro anatomico con la testa flessa in avanti di ~20° e quasi senza rotazione (variante a ingresso alto: testa leggermente all'indietro).
- **Dalla staccionata**: nessuna postura rende coerente l'ingresso. Il minimo è 25° di scarto e richiede la testa girata di 90° verso sinistra; a testa diritta lo scarto è 106–117°.
- **Parabrezza**: considerare l'anatomia **non** avvicina i frammenti alla traccia. L'uscita è sul lato destro e la traccia sul lato sinistro del vetro: con le posture coerenti l'asse della rosa arriva a ~35 in dalla traccia (vetro 64 × 24 in) e quasi nessuna rottura simulata la raggiunge (≤ 0,5% entro 6 in). Il perché è nella sezione «Direzione dei frammenti».
- **Ipotesi provate**: rimbalzi nell'abitacolo e frammenti di un altro colpo, nelle sezioni omonime.

## Rimbalzi dei frammenti

Un frammento che colpisce la cornice cromata, lo specchietto o il vetro senza forarlo ora può rimbalzare e proseguire. Ogni frammento registra la sequenza dei suoi urti.

- **Metallo**: uscita più radente (rapporto 0,6), velocità × 0,8–0,4 sotto i 35° radenti, × 0,3 oltre; dispersione di 8°.
- **Vetro incrinato e non forato**: rimbalzo all'indietro con velocità × 0,25.
- **Limiti**: al massimo 3 rimbalzi e sopra 150 ft/s. Tutti i coefficienti sono ipotesi, nei parametri terminali.

Risultati per la tesi Commissione, colpo al capo a Z313, 400 rotture:
- **Effetto dei rimbalzi**: rendono plausibile un reperto che prima non si riproduceva. Con la rosa che segue il proiettile, i due frammenti grandi finiscono entrambi sul sedile anteriore nel ~17,5% dei casi (prima 0%), e un frammento rimbalza sul sedile nel ~19%.
- **Piega della rosa verso l'uscita destra, stimata sui reperti**: il prodotto "vetro incrinato senza foro × frammenti grandi sul sedile" vale 7,7% con peso 0, 4,6% con 0,15, 1,2% con 0,3 e 0% con 0,5. Il valore predefinito è ora **0,1**: i reperti preferiscono una rosa che segue quasi la direzione del proiettile.
- **Ancora non riprodotto**:
  - la traccia nel punto misurato da Frazier (≤ 0,3% entro 6 in);
  - la sequenza "ammacca la cornice, poi incrina il vetro" con lo stesso frammento (≤ 0,5%);
  - la disposizione dei lati (punta a sinistra, base a destra: 0%).
- **Colpo dalla staccionata**: senza una postura anatomicamente coerente nessun frammento raggiunge vetro o cornice. Con la testa flessa, che però resta incoerente con l'ingresso, forerebbe il vetro nel 36% dei casi.

### Rimbalzi nell'abitacolo

`src/forense/ricochet.ts` e superfici in `carGlass` (`src/forense/body.ts`). Parametro `cabinSurfaces` (1 = sì, predefinito).

- **Superfici aggiunte al volo dei frammenti** (posizioni della scena, non misure documentate):
  - bordi delle portiere sulla linea di cintura (3,45 ft) e montanti del parabrezza: metallo, il frammento rimbalza con la legge già usata per cornice e specchietto;
  - pannelli imbottiti delle portiere, dal pianale alla cintura: il frammento si ferma («nella fiancata»).

  Prima un frammento diretto a destra usciva dall'auto senza toccare nulla.
- **Ricerca a ritroso**: per ogni superficie metallica cerca il punto di rimbalzo che porta un frammento dalla rottura nella testa alla traccia di Frazier. Misura quanto la partenza si scosta dall'asse della rosa, quanto il rimbalzo deve deviare per caso, la velocità dopo l'urto, se un corpo sta in mezzo e quali masse incrinano il vetro senza forarlo. Riquadro «Rimbalzi nell'abitacolo» nell'Analisi dello scarto.

![Rimbalzi nell'abitacolo verso la traccia](docs/rimbalzi-abitacolo.png)

Colpo alla testa dal deposito a Z313:

| Percorso | Partenza dall'asse | Urto | Sul vetro, dalla traccia | Deviazione casuale | Peso relativo |
|---|---|---|---|---|---|
| Diretto, senza rimbalzi | 21° | — | — | — | 0,20 |
| Cornice cromata sopra il vetro | 22° | radente 19°, 828 ft/s dopo | 14 in | 7° | 0,12 |
| Bordo della portiera destra | 34° | 40°, 422 ft/s dopo | 6 in | 4° | 0,017 |
| Bordo della portiera sinistra | 47° | 50° | 10 in | 10° | < 0,001 |
| Montanti del parabrezza | 10–37° | — | 25–41 in | 20–39° | < 0,001 (il sinistro passa per la testa dell'autista) |
| Specchietto | nessun rimbalzo arriva sul vetro | | | | |

Monte Carlo, 2000 rotture per riga:

| Variante | Crepa entro 6 in dalla traccia | Di cui dopo un rimbalzo |
|---|---|---|
| Senza superfici dell'abitacolo | 0,35% | — |
| Con le superfici (predefinito) | 0,20% | 0 |
| Con piega della rosa 0,3 / 0,6 | 0% / 0% | 0 |

**Lettura**:
- **Cornice cromata**: il punto di rimbalzo cade a 1,4 in dall'ammaccatura documentata, e il frammento rimbalza giù verso la traccia (~14 in) incrinando il vetro senza forarlo sotto ~7 grani. È una spiegazione geometricamente coerente della sequenza «ammacca la cornice, poi incrina il vetro» con un solo frammento. Non risolve però la direzione: per arrivare alla cornice il frammento deve partire già ~22° a sinistra, come per andare dritto alla traccia.
- **Bordo della portiera destra**: è l'unico percorso che parte verso destra, dal lato dell'uscita documentata, e torna a sinistra fino a 6 in dalla traccia. Richiede però una partenza a 34° dall'asse e un urto ripido (40°, oltre l'angolo critico) che lascia il frammento a ~420 ft/s. È poco probabile: nessuna delle 2000 rotture lo realizza.
- **Conclusione**: un rimbalzo nell'abitacolo non rende la traccia più probabile del percorso diretto. Lo scarto di direzione resta il punto aperto, e il rimbalzo sulla cornice spiega al più l'ammaccatura e la traccia insieme, non perché il frammento andò a sinistra.
- **Effetto sulla valutazione**: l'indice della tesi A oscilla fra 84 e 85. Il criterio «frammenti grandi sul sedile» si calcola su poche rotture; con 2000 rotture la quota resta circa la stessa (1,7% → 2,1%).

### Frammento di un altro colpo

`src/forense/othershot.ts` e `shedFragments` in `src/forense/body.ts`. È il riquadro «Frammento di un altro colpo» nell'Analisi dello scarto, calcolato per tutti i colpi delle due tesi che non sono il colpo al capo.

- **Passaggio**: la distanza minima del percorso del proiettile dalla traccia di Frazier.
- **Particelle staccate**: in ogni corpo attraversato il proiettile può perdere 4 particelle da 0,2–0,6 grani, disperse di 20° attorno alla sua direzione, con il 70–100% della sua velocità. Volano con le stesse regole dei frammenti del colpo al capo: corpi, rimbalzi, vetro, cornice. Per il colpo al dorso il polso è dove il banco lo deduce.
- **Bilancio documentato** (Rapporto Warren, cap. III): il proiettile della barella pesa 158,6 grani contro 160–161 di uno intero, quindi perse al più 1,4–2,4 grani; nel polso del Governatore restarono frammenti di metallo. Le 4 particelle stanno dentro quel bilancio.

![Frammento di un altro colpo](docs/frammento-altro-colpo.png)

Risultati, 2000 prove per punto:

| Colpo | Passa dalla traccia a | Punto di distacco | Deviazione verso la traccia | Entro 6 in | Crepe in media (dall'alto / da sinistra) |
|---|---|---|---|---|---|
| Dorso, Z210 (tesi A) | 51 in | uscita dal collo del Presidente, 1776 ft/s | 28° | 0% | 8 / 44 in; fora il vetro nel 3,8% |
| | | costola del Governatore, 1383 ft/s | 40° | 0% | 3 / 43 in |
| | | polso del Governatore, 976 ft/s | 56° | 0% | nessuna crepa |
| | | coscia sinistra del Governatore, schienale anteriore | 68–78° | 0% | nessuna crepa |
| Mancato, Z255 (tesi A) | 330 in | nessun corpo attraversato | — | — | — |
| Dorso, Z223 (tesi B) | 52 in | come sopra | 27–80° | 0% | 4–8 / 45 in |

**Lettura**:
- Nessun altro colpo delle due tesi porta una particella sulla traccia.
- Le particelle che incrinano il vetro cadono tutte a destra della traccia, a ~42–45 in dal lato guida contro i 23 misurati. Lo stesso vale per i frammenti del colpo al capo (~54 in).
- Ogni sorgente modellata sta a destra e dietro la traccia. La traccia resta a sinistra di tutto ciò che la ricostruzione fa passare nell'abitacolo.
- Le spiegazioni che restano sono fuori dalle tesi provate, oppure nelle posizioni schematiche dell'abitacolo:
  - un colpo non incluso;
  - una posizione degli occupanti diversa da quella del modello.
- **Percorso dopo il polso**: ora passa per la coscia sinistra del Governatore e si ferma nello schienale anteriore, non più nell'agente seduto davanti (vedi «Polso e coscia del Governatore»).

## Postura del Governatore

Dal Rapporto Warren (cap. III):
- **Declinazione**: i medici misurarono ~25° «da seduto eretto» dall'ingresso sul dorso all'uscita sotto il capezzolo destro. La Commissione spiega la differenza con la traiettoria (17°43′) con una deviazione sulla quinta costola o un'inclinazione all'indietro.
- **Ingresso**: il foro sulla giacca è a 7 ¼ in a destra della linea mediana.
- **Postura**: Frazier vide il sostituto del Governatore «girato leggermente a destra» nella ricostruzione.
- **Posto**: il bordo destro dello strapuntino è a 6 in dalla porta.

Nel modello:
- **Torace**: è ora ellittico (~14 × 8 in, due capsule affiancate). Prima era un cilindro di 9 in, troppo stretto.
- **Ferita al dorso**: il punto «anteriore» del banco è la ferita; la linea mediana sta 7 ¼ in più a sinistra.
- **Posizione laterale**: lo strapuntino ha il bordo destro a 6 in dalla porta, ma la larghezza non è documentata (schema: 18 in). Con la strada dritta la ferita stava 0,1 ft a destra del dorso del Presidente. Con la curva di Elm è ristimata insieme alla postura: 0,2 ft a sinistra, cioè linea mediana ~17 in a destra dell'asse dell'auto, ~3,6 in a sinistra del centro schematico dello strapuntino (vedi sotto). Il valore di partenza del banco Elm (0,5 ft a sinistra) è incompatibile con queste misure: con esso il proiettile manca il torace in ogni postura.
- **Postura**: rotazione e inclinazione del busto attorno alle anche, nel Banco o con un clic sulla mappa "Postura del Governatore al colpo al dorso".
- **Criteri**: declinazione rispetto al corpo, ingresso a destra della mediana, uscita sotto il capezzolo destro, polso e coscia. Polso e coscia sono volumi schematici, quindi al massimo "bordo".

**Ristima con la curva di Elm** (dicembre 2026). Con l'auto sulla curva vera, a Z210 il proiettile attraversa l'abitacolo ~6° più da destra verso sinistra. Con i vecchi valori entrava nel dorso a 1,5 in dalla mediana. Una ricerca congiunta su posizione laterale (−0,6…+0,4 ft), rotazione (0–60°) e inclinazione (−5…25°) per le due tesi mostra che:
- la rotazione del busto conta poco (15–30° quasi equivalenti);
- conta la posizione sullo strapuntino: il miglior accordo sta fra 0,15 e 0,3 ft a sinistra del dorso del Presidente.

Valori predefiniti dopo questa ristima: ferita 0,2 ft a sinistra, busto 20° a destra, 5° indietro. Sono poi corretti dalla larghezza dello strapuntino (vedi sotto). Più a sinistra la tesi B guadagna punti solo perché un criterio non si può più calcolare, quindi quei valori sono scartati.

| | Strada dritta, vecchi valori | Curva, vecchi valori | Curva, ristima |
|---|---|---|---|
| Indice tesi A / B | 85 / 77 | 82 / 75 | **85 / 77** |
| Monte Carlo, tesi chiuse su 200 | ~155 | — | 161 / 162 |
| Tesi A: declinazione nel corpo, ingresso, uscita | 26,5°, 4,4 in, 2,2 in | 26,2°, 1,5 in, −1,7 in | **26,0°, 5,4 in, 2,1 in** |
| Tesi A: perdita nel torace (prove ~400) | 373 ft/s | 430 ft/s | 375 ft/s |
| Tesi A: gambe e deviazione sul polso dedotte | 2° / 10°, ~24° | 8° / 10°, ~14° | 0° / 10°, ~21° |
| Tesi B: declinazione, ingresso, uscita | 25,2°, 4,3 in, 2,4 in | 25,1°, 2,9 in, 0,7 in | 24,9°, 5,6 in, 4,4 in |

Nella tesi B (colpo al dorso a Z223) il proiettile ora sfiora il torace del Governatore: perde solo ~100 ft/s. La postura delle gambe dedotta esce dai limiti (ginocchia alzate di 20°, deviazione ~22°).

Risultato con la strada dritta (valori precedenti): con il Governatore girato di ~15–25° a destra e inclinato ~5° all'indietro, la declinazione rispetto al corpo è 26–26,5° (25° documentati), l'ingresso 4,4–5,0 in a destra della mediana (7 ¼ dalla giacca) e l'uscita ~2 in a destra, sotto il capezzolo destro. Seduto dritto la declinazione resta ~22°. È la combinazione indicata dalla Commissione (girato a destra, forse inclinato all'indietro). Le due tesi non si distinguono qui: in entrambe il colpo al dorso viene dalla finestra. Il proiettile, dopo il torace, nel modello prosegue verso l'agente seduto davanti invece di fermarsi su polso e coscia, perché quei volumi sono schematici. Le valutazioni salvate nel browser sono ripartite dai nuovi valori predefiniti (chiave di salvataggio v2).

### Larghezza e posizione dello strapuntino

`JUMP_SEAT` e `jumpSeatBand` in `src/forense/body.ts`.

**Fonti**:
- Thomas J. Kelley (Servizi Segreti), [udienze vol. V, pp. 131–132](https://www.jfk-assassination.net/russ/testimony/kelley1.htm):
  - 6 in fra il bordo destro dello strapuntino destro e la porta;
  - 8 ½ in fra lo schienale dello strapuntino e il bordo anteriore del sedile posteriore;
  - strapuntino 3 in più basso del sedile posteriore, che era nella posizione più bassa.
- Larghezza **20,5 in** e profondità 22 in: disegno di carrozzeria Hess & Eisenhardt, letto da terzi. È una fonte di seconda mano; il disegno non è stato visto.

**Nel modello**:
- Con l'interno largo ~74,8 in (schema), lo strapuntino destro va da 10,9 a 31,4 in a destra dell'asse dell'auto.
- Con metà bacino di 7 in (schema), la linea mediana del Governatore deve stare fra 17,9 e 24,4 in. La posizione stimata prima (17,35 in) era appena fuori, verso l'interno.
- **Nuovo criterio**: «Governatore seduto sullo strapuntino».
- **Ristima** dentro la fascia, per entrambe le tesi: ferita **0,15 ft a sinistra** del dorso del Presidente, cioè linea mediana a 18 in, appena dentro il bordo interno; busto 20° a destra, 5° indietro.
- **Altezza**: la ferita del Governatore resta 0,35 ft (4,2 in) più bassa di quella del Presidente. I 3 in del sedile di Kelley sono un minimo, perché la ferita del Governatore è anche più in basso sul corpo (quinta costola, contro il margine superiore della scapola). Con soli 3 in l'allineamento peggiora e il Monte Carlo della tesi A scende a 118 su 200.
- **Scena**: i due strapuntini (seduta e schienale) sono disegnati con queste misure, sotto il Governatore e la moglie.
- **Fore-aft**: vedi «Distanza fra i sedili».

| | Prima (fuori dallo strapuntino) | Dentro lo strapuntino |
|---|---|---|
| Linea mediana del Governatore | 17,3 in | **18,0 in** |
| Indice tesi A / B | 85 / 77 | **85 / 78** |
| Monte Carlo A / B (su 200) | 157 / 163 | 146 / 163 |
| Tesi A: ingresso nel dorso, uscita (giacca 7 ¼; sotto il capezzolo) | 5,4 / 2,1 in | 5,0 / 1,5 in |
| Tesi B: ingresso nel dorso, uscita | 5,6 / 4,4 in | 5,5 / 3,6 in |

Il Governatore seduto sul bordo interno dello strapuntino è coerente con l'idea, diffusa nelle ricostruzioni, che sedesse più verso il centro dell'auto rispetto al Presidente. Qui la sua linea mediana è ~6,7 in più a sinistra di quella del Presidente.

### Distanza fra i sedili

`backToBackBand` in `src/forense/body.ts`. Kelley misura 8 ½ in fra lo schienale dello strapuntino e il bordo anteriore del sedile posteriore. Per passare alla distanza fra i dorsi dei due uomini servono anche:
- lo schienale dello strapuntino, ~1 in (disegno Hess & Eisenhardt, seconda mano);
- la profondità del sedile posteriore. Nessuna fonte trovata la misura per l'SS-100-X: non la riportano le deposizioni, la scheda del museo Henry Ford né le schede della Continental 1961, che danno solo lo spazio per le gambe della berlina di serie (40–43 in), su un abitacolo diverso da quello allungato dell'SS-100-X. Schema: 16–21 in, valore usato ~18 in.

Con entrambi appoggiati agli schienali, i dorsi distano **25,5–30,5 in**. Il banco usava 24 in, cioè 1,5 in sotto il minimo.

- **Nuovo criterio**: «Distanza fra i dorsi del Presidente e del Governatore».
- **Nuovo valore**: 27,6 in (2,3 ft), a metà della fascia, con un sedile posteriore di ~18 in.
- **Controllo**: la voce «Single-bullet theory» di Wikipedia dà 25,5 in fra il Presidente e il Governatore, dalla gola al dorso, senza una fonte precisa per quel numero. Nel modello la stessa distanza è 24,7 in: lo schema da ~18 in è coerente con quel valore entro 1 in. Un sedile da ~19–20 in lo eguaglierebbe, e darebbe indici 85 e 78–80.
- **Altezza**: spostando il Governatore in avanti, il proiettile in discesa lo raggiunge più in basso. Con la differenza d'altezza precedente (4,2 in) l'allineamento peggiorava e il Monte Carlo della tesi A scendeva a 102 su 200. La differenza fra le due ferite al dorso è ora **6 in**: 3 in perché lo strapuntino è più basso (Kelley) e ~3 in perché la ferita del Governatore è più in basso sul corpo (quinta costola, contro il margine superiore della scapola del Presidente; schema).

| Distanza fra i dorsi / differenza d'altezza | Indice A / B | Monte Carlo A / B | Tesi A: perdita nel torace (prove ~400) |
|---|---|---|---|
| 24 in / 4,2 in (prima) | 85 / 78 | 146 / 163 | 391 ft/s |
| 27,6 in / 4,2 in | 85 / 80 | 102 / 141 | 488 ft/s |
| **27,6 in / 6 in** | **85 / 78** | **139 / 163** | **392 ft/s** |
| 27,6 in / ≥ 7,2 in | — | — | nella tesi B il proiettile manca il torace |

### Posizione del Governatore secondo l'HSCA

Fonte: House Select Committee on Assassinations, vol. VI, [«The Trajectory Analysis»](https://www.jfk-assassination.net/russ/infojfk/jfk6/traj.htm) (documento federale). Le misure vengono dalle fotografie: coppie stereo dal filmato Zapruder (fotogrammi 182–207), foto Croft e Betzner, analisi Itek verificata dal comitato.

| | HSCA (Z190) | Modello (tesi A, Z210) |
|---|---|---|
| Strapuntino dalla porta | poco meno di 15 cm | 6 in = 15,2 cm (Kelley) |
| Governatore a sinistra di una linea in avanti dal Presidente | 10,2–20,3 cm | 17,2 cm |
| Dalla gola del Presidente al dorso del Governatore | ~60 cm | 63 cm |
| Dislivello fra le due ferite, rispetto all'auto | 22,5 cm (14,5 di anatomia + 8 perché il Presidente sedeva più in alto) | 23,4 cm |
| Pendenza rispetto all'auto | 22° | 21,8° |
| Direzione da destra a sinistra, rispetto all'auto | 19,7° (linea tracciata poi a 12,7°) | 12,4° |
| Rotazione del busto del Governatore | 30° o poco più | **30°** (prima 20°) |

- Il modello concordava già con l'HSCA su posizione laterale, distanza e dislivello. Le sue misure, ricavate indipendentemente dal referto, da Kelley e dalla curva di Elm, cadono dentro gli intervalli fotogrammetrici del comitato.
- **Rotazione del busto**: ora 30°, il valore dell'HSCA. Con 30° invece di 20° indici e Monte Carlo restano invariati, e l'ingresso nel dorso migliora di poco (4,6 in contro 4,2).
- **Nuovo criterio**: «Posizione relativa dei due uomini (HSCA)». Tesi A dentro (scarto 0,46). Tesi B al bordo (1,28), perché il colpo al dorso a Z223 fa un percorso di 68 cm invece di 60; il suo indice scende a 77.
- **Variante «ingresso alto» del capo**: ora usa le misure HSCA (9,0 cm sopra la protuberanza occipitale, 1,8 cm a destra) invece dello schema a 10 cm. Dal deposito, a testa diritta l'ingresso è a 32° dal foro; il minimo è 3°, con la testa flessa all'indietro di 30°. Con l'ingresso di Bethesda il minimo è 2°, con la testa flessa in avanti di 15°.

### Posizione del Governatore secondo Connally

Fonte: [deposizione di John B. Connally](https://www.jfk-assassination.net/russ/testimony/conn_j.htm), udienze della Commissione Warren, vol. IV pp. 129–146.
- **Postura**: al primo colpo si girò a destra per guardare indietro sopra la spalla destra, senza vedere il Presidente. Poi stava tornando a girarsi verso sinistra, e fu colpito quando era all'incirca rivolto in avanti, «un po' a sinistra del centro».
- **Sedili**: secondo lui il sedile posteriore era «circa 6 pollici» più alto degli strapuntini, probabilmente sollevato. Kelley invece dice 3 in con il sedile nella posizione più bassa, e l'HSCA misura 8 cm sulle foto.

Nel banco, il pulsante «Posizione del Governatore» della scheda Banco applica una di tre versioni:

| Versione | Busto | Ferita del Governatore più bassa di | Indice A / B | Monte Carlo A / B | Tesi A: ingresso nel dorso (giacca 7 ¼) |
|---|---|---|---|---|---|
| HSCA (predefinita) | 30° a destra | 6 in (3 di sedile + 3 di anatomia) | **86 / 78** | 139 / 163 | 4,6 in |
| Connally, sedili 3 in | 5° a sinistra | 6 in | 85 / 79 | 139 / 163 | 2,4 in |
| Secondo Connally, sedili 6 in | 5° a sinistra | 9 in | 84 / 76 | 161 / 163 | 2,4 in |

**Lettura**:
- La postura descritta da Connally regge se i sedili differiscono di 3 in. L'ingresso nel dorso cade però più vicino alla linea mediana (2,4 in contro i 7 ¼ della giacca).
- Con i suoi 6 in il proiettile sfiora il torace del Governatore nella tesi A (perde solo ~90 ft/s) e lo manca nella tesi B. Questo contraddice le ferite documentate.
- **Nuovo criterio**: «Torace del Governatore attraversato». Prima, se il proiettile mancava il Governatore, i criteri che lo riguardano sparivano e l'indice saliva (fino a 87). Ora una ricostruzione che manca la ferita perde punti. Con questo criterio soddisfatto, gli indici predefiniti salgono di un punto, a 86 e 78.

## Polso e coscia del Governatore

Dal Rapporto Warren (cap. III):
- **Polso**: ingresso sul dorso dell'avambraccio destro, uscita sul palmo, osso fratturato con frammenti di metallo.
- **Coscia**: puntura di 1 cm 5–6 in sopra il ginocchio sinistro, con poco danno («bassa velocità», proiettile fermato dopo la pelle).
- **Prove dell'esercito**: un proiettile intatto perde ~400 ft/s nel torace del Governatore. Gli esperti conclusero che il proiettile imbardava già fra i due uomini e perse di più.

Nel modello:
- **Imbardata fra i due uomini**: il proiettile esce dal collo a ~3° e ondeggia; all'ingresso nel Governatore è a ~11°. Il foro allungato della giacca (5/8 × 1/4 in) ne suggerisce ~20. Nel torace tocca la quinta costola e perde **388 ft/s** (prove: ~400): vedi «La quinta costola del Governatore».
- **Cosce**: sono ora separate e non ruotano con il busto.
- **Polso**: la sua posizione non è documentata, quindi è **dedotta**. Sta sul tragitto dopo l'uscita dal torace, nel primo punto raggiungibile dalla spalla destra (≤ 2 ft) sopra le cosce. Il risultato è 1,15 ft dalla spalla, plausibile. Il proiettile lo attraversa di traverso (~91°), da ~1385 a ~1000 ft/s.
- **Percorso dopo il polso, prima**: con le cosce in avanti e orizzontali il proiettile passava ~3 in sopra e ~5 in a destra della coscia sinistra nel punto documentato. Poi attraversava lo schienale del sedile anteriore, che il volo ignorava, e finiva nell'addome e nella coscia dell'agente seduto davanti. Nessun reperto descrive un colpo all'agente.
- **Percorso dopo il polso, ora**:
  - **Postura delle gambe e deviazione sul polso, dedotte** (`deduceLegs`, chiamata da `deduceWrist`). È la combinazione più vicina a «gambe in avanti e orizzontali, nessuna deviazione» per cui il proiettile entra prima nella coscia sinistra 5–6 in sopra il ginocchio.
    - Le cosce ruotano verso destra sulle anche e le ginocchia possono salire: il poco spazio per le gambe è documentato.
    - La deviazione sull'osso è pesata con la dispersione che il modello già dà a un proiettile che imbarda (~16° a 1σ al polso).
    - Risultato per la tesi A: gambe 10° a destra, ginocchia alzate di 6°, deviazione di ~18° sull'osso del polso (14° a sinistra, 11° in basso, 1,1σ). Ingresso nella coscia 4,5 in sopra il ginocchio. Il ginocchio preme ~6,5 in nell'imbottitura dello schienale anteriore.
    - Per la tesi B (Z223) servono gambe 2° a destra, ginocchia alzate di 16° e una deviazione di ~22° (2σ).
  - **Schienale del sedile anteriore**: ora è materiale per il proiettile intero (imbottitura, molle e telaio, con la densità del tessuto: schema). I frammenti continuano a usarlo come punto d'arrivo.
  - **Esito**: polso → coscia sinistra → schienale anteriore. L'agente non viene più colpito.
- **Coscia sinistra, velocità**: resta il problema aperto. Il proiettile entra nella coscia a ~1000 ft/s e la attraversa (esce a ~850 ft/s), mentre la ferita documentata è da bassa velocità, con il proiettile fermato dopo la pelle. Nel Monte Carlo la zona documentata della coscia è colpita nel ~23% dei casi, l'arresto superficiale mai. È la parte della sequenza a proiettile unico che il modello **non** ricostruisce. Il criterio "Coscia sinistra: fermato a poca profondità" la segna fuori fascia.

### Velocità d'ingresso nella coscia

`thighBudget` in `src/forense/body.ts`. È il riquadro «Velocità d'ingresso nella coscia sinistra» nella scheda della postura del Governatore, sotto il pulsante del Monte Carlo di polso e coscia.

![Velocità d'ingresso nella coscia](docs/velocita-coscia.png)

- **Soglia della pelle corretta**: prima era 200 ft/s per qualunque proiettile e orientamento. Ora è un'energia per area presentata di 19,1 J/cm², misurata da DiMaio e Copeland (1982) su arti umani con un .38 da 113 grani (58 m/s).
  - Con questa soglia la ferita documentata (perfora la pelle e si ferma entro 1,5 in) è compatibile con un ingresso di **118–138 ft/s di base** o 118–133 di punta. Di traverso resta impossibile: per perforare la pelle servono 284 ft/s, ma sopra 182 non si ferma entro 1,5 in.
  - I frammenti usano la stessa densità d'energia: un frammento da 1 grano ha bisogno di ~540 ft/s, perché più leggero.
- **Velocità del modello**: nel percorso medio della tesi A il proiettile entra nella coscia a ~1000 ft/s, cioè 7 volte il massimo compatibile.

| Che cosa servirebbe | Valore necessario | Nel modello | Prezzo |
|---|---|---|---|
| Più energia persa nel polso | 99% dell'energia d'ingresso | 48% | deformazione forte, contro un proiettile di 158,6 grani poco appiattito |
| Più velocità persa nel torace | ~1580 ft/s | ~390 ft/s | le prove dell'esercito danno ~400, «di più» se imbarda |
| Tessuto della coscia più resistente | ~360 MPa | 1 MPa | valori da osso o materiali rigidi |

**Lettura**: la correzione della soglia della pelle è fisica e documentata e apre la finestra. La velocità però non si corregge senza contraddire un altro reperto: il proiettile della barella, le prove nel torace o la natura del tessuto. È il punto in cui la sequenza a proiettile unico del modello non si chiude, e resta segnato fuori fascia nel criterio «Coscia sinistra: fermato a poca profondità».

## Imbardata tarata sulla gelatina

Fino alla 0.8.0 il proiettile cominciava a girarsi dopo 7 in di tessuto, a 12° per pollice, e in aria continuava a 12° per piede. Così dopo 38 cm di gelatina era a 96°, mentre nelle prove di Sturdivan (1 HSCA 385–423) il proiettile del Carcano li attraversa quasi dritto. Dalla 0.8.1 la legge è un'altra (`yawInTissue` e `yawInAir` in `src/forense/body.ts`):

- **Nel tessuto**: dθ/dx = k·sin θ. Il momento che gira il proiettile è nullo di punta e di base e massimo di traverso. Una piccola imbardata raddoppia ogni 4,5 in per il Carcano, 1,45 in per il 7,62 mm M80 e 0,65 in per il 5,56 mm. Non dipende dalla velocità, come disse Sturdivan.
- **In aria, dopo un corpo**: il proiettile conserva la spinta ricevuta e si comporta come una trottola libera. L'asse ondeggia, un'oscillazione completa ogni 9,6 ft per il Carcano (dal passo di rigatura e dalle misure del proiettile); se la spinta è forte si capovolge.
- **All'arrivo**: 1° sul primo corpo. Sturdivan parla di imbardata molto bassa, «forse meno di un grado», a circa 100 m.

![Quanto si gira il proiettile nella gelatina: prima, ora e nelle prove](docs/imbardata-gelatina.png)

I due valori del Carcano (1° e 4,5 in) non si separano con la sola gelatina: 0,5° con 3,5 in e 1,5° con 5,5 in danno la stessa uscita. Con tutte e tre le coppie gli indici sono gli stessi.

Con la sola gelatina il torace del Governatore frenava troppo poco: 169 ft/s contro i ~400 stimati dalle prove. La vecchia imbardata, troppo rapida, compensava una cosa che al modello mancava: la costola.

## La quinta costola del Governatore

Il proiettile seguì la quinta costola e ne asportò ~10 cm (deposizione del dottor Shaw). Dalla 0.8.1 il torace del Governatore ha questo contatto (`yawAfterRib` in `src/forense/body.ts`):

- **Dove**: dopo 1,5 in di torace (`ribAtIn`). È un'ipotesi: Shaw colloca il tratto asportato fra la linea ascellare media e quella anteriore.
- **Che cosa fa**: un urto con l'osso, come al polso, e una spinta che gira il proiettile di 41° (`ribYawDeg`). Secondo Shaw l'osso è spugnoso e resiste poco: per questo lungo la costola il banco non aggiunge resistenza. La velocità si perde perché il proiettile si gira.
- **Taratura**: la spinta è l'unico numero scelto. Riproduce la prova di Edgewood sulle capre, con una costola colpita: da 1929 a 1664 ft/s (Olivier, 5 H 80).
- **Controllo indipendente**: Olivier vide sullo schermo, dietro la capra, un'impronta lunga quasi come il proiettile, cioè di traverso. Nel banco esce a 62° e nel primo piede arriva a 145°. Questo non è entrato nella taratura.
- **Rottura**: la costola non rompe il proiettile, come nelle prove. Al polso arriva a 1386 ft/s, sotto la soglia di rottura (1500), quindi resta intero, come quello della barella.

**Il punto debole**: nessuna fonte dà lo spessore della capra. Il Rapporto Warren (p. 107) porta i 265 ft/s misurati a ~400 per il Governatore «considerando la sua corporatura», cioè 1,5 volte. Lo stesso rapporto, sui 6,2 in del torace nel banco, dà 4,1 in. Quindi i 388 ft/s del Governatore sono vicini ai 400 in parte per costruzione, e non sono una conferma. Con altri valori, ritarando ogni volta la spinta sulla capra:

| Capra | Contatto nel Governatore | Spinta | Persi nel suo torace | Coscia | Indice tre colpi / Z257 / staccionata |
|---|---|---|---|---|---|
| 3,5 in | 1,5 in | 53° | 429 ft/s | 985 ft/s | 85 / 88 / 78 |
| **4,1 in** | **1,5 in** | **41°** | **388 ft/s** | **998 ft/s** | **85 / 88 / 78** |
| 5 in | 1,5 in | 31° | 338 ft/s | 1040 ft/s | 84 / 88 / 78 |
| 6 in | 1,5 in | 23° | 291 ft/s | 1107 ft/s | 84 / 87 / 78 |
| 4,1 in | 0,75 in | 36° | 397 ft/s | 990 ft/s | 85 / 88 / 78 |
| 4,1 in | 2,5 in | 53° | 380 ft/s | 1011 ft/s | 85 / 88 / 78 |

**I tre passaggi**:

| | 0.8.0 | Solo gelatina | 0.8.1: gelatina e costola | Documentato |
|---|---|---|---|---|
| Carcano dopo 38 cm di gelatina | 96° | 10° | **10°** | quasi dritto |
| Ingresso nel dorso del Governatore | 25° | 11° | **11°** | ~20° dal foro della giacca (stima) |
| Velocità persa nel suo torace | 357 ft/s | 169 ft/s | **388 ft/s** | ~400 ft/s (stima) |
| Uscita dal torace | 1417 ft/s | 1605 ft/s | **1386 ft/s** | 1100–1300 ft/s (stima di Sturdivan) |
| Ingresso nel polso | 90° | 34° | **91°** | molto imbardato (Olivier) |
| Ingresso nella coscia sinistra | 1025 ft/s | 1357 ft/s | **998 ft/s** | 118–138 ft/s |
| Indice, tre colpi / mancato a Z257 / staccionata | 85 / 88 / 78 | 83 / 86 / 78 | **85 / 88 / 78** | |

**Lettura**: gli indici tornano quelli di prima, ma ora il modello rispetta insieme la gelatina e le capre. La ferita alla coscia resta il punto che non si chiude. Nella tesi B il proiettile percorre solo 2,6 in di torace e ne perde 145 ft/s: il criterio resta fuori fascia. Le altre costole, del Governatore e degli altri occupanti, non ci sono, perché nessun reperto le dice colpite.

## Deformazione sull'osso

A ogni urto con un osso il proiettile perde una quota d'energia per deformazione e frattura: `boneDeformLoss`, predefinito 15% di traverso, 30% di questa di punta. Anche la deviazione cresce con l'imbardata: `boneYawDeflectGain`, σ = σ_osso × (1 + k·sin²).

Il Monte Carlo "Polso e coscia" (scheda del Governatore) lancia 300 percorsi con deviazioni casuali dopo il torace e conta quelli che producono la ferita documentata alla coscia sinistra, 5–6 in sopra il ginocchio: ingresso lento (≤ 400 ft/s) oppure ferita tangente.

Risultati (tesi Commissione, Z210):

| Energia assorbita sul polso | Velocità all'uscita dal polso | Coscia nella zona | Ingresso lento |
|---|---|---|---|
| 15% | ~1000 ft/s | ~23% | 0% |
| 40% | ~780 ft/s | ~23% | 0% |
| 80% | ~300 ft/s | ~24% | 0,3% |
| 90% | si ferma nel polso | ~17% | 0% |

La velocità è quella del percorso medio. Le ferite tangenti sono al massimo lo 0,3% dei casi.

**Lettura**: dentro il modello la ferita lenta alla coscia non compare quasi mai, nemmeno quando l'osso assorbe l'80% dell'energia. Fra attraversare il polso ancora veloce e fermarsi lì dentro il margine è strettissimo: per arrivare alla coscia sotto i 138 ft/s il polso dovrebbe assorbire in tutto il 99% dell'energia. Questo implica un proiettile fortemente deformato. Il proiettile trovato sulla barella pesava invece 158,6 grani su 160–161 ed era meno appiattito di quello delle prove (Rapporto Warren, cap. III). Qui modello e reperti non si conciliano. Cosa resta fuori dal modello: forma e orientamento reali del polso e della coscia, proiettile che entra nella coscia di base, dinamica reale della frattura.

## Ingresso di base e resistenza del tessuto

- **Resistenza del tessuto** (termine di Poncelet): nei tessuti e nell'osso, oltre alla resistenza che cresce con il quadrato della velocità, c'è ora una resistenza propria del mezzo, a = σ·A/m. Il valore è 1 MPa per i tessuti molli e 6 volte tanto per l'osso, con l'area presentata che cresce di traverso. A bassa velocità è il termine che domina. Il Cd stabile è stato ritarato a 0,25: l'uscita dal collo è 1776 ft/s (documentato 1772–1779). La perdita nel torace del Governatore saliva allora a ~390 ft/s; con l'imbardata tarata sulla gelatina e la quinta costola è 388 (prove: ~400).
- **Orientamento**: il proiettile può continuare a ruotare oltre il traverso fino ad avanzare di base (Cd di base 0,9).
- **Velocità d'ingresso per fermarsi entro 1,5 in nel tessuto molle**: ~135 ft/s di punta, ~180 di traverso, ~140 di base. L'ingresso di base **non** aiuta: una base piatta frena meno di un proiettile di traverso.
- **Coscia sinistra**: l'esito documentato è "fermato dopo la pelle", contato come arresto entro 1,5 in. Nel Monte Carlo polso → coscia non compare mai, per nessuna quota d'energia assorbita dal polso (fino al 97%). Quando colpisce la coscia, il proiettile arriva quasi sempre di base, l'orientamento che più si avvicina alla ferita documentata, ma troppo veloce. Quelli rallentati dal polso si fermano prima. Con la soglia della pelle precedente (200 ft/s fissi, una stima) la finestra fra "perfora la pelle" e "si ferma entro 1,5 in" era vuota. Con la soglia per energia e area (vedi «Velocità d'ingresso nella coscia») si apre di punta e di base, non di traverso.

## Esplorare qualunque postazione

- **Colpo attivo** (selettore sopra la vista 3D): "Posa la postazione con un clic" usa il punto toccato nella scena. Sul terreno la postazione sta a 4,5 ft di quota; su una facciata sta mezzo piede dentro, cioè a una finestra; su un tetto sta sopra. "Postazione = camera" usa la posizione della camera, per esempio in prima persona.
- **Scheda "Esplora le postazioni"**: per il colpo scelto prova una griglia a 10 o 20 ft su tutta la piazza, alla quota scelta (in piedi, su un'auto, 2°, 4° o 6° piano, tetti). Per ogni punto calcola l'indice di aderenza del colpo; c'è l'opzione di includere frammenti e reperti, più lenta. Il calcolo gira in un worker e la mappa viene disegnata sul terreno. L'elenco mostra le postazioni del banco per confronto e le migliori alternative distanti fra loro almeno 50 ft, ognuna con "Guarda" e "Applica alla tesi".
- **Ostacoli** (`obstacles.ts`): deposito, Dal-Tex, County Records, Criminal Courts, annesso e impalcato del sottopasso, con le dimensioni della scena. Chi spara dall'interno di un edificio è ammesso solo se il raggio esce dalla facciata entro 3 ft, cioè da una finestra. "Altri edifici sulla linea di tiro" è un vincolo netto. Staccionata, pergole, terreno e cartello fermano la linea di vista dello strumento «Misura», ma non entrano nel calcolo dei colpi.

Link di verifica: `?tab=postazioni&esplora=1` (worker) oppure `esplora=sync` (thread principale, griglia a 25 ft).

## Ferita al collo come ingresso (Perry)

`throatEntryAnalysis` in `src/forense/analysis.ts`, pulsante nella scheda della postura del Governatore.

**Fonti**:
- [Conferenza stampa di Parkland](https://22november1963.org.uk/jfk-assassination-documents/parkland-hospital-press-conference), 22 novembre 1963. Perry descrisse la piccola ferita «quasi sulla linea mediana», «sotto il pomo d'Adamo», come un ingresso: il proiettile «sembrava venirgli contro».
- [Deposizione di Perry](https://www.jfk-assassination.net/russ/testimony/perry_m1.htm), Commissione Warren, vol. III. Ferita di ~5 mm, circa circolare, bordi «puliti». Dal solo aspetto non poteva dire se fosse un ingresso o un'uscita: «poteva essere l'una o l'altra».

**Analisi**: per ogni postazione frontale e per ogni fotogramma fra Z190 e Z225, la linea di tiro fino alla gola (linea mediana, ~2 in sotto la ferita al dorso; schema) è libera, oppure incontra prima il parabrezza (che non fu forato), la cornice cromata o un altro occupante?

| Postazione | Provenienza nel sistema dell'auto | Linea di tiro |
|---|---|---|
| Staccionata (punto del banco) | da 34–49° a destra, ~2° dall'alto | libera in tutti i fotogrammi |
| Sottopasso, sopra Elm | da 10–17° a destra, quasi orizzontale | libera |
| Sottopasso, sopra la corsia sud | da 5–11° a destra | attraversa il parabrezza a Z190–Z195, poi libera |

**Lettura**:
- Geometricamente un colpo da davanti può raggiungere la gola senza ostacoli, sia dalla staccionata sia dal sottopasso. Il sottopasso, con Elm in discesa, è all'altezza dell'auto.
- La geometria però non basta. Con un ingresso alla gola mancherebbe un'uscita corrispondente, e il referto non trovò proiettili nel corpo; inoltre il referto descrive la ferita al dorso come ingresso.
- La retta dalla ferita al dorso alla gola, prolungata in avanti, scende di ~20° e incontra il torace del Governatore: è il tragitto del colpo al dorso della Commissione.
- Il banco non simula un proiettile che si ferma nel collo: segnala solo se la linea è libera.

## Testimoni e acustica

`src/forense/acoustics.ts`, scheda «Testimoni e acustica». Per ogni colpo e ascoltatore calcola:

- **colpo di volata**: onda sferica, 157 dB a 1 m, con direttività verso la linea di tiro;
- **schiocco supersonico**: onda N del cono di Mach, 145 dB a 1 m di distanza dalla traiettoria, attenuazione d^−3/4. Esiste solo se l'ascoltatore è dentro il cono, e il primo arrivo è il minimo di t + |L − p|/c lungo il tratto supersonico;
- **eco di primo ordine** di volata e schiocco, con il metodo delle sorgenti immagine, su: facciate sud ed est del deposito, Dal-Tex, County Records, Criminal Courts, annesso e sottopasso (con le aperture delle strade);
- **direzione percepita** per effetto di precedenza: il primo fronte, salvo un arrivo almeno 10 dB più forte entro 40 ms. Viene assegnata al luogo più vicino in azimut (deposito, knoll/staccionata, sottopasso, Dal-Tex, strada verso l'auto; oltre 35° è "indefinita"), insieme all'errore rispetto alla volata vera;
- **due eventi**: schiocco e volata separati da più di 50 ms.

I testimoni hanno posizioni schematiche, salvo Zapruder e gli occupanti, che vengono dal banco. Non riporto dichiarazioni di nessuno: il pannello mostra solo ciò che la fisica fa arrivare in quel punto. Per ogni ascoltatore ci sono una cronologia degli arrivi, l'ascolto spazializzato in cuffia (HRTF, anche rallentato 10×) e "Guarda da qui". Si può aggiungere un ascoltatore nella posizione corrente della camera 3D.

La **mappa acustica** colora il terreno a passi di 5 ft secondo la direzione percepita per il colpo scelto: tinta piena dove arriva prima lo schiocco, più scura dove arriva prima la volata.

Livelli, direttività e soglie sono stime di letteratura generale, non misure fatte a Dealey Plaza.

## Valutazione

Ogni criterio ha uno scarto normalizzato: 0 significa che coincide con il riferimento, 1 che è sul limite della tolleranza. Gli esiti sono:
- **dentro** fino a 1;
- **bordo** fino a 2;
- **fuori** oltre 2.

L'indice è la media pesata di exp(−scarto²/2) × 100. Misura la coerenza con i dati scelti, non la probabilità che una tesi sia vera.

- **Realismo della ricostruzione**: parametri fisici confrontati con le misure documentate (cinepresa a 18,3 fps, 2160 ft/s, 1904 ft/s a 180 ft, meteo di Love Field, otturatore 2,3 s) e chiusura sul rilievo del 1964.
- **Realismo del motore 2004**: lo stesso metro applicato alle costanti del gioco.
- **Aderenza di una tesi**: i vincoli netti di Elm (traiettoria risolta, chioma, deposito, allineamento sul passeggero anteriore, otturatore) più criteri morbidi (postazione schematica, posizione dell'auto estrapolata).
- **Robustezza**: quota di 300 varianti dell'ambiente in cui la tesi non ha vincoli netti fuori fascia. Le incertezze sono dichiarate in `montecarlo.ts`.

## Limiti dichiarati

- Elm segue in pianta la curva vera (OpenStreetMap) e in quota un piano inclinato fra le stazioni del rilievo. Il profilo del poggio è uno schema.
- Gli occupanti dell'auto sono manichini nelle posizioni del banco: dorso, capo e anteriore seguono il modello, gli altri sono uno schema. Non si simulano ferite.
- Edifici di contorno, lampioni, pergola e staccionata sono schemi di contesto.
- Una misura fra due punti vale quanto le loro posizioni: se una è uno schema o una stima, lo è anche il risultato.
- Il modello non usa il filmato Zapruder: la timeline usa la sua numerazione dei fotogrammi come orologio.
