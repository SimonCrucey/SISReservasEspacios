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
    throw new ApiError(response.status, detail.slice(0, 800));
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
export function errorText(error: unknown): string {
  return error instanceof ApiError
    ? `${error.status ? `HTTP ${error.status}` : "Sin conexión"} · ${error.message}`
    : error instanceof Error
      ? error.message
      : "No se pudo completar la operación.";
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
