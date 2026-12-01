> Documento histórico del frontend JavaScript (55e9129). Para la versión actual consulte README.md.

# Verificación de backend y web local — 2026-11-22

Cambios y comprobaciones locales. No se ejecutó push ni se movieron etiquetas.

## Arranque SQL corregido en main

- Commit: `325a25a0e1aca95fe5e1dfd5e985fa1f927b9635`.
- Los registros anteriores del servidor muestran rechazo 18456, estado 38:
  la base SISReservasEspacios aún no podía abrirse durante su recuperación.
  El healthcheck de master ya era satisfactorio; EF interpretó el catálogo
  inaccesible como inexistente y CREATE DATABASE recibió 1801.
- `DatabaseStartup` sondea estado y acceso al catálogo sin pool antes de
  `MigrateAsync`. Espera/reintenta de forma acotada y no sustituye migraciones.
  Los errores persistentes se propagan; no se declara éxito si el acceso falla.
- El Compose principal arrancó y Swagger respondió HTTP 200.
- Tras reiniciar SQL y API conjuntamente, Swagger volvió a responder HTTP 200.
  Se conservaron 6 usuarios, 1 reserva y 2 documentos. Las dos migraciones
  aditivas pendientes llevaron el historial de cinco a siete; no se borraron
  tablas, bases ni volúmenes.
- `practica-5` permanece en `25789ef13ce7605cbef33759e9c92bbd3943516f`:
  contiene H-01, pero no la corrección posterior de arranque de main ni React.

## Regresión del backend

| Comprobación | Resultado observado |
| --- | --- |
| dotnet build SISReservasEspacios.slnx | 0 errores, 0 advertencias |
| dotnet test SISReservasEspacios.slnx --no-build | 183 aprobadas, 0 fallidas, 0 omitidas |
| Validar-Practica5.ps1 en SQL Server/Mailpit reales | 188 PASS, 145 peticiones HTTP, 38 rutas/métodos |
| Precisión H-01 | Intervalos fraccionarios y suma agrupada correctos |
| Persistencia de regresión | Documentos, preferencias, notificaciones, cola y reportes tras down/up |

La regresión usó `sisp5-67aaeedc64194c31a7bd9778907a0461`, con datos ficticios,
volúmenes propios y sin depender de secretos del proyecto. Los resultados
privados quedaron fuera de Git. Se preservaron las pruebas de los 18 requisitos
RF-NOT/RF-REP; no se cambiaron las reglas de notificaciones ni de reportes.
No se corrigieron los otros hallazgos de auditoría ni se garantiza entrega SMTP
exactamente una vez. Tampoco se declara resuelto un fallo intermitente de correo
por el mero hecho de que esta ejecución haya pasado.

## React

| Comprobación | Resultado observado |
| --- | --- |
| npm run build | Compilación Vite correcta |
| npm test | 5 aprobadas, 0 fallidas |
| npm audit --audit-level=high | 0 vulnerabilidades informadas |
| Edge headless y API/SQL/Mailpit aislados | 31 verificaciones aprobadas |
| Móvil 390 × 844 | Sin desbordamiento horizontal del documento |
| Navegador | Sin errores JavaScript durante el recorrido |

El recorrido completo usó `sisweb-20261122c`, una base nueva en su propio
volumen, y cuentas ficticias con contraseñas aleatorias en memoria.
Se probaron desde la interfaz registro, activación, login/logout, solicitud y
aprobación de permiso, reserva, confirmación administrativa, notificaciones,
lectura y preferencia, reportes de reservas/solicitudes, subida/descarga y
eliminación lógica, disponibilidad, cancelación y rechazo terminal.
También se comprobaron cola y usuarios administrativos, rechazo HTTP 403 a
Estándar y solapamiento HTTP 409.

Se observaron mensajes realmente recibidos en Mailpit para activación y
recuperación. El restablecimiento desde React dejó la contraseña anterior
rechazada y la nueva válida. No se probó entrega a buzones externos.
WeatherAPI se probó aquí sin clave: React mostró el HTTP 503 real. No se afirma
una nueva consulta exitosa al proveedor; la interfaz presenta la recomendación
que permite el contrato existente.

La primera iteración del navegador detectó el etiquetado del select y la
sincronización del checkbox controlado. Se corrigieron y se repitió todo el
recorrido con una base nueva. Los resultados finales y capturas de escritorio y
móvil están en `frontend/test-results/`, ignorado y sin credenciales.

El proxy `buzon-web` respondió HTTP 200 en loopback y permite abrir el Mailpit
existente sin recrearlo para publicar un puerto. El Compose académico no cambió.

## Repetir y limitaciones

Consulta [guía manual](guia-pruebas-web.md) y
[explicación del frontend](explicacion-frontend.md). Las pruebas del navegador
requieren Edge y un proyecto sisweb nuevo. No usan mocks de los servicios.
El código React solo está en frontend; los archivos compilados y node_modules
están ignorados. La sesión en memoria requiere login al recargar.
No hay endpoints CRUD de espacios ni listado administrativo global de reservas;
la web no inventa esos contratos ni expone la operación interna Completar.
No se instalaron servicios permanentes ni se eliminaron datos de prueba.

## Corrección de zona horaria — solo rama frontend

La consulta de solo lectura de la cola existente encontró, por ejemplo,
CreadoEn `2026-11-23T03:19:37.9150329` y EnviadoEn
`2026-11-23T03:19:39.4050973`. Son columnas datetime2 de instantes UTC:
el primer valor corresponde a 22/11/2026 11:19:37 p. m. en Santo Domingo,
no a las 3:19 a. m. de ese día local. Creación y envío son instantes distintos.
Se repitió la consulta tras reconstruir la API y los valores permanecieron iguales.

SQL no conserva DateTime.Kind. La serialización predeterminada de un valor
recuperado como Unspecified omite Z y resulta ambigua para JavaScript.
`UtcDateTimeJsonConverter` identifica esos mismos ticks como UTC al escribir JSON;
no altera datos ni normaliza silenciosamente entradas sin zona. Conserva los
nulos y deja intactos DateOnly y DateTimeOffset.

`fecha` usa Intl con America/Santo_Domingo explícita. `utc` interpreta los
controles datetime-local como calendario del recinto mediante date-fns-tz;
no usa la zona del equipo ni desplaza cuatro horas con una constante.
Los intervalos de reportes siguen siendo [inicio, fin), convertidos una sola vez.
Correos ahora distingue las columnas Creado, Enviado y Último intento.

Resultados posteriores a la corrección:

| Validación | Resultado |
| --- | --- |
| Compilación .NET | 0 errores, 0 advertencias |
| Suite .NET | 189 aprobadas, 0 fallidas, 0 omitidas |
| Suite frontend | 10 aprobadas, 0 fallidas |
| Compilación Vite | Correcta |
| Auditoría npm | 0 vulnerabilidades informadas |
| Regresión SQL/SMTP | 195 PASS, 147 HTTP, sin fallos |
| Edge configurado en Asia/Tokyo | 33 verificaciones aprobadas |
| Modelo EF | Sin cambios pendientes ni migraciones nuevas |

La regresión SQL usó `sisp5-2ce3a6ddaf054271a1b2dd525bf645bf` y comparó los
ticks almacenados con la fecha JSON UTC, además de comprobar notificaciones,
permisos, reservas, límites de reportes, envío y último intento. Se mantuvieron
aprobadas la precisión H-01, la autorización y las pruebas de persistencia.
El recorrido Edge usó `sisweb-zona20261122` y comprobó una fecha de envío visible
en Santo Domingo pese a la zona Tokio del navegador. Las pruebas unitarias
cubren medianoche, cambio de mes/año, nulos, fechas sin zona y filtros diarios.

La API principal local se reconstruyó con esta corrección y respondió HTTP 200
en Swagger; no se ejecutaron UPDATE de fechas ni migraciones de datos.
No se modificaron main ni practica-5 y no hubo publicación.
