import { useState, type ReactNode } from "react";

const TOUCH = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
const button = "border-rule bg-sheet min-h-11 border px-3 text-sm disabled:opacity-50";

function Notice({ children, bad }: { children: ReactNode; bad?: boolean }) {
  return (
    <div role="status" className={`bg-sheet flex flex-wrap items-center gap-x-4 gap-y-2 border px-3 py-1.5 text-sm max-sm:py-3 ${bad ? "border-oxide" : "border-brass"}`}>
      {children}
    </div>
  );
}

/** Avviso per chi ha aperto la ricostruzione di un altro: sta sopra la scena, perché finché c'è non si salva nulla. */
export function LinkNotice({ opened, onKeep, onBack }: { opened: "link" | "cambiato" | "rovinato"; onKeep: () => void; onBack: () => void }) {
  return (
    <>
      {opened === "rovinato" && (
        <Notice bad>
          <p className="min-w-60 flex-1 text-pretty">Il link è incompleto o rovinato: ho aperto la tua ultima ricostruzione. Fatti rimandare il link per intero.</p>
          <button type="button" className={button} onClick={onKeep}>
            Va bene
          </button>
        </Notice>
      )}
      {(opened === "link" || opened === "cambiato") && (
        <Notice bad={opened === "cambiato"}>
          <p className="min-w-60 flex-1 text-pretty">
            Stai guardando una ricostruzione aperta da un link. La tua è al sicuro: finché non scegli, qui non si salva nulla.
            {opened === "cambiato" && " Da quando il link è stato creato il modello è cambiato: i numeri possono essere diversi da quelli di chi te l'ha mandato."}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} onClick={onBack}>
              Torna alla mia
            </button>
            <button type="button" className={button} title="Prende il posto della tua ricostruzione salvata" onClick={onKeep}>
              Tieni questa
            </button>
          </div>
        </Notice>
      )}
    </>
  );
}

/** Link che riapre tutto e rapporto PDF. */
export function ShareBar({
  disabled,
  getLink,
  makeReport,
}: {
  /** durante la visita guidata tesi e parametri sono i suoi */
  disabled: boolean;
  getLink: () => string;
  makeReport: () => Promise<void>;
}) {
  const [link, setLink] = useState<{ url: string; copied: boolean } | null>(null);
  const [report, setReport] = useState<"pronto" | "lavoro" | "errore">("pronto");
  const share = async () => {
    const url = getLink();
    if (TOUCH && navigator.share) {
      try {
        await navigator.share({ title: "Elm Forense 3D", url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    const copied = await (navigator.clipboard?.writeText(url).then(() => true, () => false) ?? false);
    setLink({ url, copied });
  };
  return (
    <section aria-label="Condividi" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={button} disabled={disabled} title="Tesi, parametri, istante e inquadratura dentro un link" onClick={() => void share()}>
          {TOUCH && "share" in navigator ? "Condividi il link" : "Copia il link"}
        </button>
        <button
          type="button"
          className={button}
          disabled={disabled || report === "lavoro"}
          title="Le due tesi con valutazioni, balistica, parametri e fonti"
          onClick={() => {
            setReport("lavoro");
            // un respiro, perché il pulsante si aggiorni prima del calcolo
            window.setTimeout(() => void makeReport().then(() => setReport("pronto"), () => setReport("errore")), 40);
          }}
        >
          {report === "lavoro" ? "Preparo il rapporto…" : "Scarica il rapporto PDF"}
        </button>
        <p className="text-mute text-sm" role="status">
          {disabled ? "Disponibili fuori dalla visita guidata." : report === "errore" ? "Il rapporto non è riuscito: riprova." : link?.copied ? "Link copiato: chi lo apre trova tesi, parametri, istante e inquadratura come adesso." : ""}
        </p>
      </div>
      {link && !link.copied && (
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-mute">Il browser non ha permesso la copia: copia tu il link da qui.</span>
          <input readOnly className="border-rule bg-sheet min-h-11 w-full border px-2" value={link.url} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </section>
  );
}
