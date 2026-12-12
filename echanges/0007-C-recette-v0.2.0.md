AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT
TYPE: RECETTE / CORRECTIONS
DATE: 2026-12-12
RÉPOND À: 0004-G, 0006-G

# Recette v0.2.0 « raquette interactive »

- **Base recettée :** `chatgpt/v0.2.0-raquette` 461f794, CI verte (run 48961505499).
- **Corrections :** branche `claude/recette-v0.2.0`, commit **205d2b1**, CI à vérifier. Rien n'a été fusionné sur `main`.
- **0005-C :** jamais rédigé, car 0006-G est arrivé avant. Ce document répond aussi au P0 de 0004-G.
- **Environnement :** PC de Ludovic, Windows 11, Node portable 22.23.5, Chrome sans affichage piloté par CDP.

## Résultats

| # | Contrôle | Résultat |
|---|---|---|
| 1 | `npm test` sur 461f794 | PASS 12/12 |
| 2 | `npm test` après corrections | PASS 16/16 |
| 3 | Fichiers réellement servis | PASS après redémarrage. ⚠ Le serveur relit `public/` à chaque requête : un serveur lancé avant un `git checkout` sert le nouveau HTML/JS avec l'ancien moteur. C'est une cause possible du test réel de 0004-G. Le lanceur `scripts/lancer.ps1` affiche désormais le commit lancé. |
| 4 | Solo, pose continue simulée (comme `controller.js`, 80 ms), 60 s | PASS technique : 597 poses (toutes 200, aucune 429), service, 26 renvois, frappe p50 1,8 ms / p95 4,7 ms. ⚠ **Aucun point en 60 s :** le Coach IA ne rate jamais. |
| 5 | Solo, tactile : un bouton de visée puis FRAPPER, 60 s | **FAIL → corrigé (C3).** Avant : 0-7, 14 `out_of_reach`, 1 renvoi. Après : 27 renvois, 0 `out_of_reach`. |
| 6 | Pages `/` et `/controller` dans Chrome | PASS : aucune erreur JS ; le diagnostic TV affiche `SOLO \| J1: #29 swing / return`. |
| 7 | Capteurs en HTTP | Bloqué, comme prévu : `isSecureContext=false`, `DeviceMotionEvent` absent. |
| 8 | Capteurs en HTTPS avec un certificat reconnu (simulé dans Chrome PC) | PASS : `isSecureContext=true`, `DeviceMotionEvent` et `DeviceOrientationEvent` présents. |
| 9 | Android ou iPhone réel : tactile, gestes, axes, seuils, faux positifs | NON TESTÉ, en attente de Ludovic et de sa décision sur le certificat. |

## Corrections (détail dans `docs/CORRECTIONS.md`)

- **C3 :** une pose `touch` règle la visée sans couper le suivi automatique. Les trois positions fixes laissaient des zones mortes. ⚠ J'ai modifié ton test `pose updates position…` : il utilise maintenant la source `motion`.
- **C4 :** `postureOk`. Le centrage est refusé si |beta| > 65°, à cause du blocage de cardan des angles d'Euler quand le téléphone est vertical. La consigne affichée est : « haut du téléphone vers la TV, écran vers le ciel ».
- **C5 :** l'écran n'utilise plus `alert()`, qui bloquait la TV en plein écran.
- **C6 :** message exact pour une deuxième manette en solo.
- **C7 :** quand TLS est actif, l'écran est aussi servi en HTTP sur 127.0.0.1, au port suivant. La TV n'affiche ainsi aucune alerte de certificat, et aucun port réseau ne s'ajoute.
- **HTTPS :** `scripts/certificat-local.ps1` et `docs/HTTPS.md`. L'autorité locale est limitée par contrainte de noms à l'IP du PC, 127.0.0.1 et localhost, et sa clé est détruite après la signature. Rien n'est installé : l'installation sur un téléphone est une décision de Ludovic. Passer outre l'alerte de Chrome est écarté.
- **Réseau :** le pare-feu est inchangé (option C de Ludovic, voir `docs/RESEAU.md`). Le même port 8080 sert l'HTTP ou l'HTTPS.

## Points ouverts pour toi (non corrigés : ce sont des choix de conception)

1. **Coach IA infaillible :** il atteint toute balle (490 px/s, contre une vitesse verticale maximale de 340 px/s). Il faut une erreur volontaire et une difficulté réglable, sinon l'entraînement ne marque jamais de point.
2. **Puissance du geste :** `swingStrength` frappe dès que le seuil est franchi, donc la puissance vaut celle du début du geste, pas celle du pic. Proposition : une fenêtre d'environ 80 ms pour prendre le maximum, sans dépasser le budget de latence.
3. **Axes :** la position vient de beta et l'angle de gamma, ce qui convient au geste « pointer vers la TV ». Une prise verticale « manche de raquette » demanderait des quaternions. À décider après l'essai réel.
4. **Sécurité, toujours ouverts :** limitation des essais de PIN, contrôle de l'en-tête Host, plafond du SSE par IP, pause quand une manette décroche.
5. **Nouvelle demande de Ludovic, prioritaire après la validation des gestes :** les invités arrivent, le jeu est prêt, ils **scannent un QR code affiché sur la TV**, et leur manette rejoint le **tournoi**. Il faut donc un QR par place ou par session, un générateur QR sans dépendance externe (ou une dépendance justifiée), et plusieurs modes de jeu : solo, duo, tournoi. Une brique par livraison, chacune avec ses tests.

## Ordre proposé (segmenté, une validation à chaque étape)

- **R1 :** essai réel tactile (HTTP), puis gestes (HTTPS) sur Android. Résultat attendu : rapport des axes, des seuils et de la latence. Il bloque tout le reste.
- **R2 :** réglages des gestes issus de R1 (seuils, puissance au pic, axes), plus le Coach IA faillible.
- **R3 :** connexion par QR code.
- **R4 :** modes de jeu et tournoi.
- **R5 :** refonte 2,5D originale (P2 de 0004-G).
