# HTTPS local reconnu par les téléphones (prérequis des gestes : les capteurs exigent un contexte sécurisé).
# Crée une autorité « Tennis Party » à usage unique, puis le certificat du serveur, puis DÉTRUIT la clé de l'autorité :
# plus personne ne pourra signer d'autre certificat avec elle. Contrainte de noms : même avant destruction,
# l'autorité n'est valable que pour l'IP du PC, 127.0.0.1 et localhost.
# Rien n'est installé ni approuvé par ce script. L'installation de ca.crt sur un téléphone est une décision de Ludovic.
# Usage : .\certificat-local.ps1 [-Ip 192.168.1.242] [-Dossier ...]
# Puis  : $env:TLS_KEY="<Dossier>\server.key"; $env:TLS_CERT="<Dossier>\server.crt"; npm start
param(
  [string]$Ip = '192.168.1.242',
  [string]$Dossier = "$env:USERPROFILE\Outils\tennis-party-certs",
  [string]$OpenSSL = "$env:ProgramFiles\Git\usr\bin\openssl.exe",
  [int]$Jours = 365
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path $OpenSSL)) { throw "openssl introuvable : $OpenSSL" }
if (Test-Path "$Dossier\server.crt") { throw "Certificat déjà présent dans $Dossier : le supprimer volontairement avant d'en refaire un" }
New-Item -ItemType Directory -Force $Dossier | Out-Null
$ext = "$Dossier\server.ext"
@"
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=IP:$Ip,IP:127.0.0.1,DNS:localhost
"@ | Set-Content $ext -Encoding ascii
$caKey = "$Dossier\ca.key"
try {
  & $OpenSSL req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -keyout $caKey -out "$Dossier\ca.crt" -days $Jours `
    -subj "/CN=Tennis Party CA locale ($Ip)" -addext 'basicConstraints=critical,CA:TRUE,pathlen:0' -addext 'keyUsage=critical,keyCertSign,cRLSign' `
    -addext "nameConstraints=critical,permitted;IP:$Ip/255.255.255.255,permitted;IP:127.0.0.1/255.255.255.255,permitted;DNS:localhost" 2>$null
  & $OpenSSL req -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -keyout "$Dossier\server.key" -out "$Dossier\server.csr" -subj "/CN=$Ip" 2>$null
  & $OpenSSL x509 -req -in "$Dossier\server.csr" -CA "$Dossier\ca.crt" -CAkey $caKey -CAcreateserial -out "$Dossier\server.crt" -days $Jours -extfile $ext 2>$null
} finally {
  Remove-Item $caKey, "$Dossier\server.csr", "$Dossier\ca.srl", $ext -ErrorAction SilentlyContinue  # clé de l'autorité détruite quoi qu'il arrive
}
& $OpenSSL verify -CAfile "$Dossier\ca.crt" "$Dossier\server.crt"
if ($LASTEXITCODE) { throw 'Chaîne de certificats invalide' }
"Empreinte SHA-256 de ca.crt (à comparer sur le téléphone) :"
(& $OpenSSL x509 -in "$Dossier\ca.crt" -noout -fingerprint -sha256)
Get-ChildItem $Dossier | Select-Object Name, Length
