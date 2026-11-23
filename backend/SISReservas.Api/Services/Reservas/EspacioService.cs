using Microsoft.EntityFrameworkCore;
using SISReservas.Api.Data;
using SISReservas.Api.DTOs.Reservas;
using SISReservas.Api.Models;
using SISReservas.Api.Models.Enums;

namespace SISReservas.Api.Services;

public class EspacioService(SISReservasDbContext db)
{
    private async Task<MotivoResultadoReserva?> AutorizarAsync(Guid usuarioId)
    {
        var usuario = await db.Usuarios.AsNoTracking().FirstOrDefaultAsync(u => u.Id == usuarioId && u.Activo);
        if (usuario is null) return MotivoResultadoReserva.NoAutorizado;
        return usuario.Rol == Rol.Administrador ? null : MotivoResultadoReserva.Prohibido;
    }

    private static bool DatosValidos(GuardarEspacioDto? datos) => datos is not null
        && !string.IsNullOrWhiteSpace(datos.Nombre) && datos.Nombre.Length <= 150
        && Enum.IsDefined(datos.Tipo);

    public async Task<ResultadoReserva<List<EspacioAdministracionDto>>> ListarAsync(Guid usuarioId)
    {
        var rechazo = await AutorizarAsync(usuarioId);
        if (rechazo.HasValue) return ResultadoReserva<List<EspacioAdministracionDto>>.Falla(rechazo.Value, "Requiere Administrador activo.");
        var espacios = await db.Espacios.AsNoTracking().OrderBy(e => e.Id)
            .Select(e => new EspacioAdministracionDto(e.Id, e.Nombre, e.Tipo, e.Activo)).ToListAsync();
        return ResultadoReserva<List<EspacioAdministracionDto>>.Ok(espacios);
    }

    public async Task<ResultadoReserva<EspacioAdministracionDto>> CrearAsync(Guid usuarioId, GuardarEspacioDto? datos)
    {
        var rechazo = await AutorizarAsync(usuarioId);
        if (rechazo.HasValue) return Fallo(rechazo.Value, "Requiere Administrador activo.");
        if (!DatosValidos(datos)) return Fallo(MotivoResultadoReserva.DatosInvalidos, "Nombre obligatorio de hasta 150 caracteres y tipo válido (1, 2 o 3).");
        var espacio = new Espacio { Nombre = datos!.Nombre.Trim(), Tipo = datos.Tipo, Activo = true };
        db.Espacios.Add(espacio);
        await db.SaveChangesAsync();
        return ResultadoReserva<EspacioAdministracionDto>.Ok(ToDto(espacio));
    }

    public async Task<ResultadoReserva<EspacioAdministracionDto>> EditarAsync(Guid usuarioId, int id, GuardarEspacioDto? datos)
    {
        var rechazo = await AutorizarAsync(usuarioId);
        if (rechazo.HasValue) return Fallo(rechazo.Value, "Requiere Administrador activo.");
        if (!DatosValidos(datos)) return Fallo(MotivoResultadoReserva.DatosInvalidos, "Nombre obligatorio de hasta 150 caracteres y tipo válido (1, 2 o 3).");
        var espacio = await db.Espacios.FindAsync(id);
        if (espacio is null) return Fallo(MotivoResultadoReserva.NoEncontrado, "Espacio no encontrado.");
        // No se asignan Id, Activo ni Reservas desde el DTO de edición.
        espacio.Nombre = datos!.Nombre.Trim();
        espacio.Tipo = datos.Tipo;
        await db.SaveChangesAsync();
        return ResultadoReserva<EspacioAdministracionDto>.Ok(ToDto(espacio));
    }

    public async Task<ResultadoReserva<EspacioAdministracionDto>> CambiarEstadoAsync(Guid usuarioId, int id, bool? activo)
    {
        var rechazo = await AutorizarAsync(usuarioId);
        if (rechazo.HasValue) return Fallo(rechazo.Value, "Requiere Administrador activo.");
        if (!activo.HasValue) return Fallo(MotivoResultadoReserva.DatosInvalidos, "Indica el estado activo.");
        var espacio = await db.Espacios.FindAsync(id);
        if (espacio is null) return Fallo(MotivoResultadoReserva.NoEncontrado, "Espacio no encontrado.");
        espacio.Activo = activo.Value;
        await db.SaveChangesAsync();
        return ResultadoReserva<EspacioAdministracionDto>.Ok(ToDto(espacio));
    }

    private static EspacioAdministracionDto ToDto(Espacio e) => new(e.Id, e.Nombre, e.Tipo, e.Activo);
    private static ResultadoReserva<EspacioAdministracionDto> Fallo(MotivoResultadoReserva motivo, string mensaje)
        => ResultadoReserva<EspacioAdministracionDto>.Falla(motivo, mensaje);
}
