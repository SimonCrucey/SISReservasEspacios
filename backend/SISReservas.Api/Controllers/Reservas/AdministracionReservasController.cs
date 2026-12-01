using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SISReservas.Api.Services;
using SISReservas.Api.DTOs.Reservas;
namespace SISReservas.Api.Controllers;

public abstract class ConsultaReservasControllerBase : ControllerBase
{
    protected Guid Actor => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
    protected static IActionResult Resultado<T>(ResultadoReserva<T> r, int exito = 200) => r.Exito ? new ObjectResult(r.Valor) { StatusCode = exito } : new ObjectResult(new { message = r.Mensaje }) { StatusCode = r.Motivo switch { MotivoResultadoReserva.DatosInvalidos => 400, MotivoResultadoReserva.NoAutorizado => 401, MotivoResultadoReserva.Prohibido => 403, MotivoResultadoReserva.NoEncontrado => 404, MotivoResultadoReserva.Conflicto => 409, _ => 503 } };
}
[ApiController, Route("api/espacios"), Authorize(AuthenticationSchemes = "Session", Roles = "Administrador,Estandar")]
public sealed class EspaciosController(EspacioService espacios) : ConsultaReservasControllerBase
{
    [HttpGet] public async Task<IActionResult> Listar([FromQuery] FiltroEspaciosDto f) => Resultado(await espacios.ListarAsync(Actor, f));
    [HttpGet("{id:int}")] public async Task<IActionResult> Detalle(int id) => Resultado(await espacios.ObtenerAsync(Actor, id));
    [HttpPost, Authorize(Roles = "Administrador")] public async Task<IActionResult> Crear(GuardarEspacioDto dto) => Resultado(await espacios.CrearAsync(Actor, dto), 201);
    [HttpPut("{id:int}"), Authorize(Roles = "Administrador")] public async Task<IActionResult> Editar(int id, EditarEspacioDto dto) => Resultado(await espacios.EditarAsync(Actor, id, dto));
    [HttpPost("{id:int}/desactivar"), Authorize(Roles = "Administrador")] public async Task<IActionResult> Desactivar(int id, VersionEspacioDto dto) => Resultado(await espacios.CambiarActivoAsync(Actor, id, false, dto.Version));
    [HttpPost("{id:int}/reactivar"), Authorize(Roles = "Administrador")] public async Task<IActionResult> Reactivar(int id, VersionEspacioDto dto) => Resultado(await espacios.CambiarActivoAsync(Actor, id, true, dto.Version));
}
[ApiController, Route("api/reservas"), Authorize(AuthenticationSchemes = "Session", Roles = "Administrador,Estandar")]
public sealed class ReservasConsultaController(ReservaConsultaService consultas) : ConsultaReservasControllerBase
{
    [HttpGet, Authorize(Roles = "Administrador")] public async Task<IActionResult> Todas([FromQuery] FiltroReservasDto f) => Resultado(await consultas.TodasAsync(Actor, f));
    [HttpGet("{id:int}")] public async Task<IActionResult> Detalle(int id) => Resultado(await consultas.ObtenerAsync(Actor, id));
}
