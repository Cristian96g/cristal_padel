import { ClubDataContext } from "../../hooks/useReservations.js";
import { openingHours } from "../../lib/openingHours.js";
import { Clock, React, motion } from "../../vendor/runtime.js";
import { Section, SectionHeading, SpotlightCard } from "../ui.jsx";
import {
  listItemVariants,
  slideRightVariants,
  slideUpVariants,
  staggerVariants,
} from "../../lib/animation.js";
import { AvailabilityGrid } from "../AvailabilityGrid.jsx";
import { EQUIPMENT, OPENING_HOURS } from "../../config/club.js";
import { formatPrice } from "../../lib/availability.js";
function Schedule({ days: days, taken: taken, onPick: onPick }) {
  const clubData = React.useContext(ClubDataContext);
  const openingRows = OPENING_HOURS.map((row, index) => ({
    ...row,
    h: openingHours(
      clubData?.courts,
      index === 0 ? [1, 2, 3, 4, 5] : index === 1 ? [6] : [0],
    ),
  }));
  const [setDayIndex, o] = (0, React.useState)(0);
  return React.createElement(
    Section,
    {
      id: "horarios",
      className: "border-y border-white/5 bg-zinc-900/20",
    },
    <div className="mx-auto max-w-6xl px-5">
      {React.createElement(SectionHeading, {
        eyebrow: "Horarios y disponibilidad",
        title: "Reserv\xE1 tu turno de 90 minutos",
        desc: "Seleccion\xE1 el d\xEDa y hac\xE9 clic en el bloque horario disponible de Cancha 1 o Cancha 2.",
      })}
      {
        <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
          {
            <motion.div
              variants={slideUpVariants}
              style={{
                minWidth: 0,
              }}
            >
              {React.createElement(
                SpotlightCard,
                {
                  className: "p-6",
                },
                React.createElement(AvailabilityGrid, {
                  ns: "section",
                  days: days,
                  taken: taken,
                  dayIdx: setDayIndex,
                  setDayIdx: o,
                  selected: null,
                  onPick: (n, s) =>
                    onPick({
                      dayIdx: setDayIndex,
                      sel: {
                        courtId: n,
                        start: s,
                      },
                    }),
                }),
              )}
            </motion.div>
          }
          {
            <motion.div variants={slideRightVariants} className="space-y-6">
              {React.createElement(
                SpotlightCard,
                {
                  className: "p-6",
                },
                <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                  {React.createElement(Clock, {
                    size: 16,
                    className: "text-emerald-400",
                  })}
                  {" Horario del club"}
                </h3>,
                <motion.ul
                  variants={staggerVariants(0.08, 0.4)}
                  className="mt-4 space-y-3 text-sm"
                >
                  {openingRows.map((n) => (
                    <motion.li
                      key={n.d}
                      variants={listItemVariants}
                      className="flex justify-between gap-3"
                    >
                      {<span className="text-zinc-400">{n.d}</span>}
                      {<span className="font-medium text-white">{n.h}</span>}
                    </motion.li>
                  ))}
                </motion.ul>,
                <p className="mt-4 text-xs text-zinc-500">
                  {
                    "* Turnos consecutivos de 1h 30m. Consultá la agenda para cada día."
                  }
                </p>,
              )}
              {React.createElement(
                SpotlightCard,
                {
                  className: "p-6",
                },
                <h3 className="text-sm font-semibold text-white">
                  {"Alquiler de equipo"}
                </h3>,
                <motion.ul
                  variants={staggerVariants(0.08, 0.5)}
                  className="mt-4 space-y-3 text-sm"
                >
                  {EQUIPMENT.map((n) => (
                    <motion.li
                      key={n.id}
                      variants={listItemVariants}
                      className="flex justify-between"
                    >
                      {<span className="text-zinc-400">{n.name}</span>}
                      {
                        <span className="font-medium text-white">
                          {formatPrice(n.price)}
                        </span>
                      }
                    </motion.li>
                  ))}
                </motion.ul>,
              )}
            </motion.div>
          }
        </div>
      }
    </div>,
  );
}
export { Schedule };
