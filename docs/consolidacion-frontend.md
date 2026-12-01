# Consolidación del frontend histórico

La fusión conserva como segundo padre `55e9129` y su aplicación React JavaScript.
La aplicación ejecutable actual es React TypeScript; no se cargan dos routers ni dos
configuraciones Vite. Sus contratos de sesión, archivos multipart y fechas dominicanas
se mantienen en `frontend/src/lib` y sus pruebas. Los 21 casos de EspacioServiceTests
se adaptaron a los DTO versionados y a la auditoría actual, sin retirar sus aserciones.
El listado de estándares incluye solo activos; los inactivos requieren Administrador.
Las escrituras incorporan versión y auditoría: la edición histórica sin versión y el
PATCH de estado anterior no sustituyen esas garantías posteriores.

DatabaseStartup conserva el bloqueo SQL en master y reintentos acotados; Program conserva
CoreOnly y auditoría; el convertidor UTC conserva JsonException para entradas inválidas.
El verificador integral conserva CoreOnly, auditoría, cinco reinicios y migraciones dinámicas.
Las guías JavaScript de `docs/explicacion-frontend.md`, `guia-pruebas-web.md` y
`verificacion-web.md` son históricas (55e9129), no instrucciones de arranque vigentes.

Comprobación tras resolver: 280 xUnit aprobadas, 0 fallidas, 0 omitidas
(259 actuales más 21 casos de la rama anterior).
