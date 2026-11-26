import test from "node:test";
import assert from "node:assert/strict";
import { parseMinorAmount } from "../src/admin/payments.js";

test("convierte importes administrativos a unidades mínimas sin punto flotante", () => {
  assert.equal(parseMinorAmount("16000"), 1600000);
  assert.equal(parseMinorAmount("16000,50"), 1600050);
  assert.equal(parseMinorAmount("0.01"), 1);
  for (const invalid of ["", "0", "-1", "1.001", "abc"])
    assert.equal(parseMinorAmount(invalid), null);
});
