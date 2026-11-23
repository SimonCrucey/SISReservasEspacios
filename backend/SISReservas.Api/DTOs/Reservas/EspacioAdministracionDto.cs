using System.ComponentModel.DataAnnotations;
using SISReservas.Api.Models.Enums;

namespace SISReservas.Api.DTOs.Reservas;

public sealed class GuardarEspacioDto
{
    [Required, MaxLength(150)]
    public string Nombre { get; set; } = string.Empty;
    public TipoEspacio Tipo { get; set; }
}

public sealed class EstadoEspacioDto
{
    [Required]
    public bool? Activo { get; set; }
}

public sealed record EspacioAdministracionDto(int Id, string Nombre, TipoEspacio Tipo, bool Activo);
