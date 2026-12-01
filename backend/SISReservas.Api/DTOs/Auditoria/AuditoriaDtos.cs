namespace SISReservas.Api.DTOs.Auditoria;

public sealed class FiltroAuditoria
{
    public Guid? UsuarioId { get; set; }
    public string? Entidad { get; set; }
    public DateOnly? Desde { get; set; }
    public DateOnly? Hasta { get; set; }
    public int Pagina { get; set; } = 1;
    public int TamanoPagina { get; set; } = 50;
}
public sealed record RegistroAuditoriaDto(Guid Id, Guid ActorId, string Accion, string Entidad,
    Guid EntidadId, DateTime FechaUtc, string ValorAnterior, string ValorNuevo);
public sealed record PaginaAuditoria(int Total, int Pagina, int TamanoPagina, List<RegistroAuditoriaDto> Registros);
