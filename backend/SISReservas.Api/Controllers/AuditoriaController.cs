using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SISReservas.Api.DTOs.Auditoria;
using SISReservas.Api.Services;

namespace SISReservas.Api.Controllers;

[ApiController]
[Route("api/auditoria")]
[Authorize(AuthenticationSchemes = "Session", Roles = "Administrador")]
public sealed class AuditoriaController(AuditoriaService auditoria) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Consultar([FromQuery] FiltroAuditoria filtro, CancellationToken ct)
    {
        if (!Guid.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var actor)) return Unauthorized();
        try { return Ok(await auditoria.ConsultarAsync(actor, filtro, ct)); }
        catch (UnauthorizedAccessException) { return Forbid(); }
        catch (ArgumentException e) { return BadRequest(new { message = e.Message }); }
    }
}
