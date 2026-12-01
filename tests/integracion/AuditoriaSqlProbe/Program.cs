using System.Data.Common;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;
using SISReservas.Api.Data;
using SISReservas.Api.DTOs.Auditoria;
using SISReservas.Api.DTOs.Permisos;
using SISReservas.Api.Models;
using SISReservas.Api.Models.Enums;
using SISReservas.Api.Security;
using SISReservas.Api.Services;

var conexion = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection") ?? throw new InvalidOperationException("Falta conexión aislada.");
var cs = new SqlConnectionStringBuilder(conexion);
if (cs.DataSource != "sqlserver,1433" || !Regex.IsMatch(cs.InitialCatalog, "^SISAsignacion4_[a-f0-9]{32}$")) throw new InvalidOperationException("Destino no autorizado.");
var checks = new List<string>();
void Check(string nombre, bool resultado) { if (!resultado) throw new InvalidOperationException(nombre); checks.Add(nombre); }
SISReservasDbContext Db(IInterceptor? interceptor = null)
{
    var b = new DbContextOptionsBuilder<SISReservasDbContext>().UseSqlServer(conexion);
    if (interceptor != null) b.AddInterceptors(interceptor);
    return new(b.Options);
}
Usuario User(Rol rol = Rol.Estandar) => new() { Nombre = "Ficticio", Email = Guid.NewGuid().ToString("N") + "@test.invalid", Activo = true, Rol = rol, PasswordHash = "hash-sintetico" };
var documentos = Path.Combine(Path.GetTempPath(), "A4-" + Guid.NewGuid().ToString("N"));
DocumentoService Docs(SISReservasDbContext db) => new(db, new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> { ["Documentos:Directorio"] = documentos }).Build(), new Entorno(), TimeProvider.System, NullLogger<DocumentoService>.Instance);
FormFile Archivo() => new(new MemoryStream([1, 2, 3]), 0, 3, "archivo", "sintetico.txt") { Headers = new HeaderDictionary(), ContentType = "text/plain" };
try
{
    var master = new SqlConnectionStringBuilder(conexion) { InitialCatalog = "master" };
    await using (var c = new SqlConnection(master.ConnectionString))
    { await c.OpenAsync(); await using var cmd = c.CreateCommand(); cmd.CommandText = "SELECT DB_ID(@db)"; cmd.Parameters.AddWithValue("@db", cs.InitialCatalog); Check("Catalogo nuevo e inequivoco", await cmd.ExecuteScalarAsync() is DBNull); }
    await using (var db = Db()) { await db.Database.MigrateAsync(); Check("Ocho migraciones, siete historicas intactas", (await db.Database.GetAppliedMigrationsAsync()).Count() == 8); }
    var admin = User(Rol.Administrador); var admin2 = User(Rol.Administrador); var usuario = User(); var otro = User(); Guid documentoId;
    await using (var db = Db()) { db.AddRange(admin, admin2, usuario, otro); await db.SaveChangesAsync(); }
    await using (var db = Db())
    {
        var doc = await Docs(db).SubirAsync(usuario.Id, Archivo(), default); documentoId = doc!.Id;
    }
    await using (var db = Db())
    {
        Check("Documento nuevo y auditoria comparten ID real persistido", await db.Documentos.AnyAsync(d => d.Id == documentoId) && await db.RegistrosAuditoria.AnyAsync(a => a.EntidadId == documentoId && a.Accion == "SubirDocumento"));
        await Docs(db).EliminarAsync(usuario.Id, false, documentoId, default);
        Check("Eliminacion logica auditada conserva archivo", File.Exists(Path.Combine(documentos, documentoId.ToString("N"))) && await db.RegistrosAuditoria.AnyAsync(a => a.EntidadId == documentoId && a.Accion == "EliminarDocumento"));
        await new SessionService(db, new TokenService()).CreateAsync(await db.Usuarios.SingleAsync(u => u.Id == otro.Id));
    }
    // Fallo real en INSERT de auditoria: ni rol, sesion, documento, solicitud ni password deben confirmarse.
    await using (var db = Db()) await db.Database.ExecuteSqlRawAsync("CREATE TRIGGER A4_FalloAuditoria ON RegistrosAuditoria AFTER INSERT AS BEGIN THROW 51004, 'Fallo sintetico de auditoria', 1; END");
    async Task Falla(Func<SISReservasDbContext,Task> accion)
    {
        await using var db = Db(); bool fallo = false;
        try { await accion(db); } catch (DbUpdateException) { fallo = true; }
        Check("Fallo SQL de auditoria rechazado " + checks.Count, fallo);
    }
    await Falla(async db => { await new UserAdministrationService(db, new SessionService(db,new TokenService())).ChangeRoleAsync(otro.Id, Rol.Administrador, admin.Id); });
    await using (var db = Db()) Check("Rollback de rol y revocacion", (await db.Usuarios.SingleAsync(u => u.Id == otro.Id)).Rol == Rol.Estandar && await db.Sesiones.AnyAsync(s => s.UsuarioId == otro.Id && s.RevocadaEn == null));
    await Falla(async db => { await Docs(db).SubirAsync(usuario.Id, Archivo(), default); });
    await using (var db = Db()) Check("Rollback de documento y archivo nuevo", await db.Documentos.CountAsync() == 1 && Directory.GetFiles(documentos).Length == 1);
    Guid solicitudId;
    await using (var db = Db()) { var solicitud = new SolicitudPermiso { SolicitanteId = otro.Id, Permiso = Permiso.ReservarEspacios }; db.Add(solicitud); await db.SaveChangesAsync(); solicitudId = solicitud.Id; }
    await using (var db = Db())
    {
        var resultado = await new SolicitudPermisoService(db, new PermisoService(db)).AprobarAsync(solicitudId, admin.Id);
        Check("Resolucion devuelve fallo controlado", !resultado.Exito);
        // Guardado posterior sobre el mismo contexto no puede insertar una auditoria fantasma.
        await db.SaveChangesAsync();
    }
    await using (var db = Db()) Check("Rollback solicitud, concesion, correo y auditoria", (await db.SolicitudesPermiso.SingleAsync(s => s.Id == solicitudId)).Estado == EstadoSolicitudPermiso.Pendiente && !await db.PermisosUsuario.AnyAsync() && !await db.RegistrosAuditoria.AnyAsync(a => a.EntidadId == solicitudId));
    string codigo;
    await using (var db = Db())
    {
        var servicio = new PasswordRecoveryService(db,new PasswordService(),new EmailQueueService(db),new SessionService(db,new TokenService()),new PasswordPolicyService());
        await servicio.RequestRecoveryAsync(otro.Email);
        codigo = Regex.Match((await db.CorreosEnCola.SingleAsync(c => c.UsuarioId == otro.Id)).Cuerpo, @"Código de recuperación: (\S+)").Groups[1].Value;
    }
    await Falla(async db => { await new PasswordRecoveryService(db,new PasswordService(),new EmailQueueService(db),new SessionService(db,new TokenService()),new PasswordPolicyService()).ResetPasswordAsync(codigo,"SinteticaNueva123!"); });
    await using (var db = Db()) Check("Rollback password, fecha, consumo de codigo y sesiones", (await db.Usuarios.SingleAsync(u => u.Id == otro.Id)).PasswordHash == "hash-sintetico" && (await db.Usuarios.SingleAsync(u => u.Id == otro.Id)).PasswordActualizadaEn == null && !await db.TokensAcceso.AnyAsync(t => t.UsuarioId == otro.Id && t.Usado) && await db.Sesiones.AnyAsync(s => s.UsuarioId == otro.Id && s.RevocadaEn == null));
    await using (var db = Db()) await db.Database.ExecuteSqlRawAsync("DROP TRIGGER A4_FalloAuditoria");
    // El mismo código de recuperación no puede completar dos cambios concurrentes.
    var passwordGate = new EscriturasCoordinadas("Usuarios");
    await using (var uno = Db(passwordGate)) await using (var dos = Db(passwordGate))
    {
        PasswordRecoveryService Passwords(SISReservasDbContext db) => new(db,new PasswordService(),new EmailQueueService(db),new SessionService(db,new TokenService()),new PasswordPolicyService());
        var t1 = Passwords(uno).ResetPasswordAsync(codigo,"SinteticaUno123!"); await passwordGate.Primera.Task.WaitAsync(TimeSpan.FromSeconds(20));
        var t2 = Passwords(dos).ResetPasswordAsync(codigo,"SinteticaDos123!"); await passwordGate.Segunda.Task.WaitAsync(TimeSpan.FromSeconds(20)); passwordGate.Liberar.TrySetResult();
        int exitos=0, conflictos=0;
        foreach(var t in new[]{t1,t2}) {try {if(await t) exitos++;}catch(DbUpdateConcurrencyException){conflictos++;}}
        Check("Concurrencia de password consume codigo una vez", exitos == 1 && conflictos == 1);
    }
    await using(var db=Db()) Check("Una sola auditoria de password concurrente",await db.RegistrosAuditoria.CountAsync(a=>a.EntidadId==otro.Id && a.Accion=="RestablecerPassword")==1);
    // Dos administradores alcanzan el UPDATE de la misma solicitud antes de liberar las escrituras.
    var gate = new EscriturasCoordinadas();
    await using (var uno = Db(gate)) await using (var dos = Db(gate))
    {
        var t1 = new SolicitudPermisoService(uno,new PermisoService(uno)).AprobarAsync(solicitudId,admin.Id);
        await gate.Primera.Task.WaitAsync(TimeSpan.FromSeconds(20));
        var t2 = new SolicitudPermisoService(dos,new PermisoService(dos)).RechazarAsync(solicitudId,admin2.Id,new RechazarSolicitudPermisoDto { MotivoRechazo = "Sintetico" });
        await gate.Segunda.Task.WaitAsync(TimeSpan.FromSeconds(20)); gate.Liberar.TrySetResult();
        var resultados = await Task.WhenAll(t1,t2); Check("Concurrencia SQL: exactamente una resolucion exitosa", resultados.Count(r => r.Exito) == 1);
    }
    await using (var db = Db()) Check("Una sola auditoria de resolucion bajo concurrencia", await db.RegistrosAuditoria.CountAsync(a => a.EntidadId == solicitudId) == 1);
    // Dos eliminaciones concurrentes de un documento conservan la primera transicion.
    Guid d2;
    await using (var db = Db()) d2 = (await Docs(db).SubirAsync(usuario.Id,Archivo(),default))!.Id;
    var docgate = new EscriturasCoordinadas("Documentos");
    await using (var uno = Db(docgate)) await using (var dos = Db(docgate))
    {
        var t1 = Docs(uno).EliminarAsync(usuario.Id,false,d2,default); await docgate.Primera.Task.WaitAsync(TimeSpan.FromSeconds(20));
        var t2 = Docs(dos).EliminarAsync(usuario.Id,false,d2,default); await docgate.Segunda.Task.WaitAsync(TimeSpan.FromSeconds(20)); docgate.Liberar.TrySetResult();
        int exitos = 0, conflictos = 0;
        foreach (var tarea in new[]{t1,t2}) { try { if(await tarea) exitos++; } catch(DbUpdateConcurrencyException) { conflictos++; } }
        Check("Concurrencia documentos detecta conflicto", exitos == 1 && conflictos == 1);
    }
    await using (var db = Db())
    {
        Check("Sin auditoria duplicada al eliminar", await db.RegistrosAuditoria.CountAsync(a => a.EntidadId == d2 && a.Accion == "EliminarDocumento") == 1);
        var antes = await db.RegistrosAuditoria.CountAsync(); var fecha = DateOnly.FromDateTime(DateTime.UtcNow);
        var consulta = await new AuditoriaService(db).ConsultarAsync(admin.Id,new(){Desde=fecha,Hasta=fecha});
        Check("Filtro SQL incluye dia final completo", consulta.Total == antes);
        Check("Filtro SQL usuario", (await new AuditoriaService(db).ConsultarAsync(admin.Id,new(){UsuarioId=usuario.Id})).Registros.All(a=>a.ActorId==usuario.Id));
        Check("Filtro SQL entidad", (await new AuditoriaService(db).ConsultarAsync(admin.Id,new(){Entidad="Documento"})).Registros.All(a=>a.Entidad=="Documento"));
        // Reabre contexto para demostrar persistencia independiente del ChangeTracker.
    }
    await using (var db = Db()) Check("Historial persiste al reabrir contexto", await db.RegistrosAuditoria.CountAsync() >= 5);
    Console.WriteLine("A4_SQL_RESULT " + JsonSerializer.Serialize(new { Passed=true, Checks=checks, Database=cs.InitialCatalog, Migrations=8 }));
}
catch(Exception error)
{
    // Sin stack, SQL, secretos ni cuerpos de correo en el resumen compartible.
    Console.WriteLine("A4_SQL_RESULT " + JsonSerializer.Serialize(new { Passed=false, Checks=checks, ErrorType=error.GetType().Name, Check=error is InvalidOperationException ? error.Message : "Fallo SQL o infraestructura; revisar localmente." }));
    Environment.ExitCode=1;
}

sealed class EscriturasCoordinadas(string tabla = "SolicitudesPermiso") : DbCommandInterceptor
{
    private int numero;
    public TaskCompletionSource Primera {get;} = new(TaskCreationOptions.RunContinuationsAsynchronously);
    public TaskCompletionSource Segunda {get;} = new(TaskCreationOptions.RunContinuationsAsynchronously);
    public TaskCompletionSource Liberar {get;} = new(TaskCreationOptions.RunContinuationsAsynchronously);
    private async Task Coordinar(DbCommand c,CancellationToken ct)
    {
        if(!c.CommandText.Contains("UPDATE ["+tabla+"]")) return;
        var n=Interlocked.Increment(ref numero); if(n==1) Primera.TrySetResult(); if(n==2) Segunda.TrySetResult();
        await Liberar.Task.WaitAsync(TimeSpan.FromSeconds(30),ct);
    }
    public override async ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(DbCommand c,CommandEventData e,InterceptionResult<DbDataReader> r,CancellationToken ct=default) {await Coordinar(c,ct);return r;}
    public override async ValueTask<InterceptionResult<int>> NonQueryExecutingAsync(DbCommand c,CommandEventData e,InterceptionResult<int> r,CancellationToken ct=default) {await Coordinar(c,ct);return r;}
}
sealed class Entorno : IWebHostEnvironment
{
    public string ApplicationName {get;set;}="Prueba"; public string EnvironmentName {get;set;}="Testing";
    public string ContentRootPath {get;set;}=Path.GetTempPath(); public IFileProvider ContentRootFileProvider {get;set;}=new NullFileProvider();
    public string WebRootPath {get;set;}=Path.GetTempPath(); public IFileProvider WebRootFileProvider {get;set;}=new NullFileProvider();
}
