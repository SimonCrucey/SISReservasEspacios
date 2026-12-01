> Documento histórico del frontend JavaScript (55e9129). Para la versión actual consulte README.md.

# Guía manual de la web local

Trabaja en la rama `frontend`, con Docker Desktop y Node.js 24 (versiones
comprobadas: Node 24.19, React 19, Vite 8). No requiere instalar SQL ni .NET en el
host para utilizar la web. Las pruebas .NET sí requieren SDK 10.
No mezcles esta rama con main ni muevas practica-5 para probar la interfaz.

## Arrancar

Desde la raíz, con árbol limpio antes de cambiar de rama:

```powershell
git switch frontend
# Solo si NO tienes .env: conserva cualquier configuración privada existente.
if (!(Test-Path .env)) { Copy-Item .env.example .env }
docker compose -f docker-compose.yml -f docker-compose.web.yml up -d --build
cd frontend
npm ci
npm run dev
```

Abre **http://127.0.0.1:5173**. API y Swagger: **http://localhost:5054/swagger**.
Buzón local Mailpit: **http://127.0.0.1:8025**. El override añade `buzon-web`,
un proxy Nginx hacia Mailpit que solo escucha en loopback. No modifica ni recrea
el contenedor Mailpit existente para añadirle puertos, conservando sus capturas.
Solo existe en frontend; no cambia el Compose académico.
No envía correo a buzones externos. Usa cuentas ficticias `@test.invalid`.

Si APP_PORT en tu .env no es 5054, indica el mismo destino antes de iniciar Vite:

```powershell
$env:API_TARGET = 'http://127.0.0.1:5054' # Sustituye por el puerto de tu API.
npm run dev
```

Para otro puerto de Mailpit: establece `$env:MAILPIT_PORT='18025'` antes de Compose
y abre ese puerto. Nunca publiques SQL ni introduzcas secretos en variables VITE.
Vite escucha solo en 127.0.0.1. La sesión no persiste al recargar la página.

## Cuentas y autenticación

1. En Crear cuenta escribe nombre, correo ficticio y una contraseña propia de
   al menos ocho caracteres con letras y números. Esperado: HTTP 200.
2. Espera el mensaje real en Mailpit. Puedes abrir su enlace de activación
   (la API devuelve JSON), o copiarlo en Activar cuenta en la web.
   Esperado: HTTP 200. Reutilizar el enlace devuelve HTTP 400.
3. Inicia sesión. Esperado: resumen con nombre y contadores reales.
   Una contraseña incorrecta de una cuenta activa y fuera del bloqueo devuelve
   HTTP 401. No hagas intentos repetidos sobre cuentas personales.
4. Salir llama al logout real. Esperado: vuelve a login y la sesión es revocada.
5. Recuperar acceso envía la solicitud legítima. Revisa Mailpit y coloca el
   código recibido en Usar código junto con la nueva contraseña.
   Esperado: HTTP 200; código reutilizado o inválido, HTTP 400.
   La contraseña anterior deja de funcionar y las sesiones previas son revocadas.
6. Mi cuenta permite cambiar la contraseña actual. Después vuelve a entrar.

## Primer Administrador y espacios

Solo para un catálogo de pruebas que todavía NO tenga Administrador, registra
y activa una cuenta y ejecuta desde la raíz (sustituye el correo ficticio):

```powershell
docker compose exec api dotnet SISReservas.Api.dll --administrador-inicial administrador@test.invalid
```

El comando existente falla si ya existe Administrador. No evita la activación:
la cuenta debe estar activa. Prepara una cancha si no hay espacios y revoca las
sesiones del usuario promovido; vuelve a iniciar sesión.
Si ya existe Administrador, usa esa cuenta y su recuperación legítima por correo;
no cambies tablas ni contraseñas directamente. Usuarios permite cambiar roles,
desactivar/reactivar y solicitar recuperación, respetando las reglas existentes.

### Administrar espacios desde React

1. Entra como Administrador y abre **Espacios**. Verás activos e inactivos.
2. Pulsa **Crear espacio**. Escribe un nombre (hasta 150 caracteres) y selecciona
   Salón, Cancha o Equipo. No hay un campo capacidad en el modelo actual.
3. Pulsa **Guardar espacio**. Esperado: HTTP 201, nuevo ID y tarjeta activa.
4. Pulsa **Editar** en una tarjeta, cambia nombre/tipo y guarda. Esperado:
   HTTP 200 y el mismo ID. El formulario no modifica relaciones ni reactiva
   automáticamente un espacio inactivo.
5. Pulsa **Desactivar** y confirma. Esperado: HTTP 200; la tarjeta queda Inactiva
   y sigue visible para el Administrador. Sus reservas históricas se conservan.
6. Entra como Estándar: el espacio inactivo no aparece y no hay botones de
   creación, edición o activación. Una petición directa de administración
   devuelve HTTP 403; sin sesión, HTTP 401.
7. Pulsa **Activar** como Administrador. Esperado: HTTP 200; el espacio vuelve
   a estar disponible en el listado activo. Las reservas aún deben cumplir
   fechas, permiso y ausencia de solapamientos.

React usa GET/POST `/api/espacios`, PUT `/api/espacios/{id}` y PATCH
`/api/espacios/{id}/estado`. El listado Estándar conserva su ruta anterior
`/api/reservas/espacios`. La desactivación nunca usa DELETE.
Para comprobar persistencia, anota el ID y reinicia únicamente la API:

```powershell
docker compose restart api
```

Actualiza Espacios o vuelve a entrar: nombre, tipo y estado deben conservarse.
Para cargar estos nuevos endpoints tras cambiar código, desde la raíz ejecuta:

```powershell
docker compose -f docker-compose.yml -f docker-compose.web.yml up -d --build api
```

No se requieren migraciones nuevas ni cambios manuales en SQL.
La creación, edición, desactivación y reactivación se comprobaron realmente desde
React con SQL Server aislado, incluidas las reservas históricas y el reinicio de
la API. La validación actual pasó 210 pruebas .NET, 10 pruebas frontend y 57
verificaciones web, sin fallos. La regresión SQL/SMTP pasó 217 comprobaciones
(164 HTTP, 42 rutas/métodos). Los datos ficticios y evidencias quedaron aislados;
no se hicieron escrituras de prueba en la base principal.

## Permisos y reservas

1. Entra como Estándar, abre Permisos y solicita Reservar espacios.
   Esperado: HTTP 201 y estado Pendiente; aún no puedes reservar (HTTP 403).
2. En otra sesión (otro navegador o perfil) entra como Administrador.
   Permisos muestra Por resolver. Aprueba la solicitud: HTTP 200 y permiso
   aplicado. Otra solicitud puede rechazarse con un motivo obligatorio.
   Repetir la resolución mediante API devuelve HTTP 409 sin otra notificación.
3. El Estándar consulta su estado y recibe notificación con el resultado.
4. En Espacios selecciona una cancha e inicio/fin futuros. Disponibilidad
   devuelve disponible/ocupado. Planificación exterior muestra la recomendación
   real de la API, o HTTP 503 si falta WEATHER_API_KEY o cobertura del pronóstico.
   No se muestran claves ni se inventan datos del clima.
5. En Reservas crea un intervalo disponible: HTTP 201, Pendiente. El mismo
   intervalo del mismo espacio es rechazado con HTTP 409; horarios adyacentes
   están permitidos. Inicio >= fin o fechas incoherentes producen HTTP 400.
6. Comunica el ID mostrado al Administrador. Puede confirmarlo mediante
   Confirmar por identificador. Solo lista sus reservas propias porque no hay
   endpoint de listado general. Esperado: HTTP 200 y notificación al propietario.
7. El propietario cancela desde su historial: HTTP 200, Cancelada. Repetir
   Cancelar muestra HTTP 409 sin alterar el estado terminal.
8. Completar sigue siendo una operación interna del backend; no hay botón público.

## Notificaciones y correos

La bandeja muestra solo notificaciones del usuario, el contador sin leer y sus
fechas. Marcar leída devuelve HTTP 204 y es idempotente. Desmarcar Correo
habilitado guarda la preferencia en SQL, pero no bloquea activación/recuperación.
El Administrador puede abrir Cola de correo, paginar y filtrar la página por
Pendiente/Enviado/Fallido, ver intentos y errores sanitizados. No ve cuerpos ni
tokens. Estándar no ve el enlace ni puede acceder a esa pantalla; una llamada
directa a `/api/correos` con su sesión recibe HTTP 403.
Enviado confirma aceptación por SMTP local, no entrega a un buzón externo.

## Reportes

En Reportes selecciona Reservas por espacio o Solicitudes por estado e indica
inicio/fin en hora dominicana (America/Santo_Domingo), enviados como UTC.
El fin es excluido: para todo el 22/11, selecciona 22/11 00:00 y 23/11 00:00;
no conviertas una fecha de calendario como si ya fuera UTC. Esperado: tabla y totales
reales; Estándar solo ve sus datos y Administrador los globales.
Reservas excluye Cancelada y suma solo las intersecciones con el periodo,
manteniendo la precisión H-01. Para obtener un reporte con horas, consulta
antes de cancelar la reserva. Un rango sin registros muestra totales cero.

## Documentos

Sube un archivo no vacío de hasta 10 MiB: HTTP 201. Debe aparecer en la tabla.
Descargar usa la sesión Bearer y conserva su nombre. Eliminar solicita
confirmación y hace eliminación lógica (HTTP 204); no borra el archivo físico.
Estándar solo lista y descarga sus archivos; Administrador ve todos los visibles.
Una descarga ajena o eliminada recibe HTTP 404 según el contrato existente.

## Persistencia y apagado

Crea una reserva y sube un documento; anota sus IDs. Guarda una preferencia y
marca una notificación como leída. Desde la raíz:

```powershell
docker compose -f docker-compose.yml -f docker-compose.web.yml down
docker compose -f docker-compose.yml -f docker-compose.web.yml up -d
```

Vuelve a entrar y verifica IDs, documento descargable y preferencias.
Los volúmenes se conservan. **No uses down -v ni docker volume prune.**
Detén Vite con Ctrl+C. Para apagar Docker usa el mismo comando down sin -v.

## Validación automática opcional

```powershell
dotnet build SISReservasEspacios.slnx
dotnet test SISReservasEspacios.slnx
cd frontend
npm test
npm run build
```

La regresión SQL/SMTP existente se ejecuta desde la raíz con
`powershell.exe -NoProfile -ExecutionPolicy Bypass -File tests/integracion/Validar-Practica5.ps1`.
Crea su propio proyecto y volúmenes aislados.

`npm run test:web` es una prueba visual opcional con Edge instalado. Requiere
un proyecto **nuevo** de nombre `sisweb-<id>`, nunca el principal, sin cuentas
previas. Ejemplo desde la raíz, con un identificador nuevo y puerto libre:

```powershell
$env:APP_PORT='15095'
$env:WEATHER_API_KEY=''
$env:EmailDispatcher__Enabled='true'
$env:SMTP_HOST='mailpit'
$env:SMTP_PORT='1025'
$env:SMTP_USE_AUTH='false'
$env:SMTP_ENABLE_SSL='false'
docker compose -p sisweb-ejemplo --env-file .env.example -f docker-compose.yml up -d --build
# Espera HTTP 200 en http://127.0.0.1:15095/swagger/v1/swagger.json.
cd frontend
$env:API_TARGET='http://127.0.0.1:15095'
npm run dev
# En OTRA terminal, desde frontend:
$env:WEB_TEST_PROJECT='sisweb-ejemplo'
$env:WEB_TEST_API='http://127.0.0.1:15095'
npm run test:web
```

No reutilices el mismo proyecto después de la prueba: el primer Administrador ya
existe y las cuentas se conservan. Usa otro identificador, sin borrar datos.
El test genera contraseñas en memoria, usa correos ficticios y captura mensajes
SMTP reales. Conserva resultados sin secretos e imágenes en
`frontend/test-results/` (ignorado). No registra tokens ni mensajes completos.
El auxiliar curl propio se detiene al finalizar; no elimina bases ni volúmenes.

### Fechas y zona horaria

Correos distingue Creado, Enviado y Último intento. Todas las pantallas muestran
instantes en `America/Santo_Domingo`, aunque el equipo esté en UTC u otra zona.
Por ejemplo, `2026-11-23T03:19:37Z` se muestra como 22/11/2026, 11:19:37 p. m.
La base sigue guardando UTC; no se modifican registros para ajustar la vista.
Una fecha de API sin zona muestra una advertencia, no una conversión adivinada.
Los filtros y formularios de horarios se interpretan como calendario dominicano
y se convierten a UTC una sola vez, antes de enviarlos.
