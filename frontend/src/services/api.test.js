import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { api, setSessionToken } from "./api.js";
const original = global.fetch;
afterEach(() => {
  global.fetch = original;
  setSessionToken("");
});
test("envía el Bearer en memoria y el DTO JSON real", async () => {
  setSessionToken("sesion-ficticia");
  global.fetch = async (url, init) => {
    assert.equal(url, "/api/reservas");
    assert.equal(init.headers.Authorization, "Bearer sesion-ficticia");
    assert.equal(init.headers["Content-Type"], "application/json");
    assert.deepEqual(JSON.parse(init.body), { espacioId: 1 });
    return new Response('{"id":7}', { status: 201 });
  };
  assert.deepEqual(
    await api("/reservas", { method: "POST", body: { espacioId: 1 } }),
    { id: 7 },
  );
});
test("multipart deja que el navegador construya el boundary", async () => {
  const body = new FormData();
  body.append("archivo", new Blob(["hola"]), "nota.txt");
  global.fetch = async (_, init) => {
    assert.equal(init.headers["Content-Type"], undefined);
    assert.equal(init.body, body);
    return new Response(null, { status: 204 });
  };
  assert.equal(await api("/documentos", { method: "POST", body }), null);
});
test("mantiene HTTP 403 y el mensaje controlado", async () => {
  global.fetch = async () =>
    new Response('{"message":"Sin permiso"}', { status: 403 });
  await assert.rejects(api("/correos"), /HTTP 403: Sin permiso/);
});
test("muestra validaciones de ASP.NET Core y errores de red", async () => {
  global.fetch = async () =>
    new Response('{"errors":{"Fecha":["Intervalo inválido"]}}', {
      status: 400,
    });
  await assert.rejects(api("/reservas"), /HTTP 400: Intervalo inválido/);
  global.fetch = async () => {
    throw new Error("network");
  };
  await assert.rejects(api("/reservas"), /Sin conexión/);
});
test("no envía autorización después de cerrar la sesión", async () => {
  setSessionToken("ficticia");
  setSessionToken("");
  global.fetch = async (_, init) => {
    assert.equal(init.headers.Authorization, undefined);
    return new Response("[]");
  };
  await api("/reservas/mine");
});
