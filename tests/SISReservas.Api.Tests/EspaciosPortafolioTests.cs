using Microsoft.EntityFrameworkCore;
using SISReservas.Api.Data;
using SISReservas.Api.DTOs.Reservas;
using SISReservas.Api.Models;
using SISReservas.Api.Models.Enums;
using SISReservas.Api.Services;
namespace SISReservas.Api.Tests;

public class EspaciosPortafolioTests
{
    private sealed class Escenario : IDisposable
    {
        private readonly TestDatabase database = new(); public SISReservasDbContext Db { get; }
        public EspacioService Servicio { get; }
        public Escenario() { Db = database.CreateContext(); Servicio = new(Db, new AuditoriaService(Db), TimeProvider.System); }
        public void Dispose() => database.Dispose();
    }
    private static GuardarEspacioDto Datos() => new() { Nombre = "Sala de estudio", Tipo = TipoEspacio.Salon, Descripcion = "Trabajo en grupo", Ubicacion = "Edificio B", Capacidad = 12 };
    [Fact]
    public async Task Crear_Administrador_PersisteMetadatosYAuditoriaConIdReal()
    {
        // Arrange
        using var e = new Escenario(); var admin = await TestData.AgregarUsuarioAsync(e.Db, Rol.Administrador);
        // Act
        var result = await e.Servicio.CrearAsync(admin.Id, Datos());
        // Assert
        Assert.True(result.Exito); Assert.True(result.Valor!.Id > 0); Assert.Equal("Edificio B", result.Valor.Ubicacion); var audit = await e.Db.RegistrosAuditoria.SingleAsync(); Assert.Equal("CrearEspacio", audit.Accion); Assert.Equal(result.Valor.ReferenciaAuditoria, audit.EntidadId); Assert.Contains($"\"id\":{result.Valor.Id}", audit.ValorNuevo);
    }
    [Theory]
    [InlineData("", 1, 12)]
    [InlineData("   ", 1, 12)]
    [InlineData("Sala", 999, 12)]
    [InlineData("Sala", 1, 0)]
    [InlineData("Sala", 1, 100001)]
    public async Task Crear_DatosInvalidos_RechazaSinGuardar(string nombre, int tipo, int capacidad)
    {
        // Arrange
        using var e = new Escenario(); var a = await TestData.AgregarUsuarioAsync(e.Db, Rol.Administrador); var dto = Datos(); dto.Nombre = nombre; dto.Tipo = (TipoEspacio)tipo; dto.Capacidad = capacidad;
        // Act
        var r = await e.Servicio.CrearAsync(a.Id, dto);
        // Assert
        Assert.Equal(MotivoResultadoReserva.DatosInvalidos, r.Motivo); Assert.Empty(e.Db.Espacios); Assert.Empty(e.Db.RegistrosAuditoria);
    }
    [Fact]
    public async Task Estandar_NoPuedeGestionarEspacios()
    {
        // Arrange
        using var e = new Escenario(); var u = await TestData.AgregarUsuarioAsync(e.Db);
        // Act
        var r = await e.Servicio.CrearAsync(u.Id, Datos());
        // Assert
        Assert.Equal(MotivoResultadoReserva.Prohibido, r.Motivo); Assert.Empty(e.Db.Espacios);
    }
    [Fact]
    public async Task Editar_CambioReal_GuardaAntesDespuesYVersionNueva()
    {
        // Arrange
        using var e = new Escenario(); var a = await TestData.AgregarUsuarioAsync(e.Db, Rol.Administrador); var old = (await e.Servicio.CrearAsync(a.Id, Datos())).Valor!;
        // Act
        var r = await e.Servicio.EditarAsync(a.Id, old.Id, new() { Nombre = "Sala renovada", Tipo = old.Tipo, Descripcion = old.Descripcion, Ubicacion = old.Ubicacion, Capacidad = 15, Version = old.Version });
        // Assert
        Assert.True(r.Exito); Assert.NotEqual(old.Version, r.Valor!.Version); var audit = await e.Db.RegistrosAuditoria.SingleAsync(x => x.Accion == "ModificarEspacio"); Assert.Contains("Sala de estudio", audit.ValorAnterior); Assert.Contains("Sala renovada", audit.ValorNuevo);
    }
    [Fact]
    public async Task Editar_SinCambio_NoGeneraEventoNiCambiaVersion()
    {
        // Arrange
        using var e = new Escenario(); var a = await TestData.AgregarUsuarioAsync(e.Db, Rol.Administrador); var old = (await e.Servicio.CrearAsync(a.Id, Datos())).Valor!;
        // Act
        var r = await e.Servicio.EditarAsync(a.Id, old.Id, new() { Nombre = old.Nombre, Tipo = old.Tipo, Descripcion = old.Descripcion, Ubicacion = old.Ubicacion, Capacidad = old.Capacidad, Version = old.Version });
        // Assert
        Assert.True(r.Exito); Assert.Equal(old.Version, r.Valor!.Version); Assert.Single(e.Db.RegistrosAuditoria);
    }
    [Fact]
    public async Task Editar_VersionDesactualizada_DevuelveConflicto()
    {
        // Arrange
        using var e = new Escenario(); var a = await TestData.AgregarUsuarioAsync(e.Db, Rol.Administrador); var old = (await e.Servicio.CrearAsync(a.Id, Datos())).Valor!;
        // Act
        var r = await e.Servicio.EditarAsync(a.Id, old.Id, new() { Nombre = "Otro", Tipo = old.Tipo, Version = Guid.NewGuid() });
        // Assert
        Assert.Equal(MotivoResultadoReserva.Conflicto, r.Motivo); Assert.Equal(old.Nombre, (await e.Db.Espacios.SingleAsync()).Nombre);
    }
    [Theory]
    [InlineData(EstadoReserva.Pendiente)]
    [InlineData(EstadoReserva.Confirmada)]
    public async Task Desactivar_ReservaActivaPorFinalizar_ImpideSinCancelar(EstadoReserva estado)
    {
        // Arrange
        using var e = new Escenario(); var a = await TestData.AgregarUsuarioAsync(e.Db, Rol.Administrador); var espacio = (await e.Servicio.CrearAsync(a.Id, Datos())).Valor!; e.Db.Reservas.Add(new() { UsuarioId = a.Id, EspacioId = espacio.Id, FechaInicio = DateTime.UtcNow.AddMinutes(-5), FechaFin = DateTime.UtcNow.AddHours(1), Estado = estado }); await e.Db.SaveChangesAsync();
        // Act
        var r = await e.Servicio.CambiarActivoAsync(a.Id, espacio.Id, false, espacio.Version);
        // Assert
        Assert.Equal(MotivoResultadoReserva.Conflicto, r.Motivo); Assert.True((await e.Db.Espacios.SingleAsync()).Activo); Assert.Equal(estado, (await e.Db.Reservas.SingleAsync()).Estado); Assert.Single(e.Db.RegistrosAuditoria);
    }
    [Fact]
    public async Task DesactivarYReactivar_ConservaEspacioYAuditaAmbosCambios()
    {
        // Arrange
        using var e = new Escenario(); var a = await TestData.AgregarUsuarioAsync(e.Db, Rol.Administrador); var old = (await e.Servicio.CrearAsync(a.Id, Datos())).Valor!;
        // Act
        var inactive = (await e.Servicio.CambiarActivoAsync(a.Id, old.Id, false, old.Version)).Valor!; var active = await e.Servicio.CambiarActivoAsync(a.Id, old.Id, true, inactive.Version);
        // Assert
        Assert.False(inactive.Activo); Assert.True(active.Valor!.Activo); Assert.Single(e.Db.Espacios); Assert.Equal(3, await e.Db.RegistrosAuditoria.CountAsync());
    }
    [Fact]
    public async Task EspacioInactivo_NoAdmiteReserva()
    {
        // Arrange
        using var e = new Escenario(); var a = await TestData.AgregarUsuarioAsync(e.Db, Rol.Administrador); var old = (await e.Servicio.CrearAsync(a.Id, Datos())).Valor!; await e.Servicio.CambiarActivoAsync(a.Id, old.Id, false, old.Version); var reservas = new ReservaService(e.Db, new PermisoService(e.Db), TimeProvider.System);
        // Act
        var r = await reservas.CrearAsync(a.Id, new() { EspacioId = old.Id, FechaInicio = DateTime.UtcNow.AddDays(1), FechaFin = DateTime.UtcNow.AddDays(1).AddHours(1) });
        // Assert
        Assert.Equal(MotivoResultadoReserva.NoEncontrado, r.Motivo); Assert.Empty(e.Db.Reservas);
    }
    [Fact]
    public async Task ListadoEstandar_NoExponeInactivos()
    {
        // Arrange
        using var e = new Escenario(); var a = await TestData.AgregarUsuarioAsync(e.Db, Rol.Administrador); var u = await TestData.AgregarUsuarioAsync(e.Db); var s = (await e.Servicio.CrearAsync(a.Id, Datos())).Valor!; await e.Servicio.CambiarActivoAsync(a.Id, s.Id, false, s.Version);
        // Act
        var listado = await e.Servicio.ListarAsync(u.Id, new()); var detalle = await e.Servicio.ObtenerAsync(u.Id, s.Id);
        // Assert
        Assert.Empty(listado.Valor!.Registros); Assert.Equal(MotivoResultadoReserva.NoEncontrado, detalle.Motivo);
    }
    [Fact]
    public async Task Global_Estandar_RechazadoEnServicio()
    {
        // Arrange
        using var e = new Escenario(); var u = await TestData.AgregarUsuarioAsync(e.Db); var service = new ReservaConsultaService(e.Db);
        // Act
        var r = await service.TodasAsync(u.Id, new());
        // Assert
        Assert.Equal(MotivoResultadoReserva.Prohibido, r.Motivo);
    }
    [Fact]
    public async Task Global_FiltrosInterseccionBusquedaYPaginacion_SeAplicanAntesDePaginar()
    {
        // Arrange
        using var e = new Escenario(); var a = await TestData.AgregarUsuarioAsync(e.Db, Rol.Administrador); var u = await TestData.AgregarUsuarioAsync(e.Db, nombre: "Persona prueba"); var s = (await e.Servicio.CrearAsync(a.Id, Datos())).Valor!; var fecha = DateTime.UtcNow.AddDays(1); for (var i = 0; i < 3; i++) e.Db.Reservas.Add(new() { EspacioId = s.Id, UsuarioId = u.Id, FechaInicio = fecha.AddHours(i * 2), FechaFin = fecha.AddHours(i * 2 + 1) }); await e.Db.SaveChangesAsync(); var service = new ReservaConsultaService(e.Db);
        // Act
        var r = await service.TodasAsync(a.Id, new() { EspacioId = s.Id, UsuarioId = u.Id, Estado = EstadoReserva.Pendiente, Inicio = fecha.AddMinutes(30), Fin = fecha.AddHours(6), Busqueda = "Persona", Pagina = 2, TamanoPagina = 1 });
        // Assert
        Assert.True(r.Exito); Assert.Equal(3, r.Valor!.Total); Assert.Single(r.Valor.Registros); Assert.Equal(fecha.AddHours(2), r.Valor.Registros[0].FechaInicio); Assert.Equal(u.Id, r.Valor.Registros[0].UsuarioId);
    }
    [Theory]
    [InlineData(0, 50)]
    [InlineData(1, 101)]
    public async Task Global_PaginacionInvalida_RechazoControlado(int pagina, int tamano)
    {
        // Arrange
        using var e = new Escenario(); var a = await TestData.AgregarUsuarioAsync(e.Db, Rol.Administrador); var service = new ReservaConsultaService(e.Db);
        // Act
        var r = await service.TodasAsync(a.Id, new() { Pagina = pagina, TamanoPagina = tamano });
        // Assert
        Assert.Equal(MotivoResultadoReserva.DatosInvalidos, r.Motivo);
    }
    [Theory]
    [InlineData("", 1, 10)]
    [InlineData("Sala", 999, 10)]
    [InlineData("Sala", 1, 0)]
    public async Task Editar_EntradaInvalida_NoModificaNiAudita(string nombre, int tipo, int capacidad)
    {
        // Arrange
        using var e = new Escenario(); var a = await TestData.AgregarUsuarioAsync(e.Db, Rol.Administrador); var old = (await e.Servicio.CrearAsync(a.Id, Datos())).Valor!;
        // Act
        var r = await e.Servicio.EditarAsync(a.Id, old.Id, new() { Nombre = nombre, Tipo = (TipoEspacio)tipo, Capacidad = capacidad, Version = old.Version });
        // Assert
        Assert.Equal(MotivoResultadoReserva.DatosInvalidos, r.Motivo); Assert.Equal(old.Nombre, (await e.Db.Espacios.SingleAsync()).Nombre); Assert.Single(e.Db.RegistrosAuditoria);
    }
    [Fact]
    public async Task Desactivar_ReservaCancelada_ConservaHistorial()
    {
        // Arrange
        using var e = new Escenario(); var a = await TestData.AgregarUsuarioAsync(e.Db, Rol.Administrador); var old = (await e.Servicio.CrearAsync(a.Id, Datos())).Valor!; e.Db.Reservas.Add(new() { UsuarioId = a.Id, EspacioId = old.Id, FechaInicio = DateTime.UtcNow.AddDays(1), FechaFin = DateTime.UtcNow.AddDays(1).AddHours(1), Estado = EstadoReserva.Cancelada }); await e.Db.SaveChangesAsync();
        // Act
        var r = await e.Servicio.CambiarActivoAsync(a.Id, old.Id, false, old.Version);
        // Assert
        Assert.True(r.Exito); Assert.False(r.Valor!.Activo); Assert.Single(e.Db.Reservas); Assert.Equal(EstadoReserva.Cancelada, (await e.Db.Reservas.SingleAsync()).Estado);
    }
    [Fact]
    public async Task Global_InstantesSinUtc_SeRechazan()
    {
        // Arrange
        using var e = new Escenario(); var a = await TestData.AgregarUsuarioAsync(e.Db, Rol.Administrador); var service = new ReservaConsultaService(e.Db);
        // Act
        var r = await service.TodasAsync(a.Id, new() { Inicio = new DateTime(2030, 1, 1) });
        // Assert
        Assert.Equal(MotivoResultadoReserva.DatosInvalidos, r.Motivo);
    }
}
