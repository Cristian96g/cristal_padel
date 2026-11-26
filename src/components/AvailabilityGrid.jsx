import { useClubCourts } from '../hooks/useReservations.js';
import { AnimatePresence, Clock, React, motion } from "../vendor/runtime.js";
import {
  buildTimeSlots,
  formatPrice,
  formatTime,
  isSlotAvailable,
} from "../lib/availability.js";
import { DaySelector } from "./DaySelector.jsx";
import { SPRING, dayVariants, slotVariants } from "../lib/animation.js";
import { TURN_DURATION } from "../config/club.js";
import { modalSession } from "../lib/modalSession.js";
import { timestampedRect } from "../lib/dom.jsx";
function AvailabilityGrid({
  days: days,
  taken: taken,
  dayIdx: dayIndex,
  setDayIdx: setDayIndex,
  onPick: onPick,
  selected: selected,
  ns: animationNamespace,
}) {
  const COURTS = useClubCourts();
  const selectedDay = days[dayIndex],
    previousDay = React.useRef(dayIndex),
    direction = dayIndex >= previousDay.current ? 1 : -1;
  React.useEffect(() => {
    previousDay.current = dayIndex;
  }, [dayIndex]);
  return (
    <div>
      {
        <DaySelector
          days={days}
          value={dayIndex}
          onChange={setDayIndex}
          layoutId={`${animationNamespace}-day`}
        />
      }
      {
        <div className="mt-4 flex items-center justify-between rounded-xl border border-white/10 bg-zinc-950/50 px-3.5 py-2.5 text-xs text-zinc-400">
          {
            <span className="flex items-center gap-2 font-medium text-zinc-300">
              {React.createElement(Clock, {
                size: 14,
                className: "text-emerald-400",
              })}
              {" Turnos est\xE1ndar de 90 minutos"}
            </span>
          }
          {<span>{"2 canchas"}</span>}
        </div>
      }
      {
        <AnimatePresence mode="wait" custom={direction} initial={!1}>
          {
            <motion.div
              key={dayIndex}
              custom={direction}
              variants={dayVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="mt-4 space-y-4"
            >
              {COURTS.map((u) => {
                const slots = buildTimeSlots(selectedDay,u,taken);
                const f = u.icon,
                  c = slots.filter((p, m) =>
                    isSlotAvailable(selectedDay, u, p, m, taken),
                  ).length;
                return (
                  <div
                    key={u.id}
                    className="rounded-xl border border-white/10 bg-zinc-950/50 p-4"
                  >
                    {
                      <div className="flex items-start justify-between gap-3">
                        {
                          <div className="flex items-center gap-3">
                            {
                              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-emerald-400">
                                {React.createElement(f, {
                                  size: 18,
                                })}
                              </span>
                            }
                            {
                              <div>
                                {
                                  <p className="text-base font-semibold text-white">
                                    {u.name}
                                  </p>
                                }
                                {
                                  <p className="text-xs text-zinc-400">
                                    {u.type}
                                  </p>
                                }
                              </div>
                            }
                          </div>
                        }
                        {
                          <div className="text-right">
                            {
                              <p className="text-base font-semibold text-white">
                                {formatPrice(u.price)}
                              </p>
                            }
                            {
                              <p className="text-xs font-medium text-emerald-400">
                                {c
                                  ? `${c} ${c === 1 ? "turno libre" : "turnos libres"}`
                                  : "Completa"}
                              </p>
                            }
                          </div>
                        }
                      </div>
                    }
                    {
                      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                        {slots.map((p, m) => {
                          const x = isSlotAvailable(
                              selectedDay,
                              u,
                              p,
                              m,
                              taken,
                            ),
                            L =
                              selected &&
                              selected.courtId === u.id &&
                              selected.start === p;
                          return (
                            <motion.button
                              key={p}
                              disabled={!x}
                              variants={slotVariants}
                              custom={m}
                              whileHover={
                                x
                                  ? {
                                      scale: 1.03,
                                      y: -1,
                                    }
                                  : void 0
                              }
                              whileTap={
                                x
                                  ? {
                                      scale: 0.96,
                                    }
                                  : void 0
                              }
                              onClick={(ev) => {
                                modalSession.flightOrigin = timestampedRect(
                                  ev.currentTarget,
                                );
                                onPick(u.id, p);
                              }}
                              className={`relative rounded-xl border py-2.5 text-center transition-colors ${x ? (L ? "border-emerald-400 font-semibold text-zinc-950" : "border-white/10 bg-white/5 text-zinc-200 hover:border-emerald-400/50 hover:bg-emerald-400/10") : "cursor-not-allowed border-white/5 bg-zinc-900/30 text-zinc-600 line-through"}`}
                            >
                              {L && (
                                <motion.span
                                  data-pp-pick=""
                                  layoutId={`${animationNamespace}-pick`}
                                  className="absolute inset-0 rounded-xl bg-emerald-400"
                                  transition={SPRING}
                                />
                              )}
                              {
                                <span className="relative block text-xs font-medium">
                                  {formatTime(p)}
                                  {" \u2013 "}
                                  {formatTime(p + TURN_DURATION)}
                                </span>
                              }
                            </motion.button>
                          );
                        })}
                      </div>
                    }
                  </div>
                );
              })}
            </motion.div>
          }
        </AnimatePresence>
      }
    </div>
  );
}
export { AvailabilityGrid };
