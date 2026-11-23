// Prueba opcional con Edge instalado y un proyecto Docker NUEVO y desechable.
// No acepta el proyecto principal ni lee archivos .env. No guarda credenciales.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { formatInTimeZone } from "date-fns-tz";

const project = process.env.WEB_TEST_PROJECT || "";
const target = process.env.WEB_TEST_API || "";
const webUrl = process.env.WEB_TEST_URL || "http://127.0.0.1:5173";
assert(
  /^http:\/\/127\.0\.0\.1:\d+$/.test(webUrl),
  "WEB_TEST_URL debe ser loopback.",
);
if (
  !/^sisweb-[a-z0-9]+$/.test(project) ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(target)
)
  throw new Error(
    "Usa WEB_TEST_PROJECT=sisweb-<id nuevo> y WEB_TEST_API=http://127.0.0.1:<puerto aislado>. Nunca el proyecto principal.",
  );
const docker = (...args) =>
  execFileSync("docker", args, {
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
const apiContainer = docker(
  "ps",
  "-q",
  "--filter",
  `label=com.docker.compose.project=${project}`,
  "--filter",
  "label=com.docker.compose.service=api",
).trim();
assert(
  apiContainer && !apiContainer.includes("\n"),
  "Debe existir exactamente una API aislada.",
);
const inspector = `${project}-inspector`;
const bindings = JSON.parse(
  docker(
    "inspect",
    "--format",
    "{{json .NetworkSettings.Ports}}",
    apiContainer,
  ),
);
assert(
  bindings["8080/tcp"]?.some(
    (binding) =>
      binding.HostIp === "127.0.0.1" &&
      binding.HostPort === new URL(target).port,
  ),
  "WEB_TEST_API debe coincidir con el puerto loopback de la API aislada.",
);
const evidence = [];
const check = (name, condition) => {
  assert(condition, name);
  evidence.push({ prueba: name, resultado: "PASS" });
  console.log(`PASS: ${name}`);
};
const uid = randomUUID().replaceAll("-", "");
const password = `Web9${randomUUID()}`;
const adminEmail = `admin-web-${uid}@test.invalid`;
const userEmail = `estudiante-web-${uid}@test.invalid`;
const browserErrors = [];
async function http(path, method = "GET", body, token) {
  const response = await fetch(`${target}/api${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: response.status, data };
}
function mailbox(path) {
  return JSON.parse(
    docker("exec", inspector, "curl", "-fsS", `http://mailpit:8025${path}`),
  );
}
async function received(email, subject) {
  // Despacho legítimo. También funciona si la regresión anterior dejó el worker deshabilitado.
  docker(
    "exec",
    apiContainer,
    "dotnet",
    "SISReservas.Api.dll",
    "--procesar-correos",
  );
  for (let i = 0; i < 40; i++) {
    const msg = mailbox("/api/v1/messages").messages.find(
      (m) =>
        m.To?.some((to) => to.Address === email) &&
        (!subject || m.Subject.includes(subject)),
    );
    if (msg) return mailbox(`/api/v1/message/${msg.ID}`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("No se recibió el mensaje SMTP de prueba.");
}
let browser;
let page;
try {
  const existingInspector = docker(
    "ps",
    "-aq",
    "--filter",
    `name=^/${inspector}$`,
  ).trim();
  if (existingInspector) {
    const networks = JSON.parse(
      docker(
        "inspect",
        "--format",
        "{{json .NetworkSettings.Networks}}",
        inspector,
      ),
    );
    assert(
      Object.hasOwn(networks, `${project}_default`),
      "Auxiliar ajeno al proyecto de prueba.",
    );
    docker("start", inspector);
  } else
    docker(
      "run",
      "-d",
      "--name",
      inspector,
      "--network",
      `${project}_default`,
      "--entrypoint",
      "sleep",
      "curlimages/curl:8.17.0",
      "3600",
    );
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const context = await browser.newContext({
    timezoneId: "Asia/Tokyo", // La interfaz debe seguir usando la zona dominicana.
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  });
  page = await context.newPage();
  page.on("pageerror", (e) => browserErrors.push(e.message));
  await page.goto(webUrl);
  await page.waitForURL("**/login");
  check(
    "Navegación sin sesión redirige al login",
    page.url().endsWith("/login"),
  );
  await page.getByRole("link", { name: "Crear cuenta", exact: true }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Estudiante Web");
  await page.getByLabel("Correo electrónico").fill(userEmail);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Continuar" }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "cuenta registrada" })
    .waitFor();
  check("Registro desde React HTTP 200", true);
  const message = await received(userEmail);
  const activation = message.Text.match(/https?:\/\/\S+/)[0];
  check(
    "Activación recibida realmente por SMTP en Mailpit",
    Boolean(activation),
  );
  await page.getByRole("link", { name: "Activar cuenta", exact: true }).click();
  await page.getByLabel("Enlace completo recibido por correo").fill(activation);
  await page.getByRole("button", { name: "Continuar" }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "cuenta activada" })
    .waitFor();
  check("Activación desde React HTTP 200", true);
  check(
    "Enlace de activación de un solo uso",
    (
      await http(
        new URL(activation).pathname.replace("/api", "") +
          new URL(activation).search,
      )
    ).status === 400,
  );

  check(
    "Registro de administrador ficticio",
    (
      await http("/auth/register", "POST", {
        nombre: "Admin Web",
        email: adminEmail,
        password,
      })
    ).status === 200,
  );
  const adminMessage = await received(adminEmail);
  const adminLink = new URL(adminMessage.Text.match(/https?:\/\/\S+/)[0]);
  check(
    "Activación del administrador ficticio",
    (await http(adminLink.pathname.replace("/api", "") + adminLink.search))
      .status === 200,
  );
  // El comando existente solo concede el primer Administrador, nunca evita autenticación HTTP.
  docker(
    "exec",
    apiContainer,
    "dotnet",
    "SISReservas.Api.dll",
    "--administrador-inicial",
    adminEmail,
  );
  const adminLogin = await http("/auth/login", "POST", {
    email: adminEmail,
    password,
  });
  check(
    "Login API real del Administrador",
    adminLogin.status === 200 && Boolean(adminLogin.data.sessionToken),
  );
  const admin = adminLogin.data.sessionToken;

  async function login(email) {
    await page
      .getByRole("link", { name: "Iniciar sesión", exact: true })
      .click();
    await page.getByLabel("Correo electrónico").fill(email);
    await page.getByLabel("Contraseña", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Entrar a mi espacio" }).click();
    await page.getByRole("heading", { name: /^Hola,/ }).waitFor();
  }
  await login(userEmail);
  check("Login y dashboard con datos reales", true);
  await page.getByRole("link", { name: "Permisos", exact: true }).click();
  await page.getByLabel("Permiso", { exact: true }).selectOption("4");
  await page.getByRole("button", { name: "Solicitar permiso" }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "solicitud enviada" })
    .waitFor();
  const pending = await http(
    "/permission-requests/pending",
    "GET",
    undefined,
    admin,
  );
  const request = pending.data.find(
    (r) => r.solicitanteNombre === "Estudiante Web",
  );
  check(
    "Solicitud React persistida y visible al Administrador",
    Boolean(request),
  );
  const standardLogin = await http("/auth/login", "POST", {
    email: userEmail,
    password,
  });
  const standard = standardLogin.data.sessionToken;
  check(
    "Cola administrativa rechazada HTTP 403 al Estándar",
    (await http("/correos", "GET", undefined, standard)).status === 403,
  );
  await page.getByRole("button", { name: "Salir", exact: true }).click();
  await page.getByRole("heading", { name: "Bienvenido de nuevo" }).waitFor();
  await login(adminEmail);
  await page.getByRole("link", { name: "Permisos", exact: true }).click();
  await page.getByRole("button", { name: "Aprobar", exact: true }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "solicitud resuelta" })
    .waitFor();
  check("Aprobación mediante React y servicio de permisos real", true);
  await page.getByRole("link", { name: "Cola de correo", exact: true }).click();
  await page
    .getByRole("heading", { name: "Correo, con seguimiento" })
    .waitFor();
  await page
    .getByRole("cell", { name: userEmail, exact: true })
    .first()
    .waitFor();
  check("Pantalla de cola administrativa con datos reales", true);
  const queue = await http("/correos", "GET", undefined, admin);
  const sent = queue.data.correos.find((c) => c.enviadoEn);
  check(
    "API SQL identifica UTC en la fecha de envio",
    Boolean(sent?.enviadoEn.endsWith("Z")),
  );
  const expectedDate = new Intl.DateTimeFormat("es-DO", {
    timeZone: "America/Santo_Domingo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(new Date(sent.enviadoEn));
  await page
    .getByRole("cell", { name: expectedDate, exact: true })
    .first()
    .waitFor();
  check("React muestra envio en Santo Domingo con navegador en Tokio", true);
  await page.getByRole("button", { name: "Salir", exact: true }).click();
  await login(userEmail);
  await page.getByRole("link", { name: "Reservas", exact: true }).click();
  const start = new Date();
  start.setDate(start.getDate() + 1);
  start.setHours(12, 0, 0, 0);
  const finish = new Date(start.getTime() + 3600000);
  const local = (date) =>
    formatInTimeZone(date, "America/Santo_Domingo", "yyyy-MM-dd'T'HH:mm");
  await page.getByLabel("Espacio", { exact: true }).selectOption({ index: 1 });
  await page.getByLabel("Inicio", { exact: true }).fill(local(start));
  await page.getByLabel("Fin", { exact: true }).fill(local(finish));
  await page
    .getByRole("button", { name: "Crear reserva", exact: true })
    .click();
  await page.getByRole("status").filter({ hasText: "HTTP 201" }).waitFor();
  const own = await http("/reservas/mine", "GET", undefined, standard);
  const booking = own.data[0];
  check("Reserva creada desde React con permiso aprobado", Boolean(booking));
  const overlapping = await http(
    "/reservas",
    "POST",
    {
      espacioId: booking.espacioId,
      fechaInicio: start.toISOString(),
      fechaFin: finish.toISOString(),
    },
    standard,
  );
  check("Solapamiento rechazado HTTP 409", overlapping.status === 409);
  await page.getByRole("button", { name: "Salir", exact: true }).click();
  await login(adminEmail);
  await page.getByRole("link", { name: "Reservas", exact: true }).click();
  await page.getByLabel("ID de reserva").fill(String(booking.id));
  await page
    .getByRole("button", { name: "Confirmar reserva", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "estado actualizado" })
    .waitFor();
  check("Confirmación administrativa desde React", true);
  await page.getByRole("link", { name: "Usuarios", exact: true }).click();
  await page.getByRole("cell", { name: userEmail, exact: true }).waitFor();
  check("Administración de usuarios accesible al Administrador", true);
  await page.getByRole("button", { name: "Salir", exact: true }).click();
  await login(userEmail);
  await page
    .getByRole("link", { name: "Notificaciones", exact: true })
    .first()
    .click();
  await page
    .getByRole("heading", { name: "Reserva confirmada", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Marcar leída" }).first().click();
  await page.getByRole("status").filter({ hasText: "HTTP 204" }).waitFor();
  await page.getByLabel("Correo habilitado").uncheck();
  await page
    .getByRole("status")
    .filter({ hasText: "preferencia guardada" })
    .waitFor();
  check("Bandeja, lectura y preferencia de correo desde React", true);
  await page.getByRole("link", { name: "Reportes", exact: true }).click();
  const rangeStart = new Date(start.getTime() - 3600000),
    rangeEnd = new Date(finish.getTime() + 3600000);
  await page.getByLabel("Inicio", { exact: true }).fill(local(rangeStart));
  await page.getByLabel("Fin", { exact: true }).fill(local(rangeEnd));
  await page.getByRole("button", { name: "Consultar reporte" }).click();
  await page.getByRole("heading", { name: /1 reservas/ }).waitFor();
  check("Reporte SQL de reservas consumido desde React", true);
  await page.getByLabel("Reporte", { exact: true }).selectOption("solicitudes");
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  await page.getByLabel("Inicio", { exact: true }).fill(local(now));
  await page
    .getByLabel("Fin", { exact: true })
    .fill(local(new Date(now.getTime() + 86400000)));
  await page.getByRole("button", { name: "Consultar reporte" }).click();
  await page.getByRole("heading", { name: "1 solicitudes" }).waitFor();
  check("Reporte SQL de solicitudes consumido desde React", true);
  await page.getByRole("link", { name: "Documentos", exact: true }).click();
  await page.getByLabel("Archivo (máximo 10 MiB)").setInputFiles({
    name: "prueba-web.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Documento de prueba aislada."),
  });
  await page
    .getByRole("button", { name: "Subir documento", exact: true })
    .click();
  await page.getByRole("status").filter({ hasText: "HTTP 201" }).waitFor();
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar", exact: true }).click();
  const download = await downloadEvent;
  check(
    "Subida y descarga autenticadas desde React",
    download.suggestedFilename() === "prueba-web.txt",
  );
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Eliminar", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "HTTP 204" }).waitFor();
  check(
    "Eliminación lógica desde React",
    (await page
      .getByRole("cell", { name: "prueba-web.txt", exact: true })
      .count()) === 0,
  );
  await page.getByRole("link", { name: "Espacios", exact: true }).click();
  await page.getByRole("button", { name: /Cancha de evaluación/ }).click();
  await page.getByLabel("Inicio", { exact: true }).fill(local(rangeStart));
  await page.getByLabel("Fin", { exact: true }).fill(local(start));
  await page.getByRole("button", { name: "Consultar disponibilidad" }).click();
  await page
    .getByRole("heading", { name: "Horario disponible", exact: true })
    .waitFor();
  check("Disponibilidad real y horario adyacente", true);
  await page.getByRole("button", { name: "Planificación exterior" }).click();
  await page.getByRole("alert").filter({ hasText: "HTTP 503" }).waitFor();
  check("Error WeatherAPI sin clave mostrado sin ocultar HTTP 503", true);
  await page.getByRole("link", { name: "Reservas", exact: true }).click();
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "estado actualizado" })
    .waitFor();
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "HTTP 409" }).waitFor();
  check("Cancelación y transición terminal rechazada con HTTP 409", true);
  await page.getByRole("link", { name: "Resumen", exact: true }).click();
  await mkdir("test-results", { recursive: true });
  await page.screenshot({ path: "test-results/dashboard.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/movil.png", fullPage: true });
  check(
    "Diseño móvil sin desbordamiento horizontal",
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: "Salir", exact: true }).click();
  await page
    .getByRole("link", { name: "Recuperar acceso", exact: true })
    .click();
  await page.getByLabel("Correo electrónico").fill(userEmail);
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("status").filter({ hasText: "HTTP 200" }).waitFor();
  const recovery = await received(userEmail, "Recuperación");
  const code = recovery.Text.match(/Código de recuperación:\s*(\S+)/u)?.[1];
  check("Recuperación solicitada por React y recibida por SMTP", Boolean(code));
  await page.getByRole("link", { name: "Usar código", exact: true }).click();
  await page.getByLabel("Nueva contraseña").fill(`Nueva9${uid}`);
  await page.getByLabel("Código recibido por correo").fill(code);
  await page.getByRole("button", { name: "Continuar" }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "contraseña restablecida" })
    .waitFor();
  check("Restablecimiento desde React", true);
  check(
    "Contraseña anterior rechazada",
    (await http("/auth/login", "POST", { email: userEmail, password }))
      .status === 401,
  );
  check(
    "Contraseña nueva válida",
    (
      await http("/auth/login", "POST", {
        email: userEmail,
        password: `Nueva9${uid}`,
      })
    ).status === 200,
  );
  // Administración de espacios: UI real, autorización HTTP y persistencia SQL.
  await login(adminEmail);
  await page.getByRole("link", { name: "Espacios", exact: true }).click();
  await page
    .getByRole("button", { name: "Crear espacio", exact: true })
    .click();
  const spaceName = `Salón Web ${uid.slice(0, 8)}`;
  const editedName = `Equipo Web ${uid.slice(0, 8)}`;
  await page.getByLabel("Nombre del espacio", { exact: true }).fill(spaceName);
  await page.getByLabel("Tipo de espacio", { exact: true }).selectOption("1");
  await page
    .getByRole("button", { name: "Guardar espacio", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "HTTP 201: espacio creado" })
    .waitFor();
  let spaces = (await http("/espacios", "GET", undefined, admin)).data;
  const createdSpace = spaces.find((s) => s.nombre === spaceName);
  check(
    "Administrador crea espacio desde React y SQL lo guarda activo",
    Boolean(createdSpace?.activo),
  );
  await page
    .locator("article.space-card")
    .filter({ hasText: spaceName })
    .getByRole("button", { name: "Editar", exact: true })
    .click();
  await page.getByLabel("Nombre del espacio", { exact: true }).fill(editedName);
  await page.getByLabel("Tipo de espacio", { exact: true }).selectOption("3");
  await page
    .getByRole("button", { name: "Guardar espacio", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "HTTP 200: espacio actualizado" })
    .waitFor();
  spaces = (await http("/espacios", "GET", undefined, admin)).data;
  check(
    "Edicion React conserva Id y guarda nombre y tipo",
    spaces.some(
      (s) =>
        s.id === createdSpace.id && s.nombre === editedName && s.tipo === 3,
    ),
  );
  const rowSpace = () =>
    page.locator("article.space-card").filter({ hasText: editedName });
  page.once("dialog", (dialog) => dialog.accept());
  await rowSpace()
    .getByRole("button", { name: "Desactivar", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "espacio desactivado" })
    .waitFor();
  spaces = (await http("/espacios", "GET", undefined, admin)).data;
  check(
    "Desactivacion React conserva el registro en SQL",
    spaces.some((s) => s.id === createdSpace.id && !s.activo),
  );
  const standardNow = (
    await http("/auth/login", "POST", {
      email: userEmail,
      password: `Nueva9${uid}`,
    })
  ).data.sessionToken;
  check(
    "Listado Estandar excluye el espacio inactivo",
    !(
      await http("/reservas/espacios", "GET", undefined, standardNow)
    ).data.some((s) => s.id === createdSpace.id),
  );
  check(
    "Espacio inactivo rechaza nuevas reservas HTTP 404",
    (
      await http(
        "/reservas",
        "POST",
        {
          espacioId: createdSpace.id,
          fechaInicio: start.toISOString(),
          fechaFin: finish.toISOString(),
        },
        standardNow,
      )
    ).status === 404,
  );
  const managementCases = [
    ["/espacios", "GET", undefined],
    ["/espacios", "POST", { nombre: "No autorizado", tipo: 1 }],
    [
      `/espacios/${createdSpace.id}`,
      "PUT",
      { nombre: "No autorizado", tipo: 1 },
    ],
    [`/espacios/${createdSpace.id}/estado`, "PATCH", { activo: true }],
  ];
  for (const [path, method, body] of managementCases) {
    check(
      `Espacios ${method} sin sesion HTTP 401`,
      (await http(path, method, body)).status === 401,
    );
    check(
      `Espacios ${method} Estandar HTTP 403`,
      (await http(path, method, body, standardNow)).status === 403,
    );
  }
  check(
    "Espacios nombre vacio HTTP 400",
    (await http("/espacios", "POST", { nombre: "  ", tipo: 1 }, admin))
      .status === 400,
  );
  check(
    "Espacios tipo invalido HTTP 400",
    (await http("/espacios", "POST", { nombre: "Invalido", tipo: 99 }, admin))
      .status === 400,
  );
  check(
    "Estado omitido no desactiva silenciosamente HTTP 400",
    (await http(`/espacios/${createdSpace.id}/estado`, "PATCH", {}, admin))
      .status === 400,
  );
  check(
    "Edicion de espacio inexistente HTTP 404",
    (
      await http(
        "/espacios/2147483647",
        "PUT",
        { nombre: "Inexistente", tipo: 1 },
        admin,
      )
    ).status === 404,
  );
  page.once("dialog", (dialog) => dialog.accept());
  await rowSpace()
    .getByRole("button", { name: "Activar", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "espacio activado" })
    .waitFor();
  check(
    "Reactivacion React vuelve a habilitar el listado Estandar",
    (await http("/reservas/espacios", "GET", undefined, standardNow)).data.some(
      (s) => s.id === createdSpace.id,
    ),
  );
  const beforeHistory = (
    await http("/reservas/mine", "GET", undefined, standardNow)
  ).data.find((r) => r.id === booking.id);
  const historicalName = `Cancha historica ${uid.slice(0, 8)}`;
  await page
    .locator("article.space-card")
    .filter({ hasText: "Cancha de evaluación" })
    .getByRole("button", { name: "Editar", exact: true })
    .click();
  await page
    .getByLabel("Nombre del espacio", { exact: true })
    .fill(historicalName);
  await page
    .getByRole("button", { name: "Guardar espacio", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "espacio actualizado" })
    .waitFor();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .locator("article.space-card")
    .filter({ hasText: historicalName })
    .getByRole("button", { name: "Desactivar", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "espacio desactivado" })
    .waitFor();
  const afterHistory = (
    await http("/reservas/mine", "GET", undefined, standardNow)
  ).data.find((r) => r.id === booking.id);
  check(
    "Reservas historicas intactas tras editar y desactivar su espacio",
    JSON.stringify(beforeHistory) === JSON.stringify(afterHistory),
  );
  docker("restart", apiContainer);
  let restarted = false;
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${target}/swagger/v1/swagger.json`)).status === 200) {
        restarted = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  check("API aislada reiniciada correctamente", restarted);
  spaces = (await http("/espacios", "GET", undefined, admin)).data;
  check(
    "Creacion y edicion de espacios persisten tras reiniciar API",
    spaces.some(
      (s) =>
        s.id === createdSpace.id &&
        s.nombre === editedName &&
        s.tipo === 3 &&
        s.activo,
    ),
  );
  check(
    "Desactivacion persiste tras reiniciar API",
    spaces.some(
      (s) =>
        s.id === booking.espacioId && s.nombre === historicalName && !s.activo,
    ),
  );
  check(
    "Historial persiste tras reiniciar API",
    JSON.stringify(
      (await http("/reservas/mine", "GET", undefined, standardNow)).data.find(
        (r) => r.id === booking.id,
      ),
    ) === JSON.stringify(beforeHistory),
  );
  await page.getByRole("button", { name: "Salir", exact: true }).click();
  await page.getByRole("link", { name: "Iniciar sesión", exact: true }).click();
  await page.getByLabel("Correo electrónico").fill(userEmail);
  await page.getByLabel("Contraseña", { exact: true }).fill(`Nueva9${uid}`);
  await page.getByRole("button", { name: "Entrar a mi espacio" }).click();
  await page.getByRole("heading", { name: /^Hola,/ }).waitFor();
  await page.getByRole("link", { name: "Espacios", exact: true }).click();
  await page.getByRole("button", { name: new RegExp(editedName) }).waitFor();
  check(
    "React Estandar consulta espacios sin acciones administrativas",
    (await page
      .getByRole("button", { name: "Crear espacio", exact: true })
      .count()) === 0 &&
      (await page
        .getByRole("button", { name: "Editar", exact: true })
        .count()) === 0,
  );
  check("Sin errores JavaScript en el navegador", browserErrors.length === 0);
} catch (error) {
  process.exitCode = 1;
  await mkdir("test-results", { recursive: true });
  if (page)
    await page
      .screenshot({ path: "test-results/fallo.png", fullPage: true })
      .catch(() => {});
  console.error(
    `Prueba detenida después de: ${evidence.at(-1)?.prueba || "inicio"}. Revisa test-results/fallo.png. No se imprimen entradas privadas.`,
  );
  console.error(`${error.name}: ${error.message.split("\n")[0]}`);
} finally {
  await mkdir("test-results", { recursive: true });
  await writeFile(
    "test-results/resultados.json",
    JSON.stringify(evidence, null, 2),
  );
  if (browser) await browser.close();
  // Detiene solo el auxiliar propio. Conserva contenedor, base y volúmenes para inspección.
  try {
    docker("stop", inspector);
  } catch {}
  console.log(
    `${evidence.length} verificaciones web completadas. Evidencia sin secretos en test-results/.`,
  );
}
