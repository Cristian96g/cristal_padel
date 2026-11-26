import { readableReservationDate } from "../../lib/reservationAccess.js";
import { formatPrice } from "../../lib/availability.js";
import { RESERVATION_STATUSES } from "../../lib/reservations.js";
import { Clock, React, X, motion } from "../../vendor/runtime.js";
import { BOUNCE_SPRING, EASE_OUT } from "../../lib/animation.js";
import { AnimatedCheck } from "../ui.jsx";
import { createElement } from "../../lib/react.js";
const ReservationSummary = ({ r: reservation }) => {
  const hasExtras = !!(reservation.extras && reservation.extras.length);
  const paidMinor = reservation.paidMinor || 0;
  const balanceMinor =
    reservation.balanceMinor ??
    Math.max(reservation.total * 100 - paidMinor, 0);
  const excessMinor = reservation.excessMinor || 0;
  const paymentLabels = {
    pending: "Pendiente en el club",
    partial: "Pago parcial registrado",
    paid: "Pagado",
  };
  return (
    <div className="pc-sum">
      {[
        ["Fecha", readableReservationDate(reservation)],
        ["Cancha", reservation.court],
        ["Horario", reservation.time],
      ]
        .concat(
          hasExtras ? [["Turno (90 min)", formatPrice(reservation.base)]] : [],
        )
        .map(([a, b]) => (
          <div key={a} className="pc-row">
            {a}
            {<b>{b}</b>}
          </div>
        ))}
      {hasExtras &&
        reservation.extras.map((x) => (
          <div key={x.name} className="pc-row">
            {x.qty + " × " + x.name}
            {<b>{formatPrice(x.qty * x.price)}</b>}
          </div>
        ))}
      {
        <div className="pc-row pc-tot">
          {"Total"}
          {
            <b
              style={{
                fontSize: "1.1rem",
              }}
            >
              {formatPrice(reservation.total)}
            </b>
          }
        </div>
      }
      <div className="pc-row">
        Pagado
        <b>{formatPrice(paidMinor / 100)}</b>
      </div>
      <div className="pc-row">
        Saldo pendiente
        <b>{formatPrice(balanceMinor / 100)}</b>
      </div>
      {excessMinor > 0 && (
        <div className="pc-row">
          Excedente a resolver con el club
          <b>{formatPrice(excessMinor / 100)}</b>
        </div>
      )}
      <div className="pc-row">
        Estado del pago
        <b>{paymentLabels[reservation.paymentStatus || "pending"]}</b>
      </div>
    </div>
  );
};
const ReservationStatus = ({ s }) => {
  const [t, c] = RESERVATION_STATUSES[s];
  return (
    <motion.span
      key={s}
      initial={
        s === "pending"
          ? {
              opacity: 0,
            }
          : {
              scale: 0.7,
              opacity: 0,
            }
      }
      animate={{
        scale: 1,
        opacity: 1,
      }}
      transition={
        s === "pending"
          ? {
              duration: 0.25,
              ease: EASE_OUT,
            }
          : BOUNCE_SPRING
      }
      className={"pc-b " + c}
    >
      {s === "confirmed" ? (
        <AnimatedCheck size={12} w={3} delay={0.1} />
      ) : s === "rejected" ? (
        createElement(X, {
          size: 12,
          strokeWidth: 3,
        })
      ) : (
        createElement(Clock, {
          size: 12,
        })
      )}
      {t}
    </motion.span>
  );
};
export { ReservationSummary, ReservationStatus };
