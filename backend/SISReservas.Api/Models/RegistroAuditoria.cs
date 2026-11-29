namespace SISReservas.Api.Models;

public sealed class RegistroAuditoria
{
    public Guid Id { get; private set; } = Guid.NewGuid();
    public Guid ActorId { get; private set; }
    public string Accion { get; private set; } = string.Empty;
    public string Entidad { get; private set; } = string.Empty;
    public Guid EntidadId { get; private set; }
    public DateTime FechaUtc { get; private set; }
    public string ValorAnterior { get; private set; } = string.Empty;
    public string ValorNuevo { get; private set; } = string.Empty;
    private RegistroAuditoria() { }
    internal RegistroAuditoria(Guid actor, string accion, string entidad, Guid id, DateTime fecha, string antes, string despues)
        => (ActorId, Accion, Entidad, EntidadId, FechaUtc, ValorAnterior, ValorNuevo) = (actor, accion, entidad, id, fecha, antes, despues);
}
