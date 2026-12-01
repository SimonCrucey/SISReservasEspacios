param([ValidateRange(30,600)][int]$TimeoutSeconds = 180)
# PS 5.1 compatible. Solo fuentes publicas; no API, Docker, SQL ni cambios Git.
$ErrorActionPreference = 'Stop'
$raiz = [IO.Path]::GetFullPath((Split-Path (Split-Path $PSScriptRoot -Parent) -Parent))
$evidencia = Join-Path ([IO.Path]::GetTempPath()) ('a4-rol-redgreen-' + [guid]::NewGuid().ToString('N'))
$copia = Join-Path $evidencia 'fuentes'
$dotnet = (Get-Command dotnet -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$git = (Get-Command git -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$nombrePrueba = 'SISReservas.Api.Tests.AuditoriaTests.CambioRolInvalido_Devuelve400SinModificarNiAuditar'
$proyectoRelativo = 'tests/SISReservas.Api.Tests/SISReservas.Api.Tests.csproj'
$controladorRelativo = 'backend/SISReservas.Api/Controllers/UsersController.cs'
$pruebaRelativa = 'tests/SISReservas.Api.Tests/AuditoriaTests.cs'
$utf8 = [Text.UTF8Encoding]::new($false)
$resultados = [Collections.Generic.List[object]]::new()
$hashes = @{}
$originalCopia = $null
$archivoCopia = $null
$completo = $false

function ArgumentoNativo([string]$valor) {
    if ($valor -ne '' -and $valor -notmatch '[\s"]') { return $valor }
    return '"' + ([regex]::Replace([regex]::Replace($valor, '(\\*)"', '$1$1\"'), '(\\+)$', '$1$1')) + '"'
}
function EjecutarPrueba([string]$etapa, [switch]$SinRestore) {
    $carpeta = Join-Path $evidencia $etapa
    [void](New-Item -ItemType Directory -Path $carpeta)
    $argumentos = @('test', (Join-Path $copia $proyectoRelativo), '--filter', ('FullyQualifiedName=' + $nombrePrueba),
        '--logger', 'trx;LogFileName=resultado.trx', '--results-directory', $carpeta, '--verbosity', 'normal')
    if ($SinRestore) { $argumentos += '--no-restore' }
    $info = [Diagnostics.ProcessStartInfo]::new()
    $info.FileName = $dotnet
    $info.Arguments = ($argumentos | ForEach-Object { ArgumentoNativo $_ }) -join ' '
    $info.WorkingDirectory = $copia
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $info.StandardOutputEncoding = [Text.Encoding]::UTF8
    $info.StandardErrorEncoding = [Text.Encoding]::UTF8
    $info.EnvironmentVariables['DOTNET_CLI_UI_LANGUAGE'] = 'en'
    $info.EnvironmentVariables['DOTNET_NOLOGO'] = '1'
    $info.EnvironmentVariables['DOTNET_ENVIRONMENT'] = 'Testing'
    $info.EnvironmentVariables['ASPNETCORE_ENVIRONMENT'] = 'Testing'
    [void]$info.EnvironmentVariables.Remove('ConnectionStrings__DefaultConnection')
    $proceso = [Diagnostics.Process]::new()
    $proceso.StartInfo = $info
    Write-Host "$etapa`: ejecutando una prueba en la copia temporal..."
    try {
        [void]$proceso.Start()
        $stdout = $proceso.StandardOutput.ReadToEndAsync()
        $stderr = $proceso.StandardError.ReadToEndAsync()
        if (!$proceso.WaitForExit($TimeoutSeconds * 1000)) {
            $proceso.Kill()
            $proceso.WaitForExit()
            throw "Tiempo agotado en $etapa; no cuenta como RED."
        }
        $salida = $stdout.GetAwaiter().GetResult()
        $errorNativo = $stderr.GetAwaiter().GetResult()
        [IO.File]::WriteAllText((Join-Path $carpeta 'stdout.log'), $salida, $utf8)
        [IO.File]::WriteAllText((Join-Path $carpeta 'stderr.log'), $errorNativo, $utf8)
        $codigo = $proceso.ExitCode
    } finally { $proceso.Dispose() }
    $trx = Join-Path $carpeta 'resultado.trx'
    if (!(Test-Path -LiteralPath $trx)) { throw "No hay TRX en $etapa. Un fallo de restore/build no demuestra el defecto. Revisar $carpeta" }
    [xml]$xml = [IO.File]::ReadAllText($trx)
    $casos = @($xml.SelectNodes("//*[local-name()='UnitTestResult']"))
    if ($casos.Count -ne 1 -or $casos[0].GetAttribute('testName') -ne $nombrePrueba) {
        throw "Resultado inesperado en ${etapa}: debe ejecutarse exactamente la prueba indicada."
    }
    $caso = $casos[0]
    $mensajeNodo = $caso.SelectSingleNode("./*[local-name()='Output']/*[local-name()='ErrorInfo']/*[local-name()='Message']")
    $trazaNodo = $caso.SelectSingleNode("./*[local-name()='Output']/*[local-name()='ErrorInfo']/*[local-name()='StackTrace']")
    return [pscustomobject]@{ Etapa=$etapa; Codigo=$codigo; Resultado=$caso.GetAttribute('outcome');
        Mensaje=$(if($mensajeNodo){$mensajeNodo.InnerText}else{''}); Traza=$(if($trazaNodo){$trazaNodo.InnerText}else{''}) }
}
function ExigirGreen($resultado) {
    if ($resultado.Codigo -ne 0 -or $resultado.Resultado -ne 'Passed') {
        throw "GREEN no demostrado en $($resultado.Etapa); revisar sus registros."
    }
    $resultados.Add([pscustomobject]@{Etapa=$resultado.Etapa;ExitCode=$resultado.Codigo;Resultado='PASA'})
    Write-Host "$($resultado.Etapa): PASA (1 prueba, exit 0)."
}

try {
    if (!(Test-Path -LiteralPath (Join-Path $raiz 'SISReservasEspacios.slnx'))) { throw 'No se encuentra la raiz del proyecto.' }
    $archivos = @(& $git -C $raiz ls-files --cached --others --exclude-standard)
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo inventariar las fuentes publicas de Git.' }
    [void](New-Item -ItemType Directory -Path $copia)
    foreach ($relativo in ($archivos | Sort-Object -Unique)) {
        # Sin JSON, .env, configuraciones privadas, logs, frontend ni artefactos.
        if ($relativo -notmatch '^(backend/SISReservas\.Api/|tests/SISReservas\.Api\.Tests/|SISReservasEspacios\.slnx$|Directory\.Build\.(props|targets)$)') { continue }
        if ([IO.Path]::GetExtension($relativo) -notin @('.cs','.csproj','.slnx','.props','.targets')) { continue }
        if ($relativo -match '(^|/)(bin|obj|node_modules|TestResults|test-results)(/|$)') { continue }
        $fuente = [IO.Path]::GetFullPath((Join-Path $raiz $relativo))
        if (!$fuente.StartsWith($raiz + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'Ruta fuera del repositorio.' }
        if ((Get-Item -LiteralPath $fuente).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'No se copian enlaces a fuentes externas.' }
        $destino = Join-Path $copia $relativo
        [void](New-Item -ItemType Directory -Path (Split-Path $destino -Parent) -Force)
        $hashes[$relativo] = (Get-FileHash -LiteralPath $fuente -Algorithm SHA256).Hash
        Copy-Item -LiteralPath $fuente -Destination $destino
    }
    foreach ($necesario in @($controladorRelativo,$pruebaRelativa,$proyectoRelativo)) {
        if (!(Test-Path -LiteralPath (Join-Path $copia $necesario))) { throw "Falta fuente publica: $necesario" }
    }
    $archivoCopia = Join-Path $copia $controladorRelativo
    $originalCopia = [IO.File]::ReadAllBytes($archivoCopia)
    $texto = [IO.File]::ReadAllText($archivoCopia)
    # Construccion Unicode explicita compatible con la lectura de scripts en PS 5.1.
    $guard = '        if (!Enum.IsDefined(request.Rol)) return BadRequest("Rol inv' + [char]0x00E1 + 'lido.");'
    if ([regex]::Matches($texto, [regex]::Escape($guard)).Count -ne 1) { throw 'El guard esperado debe aparecer exactamente una vez. No se modifica nada por aproximacion.' }
    $hashPrueba = (Get-FileHash -LiteralPath (Join-Path $copia $pruebaRelativa) -Algorithm SHA256).Hash
    ExigirGreen (EjecutarPrueba 'GREEN-inicial')
    [IO.File]::WriteAllText($archivoCopia, $texto.Replace($guard,''), $utf8)
    try {
        $red = EjecutarPrueba 'RED-sin-guard' -SinRestore
        $patron = 'System\.ArgumentException\s*:\s*Rol inv' + [char]0x00E1 + 'lido\.'
        if ($red.Codigo -ne 1 -or $red.Resultado -ne 'Failed' -or $red.Mensaje -notmatch $patron -or
            $red.Traza -notmatch 'UserAdministrationService\.ChangeRoleAsync' -or
            $red.Traza -notmatch 'UsersController\.ChangeRole') {
            throw 'RED no pertinente: debe fallar la unica prueba por ArgumentException de Rol invalido desde el servicio/controlador.'
        }
        if ((Get-FileHash -LiteralPath (Join-Path $copia $pruebaRelativa) -Algorithm SHA256).Hash -ne $hashPrueba) { throw 'La prueba no debe modificarse.' }
        $resultados.Add([pscustomobject]@{Etapa=$red.Etapa;ExitCode=$red.Codigo;Resultado='FALLA_ESPERADA';Excepcion=$red.Mensaje})
        Write-Host 'RED: FALLA por System.ArgumentException de rol invalido (1 prueba, exit 1).'
    } finally { [IO.File]::WriteAllBytes($archivoCopia,$originalCopia) }
    ExigirGreen (EjecutarPrueba 'GREEN-restaurado' -SinRestore)
    if ((Get-FileHash -LiteralPath $archivoCopia -Algorithm SHA256).Hash -ne $hashes[$controladorRelativo]) { throw 'La copia del controlador no se restauro exactamente.' }
    $completo = $true
} finally {
    if ($archivoCopia -and $null -ne $originalCopia) { [IO.File]::WriteAllBytes($archivoCopia,$originalCopia) }
    foreach ($relativo in $hashes.Keys) {
        if ((Get-FileHash -LiteralPath (Join-Path $raiz $relativo) -Algorithm SHA256).Hash -ne $hashes[$relativo]) {
            $completo = $false
            throw "Cambio inesperado en fuente original: $relativo"
        }
    }
    if (Test-Path -LiteralPath $evidencia) {
        [IO.File]::WriteAllText((Join-Path $evidencia 'resultados.json'),
            (@{Completo=$completo;Prueba=$nombrePrueba;FuentesOriginalesIntactas=$true;Etapas=$resultados.ToArray()} | ConvertTo-Json -Depth 6),$utf8)
    }
    Write-Host "Evidencia conservada: $evidencia"
}
if ($completo) { Write-Host 'RED/GREEN VERIFICADO. Codigo original intacto; sin API, bases de datos ni operaciones Git de escritura.' }
