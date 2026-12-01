import {
  test,
  expect,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
const apiUrl = process.env.E2E_API_URL || "http://127.0.0.1:15201";
const project = process.env.E2E_DOCKER_PROJECT || "portfolio-20261201";
const run = randomUUID().slice(0, 8),
  password = `Demo_${randomUUID()}A9!`;
const admin = {
    email: `admin-${run}@test.invalid`,
    nombre: "Alex Administrador",
  },
  standard = {
    email: `usuario-${run}@test.invalid`,
    nombre: `Sam Rivera ${run}`,
  };
let adminToken = "",
  standardToken = "",
  bookingId = 0,
  documentId = "";
const evidence = process.env.E2E_EVIDENCE_DIR || "test-results/evidence";
function docker(args: string[]) {
  return execFileSync("docker.exe", args, {
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  }).trim();
}
function mail(path: string) {
  return JSON.parse(
    docker([
      "exec",
      `${project}-mailpit-1`,
      "wget",
      "-qO-",
      `http://127.0.0.1:8025/api/v1/${path}`,
    ]),
  );
}
async function latestMail(email: string, after = 0) {
  let message: any;
  await expect
    .poll(
      () => {
        const list = mail("messages").messages || [];
        message = list
          .filter((m: any) => m.To?.some((t: any) => t.Address === email))
          .sort((a: any, b: any) =>
            String(b.Created).localeCompare(String(a.Created)),
          )[0];
        return list.filter((m: any) =>
          m.To?.some((t: any) => t.Address === email),
        ).length;
      },
      { timeout: 40000, intervals: [1000, 2000] },
    )
    .toBeGreaterThan(after);
  return mail(`message/${message.ID}`);
}
function activation(message: any) {
  const text = `${message.Text || ""} ${message.HTML || ""}`.replaceAll(
    "&amp;",
    "&",
  );
  const match = text.match(
    /https?:\/\/[^\s<>"']+\/api\/auth\/activate\?[^\s<>"']+/,
  );
  if (!match)
    throw Error("El mensaje recibido no contiene enlace de activación");
  return match[0];
}
function resetCode(message: any) {
  const text = String(message.Text || message.HTML || "");
  const m = text.match(/Código de recuperación:\s*([^\s<]+)/i);
  if (!m) throw Error("El mensaje recibido no contiene código de recuperación");
  return m[1];
}
async function call(
  request: APIRequestContext,
  path: string,
  method = "GET",
  data?: unknown,
  token = "",
  status = 200,
) {
  const r = await request.fetch(`${apiUrl}/api${path}`, {
    method,
    data,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  expect(r.status(), `${method} ${path} HTTP`).toBe(status);
  const text = await r.text();
  return text ? JSON.parse(text) : undefined;
}
async function loginApi(
  request: APIRequestContext,
  email: string,
  pw = password,
) {
  return (await call(request, "/auth/login", "POST", { email, password: pw }))
    .sessionToken;
}
async function login(page: Page, email: string, pw = password) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill(pw);
  await page
    .getByRole("button", { name: "Iniciar sesión", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: /Hola,/ })).toBeVisible();
}
async function go(page: Page, path: string) {
  const mobile = page.getByRole("button", { name: "Abrir menú" });
  if (await mobile.isVisible()) await mobile.click();
  const link = page
    .locator(`nav[aria-label="Navegación principal"] a[href="${path}"]:visible`)
    .first();
  await link.click();
  await expect(page).toHaveURL(new RegExp(path === "/" ? "/$" : `${path}$`));
}
async function shot(page: Page, name: string) {
  mkdirSync(evidence, { recursive: true });
  await page.evaluate(() => {
    (document.activeElement as HTMLElement)?.blur?.();
    window.scrollTo(0, 0);
  });
  await page.screenshot({ path: `${evidence}/${name}.png`, fullPage: true });
}
test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ request }) => {
  if (
    !/^portfolio-|^nexspace-final-[0-9]{8}$/.test(project) ||
    new URL(apiUrl).hostname !== "127.0.0.1"
  )
    throw Error(
      "La suite solo admite proyectos aislados portfolio- o nexspace-final-AAAAMMDD y API en 127.0.0.1",
    );
  const label = docker([
    "inspect",
    `${project}-sqlserver-1`,
    "--format",
    '{{ index .Config.Labels "com.docker.compose.project" }}',
  ]);
  if (label !== project)
    throw Error("El contenedor SQL no pertenece al proyecto de pruebas");
  await call(request, "/auth/register", "POST", { ...admin, password });
  const message = await latestMail(admin.email);
  const url = new URL(activation(message));
  const r = await request.get(`${apiUrl}${url.pathname}${url.search}`);
  expect(r.status()).toBe(200);
  // A clean evaluation must use the real first-administrator CLI, never a SQL role bypass.
  docker([
    "exec",
    `${project}-api-1`,
    "dotnet",
    "SISReservas.Api.dll",
    "--administrador-inicial",
    admin.email,
  ]);
  adminToken = await loginApi(request, admin.email);
});
test("registro, SMTP recibido, activación de un uso e inicio de sesión", async ({
  page,
  request,
}) => {
  await page.goto("/registro");
  await page.getByLabel("Nombre").fill(standard.nombre);
  await page.getByLabel("Correo electrónico").fill(standard.email);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /cuenta|activad|recuperación|contraseña/i }),
  ).toBeVisible();
  const message = await latestMail(standard.email);
  expect(message.From.Name).toBe("NexSpace");
  await expect(page).toHaveTitle(/NexSpace/);
  const link = activation(message);
  await page.goto("/activar");
  await page.getByLabel("Enlace de activación").fill(link);
  await page.getByRole("button", { name: "Activar mi cuenta" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /cuenta|activad|recuperación|contraseña/i }),
  ).toBeVisible();
  const url = new URL(link);
  expect(
    (await request.get(`${apiUrl}${url.pathname}${url.search}`)).status(),
  ).toBe(400);
  await login(page, standard.email);
  standardToken = await loginApi(request, standard.email);
  await shot(page, "01-resumen-estandar-oscuro");
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([
    "sisreservas.theme",
  ]);
});
test("permiso real: rechazo previo, solicitud, aprobación y directorio restringido", async ({
  page,
  request,
}) => {
  const spaces = await call(
    request,
    "/reservas/espacios",
    "GET",
    undefined,
    standardToken,
  );
  const interval = {
    espacioId: spaces[0].id,
    fechaInicio: new Date(Date.now() + 86400000).toISOString(),
    fechaFin: new Date(Date.now() + 90000000).toISOString(),
  };
  await call(request, "/reservas", "POST", interval, standardToken, 403);
  await login(page, standard.email);
  await go(page, "/permisos");
  await page
    .getByRole("button", { name: "Solicitar permiso", exact: true })
    .click();
  await page.getByRole("button", { name: "Enviar solicitud" }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  const requests = await call(
    request,
    "/permission-requests/mine",
    "GET",
    undefined,
    standardToken,
  );
  await call(request, "/reservas", "POST", interval, standardToken, 403);
  await page
    .getByRole("button", { name: "Cerrar sesión", exact: true })
    .click();
  await login(page, admin.email);
  await go(page, "/permisos");
  await page.getByRole("button", { name: "Pendientes de resolver" }).click();
  await page
    .getByRole("row")
    .filter({ hasText: standard.nombre })
    .getByRole("button", { name: "Ver solicitud" })
    .first()
    .click();
  await page.getByRole("button", { name: "Aprobar", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar decisión" }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  const mine = await call(
    request,
    "/permission-requests/mine",
    "GET",
    undefined,
    standardToken,
  );
  expect(mine.find((r: any) => r.id === requests[0].id).estado).toBe(4);
  await call(
    request,
    `/permission-requests/${requests[0].id}/approve`,
    "POST",
    undefined,
    adminToken,
    409,
  );
  await call(request, "/auditoria", "GET", undefined, standardToken, 403);
});
test("disponibilidad, creación, conflicto, confirmación y cancelación", async ({
  page,
  request,
}) => {
  await login(page, standard.email);
  await go(page, "/espacios");
  await expect(
    page.getByRole("heading", { name: "Espacios para lo que viene." }),
  ).toBeVisible();
  await page.getByLabel("Espacio", { exact: true }).selectOption({ index: 1 });
  await page
    .getByRole("button", { name: "Planificación exterior", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Pronóstico no disponible" }),
  ).toBeVisible();
  await expect(page.locator("body")).not.toContainText("WEATHER_API_KEY");
  await page.getByRole("button", { name: "Consultar disponibilidad" }).click();
  await expect(
    page.getByRole("heading", { name: "Este horario está disponible" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Reservar", exact: true }).click();
  await page
    .getByRole("button", { name: "Crear reserva", exact: true })
    .click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  const bookings = await call(
    request,
    "/reservas/mine",
    "GET",
    undefined,
    standardToken,
  );
  expect(bookings.length).toBe(1);
  bookingId = bookings[0].id;
  await call(
    request,
    "/reservas",
    "POST",
    {
      espacioId: bookings[0].espacioId,
      fechaInicio: bookings[0].fechaInicio,
      fechaFin: bookings[0].fechaFin,
    },
    standardToken,
    409,
  );
  await call(
    request,
    `/reservas/${bookingId}/confirmar`,
    "POST",
    undefined,
    standardToken,
    403,
  );
  await shot(page, "02-calendario-oscuro");
  await page
    .getByRole("button", { name: "Cerrar sesión", exact: true })
    .click();
  await login(page, admin.email);
  await go(page, "/reservas");
  await page.getByLabel("ID de reserva").fill(String(bookingId));
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirmar reserva", exact: true })
    .click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await call(
    request,
    `/reservas/${bookingId}/cancelar`,
    "POST",
    undefined,
    standardToken,
  );
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirmar reserva", exact: true })
    .click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    /transición|confirmar|Cancelada|cancelada|permitida/i,
  );
});
test("documentos: archivo vacío, subida, descarga y eliminación lógica", async ({
  page,
  request,
}) => {
  await login(page, standard.email);
  await go(page, "/documentos");
  await page.getByLabel("Seleccionar documento").setInputFiles({
    name: "vacio.txt",
    mimeType: "text/plain",
    buffer: Buffer.alloc(0),
  });
  await expect(page.getByRole("alert")).toContainText("vacío");
  await page.getByLabel("Seleccionar documento").setInputFiles({
    name: "plan-de-actividad.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Documento sintético para validación de persistencia."),
  });
  await page.getByRole("button", { name: "Subir documento" }).click();
  await expect(
    page.getByRole("cell", { name: "plan-de-actividad.txt", exact: true }),
  ).toBeVisible();
  const docs = await call(
    request,
    "/documentos",
    "GET",
    undefined,
    standardToken,
  );
  documentId = docs[0].id;
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("plan-de-actividad.txt");
  await shot(page, "03-documentos-oscuro");
  await page.getByRole("button", { name: "Eliminar", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Eliminar", exact: true })
    .click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await call(
    request,
    `/documentos/${documentId}/descargar`,
    "GET",
    undefined,
    standardToken,
    404,
  );
  await page.getByLabel("Seleccionar documento").setInputFiles({
    name: "persistente.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Persistencia real"),
  });
  await page.getByRole("button", { name: "Subir documento" }).click();
  await expect(
    page.getByRole("cell", { name: "persistente.txt", exact: true }),
  ).toBeVisible();
  documentId = (
    await call(request, "/documentos", "GET", undefined, standardToken)
  )[0].id;
});
test("administración: rechazo, roles, desactivación, recuperación, auditoría y correos", async ({
  page,
  request,
}) => {
  const own = await call(request, "/auth/me", "GET", undefined, standardToken);
  await call(
    request,
    "/permission-requests",
    "POST",
    { permiso: 3 },
    standardToken,
    201,
  );
  await login(page, admin.email);
  await go(page, "/permisos");
  await page.getByRole("button", { name: "Pendientes de resolver" }).click();
  await page
    .getByRole("row")
    .filter({ hasText: standard.nombre })
    .getByRole("button", { name: "Ver solicitud" })
    .first()
    .click();
  await page
    .getByLabel("Motivo de rechazo")
    .fill("Solicitud de prueba: sin justificación suficiente.");
  await page.getByRole("button", { name: "Rechazar", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar decisión" }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await go(page, "/usuarios");
  const row = page.getByRole("row").filter({ hasText: standard.email });
  await row.getByRole("button", { name: "Rol", exact: true }).click();
  await page.getByLabel("Nuevo rol").selectOption("1");
  await page.getByRole("button", { name: "Confirmar operación" }).click();
  await expect(
    row.getByRole("cell", { name: "Administrador", exact: true }),
  ).toBeVisible();
  await row.getByRole("button", { name: "Rol", exact: true }).click();
  await page.getByLabel("Nuevo rol").selectOption("2");
  await page.getByRole("button", { name: "Confirmar operación" }).click();
  await expect(
    row.getByRole("cell", { name: "Estándar", exact: true }),
  ).toBeVisible();
  await row.getByRole("button", { name: "Desactivar", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar operación" }).click();
  await expect(row.getByText("Inactivo", { exact: true })).toBeVisible();
  await row.getByRole("button", { name: "Reactivar", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar operación" }).click();
  await expect(row.getByText("Activo", { exact: true })).toBeVisible();
  await go(page, "/auditoria");
  await page.getByLabel("Usuario actor").selectOption(own.id);
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page.getByRole("table")).toBeVisible();
  await page.getByRole("button", { name: "Comparar valores" }).first().click();
  await expect(
    page.getByRole("table", { name: "Valores anteriores y nuevos" }),
  ).toBeVisible();
  await shot(page, "04-auditoria-detalle-oscuro");
  await page.getByRole("button", { name: "Cerrar diálogo" }).click();
  await go(page, "/correos");
  await expect(page.getByRole("table")).toBeVisible();
  await page.getByRole("button", { name: "Ver procesamiento" }).first().click();
  await expect(page.getByRole("dialog")).toContainText("Intentos");
  standardToken = await loginApi(request, standard.email);
});
test("notificaciones, reportes, temas, adaptación y errores de conexión", async ({
  page,
}) => {
  await login(page, admin.email);
  for (const theme of ["dark", "light"]) {
    await page.getByLabel("Tema", { exact: true }).selectOption(theme);
    for (const path of [
      "/",
      "/espacios",
      "/reservas",
      "/documentos",
      "/permisos",
      "/notificaciones",
      "/reportes",
      "/usuarios",
      "/auditoria",
      "/correos",
      "/cuenta",
    ]) {
      await go(page, path);
      await expect(page.locator("h1")).toBeVisible();
      await expect(
        page.getByText("Cargando datos", { exact: true }),
      ).toHaveCount(0);
      await page.waitForTimeout(400);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        `sin desbordamiento ${path} ${theme}`,
      ).toBe(true);
      await shot(page, `${theme}-${path.slice(1) || "resumen"}`);
    }
  }
  await go(page, "/notificaciones");
  const toggle = page.getByRole("switch");
  const before = await toggle.getAttribute("aria-checked");
  await toggle.click();
  await expect(toggle).not.toHaveAttribute("aria-checked", before!);
  const read = page.getByRole("button", { name: "Marcar como leída" });
  if (await read.count()) await read.first().click();
  await go(page, "/reportes");
  await page.getByLabel("Desde (día UTC)").fill("2026-01-01");
  await page.getByRole("button", { name: "Aplicar rango" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  for (const width of [768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await go(page, "/");
    await page.getByRole("button", { name: "Abrir menú" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await shot(page, `menu-${width}`);
    await page.getByRole("button", { name: "Cerrar diálogo" }).click();
    await go(page, "/reservas");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await shot(page, `calendario-${width}`);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.route("**/api/documentos", (route) => route.abort("failed"));
  await go(page, "/documentos");
  await page.getByRole("button", { name: "Actualizar", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("conectar");
  await page.unroute("**/api/documentos");
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Iniciar sesión", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("sisreservas.theme")),
  ).toBe("light");
});
test("recuperación SMTP, contraseña anterior rechazada y sesión previa revocada", async ({
  page,
  request,
}) => {
  await login(page, standard.email);
  await go(page, "/cuenta");
  const previous = await loginApi(request, standard.email);
  await page
    .getByRole("button", { name: "Cerrar sesión", exact: true })
    .click();
  await page.goto("/recuperar");
  await page.getByLabel("Correo electrónico").fill(standard.email);
  const beforeRecovery = mail("messages").messages.filter((m: any) =>
    m.To?.some((x: any) => x.Address === standard.email),
  ).length;
  await page.getByRole("button", { name: "Solicitar recuperación" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /cuenta|activad|recuperación|contraseña/i }),
  ).toBeVisible();
  const message = await latestMail(standard.email, beforeRecovery);
  const code = resetCode(message);
  await page.goto("/restablecer");
  await page.getByLabel("Nueva contraseña").fill(`${password}Nueva9`);
  await page.getByLabel("Código de recuperación").fill(code);
  await page.getByRole("button", { name: "Restablecer contraseña" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /cuenta|activad|recuperación|contraseña/i }),
  ).toBeVisible();
  await call(
    request,
    "/auth/login",
    "POST",
    { email: standard.email, password },
    "",
    401,
  );
  await call(request, "/auth/me", "GET", undefined, previous, 401);
  standardToken = await loginApi(request, standard.email, `${password}Nueva9`);
  await login(page, standard.email, `${password}Nueva9`);
});
test("cambio propio y restablecimiento administrativo desde correo recibido", async ({
  page,
  request,
}) => {
  await login(page, standard.email, `${password}Nueva9`);
  await go(page, "/cuenta");
  await page
    .getByLabel("Contraseña actual", { exact: true })
    .fill(`${password}Nueva9`);
  await page
    .getByLabel("Nueva contraseña", { exact: true })
    .fill(`${password}Cambio9`);
  await page.getByRole("button", { name: "Cambiar y cerrar sesiones" }).click();
  await expect(
    page.getByRole("button", { name: "Iniciar sesión", exact: true }),
  ).toBeVisible();
  await call(request, "/auth/me", "GET", undefined, standardToken, 401);
  await call(
    request,
    "/auth/login",
    "POST",
    { email: standard.email, password: `${password}Nueva9` },
    "",
    401,
  );
  standardToken = await loginApi(request, standard.email, `${password}Cambio9`);
  await login(page, admin.email);
  await go(page, "/usuarios");
  const before = mail("messages").messages.filter((m: any) =>
    m.To?.some((x: any) => x.Address === standard.email),
  ).length;
  await page
    .getByRole("row")
    .filter({ hasText: standard.email })
    .getByRole("button", { name: "Restablecer", exact: true })
    .click();
  await page.getByRole("button", { name: "Confirmar operación" }).click();
  await expect(
    page.getByRole("heading", { name: `Operación sobre ${standard.nombre}` }),
  ).not.toBeVisible();
  const message = await latestMail(standard.email, before);
  const code = resetCode(message);
  await page
    .getByRole("button", { name: "Cerrar sesión", exact: true })
    .click();
  await page.goto("/restablecer");
  await page.getByLabel("Nueva contraseña").fill(`${password}Admin9`);
  await page.getByLabel("Código de recuperación").fill(code);
  await page.getByRole("button", { name: "Restablecer contraseña" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /cuenta|activad|recuperación|contraseña/i }),
  ).toBeVisible();
  standardToken = await loginApi(request, standard.email, `${password}Admin9`);
  await login(page, standard.email, `${password}Admin9`);
  await page.evaluate(() => {
    history.pushState(null, "", "/auditoria");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(
    page.getByRole("heading", { name: "No tienes acceso a esta sección" }),
  ).toBeVisible();
  await call(request, "/auditoria", "GET", undefined, standardToken, 403);
});
test("espacios: alta, edición, estado, versiones y auditoría reales", async ({
  page,
  request,
}) => {
  await login(page, admin.email);
  await go(page, "/espacios");
  const name = `Sala producto ${run}`;
  await page
    .getByRole("button", { name: "Nuevo espacio", exact: true })
    .click();
  await page.getByLabel("Nombre del espacio").fill(name);
  await page
    .getByLabel("Descripción", { exact: true })
    .fill("Espacio de pruebas de portafolio");
  await page
    .getByLabel("Ubicación", { exact: true })
    .fill("Edificio ficticio B");
  await page.getByLabel("Capacidad (opcional)").fill("20");
  const modal = await page
    .getByRole("dialog", { name: "Nuevo espacio", exact: true })
    .boundingBox();
  expect(
    Math.abs(modal!.x + modal!.width / 2 - page.viewportSize()!.width / 2),
  ).toBeLessThan(2);
  await shot(page, "ampliacion-nuevo-espacio-oscuro");
  await page
    .getByRole("button", { name: "Crear espacio", exact: true })
    .click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.getByLabel("Buscar espacios").fill(name);
  await expect(page.locator(".space-card")).toHaveCount(1);
  await page.locator(".space-card").click();
  await page
    .getByRole("button", { name: "Ver detalles y administrar" })
    .click();
  await page
    .getByRole("button", { name: "Editar espacio", exact: true })
    .click();
  await page.getByLabel("Capacidad (opcional)").fill("30");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  const catalog = await call(
    request,
    `/espacios?busqueda=${encodeURIComponent(name)}`,
    "GET",
    undefined,
    adminToken,
  );
  const space = catalog.registros[0];
  expect(space.capacidad).toBe(30);
  await page.getByLabel("Tema", { exact: true }).selectOption("light");
  await shot(page, "ampliacion-catalogo-claro");
  await page.setViewportSize({ width: 390, height: 900 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await shot(page, "ampliacion-catalogo-mobile");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await call(
    request,
    "/espacios",
    "POST",
    { nombre: "", tipo: 1 },
    adminToken,
    400,
  );
  await call(
    request,
    "/espacios",
    "POST",
    { nombre: "Prohibido", tipo: 1 },
    standardToken,
    403,
  );
  await call(
    request,
    `/espacios/${space.id}`,
    "PUT",
    { nombre: "No debe cambiar", tipo: 1, version: randomUUID() },
    adminToken,
    409,
  );
  await page.locator(".space-card").click();
  await page
    .getByRole("button", { name: "Ver detalles y administrar" })
    .click();
  await page
    .getByRole("button", { name: "Desactivar espacio", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Desactivar espacio", exact: true })
    .getByRole("button", { name: "Confirmar", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await call(
    request,
    `/espacios/${space.id}`,
    "GET",
    undefined,
    standardToken,
    404,
  );
  await page.getByLabel("Estado del catálogo").selectOption("false");
  await expect(page.locator(".space-card")).toHaveCount(1);
  await page.locator(".space-card").click();
  await page
    .getByRole("button", { name: "Ver detalles y administrar" })
    .click();
  await page
    .getByRole("button", { name: "Reactivar espacio", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Reactivar espacio", exact: true })
    .getByRole("button", { name: "Confirmar", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await go(page, "/auditoria");
  await page.getByLabel("Entidad", { exact: true }).selectOption("Espacio");
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page.getByRole("table")).toContainText("CrearEspacio");
  const audits = await call(
    request,
    "/auditoria?entidad=Espacio",
    "GET",
    undefined,
    adminToken,
  );
  expect(
    audits.registros.filter(
      (r: any) => r.entidadId === space.referenciaAuditoria,
    ),
  ).toHaveLength(4);
  const changed = audits.registros.find(
    (r: any) =>
      r.accion === "ModificarEspacio" &&
      r.entidadId === space.referenciaAuditoria,
  );
  expect(JSON.parse(changed.valorAnterior).capacidad).toBe(20);
  expect(JSON.parse(changed.valorNuevo).capacidad).toBe(30);
  await shot(page, "ampliacion-auditoria-espacios");
});
test("calendario global: propietario, filtros, confirmación y cancelación sin duplicar reglas", async ({
  page,
  request,
}) => {
  const space = (
    await call(
      request,
      `/espacios?busqueda=${encodeURIComponent(`Sala producto ${run}`)}`,
      "GET",
      undefined,
      adminToken,
    )
  ).registros[0];
  const start = new Date(Date.now() + 3 * 86400000);
  const end = new Date(start.getTime() + 3600000);
  const reservation = await call(
    request,
    "/reservas",
    "POST",
    {
      espacioId: space.id,
      fechaInicio: start.toISOString(),
      fechaFin: end.toISOString(),
    },
    standardToken,
    201,
  );
  await call(
    request,
    `/espacios/${space.id}/desactivar`,
    "POST",
    { version: space.version },
    adminToken,
    409,
  );
  const owner = await call(
    request,
    "/auth/me",
    "GET",
    undefined,
    standardToken,
  );
  await call(request, "/reservas", "GET", undefined, standardToken, 403);
  const paged = await call(
    request,
    `/reservas?espacioId=${space.id}&usuarioId=${owner.id}&estado=1&tamanoPagina=1`,
    "GET",
    undefined,
    adminToken,
  );
  expect(paged.total).toBe(1);
  expect(paged.registros[0].usuario).toBe(standard.nombre);
  expect(
    (await call(request, "/reservas/mine", "GET", undefined, adminToken)).some(
      (r: any) => r.id === reservation.id,
    ),
  ).toBe(false);
  await login(page, admin.email);
  await go(page, "/reservas");
  await page
    .getByRole("button", { name: "Todas las reservas", exact: true })
    .click();
  await page.getByLabel("Filtrar por propietario").selectOption(owner.id);
  await page
    .getByLabel("Filtrar por espacio", { exact: true })
    .selectOption(String(space.id));
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santo_Domingo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(start);
  await page.locator(`button[data-date="${day}"]`).click();
  await expect(page.locator(".agenda-event")).toContainText(standard.nombre);
  await page
    .locator(".agenda-event")
    .getByRole("button", { name: "Confirmar", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Confirmar reserva", exact: true })
    .getByRole("button", { name: "Confirmar reserva", exact: true })
    .click();
  await expect(page.locator(".agenda-event")).toContainText("Confirmada");
  await page
    .locator(".agenda-event")
    .getByRole("button", { name: "Detalles", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Detalle de reserva" }),
  ).toContainText(standard.nombre);
  await page.getByRole("button", { name: "Cerrar diálogo" }).click();
  for (const theme of ["dark", "light"]) {
    await page.getByLabel("Tema", { exact: true }).selectOption(theme);
    await shot(page, `ampliacion-global-${theme}`);
  }
  await page.setViewportSize({ width: 390, height: 900 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await shot(page, "ampliacion-global-mobile");
  await page
    .locator(".agenda-event")
    .getByRole("button", { name: "Cancelar", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Cancelar reserva", exact: true })
    .getByRole("button", { name: "Cancelar reserva", exact: true })
    .click();
  await expect(page.locator(".agenda-event")).toContainText("Cancelada");
  const current = await call(
    request,
    `/espacios/${space.id}`,
    "GET",
    undefined,
    adminToken,
  );
  await call(
    request,
    `/espacios/${space.id}/desactivar`,
    "POST",
    { version: current.version },
    adminToken,
  );
  const history = await call(
    request,
    `/reservas?espacioId=${space.id}`,
    "GET",
    undefined,
    adminToken,
  );
  expect(history.registros[0].estado).toBe(3);
  const mail = await request.get(
    `http://127.0.0.1:${process.env.E2E_MAILPIT_PORT || "18035"}/api/v1/messages`,
  );
  expect(mail.status()).toBe(200);
  expect((await mail.json()).total).toBeGreaterThan(0);
  const web = await request.get(
    `http://127.0.0.1:${process.env.E2E_MAILPIT_PORT || "18035"}/`,
  );
  expect(web.status()).toBe(200);
});
test("identidad NexSpace, cancha y equipo, clima neutral ante fallo controlado", async ({
  page,
}) => {
  await login(page, admin.email);
  await expect(page).toHaveTitle(/NexSpace/);
  await expect(
    page.getByRole("link", { name: "NexSpace, inicio" }).first(),
  ).toBeVisible();
  const mark = await page.locator(".brand-mark").first().boundingBox();
  expect(mark!.width).toBeGreaterThan(24);
  await go(page, "/espacios");
  for (const [tipo, nombre] of [
    ["2", `Cancha NexSpace ${run}`],
    ["3", `Equipo NexSpace ${run}`],
  ]) {
    await page
      .getByRole("button", { name: "Nuevo espacio", exact: true })
      .click();
    await page.getByLabel("Nombre del espacio").fill(nombre);
    await page.getByLabel("Tipo de espacio").selectOption(tipo);
    await page
      .getByRole("button", { name: "Crear espacio", exact: true })
      .click();
    await expect(page.getByRole("dialog")).not.toBeVisible();
  }
  await page
    .getByLabel("Espacio", { exact: true })
    .selectOption({ label: `Cancha NexSpace ${run}` });
  // Presentation-only controlled provider failure; the other weather case used the real API without a key.
  await page.route(
    "**/api/reservas/espacios/*/planificacion-exterior?*",
    (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          message: "HTTP 503 WEATHER_API_KEY SqlException /app/internal",
        }),
      }),
  );
  await page
    .getByRole("button", { name: "Planificación exterior", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Pronóstico no disponible" }),
  ).toBeVisible();
  await expect(page.locator("body")).not.toContainText(
    /HTTP 503|WEATHER_API_KEY|SqlException/,
  );
  await page.getByRole("button", { name: "Consultar disponibilidad" }).click();
  await expect(
    page.getByRole("heading", { name: "Este horario está disponible" }),
  ).toBeVisible();
  await shot(page, "nexspace-clima-opcional");
});

test("persistencia real después de detener y levantar el proyecto aislado", async ({
  page,
  request,
}) => {
  test.setTimeout(180000);
  if (!/^portfolio-|^nexspace-final-[0-9]{8}$/.test(project))
    throw Error("Solo se permiten proyectos de prueba portfolio-");
  const env = {
    ...process.env,
    APP_PORT: new URL(apiUrl).port,
    DOCKER_TEST_SUBNET: process.env.E2E_SUBNET || "10.249.201.0/24",
    FRONTEND_PORT: new URL(
      process.env.FRONTEND_BASE_URL || "http://127.0.0.1:4178",
    ).port,
    MAILPIT_HTTP_PORT: process.env.E2E_MAILPIT_PORT || "18035",
  };
  const args = [
    "compose",
    "--env-file",
    ".env.example",
    "-p",
    project,
    "-f",
    "docker-compose.yml",
    "-f",
    "docker-compose.red-pruebas.yml",
  ];
  if (process.env.E2E_DOCKER_WEB === "true")
    args.push("-f", "docker-compose.frontend.yml");
  execFileSync("docker.exe", [...args, "down"], {
    cwd: "..",
    env,
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  execFileSync("docker.exe", [...args, "up", "-d"], {
    cwd: "..",
    env,
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  await expect
    .poll(
      async () => {
        try {
          return (await request.get(`${apiUrl}/swagger/index.html`)).status();
        } catch {
          return 0;
        }
      },
      { timeout: 120000, intervals: [2000] },
    )
    .toBe(200);
  const bookings = await call(
    request,
    "/reservas/mine",
    "GET",
    undefined,
    standardToken,
  );
  expect(bookings.find((b: any) => b.id === bookingId).estado).toBe(3);
  const documents = await call(
    request,
    "/documentos",
    "GET",
    undefined,
    standardToken,
  );
  expect(documents.some((d: any) => d.id === documentId)).toBe(true);
  const file = await request.get(
    `${apiUrl}/api/documentos/${documentId}/descargar`,
    { headers: { Authorization: `Bearer ${standardToken}` } },
  );
  expect(file.status()).toBe(200);
  expect(await file.text()).toBe("Persistencia real");
  await login(page, standard.email, `${password}Admin9`);
  await go(page, "/documentos");
  await expect(
    page.getByRole("cell", { name: "persistente.txt", exact: true }),
  ).toBeVisible();
});
