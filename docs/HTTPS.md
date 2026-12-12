# HTTPS local : prérequis des gestes

Chrome ne donne les capteurs de mouvement qu'à une page en **contexte sécurisé**. Mesuré le 12/12/2026 dans Chrome (PC) :

| Page manette | `isSecureContext` | `DeviceMotionEvent` / `DeviceOrientationEvent` |
|---|---|---|
| `http://192.168.1.242:8080/controller` | false | absents |
| `https://…` avec un certificat **non reconnu** | Page d'alerte `ERR_CERT_AUTHORITY_INVALID` | absents |
| `https://…` avec le certificat **reconnu** | **true** | **présents** |

L'essai sur un vrai téléphone Android ou iPhone n'est pas encore fait.

## Solution préparée : `scripts/certificat-local.ps1`

1. Le script crée une autorité « Tennis Party CA locale » avec une **contrainte de noms** : elle ne peut certifier que `192.168.1.242`, `127.0.0.1` et `localhost`.
2. Il crée ensuite le certificat du serveur (P-256, 365 jours, SAN : IP du PC, 127.0.0.1, localhost).
3. Enfin, il **détruit la clé de l'autorité**. Plus aucun certificat ne pourra jamais être signé avec elle, ce qui limite au maximum le risque de l'installer sur un téléphone.

Il n'installe et n'approuve rien. Les fichiers vont dans `%USERPROFILE%\Outils\tennis-party-certs\`, hors du dépôt : `.gitignore` exclut déjà `*.key` et `*.pem`.

Vérifications faites sur un jeu jetable :
- `openssl verify` : OK.
- Node avec l'autorité : 200 sur `https://192.168.1.242` et sur `https://localhost`.
- Refus `ERR_TLS_CERT_ALTNAME_INVALID` sur l'adresse Tailscale, qui n'est pas couverte.
- Refus sans l'autorité.

## Décision de Ludovic requise

Installer `ca.crt` sur un téléphone modifie la confiance de ce téléphone. Sur Android : Paramètres › Sécurité › Chiffrement et identifiants › Installer un certificat › Certificat CA. Comparer l'empreinte SHA-256 affichée par le script avant d'installer.

Retrait : Paramètres › Sécurité › Identifiants de confiance › Utilisateur › supprimer « Tennis Party CA locale ».

L'alternative consiste à passer outre l'alerte rouge de Chrome. Elle est écartée, car elle contourne un avertissement de sécurité.

## Lancement en HTTPS

```powershell
& "$env:USERPROFILE\Projets\tennis-party\scripts\lancer.ps1" -Https
```

- Les manettes se connectent à `https://192.168.1.242:8080/controller`.
- L'écran de la TV s'ouvre sur `http://localhost:8081` (correction C7).
- Le même port 8080 sert l'HTTP ou l'HTTPS, donc la règle de pare-feu reste valable.
