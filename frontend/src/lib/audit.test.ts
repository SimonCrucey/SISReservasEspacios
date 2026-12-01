import { it, expect } from "vitest";
import { auditDiff, safeAuditValue } from "./audit";
it("compara valores reales distinguiendo ausencia de null", () => {
  const rows = auditDiff('{"rol":2,"activo":null}', '{"rol":1,"nuevo":true}');
  expect(rows).toContainEqual({
    key: "rol",
    before: "2",
    after: "1",
    changed: true,
  });
  expect(rows.find((r) => r.key === "activo")?.after).toBe("No existía");
});
it("oculta secretos sin ocultar la fecha de actualización", () => {
  expect(safeAuditValue("token", "sintetico")).toBe("[Protegido]");
  expect(safeAuditValue("passwordActualizadaEn", "2026-01-01T00:00:00Z")).toBe(
    "2026-01-01T00:00:00Z",
  );
});
it("conserva texto como texto sin ejecutar HTML", () =>
  expect(
    auditDiff("{}", '{"nombre":"<script>alert(1)</script>"}')[0].after,
  ).toBe("<script>alert(1)</script>"));
