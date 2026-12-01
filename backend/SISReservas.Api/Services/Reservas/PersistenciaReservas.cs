using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
namespace SISReservas.Api.Services;

internal static class PersistenciaReservas
{
    private static IEnumerable<Exception> Cadena(Exception error) { for (Exception? e = error; e != null; e = e.InnerException) yield return e; }
    internal static bool EsPersistencia(Exception error) => error is DbUpdateException || Cadena(error).Any(e => e is SqlException);
    internal static bool EsConflicto(Exception error) => error is DbUpdateConcurrencyException || Cadena(error).Any(e => e is SqlException { Number: 1205 or 1222 or 2601 or 2627 });
    internal static async Task RevertirAsync(IDbContextTransaction? tx, Exception error)
    {
        if (tx is null) return;
        try { await tx.RollbackAsync(); }
        // SQL Server ya revierte íntegramente a la víctima de un deadlock.
        catch (InvalidOperationException) when (Cadena(error).Any(e => e is SqlException { Number: 1205 })) { }
    }
}
