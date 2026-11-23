import { test } from "node:test";
import assert from "node:assert/strict";
import { fecha, utc } from "./fechas.js";

test("instante UTC próximo a medianoche muestra el día anterior dominicano", () => {
  const text = fecha("2026-11-23T03:19:37.9150329Z");
  assert(text.includes("22/11/2026"));
  assert(text.includes("11:19:37"));
  assert.match(text, /p\./);
  assert.equal(text, fecha("2026-11-22T23:19:37.915-04:00"));
});
test("medianoche y cambio de mes/año se convierten en la zona del recinto", () => {
  assert(fecha("2026-11-23T04:00:00Z").includes("23/11/2026"));
  assert(fecha("2027-01-01T03:59:59Z").includes("31/12/2026"));
  assert(fecha("2027-01-01T04:00:00Z").includes("01/01/2027"));
});
test("filtro del día dominicano cruza dos fechas UTC sin desplazar registros", () => {
  assert.equal(utc("2026-11-22T00:00"), "2026-11-22T04:00:00.000Z");
  assert.equal(utc("2026-11-23T00:00"), "2026-11-23T04:00:00.000Z");
  assert.equal(utc("2026-11-22T23:19"), "2026-11-23T03:19:00.000Z");
});
test("resultado independiente de la zona del equipo", () => {
  const original = process.env.TZ;
  try {
    for (const zone of ["UTC", "Asia/Tokyo", "America/Santo_Domingo"]) {
      process.env.TZ = zone;
      assert(fecha("2026-11-23T03:19:37Z").includes("22/11/2026"));
      assert.equal(utc("2026-11-22T23:19"), "2026-11-23T03:19:00.000Z");
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});
test("nulos, fechas ambiguas e inválidas se controlan explícitamente", () => {
  assert.equal(fecha(null), "—");
  assert.equal(fecha("2026-11-23T03:19:37"), "Fecha sin zona horaria");
  assert.equal(fecha("invalidaZ"), "Fecha inválida");
  assert.throws(() => utc("2026-02-30T12:00"), /válidas/);
  assert.throws(() => utc("2026-11-22"), /válidas/);
  assert.throws(() => utc("2026-11-23T03:19:00Z"), /válidas/);
});
