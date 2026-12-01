using System.Text.Json;
using SISReservas.Api.Serialization;
using Microsoft.EntityFrameworkCore;
using SISReservas.Api.Data;
using SISReservas.Api.DTOs.Auditoria;
using SISReservas.Api.Models;
using SISReservas.Api.Models.Enums;

namespace SISReservas.Api.Services;

public sealed class AuditoriaService(SISReservasDbContext db)
{
    private static readonly JsonSerializerOptions JsonUtc = CrearJsonUtc();
    private static JsonSerializerOptions CrearJsonUtc()
    {
        var opciones = new JsonSerializerOptions();
        opciones.Converters.Add(new UtcDateTimeJsonConverter());
        return opciones;
    }

    // Solo proyecciones explícitas de metadatos. Nunca serializar entidades o peticiones completas.
    internal RegistroAuditoria Preparar(Guid actor, string accion, string entidad, Guid id, object antes, object despues)
    {
        if (actor == Guid.Empty || id == Guid.Empty || string.IsNullOrWhiteSpace(accion))
            throw new ArgumentException("Datos de auditoría incompletos.");
        var registro = new RegistroAuditoria(actor, accion, entidad, id, DateTime.UtcNow,
            JsonSerializer.Serialize(antes, JsonUtc), JsonSerializer.Serialize(despues, JsonUtc));
        db.RegistrosAuditoria.Add(registro);
        return registro;
    }
    internal void DescartarPendientes()
    {
        foreach (var entry in db.ChangeTracker.Entries<RegistroAuditoria>().Where(e => e.State == EntityState.Added).ToList())
            entry.State = EntityState.Detached;
    }
    internal async Task ExigirAdministradorAsync(Guid actor)
    {
        if (!await db.Usuarios.AnyAsync(u => u.Id == actor && u.Activo && u.Rol == Rol.Administrador))
            throw new UnauthorizedAccessException("Solo un Administrador activo puede realizar esta operación.");
    }
    public async Task<PaginaAuditoria> ConsultarAsync(Guid actor, FiltroAuditoria filtro, CancellationToken ct = default)
    {
        await ExigirAdministradorAsync(actor);
        if (filtro is null || filtro.UsuarioId == Guid.Empty || filtro.Pagina is < 1 or > 100000
            || filtro.TamanoPagina is < 1 or > 100 || (filtro.Desde.HasValue && filtro.Hasta.HasValue && filtro.Desde > filtro.Hasta)
            || (filtro.Entidad is not null && filtro.Entidad is not ("SolicitudPermiso" or "Documento" or "Usuario" or "TokenAcceso" or "Espacio")))
            throw new ArgumentException("Filtros inválidos: usa una entidad admitida, fechas de calendario y paginación válida.");
        var consulta = db.RegistrosAuditoria.AsNoTracking().AsQueryable();
        if (filtro.UsuarioId.HasValue) consulta = consulta.Where(a => a.ActorId == filtro.UsuarioId);
        if (filtro.Entidad is not null) consulta = consulta.Where(a => a.Entidad == filtro.Entidad);
        if (filtro.Desde is { } desde)
        {
            var inicio = DateTime.SpecifyKind(desde.ToDateTime(TimeOnly.MinValue), DateTimeKind.Utc);
            consulta = consulta.Where(a => a.FechaUtc >= inicio);
        }
        // Hasta incluye el día UTC completo; MaxValue no necesita un límite superior.
        if (filtro.Hasta is { } hasta && hasta != DateOnly.MaxValue)
        {
            var fin = DateTime.SpecifyKind(hasta.AddDays(1).ToDateTime(TimeOnly.MinValue), DateTimeKind.Utc);
            consulta = consulta.Where(a => a.FechaUtc < fin);
        }
        var total = await consulta.CountAsync(ct);
        var registros = await consulta.OrderByDescending(a => a.FechaUtc).ThenByDescending(a => a.Id)
            .Skip((filtro.Pagina - 1) * filtro.TamanoPagina).Take(filtro.TamanoPagina)
            .Select(a => new RegistroAuditoriaDto(a.Id, a.ActorId, a.Accion, a.Entidad, a.EntidadId,
                a.FechaUtc, a.ValorAnterior, a.ValorNuevo)).ToListAsync(ct);
        return new(total, filtro.Pagina, filtro.TamanoPagina, registros);
    }
}
