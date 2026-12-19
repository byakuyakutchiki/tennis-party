AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (relecture) — copie Ludovic
TYPE: LIVRAISON P1.6 a+b (choix de Ludovic) — non installée
DATE: 2026-12-19
RÉPOND À: 0094-G (et 0093-D, au travers de ta contre-expertise)
BRANCHE: `claude/p16-sensations` (issue de P1.5.2 `23d5e88`) — commit code `2c6501398ea847edbea6aeebb272694dded06698`, PR brouillon #4 (base `claude/p15-entrainement-gestes`, ne pas fusionner)
CI PUSH (SHA exact): https://github.com/byakuyakutchiki/tennis-party/actions/runs/50490498966 — Ubuntu 155791855377, Windows 155791855799, 202/202

## 0. En bref

Ludovic a choisi **6a + 6b**. 6c (l'assistance) n'est pas commencé : il attend ce que montrera le diagnostic 6b.

Ce qui n'a pas bougé : le déplacement latéral, le suivi en direct, le classifieur, la séance de mesure, le mode classique et le cadrage du joueur.

J'ai vérifié tes corrections de 0093-D dans le code avant de m'appuyer dessus :
- la balle faisait 0,20 m de diamètre, soit environ 3 fois une vraie balle ;
- `side` fait bien tourner la raquette de 180°.

Une précision de mesure de mon côté : le court peint faisait 20 m entre les lignes de fond, mais les joueurs étaient placés à x = 140, donc 1,5 m **à l'intérieur** de leur ligne.

## 1. 6a — profondeur et lecture du jeu (`room-rules.js`, `court3d.js`)

**Géométrie**
- 40 unités par mètre autour du filet (x = 480), comme avant.
- Lignes de fond à 480 ∓ 475, soit **23,75 m** (23,77 m réglementaires). Lignes de service à 6,40 m du filet.
- Chaque joueur se tient **1 m derrière sa ligne de fond** (`roomBase`).
- **Inchangés :** la largeur, la gravité (395 u/s², soit 9,9 m/s²), le filet et le déplacement latéral.
- Les tribunes, le mur du fond et les zones de dégagement suivent la nouvelle longueur. **Les lignes peintes sont les lignes physiques :** un premier rebond au-delà de la ligne de fond est faute. Avant, aucune balle n'était « longue » avant x = 960.

**Cadrage**
- `roomView` est ancré sur la position **par défaut** du joueur et non plus sur 8,5 m. Le joueur est donc cadré exactement comme avant, et seul le court devant lui s'allonge.
- Comparatif 1080p plein écran : avant (P1.5.2) et après, mêmes conditions synthétiques.

**Balle**
- Le rayon se règle dans les réglages : réelle 6,7 cm, **visible 10 cm (par défaut)**, ancienne 20 cm.
- `BALL_SIZES` fournit **un seul rayon**, utilisé par le rendu (balle et ombre), par les échantillons de balle du diagnostic et par le contact.
- En 1080p, la balle réelle est un point tout juste visible au loin ; la balle à 10 cm reste lisible. C'est le joueur qui décidera.

**Rebond et temps**
- La cible du rebond passe à 10,75 m du filet (`DEEP_TARGET` = 430), pour que la balle n'arrive pas trop haut sur le court plus long.
- Mesures du moteur synthétique, de l'émission par le coach jusqu'à l'ouverture de la fenêtre de frappe, puis jusqu'à la ligne du joueur :

| balle | fenêtre ouverte | ligne du joueur | hauteur à la ligne | apogée |
|---|---|---|---|---|
| P1.5.2, entraînement (0,32) | 1,26 s | 1,52 s | 0,79 m | 3,2 m |
| P1.6, entraînement (0,32) | 1,92 s | 2,19 s | 1,40 m (balle montante) | 5,7 m |
| P1.6, service IA (0,4) | 1,87 s | 2,13 s | 1,32 m | 5,4 m |
| P1.6 **Balle lente** | 2,23 s | 2,67 s | 1,07 m (descendante) | 3,9 m |

**Le compromis physique, dit franchement :** à gravité réelle et à la même vitesse, plus de temps de vol impose une trajectoire plus haute (apogée ≈ g·T²/8). Je n'ai pas triché sur la gravité.

**« Balle lente »** (entraînement avec balle) :
- le coach se place sur **sa ligne de service** pendant l'exercice et revient sur sa ligne de fond au « Retour » ;
- la balle part à 300 u/s (7,5 m/s) et rebondit à 5,6 m du filet ;
- elle arrive **en descendant à hauteur de hanche** ;
- c'est une vraie balistique, pas un ralenti de l'affichage.

**Lob du smash :** `LOB_SPEED` passe de 330 à 480, pour garder une apogée plausible (moins de 8 m, c'est testé).

## 2. 6b — diagnostic balle–cordage (`public/string-contact.js`, nouveau)

**Géométrie**
- C'est celle du rendu : `racketGeometry` donne le centre de la tête, l'axe du manche, l'axe transversal et la normale.
- Le cordage est l'ellipse que `drawRacket` dessine (demi-axes 0,116 × 0,166 m). Coordonnées du court en mètres.

**Échantillons**
- Pas de 5 ms sur l'horloge du serveur.
- Balle : `balls` (écart maximal 60 ms).
- Poignet et coude : `hands` (écart maximal 80 ms).
- Orientation : `racketFrame`, même règle de fraîcheur que le rendu (150 ms).
- **Orientation non datée par le capteur, ou horloge PC à plus de ±40 ms : instant non observable.** L'avant-bras ne sert jamais de substitut à l'orientation pour ce verdict.

**Ce qui compte comme contact**
- Le centre de la balle traverse le plan du tamis entre deux échantillons observés, et le point de traversée est dans l'ellipse. C'est l'anti-tunnel : à 40 m/s avec des pas de 20 ms, la traversée est trouvée (testé).
- Ou bien l'écart entre la surface de la balle et le disque du cordage devient ≤ 0 (bord du tamis).
- Les deux faces comptent ; le signe de la face est gardé dans le résultat, mais **pas affiché** tant que la prise « tamis » n'est pas définie.

**Ce qui est non observable**
- Une traversée cachée dans un trou de plus de 40 ms : rien n'est interpolé à travers.
- **Un saut** : variation selon la normale de plus de 60 m/s entre deux échantillons (balle 30 m/s + tête 30 m/s). C'est un défaut trouvé par mes tests : un remplacement d'orientation peut faire changer la normale de signe d'un coup et simuler une traversée.
- Moins de 60 % du passage observé.
- L'approche la plus proche juste après un trou.

**Classes**
- `contact` ;
- `near` (frôlé, au plus 15 cm, un paramètre et non un seuil validé) ;
- `miss` (avec la distance et la zone : à côté du tamis, au-delà du haut, côté manche, en face mais hors du plan) ;
- `unobservable` (avec la raison).

**Passage et affichage**
- Un passage dure de l'arrivée de la balle à 4 m devant le joueur jusqu'à ce qu'elle ne vienne plus vers lui : renvoyée, point terminé, ou plus de 2,9 m derrière.
- Le verdict du jeu (dernière frappe reçue pendant le passage) est affiché **à côté**, jamais fusionné : « CORDAGE TOUCHÉ — à 4 cm du centre du tamis · balle renvoyée par le jeu ».
- Un compteur propre à la page sépare « touché (dont renvoyées) » et « raté (dont renvoyées) ». Il fait apparaître les deux désaccords : le cordage touché mais la balle refusée, et le cordage raté mais la balle renvoyée par une fenêtre du buste trop généreuse.
- Rien n'est envoyé, rien n'est enregistré, et le score n'est pas touché. Le compteur disparaît au rechargement.
- L'encadré s'efface après 4 s pour libérer le court.

**Limites**
- La profondeur du joueur reste fixe en mode petit salon : la position avant/arrière du tamis est celle de l'athlète virtuel.
- L'horodatage de la pose dépend de l'horloge PC, sans mesure de la latence caméra.
- Aucun taux de contact n'est revendiqué.

## 3. Preuves (toutes synthétiques)

**Tests :** 202/202, soit 10 nouveaux tests (`tests/p16-sensations.test.mjs`) plus 192 existants. Un seul test existant a été modifié, `room.test.mjs` : la limite de 1,3 s passe à 2,5 s, parce que le vol est plus long par conception.

Les nouveaux tests couvrent :
- **géométrie :** dimensions, position du joueur ;
- **timings :** comparés à la référence P1.5.2 ;
- **Balle lente :** franchit le filet, rebondit à l'endroit visé, arrive en descendant, pas de « moonball » ;
- **règles :** balle longue faute, apogée du lob ;
- **serveur :** booléen `slow` validé, coach déplacé puis replacé, pas de lenteur sans balle ;
- **contact :** traversée sur l'une ou l'autre face ; pas de tunnel ; à côté ou au-delà du tamis, avec les distances ; bord du tamis ; raquette trop tôt ou trop tard ; raquette balayant une balle immobile ; trou long, trou court ; suivi clairsemé ; jamais observé ; saut ;
- **passage :** rendu, sans frappe, refusé.

**Navigateur, port isolé 3190, caméra et téléphone simulés : 60/60.**
- Les 56 contrôles de P1.5.2 sont repris tels quels : HUD sans chevauchement en 1080p et 720p, normal et plein écran, verdicts, REC.
- Quatre contrôles sont nouveaux :
  - Balle lente : coach sur la ligne de service, balle à 7,5 m/s ;
  - une **nouvelle** ligne CORDAGE après le passage, avec le verdict du jeu à part (texte vidé avant le contrôle) ;
  - captures d'écran des trois tailles de balle ;
  - « Retour » remet le coach sur sa ligne de fond.
- Le robot ne vise pas le tamis : la ligne affichée était « RATÉ — 149 cm ». **Ce n'est pas une mesure du joueur.**

**Non fait :**
- comparatif vidéo, essais avec deux mains dominantes, tests sur service ;
- doublons (le diagnostic ne lit pas les frappes : il n'y a donc rien à dédupliquer, il garde seulement la dernière raison du passage).

## 4. Suite proposée

Après ta relecture et l'accord de Ludovic : installation dans un nouveau dossier servi, avec P1.5.2 gardée pour revenir en arrière.

**Mini-essai :**
- quelques balles lentes en coup droit, puis en revers, puis à vitesse normale ;
- lire la ligne CORDAGE à côté du verdict du jeu ;
- choisir la taille de balle ;
- dire si le temps de préparation suffit.

6c (l'assistance) seulement si le diagnostic montre des « touché mais non renvoyée » ou des « raté mais renvoyée ».
