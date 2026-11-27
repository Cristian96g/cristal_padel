import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { visualContract } from "./visual-contract.js";

const original = JSON.parse(
  fs.readFileSync(new URL("./original-contract.json", import.meta.url)),
);
// Explicitly removed demo panel/reset controls; the public visual contract remains.
const adjustments = JSON.parse(
  fs.readFileSync(
    new URL("./backend-contract-adjustments.json", import.meta.url),
  ),
);
test("CSS y bibliotecas originales se conservan byte por byte", () => {
  for (const [file, hash] of Object.entries(original.hashes))
    assert.equal(
      createHash("sha256").update(fs.readFileSync(file)).digest("hex"),
      hash,
      file,
    );
});
test("clases, claves Motion y valores visuales del JSX conservan el contrato original", () => {
  const files = fs
    .readdirSync("src", { recursive: true })
    .filter(
      (file) =>
        file.endsWith(".jsx") &&
        file !== "main.jsx" &&
        !file.replaceAll("\\", "/").startsWith("admin/"),
    );
  const current = files
    .flatMap((file) => visualContract(fs.readFileSync("src/" + file, "utf8")))
    .sort();
  const expected = [...original.jsx];
  for (const value of adjustments.removed) {
    const index = expected.indexOf(value);
    assert.ok(index >= 0);
    expected.splice(index, 1);
  }
  expected.push(...adjustments.added);
  const accessChanges = JSON.parse(fs.readFileSync(new URL("./reservation-access-contract-adjustments.json", import.meta.url)));
  for (const value of accessChanges.removed) {
    const index = expected.indexOf(value);
    assert.ok(index >= 0);
    expected.splice(index, 1);
  }
  const publicDateChanges = JSON.parse(
    fs.readFileSync(
      new URL("./public-date-contract-adjustments.json", import.meta.url),
    ),
  );
  for (const value of publicDateChanges.removed) {
    const index = expected.indexOf(value);
    assert.ok(index >= 0);
    expected.splice(index, 1);
  }
  const courtInfoChanges = JSON.parse(
    fs.readFileSync(
      new URL("./court-info-contract-adjustments.json", import.meta.url),
    ),
  );
  for (const value of courtInfoChanges.removed) {
    const index = expected.indexOf(value);
    assert.ok(index >= 0);
    expected.splice(index, 1);
  }
  const mobileBookingChanges = JSON.parse(
    fs.readFileSync(
      new URL("./mobile-booking-contract-adjustments.json", import.meta.url),
    ),
  );
  for (const value of mobileBookingChanges.removed) {
    const index = expected.indexOf(value);
    assert.ok(index >= 0);
    expected.splice(index, 1);
  }
  assert.deepEqual(
    current,
    [
      ...expected,
      ...accessChanges.added,
      ...publicDateChanges.added,
      ...mobileBookingChanges.added,
    ].sort(),
  );
});
