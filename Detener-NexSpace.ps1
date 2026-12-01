#Requires -Version 5.1
[CmdletBinding()]
param()
. "$PSScriptRoot/scripts/NexSpace.Common.ps1"
try{
    Assert-NexPrerequisites;$state=Get-NexState;Assert-NexOwnership $state $true
    $context=Get-NexContext $state
    $r=Invoke-NexCompose $context @('stop','web','api','mailpit','sqlserver') -Timeout 120 -Operation 'Detener instalación';Assert-NexResult $r 'Detener instalación'
    Write-Host "Instalación $($state.Proyecto) detenida. Contenedores, redes, volúmenes y datos conservados. Reinicia con .\Iniciar-NexSpace.ps1."
}catch{Write-Error $_.Exception.Message -ErrorAction Continue;exit 1}
