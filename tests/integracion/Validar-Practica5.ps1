param([switch]$Local, [string]$MailpitPath, [int]$Puerto = 15094, [int]$PuertoCorreo = 18094, [int]$PuertoSmtp = 11094, [switch]$ProbarWeatherReal, [string]$SubredDocker, [switch]$CoreOnly, [switch]$SoloFunciones, [switch]$Auditoria)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Net.Http
$handler = [Net.Http.HttpClientHandler]::new()
$handler.UseProxy = $false # Todas las peticiones del script van a loopback.
$http = [Net.Http.HttpClient]::new($handler)
$http.Timeout = [TimeSpan]::FromSeconds(30)
$raiz = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$migracionesEsperadas = @(Get-ChildItem "$raiz/backend/SISReservas.Api/Migrations" -Filter '*.cs' | Where-Object {$_.Name -match '^\d{14}_[^.]+\.cs$'}).Count
$id = [guid]::NewGuid().ToString('N')
$proyecto = "sisp5-$id"
$base = "SISReservas_P5_$id"
$evidencia = Join-Path ([IO.Path]::GetTempPath()) $proyecto
[void](New-Item -ItemType Directory -Path $evidencia)
$resultados = [Collections.Generic.List[object]]::new()
$procesos = [Collections.Generic.List[object]]::new()
$entorno = @{}
function EnvLocal($nombre, $valor) {
    if (!$entorno.ContainsKey($nombre)) { $entorno[$nombre] = [Environment]::GetEnvironmentVariable($nombre) }
    [Environment]::SetEnvironmentVariable($nombre, $valor)
}
function Check($nombre, $valor) {
    $resultados.Add([pscustomobject]@{Prueba=$nombre;Resultado= $(if($valor){'PASS'}else{'FAIL'})})
    if (!$valor) { throw "Falló: $nombre" }
}
function PuertoLibre([int]$preferido) {
    $listener=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$preferido)
    try {$listener.Start(); return $preferido}
    catch [Net.Sockets.SocketException] {
        $alternativo=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0)
        try {$alternativo.Start(); return $alternativo.LocalEndpoint.Port}
        finally {$alternativo.Stop()}
    } finally {$listener.Stop()}
}
function ResolverEjecutable([string]$nombre) {
    $busqueda=if($nombre -eq 'docker'){'docker.exe'}else{$nombre}
    $candidatos=@(Get-Command $busqueda -CommandType Application -All -ErrorAction SilentlyContinue | ForEach-Object {$_.Path})
    if($busqueda -eq 'docker.exe'){
        $candidatos += @("$env:ProgramFiles\Docker\Docker\resources\bin\docker.exe", "$env:LOCALAPPDATA\Programs\DockerDesktop\resources\bin\docker.exe")
    }
    foreach($ruta in $candidatos){
        if($ruta -and (Test-Path -LiteralPath $ruta -PathType Leaf)){
            return (Get-Item -LiteralPath $ruta).FullName
        }
    }
    throw "No se encontró el ejecutable '$busqueda'. Comprueba su instalación y PATH. Para Docker, abre Docker Desktop y una nueva ventana de PowerShell."
}
function EjecutarProceso([string]$ejecutable, [string[]]$argumentos, [string]$entrada='', [string]$registro='proceso', [switch]$DevolverResultado) {
    # Process evita que stderr se convierta en NativeCommandError en Windows PowerShell.
    # Escapado de argv para procesos Windows, sin pasar por cmd.exe ni evaluar comandos.
    $citados = foreach($argumento in $argumentos){
        if($argumento -ne '' -and $argumento -notmatch '[\s"]'){$argumento}
        else{'"' + ([regex]::Replace([regex]::Replace($argumento, '(\\*)"', '$1$1\"'), '(\\+)$', '$1$1')) + '"'}
    }
    $info = [Diagnostics.ProcessStartInfo]::new()
    $info.FileName = ResolverEjecutable $ejecutable
    $info.Arguments = $citados -join ' '
    $info.WorkingDirectory = (Get-Location).Path
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $info.RedirectStandardInput = $true
    $info.StandardOutputEncoding = [Text.Encoding]::UTF8
    $info.StandardErrorEncoding = [Text.Encoding]::UTF8
    $proceso = [Diagnostics.Process]::new()
    $proceso.StartInfo = $info
    try {
        try {[void]$proceso.Start()}
        catch {throw "No se pudo iniciar '$($info.FileName)' desde '$($info.WorkingDirectory)': $($_.Exception.Message)"}
        # Drenar ambos canales a la vez evita bloqueos durante builds extensos.
        $salida = $proceso.StandardOutput.ReadToEndAsync()
        $errores = $proceso.StandardError.ReadToEndAsync()
        if($entrada){$proceso.StandardInput.WriteLine($entrada)}
        $proceso.StandardInput.Close()
        $proceso.WaitForExit()
        $texto = $salida.GetAwaiter().GetResult()
        $diagnostico = $errores.GetAwaiter().GetResult()
        [IO.File]::AppendAllText("$evidencia/$registro.stderr", $diagnostico)
        if($DevolverResultado){return [pscustomobject]@{Codigo=$proceso.ExitCode;Salida=$texto;Error=$diagnostico}}
        if($proceso.ExitCode -ne 0){
            if ($registro -ne 'buzon') { [IO.File]::WriteAllText("$evidencia/$registro.stdout", $texto) }
            throw "$ejecutable terminó con código $($proceso.ExitCode) durante '$registro'. Revisa $evidencia/$registro.stderr"
        }
        return $texto
    } finally { $proceso.Dispose() }
}
function Compose([string[]]$comandos, [string]$entrada='', [string]$registro='compose') {
    if($comandos[0] -in @('up','down')){Write-Host "Docker Compose $($comandos[0]): esperando al proyecto aislado $proyecto..."}
    EjecutarProceso 'docker' (@('compose','-p',$proyecto,'--env-file',"$evidencia/.env",'-f',"$evidencia/docker-compose.yml") + $comandos) $entrada $registro
}
function ProbarArranqueSql {
    # Solo el proyecto desechable de esta ejecución; nunca usa .env del operador.
    $demo=[IO.File]::ReadAllText("$evidencia/.env.example")
    $claveDemo=[regex]::Match($demo,'(?m)^MSSQL_SA_PASSWORD=(.+)\r?$').Groups[1].Value.Trim()
    if(!$claveDemo){throw 'Falta la contraseña ficticia de .env.example'}
    $catalogo="SISStartup_$id"
    $conexion="Server=sqlserver;Database=$catalogo;User Id=sa;Password=$claveDemo;TrustServerCertificate=True;"
    $prefijo=@('compose','-p',$proyecto,'--env-file',"$evidencia/.env",'-f',"$evidencia/docker-compose.yml")
    $configProceso=@{Exe=(ResolverEjecutable 'docker');Argumentos=($prefijo+@('exec','-T','-e',"ConnectionStrings__DefaultConnection=$conexion",'api','dotnet','SISReservas.Api.dll','--procesar-correos'))}
    $trabajos=@()
    try {
        foreach($n in 1..2){
            $trabajos+=Start-Job -ScriptBlock {
                param($config)
                $ErrorActionPreference='Continue'
                $argumentos=$config.Argumentos
                & $config.Exe @argumentos 2>&1 | Out-Null
                if($LASTEXITCODE -ne 0){throw 'Arranque concurrente fallo'}
            } -ArgumentList $configProceso
        }
        $null=$trabajos | Wait-Job -Timeout 150
        Check 'Dos arranques concurrentes completan un catalogo nuevo' (@($trabajos | Where-Object State -ne Completed).Count -eq 0)
        $trabajos | Receive-Job -ErrorAction Stop | Out-Null
    }finally{
        foreach($trabajo in $trabajos){if($trabajo.State -eq 'Running'){Stop-Job $trabajo};Remove-Job $trabajo}
    }
    $sql='exec /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P "$MSSQL_SA_PASSWORD" -C -d "$1" -Q "SET NOCOUNT ON; SELECT COUNT(*) FROM __EFMigrationsHistory;" -h -1 -W -b'
    Check 'Catalogo nuevo contiene las migraciones versionadas' ([int](Compose @('exec','-T','sqlserver','sh','-c',$sql,'sh',$catalogo)) -eq $migracionesEsperadas)
    $invalida=$conexion.Replace("Password=$claveDemo;","Password=$([guid]::NewGuid().ToString('N'));")
    $reloj=[Diagnostics.Stopwatch]::StartNew()
    $r=EjecutarProceso 'docker' ($prefijo+@('exec','-T','-e',"ConnectionStrings__DefaultConnection=$invalida",'api','dotnet','SISReservas.Api.dll','--procesar-correos')) '' 'sql-permanente' -DevolverResultado
    Check 'Credenciales invalidas fallan sin reintento' ($r.Codigo -ne 0 -and ($r.Salida+$r.Error) -match 'permanente.*18456' -and ($r.Salida+$r.Error) -notmatch 'Arranque SQL pendiente' -and $reloj.Elapsed.TotalSeconds -lt 15)
    $offline="SISOffline_$id"
    $null=SqlLectura "CREATE DATABASE [$offline]; ALTER DATABASE [$offline] SET OFFLINE;"
    $r=EjecutarProceso 'docker' ($prefijo+@('exec','-T','-e',"ConnectionStrings__DefaultConnection=$($conexion.Replace($catalogo,$offline))",'api','dotnet','SISReservas.Api.dll','--procesar-correos')) '' 'sql-offline' -DevolverResultado
    Check 'Catalogo offline requiere intervencion sin reintento' ($r.Codigo -ne 0 -and ($r.Salida+$r.Error) -match 'estado SQL 6' -and ($r.Salida+$r.Error) -notmatch 'Arranque SQL pendiente')
    $reloj.Restart()
    $sinServidor="Server=127.0.0.1,1;Database=PruebaTimeout;User Id=sa;Password=$claveDemo;TrustServerCertificate=True;"
    $r=EjecutarProceso 'docker' ($prefijo+@('exec','-T','-e',"ConnectionStrings__DefaultConnection=$sinServidor",'-e','Database__StartupTimeoutSeconds=2','api','dotnet','SISReservas.Api.dll','--procesar-correos')) '' 'sql-timeout' -DevolverResultado
    Check 'Espera de SQL inaccesible queda acotada' ($r.Codigo -ne 0 -and ($r.Salida+$r.Error) -match 'TimeoutException' -and $reloj.Elapsed.TotalSeconds -lt 15)
}
function Api($metodo, $ruta, $esperado, $cuerpo=$null, $token='', $form=$null) {
    $peticion=[Net.Http.HttpRequestMessage]::new([Net.Http.HttpMethod]::new($metodo),"http://localhost:$Puerto$ruta")
    $r=$null
    try {
        if($token){$peticion.Headers.Authorization=[Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer',$token)}
        if($form){
            $multipart=[Net.Http.MultipartFormDataContent]::new()
            $peticion.Content=$multipart
            foreach($campo in $form.Keys){
                $archivoForm=$form[$campo]
                $parte=[Net.Http.ByteArrayContent]::new([IO.File]::ReadAllBytes($archivoForm.FullName))
                $parte.Headers.ContentType=[Net.Http.Headers.MediaTypeHeaderValue]::new('application/octet-stream')
                $multipart.Add($parte,$campo,$archivoForm.Name)
            }
        }elseif($null -ne $cuerpo){
            $peticion.Content=[Net.Http.StringContent]::new((ConvertTo-Json -InputObject $cuerpo -Compress),[Text.Encoding]::UTF8,'application/json')
        }
        # HttpClient conserva las respuestas 4xx/5xx para comprobar rechazos esperados.
        $r=$http.SendAsync($peticion).GetAwaiter().GetResult()
        $bytes=$r.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
        $contenidoRespuesta=[Text.Encoding]::UTF8.GetString($bytes)
    $rutaPublica=$ruta.Split('?')[0]
    Write-Host "$metodo $rutaPublica HTTP $([int]$r.StatusCode)"
    $rol=if(!$token){'Sin sesión'}elseif($cuentas -and $token -eq $cuentas.admin.Token){'Administrador'}else{'Estándar'}
    $resultados.Add([pscustomobject]@{Metodo=$metodo;Ruta=$rutaPublica;Sesion=[bool]$token;Rol=$rol;Caso=$(if($esperado -lt 400){'Válido'}else{'Rechazo esperado'});Esperado=$esperado;Obtenido=[int]$r.StatusCode;Resultado=$(if([int]$r.StatusCode -eq $esperado){'PASS'}else{'FAIL'})})
    if([int]$r.StatusCode -ne $esperado){throw "HTTP inesperado en $metodo $rutaPublica"}
    if($rutaPublica.EndsWith('/descargar') -and $esperado -eq 200){
        return [Convert]::ToBase64String($bytes)
    }
    if($contenidoRespuesta){try{return $contenidoRespuesta | ConvertFrom-Json}catch{return $contenidoRespuesta}}
    } finally { if($r){$r.Dispose()}; $peticion.Dispose() }
}
function Buzon($ruta) {
    if($Local){return $http.GetStringAsync("http://127.0.0.1:$PuertoCorreo$ruta").GetAwaiter().GetResult() | ConvertFrom-Json}
    return (Compose @('exec','-T','mail-inspector','curl','-fsS','--max-time','5',"http://mailpit:8025$ruta") '' 'buzon') | ConvertFrom-Json
}
function Mensaje($email, $antes) {
    for($i=0;$i -lt 40;$i++){
        $lista=Buzon '/api/v1/messages'
        $nuevo=@($lista.messages | Where-Object {
            $_.ID -notin $antes -and @($_.To | Where-Object { $_.Address -eq $email }).Count -gt 0
        })
        if($nuevo.Count){return Buzon "/api/v1/message/$($nuevo[0].ID)"}
        Start-Sleep -Milliseconds 500
    }
    throw "No se localizó el mensaje SMTP esperado. Capturados: $($lista.total); coincidentes nuevos: $($nuevo.Count)."
}
function EsperarApi([int]$SegundosMaximos=180) {
    # Compose publica IPv4. Evitar depender de la resolución IPv6 de localhost.
    $url="http://127.0.0.1:$Puerto/swagger/v1/swagger.json"
    $reloj=[Diagnostics.Stopwatch]::StartNew()
    $ultimo='Sin respuesta'
    Write-Host "Esperando API: GET $url; HTTP esperado: 200; límite: $SegundosMaximos segundos."
    while($reloj.Elapsed.TotalSeconds -lt $SegundosMaximos){
        $restante=[Math]::Max(1,[Math]::Min(10000,($SegundosMaximos-$reloj.Elapsed.TotalSeconds)*1000))
        $espera=[Threading.CancellationTokenSource]::new([int]$restante)
        $r=$null
        try{
            $r=$http.GetAsync($url,$espera.Token).GetAwaiter().GetResult()
            $ultimo="HTTP $([int]$r.StatusCode) $($r.ReasonPhrase)"
            if([int]$r.StatusCode -eq 200){
                Write-Host "API lista: $url — $ultimo ($([int]$reloj.Elapsed.TotalSeconds) s)."
                return
            }
        }catch{
            $errorConexion=$_.Exception.GetBaseException()
            $ultimo="$($errorConexion.GetType().Name): $($errorConexion.Message)"
        }finally{if($r){$r.Dispose()};$espera.Dispose()}
        $linea="[$([int]$reloj.Elapsed.TotalSeconds) s] GET $url -> $ultimo"
        Write-Host $linea
        [IO.File]::AppendAllText("$evidencia/espera-api.log",$linea+[Environment]::NewLine)
        Start-Sleep -Milliseconds 1000
    }
    throw "La comprobación GET $url no obtuvo HTTP 200 en $SegundosMaximos segundos. Último resultado: $ultimo. Diagnóstico: $evidencia/espera-api.log. Abrir /swagger no demuestra que /swagger/v1/swagger.json responda durante el arranque."
}
function ArrancarLocal {
    $api=Start-Process dotnet -ArgumentList @('bin/Debug/net10.0/SISReservas.Api.dll','--urls',"http://localhost:$Puerto") -WorkingDirectory "$raiz/backend/SISReservas.Api" -PassThru -WindowStyle Hidden -RedirectStandardOutput "$evidencia/api.out" -RedirectStandardError "$evidencia/api.err"
    $procesos.Add($api)
    return $api
}
function SqlLectura($consulta) {
    if($Local){
        $r=EjecutarProceso 'sqlcmd' @('-S','(localdb)\MSSQLLocalDB','-E','-d',$base,'-b','-h','-1','-W','-Q',"SET NOCOUNT ON; $consulta") '' 'sql'
    }else{
        $r=Compose @('exec','-T','sqlserver','sh','-c','SQLCMDPASSWORD="$MSSQL_SA_PASSWORD" /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -C -b -d SISReservasEspacios -h -1 -W -Q "$1"', 'sqlcmd', "SET NOCOUNT ON; $consulta")
    }
    return ($r -join '').Trim()
}
function ProbarFalloReporte([string]$token,[string]$ruta,[string]$tabla){
    if($Local){throw 'Esta comprobación requiere SQL Server Docker aislado.'}
    if($tabla -notin @('Reservas','SolicitudesPermiso')){throw 'Tabla no autorizada.'}
    $objeto=SqlLectura "SELECT OBJECT_ID(N'dbo.$tabla');"
    $bloqueo="SET XACT_ABORT ON; BEGIN TRAN; ALTER TABLE dbo.$tabla ADD [A3BloqueoTemporal] int NULL; WAITFOR DELAY '00:00:40'; ROLLBACK;"
    $argumentos=@('compose','-p',$proyecto,'--env-file',"$evidencia/.env",'-f',"$evidencia/docker-compose.yml",'exec','-T','sqlserver','sh','-c','SQLCMDPASSWORD="$MSSQL_SA_PASSWORD" /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -C -b -d SISReservasEspacios -Q "$1"','sh',$bloqueo)
    $archivoFunciones=Join-Path $raiz 'tests/integracion/Validar-Practica5.ps1'
    $trabajo=Start-Job -ScriptBlock {
        param($archivo,$argv,$destino)
        . $archivo -SoloFunciones
        $evidencia=$destino
        try {EjecutarProceso 'docker' $argv '' 'bloqueo-h02' -DevolverResultado}
        finally {$http.Dispose()}
    } -ArgumentList $archivoFunciones,$argumentos,$evidencia
    try {
        $reloj=[Diagnostics.Stopwatch]::StartNew()
        do {
            $ocupado=SqlLectura "SELECT COUNT(*) FROM sys.dm_tran_locks WHERE resource_database_id=DB_ID() AND resource_type='OBJECT' AND resource_associated_entity_id=$objeto AND request_mode='Sch-M' AND request_status='GRANT';"
            if($ocupado -match '^1$'){break}
            if($trabajo.State -eq 'Failed' -or $reloj.Elapsed.TotalSeconds -gt 20){throw 'No se confirmó el bloqueo SQL de auditoría.'}
            Start-Sleep -Milliseconds 200
        }while($true)
        $peticion=[Net.Http.HttpRequestMessage]::new([Net.Http.HttpMethod]::Get,"http://localhost:$Puerto$ruta")
        $peticion.Headers.Authorization=[Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer',$token)
        $peticion.Headers.Add('X-Dato-Sensible','marcador-sintetico-H02')
        $respuesta=$null
        try {
            # El timeout SQL es 30s; el cliente debe esperar para observar la respuesta real.
            $cliente=[Net.Http.HttpClient]::new($handler,$false);$cliente.Timeout=[TimeSpan]::FromSeconds(60)
            try {$respuesta=$cliente.SendAsync($peticion).GetAwaiter().GetResult();$texto=$respuesta.Content.ReadAsStringAsync().GetAwaiter().GetResult()}
            finally {$cliente.Dispose()}
            Check 'H-02 pipeline real devuelve 503 ante timeout SQL' ([int]$respuesta.StatusCode -eq 503)
            Check 'H-02 respuesta omite datos sensibles y detalles internos' ($texto -notmatch 'SqlException|/src/|SELECT|Authorization|marcador-sintetico-H02' -and !$texto.Contains($token) -and $texto -match 'message')
        }finally{if($respuesta){$respuesta.Dispose()};$peticion.Dispose()}
        $null=$trabajo | Wait-Job -Timeout 60
        $resultado=$trabajo | Receive-Job -ErrorAction Stop
        Check 'H-02 bloqueo SQL revertido correctamente' ($trabajo.State -eq 'Completed' -and $resultado.Codigo -eq 0 -and (SqlLectura "SELECT CASE WHEN COL_LENGTH('dbo.$tabla','A3BloqueoTemporal') IS NULL THEN 1 ELSE 0 END;") -match '^1$')
        $null=Api GET $ruta 200 $null $token
        Check 'H-02 reporte funciona tras recuperarse de persistencia' $true
    }finally{
        if($trabajo.State -eq 'Running'){$null=$trabajo | Wait-Job -Timeout 60}
        if($trabajo.State -eq 'Running'){Stop-Job $trabajo}
        Remove-Job $trabajo
    }
}
function ProbarAuditoria([string]$admin,[string]$estandar,[switch]$SoloCore) {
    $null=Api GET '/api/auditoria' 401
    $null=Api GET '/api/auditoria' 403 $null $estandar
    $null=Api GET '/api/auditoria?desde=2026-11-29&hasta=2026-11-28' 400 $null $admin
    $null=Api GET '/api/auditoria?entidad=Inexistente' 400 $null $admin
    $null=Api GET '/api/auditoria?desde=no-es-fecha' 400 $null $admin
    $null=Api GET '/api/auditoria?usuarioId=no-es-guid' 400 $null $admin
    $null=Api GET '/api/auditoria?pagina=0' 400 $null $admin
    if(!$SoloCore){
        # Cambio real, no repetir el rol actual del usuario.
        $null=Api PUT "/api/users/$otro/role" 204 @{rol=1} $admin
        $null=Api PUT "/api/users/$otro/role" 204 @{rol=2} $admin
    }
    $pagina=Api GET '/api/auditoria?tamanoPagina=100' 200 $null $admin
    $acciones=@($pagina.registros.accion)
    foreach($accion in @('AprobarSolicitud','RechazarSolicitud','SubirDocumento','DesactivarUsuario','ReactivarUsuario','RestablecerPassword')){
        Check "A4 evento HTTP $accion" ($acciones -contains $accion)
    }
    if(!$SoloCore){foreach($accion in @('EliminarDocumento','CambiarRol','IniciarRestablecimiento')){Check "A4 evento HTTP $accion" ($acciones -contains $accion)}}
    foreach($fila in $pagina.registros){
        Check 'A4 registro completo UTC y valores distintos' ([bool]$fila.id -and [bool]$fila.actorId -and [bool]$fila.accion -and [bool]$fila.entidad -and [bool]$fila.entidadId -and $fila.fechaUtc -match 'Z$' -and [bool]$fila.valorAnterior -and [bool]$fila.valorNuevo -and $fila.valorAnterior -ne $fila.valorNuevo)
        Check 'A4 snapshots no incluyen credenciales ni codigos' ($fila.valorAnterior -notmatch 'PasswordHash|TokenHash|sessionToken' -and $fila.valorNuevo -notmatch 'PasswordHash|TokenHash|sessionToken' -and !$fila.valorNuevo.Contains($clave) -and !$fila.valorNuevo.Contains($nueva))
    }
    $actor=$pagina.registros[0].actorId
    $propias=Api GET "/api/auditoria?usuarioId=$actor&tamanoPagina=100" 200 $null $admin
    Check 'A4 filtro actor' (@($propias.registros|Where-Object actorId -ne $actor).Count -eq 0 -and $propias.total -gt 0)
    $docs=Api GET '/api/auditoria?entidad=Documento&tamanoPagina=100' 200 $null $admin
    Check 'A4 filtro entidad con resultados distintos' ($docs.total -gt 0 -and $docs.total -lt $pagina.total -and @($docs.registros|Where-Object entidad -ne 'Documento').Count -eq 0)
    $hoy=[DateTime]::UtcNow.ToString('yyyy-MM-dd')
    $dia=Api GET "/api/auditoria?desde=$hoy&hasta=$hoy&tamanoPagina=100" 200 $null $admin
    Check 'A4 fecha final incluye dia completo' ($dia.total -eq $pagina.total)
    $vacio=Api GET '/api/auditoria?desde=2000-01-01&hasta=2000-01-01' 200 $null $admin
    Check 'A4 rango sin datos' ($vacio.total -eq 0)
    $idRegistro=$pagina.registros[0].id
    $null=Api DELETE "/api/auditoria/$idRegistro" 404 $null $admin
    $null=Api PUT "/api/auditoria/$idRegistro" 404 @{} $admin
    $previo=$pagina.total
    $null=Compose @('down');$null=Compose @('up','-d');EsperarApi
    $persistidas=Api GET '/api/auditoria?tamanoPagina=100' 200 $null $admin
    Check 'A4 auditoria persiste tras down up sin borrar volumen' ($persistidas.total -eq $previo -and @($persistidas.registros|Where-Object id -eq $idRegistro).Count -eq 1)
}
if($SoloFunciones){return}
try {
    if(!$Local){
        $dockerRuta=ResolverEjecutable 'docker'
        Write-Host "Docker CLI: $dockerRuta"
        $null=EjecutarProceso $dockerRuta @('compose','version') '' 'docker-preflight'
        try {$null=EjecutarProceso $dockerRuta @('info','--format','{{.ServerVersion}}') '' 'docker-preflight'}
        catch {throw "Docker está instalado, pero el motor no respondió. Abre Docker Desktop y espera a que termine de iniciar. $($_.Exception.Message)"}
    }
    $Puerto=PuertoLibre $Puerto
    if($Local){$PuertoCorreo=PuertoLibre $PuertoCorreo; $PuertoSmtp=PuertoLibre $PuertoSmtp}
    Write-Host "Entorno aislado: $proyecto; puerto API: $Puerto"
    if($ProbarWeatherReal){
        if([string]::IsNullOrWhiteSpace($env:WEATHER_API_KEY)){throw 'Configura WEATHER_API_KEY en el entorno privado antes de solicitar la prueba real.'}
    }else{EnvLocal 'WEATHER_API_KEY' ''}
    if($Local){
        if(!(Test-Path $MailpitPath)){throw 'Indica el ejecutable oficial de Mailpit mediante -MailpitPath.'}
        foreach($v in Get-ChildItem Env:MP_*){EnvLocal $v.Name $null}
        $mail=Start-Process $MailpitPath -ArgumentList @('--listen',"127.0.0.1:$PuertoCorreo",'--smtp',"127.0.0.1:$PuertoSmtp",'--database',"$evidencia/mailpit.db") -PassThru -WindowStyle Hidden -RedirectStandardOutput "$evidencia/mailpit.out" -RedirectStandardError "$evidencia/mailpit.err"
        $procesos.Add($mail)
        EnvLocal 'ConnectionStrings__DefaultConnection' "Server=(localdb)\MSSQLLocalDB;Database=$base;Trusted_Connection=True;TrustServerCertificate=True;"
        EnvLocal 'Database__ApplyMigrations' 'true'
        EnvLocal 'ASPNETCORE_ENVIRONMENT' 'Development'
        EnvLocal 'AppBaseUrl' "http://localhost:$Puerto"
        EnvLocal 'Documentos__Directorio' "$evidencia/documentos"
        EnvLocal 'EmailDispatcher__Enabled' 'true'
        EnvLocal 'SMTP_HOST' '127.0.0.1'
        EnvLocal 'SMTP_PORT' "$PuertoSmtp"
        EnvLocal 'SMTP_FROM' 'reservas@test.invalid'
        EnvLocal 'SMTP_ENABLE_SSL' 'false'
        EnvLocal 'SMTP_USE_AUTH' 'false'
        EnvLocal 'Logging__LogLevel__Default' 'Warning'
        $api=ArrancarLocal
    }else{
        # Snapshot de trabajo aislado. Incluye archivos nuevos de implementación y excluye ignorados.
        $archivos=EjecutarProceso 'git' @('-C',$raiz,'ls-files','--cached','--others','--exclude-standard') '' 'git'
        foreach($archivo in ($archivos -split '\r?\n' | Where-Object {$_} | Sort-Object -Unique)){
            if($archivo -match '(^|/)\.env($|\.)' -and $archivo -ne '.env.example'){continue}
            if($archivo -match '^frontend/test-results/'){continue}
            $destino=Join-Path $evidencia $archivo
            [void](New-Item -ItemType Directory -Path (Split-Path $destino) -Force)
            Copy-Item -LiteralPath (Join-Path $raiz $archivo) -Destination $destino
        }
        Copy-Item "$evidencia/.env.example" "$evidencia/.env"
        # Solo la copia temporal mantiene un inspector activo para todas las consultas.
        $composeTemporal = Join-Path $evidencia 'docker-compose.yml'
        $config = [IO.File]::ReadAllText($composeTemporal)
        $config = $config.Replace('    profiles: [inspeccion-correo]', "    entrypoint: ['sleep']`n    command: ['86400']")
        if($SubredDocker){
            if($SubredDocker -notmatch '^\d{1,3}(\.\d{1,3}){3}/\d{1,2}$'){throw 'SubredDocker debe ser CIDR IPv4.'}
            $config += "`nnetworks:`n  default:`n    ipam:`n      config:`n        - subnet: $SubredDocker`n"
        }
        if($CoreOnly){$config=$config.Replace('      dockerfile: backend/SISReservas.Api/Dockerfile', "      dockerfile: backend/SISReservas.Api/Dockerfile`n      args:`n        BUILD_CONFIGURATION: CoreOnly")}
        [IO.File]::WriteAllText($composeTemporal, $config)
        EnvLocal 'APP_PORT' "$Puerto"
        EnvLocal 'SMTP_HOST' 'mailpit'
        EnvLocal 'SMTP_PORT' '1025'
        EnvLocal 'SMTP_USE_AUTH' 'false'
        EnvLocal 'SMTP_ENABLE_SSL' 'false'
        EnvLocal 'EmailDispatcher__Enabled' 'true'
        $null=Compose @('up','-d','--build')
    }
    EsperarApi
    if(!$Local){ProbarArranqueSql}
    $swagger=$http.GetStringAsync("http://localhost:$Puerto/swagger/v1/swagger.json").GetAwaiter().GetResult() | ConvertFrom-Json
    $clave='Prueba9'+[guid]::NewGuid().ToString('N')
    $nueva='Cambio8'+[guid]::NewGuid().ToString('N')
    $cuentas=@{}
    foreach($nombre in @('admin','uno','dos','bloqueo')){
        $email="$nombre-$id@test.invalid"
        $antes=@((Buzon '/api/v1/messages').messages.ID)
        $null=Api POST '/api/auth/register' 200 @{nombre=$nombre;email=$email;password=$clave}
        $msg=Mensaje $email $antes
        $viejo=[regex]::Match($msg.Text,'https?://\S+').Value
        if($nombre -eq 'uno'){
            $antes=@((Buzon '/api/v1/messages').messages.ID)
            $null=Api POST '/api/auth/resend-activation' 200 $email
            $msg=Mensaje $email $antes
            $null=Api GET ([uri]$viejo).PathAndQuery 400
        }
        $url=[uri]([regex]::Match($msg.Text,'https?://\S+').Value)
        Check 'Origen SMTP correcto' ($url.Authority -eq "localhost:$Puerto")
        $null=Api GET $url.PathAndQuery 200
        $null=Api GET $url.PathAndQuery 400
        $null=Api POST '/api/auth/register' 409 @{nombre=$nombre;email=$email;password=$clave}
        if($nombre -eq 'admin'){
            if($Local){
                Push-Location "$raiz/backend/SISReservas.Api"
                try{$null=EjecutarProceso 'dotnet' @("$raiz/backend/SISReservas.Api/bin/Debug/net10.0/SISReservas.Api.dll",'--administrador-inicial',$email) '' 'admin'}finally{Pop-Location}
            }else{$null=Compose @('exec','-T','api','dotnet','SISReservas.Api.dll','--administrador-inicial',$email)}
        }
        $login=Api POST '/api/auth/login' 200 @{email=$email;password=$clave}
        $cuentas[$nombre]=@{Email=$email;Token=$login.sessionToken}
        Check 'Login emite sesión' (![string]::IsNullOrEmpty($login.sessionToken))
    }
    $a=$cuentas.admin.Token;$u=$cuentas.uno.Token;$o=$cuentas.dos.Token
    $null=Api GET '/WeatherForecast' 200
    $null=Api GET '/api/auth/me' 401
    $null=Api GET '/api/auth/me' 200 $null $u
    $null=Api POST '/api/auth/logout' 200 $null $o
    $null=Api GET '/api/auth/me' 401 $null $o
    $o=(Api POST '/api/auth/login' 200 @{email=$cuentas.dos.Email;password=$clave}).sessionToken
    $null=Api GET '/api/users' 403 $null $u
    $usuarios=Api GET '/api/users' 200 $null $a
    $otro=($usuarios | Where-Object email -eq $cuentas.dos.Email).id
    $null=Api PUT "/api/users/$otro/role" 403 @{rol=1} $u
    $null=Api PUT "/api/users/$otro/role" 204 @{rol=2} $a
    $null=Api POST "/api/users/$otro/deactivate" 204 $null $a
    $null=Api GET '/api/auth/me' 401 $null $o
    $null=Api POST "/api/users/$otro/activate" 204 $null $a
    $o=(Api POST '/api/auth/login' 200 @{email=$cuentas.dos.Email;password=$clave}).sessionToken
    $null=Api GET '/api/permission-requests/pending' 403 $null $u
    $null=Api GET '/api/permission-requests/pending' 200 $null $a
    if($CoreOnly){
        Check 'H-03 Swagger conserva Core y no publica Reservas' (!$swagger.paths.'/api/reservas' -and !$swagger.paths.'/api/reportes/reservas' -and [bool]$swagger.paths.'/api/reportes/solicitudes' -and [bool]$swagger.paths.'/api/documentos')
        $sol=Api POST '/api/permission-requests' 201 @{permiso=3} $u
        $null=Api POST "/api/permission-requests/$($sol.id)/approve" 200 $null $a
        $null=Api POST "/api/permission-requests/$($sol.id)/approve" 409 $null $a
        $otra=Api POST '/api/permission-requests' 201 @{permiso=3} $o
        $null=Api POST "/api/permission-requests/$($otra.id)/reject" 200 @{motivoRechazo='Prueba CoreOnly'} $a
        $null=Api POST "/api/permission-requests/$($otra.id)/approve" 409 $null $a
        $bandeja=Api GET '/api/notificaciones' 200 $null $u
        Check 'H-03 Core ejecuta notificaciones reales de permisos' ($bandeja.notificaciones.Count -ge 1)
        $idNotificacion=$bandeja.notificaciones[0].id
        $null=Api PATCH "/api/notificaciones/$idNotificacion/leida" 404 $null $o
        $null=Api PATCH "/api/notificaciones/$idNotificacion/leida" 204 $null $u
        $null=Api PUT '/api/notificaciones/preferencias' 200 @{correoHabilitado=$false} $u
        $rangoCore='?inicio='+[uri]::EscapeDataString([DateTime]::UtcNow.AddDays(-1).ToString('o'))+'&fin='+[uri]::EscapeDataString([DateTime]::UtcNow.AddDays(1).ToString('o'))
        $reporte=Api GET "/api/reportes/solicitudes$rangoCore" 200 $null $u
        Check 'H-03 Core ejecuta reporte SQL propio' ($reporte.total -eq 1)
        $null=Api GET '/api/reportes/solicitudes?inicio=2026-01-01T00:00:00Z&fin=2026-01-01T00:00:00Z' 400 $null $u
        ProbarFalloReporte $u "/api/reportes/solicitudes$rangoCore" 'SolicitudesPermiso'
        $archivo=Join-Path $evidencia 'documento-core.txt';[IO.File]::WriteAllText($archivo,'Persistencia CoreOnly')
        $doc=Api POST '/api/documentos' 201 $null $u @{archivo=Get-Item $archivo}
        $contenido=Api GET "/api/documentos/$($doc.id)/descargar" 200 $null $u
        $null=Api GET "/api/documentos/$($doc.id)/descargar" 404 $null $o
        $antes=@((Buzon '/api/v1/messages').messages.ID)
        $null=Api POST '/api/passwords/recovery' 200 @{email=$cuentas.uno.Email}
        $msg=Mensaje $cuentas.uno.Email $antes
        $codigo=[regex]::Match($msg.Text,'Código de recuperación: (\S+)').Groups[1].Value
        Check 'H-03 Core recibe recuperación SMTP con correo opcional desactivado' (![string]::IsNullOrEmpty($codigo))
        $null=Api POST '/api/passwords/reset' 200 @{token=$codigo;nuevaPassword=$nueva}
        $null=Api POST '/api/passwords/reset' 400 @{token=$codigo;nuevaPassword=$nueva}
        $null=Api GET '/api/auth/me' 401 $null $u
        $u=(Api POST '/api/auth/login' 200 @{email=$cuentas.uno.Email;password=$nueva}).sessionToken
        Check 'H-03 Core conserva las migraciones versionadas' ([int](SqlLectura 'SELECT COUNT(*) FROM __EFMigrationsHistory;') -eq $migracionesEsperadas)
        $null=Compose @('down');$null=Compose @('up','-d');EsperarApi
        Check 'H-03 Core documento persiste idéntico tras down up' ((Api GET "/api/documentos/$($doc.id)/descargar" 200 $null $u) -ceq $contenido)
        Check 'H-03 Core preferencias persisten' (!(Api GET '/api/notificaciones/preferencias' 200 $null $u).correoHabilitado)
        Check 'H-03 Core reporte persiste' ((Api GET "/api/reportes/solicitudes$rangoCore" 200 $null $u).total -eq 1)
        if($Auditoria){ProbarAuditoria $a $u -SoloCore}
        Write-Host "CoreOnly real validado. Evidencia: $evidencia"
        return
    }
    $espacios=Api GET '/api/reservas/espacios' 200 $null $u
    $espacio=$espacios[0].id
    $inicio=[datetime]::UtcNow.Date.AddDays(1).AddHours(12);$fin=$inicio.AddHours(1)
    $datos=@{espacioId=$espacio;fechaInicio=$inicio.ToString('o');fechaFin=$fin.ToString('o')}
    $null=Api POST '/api/reservas' 403 $datos $u
    $sol=Api POST '/api/permission-requests' 201 @{permiso=4} $u
    $null=Api POST '/api/reservas' 403 $datos $u
    $null=Api POST "/api/permission-requests/$($sol.id)/approve" 403 $null $u
    $null=Api POST "/api/permission-requests/$($sol.id)/approve" 200 $null $a
    $null=Api POST "/api/permission-requests/$($sol.id)/approve" 409 $null $a
    $null=Api GET '/api/permission-requests/mine' 200 $null $u
    $sol=Api POST '/api/permission-requests' 201 @{permiso=3} $o
    $null=Api POST "/api/permission-requests/$($sol.id)/reject" 400 @{motivoRechazo=''} $a
    $null=Api POST "/api/permission-requests/$($sol.id)/reject" 200 @{motivoRechazo='Evaluación'} $a
    $null=Api POST "/api/permission-requests/$($sol.id)/approve" 409 $null $a
    $query="?inicio=$([uri]::EscapeDataString($inicio.ToString('o')))&fin=$([uri]::EscapeDataString($fin.ToString('o')))"
    $null=Api GET "/api/reservas/espacios/$espacio/disponibilidad$query" 200 $null $u
    $estadoClima=if($ProbarWeatherReal){200}else{503}
    $null=Api GET "/api/reservas/espacios/$espacio/planificacion-exterior$query" $estadoClima $null $u
    $reserva=Api POST '/api/reservas' 201 $datos $u
    $null=Api POST '/api/reservas' 409 $datos $u
    $null=Api POST "/api/reservas/$($reserva.id)/confirmar" 403 $null $u
    $null=Api POST "/api/reservas/$($reserva.id)/confirmar" 200 $null $a
    $null=Api POST "/api/reservas/$($reserva.id)/cancelar" 404 $null $o
    $null=Api POST "/api/reservas/$($reserva.id)/cancelar" 200 $null $u
    $null=Api POST "/api/reservas/$($reserva.id)/confirmar" 409 $null $a
    $null=Api GET '/api/reservas/mine' 200 $null $u
    $null=Api GET '/api/documentos' 401
    $null=Api POST '/api/documentos' 415 @{} $u
    $vacio=Join-Path $evidencia 'vacio.txt'
    [IO.File]::WriteAllText($vacio,'')
    $null=Api POST '/api/documentos' 400 $null $u @{archivo=Get-Item $vacio}
    $archivo=Join-Path $evidencia 'documento.txt'
    [IO.File]::WriteAllText($archivo,'Documento persistente de evaluación')
    $doc=Api POST '/api/documentos' 201 $null $u @{archivo=Get-Item $archivo}
    Check 'Metadatos documento' ($doc.nombreOriginal -eq 'documento.txt' -and $doc.tamano -eq (Get-Item $archivo).Length -and $doc.usuarioId -and $doc.subidoEn)
    $propios=Api GET '/api/documentos' 200 $null $u
    $ajenos=Api GET '/api/documentos' 200 $null $o
    Check 'Listado aislado' ($doc.id -in $propios.id -and @($ajenos).Count -eq 0)
    $null=Api GET "/api/documentos/$($doc.id)/descargar" 200 $null $a
    $contenido=Api GET "/api/documentos/$($doc.id)/descargar" 200 $null $u
    $null=Api GET "/api/documentos/$($doc.id)/descargar" 404 $null $o
    $null=Api DELETE "/api/documentos/$($doc.id)" 404 $null $o
    $null=Api GET '/api/documentos' 200 $null $a
    $null=Api DELETE "/api/documentos/$($doc.id)" 204 $null $u
    $null=Api GET "/api/documentos/$($doc.id)/descargar" 404 $null $a
    $lista=Api GET '/api/documentos' 200 $null $a
    Check 'Eliminado oculto' ($doc.id -notin $lista.id)
    Check 'Eliminación lógica SQL' ((SqlLectura "SELECT COUNT(*) FROM Documentos WHERE Id='$($doc.id)' AND EliminadoEn IS NOT NULL;") -match '^1')
    $persistente=Api POST '/api/documentos' 201 $null $u @{archivo=Get-Item $archivo}
    $antes=Api GET "/api/documentos/$($persistente.id)/descargar" 200 $null $u
    if($Local){Stop-Process -Id $api.Id;$api=ArrancarLocal}else{$null=Compose @('down');$null=Compose @('up','-d')}
    EsperarApi
    $u=(Api POST '/api/auth/login' 200 @{email=$cuentas.uno.Email;password=$clave}).sessionToken
    $lista=Api GET '/api/documentos' 200 $null $u
    Check 'Documento persiste en listado' ($persistente.id -in $lista.id)
    $despues=Api GET "/api/documentos/$($persistente.id)/descargar" 200 $null $u
    Check 'Contenido persiste idéntico' ($antes -ceq $despues -and $despues -ceq [Convert]::ToBase64String([IO.File]::ReadAllBytes($archivo)))
    foreach($ruta in @('/api/passwords/recovery',"/api/passwords/$otro/force-reset")){
        $antes=@((Buzon '/api/v1/messages').messages.ID)
        $body=if($ruta.EndsWith('recovery')){@{email=$cuentas.dos.Email}}else{$null}
        $null=Api POST $ruta 200 $body $a
        $msg=Mensaje $cuentas.dos.Email $antes
        $codigo=[regex]::Match($msg.Text,'Código de recuperación: (\S+)').Groups[1].Value
        Check 'Código recibido SMTP' (![string]::IsNullOrEmpty($codigo))
        $null=Api POST '/api/passwords/reset' 200 @{token=$codigo;nuevaPassword=$nueva}
        $null=Api POST '/api/passwords/reset' 400 @{token=$codigo;nuevaPassword=$nueva}
    }
    $null=Api GET '/api/auth/me' 401 $null $o
    $null=Api POST '/api/auth/login' 401 @{email=$cuentas.dos.Email;password=$clave}
    $o=(Api POST '/api/auth/login' 200 @{email=$cuentas.dos.Email;password=$nueva}).sessionToken
    $null=Api POST '/api/passwords/change' 400 @{passwordActual='Incorrecta123';nuevaPassword=$clave} $o
    $null=Api POST '/api/passwords/change' 200 @{passwordActual=$nueva;nuevaPassword=$clave} $o
    for($i=0;$i -lt 5;$i++){$null=Api POST '/api/auth/login' 401 @{email=$cuentas.bloqueo.Email;password='Incorrecta123'}}
    $bloqueo=Api POST '/api/auth/login' 200 @{email=$cuentas.bloqueo.Email;password=$clave}
    Check 'Bloqueo sin sesión' ([string]::IsNullOrEmpty($bloqueo.sessionToken))
    Check 'Migraciones SQL del codigo actual' ([int](SqlLectura 'SELECT COUNT(*) FROM __EFMigrationsHistory;') -eq $migracionesEsperadas)

    # Práctica 5: cuentas ficticias activadas por SMTP y SQL del proyecto aislado.
    $a=(Api POST '/api/auth/login' 200 @{email=$cuentas.admin.Email;password=$clave}).sessionToken
    $cuentas.admin.Token=$a
    $o=(Api POST '/api/auth/login' 200 @{email=$cuentas.dos.Email;password=$clave}).sessionToken
    $null=Api GET '/api/notificaciones' 401
    $bandeja=Api GET '/api/notificaciones' 200 $null $u
    Check 'Bandeja contiene permiso resuelto y reserva confirmada' ($bandeja.notificaciones.Count -ge 2)
    Check 'Notificaciones JSON declaran UTC' ($bandeja.notificaciones[0].creadaEn -match 'Z$')
    $notificacion=$bandeja.notificaciones[0].id
    $null=Api PATCH "/api/notificaciones/$notificacion/leida" 404 $null $o
    $null=Api PATCH "/api/notificaciones/$notificacion/leida" 204 $null $u
    $null=Api PATCH "/api/notificaciones/$notificacion/leida" 204 $null $u
    $null=Api GET '/api/notificaciones/preferencias' 200 $null $u
    $null=Api PUT '/api/notificaciones/preferencias' 400 @{} $u
    $null=Api PUT '/api/notificaciones/preferencias' 200 @{correoHabilitado=$false} $u
    $correoAntes=SqlLectura "SELECT COUNT(*) FROM CorreosEnCola WHERE UsuarioId=(SELECT Id FROM Usuarios WHERE Email='$($cuentas.uno.Email)');"
    $internaAntes=(Api GET '/api/notificaciones' 200 $null $u).notificaciones.Count
    $solicitud=Api POST '/api/permission-requests' 201 @{permiso=3} $u
    $null=Api POST "/api/permission-requests/$($solicitud.id)/reject" 200 @{motivoRechazo='Rechazo verificable P5'} $a
    $null=Api POST "/api/permission-requests/$($solicitud.id)/reject" 409 @{motivoRechazo='Duplicado'} $a
    $bandeja=Api GET '/api/notificaciones' 200 $null $u
    Check 'Rechazo con motivo y sin evento duplicado' ($bandeja.notificaciones.Count -eq $internaAntes+1 -and @($bandeja.notificaciones | Where-Object mensaje -like '*Rechazo verificable P5*').Count -eq 1)
    $correoDespues=SqlLectura "SELECT COUNT(*) FROM CorreosEnCola WHERE UsuarioId=(SELECT Id FROM Usuarios WHERE Email='$($cuentas.uno.Email)');"
    Check 'Preferencia no encola correo opcional' ($correoAntes -eq $correoDespues)
    $bandejaOtra=Api GET '/api/notificaciones' 200 $null $o
    Check 'Bandejas aisladas SQL' ($notificacion -notin $bandejaOtra.notificaciones.id)
    $null=Api GET '/api/correos' 403 $null $u
    $null=Api GET '/api/correos' 401
    $cola=Api GET '/api/correos' 200 $null $a
    Check 'Cola sin cuerpo ni tokens' ($cola.correos[0].PSObject.Properties.Name -notcontains 'cuerpo')
    $correoUtc=$cola.correos[0]
    Check 'Correos JSON declaran UTC' ($correoUtc.creadoEn -match 'Z$')
    $fechaSql=(SqlLectura "SELECT CONVERT(varchar(33),CreadoEn,126) FROM CorreosEnCola WHERE Id='$($correoUtc.id)';").Trim()
    $ticksSql=[DateTime]::Parse($fechaSql,[Globalization.CultureInfo]::InvariantCulture).Ticks
    $fechaJson=[DateTime]::Parse($correoUtc.creadoEn,[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::RoundtripKind)
    Check 'UTC HTTP conserva ticks almacenados en SQL' ($fechaJson.Kind -eq [DateTimeKind]::Utc -and $fechaJson.Ticks -eq $ticksSql)
    $solicitudesUtc=Api GET '/api/permission-requests/mine' 200 $null $u
    Check 'Permisos JSON declaran UTC' ($solicitudesUtc[0].creadaEn -match 'Z$')
    $reservasUtc=Api GET '/api/reservas/mine' 200 $null $u
    Check 'Reservas JSON declaran UTC' ($reservasUtc[0].fechaInicio -match 'Z$' -and $reservasUtc[0].fechaFin -match 'Z$')
    foreach($fechaInvalida in @(123,$null,'no-es-fecha',$inicio.ToString('s'))){
        $null=Api POST '/api/reservas' 400 @{espacioId=$espacio;fechaInicio=$fechaInvalida;fechaFin=$fin.ToString('o')} $u
    }

    # Datos deterministas de reporte. La misma reserva debe sumar una hora en el primer rango.
    $rango="?inicio=$([uri]::EscapeDataString($inicio.ToString('o')))&fin=$([uri]::EscapeDataString($fin.ToString('o')))"
    $datos.fechaInicio=$inicio.ToString('o');$datos.fechaFin=$fin.ToString('o')
    $vigente=Api POST '/api/reservas' 201 $datos $u
    $null=Api GET "/api/reportes/reservas$rango" 401
    $reporte=Api GET "/api/reportes/reservas$rango" 200 $null $u
    Check 'Reporte SQL horas de reservas' ($reporte.totalReservas -eq 1 -and [Math]::Abs($reporte.totalHoras-1) -lt 0.0001)
    Check 'Limites de reporte JSON declaran UTC' ($reporte.inicio -match 'Z$' -and $reporte.fin -match 'Z$')
    # Regresión H-01: datetime2(7), fracciones almacenadas y ventanas parciales.
    $origenFraccion=$inicio.AddHours(2)
    $inicioFraccion=$origenFraccion.AddTicks(9000001)
    $finFraccion=$origenFraccion.AddTicks(11000004)
    $null=Api POST '/api/reservas' 201 @{
        espacioId=$espacio
        fechaInicio=$inicioFraccion.ToString('o')
        fechaFin=$finFraccion.ToString('o')
    } $u
    $casosPrecision=@(
        @{Nombre='Intervalo completo con fracciones almacenadas';Inicio=$origenFraccion;Fin=$origenFraccion.AddSeconds(2);Segundos=0.2000003},
        @{Nombre='Interseccion parcial cruzando segundo';Inicio=$origenFraccion.AddTicks(9500002);Fin=$origenFraccion.AddTicks(10500003);Segundos=0.1000001},
        @{Nombre='Interseccion dentro del mismo segundo';Inicio=$origenFraccion.AddTicks(9600003);Fin=$origenFraccion.AddTicks(9900004);Segundos=0.0300001}
    )
    foreach($caso in $casosPrecision){
        $rangoPrecision="?inicio=$([uri]::EscapeDataString($caso.Inicio.ToString('o')))&fin=$([uri]::EscapeDataString($caso.Fin.ToString('o')))"
        $precision=Api GET "/api/reportes/reservas$rangoPrecision" 200 $null $u
        $segundosObtenidos=[double]$precision.totalHoras*3600
        Check "H-01 SQL $($caso.Nombre): esperado $($caso.Segundos) s, obtenido $segundosObtenidos s" (
            $precision.totalReservas -eq 1 -and
            [Math]::Abs($segundosObtenidos-$caso.Segundos) -lt 0.00000001)
    }
    $null=Api POST '/api/reservas' 201 @{
        espacioId=$espacio
        fechaInicio=$inicioFraccion.AddSeconds(4).ToString('o')
        fechaFin=$finFraccion.AddSeconds(4).ToString('o')
    } $u
    $rangoSuma="?inicio=$([uri]::EscapeDataString($origenFraccion.ToString('o')))&fin=$([uri]::EscapeDataString($origenFraccion.AddSeconds(6).ToString('o')))"
    $suma=Api GET "/api/reportes/reservas$rangoSuma" 200 $null $u
    Check 'H-01 SQL suma agrupada conserva fracciones' ($suma.totalReservas -eq 2 -and
        $suma.grupos.Count -eq 1 -and [Math]::Abs([double]$suma.totalHoras*3600-0.4000006) -lt 0.00000001)
    $ajeno=Api GET "/api/reportes/reservas$rango" 200 $null $o
    Check 'Reporte SQL sin datos ajenos' ($ajeno.totalReservas -eq 0)
    $total=Api GET "/api/reportes/reservas$rango" 200 $null $a
    Check 'Reporte Admin coincide con demanda real' ($total.totalReservas -eq 1)
    $vacio="?inicio=$([uri]::EscapeDataString($inicio.AddDays(4).ToString('o')))&fin=$([uri]::EscapeDataString($fin.AddDays(4).ToString('o')))"
    Check 'Otro rango cambia reporte SQL' ((Api GET "/api/reportes/reservas$vacio" 200 $null $a).totalReservas -eq 0)
    $rangoPermisos="?inicio=$([uri]::EscapeDataString([DateTime]::UtcNow.Date.AddDays(-1).ToString('o')))&fin=$([uri]::EscapeDataString([DateTime]::UtcNow.Date.AddDays(1).ToString('o')))"
    $reporte=Api GET "/api/reportes/solicitudes$rangoPermisos" 200 $null $u
    $global=Api GET "/api/reportes/solicitudes$rangoPermisos" 200 $null $a
    Check 'Agregacion SQL permisos y filtro propio' ($reporte.total -ge 2 -and $global.total -gt $reporte.total -and $reporte.grupos.Count -le $reporte.total)
    Check 'Rango vacio permisos' ((Api GET "/api/reportes/solicitudes$vacio" 200 $null $u).total -eq 0)
    $null=Api GET '/api/reportes/solicitudes?inicio=2026-01-01&fin=2026-01-01' 400 $null $u
    $null=Api GET '/api/reportes/reservas?inicio=2026-01-01&fin=2026-01-01' 400 $null $u

    if(!$Local){ProbarFalloReporte $u ("/api/reportes/reservas$rango") 'Reservas'}

    if(!$Local){
        # Pausar solo el despachador del proyecto aislado para controlar los intentos.
        EnvLocal 'EmailDispatcher__Enabled' 'false'
        $null=Compose @('up','-d','--force-recreate','api')
        EsperarApi
        Check 'Preferencia persiste tras recreacion' (!(Api GET '/api/notificaciones/preferencias' 200 $null $u).correoHabilitado)
        Check 'Lectura persiste tras recreacion' (@((Api GET '/api/notificaciones' 200 $null $u).notificaciones | Where-Object { $_.id -eq $notificacion -and $_.leidaEn }).Count -eq 1)
        # Procesar lo pendiente antes de contar exactamente la nueva entrega.
        $null=Compose @('exec','-T','api','dotnet','SISReservas.Api.dll','--procesar-correos')
        $null=Api PUT '/api/notificaciones/preferencias' 200 @{correoHabilitado=$true} $u
        $antesMensajes=(Buzon '/api/v1/messages').total
        $null=Api POST "/api/reservas/$($vigente.id)/confirmar" 200 $null $a
        $antesIds=@((Buzon '/api/v1/messages').messages.ID)
        $docker=ResolverEjecutable 'docker'
        $argumentos=@('compose','-p',$proyecto,'--env-file',"$evidencia/.env",'-f',"$evidencia/docker-compose.yml",'exec','-T','api','dotnet','SISReservas.Api.dll','--procesar-correos')
        $configProceso=@{Exe=$docker;Argumentos=$argumentos}
        $trabajos=@()
        try{
            1..2|ForEach-Object{
                $trabajos+=Start-Job -ScriptBlock {
                    param($config)
                    $ErrorActionPreference='Continue'
                    $commandArguments=$config.Argumentos
                    & $config.Exe @commandArguments 2>&1 | Out-Null
                    if($LASTEXITCODE -ne 0){throw 'Procesador concurrente fallo'}
                } -ArgumentList $configProceso
            }
            $null=$trabajos | Wait-Job -Timeout 60
            if(@($trabajos | Where-Object State -ne Completed).Count){throw 'Los procesadores concurrentes no terminaron correctamente'}
            $trabajos | Receive-Job -ErrorAction Stop | Out-Null
        }finally{
            foreach($trabajo in $trabajos){if($trabajo.State -eq 'Running'){Stop-Job $trabajo}; Remove-Job $trabajo}
        }
        $null=Mensaje $cuentas.uno.Email $antesIds
        Check 'Concurrencia SQL y SMTP sin duplicacion' ((Buzon '/api/v1/messages').total -eq $antesMensajes+1)
        $null=Compose @('exec','-T','api','dotnet','SISReservas.Api.dll','--procesar-correos')
        Check 'Segunda ejecucion no reenvia' ((Buzon '/api/v1/messages').total -eq $antesMensajes+1)
        # SMTP apagado no impide un evento real del negocio.
        $null=Compose @('stop','mailpit')
        $datos.fechaInicio=$inicio.AddHours(3).ToString('o');$datos.fechaFin=$fin.AddHours(3).ToString('o')
        $fallable=Api POST '/api/reservas' 201 $datos $u
        $null=Api POST "/api/reservas/$($fallable.id)/confirmar" 200 $null $a
        $cola=Api GET '/api/correos' 200 $null $a
        $pendiente=@($cola.correos | Where-Object estado -eq 1)[0]
        Check 'Negocio completa con SMTP apagado' ([bool]$pendiente)
        for($intento=0;$intento -lt 3;$intento++){
            $null=Compose @('exec','-T','api','dotnet','SISReservas.Api.dll','--procesar-correos')
        }
        $fallido=@((Api GET '/api/correos' 200 $null $a).correos | Where-Object id -eq $pendiente.id)[0]
        Check 'Tres intentos SQL y Fallido con error' ($fallido.estado -eq 3 -and $fallido.intentos -eq 3 -and $fallido.ultimoError -and $fallido.ultimoIntentoEn)
        $null=Compose @('exec','-T','api','dotnet','SISReservas.Api.dll','--procesar-correos')
        Check 'Fallido no se reprocesa' (@((Api GET '/api/correos' 200 $null $a).correos | Where-Object id -eq $pendiente.id)[0].intentos -eq 3)
        $null=Compose @('start','mailpit')
        foreach($ciclo in 1..5){
            $null=Compose @('down')
            $null=Compose @('up','-d')
            EsperarApi
            Check "Ciclo ${ciclo}: preferencia y notificacion persisten" ((Api GET '/api/notificaciones/preferencias' 200 $null $u).correoHabilitado -and @((Api GET '/api/notificaciones' 200 $null $u).notificaciones | Where-Object { $_.id -eq $notificacion -and $_.leidaEn }).Count -eq 1)
            Check "Ciclo ${ciclo}: cola Fallida persiste" (@((Api GET '/api/correos' 200 $null $a).correos | Where-Object id -eq $pendiente.id)[0].estado -eq 3)
            Check "Ciclo ${ciclo}: reporte SQL persiste" ((Api GET "/api/reportes/reservas$rango" 200 $null $u).totalReservas -eq 1)
            Check "Ciclo ${ciclo}: documento persiste" ((Api GET "/api/documentos/$($persistente.id)/descargar" 200 $null $u) -ceq [Convert]::ToBase64String([IO.File]::ReadAllBytes($archivo)))
        }
    }

    if($Auditoria){ProbarAuditoria $a $u}

    $cobertura=foreach($p in $swagger.paths.PSObject.Properties){foreach($m in $p.Value.PSObject.Properties){
        $patron='^'+(($p.Name -split '/' | ForEach-Object {
            if($_ -match '^\{[^}]+\}$'){'[^/]+'}else{[regex]::Escape($_)}
        }) -join '/')+'$'
        [pscustomobject]@{Ruta=$p.Name;Metodo=$m.Name;Ejecutado=[bool]@($resultados | Where-Object { $_.Metodo -eq $m.Name -and $_.Ruta -match $patron }).Count}
    }}
    $cobertura | ConvertTo-Json | Set-Content "$evidencia/cobertura.json" -Encoding UTF8
    Write-Host "Pruebas completadas. Evidencia privada: $evidencia"
} finally {
    $http.Dispose()
    $resultados | ConvertTo-Json -Depth 5 | Set-Content "$evidencia/resultados.json" -Encoding UTF8
    foreach($p in $procesos){if(!$p.HasExited){Stop-Process -Id $p.Id}}
    foreach($nombre in $entorno.Keys){[Environment]::SetEnvironmentVariable($nombre,$entorno[$nombre])}
    Write-Host "Resultados parciales o finales: $evidencia/resultados.json"
}
