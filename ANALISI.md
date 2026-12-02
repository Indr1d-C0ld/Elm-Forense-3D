# JFK Reloaded: analisi delle due versioni

Data: 29/11/2026. Materiale: `pre_assets/`.

| Pacchetto | Contenuto |
|---|---|
| `JFK-Reloaded_Win_EN_Setup-Version-11.exe` (installer NSIS, 22,7 MB) | versione originale 1.1 di Traffic Management Ltd. (2004-05) |
| `JFK-Reloaded_Win_EN_Pre-Modded-Version-11.zip` (ZIP non compresso, 16,7 MB) | cartella `JFKME/` con la stessa 1.1, già modificata da un modder (file datati 2006-2007) |

Il materiale estratto è in `work/`:
- `work/setup/`: installer estratto con 7z.
- `work/premod/JFKME/`: ZIP estratto.
- `work/x_*`: contenuto dei WAD.
- `work/ghidra/`: progetto Ghidra, script di decompilazione e output `.c`.

## 1. Inventario

| File | Setup | Pre-Modded | Note |
|---|---|---|---|
| `JFK Reloaded.exe` | 2.453.504 B, compilato il 22/02/2005 | stessa dimensione | **11 byte diversi** (§4) |
| `JFKRExtraOptions.exe` | 364.544 B | stessa dimensione | solo la risorsa VERSIONINFO è cambiata (§5) |
| `core000.wad` | 39.584.105 B | +50 B | dati di gioco modificati (§6) |
| `hires000.wad` | 27,1 MB | **assente** | 195 file, di cui 191 sono versioni ad alta risoluzione di file già in core; si attivano con lo switch `-hires` |
| `JFKINF.BIN` | 4,7 KB, PE Win32 | **assente** | modulo licenza "DISKINF" (attivazione e registrazione) |
| `help.html`, `License.txt`, `uninst.exe` | presenti | assenti | — |
| `ReadMe.txt` | — | identico | — |

## 2. Motore e tecnologia

- Eseguibile Win32 C/C++ (MSVC), non packerizzato e non strippato, con stack cookie. Usa Direct3D 8 (D3DX8 shader assembler), DirectInput, DirectSound e DirectMusic, e libjpeg.
- Il motore interno usa il prefisso `bz_` per console e comandi (`bz_Wireframe`, `bz_ModelDebug`, `bz_ClampFPS`, `bz_Nav_*`). I percorsi originali di sviluppo sono `C:\DEV\YKK\DATA\...` (YKK è il nome in codice del progetto).
- Online: `score.jfkreloaded.com/{score,activate,email}.aspx`, `tokens.asp`, `pay.asp`. I server non esistono più.
- Switch da riga di comando trovati nelle stringhe: `-hires`, `-blood`, `-novsync`, `-set_fps`, `-particles_off`, `-vehicle_shadows_off`, `-environment_complexity`, `-motorcade_complexity`, `-invert_mouse`, `-unreg`, `-proxy`, `-prerender`. Ci sono anche switch criptici di 3 lettere: `-hag -kidney -oesophagus -pag -tag -tmg -tvb -xmg -xpa -lka`.
- Comandi nascosti: `DEBUG` ("Activates hidden debug commands") e i binding `CHEAT_CAM`, `CHEAT_DRIVE_CAR`, `CHEAT_HALT_CARS`, `CHEAT_ZAPRUDER`, `CHEAT_NEXT_ACTOR`, `CHEAT_TOGGLE_FREEZE_SCRIPT`, `BULLET_CAM`.

## 3. Formato WAD (ricostruito)

Estrattore: [`work/wadtool.py`](work/wadtool.py), che offre i comandi `list` ed `extract`.

```
header  : u32 magic=0x01011234, u32 0, u32 strtab_size, u32 n_files, u32 n_dirs
strtab  : nomi ASCII terminati da \0, deduplicati (lo stesso nome è riusato da più percorsi)
record  : 16 byte ciascuno, albero in pre-order
  dir   : (name_off, n_files, n_subdirs, 0)  -> prima le sottocartelle (ricorsivamente), poi i file
  file  : (name_off, size, abs_offset, 0)
dati    : non compressi, scritti dalla fine del file verso l'inizio
```

`core000.wad` contiene 1172 file in 97 cartelle e `hires000.wad` ne contiene 195. Tipi di asset:

| Est. | N. | Formato |
|---|---|---|
| `.MTL` | 437 | materiale binario (header `07 04 01 00`) |
| `.TDX` | 227 | texture con header di 12 byte seguito da un FourCC DXT1/DXT5 |
| `.MDL` | 180 | mesh (magic `45 23 09 05`) |
| `.ANM` | 121 | animazioni a ossa (rig 3ds Max Biped: `Bip01 Spine`, `Bip01 Pelvis`…) |
| `.TXT` | 98 | configurazione e script in chiaro, a sezioni `[SEZIONE]` e `<TAG>` |
| `.CNT` | 78 | scene graph o contenitori (magic `45 23 00 03`) |
| `.WAV` | 29 | PCM 16 bit |
| `.RBA` | 2 | lembo e frammenti della ferita alla testa (`JFKWOUND/FLAP.RBA`, `JFKFRAGS/FRAGS.RBA`) |

Contenuti principali:
- 33 tipi di personaggio in `CHARACTERS/TYPES`: JFK, Jackie, i Connally, Oswald, agenti del Secret Service, motociclisti della polizia, LBJ…
- 12 veicoli: la limousine presidenziale (LIMO), il Cadillac di scorta, le moto, il bus e le auto del corteo.
- La mappa `TRACKS/LEVELS/DEALEY_PLAZA` (129 file, tra cui il sesto piano del Texas School Book Depository `6F*.MDL`) e l'ambiente `DALLAS`.
- Lo script del livello `SCRIPT.TXT` (74 KB), che definisce 109 attori, 49 azioni e le reazioni agli eventi `SHOT`, `FATAL_SHOT` e `CASUALTY`.

## 4. Eseguibile: le 4 patch del Pre-Modded

Tutte le modifiche sono nel pool di costanti float di `.rdata`. Il codice non è stato toccato.

| Offset file | VA | Originale | Modded | Significato (verificato con Ghidra) |
|---|---|---|---|---|
| `0x26C` | header `.rdata` | `0x40000040` (R) | `0xC0000040` (RW) | la sezione `.rdata` diventa scrivibile. Non serve a una patch statica: fa pensare a un trainer o a modifiche in memoria a runtime |
| `0x1E7688` | `0x5E7688` | **9.80665** | 0.0 | **gravità**. In `FUN_005a0910` (integrazione del proiettile, a passo `dt` ≤ 0.02 s) è l'unico uso: `v_drop += g·dt` |
| `0x1E70E0` | `0x5E70E0` | **1.5** | 0.0 | **tempo di riarmo dell'otturatore**. In `FUN_005a1ca0` lo stato del fucile passa 0→1 dopo 0.5 s (otturatore) e 1→2 dopo 1.5 s (pronto). `FUN_005ac390` spara solo con stato 2 |
| `0x1E7248` | `0x5E7248` | **60.0** | 9 999 999 | **fine della sessione**. `FUN_0059ef40` (sparo) imposta `deadline = t_sparo + 60`; quando scade, `FUN_00598ca0` avvia la dissolvenza e chiude la partita. Con la patch la simulazione non termina più dopo il primo colpo |

Dettagli balistici emersi dalla decompilazione:
- Il proiettile parte a **563,88 m/s (1850 ft/s)**, la velocità del Mannlicher-Carcano. Ci sono 40 slot proiettile da `0x14A0` byte.
- Lo spostamento verticale per passo è `v_drop·dt + 4.903325·dt²`. La costante `g/2` (`0x5E768C`) **non è stata patchata**, quindi col mod resta una piccola caduta che non si accumula: la traiettoria diventa quasi rettilinea.
- Velocità minima 30,48 m/s (100 ft/s). Perdita di energia agli impatti: `v -= v·dt·0.2032`.

**Effetti collaterali del mod.** Le costanti 1.5 e 60.0 sono condivise dal compilatore con altre funzioni:
- 1.5 è usata in 24 punti, tra cui camera, rendering (`DAT_005fd808 * 1.5`) e posizionamento di oggetti in `FUN_005ba0a0`.
- 60.0 è usata in 8 punti, tra cui il layout dell'HUD in `FUN_005ae4b0` (offset di 60 px) e `FUN_004b0e90`.

Azzerarle o gonfiarle altera quindi anche queste parti, non solo la meccanica voluta.

## 5. JFKRExtraOptions.exe

Il codice è identico. La sezione `.rsrc` è stata ricostruita, probabilmente con Resource Hacker: tutte le risorse sono uguali tranne VERSIONINFO, dove `CompanyName` "TODO: <Company name>" diventa vuoto e `FileDescription` "TODO…" diventa "JFK Configuration Utility". La modifica è solo cosmetica.

## 6. core000.wad: modifiche ai dati

La TOC (offset e dimensioni) è **identica**: il modder ha riscritto i dati in place, mantenendo le stesse lunghezze. Per recuperare spazio ha tolto commenti e righe vuote e ha accorciato i nomi delle azioni (`PersonKilled`→`K`, `SpecialPersonKilled`→`SK`, `PersonInjured`→`I`, `ClintsRun`→`R`). 38 file cambiano:

1. **`SCRIPT.TXT`**: gli attori passano da 109 a 293 (+184).
   - Un'auto Mercury chiamata **"lol"** è ferma (`CONSTANT_SPEED 0` sul `LimoPath`, posizione 1170) e invisibile (`RENDER_LEVEL 0`). Fa da ancora per **183 spettatori** agganciati con `BIND_CHARACTER`: cloni dei modelli PLandis, JReady, LJohnson e WMcIntyre, cioè folla aggiunta lungo il percorso.
   - Aggiunto un attore **"the Second Gunman"** (modello JReady) con `PLACEMENT 50,.8,-85`.
   - La "Clint's Run" (la corsa di Clint Hill verso la limousine) cambia parametri da `0,0` a `50,10`.
   - Gli occupanti dell'auto di testa sono riassegnati: prima erano sul Bus #2, ora sono sulla "Lead car".
2. **32 file `CHARACTERS/TYPES/*.TXT`**: nella versione originale solo `JFK.TXT` ha `<HEAD_WOUND>` e `[HEAD_WOUND_DETAILS]` (`jfkwound/flap.rba`, `jfkfrags/frags.rba`). Il mod li copia su **tutti** i personaggi, così chiunque colpito alla testa riceve lo stesso effetto.
3. **`TEXT.TXT`**:
   - Aggiunti codici colore `@C(n)` alle schermate introduttive.
   - "Play" diventa "Kill" e "You have a rifle." diventa "You have an assault rifle.".
   - La stringa `[NOT_ALLOWED_IN_DEMO]` finisce fuori dai limiti della TOC (sono i 50 byte in più in coda al WAD).
4. **`ENVIRONMENT.TXT`** (Dallas): un valore normalizzato (`0.000000`→`0.0000`) e il commento `//Camo`. **`LEVEL.TXT`**: è cambiato solo lo spazio bianco.
5. **`SOUNDS/PRESIDENTS DEAD.WAV`**: ha la stessa durata (37,25 s) e un RMS quasi uguale, ma solo il 24% dei campioni coincide. È un audio rimontato o rielaborato.

**Difetto del mod.** I file `TYPES/*.TXT` stanno uno dopo l'altro nel WAD, e il modder li ha riscritti come un unico blocco senza rispettare i confini dei singoli file. Il risultato è che molti file iniziano con un frammento del precedente (`DGRANT.TXT` comincia con `e_suit`) e finiscono con l'intestazione del successivo (`…0.090[BODYFORM]`). A diversi personaggi manca quindi la sezione `[BODYFORM]`, oppure ne hanno una spuria. Questo può causare personaggi con il modello di default o errori di caricamento; l'effetto non è stato verificato in esecuzione.

## 7. Sintesi

- **Setup v1.1**: è il gioco originale completo. Scenario unico (Dealey Plaza, 22/11/1963), in cui il giocatore spara dal sesto piano e viene valutato sulla ricostruzione della Commissione Warren. Include texture hi-res e modulo di licenza.
- **Pre-Modded "JFKME"**: stessa build, senza hi-res e senza licenza. Modifiche:
  - eseguibile: gravità azzerata, riarmo istantaneo, sessione senza fine;
  - dati: folla di 183 spettatori, "secondo tiratore", ferita alla testa su tutti i personaggi, testi alterati.

  È un mod "sandbox" fatto a mano con un editor esadecimale, funzionale ma con file corrotti ai confini.

## Strumenti usati

- `7z`, `unzip`, `rabin2` (radare2) per header e sezioni PE.
- Script Python per diff binario, parsing di WAD e `SCRIPT.TXT`, analisi WAV.
- Ghidra 11 headless: auto-analisi dell'eseguibile e script [`DecompAt.java`](work/ghidra/scripts/DecompAt.java), che decompila le funzioni dato un indirizzo, un riferimento (`ref:`) o una stringa (`str:`). Output in `work/ghidra/*.c`.
