# Infraestructura compartida de los tres comandos públicos. Windows PowerShell 5.1.
Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
$script:NexRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$script:NexStatePath = Join-Path $script:NexRoot '.nexspace/instalacion.json'
function Get-NexDocker {
    foreach($name in @('docker.exe','docker')) {
        $cmd=Get-Command $name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
        if($cmd -and (Test-Path -LiteralPath $cmd.Path -PathType Leaf)){return $cmd.Path}
    }
    foreach($path in @("$env:ProgramFiles/Docker/Docker/resources/bin/docker.exe","$env:LOCALAPPDATA/Programs/DockerDesktop/resources/bin/docker.exe")){
        if(Test-Path -LiteralPath $path -PathType Leaf){return [IO.Path]::GetFullPath($path)}
    }
    throw 'No se encontró docker.exe. Instala Docker Desktop y abre una nueva terminal; no se instalará automáticamente.'
}
function Invoke-NexDocker([string[]]$Arguments,[hashtable]$Environment=@{},[int]$Timeout=60,[string]$Operation='Docker') {
    $quoted=foreach($arg in $Arguments){
        if($arg -ne '' -and $arg -notmatch '[\s"]'){$arg}
        else{'"'+([regex]::Replace([regex]::Replace($arg,'(\\*)"','$1$1\"'),'(\\+)$','$1$1'))+'"'}
    }
    $info=New-Object Diagnostics.ProcessStartInfo
    $info.FileName=Get-NexDocker
    $info.Arguments=$quoted -join ' '
    $info.WorkingDirectory=$script:NexRoot
    $info.UseShellExecute=$false; $info.CreateNoWindow=$true
    $info.RedirectStandardOutput=$true; $info.RedirectStandardError=$true; $info.RedirectStandardInput=$true
    $info.StandardOutputEncoding=[Text.Encoding]::UTF8; $info.StandardErrorEncoding=[Text.Encoding]::UTF8
    foreach($key in $Environment.Keys){$info.EnvironmentVariables[$key]=[string]$Environment[$key]}
    $process=New-Object Diagnostics.Process; $process.StartInfo=$info
    try {
        try{[void]$process.Start()}catch{throw "No se pudo iniciar docker.exe durante '$Operation'. Revisa Docker Desktop y PATH."}
        $stdout=$process.StandardOutput.ReadToEndAsync();$stderr=$process.StandardError.ReadToEndAsync();$process.StandardInput.Close()
        $clock=[Diagnostics.Stopwatch]::StartNew();$next=15
        while(!$process.WaitForExit(1000)){
            if($clock.Elapsed.TotalSeconds -ge $Timeout){$process.Kill();throw "Tiempo agotado durante '$Operation' (${Timeout}s). Los datos se conservan; revisa el proyecto y vuelve a ejecutar el comando."}
            if($clock.Elapsed.TotalSeconds -ge $next){Write-Host "$Operation`: en curso ($([int]$clock.Elapsed.TotalSeconds)s)...";$next+=15}
        }
        return [pscustomobject]@{ExitCode=$process.ExitCode;Output=$stdout.GetAwaiter().GetResult();Error=$stderr.GetAwaiter().GetResult()}
    }finally{$process.Dispose()}
}
function Assert-NexResult($Result,[string]$Operation){
    if($Result.ExitCode -eq 0){return}
    $detail=if(($Result.Error+$Result.Output) -match 'address pools|Pool overlaps|subnet|IPAM'){
        'La red Docker no está disponible. Elige un CIDR privado libre con -Subred (consulta docs/INSTALACION.md). No elimines redes ajenas.'
    }elseif(($Result.Error+$Result.Output) -match 'port is already allocated|ports are not available|address already in use'){
        'Un puerto está ocupado. Repite Iniciar-NexSpace.ps1 con -PuertoWeb, -PuertoApi y -PuertoMailpit libres.'
    }elseif(($Result.Error+$Result.Output) -match 'daemon|pipe/docker|cannot connect|is not running'){
        'Docker Desktop no está disponible. Inícialo en modo contenedores Linux y vuelve a intentarlo.'
    }else{'Revisa Docker Desktop, conectividad y espacio disponible. Para diagnosticar usa los mismos argumentos Compose de docs/INSTALACION.md; no borres volúmenes.'}
    throw "$Operation falló (salida $($Result.ExitCode)). $detail"
}
function Assert-NexPrerequisites {
    $null=Get-NexDocker
    $r=Invoke-NexDocker @('version','--format','{{.Server.Version}}') -Operation 'Comprobar Docker';Assert-NexResult $r 'Comprobar Docker'
    $r=Invoke-NexDocker @('compose','version','--short') -Operation 'Comprobar Compose';Assert-NexResult $r 'Comprobar Compose'
    $r=Invoke-NexDocker @('info','--format','{{.OSType}}') -Operation 'Comprobar contenedores Linux';Assert-NexResult $r 'Comprobar contenedores Linux'
    if($r.Output.Trim() -ne 'linux'){throw 'SQL Server requiere Docker Desktop en modo contenedores Linux.'}
    foreach($file in @('.env.example','docker-compose.yml','docker-compose.frontend.yml','backend/SISReservas.Api/Dockerfile','frontend/Dockerfile')){
        if(!(Test-Path -LiteralPath (Join-Path $script:NexRoot $file))){throw "Falta $file. Ejecuta los scripts desde una copia completa del repositorio."}
    }
}
function Assert-NexProject([string]$Project){
    if($Project -notmatch '^[a-z0-9][a-z0-9_-]{1,49}$'){throw 'Proyecto inválido: usa entre 2 y 50 letras minúsculas, números, guiones o guiones bajos.'}
    if($Project -eq 'sis-portfolio'){throw 'sis-portfolio está protegido. Usa un proyecto nuevo; estos scripts no modifican la instalación personal.'}
}
function Get-NexState {
    if(!(Test-Path -LiteralPath $script:NexStatePath)){throw 'No hay instalación seleccionada. Ejecuta primero .\Iniciar-NexSpace.ps1.'}
    try{$state=Get-Content -LiteralPath $script:NexStatePath -Raw -Encoding UTF8 | ConvertFrom-Json}catch{throw 'El estado local de instalación es inválido. No se actuó sobre Docker; conserva el archivo y revisa docs/INSTALACION.md.'}
    Assert-NexProject $state.Proyecto
    if($state.Version -ne 1 -or $state.Raiz -ne $script:NexRoot){throw 'El estado corresponde a otra copia del repositorio. No se modificará su instalación.'}
    foreach($port in @($state.PuertoWeb,$state.PuertoApi,$state.PuertoMailpit)){if($port -lt 1 -or $port -gt 65535){throw 'El estado local contiene puertos inválidos.'}}
    return $state
}
function Get-NexContext($State){
    Assert-NexProject $State.Proyecto
    $files=@('docker-compose.yml','docker-compose.frontend.yml')
    $envs=@{APP_PORT=[string]$State.PuertoApi;FRONTEND_PORT=[string]$State.PuertoWeb;MAILPIT_HTTP_PORT=[string]$State.PuertoMailpit}
    if($State.Subred){$files+='docker-compose.red-pruebas.yml';$envs.DOCKER_TEST_SUBNET=$State.Subred}
    $args=@('compose','--project-directory',$script:NexRoot,'--env-file',(Join-Path $script:NexRoot '.env'),'-p',$State.Proyecto)
    foreach($f in $files){$args+=@('-f',(Join-Path $script:NexRoot $f))}
    return [pscustomobject]@{Arguments=$args;Environment=$envs;Files=$files}
}
function Invoke-NexCompose($Context,[string[]]$Arguments,[int]$Timeout=60,[string]$Operation='Compose'){
    Invoke-NexDocker ($Context.Arguments+$Arguments) -Environment $Context.Environment -Timeout $Timeout -Operation $Operation
}
function Get-NexIds([string]$Project){
    $r=Invoke-NexDocker @('ps','-a','--filter',"label=com.docker.compose.project=$Project",'--format','{{.ID}}')
    Assert-NexResult $r 'Comprobar propiedad del proyecto'
    return @($r.Output -split '\r?\n' | Where-Object {$_ -match '^[a-f0-9]{12,64}$'})
}
function Assert-NexOwnership($State,[bool]$ExistingState){
    $ids=@(Get-NexIds $State.Proyecto)
    if(!$ExistingState){
        $v=Invoke-NexDocker @('volume','ls','-q','--filter',"label=com.docker.compose.project=$($State.Proyecto)");Assert-NexResult $v 'Comprobar volúmenes'
        if($ids.Count -or $v.Output.Trim()){throw 'Ese proyecto ya tiene recursos y no fue seleccionado por esta instalación. Usa -Proyecto con un nombre nuevo para proteger sus datos.'}
    }
    foreach($id in $ids){
        $r=Invoke-NexDocker @('inspect','--format','{{ index .Config.Labels "com.docker.compose.project.working_dir" }}',$id);Assert-NexResult $r 'Comprobar directorio del proyecto'
        $owner=$r.Output.Trim().Replace('/','\').TrimEnd('\');$root=$script:NexRoot.Replace('/','\').TrimEnd('\')
        if($owner -ne $root){throw 'Hay contenedores de ese proyecto creados desde otra carpeta. No se modificarán; usa un proyecto nuevo.'}
    }
}
function Assert-NexPort([int]$Port,[string]$Service,$Context){
    $listener=New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback,$Port)
    $free=$false
    try{$listener.Server.ExclusiveAddressUse=$true;$listener.Start();$free=$true}catch [Net.Sockets.SocketException]{}finally{$listener.Stop()}
    if($free){return}
    $r=Invoke-NexCompose $Context @('ps','--quiet',$Service);Assert-NexResult $r 'Comprobar puerto existente'
    $id=$r.Output.Trim()
    if($id -match '^[a-f0-9]{12,64}$'){
        $r=Invoke-NexDocker @('inspect','--format','{{json .NetworkSettings.Ports}}',$id);Assert-NexResult $r 'Comprobar puerto del servicio'
        $bindings=$r.Output | ConvertFrom-Json
        foreach($property in $bindings.PSObject.Properties){foreach($binding in $property.Value){if($binding.HostIp -eq '127.0.0.1' -and [int]$binding.HostPort -eq $Port){return}}}
    }
    throw "El puerto $Port ($Service) está ocupado por otro servicio. Usa -PuertoWeb, -PuertoApi y -PuertoMailpit libres; no se detuvo ningún proceso ajeno."
}
function Assert-NexSubnet([string]$Subnet){
    if(!$Subnet){return}
    if($Subnet -notmatch '^(10\.(\d{1,3})\.(\d{1,3})\.0|172\.(1[6-9]|2\d|3[01])\.(\d{1,3})\.0|192\.168\.(\d{1,3})\.0)/24$'){throw 'Subred inválida. Usa una red privada /24 con dirección final .0 (por ejemplo 10.249.X.0/24), previamente libre en tu equipo.'}
    foreach($octet in $Subnet.Split('/')[0].Split('.')){if([int]$octet -gt 255){throw 'Subred IPv4 inválida.'}}
}
function Save-NexState($State){
    $folder=Split-Path $script:NexStatePath -Parent
    [void](New-Item -ItemType Directory -Path $folder -Force)
    $temp=Join-Path $folder ('estado-'+[guid]::NewGuid().ToString('N')+'.tmp')
    [IO.File]::WriteAllText($temp,($State | ConvertTo-Json),[Text.UTF8Encoding]::new($false))
    Move-Item -LiteralPath $temp -Destination $script:NexStatePath -Force
}
function Wait-NexReady($State,$Context,[int]$Seconds){
    Add-Type -AssemblyName System.Net.Http
    $handler=New-Object Net.Http.HttpClientHandler;$handler.UseProxy=$false
    $client=New-Object Net.Http.HttpClient($handler);$client.Timeout=[TimeSpan]::FromSeconds(3)
    $clock=[Diagnostics.Stopwatch]::StartNew();$last='SQL Server'
    Write-Host "Verificando SQL Server healthy y API http://127.0.0.1:$($State.PuertoApi)/swagger/v1/swagger.json (límite ${Seconds}s)..."
    try{
        while($clock.Elapsed.TotalSeconds -lt $Seconds){
            $ready=$true
            foreach($service in @('sqlserver','api','web','mailpit')){
                $r=Invoke-NexCompose $Context @('ps','--quiet',$service) -Timeout 10
                if($r.ExitCode -ne 0 -or $r.Output.Trim() -notmatch '^[a-f0-9]{12,64}$'){$ready=$false;$last=$service;break}
                if($service -eq 'sqlserver'){
                    $health=Invoke-NexDocker @('inspect','--format','{{.State.Health.Status}}',$r.Output.Trim()) -Timeout 10
                    if($health.ExitCode -ne 0 -or $health.Output.Trim() -ne 'healthy'){$ready=$false;$last='SQL Server healthy';break}
                }
            }
            if($ready){
                foreach($target in @(@('API',"http://127.0.0.1:$($State.PuertoApi)/swagger/v1/swagger.json"),@('NexSpace',"http://127.0.0.1:$($State.PuertoWeb)/"),@('Mailpit',"http://127.0.0.1:$($State.PuertoMailpit)/api/v1/info"))){
                    try{$response=$client.GetAsync($target[1]).GetAwaiter().GetResult();try{if([int]$response.StatusCode -ne 200){$ready=$false;$last="$($target[0]) no devuelve 200";break}}finally{$response.Dispose()}}catch{$ready=$false;$last=$target[0];break}
                }
            }
            if($ready){return}
            Write-Host "Esperando $last ($([int]$clock.Elapsed.TotalSeconds)/${Seconds}s)...";Start-Sleep -Seconds 2
        }
        throw "No se completó el arranque en ${Seconds}s. Última comprobación: $last. Conserva los datos y revisa logs con el mismo proyecto y archivos Compose de docs/INSTALACION.md."
    }finally{$client.Dispose();$handler.Dispose()}
}
