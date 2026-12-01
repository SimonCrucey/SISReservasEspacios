using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using SISReservas.Api.Data;
using SISReservas.Api.DTOs.Reservas;
using SISReservas.Api.Models;
using SISReservas.Api.Models.Enums;
namespace SISReservas.Api.Services;

public sealed class EspacioService(SISReservasDbContext db, AuditoriaService auditoria, TimeProvider reloj)
{
    private async Task<Usuario?> UsuarioAsync(Guid actor) => await db.Usuarios.AsNoTracking().FirstOrDefaultAsync(u => u.Id == actor && u.Activo);
    private static ResultadoReserva<T> Error<T>(MotivoResultadoReserva motivo, string mensaje) => ResultadoReserva<T>.Falla(motivo, mensaje);
    private static string? Validar(GuardarEspacioDto? dto) => dto is null || string.IsNullOrWhiteSpace(dto.Nombre) || dto.Nombre.Trim().Length > 150
        || dto.Descripcion is null || dto.Descripcion.Length > 1000 || dto.Ubicacion is null || dto.Ubicacion.Length > 200
        || !Enum.IsDefined(dto.Tipo) || dto.Capacidad is < 1 or > 100000 ? "Nombre, tipo, descripción, ubicación o capacidad inválidos." : null;
    private static object Valores(Espacio e) => new { id = e.Id, nombre = e.Nombre, tipo = e.Tipo.ToString(), descripcion = e.Descripcion, ubicacion = e.Ubicacion, capacidad = e.Capacidad, activo = e.Activo };
    private static DetalleEspacioDto Dto(Espacio e) => new(e.Id, e.Nombre, e.Tipo, e.Activo, e.Descripcion, e.Ubicacion, e.Capacidad, e.Version, e.ReferenciaAuditoria);
    public async Task<ResultadoReserva<PaginaDto<DetalleEspacioDto>>> ListarAsync(Guid actor, FiltroEspaciosDto f)
    {
        var u = await UsuarioAsync(actor); if (u is null) return Error<PaginaDto<DetalleEspacioDto>>(MotivoResultadoReserva.NoAutorizado, "Sesión no disponible.");
        if (u.Rol is not (Rol.Administrador or Rol.Estandar)) return Error<PaginaDto<DetalleEspacioDto>>(MotivoResultadoReserva.Prohibido, "Rol no permitido.");
        if (f.Pagina is < 1 or > 100000 || f.TamanoPagina is < 1 or > 100 || f.Busqueda?.Length > 150 || f.Tipo.HasValue && !Enum.IsDefined(f.Tipo.Value)) return Error<PaginaDto<DetalleEspacioDto>>(MotivoResultadoReserva.DatosInvalidos, "Filtros inválidos.");
        if (u.Rol != Rol.Administrador && f.Activo == false) return Error<PaginaDto<DetalleEspacioDto>>(MotivoResultadoReserva.Prohibido, "Solo un Administrador consulta espacios inactivos.");
        var q = db.Espacios.AsNoTracking().AsQueryable(); if (u.Rol != Rol.Administrador) q = q.Where(e => e.Activo); else if (f.Activo.HasValue) q = q.Where(e => e.Activo == f.Activo);
        if (f.Tipo.HasValue) q = q.Where(e => e.Tipo == f.Tipo); if (!string.IsNullOrWhiteSpace(f.Busqueda)) { var text = f.Busqueda.Trim(); q = q.Where(e => e.Nombre.Contains(text) || e.Ubicacion.Contains(text)); }
        var total = await q.CountAsync(); var rows = await q.OrderBy(e => e.Nombre).ThenBy(e => e.Id).Skip((f.Pagina - 1) * f.TamanoPagina).Take(f.TamanoPagina).ToListAsync();
        return ResultadoReserva<PaginaDto<DetalleEspacioDto>>.Ok(new(total, f.Pagina, f.TamanoPagina, rows.Select(Dto).ToList()));
    }
    public async Task<ResultadoReserva<DetalleEspacioDto>> ObtenerAsync(Guid actor, int id)
    {
        var u = await UsuarioAsync(actor); if (u is null) return Error<DetalleEspacioDto>(MotivoResultadoReserva.NoAutorizado, "Sesión no disponible.");
        if (u.Rol is not (Rol.Administrador or Rol.Estandar)) return Error<DetalleEspacioDto>(MotivoResultadoReserva.Prohibido, "Rol no permitido.");
        var e = await db.Espacios.AsNoTracking().FirstOrDefaultAsync(e => e.Id == id && (e.Activo || u.Rol == Rol.Administrador)); return e is null ? Error<DetalleEspacioDto>(MotivoResultadoReserva.NoEncontrado, "Espacio no encontrado.") : ResultadoReserva<DetalleEspacioDto>.Ok(Dto(e));
    }
    public async Task<ResultadoReserva<DetalleEspacioDto>> CrearAsync(Guid actor, GuardarEspacioDto? dto) => await EscribirAsync(actor, async () =>
    {
        if (Validar(dto) is { } error) return Error<DetalleEspacioDto>(MotivoResultadoReserva.DatosInvalidos, error);
        var e = new Espacio { Nombre = dto!.Nombre.Trim(), Tipo = dto.Tipo, Descripcion = dto.Descripcion.Trim(), Ubicacion = dto.Ubicacion.Trim(), Capacidad = dto.Capacidad };
        db.Espacios.Add(e); await db.SaveChangesAsync();
        auditoria.Preparar(actor, "CrearEspacio", "Espacio", e.ReferenciaAuditoria, new { existe = false }, Valores(e)); await db.SaveChangesAsync();
        return ResultadoReserva<DetalleEspacioDto>.Ok(Dto(e));
    });
    public async Task<ResultadoReserva<DetalleEspacioDto>> EditarAsync(Guid actor, int id, EditarEspacioDto? dto) => await EscribirAsync(actor, async () =>
    {
        if (Validar(dto) is { } error || dto!.Version == Guid.Empty) return Error<DetalleEspacioDto>(MotivoResultadoReserva.DatosInvalidos, "Datos o versión inválidos.");
        var e = await db.Espacios.FirstOrDefaultAsync(e => e.Id == id); if (e is null) return Error<DetalleEspacioDto>(MotivoResultadoReserva.NoEncontrado, "Espacio no encontrado.");
        if (e.Version != dto.Version) return Error<DetalleEspacioDto>(MotivoResultadoReserva.Conflicto, "El espacio cambió. Actualiza los datos antes de continuar.");
        var nombre = dto.Nombre.Trim(); var descripcion = dto.Descripcion.Trim(); var ubicacion = dto.Ubicacion.Trim();
        if (e.Nombre == nombre && e.Tipo == dto.Tipo && e.Descripcion == descripcion && e.Ubicacion == ubicacion && e.Capacidad == dto.Capacidad) return ResultadoReserva<DetalleEspacioDto>.Ok(Dto(e));
        var antes = Valores(e); e.Nombre = nombre; e.Tipo = dto.Tipo; e.Descripcion = descripcion; e.Ubicacion = ubicacion; e.Capacidad = dto.Capacidad; e.Version = Guid.NewGuid();
        auditoria.Preparar(actor, "ModificarEspacio", "Espacio", e.ReferenciaAuditoria, antes, Valores(e)); await db.SaveChangesAsync(); return ResultadoReserva<DetalleEspacioDto>.Ok(Dto(e));
    });
    public async Task<ResultadoReserva<DetalleEspacioDto>> CambiarActivoAsync(Guid actor, int id, bool activo, Guid version) => await EscribirAsync(actor, async () =>
    {
        if (version == Guid.Empty) return Error<DetalleEspacioDto>(MotivoResultadoReserva.DatosInvalidos, "La versión es obligatoria.");
        var e = await db.Espacios.FirstOrDefaultAsync(e => e.Id == id); if (e is null) return Error<DetalleEspacioDto>(MotivoResultadoReserva.NoEncontrado, "Espacio no encontrado.");
        if (e.Version != version) return Error<DetalleEspacioDto>(MotivoResultadoReserva.Conflicto, "El espacio cambió. Actualiza los datos antes de continuar.");
        if (e.Activo == activo) return ResultadoReserva<DetalleEspacioDto>.Ok(Dto(e));
        var ahora = reloj.GetUtcNow().UtcDateTime;
        if (!activo && await db.Reservas.AnyAsync(r => r.EspacioId == id && (r.Estado == EstadoReserva.Pendiente || r.Estado == EstadoReserva.Confirmada) && r.FechaFin > ahora)) return Error<DetalleEspacioDto>(MotivoResultadoReserva.Conflicto, "No se puede desactivar: existen reservas activas cuyo intervalo no ha finalizado.");
        var antes = Valores(e); e.Activo = activo; e.Version = Guid.NewGuid(); auditoria.Preparar(actor, activo ? "ReactivarEspacio" : "DesactivarEspacio", "Espacio", e.ReferenciaAuditoria, antes, Valores(e)); await db.SaveChangesAsync(); return ResultadoReserva<DetalleEspacioDto>.Ok(Dto(e));
    });
    private async Task<ResultadoReserva<DetalleEspacioDto>> EscribirAsync(Guid actor, Func<Task<ResultadoReserva<DetalleEspacioDto>>> accion)
    {
        var u = await UsuarioAsync(actor); if (u is null) return Error<DetalleEspacioDto>(MotivoResultadoReserva.NoAutorizado, "Sesión no disponible.");
        if (u.Rol != Rol.Administrador) return Error<DetalleEspacioDto>(MotivoResultadoReserva.Prohibido, "Solo un Administrador gestiona espacios.");
        await using IDbContextTransaction? tx = db.Database.IsRelational() ? await db.Database.BeginTransactionAsync(IsolationLevel.Serializable) : null;
        try { var result = await accion(); if (result.Exito && tx is not null) await tx.CommitAsync(); return result; }
        catch (Exception e) when (PersistenciaReservas.EsPersistencia(e))
        {
            await PersistenciaReservas.RevertirAsync(tx, e); db.ChangeTracker.Clear();
            var conflicto = PersistenciaReservas.EsConflicto(e);
            return Error<DetalleEspacioDto>(conflicto ? MotivoResultadoReserva.Conflicto : MotivoResultadoReserva.ErrorPersistencia, conflicto ? "Operación concurrente. Actualiza y reintenta." : "No se pudo guardar el espacio y su auditoría. Reintenta la operación.");
        }
    }
}
