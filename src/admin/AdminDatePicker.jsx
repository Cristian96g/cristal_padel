import { AnimatePresence, React, motion } from "../vendor/runtime.js";
import { EASE_OUT } from "../lib/animation.js";
import { useReducedMotion } from "./AdminDialog.jsx";
import {
  calendarMonthDays,
  dateValue,
  moveCalendarDate,
  moveCalendarMonth,
  parseDate,
} from "./datePicker.js";

const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];
const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M8 3v4M16 3v4M3 10h18" />
    </svg>
  );
}

function Arrow({ direction }) {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
      <path d={direction === "left" ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} />
    </svg>
  );
}

export function AdminDatePicker({
  value,
  onChange,
  disabled,
  id = "admin-calendar",
  min,
  max,
  placeholder = "Elegí una fecha",
}) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const anchorValue = value || min || today;
  const selected = parseDate(anchorValue);
  const [open, setOpen] = React.useState(false);
  const [view, setView] = React.useState(() => ({
    year: selected.getUTCFullYear(),
    month: selected.getUTCMonth(),
  }));
  const [focusedDate, setFocusedDate] = React.useState(anchorValue);
  const root = React.useRef(null);
  const trigger = React.useRef(null);
  const reduced = useReducedMotion();
  const days = calendarMonthDays(view.year, view.month);
  const years = Array.from(
    { length: 21 },
    (_, index) => view.year - 10 + index,
  );
  const label = value
    ? new Intl.DateTimeFormat("es-AR", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(selected)
    : placeholder;

  const close = React.useCallback((restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) requestAnimationFrame(() => trigger.current?.focus());
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const handlePointer = (event) => {
      if (!root.current?.contains(event.target)) close(false);
    };
    const handleKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    };
    document.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open, close]);

  React.useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() =>
      root.current
        ?.querySelector(`[data-calendar-date="${focusedDate}"]`)
        ?.focus(),
    );
    return () => cancelAnimationFrame(frame);
  }, [open, focusedDate, view]);

  React.useEffect(() => {
    if (disabled && open) close(false);
  }, [disabled, open, close]);

  function showMonth(value) {
    const date = parseDate(value);
    setView({ year: date.getUTCFullYear(), month: date.getUTCMonth() });
  }

  function shiftMonth(offset) {
    const current = dateValue(new Date(Date.UTC(view.year, view.month, 1)));
    const next = parseDate(moveCalendarMonth(current, offset));
    setView({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
  }

  function choose(nextDate) {
    onChange(nextDate);
    close();
  }

  function handleDayKey(event, day) {
    let next = day;
    if (event.key === "ArrowLeft") next = moveCalendarDate(day, -1);
    else if (event.key === "ArrowRight") next = moveCalendarDate(day, 1);
    else if (event.key === "ArrowUp") next = moveCalendarDate(day, -7);
    else if (event.key === "ArrowDown") next = moveCalendarDate(day, 7);
    else if (event.key === "Home") {
      const weekday = (parseDate(day).getUTCDay() + 6) % 7;
      next = moveCalendarDate(day, -weekday);
    } else if (event.key === "End") {
      const weekday = (parseDate(day).getUTCDay() + 6) % 7;
      next = moveCalendarDate(day, 6 - weekday);
    } else if (event.key === "PageUp") next = moveCalendarMonth(day, -1);
    else if (event.key === "PageDown") next = moveCalendarMonth(day, 1);
    else return;
    event.preventDefault();
    if (min && next < min) next = min;
    if (max && next > max) next = max;
    setFocusedDate(next);
    showMonth(next);
  }

  return (
    <div className="admin-date-picker" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="admin-date-picker-trigger"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          if (!open) {
            setFocusedDate(anchorValue);
            showMonth(anchorValue);
          }
          setOpen((current) => !current);
        }}
      >
        <CalendarIcon />
        <span>{label}</span>
        <span className="admin-date-picker-caret" aria-hidden="true">
          ⌄
        </span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            id={id}
            role="dialog"
            aria-label="Elegir fecha"
            className="admin-date-picker-popover"
            initial={reduced ? false : { opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: reduced ? 0 : 0.16, ease: EASE_OUT }}
          >
            <div className="admin-calendar-heading">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Mes anterior"
              >
                <Arrow direction="left" />
              </button>
              <div>
                <label>
                  <span className="admin-sr-only">Mes</span>
                  <select
                    aria-label="Mes"
                    value={view.month}
                    onChange={(event) =>
                      setView((current) => ({
                        ...current,
                        month: Number(event.target.value),
                      }))
                    }
                  >
                    {MONTHS.map((month, index) => (
                      <option key={month} value={index}>
                        {month}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="admin-sr-only">Año</span>
                  <select
                    aria-label="Año"
                    value={view.year}
                    onChange={(event) =>
                      setView((current) => ({
                        ...current,
                        year: Number(event.target.value),
                      }))
                    }
                  >
                    {years.map((year) => (
                      <option key={year}>{year}</option>
                    ))}
                  </select>
                </label>
              </div>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Mes siguiente"
              >
                <Arrow direction="right" />
              </button>
            </div>
            <div className="admin-calendar-weekdays" aria-hidden="true">
              {WEEKDAYS.map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>
            <div
              className="admin-calendar-grid"
              role="grid"
              aria-label={`${MONTHS[view.month]} de ${view.year}`}
            >
              {days.map((day) => {
                const isSelected = day.value === value;
                const isToday = day.value === today;
                const unavailable =
                  (min && day.value < min) || (max && day.value > max);
                return (
                  <button
                    type="button"
                    role="gridcell"
                    key={day.value}
                    data-calendar-date={day.value}
                    tabIndex={day.value === focusedDate ? 0 : -1}
                    className={[
                      day.outside && "outside",
                      isToday && "today",
                      isSelected && "selected",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    aria-current={isToday ? "date" : undefined}
                    aria-selected={isSelected}
                    disabled={unavailable}
                    aria-label={new Intl.DateTimeFormat("es-AR", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                      timeZone: "UTC",
                    }).format(parseDate(day.value))}
                    onKeyDown={(event) => handleDayKey(event, day.value)}
                    onClick={() => choose(day.value)}
                  >
                    {day.day}
                  </button>
                );
              })}
            </div>
            <div className="admin-calendar-legend" aria-hidden="true">
              <span>
                <i className="today" /> Hoy
              </span>
              <span>
                <i className="selected" /> Seleccionada
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
