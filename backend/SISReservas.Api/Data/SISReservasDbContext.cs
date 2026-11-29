using Microsoft.EntityFrameworkCore;
using SISReservas.Api.Models;

namespace SISReservas.Api.Data;

public partial class SISReservasDbContext : DbContext
{
    public SISReservasDbContext(DbContextOptions<SISReservasDbContext> options)
        : base(options)
    {
    }

    public DbSet<RegistroAuditoria> RegistrosAuditoria => Set<RegistroAuditoria>();

    private void ProtegerAuditoria()
    {
        if (ChangeTracker.Entries<RegistroAuditoria>().Any(e => e.State is EntityState.Modified or EntityState.Deleted))
            throw new InvalidOperationException("El historial de auditoría es inmutable.");
    }
    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        ProtegerAuditoria();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }
    public override Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
    {
        ProtegerAuditoria();
        return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

    public DbSet<Usuario> Usuarios => Set<Usuario>();
    public DbSet<TokenAcceso> TokensAcceso => Set<TokenAcceso>();
    public DbSet<CorreoEnCola> CorreosEnCola => Set<CorreoEnCola>();
    public DbSet<Sesion> Sesiones => Set<Sesion>();
    public DbSet<SolicitudPermiso> SolicitudesPermiso => Set<SolicitudPermiso>();
    public DbSet<UsuarioPermiso> PermisosUsuario => Set<UsuarioPermiso>();
    public DbSet<Documento> Documentos => Set<Documento>();
    public DbSet<Notificacion> Notificaciones => Set<Notificacion>();

    partial void ConfigurarReservas(ModelBuilder modelBuilder);

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        ConfigurarReservas(modelBuilder);
        modelBuilder.Entity<Usuario>().Property(u => u.RowVersion).IsRowVersion();
        modelBuilder.Entity<TokenAcceso>().Property(t => t.RowVersion).IsRowVersion();
        modelBuilder.Entity<Documento>().Property(d => d.RowVersion).IsRowVersion();
        modelBuilder.Entity<RegistroAuditoria>(entity =>
        {
            entity.HasKey(a => a.Id);
            entity.Property(a => a.Accion).HasMaxLength(80).IsRequired();
            entity.Property(a => a.Entidad).HasMaxLength(40).IsRequired();
            entity.Property(a => a.ValorAnterior).IsRequired();
            entity.Property(a => a.ValorNuevo).IsRequired();
            entity.HasIndex(a => new { a.ActorId, a.FechaUtc });
            entity.HasIndex(a => new { a.Entidad, a.FechaUtc });
            entity.HasIndex(a => a.FechaUtc);
            entity.HasOne<Usuario>().WithMany().HasForeignKey(a => a.ActorId).OnDelete(DeleteBehavior.Restrict);
        });
        modelBuilder.Entity<Usuario>().Property(u => u.CorreoNotificacionesHabilitado).HasDefaultValue(true);
        modelBuilder.Entity<Notificacion>(entity =>
        {
            entity.Property(n => n.Asunto).HasMaxLength(250).IsRequired();
            entity.Property(n => n.Mensaje).IsRequired();
            entity.HasIndex(n => new { n.UsuarioId, n.LeidaEn, n.CreadaEn });
            entity.HasOne<Usuario>().WithMany().HasForeignKey(n => n.UsuarioId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Documento>(entity =>
        {
            entity.Property(d => d.NombreOriginal).HasMaxLength(255);
            entity.Property(d => d.NombreInterno).HasMaxLength(32);
            entity.Property(d => d.Mime).HasMaxLength(127);
            entity.HasIndex(d => d.NombreInterno).IsUnique();
            entity.HasIndex(d => new { d.UsuarioId, d.EliminadoEn });
            entity.HasOne<Usuario>().WithMany().HasForeignKey(d => d.UsuarioId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Usuario>(entity =>
        {
            entity.HasKey(u => u.Id);

            entity.Property(u => u.Nombre)
                .HasMaxLength(150)
                .IsRequired();

            entity.Property(u => u.Email)
                .HasMaxLength(320)
                .IsRequired();

            entity.HasIndex(u => u.Email)
                .IsUnique();

            entity.Property(u => u.PasswordHash)
                .IsRequired();

            entity.Property(u => u.Rol)
                .HasConversion<string>()
                .HasMaxLength(30)
                .IsRequired();
        });

        modelBuilder.Entity<TokenAcceso>(entity =>
        {
            entity.HasKey(t => t.Id);

            entity.Property(t => t.TokenHash)
                .HasMaxLength(128)
                .IsRequired();

            entity.HasIndex(t => t.TokenHash)
                .IsUnique();

            entity.Property(t => t.Tipo)
                .HasConversion<string>()
                .HasMaxLength(40)
                .IsRequired();

            entity.HasOne(t => t.Usuario)
                .WithMany(u => u.TokensAcceso)
                .HasForeignKey(t => t.UsuarioId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<CorreoEnCola>(entity =>
        {
            entity.Property(c => c.UltimoError).HasMaxLength(500);
            entity.HasIndex(c => new { c.Estado, c.ReclamoHasta, c.CreadoEn });
            entity.HasKey(c => c.Id);

            entity.Property(c => c.Destinatario)
                .HasMaxLength(320)
                .IsRequired();

            entity.Property(c => c.Asunto)
                .HasMaxLength(250)
                .IsRequired();

            entity.Property(c => c.Cuerpo)
                .IsRequired();

            entity.Property(c => c.Estado)
                .HasConversion<string>()
                .HasMaxLength(30)
                .IsRequired();

            entity.HasOne(c => c.Usuario)
                .WithMany(u => u.Correos)
                .HasForeignKey(c => c.UsuarioId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Sesion>(entity =>
        {
            entity.HasKey(s => s.Id);

            entity.Property(s => s.TokenHash)
                .HasMaxLength(128)
                .IsRequired();

            entity.HasIndex(s => s.TokenHash)
                .IsUnique();

            entity.HasOne(s => s.Usuario)
                .WithMany(u => u.Sesiones)
                .HasForeignKey(s => s.UsuarioId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SolicitudPermiso>(entity =>
        {
            entity.HasKey(s => s.Id);

            entity.Property(s => s.Permiso)
                .HasConversion<string>()
                .HasMaxLength(40)
                .IsRequired();

            entity.Property(s => s.Estado)
                .HasConversion<string>()
                .HasMaxLength(30)
                .IsRequired();

            entity.Property(s => s.MotivoRechazo)
                .HasMaxLength(500);

            entity.Property(s => s.RowVersion)
                .IsRowVersion();

            entity.HasOne(s => s.Solicitante)
                .WithMany(u => u.SolicitudesPermiso)
                .HasForeignKey(s => s.SolicitanteId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(s => s.ResueltaPor)
                .WithMany(u => u.SolicitudesResueltas)
                .HasForeignKey(s => s.ResueltaPorId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(s => s.Estado);

            entity.HasIndex(s => s.SolicitanteId);
        });

        modelBuilder.Entity<UsuarioPermiso>(entity =>
        {
            entity.HasKey(p => p.Id);

            entity.Property(p => p.Permiso)
                .HasConversion<string>()
                .HasMaxLength(40)
                .IsRequired();

            entity.HasOne(p => p.Usuario)
                .WithMany(u => u.Permisos)
                .HasForeignKey(p => p.UsuarioId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(p => new { p.UsuarioId, p.Permiso })
                .IsUnique();
        });
    }
}
