using SISReservas.Api.Data;
using System.Reflection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SISReservas.Api.Controllers;
using SISReservas.Api.DTOs.Reservas;
using SISReservas.Api.Models;
using SISReservas.Api.Models.Enums;
using SISReservas.Api.Services;

namespace SISReservas.Api.Tests;

public class EspacioServiceTests
{
    private static EspacioService Service(SISReservasDbContext db) => new(db, new AuditoriaService(db), TimeProvider.System);
    [Fact]
    public async Task Administrador_CreaEspacioActivo_ConNombreNormalizado()
    {
        // Arrange
        using var data = new TestDatabase(); var db = data.CreateContext();
        var admin = await TestData.AgregarUsuarioAsync(db, Rol.Administrador);
        // Act
        var result = await Service(db).CrearAsync(admin.Id, new() { Nombre = "  Salón A  ", Tipo = TipoEspacio.Salon });
        // Assert
        Assert.True(result.Exito);
        var stored = await data.CreateContext().Espacios.SingleAsync();
        Assert.Equal("Salón A", stored.Nombre);
        Assert.True(stored.Activo);
        Assert.Equal(result.Valor!.Id, stored.Id);
    }

    [Fact]
    public async Task Administrador_EditaNombreYTipo_SinReactivarNiCambiarId()
    {
        // Arrange
        using var data = new TestDatabase(); var db = data.CreateContext();
        var admin = await TestData.AgregarUsuarioAsync(db, Rol.Administrador);
        var espacio = new Espacio { Nombre = "Antes", Tipo = TipoEspacio.Cancha, Activo = false };
        db.Espacios.Add(espacio); await db.SaveChangesAsync(); var id = espacio.Id;
        // Act
        var result = await Service(db).EditarAsync(admin.Id, id, new() { Nombre = "Después", Tipo = TipoEspacio.Equipo, Version = espacio.Version });
        // Assert
        Assert.True(result.Exito);
        var stored = await data.CreateContext().Espacios.SingleAsync();
        Assert.Equal(id, stored.Id); Assert.Equal("Después", stored.Nombre);
        Assert.Equal(TipoEspacio.Equipo, stored.Tipo); Assert.False(stored.Activo);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Administrador_ActivaODesactiva_SinEliminar(bool activo)
    {
        // Arrange
        using var data = new TestDatabase(); var db = data.CreateContext();
        var admin = await TestData.AgregarUsuarioAsync(db, Rol.Administrador);
        var espacio = new Espacio { Nombre = "Cancha", Tipo = TipoEspacio.Cancha, Activo = !activo };
        db.Espacios.Add(espacio); await db.SaveChangesAsync();
        // Act
        var result = await Service(db).CambiarActivoAsync(admin.Id, espacio.Id, activo, espacio.Version);
        // Assert
        Assert.True(result.Exito);
        Assert.Equal(activo, (await data.CreateContext().Espacios.SingleAsync()).Activo);
    }

    [Theory]
    [InlineData("crear")]
    [InlineData("editar")]
    [InlineData("estado")]
    public async Task Estandar_NoPuedeAdministrar_NiAlterarDatos(string operacion)
    {
        // Arrange
        using var data = new TestDatabase(); var db = data.CreateContext();
        var user = await TestData.AgregarUsuarioAsync(db);
        var espacio = new Espacio { Nombre = "Original", Tipo = TipoEspacio.Salon };
        db.Espacios.Add(espacio); await db.SaveChangesAsync(); var service = Service(db);
        // Act
        var result = operacion switch
        {
            "crear" => await service.CrearAsync(user.Id, new() { Nombre = "Nuevo", Tipo = TipoEspacio.Equipo }),
            "editar" => await service.EditarAsync(user.Id, espacio.Id, new() { Nombre = "Cambio", Tipo = TipoEspacio.Equipo, Version = espacio.Version }),
            _ => await service.CambiarActivoAsync(user.Id, espacio.Id, false, espacio.Version)
        };
        // Assert
        Assert.Equal(MotivoResultadoReserva.Prohibido, result.Motivo);
        var stored = await data.CreateContext().Espacios.SingleAsync();
        Assert.Equal("Original", stored.Nombre); Assert.True(stored.Activo);
    }

    [Theory]
    [InlineData("crear")]
    [InlineData("editar")]
    [InlineData("estado")]
    public async Task UsuarioAusente_NoPuedeAdministrar(string operacion)
    {
        // Arrange
        using var data = new TestDatabase(); var db = data.CreateContext(); var service = Service(db);
        // Act
        var result = operacion switch
        {
            "crear" => await service.CrearAsync(Guid.Empty, new() { Nombre = "Nuevo", Tipo = TipoEspacio.Salon }),
            "editar" => await service.EditarAsync(Guid.Empty, 1, new() { Nombre = "Cambio", Tipo = TipoEspacio.Salon }),
            _ => await service.CambiarActivoAsync(Guid.Empty, 1, false, Guid.NewGuid())
        };
        // Assert
        Assert.Equal(MotivoResultadoReserva.NoAutorizado, result.Motivo);
        Assert.Empty(db.Espacios);
    }

    [Theory]
    [InlineData(null, 1)]
    [InlineData("", 1)]
    [InlineData("   ", 2)]
    [InlineData("Nombre", 0)]
    [InlineData("Nombre", 99)]
    public async Task DatosInvalidos_SeRechazanSinCrear(string? nombre, int tipo)
    {
        // Arrange
        using var data = new TestDatabase(); var db = data.CreateContext();
        var admin = await TestData.AgregarUsuarioAsync(db, Rol.Administrador);
        // Act
        var result = await Service(db).CrearAsync(admin.Id, new() { Nombre = nombre!, Tipo = (TipoEspacio)tipo });
        // Assert
        Assert.Equal(MotivoResultadoReserva.DatosInvalidos, result.Motivo); Assert.Empty(db.Espacios);
    }

    [Fact]
    public async Task NombreLargo_SeRechazaAlEditar_SinCambiarElExistente()
    {
        // Arrange
        using var data = new TestDatabase(); var db = data.CreateContext();
        var admin = await TestData.AgregarUsuarioAsync(db, Rol.Administrador);
        var espacio = new Espacio { Nombre = "Original", Tipo = TipoEspacio.Salon };
        db.Espacios.Add(espacio); await db.SaveChangesAsync();
        // Act
        var result = await Service(db).EditarAsync(admin.Id, espacio.Id, new() { Nombre = new string('A', 151), Tipo = TipoEspacio.Cancha, Version = espacio.Version });
        // Assert
        Assert.Equal(MotivoResultadoReserva.DatosInvalidos, result.Motivo);
        Assert.Equal("Original", (await data.CreateContext().Espacios.SingleAsync()).Nombre);
    }

    [Fact]
    public async Task EspacioInactivo_NoAdmiteNuevaReserva()
    {
        // Arrange
        using var data = new TestDatabase(); var db = data.CreateContext();
        var admin = await TestData.AgregarUsuarioAsync(db, Rol.Administrador);
        var espacio = new Espacio { Nombre = "Cancha", Tipo = TipoEspacio.Cancha };
        db.Espacios.Add(espacio); await db.SaveChangesAsync();
        await Service(db).CambiarActivoAsync(admin.Id, espacio.Id, false, espacio.Version);
        // Act
        var result = await new ReservaService(db, new PermisoService(db), TimeProvider.System).CrearAsync(admin.Id,
            new() { EspacioId = espacio.Id, FechaInicio = DateTime.UtcNow.AddDays(1), FechaFin = DateTime.UtcNow.AddDays(1).AddHours(1) });
        // Assert
        Assert.Equal(MotivoResultadoReserva.NoEncontrado, result.Motivo); Assert.Empty(db.Reservas);
    }

    [Fact]
    public async Task AdministrarEspacio_ConservaTodasLasPropiedadesDeReservasHistoricas()
    {
        // Arrange
        using var data = new TestDatabase(); var db = data.CreateContext();
        var admin = await TestData.AgregarUsuarioAsync(db, Rol.Administrador);
        var espacio = new Espacio { Nombre = "Original", Tipo = TipoEspacio.Salon };
        var inicio = new DateTime(2026, 1, 1, 12, 0, 0, DateTimeKind.Utc);
        var reserva = new Reserva { Espacio = espacio, UsuarioId = admin.Id, FechaInicio = inicio, FechaFin = inicio.AddHours(1), Estado = EstadoReserva.Completada };
        db.Reservas.Add(reserva); await db.SaveChangesAsync(); var service = Service(db);
        // Act
        await service.EditarAsync(admin.Id, espacio.Id, new() { Nombre = "Editado", Tipo = TipoEspacio.Cancha, Version = espacio.Version });
        await service.CambiarActivoAsync(admin.Id, espacio.Id, false, espacio.Version);
        await service.CambiarActivoAsync(admin.Id, espacio.Id, true, espacio.Version);
        // Assert
        var stored = await data.CreateContext().Reservas.SingleAsync();
        Assert.Equal(reserva.Id, stored.Id); Assert.Equal(espacio.Id, stored.EspacioId); Assert.Equal(admin.Id, stored.UsuarioId);
        Assert.Equal(inicio, stored.FechaInicio); Assert.Equal(inicio.AddHours(1), stored.FechaFin);
        Assert.Equal(EstadoReserva.Completada, stored.Estado);
    }

    [Fact]
    public async Task ListadoAdministrativo_IncluyeInactivos_PeroEstandarNoPuedeLeerlo()
    {
        // Arrange
        using var data = new TestDatabase(); var db = data.CreateContext();
        var admin = await TestData.AgregarUsuarioAsync(db, Rol.Administrador); var user = await TestData.AgregarUsuarioAsync(db);
        db.Espacios.Add(new Espacio { Nombre = "Inactivo", Tipo = TipoEspacio.Equipo, Activo = false }); await db.SaveChangesAsync();
        var service = Service(db);
        // Act
        var all = await service.ListarAsync(admin.Id, new()); var denied = await service.ListarAsync(user.Id, new() { Activo = false });
        var active = await new ReservaService(db, new PermisoService(db), TimeProvider.System).ListarEspaciosAsync(user.Id);
        // Assert
        Assert.False(Assert.Single(all.Valor!.Registros).Activo); Assert.Equal(MotivoResultadoReserva.Prohibido, denied.Motivo);
        Assert.Empty(active.Valor!);
    }

    [Fact]
    public async Task InexistenteYEstadoOmitido_SeRechazan()
    {
        // Arrange
        using var data = new TestDatabase(); var db = data.CreateContext(); var admin = await TestData.AgregarUsuarioAsync(db, Rol.Administrador);
        var service = Service(db);
        // Act
        var missing = await service.EditarAsync(admin.Id, 999, new() { Nombre = "Nuevo", Tipo = TipoEspacio.Salon, Version = Guid.NewGuid() });
        var omitted = await service.CambiarActivoAsync(admin.Id, 999, false, Guid.Empty);
        // Assert
        Assert.Equal(MotivoResultadoReserva.NoEncontrado, missing.Motivo); Assert.Equal(MotivoResultadoReserva.DatosInvalidos, omitted.Motivo);
    }

    [Fact]
    public void Controlador_ExigeSessionYRolesValidos_SinEliminarFisicamente()
    {
        // Arrange
        var type = typeof(EspaciosController);
        // Act
        var attribute = type.GetCustomAttribute<AuthorizeAttribute>();
        // Assert
        Assert.Equal("Session", attribute!.AuthenticationSchemes);
        Assert.Equal("Administrador,Estandar", attribute.Roles);
        Assert.DoesNotContain(type.GetMethods(), m => m.GetCustomAttributes<HttpDeleteAttribute>().Any());
    }
}
