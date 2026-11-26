import { AnimatePresence, React, motion } from "../../vendor/runtime.js";
import { EASE_OUT, prefersReducedMotion } from "../../lib/animation.js";
import {
  calendarMonthDays,
  dateValue,
  moveCalendarDate,
  moveCalendarMonth,
  parseDate,
} from "../../admin/datePicker.js";
import "./publicDatePicker.css";

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

export function PublicDatePicker({ value, min, max, disabled, onChange }) {
  const anchor = value || min;
  const selected = parseDate(anchor);
  const [open, setOpen] = React.useState(false);
  const [view, setView] = React.useState({
    year: selected.getUTCFullYear(),
    month: selected.getUTCMonth(),
  });
  const [focusedDate, setFocusedDate] = React.useState(anchor);
  const root = React.useRef(null);
  const trigger = React.useRef(null);
  const days = calendarMonthDays(view.year, view.month);
  const minYear = parseDate(min).getUTCFullYear();
  const maxYear = parseDate(max).getUTCFullYear();
  const years = Array.from(
    { length: maxYear - minYear + 1 },
    (_, index) => minYear + index,
  );

  const close = React.useCallback((restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) requestAnimationFrame(() => trigger.current?.focus());
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (event) => {
      if (!root.current?.contains(event.target)) close(false);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close]);

  React.useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() =>
      root.current
        ?.querySelector(`[data-public-calendar-date="${focusedDate}"]`)
        ?.focus(),
    );
    return () => cancelAnimationFrame(frame);
  }, [open, focusedDate, view]);

  function showDate(next) {
    const date = parseDate(next);
    setView({ year: date.getUTCFullYear(), month: date.getUTCMonth() });
  }

  function shiftMonth(offset) {
    const first = dateValue(new Date(Date.UTC(view.year, view.month, 1)));
    const next = moveCalendarMonth(first, offset);
    if (next.slice(0, 7) < min.slice(0, 7) || next.slice(0, 7) > max.slice(0, 7))
      return;
    showDate(next);
  }

  function handleDayKey(event, day) {
    let next = day;
    if (event.key === "ArrowLeft") next = moveCalendarDate(day, -1);
    else if (event.key === "ArrowRight") next = moveCalendarDate(day, 1);
    else if (event.key === "ArrowUp") next = moveCalendarDate(day, -7);
    else if (event.key === "ArrowDown") next = moveCalendarDate(day, 7);
    else if (event.key === "PageUp") next = moveCalendarMonth(day, -1);
    else if (event.key === "PageDown") next = moveCalendarMonth(day, 1);
    else return;
    event.preventDefault();
    next = next < min ? min : next > max ? max : next;
    setFocusedDate(next);
    showDate(next);
  }

  const label = new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(selected);

  return (
    <div className="public-date-picker" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="public-date-trigger"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (!open) {
            setFocusedDate(anchor);
            showDate(anchor);
          }
          setOpen((current) => !current);
        }}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M8 3v4M16 3v4M3 10h18" />
        </svg>
        <span>{value ? label : "Elegir otra fecha"}</span>
        <span aria-hidden="true">⌄</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Elegir otra fecha"
            className="public-date-popover"
            initial={prefersReducedMotion() ? false : { opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion() ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: prefersReducedMotion() ? 0 : 0.16, ease: EASE_OUT }}
          >
            <div className="public-calendar-heading">
              <button type="button" onClick={() => shiftMonth(-1)} aria-label="Mes anterior">‹</button>
              <label>
                <span className="pc-sr">Mes</span>
                <select
                  aria-label="Mes"
                  value={view.month}
                  onChange={(event) => setView((current) => ({ ...current, month: Number(event.target.value) }))}
                >
                  {MONTHS.map((month, index) => <option key={month} value={index}>{month}</option>)}
                </select>
              </label>
              <label>
                <span className="pc-sr">Año</span>
                <select
                  aria-label="Año"
                  value={view.year}
                  onChange={(event) => setView((current) => ({ ...current, year: Number(event.target.value) }))}
                >
                  {years.map((year) => <option key={year}>{year}</option>)}
                </select>
              </label>
              <button type="button" onClick={() => shiftMonth(1)} aria-label="Mes siguiente">›</button>
            </div>
            <div className="public-calendar-weekdays" aria-hidden="true">
              {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
            </div>
            <div className="public-calendar-grid" role="grid" aria-label={`${MONTHS[view.month]} de ${view.year}`}>
              {days.map((day) => {
                const unavailable = day.value < min || day.value > max;
                const isSelected = day.value === value;
                const isToday = day.value === min;
                return (
                  <button
                    key={day.value}
                    type="button"
                    role="gridcell"
                    data-public-calendar-date={day.value}
                    tabIndex={day.value === focusedDate ? 0 : -1}
                    className={[day.outside && "outside", isToday && "today", isSelected && "selected"].filter(Boolean).join(" ")}
                    disabled={unavailable}
                    aria-current={isToday ? "date" : undefined}
                    aria-selected={isSelected}
                    onKeyDown={(event) => handleDayKey(event, day.value)}
                    onClick={() => {
                      onChange(day.value);
                      close();
                    }}
                  >
                    {day.day}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
