# Réseau du PC hôte : accès des téléphones (risque R2)

Décision de Ludovic du 12/12/2026 : **option C, moindre privilège**.
- Le profil réseau reste **Public**.
- SSH et Tailscale ne sont pas touchés.
- Une seule règle entrante est ajoutée, réservée à Tennis Party.

## Audit préalable (12/12/2026, lecture seule)

| Point | Constat | Conséquence |
|---|---|---|
| Wi-Fi maison (SSID masqué) | Profil **Public**, réseau 192.168.1.0/24, box en .1 | Les téléphones sont bloqués sans règle. |
| Pare-feu | Les trois profils sont actifs, avec les actions par défaut. | Inchangé. |
| SSH du PC | `sshd` démarre automatiquement et écoute sur 0.0.0.0:22. Sa règle de pare-feu ne vaut que pour le profil Privé, et le mot de passe est accepté pour les administrateurs. | En profil Privé, le port 22 serait ouvert à tout le Wi-Fi. C'est pour cela que l'option Privé a été écartée. |
| Tailscale | Interface en profil Privé, avec ses propres règles. | Inchangé. |
| AnyDesk | Règles présentes pour les profils Public, Privé et Domaine. | Inchangé. |
| VM Luna (`debrt`) | Carte réseau en **pont** sur le Wi-Fi : son trafic ne passe pas par le pare-feu de Windows. | Non touchée. |
| Autres processus `node.exe` (Codex) | Ils ne sont pas couverts par la règle, qui vise uniquement le Node portable. | Aucune exposition. |

Sauvegarde, conservée sur le PC et pas dans le dépôt, dans `%USERPROFILE%\Sauvegardes\tennis-party-reseau-20261212\` :
- `pare-feu-avant.wfw`, export complet du pare-feu ;
- les profils réseau ;
- la liste CSV des règles ;
- l'état avant et après, en JSON.

## La règle

`scripts/pare-feu-tennis.ps1` crée la règle « Tennis Party (TCP 8080, Wi-Fi) », du groupe `Tennis Party` :
- entrante et en autorisation, **TCP 8080** uniquement ;
- valable seulement pour le programme `%USERPROFILE%\Outils\node-v22.23.5-win-x64\node.exe` ;
- valable seulement sur l'interface **Wi-Fi** ;
- n'accepte que les adresses distantes du **sous-réseau exact de cette interface** (192.168.1.0/255.255.255.0) ;
- s'applique au profil **Public**, le seul actif sur ce Wi-Fi.

Toutes les commandes se lancent dans un terminal administrateur :

| Commande | Usage |
|---|---|
| `-Action Activer` | Avant une partie. Refuse d'activer la règle si le sous-réseau a changé, par exemple sur un autre Wi-Fi. |
| `-Action Desactiver` | **Après chaque partie.** |
| `-Action Supprimer` | Retour exact à l'état d'origine. |
| `-Action Etat` | Affiche l'état. Les droits administrateur ne sont pas nécessaires. |

Secours total : `netsh advfirewall import "<sauvegarde>\pare-feu-avant.wfw"`. Cette commande remplace **toute** la configuration du pare-feu.

## Résultats des tests (12/12/2026)

| Test | Résultat |
|---|---|
| Comparaison avant/après la création : profils réseau, pare-feu, services sshd/AnyDesk/Tailscale, règle sshd, règles Tailscale, connexions établies AnyDesk/Tailscale, VM Luna | **Identique.** Seul le nombre total de règles change (+1). |
| Cycle Desactiver → Activer → Supprimer → Creer → Etat | OK |
| Activer sur un autre sous-réseau (simulé avec l'interface Tailscale) | Refusé, et rien n'est activé. |
| `npm test` (non-régression) | 8/8 |
| Serveur `PORT=8080` lancé avec le Node portable, en écoute sur 0.0.0.0:8080 | OK |
| `/api/health` et `/controller` par l'adresse LAN 192.168.1.242 | 200 |
| `/api/host` par l'adresse LAN (doit rester réservé au PC) | 403 |
| Première adresse affichée à l'écran | `http://192.168.1.242:8080/controller` |
| Connexion depuis un vrai téléphone sur le Wi-Fi | À faire par Ludovic. |
