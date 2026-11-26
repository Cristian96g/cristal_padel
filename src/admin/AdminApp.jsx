import { Login } from "./Login.jsx";
import { Configuration } from "./Configuration.jsx";
import { SlotEditor } from "./SlotEditor.jsx";
import { Agenda, RecordList } from "./Agenda.jsx";
import { Reservations } from "./Reservations.jsx";
import { AdminDialog, useReducedMotion } from "./AdminDialog.jsx";
import { AdminDatePicker } from "./AdminDatePicker.jsx";
import { BulkScheduleAction } from "./BulkScheduleAction.jsx";
import { RecurringSeriesForm } from "./RecurringSeriesForm.jsx";
import { Payments } from "./Payments.jsx";
import { AdminHistory } from "./AdminHistory.jsx";
import { AttendanceToday } from "./AttendanceToday.jsx";
import { EASE_OUT } from "../lib/animation.js";
import { completeSubmission } from "../lib/reservations.js";
import {
  React,
  motion,
  Clock,
  Check,
  CircleAlert,
  Menu,
  ChevronRight,
} from "../vendor/runtime.js";
import { api } from "../lib/api.js";
import { requestBlock } from "./blockRequest.js";
import { formatTime } from "../lib/availability.js";
import { agendaDateAfterManualCreation } from "./manualReservation.js";
import "./admin.css";

const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const moveDate = (date, offset) => {
  const value = new Date(date + "T12:00:00Z");
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
};
const PaymentIcon = () => <span className="admin-nav-symbol">$</span>;

export default function AdminApp() {
  const [session, setSession] = React.useState(null),
    [date, setDate] = React.useState(today),
    [page, setPage] = React.useState(0),
    [agenda, setAgenda] = React.useState(null),
    [selection, setSelection] = React.useState(null),
    [error, setError] = React.useState(""),
    [loadError, setLoadError] = React.useState(""),
    [details, setDetails] = React.useState([]),
    [busy, setBusy] = React.useState(false),
    [section, setSection] = React.useState("agenda"),
    [success, setSuccess] = React.useState(""),
    [reservationsRevision, setReservationsRevision] = React.useState(0),
    [bulkModeChooser, setBulkModeChooser] = React.useState(false),
    [bulkMode, setBulkMode] = React.useState(null),
    [bulkSelections, setBulkSelections] = React.useState([]),
    [bulkConfirm, setBulkConfirm] = React.useState(false),
    [recurringCreation, setRecurringCreation] = React.useState(false),
    [detailDirty, setDetailDirty] = React.useState(false);
  const reduced = useReducedMotion();
  const generation = React.useRef(0);
  const successDate = React.useRef(null);
  React.useEffect(() => {
    if (!bulkSelections.length && !detailDirty) return;
    const warnBeforeLeaving = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [bulkSelections.length, detailDirty]);
  React.useEffect(() => {
    let active = true;
    api("/auth/session")
      .then((value) => {
        if (active) {
          setSession(value);
          if (!value.authenticated)
            history.replaceState(null, "", "/admin/login");
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  const refresh = React.useCallback(async () => {
    const request = ++generation.current;
    try {
      const value = await api("/admin/agenda?date=" + date);
      if (request === generation.current) {
        setAgenda(value);
        setLoadError("");
      }
      return value;
    } catch (error) {
      if (request === generation.current) {
        setLoadError(error.message);
        if (error.status === 401 || error.status === 403) {
          setSession(null);
          location.assign("/admin/login");
        }
      }
    }
  }, [date]);
  React.useEffect(() => {
    if (!session?.authenticated) return;
    setAgenda(null);
    setPage(0);
    setSelection(null);
    setError("");
    if (successDate.current === date) successDate.current = null;
    else setSuccess("");
    refresh();
    const timer = setInterval(refresh, 5000);
    window.addEventListener("focus", refresh);
    return () => {
      generation.current++;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [session?.authenticated, refresh]);
  async function action(path, body, headers = {}, method = "POST") {
    if (busy) return;
    setBusy(true);
    setError("");
    setDetails([]);
    setSuccess("");
    try {
      await (path === "/admin/blocks" ? requestBlock : api)(path, {
        method,
        body,
        headers: { "X-CSRF-Token": session.csrf, ...headers },
      });
      if (
        path === "/admin/reservations" ||
        path.endsWith("/reschedule") ||
        path.includes("/blocks/batch")
      )
        completeSubmission(body);
      if (
        path.includes("/admin/reservations") ||
        path.includes("/admin/recurring-series")
      )
        setReservationsRevision((value) => value + 1);
      setSelection(null);
      setSuccess(
        path.includes("cancel")
          ? "Reserva cancelada. El horario vuelve a estar disponible."
          : path.includes("reschedule")
            ? "Reserva reprogramada. La agenda ya refleja el nuevo turno."
            : path.includes("unblock")
              ? path.includes("batch")
                ? "Horarios desbloqueados. La agenda ya está actualizada."
                : "Franja desbloqueada."
              : path.includes("configuration")
                ? "Horarios y precios actualizados."
                : path.includes("blocks")
                  ? path.includes("batch")
                    ? "Horarios bloqueados. La agenda ya está actualizada."
                    : "Franja bloqueada."
                  : "Reserva creada y confirmada.",
      );
      const nextAgendaDate = agendaDateAfterManualCreation(path, body, date);
      if (nextAgendaDate !== date) {
        successDate.current = nextAgendaDate;
        setDate(nextAgendaDate);
      } else await refresh();
      return true;
    } catch (error) {
      setError(error.message);
      setDetails(
        (error.details || []).map((item) => ({
          ...item,
          date: item.date || body?.date,
        })),
      );
      if (error.status === 409) {
        if (
          path.includes("/admin/reservations") ||
          path.includes("/admin/recurring-series")
        )
          setReservationsRevision((value) => value + 1);
        await refresh();
      }
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    if (!discardBulkSelection()) return;
    setBusy(true);
    try {
      await api("/auth/logout", {
        method: "POST",
        headers: { "X-CSRF-Token": session.csrf },
        body: {},
      });
      location.assign("/admin/login");
    } catch (error) {
      setError(error.message);
      setBusy(false);
    }
  }
  function selectTurn(value) {
    setDetailDirty(false);
    setSelection(value);
    setError("");
    setDetails([]);
    setSuccess("");
  }
  function closeSelection() {
    if (
      detailDirty &&
      !window.confirm(
        "Hay cambios sin guardar en el detalle. ¿Querés descartarlos?",
      )
    )
      return;
    setDetailDirty(false);
    setSelection(null);
  }
  function clearBulkSelection() {
    setBulkMode(null);
    setBulkModeChooser(false);
    setBulkSelections([]);
    setBulkConfirm(false);
  }
  function discardBulkSelection() {
    if (
      bulkSelections.length &&
      !window.confirm(
        "Hay horarios seleccionados sin guardar. ¿Querés descartarlos?",
      )
    )
      return false;
    clearBulkSelection();
    return true;
  }
  function changeAgendaDate(nextDate) {
    if (nextDate === date) return;
    if (!discardBulkSelection()) return;
    setDate(nextDate);
  }
  function toggleBulkSlot(value) {
    setBulkSelections((current) =>
      current.some((item) => item.key === value.key)
        ? current.filter((item) => item.key !== value.key)
        : [...current, value],
    );
  }
  async function confirmBulkAction(path, body, headers) {
    const succeeded = await action(path, body, headers);
    if (succeeded) clearBulkSelection();
    return succeeded;
  }
  function startCreation(mode) {
    if (mode === "reservation") {
      const court = agenda.courts[0];
      const slot = agenda.days[0].courts
        .find((item) => item.id === court.id)
        ?.slots.find((item) => item.status === "free") || {
        start: null,
        duration: agenda.duration,
        status: "free",
      };
      selectTurn({
        court,
        slot,
        mode,
        creating: true,
        date: agenda.days[0].date,
      });
      return;
    }
    for (const court of agenda.courts) {
      const slot = agenda.days[0].courts
        .find((item) => item.id === court.id)
        ?.slots.find((item) => item.status === "free");
      if (slot) {
        selectTurn({ court, slot, mode, creating: true });
        return;
      }
    }
    setError(
      "No hay horarios libres en esta fecha. Elegí otro día para continuar.",
    );
  }
  const sections = [
    ["agenda", "Agenda", Clock],
    ["attendance", "Asistencia de hoy", Check],
    ["reservations", "Reservas", Check],
    ["payments", "Pagos", PaymentIcon],
    ["settings", "Horarios y precios", Menu],
    ["blocks", "Bloqueos", CircleAlert],
    ["history", "Historial", Clock],
  ];
  const title = sections.find(([key]) => key === section)[1];
  const selectedReservation =
    selection?.reservation ||
    agenda?.reservations.find(
      (item) => item._id === selection?.slot?.reservationId,
    );
  const detailHeader = selectedReservation
    ? {
        title: new Intl.DateTimeFormat("es-AR", {
          weekday: "short",
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        }).format(new Date(selectedReservation.date + "T12:00:00Z")),
        meta: `${selectedReservation.court} · ${formatTime(selectedReservation.start)} a ${formatTime(selectedReservation.end)}`,
        cancelled: !selectedReservation.active,
      }
    : null;
  const feedback = (error || loadError) && (
    <div className="admin-error" role="alert">
      {error ||
        (selection?.mode === "block"
          ? "No se pudo actualizar la agenda desde el servidor. Los datos del bloqueo se conservan; comprobá la conexión antes de guardar."
          : loadError)}
      {details.map((item, index) => (
        <p key={item.id || index}>
          {item.code || "Bloqueo"} · {item.date || date} ·{" "}
          {formatTime(item.start)} a {formatTime(item.end)}
        </p>
      ))}
    </div>
  );
  return (
    <main className="admin-app">
      <header className="admin-topbar">
        <a className="admin-brand" href="/">
          <span className="admin-brand-mark">
            C<span>·</span>
          </span>
          <span>
            CRISTAL <b>PÁDEL</b>
            <small>ADMINISTRACIÓN DEL CLUB</small>
          </span>
        </a>
        {session?.authenticated && (
          <button disabled={busy} onClick={logout}>
            Cerrar sesión
          </button>
        )}
      </header>
      {!session ? (
        <div className="admin-card admin-empty" role="status">
          {feedback}
          <p>Preparando el acceso…</p>
          {error && (
            <button onClick={() => location.reload()}>Reintentar</button>
          )}
        </div>
      ) : !session.authenticated ? (
        <Login session={session} onLogin={setSession} />
      ) : (
        <div className="admin-layout">
          <aside className="admin-sidebar">
            <span className="admin-eyebrow">TU CLUB</span>
            <nav aria-label="Administración">
              {sections.map(([key, label, Icon]) => (
                <button
                  key={key}
                  aria-current={section === key ? "page" : undefined}
                  disabled={busy}
                  onClick={() => {
                    if (key === section) return;
                    if (!discardBulkSelection()) return;
                    setSection(key);
                    setError("");
                    setDetails([]);
                    setSuccess("");
                  }}
                >
                  <Icon size={19} />
                  <span>{label}</span>
                  <ChevronRight size={15} />
                </button>
              ))}
            </nav>
            <div className="admin-sidebar-note">
              <span className="admin-badge free">● Pago en el club</span>
              <p>Confirmación automática de reservas.</p>
              <small>Hora de Buenos Aires</small>
            </div>
          </aside>
          <div className="admin-workspace">
            <div className="admin-page-heading">
              <div>
                <span className="admin-eyebrow">CRISTAL PÁDEL / GESTIÓN</span>
                <h1 tabIndex={-1}>
                  {title === "Agenda" ? "Agenda del club" : title}
                </h1>
                <p>
                  {section === "settings"
                    ? "Apertura, días habilitados e importe por cancha."
                    : section === "attendance"
                      ? "Registro rápido de los turnos confirmados de hoy."
                    : "Todos los turnos del club, en un mismo lugar."}
                </p>
              </div>
              {agenda &&
                ["agenda", "reservations", "blocks", "history"].includes(
                  section,
                ) && (
                  <div className="admin-actions">
                    <button
                      disabled={busy || !!bulkMode || bulkModeChooser}
                      onClick={() => setRecurringCreation(true)}
                    >
                      ↻ Crear turno fijo
                    </button>
                    <button
                      disabled={busy || !!bulkMode || bulkModeChooser}
                      onClick={() => startCreation("block")}
                    >
                      ⊘ Bloquear horario
                    </button>
                    <button
                      className="admin-primary"
                      disabled={busy || !!bulkMode || bulkModeChooser}
                      onClick={() => startCreation("reservation")}
                    >
                      ＋ Reserva manual
                    </button>
                  </div>
                )}
            </div>
            {![
              "settings",
              "reservations",
              "payments",
              "attendance",
            ].includes(section) && (
              <div className="admin-datebar">
                <div className="admin-date-controls">
                  <button
                    disabled={busy}
                    onClick={() => changeAgendaDate(moveDate(date, -1))}
                    aria-label="Día anterior"
                  >
                    ←
                  </button>
                  <AdminDatePicker
                    id="admin-agenda-calendar"
                    value={date}
                    disabled={busy}
                    onChange={changeAgendaDate}
                  />
                  <button
                    disabled={busy}
                    onClick={() => changeAgendaDate(moveDate(date, 1))}
                    aria-label="Día siguiente"
                  >
                    →
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => changeAgendaDate(today())}
                  >
                    Hoy
                  </button>
                </div>
                <div className="admin-date-caption">
                  <span>
                    {new Intl.DateTimeFormat("es-AR", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                      timeZone: "UTC",
                    }).format(new Date(date + "T12:00:00Z"))}
                  </span>
                  <button
                    disabled={busy}
                    onClick={() => {
                      setError("");
                      refresh();
                    }}
                  >
                    Actualizar
                  </button>
                </div>
              </div>
            )}
            {!selection && feedback}
            {success && (
              <div className="admin-success" role="status">
                <Check size={18} />
                {success}
              </div>
            )}
            {agenda ? (
              <motion.div
                key={section}
                initial={reduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduced ? 0 : 0.2, ease: EASE_OUT }}
              >
                {section === "settings" ? (
                  <Configuration
                    key={agenda.version}
                    agenda={agenda}
                    busy={busy}
                    onSave={(body) =>
                      action("/admin/configuration", body, {}, "PUT")
                    }
                  />
                ) : section === "agenda" ? (
                  <>
                    <div className="admin-legend">
                      <span className="admin-badge free">○ Libre</span>
                      <span className="admin-badge reserved">● Reservado</span>
                      <span className="admin-badge blocked">⊘ Bloqueado</span>
                      <span>Elegí un turno para gestionarlo</span>
                      {!bulkMode && !bulkModeChooser && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setBulkModeChooser(true)}
                        >
                          Seleccionar horarios
                        </button>
                      )}
                    </div>
                    {bulkModeChooser && (
                      <motion.div
                        className="admin-bulk-mode"
                        initial={reduced ? false : { opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: reduced ? 0 : 0.16,
                          ease: EASE_OUT,
                        }}
                      >
                        <strong>¿Qué querés seleccionar?</strong>
                        <button
                          type="button"
                          onClick={() => {
                            setBulkMode("block");
                            setBulkModeChooser(false);
                          }}
                        >
                          Bloquear horarios libres
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBulkMode("unblock");
                            setBulkModeChooser(false);
                          }}
                        >
                          Desbloquear horarios
                        </button>
                        <button
                          type="button"
                          onClick={() => setBulkModeChooser(false)}
                        >
                          Cancelar
                        </button>
                      </motion.div>
                    )}
                    <Agenda
                      agenda={agenda}
                      busy={busy}
                      onSelect={selectTurn}
                      page={page}
                      onPageChange={setPage}
                      selectionMode={bulkMode}
                      selectedSlots={bulkSelections}
                      onToggleSlot={toggleBulkSlot}
                    />
                    {bulkMode && (
                      <div
                        className="admin-bulk-actions"
                        role="region"
                        aria-live="polite"
                      >
                        <div>
                          <strong>
                            {bulkSelections.length}{" "}
                            {bulkSelections.length === 1
                              ? "horario seleccionado"
                              : "horarios seleccionados"}
                          </strong>
                          <span>
                            Modo{" "}
                            {bulkMode === "block" ? "bloquear" : "desbloquear"}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={clearBulkSelection}
                        >
                          Cancelar selección
                        </button>
                        <button
                          type="button"
                          className="admin-primary"
                          disabled={busy || !bulkSelections.length}
                          onClick={() => setBulkConfirm(true)}
                        >
                          {bulkMode === "block"
                            ? "Bloquear seleccionados"
                            : "Desbloquear seleccionados"}
                        </button>
                      </div>
                    )}
                  </>
                ) : section === "reservations" ? (
                  <Reservations
                    agenda={agenda}
                    busy={busy}
                    onSelect={selectTurn}
                    refreshKey={reservationsRevision}
                  />
                ) : section === "attendance" ? (
                  <AttendanceToday
                    agenda={agenda}
                    csrf={session.csrf}
                    busy={busy}
                    refreshKey={reservationsRevision}
                    onSelect={selectTurn}
                    onChanged={() => {
                      setReservationsRevision((value) => value + 1);
                      refresh();
                    }}
                  />
                ) : section === "payments" ? (
                  <Payments
                    busy={busy}
                    onSelect={selectTurn}
                    refreshKey={reservationsRevision}
                  />
                ) : section === "history" ? (
                  <AdminHistory
                    date={date}
                    busy={busy}
                    onSelect={selectTurn}
                    refreshKey={reservationsRevision}
                  />
                ) : (
                  <RecordList
                    agenda={agenda}
                    section={section}
                    busy={busy}
                    onSelect={selectTurn}
                  />
                )}
              </motion.div>
            ) : (
              <div className="admin-card admin-empty" role="status">
                <Clock size={28} />
                <p>
                  {error
                    ? "No pudimos cargar la agenda."
                    : "Cargando los turnos del club…"}
                </p>
                <button
                  onClick={() => {
                    setError("");
                    refresh();
                  }}
                >
                  Reintentar
                </button>
              </div>
            )}
            <p className="admin-sync-note">
              La agenda se actualiza automáticamente cada 5 segundos.
            </p>
          </div>
        </div>
      )}
      {selection && agenda && (
        <AdminDialog busy={busy} onClose={closeSelection} header={detailHeader}>
          {feedback}
          <SlotEditor
            key={
              selection.creating
                ? "new-turn"
                : `${date}-${selection.court.id}-${selection.slot.start}-${selection.slot.reservationId || selection.slot.blockId || ""}`
            }
            selection={selection}
            agenda={agenda}
            busy={busy}
            csrf={session.csrf}
            onAction={action}
            onDirtyChange={setDetailDirty}
            onPaymentChanged={() => {
              setReservationsRevision((value) => value + 1);
              refresh();
            }}
            onReservationChanged={() => {
              setReservationsRevision((value) => value + 1);
              refresh();
            }}
            onModeChange={(mode) =>
              setSelection((value) => ({ ...value, mode }))
            }
          />
        </AdminDialog>
      )}
      {bulkConfirm && bulkMode && agenda && (
        <AdminDialog busy={busy} onClose={() => setBulkConfirm(false)}>
          {feedback}
          <BulkScheduleAction
            mode={bulkMode}
            date={date}
            selections={bulkSelections}
            busy={busy}
            onConfirm={confirmBulkAction}
          />
        </AdminDialog>
      )}
      {recurringCreation && agenda && (
        <AdminDialog busy={false} onClose={() => setRecurringCreation(false)}>
          <RecurringSeriesForm
            agenda={agenda}
            csrf={session.csrf}
            onCreated={(result) => {
              setRecurringCreation(false);
              setReservationsRevision((value) => value + 1);
              setSuccess(
                `Turno fijo creado: ${result.created} reservas confirmadas.`,
              );
              if (result.firstDate !== date) {
                successDate.current = result.firstDate;
                setDate(result.firstDate);
              } else refresh();
            }}
          />
        </AdminDialog>
      )}
    </main>
  );
}
