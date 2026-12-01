# Validación de instalación y presentación — NexSpace

Ejecución del 1 de diciembre de 2026 sobre el candidato local `be1363e`, descendiente de 6063737.
Se creó un clon local nuevo porque esta mejora todavía no está publicada. No se copiaron `.env`,
estados de instalación, cuentas ni volúmenes personales. El commit posterior solo incorpora
este informe, resultados sanitizados y las capturas de la misma ejecución; no modifica scripts.

## Resultados reales

| Escenario | Resultado / evidencia |
| --- | --- |
| Instalación nueva sin configuración | Iniciar creó .env desde ejemplo, seleccionó proyecto/puertos/red y arrancó 4 servicios |
| .env existente | Hash SHA256 del archivo sintético idéntico antes/después de reejecuciones y manual |
| Puerto ocupado | Rechazo real de 5178 antes de up; ningún proceso ajeno detenido |
| Solapamiento de red | Error real Docker Pool overlaps; diagnóstico claro y recuperación160→161 en red propia nueva |
| Agotamiento global de pools | Clasificación simulada del mensaje oficial, sin agotar redes del equipo |
| Inicio de cuatro servicios | SQL healthy y HTTP200 de API, frontend y Mailpit, en PowerShell 5.1 real |
| Migraciones | 9 filas en __EFMigrationsHistory, consulta literal de CONFIGURACION.md, salida 0 |
| Primer Administrador | Registro y activación SMTP reales; CLI existente mediante Crear-Administrador, salida 0 |
| Restricciones administrativas | Cuenta no activada y segundo aprovisionamiento rechazados, salida 1 |
| Detención/reinicio | Detener, repetir Detener e Iniciar: datos SQL, reserva confirmada, bytes del documento y auditoría conservados |
| Reejecución | Iniciar sin parámetros reutilizó proyecto, puertos y subred; rechazó cambiar a otro proyecto |
| Procedimiento manual | Bloque de contexto copiado de INSTALACION.md y ejecutado literalmente; up y SQL sobre la misma instalación |
| Recorrido completo | 47 comprobaciones aprobadas, 0 fallidas; [resultado sanitizado](evidencias/nexspace/instalacion.json) |
| Pruebas de scripts | 14 aprobadas, 0 fallidas; stderr normal, salida real, timeout y errores clasificados |
| Regresión .NET | 280 aprobadas, 0 fallidas, 0 omitidas desde el clon limpio |
| Protección de aplicación |Git diff 6063737..candidato: sin cambios en backend, frontend, migraciones ni archivos Compose |
| Documentación |Rutas, anclas e imágenes locales verificadas; comandos del mismo contexto Compose |
| Entorno personal |sis-portfolio no recibió peticiones, migraciones ni recreaciones; API 930b1ca817f4… conserva inicio 2026-12-01T16:40:55.997230022Z |

Los 47 casos incluyen HTTP y operaciones de los scripts; no son 47 pruebas xUnit nuevas.
Las 14 pruebas unitarias de infraestructura se ejecutan sin Pester. Algunas prueban errores
simulados, claramente identificados en sus nombres; las demás comprobaciones usaron Docker/SQL/Mailpit reales.
No se apagó Docker Desktop para probar el daemon ausente, ya que afectaría instalaciones ajenas.
No se consumieron globalmente las subredes. No se afirma haber provocado esos dos fallos reales.

## Capturas

Seis capturas reales, obtenidas con Alex Demo y Sam Demo y datos sintéticos:
[acceso](imagenes/acceso.png), [dashboard](imagenes/dashboard.png), [espacios](imagenes/espacios.png),
[reservas](imagenes/reservas.png), [reportes](imagenes/reportes.png), [auditoría](imagenes/auditoria.png).
No muestran claves, códigos, tokens ni contenido privado. Los gráficos muestran agregaciones reales
de las dos reservas de prueba; no se cargaron métricas simuladas. El logo es una copia del SVG existente.

## Incidencias de la verificación

- El formateo de Write-Error en PowerShell introduce saltos de línea. Se normalizaron espacios
  en el verificador auxiliar al comprobar mensajes; el rechazo de seguridad ya era correcto.
- Get-FileHash no estaba disponible en una sesión 5.1 de verificación. Se calculó el hash del
  .env **sintético** dentro del verificador; los scripts entregados no dependen de ese cmdlet.
- Una copia preliminar contenía scripts candidatos, pero no la nueva guía. La validación definitiva
  se repitió desde un clon del commit versionado que contiene todos los archivos y terminó correctamente.

No se modificó lógica funcional ni se añadieron dependencias, servicios permanentes o GitHub Actions.
Las excepciones de política se limitaron al proceso PowerShell. Los tres proyectos temporales
nexspace-instalacion-qa, nexspace-red-qa y nexspace-instalacion-final quedaron detenidos conservando
contenedores/redes/volúmenes; no se borraron datos ni recursos de otros proyectos.

## Repetir desde Windows PowerShell 5.1

Desde un clon nuevo de main después de publicar:

```powershell
.\Iniciar-NexSpace.ps1
# Registrar y activar por Mailpit antes del siguiente comando.
.\Crear-Administrador.ps1
.\Detener-NexSpace.ps1
.\Iniciar-NexSpace.ps1
```

Puertos/red alternativos, política temporal y contexto manual:[INSTALACION.md](INSTALACION.md).
Pruebas aisladas de infraestructura:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\instalacion\Validar-Scripts.ps1
```

El procedimiento manual sigue siendo independiente de los scripts y no requiere .NET ni Node.
Las herramientas de navegador utilizadas para generar capturas son de QA; no son requisitos de instalación.
Los badges remotos dependen de Shields.io; no certifican CI ni una evaluación académica.
No se realizó push ni se cambiaron etiquetas históricas.
