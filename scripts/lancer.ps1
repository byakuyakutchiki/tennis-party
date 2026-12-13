# Lance Tennis Party avec le Node portable et ouvre l'écran dans Chrome (à glisser ensuite sur la TV, touche F11 = plein écran).
# Sans -Https : mode tactile (HTTP). Avec -Https : gestes possibles, certificat créé par scripts\certificat-local.ps1.
# La règle de pare-feu (scripts\pare-feu-tennis.ps1 -Action Activer) reste une étape séparée, en administrateur.
param(
  [switch]$Https,
  [int]$Port = 8080,
  [string]$Node = "$env:USERPROFILE\Outils\node-v22.23.5-win-x64\node.exe",
  [string]$Certs = "$env:USERPROFILE\Outils\tennis-party-certs"
)
$ErrorActionPreference = 'Stop'
$racine = Split-Path $PSScriptRoot -Parent
if (-not (Test-Path $Node)) { throw "node.exe introuvable : $Node" }
if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) { throw "Port $Port déjà utilisé : un serveur tourne déjà ?" }
$env:PORT = $Port
if ($Https) {
  if (-not (Test-Path "$Certs\server.crt")) { throw "Certificat absent : lancer d'abord scripts\certificat-local.ps1" }
  $env:TLS_KEY = "$Certs\server.key"; $env:TLS_CERT = "$Certs\server.crt"; $ecran = "http://localhost:$($Port + 1)"
} else { Remove-Item Env:TLS_KEY, Env:TLS_CERT -ErrorAction SilentlyContinue; $ecran = "http://localhost:$Port" }
"Commit lancé : " + (git -C $racine log --oneline -1)
# Ouvre l'écran seulement quand le serveur écoute (sinon Chrome affiche « site inaccessible »).
Start-Job -ArgumentList $ecran { param($u) for ($i = 0; $i -lt 40; $i++) { try { Invoke-WebRequest "$u/api/health" -UseBasicParsing -TimeoutSec 1 | Out-Null; Start-Process $u; return } catch { Start-Sleep -Milliseconds 250 } } } | Out-Null
& $Node "$racine\server.mjs"   # Ctrl+C pour arrêter
