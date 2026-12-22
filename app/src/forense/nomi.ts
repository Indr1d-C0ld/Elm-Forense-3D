/** Come si leggono, a schermo e nel rapporto, i nomi usati nel codice. Stanno da soli perché la versione inglese traduce questi e lascia stare gli altri. */
import type { ArrivalKind } from "./acoustics.ts";
import type { CameraStatus } from "./cameras.ts";
import type { EvidenceItem } from "./evidence.ts";
import type { AimKind } from "./model.ts";

export const STATUS_NAME: Record<EvidenceItem["status"] | CameraStatus, string> = { documentato: "documentato", schema: "schema", misto: "misto", stima: "stima", ricercatore: "ricercatore" };

export const ARRIVAL_NAME: Record<ArrivalKind, string> = { volata: "volata", schiocco: "schiocco", "eco volata": "eco volata", "eco schiocco": "eco schiocco" };

export const AIM_NAME: Record<AimKind, string> = { dorso: "dorso", capo: "capo", anteriore: "anteriore", cordolo: "cordolo" };

export const QUALITY_NAME: Record<"alta" | "media" | "bassa", string> = { alta: "alta", media: "media", bassa: "bassa" };
