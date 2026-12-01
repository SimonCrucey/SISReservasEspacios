# NexSpace — Guía de evaluación

Guía vigente del proyecto acumulado en main. Las etiquetas académicas son fotografías históricas;
no se deben mover para evaluar las ampliaciones. Este recorrido usa datos ficticios y servicios reales.
No se requiere Swagger para las acciones de interfaz. Las comprobaciones SQL/concurrencia/CoreOnly
son técnicas y se identifican por separado. Consulte primero [README](../README.md).

## Fase 1: preparación y cuentas

1. **Evaluador / terminal.** Clona main y ejecuta el inicio rápido del README (scripts opcionales o procedimiento manual).
   Conserva su proyecto Compose, archivos y puertos en todas las operaciones. Usa instalación/proyecto nuevos, no `sis-portfolio`.
   NexSpace 5178, API 15201 y Mailpit 8025 deben responder. Cambia puertos antes si están ocupados.
2. **Anónimo / Registro.** Crea `Alex Evaluador`, `alex-admin@test.invalid` y una contraseña privada
   elegida durante la evaluación (al menos ocho caracteres, letra y número). No hay contraseña fijada.
   Esperado: confirmación de registro, cuenta aún no autorizada para iniciar sesión.
3. **Anónimo / Mailpit.** Abre http://localhost:8025, encuentra el mensaje a esa dirección con remitente
   visible NexSpace. Copia su enlace en Activar cuenta; o ábrelo para ejecutar la activación API.
   Esperado: activación correcta; repetir el mismo enlace se rechaza. No publiques el enlace.
4. **Operador / terminal raíz.** Solo después de activar la cuenta y antes de existir otro Administrador:

   ```powershell
   .\Crear-Administrador.ps1 -Correo alex-admin@test.invalid
   ```

   Si instalaste manualmente, prepara el [contexto único](INSTALACION.md#contexto-compose-único) y usa
   `docker @compose exec -T api dotnet SISReservas.Api.dll --administrador-inicial alex-admin@test.invalid`.
   La CLI comprueba cuenta activa, impide un segundo aprovisionamiento inicial, audita el cambio,
   revoca sesiones previas y no establece contraseñas. Se crea una cancha de evaluación si no hay espacios.
   Inicia sesión en NexSpace con esa cuenta; comprueba rol Administrador en el perfil.
5. **Anónimo / Registro y Mailpit.** Crea y activa `Sam Estándar`, `sam-estandar@test.invalid`.
   Repite con `Pat Auxiliar`, `pat-auxiliar@test.invalid` para pruebas de bloqueo/rol/desactivación.
   Cada contraseña se elige privadamente. Utiliza un navegador privado separado para el Estándar,
   o cierra sesión antes de cambiar de cuenta. Recargar pierde la sesión local deliberadamente.

## Fase 2: espacios y recursos

6. **Administrador / Espacios y recursos / Nuevo espacio.** Crea `Sala de estudio`, tipo Salón,
   descripción `Trabajo colaborativo`, ubicación `Edificio B`, capacidad 12; crea también
   `Cancha exterior` (Cancha, capacidad 20) y `Proyector móvil` (Equipo, sin capacidad).
   Esperado: activos, identificadores propios, visibles al Estándar. Capacidad es un metadato,
   no inventario ni validación de asistentes. Un nombre vacío o capacidad 0 se rechaza.
7. **Administrador / Detalles y administrar.** Edita ubicación/capacidad; confirma el cambio. Busca por
   nombre y filtra tipo/activo. Consulta Auditoría, entidad Espacio: `CrearEspacio` y `ModificarEspacio`
   muestran actor y valores reales anteriores/nuevos. El GUID de referencia vincula el evento con el
   detalle; el identificador entero del espacio figura en los valores. Versiones desactualizadas se
   rechazan, no sobrescriben silenciosamente otra edición.

## Fase 3: permisos

8. **Estándar / Reservas.** Intenta crear una reserva futura de una hora en Sala de estudio sin permiso:
   esperado rechazo. En Permisos solicita `Reservar espacios` (4). Mientras está Pendiente sigue
   rechazándose la reserva. **Administrador / Permisos:** recibe notificación, aprueba la solicitud
   del Estándar. **Estándar:** ve resolución/notificación y ahora puede reservar.
9. **Estándar / Permisos.** Solicita `Consultar usuarios` (3). **Administrador:** recházala con motivo
   `No requerido para esta evaluación`. **Estándar:** ve motivo y no obtiene el directorio. Repetir
   una resolución terminal desde API se rechaza; la interfaz no ofrece acciones inexistentes.
   Si se desea probar el directorio limitado, crea una nueva solicitud 3 y apruébala después.

## Fase 4: reservas

10. **Estándar / Espacios y recursos.** Selecciona Sala de estudio e intervalo **mañana 14:00–15:00,
    hora de Santo Domingo** (adapta siempre al futuro). Consulta disponibilidad y crea la reserva
    desde el enlace Reservar. Comprueba Mis reservas y calendario. **Administrador / Reservas:**
    cambia a Todas las reservas, busca propietario/espacio, filtra fechas/estado y abre el detalle.
    Confirma la Pendiente: debe pasar a Confirmada.
11. **Estándar / Nueva reserva.** Intenta mismo espacio mañana 14:30–15:30: rechazo por conflicto;
    intenta 15:00–16:00: permitido por adyacencia. Cancela esta segunda reserva. **Administrador:**
    intenta desactivar el espacio con la primera reserva vigente: rechazo específico. Cancela la
    primera; vuelve a desactivar y reactivar con confirmación: permitido, sin borrar reservas.
    Una Cancelada no puede confirmarse; el estado permanece intacto. Para probar directamente
    la transición prohibida usa el endpoint de la guía backend. Cancelada y Completada son terminales;
    Completada solo se alcanza internamente después del intervalo, sin botón que suplante al sistema.
    El calendario indica página/tamaño, no promete contener todas las reservas en una sola vista.
12. **Ambos roles / Cancha exterior.** Consulta disponibilidad y Planificación exterior con intervalo
    futuro. Sin clave externa debe verse `Pronóstico no disponible` y su explicación neutral,
    sin códigos ni variables técnicas; disponibilidad continúa funcionando. Con proveedor configurado,
    solo se muestran recomendaciones reales. Una prueba sin clave no certifica consulta externa.

## Fase 5: documentos

13. **Estándar / Documentos.** Crea un archivo local ficticio `evaluacion.txt` con `Documento de prueba`,
    súbelo y descárgalo; compara contenido. No admite ausencia/archivo vacío; máximo 10 MiB.
    **Administrador:** lo puede consultar; **Pat Auxiliar:** no lo ve y su descarga directa se rechaza.
    Elimina lógicamente un archivo de prueba: desaparece y no descarga, pero SQL/archivo se conservan.
    Mantén otro documento sin eliminar para la persistencia de la fase 9.

## Fase 6: seguridad y usuarios

14. **Administrador / Usuarios.** Cambia el rol de Pat a Administrador y de vuelta a Estándar;
    desactívalo y reactívalo. Observa auditoría y revocación de sesiones. No uses la cuenta principal
    para bloquearte: el sistema impide autodesactivación y cambios propios de rol indebidos.
    **Estándar:** no ve operaciones administrativas; una petición directa al endpoint tampoco las permite.
15. **Pat / Recuperar contraseña.** Solicita recuperación; recibe el código realmente por Mailpit,
    usa Restablecer contraseña y elige otra clave. La antigua se rechaza, la nueva funciona, el código
    no se reutiliza y una sesión anterior deja de servir. **Pat / Mi cuenta:** cambia contraseña usando
    la actual y verifica nueva sesión. **Administrador / Usuarios:** inicia restablecimiento de Pat;
    este lo completa desde su correo. Auditoría diferencia actor que lo inició y usuario que lo completó;
    no contiene contraseña/código/token. **Cuenta auxiliar:** cinco contraseñas incorrectas provocan
    bloqueo temporal; no debe recibirse sesión aunque el endpoint devuelva una respuesta de negocio.

## Fase 7: notificaciones y correos

16. **Ambos roles / Notificaciones.** Cada usuario ve solo su bandeja, marca una notificación leída,
    repite sin cambiar su primera fecha. Desactiva correo opcional y provoca otra solicitud/resolución:
    la bandeja interna continúa. Activación/recuperación son correos de seguridad y no se suprimen.
    **Administrador / Cola de correos:** observa estado, intentos y fechas, sin cuerpos secretos.
    **Mailpit:** verifica mensajes realmente recibidos. No confundas Encolado con Enviado/Recibido.
    La prueba controlada de fallo SMTP/reintentos está en el script de integración aislado de fase 10:
    detiene/restaura solo su Mailpit, verifica tres intentos y Fallido, no altera tu entorno de evaluación.

## Fase 8: reportes y auditoría

17. **Ambos roles / Reportes.** Consulta solicitudes y reservas en rango que incluya mañana.
    Administrador ve alcance global, Estándar solo propios; una cuenta sin datos obtiene ceros.
    Horas reservadas usa intersección exacta con el periodo, agregada en SQL con precisión de ticks.
    Fechas del reporte son calendario UTC `[inicio, siguiente día de hasta)`; la interfaz lo identifica.
    **Administrador / Auditoría:** filtra actor (ID de usuario), entidad, Desde/Hasta y combinación;
    Hasta incluye todo el último día UTC. Fecha máxima .NET se maneja sin AddDays fuera de rango.
    Compara antes/después con operaciones reales de fases 2,3,5,6. No hay editar/eliminar historial;
    petición directa no habilita esas operaciones y EF rechaza alteración de registros persistidos.

## Fase 9: persistencia

18. **Operador / terminal raíz.** Conserva una reserva, documento, permiso y registro de auditoría.
    Anota IDs privadamente. Ejecuta el procedimiento down/up del README, **sin eliminar volúmenes**,
    con los mismos archivos Compose, proyecto y variables opcionales de red. Después inicia sesión:
    mismos IDs, bytes del documento, estado de permisos y auditoría. El buzón temporal Mailpit puede
    quedar vacío al recrear su contenedor; eso no borra datos SQL ni implica reenvío de correos Enviados.

## Fase 10: comprobaciones técnicas

19. **Evaluador técnico / terminal raíz.** Ejecuta los comandos Pruebas del README y de CONFIGURACION.md: xUnit,
    TypeScript/Vitest/build/formato, integral `-Auditoria`, CoreOnly y probe SQL. Usa CIDR libre si
    Docker lo exige. Verifica nueve migraciones con el comando PowerShell 5.1 del README.
    Los scripts generan proyectos `sisp5-*` independientes y conservan evidencias locales privadas.
    Las regresiones académicas RED/GREEN y bitácoras siguen en `tests/integracion` y `docs`;
    sus referencias antiguas corresponden a su entrega, no deben recrearse etiquetas.

### Playwright reproducible, solo en un entorno de prueba nuevo

Requiere Node 24 y navegador Chromium de Playwright. Desde raíz instala dependencias con npm ci;
`npx playwright install chromium` se ejecuta **desde frontend** si no tienes el navegador.
No apuntes la suite al proyecto personal. Sus pruebas crean cuentas y datos ficticios, usan la CLI
inicial, leen Mailpit y ejecutan down/up exclusivamente del proyecto de prueba.

```powershell
# Raíz: nuevo proyecto, puertos libres; ajusta los tres si ya se usan.
$env:APP_PORT='15321'
$env:FRONTEND_PORT='5189'
$env:MAILPIT_HTTP_PORT='18039'
$env:DOCKER_TEST_SUBNET='10.249.221.0/24' # Solo si está libre y necesitas overlay de red.
docker compose --env-file .env.example -p nexspace-final-20261201 -f docker-compose.yml -f docker-compose.frontend.yml -f docker-compose.red-pruebas.yml up -d --build
$env:FRONTEND_BASE_URL='http://127.0.0.1:5189'
$env:E2E_API_URL='http://127.0.0.1:15321'
$env:E2E_DOCKER_PROJECT='nexspace-final-20261201'
$env:E2E_SUBNET='10.249.221.0/24'
$env:E2E_DOCKER_WEB='true'
$env:E2E_MAILPIT_PORT='18039'
npm --prefix frontend run test:e2e
```

No lo ejecutes concurrentemente contra el mismo proyecto. El último recorrido reinicia Docker y
verifica persistencia. Las capturas solo deben mostrar datos ficticios, sin contraseñas, códigos o tokens.
Al terminar detén **solo ese proyecto** con los mismos argumentos y `stop`. No borres sus volúmenes.

## Trazabilidad

| Requisito / entrega | Acción que lo verifica | Tipo |
| --- | --- | --- |
| Control de acceso y autorización servidor | 2–5,14–15 y petición administrativa Estándar | UI + HTTP |
| Gestión de permisos independiente | 8–9, resolución terminal | UI + HTTP |
| RF-NEG-02 a 06,09 | 6–12, estados únicos, integración real permiso | UI + xUnit/SQL |
| RF-DOC-01 a 04 y RD-09 | 13,18 | UI + bytes persistidos |
| RF-NOT-01 a 13 | 8,16 y script integral (reintentos/concurrencia) | UI + SQL/SMTP |
| RF-REP-01 a 05 | 17, agregación/alcance/ventanas parciales | UI + SQL/xUnit |
| Asignación 3 H-01/H-02/H-03 | Lectura concurrente, fallo/reinicio de reporte, CoreOnly real | Verificadores y bitácora |
| Asignación 4 historial | 3,7,9,13–17, filtros/inmutabilidad/atomicidad | UI + HTTP/SQL |
| Ampliación de portafolio | 6–7,10–12; versiones/auditoría/consulta global | UI + probe SQL |

Las definiciones académicas disponibles están en criterios y bitácoras. No se atribuyen puntos
a requisitos cuyo texto original no esté disponible. Una ejecución automatizada no sustituye la
explicación personal; cada fase anterior puede repetirse manualmente usando solo esta guía.
