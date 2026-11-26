import { AnimatePresence, React, motion } from "../../vendor/runtime.js";
import { lookupReservation, lookupToken } from "../../lib/reservations.js";
import { createElement } from "../../lib/react.js";
import { Modal } from "../Modal.jsx";
import { Button, inputClassName } from "../ui.jsx";
import { ReservationResult } from "./ReservationResult.jsx";
function ReservationLookup({
  open: open,
  onClose: onClose,
  code0: initialCode,
  onSync: onSync,
  onRetry: onRetry,
  onHome: onHome,
  onExited: onExited,
}) {
  const [enteredCode, setEnteredCode] = React.useState("");
  const [reservation, setReservation] = React.useState(null);
  const [searchTimestamp, setSearchTimestamp] = React.useState(0);
  const [error, setError] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const request = React.useRef(0);
  const search = async (value) => {
    const current = ++request.current;
    setReservation(null);
    setError("");
    setLoading(true);
    try {
      const result = await lookupReservation(value);
      if (current === request.current)
        setReservation({ ...result, token: lookupToken(value) });
    } catch (error) {
      if (current === request.current) {
        setError(error.message);
        setReservation(0);
      }
    }
    if (current === request.current) {
      setSearchTimestamp(Date.now());
      setLoading(false);
    }
  };
  const refreshSearch = search;
  React.useEffect(() => {
    setLoading(false);
    open &&
      (setEnteredCode(initialCode || ""),
      setReservation(null),
      initialCode && search(initialCode));
    return () => {
      request.current++;
    };
  }, [open, initialCode]);
  return createElement(
    Modal,
    {
      open: open,
      onClose: onClose,
      onExited: onExited,
      title: "Consultar mi reserva",
      sub: reservation
        ? "Guardá tu acceso privado y consultá el estado de tu turno."
        : "Pegá el enlace privado que te dimos al reservar el turno.",
    },
    !reservation && !loading && (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          refreshSearch(enteredCode);
        }}
        className="flex gap-2"
      >
        {
          <input
            className={inputClassName(0, 0)}
            style={{
              flex: 1,
              minWidth: 0,
            }}
            placeholder="Enlace privado de reserva"
            aria-label="Enlace privado de reserva"
            autoCapitalize="none"
            value={enteredCode}
            onChange={(e) => setEnteredCode(e.target.value)}
          />
        }
        {createElement(
          Button,
          {
            type: "submit",
          },
          "Consultar",
        )}
      </form>
    ),
    loading && (
      <p role="status" className="mt-4 text-sm text-zinc-300">
        Consultando el estado de tu reserva…
      </p>
    ),
    <AnimatePresence mode="wait">
      {reservation === 0 && (
        <motion.p
          key={"n" + searchTimestamp}
          initial={{
            opacity: 0,
            y: 6,
          }}
          animate={{
            opacity: 1,
            y: 0,
          }}
          exit={{
            opacity: 0,
          }}
          role="alert"
          className="mt-4 text-sm text-rose-400"
        >
          {error}
        </motion.p>
      )}
      {reservation && (
        <ReservationResult
          key={reservation.code + reservation.status + searchTimestamp}
          r={reservation}
          onRetry={onRetry}
          onHome={onHome}
          onRefresh={() => refreshSearch(enteredCode)}
          onReservationChange={(nextReservation) => {
            setReservation(nextReservation);
            setSearchTimestamp(Date.now());
            onSync?.();
          }}
        />
      )}
    </AnimatePresence>,
    reservation && (
      <div className="mt-4 text-center">
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setReservation(null);
            setEnteredCode("");
            setError("");
          }}
        >
          Consultar otra reserva
        </Button>
      </div>
    ),
  );
}
export { ReservationLookup };
