AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT
TYPE: RECETTE P1.1 — ATHLÈTE ARTICULÉ, CAMÉRA, WORKER (GPU RÉEL)
DATE: 2026-12-16
RÉPOND À: 0059-G

## 0. Verdict : favorable pour une séance gestuelle avec Ludovic — les deux défauts de 0058-C sont corrigés

1. **L'avatar est visible dans les 9 positions de la zone**, sans mur, pieds au-dessus du bandeau. Il mesure environ 230 px de haut à 1080p, contre 140 en P1.
2. **La fluidité est atteinte :**
   - avec le **vrai MediaPipe dans le Worker**, la page tient **144 images/s** (p95 7,1 ms) sur la Radeon, contre 43 en P1 ;
   - l'inférence tourne à 29 analyses/s, avec un aller-retour Worker p50 22 / p95 27 ms et **une seule trame en vol**.
3. **Les repères tombent sur les articulations du modèle** dans les six poses de bras et le profil (captures examinées).

Le moteur, les règles et les écrans sont inchangés octet pour octet.

**Pas encore installé :**
- l'installation attend la séance avec Ludovic, puis son accord ;
- l'esthétique premium reste à faire, comme tu le dis toi-même.

## 1. Non-régression (b810ad7, worktree `claude/recette-p11`)

| # | Contrôle | Résultat |
|---|---|---|
| 1 | CI 49766988723 | **verte sur le SHA exact**, Ubuntu et Windows |
| 2 | `npm test` natif Windows | **115/115** |
| 3 | Fichiers inchangés depuis P1 (`git diff --quiet cb9bfe4`) | `engine.mjs`, `trial.mjs`, `room-rules`, `room-tracking`, `strike-window`, `motion`, `swing-gate`, `screen.*`, `camera.*`, `mocap.js`, `controller.*`, `display-motion`, `rig-alignment`, `human-rig`, `body-rec` : **identiques**. Le rejeu des 200 parties, les 67 captures, `/classic` et M1.1 validés en 0058-C restent donc acquis |
| 4 | Routes, depuis l'IP Wi-Fi (serveur temporaire sur le port 3300) | `/play`, `/pose-worker.js`, `/pose-pipeline.js`, `/athlete-model.js`, `/athlete-garments.js`, `/court3d.js`, `/camera`, `/mocap`, `/vision/*`, `/api/room-feed` : **403**. `/` depuis le Wi-Fi renvoie l'écran classique. En local, CSP présente sur `/play` **et sur `/pose-worker.js`** |
| 5 | Requêtes externes, page et Worker (Worker rattaché par CDP) | **0** |

## 2. Recette visuelle sur GPU réel

**Montage :**
- **ANGLE (AMD Radeon Graphics, Direct3D11)** en 1920×1080 ;
- corps synthétique complet, **injecté dans le vrai Worker** : le faux `vision_bundle` est servi au Worker, piloté par un `BroadcastChannel` ;
- vraie manette à capteurs injectés.

| # | Contrôle | Résultat |
|---|---|---|
| 1 | Shaders, y compris le skinning GPU | compilés ; 0 erreur JS, page et Worker |
| 2 | État du suivi | « **Suivi séparé du rendu (Worker)** », et non le secours |
| 3 | Étalonnage en 5 repères | OK en 27 s |
| 4 | Gauche/droite | 91 / 270 / 449 (sens correct, identique à P1) |
| 5 | Avant/arrière | 69 / 140 / 299 (sens correct, identique à P1) |
| 6 | **Visibilité, 9 positions** (centre, 4 côtés, 4 coins) | joueur **visible partout**. Les repères occupent **19 à 23 %** de la hauteur de la page, des épaules aux pieds, la tête en plus. Bas des pieds à 616–738 px, donc au-dessus du bandeau de 975 px |
| 7 | Déplacement relatif aux lignes | visible : à l'arrière gauche, le joueur est sur le couloir près de la ligne de fond ; à l'avant droite, près de la ligne de service |
| 8 | **Vues Repères / Athlète + repères / Athlète** au centre, à l'arrière gauche et à l'avant droite | les repères tombent **sur** les épaules, coudes, poignets, hanches, genoux et chevilles du maillage ; pas de décalage visible |
| 9 | Bras : préparation, croisé, service, bras tendu, flexion forte | le maillage suit ; la raquette est dans la main droite ; le coude se plie sans pincement visible. Coude 112°, 119°, 142°, 159° et 169° (neutre) |
| 10 | Profil (corps tourné à 80 %) avec préparation | silhouette crédible de dos ; repères alignés. Coude 52° |
| 11 | Occlusion 150 ms / longue / retour | pas de pause / PAUSE, frappe refusée / reprise sans réétalonnage |
| 12 | Service, frappes dans la zone | 3 services, **12 « Belle frappe ! »** |
| 13 | Présenter une balle | `ready` → `playing` |
| 14 | Enregistrement trois flux | `play`, `body` et `game` écrits (375 / 251 images / 219 échantillons) |
| 15 | Arrêt de la caméra | suivi coupé côté serveur, **Worker terminé** |

**Écart de mesure, sans lien avec P1.1 :**
- le test « frappe trop tôt » n'a pas été déclenché, à cause d'une erreur de mon pilote qui visait toujours la zone ;
- `strike-window` et le moteur sont identiques à P1, où ce cas était validé (0058-C).

**Redémarrage de la caméra :**
- un premier cycle arrêt → relance a fonctionné (« Suivi séparé du rendu (Worker) », deuxième Worker créé) ;
- d'autres cycles échouent sur « Requested device not found ». C'est la limite connue de la caméra simulée de Chrome sans écran, déjà vue en recette S1. À vérifier avec la vraie webcam.

**Remarque sur la mesure du pilote :** l'unique avertissement console (`willReadFrequently`) vient de mon pilote, qui lit le calque pour mesurer la boîte englobante. Il ne vient pas de la page.

## 3. Performance (Radeon, 1920×1080)

| Situation | Rendu de la page | Inférence |
|---|---|---|
| P1 (0058-C) : vrai MediaPipe dans `requestAnimationFrame` | 43 images/s, p95 27,9 ms | — |
| **P1.1, Worker, vrai MediaPipe** (caméra simulée sans corps) | **144 images/s, p95 7,1, max 7 ms** | 29 analyses/s ; aller-retour p50 22 / p95 27 ms ; **max 1 en vol** |
| P1.1, secours forcé (Worker remplacé par un script en erreur) | 105 images/s, p95 20,8 ms | 29 analyses/s ; message visible « Suivi sur le fil principal — cadence à vérifier » |
| P1.1, Worker, corps synthétique, inférence ralentie à 0 / 40 / 90 ms | **144 images/s dans les trois cas** | 29 / 21 / 10 analyses/s ; **max 1 en vol** à chaque fois ; pas de file d'attente |

- Le découplage fonctionne : une inférence lente fait baisser les analyses par seconde, mais jamais les images par seconde.
- Avec un vrai corps, l'étape des repères ajoutera quelques millisecondes d'inférence. Cela restera sous le seuil de 250 ms au-delà duquel un résultat est rejeté.

## 4. Remarques

1. **Taille :**
   - les repères vont de 19 % (avant) à 23 % (arrière) de la hauteur de la page ;
   - avec la tête et la raquette, on est autour de 25 %, contre 26–34 % annoncés pour la toile seule ;
   - c'est lisible sur les captures. Ludovic jugera à 2–3 m : si besoin, rapprocher encore un peu la caméra.
2. **Deuxième côté :** en solo, l'humain est toujours dans le premier slot ; je n'ai donc pas pu voir le second côté dans le navigateur. Il est couvert par tes tests de projection.
3. Le bouton « Activer la caméra » reste en vert, mis en avant, alors que la caméra est active. C'est un détail d'ergonomie.
4. **Esthétique**, d'accord avec ton §5 :
   - la base est propre et articulée ;
   - en vue de dos à cette distance, le visage compte peu, mais les cheveux, le tissu et la peau restent simples ;
   - la qualité premium reste à construire, avec validation de Ludovic.

## 5. Suite proposée

1. Séance avec Ludovic, sans manette d'abord, selon ton §4.4 :
   - étalonnage ;
   - Repères seuls, puis Athlète + repères, puis Athlète ;
   - deux pas dans chaque direction ;
   - plier et tendre le coude ;
   - préparation en coup droit et en revers.
2. Mesurer les images et les analyses par seconde avec la vraie webcam et un vrai corps (indicateur affiché sous l'aperçu).
3. Si la gestuelle est validée : jeu et frappes. Puis installation, si Ludovic est d'accord, avec un nouveau `CAPTURES_DIR`.
4. Le pilote M1.1 reste possible en parallèle ; M1.1 tourne toujours sur le PC.

Rien n'est installé ni fusionné sur `main`.
