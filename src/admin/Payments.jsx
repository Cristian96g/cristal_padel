import {
  ChevronRight,
  LoaderCircle,
  React,
  motion,
} from "../vendor/runtime.js";
import { api } from "../lib/api.js";
import { EASE_OUT } from "../lib/animation.js";
import { formatTime } from "../lib/availability.js";
import { AdminDatePicker } from "./AdminDatePicker.jsx";
import { useReducedMotion } from "./AdminDialog.jsx";
import { formatMinorAmount } from "./payments.js";

const EMPTY_FILTERS = { from: "", to: "", method: "", status: "" };
const methodLabels = {
  cash: "Efectivo",
  bank_transfer: "Transferencia",
};

function dateLabel(value) {
  return new Intl.DateTimeFormat("es-AR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value + "T12:00:00Z"));
}

export function Payments({ busy, onSelect, refreshKey }) {
  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [filters, setFilters] = React.useState(EMPTY_FILTERS);
  const [page, setPage] = React.useState(1);
  const [result, setResult] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");
  const sequence = React.useRef(0);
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
    const current = ++sequence.current;
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), pageSize: "10" });
    if (debouncedSearch) params.set("search", debouncedSearch);
    for (const [key, value] of Object.entries(filters))
      if (value) params.set(key, value);
    setLoading(true);
    setError("");
    api(`/admin/payments?${params}`, { signal: controller.signal })
      .then((value) => {
        if (current !== sequence.current) return;
        setResult(value);
        if (value.page !== page) setPage(value.page);
      })
      .catch((requestError) => {
        if (current === sequence.current) setError(requestError.message);
      })
      .finally(() => {
        if (current === sequence.current) setLoading(false);
      });
    return () => {
      sequence.current++;
      controller.abort();
    };
  }, [debouncedSearch, filters, page, refreshKey]);

  function changeFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }

  const controls = result && result.pages > 1 && (
    <nav className="admin-pagination" aria-label="Paginación de movimientos">
      <button
        disabled={busy || loading || result.page <= 1}
        onClick={() => setPage((value) => value - 1)}
      >
        Anterior
      </button>
      <div>
        <strong>
          Página {result.page} de {result.pages}
        </strong>
        <span>{result.total} movimientos</span>
      </div>
      <button
        disabled={busy || loading || result.page >= result.pages}
        onClick={() => setPage((value) => value + 1)}
      >
        Siguiente
      </button>
    </nav>
  );

  return (
    <section className="admin-reservations admin-global-payments">
      <div className="admin-card admin-reservation-filters">
        <div className="admin-reservation-search">
          <label>
            Buscar movimiento
            <input
              type="search"
              maxLength="100"
              placeholder="Cliente, teléfono o código"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </div>
        <div className="admin-reservation-filter-grid">
          <div className="admin-reservation-date-filter">
            <span>Pago desde</span>
            <AdminDatePicker
              id="admin-payments-from"
              value={filters.from}
              max={filters.to || undefined}
              placeholder="Cualquier fecha"
              disabled={busy}
              onChange={(value) => changeFilter("from", value)}
            />
          </div>
          <div className="admin-reservation-date-filter">
            <span>Pago hasta</span>
            <AdminDatePicker
              id="admin-payments-to"
              value={filters.to}
              min={filters.from || undefined}
              placeholder="Cualquier fecha"
              disabled={busy}
              onChange={(value) => changeFilter("to", value)}
            />
          </div>
          <label>
            Método
            <select
              value={filters.method}
              disabled={busy}
              onChange={(event) => changeFilter("method", event.target.value)}
            >
              <option value="">Todos</option>
              <option value="cash">Efectivo</option>
              <option value="bank_transfer">Transferencia</option>
            </select>
          </label>
          <label>
            Estado del movimiento
            <select
              value={filters.status}
              disabled={busy}
              onChange={(event) => changeFilter("status", event.target.value)}
            >
              <option value="">Todos</option>
              <option value="confirmed">Confirmado</option>
              <option value="voided">Anulado</option>
            </select>
          </label>
        </div>
        <button
          className="admin-clear-filters"
          disabled={busy || (!search && !Object.values(filters).some(Boolean))}
          onClick={() => {
            setSearch("");
            setDebouncedSearch("");
            setFilters(EMPTY_FILTERS);
            setPage(1);
          }}
        >
          Limpiar todos los filtros
        </button>
      </div>
      <div className="admin-card admin-records admin-reservation-results">
        <div className="admin-section-heading">
          <h2>Movimientos de pago</h2>
          <span aria-live="polite">{result?.total || 0} movimientos</span>
        </div>
        {error && (
          <div className="admin-error" role="alert">
            {error}
          </div>
        )}
        {loading && (
          <div className="admin-reservation-loading" role="status">
            <LoaderCircle size={18} /> Actualizando movimientos…
          </div>
        )}
        {!loading && !error && !result?.items.length && (
          <div className="admin-empty">
            <h3>Sin movimientos</h3>
            <p>No hay pagos que coincidan con estos filtros.</p>
          </div>
        )}
        {!error && result?.items.length > 0 && (
          <motion.div
            key={`${result.page}-${debouncedSearch}-${JSON.stringify(filters)}`}
            initial={reduced ? false : { opacity: 0, y: 5 }}
            animate={{ opacity: loading ? 0.55 : 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.16, ease: EASE_OUT }}
          >
            {result.items.map((movement) => (
              <button
                key={movement.id}
                className="admin-record admin-payment-record"
                disabled={busy}
                onClick={() =>
                  onSelect({
                    court: {
                      id: movement.reservation.courtId,
                      name: movement.reservation.court,
                    },
                    reservation: {
                      ...movement.reservation,
                      _id: movement.reservation.id,
                    },
                    initialTab: "payments",
                    slot: {
                      start: movement.reservation.start,
                      duration: movement.reservation.duration,
                      status: "reserved",
                      reservationId: movement.reservation.id,
                    },
                  })
                }
              >
                <span>
                  <strong>
                    {formatMinorAmount(movement.amountMinor, movement.currency)}
                  </strong>
                  <small>
                    Pago:{" "}
                    {new Date(movement.createdAt).toLocaleString("es-AR", {
                      timeZone: "America/Argentina/Buenos_Aires",
                    })}
                  </small>
                  <small>
                    Turno: {dateLabel(movement.reservation.date)} ·{" "}
                    {movement.reservation.court} ·{" "}
                    {formatTime(movement.reservation.start)} a{" "}
                    {formatTime(movement.reservation.end)}
                  </small>
                  <small>
                    {movement.reservation.name} · {movement.reservation.code} ·{" "}
                    {methodLabels[movement.method]}
                  </small>
                </span>
                <span className="admin-slot-end">
                  <span
                    className={`admin-badge ${movement.status === "voided" ? "cancelled" : "payment-paid"}`}
                  >
                    {movement.status === "voided"
                      ? "× Anulado"
                      : "● Confirmado"}
                  </span>
                  <ChevronRight size={18} />
                </span>
              </button>
            ))}
          </motion.div>
        )}
        {!error && controls}
      </div>
    </section>
  );
}
