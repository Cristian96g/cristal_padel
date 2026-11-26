import { ObjectId } from "mongodb";
import {
  assert,
  clubNow,
  clubDateTime,
  validDate,
  addDays,
  slotStarts,
  validateInterval,
  player,
  reason,
  digest,
  secretToken,
  encryptToken,
  decryptToken,
  timeLabel,
} from "./domain.js";
import { recurringDates } from "./recurring.js";

export function createBookingService({
  client,
  db,
  tokenSecret,
  now = () => new Date(),
}) {
  const reservations = db.collection("reservations"),
    blocks = db.collection("blocks"),
    recurringSeries = db.collection("recurringSeries"),
    payments = db.collection("payments"),
    adminOperations = db.collection("adminOperations");
  // Every schedule mutation first writes this SAME document inside its transaction.
  // Concurrent transactions therefore retry against a fresh snapshot, preventing
  // write skew even for partially overlapping blocks or schedule configuration.
  async function mutate(callback) {
    return client.withSession((session) =>
      session.withTransaction(
        async () => {
          const settings = await db
            .collection("settings")
            .findOneAndUpdate(
              { _id: "club" },
              { $inc: { writeRevision: 1 } },
              { session, returnDocument: "after" },
            );
          return callback(session, settings);
        },
        {
          readConcern: { level: "snapshot" },
          writeConcern: { w: "majority" },
          readPreference: "primary",
        },
      ),
    );
  }
  async function audit(session, entityId, action, actor, details = {}) {
    await db
      .collection("audit")
      .insertOne({ entityId, action, actor, at: now(), details }, { session });
  }
  async function conflicts(input, session, excludedReservationId) {
    const interval = {
      date: input.date,
      courtId: input.courtId,
      active: true,
      start: { $lt: input.start + input.duration },
      end: { $gt: input.start },
    };
    return [
      ...(await reservations
        .find(
          {
            ...interval,
            ...(excludedReservationId
              ? { _id: { $ne: excludedReservationId } }
              : {}),
          },
          { session },
        )
        .toArray()),
      ...(await blocks.find(interval, { session }).toArray()),
    ];
  }
  function reservationTotalMinor(record) {
    return Number.isSafeInteger(record.totalMinor)
      ? record.totalMinor
      : record.total * 100;
  }
  function paymentState(totalMinor, paidMinor = 0) {
    const balanceMinor = Math.max(totalMinor - paidMinor, 0);
    const excessMinor = Math.max(paidMinor - totalMinor, 0);
    return {
      currency: "ARS",
      totalMinor,
      paidMinor,
      balanceMinor,
      excessMinor,
      status:
        paidMinor <= 0
          ? "pending"
          : paidMinor < totalMinor
            ? "partial"
            : "paid",
    };
  }
  function reservationPayment(record) {
    return paymentState(reservationTotalMinor(record), record.paidMinor || 0);
  }
  function confirmedPaidMinor(movements) {
    return movements
      .filter((movement) => movement.status === "confirmed")
      .reduce((total, movement) => total + movement.amountMinor, 0);
  }
  function cancellationPolicy(settings, record) {
    const saved = settings?.playerCancellation || {};
    const configured = saved.configured === true;
    const enabled = configured && saved.enabled === true;
    const minHours = Number.isInteger(saved.minHours) ? saved.minHours : 24;
    const contact = {
      phone: settings?.club?.phone || "",
      email: settings?.club?.email || "",
    };
    if (!record) return { configured, enabled, minHours, contact };
    const startAt = clubDateTime(
      record.date,
      record.start,
      settings?.timeZone,
    );
    const remainingMs = startAt.getTime() - now().getTime();
    const started = remainingMs <= 0;
    const withinDeadline = remainingMs >= minHours * 60 * 60 * 1000;
    const active = record.active && record.status === "confirmed";
    let unavailableReason = "";
    if (!active) unavailableReason = "Esta reserva ya no está activa.";
    else if (started) unavailableReason = "El turno ya comenzó.";
    else if (!enabled)
      unavailableReason = "La cancelación online no está habilitada.";
    else if (!withinDeadline)
      unavailableReason = `El plazo de cancelación online es de ${minHours} horas antes del turno.`;
    return {
      configured,
      enabled,
      minHours,
      eligible: active && !started && enabled && withinDeadline,
      unavailableReason,
      deadline: new Date(
        startAt.getTime() - minHours * 60 * 60 * 1000,
      ).toISOString(),
      contact,
    };
  }
  function bookingWindow(settings) {
    const days = Number.isInteger(settings?.bookingAdvanceDays)
      ? settings.bookingAdvanceDays
      : 365;
    const today = clubNow(now()).date;
    return { days, lastDate: addDays(today, days) };
  }
  function publicSummary(record, includeLink = false, settings = null) {
    const paymentSummary = reservationPayment(record);
    const result = {
      code: record.code,
      status: record.status,
      auto: true,
      iso: record.date,
      date: record.date,
      courtId: record.courtId,
      court: record.court,
      start: record.start,
      duration: record.duration,
      time: `${timeLabel(record.start)} a ${timeLabel(record.end)} hs`,
      base: record.total,
      total: record.total,
      extras: [],
      payment: "at_club",
      paymentStatus: paymentSummary.status,
      totalMinor: paymentSummary.totalMinor,
      paidMinor: paymentSummary.paidMinor,
      balanceMinor: paymentSummary.balanceMinor,
      excessMinor: paymentSummary.excessMinor,
      currency: paymentSummary.currency,
      revision: record.revision || 0,
      recurring: Boolean(record.seriesId),
      cancellation: cancellationPolicy(settings, record),
      reason:
        record.status === "cancelled"
          ? record.cancelledBy?.type === "player"
            ? "La reserva fue cancelada por el jugador."
            : "La reserva fue cancelada por el club."
          : "",
    };
    if (includeLink)
      result.token = decryptToken(record.tokenCipher, tokenSecret);
    return result;
  }
  function recurringIdentity(type, actor, key, payload) {
    assert(
      typeof key === "string" && /^[A-Za-z0-9_-]{20,128}$/.test(key),
      "Falta una clave de reintento válida.",
    );
    return {
      operationId: digest(`admin:${actor.id}:recurring:${type}:${key}`),
      fingerprint: digest(JSON.stringify(payload)),
    };
  }
  async function recurringPlan(input, session, settings) {
    assert(Number.isInteger(input.courtId), "Cancha inválida.");
    assert(Number.isInteger(input.start), "Horario inválido.");
    const customer = player(input);
    const dates = recurringDates(input);
    const current = clubNow(now());
    assert(
      validDate(input.startDate) >= current.date,
      "La fecha de inicio no puede estar en el pasado.",
    );
    const court = await db
      .collection("courts")
      .findOne({ _id: input.courtId }, { session });
    assert(court, "Cancha inexistente.");
    const occurrences = [];
    for (const date of dates) {
      const interval = {
        date,
        courtId: input.courtId,
        start: input.start,
        duration: settings.duration,
      };
      let conflict = null;
      try {
        validateInterval(interval, court, settings.duration, now());
      } catch (error) {
        conflict = { type: "schedule", message: error.message };
      }
      if (!conflict) {
        const occupied = await conflicts(interval, session);
        if (occupied.length) {
          const item = occupied[0];
          conflict = {
            type: item.code ? "reservation" : "block",
            message: item.code
              ? `Ocupado por la reserva ${item.code}.`
              : `Bloqueado${item.reason ? `: ${item.reason}` : "."}`,
          };
        }
      }
      occurrences.push({
        date,
        courtId: court._id,
        court: court.name,
        start: input.start,
        end: input.start + settings.duration,
        duration: settings.duration,
        total: court.price,
        available: !conflict,
        conflict,
      });
    }
    return {
      customer,
      court,
      weekday: input.weekday,
      startDate: validDate(input.startDate),
      endDate: validDate(input.endDate),
      occurrences,
    };
  }
  async function previewRecurring(input) {
    return client.withSession((session) =>
      session.withTransaction(
        async () => {
          const settings = await db
            .collection("settings")
            .findOne({ _id: "club" }, { session });
          const plan = await recurringPlan(input, session, settings);
          return { occurrences: plan.occurrences };
        },
        { readConcern: { level: "snapshot" }, readPreference: "primary" },
      ),
    );
  }
  async function createRecurring(input, key, actor) {
    const excludedDates = [...new Set(input.excludedDates || [])].sort();
    excludedDates.forEach(validDate);
    const payload = {
      name: input.name,
      phone: input.phone,
      courtId: input.courtId,
      weekday: input.weekday,
      start: input.start,
      startDate: input.startDate,
      endDate: input.endDate,
      excludedDates,
    };
    const identity = recurringIdentity("create", actor, key, payload);
    return mutate(async (session, settings) => {
      const previous = await adminOperations.findOne(
        { _id: identity.operationId },
        { session },
      );
      if (previous) {
        assert(
          previous.fingerprint === identity.fingerprint,
          "La clave de reintento pertenece a otra solicitud.",
          409,
        );
        return previous.result;
      }
      const plan = await recurringPlan(payload, session, settings);
      const generated = new Set(plan.occurrences.map((item) => item.date));
      assert(
        excludedDates.every((date) => generated.has(date)),
        "Hay fechas excluidas que no pertenecen a la serie.",
      );
      const unresolved = plan.occurrences.filter(
        (item) => item.conflict && !excludedDates.includes(item.date),
      );
      assert(
        !unresolved.length,
        "Hay fechas ocupadas o fuera del horario. Excluilas explícitamente o cambiá la configuración.",
        409,
        unresolved,
      );
      const accepted = plan.occurrences.filter(
        (item) => !excludedDates.includes(item.date),
      );
      assert(accepted.length, "La serie debe conservar al menos una fecha.");
      const at = now();
      const seriesId = new ObjectId();
      const series = {
        _id: seriesId,
        ...plan.customer,
        courtId: plan.court._id,
        court: plan.court.name,
        weekday: plan.weekday,
        start: input.start,
        duration: settings.duration,
        startDate: plan.startDate,
        endDate: plan.endDate,
        excludedDates,
        status: "active",
        revision: 0,
        createdAt: at,
        updatedAt: at,
        createdBy: actor,
      };
      const records = accepted.map((occurrence) => {
        const token = secretToken();
        const _id = new ObjectId();
        return {
          _id,
          date: occurrence.date,
          courtId: occurrence.courtId,
          start: occurrence.start,
          duration: occurrence.duration,
          ...plan.customer,
          court: occurrence.court,
          end: occurrence.end,
          total: occurrence.total,
          totalMinor: occurrence.total * 100,
          paidMinor: 0,
          paymentStatus: "pending",
          paymentRevision: 0,
          attendanceStatus: "unregistered",
          attendanceRevision: 0,
          status: "confirmed",
          active: true,
          payment: "at_club",
          source: "admin_recurring",
          code:
            "CRP-" +
            secretToken()
              .replace(/[^A-Z0-9]/gi, "")
              .slice(0, 10)
              .toUpperCase(),
          tokenHash: digest(token),
          tokenCipher: encryptToken(token, tokenSecret),
          idempotencyKey: digest(`recurring:${seriesId}:${occurrence.date}`),
          fingerprint: digest(JSON.stringify(payload)),
          revision: 0,
          recurring: true,
          seriesId,
          seriesOccurrenceDate: occurrence.date,
          createdAt: at,
          updatedAt: at,
          createdBy: actor,
        };
      });
      await recurringSeries.insertOne(series, { session });
      await reservations.insertMany(records, { session });
      await audit(session, seriesId, "recurring_series_created", actor, {
        dates: records.map((record) => record.date),
        excludedDates,
      });
      for (const record of records)
        await audit(session, record._id, "created", actor, {
          source: record.source,
          total: record.total,
          seriesId,
          recurring: true,
          excludedDates,
        });
      const result = {
        seriesId,
        created: records.length,
        firstDate: records[0].date,
        occurrences: records.map((record) => ({
          id: record._id,
          date: record.date,
          code: record.code,
          total: record.total,
        })),
      };
      await adminOperations.insertOne(
        {
          _id: identity.operationId,
          type: "recurring_create",
          fingerprint: identity.fingerprint,
          result,
          createdAt: at,
        },
        { session },
      );
      return result;
    });
  }
  async function create(input, key, actor = { type: "web" }, manual = false) {
    assert(
      typeof key === "string" && /^[A-Za-z0-9_-]{20,128}$/.test(key),
      "Falta una clave de reintento válida.",
    );
    assert(Number.isInteger(input.courtId), "Cancha inválida.");
    const customer = player(input);
    const payload = {
      date: validDate(input.date),
      courtId: input.courtId,
      start: input.start,
      duration: input.duration,
      ...customer,
    };
    const owner = manual ? `admin:${actor.id}` : "web";
    const idempotencyKey = digest(owner + ":" + key),
      fingerprint = digest(JSON.stringify(payload));
    return mutate(async (session, settings) => {
      const existing = await reservations.findOne(
        { idempotencyKey },
        { session },
      );
      if (existing) {
        assert(
          existing.fingerprint === fingerprint,
          "La clave de reintento pertenece a otra solicitud.",
          409,
        );
        return publicSummary(existing, true, settings);
      }
      const court = await db
        .collection("courts")
        .findOne({ _id: input.courtId }, { session });
      assert(court, "Cancha inexistente.");
      if (!manual) {
        const window = bookingWindow(settings);
        assert(
          payload.date <= window.lastDate,
          `Las reservas se habilitan con hasta ${window.days} días de anticipación.`,
        );
      }
      validateInterval(payload, court, settings.duration, now());
      assert(
        !(await conflicts(payload, session)).length,
        "Otra persona reservó ese horario o el club lo bloqueó. Elegí otro turno.",
        409,
      );
      const token = secretToken(),
        _id = new ObjectId(),
        at = now();
      const record = {
        _id,
        ...payload,
        court: court.name,
        end: input.start + input.duration,
        total: court.price,
        totalMinor: court.price * 100,
        paidMinor: 0,
        paymentStatus: "pending",
        paymentRevision: 0,
        attendanceStatus: "unregistered",
        attendanceRevision: 0,
        status: "confirmed",
        active: true,
        payment: "at_club",
        source: manual ? "admin" : "web",
        code:
          "CRP-" +
          secretToken()
            .replace(/[^A-Z0-9]/gi, "")
            .slice(0, 10)
            .toUpperCase(),
        tokenHash: digest(token),
        tokenCipher: encryptToken(token, tokenSecret),
        idempotencyKey,
        fingerprint,
        revision: 0,
        createdAt: at,
        updatedAt: at,
        createdBy: manual ? actor : { type: "web", id: _id.toHexString() },
      };
      await reservations.insertOne(record, { session });
      await audit(session, _id, "created", record.createdBy, {
        source: record.source,
        total: record.total,
      });
      return publicSummary(record, true, settings);
    });
  }
  async function availability(
    from = clubNow(now()).date,
    count = 7,
    admin = false,
  ) {
    validDate(from);
    assert(
      Number.isInteger(count) && count >= 1 && count <= 31,
      "Rango inválido.",
    );
    // One read transaction keeps courts, prices and occupied intervals consistent.
    return client.withSession((session) =>
      session.withTransaction(
        async () => {
          const settings = await db
            .collection("settings")
            .findOne({ _id: "club" }, { session });
          const window = bookingWindow(settings);
          const today = clubNow(now());
          if (!admin) {
            const lastRequestedDate = addDays(from, count - 1);
            assert(
              from >= today.date && lastRequestedDate <= window.lastDate,
              `La disponibilidad pública se consulta entre hoy y ${window.lastDate}.`,
            );
          }
          const courts = await db
            .collection("courts")
            .find({}, { session })
            .sort({ _id: 1 })
            .toArray();
          const query = {
            date: { $gte: from, $lte: addDays(from, count - 1) },
          };
          const records = await reservations
            .find({ ...query, ...(admin ? {} : { active: true }) }, { session })
            .toArray();
          const blocked = await blocks
            .find({ ...query, ...(admin ? {} : { active: true }) }, { session })
            .toArray();
          const days = Array.from({ length: count }, (_, index) => {
            const date = addDays(from, index);
            return {
              date,
              courts: courts.map((court) => ({
                id: court._id,
                price: court.price,
                slots: slotStarts(court, date, settings.duration).map(
                  (start) => {
                    const reservation = records.find(
                      (r) =>
                        r.active &&
                        r.date === date &&
                        r.courtId === court._id &&
                        r.start < start + settings.duration &&
                        r.end > start,
                    );
                    const block = blocked.find(
                      (r) =>
                        r.active &&
                        r.date === date &&
                        r.courtId === court._id &&
                        r.start < start + settings.duration &&
                        r.end > start,
                    );
                    return {
                      start,
                      duration: settings.duration,
                      price: court.price,
                      status: reservation
                        ? "reserved"
                        : block
                          ? "blocked"
                          : date < today.date ||
                              (date === today.date && start <= today.minute)
                            ? "past"
                            : "free",
                      ...(admin
                        ? {
                            reservationId: reservation?._id,
                            blockId: block?._id,
                          }
                        : {}),
                    };
                  },
                ),
              })),
            };
          });
          const result = {
            timeZone: settings.timeZone,
            duration: settings.duration,
            version: settings.version,
            today: today.date,
            serverTime: now().toISOString(),
            courts: courts.map(({ _id, ...court }) => ({ id: _id, ...court })),
            playerCancellation: cancellationPolicy(settings),
            bookingAdvanceDays: window.days,
            lastBookableDate: window.lastDate,
            days,
          };
          if (admin) {
            result.reservations = records.map(
              ({
                tokenHash,
                tokenCipher,
                idempotencyKey,
                fingerprint,
                lastRescheduleKey,
                lastRescheduleFingerprint,
                ...r
              }) => {
                const summary = reservationPayment(r);
                return {
                  ...r,
                  totalMinor: summary.totalMinor,
                  paidMinor: summary.paidMinor,
                  balanceMinor: summary.balanceMinor,
                  excessMinor: summary.excessMinor,
                  paymentStatus: summary.status,
                  currency: summary.currency,
                };
              },
            );
            result.blocks = blocked;
          }
          return result;
        },
        { readConcern: { level: "snapshot" }, readPreference: "primary" },
      ),
    );
  }
  async function lookup(token) {
    assert(
      typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token),
      "Enlace privado inválido.",
      404,
    );
    const record = await reservations.findOne({ tokenHash: digest(token) });
    assert(
      record,
      "El acceso privado no es válido o fue reemplazado.",
      404,
    );
    const movements = await payments
      .find(
        { reservationId: record._id, status: "confirmed" },
        { projection: { amountMinor: 1, status: 1 } },
      )
      .toArray();
    const settings = await db.collection("settings").findOne({ _id: "club" });
    return publicSummary(
      {
        ...record,
        paidMinor: confirmedPaidMinor(movements),
      },
      false,
      settings,
    );
  }
  async function cancelByPlayer(input, key) {
    assert(
      typeof input.token === "string" &&
        /^[A-Za-z0-9_-]{43}$/.test(input.token),
      "Enlace privado inválido.",
      404,
    );
    assert(
      typeof key === "string" && /^[A-Za-z0-9_-]{20,128}$/.test(key),
      "Falta una clave de reintento válida.",
    );
    assert(Number.isInteger(input.expectedRevision), "Revisión inválida.");
    const description = reason(input.reason);
    const tokenHash = digest(input.token);
    const requestKey = digest(`player-cancel:${key}`);
    return mutate(async (session, settings) => {
      const record = await reservations.findOne({ tokenHash }, { session });
      assert(
        record,
        "El acceso privado no es válido o fue reemplazado.",
        404,
      );
      const fingerprint = digest(
        JSON.stringify({
          reservationId: record._id.toHexString(),
          expectedRevision: input.expectedRevision,
          reason: description,
        }),
      );
      if (record.lastPlayerCancellationKey === requestKey) {
        assert(
          record.lastPlayerCancellationFingerprint === fingerprint,
          "La clave de reintento pertenece a otra solicitud.",
          409,
        );
        return publicSummary(record, false, settings);
      }
      const policy = cancellationPolicy(settings, record);
      assert(
        policy.configured && policy.enabled,
        "La cancelación online no está habilitada. Comunicate con el club.",
        409,
      );
      assert(
        record.active && record.status === "confirmed",
        "Esta reserva ya no está activa.",
        409,
      );
      assert(
        (record.revision || 0) === input.expectedRevision,
        "La reserva cambió desde que abriste la confirmación. Actualizala antes de cancelar.",
        409,
      );
      assert(
        policy.eligible,
        policy.unavailableReason + " Comunicate con el club.",
        409,
      );
      const at = now();
      const actor = { type: "player" };
      const result = await reservations.findOneAndUpdate(
        {
          _id: record._id,
          active: true,
          status: "confirmed",
          revision: record.revision || 0,
        },
        {
          $set: {
            active: false,
            status: "cancelled",
            reason: description,
            cancelledBy: actor,
            updatedAt: at,
            lastPlayerCancellationKey: requestKey,
            lastPlayerCancellationFingerprint: fingerprint,
          },
          $inc: { revision: 1 },
        },
        { session, returnDocument: "after" },
      );
      assert(
        result,
        "La reserva fue modificada por otra persona. Actualizala antes de cancelar.",
        409,
      );
      await audit(session, record._id, "cancelled_by_player", actor, {
        reason: description,
        source: "player",
        recurringOccurrence: Boolean(record.seriesId),
      });
      if (record.seriesId) {
        const activeOccurrences = await reservations.countDocuments(
          { seriesId: record.seriesId, active: true },
          { session },
        );
        await recurringSeries.updateOne(
          { _id: record.seriesId },
          {
            $inc: { revision: 1 },
            $set: {
              updatedAt: at,
              ...(activeOccurrences ? {} : { status: "cancelled" }),
            },
          },
          { session },
        );
      }
      return publicSummary(result, false, settings);
    });
  }
  function objectId(id) {
    assert(
      typeof id === "string" && /^[a-f0-9]{24}$/i.test(id),
      "Identificador inválido.",
    );
    return new ObjectId(id);
  }
  function noteSummary(record) {
    return {
      text: record.internalNote?.text || "",
      revision: record.noteRevision || 0,
      updatedAt: record.internalNote?.updatedAt || null,
      updatedBy: record.internalNote?.updatedBy
        ? {
            type: record.internalNote.updatedBy.type,
            email: record.internalNote.updatedBy.email,
          }
        : null,
    };
  }
  async function getNote(id) {
    const record = await reservations.findOne(
      { _id: objectId(id) },
      { projection: { internalNote: 1, noteRevision: 1 } },
    );
    assert(record, "Reserva inexistente.", 404);
    return noteSummary(record);
  }
  async function updateNote(id, input, actor) {
    const _id = objectId(id);
    assert(typeof input.text === "string", "La nota debe ser texto.");
    assert(
      input.text.length <= 1000,
      "La nota interna debe tener hasta 1000 caracteres.",
    );
    assert(
      Number.isInteger(input.expectedRevision) && input.expectedRevision >= 0,
      "Revisión de nota inválida.",
    );
    return mutate(async (session) => {
      const record = await reservations.findOne({ _id }, { session });
      assert(record, "Reserva inexistente.", 404);
      const current = noteSummary(record);
      assert(
        current.revision === input.expectedRevision,
        "La nota fue modificada por otra persona. Revisá la versión guardada antes de continuar.",
        409,
        { current },
      );
      if (current.text === input.text) return current;
      const updatedAt = now();
      const revision = current.revision + 1;
      await reservations.updateOne(
        { _id },
        {
          $set: {
            internalNote: { text: input.text, updatedAt, updatedBy: actor },
            noteRevision: revision,
          },
        },
        { session },
      );
      await audit(session, _id, "internal_note_updated", actor, {
        before: current.text,
        after: input.text,
        revision,
      });
      return {
        text: input.text,
        revision,
        updatedAt,
        updatedBy: { type: actor.type, email: actor.email },
      };
    });
  }
  async function rotatePrivateAccess(id, input, key, actor) {
    const reservationId = objectId(id);
    assert(
      typeof key === "string" && /^[A-Za-z0-9_-]{20,128}$/.test(key),
      "Falta una clave de reintento válida.",
    );
    assert(
      Number.isInteger(input.expectedAccessRevision) &&
        input.expectedAccessRevision >= 0,
      "Revisión de acceso inválida.",
    );
    const operationId = digest(
      `admin:${actor.id}:private-access:${reservationId}:${key}`,
    );
    const fingerprint = digest(
      JSON.stringify({ expectedAccessRevision: input.expectedAccessRevision }),
    );
    return mutate(async (session) => {
      const previous = await adminOperations.findOne(
        { _id: operationId },
        { session },
      );
      if (previous) {
        assert(
          previous.fingerprint === fingerprint,
          "La clave de reintento pertenece a otra regeneración.",
          409,
        );
        const current = await reservations.findOne(
          { _id: reservationId },
          { session, projection: { tokenHash: 1, accessRevision: 1 } },
        );
        assert(current, "Reserva inexistente.", 404);
        assert(
          current.tokenHash === previous.resultTokenHash &&
            (current.accessRevision || 0) === previous.result.accessRevision,
          "El acceso fue regenerado nuevamente. Abrí el detalle actualizado antes de continuar.",
          409,
        );
        return {
          ...previous.result,
          token: decryptToken(previous.resultTokenCipher, tokenSecret),
        };
      }
      const record = await reservations.findOne(
        { _id: reservationId },
        { session },
      );
      assert(record, "Reserva inexistente.", 404);
      const currentRevision = record.accessRevision || 0;
      assert(
        currentRevision === input.expectedAccessRevision,
        "El acceso privado fue regenerado por otra persona. Cerrá el detalle y volvé a abrirlo.",
        409,
      );
      const token = secretToken();
      const tokenHash = digest(token);
      const tokenCipher = encryptToken(token, tokenSecret);
      const rotatedAt = now();
      const accessRevision = currentRevision + 1;
      const updated = await reservations.updateOne(
        {
          _id: reservationId,
          ...(record.accessRevision === undefined
            ? { accessRevision: { $exists: false } }
            : { accessRevision: currentRevision }),
          tokenHash: record.tokenHash,
        },
        {
          $set: {
            tokenHash,
            tokenCipher,
            accessRevision,
            accessRotatedAt: rotatedAt,
            accessRotatedBy: actor,
          },
        },
        { session },
      );
      assert(
        updated.modifiedCount === 1,
        "El acceso privado fue regenerado por otra persona. Cerrá el detalle y volvé a abrirlo.",
        409,
      );
      await audit(session, reservationId, "private_access_rotated", actor, {
        accessRevision,
      });
      const result = { accessRevision, rotatedAt };
      await adminOperations.insertOne(
        {
          _id: operationId,
          type: "private_access_rotation",
          fingerprint,
          reservationId,
          result,
          resultTokenHash: tokenHash,
          resultTokenCipher: tokenCipher,
          createdAt: rotatedAt,
        },
        { session },
      );
      return { ...result, token };
    });
  }
  async function updateAttendance(id, input, key, actor) {
    const reservationId = objectId(id);
    assert(
      typeof key === "string" && /^[A-Za-z0-9_-]{20,128}$/.test(key),
      "Falta una clave de reintento válida.",
    );
    assert(
      ["unregistered", "attended", "absent"].includes(input.status),
      "Estado de asistencia inválido.",
    );
    assert(
      Number.isInteger(input.expectedRevision) &&
        Number.isInteger(input.expectedReservationRevision),
      "Revisión de asistencia inválida.",
    );
    const description = reason(input.reason);
    const operationId = digest(
      `admin:${actor.id}:attendance:${reservationId}:${key}`,
    );
    const fingerprint = digest(
      JSON.stringify({
        status: input.status,
        reason: description,
        expectedRevision: input.expectedRevision,
        expectedReservationRevision: input.expectedReservationRevision,
      }),
    );
    return mutate(async (session, settings) => {
      const previous = await adminOperations.findOne(
        { _id: operationId },
        { session },
      );
      if (previous) {
        assert(
          previous.fingerprint === fingerprint,
          "La clave de reintento pertenece a otra marcación.",
          409,
        );
        return previous.result;
      }
      const record = await reservations.findOne(
        { _id: reservationId },
        { session },
      );
      assert(record, "Reserva inexistente.", 404);
      assert(
        record.active && record.status === "confirmed",
        "No se puede registrar asistencia en una reserva cancelada.",
        409,
      );
      assert(
        (record.revision || 0) === input.expectedReservationRevision,
        "La reserva fue modificada. Cerrá el detalle y volvé a abrirlo.",
        409,
      );
      const currentStatus = record.attendanceStatus || "unregistered";
      const currentRevision = record.attendanceRevision || 0;
      assert(
        currentRevision === input.expectedRevision,
        "La asistencia fue modificada por otra persona. Actualizá el detalle.",
        409,
      );
      assert(
        currentStatus !== input.status,
        "La reserva ya tiene ese estado de asistencia.",
        409,
      );
      const correction = currentStatus !== "unregistered";
      assert(
        !correction || description.length > 0,
        "Ingresá un motivo para corregir la asistencia.",
      );
      const currentTime = now().getTime();
      const startTime = clubDateTime(
        record.date,
        record.start,
        settings.timeZone,
      ).getTime();
      const endTime = clubDateTime(
        record.date,
        record.end,
        settings.timeZone,
      ).getTime();
      if (input.status === "attended")
        assert(
          currentTime >= startTime,
          "Podés marcar asistencia desde el inicio del turno.",
          409,
        );
      if (input.status === "absent")
        assert(
          currentTime >= endTime,
          "Podés marcar una ausencia cuando termine el turno.",
          409,
        );
      const at = now();
      const result = {
        status: input.status,
        revision: currentRevision + 1,
        updatedAt: at,
        updatedBy: { type: actor.type, email: actor.email },
      };
      const updated = await reservations.updateOne(
        {
          _id: reservationId,
          active: true,
          status: "confirmed",
          revision: record.revision || 0,
          attendanceRevision:
            record.attendanceRevision === undefined
              ? { $exists: false }
              : currentRevision,
        },
        {
          $set: {
            attendanceStatus: result.status,
            attendanceRevision: result.revision,
            attendanceUpdatedAt: at,
            attendanceUpdatedBy: actor,
          },
        },
        { session },
      );
      assert(
        updated.modifiedCount === 1,
        "La asistencia fue modificada por otra persona. Actualizá el detalle.",
        409,
      );
      await audit(session, reservationId, "attendance_updated", actor, {
        before: currentStatus,
        after: input.status,
        reason: description,
        correction,
      });
      await adminOperations.insertOne(
        {
          _id: operationId,
          type: "attendance_update",
          fingerprint,
          result,
          createdAt: at,
        },
        { session },
      );
      return result;
    });
  }
  function adminMovement(record) {
    return {
      id: record._id,
      origin: record.origin,
      method: record.method,
      currency: record.currency,
      amountMinor: record.amountMinor,
      status: record.status,
      revision: record.revision || 0,
      createdAt: record.createdAt,
      createdBy: record.createdBy
        ? { email: record.createdBy.email, type: record.createdBy.type }
        : null,
      confirmedAt: record.confirmedAt,
      voidedAt: record.voidedAt || null,
      voidedBy: record.voidedBy
        ? { email: record.voidedBy.email, type: record.voidedBy.type }
        : null,
      voidReason: record.voidReason || "",
      provider: record.provider || null,
      externalReference: record.externalReference || null,
    };
  }
  async function paymentDetails(reservationId, session) {
    const record = await reservations.findOne(
      { _id: reservationId },
      { session },
    );
    assert(record, "Reserva inexistente.", 404);
    const movements = await payments
      .find({ reservationId }, { session })
      .sort({ createdAt: 1, _id: 1 })
      .toArray();
    const paidMinor = confirmedPaidMinor(movements);
    return {
      summary: {
        ...paymentState(reservationTotalMinor(record), paidMinor),
        revision: record.paymentRevision || 0,
      },
      movements: movements.map(adminMovement),
    };
  }
  async function getPayments(id) {
    return paymentDetails(objectId(id));
  }
  function paymentRequestIdentity(type, actor, key, payload) {
    assert(
      typeof key === "string" && /^[A-Za-z0-9_-]{20,128}$/.test(key),
      "Falta una clave de reintento válida.",
    );
    return {
      id: digest(`admin:${actor.id}:payment:${type}:${key}`),
      fingerprint: digest(JSON.stringify(payload)),
    };
  }
  async function recordPayment(id, input, key, actor) {
    const reservationId = objectId(id);
    assert(
      Number.isSafeInteger(input.amountMinor) && input.amountMinor > 0,
      "El importe debe ser un número entero mayor que cero.",
    );
    assert(
      ["cash", "bank_transfer"].includes(input.method),
      "Método de pago inválido.",
    );
    assert(
      Number.isInteger(input.expectedRevision) && input.expectedRevision >= 0,
      "Revisión de pagos inválida.",
    );
    const payload = {
      reservationId: reservationId.toHexString(),
      amountMinor: input.amountMinor,
      method: input.method,
      expectedRevision: input.expectedRevision,
    };
    const identity = paymentRequestIdentity("record", actor, key, payload);
    return mutate(async (session) => {
      const existing = await payments.findOne(
        { idempotencyKey: identity.id },
        { session },
      );
      if (existing) {
        assert(
          existing.fingerprint === identity.fingerprint,
          "La clave de reintento pertenece a otro pago.",
          409,
        );
        return paymentDetails(reservationId, session);
      }
      const reservation = await reservations.findOne(
        { _id: reservationId },
        { session },
      );
      assert(reservation, "Reserva inexistente.", 404);
      assert(
        (reservation.paymentRevision || 0) === input.expectedRevision,
        "Los pagos cambiaron. Revisá los movimientos antes de continuar.",
        409,
      );
      const currentMovements = await payments
        .find({ reservationId }, { session })
        .toArray();
      const current = paymentState(
        reservationTotalMinor(reservation),
        confirmedPaidMinor(currentMovements),
      );
      assert(
        current.excessMinor === 0 && input.amountMinor <= current.balanceMinor,
        "El importe supera el saldo pendiente.",
        409,
        current,
      );
      const at = now();
      const movement = {
        _id: new ObjectId(),
        reservationId,
        origin: "manual",
        method: input.method,
        currency: "ARS",
        amountMinor: input.amountMinor,
        status: "confirmed",
        provider: null,
        externalReference: null,
        revision: 0,
        idempotencyKey: identity.id,
        fingerprint: identity.fingerprint,
        createdAt: at,
        createdBy: actor,
        confirmedAt: at,
        confirmedBy: actor,
      };
      const paidMinor = current.paidMinor + movement.amountMinor;
      const next = paymentState(current.totalMinor, paidMinor);
      await payments.insertOne(movement, { session });
      await reservations.updateOne(
        { _id: reservationId },
        {
          $set: {
            paidMinor,
            paymentStatus: next.status,
            totalMinor: current.totalMinor,
            paymentUpdatedAt: at,
          },
          $inc: { paymentRevision: 1 },
        },
        { session },
      );
      await audit(session, reservationId, "payment_recorded", actor, {
        movementId: movement._id,
        amountMinor: movement.amountMinor,
        currency: movement.currency,
        method: movement.method,
        origin: movement.origin,
      });
      return paymentDetails(reservationId, session);
    });
  }
  async function voidPayment(id, paymentId, input, key, actor) {
    const reservationId = objectId(id);
    const movementId = objectId(paymentId);
    const description = reason(input.reason);
    assert(description.length > 0, "Ingresá el motivo de la anulación.");
    assert(
      Number.isInteger(input.expectedRevision) && input.expectedRevision >= 0,
      "Revisión de pagos inválida.",
    );
    assert(
      Number.isInteger(input.expectedMovementRevision) &&
        input.expectedMovementRevision >= 0,
      "Revisión del movimiento inválida.",
    );
    const payload = {
      reservationId: reservationId.toHexString(),
      movementId: movementId.toHexString(),
      reason: description,
      expectedRevision: input.expectedRevision,
      expectedMovementRevision: input.expectedMovementRevision,
    };
    const identity = paymentRequestIdentity("void", actor, key, payload);
    return mutate(async (session) => {
      const previous = await adminOperations.findOne(
        { _id: identity.id },
        { session },
      );
      if (previous) {
        assert(
          previous.fingerprint === identity.fingerprint,
          "La clave de reintento pertenece a otra anulación.",
          409,
        );
        return paymentDetails(reservationId, session);
      }
      const reservation = await reservations.findOne(
        { _id: reservationId },
        { session },
      );
      assert(reservation, "Reserva inexistente.", 404);
      assert(
        (reservation.paymentRevision || 0) === input.expectedRevision,
        "Los pagos cambiaron. Revisá los movimientos antes de continuar.",
        409,
      );
      const movement = await payments.findOne(
        { _id: movementId, reservationId },
        { session },
      );
      assert(movement, "Movimiento de pago inexistente.", 404);
      assert(
        (movement.revision || 0) === input.expectedMovementRevision &&
          movement.status === "confirmed",
        "El movimiento ya fue modificado. Actualizá el detalle.",
        409,
      );
      const currentMovements = await payments
        .find({ reservationId }, { session })
        .toArray();
      const current = paymentState(
        reservationTotalMinor(reservation),
        confirmedPaidMinor(currentMovements),
      );
      const paidMinor = current.paidMinor - movement.amountMinor;
      assert(paidMinor >= 0, "El estado de pagos es inconsistente.", 409);
      const at = now();
      const next = paymentState(current.totalMinor, paidMinor);
      await payments.updateOne(
        { _id: movementId },
        {
          $set: {
            status: "voided",
            voidReason: description,
            voidedAt: at,
            voidedBy: actor,
          },
          $inc: { revision: 1 },
        },
        { session },
      );
      await reservations.updateOne(
        { _id: reservationId },
        {
          $set: {
            paidMinor,
            paymentStatus: next.status,
            totalMinor: current.totalMinor,
            paymentUpdatedAt: at,
          },
          $inc: { paymentRevision: 1 },
        },
        { session },
      );
      await audit(session, reservationId, "payment_voided", actor, {
        movementId,
        amountMinor: movement.amountMinor,
        currency: movement.currency,
        method: movement.method,
        reason: description,
      });
      await adminOperations.insertOne(
        {
          _id: identity.id,
          type: "payment_void",
          fingerprint: identity.fingerprint,
          createdAt: at,
        },
        { session },
      );
      return paymentDetails(reservationId, session);
    });
  }
  async function cancel(id, description, actor) {
    const _id = objectId(id),
      message = reason(description);
    return mutate(async (session) => {
      const record = await reservations.findOne({ _id }, { session });
      assert(record, "Reserva inexistente.", 404);
      if (record.active) {
        await reservations.updateOne(
          { _id },
          {
            $set: {
              active: false,
              status: "cancelled",
              reason: message,
              cancelledBy: actor,
              updatedAt: now(),
            },
            $inc: { revision: 1 },
          },
          { session },
        );
        await audit(session, _id, "cancelled", actor, { reason: message });
        if (record.seriesId) {
          const activeOccurrences = await reservations.countDocuments(
            { seriesId: record.seriesId, active: true },
            { session },
          );
          await recurringSeries.updateOne(
            { _id: record.seriesId },
            {
              $inc: { revision: 1 },
              $set: {
                updatedAt: now(),
                ...(activeOccurrences ? {} : { status: "cancelled" }),
              },
            },
            { session },
          );
        }
      }
      return { ok: true };
    });
  }
  async function reschedule(id, input, key, actor) {
    const _id = objectId(id);
    assert(
      typeof key === "string" && /^[A-Za-z0-9_-]{20,128}$/.test(key),
      "Falta una clave de reintento válida.",
    );
    assert(Number.isInteger(input.courtId), "Cancha inválida.");
    assert(Number.isInteger(input.expectedRevision), "Revisión inválida.");
    const payload = {
      date: validDate(input.date),
      courtId: input.courtId,
      start: input.start,
      duration: input.duration,
    };
    const requestKey = digest(`admin:${actor.id}:reschedule:${key}`);
    const requestFingerprint = digest(
      JSON.stringify({ ...payload, expectedRevision: input.expectedRevision }),
    );
    return mutate(async (session, settings) => {
      const record = await reservations.findOne({ _id }, { session });
      assert(record, "Reserva inexistente.", 404);
      if (record.lastRescheduleKey === requestKey) {
        assert(
          record.lastRescheduleFingerprint === requestFingerprint,
          "La clave de reintento pertenece a otra modificación.",
          409,
        );
        return publicSummary(record);
      }
      assert(
        record.active && record.status === "confirmed",
        "Una reserva cancelada no se puede reprogramar.",
        409,
      );
      const currentRevision = record.revision || 0;
      assert(
        currentRevision === input.expectedRevision,
        "La reserva fue modificada por otra persona. Cerrá el detalle y volvé a abrirlo.",
        409,
      );
      const currentTime = clubNow(now());
      assert(
        record.date > currentTime.date ||
          (record.date === currentTime.date &&
            record.start > currentTime.minute),
        "Una reserva que ya comenzó no se puede reprogramar.",
        409,
      );
      assert(
        record.date !== payload.date ||
          record.courtId !== payload.courtId ||
          record.start !== payload.start,
        "Elegí un turno distinto al original.",
      );
      const court = await db
        .collection("courts")
        .findOne({ _id: payload.courtId }, { session });
      assert(court, "Cancha inexistente.");
      validateInterval(payload, court, settings.duration, now());
      assert(
        !(await conflicts(payload, session, _id)).length,
        "El nuevo horario ya no está disponible. Elegí otro turno.",
        409,
      );
      const before = {
        date: record.date,
        courtId: record.courtId,
        court: record.court,
        start: record.start,
        end: record.end,
        total: record.total,
      };
      const after = {
        date: payload.date,
        courtId: payload.courtId,
        court: court.name,
        start: payload.start,
        end: payload.start + payload.duration,
        total: court.price,
      };
      const paymentMovements = await payments
        .find({ reservationId: _id }, { session })
        .toArray();
      const paidMinor = confirmedPaidMinor(paymentMovements);
      const nextPayment = paymentState(court.price * 100, paidMinor);
      const updatedAt = now();
      await reservations.updateOne(
        { _id },
        {
          $set: {
            ...payload,
            court: court.name,
            end: after.end,
            total: court.price,
            totalMinor: nextPayment.totalMinor,
            paidMinor,
            paymentStatus: nextPayment.status,
            revision: currentRevision + 1,
            updatedAt,
            updatedBy: actor,
            lastRescheduleKey: requestKey,
            lastRescheduleFingerprint: requestFingerprint,
          },
        },
        { session },
      );
      await audit(session, _id, "rescheduled", actor, { before, after });
      if (record.seriesId)
        await recurringSeries.updateOne(
          { _id: record.seriesId },
          { $inc: { revision: 1 }, $set: { updatedAt } },
          { session },
        );
      return publicSummary({
        ...record,
        ...payload,
        court: court.name,
        end: after.end,
        total: court.price,
        totalMinor: nextPayment.totalMinor,
        paymentStatus: nextPayment.status,
        revision: currentRevision + 1,
        updatedAt,
      });
    });
  }
  async function block(input, actor) {
    assert(Number.isInteger(input.courtId), "Cancha inválida.");
    const description = reason(input.reason);
    assert(description.length > 0, "Ingresá el motivo del bloqueo.");
    return mutate(async (session, settings) => {
      const court = await db
        .collection("courts")
        .findOne({ _id: input.courtId }, { session });
      assert(court, "Cancha inexistente.");
      validateInterval(input, court, settings.duration, now(), true);
      const occupied = await conflicts(input, session);
      assert(
        !occupied.length,
        "El bloqueo se superpone con reservas o bloqueos vigentes.",
        409,
        occupied.map((r) => ({
          id: r._id,
          code: r.code,
          start: r.start,
          end: r.end,
        })),
      );
      const record = {
        _id: new ObjectId(),
        date: input.date,
        courtId: input.courtId,
        start: input.start,
        end: input.start + input.duration,
        duration: input.duration,
        reason: description,
        active: true,
        createdBy: actor,
        createdAt: now(),
      };
      await blocks.insertOne(record, { session });
      await audit(session, record._id, "blocked", actor, {
        reason: description,
      });
      return record;
    });
  }
  async function unblock(id, actor) {
    return mutate(async (session) => {
      const _id = objectId(id);
      const record = await blocks.findOne({ _id }, { session });
      assert(record, "Bloqueo inexistente.", 404);
      if (record.active) {
        await blocks.updateOne(
          { _id },
          { $set: { active: false, updatedAt: now(), unblockedBy: actor } },
          { session },
        );
        await audit(session, _id, "unblocked", actor);
      }
      return { ok: true };
    });
  }
  function scheduleSelections(input) {
    const date = validDate(input.date);
    assert(
      Array.isArray(input.selections) &&
        input.selections.length >= 1 &&
        input.selections.length <= 100,
      "Seleccioná entre 1 y 100 horarios.",
    );
    const selections = input.selections.map((selection) => {
      assert(Number.isInteger(selection.courtId), "Cancha inválida.");
      assert(
        Number.isInteger(selection.start) &&
          Number.isInteger(selection.duration),
        "Horario o duración inválidos.",
      );
      return {
        courtId: selection.courtId,
        start: selection.start,
        duration: selection.duration,
      };
    });
    const keys = selections.map(
      (selection) => `${selection.courtId}:${selection.start}`,
    );
    assert(new Set(keys).size === keys.length, "Hay horarios repetidos.");
    return {
      date,
      selections: selections.sort(
        (a, b) => a.courtId - b.courtId || a.start - b.start,
      ),
    };
  }
  function batchIdentity(type, actor, key, payload) {
    assert(
      typeof key === "string" && /^[A-Za-z0-9_-]{20,128}$/.test(key),
      "Falta una clave de reintento válida.",
    );
    return {
      operationId: digest(`admin:${actor.id}:${type}:${key}`),
      fingerprint: digest(JSON.stringify(payload)),
    };
  }
  function consecutiveRanges(selections) {
    const ranges = [];
    for (const selection of selections) {
      const previous = ranges.at(-1);
      if (
        previous &&
        previous.courtId === selection.courtId &&
        previous.end === selection.start
      ) {
        previous.end = selection.start + selection.duration;
        previous.duration = previous.end - previous.start;
      } else {
        ranges.push({
          ...selection,
          end: selection.start + selection.duration,
        });
      }
    }
    return ranges;
  }
  async function validateScheduleSelections(
    selections,
    date,
    settings,
    session,
  ) {
    const courts = await db
      .collection("courts")
      .find(
        { _id: { $in: [...new Set(selections.map((item) => item.courtId))] } },
        { session },
      )
      .toArray();
    assert(
      courts.length === new Set(selections.map((item) => item.courtId)).size,
      "Cancha inexistente.",
    );
    for (const selection of selections) {
      const court = courts.find((item) => item._id === selection.courtId);
      validateInterval({ date, ...selection }, court, settings.duration, now());
    }
    return courts;
  }
  async function batchBlock(input, key, actor) {
    const description = reason(input.reason);
    const payload = { ...scheduleSelections(input), reason: description };
    const { operationId, fingerprint } = batchIdentity(
      "block",
      actor,
      key,
      payload,
    );
    return mutate(async (session, settings) => {
      const previous = await adminOperations.findOne(
        { _id: operationId },
        { session },
      );
      if (previous) {
        assert(
          previous.fingerprint === fingerprint,
          "La clave de reintento pertenece a otra operación.",
          409,
        );
        return previous.result;
      }
      await validateScheduleSelections(
        payload.selections,
        payload.date,
        settings,
        session,
      );
      for (const selection of payload.selections)
        assert(
          !(await conflicts({ date: payload.date, ...selection }, session))
            .length,
          "Uno o más horarios ya no están libres.",
          409,
        );
      const createdAt = now();
      const records = consecutiveRanges(payload.selections).map((range) => ({
        _id: new ObjectId(),
        date: payload.date,
        courtId: range.courtId,
        start: range.start,
        end: range.end,
        duration: range.duration,
        reason: description,
        active: true,
        createdBy: actor,
        createdAt,
        batchOperationId: operationId,
      }));
      await blocks.insertMany(records, { session });
      const result = { ok: true, affected: payload.selections.length };
      await audit(session, `batch:${operationId}`, "blocked_multiple", actor, {
        date: payload.date,
        reason: description,
        selections: payload.selections,
        blockIds: records.map((record) => record._id),
      });
      await adminOperations.insertOne(
        {
          _id: operationId,
          type: "block",
          fingerprint,
          actor,
          createdAt,
          result,
        },
        { session },
      );
      return result;
    });
  }
  function subtractIntervals(block, selections) {
    let ranges = [{ start: block.start, end: block.end }];
    for (const selection of selections) {
      const removal = {
        start: selection.start,
        end: selection.start + selection.duration,
      };
      ranges = ranges.flatMap((range) => {
        if (removal.end <= range.start || removal.start >= range.end)
          return [range];
        return [
          ...(removal.start > range.start
            ? [{ start: range.start, end: removal.start }]
            : []),
          ...(removal.end < range.end
            ? [{ start: removal.end, end: range.end }]
            : []),
        ];
      });
    }
    return ranges;
  }
  async function batchUnblock(input, key, actor) {
    const payload = scheduleSelections(input);
    const { operationId, fingerprint } = batchIdentity(
      "unblock",
      actor,
      key,
      payload,
    );
    return mutate(async (session, settings) => {
      const previous = await adminOperations.findOne(
        { _id: operationId },
        { session },
      );
      if (previous) {
        assert(
          previous.fingerprint === fingerprint,
          "La clave de reintento pertenece a otra operación.",
          409,
        );
        return previous.result;
      }
      await validateScheduleSelections(
        payload.selections,
        payload.date,
        settings,
        session,
      );
      const activeBlocks = await blocks
        .find(
          {
            date: payload.date,
            active: true,
            $or: payload.selections.map((selection) => ({
              courtId: selection.courtId,
              start: { $lt: selection.start + selection.duration },
              end: { $gt: selection.start },
            })),
          },
          { session },
        )
        .toArray();
      for (const selection of payload.selections)
        assert(
          activeBlocks.some(
            (block) =>
              block.courtId === selection.courtId &&
              block.start < selection.start + selection.duration &&
              block.end > selection.start,
          ),
          "Uno o más horarios ya no están bloqueados.",
          409,
        );
      const updatedAt = now();
      const fragments = [];
      for (const block of activeBlocks) {
        const relevant = payload.selections.filter(
          (selection) =>
            selection.courtId === block.courtId &&
            selection.start < block.end &&
            selection.start + selection.duration > block.start,
        );
        const remaining = subtractIntervals(block, relevant);
        await blocks.updateOne(
          { _id: block._id, active: true },
          {
            $set: {
              active: false,
              updatedAt,
              unblockedBy: actor,
              batchOperationId: operationId,
            },
          },
          { session },
        );
        const blockFragments = remaining.map((range) => ({
          _id: new ObjectId(),
          date: block.date,
          courtId: block.courtId,
          start: range.start,
          end: range.end,
          duration: range.end - range.start,
          reason: block.reason,
          active: true,
          createdBy: block.createdBy,
          createdAt: block.createdAt,
          splitFrom: block._id,
          splitBy: actor,
          splitAt: updatedAt,
        }));
        fragments.push(...blockFragments);
        await audit(
          session,
          block._id,
          blockFragments.length ? "partially_unblocked" : "unblocked",
          actor,
          {
            selections: relevant,
            remaining: blockFragments.map((fragment) => ({
              id: fragment._id,
              start: fragment.start,
              end: fragment.end,
            })),
          },
        );
      }
      if (fragments.length) await blocks.insertMany(fragments, { session });
      const result = { ok: true, affected: payload.selections.length };
      await audit(
        session,
        `batch:${operationId}`,
        "unblocked_multiple",
        actor,
        { date: payload.date, selections: payload.selections },
      );
      await adminOperations.insertOne(
        {
          _id: operationId,
          type: "unblock",
          fingerprint,
          actor,
          createdAt: updatedAt,
          result,
        },
        { session },
      );
      return result;
    });
  }
  async function configure(input, actor) {
    assert(
      Array.isArray(input.courts) && input.courts.length === 2,
      "Se requieren las dos canchas.",
    );
    assert(
      new Set(input.courts.map((c) => c.id)).size === 2 &&
        input.courts.every((c) => [1, 2].includes(c.id)),
      "Canchas inválidas.",
    );
    for (const c of input.courts) {
      assert(
        Number.isSafeInteger(c.price) && c.price >= 0 && c.price <= 10000000,
        "Precio inválido.",
      );
      assert(
        Number.isInteger(c.open) &&
          Number.isInteger(c.close) &&
          c.open >= 0 &&
          c.close <= 1440 &&
          c.close - c.open >= 90,
        "Horario inválido.",
      );
      assert(
        Array.isArray(c.daysOfWeek) &&
          c.daysOfWeek.length > 0 &&
          c.daysOfWeek.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
        "Días inválidos.",
      );
    }
    if (input.playerCancellation !== undefined) {
      assert(
        input.playerCancellation &&
          typeof input.playerCancellation.enabled === "boolean" &&
          input.playerCancellation.configured === true &&
          Number.isInteger(input.playerCancellation.minHours) &&
          input.playerCancellation.minHours >= 0 &&
          input.playerCancellation.minHours <= 720,
        "Política de cancelación inválida.",
      );
    }
    return mutate(async (session, settings) => {
      const bookingAdvanceDays =
        input.bookingAdvanceDays ?? settings.bookingAdvanceDays ?? 365;
      assert(
        Number.isInteger(bookingAdvanceDays) &&
          bookingAdvanceDays >= 7 &&
          bookingAdvanceDays <= 365,
        "La anticipación de reservas debe estar entre 7 y 365 días.",
      );
      assert(
        input.version === settings.version,
        "La configuración cambió. Recargá antes de guardar.",
        409,
      );
      const from = clubNow(now()).date;
      const active = [
        ...(await reservations
          .find({ active: true, date: { $gte: from } }, { session })
          .toArray()),
        ...(await blocks
          .find({ active: true, date: { $gte: from } }, { session })
          .toArray()),
      ];
      const invalid = active.filter((r) => {
        const court = input.courts.find((c) => c.id === r.courtId);
        return (
          !court.daysOfWeek.includes(
            new Date(r.date + "T12:00:00Z").getUTCDay(),
          ) ||
          r.start < court.open ||
          r.end > court.close ||
          (r.code &&
            !slotStarts(court, r.date, settings.duration).includes(r.start))
        );
      });
      assert(
        !invalid.length,
        "Los nuevos horarios afectan reservas o bloqueos vigentes. Cancelalos o desbloquealos primero.",
        409,
        invalid.map((r) => ({
          id: r._id,
          code: r.code,
          date: r.date,
          start: r.start,
          end: r.end,
        })),
      );
      const before = await db
        .collection("courts")
        .find({}, { session })
        .toArray();
      for (const c of input.courts)
        await db.collection("courts").updateOne(
          { _id: c.id },
          {
            $set: {
              price: c.price,
              open: c.open,
              close: c.close,
              daysOfWeek: [...new Set(c.daysOfWeek)],
            },
          },
          { session },
        );
      await db
        .collection("settings")
        .updateOne(
          { _id: "club" },
          {
            $inc: { version: 1 },
            $set: { bookingAdvanceDays },
            ...(input.playerCancellation
              ? {
                  $set: {
                    bookingAdvanceDays,
                    playerCancellation: input.playerCancellation,
                  },
                }
              : {}),
          },
          { session },
        );
      await audit(session, "club", "configuration_changed", actor, {
        before,
        after: input.courts,
        bookingAdvanceDays: {
          before: settings.bookingAdvanceDays ?? 365,
          after: bookingAdvanceDays,
        },
        ...(input.playerCancellation
          ? {
              playerCancellation: {
                before: settings.playerCancellation || null,
                after: input.playerCancellation,
              },
            }
          : {}),
      });
      return { ok: true };
    });
  }
  async function history(id) {
    return db
      .collection("audit")
      .find({ entityId: objectId(id) })
      .sort({ at: 1 })
      .toArray();
  }
  function recurringCancellationQuery(seriesId, fromDate, scope) {
    assert(["one", "following"].includes(scope), "Alcance inválido.");
    const date = validDate(fromDate);
    return {
      seriesId,
      active: true,
      seriesOccurrenceDate: scope === "one" ? date : { $gte: date },
    };
  }
  async function recurringCancellationPreview(id, input) {
    const seriesId = objectId(id);
    const series = await recurringSeries.findOne({ _id: seriesId });
    assert(series, "Turno fijo inexistente.", 404);
    const items = await reservations
      .find(recurringCancellationQuery(seriesId, input.fromDate, input.scope), {
        projection: {
          _id: 1,
          date: 1,
          seriesOccurrenceDate: 1,
          court: 1,
          start: 1,
          end: 1,
          total: 1,
          code: 1,
        },
      })
      .sort({ seriesOccurrenceDate: 1, _id: 1 })
      .toArray();
    return { revision: series.revision || 0, items };
  }
  async function cancelRecurring(id, input, key, actor) {
    const seriesId = objectId(id);
    assert(Number.isInteger(input.expectedRevision), "Revisión inválida.");
    const message = reason(input.reason);
    const payload = {
      fromDate: validDate(input.fromDate),
      scope: input.scope,
      expectedRevision: input.expectedRevision,
      reason: message,
    };
    const identity = recurringIdentity("cancel", actor, key, payload);
    return mutate(async (session) => {
      const previous = await adminOperations.findOne(
        { _id: identity.operationId },
        { session },
      );
      if (previous) {
        assert(
          previous.fingerprint === identity.fingerprint,
          "La clave de reintento pertenece a otra solicitud.",
          409,
        );
        return previous.result;
      }
      const series = await recurringSeries.findOne(
        { _id: seriesId },
        { session },
      );
      assert(series, "Turno fijo inexistente.", 404);
      assert(
        (series.revision || 0) === input.expectedRevision,
        "El turno fijo cambió. Revisá nuevamente las fechas afectadas.",
        409,
      );
      const query = recurringCancellationQuery(
        seriesId,
        payload.fromDate,
        payload.scope,
      );
      const affected = await reservations
        .find(query, { session })
        .sort({ seriesOccurrenceDate: 1 })
        .toArray();
      assert(affected.length, "No hay fechas activas para cancelar.", 409);
      const current = clubNow(now());
      assert(
        affected.every(
          (record) =>
            record.date > current.date ||
            (record.date === current.date && record.start > current.minute),
        ),
        "Una de las fechas afectadas ya comenzó. Elegí una fecha futura.",
        409,
      );
      const at = now();
      await reservations.updateMany(
        query,
        {
          $set: {
            active: false,
            status: "cancelled",
            reason: message,
            cancelledBy: actor,
            updatedAt: at,
          },
          $inc: { revision: 1 },
        },
        { session },
      );
      for (const record of affected)
        await audit(session, record._id, "cancelled", actor, {
          reason: message,
          recurringScope: payload.scope,
          seriesId,
        });
      const revision = (series.revision || 0) + 1;
      const activeOccurrences = await reservations.countDocuments(
        { seriesId, active: true },
        { session },
      );
      await recurringSeries.updateOne(
        { _id: seriesId },
        {
          $inc: { revision: 1 },
          $set: {
            updatedAt: at,
            ...(activeOccurrences ? {} : { status: "cancelled" }),
          },
        },
        { session },
      );
      await audit(session, seriesId, "recurring_series_cancelled", actor, {
        scope: payload.scope,
        fromDate: payload.fromDate,
        dates: affected.map((record) => record.seriesOccurrenceDate),
        reason: message,
      });
      const result = {
        ok: true,
        revision,
        cancelled: affected.length,
        dates: affected.map((record) => record.seriesOccurrenceDate),
      };
      await adminOperations.insertOne(
        {
          _id: identity.operationId,
          type: "recurring_cancel",
          fingerprint: identity.fingerprint,
          result,
          createdAt: at,
        },
        { session },
      );
      return result;
    });
  }
  async function list(input = {}) {
    const search = String(input.search || "").trim();
    assert(search.length <= 100, "La búsqueda es demasiado larga.");
    const from = input.from ? validDate(String(input.from)) : "";
    const to = input.to ? validDate(String(input.to)) : "";
    assert(!from || !to || from <= to, "El rango de fechas es inválido.");

    const status = String(input.status || "");
    assert(
      !status || ["confirmed", "cancelled"].includes(status),
      "Estado inválido.",
    );
    const courtId = input.courtId ? Number(input.courtId) : null;
    assert(courtId === null || [1, 2].includes(courtId), "Cancha inválida.");
    const paymentStatus = String(input.paymentStatus || "");
    assert(
      !paymentStatus || ["pending", "partial", "paid"].includes(paymentStatus),
      "Estado de pago inválido.",
    );
    const attendanceStatus = String(input.attendanceStatus || "");
    assert(
      !attendanceStatus ||
        ["unregistered", "attended", "absent"].includes(attendanceStatus),
      "Estado de asistencia inválido.",
    );
    const page = input.page === undefined ? 1 : Number(input.page);
    const pageSize = input.pageSize === undefined ? 10 : Number(input.pageSize);
    assert(
      Number.isSafeInteger(page) && page >= 1 && page <= 1000000,
      "Página inválida.",
    );
    assert(
      Number.isSafeInteger(pageSize) && pageSize >= 1 && pageSize <= 50,
      "Cantidad por página inválida.",
    );
    const query = {};
    if (from || to)
      query.date = {
        ...(from ? { $gte: from } : {}),
        ...(to ? { $lte: to } : {}),
      };
    if (status) query.status = status;
    if (courtId !== null) query.courtId = courtId;
    const conditions = [];
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      conditions.push({
        $or: ["name", "phone", "code"].map((field) => ({
          [field]: { $regex: escaped, $options: "i" },
        })),
      });
    }
    if (paymentStatus) {
      const paymentCondition =
        paymentStatus === "pending"
          ? {
              $or: [
                { paymentStatus: "pending" },
                { paymentStatus: { $exists: false } },
              ],
            }
          : { paymentStatus };
      conditions.push(paymentCondition);
    }
    if (attendanceStatus)
      conditions.push(
        attendanceStatus === "unregistered"
          ? {
              $or: [
                { attendanceStatus: "unregistered" },
                { attendanceStatus: { $exists: false } },
              ],
            }
          : { attendanceStatus },
      );
    if (conditions.length) query.$and = conditions;
    const projection = {
      _id: 1,
      code: 1,
      date: 1,
      courtId: 1,
      court: 1,
      start: 1,
      end: 1,
      duration: 1,
      name: 1,
      phone: 1,
      total: 1,
      totalMinor: 1,
      paidMinor: 1,
      paymentStatus: 1,
      paymentRevision: 1,
      attendanceStatus: 1,
      attendanceRevision: 1,
      attendanceUpdatedAt: 1,
      accessRevision: 1,
      status: 1,
      active: 1,
      payment: 1,
      source: 1,
      createdAt: 1,
      updatedAt: 1,
      revision: 1,
      recurring: 1,
      seriesId: 1,
      seriesOccurrenceDate: 1,
    };
    const total = await reservations.countDocuments(query);
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const currentPage = Math.min(page, pages);
    const records = await reservations
      .find(query, { projection })
      .sort({ date: -1, start: 1, courtId: 1, _id: -1 })
      .skip((currentPage - 1) * pageSize)
      .limit(pageSize)
      .toArray();
    const items = records.map((record) => {
      const summary = reservationPayment(record);
      return {
        ...record,
        totalMinor: summary.totalMinor,
        paidMinor: summary.paidMinor,
        balanceMinor: summary.balanceMinor,
        excessMinor: summary.excessMinor,
        paymentStatus: summary.status,
        currency: summary.currency,
      };
    });
    return { items, total, page: currentPage, pages, pageSize };
  }
  async function listPayments(input = {}) {
    const search = String(input.search || "").trim();
    assert(search.length <= 100, "La búsqueda es demasiado larga.");
    const from = input.from ? validDate(String(input.from)) : "";
    const to = input.to ? validDate(String(input.to)) : "";
    assert(!from || !to || from <= to, "El rango de fechas es inválido.");
    const method = String(input.method || "");
    assert(
      !method || ["cash", "bank_transfer"].includes(method),
      "Método de pago inválido.",
    );
    const status = String(input.status || "");
    assert(
      !status || ["confirmed", "voided"].includes(status),
      "Estado del movimiento inválido.",
    );
    const page = input.page === undefined ? 1 : Number(input.page);
    const pageSize = input.pageSize === undefined ? 10 : Number(input.pageSize);
    assert(Number.isSafeInteger(page) && page >= 1, "Página inválida.");
    assert(
      Number.isSafeInteger(pageSize) && pageSize >= 1 && pageSize <= 50,
      "Cantidad por página inválida.",
    );
    const paymentMatch = {};
    if (from || to)
      paymentMatch.createdAt = {
        ...(from ? { $gte: new Date(`${from}T00:00:00-03:00`) } : {}),
        ...(to ? { $lt: new Date(`${addDays(to, 1)}T00:00:00-03:00`) } : {}),
      };
    if (method) paymentMatch.method = method;
    if (status) paymentMatch.status = status;
    const reservationMatch = search
      ? {
          $or: [
            "reservation.name",
            "reservation.phone",
            "reservation.code",
          ].map((field) => ({
            [field]: {
              $regex: search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
              $options: "i",
            },
          })),
        }
      : {};
    const [result = { items: [], metadata: [] }] = await payments
      .aggregate([
        { $match: paymentMatch },
        {
          $lookup: {
            from: "reservations",
            localField: "reservationId",
            foreignField: "_id",
            as: "reservation",
          },
        },
        { $unwind: "$reservation" },
        { $match: reservationMatch },
        { $sort: { createdAt: -1, _id: -1 } },
        {
          $facet: {
            items: [
              { $skip: (page - 1) * pageSize },
              { $limit: pageSize },
              {
                $project: {
                  _id: 0,
                  id: "$_id",
                  createdAt: 1,
                  amountMinor: 1,
                  currency: 1,
                  method: 1,
                  origin: 1,
                  status: 1,
                  voidedAt: 1,
                  voidReason: 1,
                  reservation: {
                    id: "$reservation._id",
                    code: "$reservation.code",
                    name: "$reservation.name",
                    phone: "$reservation.phone",
                    date: "$reservation.date",
                    courtId: "$reservation.courtId",
                    court: "$reservation.court",
                    start: "$reservation.start",
                    end: "$reservation.end",
                    duration: "$reservation.duration",
                    total: "$reservation.total",
                    totalMinor: "$reservation.totalMinor",
                    paidMinor: "$reservation.paidMinor",
                    paymentStatus: "$reservation.paymentStatus",
                    paymentRevision: "$reservation.paymentRevision",
                    active: "$reservation.active",
                    status: "$reservation.status",
                    revision: "$reservation.revision",
                    accessRevision: "$reservation.accessRevision",
                    recurring: "$reservation.recurring",
                    seriesId: "$reservation.seriesId",
                    seriesOccurrenceDate: "$reservation.seriesOccurrenceDate",
                  },
                },
              },
            ],
            metadata: [{ $count: "total" }],
          },
        },
      ])
      .toArray();
    const total = result.metadata[0]?.total || 0;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    return {
      items: result.items,
      total,
      page: Math.min(page, pages),
      pages,
      pageSize,
    };
  }
  async function historyForDate(input = {}) {
    const date = validDate(String(input.date || clubNow(now()).date));
    return db
      .collection("audit")
      .aggregate([
        {
          $lookup: {
            from: "reservations",
            localField: "entityId",
            foreignField: "_id",
            as: "reservation",
          },
        },
        { $unwind: "$reservation" },
        { $match: { "reservation.date": date } },
        { $sort: { at: -1, _id: -1 } },
        { $limit: 200 },
        {
          $project: {
            action: 1,
            actor: { email: 1, type: 1 },
            at: 1,
            details: 1,
            reservation: {
              id: "$reservation._id",
              code: "$reservation.code",
              name: "$reservation.name",
              phone: "$reservation.phone",
              date: "$reservation.date",
              courtId: "$reservation.courtId",
              court: "$reservation.court",
              start: "$reservation.start",
              end: "$reservation.end",
              duration: "$reservation.duration",
              total: "$reservation.total",
              totalMinor: "$reservation.totalMinor",
              paidMinor: "$reservation.paidMinor",
              paymentStatus: "$reservation.paymentStatus",
              paymentRevision: "$reservation.paymentRevision",
              attendanceStatus: "$reservation.attendanceStatus",
              attendanceRevision: "$reservation.attendanceRevision",
              accessRevision: "$reservation.accessRevision",
              active: "$reservation.active",
              status: "$reservation.status",
              revision: "$reservation.revision",
              recurring: "$reservation.recurring",
              seriesId: "$reservation.seriesId",
              seriesOccurrenceDate: "$reservation.seriesOccurrenceDate",
            },
          },
        },
      ])
      .toArray();
  }
  return {
    create,
    availability,
    lookup,
    cancelByPlayer,
    getNote,
    updateNote,
    rotatePrivateAccess,
    updateAttendance,
    getPayments,
    recordPayment,
    voidPayment,
    cancel,
    reschedule,
    block,
    unblock,
    batchBlock,
    batchUnblock,
    configure,
    history,
    list,
    listPayments,
    historyForDate,
    previewRecurring,
    createRecurring,
    recurringCancellationPreview,
    cancelRecurring,
  };
}
