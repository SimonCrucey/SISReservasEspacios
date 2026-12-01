using SISReservas.Api.Models.Enums;

namespace SISReservas.Api.Models;

public class Espacio
{
    public int Id { get; set; }

    public string Nombre { get; set; } = string.Empty;

    public string Descripcion { get; set; } = "";
    public string Ubicacion { get; set; } = "";
    public int? Capacidad { get; set; }
    public Guid Version { get; set; } = Guid.NewGuid();
    // El historial Core utiliza GUID; conserva su contrato y el ID numérico de Espacio.
    public Guid ReferenciaAuditoria { get; set; } = Guid.NewGuid();
    public TipoEspacio Tipo { get; set; }

    public bool Activo { get; set; } = true;

    public ICollection<Reserva> Reservas { get; set; } = new List<Reserva>();
}
