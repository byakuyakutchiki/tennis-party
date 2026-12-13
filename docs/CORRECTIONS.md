# Corrections (recette Claude)

Une ligne par correction : identifiant, constat réel, correction, test de non-régression. Branche `claude/recette-v0.1.0`.

| ID | Constat réel (12/12/2026, PC de Ludovic, Node 22.23.5) | Correction | Test |
|---|---|---|---|
| C1 | L'écran affichait d'abord les adresses Tailscale (100.66.x), VirtualBox (192.168.56.1), puis le Wi-Fi (192.168.1.242), puis WSL : un joueur risque de taper la mauvaise. | `server.mjs` : l'adresse de la route par défaut (socket UDP `connect`, aucun paquet émis) passe en tête ; les autres restent listées. | `tests/recette.test.mjs` C1 |
| C2 | `GET /favicon.ico` → 404, seule erreur de la console Chrome sur `/` et `/controller`. | Réponse 204. | `tests/recette.test.mjs` C2 |

## Recette v0.2.0 (branche `claude/recette-v0.2.0`, base `chatgpt/v0.2.0-raquette` 461f794)

| ID | Constat réel (12/12/2026) | Correction | Test |
|---|---|---|---|
| C3 | Mode tactile : un seul appui sur un bouton de visée fige la raquette sur une des trois positions fixes (y = 55, 270 ou 485, portée ±75), ce qui laisse des zones mortes ; le suivi automatique de la balle est perdu jusqu'à la remise à zéro. Simulation solo de 60 s : **0-7, 14 « hors de portée », 1 seul renvoi**. | `engine.mjs` : seule une pose `motion` fixe la cible de la raquette ; une pose `touch` règle la visée (angle) et garde le suivi automatique. Le test de ChatGPT sur `pose()` passe donc en source `motion`. | `tests/recette-v0.2.0.test.mjs` C3 ; même simulation après correction : **27 renvois, 0 « hors de portée »** |
| C4 | `relativePose` lit beta et gamma (angles d'Euler). Téléphone tenu vertical (beta ≈ 90°), gamma et alpha se confondent (blocage de cardan) : centrage instable. | `motion.js` : `postureOk` ; le centrage n'est accepté que téléphone pointé vers la TV (\|beta\| ≤ 65°), avec une consigne affichée sinon. | C4 (non validé sur téléphone réel) |
| C5 | La TV utilisait `alert()` en cas d'erreur sur « Entraînement solo » : la fenêtre bloque l'écran plein écran. | Message dans la zone d'aide. | C5 |
| C6 | En solo, la 2e manette recevait « Deux joueurs déjà inscrits », ce qui est faux. | « Entraînement solo : une seule manette ». | C6 |
| C7 | En HTTPS, l'écran du PC (`https://localhost`) afficherait une alerte de certificat sur la TV. | En HTTPS, `server.mjs` sert aussi l'écran en HTTP sur 127.0.0.1, au port suivant (8081). Ce port n'est joignable que depuis le PC. | Essai manuel : écoute 127.0.0.1:8444 seulement, `/api/host` renvoie bien `https://192.168.1.242:8443/controller`, aucune erreur dans Chrome |

## Brique Q1 : connexion par QR code (demande de Ludovic du 13/12/2026)

| ID | Besoin | Réalisation | Test |
|---|---|---|---|
| Q1 | Les invités scannent un QR code sur la TV pour connecter leur manette. | **TV :** un QR code est affiché en coin, sur fond blanc, et masqué pendant les échanges. Il pointe vers la première adresse (Wi-Fi réel, C1) suivie de `#pin=…`. Le code est dans le fragment, donc jamais envoyé au serveur. **Manette :** le code est prérempli, puis retiré de la barre d'adresse ; il ne reste que le prénom à saisir. **Bibliothèque :** `public/qrcode.cjs` est qrcode-generator 1.4.4 (Kazuhiko Arase, MIT, en-tête de licence conservé), tirée du registre npm, SHA-256 `18ae399f…1780`. Elle ne fait aucun appel réseau et n'introduit aucune dépendance npm. | `tests/qr.test.mjs` (3 tests). Chrome : QR visible en 1920×1080, aucune erreur JS, code prérempli et adresse nettoyée. **Scan par un vrai téléphone : non testé.** |
| Q2 | Essai réel de Ludovic (13/12) : le QR code chevauche d'autres éléments de l'interface. | Le QR code n'est affiché qu'en phase `waiting`, centré sur le terrain vide ; il est masqué dès que les joueurs sont là. | `tests/qr.test.mjs` Q2 ; capture Chrome en 1920×1080, aucune erreur JS |

## Recette G0 : laboratoire de gestes (branche `claude/recette-g0`, base `chatgpt/g0-gestes` 23eb215)

| ID | Constat | Correction | Test |
|---|---|---|---|
| C8 | Le transfert des captures se faisait uniquement par téléchargement sur le téléphone puis USB : au moins 27 fichiers pour le pilote, source d'erreurs et de pertes. | Bouton « Envoyer au PC ». La route `POST /api/capture` est réservée à un **joueur connecté** (jeton de session) ; la capture est validée par `capture.js`, limitée à 4 Mo et 1000 fichiers, puis écrite sous un nom généré dans `captures/`, que `.gitignore` exclut. Le serveur ne renvoie jamais les captures. Le téléchargement local reste disponible. | `tests/recette-g0.test.mjs` (403, 400, 413, 415, 200, contenu identique, partie inchangée, dossier ignoré par Git) ; essai Chrome HTTPS de bout en bout, rejoindre puis capturer puis envoyer : « Envoyé au PC (484 mesures) » |
| C9 | 13/12 : Ludovic a joué, mais `captures/` est resté vide. Cause démontrée : le jeu (`/controller`) n'enregistrait rien. Seul `/diagnostic` enregistrait, après un démarrage explicite, et l'envoi exigeait un clic. Aucun envoi n'a atteint le serveur actif depuis 10 h 42 ; aucun fichier n'existe ailleurs sur le PC. | **Enregistrement pendant le jeu**, volontaire et visible : bouton « ● Enregistrer pendant le jeu » (raquette activée requise). Les deux flux et les marqueurs de frappe (`envoi`, puis la raison donnée par le serveur) sont découpés en segments de 10 s ; l'étiquette se choisit (jeu libre par défaut, `play`, hors corpus supervisé). Le segment est envoyé puis **relu** par le serveur ; il n'est compté qu'après confirmation. En cas d'échec, il est conservé et renvoyé avec le **même id**, donc sans doublon. Un flux manquant donne « INCOMPLET ». Suivi en direct sur le téléphone (● REC, écrits, complets, en attente, erreur) et sur la TV (« ● CAPTURES PC »). Journal `[capture]` côté serveur. `CAPTURES_DIR` permet de séparer les essais techniques. | `tests/rec.test.mjs` (3 tests) ; essai technique **synthétique** sur un serveur isolé (port 8443, dossier séparé) : 2 segments écrits et relus (625/625 et 126/126), TV « CAPTURES PC : 2 (complètes 2) », marqueurs présents, aucun jeton dans les fichiers, corpus réel intact |

## Recette G1 : raquette fluide (branche `claude/recette-g1`, base `chatgpt/g1-raquette-fluide` 88f5fd1)

| ID | Constat | Correction | Test |
|---|---|---|---|
| C10 | La CI Ubuntu échouait de façon intermittente (88f5fd1, 4b33d91) sur **mon** test C8 : sur un envoi de plus de 4 Mo, le serveur répondait 413 sans lire la suite, et Linux remettait la connexion à zéro (`fetch failed`) au lieu de livrer le 413. | Avant de fermer : 413 avec `Connection: close`, lecture et abandon du reste, puis coupure forcée après 2 s. | C8 relancé 6 fois en local, sans échec ; CI à confirmer |

## Recette G1b : déplacement, caméra V0 et G2 expérimental (branche `claude/recette-g1b`, base `chatgpt/g1b-deplacement` 45921ac)

| ID | Constat | Correction | Test |
|---|---|---|---|
| C11 | Caméra : à la première image où le bassin n'était pas suivi (visibilité < 0,65), la page envoyait aussitôt `lost`, et le serveur passait en assisté. L'image suivante le remettait en caméra. Sur une image perdue sur deux, la cible de la raquette alterne donc entre le corps et l'interception, d'où des à-coups. De plus, le filtre du bassin repartait de zéro à chaque image perdue. | `lost` n'est envoyé qu'après **350 ms** sans suivi, le même délai que le serveur. Le filtre traverse une image perdue ; au-delà de 350 ms, il repart de la mesure. | `tests/recette-g1b.test.mjs` (continuité après une image perdue, reprise après une longue perte) |
| C12 | Calibration caméra sur **une seule image** : le repère dépendait du bruit de l'image prise au déclic, et un joueur encore en mouvement était accepté. | `stableSample` prend la **médiane de la dernière demi-seconde**. Le repère est refusé si le bassin a bougé de plus de 0,02 de la largeur d'image ou s'il a été suivi sur moins de 8 images. L'étape est alors à refaire. | `tests/recette-g1b.test.mjs` (médiane, joueur en mouvement, suivi insuffisant, repère périmé) |
| C13 | Les routes « PC hôte uniquement » (`/api/host`, qui donne le jeton admin, et `/camera`) ne vérifiaient que l'adresse de bouclage. Une page tierce ouverte dans Chrome sur le PC pouvait faire pointer son propre domaine sur 127.0.0.1 (DNS rebinding) et lire le jeton admin. Ce défaut existait avant G1b, mais G1b ajoute des routes qui en dépendent. | En plus de l'adresse de bouclage, l'en-tête `Host` doit être `localhost`, `127.0.0.1` ou `[::1]`. | `tests/recette-g1b.test.mjs` (Host étranger refusé en 403, localhost et 127.0.0.1 acceptés) ; essai Chrome isolé sans régression |
| C14 | MediaPipe 1.2.3 (`vision_bundle.mjs`) crée, sans option pour le désactiver, un **journal d'usage** envoyé en POST à `https://odml.pa.googleapis.com/v1/log`, toutes les 60 s et à l'arrêt de la caméra. Ce sont des statistiques d'usage, pas des images, mais cela reste une requête vers Google, contraire à la règle « aucune requête externe ». Constaté dans le code, puis en essai : l'envoi a été tenté et refusé par la CSP. | La page `/camera` reçoit une **Content-Security-Policy** (`default-src 'self'`, `connect-src 'self'`, `script-src 'self' 'wasm-unsafe-eval'`, `frame-ancestors 'self'`) : elle ne peut joindre que ce serveur. Le code de Google n'est pas modifié. | `tests/recette-g1b.test.mjs` (en-tête présent et sans domaine externe) ; Chrome, caméra simulée, plus de 60 s, puis arrêt : 0 requête externe, 2 blocages CSP relevés vers `odml.pa.googleapis.com` |

## Recette P0 : personnage et caméra (branche `claude/recette-p0`, base `chatgpt/p0-camera` a6721ac)

| ID | Constat | Correction | Test |
|---|---|---|---|
| C15 | Le moteur n'a pas de hauteur de balle : P0 la dessinait **au sol**, et **avant** J1. Au service et au moment de la frappe, elle passait donc derrière les jambes du personnage et disparaissait, alors que la raquette est à hauteur de hanche. Avant le service, elle restait au filet. Constaté sur des captures d'écran de la TV. | Rendu seulement, les règles ne changent pas : la balle est dessinée **à hauteur de raquette** au fond de chaque côté, en arc au-dessus du filet. L'ombre au sol garde la vraie position latérale. Elle est dessinée **devant** J1. Avant le service, elle est dans la main du serveur. | `tests/avatar.test.mjs` (hauteur aux deux fonds et au filet) ; captures d'écran avant et après : balle visible au service et à l'approche du joueur ; 60 FPS |
