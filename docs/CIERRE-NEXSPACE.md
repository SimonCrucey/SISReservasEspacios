# Cierre local de NexSpace — 1 de diciembre de 2026

Versión acumulada de SISReservasEspacios preparada para revisión y publicación posterior.
No se ejecutó push ni se modificaron etiquetas académicas. Este informe distingue ejecuciones,
correcciones de documentación y límites; no garantiza una calificación ni disponibilidad externa.

## Estado inicial y conservación

- Worktree de trabajo: `frontend-portafolio`, rama `codex/frontend-portafolio`, base académica
  Asignación4 (`716d010`). Había 6 archivos modificados y61 nuevos,67 en total, de las ampliaciones.
- main local y remoto: `5270847d0b5d5ee47debe0cf4f726ec1ce85cb79`, sin divergencia al consultar origin.
- frontend anterior: `55e912961f9a25adbb15e24e77fe856a663a38b8`; no había rama frontend remota.
  Incluía React JavaScript, utilidades UTC y administración inicial de espacios; faltaban las
  correcciones posteriores de SQL, CoreOnly y auditoría.
- Respaldo recuperable público local: `nexspace-20261201-125446`, bajo
  LOCALAPPDATA/SISReservasEspacios/Respaldos:67 archivos, patch y referencias.
  Se conservó el respaldo anterior `frontend-antes-ampliacion-20261201-114901`.
  No incluyen el `.env` privado y no forman parte de lo que se publicará.
- El worktree original sigue en `codex/estable-practica5-docker` (`0b887de`), con los mismos
  archivos sin seguimiento: docker-compose.estable.yml, docker-estable.env.example,
  docs/ENTORNO-ESTABLE-PRACTICA5.md, frontend/ y scripts/docker-estable.ps1.
  No se incorporaron ni modificaron. Los otros worktrees académicos permanecen intactos.

## Consolidación e historial

No se reemplazó main ni frontend mediante reset. Se conservan los dos merges normales y sus padres.

| Commit | Contenido |
| --- | --- |
| 628c0c4 | Espacios administrativos, consulta global, auditoría atómica y pruebas de ampliación |
| 39e9bd8 | Frontend TypeScript, dependencias bloqueadas, Docker y pruebas |
| fca20a9 | Verificaciones y documentación previa de la ampliación |
| 3fcbf7a | Merge de frontend histórico;21 casos de servicio adaptados y conservados |
| 3a37e07 | Marca NexSpace, mensajes seguros, clima opcional y presentación de correo |
| 1f3c337 | Merge de main y línea académica/portafolio preservando ambos historiales |
| 5eda839 | Imports no usados, controles de identidad y tamaño de logotipo |
| 514ef93 | README y guías de evaluación/backend/arquitectura; probe SQL reproducible |
| 69dbe98 | Recorrido de cancha/equipo, marca/clima; retiro de fallback SQL de aprovisionamiento E2E |
| 7da1a71 / c23ab7f | Compatibilidad de formato CRLF de clones Windows y formato de esa configuración |
| 3b57c26 | Aclaración de nuevo login después de revocación administrativa |
| ed2af8b | Monograma decorativo anterior sustituido y enlaces de guías históricas rebajados a su ubicación |

El commit de cierre documental se identifica con `git log -1` en main; no se escribe su propio SHA
circular dentro de este archivo. `git log --graph --oneline --decorate --all` muestra el historial completo.

### Conflictos y decisiones

- Frontend antiguo:11 conflictos. DatabaseStartup conserva bloqueo SQL y clasificación transitoria;
  Program mantiene CoreOnly y auditoría; UTC conserva entradas inválidas controladas; script integral
  mantiene auditoría/CoreOnly/cinco ciclos. Se compararon individualmente, sin estrategia global ours/theirs.
- Se conserva una sola aplicación TypeScript. Los fuentes JavaScript y el Compose web anterior
  siguen accesibles por el segundo padre `55e9129`, no se cargan junto a Vite/router actuales.
  Los21 casos históricos de EspacioServiceTests se portaron al servicio con versión/auditoría,
  conservando sus comportamientos útiles. No se retiraron pruebas para ocultar fallos.
- Main: conflictos en README y Program. Program conserva extensión modular y auditoría académica;
  README profesional reemplaza instrucciones antiguas, archivadas en docs/entregas.
- Las guías JavaScript antiguas se identifican como históricas, no como instrucciones actuales.
  Las ramas auxiliares y respaldos se conservan: no se eliminaron referencias.

## Cambios de producto

- NexSpace en logo vectorial N, favicon, título/metadatos, autenticación, sidebar y pie de página.
  El correo muestra remitente/asunto NexSpace sin cambiar dirección SMTP, credenciales ni contenido secreto.
- Mensajes por estado/contexto, conservando explicaciones seguras de negocio y ocultando internos.
  Los códigos HTTP reales permanecen en API/Swagger/pruebas, no en textos de éxito/error del producto.
- WeatherAPI opcional: estado neutral exacto ante falta de clave o infraestructura; no sustituye
  validación/autorización ni bloquea disponibilidad. No se inventan condiciones meteorológicas.
- Espacios y recursos: metadatos, versiones y auditoría; reservas globales solo Admin, filtros y
  paginación SQL. Capacidad informativa. Se conservan reglas anteriores y nueve migraciones.
- Compose base backend; overlay frontend/Mailpit; overlay de red solo opcional. Preferencias públicas
  5178/15201/8025, loopback; no se aplicaron al entorno personal durante esta consolidación.

## Ejecuciones reales

| Validación | Resultado | Evidencia / alcance |
| --- | --- | --- |
| Restauración y build .NET desde clon | 0 errores,0 advertencias | Clon local nuevo del candidato, SDK10 |
| xUnit completo | 280 aprobadas,0 fallidas,0 omitidas | 259 anteriores +21 casos históricos conservados |
| Vitest final | 49 aprobadas,0 fallidas | 27 anteriores +21 de presentación +1 de decoración |
| TypeScript y build de producción | Correctos | Clon Windows; imports no usados también comprobados |
| Formato | Correcto tras corrección CRLF | .prettierrc.json endOfLine:auto; no se omitieron archivos |
| Regresión integral SQL/HTTP/SMTP | 309 PASS | [Resultado sanitizado](evidencias/nexspace/integracion.json) |
| CoreOnly real con auditoría | 127 PASS | [Resultado](evidencias/nexspace/coreonly.json); Program real, sin tipos de Reservas |
| SQL ampliación | 24 PASS | [Resultado](evidencias/nexspace/sql-portafolio.json): rollback real, concurrencia, ID generado, upgrade8→9 |
| Playwright Docker en clon | 12 recorridos aprobados | Ambos roles; marca, documentos, permisos, reservas, correo, temas/móvil, persistencia |
| Backend desde otro clon / SQL nuevo | 94 comprobaciones aprobadas | [Resultado](evidencias/nexspace/backend-clon-limpio.json); sin frontend |
| Comando README en PowerShell5.1 real | 9 migraciones,exit0 | Comando copiado literalmente; sin tubería/BOM ni secreto en salida |
| Persistencia | Correcta | Cinco ciclos integral, down/up UI y backend; bytes/IDs/estado conservados |
| WeatherAPI sin clave | Correcto | API real503; UI neutral, sin variable/configuración expuesta |
| Fallo meteorológico controlado | Correcto | Simulación de respuesta en Playwright; no se presenta como consulta externa real |
| Inspección visual | Correcta | [Acceso](evidencias/nexspace/capturas/acceso.png), [clima Estándar](evidencias/nexspace/capturas/clima-neutral-estandar.png), [Admin claro](evidencias/nexspace/capturas/calendario-administrador-claro.png), [móvil](evidencias/nexspace/capturas/estandar-movil.png) |

Los309/127 casos ejecutaron los fuentes backend/script de `1f3c337`; Git comprobó que no cambiaron
hasta el candidato posterior. El clon de pruebas comenzó en69dbe98 y avanzó por fast-forward para
comprobar las correcciones. Los12 recorridos terminaron antes del cambio puramente decorativo
`S /`→`N`; después se repitieron49 pruebas, build/formato y captura real de esa pantalla.
No se atribuyen pruebas anteriores a un backend diferente. El cierre posterior es documental.

### Qué falló durante la revisión y cómo se resolvió

- Protección E2E rechazó el nombre nuevo del proyecto antes de actuar. Se admitió ese patrón
  explícito manteniendo loopback y validación de etiquetas Docker. No se tocó el entorno personal.
- Un intento de Playwright se inició antes de terminar npm ci: se esperó instalación y se repitió.
- Clon Windows: Prettier rechazaba CRLF. Se corrigió la configuración y pasó desde el clon.
- Recorrido backend intentó usar una sesión revocada tras cambio de rol: recibió401 correctamente.
  Se aclaró nuevo login y se repitió en una base nueva; no se debilitó autorización.
- El verificador auxiliar buscó un asunto de recuperación para un restablecimiento administrativo:
  se contrastó el asunto real Restablecimiento de contraseña y se repitió con otro entorno nuevo.
- Una red temporal propia ocupaba el CIDR; se liberó solo esa red con down sin eliminar volúmenes,
  conservando sus datos. Ninguna red o volumen ajeno se eliminó.
- Inspección visual encontró monograma decorativo antiguo; corregido y protegido con prueba nueva.
  La prueba se adaptó a la lectura real de archivos de Vitest, sin desactivarla.
- La revisión automática impidió copiar resultados temporales íntegros. Se inspeccionó estructura,
  comprobó ausencia de marcadores sensibles y exportaron solo campos permitidos; se omitió Sesion,
  cuerpos, encabezados, destinatarios y consultas con tokens.

## Simulación documentada

Se utilizaron dos clones locales completamente nuevos porque la versión aún no se publica.
Esa es la única diferencia respecto al origen GitHub del README. Cada modalidad tuvo proyecto,
base, volúmenes, cuentas y puertos nuevos. No se copiaron configuraciones personales.

La simulación frontend se ejecutó mediante recorridos de navegador automatizados, contrastados
con las fases de la guía, no se presenta como una revisión humana independiente. El segundo
recorrido usó peticiones HTTP de la guía backend, Mailpit y la CLI real de primer Admin, sin UI.
Los cambios administrativos obligan nuevo login; no se usa SQL para activar o escalar cuentas.
La única respuesta simulada es el fallo controlado de proveedor para comprobar presentación;
el caso sin clave, SQL, SMTP, permisos, reservas, documentos y persistencia usaron servicios reales.

### Seis frentes acumulados

1. Registro/activación: SMTP recibido realmente en Mailpit, enlace de un uso.
2. Login/logout, rol: sesión válida/revocada y rechazo administrativo a Estándar.
3. Recuperación: mensaje recibido, código de un uso, clave antigua rechazada, nueva aceptada.
4. Permisos: crear/aprobar/rechazar y resolución terminal inválida rechazada.
5. Negocio: reserva autorizada, conflicto y transición prohibida sin modificar estado.
6. Documentos: subida/descarga autorizada y conservación idéntica tras down/up.

## Seguridad, conservación y límites

- 20 objetos de etiquetas comparados con respaldo inicial:sin cambios. Incluye asignacion4→716d010,
  asignacion3→5a73130 y practica5→0b887de. main/frontend conservan ancestros de ambas líneas.
- Las ocho migraciones históricas y diseñadores no cambiaron; solo se añadió la novena y snapshot.
- Revisión razonable de árbol e historial accesible: sin marcadores de claves privadas/tokens/API keys
  reales; `.env` no está versionado ni aparece en su historial. No equivale a auditoría forense universal.
- No se leyeron `.env` privados ni credenciales; ejemplos son ficticios. Frontend no recibe claves privadas.
- Contenedor personal API observado:930b1ca817f4…,inicio2026-12-01T16:40:55.997230022Z, sin cambios
  durante la verificación; no se ejecutaron migraciones, escrituras ni recreaciones en sis-portfolio.
- Recursos temporales propios se detuvieron y sus volúmenes se conservaron. Evidencias crudas privadas
  permanecen fuera de Git. No se publicó nada.

| Estado | Punto |
| --- | --- |
| Verificado | Compilación, suites, SQL, CoreOnly, correo local, roles, persistencia, identidad y guías |
| Pendiente | Publicación de main/frontend: requiere autorización final |
| Pendiente | Actualizar entorno personal: procedimiento con backups, no ejecutado sin aprobación |
| Pendiente | Certificar consulta WeatherAPI externa con clave válida; no se usaron secretos privados |
| No aplicable | Garantizar entrega de correo a buzones externos usando Mailpit local |
| No verificable con fuentes disponibles | Texto oficial completo de RD-01 y RD-05; no se inventaron definiciones |
| Bloqueado | Ningún bloqueo técnico confirmado para revisión local; publicación deliberadamente no autorizada |

Mailpit temporal puede perder capturas al recrearlo, aunque SQL conserve cola/usuarios. SMTP no
permite garantizar exactly-once ante aceptación incierta. Capacidad no es inventario; calendario
paginado no representa toda la base simultáneamente. Intermitencia histórica de ConfiguracionCorreoTests
no se declara resuelta por una ejecución verde. El entorno de desarrollo loopback no es despliegue
endurecido para Internet. Las instrucciones históricas se conservan como historia, no como guía vigente.

## Reproducción y comandos finales

Inicio, cuentas y pruebas:[README](../README.md), [evaluación](GUIA-EVALUACION.md),
[backend](GUIA-BACKEND.md), [arquitectura](ARQUITECTURA.md). Actualización personal segura,
**pendiente de autorización**:[procedimiento con backups](../frontend/AMPLIACION.md#actualización-personal-pendiente-de-autorización).

Cuando se autorice publicar, desde el worktree final limpio, comprobar primero que origin no avanzó:

```powershell
git fetch origin main
git log --oneline --left-right main...origin/main
git push origin refs/heads/main:refs/heads/main refs/heads/frontend:refs/heads/frontend
```

No usar force ni publicar respaldos/ramas auxiliares/etiquetas. Si el remoto contiene trabajo nuevo,
detenerse y comparar antes de publicar. Estos comandos de push **no se ejecutaron**.
