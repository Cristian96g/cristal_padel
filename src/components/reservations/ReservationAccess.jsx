import { React } from "../../vendor/runtime.js";
import { Button } from "../ui.jsx";
import { CLUB as club } from "../../config/club.js";
import { privateLink, lookupReservation } from "../../lib/reservations.js";
import {
  copyAccessText,
  sharedSchedule,
  shareSchedule,
} from "../../lib/reservationAccess.js";
import "./reservationAccess.css";

function CopyIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <rect x="8" y="8" width="12" height="13" rx="2" />
      <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
    </svg>
  );
}

export function ReservationAccess({ reservation }) {
  const [feedback, setFeedback] = React.useState("");
  const [manual, setManual] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const active = React.useRef(true),
    timer = React.useRef(),
    manualField = React.useRef();
  const downloads = React.useRef([]);
  React.useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      clearTimeout(timer.current);
      downloads.current.forEach(({ url, timer }) => {
        clearTimeout(timer);
        URL.revokeObjectURL(url);
      });
    };
  }, []);
  const notify = (message) => {
    if (!active.current) return;
    setFeedback(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (active.current) setFeedback("");
    }, 4000);
  };
  async function perform(operation) {
    if (busy) return;
    setBusy(true);
    setManual(null);
    setFeedback("");
    try {
      await operation();
    } catch {
      notify("No se pudo completar la acción. Volvé a intentarlo.");
    } finally {
      if (active.current) setBusy(false);
    }
  }
  async function copy(value, label, success) {
    const copied = await copyAccessText(value);
    if (!active.current) return;
    if (copied) notify(success);
    else {
      setManual({ value, label });
      notify(
        "No se pudo copiar automáticamente. Seleccioná y copiá el texto de abajo.",
      );
    }
  }
  async function download() {
    try {
      const current = await lookupReservation(reservation.token);
      const { createReservationPdf } =
        await import("../../lib/reservationPdf.js");
      const bytes = await createReservationPdf(
        current,
        club,
        privateLink(reservation.token),
      );
      if (!active.current) return;
      const url = URL.createObjectURL(
        new Blob([bytes], { type: "application/pdf" }),
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `Cristal-Padel-${current.code}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      downloads.current.push({
        url,
        timer: setTimeout(() => URL.revokeObjectURL(url), 30000),
      });
      notify("Comprobante PDF generado. Revisá las descargas de tu navegador.");
    } catch {
      notify(
        "No se pudo generar el PDF con el estado actualizado. Comprobá la conexión y reintentá.",
      );
    }
  }
  return (
    <section
      className="reservation-access"
      aria-label="Guardar y compartir mi reserva"
    >
      <div className="reservation-reference">
        <span>
          Código de referencia <strong>{reservation.code}</strong>
        </span>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          aria-label="Copiar código"
          onClick={() =>
            perform(() =>
              copy(reservation.code, "Código de referencia", "Código copiado"),
            )
          }
        >
          <CopyIcon />
        </Button>
      </div>
      <p className="reservation-help">
        Es una referencia para comunicarte con el club. Para consultar tu
        reserva necesitás el enlace privado.
      </p>
      <Button
        type="button"
        className="reservation-private-button"
        disabled={busy || !reservation.token}
        onClick={() =>
          perform(() =>
            copy(
              privateLink(reservation.token),
              "Enlace privado de mi reserva",
              "Enlace copiado",
            ),
          )
        }
      >
        <CopyIcon />
        Copiar enlace de mi reserva
      </Button>
      <p className="reservation-help">
        Guardá este enlace para volver a consultar tu reserva
      </p>
      <p className="reservation-privacy">
        No compartas este enlace con otras personas
      </p>
      <div className="reservation-secondary-actions">
        <Button
          type="button"
          variant="ghost"
          disabled={busy || !reservation.token}
          onClick={() => perform(download)}
        >
          Descargar comprobante PDF
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={() =>
            perform(async () => {
              const text = sharedSchedule(reservation, club);
              const result = await shareSchedule(text);
              if (!active.current) return;
              if (result === "manual") {
                setManual({ value: text, label: "Horario para compartir" });
                notify("Seleccioná y copiá este horario para compartirlo.");
              } else
                notify(
                  result === "copied"
                    ? "Horario copiado, sin enlace privado"
                    : result === "shared"
                      ? "Horario compartido"
                      : "Se canceló el envío del horario",
                );
            })
          }
        >
          Compartir horario
        </Button>
      </div>
      <p className="reservation-help">
        Compartir horario incluye solo club, fecha, cancha y horario.
      </p>
      <p role="status" aria-live="polite" className="reservation-feedback">
        {busy ? "Preparando…" : feedback}
      </p>
      {manual && (
        <div className="reservation-manual">
          <label>
            {manual.label}
            <textarea
              ref={manualField}
              readOnly
              value={manual.value}
              onFocus={(event) => event.target.select()}
            />
          </label>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              manualField.current.focus();
              manualField.current.select();
            }}
          >
            Seleccionar texto
          </Button>
          <p className="reservation-help">
            Usá Copiar en tu dispositivo o Ctrl+C / ⌘C.
          </p>
        </div>
      )}
    </section>
  );
}
