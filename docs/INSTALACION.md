# Instalación de NexSpace

Comandos desde la raíz del clon. Requisitos: Git y Docker Desktop con Compose v2, contenedores
Linux x86-64, conexión para descargar imágenes y recursos para SQL Server. No hace falta .NET,
Node ni SQL Server en el host para instalar la aplicación. No hay contraseñas de usuarios prefijadas.

## Instalación automatizada

```powershell
git clone https://github.com/SimonCrucey/SISReservasEspacios.git
cd SISReservasEspacios
git checkout main
.\Iniciar-NexSpace.ps1
```

Para instalar la versión publicada, clona el repositorio desde GitHub y sigue el procedimiento
anterior. Las revisiones locales de candidatos se realizan por separado y no forman parte de la
instalación del evaluador.

Los scripts requieren Windows PowerShell 5.1 o posterior. Si la política local impide ejecutarlos,
usa una excepción solo para ese proceso, sin Set-ExecutionPolicy ni cambios globales:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Iniciar-NexSpace.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Crear-Administrador.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Detener-NexSpace.ps1
```

El script verifica Docker/Compose, copia el ejemplo únicamente si falta `.env`, valida puertos,
construye e inicia sqlserver/api/mailpit/web y espera SQL healthy y HTTP200 de API/frontend/Mailpit.
La construcción tiene límite 900s y la espera posterior 180s (configurable 30–600 con `-TiempoEspera`).
No trata progreso normal en stderr como error: comprueba el código real del proceso.
No imprime ni guarda la configuración Compose resuelta ni sus secretos.

### Puertos alternativos y red

Si están ocupados 5178/15201/8025, selecciona otros antes de crear la instalación:

```powershell
.\Iniciar-NexSpace.ps1 -Proyecto nexspace-evaluacion -PuertoWeb 5197 -PuertoApi 15375 -PuertoMailpit 18095
```

Si Docker informa agotamiento/solapamiento de pools, añade una red privada /24 **libre**:

```powershell
.\Iniciar-NexSpace.ps1 -Proyecto nexspace-evaluacion -PuertoWeb 5197 -PuertoApi 15375 -PuertoMailpit 18095 -Subred 10.249.160.0/24
```

Ese CIDR es un ejemplo, no una garantía de disponibilidad. Revisa metadatos con `docker network ls`
y `docker network inspect NOMBRE_RED`, además de las redes locales/VPN. No borres redes ajenas ni
cambies la configuración global de Docker para la demo. El script no elimina ni busca subredes a ciegas.
Si falla la creación inicial de red y aún no hay red/contenedores del proyecto, se puede repetir con
otra `-Subred`; conserva los volúmenes propios. Una instalación existente con red no cambia de subred
automáticamente: prepara otro clon/proyecto si necesitas otra red.

El proyecto por defecto se llama `nexspace`. El nombre elegido se conserva en
`.nexspace/instalacion.json`, ignorado por Git y Docker. Contiene únicamente ruta de instalación,
nombre, puertos y subred; nunca credenciales. No copies ese estado a otra carpeta ni lo edites para
apuntar a recursos ajenos. No se adopta un proyecto preexistente sin estado propio. `sis-portfolio`
está protegido expresamente. Para otra instalación usa otro clon y un nombre nuevo.

Después del primer arranque puedes ejecutar otra vez `.\Iniciar-NexSpace.ps1` sin parámetros;
recuerda la selección. `.env` se conserva byte a byte. Los parámetros de puertos se aplican al proceso
Compose, no reescriben `.env`. Por seguridad no se cambia el nombre de proyecto de un estado existente.
Para cambiar puertos posteriormente usa otra vez los parámetros del script; la selección guardada
es la referencia de esa instalación, aunque edites después los puertos del .env.
Un puerto ocupado por su propio servicio es válido al repetir; uno ajeno provoca rechazo antes de up.
No cierres procesos ni servicios ajenos para liberar puertos automáticamente.

## Registro y primer Administrador

1. Abre la dirección frontend mostrada por Iniciar y registra una cuenta con contraseña privada.
2. Abre su Mailpit mostrado, recibe el mensaje y activa mediante el enlace. No actives por SQL.
3. Ejecuta `.\Crear-Administrador.ps1`; introduce el correo de esa cuenta activa.
   También puedes usar `-Correo alex-admin@test.invalid` con una cuenta ficticia ya activada.
4. Inicia sesión de nuevo. El backend conserva sus comprobaciones: cuenta activa, ausencia de otro
   Administrador inicial, auditoría y revocación de sesiones; el script no establece contraseñas.

Una cuenta inexistente/inactiva o un segundo aprovisionamiento se rechazan sin mecanismos alternativos.
Continúa con [la evaluación funcional](GUIA-EVALUACION.md).

## Detener y reiniciar

```powershell
.\Detener-NexSpace.ps1
.\Iniciar-NexSpace.ps1
```

Detener usa **stop** solo para web/api/mailpit/sqlserver del proyecto seleccionado. Conserva
contenedores, red, archivos, datos SQL y volúmenes. Repetir stop es seguro. Si Docker está apagado,
el script informa el problema; no intenta desinstalar ni cambiar configuraciones globales.
No elimina volúmenes. Para una instalación manual, consulta el bloque siguiente y usa su contexto.

## Contexto Compose único

Este bloque permite operar manualmente tanto una instalación creada por scripts como una instalación
manual. Mantén abierta la misma terminal, en la raíz. El estado local solo contiene metadatos no secretos.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
$proyecto = 'nexspace'
$subred = ''
if (Test-Path .nexspace/instalacion.json) {
    $instalacion = Get-Content .nexspace/instalacion.json -Raw -Encoding UTF8 | ConvertFrom-Json
    $proyecto = $instalacion.Proyecto
    $env:APP_PORT = [string]$instalacion.PuertoApi
    $env:FRONTEND_PORT = [string]$instalacion.PuertoWeb
    $env:MAILPIT_HTTP_PORT = [string]$instalacion.PuertoMailpit
    $subred = $instalacion.Subred
}
$compose = @('compose','--env-file','.env','-p',$proyecto,'-f','docker-compose.yml','-f','docker-compose.frontend.yml')
if ($subred) {
    $env:DOCKER_TEST_SUBNET = $subred
    $compose += @('-f','docker-compose.red-pruebas.yml')
}
```

Para una instalación manual nueva puedes elegir otro `$proyecto` y los tres puertos del proceso,
y una `$subred` libre **antes** de construir `$compose`. No selecciones `sis-portfolio` ni recursos
preexistentes. La variable `$compose` se usa sin cambios en todos los pasos siguientes:

```powershell
docker @compose up -d --build
docker @compose ps
docker @compose exec -T api dotnet SISReservas.Api.dll --administrador-inicial alex-admin@test.invalid
docker @compose logs --tail 80 api
docker @compose stop web api mailpit sqlserver
docker @compose up -d
```

La línea del Administrador solo se ejecuta después de registrar/activar esa cuenta; no es parte
obligatoria de cada arranque. Para demostrar persistencia mediante eliminación de contenedores
propios, usa `docker @compose down` y `docker @compose up -d`, **sin eliminar volúmenes**.
Mailpit no tiene volumen: sus capturas son temporales y pueden perderse con down; la cola SQL persiste.
Los scripts no dependen del procedimiento manual y el manual no requiere ejecutar los scripts.
Una instalación manual sin estado debe seguir operándose con este mismo `$compose`; no se adopta
silenciosamente desde los scripts. Conserva el nombre/configuración para no crear otra base accidentalmente.

## Migraciones, configuración y diagnóstico

Las nueve migraciones se aplican automáticamente antes de HTTP. Usa el mismo `$compose` en
[configuración técnica](CONFIGURACION.md): SQL PowerShell 5.1 sin BOM, SMTP, WeatherAPI, persistencia,
variables, desarrollo local y resolución de problemas. No uses un comando sin `-p` o con otros archivos.

| Problema | Acción segura |
| --- | --- |
| No existe docker.exe | Instalar Docker Desktop manualmente y abrir nueva terminal |
| Daemon no disponible | Abrir Docker Desktop, contenedores Linux |
| Puerto ocupado | Elegir otros tres puertos; no cerrar procesos ajenos |
| Pools Docker agotados/solapados | Red privada /24 libre con -Subred; no podar redes |
| Tiempo agotado de build/API | Revisar mismo proyecto, conectividad/recursos y logs; volver a ejecutar |
| .env inválido | Corregirlo localmente; el script no muestra su contenido ni lo sobrescribe |
| Ya existe un Administrador | Usar administración de usuarios o recuperación legítima |
| Estado de otra carpeta/proyecto | No editar referencias; usar otro clon/nombre para otra instalación |

## Alcance de seguridad

El `.env` real y `.nexspace` están excluidos de Git y de las imágenes. No publiques logs o mensajes
con enlaces/códigos. Solo se exponen HTTP loopback; SQL y SMTP permanecen internos. La captura
Mailpit es local, sin proveedor externo. El entorno personal no es el destino de estas verificaciones.

## Pruebas de los scripts

Sin Pester ni dependencias adicionales:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tests\instalacion\Validar-Scripts.ps1
```

Estas pruebas comprueban el ejecutor de procesos (stderr, salida y timeout), nombres protegidos y
mensajes de error. El agotamiento global de pools y el daemon no disponible se simulan, sin modificar
Docker Desktop. Las pruebas de instalación real utilizan proyectos/volúmenes nuevos, nunca datos
personales. La detención conserva los recursos de prueba; no se ejecuta limpieza de volúmenes.
