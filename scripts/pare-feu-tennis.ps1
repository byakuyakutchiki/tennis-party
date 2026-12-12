# Règle de pare-feu Tennis Party (option C, moindre privilège). Profil réseau inchangé (Public), SSH et Tailscale non touchés.
# Règle : entrant, TCP $Port, programme node.exe indiqué, interface $Interface, sous-réseau exact de cette interface, profil Public.
# Usage (terminal administrateur) :
#   .\pare-feu-tennis.ps1 -Action Creer       # crée la règle, activée
#   .\pare-feu-tennis.ps1 -Action Desactiver  # après la partie
#   .\pare-feu-tennis.ps1 -Action Activer     # avant la partie suivante (vérifie que le sous-réseau n'a pas changé)
#   .\pare-feu-tennis.ps1 -Action Supprimer   # retour exact à l'état d'origine
#   .\pare-feu-tennis.ps1 -Action Etat
param(
  [Parameter(Mandatory)][ValidateSet('Creer', 'Activer', 'Desactiver', 'Supprimer', 'Etat')][string]$Action,
  [int]$Port = 8080,
  [string]$Interface = 'Wi-Fi',
  [string]$Node = "$env:USERPROFILE\Outils\node-v22.23.5-win-x64\node.exe"
)
$ErrorActionPreference = 'Stop'
$Groupe = 'Tennis Party'
if ($Action -ne 'Etat' -and -not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Terminal administrateur requis' }

function Get-SousReseau {
  $ip = Get-NetIPAddress -InterfaceAlias $Interface -AddressFamily IPv4 | Where-Object PrefixOrigin -ne 'WellKnown' | Select-Object -First 1
  if (-not $ip) { throw "Pas d'adresse IPv4 sur $Interface" }
  $masque = [uint32]([math]::Pow(2, 32) - [math]::Pow(2, 32 - $ip.PrefixLength))
  $o = ([IPAddress]$ip.IPAddress).GetAddressBytes(); [array]::Reverse($o)
  $reseau = [BitConverter]::GetBytes([BitConverter]::ToUInt32($o, 0) -band $masque); [array]::Reverse($reseau)
  $m = [BitConverter]::GetBytes($masque); [array]::Reverse($m)
  "$([IPAddress]::new($reseau))/$([IPAddress]::new($m))"  # même notation que celle stockée par Windows (192.168.1.0/255.255.255.0)
}
$regle = Get-NetFirewallRule -Group $Groupe -ErrorAction SilentlyContinue

switch ($Action) {
  'Creer' {
    if ($regle) { throw 'Règle déjà présente (utiliser Activer, ou Supprimer puis Creer)' }
    if (-not (Test-Path $Node)) { throw "node.exe introuvable : $Node" }
    New-NetFirewallRule -DisplayName "Tennis Party (TCP $Port, $Interface)" -Group $Groupe -Direction Inbound -Action Allow -Protocol TCP `
      -LocalPort $Port -Program $Node -InterfaceAlias $Interface -RemoteAddress (Get-SousReseau) -Profile Public | Out-Null
  }
  'Activer' {
    if (-not $regle) { throw 'Règle absente : utiliser Creer' }
    $actuel = Get-SousReseau; $prevu = ($regle | Get-NetFirewallAddressFilter).RemoteAddress
    if ($prevu -notcontains $actuel) { throw "Sous-réseau changé ($prevu -> $actuel) : pas le Wi-Fi de la maison ? Rien n'est activé." }
    $regle | Enable-NetFirewallRule
  }
  'Desactiver' { if ($regle) { $regle | Disable-NetFirewallRule } }
  'Supprimer' { if ($regle) { $regle | Remove-NetFirewallRule } }
}

$r = Get-NetFirewallRule -Group $Groupe -ErrorAction SilentlyContinue
if (-not $r) { 'Aucune règle Tennis Party' } else {
  [pscustomobject]@{
    Regle = $r.DisplayName; Activee = $r.Enabled; Profil = $r.Profile; Action = $r.Action
    Port = ($r | Get-NetFirewallPortFilter).LocalPort; Interface = ($r | Get-NetFirewallInterfaceFilter).InterfaceAlias
    Distant = ($r | Get-NetFirewallAddressFilter).RemoteAddress; Programme = ($r | Get-NetFirewallApplicationFilter).Program
  } | Format-List
}
"Profil $Interface : " + (Get-NetConnectionProfile -InterfaceAlias $Interface).NetworkCategory
