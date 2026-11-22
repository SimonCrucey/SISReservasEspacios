let sessionToken = "";
export const setSessionToken = (token) => {
  sessionToken = token || "";
};

export async function api(path, { method = "GET", body, blob = false } = {}) {
  const headers = {};
  if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
  const form = typeof FormData !== "undefined" && body instanceof FormData;
  if (body !== undefined && !form) headers["Content-Type"] = "application/json";
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    });
  } catch {
    throw new Error(
      "Sin conexión: comprueba que la API y el proxy de Vite estén disponibles.",
    );
  }
  if (response.ok && blob)
    return {
      blob: await response.blob(),
      disposition: response.headers.get("content-disposition"),
    };
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok) {
    if (
      response.status === 401 &&
      sessionToken &&
      typeof window !== "undefined"
    )
      window.dispatchEvent(new Event("sesion-expirada"));
    const detail =
      data?.message ||
      (data?.errors && Object.values(data.errors).flat().join(" ")) ||
      data?.title ||
      (typeof data === "string" && !data.startsWith("<") ? data : "") ||
      response.statusText;
    throw new Error(
      `HTTP ${response.status}: ${detail || "La operación fue rechazada."}`,
    );
  }
  return data;
}

export const fecha = (value) =>
  value ? new Date(value).toLocaleString("es-DO") : "—";
export const utc = (value) => new Date(value).toISOString();
export const estadosReserva = {
  1: "Pendiente",
  2: "Confirmada",
  3: "Cancelada",
  4: "Completada",
};
export const estadosPermiso = {
  1: "Pendiente",
  2: "Aprobada",
  3: "Rechazada",
  4: "Aplicada",
};
export const permisos = { 3: "Consultar usuarios", 4: "Reservar espacios" };
