# SIS / espacios — Frontend de portafolio

Interfaz en español sobre el backend académico de `asignacion-4` (`716d010`). Se desarrolla en `codex/frontend-portafolio`, en un worktree independiente. No reemplaza la rama `frontend` anterior ni modifica las entregas académicas. Esta rama amplía ahora el backend con administración de espacios y consulta global de reservas; consulta [la ampliación y actualización segura](AMPLIACION.md). Los archivos de esta propuesta todavía deben revisarse y versionarse antes de que otro clon pueda obtenerlos.

## Requisitos

- Windows PowerShell 5.1 o posterior, Git y Node.js **22.12 o posterior** (se verificó con Node 24).
- Para el backend: Docker Desktop con contenedores Linux; alternativamente .NET 10 y SQL Server/LocalDB según el [README del backend](../README.md).
- Para navegador automatizado: Chromium de Playwright (`npx playwright install chromium`, desde `frontend`).

## Inicio con Docker, sin Node instalado en el host

Desde la raíz de esta rama, prepara una configuración nueva; no sobrescribas un `.env` que ya tengas:

```powershell
if (Test-Path .env) { throw 'Ya existe .env; conserva tu configuración y revisa el entorno elegido.' }
Copy-Item .env.example .env
$env:APP_PORT = '15201'
$env:FRONTEND_PORT = '5178'
docker compose -p sis-portfolio -f docker-compose.yml -f docker-compose.frontend.yml up -d --build
```

Abre **http://localhost:5178**. Swagger del backend: **http://localhost:15201/swagger**. SQL y SMTP solo se comunican dentro de Docker. La interfaz local de Mailpit está en **http://localhost:8025**; puedes cambiar el puerto con `MAILPIT_HTTP_PORT`. El nombre de proyecto `sis-portfolio` crea volúmenes diferentes a los del proyecto académico; no reutilices el nombre de otro entorno. Si necesitas otra subred, incorpora `-f docker-compose.red-pruebas.yml` y establece `DOCKER_TEST_SUBNET` con una subred libre, igual en todos los comandos.

El overlay añade exclusivamente `web` (Nginx + compilación de React). No modifica la configuración académica. Nginx sirve la SPA y reenvía `/api` a `http://api:8080`, evitando CORS. Las credenciales y WeatherAPI siguen exclusivamente en el backend. Los puertos publicados se limitan a loopback; esta configuración es de demostración local, no un despliegue público con TLS.

Detener conservando los datos:

```powershell
docker compose -p sis-portfolio -f docker-compose.yml -f docker-compose.frontend.yml down
```

Para reiniciar usa el mismo proyecto, variables y archivos Compose. No añadas `-v`.

## Desarrollo con Vite

Desde la raíz, inicia primero el backend como se documenta arriba (puedes omitir el overlay web si usarás Vite). En otra terminal:

```powershell
Set-Location frontend
npm ci
$env:API_PROXY_TARGET = 'http://127.0.0.1:15201'
npm run dev
```

Abre **http://127.0.0.1:5173**. Para el backend local de Visual Studio usa `API_PROXY_TARGET=http://127.0.0.1:5054`, configura una base independiente en las variables del proceso y sigue la sección de desarrollo local del README principal. No se ha reutilizado ni modificado ninguna base LocalDB para esta implementación.

| Variable            | Uso                                                                 | Valor predeterminado    |
| ------------------- | ------------------------------------------------------------------- | ----------------------- |
| `VITE_API_BASE_URL` | Prefijo público de la API, incluido en el bundle                    | `/api`                  |
| `API_PROXY_TARGET`  | Destino de `/api` en Vite dev/preview; no se incorpora al navegador | `http://127.0.0.1:5054` |
| `API_UPSTREAM`      | Destino interno de Nginx en Docker                                  | `http://api:8080`       |
| `MAILPIT_HTTP_PORT` | Puerto HTTP loopback de Mailpit (sin publicar SMTP)                 | `8025`                  |
| `FRONTEND_PORT`     | Puerto loopback del contenedor web                                  | `5173`                  |

El ejemplo público está en [`.env.example`](.env.example). No pongas secretos en variables `VITE_`: son visibles al usuario. No hace falta crear un archivo de configuración privado para Vite si utilizas variables de proceso.

## Primera cuenta y correo

1. En el panel, abre **Registro**, crea una cuenta ficticia y espera su correo en Mailpit.
2. Desde la raíz, abre **http://localhost:8025** para consultar los mensajes. Mailpit es una herramienta local de pruebas, no un proveedor de producción. Como alternativa se conserva el inspector existente:

   ```powershell
   docker compose -p sis-portfolio -f docker-compose.yml -f docker-compose.frontend.yml run --rm --no-deps mail-inspector -sS http://mailpit:8025/api/v1/messages
   ```

   Para leer el mensaje utiliza `/api/v1/message/IDENTIFICADOR` en el mismo comando. Su contenido contiene un enlace/código sensible: consúltalo localmente, no lo publiques ni lo guardes en capturas compartidas.

3. Copia el enlace recibido en **Activar cuenta**, o abre el enlace legítimo del backend. El panel extrae sus parámetros y los envía exclusivamente a la API configurada; no visita el origen de una URL pegada.
4. Para preparar el primer Administrador, ejecuta desde la raíz, sustituyendo solo el correo por tu cuenta ya activada:

   ```powershell
   docker compose -p sis-portfolio -f docker-compose.yml -f docker-compose.frontend.yml exec -T api dotnet SISReservas.Api.dll --administrador-inicial admin@evaluacion.test.invalid
   ```

   Este comando existente rechaza ejecutarse si ya hay un Administrador y crea una cancha si no hay espacios. Inicia sesión después del aprovisionamiento.

5. Para recuperación utiliza **Recuperar acceso**, recibe el código por Mailpit y úsalo en **Restablecer contraseña**. El Administrador puede iniciar el mismo flujo desde Usuarios; no puede establecer arbitrariamente una contraseña.

## Módulos y alcance real

| Pantalla       | Operaciones reales                                                                                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Resumen        | Métricas por rol, solicitudes por estado y últimos siete días UTC; agenda personal y actividad/notificaciones                                                                  |
| Espacios       | Catálogo paginado, detalles, búsqueda/tipo/estado; alta, edición y activación administrativa; disponibilidad y recomendación exterior para canchas                             |
| Reservas       | Calendario con teclado, agenda propia y consulta global administrativa paginada; filtros por propietario/espacio/estado/fechas, detalles, creación, confirmación y cancelación |
| Permisos       | Solicitar ConsultarUsuarios/ReservarEspacios, historial propio, pendientes administrativos y aprobar/rechazar con motivo                                                       |
| Documentos     | Archivo multipart `archivo`, arrastrar/seleccionar, validación vacío/10 MB, listar, descargar y eliminar lógicamente                                                           |
| Usuarios       | Directorio restringido para Estándar con permiso; Administrador cambia rol, activa/desactiva e inicia recuperación                                                             |
| Notificaciones | Bandeja, marcar como leída y preferencia de correo; el canal interno permanece activo                                                                                          |
| Reportes       | Solicitudes y reservas/horas, filtros temporales, gráficos y desglose; alcance global o propio según rol                                                                       |
| Auditoría      | Solo Administrador: actor, entidad, fechas, tamaño/página y comparación anterior/nuevo; solo lectura                                                                           |
| Correos        | Solo Administrador: estados, intentos, fechas y último error; filtros sobre la página cargada, sin cuerpos/códigos                                                             |
| Mi cuenta      | Perfil y cambio de contraseña con revocación de sesiones                                                                                                                       |

Limitaciones deliberadas del contrato académico:

- La ampliación agrega `/api/espacios` para administración y consulta. No se elimina físicamente ningún espacio. Las ediciones usan una versión y las desactivaciones con reservas activas por finalizar se rechazan con 409.
- `/reservas/mine` sigue siendo personal incluso para Administrador. La nueva consulta `GET /api/reservas` es exclusivamente administrativa. Su calendario muestra hasta 50 reservas por página dentro del rango; se puede paginar sin descargar todo el historial. Se conserva la gestión por ID como alternativa.
- Completar reservas es una operación interna sin endpoint público; no se expone ni se afirma que exista un programador automático.
- WeatherAPI devuelve disponibilidad y recomendación/motivo, no temperatura ni un pronóstico completo. Sin clave del backend la consulta responde con error controlado; el resto del panel sigue disponible. No se ha usado una clave privada para este desarrollo.
- La API no restringe extensiones de documentos. La comprobación de tamaño/MIME no equivale a análisis antivirus.
- Sesiones Session Bearer opacas, sin JWT. Token solo en memoria: recargar cierra la sesión local. Un HTTP 401 revocado devuelve al acceso; no se inventa una caducidad temporal ausente en el backend.

## Arquitectura y decisiones

```text
frontend/
  src/app/          sesión, tema y consultas por usuario
  src/components/   navegación, tablas, diálogos, mensajes y gráficos
  src/lib/          cliente HTTP tipado, fechas, DTO y diferencias de auditoría
  src/pages/        módulos por ruta, cargados de forma diferida
  src/test/         configuración de pruebas de componentes
  tests/            recorridos Playwright con API/SQL/Mailpit reales
  nginx/            proxy de mismo origen y rutas SPA
```

React + TypeScript + Vite, React Router, TanStack Query, Tailwind y tokens CSS semánticos, Lucide, Recharts e Inter autoalojada. Se usan componentes pequeños y `<dialog>` nativo con foco/modalidad/teclado en lugar de añadir otra biblioteca de componentes. Motion no era necesario: las transiciones CSS respetan `prefers-reduced-motion`. Prettier mantiene el código legible. Se reaprovecharon los patrones de sesión en memoria y fechas del frontend previo, no sus cambios de backend.

Solo `sisreservas.theme` se guarda en localStorage (`dark`, `light`, `system`); el valor predeterminado es oscuro. El arranque aplica el tema antes de pintar. No se guarda sesión en localStorage, sessionStorage ni archivos de estado del navegador. Las consultas se separan por usuario y se cancelan/limpian al salir. La autorización definitiva es siempre del servidor.

Los instantes se muestran en `America/Santo_Domingo`; los datetime-local se convierten mediante `date-fns-tz`, sin sumar/restar horas manualmente. Los filtros de reportes/auditoría son días UTC, claramente rotulados. El último día se incluye completo; los intervalos enviados al reporte son `[inicio, fin)`.

## Compilación y pruebas

Desde `frontend`:

```powershell
npm ci
npm run typecheck
npm test
npm run build
npm run preview
```

Preview: http://127.0.0.1:4173; también respeta `API_PROXY_TARGET`. El build queda en `dist` (no versionado). `npm run format:check` verifica el formato.

Las pruebas Vitest comprueban fechas cercanas a medianoche, días inválidos, intervalos, errores HTTP/red, Session Bearer, 204/401, nombres de descarga, comparación de auditoría, prevención de duplicados, diálogos y tema. Sus dobles de red son exclusivamente pruebas unitarias.

### E2E real y aislado (Windows)

El procedimiento vigente está en [Ampliación: reproducción de pruebas aisladas](AMPLIACION.md#reproducción-de-pruebas-aisladas). Utiliza `portfolio-ampliacion-20261201`, API 15211, frontend 5188, Mailpit 18035 y una subred independiente. **No utiliza el entorno personal `sis-portfolio` ni sus puertos 15201/5178.**

Incluye los comandos exactos para arrancar los servicios, ejecutar 11 recorridos Playwright, el probe SQL de atomicidad/concurrencia y los verificadores completos normal/CoreOnly. Las cuentas son sintéticas y los servicios de negocio reales. Las capturas/resultados locales se ignoran en Git y no se graban trazas con credenciales.

Regresión del backend, desde la raíz:

```powershell
dotnet build SISReservasEspacios.slnx
dotnet test SISReservasEspacios.slnx
```

## Ampliación y resultados actuales

La gestión de espacios, la consulta global, la migración nueva, los escenarios SQL y el procedimiento exacto de actualización se documentan en [AMPLIACION.md](AMPLIACION.md). La evidencia de la primera versión del frontend se conserva separada de la ampliación.

## Límites de la verificación

Los resultados reales y las capturas de esta ejecución se resumen en [verificación](VERIFICACION.md). No se certifica entrega a buzones externos, infraestructura pública, pruebas de carga o auditoría profesional completa de accesibilidad. Las etiquetas académicas no se modificaron. Los cambios del backend de esta rama fueron autorizados para la ampliación; las instrucciones de actualización del entorno personal requieren una aprobación separada antes de ejecutarse.
