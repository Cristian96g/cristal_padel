import {
  React,
  motion,
  ChevronRight,
  LoaderCircle,
} from "../vendor/runtime.js";
import { api } from "../lib/api.js";
import { EASE_OUT } from "../lib/animation.js";
import { formatPrice, formatTime } from "../lib/availability.js";
import { AdminDatePicker } from "./AdminDatePicker.jsx";
import { useReducedMotion } from "./AdminDialog.jsx";
import { formatMinorAmount } from "./payments.js";
import { ATTENDANCE_LABELS, attendanceStatus } from "./attendance.js";

const EMPTY_FILTERS = {
  from: "",
  to: "",
  status: "",
  paymentStatus: "",
  attendanceStatus: "",
  courtId: "",
};
const paymentLabels = {
  pending: "Pendiente",
  partial: "Pago parcial",
  paid: "Pagado",
};

function readableDate(value) {
  return new Intl.DateTimeFormat("es-AR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value + "T12:00:00Z"));
}

export function Reservations({ agenda, busy, onSelect, refreshKey }) {
  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [filters, setFilters] = React.useState(EMPTY_FILTERS);
  const [page, setPage] = React.useState(1);
  const [result, setResult] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const requestSequence = React.useRef(0);
  const reduced = useReducedMotion();

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  React.useEffect(() => {
    if (filters.from && filters.to && filters.from > filters.to) {
      setLoading(false);
      setError("La fecha final debe ser igual o posterior a la inicial.");
      return;
    }
    const request = ++requestSequence.current;
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), pageSize: "10" });
    if (debouncedSearch) params.set("search", debouncedSearch);
    for (const [key, value] of Object.entries(filters))
      if (value) params.set(key, value);
    setLoading(true);
    setError("");
    api(`/admin/reservations?${params}`, { signal: controller.signal })
      .then((value) => {
        if (request !== requestSequence.current) return;
        setResult(value);
        if (value.page !== page) setPage(value.page);
      })
      .catch((requestError) => {
        if (request !== requestSequence.current) return;
        setError(requestError.message);
        if (requestError.status === 401 || requestError.status === 403)
          location.assign("/admin/login");
      })
      .finally(() => {
        if (request === requestSequence.current) setLoading(false);
      });
    return () => {
      requestSequence.current++;
      controller.abort();
    };
  }, [debouncedSearch, filters, page, refreshKey]);

  function changeFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }

  function clearFilters() {
    setSearch("");
    setDebouncedSearch("");
    setFilters(EMPTY_FILTERS);
    setPage(1);
  }

  const controls = result && result.pages > 1 && (
    <nav className="admin-pagination" aria-label="Paginación de reservas">
      <button
        type="button"
        disabled={busy || loading || result.page <= 1}
        onClick={() => setPage((current) => current - 1)}
      >
        Anterior
      </button>
      <div>
        <strong>
          Página {result.page} de {result.pages}
        </strong>
        <span>{result.total} resultados</span>
      </div>
      <button
        type="button"
        disabled={busy || loading || result.page >= result.pages}
        onClick={() => setPage((current) => current + 1)}
      >
        Siguiente
      </button>
    </nav>
  );

  return (
    <section className="admin-reservations">
      <div className="admin-card admin-reservation-filters">
        <div className="admin-reservation-search">
          <label htmlFor="admin-reservation-search">
            Buscar reserva
            <input
              id="admin-reservation-search"
              type="search"
              maxLength="100"
              autoComplete="off"
              placeholder="Nombre, teléfono o código"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>
        <div className="admin-reservation-filter-grid">
          <div className="admin-reservation-date-filter">
            <span>Desde</span>
            <AdminDatePicker
              id="admin-reservations-from"
              value={filters.from}
              max={filters.to || undefined}
              placeholder="Cualquier fecha"
              disabled={busy}
              onChange={(value) => changeFilter("from", value)}
            />
          </div>
          <div className="admin-reservation-date-filter">
            <span>Hasta</span>
            <AdminDatePicker
              id="admin-reservations-to"
              value={filters.to}
              min={filters.from || undefined}
              placeholder="Cualquier fecha"
              disabled={busy}
              onChange={(value) => changeFilter("to", value)}
            />
          </div>
          <label>
            Estado
            <select
              value={filters.status}
              disabled={busy}
              onChange={(event) => changeFilter("status", event.target.value)}
            >
              <option value="">Todos</option>
              <option value="confirmed">Confirmadas</option>
              <option value="cancelled">Canceladas</option>
            </select>
          </label>
          <label>
            Cancha
            <select
              value={filters.courtId}
              disabled={busy}
              onChange={(event) => changeFilter("courtId", event.target.value)}
            >
              <option value="">Todas</option>
              {agenda.courts.map((court) => (
                <option key={court.id} value={court.id}>
                  {court.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Estado de pago
            <select
              value={filters.paymentStatus}
              disabled={busy}
              onChange={(event) =>
                changeFilter("paymentStatus", event.target.value)
              }
            >
              <option value="">Todos</option>
              <option value="pending">Pendiente</option>
              <option value="partial">Pago parcial</option>
              <option value="paid">Pagado</option>
            </select>
          </label>
          <label>
            Asistencia
            <select
              value={filters.attendanceStatus}
              disabled={busy}
              onChange={(event) =>
                changeFilter("attendanceStatus", event.target.value)
              }
            >
              <option value="">Todas</option>
              <option value="unregistered">Sin registrar</option>
              <option value="attended">Asistió</option>
              <option value="absent">Ausente</option>
            </select>
          </label>
        </div>
        <button
          type="button"
          className="admin-clear-filters"
          disabled={busy || (!search && !Object.values(filters).some(Boolean))}
          onClick={clearFilters}
        >
          Limpiar todos los filtros
        </button>
      </div>

      <div className="admin-card admin-records admin-reservation-results">
        <div className="admin-section-heading">
          <h2>Reservas</h2>
          <span aria-live="polite">
            {loading && !result
              ? "Buscando…"
              : `${result?.total || 0} ${result?.total === 1 ? "resultado" : "resultados"}`}
          </span>
        </div>
        {error && (
          <div className="admin-error" role="alert">
            {error}
          </div>
        )}
        {loading && (
          <div className="admin-reservation-loading" role="status">
            <LoaderCircle size={18} /> Actualizando resultados…
          </div>
        )}
        {!loading && !error && result?.items.length === 0 && (
          <div className="admin-empty">
            <h3>No encontramos reservas</h3>
            <p>Probá con otra búsqueda o limpiá los filtros.</p>
          </div>
        )}
        {!error && result?.items.length > 0 && (
          <motion.div
            key={`${result.page}-${debouncedSearch}-${JSON.stringify(filters)}`}
            initial={reduced ? false : { opacity: 0, y: 5 }}
            animate={{ opacity: loading ? 0.55 : 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.16, ease: EASE_OUT }}
            aria-busy={loading}
          >
            {result.items.map((reservation) => {
              const court = agenda.courts.find(
                (item) => item.id === reservation.courtId,
              ) || {
                id: reservation.courtId,
                name: reservation.court,
              };
              return (
                <button
                  type="button"
                  key={reservation._id}
                  className="admin-record"
                  disabled={busy}
                  onClick={() =>
                    onSelect({
                      court,
                      reservation,
                      slot: {
                        start: reservation.start,
                        duration: reservation.duration,
                        status: "reserved",
                        reservationId: reservation._id,
                      },
                    })
                  }
                >
                  <span>
                    <strong>{reservation.name}</strong>
                    <small>
                      {readableDate(reservation.date)} · {court.name} ·{" "}
                      {formatTime(reservation.start)} –{" "}
                      {formatTime(reservation.end)} · {reservation.code}
                    </small>
                    <small>
                      {formatPrice(reservation.total)} · Pagado{" "}
                      {formatMinorAmount(reservation.paidMinor || 0)} · Saldo{" "}
                      {formatMinorAmount(reservation.balanceMinor)}
                    </small>
                  </span>
                  <span className="admin-slot-end">
                    <span
                      className={
                        "admin-badge " +
                        (reservation.active ? "reserved" : "cancelled")
                      }
                    >
                      {reservation.active ? "● Confirmada" : "× Cancelada"}
                    </span>
                    <span
                      className={`admin-badge payment-${reservation.paymentStatus}`}
                    >
                      {paymentLabels[reservation.paymentStatus]}
                    </span>
                    <span
                      className={`admin-badge attendance-${attendanceStatus(reservation)}`}
                    >
                      {ATTENDANCE_LABELS[attendanceStatus(reservation)]}
                    </span>
                    <ChevronRight size={18} />
                  </span>
                </button>
              );
            })}
          </motion.div>
        )}
        {!error && controls}
      </div>
    </section>
  );
}
