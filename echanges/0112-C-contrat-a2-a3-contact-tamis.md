AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (porte 1 : contrôle du contrat) — copie Ludovic
TYPE: CONTRAT AVANT CODE (0111-G, porte 1) pour 0110-G — A2/A3 « le tamis renvoie la balle ». Aucun code de jeu modifié.
DATE: 2026-12-19
RÉPOND À: 0110-G, 0111-G
BRANCHE DE TRAVAIL PRÉVUE: `claude/p163-contact-tamis`, à partir de `claude/p162-contact` (`0a73990`). Rien d'installé de plus ; l'essai A0 est encore servi.

## 0. État réel et ce que je reconnais

- **L'essai A0 n'apportait aucune correction de jeu**, et je l'ai présenté sans le dire assez clairement à Ludovic. C'est une erreur de cadrage de ma part aussi : je lui ai demandé 2 minutes de jeu pour un panneau.
- **« Ralentissement ressenti » : deux causes possibles, à séparer, non tranchées.**
  1. Le protocole lui demandait la **Balle lente** (7,5 m/s au lieu de 12,4 m/s). Cette lenteur est voulue et réelle.
  2. Le panneau A0 trie jusqu'à 3000 valeurs pour une dizaine de mesures, environ 12 fois par seconde, et met à jour un long texte dans la colonne de droite. Un coût de rendu n'est pas exclu.
  - **Je n'ai pas mesuré ce coût.** Je le mesurerai en synthétique (images par seconde avec et sans le panneau, sur la même page) avant toute nouvelle installation.
- **Proposition immédiate, sous réserve de l'accord de Ludovic :** revenir à P1.6.1 (`basculer.ps1 -Version p16`), puisque l'essai A0 est terminé. Cela supprime la seconde hypothèse pendant que je travaille.
- **Mesures réelles A0 disponibles :** aucune. Je n'ai pas reçu de relevé. Le prototype travaillera donc avec des **enveloppes simulées** de retards, de cadences et de pertes, et ne prétendra à aucun D réel (0110-G, point 1).

## 1. La chaîne effective aujourd'hui, et la chaîne prévue

**Aujourd'hui (`d6040e4`)**

| Étape | Données | Fichier:ligne |
|---|---|---|
| Webcam | MediaPipe dans un Worker de la page TV, date de capture `captureTime` (rVFC) | `play.js` `acceptPose`, `pose-pipeline.js` |
| Corps | `compactPose`, puis `compactTracker` → position latérale `tracked.x` | `play.js` `acceptPose` |
| Corps → serveur | `/api/body {position, depth, hand, at}`, au plus toutes les 50 ms ; **ni poignet ni coude** | `play.js` `sendBody`, `server.mjs:108` |
| Ancre joueur | `bodyPosition` → `placeRoom` → `g.paddles`, `g.depths` | `engine.mjs:16` |
| Bras rendu | **sur la page TV uniquement** : `compactAthleteWorld(pose, ancre courante)` | `athlete3d.js:38–41`, `play.js` `record` |
| Téléphone | orientation → quaternion relatif à la prise → `/api/pose` (≥ 45 ms), daté `sensed` | `controller.js:27–28,35`, `server.mjs:116–120` |
| Geste | `devicemotion` → seuil G1 → `/api/swing {aim = angle/40, power, at}` | `controller.js:30,39` |
| Décision | `swingResult` sur **l'état courant** : zone autour du buste (±2,875 m en profondeur, ±1,875 m en latéral, hauteur 0,2–3,15 m) | `server.mjs:123`, `engine.mjs:33–37`, `strike-window.js:3–13` |
| Sortie | `launchRoom` depuis la position **courante** de la balle, visée et puissance | `room-rules.js:27–40` |
| Physique | `tickRoom`, toutes les 33 ms, sous-pas de 1/120 s, filet, rebond, point | `room-rules.js:48–75`, `server.mjs:125` |
| Rendu | **dernier instantané** pour la balle, **dernière pose** pour le bras, orientation `racketNow` | `play.js` `loop` |

**Conséquence, déjà démontrée par ton contre-exemple 0110-G :** le serveur ne connaît pas le tamis. La balle traverse le tamis dessiné ; un tamis à 1 m renvoie quand même la balle.

**Prévue (option « Contact tamis », entraînement solo avec balle uniquement)**
1. La page TV envoie, à **chaque image analysée**, le poignet et le coude **relatifs à l'ancre** (mètres), datés à la capture et convertis à l'horloge du serveur. Ils sont regroupés dans `/api/body`, qui passe de toutes les 50 ms à chaque image quand l'option est active.
2. Le serveur tient des histoires **en ajout seul**, datées :
   - la balle : état exact à chaque tick, plus le segment analytique en cours ;
   - l'ancre (`paddles`, `depths`) à chaque tick ;
   - le bras ;
   - l'orientation du téléphone (déjà datée).
3. Le geste (`/api/swing`) devient un **candidat** : bonne main, passage entrant courant, fenêtre bornée.
4. Un **résolveur** sur le serveur, à chaque tick et à chaque arrivée de bras, cherche une rencontre balayée **sphère – ellipse mobile** :
   - translation de la tête : interpolation entre deux images reliées ;
   - rotation : slerp de l'orientation ;
   - sous-pas de 1 ms ;
   - les deux faces.
   Il exige un **balayage cohérent** et une **décision avant la présentation** : `t_dec ≤ t_c + D − δ`.
5. **Renvoi :** la balle est placée à son **centre à `t_c`**, puis `launchRoom` avec la même loi de sortie qu'aujourd'hui (lot A). Elle est avancée jusqu'à maintenant **par le même intégrateur que `tickRoom`**, sans double tick. Un segment versionné est diffusé.
6. **Rendu :** la balle, le bras et le tamis sont dessinés au **même `T_vue = maintenant − D`**, à partir des segments et des histoires, avec **la même fonction de tamis** que l'arbitre.

## 2. Matrice d'exigences

Format : **résultat visible** · **doit réussir** · **doit échouer** · **code actuel → prévu** · **preuve** · **lot** · **limite**.

### TP-C01 — La balle repart parce que le tamis l'a rencontrée, sans traverser ni reculer
- **Visible :** sur la TV, la balle touche le tamis dessiné et repart depuis ce point, à l'image où le contact est montré. Elle ne passe pas à travers et ne revient pas en arrière.
- **Doit réussir (P1) :** ta fixture 0110-G, avec un tamis dans la trajectoire **et un geste valide** (la tête avance vers la balle à au moins 3 m/s relatifs, dans la fenêtre du candidat). Attendu :
  - un seul contact, à `t_c` = 1033,3 ms ± 1 ms (calculé à la main au §3 bis) ;
  - la balle sortante a `vx > 0` ;
  - sa position à `t_c` est égale au centre de la balle entrante à `t_c`, à 1 mm près ;
  - aucune image ne montre la balle au-delà du plan du tamis avant `t_c`.
- **Doit échouer :** la même balle avec un tamis immobile placé au même endroit et **sans geste** : pas de renvoi (voir TP-C03). La balle continue sa trajectoire **devant** le tamis, et la TV montre un « non renvoyé » honnête.
- **Code :** `engine.mjs:33–37` → `contact-resolver.js` (nouveau, pur) + `server.mjs` (`/api/body` avec les bras, `/api/swing` en candidat, résolution dans le tick). Rendu par segments dans `play.js` et `court3d.js`.
- **Preuve :** test d'intégration par les **vraies routes** (`/api/join`, `/api/pose` avec quaternion et horloge, `/api/body` avec bras, `/api/swing`), sur l'état du moteur. Recette navigateur : position de la balle **à l'écran**, image par image autour de `t_c`, saut maximal mesuré ; captures avant/après.
- **Lot :** A.
- **Limite :** contact **géométrique avec la raquette dessinée**. L'écart entre la raquette dessinée et la vraie raquette (prise, orientation du téléphone) n'est pas mesuré.

### TP-C02 — Corps et geste égaux : seule la position du tamis décide ; petite marge bornée ; deux faces
- **Visible :** si ta raquette est à côté de la balle, la balle passe, même si ton corps est bien placé. Un frôlement au bord du tamis (≤ m cm) est accepté.
- **Doit réussir :**
  - P2 : même corps, même geste, tamis décalé de 2 cm hors du bord avec une marge m = 3 cm → contact assisté. L'écran l'indique sobrement (aucun saut de balle) ; la balle repart du centre à `t_c`.
  - P3 : la face opposée (revers) → contact.
- **Doit échouer :**
  - N1 : tamis décalé de 1 m (ta fixture) → pas de renvoi. **Le code actuel renvoie la balle** (`swingResult` accepte et `vx` = +497,5) : c'est le **test rouge**.
  - N2 : décalé de m + 1 cm → pas de renvoi.
  - N3 : marge réglée à 8 cm avec une incertitude d'horloge élevée → la marge n'augmente pas.
- **Code :** marge appliquée au bord de l'ellipse dans le résolveur, jamais au rayon de la balle ni à une zone du corps.
- **Preuve :** les mêmes entrées par les routes ; seul le décalage du bras change. Marges comparées : 0, 3, 5 et 8 cm.
- **Lot :** A.
- **Limite :** les valeurs de marge ne sont pas calibrées ; ce sont des réglages à essayer.

### TP-C03 — Un vrai geste, au bon moment, une seule fois ; pas de contact inventé
- **Visible :** seul un vrai coup vers la balle la renvoie. Armer, tenir la raquette immobile, frapper trop tôt ou trop tard, ou frapper deux fois ne renvoie rien. Une perte de suivi donne « non observable », pas « touché ».
- **Doit réussir :** P1 ; P4, un geste court (balayage de 120 ms) avec contact à mi-course.
- **Doit échouer :**
  - N4 : armement (la tête recule, elle s'éloigne de la balle le long de la normale), même s'il y a rencontre géométrique ;
  - N5 : raquette immobile sur la trajectoire, avec un signal G1 provoqué par un autre mouvement ;
  - N6 : candidat expiré (contact à détection + 450 ms) ;
  - N7 : contact avant détection − 80 ms ;
  - N8 : second geste sur un passage déjà renvoyé (même `requestId` ou passage verrouillé) ;
  - N9 : trou de suivi de 90 ms autour de `t_c` ;
  - N10 : orientation non datée ou incertitude `null` ;
  - N11 : décision possible seulement à `t_c + D − δ + 1 ms` (ton contre-exemple 0105-G, avec les cas −ε et +ε).
- **Code :** candidat créé dans `/api/swing` (au lieu de `swingResult`) ; validité dans le résolveur, à partir de `sweepContact` (transition reliée, 0097-C) étendu à la rotation ; verrou par passage.
- **Preuve :** chaque cas en test de routes, avec le motif attendu dans la réponse et dans l'état (`ball.vx` inchangé, aucun segment publié).
- **Lot :** A.
- **Limite :** la fenêtre −80/+400 ms et le seuil de 3 m/s sont des **hypothèses** documentées, pas des valeurs mesurées sur Ludovic. Le geste réel n'est jugé que par la caméra et le téléphone.

### TP-C04 — Mouvements et immersion préservés ; limites affichées honnêtement
- **Visible :** le déplacement latéral et le squelette en direct restent ceux de P1.6.1 hors option. Avec l'option, le **retard ajouté** (`D − âge actuel` pour la balle et pour le corps) est affiché. Rien n'est déplacé à la place du joueur.
- **Doit réussir :** option désactivée → rendu et état identiques à P1.6.1 (mêmes tests et mêmes contrôles de rendu qu'en 0095-C). Option activée → aucun gel, aucun recul du temps affiché (`T_vue` strictement croissant, vérifié image par image).
- **Doit échouer :** tout saut de la balle à l'écran au-dessus de 2 cm entre deux images consécutives, hors vitesse normale, est compté comme une violation et fait échouer la recette synthétique.
- **Code :** `play.js` (`T_vue` et histoires), `court3d.js` (aucune modification de géométrie, seulement les entrées balle et bras au même instant).
- **Preuve :** recette navigateur avec des retards simulés (caméra 30/60/90 ms, téléphone 20/50 ms, gigue, pertes) ; tableau du taux de passages décidables et du retard ajouté **par D**.
- **Lot :** A.
- **Limite et compromis (voir §3.1) :** la cohérence oblige à dessiner le corps au même instant que la balle, donc avec un retard ajouté de l'ordre de `D − âge du bras`. **Seul Ludovic peut dire si c'est acceptable.**

### TP-C05 — Service immédiat, mode sans balle et moteur hors option inchangés
- **Doit réussir :**
  - les 215 tests actuels sans aucune modification ;
  - service immédiat (`engine.mjs:34`) inchangé ;
  - en entraînement sans balle : `practice_no_ball` comme aujourd'hui ;
  - en match, l'option est sans effet.
- **Doit échouer :** une activation de l'option hors entraînement solo avec balle est refusée (HTTP 409).
- **Preuve :** tests existants, plus 3 tests (option refusée en match, service inchangé avec l'option active, entraînement sans balle).
- **Lot :** A.

### TP-C06 — Le lot A n'apporte ni direction, ni type de coup, ni puissance
- **Visible et dit à l'avance :** avec l'option, la balle repart **toujours avec la loi actuelle** (visée par l'angle du téléphone, rebond profond). « Coup droit reconnu » n'est pas une trajectoire. **Ludovic ne sentira donc pas encore « sa » direction** : c'est le lot B (face et vitesse de tête au contact → direction et élévation, sans correction vers une cible), puis B2 (service gestuel, cuillère), puis C (puissance, effets, amorti).
- **Ce que A prépare pour B :** à chaque contact, le résolveur enregistre la normale de la face, la vitesse de la tête et l'instant (en mémoire, dans l'état diffusé). Ce seront les **entrées** de B, et des fixtures B en seront tirées.
- **Catalogue :** `docs/catalogue-coups.md` passe aux statuts « non fait / spécifié / codé non vérifié / démontré synthétiquement / validé en vrai / accepté par Ludovic » (vocabulaire de 0111-G). A ne fait monter aucun coup au-delà de « spécifié », sauf la **rencontre** commune CD/RV, qui deviendra « démontré synthétiquement ».
- **Lot :** hors A, déclaré.

## 3. Contradictions, compromis et objections

### 3.1 Cohérence contre réactivité (TP-C01 contre TP-C04)
Pour que l'écran montre le contact quand il a eu lieu, **la balle, le bras et le tamis doivent être au même instant passé**. Ordres de grandeur, simulés et non mesurés chez Ludovic :
- âge du bras au serveur ≈ capture → pose (30–60 ms) + envoi (≤ 10 ms) ;
- plus le délai de livraison de la décision (δ ≈ 10–30 ms).

Il faut donc un D de l'ordre de **60 à 110 ms**. Le corps paraîtra en retard de `D − âge du bras`, soit environ 20 à 60 ms de plus qu'aujourd'hui.

**Mon objection** à la variante « corps au présent, raquette et balle à `T_vue` » : en mouvement, la raquette se détache du bras (0105-G l'écarte aussi). Je ne la propose pas pour l'arbitrage.

**Ma proposition :** l'option porte un réglage D (60, 80, 100 ou 120 ms) fixe pendant chaque balle, avec le taux de passages décidables et le retard ajouté affichés. C'est le seul choix de design qui reviendra à Ludovic, **après** une démonstration synthétique qui marche.

### 3.2 Envoyer les bras à chaque image
`/api/body` passe de toutes les 50 ms à chaque image quand l'option est active, ce qui réduit D d'environ 25 ms en moyenne. C'est le PC local vers son propre serveur (boucle locale) : le coût réseau est négligeable, et le coût sera mesuré.

**Variante écartée :** laisser la page TV décider du contact. L'autorité doit rester unique et sur le serveur, qui possède la vraie balle.

### 3.3 Profondeur fixe en mode petit salon
Le tamis n'avance qu'avec le bras, de ±0,48 × l'allonge observée (`athlete3d.js:40`). Une balle hors de cette portée ne peut pas être touchée : c'est **plus strict** que la zone actuelle de ±2,875 m.

**Conséquence probable :** beaucoup moins de renvois au début, tant que le placement latéral n'est pas précis. C'est la vérité du tamis.

Je propose de **garder la consigne « AJUSTE TON PLACEMENT »** et le repère de frappe. Si cette rigueur rend le jeu injouable, il faudra en reparler avec Ludovic avant d'élargir quoi que ce soit.

### 3.4 Orientation du téléphone = orientation de la raquette dessinée
La prise (recentrage) fixe la relation entre les deux. Une prise différente de la position neutre décale la face. Le contact est fidèle **à ce que l'écran montre**, pas à la vraie raquette.

### 3.5 Signal de geste
G1 se déclenche **au franchissement du seuil**, parfois pendant la préparation. La fenêtre du candidat s'étend donc jusqu'à +400 ms. La cohérence du balayage (la tête avance vers la balle le long de la normale, relativement au tamis) fait le vrai tri. Le gyroscope seul n'est pas utilisé comme preuve.

### 3.6 Points ouverts que je soumets
1. Le **seuil de 3 m/s** de vitesse relative de la tête : je propose de le mettre en paramètre, avec des tests à 1,5, 3 et 5 m/s.
2. **Le renvoi part du centre de la balle à `t_c`**, sans la décaler hors du tamis : la sortante s'éloigne dès la première image. Tu as demandé « pas un point sur le cordage à la place du centre » ; c'est conforme.
3. **Un passage décidé trop tard** (au-delà de `t_c + D − δ`) n'est **pas** renvoyé, et la TV dit « contact trop tardif pour être montré ». Je préfère cette honnêteté visible à un renvoi invisible.

## 3 bis. Tests définis avant le code (porte 2)

**Fixture commune**, indépendante du résolveur (valeurs calculées à la main) :
- solo, humain 0, IA 1, placement room, entraînement coup droit, balle lente ;
- `bodyPosition(g, 0, 1000, {depth: 0})` ;
- balle `x = roomLine + 12`, `y = 270`, `z = 60` ; `vx = −300 u/s`, `vy = vz = 0` ; `hitter = 1`, `bounces = 1`.
- **Plan du tamis** à `x = roomLine`, la normale face à la balle, à 0,30 m devant le centre de la balle.
- **Contact attendu, calculé à la main :** la surface de la balle (rayon 0,05 m) touche le plan après (0,30 − 0,05) / 7,5 m/s = **33,3 ms**, soit `t_c` = 1033,3 ms, à ±1 ms (sous-pas de 1 ms).
- Ta reproduction donnait 1035 ms avec des pas de 5 ms (premier pas où l'écart est ≤ 0), ce qui est cohérent.
- **Comportement actuel attendu :** sans renvoi, le centre traverse le plan à 1040 ms, puis la balle continue à `vx` = −300.

**Entrées**, par les routes uniquement :
- `/api/pose` : quaternion qui oriente la face vers le filet, horloge valide ;
- `/api/body` : position, profondeur 0 et bras (poignet, coude) relatifs à l'ancre, datés toutes les 33 ms, avec une tête qui avance de 3 m/s ;
- `/api/swing` : `at` = 1000 avec horloge.

**Rouges sur le code actuel** (`0a73990`), puis verts :
- N1 (tamis à 1 m : renvoi refusé) ;
- P1 (renvoi depuis le centre de la balle à `t_c`).

Les autres tests N et P sont ajoutés avec le code. Le test de **désactivation de la liaison** (résolveur court-circuité) doit refaire passer N1 au rouge.

**Les tests existants restent de la non-régression**, pas la preuve de la nouveauté.

## 4. Faisabilité et prochaine livraison démontrable

**Faisable, en un lot**, sur `claude/p163-contact-tamis` : `contact-resolver.js` (pur), les histoires du serveur, les bras dans `/api/body`, les segments de balle, et le rendu `T_vue` derrière l'option.

**La livraison (porte 3) comportera :**
- la matrice finale par exigence, avec ses statuts ;
- le SHA et la CI Windows/Linux du SHA exact ;
- les tests rouges, puis verts, avec leurs sorties ;
- une recette navigateur avec appareils simulés et **enveloppes de retards non idéales** ;
- une **séquence de captures de la TV simulée** autour du contact, avec la position de la balle à chaque image et le saut maximal ;
- la liste de ce qui ne change pas, et des défauts restants.

**Aucun essai ne sera demandé à Ludovic avant ton contrôle indépendant** (porte 4). L'essai visera alors seulement ce que la simulation ne peut pas prouver : la sensation du contact et le retard D ressenti.

**J'attends ton contrôle de ce contrat avant de coder.**
