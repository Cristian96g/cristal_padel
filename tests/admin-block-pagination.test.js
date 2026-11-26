import test from "node:test";
import assert from "node:assert/strict";
import { blockPayload } from "../src/admin/blockForm.js";
import { requestBlock } from "../src/admin/blockRequest.js";
import { agendaPage } from "../src/admin/agendaPagination.js";

test("el bloqueo usa Desde editable, sin datos del jugador ni del turno anterior", () => {
  assert.deepEqual(
    blockPayload({
      date: "2030-06-15",
      courtId: 2,
      start: "08:15",
      end: "15:30",
      reason: "Mantenimiento",
    }),
    {
      date: "2030-06-15",
      courtId: 2,
      start: 495,
      duration: 435,
      reason: "Mantenimiento",
    },
  );
  for (const end of ["08:15", "07:00", ""])
    assert.throws(() => blockPayload({ start: "08:15", end }));
});

test("páginas compartidas: cinco turnos por cancha, sin omitir ni repetir", () => {
  const slots = Array.from({ length: 11 }, (_, index) => ({
    start: 480 + index * 90,
    duration: 90,
  }));
  const courts = [
    { id: 1, slots },
    { id: 2, slots },
  ];
  const all = [0, 1, 2].map((page) => agendaPage(courts, page));
  assert.deepEqual(
    all.map((p) => p.courts[0].slots.length),
    [5, 5, 1],
  );
  assert.deepEqual(
    all.flatMap((p) => p.courts[1].slots),
    slots,
  );
  assert.deepEqual(
    all.map((p) => [p.start, p.end]),
    [
      [480, 930],
      [930, 1380],
      [1380, 1470],
    ],
  );
  assert.equal(agendaPage(courts, 99).page, 2);
});

test("horarios distintos y cancha cerrada comparten eje sin perder turnos", () => {
  const courts = [
    {
      id: 1,
      slots: [480, 570, 660, 750, 840, 930].map((start) => ({
        start,
        duration: 90,
      })),
    },
    {
      id: 2,
      slots: [510, 600, 690, 780, 870].map((start) => ({
        start,
        duration: 90,
      })),
    },
  ];
  const pages = Array.from(
    { length: agendaPage(courts, 0).pages },
    (_, index) => agendaPage(courts, index),
  );
  for (const court of courts)
    assert.deepEqual(
      pages.flatMap(
        (page) => page.courts.find((item) => item.id === court.id).slots,
      ),
      court.slots,
    );
  assert.ok(
    pages.every((page) =>
      page.courts.every((court) => court.slots.length <= 5),
    ),
  );
  assert.equal(agendaPage([{ id: 1, slots: [] }], 0).start, undefined);
});

test("el envío distingue validación, conflicto, respuesta no JSON y conexión", async (t) => {
  const cases = [
    [
      400,
      { error: "Horario fuera de la apertura del club." },
      /Revisá los datos.*Horario fuera/,
    ],
    [
      409,
      { details: [{ code: "CRP-TEST", start: 480, end: 570 }] },
      /reserva vigente/,
    ],
    [409, { details: [{ start: 480, end: 570 }] }, /bloqueo vigente/],
    [503, null, /HTTP 503/],
    [403, { error: "CSRF" }, /sesión/],
  ];
  for (const [status, body, message] of cases) {
    t.mock.method(globalThis, "fetch", async () =>
      body === null
        ? new Response("upstream unavailable", { status })
        : Response.json(body, { status }),
    );
    await assert.rejects(
      requestBlock("/admin/blocks", { body: {}, headers: {} }),
      (error) => error.status === status && message.test(error.message),
    );
    t.mock.restoreAll();
  }
  t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("fetch failed");
  });
  await assert.rejects(
    requestBlock("/admin/blocks", { body: {}, headers: {} }),
    /conexión con el servidor/,
  );
});

test("sólo confirma bloqueo con respuesta válida del servidor", async (t) => {
  const payload = blockPayload({
    date: "2030-06-15",
    courtId: 1,
    start: "08:00",
    end: "15:30",
    reason: "Prueba",
  });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "/api/admin/blocks");
    assert.deepEqual(JSON.parse(options.body), payload);
    assert.equal(options.headers["X-CSRF-Token"], "test-token");
    return Response.json({ _id: "test-block", active: true }, { status: 201 });
  });
  assert.equal(
    (
      await requestBlock("/admin/blocks", {
        body: payload,
        headers: { "X-CSRF-Token": "test-token" },
      })
    ).active,
    true,
  );
  t.mock.restoreAll();
  t.mock.method(globalThis, "fetch", async () => Response.json({ ok: true }));
  await assert.rejects(
    requestBlock("/admin/blocks", { body: {} }),
    /no confirmó/,
  );
});
