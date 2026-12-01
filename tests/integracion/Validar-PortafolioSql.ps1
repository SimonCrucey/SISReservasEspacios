param([string]$SubredDocker)
. "$PSScriptRoot/Validar-Practica5.ps1" -SoloFunciones -SubredDocker $SubredDocker
try {
    $demo=[IO.File]::ReadAllText("$raiz/.env.example")
    $clave=[regex]::Match($demo,'(?m)^MSSQL_SA_PASSWORD=(.+)\r?$').Groups[1].Value.Trim()
    if(!$clave){throw 'Falta la credencial ficticia del ejemplo público.'}
    EnvLocal 'MSSQL_SA_PASSWORD' $clave
    Copy-Item "$raiz/.env.example" "$evidencia/.env"
    $config=[IO.File]::ReadAllText("$raiz/docker-compose.yml")
    if($SubredDocker){
        if($SubredDocker -notmatch '^\d{1,3}(\.\d{1,3}){3}/\d{1,2}$'){throw 'SubredDocker debe ser CIDR IPv4.'}
        $config += "`nnetworks:`n  default:`n    ipam:`n      config:`n        - subnet: $SubredDocker`n"
    }
    [IO.File]::WriteAllText("$evidencia/docker-compose.yml",$config)
    $null=Compose @('up','-d','--wait','sqlserver')
    $imagen="${proyecto}-probe"
    $null=EjecutarProceso 'docker' @('build','-f',"$raiz/tests/integracion/PortafolioSqlProbe/Dockerfile",'-t',$imagen,$raiz) '' 'probe-build'
    $catalogo='PortfolioProbe_'+[guid]::NewGuid().ToString('N')
    $conexion="Server=sqlserver,1433;Database=$catalogo;User ID=sa;Password=$clave;Encrypt=True;TrustServerCertificate=True;"
    $resultado=EjecutarProceso 'docker' @('run','--rm','--network',"${proyecto}_default",'--env',"ConnectionStrings__DefaultConnection=$conexion",$imagen) '' 'probe-sql'
    [IO.File]::WriteAllText("$evidencia/portafolio-sql.txt",$resultado)
    Write-Host $resultado
}finally{
    try{$null=Compose @('stop','sqlserver')}finally{
        $http.Dispose()
        foreach($nombre in $entorno.Keys){[Environment]::SetEnvironmentVariable($nombre,$entorno[$nombre])}
    }
    Write-Host "Evidencia SQL: $evidencia/portafolio-sql.txt; volumen propio conservado."
}
