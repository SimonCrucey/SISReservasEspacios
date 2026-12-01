# NexSpace — Guía del backend

La API técnica sigue llamándose SISReservasEspacios. Todos los comandos parten de la raíz.
Requisitos y preparación de `.env`: [README](INSTALACION.md). No uses datos personales.

## Arranque sin frontend

```powershell
git clone https://github.com/SimonCrucey/SISReservasEspacios.git
cd SISReservasEspacios
git checkout main
if (Test-Path .env) { throw 'Conserva tu .env existente; no sobrescribir.' }
Copy-Item .env.example .env
$compose = @('compose','--env-file','.env','-p','nexspace-backend','-f','docker-compose.yml')
# Opcional, ANTES de arrancar: interfaz gráfica de Mailpit, sin iniciar web.
# $compose += @('-f','docker-compose.frontend.yml')
docker @compose up -d --build api sqlserver mailpit
```

API http://localhost:15201/swagger según el ejemplo; SQL y SMTP internos. Si eliges otros puertos,
configúralos antes del arranque. Si necesitas red alternativa, fija `$env:DOCKER_TEST_SUBNET` a un
CIDR libre y añade `-f docker-compose.red-pruebas.yml` al construir `$compose`.
**Conserva esa misma variable en todas las operaciones siguientes**, incluyendo migraciones,
aprovisionamiento, logs y down/up. No omitas el nombre de proyecto ni los archivos seleccionados.

Con el overlay gráfico, Mailpit está en http://localhost:8025 y no se inicia frontend porque se
seleccionan solo api/sqlserver/mailpit. Sin overlay, consulta el buzón interno:

```powershell
docker @compose --profile inspeccion-correo run --rm mail-inspector -fsS http://mailpit:8025/api/v1/messages
```

Después consulta `/api/v1/message/ID_DEL_MENSAJE` con el mismo comando/servicio. No publiques
cuerpos, enlaces ni códigos. Las nueve migraciones se aplican automáticamente; el comando SQL
compatible con PowerShell 5.1 está en [CONFIGURACION.md](CONFIGURACION.md#sql-server-y-migraciones),
utilizando tu mismo `$compose`.

## Sesión y cuentas

Swagger permite ejecutar estos cuerpos JSON. Los endpoints anónimos no requieren Authorize.

| Método/ruta | Cuerpo / operación | Resultado |
| --- | --- | --- |
| POST /api/auth/register | `{"nombre":"Alex Evaluador","email":"alex-admin@test.invalid","password":"CONTRASEÑA_ELEGIDA_PRIVADAMENTE"}` | 200, cuenta sin activar, correo en cola |
| GET /api/auth/activate | `email` y `token` del enlace **recibido** | 200; reuso 400 |
| POST /api/auth/resend-activation | JSON string `"alex-admin@test.invalid"` | 200 genérico |
| POST /api/auth/login | `{"email":"alex-admin@test.invalid","password":"CONTRASEÑA_ELEGIDA_PRIVADAMENTE"}` | 200 y sessionToken si activa/no bloqueada; 401 credenciales inválidas |
| GET /api/auth/me | Bearer | 200 perfil |
| POST /api/auth/logout | Bearer, sin cuerpo | Revoca sesión |

El marcador de contraseña no es una credencial compartida: reemplázalo privadamente por una clave
con al menos ocho caracteres, letra y número. Usa Mailpit real para activar; no establezcas Activo por SQL.
Aprovisiona el primer Admin tras activarlo:

```powershell
docker @compose exec -T api dotnet SISReservas.Api.dll --administrador-inicial alex-admin@test.invalid
```

Impide otro Admin inicial, registra auditoría y revoca sesiones. Vuelve a iniciar sesión.
Crea/activa de la misma forma una cuenta Estándar distinta. **Authorize** usa el esquema Session
Bearer: introduce únicamente el `sessionToken` obtenido, sin escribir el prefijo Bearer: el esquema HTTP
Bearer de Swagger añade ese prefijo. No es JWT. Comprueba `/api/auth/me` antes de continuar.
El servidor verifica rol/propiedad; ocultar un botón no concede acceso.

## Usuarios y contraseñas

| Método/ruta | Cuerpo / acceso |
| --- | --- |
| GET /api/users | Admin completo; Estándar solo con permiso 3 y directorio limitado |
| PUT /api/users/{id}/role | Admin, `{"rol":1}` Admin o `{"rol":2}` Estándar |
| POST /api/users/{id}/activate | Admin, sin cuerpo |
| POST /api/users/{id}/deactivate | Admin, sin cuerpo; revoca sesiones |
| POST /api/passwords/recovery | Anónimo, `{"email":"sam-estandar@test.invalid"}`, respuesta genérica |
| POST /api/passwords/reset | Anónimo, `{"token":"CODIGO_RECIBIDO_PRIVADAMENTE","nuevaPassword":"NUEVA_CLAVE_PRIVADA"}` |
| POST /api/passwords/change | Sesión, `{"passwordActual":"CLAVE_ACTUAL_PRIVADA","nuevaPassword":"NUEVA_CLAVE_PRIVADA"}` |
| POST /api/passwords/{id}/force-reset | Admin, sin cuerpo; el usuario recibe código y completa reset |

Revisa auditoría: inicio administrativo y finalización propia son actores distintos. Contraseñas,
códigos y tokens no se guardan en historial. Cinco contraseñas incorrectas bloquean temporalmente;
una respuesta 200 sin sessionToken no equivale a acceso concedido. No bloquees al único Admin. Los cambios de rol y la desactivación revocan las sesiones
de la cuenta objetivo: después de reactivarla vuelve a iniciar sesión antes de probar otras operaciones.

## Permisos

Estándar solicita `POST /api/permission-requests`, `{"permiso":4}` ReservarEspacios o 3 ConsultarUsuarios.
Consulta `GET /api/permission-requests/mine`. Admin consulta `GET /api/permission-requests/pending`,
aprueba con `POST /api/permission-requests/{id}/approve` sin cuerpo o rechaza con
`POST /api/permission-requests/{id}/reject`, `{"motivoRechazo":"No requerido"}` (hasta 500 caracteres).
Se rechazan auto-resolución y nueva resolución terminal. Aprobación aplica el permiso real; no se
puede crear reserva mientras está solo Pendiente. Estados de permisos no gobiernan reservas.

## Espacios y recursos

Administrador crea `POST /api/espacios` (201):

```json
{"nombre":"Sala de estudio","tipo":1,"descripcion":"Trabajo en grupo","ubicacion":"Edificio B","capacidad":12}
```

Tipos 1 Salón,2 Cancha,3 Equipo; capacidad nullable 1–100000 informativa. Nombre 1–150,
descripción hasta1000, ubicación hasta200. `GET /api/espacios` devuelve
`{total,pagina,tamanoPagina,registros}`; filtros `activo`, `tipo`, `busqueda`, `pagina`, `tamanoPagina`≤100.
Estándar solo activos. `GET /api/espacios/{id}` devuelve metadatos, `version` y `referenciaAuditoria`.
Admin edita `PUT /api/espacios/{id}` con los mismos campos y `version` **recibida**, nunca inventada.
Admin desactiva/reactiva `POST /api/espacios/{id}/desactivar` o `/reactivar`, `{"version":"GUID_RECIBIDO"}`.
Versión obsoleta devuelve409. Desactivar con reservas Pendientes/Confirmadas no finalizadas devuelve409.
No hay borrado físico ni cancelación silenciosa. Endpoint histórico `GET /api/reservas/espacios`
conserva su listado activo anterior.

## Reservas

Genera un intervalo relativo al momento real (PowerShell), no una fecha vencida:

```powershell
$inicio = [DateTime]::UtcNow.Date.AddDays(1).AddHours(18).ToString('o')
$fin = [DateTime]::UtcNow.Date.AddDays(1).AddHours(19).ToString('o')
```

En Swagger sustituye INICIO_UTC y FIN_UTC por esos valores, ESPACIO_ID por el entero recibido.
`GET /api/reservas/espacios/{id}/disponibilidad?inicio=INICIO_UTC&fin=FIN_UTC`.
`POST /api/reservas` (201): `{"espacioId":ESPACIO_ID,"fechaInicio":"INICIO_UTC","fechaFin":"FIN_UTC"}`.
Admin o Estándar con permiso4 efectivo. Intervalo válido/futuro, espacio activo y sin solapamientos.
`GET /api/reservas/mine` propias; `GET /api/reservas/{id}` propietario/Admin; ajena404 para Estándar.
`GET /api/reservas` soloAdmin: `espacioId,usuarioId,estado,inicio,fin,busqueda,pagina,tamanoPagina`.
Admin `POST /api/reservas/{id}/confirmar` (sin cuerpo); propietario/Admin `/cancelar`.

Pendiente1→Confirmada2/Cancelada3; Confirmada2→Completada4/Cancelada3.
Cancela y luego intenta confirmar:409, consultar mantiene Cancelada. Terminales3/4 no admiten salida.
Completada solo operación interna después del intervalo. Adjuntar una reserva al final exacto de otra
es válido; un intervalo parcialmente superpuesto devuelve409. Las condiciones de confirmar se
comprueban otra vez y excluyen la propia reserva. [Tabla y pruebas](maquina-de-estados.md).
Weather: `GET /api/reservas/espacios/{id}/planificacion-exterior?inicio=...&fin=...`, solo Cancha;
la configuración es opcional y se explica en README. Swagger conserva errores HTTP técnicos;
NexSpace los presenta de forma comprensible.

## Documentos

`POST /api/documentos`, multipart/form-data, campo **archivo** (201), archivo no vacío≤10MiB.
`GET /api/documentos`: propios Estándar/todos Admin. `GET /api/documentos/{id}/descargar`:
propietario/Admin, devuelve bytes MIME/nombre original, sin rutas físicas.
`DELETE /api/documentos/{id}` (204) lógico; después no lista/descarga y conserva registro/archivo.
404 para inexistente/eliminado; acceso ajeno rechazado. No se guarda el nombre externo como ruta.

## Notificaciones, cola y reportes

- `GET /api/notificaciones`: `{noLeidas,notificaciones}` propias; `PATCH /api/notificaciones/{id}/leida`
  (204) idempotente, preserva primera fecha; ajena404.
- `GET/PUT /api/notificaciones/preferencias`: `{"correoHabilitado":false}`; no admite destinatario
  arbitrario y no suprime bandeja ni correos de seguridad.
- Admin `GET /api/correos?pagina=1`: 100 por página, estado/intentos/fechas/diagnóstico sanitizado,
  sin cuerpos. Pendiente1/Enviado2/Fallido3; máximo3, lote20, reclamo2min. SMTP no está en la operación.
- `GET /api/reportes/solicitudes?inicio=INICIO_UTC&fin=FIN_UTC` y `/api/reportes/reservas?...`.
  Admin global/Estándarpropio; `[inicio,fin)`≤3660días, rango vacío devuelve0. Agrega SQL, recorta
  intervalos de reserva y usa ticks precisos. No convierte instantes sumando/restando cuatro horas.

## Auditoría

SoloAdmin `GET /api/auditoria?usuarioId=ACTOR_GUID&entidad=Usuario&desde=2026-12-01&hasta=2026-12-01&pagina=1&tamanoPagina=50`.
Usa fechas de tus acciones, no copies fechas pasadas. `usuarioId` es **actor**, no usuario objetivo.
Entidades Usuario/Documento/SolicitudPermiso/TokenAcceso/Espacio, combinación de filtros,
Hasta incluye todo el último día UTC; fecha máxima .NET no suma otro día. Tamaño1–100.
Eventos contienen id,actorId,accion,entidad,entidadId,fechaUtc,valorAnterior/valorNuevo JSON sanitizado.
No existen operaciones de modificación/eliminación. EF rechaza cambios a registros persistidos.
La atomicidad y fallos SQL se verifican con los probes, no borrando tablas de tu entorno.

## Pruebas, persistencia y errores

Ejecuta los comandos Pruebas del README. CoreOnly usa `-CoreOnly -Auditoria`, host real sin Reservas.
SQL ampliación: `tests/integracion/Validar-PortafolioSql.ps1`; pruebas aisladas, no base personal.
Mantén un documento y reserva; `docker @compose down`, `docker @compose up -d` y vuelve a consultar
mismos IDs/bytes. Si añadiste overlay Mailpit conserva el mismo conjunto de archivos para down/up.
No elimines volúmenes. Correo capturado temporal puede desaparecer; su cola SQL no.
Errores esperables400/401/403/404/409/503; entrada inválida es rechazo controlado, no excepción interna.
Para resolver problemas de arranque/puertos/SMTP/red consulta README, sin borrar catálogo ni desactivar seguridad.
