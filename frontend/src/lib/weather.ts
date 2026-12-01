import { ApiError } from "./api";
export const WEATHER_UNAVAILABLE = {
  title: "Pronóstico no disponible",
  message:
    "Por el momento no podemos consultar las condiciones meteorológicas. Puedes continuar consultando la disponibilidad del espacio",
} as const;
export const isWeatherUnavailable = (error: unknown) =>
  error instanceof ApiError && (error.status === 0 || error.status >= 500);
