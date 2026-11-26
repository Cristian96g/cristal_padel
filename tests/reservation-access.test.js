import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument, PDFName } from "pdf-lib";
import { createReservationPdf } from "../src/lib/reservationPdf.js";
import {
  copyAccessText,
  shareSchedule,
  sharedSchedule,
  readableReservationDate,
} from "../src/lib/reservationAccess.js";
import club from "../src/config/club-details.json" with { type: "json" };

const reservation = {
  code: "CRP-PRUEBA",
  iso: "2026-11-23",
  court: "Cancha 1",
  time: "08:00 a 09:30 hs",
  start: 480,
  duration: 90,
  total: 32000,
  status: "confirmed",
  token: "private-test-token",
  phone: "private-test-phone",
  name: "private-test-name",
};
test("fechas del club legibles sin desplazamiento de día", () => {
  assert.equal(
    readableReservationDate(reservation),
    "lunes, 23 de noviembre de 2026",
  );
});
test("compartir usa sólo club, fecha, cancha y horario", async () => {
  const text = sharedSchedule(reservation, club);
  assert.equal(
    text,
    `${club.name}\nlunes, 23 de noviembre de 2026\nCancha 1\n08:00 a 09:30 hs`,
  );
  assert.equal(
    await shareSchedule(text, {
      share: async (data) => assert.deepEqual(data, { text }),
    }),
    "shared",
  );
  assert.equal(
    await shareSchedule(text, {
      clipboard: { writeText: async (value) => assert.equal(value, text) },
    }),
    "copied",
  );
  assert.equal(
    await shareSchedule(text, {
      share: async () => {
        throw Object.assign(new Error(), { name: "AbortError" });
      },
    }),
    "cancelled",
  );
  assert.equal(await shareSchedule(text, {}), "manual");
});
test("sólo informa copia correcta cuando clipboard resuelve", async () => {
  const link = "https://example.invalid/#reserva=private-test-token";
  assert.equal(
    await copyAccessText(link, {
      writeText: async (value) => assert.equal(value, link),
    }),
    true,
  );
  assert.equal(
    await copyAccessText(link, {
      writeText: async () => {
        throw new Error("denied");
      },
    }),
    false,
  );
  assert.equal(await copyAccessText(link, null), false);
});
test("PDF real de una página con logo y enlace privado clicable", async () => {
  const link = "https://example.invalid/#reserva=private-test-token";
  const bytes = await createReservationPdf(
    reservation,
    club,
    link,
    new Date("2026-11-23T12:00:00Z"),
  );
  assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), "%PDF-");
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 1);
  const page = pdf.getPages()[0];
  const annotations = page.node.lookup(PDFName.of("Annots"));
  const annotation = pdf.context.lookup(annotations.get(0));
  assert.equal(
    annotation.lookup(PDFName.of("A")).lookup(PDFName.of("URI")).decodeText(),
    link,
  );
  assert.equal(
    page.node.Resources().lookup(PDFName.of("XObject")).keys().length,
    1,
  );
  assert.equal(
    pdf.getTitle(),
    `Comprobante ${reservation.code} - ${club.name}`,
  );
});
