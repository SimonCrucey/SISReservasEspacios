using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SISReservas.Api.DTOs.Reservas;
using SISReservas.Api.Models.Enums;
using SISReservas.Api.Services;

namespace SISReservas.Api.Controllers;

[ApiController]
[Route("api/espacios")]
[Authorize(AuthenticationSchemes = "Session", Roles = nameof(Rol.Administrador))]
public class EspaciosController(EspacioService espacios) : ControllerBase
{
    [HttpGet]
    public Task<IActionResult> Listar() => Ejecutar(espacios.ListarAsync);

    [HttpPost]
    public Task<IActionResult> Crear(GuardarEspacioDto datos) => Ejecutar(id => espacios.CrearAsync(id, datos), 201);

    [HttpPut("{id:int}")]
    public Task<IActionResult> Editar(int id, GuardarEspacioDto datos) => Ejecutar(usuario => espacios.EditarAsync(usuario, id, datos));

    [HttpPatch("{id:int}/estado")]
    public Task<IActionResult> Estado(int id, EstadoEspacioDto datos) => Ejecutar(usuario => espacios.CambiarEstadoAsync(usuario, id, datos.Activo));

    private async Task<IActionResult> Ejecutar<T>(Func<Guid, Task<ResultadoReserva<T>>> operacion, int exito = 200)
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id)) return Unauthorized();
        try
        {
            var resultado = await operacion(id);
            if (resultado.Exito) return StatusCode(exito, resultado.Valor);
            var codigo = resultado.Motivo switch
            {
                MotivoResultadoReserva.NoAutorizado => 401,
                MotivoResultadoReserva.Prohibido => 403,
                MotivoResultadoReserva.NoEncontrado => 404,
                MotivoResultadoReserva.DatosInvalidos => 400,
                _ => 503
            };
            return StatusCode(codigo, new { message = resultado.Mensaje });
        }
        catch (DbUpdateException)
        {
            return StatusCode(503, new { message = "No se pudo guardar el espacio. Intenta de nuevo." });
        }
    }
}
