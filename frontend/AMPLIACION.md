# Ampliación de portafolio: espacios, reservas globales y Mailpit

Trabajo local en `codex/frontend-portafolio`, base `asignacion-4` (`716d010`). No se publicaron referencias ni se modificó el entorno personal. El frontend anterior se conservó y amplió. Respaldo recuperable previo: carpeta local `SISReservasEspacios/Respaldos/frontend-antes-ampliacion-20261201-114901` bajo LOCALAPPDATA, con 46 archivos públicos, hashes y referencias Git; excluye `.env` y artefactos.

## Funcionalidad

En Espacios, Administrador puede crear, editar, consultar activos/inactivos y desactivar/reactivar con confirmación. Nombre (1–150), tipo real (Salón/Cancha/Equipo), descripción (hasta 1000), ubicación (hasta 200) y capacidad opcional (1–100000) se validan en el servidor. Capacidad es metadato del espacio: no se inventa una regla de asistentes que las reservas no representan.

Estándar consulta activos y sus detalles con sesión/rol válido, como en la versión anterior. Para reservar sigue necesitando ReservarEspacios. El endpoint histórico de espacios activos conserva su contrato.

Desactivar no cancela ni elimina reservas. Se rechaza con 409 si hay una Pendiente o Confirmada cuyo `FechaFin` sea posterior al instante actual UTC, incluso si ya comenzó. Se conservan las reservas canceladas y el historial. Editar no modifica sus identificadores ni intervalos. No existe un endpoint de borrado físico.

En Reservas, Administrador alterna Mis reservas/Todas las reservas. La consulta global aplica filtros y paginación en SQL, muestra propietario/espacio, permite detalles y reutiliza las mismas operaciones de confirmar/cancelar del servicio existente. No se añadieron estados ni una operación pública de completar.

El calendario global está paginado (50 registros por página), rotulado explícitamente; sus indicadores corresponden a esa página, no a un conteo global inventado. Por defecto consulta el mes visible. Para un rango distinto usa los filtros. La fecha hasta de la interfaz incluye todo ese día de Santo Domingo; la API recibe límites UTC `[inicio, fin)` y filtra por intersección. El selector ofrece espacios activos; el campo de ID permite filtrar también espacios históricos/inactivos.

## Endpoints añadidos

Todos requieren Session Bearer y rol válido. La autorización se verifica también en servicios.

| Método y ruta                        | Acceso / resultado                                                                                                          |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| GET `/api/espacios`                  | Estándar: activos; Administrador: todos o `activo=true/false`. Filtros `tipo`, `busqueda`, `pagina`, `tamanoPagina` (1–100) |
| GET `/api/espacios/{id}`             | Detalle; un inactivo no es visible para Estándar (404)                                                                      |
| POST `/api/espacios`                 | Administrador; 201 con detalle, versión y referencia de auditoría                                                           |
| PUT `/api/espacios/{id}`             | Administrador; datos completos + `version`; 200 o 409 si otra operación lo cambió                                           |
| POST `/api/espacios/{id}/desactivar` | Administrador; `{ "version": "GUID obtenido del detalle" }`; 200/409                                                        |
| POST `/api/espacios/{id}/reactivar`  | Administrador; mismo contrato de versión; 200/409                                                                           |
| GET `/api/reservas`                  | Solo Administrador; `espacioId`, `usuarioId`, `estado`, `inicio`, `fin`, `busqueda`, `pagina`, `tamanoPagina` (1–100)       |
| GET `/api/reservas/{id}`             | Propietario o Administrador; 404 para reservas ajenas al Estándar                                                           |

La respuesta paginada contiene `total`, `pagina`, `tamanoPagina`, `registros`. Fechas globales opcionales: UTC inequívoco, inicio menor a fin y máximo 3660 días si ambos están presentes. La búsqueda global admite ID, nombre de espacio/propietario o correo del propietario, exclusivamente para Administrador. `/api/reservas/mine` no cambia de significado ni de respuesta.

Errores: entrada inválida 400; sesión inválida 401; rol prohibido 403; recurso no visible/inexistente 404; versión, desactivación o concurrencia conflictiva 409; fallo de persistencia controlado 503. Los rechazos no cambian estados ni exponen excepciones internas.

## Auditoría y atomicidad

Se reutiliza `AuditoriaService`: CrearEspacio, ModificarEspacio, DesactivarEspacio y ReactivarEspacio, entidad `Espacio`. Los valores JSON contienen ID numérico, nombre, tipo, descripción, ubicación, capacidad y activo reales. No se registran modificaciones sin cambios efectivos.

El historial Core conserva su `EntidadId` GUID. Cada espacio incorpora `ReferenciaAuditoria`, GUID estable y único que se muestra en sus detalles administrativos. Esa referencia identifica el registro del espacio en auditoría; el `id` numérico real se incluye en los valores y continúa siendo la clave de todas las rutas de espacios/reservas. `Version` es otro GUID distinto, destinado a concurrencia optimista y renovado solo al cambiar datos.

Las escrituras usan el mismo DbContext y una transacción SQL SERIALIZABLE. Crear necesita dos SaveChanges dentro de esa transacción: primero obtiene el ID identity y después inserta la auditoría con ese ID real. Editar y cambiar estado guardan entidad/auditoría juntas. Si falla la auditoría se revierte también la primera inserción o la edición. No hay envío SMTP dentro de estas operaciones.

La lectura del espacio y la comprobación de reservas comparten la transacción, compatible con la creación serializable existente. Una edición concurrente obsoleta no sobrescribe otra. SQL puede elegir una víctima de deadlock: se identifica el error aunque EF lo envuelva y se responde con conflicto; no se reintenta una escritura silenciosamente. El ajuste de ReservaService se limita a clasificar esas excepciones de persistencia y revertirlas; no cambia su autorización, intervalos ni transiciones.

## Migración e independencia

Nueva migración: `20261201155236_AmpliarGestionEspacios`. Añade exclusivamente a Espacios: Descripcion, Ubicacion, Capacidad nullable, Version y ReferenciaAuditoria, índice único de referencia y CHECK de capacidad. Las filas anteriores reciben cadenas vacías, capacidad no especificada y GUID únicos; no se inventan ubicaciones/capacidades.

No cambia las ocho migraciones históricas ni otras tablas. El snapshot se actualizó y se comprobó que no hay diferencias pendientes. No ejecutar el Down de la nueva migración para una actualización normal.

Los modelos, DTO, servicios y controladores nuevos están en las carpetas excluibles de Reservas. Se registra el negocio mediante BusinessModule existente. CoreOnly mantiene Program real y las migraciones sin incluir los tipos del dominio. El único ajuste de auditoría Core es admitir el nombre de entidad Espacio en el filtro, sin dependencia de tipos de negocio.

## Mailpit gráfico

El overlay de portafolio publica exclusivamente HTTP:

```yaml
mailpit:
  ports:
    - "127.0.0.1:${MAILPIT_HTTP_PORT:-8025}:8025"
```

Acceso predeterminado: http://localhost:8025. Para otro puerto configura `MAILPIT_HTTP_PORT` antes de levantar el mismo proyecto. SQL y SMTP no se publican. No se cambió docker-compose.yml académico ni mail-inspector. Los mensajes/códigos se consultan en Mailpit, nunca en el dashboard de correos, que sigue mostrando solo metadatos de supervisión.

Mailpit es de pruebas local, sin entrega externa configurada en el entorno de pruebas. Su almacenamiento predeterminado es temporal: recrearlo puede perder los mensajes capturados. Consulta la [documentación oficial de almacenamiento](https://mailpit.axllent.org/docs/configuration/email-storage/) y [exportación/importación](https://mailpit.axllent.org/docs/usage/import-export/). El procedimiento de actualización inferior incluye un respaldo antes de recrearlo.

## Resultados ejecutados en esta ampliación

| Validación real                             | Resultado                                                                              |
| ------------------------------------------- | -------------------------------------------------------------------------------------- |
| Build completo .NET                         | 0 errores, 0 advertencias                                                              |
| Suite xUnit                                 | 259 aprobadas, 0 fallidas, 0 omitidas (235 anteriores + 24 casos nuevos)               |
| Vitest                                      | 27 aprobadas, 0 fallidas                                                               |
| TypeScript y build de producción en Docker  | Correctos                                                                              |
| Probe SQL Server                            | 24 comprobaciones aprobadas, incluidas actualización, fallos SQL reales y concurrencia |
| Regresión integral existente, con auditoría | 309 comprobaciones PASS, 0 FAIL                                                        |
| CoreOnly real, con auditoría                | 127 comprobaciones PASS, 0 FAIL                                                        |
| Playwright contra Nginx/API/SQL/Mailpit     | 11 recorridos aprobados, 0 fallidos                                                    |
| Modelo y migraciones                        | 9 aplicadas en prueba; sin cambios de modelo pendientes; ocho históricas intactas      |
| Respaldo previo del frontend                | 46 archivos verificados por SHA256, sin errores                                        |

La regresión integral conserva los seis frentes acumulados y sus ciclos de persistencia: registro/activación por cola SMTP; login/logout/roles; recuperación; permisos; reservas/transición prohibida; documentos conservados tras down/up. CoreOnly ejercitó sus servicios reales y su migración compartida, no un Program alternativo.

Evidencias sanitizadas: las capturas de catálogo/formulario y calendario global en oscuro, claro y móvil están en `frontend/test-results/evidence` (ignoradas). Los JSON de regresión se conservaron localmente en `sisp5-d40d1cb49edd4e9c87879bbab195808e` y `sisp5-c0581c8ed578465fbbea0d15ac309317`, bajo el directorio temporal del operador; no son enlaces públicos ni contienen credenciales en la documentación.

Durante la prueba concurrente se reprodujo un deadlock real. La primera implementación reconocía SqlException/DbUpdateException directas; EF envolvió el error SQL 1205 en InvalidOperationException y escapó del manejo previsto. PersistenciaReservas recorre la cadena de excepciones para clasificarlo, conserva la reversión y devuelve 409. La misma prueba SQL coordinada pasó después. No se habilitaron reintentos automáticos de escrituras.

La inspección visual también detectó que el reset CSS retiraba el margen nativo de dialog y que el foco podía volver a un control ya oculto. Se restauró el centrado y el retorno de foco al disparador/contenido; se añadió una prueba de componente y una aserción geométrica real en navegador. Los recorridos se repitieron después, incluyendo confirmaciones anidadas, ambos temas y móvil.

Limitaciones deliberadas: calendario global paginado, no descarga masiva ni contadores ficticios; capacidad como metadato, no control de asistentes; ninguna operación pública de completar ni borrado físico; no se volvió a verificar WeatherAPI con una clave privada. Mailpit es local y sus identificadores visuales pueden cambiar si se exporta/reimporta. La actualización del entorno personal aún no está ejecutada.

## Reproducción de pruebas aisladas

Desde la raíz de este worktree, en PowerShell. No reutilizar `sis-portfolio`:

```powershell
$env:APP_PORT = '15211'
$env:FRONTEND_PORT = '5188'
$env:MAILPIT_HTTP_PORT = '18035'
$env:DOCKER_TEST_SUBNET = '10.249.211.0/24' # Elegir una subred libre si está ocupada.
docker compose --env-file .env.example -p portfolio-ampliacion-20261201 -f docker-compose.yml -f docker-compose.red-pruebas.yml -f docker-compose.frontend.yml up -d --build
$env:PORTFOLIO_PROBE_ID = [guid]::NewGuid().ToString('N')
docker compose --env-file .env.example -p portfolio-ampliacion-20261201 -f docker-compose.yml -f docker-compose.red-pruebas.yml -f docker-compose.portfolio-tests.yml run --rm --build portfolio-sql-probe
```

El probe exige `sqlserver,1433` y una base nueva `PortfolioProbe_<GUID>`. Prueba instalación nueva y migración desde ocho, concurrencia coordinada con dos contextos, carrera reserva/desactivación y rollback por fallos de auditoría. Incluye un CHECK sintético que hace que SQL Server rechace realmente la auditoría; se retira únicamente esa restricción propia del test. No borra bases, tablas ni datos anteriores.

Desde la misma raíz:

```powershell
dotnet build SISReservasEspacios.slnx
dotnet test SISReservasEspacios.slnx
dotnet ef migrations has-pending-model-changes --project backend/SISReservas.Api
npm ci --prefix frontend
npm test --prefix frontend
npm run build --prefix frontend
$env:FRONTEND_BASE_URL = 'http://127.0.0.1:5188'
$env:E2E_API_URL = 'http://127.0.0.1:15211'
$env:E2E_DOCKER_PROJECT = 'portfolio-ampliacion-20261201'
$env:E2E_SUBNET = '10.249.211.0/24'
$env:E2E_DOCKER_WEB = 'true'
$env:E2E_MAILPIT_PORT = '18035'
npm run test:e2e --prefix frontend
```

Los 11 recorridos usan cuentas sintéticas, SQL y SMTP reales. No almacenan las contraseñas ni tokens en archivos o estado persistente del navegador. El último reinicia exclusivamente el proyecto indicado sin `-v`, conserva los volúmenes y vuelve a descargar el documento. Evidencias/capturas locales en frontend/test-results, ignoradas por Git.

Regresión completa y CoreOnly con los scripts existentes, cada uno crea su proyecto y base independientes:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tests/integracion/Validar-Practica5.ps1 -Auditoria -SubredDocker 10.249.213.0/24 -Puerto 15213
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tests/integracion/Validar-Practica5.ps1 -CoreOnly -Auditoria -SubredDocker 10.249.212.0/24 -Puerto 15212
```

## Actualización personal: pendiente de autorización

No se ejecutó ningún comando de actualización, migración ni recreación sobre `sis-portfolio`. Se comprobó únicamente su configuración no sensible: proyecto actual, archivos Compose, puertos, red `10.249.210.0/24` y volúmenes `sis-portfolio_sql-data` / `sis-portfolio_documentos-data`. Existe `.env`, pero no se leyó ni modificó.

**No ejecutar los siguientes pasos hasta autorizar la actualización.** Desde la raíz del worktree y conservando el `.env` existente (no copiar el ejemplo encima):

```powershell
$env:APP_PORT = '15201'
$env:FRONTEND_PORT = '5178'
$env:MAILPIT_HTTP_PORT = '8025' # Elegir otro si está ocupado.
$env:DOCKER_TEST_SUBNET = '10.249.210.0/24'
$compose = @('compose','-p','sis-portfolio','-f','docker-compose.yml','-f','docker-compose.frontend.yml','-f','docker-compose.red-pruebas.yml')
# Comprobar el destino sin imprimir la configuración con secretos:
docker @compose ps
# Detener escrituras del panel/API; SQL permanece disponible:
docker @compose stop api web
$marca = [guid]::NewGuid().ToString('N')
$respaldo = Join-Path $env:LOCALAPPDATA "SISReservasEspacios\Respaldos\actualizacion-$marca"
New-Item -ItemType Directory -Force $respaldo | Out-Null
$consulta = "BACKUP DATABASE [SISReservasEspacios] TO DISK=N'/var/opt/mssql/portfolio-$marca.bak' WITH COPY_ONLY,CHECKSUM;"
$archivoSql = Join-Path $respaldo 'respaldo.sql'
[IO.File]::WriteAllText($archivoSql, $consulta, [Text.UTF8Encoding]::new($false))
docker cp $archivoSql sis-portfolio-sqlserver-1:/tmp/portfolio-respaldo.sql
if ($LASTEXITCODE -ne 0) { throw 'Detener actualización: falló la copia del comando SQL.' }
docker @compose --% exec -T sqlserver sh -c "SQLCMDPASSWORD=$MSSQL_SA_PASSWORD; export SQLCMDPASSWORD; exec /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -C -b -i /tmp/portfolio-respaldo.sql"
if ($LASTEXITCODE -ne 0) { throw 'Detener actualización: falló el respaldo SQL.' }
docker cp "sis-portfolio-sqlserver-1:/var/opt/mssql/portfolio-$marca.bak" "$respaldo\base.bak"
if ($LASTEXITCODE -ne 0) { throw 'Detener actualización: falló la copia o restauración del respaldo.' }
docker cp sis-portfolio-api-1:/app/data/documentos "$respaldo\documentos"
if ($LASTEXITCODE -ne 0) { throw 'Detener actualización: falló la copia o restauración del respaldo.' }
# Preservar mensajes antes de recrear Mailpit (contienen códigos: respaldo privado):
docker @compose exec -T mailpit /mailpit dump --http http://127.0.0.1:8025 "/tmp/portfolio-$marca"
if ($LASTEXITCODE -ne 0) { throw 'Detener actualización: falló el respaldo de correo.' }
docker cp "sis-portfolio-mailpit-1:/tmp/portfolio-$marca" "$respaldo\correos"
if ($LASTEXITCODE -ne 0) { throw 'Detener actualización: falló la copia o restauración del respaldo.' }
# Mantener SQL y sus volúmenes; la API aplica la migración aditiva al arrancar:
docker @compose up -d --no-deps --build api web mailpit
if ($LASTEXITCODE -ne 0) { throw 'Revisar registros de arranque antes de continuar.' }
# Restaurar los mensajes en el Mailpit local recreado, sin servidor externo:
docker cp "$respaldo\correos" sis-portfolio-mailpit-1:/tmp/portfolio-restaurado
if ($LASTEXITCODE -ne 0) { throw 'Detener actualización: falló la copia o restauración del respaldo.' }
docker @compose exec -T mailpit /mailpit ingest --smtp-addr 127.0.0.1:1025 /tmp/portfolio-restaurado
if ($LASTEXITCODE -ne 0) { throw 'Detener actualización: falló la copia o restauración del respaldo.' }
docker @compose ps
```

Antes de avanzar entre pasos, exige código de salida 0 también en cada `docker cp`. Si un respaldo falla, no ejecutar el `up`; se puede reanudar la versión anterior con `docker @compose start api web`. No se ha ejecutado este procedimiento personal: requiere aprobación y comprobar previamente espacio disponible y puerto HTTP libre.

El comando SQL se comprobó con Windows PowerShell **5.1.26100.9818**, SQL Server real, nueve migraciones y salida 0. Se usa un archivo UTF-8 sin BOM y `--%`, evitando la pérdida de comillas de los argumentos nativos; la variante `sh -c` con `$1` falló en 5.1 y no se conserva en este procedimiento.

En pruebas aisladas se ejecutaron COPY_ONLY, RESTORE VERIFYONLY con CHECKSUM, copia desde el contenedor API detenido y dump/ingest de dos mensajes EML (cuatro visibles después de reimportarlos en el buzón sintético). No se restauró una base encima de otra ni se accedió al correo personal.

El respaldo SQL conserva usuarios, sesiones, reservas, permisos, auditoría y preferencias; los documentos se copian por separado. No se cambian nombres de proyecto ni de volúmenes. El SQL de respaldo recibe la contraseña del entorno interno del contenedor, sin escribirla en la terminal. Los respaldos privados deben quedar fuera de Git.

Mailpit dump/ingest conserva los mensajes como EML; al reimportarlos pueden cambiar sus identificadores internos y marcas visuales. Los códigos del cuerpo no cambian, pero conservan la caducidad/uso del backend. No se promete preservar el estado visual del buzón. La interfaz web local no debe exponerse en Internet.

Comprobaciones posteriores: abrir http://localhost:5178 y http://localhost:8025, iniciar sesión con tu cuenta existente, consultar tus documentos/reservas/solicitudes, verificar nueve migraciones y los nuevos espacios/auditoría. No hay que volver a aprovisionar el Administrador ni registrar de nuevo las cuentas.

## Inventario de archivos de esta ampliación

Versionados previamente, modificados:

- `backend/SISReservas.Api/Data/Reservas/SISReservasDbContext.Reservas.cs`
- `backend/SISReservas.Api/Hosting/Reservas/BusinessModule.Reservas.cs`
- `backend/SISReservas.Api/Migrations/SISReservasDbContextModelSnapshot.cs`
- `backend/SISReservas.Api/Models/Espacio.cs`
- `backend/SISReservas.Api/Services/Auditoria/AuditoriaService.cs`
- `backend/SISReservas.Api/Services/Reservas/ReservaService.cs`

Archivos pendientes del frontend anterior ampliados:

- `docker-compose.frontend.yml`
- `frontend/README.md`
- `frontend/VERIFICACION.md`
- `frontend/src/components/ui.test.tsx`
- `frontend/src/components/ui.tsx`
- `frontend/src/lib/types.ts`
- `frontend/src/pages/audit.tsx`
- `frontend/src/pages/bookings.tsx`
- `frontend/src/pages/spaces.tsx`
- `frontend/src/styles.css`
- `frontend/tests/portfolio.spec.ts`

Archivos nuevos de esta fase:

- `backend/SISReservas.Api/Controllers/Reservas/AdministracionReservasController.cs`
- `backend/SISReservas.Api/DTOs/Reservas/AdministracionReservasDtos.cs`
- `backend/SISReservas.Api/Migrations/20261201155236_AmpliarGestionEspacios.Designer.cs`
- `backend/SISReservas.Api/Migrations/20261201155236_AmpliarGestionEspacios.cs`
- `backend/SISReservas.Api/Services/Reservas/EspacioService.cs`
- `backend/SISReservas.Api/Services/Reservas/PersistenciaReservas.cs`
- `backend/SISReservas.Api/Services/Reservas/ReservaConsultaService.cs`
- `docker-compose.portfolio-tests.yml`
- `frontend/AMPLIACION.md`
- `frontend/src/components/space-management.tsx`
- `tests/SISReservas.Api.Tests/EspaciosPortafolioTests.cs`
- `tests/integracion/PortafolioSqlProbe/Dockerfile`
- `tests/integracion/PortafolioSqlProbe/Dockerfile.dockerignore`
- `tests/integracion/PortafolioSqlProbe/PortafolioSqlProbe.csproj`
- `tests/integracion/PortafolioSqlProbe/Program.cs`
