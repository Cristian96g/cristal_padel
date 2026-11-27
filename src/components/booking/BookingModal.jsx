import { useClubCourts } from "../../hooks/useReservations.js";
import { useTimeouts } from "../../hooks/useTimeouts.js";
import { AnimatePresence, React, motion } from "../../vendor/runtime.js";
import { CLUB, TURN_DURATION } from "../../config/club.js";
import { availableSlots, buildDay, formatTime } from "../../lib/availability.js";
import { WEEKDAYS } from "../../config/calendar.js";
import { createReservationForDate } from "../../lib/reservations.js";
import { api } from "../../lib/api.js";
import {
  capturePickerRect,
  scrollFieldIntoView,
  timestampedRect,
} from "../../lib/dom.jsx";
import { modalSession } from "../../lib/modalSession.js";
import { BookingFooter } from "./BookingFooter.jsx";
import { createElement } from "../../lib/react.js";
import { DialogFocus, Modal } from "../Modal.jsx";
import { stepVariants } from "../../lib/animation.js";
import { BookingConflict } from "./BookingConflict.jsx";
import { BookingPicker } from "./BookingPicker.jsx";
import { FlyingCard, FormField, inputClassName } from "../ui.jsx";
import { BookingConfirmation } from "./BookingConfirmation.jsx";
import { retainPublicSelection } from "./bookingSelection.js";
function BookingModal({
  open: open,
  onClose: onClose,
  days: days,
  initial: initial,
  taken: taken,
  onBooked: onBooked,
  onRefresh,
  onLookup: onLookup,
  onHome: onHome,
  onExited: onExited,
}) {
  const baseCourts = useClubCourts();
  const [submitError, setSubmitError] = React.useState("");
  const scheduleTimeout = useTimeouts();
  const [dayIndex, setDayIndex] = React.useState(0),
    [selectedSlot, setSelectedSlot] = React.useState(null),
    [step, setStep] = React.useState("select"),
    [form, setForm] = React.useState({
      name: "",
      phone: "",
    }),
    [courtId, setCourtId] = React.useState(baseCourts[0].id),
    [touched, setTouched] = React.useState({}),
    [submitting, setSubmitting] = React.useState(!1),
    [conflictDetails, setConflictDetails] = React.useState(null),
    [reservation, setReservation] = React.useState(null),
    [customDate, setCustomDate] = React.useState(""),
    [customAvailability, setCustomAvailability] = React.useState(null),
    [availabilityLoading, setAvailabilityLoading] = React.useState(false),
    [availabilityError, setAvailabilityError] = React.useState(""),
    availabilitySequence = React.useRef(0),
    availabilityController = React.useRef(null),
    busyRef = React.useRef(!1),
    directionRef = React.useRef(1),
    STEP_ORDER = {
      select: 0,
      form: 1,
      sent: 2,
    },
    changeStep = (q) => {
      directionRef.current = STEP_ORDER[q] > STEP_ORDER[step] ? 1 : -1;
      setStep(q);
    };
  React.useEffect(() => {
    if (!open) return;
    const di = initial?.dayIdx ?? 0;
    setDayIndex(di);
    setSelectedSlot(initial?.sel ?? null);
    setStep(initial?.sel ? "form" : "select");
    setForm({
      name: initial?.name || "",
      phone: initial?.phone || "",
    });
    const pref = initial?.sel?.courtId ?? initial?.courtId;
    setCourtId(
      pref ??
        (
          courts.find(
            (q) => days[di] && availableSlots(days[di], q, taken).length,
          ) || courts[0]
        ).id,
    );
    setSubmitError("");
    setTouched({});
    setSubmitting(!1);
    setConflictDetails(null);
    setReservation(null);
    setCustomDate("");
    setCustomAvailability(null);
    setAvailabilityLoading(false);
    setAvailabilityError("");
    availabilityController.current?.abort();
    busyRef.current = !1;
  }, [open, initial]);
  React.useEffect(
    () => () => availabilityController.current?.abort(),
    [],
  );
  const activeAvailability = customDate ? customAvailability : taken,
    selectedDay = customDate
      ? buildDay(customDate, taken?.today || days[0].iso)
      : days[dayIndex],
    courts =
      activeAvailability?.courts?.map((court) => ({
        ...baseCourts.find((saved) => saved.id === court.id),
        ...court,
      })) || baseCourts,
    selectedCourt =
      selectedSlot && courts.find((z) => z.id === selectedSlot.courtId),
    basePrice = selectedCourt ? selectedCourt.price : 0,
    errors = {
      name: form.name.trim().length < 2 ? "Ingresá tu nombre completo" : "",
      phone:
        form.phone.replace(/\D/g, "").length < 8
          ? "Ingresá un teléfono válido"
          : "",
    },
    isValid = !errors.name && !errors.phone,
    dateLabel =
      (selectedDay.index < 2 ? selectedDay.label + " · " : "") +
      WEEKDAYS[selectedDay.date.getUTCDay()] +
      " " +
      selectedDay.num +
      " " +
      selectedDay.month,
    preview =
      !availabilityLoading && selectedSlot && selectedCourt
        ? {
            date: dateLabel,
            court: selectedCourt.name,
            time:
              formatTime(selectedSlot.start) +
              " a " +
              formatTime(selectedSlot.start + TURN_DURATION) +
              " hs",
            base: selectedCourt.price,
            extras: [],
            total: basePrice,
          }
        : null,
    conflict = (fresh) => {
      const alternatives = courts.flatMap((court) =>
        availableSlots(selectedDay, court, fresh).map((start) => ({
          courtId: court.id,
          start,
          court: court.name,
        })),
      );
      alternatives.sort(
        (a, b) =>
          Math.abs(a.start - selectedSlot.start) -
            Math.abs(b.start - selectedSlot.start) || a.courtId - b.courtId,
      );
      setConflictDetails({
        court: selectedCourt.name,
        time: preview.time,
        alts: alternatives.slice(0, 4),
      });
      setSelectedSlot(null);
      changeStep("select");
    },
    submitBooking = async (event) => {
      event.preventDefault();
      if (busyRef.current) return;
      setTouched({ name: true, phone: true });
      if (!isValid || !selectedSlot || !selectedCourt) return;
      busyRef.current = true;
      setSubmitting(true);
      setSubmitError("");
      const started = Date.now();
      try {
        const result = await createReservationForDate(
          selectedDay.iso,
          selectedSlot.courtId,
          selectedSlot.start,
          activeAvailability.duration,
          form,
        );
        if (result.status !== "confirmed") {
          throw new Error(
            "El club canceló la reserva del intento anterior. Podés elegir otro horario o volver a confirmar.",
          );
        }
        // Preserve the original minimum transition delay; success requires the server response.
        scheduleTimeout(
          () => {
            const card = document.querySelector("[data-pp-sumcard]");
            modalSession.flightOrigin = card ? timestampedRect(card) : null;
            setReservation(result);
            changeStep("sent");
            onBooked(result);
            busyRef.current = false;
            setSubmitting(false);
          },
          Math.max(0, 620 - (Date.now() - started)),
        );
      } catch (error) {
        busyRef.current = false;
        setSubmitting(false);
        if (error.status === 409) {
          try {
            const fresh = customDate
              ? await api(`/availability?from=${selectedDay.iso}&days=1`)
              : await onRefresh();
            if (customDate) setCustomAvailability(fresh);
            conflict(fresh);
          } catch (refreshError) {
            setSubmitError(refreshError.message);
          }
        } else setSubmitError(error.message);
      }
    };
  const title =
      step === "sent"
        ? "¡Tu turno está reservado!"
        : step === "form"
          ? "Revisá y confirmá tu turno"
          : "Elegí tu turno (90 min)",
    foot = (
      <BookingFooter
        step={step}
        pv={preview}
        sel={!!selectedSlot && !availabilityLoading}
        busy={submitting || availabilityLoading}
        onNext={() => {
          if (!selectedSlot) return;
          capturePickerRect();
          changeStep("form");
        }}
        onLook={() => reservation && onLookup(reservation.token)}
        onHome={onHome}
      />
    );
  return createElement(
    Modal,
    {
      open: open,
      onClose: onClose,
      onExited: onExited,
      lock: step === "sent" || submitting,
      tall: !0,
      chip: "RESERVA",
      footer: foot,
      title: title,
      sub:
        step === "sent"
          ? "Guardá tu enlace privado para consultar la reserva cuando quieras."
          : `${CLUB.name} · Confirmación automática`,
    },
    <AnimatePresence mode="wait" custom={directionRef.current}>
      {step === "select" && (
        <motion.div
          key="select"
          custom={directionRef.current}
          variants={stepVariants}
          initial="enter"
          animate="center"
          exit="exit"
        >
          {createElement(DialogFocus)}
          {conflictDetails && (
            <BookingConflict
              cf={conflictDetails}
              onPick={(q, z) => {
                setCourtId(q);
                setSelectedSlot({
                  courtId: q,
                  start: z,
                });
                setConflictDetails(null);
              }}
            />
          )}
          {
            <BookingPicker
              days={days}
              taken={activeAvailability}
              dayIdx={dayIndex}
              selectedDay={selectedDay}
              customDate={customDate}
              minDate={taken?.today || days[0].iso}
              maxDate={taken?.lastBookableDate || days[6].iso}
              availabilityLoading={availabilityLoading}
              availabilityError={availabilityError}
              setDay={(q) => {
                availabilitySequence.current += 1;
                availabilityController.current?.abort();
                setCustomDate("");
                setCustomAvailability(null);
                setAvailabilityLoading(false);
                setAvailabilityError("");
                setDayIndex(q);
                setSelectedSlot((current) =>
                  retainPublicSelection(
                    current,
                    days[q],
                    courts.find((court) => court.id === courtId),
                    taken,
                  ),
                );
              }}
              setCustomDate={async (date) => {
                const request = ++availabilitySequence.current;
                availabilityController.current?.abort();
                const controller = new AbortController();
                availabilityController.current = controller;
                setCustomDate(date);
                setCustomAvailability(null);
                setAvailabilityLoading(true);
                setAvailabilityError("");
                try {
                  const snapshot = await api(`/availability?from=${date}&days=1`, {
                    signal: controller.signal,
                  });
                  if (request !== availabilitySequence.current) return;
                  setCustomAvailability(snapshot);
                  const day = buildDay(date, snapshot.today);
                  const court = snapshot.courts.find((item) => item.id === courtId);
                  setSelectedSlot((current) =>
                    retainPublicSelection(current, day, court, snapshot),
                  );
                } catch (error) {
                  if (request !== availabilitySequence.current || controller.signal.aborted) return;
                  setAvailabilityError(error.message);
                  setSelectedSlot(null);
                } finally {
                  if (request === availabilitySequence.current)
                    setAvailabilityLoading(false);
                }
              }}
              cid={courtId}
              setCid={(q) => {
                if (q === courtId) return;
                const nextCourt = courts.find((court) => court.id === q);
                setCourtId(q);
                setSelectedSlot((current) =>
                  retainPublicSelection(
                    current,
                    selectedDay,
                    nextCourt,
                    activeAvailability,
                  ),
                );
              }}
              selected={selectedSlot}
              onPick={(q, z) => {
                setSelectedSlot({
                  courtId: q,
                  start: z,
                });
                setConflictDetails(null);
              }}
            />
          }
        </motion.div>
      )}
      {step === "form" && selectedSlot && (
        <motion.form
          key="form"
          id="pp-book-form"
          onSubmit={submitBooking}
          noValidate={!0}
          custom={directionRef.current}
          variants={stepVariants}
          initial="enter"
          animate="center"
          exit="exit"
          className="space-y-4"
        >
          {createElement(DialogFocus)}
          {submitError && (
            <p role="alert" className="text-sm text-rose-400">
              {submitError}
            </p>
          )}
          {
            <div
              data-pp-sumcard=""
              className="relative rounded-xl border border-emerald-400/25 bg-emerald-400/5 p-3.5 text-sm"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              {
                <motion.div
                  initial={{
                    opacity: 0,
                    y: 4,
                  }}
                  animate={{
                    opacity: 1,
                    y: 0,
                  }}
                  transition={{
                    delay: 0.14,
                    duration: 0.22,
                  }}
                  style={{
                    minWidth: 0,
                  }}
                >
                  {
                    <p
                      className="font-medium text-white"
                      style={{
                        overflowWrap: "anywhere",
                      }}
                    >
                      {preview.court + " · " + preview.time}
                    </p>
                  }
                  {
                    <p
                      className="text-xs text-zinc-400"
                      style={{
                        marginTop: 2,
                      }}
                    >
                      {preview.date}
                    </p>
                  }
                </motion.div>
              }
              {
                <motion.button
                  type="button"
                  whileTap={{
                    scale: 0.92,
                  }}
                  disabled={submitting}
                  onClick={() => changeStep("select")}
                  style={{
                    flexShrink: 0,
                  }}
                  className="text-xs font-medium text-emerald-400 underline-offset-2 hover:underline"
                >
                  {"Cambiar"}
                </motion.button>
              }
              {<FlyingCard />}
            </div>
          }
          {
            <div className="grid gap-4 sm:grid-cols-2">
              {
                <FormField
                  label="Nombre y apellido"
                  error={touched.name && errors.name}
                  valid={touched.name && !errors.name}
                >
                  {
                    <input
                      data-pp-f="name"
                      type="text"
                      autoComplete="name"
                      disabled={submitting}
                      style={{
                        fontSize: 16,
                        minWidth: 0,
                        maxWidth: "100%",
                      }}
                      className={inputClassName(
                        touched.name && errors.name,
                        touched.name && !errors.name,
                      )}
                      placeholder="Ej: Lucía Fernández"
                      value={form.name}
                      onChange={(B) =>
                        setForm({
                          ...form,
                          name: B.target.value,
                        })
                      }
                      onFocus={(event) =>
                        scrollFieldIntoView(event.target, scheduleTimeout)
                      }
                      onBlur={() =>
                        setTouched((B) => ({
                          ...B,
                          name: !0,
                        }))
                      }
                    />
                  }
                </FormField>
              }
              {
                <FormField
                  label="Teléfono / WhatsApp"
                  error={touched.phone && errors.phone}
                  valid={touched.phone && !errors.phone}
                >
                  {
                    <input
                      data-pp-f="phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      disabled={submitting}
                      style={{
                        fontSize: 16,
                        minWidth: 0,
                        maxWidth: "100%",
                      }}
                      className={inputClassName(
                        touched.phone && errors.phone,
                        touched.phone && !errors.phone,
                      )}
                      placeholder="11 5555 0000"
                      value={form.phone}
                      onChange={(B) =>
                        setForm({
                          ...form,
                          phone: B.target.value,
                        })
                      }
                      onFocus={(event) =>
                        scrollFieldIntoView(event.target, scheduleTimeout)
                      }
                      onBlur={() =>
                        setTouched((B) => ({
                          ...B,
                          phone: !0,
                        }))
                      }
                    />
                  }
                </FormField>
              }
            </div>
          }
          {
            <p
              role="status"
              aria-live="polite"
              className="text-center text-xs text-zinc-500"
            >
              {submitting
                ? "Confirmando tu turno…"
                : `Al tocar «Confirmar turno» la reserva se confirma automáticamente. No se envía WhatsApp ni se realiza ningún cobro: se abona en el club al llegar. ${taken?.playerCancellation?.enabled ? `Podés cancelar online hasta ${taken.playerCancellation.minHours} horas antes.` : "Las cancelaciones se coordinan con el club."}`}
            </p>
          }
        </motion.form>
      )}
      {step === "sent" && reservation && (
        <BookingConfirmation key="sent" r={reservation} />
      )}
    </AnimatePresence>,
  );
}
export { BookingModal };
