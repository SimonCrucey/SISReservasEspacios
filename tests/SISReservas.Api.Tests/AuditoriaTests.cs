using System.Reflection;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;
using SISReservas.Api.Controllers;
using SISReservas.Api.Data;
using SISReservas.Api.DTOs.Auditoria;
using SISReservas.Api.DTOs.Permisos;
using SISReservas.Api.Models;
using SISReservas.Api.Models.Enums;
using SISReservas.Api.Security;
using SISReservas.Api.Services;

namespace SISReservas.Api.Tests;

public class AuditoriaTests
{
    private static void Campos(RegistroAuditoria a, Guid actor, string accion, string entidad, Guid id)
    {
        Assert.NotEqual(Guid.Empty, a.Id); Assert.Equal(actor, a.ActorId);
        Assert.Equal(accion, a.Accion); Assert.Equal(entidad, a.Entidad); Assert.Equal(id, a.EntidadId);
        Assert.Equal(DateTimeKind.Utc, a.FechaUtc.Kind); Assert.InRange(a.FechaUtc, DateTime.UtcNow.AddMinutes(-2), DateTime.UtcNow.AddMinutes(1));
        using var antes = JsonDocument.Parse(a.ValorAnterior); using var despues = JsonDocument.Parse(a.ValorNuevo);
        Assert.Equal(JsonValueKind.Object, antes.RootElement.ValueKind); Assert.Equal(JsonValueKind.Object, despues.RootElement.ValueKind);
        Assert.NotEqual(a.ValorAnterior, a.ValorNuevo);
    }
    private static string Campo(string json, string campo) => JsonDocument.Parse(json).RootElement.GetProperty(campo).ToString();

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Resolucion_ConservaActorEstadoAnteriorYNuevo(bool aprobar)
    {
        // Arrange
        using var data = new TestDatabase(); using var db = data.CreateContext();
        var admin = await TestData.AgregarUsuarioAsync(db, Rol.Administrador); var usuario = await TestData.AgregarUsuarioAsync(db);
        var solicitud = await TestData.AgregarSolicitudAsync(db, usuario);
        var servicio = TestData.CrearSolicitudService(db);
        // Act
        var resultado = aprobar ? await servicio.AprobarAsync(solicitud.Id, admin.Id)
            : await servicio.RechazarAsync(solicitud.Id, admin.Id, new RechazarSolicitudPermisoDto { MotivoRechazo = "Prueba sintética" });
        // Assert
        Assert.True(resultado.Exito); var registro = Assert.Single(db.RegistrosAuditoria);
        Campos(registro, admin.Id, aprobar ? "AprobarSolicitud" : "RechazarSolicitud", "SolicitudPermiso", solicitud.Id);
        Assert.Equal("Pendiente", Campo(registro.ValorAnterior, "estado"));
        Assert.Equal(aprobar ? "Aplicada" : "Rechazada", Campo(registro.ValorNuevo, "estado"));
        Assert.Equal(admin.Id.ToString(), Campo(registro.ValorNuevo, "resueltaPorId"));
    }

    [Theory]
    [InlineData("rol")]
    [InlineData("desactivar")]
    [InlineData("reactivar")]
    public async Task Administracion_RegistraValoresRealesYRevocaSesionesCuandoCorresponde(string operacion)
    {
        // Arrange
        using var data = new TestDatabase(); using var db = data.CreateContext();
        var admin = await TestData.AgregarUsuarioAsync(db, Rol.Administrador);
        var usuario = await TestData.AgregarUsuarioAsync(db, activo: operacion != "reactivar");
        var sesiones = new SessionService(db, new TokenService()); var sesion = await sesiones.CreateAsync(usuario);
        var servicio = new UserAdministrationService(db, sesiones);
        // Act
        var exito = operacion switch { "rol" => await servicio.ChangeRoleAsync(usuario.Id, Rol.Administrador, admin.Id),
            "desactivar" => await servicio.DeactivateAsync(usuario.Id, admin.Id), _ => await servicio.ActivateAsync(usuario.Id, admin.Id) };
        // Assert
        Assert.True(exito); var registro = Assert.Single(db.RegistrosAuditoria);
        Campos(registro, admin.Id, operacion == "rol" ? "CambiarRol" : operacion == "desactivar" ? "DesactivarUsuario" : "ReactivarUsuario", "Usuario", usuario.Id);
        if (operacion == "rol") { Assert.Equal("Estandar", Campo(registro.ValorAnterior, "rol")); Assert.Equal("Administrador", Campo(registro.ValorNuevo, "rol")); }
        else { Assert.Equal(operacion == "reactivar" ? "False" : "True", Campo(registro.ValorAnterior, "activo")); Assert.Equal(operacion == "reactivar" ? "True" : "False", Campo(registro.ValorNuevo, "activo")); }
        if (operacion != "reactivar") Assert.NotNull(sesion.Session.RevocadaEn);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Restablecimiento_DistingueIniciadorYCompletadorSinGuardarSecretos(bool forzado)
    {
        // Arrange
        using var data = new TestDatabase(); using var db = data.CreateContext();
        var admin = await TestData.AgregarUsuarioAsync(db, Rol.Administrador); var usuario = await TestData.AgregarUsuarioAsync(db);
        var anterior = new DateTime(2026, 1, 2, 3, 4, 5, DateTimeKind.Utc); usuario.PasswordActualizadaEn = anterior; await db.SaveChangesAsync();
        var sesiones = new SessionService(db, new TokenService()); var sesion = await sesiones.CreateAsync(usuario);
        var servicio = new PasswordRecoveryService(db, new PasswordService(), new EmailQueueService(db), sesiones, new PasswordPolicyService());
        if (forzado) await servicio.ForcePasswordResetAsync(usuario.Id, admin.Id); else await servicio.RequestRecoveryAsync(usuario.Email);
        var codigo = Regex.Match((await db.CorreosEnCola.SingleAsync()).Cuerpo, @"Código de recuperación: (\S+)").Groups[1].Value;
        const string nueva = "SinteticaNueva123!";
        var hashAnterior = usuario.PasswordHash;
        Assert.Equal(anterior, usuario.PasswordActualizadaEn); // Iniciar no es completar.
        // Act
        var exito = await servicio.ResetPasswordAsync(codigo, nueva);
        // Assert
        Assert.True(exito);
        Assert.NotEqual(hashAnterior, usuario.PasswordHash);
        Assert.True(new PasswordService().VerifyPassword(usuario, usuario.PasswordHash, nueva));
        Assert.True((await db.TokensAcceso.SingleAsync()).Usado);
        var registro = await db.RegistrosAuditoria.SingleAsync(a => a.Accion == "RestablecerPassword");
        Campos(registro, usuario.Id, "RestablecerPassword", "Usuario", usuario.Id);
        Assert.Equal(anterior, JsonDocument.Parse(registro.ValorAnterior).RootElement.GetProperty("passwordActualizadaEn").GetDateTime());
        Assert.Equal(usuario.PasswordActualizadaEn, JsonDocument.Parse(registro.ValorNuevo).RootElement.GetProperty("passwordActualizadaEn").GetDateTime());
        Assert.Equal((forzado ? admin.Id : usuario.Id).ToString(), Campo(registro.ValorNuevo, "iniciadorId"));
        Assert.Equal(usuario.Id.ToString(), Campo(registro.ValorNuevo, "completadoPorId"));
        if (forzado)
        {
            var inicio = await db.RegistrosAuditoria.SingleAsync(a => a.Accion == "IniciarRestablecimiento");
            Campos(inicio, admin.Id, "IniciarRestablecimiento", "TokenAcceso", (await db.TokensAcceso.SingleAsync()).Id);
            Assert.Equal("False", Campo(inicio.ValorAnterior, "existe")); Assert.Equal(admin.Id.ToString(), Campo(inicio.ValorNuevo, "iniciadorId"));
            Assert.Equal(usuario.Id.ToString(), Campo(inicio.ValorNuevo, "usuarioId"));
        }
        Assert.Equal(forzado ? "Administrador" : "Propio", Campo(registro.ValorNuevo, "origen")); Assert.NotNull(sesion.Session.RevocadaEn);
        foreach (var fila in await db.RegistrosAuditoria.ToListAsync())
        { Assert.DoesNotContain(codigo, fila.ValorNuevo); Assert.DoesNotContain(nueva, fila.ValorNuevo); Assert.DoesNotContain(usuario.PasswordHash, fila.ValorNuevo); }
        Assert.False(await servicio.ResetPasswordAsync(codigo, nueva));
        Assert.Single(db.RegistrosAuditoria.Where(a => a.Accion == "RestablecerPassword"));
    }

    [Theory]
    [InlineData("SubirDocumento")]
    [InlineData("EliminarDocumento")]
    public async Task Documentos_RegistraLosCamposDelEventoConElIdPersistido(string accion)
    {
        // Arrange
        using var data = new TestDatabase(); using var db = data.CreateContext(); var usuario = await TestData.AgregarUsuarioAsync(db);
        var directorio = Path.Combine(Path.GetTempPath(), "A4-doc-" + Guid.NewGuid().ToString("N"));
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["Documentos:Directorio"] = directorio }).Build();
        var servicio = new DocumentoService(db, config, new Entorno(), TimeProvider.System, NullLogger<DocumentoService>.Instance);
        using var contenido = new MemoryStream([1, 2, 3]); var archivo = new FormFile(contenido, 0, 3, "archivo", "prueba.txt") { Headers = new HeaderDictionary(), ContentType = "text/plain" };
        SISReservas.Api.DTOs.Documentos.DocumentoDto? documento = null;
        if (accion == "EliminarDocumento") documento = await servicio.SubirAsync(usuario.Id, archivo, default);
        // Act
        if (accion == "SubirDocumento") documento = await servicio.SubirAsync(usuario.Id, archivo, default);
        else Assert.True(await servicio.EliminarAsync(usuario.Id, false, documento!.Id, default));
        // Assert
        Assert.NotNull(documento);
        var registro = await db.RegistrosAuditoria.SingleAsync(a => a.Accion == accion);
        Campos(registro, usuario.Id, accion, "Documento", documento.Id);
        if (accion == "SubirDocumento")
        {
            Assert.Equal("False", Campo(registro.ValorAnterior, "existe")); Assert.Equal("True", Campo(registro.ValorNuevo, "existe"));
            Assert.Equal("3", Campo(registro.ValorNuevo, "Tamano")); Assert.DoesNotContain(directorio, registro.ValorNuevo);
        }
        else
        {
            Assert.Equal("", Campo(registro.ValorAnterior, "eliminadoEn")); Assert.NotEmpty(Campo(registro.ValorNuevo, "eliminadoEn"));
            Assert.Empty(await servicio.ListarAsync(usuario.Id, false, default)); Assert.Null(await servicio.DescargarAsync(usuario.Id, false, documento.Id, default));
        }
        Assert.True(File.Exists(Path.Combine(directorio, documento.Id.ToString("N"))));
    }

    [Fact]
    public async Task Consulta_EstandarEInactivoSonRechazadosEnElServicio()
    {
        // Arrange
        using var data = new TestDatabase(); using var db = data.CreateContext(); var usuario = await TestData.AgregarUsuarioAsync(db);
        var inactivo = await TestData.AgregarUsuarioAsync(db, Rol.Administrador, false); var servicio = new AuditoriaService(db);
        // Act / Assert
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => servicio.ConsultarAsync(usuario.Id, new()));
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => servicio.ConsultarAsync(inactivo.Id, new()));
    }

    [Theory]
    [InlineData("usuario")]
    [InlineData("entidad")]
    [InlineData("fecha")]
    [InlineData("combinados")]
    public async Task Consulta_AplicaFiltrosEIncluyeTodoElUltimoDia(string filtro)
    {
        // Arrange
        using var data = new TestDatabase(); using var db = data.CreateContext(); var admin = await TestData.AgregarUsuarioAsync(db, Rol.Administrador);
        var usuario = await TestData.AgregarUsuarioAsync(db);
        static RegistroAuditoria Semilla(Guid actor, string entidad, DateTime fecha) =>
            (RegistroAuditoria)Activator.CreateInstance(typeof(RegistroAuditoria), BindingFlags.NonPublic | BindingFlags.Instance,
                null, [actor, "EventoSintetico", entidad, Guid.NewGuid(), fecha, "{\"valor\":false}", "{\"valor\":true}"], null)!;
        db.RegistrosAuditoria.AddRange(
            Semilla(admin.Id, "Usuario", new DateTime(2026, 11, 28, 0, 0, 0, DateTimeKind.Utc)),
            Semilla(usuario.Id, "Documento", new DateTime(2026, 11, 28, 23, 59, 59, DateTimeKind.Utc).AddTicks(9999999)),
            Semilla(admin.Id, "Usuario", new DateTime(2026, 11, 29, 0, 0, 0, DateTimeKind.Utc)));
        await db.SaveChangesAsync();
        var consulta = filtro switch { "usuario" => new FiltroAuditoria { UsuarioId = usuario.Id },
            "entidad" => new FiltroAuditoria { Entidad = "Documento" },
            "fecha" => new FiltroAuditoria { Desde = new(2026, 11, 28), Hasta = new(2026, 11, 28) },
            _ => new FiltroAuditoria { UsuarioId = admin.Id, Entidad = "Usuario", Desde = new(2026, 11, 28), Hasta = new(2026, 11, 28) } };
        // Act
        var resultado = await new AuditoriaService(db).ConsultarAsync(admin.Id, consulta);
        // Assert
        Assert.Equal(filtro == "fecha" ? 2 : 1, resultado.Total);
        if (filtro == "fecha") Assert.Contains(resultado.Registros, a => a.FechaUtc.TimeOfDay == TimeSpan.FromDays(1) - TimeSpan.FromTicks(1));
    }

    [Theory]
    [InlineData(0, 50)]
    [InlineData(1, 101)]
    public async Task Consulta_FiltrosInvalidosSonRechazados(int pagina, int tamano)
    {
        // Arrange
        using var data = new TestDatabase(); using var db = data.CreateContext(); var admin = await TestData.AgregarUsuarioAsync(db, Rol.Administrador);
        // Act / Assert
        await Assert.ThrowsAsync<ArgumentException>(() => new AuditoriaService(db).ConsultarAsync(admin.Id, new() { Pagina = pagina, TamanoPagina = tamano }));
        await Assert.ThrowsAsync<ArgumentException>(() => new AuditoriaService(db).ConsultarAsync(admin.Id, new() { Desde = new(2026, 2, 2), Hasta = new(2026, 2, 1) }));
        await Assert.ThrowsAsync<ArgumentException>(() => new AuditoriaService(db).ConsultarAsync(admin.Id, new() { Entidad = "Desconocida" }));
    }

    [Fact]
    public async Task Historial_NoExponeEdicionOBorradoYElContextoLosRechaza()
    {
        // Arrange
        using var data = new TestDatabase(); using var db = data.CreateContext(); var admin = await TestData.AgregarUsuarioAsync(db, Rol.Administrador);
        var usuario = await TestData.AgregarUsuarioAsync(db); await new UserAdministrationService(db, new SessionService(db, new TokenService())).DeactivateAsync(usuario.Id, admin.Id);
        var registro = await db.RegistrosAuditoria.SingleAsync();
        // Act / Assert
        db.Entry(registro).Property(a => a.Accion).CurrentValue = "Alterado";
        await Assert.ThrowsAsync<InvalidOperationException>(() => db.SaveChangesAsync());
        db.Entry(registro).State = EntityState.Unchanged; db.RegistrosAuditoria.Remove(registro);
        await Assert.ThrowsAsync<InvalidOperationException>(() => db.SaveChangesAsync());
        Assert.Throws<InvalidOperationException>(() => db.SaveChanges());
        var controller = typeof(AuditoriaController);
        Assert.Equal("Administrador", controller.GetCustomAttribute<AuthorizeAttribute>()!.Roles);
        var rutas = controller.GetMethods().SelectMany(m => m.GetCustomAttributes().OfType<Microsoft.AspNetCore.Mvc.Routing.HttpMethodAttribute>()).ToArray();
        Assert.Single(rutas); Assert.Equal("GET", Assert.Single(rutas[0].HttpMethods));
        Assert.All(typeof(RegistroAuditoria).GetProperties(), propiedad => Assert.False(propiedad.SetMethod?.IsPublic == true));
    }
    [Fact]
    public async Task CambioSinDiferencia_NoInventaUnEvento()
    {
        // Arrange
        using var data = new TestDatabase(); using var db = data.CreateContext(); var admin = await TestData.AgregarUsuarioAsync(db, Rol.Administrador);
        var usuario = await TestData.AgregarUsuarioAsync(db); var servicio = new UserAdministrationService(db, new SessionService(db, new TokenService()));
        // Act
        Assert.True(await servicio.ChangeRoleAsync(usuario.Id, Rol.Estandar, admin.Id));
        // Assert
        Assert.Empty(db.RegistrosAuditoria);
    }

    [Fact]
    public async Task SnapshotDePassword_SerializaLaFechaSQLSinKindComoUTC()
    {
        // Arrange
        using var data = new TestDatabase(); using var db = data.CreateContext(); var usuario = await TestData.AgregarUsuarioAsync(db);
        var passwords = new PasswordService(); usuario.PasswordHash = passwords.HashPassword(usuario, "AnteriorSintetica123!");
        usuario.PasswordActualizadaEn = new DateTime(2026, 11, 28, 3, 0, 0, DateTimeKind.Unspecified); await db.SaveChangesAsync();
        var servicio = new PasswordRecoveryService(db,passwords,new EmailQueueService(db),new SessionService(db,new TokenService()),new PasswordPolicyService());
        // Act
        Assert.True(await servicio.ChangePasswordAsync(usuario.Id,"AnteriorSintetica123!","NuevaSintetica123!"));
        // Assert
        var evento = Assert.Single(db.RegistrosAuditoria);
        Assert.EndsWith("Z", Campo(evento.ValorAnterior,"passwordActualizadaEn"));
        Assert.EndsWith("Z", Campo(evento.ValorNuevo,"passwordActualizadaEn"));
    }

    [Fact]
    public async Task CodigoHistorico_NoInventaUnIniciadorQueNoSeGuardo()
    {
        // Arrange
        using var data = new TestDatabase(); using var db = data.CreateContext(); var usuario = await TestData.AgregarUsuarioAsync(db);
        const string codigo = "codigo-sintetico-historico";
        db.TokensAcceso.Add(new TokenAcceso { UsuarioId = usuario.Id, Tipo = TipoToken.RecuperacionPassword,
            TokenHash = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(codigo))), ExpiraEn = DateTime.UtcNow.AddMinutes(5) });
        await db.SaveChangesAsync();
        var servicio = new PasswordRecoveryService(db,new PasswordService(),new EmailQueueService(db),new SessionService(db,new TokenService()),new PasswordPolicyService());
        // Act
        Assert.True(await servicio.ResetPasswordAsync(codigo,"NuevaSintetica123!"));
        // Assert
        var fila = Assert.Single(db.RegistrosAuditoria);
        Assert.Equal("HistoricoNoRegistrado", Campo(fila.ValorNuevo,"origen"));
        Assert.Equal(JsonValueKind.Null, JsonDocument.Parse(fila.ValorNuevo).RootElement.GetProperty("iniciadorId").ValueKind);
        Assert.Equal(usuario.Id, fila.ActorId);
    }

    [Fact]
    public async Task CambioRolInvalido_Devuelve400SinModificarNiAuditar()
    {
        // Arrange
        using var data = new TestDatabase(); using var db = data.CreateContext(); var admin = await TestData.AgregarUsuarioAsync(db,Rol.Administrador);
        var usuario = await TestData.AgregarUsuarioAsync(db);
        var controller = new UsersController(new UserAdministrationService(db,new SessionService(db,new TokenService())),new PermisoService(db));
        controller.ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { User = new System.Security.Claims.ClaimsPrincipal(new System.Security.Claims.ClaimsIdentity(
            [new System.Security.Claims.Claim(System.Security.Claims.ClaimTypes.NameIdentifier,admin.Id.ToString()),new System.Security.Claims.Claim(System.Security.Claims.ClaimTypes.Role,"Administrador")],"Test")) } };
        // Act
        var respuesta = await controller.ChangeRole(usuario.Id,new SISReservas.Api.DTOs.Users.ChangeUserRoleDto { Rol = (Rol)999 });
        // Assert
        Assert.IsType<BadRequestObjectResult>(respuesta); Assert.Equal(Rol.Estandar,usuario.Rol); Assert.Empty(db.RegistrosAuditoria);
    }

    private sealed class Entorno : IWebHostEnvironment
    {
        public string ApplicationName { get; set; } = "Pruebas"; public string EnvironmentName { get; set; } = "Testing";
        public string ContentRootPath { get; set; } = Path.GetTempPath(); public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
        public string WebRootPath { get; set; } = Path.GetTempPath(); public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
    }
}
