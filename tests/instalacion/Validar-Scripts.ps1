# Pruebas de infraestructura, sin Pester ni dependencias nuevas. No modifica Docker.
. "$PSScriptRoot/../../scripts/NexSpace.Common.ps1"
$passed=0
function Check([string]$Name,[scriptblock]$Action){& $Action; $script:passed++;Write-Host "PASS $Name"}
function Throws([scriptblock]$Action,[string]$Text){try{& $Action}catch{if($_.Exception.Message -like "*$Text*"){return};throw};throw 'No se rechazó el caso esperado.'}
Check 'Proyecto personal protegido' {Throws {Assert-NexProject 'sis-portfolio'} 'protegido'}
Check 'Proyecto válido' {Assert-NexProject 'nexspace-evaluacion'}
Check 'Proyecto con argumentos no permitido' {Throws {Assert-NexProject 'nexspace --all'} 'inválido'}
Check 'Subred privada válida' {Assert-NexSubnet '10.249.160.0/24'}
Check 'Subred fuera de rango rechazada' {Throws {Assert-NexSubnet '10.249.999.0/24'} 'inválida'}
Check 'Subred pública rechazada' {Throws {Assert-NexSubnet '8.8.8.0/24'} 'inválida'}
Check 'Salida no cero identifica operación' {Throws {Assert-NexResult ([pscustomobject]@{ExitCode=7;Output='';Error=''}) 'Operación sintética'} 'Operación sintética falló (salida 7)'}
Check 'Agotamiento de pools: diagnóstico controlado (simulado)' {Throws {Assert-NexResult ([pscustomobject]@{ExitCode=1;Output='';Error='all predefined address pools have been fully subnetted'}) 'Arranque'} 'CIDR privado libre'}
Check 'Solapamiento real de Docker: clasificación del mensaje' {Throws {Assert-NexResult ([pscustomobject]@{ExitCode=1;Output='';Error='Pool overlaps with other one on this address space'}) 'Arranque'} 'CIDR privado libre'}
Check 'Daemon inaccesible: diagnóstico controlado (simulado)' {Throws {Assert-NexResult ([pscustomobject]@{ExitCode=1;Output='';Error='Cannot connect to the Docker daemon'}) 'Docker'} 'Docker Desktop no está disponible'}
Check 'Puertos ocupados: diagnóstico controlado' {Throws {Assert-NexResult ([pscustomobject]@{ExitCode=1;Output='';Error='port is already allocated'}) 'Arranque'} 'puerto está ocupado'}
$originalResolver=${function:Get-NexDocker}
try {
    # Mismo ejecutor de producción; PowerShell actúa como proceso de prueba, no como Docker falso.
    function Get-NexDocker {Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe'}
    Check 'Progreso en stderr con salida cero no falla' {
        $r=Invoke-NexDocker @('-NoProfile','-Command','[Console]::Error.WriteLine("progreso normal"); exit 0') -Timeout 20 -Operation 'Progreso'
        Assert-NexResult $r 'Progreso';if($r.ExitCode -ne 0 -or $r.Error -notmatch 'progreso normal'){throw 'No se capturó el progreso'}
    }
    Check 'Código real de proceso conservado' {
        $r=Invoke-NexDocker @('-NoProfile','-Command','exit 7') -Timeout 20 -Operation 'Salida sintética'
        if($r.ExitCode -ne 7){throw 'Código incorrecto'}
    }
    Check 'Proceso externo tiene espera acotada' {
        Throws {Invoke-NexDocker @('-NoProfile','-Command','Start-Sleep -Seconds 10') -Timeout 1 -Operation 'Espera sintética'} 'Tiempo agotado'
    }
}finally{Set-Item Function:Get-NexDocker $originalResolver}
Write-Host "Resultado: $passed aprobadas, 0 fallidas."
