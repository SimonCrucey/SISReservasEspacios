import { fromZonedTime, formatInTimeZone } from "date-fns-tz";

export const ZONA_HORARIA = "America/Santo_Domingo";
const formatter = new Intl.DateTimeFormat("es-DO", {
  timeZone: ZONA_HORARIA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
  hour12: true,
});

// Un instante de API debe incluir Z u offset. No inventamos la zona si falta.
export function fecha(value) {
  if (!value) return "—";
  if (typeof value === "string" && !/(Z|[+-]\d{2}:\d{2})$/i.test(value))
    return "Fecha sin zona horaria";
  const instant = new Date(value);
  return Number.isNaN(instant.getTime())
    ? "Fecha inválida"
    : formatter.format(instant);
}

// datetime-local es una selección de calendario del recinto, no un instante UTC.
// La librería usa la zona IANA; no depende de la zona del equipo ni de sumar 4 horas.
export function utc(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))
    throw new Error("Selecciona fecha y hora válidas de República Dominicana.");
  const instant = fromZonedTime(value, ZONA_HORARIA);
  if (
    Number.isNaN(instant.getTime()) ||
    formatInTimeZone(instant, ZONA_HORARIA, "yyyy-MM-dd'T'HH:mm") !== value
  )
    throw new Error("Selecciona fecha y hora válidas de República Dominicana.");
  return instant.toISOString();
}
