using System.ComponentModel.DataAnnotations;
using SISReservas.Api.Models.Enums;
namespace SISReservas.Api.DTOs.Reservas;

public class GuardarEspacioDto
{
    [Required, StringLength(150)] public string Nombre { get; set; } = "";
    public TipoEspacio Tipo { get; set; }
    [StringLength(1000)] public string Descripcion { get; set; } = "";
    [StringLength(200)] public string Ubicacion { get; set; } = "";
    [Range(1, 100000)] public int? Capacidad { get; set; }
}
public sealed class EditarEspacioDto : GuardarEspacioDto { public Guid Version { get; set; } }
public sealed class VersionEspacioDto { public Guid Version { get; set; } }
public sealed class FiltroEspaciosDto
{
    public bool? Activo { get; set; }
    public TipoEspacio? Tipo { get; set; }
    [StringLength(150)] public string? Busqueda { get; set; }
    [Range(1, 100000)] public int Pagina { get; set; } = 1;
    [Range(1, 100)] public int TamanoPagina { get; set; } = 24;
}
public sealed record DetalleEspacioDto(int Id, string Nombre, TipoEspacio Tipo, bool Activo,
    string Descripcion, string Ubicacion, int? Capacidad, Guid Version, Guid ReferenciaAuditoria);
public sealed record PaginaDto<T>(int Total, int Pagina, int TamanoPagina, List<T> Registros);
public sealed class FiltroReservasDto
{
    [Range(1, int.MaxValue)] public int? EspacioId { get; set; }
    public Guid? UsuarioId { get; set; }
    public EstadoReserva? Estado { get; set; }
    public DateTime? Inicio { get; set; }
    public DateTime? Fin { get; set; }
    [StringLength(150)] public string? Busqueda { get; set; }
    [Range(1, 100000)] public int Pagina { get; set; } = 1;
    [Range(1, 100)] public int TamanoPagina { get; set; } = 50;
}
public sealed record DetalleReservaDto(int Id, int EspacioId, string Espacio, Guid UsuarioId,
    string Usuario, DateTime FechaInicio, DateTime FechaFin, EstadoReserva Estado);
