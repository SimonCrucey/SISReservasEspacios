using Microsoft.EntityFrameworkCore;
using SISReservas.Api.Data;
using SISReservas.Api.DTOs.Reservas;
using SISReservas.Api.Models;
using SISReservas.Api.Models.Enums;
namespace SISReservas.Api.Services;

public sealed class ReservaConsultaService(SISReservasDbContext db)
{
    private static IQueryable<DetalleReservaDto> Proyectar(IQueryable<Reserva> q) => q.Select(r => new DetalleReservaDto(r.Id, r.EspacioId, r.Espacio.Nombre, r.UsuarioId, r.Usuario.Nombre, r.FechaInicio, r.FechaFin, r.Estado));
    public async Task<ResultadoReserva<PaginaDto<DetalleReservaDto>>> TodasAsync(Guid actor, FiltroReservasDto f)
    {
        var u = await db.Usuarios.AsNoTracking().FirstOrDefaultAsync(u => u.Id == actor && u.Activo);
        if (u is null) return ResultadoReserva<PaginaDto<DetalleReservaDto>>.Falla(MotivoResultadoReserva.NoAutorizado, "Sesión no disponible.");
        if (u.Rol != Rol.Administrador) return ResultadoReserva<PaginaDto<DetalleReservaDto>>.Falla(MotivoResultadoReserva.Prohibido, "Consulta exclusiva de Administradores.");
        if (f.Pagina is < 1 or > 100000 || f.TamanoPagina is < 1 or > 100 || f.UsuarioId == Guid.Empty || f.EspacioId is < 1 || f.Busqueda?.Length > 150
            || f.Estado.HasValue && !Enum.IsDefined(f.Estado.Value) || f.Inicio.HasValue && f.Inicio.Value.Kind != DateTimeKind.Utc || f.Fin.HasValue && f.Fin.Value.Kind != DateTimeKind.Utc
            || f.Inicio.HasValue && f.Fin.HasValue && (f.Inicio >= f.Fin || (f.Fin - f.Inicio).Value.TotalDays > 3660)) return ResultadoReserva<PaginaDto<DetalleReservaDto>>.Falla(MotivoResultadoReserva.DatosInvalidos, "Filtros inválidos; utiliza instantes UTC y un intervalo inicio < fin de hasta 3660 días.");
        var q = db.Reservas.AsNoTracking().AsQueryable(); if (f.EspacioId.HasValue) q = q.Where(r => r.EspacioId == f.EspacioId); if (f.UsuarioId.HasValue) q = q.Where(r => r.UsuarioId == f.UsuarioId); if (f.Estado.HasValue) q = q.Where(r => r.Estado == f.Estado);
        if (f.Inicio.HasValue) q = q.Where(r => r.FechaFin > f.Inicio.Value); if (f.Fin.HasValue) q = q.Where(r => r.FechaInicio < f.Fin.Value);
        if (!string.IsNullOrWhiteSpace(f.Busqueda)) { var text = f.Busqueda.Trim(); var id = int.TryParse(text, out var parsed) ? parsed : 0; q = q.Where(r => r.Id == id || r.Espacio.Nombre.Contains(text) || r.Usuario.Nombre.Contains(text) || r.Usuario.Email.Contains(text)); }
        var total = await q.CountAsync(); var rows = await Proyectar(q.OrderBy(r => r.FechaInicio).ThenBy(r => r.Id).Skip((f.Pagina - 1) * f.TamanoPagina).Take(f.TamanoPagina)).ToListAsync(); return ResultadoReserva<PaginaDto<DetalleReservaDto>>.Ok(new(total, f.Pagina, f.TamanoPagina, rows));
    }
    public async Task<ResultadoReserva<DetalleReservaDto>> ObtenerAsync(Guid actor, int id)
    {
        var u = await db.Usuarios.AsNoTracking().FirstOrDefaultAsync(u => u.Id == actor && u.Activo); if (u is null) return ResultadoReserva<DetalleReservaDto>.Falla(MotivoResultadoReserva.NoAutorizado, "Sesión no disponible.");
        if (u.Rol is not (Rol.Administrador or Rol.Estandar)) return ResultadoReserva<DetalleReservaDto>.Falla(MotivoResultadoReserva.Prohibido, "Rol no permitido.");
        var r = await Proyectar(db.Reservas.AsNoTracking().Where(r => r.Id == id && (r.UsuarioId == actor || u.Rol == Rol.Administrador))).FirstOrDefaultAsync(); return r is null ? ResultadoReserva<DetalleReservaDto>.Falla(MotivoResultadoReserva.NoEncontrado, "Reserva no encontrada.") : ResultadoReserva<DetalleReservaDto>.Ok(r);
    }
}
