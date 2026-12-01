import { fromZonedTime, formatInTimeZone } from "date-fns-tz";
// Adaptado de las utilidades verificadas del frontend anterior.
export const TIME_ZONE = "America/Santo_Domingo";
export function dateTime(value?: string | null): string {
  if (!value) return "—";
  if (!/(Z|[+-]\d{2}:\d{2})$/i.test(value)) return "Fecha sin zona";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Fecha inválida";
  return new Intl.DateTimeFormat("es-DO", {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}
export const shortDate = (value: string) =>
  formatInTimeZone(new Date(value), TIME_ZONE, "dd MMM");
export const localDay = (value: string | Date) =>
  formatInTimeZone(new Date(value), TIME_ZONE, "yyyy-MM-dd");
export const localInput = (value: string | Date) =>
  formatInTimeZone(new Date(value), TIME_ZONE, "yyyy-MM-dd'T'HH:mm");
export function toUtc(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))
    throw new Error("Selecciona una fecha y hora válidas.");
  const instant = fromZonedTime(value, TIME_ZONE);
  if (Number.isNaN(instant.getTime()) || localInput(instant) !== value)
    throw new Error("Selecciona una fecha y hora válidas.");
  return instant.toISOString();
}
export function validInterval(
  start: string,
  end: string,
): { fechaInicio: string; fechaFin: string } {
  const fechaInicio = toUtc(start),
    fechaFin = toUtc(end);
  if (fechaInicio >= fechaFin)
    throw new Error("La hora de fin debe ser posterior al inicio.");
  if (new Date(fechaInicio).getTime() < Date.now())
    throw new Error("Selecciona un horario futuro.");
  return { fechaInicio, fechaFin };
}
export function calendarRange(from: string, to: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(from) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(to) ||
    from > to
  )
    throw new Error("Selecciona un rango de fechas válido.");
  const inicio = new Date(`${from}T00:00:00.000Z`),
    fin = new Date(`${to}T00:00:00.000Z`);
  if (
    !Number.isFinite(inicio.getTime()) ||
    !Number.isFinite(fin.getTime()) ||
    inicio.toISOString().slice(0, 10) !== from ||
    fin.toISOString().slice(0, 10) !== to
  )
    throw new Error("Selecciona fechas de calendario válidas.");
  fin.setUTCDate(fin.getUTCDate() + 1);
  if (
    !Number.isFinite(inicio.getTime()) ||
    !Number.isFinite(fin.getTime()) ||
    fin.getTime() - inicio.getTime() > 3660 * 86400000
  )
    throw new Error("El rango máximo es de 3660 días.");
  return { inicio: inicio.toISOString(), fin: fin.toISOString() };
}
export const monthRange = () => {
  const d = new Date();
  return {
    from: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1))
      .toISOString()
      .slice(0, 10),
    to: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))
      .toISOString()
      .slice(0, 10),
  };
};
export const bytes = (n: number) =>
  n < 1024
    ? `${n} B`
    : n < 1048576
      ? `${(n / 1024).toFixed(1)} KB`
      : `${(n / 1048576).toFixed(1)} MB`;
export const number = (n: number) =>
  new Intl.NumberFormat("es-DO", { maximumFractionDigits: 2 }).format(n);
// Intersección de una reserva [inicio, fin) con un día del recinto.
export function intervalIncludesDay(start: string, end: string, day: string) {
  return (
    localDay(start) <= day &&
    localDay(new Date(new Date(end).getTime() - 1)) >= day
  );
}
