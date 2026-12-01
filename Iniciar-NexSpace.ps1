#Requires -Version 5.1
[CmdletBinding()]
param([string]$Proyecto,[ValidateRange(0,65535)][int]$PuertoWeb=0,[ValidateRange(0,65535)][int]$PuertoApi=0,[ValidateRange(0,65535)][int]$PuertoMailpit=0,[string]$Subred,[ValidateRange(30,600)][int]$TiempoEspera=180)
. "$PSScriptRoot/scripts/NexSpace.Common.ps1"
try{
    Assert-NexPrerequisites
    $existing=Test-Path -LiteralPath $script:NexStatePath
    if($existing){
        $state=Get-NexState
        if($Proyecto -and $Proyecto -ne $state.Proyecto){throw 'Esta copia ya seleccionó otro proyecto. Usa un clon nuevo para otra instalación.'}
        if($Subred -and $Subred -ne $state.Subred){
            $network=Invoke-NexDocker @('network','ls','-q','--filter',"label=com.docker.compose.project=$($state.Proyecto)");Assert-NexResult $network 'Comprobar red existente'
            if($network.Output.Trim() -or @(Get-NexIds $state.Proyecto).Count){throw 'La instalación ya tiene una red o contenedores. No se cambiará su subred automáticamente; consulta docs/INSTALACION.md.'}
            $state.Subred=$Subred
        }
    }else{
        if(!$Proyecto){$Proyecto='nexspace'};Assert-NexProject $Proyecto
        $state=[pscustomobject]@{Version=1;Raiz=$script:NexRoot;Proyecto=$Proyecto;PuertoWeb=0;PuertoApi=0;PuertoMailpit=0;Subred=$Subred}
    }
    Assert-NexSubnet $state.Subred
    $envFile=Join-Path $script:NexRoot '.env'
    if(!(Test-Path -LiteralPath $envFile)){
        try{[IO.File]::Copy((Join-Path $script:NexRoot '.env.example'),$envFile,$false);Write-Host '.env creado desde el ejemplo público.'}
        catch [IO.IOException]{if(Test-Path -LiteralPath $envFile){Write-Host '.env apareció durante la preparación y se conservó.'}else{throw 'No se pudo crear .env. Revisa los permisos de la carpeta.'}}
    }
    else{Write-Host '.env existente conservado sin cambios.'}
    Assert-NexOwnership $state $existing
    # Compose resuelve el .env; no se imprimen ni se guardan sus valores privados.
    $baseArgs=@('compose','--project-directory',$script:NexRoot,'--env-file',$envFile,'-p',$state.Proyecto,'-f',(Join-Path $script:NexRoot 'docker-compose.yml'),'-f',(Join-Path $script:NexRoot 'docker-compose.frontend.yml'))
    $r=Invoke-NexDocker ($baseArgs+@('config','--format','json')) -Operation 'Validar Compose';Assert-NexResult $r 'Validar Compose'
    try{$config=$r.Output | ConvertFrom-Json}catch{throw 'No se pudo interpretar la configuración Compose. Comprueba la sintaxis de .env; no se mostrará su contenido.'}
    foreach($choice in @(@('PuertoWeb',$PuertoWeb,'web'),@('PuertoApi',$PuertoApi,'api'),@('PuertoMailpit',$PuertoMailpit,'mailpit'))){
        if([int]$choice[1] -gt 0){$state.($choice[0])=[int]$choice[1]}
        elseif(!$existing){$state.($choice[0])=[int]$config.services.($choice[2]).ports[0].published}
    }
    if(@($state.PuertoWeb,$state.PuertoApi,$state.PuertoMailpit | Select-Object -Unique).Count -ne 3){throw 'Frontend, API y Mailpit deben usar tres puertos diferentes.'}
    foreach($p in @($state.PuertoWeb,$state.PuertoApi,$state.PuertoMailpit)){if($p -lt 1 -or $p -gt 65535){throw 'Puerto inválido en la configuración; revisa .env o usa los parámetros de puertos.'}}
    $context=Get-NexContext $state
    Assert-NexPort $state.PuertoWeb 'web' $context;Assert-NexPort $state.PuertoApi 'api' $context;Assert-NexPort $state.PuertoMailpit 'mailpit' $context
    Save-NexState $state
    Write-Host "Instalación: $($state.Proyecto). Construyendo e iniciando cuatro servicios..."
    $r=Invoke-NexCompose $context @('up','-d','--build','sqlserver','api','mailpit','web') -Timeout 900 -Operation 'Construcción y arranque';Assert-NexResult $r 'Construcción y arranque'
    Wait-NexReady $state $context $TiempoEspera
    Write-Host "NexSpace listo. Proyecto: $($state.Proyecto)"
    Write-Host "Frontend: http://localhost:$($state.PuertoWeb)"
    Write-Host "Swagger:  http://localhost:$($state.PuertoApi)/swagger"
    Write-Host "Mailpit:  http://localhost:$($state.PuertoMailpit)"
    Write-Host 'Registra y activa una cuenta; después ejecuta .\Crear-Administrador.ps1. Para detener: .\Detener-NexSpace.ps1.'
}catch{Write-Error $_.Exception.Message -ErrorAction Continue;exit 1}
