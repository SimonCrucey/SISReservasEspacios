import { it, expect, vi, afterEach } from "vitest";
import {
  api,
  ApiError,
  onSessionExpired,
  setSessionToken,
  downloadName,
} from "./api";
afterEach(() => {
  setSessionToken("");
  onSessionExpired(() => {});
});
it("envía Session Bearer y contratos JSON reales", async () => {
  const f = vi
    .fn()
    .mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
  vi.stubGlobal("fetch", f);
  setSessionToken("ficticio");
  expect(await api("/test", { method: "POST", body: { permiso: 4 } })).toEqual({
    ok: true,
  });
  expect(new Headers(f.mock.calls[0][1].headers).get("Authorization")).toBe(
    "Bearer ficticio",
  );
});
it("admite respuestas 204 sin intentar JSON", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 204 })),
  );
  expect(await api("/test")).toBeUndefined();
});
it("conserva el código y mensaje de rechazo controlado", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        new Response('{"message":"Intervalo inválido"}', { status: 400 }),
      ),
  );
  await expect(api("/test")).rejects.toMatchObject({
    status: 400,
    message: "Intervalo inválido",
  });
});
it("revoca la sesión local ante HTTP 401 autenticado", async () => {
  const close = vi.fn();
  onSessionExpired(close);
  setSessionToken("ficticio");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("", { status: 401 })),
  );
  await expect(api("/test")).rejects.toBeInstanceOf(ApiError);
  expect(close).toHaveBeenCalledTimes(1);
});
it("no confunde un login inválido con una sesión revocada", async () => {
  const close = vi.fn();
  onSessionExpired(close);
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("", { status: 401 })),
  );
  await expect(api("/auth/login", { anonymous: true })).rejects.toBeInstanceOf(
    ApiError,
  );
  expect(close).not.toHaveBeenCalled();
});
it("presenta pérdidas de conexión como error controlado", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
  await expect(api("/test")).rejects.toMatchObject({ status: 0 });
});
it("interpreta nombres de descarga internacionales", () =>
  expect(
    downloadName("attachment; filename*=UTF-8''gu%C3%ADa.pdf", "archivo"),
  ).toBe("guía.pdf"));
