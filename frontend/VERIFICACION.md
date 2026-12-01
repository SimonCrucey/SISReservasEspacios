> Evidencia histórica de la primera versión del frontend, anterior a la ampliación del backend. Sus cifras no se atribuyen a la versión ampliada. Consulta [AMPLIACION.md](AMPLIACION.md) para los resultados actuales y la migración adicional.

# Verificación del frontend — 1 de diciembre de 2026

## Versión y aislamiento

- Base académica: `asignacion-4`, commit `716d01071b4cd77267ca79a86d6a52b006b3b301`.
- Rama nueva: `codex/frontend-portafolio`, worktree independiente.
- Backend, migraciones, pruebas C#, contratos, README académico y AGENTS sin diferencias respecto de esa base.
- El worktree original conserva exactamente su estado inicial. Todas las referencias anteriores permanecen intactas; solo se creó la rama nueva. Sin commits, etiquetas, push ni merge.
- Docker de prueba: `portfolio-20261201`; SQL y documentos en volúmenes nuevos de ese proyecto. SMTP observado: `mailpit:1025`, sin autenticación ni reenvío configurado. No se utilizaron datos personales ni una clave WeatherAPI privada.

## Resultados ejecutados

| Comprobación                                                  | Resultado real                                                                                                     |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `dotnet build SISReservasEspacios.slnx --no-restore --nologo` | 0 errores, 0 advertencias                                                                                          |
| `dotnet test SISReservasEspacios.slnx --nologo`               | 235 aprobadas, 0 fallidas, 0 omitidas                                                                              |
| `npm run build` (incluye TypeScript)                          | Compilación de producción correcta; rutas cargadas de forma diferida                                               |
| `npm test`                                                    | 26 pruebas aprobadas, 0 fallidas                                                                                   |
| Copia limpia, `npm ci`, build y pruebas                       | Instalación correcta, 0 vulnerabilidades reportadas por npm, 26 pruebas aprobadas                                  |
| Playwright sobre build de producción con Vite Preview         | 9 recorridos aprobados, 0 fallidos                                                                                 |
| Playwright por Nginx/Docker (build de producción y API real)  | 9 recorridos aprobados, 0 fallidos; incluida la consulta visual del documento tras reiniciar                       |
| Docker web: build limpio Node/Nginx                           | Instalación desde lockfile, build y arranque correctos; `/login` 200 y `/api/auth/me` sin sesión 401               |
| SQL Server real                                               | Ocho migraciones académicas aplicadas, incluida auditoría                                                          |
| Persistencia                                                  | `down`/`up` sin `-v`; reserva cancelada conservada y documento descargado con contenido exacto `Persistencia real` |
| Temas y adaptación                                            | Once secciones capturadas en oscuro y claro; 768 y 390 px sin desbordamiento horizontal global                     |

### Recorridos de navegador

1. Registro desde React, recepción de activación por SMTP en Mailpit, activación desde el mensaje, rechazo de reutilización e inicio de sesión. LocalStorage contiene únicamente la preferencia de tema.
2. Reserva rechazada sin permiso; solicitud real; rechazo mientras está pendiente; aprobación desde el panel administrativo y permiso efectivo. Reaprobación rechazada 409 y acceso Estándar a auditoría rechazado 403.
3. Disponibilidad, creación desde el horario elegido, conflicto de solapamiento 409, confirmación Estándar 403, confirmación administrativa por ID y cancelación por propietario. Confirmar una cancelada muestra 409 sin ocultarlo. WeatherAPI sin clave devuelve 503 y permite seguir consultando disponibilidad.
4. Archivo vacío rechazado, archivo real subido por multipart, descarga con nombre correcto y eliminación lógica; descarga posterior 404. Se conserva otro documento para la prueba de persistencia.
5. Rechazo con motivo, cambio de rol y reversión, desactivación/reactivación, consulta del historial por actor, comparación de valores y consulta de la cola.
6. Todas las secciones en ambos temas; preferencia de correo, marcado leído, filtros de reportes, menú móvil, calendario y pérdida de conexión simulada en el navegador con recuperación mediante Reintentar. Recargar devuelve al login y conserva el tema.
7. Recuperación mediante mensaje realmente recibido, cambio con código, contraseña anterior 401, nueva válida y sesión previa 401.
8. Cambio propio desde Mi cuenta con revocación de sesiones. Inicio administrativo del restablecimiento, recepción del mensaje, finalización por el usuario y rechazo del acceso a auditoría desde React y desde la API.
9. Reinicio del proyecto Docker aislado y comprobación de los datos y bytes del documento en SQL/almacenamiento persistente.

Los recorridos seriales comparten datos sintéticos dentro de una sola ejecución; no son una promesa de nueve casos xUnit independientes. Los 26 casos unitarios son independientes. No se han sustituido servicios de negocio en los recorridos reales.

## Errores encontrados durante el desarrollo

- JavaScript normalizaba días inexistentes (por ejemplo 31 de febrero): ahora se comprueba el día de calendario antes de construir el filtro. Prueba de regresión incluida.
- Un botón podía perder su bloqueo al combinar `loading` con `disabled={false}`: se corrigió el orden de propiedades y existe prueba de regresión.
- Una reserva que cruzaba medianoche debía aparecer en ambos días locales: se usa intersección `[inicio, fin)` y se prueba también el fin exacto a medianoche.
- El montaje repetible de pruebas inicialmente asignaba el número de rol directamente en SQL, aunque EF almacena su nombre como texto. Se corrigió exclusivamente el montaje sintético a `Administrador`. No fue un defecto ni un cambio del backend.
- Las primeras ejecuciones necesitaban el Chromium de la versión instalada y ajustaron navegación SPA, respuestas sin cuerpo y caché de consultas en los propios tests. No se presentan esas ejecuciones fallidas como aprobadas.

## Capturas y evidencia local

Las capturas se guardan en `frontend/test-results/evidence` y están excluidas de Git. Incluyen resumen, espacios, reservas, documentos, permisos, notificaciones, reportes, usuarios, auditoría, correos y cuenta en ambos temas; calendario y navegación de tablet/móvil. No contienen contraseñas ni códigos. Las cuentas y nombres visibles son ficticios.

Los resultados se obtuvieron sobre los archivos de esta propuesta, aún sin commit. Las capturas son evidencia local de desarrollo, no enlaces públicos de GitHub. El frontend previo, los documentos de defensa y los entornos anteriores no se modificaron.

También se verificó en Chromium que el tema Sistema responde a cambios claro/oscuro del navegador, persiste al recargar y que el acceso móvil no desborda ni produce errores JavaScript. Tras el recorrido se ajustaron exclusivamente detalles CSS del acceso (posición del botón de contraseña, icono del enlace y cambio instantáneo de colores de tema), comprobados nuevamente mediante capturas.

## Límites

- No se verificó un pronóstico real con clave privada WeatherAPI ni entrega SMTP a buzones externos. Sí se observó recepción local efectiva y flujos completos de activación/recuperación.
- No se afirma cumplimiento WCAG certificado: se revisaron contraste, foco, diálogos nativos, teclado, adaptación y ausencia de desbordamientos; falta una auditoría externa completa con tecnologías de asistencia.
- No se realizaron pruebas de carga, seguridad ofensiva, TLS público ni despliegue remoto.
- La API académica carece de CRUD de espacios y listado global de reservas; el frontend respeta esas limitaciones.
- Las credenciales de las cuentas automatizadas son efímeras. Para uso personal prepara otro proyecto Docker nuevo y tu primera cuenta administrativa según README; no reutilices las cuentas automatizadas.
