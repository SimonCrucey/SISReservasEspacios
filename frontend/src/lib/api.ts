let token = "";
let expired: (() => void) | undefined;
export const setSessionToken = (value: string) => {
  token = value;
};
export const onSessionExpired = (callback?: () => void) => {
  expired = callback;
};
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
export const apiBase = (import.meta.env.VITE_API_BASE_URL || "/api").replace(
  /\/$/,
  "",
);
interface Options {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
  anonymous?: boolean;
}
export async function request(
  path: string,
  { method = "GET", body, signal, anonymous = false }: Options = {},
): Promise<Response> {
  const headers: Record<string, string> = {};
  if (token && !anonymous) headers.Authorization = `Bearer ${token}`;
  const form = body instanceof FormData;
  if (body !== undefined && !form) headers["Content-Type"] = "application/json";
  let response: Response;
  try {
    response = await fetch(`${apiBase}${path}`, {
      method,
      headers,
      signal,
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw error;
    throw new ApiError(
      0,
      "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.",
    );
  }
  if (!response.ok) {
    let data: unknown;
    const text = await response.text();
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
    const obj =
      data && typeof data === "object"
        ? (data as Record<string, unknown>)
        : null;
    const errors =
      obj?.errors && typeof obj.errors === "object"
        ? Object.values(obj.errors)
            .flat()
            .filter((x) => typeof x === "string")
            .join(" ")
        : "";
    const detail =
      (typeof obj?.message === "string"
        ? obj.message
        : errors ||
          (typeof obj?.title === "string" ? obj.title : "") ||
          (typeof data === "string" && !data.trim().startsWith("<")
            ? data
            : "")) || "La operación fue rechazada por el servidor.";
    if (response.status === 401 && token && !anonymous) {
      token = "";
      expired?.();
    }
    throw new ApiError(
      response.status,
      response.status === 401 && path === "/auth/login"
        ? "El correo electrónico o la contraseña son incorrectos."
        : detail.slice(0, 800),
    );
  }
  return response;
}
export async function api<T>(path: string, options?: Options): Promise<T> {
  const response = await request(path, options);
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as T;
  }
}
// Only controlled business text may reach the presentation. Technical status stays on ApiError.
const technical =
  /HTTP\s*\d{3}|[A-Z][A-Z0-9]+_[A-Z0-9_]+|exception|stack\s*trace|\bat \S+\(|sql(?:server|client|exception)|SELECT\s|INSERT\s|docker|localhost|https?:\/\/|[A-Za-z]:\\|\/(?:app|var|usr|tmp)\/|System\.|Microsoft\.|\$\.|\b(?:SMTP|JSON|DbContext)\b|could not|unexpected token/i;
export function safeMessage(message: string): string | undefined {
  const value = message.trim();
  if (
    !value ||
    value.length > 500 ||
    technical.test(value) ||
    /[{}<>]/.test(value)
  )
    return;
  return value;
}
export function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    const fallback: Record<number, string> = {
      0: "No pudimos conectarnos con el servidor. Revisa tu conexión e inténtalo nuevamente.",
      400: "Revisa los datos introducidos e inténtalo nuevamente.",
      401: "Tu sesión ya no es válida. Inicia sesión nuevamente.",
      403: "No tienes permiso para realizar esta acción.",
      404: "No encontramos el recurso solicitado.",
      409: "La operación entra en conflicto con los datos actuales. Actualiza la información e inténtalo nuevamente.",
      429: "Has realizado demasiadas solicitudes. Espera un momento e inténtalo nuevamente.",
      500: "Ocurrió un problema inesperado. Inténtalo nuevamente.",
      503: "El servicio no está disponible temporalmente. Inténtalo más tarde.",
    };
    if ([200, 400, 404, 409].includes(error.status))
      return (
        safeMessage(error.message) || fallback[error.status] || fallback[400]
      );
    if (
      error.status === 401 &&
      error.message === "El correo electrónico o la contraseña son incorrectos."
    )
      return error.message;
    return fallback[error.status] || fallback[500];
  }
  // Known local validation errors are deliberately limited; arbitrary JS failures are never exposed.
  if (
    error instanceof Error &&
    /^(Selecciona |La hora de fin |El rango máximo |Usa |Pega |El enlace |Introduce )/.test(
      error.message,
    )
  )
    return safeMessage(error.message) || "Revisa los datos introducidos.";
  return "Ocurrió un problema inesperado. Inténtalo nuevamente.";
}
export const queryString = (
  values: Record<string, string | number | undefined>,
) => {
  const q = new URLSearchParams();
  Object.entries(values).forEach(([k, v]) => {
    if (v !== undefined && v !== "") q.set(k, String(v));
  });
  return q.toString();
};
export function downloadName(header: string | null, fallback: string): string {
  const utf = header?.match(/filename\*\s*=\s*UTF-8''([^;]+)/i)?.[1];
  if (utf) {
    try {
      return decodeURIComponent(utf);
    } catch {
      return fallback;
    }
  }
  return header?.match(/filename\s*=\s*"([^"]+)"/i)?.[1] || fallback;
}
export async function downloadDocument(id: string, name: string) {
  const r = await request(`/documentos/${id}/descargar`);
  const blob = await r.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = downloadName(r.headers.get("content-disposition"), name);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
