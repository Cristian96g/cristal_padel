import { React, ChevronRight } from "../vendor/runtime.js";
import { formatPrice, formatTime } from "../lib/availability.js";
import { statusLabel } from "./helpers.js";
import { agendaPage } from "./agendaPagination.js";
import { ATTENDANCE_LABELS, attendanceStatus } from "./attendance.js";

export function Agenda({
  agenda,
  busy,
  onSelect,
  page,
  onPageChange,
  selectionMode,
  selectedSlots,
  onToggleSlot,
}) {
  const pagination = agendaPage(agenda.days[0].courts, page);
  const nowParts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: agenda.timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(agenda.serverTime))
      .map((part) => [part.type, part.value]),
  );
  const currentDate = `${nowParts.year}-${nowParts.month}-${nowParts.day}`;
  const currentMinute = Number(nowParts.hour) * 60 + Number(nowParts.minute);
  const controls = (position) => (
    <nav
      className="admin-pagination"
      aria-label={`Paginación de horarios ${position}`}
    >
      <button
        disabled={busy || pagination.page === 0}
        onClick={() => onPageChange(pagination.page - 1)}
      >
        Anterior
      </button>
      <div role={position === "superior" ? "status" : undefined}>
        <strong>
          Página {pagination.page + 1} de {pagination.pages}
        </strong>
        <span>
          {pagination.start === undefined
            ? "Sin horarios habilitados"
            : `De ${formatTime(pagination.start)} a ${formatTime(pagination.end)}`}
        </span>
      </div>
      <button
        disabled={busy || pagination.page === pagination.pages - 1}
        onClick={() => onPageChange(pagination.page + 1)}
      >
        Siguiente
      </button>
    </nav>
  );
  return (
    <>
      {controls("superior")}
      <div className="admin-columns">
        {agenda.courts.map((court) => {
          const slots =
            pagination.courts.find((item) => item.id === court.id)?.slots || [];
          return (
            <section className="admin-card admin-court" key={court.id}>
              <header>
                <span className="admin-court-number">0{court.id}</span>
                <div>
                  <h2>{court.name}</h2>
                  <p>{court.type}</p>
                </div>
              </header>
              <div className="admin-court-price">
                <span>Turno de 90 minutos</span>
                <strong>{formatPrice(court.price)}</strong>
              </div>
              <div className="admin-slots">
                {slots.length ? (
                  slots.map((slot) => {
                    const reservation = agenda.reservations.find(
                      (item) => item._id === slot.reservationId,
                    );
                    const key = `${court.id}:${slot.start}`;
                    const future =
                      agenda.days[0].date > currentDate ||
                      (agenda.days[0].date === currentDate &&
                        slot.start > currentMinute);
                    const selectable =
                      future &&
                      ((selectionMode === "block" && slot.status === "free") ||
                        (selectionMode === "unblock" &&
                          slot.status === "blocked"));
                    const selected = selectedSlots?.some(
                      (item) => item.key === key,
                    );
                    return (
                      <button
                        key={slot.start}
                        className={
                          "admin-slot " +
                          slot.status +
                          (selected ? " bulk-selected" : "")
                        }
                        disabled={
                          busy ||
                          slot.status === "past" ||
                          (!!selectionMode && !selectable)
                        }
                        aria-pressed={selectionMode ? selected : undefined}
                        onClick={() =>
                          selectionMode
                            ? onToggleSlot({ key, court, slot })
                            : onSelect({ court, slot })
                        }
                      >
                        <span>
                          <strong>
                            {formatTime(slot.start)}{" "}
                            <span className="admin-time-divider">—</span>{" "}
                            {formatTime(slot.start + slot.duration)}
                          </strong>
                          <small>
                            {selected
                              ? "Seleccionado"
                              : reservation
                                ? `${reservation.recurring ? "Turno fijo · " : ""}${reservation.name}`
                                : slot.status === "free"
                                  ? selectionMode === "block"
                                    ? "Disponible para bloquear"
                                    : "Reservar o bloquear"
                                  : slot.status === "blocked"
                                    ? selectionMode === "unblock"
                                      ? "Disponible para desbloquear"
                                      : "Ver bloqueo"
                                    : "Horario finalizado"}
                          </small>
                        </span>
                        <span className="admin-slot-end">
                          {reservation && (
                            <span
                              className={`admin-badge attendance-${attendanceStatus(reservation)}`}
                            >
                              {ATTENDANCE_LABELS[attendanceStatus(reservation)]}
                            </span>
                          )}
                          <span className={"admin-badge " + slot.status}>
                            {statusLabel[slot.status]}
                          </span>
                          <ChevronRight size={16} />
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <p className="admin-empty">
                    No hay turnos de esta cancha en la franja visible.
                  </p>
                )}
              </div>
            </section>
          );
        })}
      </div>
      {controls("inferior")}
    </>
  );
}

export function RecordList({ agenda, section, busy, onSelect }) {
  const blocks = section === "blocks";
  const records = blocks
    ? agenda.blocks.filter((item) => item.active)
    : agenda.reservations;
  return (
    <section className="admin-card admin-records">
      <div className="admin-section-heading">
        <h2>
          {blocks
            ? "Franjas bloqueadas"
            : section === "history"
              ? "Historial de reservas del día"
              : "Reservas del día"}
        </h2>
        <span>
          {records.length}{" "}
          {blocks
            ? records.length === 1
              ? "bloqueo"
              : "bloqueos"
            : records.length === 1
              ? "reserva"
              : "reservas"}
        </span>
      </div>
      {section === "history" && (
        <p>Elegí una reserva para ver quién la creó o canceló y cuándo.</p>
      )}
      {!records.length && (
        <div className="admin-empty">
          <h3>
            {blocks
              ? "Sin bloqueos para esta fecha"
              : "Todavía no hay reservas para esta fecha"}
          </h3>
          <p>
            Podés navegar a otro día o gestionar un horario desde la agenda.
          </p>
        </div>
      )}
      {records.map((record) => {
        const court = agenda.courts.find((item) => item.id === record.courtId);
        return (
          <button
            key={record._id}
            className="admin-record"
            disabled={busy}
            onClick={() =>
              onSelect({
                court,
                slot: {
                  start: record.start,
                  duration: record.end - record.start,
                  status: blocks ? "blocked" : "reserved",
                  ...(blocks
                    ? { blockId: record._id }
                    : { reservationId: record._id }),
                },
              })
            }
          >
            <span>
              <strong>
                {blocks ? record.reason || "Sin motivo" : record.name}
              </strong>
              <small>
                {court.name} · {formatTime(record.start)} –{" "}
                {formatTime(record.end)}
                {!blocks && ` · ${record.code}`}
                {!blocks && record.recurring && " · Turno fijo"}
              </small>
            </span>
            <span className="admin-slot-end">
              {!blocks && (
                <span
                  className={`admin-badge attendance-${attendanceStatus(record)}`}
                >
                  {ATTENDANCE_LABELS[attendanceStatus(record)]}
                </span>
              )}
              <span
                className={
                  "admin-badge " +
                  (blocks
                    ? "blocked"
                    : record.active
                      ? "reserved"
                      : "cancelled")
                }
              >
                {blocks
                  ? "⊘ Bloqueado"
                  : record.active
                    ? "● Confirmada"
                    : "× Cancelada"}
              </span>
              <ChevronRight size={18} />
            </span>
          </button>
        );
      })}
    </section>
  );
}
