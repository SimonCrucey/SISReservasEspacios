# Bitácora de delegación — Asignación 4

## Contexto y participación del estudiante

Fecha: 28 de noviembre de 2026. Base publicada: asignacion-3, commit 5a731301bdaf27900d6eff5ad53638031acae32d. Trabajo independiente en codex/asignacion-4. No se modifica el entorno estable, main, frontend ni etiquetas. Esta bitácora describe ejecuciones del agente; no atribuye al estudiante una comprobación manual que todavía no ha realizado.

El estudiante pidió primero inspeccionar servicios y presentar el diseño antes de modificar código. Preguntó por atomicidad, snapshots, secretos, filtros, autorización, inmutabilidad, independencia y pruebas. El agente inspeccionó PasswordRecoveryService, UserAdministrationService, SolicitudPermisoService, DocumentoService, SessionService, controladores y configuración EF/CoreOnly.

Después el estudiante autorizó: «Los valores anteriores y nuevos deben representar cambios reales y verificables», «Diferencia correctamente al administrador que inicia un restablecimiento del usuario que lo completa» y «Cuando se indique una fecha final en los filtros, debe incluirse ese día completo». Exigió SQL Server real, fallos de persistencia, IDs nuevos y concurrencia, preservando Core y las siete migraciones históricas. No autorizó publicación ni etiqueta.

## Tarea delegada y respuesta del agente

Se implementa un historial con proyecciones explícitas y guardado compartido con cada cambio. La fecha PasswordActualizadaEn permite representar renovación real sin guardar credenciales. El código de recuperación conserva origen administrativo. La consulta es solo GET para Administrador activo, filtrable por actor, entidad y fechas UTC de calendario inclusivas. CoreOnly conserva las implementaciones reales.

La propuesta inicial usaba rangos de instantes [inicio, fin); el estudiante precisó que la fecha final debe incluir todo el día. Se aplicó esa instrucción mediante DateOnly y límite exclusivo en la medianoche siguiente, sin restar un tick a las consultas ni desplazar UTC manualmente.

## Error real del agente detectado y corregido

**Qué entregó incorrectamente:** la primera migración generada no incluía RowVersion de Usuario, Documento y TokenAcceso que ya estaban en el modelo fuente. La compilación por sí sola no detectó la divergencia.

**Cómo se detectó:** al ejecutar `dotnet test SISReservasEspacios.slnx`, la prueba existente `IndependenciaCoreTests.H03_SeparacionDeReservas_NoCambiaModeloDeMigraciones` falló: `Assert.False() Failure; Expected: False; Actual: True`. Resultado real de esa ejecución: 229 aprobadas, 1 fallida, 0 omitidas, total 230. No se modificó esa prueba para hacerla pasar.

**Cómo se corrigió:** se retiraron únicamente los dos archivos de la migración nueva todavía no aplicada, se recuperó el snapshot de la base para regenerarlo y se realizó una compilación limpia y generación EF nueva. El Up resultante incluye las tres columnas rowversion y los metadatos previstos. Ninguna de las siete migraciones históricas fue editada. La suite posterior pasó 230/230. Se añadieron después comprobaciones adicionales, cuyos resultados finales se registran por separado.

**Qué aprendemos:** no aceptar «build correcto» como equivalencia entre modelo y esquema; ejecutar HasPendingModelChanges y revisar el Up generado antes de aplicar una migración. No generar migraciones mientras otro build del mismo proyecto está en curso. La revisión y la regresión deben comprobar el artefacto real, no únicamente el diseño escrito.

Durante revisión del nuevo test de fechas se encontró también una debilidad antes de ejecutarlo: modificaba fechas de entidades rastreadas sin persistirlas, por lo que no demostraba el último tick del día. Se sustituyó por siembra independiente de registros sintéticos a las 00:00, 23:59:59.9999999 y medianoche siguiente. No se presenta la primera versión como evidencia aprobada.

## Segundo error detectado en revisión final: rol inválido

La validación nueva del servicio rechazaba un enum de rol inexistente con ArgumentException, pero el controlador no lo convertía en 400. Se reprodujo realmente con `dotnet test SISReservasEspacios.slnx --filter FullyQualifiedName~CambioRolInvalido_Devuelve400SinModificarNiAuditar`: 0 aprobadas, 1 fallida, mensaje `System.ArgumentException: Rol inválido.`. Se añadió un guard mínimo en UsersController que devuelve BadRequest antes de modificar datos. La misma prueba verifica respuesta 400, rol intacto y ausencia de auditoría; pasa en la suite final de 235. No se modificaron pruebas antiguas ni reglas válidas. Esta última rama de entrada inválida se comprobó con xUnit sobre el controlador real, después de terminar el recorrido Docker; no se atribuye a ese recorrido una petición HTTP que no se repitió.

## Atomicidad, seguridad y límites verificados

El ejecutor versionado Validar-Asignacion4.ps1 crea recursos Docker nuevos desde el ejemplo público y un catálogo SISAsignacion4_<GUID>. Un trigger sintético hace fallar INSERT de auditoría; se comprueba rollback de rol/sesiones, documento/archivo nuevo, resolución/concesión y password/código/sesiones. Dos contextos coordinados prueban concurrencia. El trigger se retira solo del catálogo nuevo; el volumen de prueba se conserva. No se leen .env privados ni se incluyen contraseñas, códigos o cuerpos de correo en el resumen compartible.

La auditoría no ofrece edición/borrado; el contexto rechaza ambos estados. No promete protección contra un DBA. La escritura física de documentos no es una transacción distribuida: se conserva limpieza compensatoria de la carga nueva y se documenta la ventana de caída. Las cuentas históricas pueden tener PasswordActualizadaEn NULL: es desconocimiento real, no un valor inventado. Los tokens históricos no permiten reconstruir un iniciador administrativo que no se guardó.

El bootstrap CLI se distingue de una sesión HTTP: registra el rol inicial en nombre de la cuenta designada y declara origen AprovisionamientoCLI. Los cambios HTTP registran al Administrador de la sesión. El restablecimiento forzado separa inicio administrativo y consumo posterior por el titular.

## Paralelo campo por campo con Git

Registro concreto: `SubirDocumento`, leído mediante SELECT del catálogo nuevo del verificador SQL de esta revisión. No es un ejemplo construido a mano ni una entidad InMemory. El [registro real sanitizado](evidencias/asignacion-4/registro-real.json) conserva los ocho campos y solo datos ficticios. El commit real de comparación es `5a731301bdaf27900d6eff5ad53638031acae32d`; autor `Simon Crucey`, fecha `2026-11-27T10:33:48-04:00`, mensaje `docs: corregir instrucciones de entrega de asignacion-3`. `git show --numstat 5a731301bdaf27900d6eff5ad53638031acae32d` confirma README.md con 5 líneas añadidas y 9 eliminadas. Ambos objetos son reales, pero describen operaciones distintas; no se afirma que el commit haya creado ese documento.

| Campo | Registro SQL real | Commit Git real |
| --- | --- | --- |
| Responsable | ActorId `02F9E1A8-4B0D-4F5A-9142-83AAD7DE47FF` | Autor `Simon Crucey` |
| Acción/mensaje | `SubirDocumento` | `docs: corregir instrucciones de entrega de asignacion-3` |
| Fecha | `2026-11-29T13:13:21.3893095Z` | `2026-11-27T10:33:48-04:00` |
| Identificador | Id `21FF88FA-66F1-41FC-86A1-60963ACDDD4A` | SHA `5a731301bdaf27900d6eff5ad53638031acae32d` |
| Objeto afectado | `Documento`, Id `0BE27E86-2D41-4EB3-80BF-EF46C7DC7AEF` | README.md |
| Antes/diff anterior | `{"existe": false}` | 9 líneas eliminadas |
| Después/diff nuevo | existe=true, nombre `sintetico.txt`, MIME `text/plain`, tamaño `3`; JSON íntegro en evidencia | 5 líneas añadidas |


| Auditoría de aplicación | Commit Git | Correspondencia y diferencia |
| --- | --- | --- |
| ActorId | Autor | Identifica responsable: cuenta de aplicación frente a identidad declarada en Git; no son pruebas equivalentes de identidad humana |
| Accion | Mensaje | Explica el cambio; acción estructurada frente a texto libre |
| FechaUtc | Fecha de autor/committer | Instante UTC del evento frente a fechas de autoría y confirmación, que pueden diferir |
| Id | SHA del commit | Identificador único; GUID de registro frente a hash del contenido/estructura del commit |
| Entidad y EntidadId | Rutas de archivos del diff | Objeto de datos afectado frente a archivos versionados |
| ValorAnterior y ValorNuevo | Diff contra el padre | Estado seguro de datos antes/después frente a líneas de código/documentación modificadas |
| Origen e iniciador/completador | Autor y committer | Roles conceptualmente relacionados, pero no intercambiables: el inicio administrativo es una regla propia del sistema |
| Transacción SQL | Commit y padre | Auditoría comparte confirmación con el cambio; Git conserva un grafo y contenido verificable, no una transacción de datos de la aplicación |

Fragmento real del diff del commit comparado, comprobado mediante `git show 5a73130 -- README.md`:

```diff
-git checkout entrega-asignacion-3
+git checkout asignacion-3
```

Este diff muestra texto de documentación; el registro SQL muestra existencia y metadatos de un documento. No son el mismo tipo de contenido ni se pretende que el registro SQL permita recuperar el archivo subido.

Git guarda código e historial de archivos, no cada cambio de datos en producción. La auditoría guarda IDs y snapshots permitidos de operaciones, no el código fuente, hashes de contraseñas ni un historial de padres. Un commit puede cambiar varios archivos; un evento describe una operación auditada.

## Resultados y revisión pendiente del estudiante

Resultados reales: build con 0 errores y 0 advertencias; suite final 235 aprobadas, 0 fallidas, 0 omitidas (21 casos nuevos de auditoría). SQL Server real: 22 comprobaciones aprobadas. Recorrido completo con auditoría: 309 comprobaciones aprobadas, 190 peticiones HTTP y 39 rutas/métodos. CoreOnly con auditoría: 127 comprobaciones aprobadas y 77 HTTP. Ocho migraciones aplicadas en entornos nuevos; las siete históricas y sus diseñadores conservados. Cinco ciclos previos y un reinicio adicional de auditoría; seis frentes acumulados comprobados.

La secuencia de validación fue 229/1 ante la migración incompleta, 230/0 tras regenerarla, 232/0 tras ampliar UTC y metadatos, 233/0 al proteger el origen desconocido de tokens históricos 234/0 al separar subida y eliminación en casos independientes y 235/0 tras controlar el rol inválido. La última ampliación de aserciones comprueba también que la nueva contraseña se verifica y el código queda consumido; nunca escribe esos valores en auditoría. El tratamiento de códigos históricos se comprobó mediante xUnit; los recorridos HTTP utilizan códigos nuevos. No se atribuye una prueba externa WeatherAPI o un buzón externo a estas ejecuciones.

El [resumen sanitizado](evidencias/asignacion-4/resultados.json) contiene conteos y estados, sin credenciales, tokens, datos personales o cuerpos de correo. Las evidencias operativas permanecen en carpetas temporales locales; no se presentan esas rutas como enlaces accesibles en GitHub. Los contenedores de prueba se detuvieron y sus volúmenes se conservaron. Los comandos reproducibles están en la sección Auditoría del README. El estudiante debe ejecutar su recorrido y revisar los registros antes de autorizar etiqueta o publicación.

## Verificación personal del estudiante — 29 de noviembre de 2026

El estudiante comunicó: «Ejecuté personalmente el script RED/GREEN y las tres fases produjeron los resultados esperados». Proporcionó su carpeta local de evidencia. El agente contrastó `resultados.json` y los tres TRX: cada fase ejecutó exactamente `CambioRolInvalido_Devuelve400SinModificarNiAuditar`; GREEN inicial pasó con salida 0, RED sin guard falló con salida 1 por ArgumentException de rol inválido y GREEN restaurado pasó con salida 0. Las fuentes del controlador y de la prueba restauradas en su copia coinciden byte por byte con las actuales.

Las ejecuciones constan el 29/11/2026 a las 09:07:59, 09:08:06 y 09:08:13, respectivamente, con offset UTC-4. Esta sección distingue su ejecución personal de las validaciones automatizadas ejecutadas por el agente. No afirma que el estudiante haya realizado aún todos los nueve escenarios manuales.

Se incorpora [evidencia personal sanitizada](evidencias/asignacion-4/verificacion-personal.json), sin publicar la ruta privada, trazas completas, código copiado ni credenciales. No se modificó producción al incorporarla.

## Revisión integral definitiva — 29 de noviembre de 2026

Se repitieron las validaciones sobre las fuentes actuales, sin corregir ni refactorizar producción: build con 0 errores/advertencias; 235 xUnit aprobadas en el worktree y otras 235 en una copia local limpia del contenido previsto; SQL real 22 aprobadas; integración completa 309 aprobadas/190 HTTP; CoreOnly separado 127 aprobadas/77 HTTP. Los 101 archivos de producción de los snapshots Docker coinciden byte por byte con los actuales. La copia local usa la base Git y superpone los archivos públicos pendientes, porque todavía no se permite crear el commit ni la etiqueta; no se presenta como un clon de asignacion-4 desde GitHub.

**Incidencia conservada:** al lanzar varias validaciones intensivas simultáneamente, un intento CoreOnly falló en «Credenciales invalidas fallan sin reintento». El log confirma error permanente 18456 y ausencia de reintentos; el control también exige menos de 15 segundos. La diferencia entre marcas de los archivos de evidencia fue aproximadamente 56.35 segundos, no una lectura conservada del cronómetro original. Se repitió el recorrido separado, sin cambiar el umbral ni ninguna comprobación, y pasó completo. Se declara como fragilidad temporal del verificador bajo carga; no se borra el intento ni se cuenta como aprobado. Conviene ejecutar los recorridos de integración secuencialmente como aparecen en el README.

**Verificación HTTP del guard final:** además de xUnit, se comprobó realmente `PUT /api/users/{id}/role` con rol 999: 400, rol intacto y ningún registro nuevo de auditoría. Se utilizó una cuenta ficticia del proyecto nuevo y recuperación SMTP/login legítimos, sin revelar sus secretos. Un intento auxiliar con docker start, sin esperar SQL, no tuvo disponible la API y se descartó; el procedimiento Compose documentado, con healthcheck y puerto explícito, funcionó. No se modificó el arranque para ocultar ese intento. [Evidencia HTTP sanitizada](evidencias/asignacion-4/http-rol-invalido.json).

Para repetir la comprobación personal desde la raíz del repositorio, el comando equivalente es:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\integracion\Verificar-RolInvalidoRedGreen.ps1
```

Debe producir PASA, FALLA_ESPERADA por ArgumentException de rol inválido y PASA. Solo retira el guard de una copia temporal y restaura exactamente sus bytes; no cambia la prueba ni las fuentes originales. No inicia API, Docker o SQL.

La revisión contrastó RF-AUD-01 a 07, RD-03/06/07/09/11/12, los nueve escenarios del README, bitácora y rúbrica. El registro del paralelo con Git se obtuvo realmente de SQL y conserva únicamente datos sintéticos; el commit, autor, fecha y diff se verificaron mediante Git. Las siete migraciones históricas y sus diseñadores permanecen intactos; solo se añade la octava. No se modificaron pruebas anteriores. El historial, las ramas protegidas y las etiquetas no se alteraron; quedan pendientes commit, etiqueta y publicación, sujetos a autorización. Los contenedores temporales se detuvieron y sus volúmenes y evidencias se conservaron.

## Preparación local de commits autorizada por el estudiante

El estudiante aceptó la revisión definitiva y autorizó renombrar la rama local `codex/asignacion-4` a `asignacion-4-tree`, comprobar que no existiera el destino y organizar commits locales, sin publicación ni etiqueta. El nombre inicial se conserva arriba como parte de la cronología; la rama actual de entrega es `asignacion-4-tree` y el directorio del worktree no cambia.

La implementación, migración y sus pruebas quedan juntas en el commit `eabe64d1fa8bbe618ca148fee7723fbcda1dda8a`, `feat: implementar auditoria atomica y consulta administrativa`. El siguiente commit reúne README, bitácora y evidencias sanitizadas. No se reescriben los commits de Asignación 3 ni se atribuye retrospectivamente a estos commits una ejecución anterior con otro SHA: el código funcional se conserva y el commit final se verificará además desde un clon local nuevo.

No se crea la etiqueta `asignacion-4` ni se publica ninguna referencia. La autorización de preparación local no constituye autorización de publicación.
