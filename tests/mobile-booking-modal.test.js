import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const bookingModal = fs.readFileSync(
  "src/components/booking/BookingModal.jsx",
  "utf8",
);
const modal = fs.readFileSync("src/components/Modal.jsx", "utf8");
const dom = fs.readFileSync("src/lib/dom.jsx", "utf8");
const html = fs.readFileSync("index.html", "utf8");

test("el formulario móvil evita el zoom automático sin bloquear el zoom manual", () => {
  assert.match(bookingModal, /data-pp-f="name"[\s\S]*?fontSize: 16/);
  assert.match(bookingModal, /data-pp-f="phone"[\s\S]*?fontSize: 16/);
  assert.match(bookingModal, /autoComplete="name"/);
  assert.match(
    bookingModal,
    /type="tel"[\s\S]*?inputMode="tel"[\s\S]*?autoComplete="tel"/,
  );
  assert.doesNotMatch(html, /user-scalable\s*=\s*no/i);
  assert.doesNotMatch(html, /maximum-scale\s*=\s*1(?:[.,"'\s]|$)/i);
});

test("el modal usa el viewport visible, scroll interno y áreas seguras", () => {
  assert.match(modal, /CSS\.supports\("height", "1dvh"\)/);
  assert.match(modal, /window\.visualViewport/);
  assert.match(modal, /vv\.addEventListener\("resize", schedule\)/);
  assert.match(modal, /vv\.removeEventListener\("resize", schedule\)/);
  assert.match(modal, /window\.addEventListener\("resize", schedule\)/);
  assert.match(modal, /window\.removeEventListener\("resize", schedule\)/);
  assert.match(modal, /cancelAnimationFrame\(frame\)/);
  assert.match(modal, /data-pp-body=""/);
  assert.match(modal, /overflowY: "auto"/);
  assert.match(modal, /env\(safe-area-inset-left, 0px\)/);
  assert.match(modal, /env\(safe-area-inset-right, 0px\)/);
  assert.match(modal, /env\(safe-area-inset-bottom, 0px\)/);
});

test("el foco revela sólo el campo oculto y no recentra en cada escritura", () => {
  assert.match(dom, /if \(r\.bottom > br\.bottom - margin\)/);
  assert.match(dom, /else if \(r\.top < br\.top \+ margin\)/);
  assert.match(dom, /behavior: "auto"/);
  assert.doesNotMatch(dom, /behavior: "smooth"/);
  assert.doesNotMatch(dom, /\(br\.height - r\.height\) \/ 2/);
});
