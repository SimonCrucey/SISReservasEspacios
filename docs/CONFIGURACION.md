# Configuración y operación técnica de NexSpace

Referencia vigente. Desde la raíz, prepara primero el [contexto Compose único](INSTALACION.md#contexto-compose-único).
Todos los comandos `docker @compose` siguientes reutilizan exactamente proyecto, .env, puertos y archivos
seleccionados. No sustituyas esa variable por un `docker compose` con proyecto implícito.
No publiques la salida de `docker compose config`, pues puede contener credenciales.

## Configuración

Solo `.env.example` es público. Copiarlo crea `.env` ignorado; no lo publiques ni lo incorpores
a imágenes, capturas o evidencias. La contraseña SQL de ejemplo es ficticia, para una instalación
local nueva. Cambiarla en `.env` **no cambia la contraseña de una base ya existente**.
No reemplaces configuración ni datos de una instalación existente para seguir esta demostración.

| Variable | Propósito |
| --- | --- |
| MSSQL_SA_PASSWORD | Credencial SQL del entorno nuevo; usa una privada fuera de la demo local |
| APP_PORT / FRONTEND_PORT / MAILPIT_HTTP_PORT | 15201 / 5178 / 8025 en el ejemplo |
| EmailDispatcher__Enabled | true: procesar cola después de configurar el destino SMTP |
| SMTP_HOST / SMTP_PORT / SMTP_FROM | mailpit / 1025 / remitente ficticio; nombre visible NexSpace |
| SMTP_ENABLE_SSL / SMTP_USE_AUTH | false para Mailpit interno; configurar según proveedor real |
| SMTP_USERNAME / SMTP_PASSWORD | Vacíos para Mailpit; credenciales solo en configuración privada |
| WEATHER_API_KEY / WEATHER_LOCATION | Integración opcional; clave vacía / ubicación de ejemplo del recinto |
| DOCKER_TEST_SUBNET | Solo overlay opcional de red; no es necesario en una instalación normal |

En Compose la conexión usa `sqlserver,1433`, el directorio de documentos `/app/data/documentos`
y `AppBaseUrl=http://localhost:<APP_PORT>`. El volumen SQL es `sql-data` y los archivos usan
`documentos-data`, ambos con prefijo del proyecto Compose. No contienen datos del repositorio.

## SQL Server y migraciones

Se aplican automáticamente antes de atender HTTP, con bloqueo en master y espera acotada
por recuperación del catálogo. Nunca se utiliza EnsureCreated ni se elimina una base.
Para verificar el historial en **PowerShell 5.1**, copia literalmente esta línea (sin tubería de texto,
para evitar BOM U+FEFF). No muestra la contraseña:

```powershell
docker @compose --% exec -T sqlserver sh -c "SQLCMDPASSWORD=$MSSQL_SA_PASSWORD; export SQLCMDPASSWORD; exec /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -C -b -d SISReservasEspacios -Q 'SELECT MigrationId FROM __EFMigrationsHistory ORDER BY MigrationId;'"
```

| Migración | Alcance |
| --- | --- |
| 20261004141300_InitialAccessControl | Usuarios, tokens y correo inicial |
| 20261004152153_AddSessions | Sesiones |
| 20261019220956_AgregarGestionPermisos | Solicitudes y permisos |
| 20261101193103_AgregarEspaciosYReservas | Negocio de reservas |
| 20261109203709_AgregarDocumentos | Documentos |
| 20261122190020_AgregarNotificaciones | Bandejas y preferencias |
| 20261122190414_AmpliarColaCorreos | Reclamos y reintentos |
| 20261128191946_AgregarHistorialAuditoria | Historial inmutable |
| 20261201155236_AmpliarGestionEspacios | Metadatos, versión y referencia de auditoría de espacios |

Las ocho primeras son históricas; la novena es aditiva de portafolio. No se modifican para
cambiar el modelo CoreOnly. Véase la explicación de independencia en arquitectura.

## Correo y WeatherAPI

Mailpit captura SMTP real dentro del entorno local; no reenvía correo externo. Su interfaz
permite recibir activación y recuperación. Su buzón es **temporal**, sin volumen: recrearlo puede
perder mensajes capturados, aunque la cola SQL y los usuarios persisten. No publiques el buzón
ni tokens. Registro y recuperación deben comprobarse con mensajes recibidos, no leyendo la cola.

WeatherAPI es opcional. Obtén una clave en [WeatherAPI](https://www.weatherapi.com/), configúrala
solo en `WEATHER_API_KEY` de `.env`; ajusta `WEATHER_LOCATION` a ciudad o coordenadas del recinto.
Después ejecuta:

```powershell
docker @compose up -d --force-recreate api
```

En Espacios y recursos selecciona una **cancha**, un intervalo futuro dentro de los tres días
consultados y Planificación exterior. El backend consulta pronóstico horario y disponibilidad:
recomienda si lluvia <60% y viento <40 km/h y existe cobertura completa. No garantiza el clima.
Sin clave, cobertura o proveedor disponible, el frontend muestra un estado neutral y permite
consultar disponibilidad/reservar por las reglas normales; nunca inventa datos meteorológicos.
La verificación final sin credenciales privadas no certifica una consulta externa real.

## Pruebas

Suite backend completa con un comando, sin iniciar API ni SQL Server:

```powershell
dotnet test SISReservasEspacios.slnx
```

Compilar/restaurar: `dotnet restore SISReservasEspacios.slnx`, `dotnet build SISReservasEspacios.slnx`.
Las pruebas SMTP xUnit usan loopback y requieren puertos locales disponibles. La intermitencia
histórica de `ConfiguracionCorreoTests` no se declara resuelta por una ejecución satisfactoria.

Desde la raíz, frontend:

```powershell
npm --prefix frontend ci
npm --prefix frontend run typecheck
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix frontend run format:check
```

Integración real, en proyectos y volúmenes **nuevos** propios del script:

```powershell
.\tests\integracion\Validar-Practica5.ps1 -Auditoria
.\tests\integracion\Validar-Practica5.ps1 -CoreOnly -Auditoria
.\tests\integracion\Validar-PortafolioSql.ps1
```

Requieren Docker y PowerShell; no reutilizan `.env` privado. Si hay conflicto de redes añade
`-SubredDocker <CIDR-libre>`. El primer verificador incluye SQL, HTTP, Mailpit, auditoría y cinco
ciclos de persistencia. El segundo compila y ejecuta Program real sin tipos de Reservas.
El tercero verifica ampliación, transacciones y concurrencia SQL. Conservan evidencias locales
y volúmenes, deteniendo sus contenedores. No publiques evidencias crudas con tokens.
Playwright y revisión visual: [guía de evaluación, comprobaciones técnicas](GUIA-EVALUACION.md#fase-10-comprobaciones-técnicas).
Los resultados históricos están identificados por versión; no son nuevas pruebas del candidato.

## Persistencia, apagado y reinicio

Crea una reserva y sube un documento antes. Copia sus identificadores en tus notas privadas.
Desde la misma raíz, tras preparar el contexto `$compose` de tu instalación:

```powershell
docker @compose down
docker @compose up -d
```

Inicia sesión nuevamente; verifica reserva, descarga idéntica del documento, permisos y auditoría.
No elimines volúmenes. Mailpit temporal no forma parte de esa garantía. Un volumen no es una
copia de seguridad: antes de actualizar un entorno personal utiliza backups SQL y de documentos
según [procedimiento de actualización](../frontend/AMPLIACION.md#actualización-personal-pendiente-de-autorización).
No apliques automáticamente el entorno de demostración sobre `sis-portfolio`.

## Desarrollo local

API: Visual Studio con .NET 10 o `dotnet run --project backend/SISReservas.Api --launch-profile http`.
Swagger local http://localhost:5054/swagger. Usa una base LocalDB nueva e independiente y variables
del proceso para conexión/SMTP/AppBaseUrl; [guía local](control-acceso-local.md).
Migraciones locales explícitas con EF CLI 10 solo hacia la base local elegida; no hacia Docker personal.
Frontend opcional: `npm --prefix frontend ci`, después `npm --prefix frontend run dev` (5173),
proxy API por defecto 5054; no configures claves privadas VITE_ ni guardes sesiones en localStorage.
El panel HTML anterior es una herramienta privada excluida de Git, no la interfaz de esta entrega.

## Solución de problemas

| Síntoma | Comprobación segura |
| --- | --- |
| API no lista | `docker @compose logs --tail 80 api`; esperar SQL y migraciones; no borrar catálogo |
| SQL rechaza contraseña en volumen existente | Conservar credencial original; cambiar .env no resetea SQL |
| Puerto ocupado | Ajustar los tres puertos antes de arrancar un proyecto nuevo |
| Docker sin subredes | Usar overlay opcional con CIDR libre; no borrar redes ajenas |
| No llega activación | Revisar Mailpit, cola administrativa y despachador; no activar mediante SQL |
| Login no da sesión | Activar por correo; respetar bloqueo; recuperación legítima si olvidaste clave |
| API reiniciada, frontend no conecta | Nginx resuelve api de nuevo; espera unos segundos y reintenta |
| Sesión perdida al recargar | Deliberado: token solo en memoria; inicia sesión otra vez |
| Estado de clima neutral | Integración opcional; revisar configuración técnica, no es una reserva fallida |
| Error U+FEFF en sqlcmd | Usar el comando anterior sin tubería y PowerShell 5.1 |
| Datos de tabla/calendario incompletos | Paginación explícita; gráficos de página no inventan totales globales |


Origen técnico: [README conservado de 6063737](entregas/guia-nexspace-6063737.md).
