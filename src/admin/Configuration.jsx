import { React } from "../vendor/runtime.js";
import { formatTime } from "../lib/availability.js";
import { minutes } from "./helpers.js";
export function Configuration({ agenda, onSave, busy }) {
  const [courts, setCourts] = React.useState(() =>
    agenda.courts.map((c) => ({ ...c })),
  );
  const [playerCancellation, setPlayerCancellation] = React.useState(() => ({
    configured: true,
    enabled: agenda.playerCancellation?.enabled === true,
    minHours: agenda.playerCancellation?.minHours ?? 24,
  }));
  const [bookingAdvanceDays, setBookingAdvanceDays] = React.useState(
    agenda.bookingAdvanceDays ?? 365,
  );
  const change = (id, field, value) =>
    setCourts((list) =>
      list.map((c) => (c.id === id ? { ...c, [field]: value } : c)),
    );
  return (
    <form
      className="admin-card"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({
          version: agenda.version,
          courts,
          playerCancellation,
          bookingAdvanceDays,
        });
      }}
    >
      <h2>Horarios y precios</h2>
      <p>
        Turnos de 90 minutos. Los importes de reservas existentes se conservan.
      </p>
      <div className="admin-columns">
        {courts.map((court) => (
          <fieldset key={court.id} disabled={busy}>
            <legend>{court.name}</legend>
            <label>
              Apertura
              <input
                type="time"
                required
                value={formatTime(court.open)}
                onInput={(e) =>
                  change(court.id, "open", minutes(e.target.value))
                }
              />
            </label>
            <label>
              Cierre
              <input
                type="time"
                required
                value={formatTime(court.close)}
                onInput={(e) =>
                  change(court.id, "close", minutes(e.target.value))
                }
              />
            </label>
            <label>
              Precio por turno (ARS)
              <input
                type="number"
                min="0"
                step="1"
                required
                value={court.price}
                onInput={(e) =>
                  change(court.id, "price", Number(e.target.value))
                }
              />
            </label>
            <div className="admin-days">
              {["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sá"].map((day, index) => (
                <label key={day}>
                  <input
                    type="checkbox"
                    checked={court.daysOfWeek.includes(index)}
                    onChange={(e) =>
                      change(
                        court.id,
                        "daysOfWeek",
                        e.target.checked
                          ? [...court.daysOfWeek, index]
                          : court.daysOfWeek.filter((d) => d !== index),
                      )
                    }
                  />
                  {day}
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <fieldset className="admin-cancellation-policy" disabled={busy}>
        <legend>Anticipación de reservas</legend>
        <label>
          Días habilitados hacia adelante
          <input
            type="number"
            min="7"
            max="365"
            step="1"
            required
            value={bookingAdvanceDays}
            onInput={(event) =>
              setBookingAdvanceDays(Number(event.target.value))
            }
          />
        </label>
        <p>
          Define hasta qué fecha pueden consultar y reservar los jugadores.
          Los próximos siete días siguen visibles como accesos rápidos.
        </p>
      </fieldset>
      <fieldset className="admin-cancellation-policy" disabled={busy}>
        <legend>Cancelación online del jugador</legend>
        <label className="admin-policy-toggle">
          <input
            type="checkbox"
            checked={playerCancellation.enabled}
            onChange={(event) =>
              setPlayerCancellation((policy) => ({
                ...policy,
                enabled: event.target.checked,
              }))
            }
          />
          Permitir cancelar desde el enlace privado
        </label>
        <label>
          Anticipación mínima (horas)
          <input
            type="number"
            min="0"
            max="720"
            step="1"
            required
            value={playerCancellation.minHours}
            onInput={(event) =>
              setPlayerCancellation((policy) => ({
                ...policy,
                minHours: Number(event.target.value),
              }))
            }
          />
        </label>
        <p>
          La política queda activa recién al guardar. Fuera del plazo, el
          jugador verá los datos de contacto del club.
        </p>
      </fieldset>
      <button className="admin-primary" disabled={busy}>
        {busy ? "Guardando…" : "Guardar configuración"}
      </button>
    </form>
  );
}
