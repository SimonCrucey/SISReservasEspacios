<p align="center">
  <img src="docs/imagenes/nexspace-logo.svg" alt="Logo de NexSpace" width="76">
</p>
<h1 align="center">NexSpace</h1>
<p align="center"><strong>Gestión inteligente de espacios y recursos.</strong></p>
<p align="center">
  <img alt=".NET 10" src="https://img.shields.io/badge/.NET-10-512BD4?logo=dotnet&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white">
  <img alt="SQL Server" src="https://img.shields.io/badge/SQL_Server-2022-CC2927">
  <img alt="Docker Compose" src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white">
</p>

NexSpace permite administrar salones, canchas y equipos, organizar reservas y gestionar las
operaciones relacionadas desde una interfaz web. Integra autorización por roles, documentos,
notificaciones, reportes e historial de auditoría.

Es la identidad comercial de **SISReservasEspacios**, proyecto de Programación III del ITLA.
Conserva sus entregas académicas y añade una interfaz de portafolio con temas claro, oscuro y sistema.

## La aplicación

Capturas reales con cuentas y datos ficticios. No son maquetas ni contienen credenciales.

| Acceso | Resumen |
| --- | --- |
| ![Inicio de sesión](docs/imagenes/acceso.png) | ![Dashboard](docs/imagenes/dashboard.png) |
| Espacios y recursos | Reservas |
| ![Catálogo de espacios](docs/imagenes/espacios.png) | ![Reservas](docs/imagenes/reservas.png) |
| Reportes | Auditoría |
| ![Reportes](docs/imagenes/reportes.png) | ![Historial de auditoría](docs/imagenes/auditoria.png) |

## Funcionalidades

- **Acceso seguro:** registro, activación por correo, sesiones revocables, recuperación y roles.
- **Usuarios y permisos:** administración de cuentas y solicitudes con aprobación o rechazo.
- **Espacios y reservas:** catálogo, disponibilidad, calendario, prevención de solapamientos y gestión administrativa.
- **Documentos:** subida, descarga autorizada y eliminación lógica con almacenamiento persistente.
- **Notificaciones y correo:** bandeja propia, preferencias y cola SMTP con reintentos.
- **Reportes y auditoría:** agregación SQL, filtros, actor y valores anteriores/nuevos.
- **Planificación exterior:** recomendación opcional mediante WeatherAPI, sin bloquear la disponibilidad si no hay pronóstico.

La capacidad de los espacios es informativa. Las reglas de propiedad y autorización se comprueban
siempre en el servidor, además de los controles de la interfaz.

## Tecnologías

ASP.NET Core **.NET 10**, EF Core, SQL Server 2022, React 19, TypeScript, Vite, React Query,
React Router, Tailwind CSS, Recharts y Lucide. Docker Compose integra API, frontend, SQL Server y
Mailpit. Pruebas con xUnit, Vitest y Playwright. Versiones exactas en los proyectos y archivos lock.

## Instalación rápida

Necesitas **Git y Docker Desktop con Compose v2 y contenedores Linux**. Para Docker no necesitas
instalar .NET, Node ni SQL Server en tu computadora. Ejecuta en Windows PowerShell 5.1 o posterior:

```powershell
git clone https://github.com/SimonCrucey/SISReservasEspacios.git
cd SISReservasEspacios
.\Iniciar-NexSpace.ps1
```

El script conserva `.env` si existe; si falta, copia el ejemplo. Comprueba puertos, construye
las imágenes y espera a que los cuatro servicios estén disponibles. Recuerda proyecto, puertos y
subred en un estado local ignorado por Git. Las nueve migraciones se aplican automáticamente.

| NexSpace | Swagger | Mailpit |
| --- | --- | --- |
| http://localhost:5178 | http://localhost:15201/swagger | http://localhost:8025 |

Si los puertos están ocupados, selecciona otros para una instalación nueva:

```powershell
.\Iniciar-NexSpace.ps1 -Proyecto nexspace-evaluacion -PuertoWeb 5197 -PuertoApi 15375 -PuertoMailpit 18095
```

El script muestra las direcciones efectivas. Si necesitas una subred libre, consulta
[redes y recuperación de errores](docs/INSTALACION.md#puertos-alternativos-y-red).
Si Windows restringe scripts, usa una excepción **solo para ese proceso**, sin cambiar la política global:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Iniciar-NexSpace.ps1
```

## Instalación manual con Docker Compose

Los scripts son opcionales. Para una instalación manual nueva, desde la raíz:

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
docker compose -p nexspace -f docker-compose.yml -f docker-compose.frontend.yml up -d --build
```

Conserva ese mismo proyecto y archivos al operar. Si elegiste parámetros distintos o instalaste
mediante scripts, usa el [contexto Compose único](docs/INSTALACION.md#contexto-compose-único), que
recupera la selección y evita crear otra base accidentalmente. No publiques `.env` ni claves reales.

## Registro y primer Administrador

1. Abre NexSpace y registra una cuenta con tu contraseña privada.
2. Abre Mailpit y activa la cuenta mediante el enlace realmente recibido.
3. Ejecuta `.\Crear-Administrador.ps1` e introduce el correo de esa cuenta activa.
4. Inicia sesión de nuevo. Registra y activa otra cuenta para evaluar el rol Estándar.

El script usa la CLI existente del backend: no crea contraseñas ni salta restricciones.
Si elegiste la instalación manual predeterminada, la operación equivalente es:

```powershell
docker compose -p nexspace -f docker-compose.yml -f docker-compose.frontend.yml exec -T api dotnet SISReservas.Api.dll --administrador-inicial alex-admin@test.invalid
```

Sustituye el correo por el de la cuenta que acabas de activar. Solo se permite el aprovisionamiento
inicial cuando aún no existe un Administrador. Recorrido completo: [guía de evaluación](docs/GUIA-EVALUACION.md).

Para detener y reiniciar una instalación seleccionada mediante scripts:

```powershell
.\Detener-NexSpace.ps1
.\Iniciar-NexSpace.ps1
```

Se conservan los volúmenes y datos. Mailpit captura correo local: no prueba entrega a buzones externos;
sus mensajes son temporales si recreas su contenedor. Más detalles en [instalación](docs/INSTALACION.md).

## Arquitectura

Monolito modular con frontend independiente; no es una arquitectura de microservicios.

```mermaid
flowchart LR
  U[Navegador] --> W[React / Nginx]
  W --> A[ASP.NET Core / Session Bearer]
  A --> S[Servicios por módulo]
  S --> D[(SQL Server / EF Core)]
  S --> F[(Volumen de documentos)]
  D --> Q[Despachador de cola SMTP]
  Q --> M[Mailpit]
  S --> X[WeatherAPI opcional]
```

[Arquitectura y decisiones de diseño](docs/ARQUITECTURA.md) ·
[Backend sin frontend, mediante Swagger](docs/GUIA-BACKEND.md).

## Pruebas

Suite backend sin iniciar la aplicación completa (requiere SDK .NET 10):

```powershell
dotnet test SISReservasEspacios.slnx
```

Frontend (requiere Node 24 y npm):

```powershell
npm --prefix frontend ci
npm --prefix frontend test
npm --prefix frontend run build
```

La validación anterior del candidato 6063737 obtuvo **280 xUnit, 49 pruebas frontend y 12 recorridos
Playwright aprobados**. No son resultados nuevos de estos scripts. Integración SQL/SMTP, CoreOnly,
concurrencia, persistencia y comandos adicionales: [configuración y pruebas](docs/CONFIGURACION.md#pruebas).
[Validación de instalación](docs/VALIDACION-INSTALACION.md): 14 pruebas de scripts y 47 comprobaciones
del recorrido real aprobadas. No requiere Pester ni herramientas nuevas.

## Documentación

- [Instalación, scripts y procedimiento manual](docs/INSTALACION.md).
- [Evaluación paso a paso desde la interfaz](docs/GUIA-EVALUACION.md).
- [Configuración, migraciones, SMTP, WeatherAPI y desarrollo local](docs/CONFIGURACION.md).
- [API y evaluación exclusiva del backend](docs/GUIA-BACKEND.md).
- [Arquitectura y decisiones de diseño](docs/ARQUITECTURA.md).
- [Cierre anterior y evidencias sanitizadas](docs/CIERRE-NEXSPACE.md).

## Información académica e historial

**Programación III · TDS-007 · ITLA · 2026-C-3.** Las etiquetas conservan sus versiones entregadas;
main presenta el producto acumulado. Las ampliaciones visuales y administrativas no reemplazan
las evidencias académicas ni cambian las etiquetas históricas.

| Entrega | Referencia |
| --- | --- |
| Asignación1 / Práctica1 | Organización y Control de acceso; [bitácora](docs/bitacora-asignacion-1.md) |
| Asignación2 | `asignacion-2`: Gestión de permisos; [bitácora](docs/bitacora-asignacion-2.md) |
| Práctica2 | `practica-2` y seis defectos; [guía histórica](docs/entregas/guia-acumulada-practica-4.md) |
| Práctica3 | `practica-3` y cuatro mutantes; [auditoría](docs/auditoria-practica-3.md) |
| Práctica4 | `practica-4`: Docker, documentos, persistencia e integración externa |
| Práctica5 | [practica-5](https://github.com/SimonCrucey/SISReservasEspacios/tree/practica-5): notificaciones y reportes |
| Asignación3 | [asignacion-3](https://github.com/SimonCrucey/SISReservasEspacios/tree/asignacion-3): [auditoría y correcciones](docs/auditoria-asignacion-3.md) |
| Asignación4 | [asignacion-4](https://github.com/SimonCrucey/SISReservasEspacios/tree/asignacion-4): [historial de auditoría](docs/bitacora-asignacion-4.md) |

[Máquina de estados](docs/maquina-de-estados.md) · [Criterios](docs/criterios-notificaciones-reportes.md) ·
[README anterior conservado](docs/entregas/guia-nexspace-6063737.md).
