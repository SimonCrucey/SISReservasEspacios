param([string]$SubredDocker)
$ErrorActionPreference='Stop'
. "$PSScriptRoot/Validar-Practica5.ps1" -SoloFunciones -SubredDocker $SubredDocker
try {
    $demo=[IO.File]::ReadAllText("$raiz/.env.example")
    $clave=[regex]::Match($demo,'(?m)^MSSQL_SA_PASSWORD=(.+)\r?$').Groups[1].Value.Trim()
    if(!$clave){throw 'Falta contraseña ficticia en ejemplo público.'}
    EnvLocal 'MSSQL_SA_PASSWORD' $clave
    Copy-Item "$raiz/.env.example" "$evidencia/.env"
    $config=[IO.File]::ReadAllText("$raiz/docker-compose.yml")
    if($SubredDocker){
        if($SubredDocker -notmatch '^\d{1,3}(\.\d{1,3}){3}/\d{1,2}$'){throw 'SubredDocker debe ser CIDR IPv4.'}
        $config += "`nnetworks:`n  default:`n    ipam:`n      config:`n        - subnet: $SubredDocker`n"
    }
    [IO.File]::WriteAllText("$evidencia/docker-compose.yml",$config)
    $fuentes=Join-Path $evidencia 'fuentes'
    # Copia solo fuentes públicas; nunca .env, secretos, bin/obj o documentos.
    $archivos=@(& git -C $raiz ls-files --cached --others --exclude-standard)
    foreach($relativo in $archivos){
        if([IO.Path]::GetExtension($relativo) -notin @('.cs','.csproj','.slnx')){continue}
        $destino=Join-Path $fuentes $relativo
        [void](New-Item -ItemType Directory -Path (Split-Path $destino -Parent) -Force)
        Copy-Item -LiteralPath (Join-Path $raiz $relativo) -Destination $destino
    }
    $null=Compose @('up','-d','--wait','sqlserver')
    $catalogo='SISAsignacion4_'+[guid]::NewGuid().ToString('N')
    $conexion="Server=sqlserver,1433;Database=$catalogo;User ID=sa;Password=$clave;Encrypt=True;TrustServerCertificate=True;"
    $r=EjecutarProceso 'docker' @('run','--rm','--network',"${proyecto}_default",'--volume',"${fuentes}:/src",'--workdir','/src','--env',"ConnectionStrings__DefaultConnection=$conexion",'mcr.microsoft.com/dotnet/sdk:10.0','dotnet','run','--project','tests/integracion/AuditoriaSqlProbe/AuditoriaSqlProbe.csproj','--verbosity','quiet') '' 'auditoria-sql' -DevolverResultado
    $linea=@($r.Salida -split '\r?\n' | Where-Object {$_ -like 'A4_SQL_RESULT *'})
    if($linea.Count -ne 1){throw 'No hay resultado SQL: compilación o infraestructura fallida. Revisar auditoria-sql.stderr.'}
    $datos=$linea[0].Substring('A4_SQL_RESULT '.Length)|ConvertFrom-Json
    $datos|ConvertTo-Json -Depth 8|Set-Content "$evidencia/auditoria-sql.json" -Encoding UTF8
    if($r.Codigo -ne 0 -or !$datos.Passed){throw "Falló verificador SQL; revisar $evidencia/auditoria-sql.json"}
    Write-Host "SQL Server real: $($datos.Checks.Count) comprobaciones aprobadas; ocho migraciones."
}finally{
    try{$null=Compose @('stop','sqlserver')}finally{
        $http.Dispose()
        foreach($nombre in $entorno.Keys){[Environment]::SetEnvironmentVariable($nombre,$entorno[$nombre])}
    }
    Write-Host "Evidencia: $evidencia; volumen aislado conservado."
}
