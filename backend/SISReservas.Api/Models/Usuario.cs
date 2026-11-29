using SISReservas.Api.Models.Enums;

namespace SISReservas.Api.Models;

public partial class Usuario
{
    public byte[] RowVersion { get; set; } = [];

    public Guid Id { get; set; } = Guid.NewGuid();

    public string Nombre { get; set; } = string.Empty;

    public string Email { get; set; } = string.Empty;

    public DateTime? PasswordActualizadaEn { get; set; }

    public string PasswordHash { get; set; } = string.Empty;

    public Rol Rol { get; set; } = Rol.Estandar;

    public bool Activo { get; set; }
    public bool CorreoNotificacionesHabilitado { get; set; } = true;

    public int IntentosFallidos { get; set; }

    public DateTime? BloqueadoHasta { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<TokenAcceso> TokensAcceso { get; set; } = new List<TokenAcceso>();

    public ICollection<CorreoEnCola> Correos { get; set; } = new List<CorreoEnCola>();
    public ICollection<Sesion> Sesiones { get; set; } = new List<Sesion>();
    public ICollection<SolicitudPermiso> SolicitudesPermiso { get; set; } = new List<SolicitudPermiso>();
    public ICollection<SolicitudPermiso> SolicitudesResueltas { get; set; } = new List<SolicitudPermiso>();
    public ICollection<UsuarioPermiso> Permisos { get; set; } = new List<UsuarioPermiso>();
}
