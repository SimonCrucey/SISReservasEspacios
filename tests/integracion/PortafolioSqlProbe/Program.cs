using System.Data.Common;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using SISReservas.Api.Data;
using SISReservas.Api.DTOs.Reservas;
using SISReservas.Api.Models;
using SISReservas.Api.Models.Enums;
using SISReservas.Api.Services;

var raw=Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")??throw new Exception("Conexión de prueba requerida");
var cs=new SqlConnectionStringBuilder(raw);
if(cs.DataSource!="sqlserver,1433"||!Regex.IsMatch(cs.InitialCatalog,"^PortfolioProbe_[a-f0-9]{32}$"))throw new Exception("Destino de prueba no autorizado");
var checks=new List<string>();void Check(string name,bool condition){if(!condition)throw new Exception(name);checks.Add(name);Console.WriteLine("PASS "+name);}
SISReservasDbContext Db(IInterceptor? interceptor=null,string? catalog=null){var c=new SqlConnectionStringBuilder(raw);if(catalog!=null)c.InitialCatalog=catalog;var b=new DbContextOptionsBuilder<SISReservasDbContext>().UseSqlServer(c.ConnectionString);if(interceptor!=null)b.AddInterceptors(interceptor);return new(b.Options);}
EspacioService Spaces(SISReservasDbContext db)=>new(db,new AuditoriaService(db),TimeProvider.System);
GuardarEspacioDto Data(string name)=>new(){Nombre=name,Tipo=TipoEspacio.Salon,Descripcion="Descripción sintética",Ubicacion="Recinto ficticio",Capacidad=20};
Guid actor,user;int oldId;
await using(var db=Db())
{
    await db.GetService<IMigrator>().MigrateAsync("20261128191946_AgregarHistorialAuditoria");
    var a=new Usuario{Nombre="Administrador sintético",Email=Guid.NewGuid()+"@test.invalid",Activo=true,Rol=Rol.Administrador,PasswordHash="no-utilizable"};var u=new Usuario{Nombre="Usuario sintético",Email=Guid.NewGuid()+"@test.invalid",Activo=true,PasswordHash="no-utilizable"};db.AddRange(a,u);await db.SaveChangesAsync();actor=a.Id;user=u.Id;
    await db.Database.ExecuteSqlRawAsync("INSERT INTO Espacios (Nombre,Tipo,Activo) VALUES (N'Espacio anterior',N'Salon',1)");
        var inicioPrevio=DateTime.UtcNow.AddDays(1);var finPrevio=inicioPrevio.AddHours(1);
    await db.Database.ExecuteSqlInterpolatedAsync($"INSERT INTO Reservas (UsuarioId,EspacioId,FechaInicio,FechaFin,Estado) SELECT {user},Id,{inicioPrevio},{finPrevio},N'Pendiente' FROM Espacios WHERE Nombre=N'Espacio anterior'");
    await db.Database.MigrateAsync();Check("Actualización desde ocho migraciones conserva espacio y usuarios",await db.Espacios.CountAsync()==1&&await db.Usuarios.CountAsync()==2);
    var old=await db.Espacios.SingleAsync();oldId=old.Id;Check("Metadatos nuevos sin inventar capacidad",old.Descripcion==""&&old.Capacidad==null&&old.Version!=Guid.Empty&&old.ReferenciaAuditoria!=Guid.Empty);
    Check("Nueve migraciones aplicadas",(await db.Database.GetAppliedMigrationsAsync()).Count()==9);Check("Sin diferencias modelo/snapshot",!db.Database.HasPendingModelChanges());
    Check("Reserva anterior a la migración conservada",await db.Reservas.CountAsync()==1);db.PermisosUsuario.Add(new(){UsuarioId=user,Permiso=Permiso.ReservarEspacios});await db.SaveChangesAsync();
    var blocked=await Spaces(db).CambiarActivoAsync(actor,oldId,false,old.Version);Check("Desactivación bloqueada por reserva futura sin cancelación",blocked.Motivo==MotivoResultadoReserva.Conflicto&&await db.Reservas.CountAsync()==1);
}
await using(var fresh=Db(catalog:cs.InitialCatalog+"_Fresh")){await fresh.Database.MigrateAsync();Check("Instalación nueva aplica nueve migraciones",(await fresh.Database.GetAppliedMigrationsAsync()).Count()==9);}
DetalleEspacioDto normal;
await using(var db=Db())
{
    normal=(await Spaces(db).CrearAsync(actor,Data("Espacio nuevo"))).Valor!;var audit=await db.RegistrosAuditoria.SingleAsync(a=>a.EntidadId==normal.ReferenciaAuditoria);Check("Crear registra ID generado y referencia estable",audit.ValorNuevo.Contains($"\"id\":{normal.Id}")&&audit.ActorId==actor);
    var f=new FiltroReservasDto{UsuarioId=user,EspacioId=oldId,TamanoPagina=1};var result=await new ReservaConsultaService(db).TodasAsync(actor,f);Check("Consulta global SQL filtra y pagina",result.Valor?.Total==1&&result.Valor.Registros.Single().UsuarioId==user);
    Check("Consulta global SQL rechaza Estándar",(await new ReservaConsultaService(db).TodasAsync(user,f)).Motivo==MotivoResultadoReserva.Prohibido);
}
var failure=new FailAudit();
await using(var db=Db(failure)){var result=await Spaces(db).CrearAsync(actor,Data("Creación que falla"));Check("Fallo de auditoría devuelve error controlado",result.Motivo==MotivoResultadoReserva.ErrorPersistencia);}
await using(var db=Db()){Check("Rollback creación no deja espacio huérfano",!await db.Espacios.AnyAsync(e=>e.Nombre=="Creación que falla"));}
await using(var db=Db(failure)){var result=await Spaces(db).EditarAsync(actor,normal.Id,new(){Nombre="Edición que falla",Tipo=normal.Tipo,Descripcion=normal.Descripcion,Ubicacion=normal.Ubicacion,Capacidad=normal.Capacidad,Version=normal.Version});Check("Fallo auditado de edición es controlado",result.Motivo==MotivoResultadoReserva.ErrorPersistencia);}
await using(var db=Db()){var persisted=await db.Espacios.SingleAsync(e=>e.Id==normal.Id);Check("Rollback conserva nombre y versión originales",persisted.Nombre==normal.Nombre&&persisted.Version==normal.Version);Check("Auditoría fallida no se guarda",await db.RegistrosAuditoria.CountAsync(a=>a.EntidadId==normal.ReferenciaAuditoria)==1);}
// Fallo emitido por SQL Server real, no por un doble del servicio ni de EF.
await using(var db=Db()){await db.Database.ExecuteSqlRawAsync("ALTER TABLE RegistrosAuditoria WITH NOCHECK ADD CONSTRAINT CK_Prueba_RechazarAuditoria CHECK (Accion NOT IN (N'CrearEspacio',N'ModificarEspacio'))");}
try
{
    await using(var db=Db()){var r=await Spaces(db).CrearAsync(actor,Data("SQL rechaza auditoría"));Check("SQL Server rechaza escritura de auditoría de forma controlada",r.Motivo==MotivoResultadoReserva.ErrorPersistencia);}
    await using(var db=Db()){Check("Error SQL real revierte espacio recién insertado",!await db.Espacios.AnyAsync(e=>e.Nombre=="SQL rechaza auditoría"));}
    await using(var db=Db()){var r=await Spaces(db).EditarAsync(actor,normal.Id,new(){Nombre="SQL rechaza edición",Tipo=normal.Tipo,Descripcion=normal.Descripcion,Ubicacion=normal.Ubicacion,Capacidad=normal.Capacidad,Version=normal.Version});Check("Error SQL real de auditoría revierte edición",r.Motivo==MotivoResultadoReserva.ErrorPersistencia);}
    await using(var db=Db()){var e=await db.Espacios.SingleAsync(e=>e.Id==normal.Id);Check("Después del error SQL se conservan nombre y versión",e.Nombre==normal.Nombre&&e.Version==normal.Version);}
}
finally{await using var db=Db();await db.Database.ExecuteSqlRawAsync("ALTER TABLE RegistrosAuditoria DROP CONSTRAINT CK_Prueba_RechazarAuditoria");}
var barrier=new CoordinatedReads();
async Task<ResultadoReserva<DetalleEspacioDto>> Edit(string name){await using var db=Db(barrier);return await Spaces(db).EditarAsync(actor,normal.Id,new(){Nombre=name,Tipo=normal.Tipo,Descripcion=normal.Descripcion,Ubicacion=normal.Ubicacion,Capacidad=normal.Capacidad,Version=normal.Version});}
var edits=await Task.WhenAll(Edit("Concurrente A"),Edit("Concurrente B")).WaitAsync(TimeSpan.FromSeconds(60));Check("Dos contextos coordinados: solo una edición gana",edits.Count(r=>r.Exito)==1&&edits.Count(r=>r.Motivo==MotivoResultadoReserva.Conflicto)==1);
await using(var db=Db()){Check("Solo un evento para edición concurrente",await db.RegistrosAuditoria.CountAsync(a=>a.EntidadId==normal.ReferenciaAuditoria&&a.Accion=="ModificarEspacio")==1);}
DetalleEspacioDto race;await using(var db=Db())race=(await Spaces(db).CrearAsync(actor,Data("Carrera reserva/desactivación"))).Valor!;
async Task<ResultadoReserva<DetalleEspacioDto>> Disable(){await using var db=Db();return await Spaces(db).CambiarActivoAsync(actor,race.Id,false,race.Version);}
async Task<ResultadoReserva<ReservaResponseDto>> Book(){await using var db=Db();return await new ReservaService(db,new PermisoService(db),TimeProvider.System).CrearAsync(user,new(){EspacioId=race.Id,FechaInicio=DateTime.UtcNow.AddDays(2),FechaFin=DateTime.UtcNow.AddDays(2).AddHours(1)});}
var disabling=Disable();var booking=Book();await Task.WhenAll(disabling,booking).WaitAsync(TimeSpan.FromSeconds(60));
await using(var db=Db()){var active=await db.Espacios.Where(e=>e.Id==race.Id).Select(e=>e.Activo).SingleAsync();var count=await db.Reservas.CountAsync(r=>r.EspacioId==race.Id);Check("Concurrencia reserva/desactivar conserva invariante",active||count==0);Check("Alguna operación concurrente termina correctamente",disabling.Result.Exito||booking.Result.Exito);Check("Historial anterior conservado",await db.Reservas.AnyAsync(r=>r.EspacioId==oldId));}
Console.WriteLine(JsonSerializer.Serialize(new{aprobadas=checks.Count,fallidas=0,comprobaciones=checks}));
sealed class FailAudit:DbCommandInterceptor
{
    public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(DbCommand command,CommandEventData data,InterceptionResult<DbDataReader> result,CancellationToken ct=default){if(command.CommandText.Contains("INSERT INTO [RegistrosAuditoria]"))throw new DbUpdateException("Fallo sintético de auditoría");return ValueTask.FromResult(result);}
}
sealed class CoordinatedReads:DbCommandInterceptor
{
    private int count;private readonly TaskCompletionSource ready=new(TaskCreationOptions.RunContinuationsAsynchronously);
    public override async ValueTask<DbDataReader> ReaderExecutedAsync(DbCommand command,CommandExecutedEventData data,DbDataReader result,CancellationToken ct=default){if(command.CommandText.Contains("FROM [Espacios]")&&command.CommandText.Contains("WHERE")&&Interlocked.Increment(ref count)<=2){if(Volatile.Read(ref count)==2)ready.TrySetResult();await ready.Task.WaitAsync(TimeSpan.FromSeconds(20),ct);}return result;}
}
