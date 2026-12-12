$ErrorActionPreference = 'Continue'
Write-Host '=== Tennis Party : audit non destructif ==='
Get-Command node,npm,git -ErrorAction SilentlyContinue | Select-Object Name,Source
if (Get-Command node -ErrorAction SilentlyContinue) { node --version }
Get-PSDrive -PSProvider FileSystem | Select-Object Name,Free,Used
Get-NetIPConfiguration | Select-Object InterfaceAlias,IPv4Address,IPv4DefaultGateway
Get-NetConnectionProfile | Select-Object Name,NetworkCategory
$port = if ($env:PORT) { [int]$env:PORT } else { 3000 }
Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue | Select-Object LocalAddress,LocalPort,State,OwningProcess
try { Invoke-RestMethod "http://localhost:$port/api/health" -TimeoutSec 3 } catch { Write-Host 'Health HTTP indisponible (serveur arrêté, HTTPS ou erreur).' }
