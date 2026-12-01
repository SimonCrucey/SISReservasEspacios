import { describe, it, expect, vi } from "vitest";
import {
  calendarRange,
  dateTime,
  localDay,
  toUtc,
  validInterval,
} from "./dates";
describe("Fechas e intervalos", () => {
  it("muestra el día anterior cerca de medianoche UTC", () => {
    expect(localDay("2026-11-23T03:19:37Z")).toBe("2026-11-22");
    expect(dateTime("2026-11-23T03:19:37Z")).toContain("22");
  });
  it("cambia de día a medianoche dominicana", () =>
    expect(localDay("2026-11-23T04:00:00Z")).toBe("2026-11-23"));
  it("convierte la hora del recinto sin desplazamiento manual", () =>
    expect(toUtc("2026-11-22T23:19")).toBe("2026-11-23T03:19:00.000Z"));
  it("rechaza instantes sin identificador de zona para presentación", () =>
    expect(dateTime("2026-11-23T03:19:37")).toBe("Fecha sin zona"));
  it("incluye el último día completo UTC", () =>
    expect(calendarRange("2026-11-01", "2026-11-30")).toEqual({
      inicio: "2026-11-01T00:00:00.000Z",
      fin: "2026-12-01T00:00:00.000Z",
    }));
  it("rechaza un día inexistente", () =>
    expect(() => calendarRange("2026-02-31", "2026-03-03")).toThrow());
  it("rechaza rangos invertidos", () =>
    expect(() => calendarRange("2026-12-01", "2026-11-01")).toThrow());
  it("rechaza hora inexistente", () =>
    expect(() => toUtc("2026-02-31T12:00")).toThrow());
  it("rechaza fin anterior al inicio", () =>
    expect(() => validInterval("2099-01-01T12:00", "2099-01-01T11:00")).toThrow(
      "posterior",
    ));
  it("rechaza horas pasadas", () =>
    expect(() => validInterval("2000-01-01T12:00", "2000-01-01T13:00")).toThrow(
      "futuro",
    ));
});
import { intervalIncludesDay } from "./dates";
it("muestra reservas que cruzan medianoche en ambos días locales", () => {
  expect(
    intervalIncludesDay(
      "2026-12-02T03:00:00Z",
      "2026-12-02T05:00:00Z",
      "2026-12-01",
    ),
  ).toBe(true);
  expect(
    intervalIncludesDay(
      "2026-12-02T03:00:00Z",
      "2026-12-02T05:00:00Z",
      "2026-12-02",
    ),
  ).toBe(true);
});
it("no ocupa el día siguiente cuando termina exactamente a medianoche", () =>
  expect(
    intervalIncludesDay(
      "2026-12-02T03:00:00Z",
      "2026-12-02T04:00:00Z",
      "2026-12-02",
    ),
  ).toBe(false));
