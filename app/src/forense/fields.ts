/** Campi modificabili dell'ambiente e della balistica terminale: li usano il banco, il link da condividere e il rapporto PDF. */
import type { TerminalParams } from "./body.ts";
import type { Environment } from "./model.ts";

type EnvKey = { [K in keyof Environment]-?: NonNullable<Environment[K]> extends number ? K : never }[keyof Environment];

export interface EnvField {
  key: EnvKey;
  label: string;
  unit: string;
  step: number;
  min?: number;
  max?: number;
  /** valore quando il campo manca */
  def?: number;
}

export const ENV_FIELDS: EnvField[] = [
  { key: "fps", label: "Cadenza cinepresa", unit: "fps", step: 0.1, min: 16, max: 20 },
  { key: "v0", label: "Velocità iniziale (C2766)", unit: "ft/s", step: 10, min: 1000, max: 3000 },
  { key: "bcG1", label: "Coefficiente balistico G1 (0 = perdita misurata a Edgewood)", unit: "", step: 0.01, min: 0, max: 2, def: 0 },
  { key: "tempF", label: "Temperatura", unit: "°F", step: 1 },
  { key: "pressureInHg", label: "Pressione", unit: "inHg", step: 0.01 },
  { key: "windMph", label: "Vento", unit: "mph", step: 1, min: 0, max: 40 },
  { key: "windFromDeg", label: "Vento da", unit: "°", step: 5 },
  { key: "elmAzimuthDeg", label: "Azimut di Elm (corda Z225–Z313)", unit: "°", step: 0.5 },
  { key: "elmCurve", label: "Curva di Elm (1 = vera, 0 = retta)", unit: "", step: 1, min: 0, max: 1, def: 1 },
  { key: "boltMinS", label: "Soglia otturatore", unit: "s", step: 0.1, min: 0.5, max: 6 },
  { key: "hRef", label: "Quota del dorso", unit: "ft", step: 0.1 },
  { key: "headUp", label: "Capo sopra il dorso", unit: "ft", step: 0.05 },
  { key: "yTrack", label: "Dorso, nord della mezzeria", unit: "ft", step: 0.1 },
  { key: "connallyFwd", label: "Anteriore, avanti", unit: "ft", step: 0.1 },
  { key: "connallyLat", label: "Anteriore, verso nord", unit: "ft", step: 0.05 },
  { key: "connallyDn", label: "Anteriore, più basso", unit: "ft", step: 0.05 },
  { key: "connallyYawDeg", label: "Governatore: rotazione del busto (+ a destra)", unit: "°", step: 5, def: 0 },
  { key: "connallyLeanDeg", label: "Governatore: inclinazione (+ indietro)", unit: "°", step: 5, def: 0 },
  { key: "connallyWoundRightIn", label: "Governatore: ferita a destra della mediana", unit: "in", step: 0.25, def: 7.25 },
  { key: "slumpFrame", label: "Anteriore piegato dal frame", unit: "Z", step: 1, min: 133, max: 9999 },
  { key: "slumpLeft", label: "Piegato verso sinistra", unit: "ft", step: 0.1 },
  { key: "slumpDown", label: "Piegato in basso", unit: "ft", step: 0.1 },
  { key: "foliageScale", label: "Scala chioma", unit: "×", step: 0.05, min: 0.5, max: 1.6 },
  { key: "toleranceIn", label: "Fascia passeggeri", unit: "in", step: 1, min: 1, max: 24 },
  { key: "curbS", label: "Cordolo di Main (Tague), stazione", unit: "ft", step: 5 },
  { key: "curbY", label: "Cordolo di Main (Tague), nord", unit: "ft", step: 1 },
  { key: "daltexS", label: "Dal-Tex, stazione", unit: "ft", step: 1 },
  { key: "daltexY", label: "Dal-Tex, nord", unit: "ft", step: 1 },
  { key: "daltexZ", label: "Dal-Tex, quota", unit: "ft", step: 0.5 },
  { key: "tagueS", label: "Main, stazione", unit: "ft", step: 5 },
  { key: "tagueY", label: "Main, nord", unit: "ft", step: 1 },
  { key: "tagueZ", label: "Main, quota", unit: "ft", step: 0.5 },
];

export const TERMINAL_FIELDS: { key: keyof TerminalParams; label: string; unit: string; step: number }[] = [
  { key: "grains", label: "Massa del proiettile", unit: "gr", step: 1 },
  { key: "caliberMm", label: "Calibro", unit: "mm", step: 0.01 },
  { key: "tissueRho", label: "Densità tessuti", unit: "g/cm³", step: 0.01 },
  { key: "boneRho", label: "Densità osso", unit: "g/cm³", step: 0.05 },
  { key: "cdStable", label: "Cd stabile", unit: "", step: 0.01 },
  { key: "cdTumble", label: "Cd di traverso", unit: "", step: 0.05 },
  { key: "yawStartDeg", label: "Imbardata all'arrivo sul primo corpo", unit: "°", step: 0.5 },
  { key: "yawDoubleIn", label: "Tessuto in cui l'imbardata raddoppia", unit: "in", step: 0.5 },
  { key: "skullIn", label: "Spessore cranico", unit: "in", step: 0.01 },
  { key: "sigmaTissueDeg", label: "Deviazione nel tessuto", unit: "°/√in", step: 0.1 },
  { key: "sigmaBoneDeg", label: "Deviazione per strato d'osso", unit: "°", step: 0.5 },
  { key: "skinEAJcm2", label: "Pelle: energia per area per perforarla (DiMaio e Copeland 1982: 19,1)", unit: "J/cm²", step: 1 },
  { key: "vStop", label: "Arresto nel tessuto", unit: "ft/s", step: 10 },
  { key: "vGlass", label: "Foratura del parabrezza, proiettile intero", unit: "ft/s", step: 25 },
  { key: "crackFromLeftIn", label: "Piombo nel vetro: dal bordo sinistro", unit: "in", step: 0.5 },
  { key: "crackFromTopIn", label: "Piombo nel vetro: dal bordo superiore", unit: "in", step: 0.5 },
  { key: "dentRightIn", label: "Ammaccatura: a destra dello specchietto", unit: "in", step: 0.5 },
  { key: "vFrag", label: "Rottura nell'osso sopra", unit: "ft/s", step: 50 },
  { key: "fragCount", label: "Numero di frammenti", unit: "", step: 1 },
  { key: "fragRetained", label: "Massa che esce dalla rottura", unit: "quota", step: 0.05 },
  { key: "fragBigShare", label: "Quota nei due frammenti grandi", unit: "quota", step: 0.05 },
  { key: "fragSpreadDeg", label: "Apertura della rosa (1σ)", unit: "°", step: 1 },
  { key: "fragSpeedFactor", label: "Velocità dei frammenti", unit: "× proiettile", step: 0.05 },
  { key: "fragCd", label: "Cd dei frammenti", unit: "", step: 0.05 },
  { key: "fragShape", label: "Fattore di forma", unit: "", step: 0.05 },
  { key: "glassCrackEA", label: "Incrinatura del vetro sopra", unit: "ft·lb/in²", step: 5 },
  { key: "glassPierceEA", label: "Foratura del vetro sopra", unit: "ft·lb/in²", step: 25 },
  { key: "chromeDentEA", label: "Ammaccatura della cornice sopra", unit: "ft·lb/in²", step: 5 },
  { key: "headYawDeg", label: "Testa: rotazione (+ verso la sua sinistra)", unit: "°", step: 5 },
  { key: "headPitchDeg", label: "Testa: flessione (+ mento in basso)", unit: "°", step: 5 },
  { key: "headRollDeg", label: "Testa: inclinazione (+ verso la spalla sinistra)", unit: "°", step: 5 },
  { key: "sprayWeight", label: "Rosa piegata dal percorso nel cranio", unit: "0–1", step: 0.1 },
  { key: "entryHigh", label: "Ingresso nel capo: 0 = referto di Bethesda, 1 = HSCA (Humes 1978), 2 = Humes all'HSCA 1977, 3 = lettura di Parkland", unit: "", step: 1 },
  { key: "fragAtExit", label: "Rottura all'uscita dal cranio (1 = sì)", unit: "", step: 1 },
  { key: "wsWidthIn", label: "Larghezza del parabrezza (non documentata; grezzo 66 in)", unit: "in", step: 1 },
  { key: "wsHeightIn", label: "Altezza del parabrezza lungo l'inclinazione (non documentata; grezzo 30 in)", unit: "in", step: 0.5 },
  { key: "nutationFt", label: "In aria dopo un corpo: un'oscillazione ogni", unit: "ft", step: 0.5 },
  { key: "ribAtIn", label: "Quinta costola del Governatore: toccata dopo", unit: "in", step: 0.25 },
  { key: "ribYawDeg", label: "Quinta costola: imbardata data dal contatto", unit: "°", step: 1 },
  { key: "boneDeformLoss", label: "Energia assorbita a ogni urto con l'osso (di traverso)", unit: "quota", step: 0.05 },
  { key: "tissueStrengthMPa", label: "Resistenza propria del tessuto (Poncelet)", unit: "MPa", step: 0.25 },
  { key: "boneStrengthFactor", label: "Resistenza dell'osso / tessuto", unit: "×", step: 1 },
  { key: "cdBase", label: "Cd di base (base piatta avanti)", unit: "", step: 0.05 },
  { key: "yawMaxDeg", label: "Imbardata massima (180 = può andare di base)", unit: "°", step: 15 },
  { key: "boneYawDeflectGain", label: "Deviazione sull'osso: aumento con l'imbardata", unit: "×", step: 1 },
  { key: "ricochet", label: "Rimbalzi su cornice, specchietto e vetro (1 = sì)", unit: "", step: 1 },
  { key: "ricochetCritDeg", label: "Rimbalzo sul metallo: angolo radente critico", unit: "°", step: 5 },
  { key: "ricochetRatio", label: "Rimbalzo: uscita / arrivo (angolo)", unit: "", step: 0.05 },
  { key: "ricochetScatterDeg", label: "Rimbalzo: dispersione", unit: "°", step: 1 },
  { key: "cabinSurfaces", label: "Abitacolo: bordi e montanti cromati, pannelli delle portiere (1 = sì)", unit: "", step: 1 },
];
