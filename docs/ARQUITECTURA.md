# NexSpace — Arquitectura y decisiones de diseño

NexSpace es la identidad comercial de SISReservasEspacios. Es un **monolito modular**, no
microservicios: un host ASP.NET Core y un DbContext SQL, con un frontend independiente.
Docker separa procesos de infraestructura, no convierte los módulos en servicios distribuidos.

## Componentes reales

```mermaid
flowchart LR
  U[Evaluador / navegador] --> W[React TypeScript / Nginx]
  W -->|/api mismo origen| A[ASP.NET Core / Session Bearer]
  S[Swagger] --> A
  A --> C[Controllers / DTO / autorización]
  C --> V[Services por módulo]
  V --> D[EF Core / SISReservasDbContext]
  D --> Q[(SQL Server / metadatos / cola / auditoría)]
  V --> F[(Documentos / volumen)]
  P[EmailDispatcher / scope] --> E[EmailSender / reclamo SQL]
  E --> Q
  E --> M[SMTP / Mailpit]
  V -->|PlanificacionService / HttpClient| X[WeatherAPI opcional]
```

- `frontend/src/pages`: pantallas por módulo; `components`: UI/dialog/tablas/charts; `app`: sesión,
  temas y queries; `lib`: API, fechas, tipos, auditoría y presentación. React19, TypeScript5.9,
  Vite8, React Query, Router, Recharts, Tailwind, Lucide. Versiones exactas en package-lock.
- `backend/SISReservas.Api/Controllers`: rutas, modelos de entrada y respuestas HTTP; no define
  mapas de transición ni calcula reportes. `DTOs`: contratos sin exponer rutas/contraseñas.
- `Services`: reglas de Acceso, Permisos, Reservas, Documentos, Notificaciones, Correo, Reportes,
  Auditoría. `Security`: hash/tokens/SessionAuthenticationHandler/política de contraseñas.
- `Models`, `Data`, `Migrations`: entidades, configuración SQL, arranque y nueve migraciones.
  Fechas de instantes UTC, datetime2(7); `Serialization/UtcDateTimeJsonConverter` declara Z
  al devolver valores SQL Unspecified sin desplazar ticks. DateOnly no se transforma.
- `Hosting/BusinessModule`: extensión parcial opcional del negocio; `Data/Reservas`,
  `Models/Reservas`, `DTOs/Reservas`, `Controllers/Reservas` se excluyen al compilar CoreOnly.
- `Infrastructure/ControlledErrorMiddleware`: frontera de errores, especialmente infraestructura
  de reportes, sin exponer consultas/trazas/rutas al cliente.

## Flujo HTTP y seguridad

```mermaid
sequenceDiagram
  participant UI as React
  participant API as Session / autorización
  participant C as Controller
  participant SV as Service
  participant DB as DbContext / SQL
  UI->>API: Bearer opaco + DTO
  API->>DB: Validar sesión, vigencia y usuario
  API->>C: Claims con identidad y rol
  C->>SV: Actor autenticado y entrada validada
  SV->>DB: Comprobar rol/propiedad y reglas
  SV->>DB: Consultar / guardar con auditoría cuando corresponde
  DB-->>SV: Resultado
  SV-->>UI: DTO o rechazo controlado por Controller
```

El token está solo en memoria, no localStorage; Query cache se limpia al cambiar de usuario.
Recargar exige iniciar sesión otra vez. Solo tema se persiste. Contraseñas nunca se guardan en el
navegador por la aplicación. Un Estándar no obtiene datos administrativos manipulando un ID.
La autorización se repite en servicios, además de los atributos HTTP. Nginx usa el origen API
interno, sin CORS abierto ni claves privadas VITE_. Desarrollo loopback no equivale a hardening
para Internet: HTTPS, proveedor SMTP y operación real requieren configuración de despliegue.

## Registro, activación, login y logout

```mermaid
sequenceDiagram
  participant U as Usuario
  participant A as AuthService
  participant DB as SQL
  participant E as Despachador / SMTP
  U->>A: Registro con clave privada
  A->>DB: Usuario inactivo + token de activación + correo en cola
  E->>DB: Reclamar pendiente
  E->>U: Mailpit recibe enlace
  U->>A: Activar con enlace de un uso
  A->>DB: Activar y consumir token
  U->>A: Login
  A->>DB: Verificar hash/activo/bloqueo, crear sesión
  A-->>U: sessionToken opaco
  U->>A: Logout con Bearer
  A->>DB: Revocar sesión
```

Correo SMTP no se ejecuta dentro del registro/resolución/reserva. Solicitar recuperación genera
código de seguridad en cola incluso con correo opcional desactivado. Completar reset consume
código, cambia credencial y revoca sesiones; inicio administrativo y finalización son eventos
separados. Auditoría contiene cambios verificables y marcas temporales, nunca el secreto.

## Permisos y reservas

```mermaid
sequenceDiagram
  participant U as Estándar
  participant P as SolicitudPermisoService
  participant DB as SQL / NotificacionService
  participant A as Administrador
  U->>P: Solicitar ReservarEspacios (4)
  P->>DB: Solicitud pendiente + notificar administradores
  A->>P: Aprobar solicitud ajena
  P->>DB: Transición centralizada, concesión y auditoría atómica
  DB-->>U: Notificación propia / correo opcional
  U->>DB: ReservaService consulta PermisoService
  DB-->>U: Permiso efectivo: puede crear
```

```mermaid
flowchart TD
  R[Crear reserva] --> P[Sesión / rol / permiso efectivo]
  P --> V[Espacio activo, fechas UTC futuras y ordenadas]
  V --> O[Conflicto: inicio nuevo menor fin existente y fin nuevo mayor inicio existente]
  O -->|Sin solapamiento| PE[Pendiente]
  PE -->|Admin y condición vigente| CO[Confirmada]
  PE -->|Propietario o Admin| CA[Cancelada terminal]
  CO -->|Propietario o Admin| CA
  CO -->|Sistema después de finalizar| CM[Completada terminal]
```

`TransicionesReserva.AsegurarPermitida` es la única tabla de transiciones; los servicios verifican
condiciones/autorización. Permisos tiene su propia máquina independiente. Confirmar revalida
espacio/intervalo/otras reservas. Intervalos adyacentes son válidos. No hay endpoint Completar.
Administración de espacios añade versión GUID y transacciones serializables: desactivar con
reservas activas se rechaza; errores concurrentes se convierten en conflicto recuperable.
Consulta global Admin filtra/pagina en SQL; Estándar mantiene consulta propia.

## Correo persistente y límites

```mermaid
flowchart LR
  OP[Operación de negocio] --> Q[(Cola SQL Pendiente)]
  T[Despachador habilitado] --> L[Seleccionar lote <=20]
  L --> C[UPDATE condicional / reclamo GUID / 2 minutos]
  C --> S[SMTP máximo 20 segundos]
  S -->|Aceptado| E[Enviado + fecha UTC]
  S -->|Falla y menos de 3 intentos| Q
  S -->|Tercer intento| F[Fallido]
```

Cada intento reclama atómicamente; procesos simultáneos no toman el mismo reclamo. La cancelación
con aceptación SMTP incierta puede permitir reentrega tras vencer el reclamo: no se promete
exactly-once entre SQL y SMTP. SMTP no tiene transacción distribuida con SQL. Máximo3 intentos,
sin reintento infinito; diagnósticos sanitizados, sin cuerpos privados en cola administrativa.
Mailpit solo captura local; no se verifica entrega externa. Preferencia desactiva correo opcional,
no notificación interna ni seguridad. Pruebas reales detienen solo Mailpit aislado y lo restauran.

## Persistencia atómica de auditoría

```mermaid
sequenceDiagram
  participant S as Service autorizado
  participant D as Mismo DbContext
  participant Q as SQL / transacción
  S->>D: Leer estado anterior, validar versión y reglas
  S->>D: Preparar cambio y RegistroAuditoria sanitizado
  D->>Q: SaveChanges dentro de la misma transacción
  alt Creación con ID generado
    D->>Q: Insertar entidad y obtener ID
    D->>Q: Insertar auditoría con ID real
  end
  alt Todo válido
    D->>Q: Commit
  else Falla entidad o auditoría
    D->>Q: Rollback de ambos
  end
```

No son dos operaciones independientes. Para espacios nuevos las dos escrituras se encierran
en una transacción; referencia GUID estable enlaza auditoría y el ID entero real está en JSON.
Core usa referencias GUID sin depender del tipo Espacio. Sin cambio real no se crea evento ni
se altera versión. Lectura de notificación usa UPDATE condicional para conservar primera fecha.
La inmutabilidad es de aplicación/DbContext: no protege frente a un DBA externo con permisos SQL.
Documentos conservan archivo tras eliminación lógica; SQL y filesystem no son una transacción
universal, por eso se controlan errores/compensación de creación y se prueban sus efectos.

## SQL y Core independiente

Una sola solución y ensamblado no impide modularidad verificable. `CoreOnly=true` excluye realmente
fuentes de Reservas, mantiene Program real y implementaciones Core. Registro e inicialización
separados por extensión parcial. El reporte de solicitudes funciona sin modelo de Reservas.
La vista Core se compara con snapshot histórico y solo admite la omisión de las tablas del negocio;
no ejecuta drops ni ignora discrepancias arbitrarias. Migraciones históricas permanecen intactas.
`Validar-Practica5.ps1 -CoreOnly -Auditoria` demuestra arranque, HTTP, SQL, SMTP y persistencia.
No se considera suficiente esconder rutas o compilar clases aisladas con stubs.

`DatabaseStartup` autentica en master, adquiere bloqueo de sesión para creación/migración, espera
catálogo ONLINE y acceso efectivo con límite; clasifica transitorios y falla ante errores permanentes.
EF aplica migraciones reales, no EnsureCreated. La base existente no se borra para resolver1801.

## Reportes, fechas y errores

Reportes agrupan/suman en SQL y recortan reservas al periodo `[inicio,fin)`, reconstruyendo ticks mediante DATEDIFF(second) más las diferencias de componentes de
milisegundo, microsegundo y nanosegundo/100. Esto preserva datetime2(7); no usa DATEDIFF(second) aislado.
Estándar solo propio/Admin global. Fechas de calendario de reportes/auditoría son UTC; Hasta incluye
todo el día sin desbordar DateOnly.MaxValue. Calendario de reservas UI usa Santo Domingo y convierte
sus límites con biblioteca de zona, no restando4horas. Instantes JSON incluyen Z.

Frontend `lib/api.ts` conserva ApiError.status técnico y traduce presentación según contexto;
valida texto seguro antes de mostrar mensajes de negocio. No imprime respuestas JSON, SQL,
trazas, variables ni códigos HTTP. `lib/weather.ts` convierte fallos de infraestructura meteorológica
en estado neutral, sin ocultar validación/autorización. Backend conserva códigos para Swagger/tests.

## Reglas de diseño académicas

Se distingue texto oficial suministrado de inferencias. No se inventan definiciones ausentes.

| Regla disponible | Aplicación / verificación |
| --- | --- |
| RD-02 negocio fuera de presentación | Controllers y React delegan reglas en Services; suite sin UI |
| RD-03 Core independiente del negocio | Exclusión real CoreOnly y ejecución del host real, SQL/SMTP |
| RD-04 transiciones en un punto | TransicionesReserva y tabla independiente de solicitudes |
| RD-06 autorización servidor por operación | Session, roles y propiedad tanto HTTP como servicios |
| RD-07 validar entrada externa | DTOs, servicios, enums/fechas/tamaño/IDs; rechazos controlados |
| RD-08 errores comprensibles sin internos | Middleware y traductor frontend; pruebas de fallos |
| RD-09 datos sobreviven reinicio | Volúmenes SQL/documentos y comparación de bytes/IDs tras down/up |
| RD-10 credenciales de entorno | Configuración ignorada; ejemplos ficticios; revisión del contenido público |
| RD-11 criterio único fechas | UTC almacenado/JSON Z; presentación Santo Domingo explícita |
| RD-12 Core comprobable sin host completo | xUnit y probes independientes; integración adicional no los sustituye |
| RD-01 y RD-05 | Definiciones oficiales completas no disponibles en las fuentes utilizadas; no se certifican por inferencia |

Una ausencia de secretos en el árbol candidato no prueba por sí sola que todo el historial carece
de ellos. La revisión histórica razonable se informa separadamente y sin imprimir valores.

## Decisiones de diseño y limitaciones

- Se reutiliza arquitectura, no se introduce repositorio genérico ni microservicios sin necesidad.
- JWT no se requiere: sesión revocable y rol se verifican con servidor SQL.
- Un volumen persiste, pero no es backup; Mailpit temporal es distinto de cola SQL persistente.
- WeatherAPI es externa opcional; una respuesta simulada valida reglas, no conectividad real.
- Auditoría de negocio explica quién cambió datos; Git explica quién cambió código. Son historias
  diferentes, comparadas en la bitácora académica con evidencia real.
- Roles, estados, migraciones y rutas históricas no se renombran por adoptar NexSpace.
- Las ramas académicas y mutantes conservan su historia; main integra mediante merges normales.
