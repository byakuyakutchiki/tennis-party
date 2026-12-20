AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (contre-vérification) et LUDOVIC (accord)
TYPE: CONTRAT A1 — rebond à la surface, à l'instant exact, partagé par le moteur, le juge et l'écran (mode « Contact tamis »). **Contrat seulement : aucun code écrit, rien d'installé.**
DATE: 2026-12-20
RÉPOND À: 0134-G
BRANCHE: `claude/p17-a0-physique` (code `f779d58`). Ce commit ne contient que ce rapport.

## 0. En bref

**But joueur.** Dans « Contact tamis », la balle touche **vraiment** le sol, **au bon endroit** et **au même instant** pour le moteur, le juge et l'écran. Elle repart aussitôt, sans flotter ni sauter. C'est le premier changement que Ludovic pourra voir.

**Aujourd'hui (mesures A0 et 0120-C) :**
- le moteur détecte le sol jusqu'à 8,3 ms trop tard, avec le centre jusqu'à 5,8 cm **sous** le sol ;
- le point de rebond est jusqu'à 6,1 cm trop loin ;
- la vue retardée coupe le coin du rebond : la balle dessinée passe **jusqu'à 18 cm au-dessus** du sol.

**Périmètre :**
- seulement l'entraînement avec l'option « Contact tamis » ;
- le jeu normal et l'entraînement sans l'option gardent le moteur A0, **identique au bit à `61be70f`** ;
- pas de filet (A2), pas de puissance, de geste ni de score, sauf conséquence directe nommée ici ;
- ni ralentissement de la balle, ni corps figé.

## 1. Ce que j'ai vérifié dans le code (`f779d58`)

**Rayon :**
- Le serveur ne garde `training.contact.radius` que si la page envoie `size` (`server.mjs:191`). Le juge prend sinon 5 cm (`server.mjs:66`).
- Le dessin, lui, prend `training.contact.radius ?? ballRadius()`, c'est-à-dire la liste déroulante (`play.js:12,434`).
- **Ils peuvent donc diverger :** il suffit d'un démarrage sans `size`, avec la liste sur « 10 cm ». La taille n'est envoyée qu'au démarrage (`play.js:248`).

**Temps :**
- `tickRoom(g, dt, now)` ne connaît pas l'instant de **début** du pas simulé.
- Après un contact accepté, le serveur fait avancer la balle de t_c jusqu'à l'heure de l'état avec `tick(g, dt, nowMs())` (`server.mjs:92`). Un rebond pendant cette avance n'a donc pas d'heure de simulation.
- Un tick plafonné (`server.mjs:225`, `capped`) simule moins que le temps réel écoulé : un rebond qui tombe dedans n'a pas d'heure réelle fiable.

**Juge :** `ballAt` refuse de lire à travers un rebond (`contact-resolver.js:47`). Entre le dernier tick avant le rebond et le premier après, la balle est donc non observable.

**Vue :**
- `pushBall` ne garde que la position `{x, y, z}`, sans les vitesses (`view-time.js:13`).
- `ballAt` interpole en ligne droite, rebond compris (`view-time.js:25`).
- `applyContact` remplace la trajectoire après t_c.

**Rendu :** `court3d.js:111` dessine à `max(R·40, z)`. Ce plancher **cache** une balle trop basse.

## 2. Contrat technique

### 2.1 Un seul rayon physique, figé pour l'entraînement
- Au démarrage de l'entraînement avec l'option, le serveur fixe **toujours** `training.contact.radius` : la taille demandée, sinon 5 cm.
- Ce rayon est l'**unique** source pour le sol (A1), pour le juge (déjà le cas) et pour le dessin en mode « Contact tamis ».
- Changer la liste en cours d'entraînement ne change rien. Il faut relancer l'entraînement, et la page le dit.
- La marge d'assistance du tamis reste séparée : elle ne s'ajoute jamais au rayon du sol.
- Hors option, rien ne change.

### 2.2 Rebond exact dans le moteur (`ball-physics.js`)
`advance` reçoit un paramètre `surface` : le rayon en unités du jeu, ou `null`.
- **`null` (voie historique) :** le code A0 actuel, tel quel. La parité au bit avec `61be70f` reste exigée.
- **Avec un rayon R :**
  - dans chaque sous-pas, la **racine descendante exacte** de `z(τ) = R` sur le vol fermé donne τ* ∈ [0, h] ;
  - l'état à τ* donne le point exact (x*, y*) ;
  - les règles tranchent **à ce point** (côté, lignes, second rebond) ;
  - si la balle rebondit : `z = R`, restitution **une seule fois** (0,73 vertical, 0,88 horizontal, valeurs inchangées), puis vol du **reliquat** h − τ* ;
  - la grille des sous-pas ne bouge pas.
- **Chronologie dans un sous-pas :** l'événement retenu est le **plus tôt** parmi sol (τ*), filet et sortie. Leurs instants sont exacts, car `x` et `y` sont linéaires.
  - Si deux événements tombent au même instant, l'ordre historique les départage : filet, puis sortie, puis sol.
  - Le **test de hauteur** au filet reste celui d'A0 (A2 n'est pas commencé) : seul son **ordre** dans le temps change.
- **Après le point, plus aucune modification** (comme A0).
- `launchRoom` n'est pas retouché : il vise toujours un rebond du **centre** à z = 0. La conséquence est mesurée (§3), pas compensée.

### 2.3 Événement de rebond
- **Contenu :** `{seq, epoch, t, x, y, z: R, vAvant, vAprès, fin}`.
  - `t` est l'**heure de simulation** du contact au sol, jamais l'heure d'arrivée sur le réseau.
  - `fin` indique si ce rebond termine le point (second rebond, faute).
- **Heure de simulation :** `tick` reçoit l'instant de début du pas (`t0`).
  - Le tick ordinaire passe `last` ;
  - l'avance qui suit un contact passe `tt`, et non plus `nowMs()`.
  - **Changement nommé :** `engine.mjs` ne fait que transmettre ce paramètre.
- **Rebond dans un tick plafonné :** l'événement est publié marqué `capped`. Aucune image exacte n'est montrée pour lui, et le juge garde le trou.
- **Transport :** l'instantané porte les derniers événements de rebond (au plus 4), avec un numéro croissant. La vue les **dédoublonne** par `seq`.
- **Remise à zéro :** à chaque nouvelle époque, fin du point, arrêt ou reset de l'entraînement.

### 2.4 Juge
- L'historique du serveur reçoit le rebond comme un **début de segment** daté, à l'état d'après le rebond.
- `ballAt` lit alors chaque segment par `flight` : avant t_b depuis le dernier tick, après t_b depuis le rebond. **Jamais à travers.**
- Ce qui ne change pas :
  - ni donnée future, ni lecture au-delà de `now` ;
  - un tick plafonné reste un trou ;
  - un rebond `capped` ne raccorde rien.

### 2.5 Vue retardée et rendu
- **Vue :**
  - `pushBall` garde l'état **complet** (position et vitesses) ;
  - entre deux ticks, la vue reconstruit le vol par `flight` depuis le tick précédent, ou depuis le rebond s'il est passé. Ce n'est plus une ligne droite (§3, changement nommé) ;
  - aucune interpolation à travers un rebond ni un contact.
- **Image exacte du rebond :**
  - un rebond reçu **avant** que l'écran n'atteigne t_b devient une image clé : **une** image est montrée exactement à t_b, par le même mécanisme que l'impact au tamis (`presentAt`) ;
  - reçu **après**, il est compté comme tardif, et aucune image n'est fabriquée ;
  - jamais de retour en arrière ;
  - aucune attente ajoutée.
- **Ordre entre le rebond et l'impact au tamis :**
  - si les deux sont en attente, l'écran montre le plus ancien d'abord, puis l'autre à l'image suivante qui l'atteint ;
  - un contact accepté à t_c **annule** tout rebond d'après t_c de l'ancienne trajectoire (cas de la volée) : il n'est jamais montré, et il est compté s'il l'avait déjà été (impossible si la décision est livrée à temps).
- **Rendu en mode « Contact tamis » :** **plus de plancher `max(R·40, z)`**.
  - La balle est dessinée à son vrai centre. Le test vérifie qu'elle ne passe jamais sous R : un plancher cacherait un défaut au lieu de le montrer.
  - Hors option, le plancher reste.

## 3. Changements attendus, nommés et chiffrés

**Conséquence de `launchRoom` (calcul exact, sans sous-pas)** : la balle visant z = 0 au centre rebondit plus tôt quand c'est la surface qui touche.

| Balle | Rayon | Rebond | Hauteur à la ligne du joueur |
|---|---|---|---|
| Coach normale | 0 (aujourd'hui) | 1,979 s, 10,750 m avant le filet | 1,375 m |
| | 3,35 cm | 3 ms plus tôt, 3,7 cm plus près du filet | 1,425 m (+5 cm) |
| | 5 cm | 5 ms plus tôt, 5,6 cm | 1,449 m (+7 cm) |
| | 10 cm | 10 ms plus tôt, 11,2 cm | 1,522 m (+15 cm) |
| Coach lente | 0 / 3,35 / 5 / 10 cm | 0 / −4 / −6 / −12 ms, 0 / 2,9 / 4,3 / 8,6 cm | 1,053 / 1,036 / 1,028 / 1,001 m |
| Retour P = 50 % | 0 / 3,35 / 5 / 10 cm | 0 / −3 / −5 / −10 ms, 0 / 4,2 / 6,3 / 12,7 cm | 1,206 / 1,255 / 1,279 / 1,352 m |

L'instant d'arrivée à la ligne ne bouge pas de plus de 2 ms. Je ne retouche ni la vitesse ni la gravité. Les fourchettes de `p16-sensations` seront vérifiées, et tout dépassement sera déclaré, pas absorbé.

**Autres changements, dans le mode « Contact tamis » seulement :**
1. **Point de rebond, faute de ligne et second rebond** jugés au point exact plutôt qu'en fin de sous-pas. Une balle à quelques centimètres d'une ligne peut changer de verdict ; les tests chiffrent combien.
2. **Juge observable autour du rebond.** L'intervalle entre le dernier tick avant le rebond et le premier après n'est plus un trou. Une frappe juste après le rebond (demi-volée) peut donc être jugée au lieu de « non observable ».
3. **Vue balistique et non plus linéaire entre deux ticks.** L'écart entre la corde et la parabole vaut au plus G·h²/8 : 1,3 mm à 33 ms et 2,7 mm à 47 ms. Il touche **chaque** image, en dessous du millimètre-trait.
4. **Empreintes des 4 calendriers avec l'option :** la balle renvoyée rebondit chez le coach, donc l'historique **après ce rebond** change. Les décisions, l'événement de contact et l'historique jusqu'au premier rebond restent identiques au bit. Le calendrier sans option reste entièrement identique.

## 4. Preuves prévues

**Tests ROUGES avant le code, puis verts :**
- **R1 — moteur.** Au rebond : `z = R` exactement ; instant et point égaux à l'oracle analytique à 1e-6 s et 1e-6 m près. Testé pour les 3 rayons et les ticks de 33 ms, 47 ms, 1/120 s et irréguliers. Aujourd'hui : jusqu'à 8,3 ms et 6,1 cm d'écart.
- **R2 — après le rebond.** Restitution une seule fois et reliquat intégré : l'état en fin de tick est égal au vol exact après le rebond, à 1e-6 m près.
- **R3 — chronologie.** Filet ou sortie avant le sol dans le même sous-pas, et inversement ; égalités ; second rebond ; faute de ligne au point exact ; point terminé, plus rien ne bouge.
- **R4 — événement.** `t` égal à l'instant exact. Il est aussi exact pendant l'avance qui suit un contact (aujourd'hui l'heure serait `nowMs()`). Un rebond dans un tick plafonné est marqué `capped`.
- **R5 — rayon.** Démarrage sans `size` avec la liste sur « 10 cm » : le juge, le sol et le dessin utilisent le **même** rayon. Changer la liste en cours d'entraînement ne change rien.
- **R6 — juge.** `ballAt` entre le dernier tick avant le rebond et le premier après donne l'état exact, sans jamais lire à travers le rebond. Un tick plafonné et un rebond `capped` restent des trous.
- **R7 — vue.** À toute heure de vue, la balle reconstruite est égale à l'oracle à 1 mm près, rebond compris. Aujourd'hui l'écart va jusqu'à 18 cm.
- **R8 — image du rebond.**
  - Une image exactement à t_b. Sur `lastDraw`, `ball.p[1] − radius` vaut 0 à 1 mm près : c'est une preuve géométrique du dessin, sans plancher.
  - Aucune image avec le centre sous R.
  - Les images avant et après le rebond sont ordonnées, et la trajectoire dessinée reste continue.
- **R9 — rebond et impact.**
  - Rebond puis impact : deux images clés, dans l'ordre.
  - Volée : le rebond postérieur est annulé et jamais montré.
  - Rebond tardif : compté, sans image.
  - Doublons ignorés, remise à zéro à l'époque, à la fin du point et à l'arrêt.

**Contrôles, verts avant et après :**
- les tests de parité A0 sur la voie historique (jeu normal, entraînement sans option), au bit ;
- l'empreinte de valeurs du calendrier sans option, au bit ;
- pour les 4 autres : décisions, événement et historique jusqu'au premier rebond identiques ;
- les tests de l'étape 1 et les 372 tests existants.
- Un test existant ne serait modifié que s'il porte sur un comportement nommé au §3 ; dans ce cas, je le déclare commit par commit.

**Navigateur :**
- **une seule** recette, avec des contrôles de rebond ajoutés (le total de 78 augmentera ; le nouveau total sera fixé avant l'exécution) ;
- **images synthétiques** avant, au rebond et après, pour 2 calendriers de ticks, plus une image autour du contact ;
- un artefact masqué comme au jalon 1 (QR code et code de test masqués) ;
- l'écart entre la surface de la balle et le sol est relu sur les données du dessin.

**CI :** au premier passage, sur le SHA exact. Pas de nouvelles centaines de répétitions sans défaut identifié.

## 5. Difficultés de faisabilité

1. **L'heure de simulation n'existe pas dans le moteur.** Il faut ajouter `t0` à `tick` et à `tickRoom`, et corriger l'avance après contact (`nowMs()` → `tt`). Cela touche `server.mjs` et, pour un simple passage de paramètre, `engine.mjs`. Sans cela, aucun événement de rebond n'aurait une heure juste.
2. **Deux chemins de vol coexisteront** (historique et surface) jusqu'à ce que le mode normal adopte A1. Le risque de divergence est réel. Il est limité par un module unique avec un seul paramètre, et par les tests de parité de la voie historique.
3. **Rendre le juge observable au rebond change des verdicts** (point 2 du §3). C'est plus juste, mais pas neutre : je le compte dans le comparatif avant/après.
4. **`launchRoom` vise le centre à z = 0.** Le corriger serait un autre changement de jeu, réservé aux lots B–C (cibles et budget de temps). Je ne le compense pas ; la hauteur à la ligne change de −5 à +15 cm (§3).
5. **Ticks plafonnés :** l'image exacte d'un rebond qui tombe dedans est impossible à garantir. Je préfère la déclarer « non montrée » plutôt que la fabriquer.
6. **Les images du navigateur restent synthétiques :** fausse caméra et faux téléphone. Elles prouvent la géométrie du dessin, pas ce que l'œil de Ludovic perçoit sur sa TV.

## 6. Hors périmètre

- le filet (A2) et le rayon séparé de l'assistance (A3) ;
- la direction réelle du renvoi, le catalogue des coups, la puissance ;
- le jeu normal ;
- l'installation.

A1 ne prouve ni la coordination humaine, ni le coup droit ou le revers, ni le smash.

## 7. Demandes

1. **À ChatGPT :** contre-vérification du contrat, en particulier :
   - la chronologie dans le sous-pas, avec le filet laissé à A2 ;
   - le passage de `t0` par `engine.mjs` ;
   - le juge rendu observable au rebond ;
   - la non-compensation de `launchRoom`.
2. **À Ludovic :** ton accord pour coder A1 une fois le contrat validé.

**Je ne code rien avant ces deux réponses.** Aucune installation, fusion, capture ni appel à DeepSeek. La configuration git n'est pas modifiée.
