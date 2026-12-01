using Microsoft.EntityFrameworkCore;
using SISReservas.Api.Data;
using SISReservas.Api.DTOs.Users;
using SISReservas.Api.Models.Enums;

namespace SISReservas.Api.Services;

public class UserAdministrationService
{
    private readonly SISReservasDbContext _context;
    private readonly SessionService _sessionService;

    public UserAdministrationService(
        SISReservasDbContext context,
        SessionService sessionService)
    {
        _context = context;
        _sessionService = sessionService;
    }

    public async Task<List<UserResponseDto>> GetUsersAsync()
    {
        return await _context.Usuarios
            .AsNoTracking()
            .Select(u => new UserResponseDto
            {
                Id = u.Id,
                Nombre = u.Nombre,
                Email = u.Email,
                Rol = u.Rol,
                Activo = u.Activo
            })
            .ToListAsync();
    }

    public async Task<List<UserSummaryDto>> GetUserSummariesAsync()
    {
        return await _context.Usuarios
            .AsNoTracking()
            .Select(u => new UserSummaryDto
            {
                Id = u.Id,
                Nombre = u.Nombre
            })
            .ToListAsync();
    }

    public async Task<bool> ChangeRoleAsync(Guid userId, Rol rol, Guid actorId)
    {
        var auditoria = new AuditoriaService(_context);
        await auditoria.ExigirAdministradorAsync(actorId);
        var usuario = await _context.Usuarios.FindAsync(userId);

        if (usuario is null)
            return false;

        if (!Enum.IsDefined(rol)) throw new ArgumentException("Rol inválido.");
        if (usuario.Rol == rol)
        {
            // Conserva la revocación histórica, sin inventar un cambio de rol.
            await _sessionService.RevokeAllForUserAsync(usuario.Id);
            return true;
        }
        auditoria.Preparar(actorId, "CambiarRol", "Usuario", usuario.Id, new { rol = usuario.Rol.ToString() }, new { rol = rol.ToString() });
        usuario.Rol = rol;

        await _sessionService.PrepararRevocacionAsync(usuario.Id);
        await _context.SaveChangesAsync();

        return true;
    }

    public async Task<bool> DeactivateAsync(Guid userId, Guid actorId)
    {
        var auditoria = new AuditoriaService(_context);
        await auditoria.ExigirAdministradorAsync(actorId);
        var usuario = await _context.Usuarios.FindAsync(userId);

        if (usuario is null)
            return false;

        if (!usuario.Activo)
        {
            await _sessionService.RevokeAllForUserAsync(usuario.Id);
            return true;
        }
        auditoria.Preparar(actorId, "DesactivarUsuario", "Usuario", usuario.Id, new { activo = true }, new { activo = false });
        usuario.Activo = false;

        await _sessionService.PrepararRevocacionAsync(usuario.Id);
        await _context.SaveChangesAsync();

        return true;
    }

    public async Task<bool> ActivateAsync(Guid userId, Guid actorId)
    {
        var auditoria = new AuditoriaService(_context);
        await auditoria.ExigirAdministradorAsync(actorId);
        var usuario = await _context.Usuarios.FindAsync(userId);

        if (usuario is null)
            return false;

        if (usuario.Activo) return true;
        auditoria.Preparar(actorId, "ReactivarUsuario", "Usuario", usuario.Id, new { activo = false }, new { activo = true });
        usuario.Activo = true;

        await _context.SaveChangesAsync();

        return true;
    }
}