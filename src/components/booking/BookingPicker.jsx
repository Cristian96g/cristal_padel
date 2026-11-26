import { useClubCourts } from '../../hooks/useReservations.js';
import { AnimatePresence, React, motion } from "../../vendor/runtime.js";
import { TURN_DURATION } from "../../config/club.js";
import { availableSlots, formatTime } from "../../lib/availability.js";
import { DaySelector } from "../DaySelector.jsx";
import { SPRING, dayVariants, slotVariants } from "../../lib/animation.js";
import { modalSession } from "../../lib/modalSession.js";
import { timestampedRect } from "../../lib/dom.jsx";
import { PublicDatePicker } from "./PublicDatePicker.jsx";
function BookingPicker({
  days: days,
  taken: taken,
  dayIdx: dayIndex,
  selectedDay,
  customDate,
  minDate,
  maxDate,
  availabilityLoading,
  availabilityError,
  setDay: setDay,
  setCustomDate,
  cid: courtId,
  setCid: setCourtId,
  selected: selected,
  onPick: onPick,
}) {
  const COURTS = useClubCourts();
  const previousSelection = React.useRef({
      d: dayIndex,
      c: courtId,
    }),
    direction =
      dayIndex !== previousSelection.current.d
        ? dayIndex > previousSelection.current.d
          ? 1
          : -1
        : courtId >= previousSelection.current.c
          ? 1
          : -1;
  React.useEffect(() => {
    previousSelection.current = {
      d: dayIndex,
      c: courtId,
    };
  }, [dayIndex, courtId]);
  const court = COURTS.find((u) => u.id === courtId) || COURTS[0],
    freeSlots = availableSlots(selectedDay, court, taken);
  return (
    <div>
      {
        <DaySelector
          days={days}
          value={customDate ? -1 : dayIndex}
          onChange={setDay}
          layoutId="modal-day"
        />
      }
      <PublicDatePicker
        value={customDate}
        min={minDate}
        max={maxDate}
        disabled={availabilityLoading}
        onChange={setCustomDate}
      />
      <div aria-live="polite">
        {availabilityLoading && (
          <p className="public-date-status" role="status">
            Consultando disponibilidad y precios…
          </p>
        )}
        {!availabilityLoading && availabilityError && (
          <p className="public-date-status error" role="alert">
            {availabilityError}
          </p>
        )}
      </div>
      {
        <div
          role="group"
          aria-label="Cancha"
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 8,
            marginTop: 14,
          }}
        >
          {COURTS.map((u) => {
            const k = availabilityLoading
              ? 0
              : availableSlots(selectedDay, u, taken).length,
              on = u.id === courtId;
            return (
              <motion.button
                key={u.id}
                type="button"
                disabled={availabilityLoading || !!availabilityError}
                aria-pressed={on}
                whileTap={{
                  scale: 0.97,
                }}
                onClick={() => setCourtId(u.id)}
                style={{
                  position: "relative",
                  textAlign: "left",
                  borderRadius: 12,
                  padding: "9px 12px",
                  border:
                    "1px solid " +
                    (on
                      ? "rgba(var(--cz-turq-400-c),.65)"
                      : "rgba(255,255,255,.1)"),
                  background: on
                    ? "transparent"
                    : "rgba(var(--cz-navy-950-c),.5)",
                  cursor: "pointer",
                  minWidth: 0,
                }}
              >
                {on && (
                  <motion.span
                    layoutId="pp-court-pill"
                    aria-hidden="true"
                    transition={SPRING}
                    style={{
                      position: "absolute",
                      inset: 0,
                      borderRadius: 12,
                      background: "rgba(var(--cz-turq-400-c),.13)",
                      display: "block",
                    }}
                  />
                )}
                {
                  <span
                    style={{
                      position: "relative",
                      display: "block",
                    }}
                  >
                    {
                      <span className="block text-sm font-semibold text-white">
                        {u.name}
                      </span>
                    }
                    {
                      <motion.span
                        key={u.id + "-" + k}
                        initial={{
                          opacity: 0,
                          y: -4,
                        }}
                        animate={{
                          opacity: 1,
                          y: 0,
                        }}
                        transition={{
                          duration: 0.18,
                        }}
                        className={
                          "block text-xs " +
                          (k ? "text-emerald-400" : "text-zinc-500")
                        }
                        style={{
                          display: "block",
                        }}
                      >
                        {availabilityLoading
                          ? "Consultando…"
                          : k
                          ? k + (k === 1 ? " turno libre" : " turnos libres")
                          : "Completa"}
                      </motion.span>
                    }
                  </span>
                }
              </motion.button>
            );
          })}
        </div>
      }
      {
        <p
          className="text-xs font-medium uppercase tracking-wider text-zinc-400"
          style={{
            margin: "16px 0 8px",
          }}
        >
          {"Horarios disponibles · " + court.name}
        </p>
      }
      {
        <AnimatePresence mode="wait" custom={direction} initial={!1}>
          {
            <motion.div
              key={selectedDay.iso + "-" + courtId}
              custom={direction}
              variants={dayVariants}
              initial="enter"
              animate="center"
              exit="exit"
            >
              {availabilityLoading ? (
                <p className="rounded-xl border border-white/10 bg-zinc-950/50 text-sm text-zinc-400" style={{ padding: "14px 16px" }}>
                  Actualizando horarios disponibles…
                </p>
              ) : availabilityError ? (
                <p className="rounded-xl border border-white/10 bg-zinc-950/50 text-sm text-rose-400" style={{ padding: "14px 16px" }}>
                  Elegí otra fecha o reintentá la selección.
                </p>
              ) : freeSlots.length ? (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill,minmax(8rem,1fr))",
                    gap: 8,
                  }}
                >
                  {freeSlots.map((p, m) => {
                    const L =
                      selected &&
                      selected.courtId === court.id &&
                      selected.start === p;
                    return (
                      <motion.button
                        key={p}
                        type="button"
                        variants={slotVariants}
                        custom={m}
                        whileHover={{
                          scale: 1.03,
                          y: -1,
                        }}
                        whileTap={{
                          scale: 0.96,
                        }}
                        onClick={(ev) => {
                          modalSession.flightOrigin = timestampedRect(
                            ev.currentTarget,
                          );
                          onPick(court.id, p);
                        }}
                        className={`relative rounded-xl border py-2.5 text-center transition-colors ${L ? "border-emerald-400 font-semibold text-zinc-950" : "border-white/10 bg-white/5 text-zinc-200 hover:border-emerald-400/50 hover:bg-emerald-400/10"}`}
                      >
                        {L && (
                          <motion.span
                            data-pp-pick=""
                            layoutId="modal-pick"
                            className="absolute inset-0 rounded-xl bg-emerald-400"
                            transition={SPRING}
                          />
                        )}
                        {
                          <span className="relative block text-xs font-medium">
                            {formatTime(p)}
                            {" – "}
                            {formatTime(p + TURN_DURATION)}
                          </span>
                        }
                      </motion.button>
                    );
                  })}
                </div>
              ) : (
                <p
                  className="rounded-xl border border-white/10 bg-zinc-950/50 text-sm text-zinc-400"
                  style={{
                    padding: "14px 16px",
                  }}
                >
                  {"No quedan turnos libres en " +
                    court.name +
                    " para este día. Probá con la otra cancha o con otra fecha."}
                </p>
              )}
            </motion.div>
          }
        </AnimatePresence>
      }
    </div>
  );
}
export { BookingPicker };
