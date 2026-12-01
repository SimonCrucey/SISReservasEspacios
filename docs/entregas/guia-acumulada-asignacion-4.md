> Guía histórica, conservada sin actualizar sus resultados ni referencias. Para ejecutar la versión actual consulte el README de la raíz.

# SISReservasEspacios

Sistema académico de reservas de salones, canchas y equipos de **Programación III · TDS-007 · ITLA · 2026-C-3**. Integra Control de acceso, Gestión de permisos, Reservas, Documentos, planificación exterior, Notificaciones y Reportes.

El objetivo es ejecutar y evaluar el backend con Docker Compose, sin instalar .NET ni SQL Server en el host. Swagger es la interfaz de evaluación; no se requiere frontend.

**Versión de esta guía.** Asignación 4 en preparación sobre `asignacion-4-tree`, basada en `asignacion-3` publicada (`5a73130`). Todavía no existe una etiqueta de entrega `asignacion-4` creada por esta implementación. Para revisar localmente usa este worktree; el checkout remoto siguiente solo corresponde después de publicar la entrega. Las secciones de revisión y consolidación de Asignación 3 se conservan como cronología histórica.

## Funcionalidades principales

- Registro con activación por correo, sesiones Bearer, roles, bloqueo temporal y recuperación de contraseñas.
- Solicitudes de permisos con aprobación/rechazo y concesión efectiva.
- Reservas con disponibilidad, autorización, prevención de solapamientos y máquina de estados.
- Documentos con subida, listado, descarga autorizada y eliminación lógica.
- Planificación exterior mediante WeatherAPI.
- Bandejas de notificaciones propias, preferencias y correo en cola con reintentos.
- Reportes agregados de solicitudes y reservas, filtrados por usuario y periodo.

## Stack y estructura

C# y ASP.NET Core **.NET 10**, EF Core SQL Server **10.0.12**, SQL Server **2022**, Swagger/Swashbuckle, Docker Compose, SMTP/Mailpit y xUnit **2.9.3**. Las versiones de paquetes están en [API](../../backend/SISReservas.Api/SISReservas.Api.csproj) y [pruebas](../../tests/SISReservas.Api.Tests/SISReservas.Api.Tests.csproj).

```text
backend/SISReservas.Api/
  Controllers/     HTTP y autorización
  DTOs/            Contratos de entrada/salida
  Services/        Acceso, Correo, Permisos, Reservas, Documentos, Notificaciones, Reportes
  Models/          Entidades y enums
  Data/            DbContext y arranque SQL
  Migrations/      Ocho migraciones, diseñadores y snapshot EF
  Security/        Sesiones y credenciales
  Serialization/   Convención JSON de instantes UTC
  Properties/      Perfiles de ejecución
tests/
  SISReservas.Api.Tests/   Suite xUnit
  integracion/            Validación HTTP/SQL/SMTP aislada
docs/                     Criterios, evidencias y entregas anteriores
```

Las transiciones de Reservas se definen en `TransicionesReserva`. SQL conserva los metadatos de documentos; sus archivos se guardan en disco.

## Requisitos previos

| Camino | Requisitos en el host |
| --- | --- |
| Aplicación con Docker | Git, Docker Desktop iniciado en modo contenedores Linux y Docker Compose v2; conexión para descargar imágenes y restaurar paquetes en el primer build. SQL Server requiere arquitectura compatible con su imagen x86-64 y recursos disponibles. |
| Suite xUnit | .NET SDK 10 y acceso a NuGet para restaurar paquetes; no requiere API, SQL Server ni Docker iniciados. Las pruebas SMTP de loopback necesitan puertos locales disponibles. |
| Integración completa | Windows PowerShell 5.1 o posterior, Git y Docker Desktop con Compose v2, espacio, memoria y subredes disponibles para un proyecto aislado. No necesita .NET instalado en el host en modo Docker. |
| Desarrollo sin contenedores para API/SQL | .NET SDK 10, SQL Server o LocalDB instalado y una instancia SMTP accesible para los flujos de correo. Véase [Desarrollo local](#desarrollo-local-con-visual-studio-y-localdb). |

No se requieren Node.js, React ni una instalación local de EF CLI para el arranque Docker. No hay cuentas preconfiguradas con contraseñas compartidas.

## Inicio rápido con Docker

**Directorio:** ejecuta el clon desde una carpeta donde puedas crear el repositorio. Después, todos los comandos de esta guía parten de la **raíz `SISReservasEspacios`**, salvo indicación expresa.

```powershell
git clone https://github.com/SimonCrucey/SISReservasEspacios.git
cd SISReservasEspacios
```

**Procedimiento oficial del profesor:** después de publicarse la etiqueta definitiva de Asignación 4, selecciona la versión evaluable desde el clon de GitHub:

```powershell
git checkout asignacion-4
git rev-parse HEAD
```

Compara el hash con el comunicado para la entrega. Antes de publicar Asignación 4, usa el worktree local de la rama `asignacion-4-tree`; no evalúes esta implementación mediante una etiqueta anterior. No necesitas publicar ramas de trabajo.

En un clon nuevo de la versión correcta:

```powershell
Copy-Item .env.example .env
docker compose up --build
```

No sobrescribas un `.env` privado existente. Los valores de demostración están en `.env.example`; no es necesaria una clave WeatherAPI para arrancar los demás módulos. Deja esta terminal abierta. En otra PowerShell situada en la misma raíz:

```powershell
docker compose ps
docker compose logs --tail=50 api
```

Espera SQL healthy y la API en ejecución. Abre **http://localhost:5054/swagger**; el documento de contratos es **http://localhost:5054/swagger/v1/swagger.json**. El sitio raíz `/` no es un endpoint de salud y puede devolver 404.

| Servicio | Puerto dentro de Docker | Puerto del host en Compose principal |
| --- | --- | --- |
| `api` | HTTP 8080 | `127.0.0.1:5054`, configurable con `APP_PORT` |
| `sqlserver` | SQL 1433 | Ninguno |
| `mailpit` | SMTP 1025, HTTP 8025 | Ninguno |
| `mail-inspector` | Cliente curl bajo demanda | Ninguno; no arranca con el up normal |

La red interna usa los nombres `sqlserver` y `mailpit`. Desde el navegador del host solo se publica la API. Swagger está habilitado por `Development`; esta composición es para evaluación local, no un despliegue público.

**Apagado y reinicio**, desde la misma raíz:

```powershell
docker compose down
docker compose up --build
```

No añadas `-v`. Se conservan los volúmenes; Mailpit no conserva su buzón tras recrear el contenedor. Para arrancar en segundo plano puede usarse `docker compose up -d --build`.

## Variables de entorno

[.env.example](../../.env.example) es la plantilla pública; `.env` es privado, está ignorado por Git y excluido del contexto Docker. No incluyas contraseñas, tokens, claves ni correos privados en commits o capturas. Las variables exportadas en PowerShell tienen prioridad sobre `.env` al interpolar Compose: evita valores heredados de otras pruebas.

| Variable de la plantilla | Uso |
| --- | --- |
| `MSSQL_SA_PASSWORD` | Contraseña de la instalación SQL. El valor de la plantilla es público, únicamente para demostración local; usa uno privado en entornos compartidos. |
| `APP_PORT` | Puerto del host para API y origen de enlaces; predeterminado 5054. |
| `EmailDispatcher__Enabled` | `true` activa el despacho de la cola; `false` deja mensajes pendientes. |
| `SMTP_HOST` / `SMTP_PORT` | En Compose: `mailpit` / `1025`. |
| `SMTP_FROM` | Remitente del mensaje. |
| `SMTP_ENABLE_SSL` / `SMTP_USE_AUTH` | STARTTLS y autenticación; ambos `false` con Mailpit local. |
| `SMTP_USERNAME` / `SMTP_PASSWORD` | Solo si el servidor requiere autenticación; mantener privados. |
| `WEATHER_API_KEY` | Clave personal para una consulta real a WeatherAPI; puede quedar vacía para evaluar los demás módulos. |
| `WEATHER_LOCATION` | Ubicación del recinto; la plantilla usa coordenadas de Santo Domingo. |

Compose fija además `ConnectionStrings__DefaultConnection` hacia `sqlserver,1433` y el catálogo `SISReservasEspacios`; `Database__ApplyMigrations=true`; `AppBaseUrl=http://localhost:APP_PORT` y `Documentos__Directorio=/app/data/documentos`.

Después de editar variables de la API en `.env`, incluida `WEATHER_API_KEY`, desde la raíz:

```powershell
docker compose up -d --force-recreate api
```

Cambiar `MSSQL_SA_PASSWORD` en la plantilla/entorno **no cambia la contraseña de un SQL Server ya inicializado**. Conserva la correspondiente al volumen existente. No intentes solucionar diferencias de credenciales borrando los datos.

`Database__StartupTimeoutSeconds` es una opción del proceso .NET (120 s por defecto, rango 1–300). El Compose principal no la reenvía desde `.env`; añadirla allí por sí solo no cambia el timeout. En desarrollo local puede establecerse en las variables del proceso.

## SQL Server y migraciones

La API aplica automáticamente las migraciones pendientes **antes de atender HTTP** cuando `Database:ApplyMigrations` está habilitado. No necesitas ejecutar `dotnet ef database update` para Compose.

El healthcheck comprueba `master`; el catálogo de la aplicación puede seguir recuperándose. `DatabaseStartup` espera estado y acceso efectivo, con plazo total acotado y un bloqueo de sesión en `master` que serializa creación y migración entre instancias. Conserva el bloqueo propio de EF y no utiliza `EnsureCreated`. Requiere acceso a `master` y permisos de migración. Credenciales rechazadas en master, catálogo offline y errores conocidos de permisos/esquema fallan explícitamente. Un acceso al catálogo todavía indisponible tras autenticar en master se espera hasta el límite.

Las ocho migraciones versionadas en [Migrations](../../backend/SISReservas.Api/Migrations) se aplican en este orden:

| Identificador | Alcance |
| --- | --- |
| `20261004141300_InitialAccessControl` | Usuarios, tokens de acceso y cola de correos. |
| `20261004152153_AddSessions` | Sesiones. |
| `20261019220956_AgregarGestionPermisos` | Solicitudes y permisos concedidos. |
| `20261101193103_AgregarEspaciosYReservas` | Espacios, reservas, relaciones e índices. |
| `20261109203709_AgregarDocumentos` | Metadatos de documentos. |
| `20261122190020_AgregarNotificaciones` | Notificaciones y preferencia de correo del usuario. |
| `20261122190414_AmpliarColaCorreos` | Intentos, error, reclamo temporal e índices de la cola. |
| `20261128191946_AgregarHistorialAuditoria` | Historial, origen de recuperación, fecha de credencial y concurrencia |

También están sus archivos Designer y el snapshot de EF; no deben editarse para reparar una base. Para consultar el historial, desde la raíz y sin exponer SQL al host:

```powershell
docker compose --% exec -T sqlserver sh -c "SQLCMDPASSWORD=$MSSQL_SA_PASSWORD; export SQLCMDPASSWORD; exec /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -C -b -d SISReservasEspacios -Q 'SELECT MigrationId FROM __EFMigrationsHistory ORDER BY MigrationId;'"
```

En Windows PowerShell, `--%` evita expandir la variable antes de llegar al shell
del contenedor; la contraseña permanece en su entorno y no se imprime. La
consulta se pasa con `-Q`, sin tubería SQL por stdin: así no depende del BOM de
la consola observado en PowerShell 5.1 y no requiere cambiar su codificación.

En esta versión se esperan ocho identificadores: las siete migraciones históricas y `20261128191946_AgregarHistorialAuditoria`. No apliques estas comprobaciones contra bases ajenas. `docker-compose.dev.yml` es opcional y publica SQL en `127.0.0.1:14333`; **no es necesario para evaluar** ni se carga automáticamente. Si un operador necesita esa inspección local, debe usar explícitamente ambos archivos:

```powershell
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

Al administrar esa variante, conserva los mismos argumentos `-f` y el mismo proyecto. No cambies credenciales ni archivos de migración para eludir un error de esquema.

## SMTP y Mailpit

Compose incluye Mailpit como destino de pruebas, sin autenticación, sin STARTTLS y sin puerto publicado al host. El despachador está registrado como servicio hospedado y habilitado por la plantilla. No hace falta un proveedor de correo externo para activar cuentas o recuperar contraseñas.

Desde la raíz, lista los mensajes y consulta uno por ID:

```powershell
docker compose run --rm --no-deps mail-inspector -fsS http://mailpit:8025/api/v1/messages
$mensajeId = Read-Host 'ID del mensaje nuevo mostrado en la lista'
docker compose run --rm --no-deps mail-inspector -fsS "http://mailpit:8025/api/v1/message/$mensajeId"
```

El servicio explícito activa su perfil `inspeccion-correo` para esa ejecución y `--rm` elimina el contenedor auxiliar al terminar. No se crea un puerto público adicional. Revisa `Text` del mensaje; contiene el enlace de activación o el código de recuperación.

Usa cuentas ficticias y mantén la salida en una terminal privada: contiene credenciales de un solo uso. **Pendiente** significa encolado; **Enviado** significa aceptación SMTP; observar el mensaje en Mailpit acredita recepción SMTP local, no entrega a un buzón externo. El despachador espera diez segundos entre ciclos; una fila en cola por sí sola no demuestra recepción.

Habilitarlo procesa también correos antiguos pendientes del catálogo conectado. En pruebas utiliza un proyecto/base nuevos y un SMTP de captura; no dirijas una cola de datos reales a un destino de prueba. Los controles de reintento y el modo CLI están en [Cola de correo](#cola-de-correo-y-reintentos).

## Autenticación, usuarios y roles

Prepara dos cuentas ficticias distintas, Administrador y Estándar. Todas nacen Estándar; **no hay contraseña administrativa inicial**. Registra y activa ambas, promueve únicamente la cuenta elegida con el comando de operador indicado abajo y vuelve a iniciar sesión. En Swagger cambia el token en Authorize según el actor de cada operación.

### Registro, activación y sesión

En Swagger:

1. Ejecuta `POST /api/auth/register` con `nombre`, `email` y `password`. La contraseña requiere al menos ocho caracteres, letras y números. La cuenta nace Estándar e inactiva.
2. Consulta el mensaje capturado en Mailpit y abre el enlace recibido de activación. Se consume una sola vez.
3. Ejecuta `POST /api/auth/login` con `email` y `password`.
4. Copia `sessionToken` en **Authorize**. Swagger usa el esquema Bearer. Para otros clientes, envía `Authorization: Bearer TOKEN`.
5. Consulta `GET /api/auth/me` y cierra con `POST /api/auth/logout`. La sesión revocada recibe 401 al reutilizarse.

Un HTTP 200 sin `sessionToken` en login puede indicar una cuenta inactiva o bloqueada. Para reenviar activación usa `POST /api/auth/resend-activation` con el correo como string JSON, por ejemplo `"persona@evaluacion.test.invalid"`. El reenvío invalida los enlaces anteriores.

### Primer Administrador

Registra y activa primero la cuenta. El operador de Docker puede promoverla con:

```powershell
docker compose exec -T api dotnet SISReservas.Api.dll --administrador-inicial admin@evaluacion.test.invalid
```

Sustituye el correo por el de la cuenta activada. El comando rechaza ejecutarse si ya existe un Administrador, revoca las sesiones previas y crea una cancha de evaluación si no hay espacios. Inicia sesión de nuevo y comprueba el rol en `/api/auth/me`.

### Recuperación y cambio de contraseña

- `POST /api/passwords/recovery` con `{"email":"persona@evaluacion.test.invalid"}` devuelve una respuesta genérica y encola el mensaje si corresponde.
- Lee el código recibido y ejecuta `POST /api/passwords/reset` con `token` y `nuevaPassword`. El código dura 30 minutos y se consume una sola vez.
- Con sesión, `POST /api/passwords/change` recibe `passwordActual` y `nuevaPassword`.
- Un Administrador puede solicitar `POST /api/passwords/{id}/force-reset`. El destinatario completa el restablecimiento mediante el correo.

### Gestión de usuarios

| Operación | Endpoint | Acceso |
| --- | --- | --- |
| Listar usuarios | `GET /api/users` | Administrador o Estándar con ConsultarUsuarios. Este último recibe solo id y nombre. |
| Cambiar rol | `PUT /api/users/{id}/role` con `{"rol":1}` o `{"rol":2}` | Administrador. 1=Administrador, 2=Estándar. |
| Desactivar/reactivar | `POST /api/users/{id}/deactivate` y `/activate` | Administrador. |

Cambiar rol o desactivar revoca las sesiones del destinatario. El Administrador no puede quitarse su propio rol ni desactivarse. Cinco intentos de login fallidos bloquean la cuenta durante 15 minutos.

### Gestión de permisos

Un Estándar solicita permisos con `POST /api/permission-requests`. Los valores solicitables son `3` (ConsultarUsuarios) y `4` (ReservarEspacios).

- Consultar las propias con `GET /api/permission-requests/mine`.
- El Administrador consulta `GET /api/permission-requests/pending`.
- Aprobar con `POST /api/permission-requests/{id}/approve`.
- Rechazar con `POST /api/permission-requests/{id}/reject` y `{"motivoRechazo":"Motivo"}`.

La aprobación concede el permiso. Una segunda resolución o una transición inválida recibe 409. La resolución propia está prohibida. La guía detallada de RF-GP-01 a 07 se conserva en la documentación histórica.

Para solicitar ReservarEspacios, el cuerpo es `{"permiso":4}`. Conserva el `id` devuelto para aprobar/rechazar desde la otra cuenta. Un Estándar no debe resolver solicitudes; comprueba HTTP 403 en `GET /api/permission-requests/pending`. Usa Swagger para completar los cuerpos según sus contratos reales.

## Reservas, documentos y WeatherAPI

Estas funcionalidades de prácticas anteriores se conservan y permiten provocar los eventos de Práctica 5. El comando de primer Administrador crea una cancha solo si no existen espacios; no hay un endpoint de administración de espacios en esta versión.

### Reservas y disponibilidad

Todas las operaciones HTTP requieren sesión y rol válido.

| Operación | Endpoint y datos |
| --- | --- |
| Espacios activos | `GET /api/reservas/espacios` |
| Disponibilidad | `GET /api/reservas/espacios/{id}/disponibilidad?inicio=...&fin=...` |
| Crear | `POST /api/reservas` con `espacioId`, `fechaInicio` y `fechaFin` |
| Reservas propias | `GET /api/reservas/mine` |
| Confirmar | `POST /api/reservas/{id}/confirmar`, Administrador |
| Cancelar | `POST /api/reservas/{id}/cancelar`, propietario o Administrador |

Desde la raíz, genera un cuerpo con un intervalo futuro UTC y pégalo en Swagger.
Sustituye `1` por el ID de un espacio activo del listado:

```powershell
$inicioReserva = [DateTime]::UtcNow.AddDays(1)
@{
    espacioId = 1
    fechaInicio = $inicioReserva.ToString('o')
    fechaFin = $inicioReserva.AddHours(1).ToString('o')
} | ConvertTo-Json
```

El Estándar necesita ReservarEspacios aprobado para crear. Las fechas deben ser coherentes y el inicio anterior al fin. Las reservas Pendientes y Confirmadas bloquean los intervalos solapados. Los horarios adyacentes son válidos.

Los instantes de correos (creación, envío e intento), notificaciones, permisos,
reservas y límites de reportes se devuelven en ISO 8601 con UTC explícito (`Z`).
SQL Server `datetime2` conserva los valores UTC pero no su identificador de zona;
la serialización identifica esos valores sin desplazar sus ticks ni actualizar
registros. Las fechas de calendario `DateOnly` y los contratos `DateTimeOffset`
conservan su formato. Las entradas sin zona no se reinterpretan como UTC:
siguen sujetas a las validaciones existentes. El cliente decide la zona de
presentación; no debe sumar o restar horas manualmente.

### Máquina de estados

Pendiente permite Confirmada o Cancelada. Confirmada permite Completada o Cancelada. Cancelada y Completada son terminales. Completar es una operación interna posterior al fin del intervalo y carece de endpoint público. Una transición inválida rechaza el cambio y conserva el estado.

Consulta las tablas, condiciones y cobertura de pruebas en [máquina de estados](../../docs/maquina-de-estados.md).

### Documentos

| Operación | Endpoint | Resultado |
| --- | --- | --- |
| Subir | `POST /api/documentos`, multipart con campo `archivo` | 201 con nombre, MIME, tamaño, fecha y propietario. Límite de 10 MiB. |
| Listar | `GET /api/documentos` | Estándar ve los propios y Administrador todos los vigentes. |
| Descargar | `GET /api/documentos/{id}/descargar` | Propietario o Administrador. |
| Eliminar lógicamente | `DELETE /api/documentos/{id}` | 204, conserva registro y archivo físico. |

Los eliminados dejan de aparecer y descargarse. La descarga o eliminación ajena devuelve 404. Archivos vacíos o ausentes se rechazan de forma controlada. Un formato distinto de multipart puede devolver 415. Las autorizaciones se comprueban en el servidor.

### Planificación exterior con WeatherAPI

Obtén una clave propia en [WeatherAPI](https://www.weatherapi.com/) y configura `WEATHER_API_KEY` en el `.env` privado. Ajusta `WEATHER_LOCATION` al recinto y recrea la API:

```powershell
docker compose up -d --force-recreate api
```

Con sesión, consulta `GET /api/reservas/espacios/{id}/planificacion-exterior?inicio=...&fin=...` para una cancha exterior. La operación combina disponibilidad con el pronóstico horario de tres días y exige cobertura completa del intervalo. Recomienda el horario cuando la lluvia prevista es inferior al 60 % y el viento inferior a 40 km/h. Son umbrales académicos de demostración. La clasificación de canchas cubiertas se decide al seleccionar el espacio, ya que el modelo no la almacena.

Ejemplo comprobado mediante proveedor simulado:

```json
{"espacioId":1,"disponible":true,"recomendado":true,"motivo":"Cancha disponible y condiciones favorables."}
```

También se comprobó una consulta real del endpoint en Docker con una clave autorizada. Las pruebas simuladas cubren éxito, lluvia, clave ausente o rechazada, HTTP 503, timeout y datos incompletos. La ausencia de clave o fallo del proveedor produce HTTP 503 controlado y las demás operaciones siguen disponibles. La clave se obtiene del entorno y se suprimen los logs de URLs del proveedor.

## Práctica 5: notificaciones y reportes

### Notificaciones

Práctica 5 añade una bandeja persistente y reutiliza la cola SMTP existente.
Todas las rutas requieren una sesión Bearer válida. Los Administradores destinatarios
de solicitudes nuevas son los activos, según los criterios de esta entrega.

| Evento | Cómo provocarlo en Swagger | Destinatario |
| --- | --- | --- |
| Solicitud creada | Estándar: POST `/api/permission-requests` con `{"permiso":4}` o 3 | Todos los Administradores activos |
| Solicitud aprobada | Otro Administrador: POST `/api/permission-requests/{id}/approve` | Solicitante, indicando aprobación y permiso aplicado |
| Solicitud rechazada | Administrador: POST `/api/permission-requests/{id}/reject` con `{"motivoRechazo":"Motivo de prueba"}` | Solicitante, con motivo |
| Reserva confirmada | Crear reserva con permiso aprobado y luego Administrador: POST `/api/reservas/{id}/confirmar` | Propietario de la reserva |

Una operación rechazada no genera notificaciones. El negocio, la bandeja y su
correo se guardan juntos. El correo opcional está habilitado inicialmente.

| Operación propia | Petición |
| --- | --- |
| Bandeja y contador de no leídas | GET `/api/notificaciones` |
| Marcar leída | PATCH `/api/notificaciones/{id}/leida`, sin cuerpo |
| Consultar preferencia | GET `/api/notificaciones/preferencias` |
| Cambiar preferencia | PUT `/api/notificaciones/preferencias` con `{"correoHabilitado":false}` o true |

La bandeja devuelve `noLeidas` y `notificaciones`, con `leidaEn=null` para las
nuevas. Marcar una propia devuelve 204 y repetir conserva su fecha. Una ajena
o inexistente devuelve 404. El usuario no puede elegir otro propietario.
Al desactivar correo, los eventos posteriores conservan la interna y no encolan
su correo. No retira correos ya encolados. Activación y recuperación siguen
encolando sus mensajes indispensables, independientemente de esta preferencia.

#### Cola de correo y reintentos

El servicio hospedado envía en segundo plano, en lotes de hasta 20, y espera
diez segundos después de cada ciclo. Cada envío tiene timeout de 20 segundos.
**Máximo de tres intentos totales por mensaje**. Después queda Fallido y no se
reintenta automáticamente. Los estados JSON son Pendiente=1, Enviado=2 y Fallido=3.

El Administrador consulta GET `/api/correos?pagina=1` (100 por página), con
`total`, `pagina` y `correos`. Incluye identificador, destinatario, estado,
intentos, creación, último intento, envío y último error sanitizado. Excluye el
cuerpo del mensaje. Estándar recibe 403 y sin sesión 401.

También puede ejecutarse un lote independiente desde la consola del operador:

```powershell
docker compose exec -T api dotnet SISReservas.Api.dll --procesar-correos
```

Para comprobar los intentos de manera controlada en **un entorno de pruebas**:

1. En PowerShell, desactiva temporalmente el despachador de esa composición.
2. Detén Mailpit y provoca una reserva confirmada o solicitud nueva. La operación
   termina correctamente y queda el correo pendiente.
3. Ejecuta el lote anterior tres veces. Consulta la cola como Administrador y
   comprueba tres intentos, Fallido y último error. La cuarta ejecución no lo cambia.
4. Inicia Mailpit y restaura el despachador.

```powershell
$despachoAnterior = [Environment]::GetEnvironmentVariable('EmailDispatcher__Enabled', 'Process')
$env:EmailDispatcher__Enabled='false'
docker compose up -d --force-recreate api
docker compose stop mailpit
# Provocar el evento HTTP y ejecutar --procesar-correos tres veces.
# Consultar GET /api/correos desde Swagger.
docker compose start mailpit
[Environment]::SetEnvironmentVariable('EmailDispatcher__Enabled', $despachoAnterior, 'Process')
docker compose up -d --force-recreate api
```

Para comprobar ausencia de reenvío, mantén el despachador desactivado durante la
prueba, genera un evento, ejecuta el procesador y verifica el mensaje recibido
en Mailpit y el estado Enviado. Ejecútalo de nuevo y comprueba que no aparece otra
entrega del mismo evento. Restaura el despachador al terminar.

SQL Server reclama cada correo mediante UPDATE condicional y un identificador
exclusivo. El reclamo vence a los dos minutos, permitiendo recuperar trabajos
interrumpidos. Los intentos se registran antes del envío. No se comparte un
DbContext entre procesadores. Si SMTP acepta y el proceso cae antes de registrar
Enviado, al recuperar el reclamo puede repetirse la entrega. SMTP no permite
garantizar entrega exactamente una vez en esa ventana. Los correos fallidos se
conservan para consulta.

### Reportes

Ambos reportes requieren sesión. Administrador consulta información general,
Estándar únicamente la propia. Sus DTO JSON contienen grupos y totales, sin
devolver las entidades individuales.

| Reporte | Endpoint | Pregunta y fecha utilizada |
| --- | --- | --- |
| Core | GET `/api/reportes/solicitudes?inicio=...&fin=...` | ¿Cuántas solicitudes se crearon por estado en el periodo? Filtra por CreadaEn. |
| Reservas | GET `/api/reportes/reservas?inicio=...&fin=...` | ¿Qué espacios reciben más reservas y cuántas horas se reservan en cada uno? Filtra por intersección del intervalo. |

Ejemplos ilustrativos de rutas para Swagger, no comandos PowerShell. Sustituye
los rangos por UTC que incluya las solicitudes creadas y el intervalo de las
reservas de tu evaluación; las fechas siguientes no generan datos de prueba:

```text
GET /api/reportes/solicitudes?inicio=2026-11-01T00:00:00Z&fin=2026-12-01T00:00:00Z
GET /api/reportes/reservas?inicio=2026-11-01T00:00:00Z&fin=2026-12-01T00:00:00Z
```

- Rango `[inicio, fin)`, UTC obligatorio, inicio anterior al fin y máximo 3660 días.
  Un rango inválido devuelve 400.
- Solicitudes devuelve `total` y `grupos` por estado real. Pendiente=1,
  Aprobada=2, Rechazada=3 y Aplicada=4. El flujo normal de aprobación guarda
  Aplicada cuando concede el permiso; Aprobada es un paso intermedio.
- Reservas devuelve `totalReservas`, `totalHoras` y grupos por espacio/estado
  con identificador, nombre, número de reservas y horas dentro del periodo.
  Excluye Cancelada. Incluye Pendiente, Confirmada y Completada para representar
  demanda vigente o realizada. Las horas son la suma de intersecciones por reserva.
- Una reserva parcialmente solapada aporta solo las horas dentro del rango.
  Las duraciones se calculan en ticks de 100 ns y se convierten a horas.
- Los grupos de reservas se ordenan por horas, cantidad de reservas y espacio.
  Los totales resumen los grupos, no un listado de entidades.
- Sin resultados se devuelve una lista vacía y totales cero.
- Para probar el filtro, crea datos en dos periodos distintos y consulta ambos.
  Un Estándar no recibe registros ajenos ni siquiera en los totales.
- `GroupBy`, `Count` y `Sum` se ejecutan en SQL Server. Se ajusta `DateDiffSecond`
  con las diferencias de milisegundos, microsegundos y nanosegundos para conservar
  la precisión de `datetime2(7)`: cruzar un límite de segundo no redondea la duración.
  Los ticks se suman como decimal y luego se convierten a horas; el resultado
  público `double` conserva su redondeo habitual de representación binaria.
  La variante EF InMemory calcula la misma diferencia mediante `DateTime.Ticks`.

### Recorrido manual mínimo

Usa Swagger, la captura Mailpit y las dos cuentas activadas:

1. Estándar crea una solicitud `{"permiso":4}`. Administrador revisa su bandeja, contador y correo recibido.
2. Administrador aprueba la solicitud ajena. Estándar revisa la resolución y crea una reserva futura en un espacio activo; antes de aprobar el permiso, esa creación debe rechazarse.
3. Administrador confirma la reserva. Su propietario verifica interna y correo. Repetir la confirmación debe rechazarse sin notificar de nuevo.
4. Estándar marca una notificación propia leída, repite y comprueba que no cambia su fecha. Otra cuenta no puede marcarla.
5. Estándar desactiva su preferencia, solicita otro permiso válido y Administrador lo rechaza con motivo. Debe conservarse la interna sin correo opcional nuevo. Restaurar la preferencia no envía retroactivamente ese correo.
6. Administrador consulta la cola. Estándar debe recibir 403, y sin sesión 401.
7. Consulta ambos reportes con rangos UTC que contengan las solicitudes recién creadas y el intervalo de las reservas. Los ejemplos de fechas son ilustrativos: ajusta las fechas al momento de evaluación. Compara Admin global y Estándar propio, otro rango y un rango vacío.
8. Completa los seis frentes acumulados: registro/activación por cola SMTP; login/logout y 403; recuperación; permisos y transición inválida; reserva válida/prohibida; documento persistente tras down/up.

Los criterios previos están en [AGENTS.md](../../AGENTS.md) y [criterios de aceptación](../../docs/criterios-notificaciones-reportes.md). La correspondencia entre requisitos, pruebas y resultados está en [verificación de Práctica 5](../../docs/verificacion-practica-5.md).

## Pruebas automatizadas

**Desde la raíz**, con .NET SDK 10:

```powershell
dotnet restore SISReservasEspacios.slnx
dotnet build SISReservasEspacios.slnx
dotnet test SISReservasEspacios.slnx
```

El **comando único de suite** es `dotnet test SISReservasEspacios.slnx`; restaura y compila si hace falta. No levanta la API. Los proyectos de prueba usan EF InMemory y SMTP de loopback: no necesitan una base SQL, Docker, claves meteorológicas ni un SMTP externo. InMemory no sustituye las pruebas de SQL Server real.

La base histórica de Práctica 5 pasó **207 pruebas**. El cierre inicial de Asignación 3 incorporó cinco casos: una prueba de lectura concurrente, dos casos de errores controlados y dos de independencia/modelo EF. Aquella ejecución inicial pasó **212 aprobadas, 0 fallidas y 0 omitidas**, con compilación **0 errores y 0 advertencias**. Los resultados se registran en la [evidencia de Asignación 3](../../docs/evidencias/asignacion-3/resultados.json). No se atribuyen al commit histórico resultados de otra versión.

La prueba de independencia crea una copia temporal de fuentes, excluye Reservas y ejecuta piezas reales del Core con InMemory. Necesita SDK 10/NuGet; no inicia la API ni requiere SQL. Conserva su log en `Temp/SISReservas-H03-*`.

Existe una intermitencia histórica en `ConfiguracionCorreoTests`. No se ha corregido ni se declara resuelta por una ejecución aprobada. Si reaparece, conserva el nombre de prueba, error y contexto; no elimines ni deshabilites pruebas para obtener una suite verde.

## Pruebas de integración

**Desde la raíz**, con Windows PowerShell 5.1 o posterior, Git y Docker Desktop iniciado:

Usa una terminal de pruebas sin una variable de proceso `MSSQL_SA_PASSWORD`
heredada de otra instalación. El script espera la contraseña pública de la
plantilla para sus sondas de arranque; una variable heredada tendría prioridad
sobre esa plantilla y haría fallar la prueba. No imprimas su valor para revisarla.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\integracion\Validar-Practica5.ps1
```

El bypass aplica únicamente al proceso de esa ejecución, no cambia la política global. No instales PowerShell 7 para ejecutar este script.

El script versionado:

- Comprueba Docker CLI/Compose y motor; crea un snapshot temporal y un proyecto `sisp5-<id>` con volúmenes nuevos.
- Usa `.env.example`, sin leer el `.env` privado del proyecto. Incluye archivos de trabajo no ignorados; para una evaluación reproducible ejecútalo desde un clon limpio de la referencia aprobada.
- Excluye `frontend/test-results/`; en la copia temporal mantiene un inspector de correo para evitar contenedores auxiliares repetidos.
- Usa el puerto API 15094 si está disponible y selecciona otro libre si está ocupado; imprime el puerto y la carpeta de evidencia.
- Ejecuta HTTP contra SQL Server real y recepción Mailpit, errores de arranque, dos migradores concurrentes, reportes, roles, preferencias, reintentos y procesadores SMTP concurrentes.
- Repite cinco ciclos down/up con la misma base/volúmenes, verificando datos y contenido de documentos.
- Escribe `resultados.json` y, al completar el recorrido, `cobertura.json`, además de registros de diagnóstico. Un archivo de resultados parciales no significa que la suite completa pasó.
- Conserva sus recursos Docker al terminar. No detiene automáticamente los contenedores Docker ni elimina los volúmenes; la limpieza es una decisión del operador.

No es requisito ejecutar el modo opcional `-Local` ni `-ProbarWeatherReal` para esta regresión. Por defecto prueba el rechazo controlado de WeatherAPI sin clave; una consulta real al proveedor requiere una clave privada y cobertura horaria válida.

La ejecución histórica de Práctica 5 pasó **243 comprobaciones, 172 peticiones HTTP y 38 rutas/métodos**. Asignación 3 repitió esta regresión por separado: **243 aprobadas, 0 fallidas, 172 peticiones HTTP, 38 rutas/métodos, siete migraciones y cinco ciclos de persistencia**; consultar la [evidencia actual](../../docs/evidencias/asignacion-3/resultados.json). La recepción SMTP local no demuestra entrega a buzones externos. La evolución anterior permanece en [verificación de Práctica 5](../../docs/verificacion-practica-5.md).

Para detener exclusivamente una ejecución de integración, sustituye estas variables por los valores que **imprimió esa misma ejecución** y verifica su identidad antes:

```powershell
$proyectoPrueba = Read-Host 'Nombre exacto sisp5-... de esta ejecución'
$carpetaPrueba = Read-Host 'Ruta completa de evidencia de esa misma ejecución'
docker compose -p $proyectoPrueba --env-file "$carpetaPrueba/.env" -f "$carpetaPrueba/docker-compose.yml" ps
docker compose -p $proyectoPrueba --env-file "$carpetaPrueba/.env" -f "$carpetaPrueba/docker-compose.yml" stop
```

No uses comandos globales de prune ni borres volúmenes para liberar espacio. Un fallo por subredes agotadas exige revisar los proyectos temporales, sin eliminar recursos del proyecto principal.

## Persistencia de datos

| Volumen | Contenido |
| --- | --- |
| `sql-data` | Usuarios, sesiones, tokens, cola, permisos, reservas, notificaciones y metadatos de documentos. |
| `documentos-data` | Archivos físicos en `/app/data/documentos`. |

**Comprobación manual desde la raíz del proyecto evaluado:**

1. Registra/activa una cuenta, inicia sesión y sube un archivo; conserva su ID, tamaño y contenido original.
2. Consulta listado y descarga. Crea una reserva y conserva su ID; marca una notificación propia leída.
3. Ejecuta `docker compose down` y luego `docker compose up --build`, sin `-v`, conservando carpeta/proyecto Compose y credenciales SQL.
4. Inicia sesión de nuevo; consulta las reservas propias y la notificación, lista el documento y compara la descarga con el original.

La ejecución anterior verificó los cinco ciclos: API HTTP 200 y conservación de preferencias, notificación leída, cola Fallida, reporte y documento idéntico en cada uno. No se repitieron en esta fase documental.

La eliminación lógica de documentos conserva registro y archivo. El buzón Mailpit no tiene volumen persistente y puede vaciarse al recrearse; eso no implica pérdida de los datos SQL. No cambies el nombre del proyecto Compose si deseas reutilizar sus volúmenes.

## Desarrollo local con Visual Studio y LocalDB

Este camino es independiente de Docker: las cuentas, sesiones y colas de LocalDB no son las del contenedor. La evaluación recomendada usa Compose. El `.env` de Compose **no se carga** al ejecutar `dotnet run`.

Requiere SDK 10, LocalDB instalado y la instancia `MSSQLLocalDB` disponible. En Visual Studio usa un IDE compatible con `net10.0`; no se presupone soporte nativo en Visual Studio 2022. Puedes usar su terminal integrada con el SDK 10 instalado. Selecciona el perfil `http` si ejecutas desde un IDE compatible; no uses el perfil Container para este camino.

**Desde la raíz, en la misma terminal PowerShell que iniciará la API**, este ejemplo elige un catálogo nuevo con identificador único y no reutiliza bases existentes:

```powershell
$baseLocal = 'SISReservas_Local_' + [guid]::NewGuid().ToString('N')
$env:ConnectionStrings__DefaultConnection = "Server=(localdb)\MSSQLLocalDB;Database=$baseLocal;Trusted_Connection=True;TrustServerCertificate=True;"
$env:Database__ApplyMigrations = 'true'
$env:AppBaseUrl = 'http://localhost:5054'
$env:Documentos__Directorio = Join-Path $env:LOCALAPPDATA "SISReservasEspacios\$baseLocal\documentos"
$env:EmailDispatcher__Enabled = 'false'
dotnet run --project backend/SISReservas.Api --launch-profile http
```

Anota `$baseLocal` para reutilizar esa base después; volver a generar el GUID crea otra distinta. Swagger abre en http://localhost:5054/swagger. Con despacho deshabilitado **no puedes completar activación/recuperación por correo**. Las variables de terminal no se heredan retroactivamente por un Visual Studio ya abierto.

Para correo local se necesita un servidor SMTP de captura disponible. Opcionalmente, **solo en este camino local**, puede usarse Mailpit independiente con puertos loopback. Desde otra terminal en la raíz y sin ejecutar simultáneamente otro contenedor con ese nombre/puertos:

```powershell
docker run --rm --name sisreservas-mailpit-local-p5 -p 127.0.0.1:8025:8025 -p 127.0.0.1:1025:1025 axllent/mailpit:v1.33.0
```

Tras detener la API local con Ctrl+C, en su terminal configura y vuelve a arrancar:

```powershell
$env:SMTP_HOST = '127.0.0.1'
$env:SMTP_PORT = '1025'
$env:SMTP_FROM = 'reservas@test.invalid'
$env:SMTP_ENABLE_SSL = 'false'
$env:SMTP_USE_AUTH = 'false'
$env:EmailDispatcher__Enabled = 'true'
dotnet run --project backend/SISReservas.Api --launch-profile http
```

Consulta el buzón local en http://localhost:8025 y ejecuta los mismos flujos de Swagger. Esta captura opcional requiere Docker; si deseas prescindir de él por completo, proporciona un SMTP instalado por el operador y configura sus datos privados. No se instala ningún servidor desde esta guía. Usa Ctrl+C para detener los procesos iniciados en sus terminales.

Las variables `$env:...` son de la terminal actual: no modifican configuración global. Al cerrar esa terminal dejan de aplicarse a procesos nuevos. No guardes secretos en `launchSettings.json`. Los procedimientos largos anteriores están archivados en [la guía acumulada](../../docs/entregas/guia-acumulada-practica-4.md); sus rutas y pendientes reflejan su etapa histórica.

## Solución de problemas

| Síntoma | Comprobación |
| --- | --- |
| Clon sin las correcciones | Comprueba referencia y hash. La etiqueta corregida debe publicarse antes de usarla desde GitHub. |
| Puerto 5054 ocupado | Cambia `APP_PORT` en el entorno privado, recrea la API y usa el puerto nuevo en Swagger y enlaces. |
| SQL no pasa a healthy | Revisa `docker compose logs --tail=50 sqlserver`, recursos y contraseña del volumen. No borres datos. |
| Error 1801, catálogo offline o timeout de migración | Revisa referencia de código y `docker compose logs --tail=50 api`. El arranque corregido espera recuperación; errores permanentes requieren intervención. No reemplaces migraciones por EnsureCreated. |
| `/` devuelve 404 | Usa `/swagger` o `/swagger/v1/swagger.json`; la raíz no es comprobación de salud. |
| No aparece un correo | Comprueba despachador habilitado, destino SMTP, estado/intentos como Admin y mensaje nuevo en Mailpit. Un correo Fallido no se reenvía automáticamente. |
| Activación rechazada | Usa el último enlace, antes de su vencimiento y en la API del mismo catálogo; el reenvío invalida los anteriores. |
| Login 200 sin sesión | Puede ser cuenta inactiva o bloqueada; inspecciona mensaje y activa la cuenta o espera el bloqueo. No equivale a login exitoso. |
| HTTP 401 / 403 / 404 | Sesión ausente/revocada / falta de rol o permiso / recurso inexistente o ajeno protegido. |
| HTTP 400 en fechas | Usa ISO 8601 UTC con Z, inicio anterior al fin y rangos admitidos. |
| WeatherAPI 503 | Clave, cuota, cobertura del pronóstico o proveedor; tras cambiar la clave recrea la API. |
| Integración falla por redes/subredes agotadas | Identifica proyectos de prueba propios antes de detener/liberar sus contenedores/redes; conserva volúmenes. No ejecutes limpieza global. |
| ConfiguracionCorreoTests intermitente | Conserva el fallo y compáralo con la limitación conocida; no se considera corregido ni se oculta. |

El protocolo SMTP no comparte transacción con SQL: si el servidor acepta el mensaje y el proceso cae antes de guardar Enviado, puede repetirse al recuperar el reclamo. No se garantiza entrega exactamente una vez. La composición Development/HTTP no sustituye una configuración de producción con HTTPS y secretos seguros.

## Documentación complementaria e historial

Para el comportamiento actual prioriza este README, [criterios de Práctica 5](../../docs/criterios-notificaciones-reportes.md) y [verificación de Práctica 5](../../docs/verificacion-practica-5.md). La máquina de estados sigue vigente. Las guías de fases y el archivo acumulado conservan evidencias históricas: sus frases de SMTP pendiente o ausencia de reclamos distribuidos no describen la implementación actual.

| Entrega | Etiqueta Git | Funcionalidades | Documentación |
| --- | --- | --- | --- |
| Asignación 1 | `asignacion-1` | Control de acceso | [Bitácora](../../docs/bitacora-asignacion-1.md) |
| Práctica 1 | `practica-1` | Estructura del proyecto y entidades | [Guía histórica](../../docs/entregas/guia-acumulada-practica-4.md) y README de la etiqueta |
| Asignación 2 | `asignacion-2` | Gestión de permisos y persistencia | [Bitácora](../../docs/bitacora-asignacion-2.md) |
| Práctica 2 | `practica-2`, defectos 1 a 6 | Pruebas y mutantes de permisos | [Defectos históricos](../../docs/entregas/guia-acumulada-practica-4.md#práctica-2-defectos-históricos-de-gestión-de-permisos) |
| Práctica 3 | `practica-3`, defectos 1 a 4 | Reservas, estados e integración con permisos | [Defectos y evidencias](../../docs/entregas/guia-acumulada-practica-4.md#defectos) |
| Práctica 4 | `practica-4` | Documentos, Docker, persistencia y WeatherAPI | [Guía publicada y evidencias acumuladas](../../docs/entregas/guia-acumulada-practica-4.md) |
| Práctica 5 | [practica-5 (publicada)](https://github.com/SimonCrucey/SISReservasEspacios/tree/practica-5) | Notificaciones, cola robusta y reportes | [Criterios](../../docs/criterios-notificaciones-reportes.md), [verificación](../../docs/verificacion-practica-5.md) |
| Asignación 3 | [asignacion-3 (publicada)](https://github.com/SimonCrucey/SISReservasEspacios/tree/asignacion-3) | Auditoría y correcciones H-01, H-02 y H-03 | [Auditoría](../../docs/auditoria-asignacion-3.md), [bitácora](../../docs/bitacora-asignacion-3.md), [evidencia](../../docs/evidencias/asignacion-3/resultados.json) |
| Asignación 4 | `asignacion-4` (en preparación, sin publicar) | Historial de auditoría, consulta administrativa e inmutabilidad | [Bitácora](../../docs/bitacora-asignacion-4.md) y sección Auditoría |

Los nombres completos de los mutantes son `practica-2-defecto-N` (N=1…6) y `practica-3-defecto-N` (N=1…4). Cada etiqueta conserva su versión evaluable. La guía archivada mantiene tablas detectoras, hashes, auditorías, evidencia SMTP y limitaciones de sus respectivas etapas. Sus afirmaciones históricas se interpretan en ese contexto.

La referencia histórica de Práctica 4 es `64125eb9c74ab5811edb47cfaabf88dc23f32ddb`.

- [Máquina de estados y cobertura](../../docs/maquina-de-estados.md).
- [Control de acceso y SMTP local](../../docs/control-acceso-local.md).
- [Auditoría de Práctica 3](../../docs/auditoria-practica-3.md).
- [Verificación de fase 4](../../docs/verificacion-fase-4.md).
- [Verificación de fase 6](../../docs/verificacion-fase-6.md).
- [Evidencia funcional HTTP/SQL de fase 6](../../docs/evidencia-fase-6.json).
- [Archivo de entregas y procedimientos anteriores](../../docs/entregas/guia-acumulada-practica-4.md).

## Asignación 3: auditoría y regresión por hallazgo

- H-01: la lectura concurrente conserva la primera fecha persistida; UPDATE SQL atómico con propietario y LeidaEn NULL.
- H-02: los fallos internos se controlan también en Development; indisponibilidad de persistencia devuelve 503 genérico, sin traza, SQL, rutas ni cabeceras. Los rechazos de negocio conservan sus códigos.
- H-03: las extensiones de Reservas están en archivos parciales de su módulo; Core puede compilar y ejecutar permisos, bandeja y reporte de solicitudes sin incluir negocio. El modelo EF y las siete migraciones no cambian.

Desde la raíz, además del comando único `dotnet test SISReservasEspacios.slnx`, se puede demostrar cada prueba sobre el padre de su corrección:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\integracion\Verificar-RegresionesAsignacion3.ps1
```

Requiere Git, Windows PowerShell 5.1 o posterior y SDK 10/NuGet. Exporta copias temporales, incorpora solo la prueba nueva, exige fallo anterior y aprobación actual; no cambia ramas, etiquetas ni bases. Los tres commits de corrección citan su hallazgo. La [bitácora](../../docs/bitacora-asignacion-3.md) registra qué se pidió, qué falló, por qué pasó y las mejoras visibles en AGENTS y criterios.

Asignación 3 ya está publicada en la etiqueta `asignacion-3` (`5a73130`). Las instrucciones de esta sección conservan su contexto histórico y no sustituyen el inicio rápido vigente: para evaluar Asignación 4, el profesor debe seleccionar `asignacion-4` desde GitHub una vez publicada. Las ramas `entrega-asignacion-3` y `trabajo-asignacion-3` corresponden a la preparación y al respaldo históricos; no son requisitos para evaluar Asignación 4. No se requiere mover ninguna etiqueta anterior.

## Revisión personal de Asignación 3: comprobación definitiva

La [guía de revisión](../../docs/revision-personal-asignacion-3.md) sustituye el alcance limitado del CoreSmoke inicial: CoreOnly conserva Program.cs y las siete migraciones, excluye los tipos de Reservas y ejecuta el host real. H-01 dispone de SQL coordinado versionado; H-02 comprueba el pipeline real y recuperación.

Desde la raíz, con Docker Desktop y PowerShell 5.1+:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\integracion\Validar-H01Sql.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\integracion\Validar-Practica5.ps1 -CoreOnly
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\integracion\Validar-Practica5.ps1
```

Cada ejecución crea datos/volúmenes propios a partir del ejemplo público. Si Docker tiene pools agotados o solapados, añadir `-SubredDocker` con un CIDR libre elegido por el operador; no es obligatorio ni existe una red universal fija. Para el arranque Compose manual se puede usar el overlay opcional `docker-compose.red-pruebas.yml` definiendo `DOCKER_TEST_SUBNET`. No eliminar redes ni volúmenes ajenos.

El comando principal sigue siendo `dotnet test SISReservasEspacios.slnx`, sin API, SQL ni Docker. Durante aquella revisión las mejoras se comprobaron en una rama candidata antes de consolidarlas. La entrega definitiva de Asignación 3 está publicada en `asignacion-3` (`5a73130`); `e8c18c4` identifica una etapa histórica de trabajo, no esa etiqueta publicada.

Resultados de la revisión posterior: **214 xUnit aprobadas**, **87 comprobaciones / 62 HTTP en CoreOnly** y **248 comprobaciones / 173 HTTP en el sistema completo**, sin fallos; siete migraciones y cinco ciclos completos de persistencia. Son resultados de aquella revisión de la rama candidata; no son nuevas ejecuciones sobre Asignación 4. [Evidencia de revisión](../../docs/evidencias/asignacion-3/revision-personal.json).

## Historial consolidado de Asignación 3

Los commits definitivos de corrección son `fcc3846` (H-01), `158b753` (H-02) y `35aedc0` (H-03), hijos consecutivos desde practica-5. Los hashes anteriores de la sesión se conservan como históricos, no como identificadores de la entrega consolidada. [Auditoría y referencias](../../docs/auditoria-asignacion-3.md).

La consolidación culminó en la entrega publicada `asignacion-3` (`5a73130`). Las ramas de trabajo y los respaldos conservan la cronología de revisión. Para la entrega actual se utiliza `asignacion-4`, según el inicio rápido, después de su publicación.

El verificador RED/GREEN comprueba padre, corrección exacta y candidato final. El ejecutor SQL admite referencias explícitas:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\integracion\Validar-H01Sql.ps1 -Antes 0b887de -Despues fcc3846
```

### Procedimiento histórico: arranque de evaluación de Asignación 3

Desde la raíz, copiar únicamente el ejemplo público. Elegir un nombre de proyecto de prueba propio y un puerto libre. Estas variables solo afectan a la terminal actual.

```powershell
Copy-Item .env.example .env
$env:COMPOSE_PROJECT_NAME='evaluacion-asig3'
$env:APP_PORT='15150'
$env:SMTP_HOST='mailpit'
$env:SMTP_PORT='1025'
$env:SMTP_USE_AUTH='false'
$env:SMTP_ENABLE_SSL='false'
$env:SMTP_FROM='reservas@test.invalid'
$env:SMTP_USERNAME=''
$env:SMTP_PASSWORD=''
$env:EmailDispatcher__Enabled='true'
docker compose -p evaluacion-asig3 up --build -d
```

Abrir `http://127.0.0.1:15150/swagger`. Si la red predeterminada no puede crearse, elegir una subred libre (sin solapar redes existentes) y ejecutar la alternativa versionada, usando el mismo proyecto:

```powershell
# Ejemplo de laboratorio: comprobar antes que ese CIDR esté libre.
$env:DOCKER_TEST_SUBNET='10.251.74.0/24'
docker compose -p evaluacion-asig3 -f docker-compose.yml -f docker-compose.red-pruebas.yml up --build -d
```

La subred es configurable y opcional, no un valor obligatorio. Al detener usar los mismos archivos Compose y `down` sin `-v`; no borrar volúmenes. Para CoreOnly añadir `-f docker-compose.core.yml`; no se sustituye Program.cs. Las instrucciones de cuentas, SMTP e inspección de correo descritas anteriormente siguen vigentes.

### Procedimiento histórico: clon local previo a publicar Asignación 3

Este procedimiento documenta la preparación local de Asignación 3 y requiere su antigua rama de consolidación. No es un paso del profesor ni un requisito de Asignación 4. Para evaluar la entrega actual desde GitHub, seguir el inicio rápido con `git checkout asignacion-4` después de publicarse. El comando histórico se conserva para reproducir aquella preparación desde un repositorio local que contenga la rama:

```powershell
$origen=(Get-Location).Path
$destino=Join-Path $env:TEMP ('asig3-evaluacion-'+[guid]::NewGuid().ToString('N'))
git clone --no-hardlinks --branch entrega-asignacion-3 $origen $destino
Set-Location $destino
dotnet build SISReservasEspacios.slnx
dotnet test SISReservasEspacios.slnx
```

Para reproducir aquella revisión histórica, continuar allí con «Procedimiento histórico: arranque de evaluación de Asignación 3» y los scripts versionados. `COMPOSE_PROJECT_NAME` hace que los comandos posteriores `docker compose exec` de esta guía utilicen el mismo proyecto aislado; el puerto y SMTP se configuran solo en esa terminal.

**Verificación del historial consolidado:** se repitieron 214 xUnit, 248 comprobaciones integrales/173 HTTP y 87 CoreOnly/62 HTTP sin fallos sobre las correcciones definitivas. El verificador exige RED en cada padre y GREEN en su corrección exacta y candidato. [Referencias y resultados de entrega](../../docs/evidencias/asignacion-3/entrega-consolidada.json). Los resúmenes históricos omiten identificadores de filas y texto libre; sus originales siguen preservados en la rama de trabajo.

## Auditoría — Asignación 4

### Modelo y garantías

`RegistroAuditoria` guarda `Id`, `ActorId`, `Accion`, `Entidad`, `EntidadId`, `FechaUtc`, `ValorAnterior` y `ValorNuevo`. Los valores son JSON con proyecciones explícitas; no se copian entidades completas. Las fechas de los registros y sus snapshots son UTC. El cambio y el registro se guardan con el mismo DbContext y SaveChanges SQL; si falla la inserción de auditoría, no se confirma el cambio. La revocación de sesiones de esas operaciones participa del mismo guardado.

No se guardan contraseñas, hashes, códigos, tokens, cabeceras, contenido de documentos ni rutas físicas en el historial. `Usuario.PasswordActualizadaEn` representa una modificación real y verificable: antes conserva su valor anterior (NULL si todavía no consta una renovación, incluidas cuentas históricas) y después el instante de renovación. El password continúa almacenado únicamente por el mecanismo de credenciales existente, fuera de la auditoría.

El restablecimiento forzado genera primero `IniciarRestablecimiento`, cuyo actor es el Administrador. El código conserva `IniciadorId` e `IniciadoPorAdministrador`. Cuando el titular consume el código, `RestablecerPassword` identifica al titular como completador y conserva al iniciador y el origen. Solicitar el proceso no se presenta como contraseña ya cambiada. `Propio` identifica el recorrido de autoservicio: no demuestra la identidad de quien escribió un email en la petición anónima; la cuenta queda autorizada al consumir su código. El cambio autenticado también genera `CambiarPassword`.

El aprovisionamiento privilegiado `--administrador-inicial` registra `CambiarRol` en nombre de la cuenta designada y con origen `AprovisionamientoCLI`; no se presenta como una sesión HTTP del operador. Las operaciones administrativas posteriores utilizan al Administrador de la sesión. Repetir un valor sin cambiarlo no inventa un cambio.

La entidad no expone setters públicos; el contexto rechaza actualización/borrado del historial y el controlador solo expone GET. No existe servicio de edición o borrado. No es una protección contra un operador con permisos directos de administración SQL. CoreOnly mantiene la auditoría y sus implementaciones reales sin los tipos de Reservas.

### Provocar cada evento

Desde Swagger, registra y activa dos cuentas mediante Mailpit, prepara el Administrador con el comando CLI documentado y autentica ambas con Session Bearer. Obtén identificadores de las respuestas existentes. No pegues tokens en documentación ni evidencias compartidas.

| Evento | Operación real | Comprobación en historial |
| --- | --- | --- |
| Aprobar | Estándar: `POST /api/permission-requests`; Administrador: `POST /api/permission-requests/{id}/approve` | `AprobarSolicitud`, Pendiente → Aplicada y actor Administrador |
| Rechazar | Crea otra solicitud; Administrador: `POST /api/permission-requests/{id}/reject`, con `motivoRechazo` | `RechazarSolicitud`, Pendiente → Rechazada |
| Subir | `POST /api/documentos`, multipart, campo `archivo` | `SubirDocumento`, existe false → true e ID igual al documento |
| Eliminar | Propietario o Administrador: `DELETE /api/documentos/{id}` | `EliminarDocumento`, fecha nula → fecha de eliminación; archivo conservado |
| Cambiar rol | Administrador: `PUT /api/users/{id}/role`, `{ "rol": 1 }` para Administrador o `{ "rol": 2 }` para Estándar | `CambiarRol`, dos roles distintos; usa otra cuenta y vuelve al rol anterior si corresponde |
| Desactivar | Administrador: `POST /api/users/{id}/deactivate` | `DesactivarUsuario`, activo true → false |
| Reactivar | Administrador: `POST /api/users/{id}/activate` | `ReactivarUsuario`, activo false → true |
| Restablecer propio | `POST /api/passwords/recovery`, con `email`; código recibido en Mailpit; `POST /api/passwords/reset`, con `token` y `nuevaPassword` | `RestablecerPassword`, fechas de credencial distintas, origen Propio |
| Restablecer forzado | Administrador: `POST /api/passwords/{id}/force-reset`; titular consume el código por `/api/passwords/reset` | Dos registros: inicio por Administrador y finalización por titular, con iniciador conservado |

Los contratos y restricciones previos continúan vigentes: no cambiar el rol propio para perder administración, no desactivarse a sí mismo y no resolver solicitudes propias. Un intento inválido o fallido no produce un cambio auditado confirmado. Los códigos históricos anteriores a esta migración no permiten reconstruir un iniciador administrativo que nunca se almacenó: se indica `HistoricoNoRegistrado` con iniciador nulo, sin atribuirlo falsamente al titular. La comprobación completa de origen utiliza solicitudes nuevas.

### Consultar y filtrar

`GET /api/auditoria` requiere sesión de Administrador activo. Sin sesión devuelve 401; Estándar recibe 403 incluso invocando la URL directamente. También se verifica al Administrador en el servicio.

Filtros combinables:

| Parámetro | Significado y ejemplo |
| --- | --- |
| `usuarioId` | GUID del actor, no necesariamente del usuario afectado |
| `entidad` | `Usuario`, `Documento`, `SolicitudPermiso` o `TokenAcceso` |
| `desde` | Fecha de calendario UTC, por ejemplo `2026-11-28`, inclusiva |
| `hasta` | Fecha de calendario UTC inclusiva: incluye **todo ese día**, hasta antes de la medianoche siguiente |
| `pagina` / `tamanoPagina` | Predeterminados 1/50; límites 100000 páginas y 100 registros por página |

Ejemplos desde Swagger o un cliente con el Bearer de Administrador:

```text
GET /api/auditoria
GET /api/auditoria?usuarioId=<GUID-del-actor>
GET /api/auditoria?entidad=Documento
GET /api/auditoria?desde=2026-11-28&hasta=2026-11-28
GET /api/auditoria?usuarioId=<GUID-del-actor>&entidad=Usuario&desde=2026-11-28&hasta=2026-11-28
```

Los marcadores `<GUID-del-actor>` deben sustituirse por un identificador real del laboratorio. La respuesta contiene `total`, `pagina`, `tamanoPagina` y `registros`, ordenados por fecha e ID descendentes. Los valores anterior/nuevo son cadenas JSON. Rango invertido, entidad desconocida, GUID/fecha mal formados o paginación inválida producen 400. Un rango válido sin eventos devuelve lista vacía. Las pruebas incluyen el último tick del día y excluyen la medianoche siguiente.

### Pruebas y comprobación personal

Desde la raíz del worktree, el comando único de la suite sigue siendo:

```powershell
dotnet test SISReservasEspacios.slnx
```

SQL Server real, con catálogo, proyecto y volumen nuevos generados por el ejecutor:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\integracion\Validar-Asignacion4.ps1
```

Pruebas HTTP de los módulos anteriores más auditoría, SMTP real en Mailpit y persistencia:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\integracion\Validar-Practica5.ps1 -Auditoria
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\integracion\Validar-Practica5.ps1 -CoreOnly -Auditoria -Puerto 15195
```

Si Docker no puede asignar una red, los ejecutores aceptan `-SubredDocker` con un CIDR libre elegido por el operador. No usan el `.env` privado: preparan recursos propios desde `.env.example`. El verificador SQL provoca un fallo de inserción mediante un trigger exclusivamente en su catálogo nuevo, comprueba rollback y lo retira; no crea ese trigger en la aplicación ni en bases existentes. Usa dos contextos coordinados para concurrencia. No considera un fallo de compilación como prueba superada.

Para persistencia manual, provoca eventos, consulta y conserva sus IDs; ejecuta `docker compose down` **sin `-v`** y `docker compose up -d` con el mismo proyecto/configuración. Vuelve a iniciar sesión si corresponde y consulta los mismos IDs: deben conservar campos y valores. No borres volúmenes. El archivo físico y SQL no forman una transacción distribuida: una caída antes de confirmar metadatos puede dejar un archivo huérfano; una subida confirmada guarda metadatos y auditoría juntos.

La [bitácora de Asignación 4](../../docs/bitacora-asignacion-4.md) conserva instrucciones, decisiones y errores reales. No se ha creado ni publicado la etiqueta de esta asignación.

### Resultados comprobados de esta implementación

Build: **0 errores, 0 advertencias**. Suite final: **235 aprobadas, 0 fallidas, 0 omitidas**; incluye 21 casos nuevos de auditoría. SQL Server real: **22 comprobaciones aprobadas**. Sistema completo con `-Auditoria`: **309 comprobaciones / 190 HTTP**, sin fallos. CoreOnly con `-Auditoria`: **127 comprobaciones / 77 HTTP**, sin fallos. Se comprobaron ocho migraciones, los seis frentes acumulados y la persistencia de auditoría tras down/up; los archivos de las siete migraciones históricas permanecen intactos. [Resumen sanitizado](../../docs/evidencias/asignacion-4/resultados.json).

Son ejecuciones locales de esta implementación en recursos nuevos; no resultados de una etiqueta Asignación 4 publicada. La revisión integral del 29/11/2026 repitió la suite, SQL, Docker y CoreOnly sobre las fuentes actuales y comprobó también por HTTP el rechazo 400 del rol inválido, sin cambio ni auditoría nueva. La compatibilidad con códigos históricos sin iniciador se comprobó con xUnit; los recorridos HTTP usaron códigos nuevos. Mailpit verifica recepción SMTP local, no entrega externa. Los detalles del error de migración y su corrección están en la bitácora.

La [bitácora](../../docs/bitacora-asignacion-4.md) incluye la verificación personal RED/GREEN del estudiante y una comparación entre un registro SQL real y un commit real. Las [evidencias personales sanitizadas](../../docs/evidencias/asignacion-4/verificacion-personal.json) omiten rutas privadas y trazas. Ejecutar los recorridos de integración secuencialmente: bajo carga simultánea se observó un fallo del umbral de 15 segundos del verificador de credenciales; la repetición separada pasó sin cambiarlo. Los resultados definitivos y el intento fallido constan por separado en el resumen de evidencia.
