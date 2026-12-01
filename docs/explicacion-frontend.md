> Documento histórico del frontend JavaScript (55e9129). Para la versión actual consulte README.md.

# Cómo funciona el frontend de SISReservasEspacios

Esta aplicación existe únicamente en la rama `frontend`. `main` contiene el
backend académico y la corrección de arranque SQL. No hay React en `practica-5`.
No usamos Redux, Next.js, una biblioteca de componentes ni un servidor Node para
las reglas de negocio. Vite sirve los archivos durante el desarrollo.

## 1. React y los componentes

React permite describir una pantalla mediante funciones que devuelven JSX.
Un componente reúne la presentación y el estado de una parte de la interfaz.
Por ejemplo, `Reservas.jsx` describe el formulario y el historial de reservas.
`Estado` en `components/UI.jsx` presenta una etiqueta visual; no decide si una
transición está permitida. Esa regla continúa en C#.

JSX permite escribir `<Estado>{estadosReserva[r.estado]}</Estado>`. React escapa
el texto recibido de la API: no insertamos HTML de notificaciones o archivos.

## 2. Punto de entrada: main.jsx

`frontend/index.html` tiene un elemento `root`. `src/main.jsx` llama a
`createRoot(...).render(...)` para colocar la aplicación allí. `BrowserRouter`
habilita las rutas y `StrictMode` ayuda a detectar problemas de desarrollo.
StrictMode puede repetir los efectos iniciales; por eso los efectos de carga
solo hacen lecturas, nunca crean reservas automáticamente.

## 3. App.jsx

`App` mantiene `user`, define las rutas y coordina login/logout.
Después de un login válido, guarda el token en memoria mediante
`setSessionToken` y consulta `/api/auth/me`. La respuesta real contiene `id`,
`nombre`, `email` y `rol`. Con esos datos dibuja `Sidebar` y `Navbar`.

No asumimos que HTTP 200 siempre significa login exitoso: el backend puede
devolver un mensaje sin `sessionToken` para una cuenta no disponible. `login`
verifica que exista el token antes de entrar al resumen.

## 4. useState

`useState` guarda un valor entre renderizados del componente. En `Reservas`:

```jsx
const [items, setItems] = useState([]);
```

`items` contiene las reservas obtenidas de SQL a través de la API.
`setItems` actualiza la lista y React vuelve a dibujar la tabla. No necesitamos
modificar manualmente las filas con `document.querySelector`.

## 5. useEffect

`useEffect` ejecuta una sincronización después de renderizar. Al abrir Reservas
se ejecuta `load`, que consulta reservas propias y espacios activos. La lista
de dependencias vacía significa que esa carga corresponde al montaje de la
pantalla. Los cambios hechos con botones vuelven a llamar explícitamente a
`load`. En Correos la dependencia es `page`: cambiar de página recarga la cola.

## 6. fetch y api.js

`services/api.js` centraliza las peticiones. Ejemplo real:

```js
await api('/reservas', {
  method: 'POST',
  body: { espacioId: 1, fechaInicio, fechaFin },
});
```

La función añade `/api`, convierte el DTO a JSON y comprueba `response.ok`.
Para documentos reconoce `FormData` y deja que el navegador construya el
`Content-Type` multipart con su boundary. Una descarga utiliza `response.blob()`.
Las respuestas 204 no tienen cuerpo y se interpretan como `null`.

## 7. Cómo llega la llamada a ASP.NET Core

El navegador consulta `http://127.0.0.1:5173/api/reservas`. El proxy de
`vite.config.js` reenvía `/api` a `http://127.0.0.1:5054` por defecto.
ASP.NET Core valida la sesión, selecciona el controlador y llama al servicio.
`API_TARGET` puede cambiar ese destino en el proceso de Vite para pruebas
aisladas. No es una clave de API ni se incorpora al JavaScript del navegador.
No se modificó CORS ni se deshabilitó autorización.

## 8. Bearer y sesión

El login devuelve `sessionToken`. `api` añade
`Authorization: Bearer <token>` a las llamadas siguientes.
El token solo vive en una variable del módulo: no se guarda en localStorage,
sessionStorage, cookies o archivos. Recargar la página exige volver a entrar.
Cerrar sesión llama al endpoint real y limpia el estado local tras el éxito.
Un HTTP 401 de una sesión activa dispara `sesion-expirada` y cierra la sesión
visual. Nunca mostramos el token en pantalla ni en registros de pruebas.
Las contraseñas solo se usan para enviar el formulario; no se almacenan.

## 9. Rutas

`Routes` elige una pantalla según la URL. `NavLink` cambia de pantalla sin
recargar todo el documento y resalta el enlace activo.
Las rutas públicas son `/login`, `/registro`, `/activar`, `/recuperar` y
`/restablecer`. Las demás usan `ProtectedRoute`. `/usuarios` y `/correos`
requieren Administrador en la interfaz.

La protección visual mejora la experiencia, pero no reemplaza la del servidor:
una petición manual sin permiso sigue recibiendo 401, 403 o 404 según el contrato.

## 10. Datos de SQL Server

React no se conecta directamente a SQL Server. `Dashboard` consulta reservas,
solicitudes y notificaciones reales y calcula las tarjetas con esas respuestas.
Mientras carga muestra `—`; no rellena contadores ficticios con cero.
`Reportes` consume agregados calculados en SQL por `ReporteService`, incluida
la precisión de H-01. Solo da formato al número recibido.

## 11. Formularios y fechas

Los formularios llaman a `preventDefault` para evitar la navegación HTML
tradicional. `new FormData(form)` recoge los campos y los convierte al DTO
esperado. `espacioId` y los enums se envían como números.
Los controles datetime-local representan el calendario y horario del recinto en
`America/Santo_Domingo`, aunque el navegador esté en otra zona. `utc` usa
`fromZonedTime` de date-fns-tz y devuelve ISO UTC. `fecha` muestra los instantes
mediante Intl con esa misma zona explícita. No se suman cuatro horas manualmente.
El backend identifica los DateTime UTC con `Z` al serializar, incluso cuando
SQL devuelve Kind.Unspecified. No cambia los ticks ni las fechas guardadas.
DateTimeOffset ya incluye su offset; DateOnly es una fecha de calendario y no
se pasa a `fecha`. El backend conserva sus validaciones de entrada.
La conversión está centralizada en `services/fechas.js`, usando
[fromZonedTime](https://github.com/marnusw/date-fns-tz#fromzonedtime).
Nunca se envía un `usuarioId` arbitrario para crear reservas o notificaciones.

## 12. Errores y carga

`useAccion` es un pequeño hook con `busy`, `message`, `error` y `run`.
`run` ejecuta una acción, captura el error y desactiva botones mientras espera.
`Mensaje` usa `role="alert"` para errores y `role="status"` para resultados.
`api` conserva el HTTP y el mensaje controlado: por ejemplo,
`HTTP 409: ...` al intentar cancelar una reserva terminal.
Si no existe conexión se explica que hay que revisar API y proxy.

## 13. Recorrido de archivos

| Archivo | Responsabilidad |
| --- | --- |
| `App.jsx` | Sesión y rutas |
| `main.jsx` | Montaje de React |
| `components/Navbar.jsx`, `Sidebar.jsx` | Navegación y usuario actual |
| `components/ProtectedRoute.jsx` | Acceso visual por sesión y rol |
| `components/UI.jsx` | Campos, mensajes, tablas y estado de acciones |
| `services/api.js` | fetch, Bearer, errores, formatos y enums reales |
| `pages/Auth.jsx` | Registro, login, activación y recuperación |
| `pages/Dashboard.jsx` | Resumen de datos propios |
| `pages/Espacios.jsx` | Consulta y administración de espacios, disponibilidad y planificación exterior |
| `pages/Reservas.jsx` | Creación, listado propio y transiciones existentes |
| `pages/Permisos.jsx` | Solicitudes y resolución administrativa |
| `pages/Notificaciones.jsx` | Bandeja, lectura y preferencias |
| `pages/Reportes.jsx` | Dos reportes con filtros |
| `pages/Correos.jsx` | Cola administrativa paginada |
| `pages/Documentos.jsx` | Subida multipart, listado, descarga y eliminación lógica |
| `pages/Usuarios.jsx`, `Cuenta.jsx` | Administración y cambio de contraseña |
| `styles.css` | Diseño responsive sin biblioteca de componentes |
| `tests/web.mjs` | Prueba opcional en Edge y Docker aislado |
| `mailpit.conf` y `docker-compose.web.yml` | Proxy loopback al buzón sin recrear Mailpit |

## 14. Administración de espacios y límites del backend

`Espacios` recibe `user` desde App y distingue el rol. El Administrador carga
GET `/api/espacios`, incluidos inactivos. Estándar mantiene el GET anterior de
espacios activos. `formOpen`, `editingId` y `datos` son estados normales de React:
no hay librería de formularios. `openForm` prepara crear/editar, `save` envía
POST o PUT y `toggle` confirma y envía PATCH con el nuevo estado activo.
Tras el éxito, `load` recarga los datos reales de la API y useAccion muestra
el mensaje HTTP. El formulario solo envía `nombre` y `tipo`; no inventa capacidad.

En C#, `EspaciosController` exige Session y Administrador. `EspacioService`
comprueba además el rol activo en SQL, valida nombre y enum y llama a
`SaveChangesAsync`. EF inserta el espacio nuevo o actualiza Nombre/Tipo/Activo.
No asigna Id ni Reservas desde el cliente: esas relaciones históricas se conservan.
Desactivar es guardar Activo=false, no borrar. La regla de ReservaService que
exige un espacio activo sigue rechazando nuevas reservas. No hubo cambio de
esquema ni se añadió una operación DELETE. Esconder botones en React mejora
la experiencia, pero la seguridad sigue aplicada en el servidor.

El comando de primer Administrador todavía prepara una cancha si no hay espacios.
No existe un listado administrativo de
todas las reservas: el historial es propio; un Administrador puede confirmar
por un ID que le comunique el propietario. Completar una reserva sigue siendo
una operación interna; no se expone un botón que suplante al sistema.
El endpoint de clima devuelve una recomendación de lluvia/viento, no las
mediciones crudas. React muestra esa respuesta y los errores reales del proveedor.

## 15. Frontend frente a backend

React presenta formularios y resultados. ASP.NET Core valida sesión, roles,
propiedad, permisos, fechas, disponibilidad y transiciones. EF Core guarda datos
en SQL. Mailpit captura correo local; React no lee la base ni la cola para
obtener tokens. El operador abre el buzón local para activar o recuperar.

## 16. Del clic a SQL: crear reserva

1. El usuario selecciona espacio e intervalo en `Reservas.jsx`.
2. El formulario convierte fechas a UTC y llama a `api('/reservas', ...)`.
3. `api.js` añade el Bearer y serializa el DTO.
4. Vite reenvía a ASP.NET Core.
5. El esquema Session valida la sesión y `ReservasController` obtiene el usuario.
6. `ReservaService` comprueba rol/permiso, fechas, espacio y solapamientos.
7. EF persiste la reserva Pendiente en SQL Server o devuelve un rechazo controlado.
8. React muestra HTTP 201 y recarga el historial. Un error muestra su HTTP real.

## Quince preguntas de defensa

1. **¿Por qué React?** Permite dividir la interfaz en pantallas y actualizar las
   listas a partir del estado, sin programar manualmente cada cambio del DOM.
2. **¿Para qué Vite?** Sirve y compila el frontend; durante desarrollo también
   reenvía `/api` al backend existente.
3. **¿React consulta SQL?** No. Usa fetch contra ASP.NET Core y recibe DTOs.
4. **¿Qué guarda useState?** Valores de la pantalla, por ejemplo la lista `items`
   de Reservas, los mensajes y el usuario autenticado de App.
5. **¿Para qué useEffect?** Para cargar datos al abrir una pantalla o cambiar
   una dependencia, como el número de página de Correos.
6. **¿Por qué no creas reservas en un efecto?** Un efecto puede repetirse en
   desarrollo; las escrituras corresponden a acciones explícitas del usuario.
7. **¿Dónde guardas el token?** Solo en memoria, mediante `setSessionToken`.
   Recargar requiere login; no se persisten credenciales en el navegador.
8. **¿Ocultar un botón garantiza seguridad?** No. La API valida sesión, rol,
   propiedad y permiso en cada operación.
9. **¿Cómo se envía un archivo?** Con FormData y el campo `archivo`, sin forzar
   manualmente el boundary multipart.
10. **¿Cómo descargas con Bearer?** fetch recibe un Blob autorizado; se crea una
    URL temporal y se revoca después de iniciar la descarga.
11. **¿Cómo comunicas un conflicto?** api lanza un error con HTTP 409 y el mensaje
    de la API; useAccion lo muestra mediante Mensaje.
12. **¿Qué zona horaria envías?** El formulario usa hora de República Dominicana.
    `utc` la convierte a ISO UTC con la zona IANA, independientemente del equipo.
13. **¿Dónde se calculan las horas de los reportes?** En SQL mediante el servicio
    C#, conservando ticks de 100 ns; React solo presenta el resultado.
14. **¿Por qué no hay botón para completar una reserva?** El contrato actual
    reserva esa transición para una operación interna del sistema.
15. **¿Qué pasa al cambiar de página?** React Router selecciona otro componente
    sin recargar el documento; cada pantalla carga sus propios datos de la API.
