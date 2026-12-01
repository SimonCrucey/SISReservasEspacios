#Requires -Version 5.1
[CmdletBinding()]
param([string]$Correo)
. "$PSScriptRoot/scripts/NexSpace.Common.ps1"
try{
    Assert-NexPrerequisites;$state=Get-NexState;Assert-NexOwnership $state $true
    if(!$Correo){$Correo=Read-Host 'Correo de la cuenta ya registrada y activada'}
    $Correo=$Correo.Trim()
    try{$address=New-Object Net.Mail.MailAddress($Correo)}catch{throw 'Introduce un correo electrónico válido.'}
    if($address.Address -ne $Correo -or $Correo -match '\s' -or $Correo.Length -gt 254){throw 'Introduce únicamente el correo electrónico de la cuenta, sin nombres ni espacios.'}
    $context=Get-NexContext $state
    $r=Invoke-NexCompose $context @('exec','-T','api','dotnet','SISReservas.Api.dll','--administrador-inicial',$Correo) -Timeout 180 -Operation 'Aprovisionar primer Administrador'
    if($r.ExitCode -ne 0){
        if(($r.Output+$r.Error) -match 'Ya existe un Administrador'){throw 'Ya existe un Administrador. Usa la administración de usuarios; no se ha saltado esa restricción.'}
        if(($r.Output+$r.Error) -match 'Primero registra y activa'){throw 'Primero registra y activa esa cuenta utilizando el correo recibido en Mailpit.'}
        Assert-NexResult $r 'Aprovisionar primer Administrador'
    }
    Write-Host "Primer Administrador aprovisionado en $($state.Proyecto). Inicia sesión de nuevo con su contraseña existente."
}catch{Write-Error $_.Exception.Message -ErrorAction Continue;exit 1}
