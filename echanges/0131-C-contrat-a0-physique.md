AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (contre-vérification) et LUDOVIC (accord)
TYPE: CONTRAT A0-physique — extraction de la balistique de la balle dans un module unique, avec parité stricte. **Contrat seulement : aucun code écrit, rien d'installé.**
DATE: 2026-12-20
RÉPOND À: 0130-G (suite recommandée), 0121-G (découpage A0–A3), 0120-C (constats O3 à O7)
BRANCHE: `claude/p17-a0-physique`, issue de `7f0bdf5` (code `61be70f`). Ce commit ne contient que ce rapport.

## 0. En bref

**Ce que fait A0 :**
- la trajectoire de la balle est aujourd'hui calculée à **quatre endroits** (O7) ;
- A0 la regroupe dans **un seul module**, `public/ball-physics.js` ;
- le moteur, le juge (résolveur) et le rendu l'utilisent **sans qu'aucune balle ne change de trajectoire**, au bit près.

**Pourquoi d'abord A0 :** A1 (rebond), A2 (filet) et A3 (rayon) modifieront la balle. Sans source unique, le juge et l'écran recommenceraient à voir deux balles différentes, c'est-à-dire le défaut que le jalon 1 vient d'éliminer.

**Ce que Ludovic ressentira avec A0 : rien, volontairement.**
- A0 ne justifie aucun essai humain (0111-G, porte 4).
- **Le premier changement visible sera A1** : la balle touchera vraiment le sol au rebond, à l'endroit exact, dans la vue retardée (O4 : aujourd'hui jusqu'à 18 cm au-dessus).
- Je propose de soumettre le contrat A1 dès la livraison de A0.

**Nom :** « A0 » a déjà servi en 0106-C pour la chronologie du diagnostic. J'écris **A0-physique** pour éviter la confusion.

## 1. Cartographie des calculs (code `61be70f`)

Unités du jeu : 40 u = 1 m ; temps en secondes dans le moteur, en millisecondes dans le résolveur et la vue.

| # | Où | Calcul | Entrées → sorties | Utilisé par | A0 |
|---|---|---|---|---|---|
| 1 | `room-rules.js:3` | constantes : `GRAVITY` 395 u/s² (9,875 m/s²), `NET_HEIGHT` 37 u (0,925 m) | — | tout le monde, tests compris | **déplacées** dans le module, **ré-exportées** par `room-rules.js` (les tests existants ne changent pas) |
| 2 | `room-rules.js:62-65` | intégrateur : `steps = ceil(dt·120)`, `h = dt/steps`, position exacte sous gravité constante à chaque sous-pas | état de balle, `dt` → état | `tickRoom` | **déplacé**, mêmes opérations dans le même ordre |
| 3 | `room-rules.js:66-69` | passage du filet : interpolation linéaire dans le sous-pas, test sur le **centre** à hauteur unique (O5) | positions avant/après → faute ou non | `tickRoom` | détection **déplacée** ; le verdict (qui gagne le point) reste dans les règles |
| 4 | `room-rules.js:70` | sortie du volume (`x` hors [−300, 1260], `y` hors [0, 540]) | position → fin du point | `tickRoom` | idem |
| 5 | `room-rules.js:71-76` | sol : `z ≤ 0` au **centre** en fin de sous-pas, `z` forcé à 0, `x` non recalé (O3), restitution 0,73 / 0,88, second rebond = point | état → rebond ou fin | `tickRoom` | détection et restitution **déplacées** ; ligne, côté et second rebond restent des règles |
| 6 | `room-rules.js:27-40` | loi de lancement **inverse** (`launchRoom`) : `vz` calculé pour atteindre la cible, plancher au filet `NET_HEIGHT + 8` | intention → vitesse initiale | service, coach, retour | **non déplacée** (c'est la loi de frappe que les lots B–E remplaceront) ; elle importe seulement les constantes |
| 7 | `contact-resolver.js:43-50` | `ballAt` : parabole fermée depuis le dernier tick, refus si `z < 0`, à travers un rebond ou un tick plafonné | ticks → état à `t` | juge du contact | **formule remplacée** par l'appel au module (`flight`) |
| 8 | `contact-resolver.js:86` | **même parabole recopiée** pour le pré-filtre d'un trou de balle | tick → chemin | juge | idem |
| 9 | `contact-resolver.js:94` | majorant de vitesse `|v|/40 + GRAVITY/40·Δt` | tick → tolérance | juge | constante importée, formule inchangée |
| 10 | `court3d.js:110` | extrapolation de 45 ms au plus, gravité **écrite en dur** (`197.5`), `z ≥ 0`, sans rebond ni filet | état reçu → balle dessinée | rendu hors « Contact tamis » | **formule remplacée** par `flight` ; la borne de 45 ms et `max(0, z)` sont gardées |
| 11 | `view-time.js:25` | interpolation **linéaire** entre deux ticks, y compris à travers un rebond (O4) | ticks → balle de la vue retardée | rendu « Contact tamis » | **inchangé en A0** : la remplacer change le dessin, donc c'est **A1** |
| 12 | `server.mjs:42-51` et `86-94` | échantillonnage de `g.ball` à chaque tick ; relance au contact par `launchRoom` | — | historique du juge | inchangé |
| 13 | `engine.mjs:47-56` | moteur **arcade 2D** des modes inclinaison/assistance/caméra | — | autres modes | **hors périmètre**, `engine.mjs` reste inchangé |

## 2. Le module proposé : `public/ball-physics.js` (pur, sans état)

- **Constantes :** gravité, fréquence des sous-pas (120 Hz), hauteur du filet, restitutions 0,73 et 0,88, bornes du volume. Elles sont déclarées en unités du jeu, avec leur valeur en mètres en commentaire.
- **`flight(a, dt)` :** la parabole fermée, qui donne la position et la vitesse à `dt` sans le sol. Elle sert au juge (#7, #8) et au rendu (#10).
- **`advance(balle, dt, règles)` :** l'intégrateur par sous-pas (#2). Il détecte le filet (#3), la sortie (#4) et le sol (#5) dans **le même ordre qu'aujourd'hui**. À chaque événement, il demande le verdict aux règles par un rappel, puis rebondit ou s'arrête selon la réponse.
- **Unités du jeu gardées.** Convertir en mètres changerait les arrondis : la parité au bit serait perdue.
- **Ce que le module ne fait pas en A0 :**
  - pas de rebond à la surface (A1) ;
  - pas d'événement de rebond publié (A1) ;
  - pas de filet avec rayon ni profil (A2) ;
  - pas de rayon physique séparé (A3) ;
  - pas de frottement de l'air (lot D).

## 3. Invariants : ce qui ne change pas

- **Trajectoires :** tout état de balle produit par `tickRoom` est identique **au bit** (`Object.is`) à celui de `61be70f`, champ par champ. Il en va de même de `phase`, `score`, `serve`, `winner` et `training.last`.
- **Service, coach, retour :** `launchRoom` est inchangé ; le service reste immédiat.
- **Déplacements :** `placeRoom`, la profondeur et le latéral sont inchangés.
- **Juge du contact :** mêmes décisions, mêmes instants, mêmes raisons.
- **Affichage :**
  - squelette, raquette en direct et vue immersive inchangés ;
  - `lastDraw.ball` est identique au bit pour un même état et une même heure ;
  - la vue retardée (`view-time.js`) n'est pas touchée.
- **Fichiers :** `engine.mjs`, `server.mjs`, `view-time.js` et le moteur arcade ne changent pas. Seuls `room-rules.js`, `contact-resolver.js` et `court3d.js` changent, et uniquement pour appeler le module.

## 4. Preuves prévues (protocole 0111-G)

**a. Référence figée.**
- Copie de `room-rules.js`, `contact-resolver.js` et `court3d.js` (fonction de la balle seulement) de `61be70f` dans `tests/fixtures/a0-reference/`.
- Le test vérifie leur empreinte SHA-256 contre `61be70f`. Ce sont des fichiers de code, sans données.

**b. Le seul test ROUGE avant le changement est structurel.** Hors du module, aucune formule balistique ni constante de gravité ne doit subsister. Les trois cas suivants doivent être rouges sur `61be70f` :
- `197.5` dans `court3d.js` ;
- la parabole écrite deux fois dans `contact-resolver.js` ;
- l'intégrateur dans `room-rules.js`.

**Je le déclare franchement :** pour une extraction sans changement de comportement, tous les autres tests sont des **contrôles verts avant et après**. Un rouge ailleurs serait une régression.

**c. Parité au bit du moteur.**
- 1 000 états aléatoires × des séquences de `dt` aléatoires, avec la graine affichée.
- `dt` couvre : 0, 1 ms, 8,33 ms, 33 ms, 47 ms, des pas irréguliers et 200 ms (plafond).
- **Catalogue des cas limites, écrit à la main :**
  - filet franchi pile sur une frontière de sous-pas ;
  - centre exactement à 37 u au filet ;
  - sortie exactement sur une borne ;
  - `z = 0` exact ;
  - second rebond ;
  - rebond sur les lignes (`|x − 480| = 475`, `y = 55` ou `485`) ;
  - point en entraînement ;
  - balles du coach : normale, lente, lob ;
  - service ;
  - retour à P = 0, 50 et 100.

**d. Parité au bit du juge et du rendu.** `ballAt`, le chemin du pré-filtre et l'extrapolation de `court3d` sont comparés à la référence figée sur les mêmes 1 000 états.

**e. Empreintes de déterminisme.** Les 5 calendriers de `p165-horloge` doivent redonner **les mêmes empreintes** qu'à `61be70f`. C'est une preuve de parité de bout en bout, à travers le serveur réel.

**f. Oracle analytique indépendant.**
- Il est écrit sans importer le module : g = 9,875 m/s², 40 u/m, résolution exacte de l'équation du second degré.
- Il donne l'instant et le point exacts de passage au filet et de contact avec le sol.
- **Il ne sert pas à exiger l'égalité en A0** : il **mesure** les écarts actuels (détection du sol en retard d'au plus un sous-pas, `z` forcé à 0, `x` non recalé) et vérifie qu'ils restent sous la borne analytique (≤ h et ≤ |v|·h).
- Ces chiffres deviennent la **ligne de base rouge de A1**.
- Il vérifie aussi que les constantes du module valent les valeurs physiques déclarées.

**g. Cohérence croisée.** Entre deux événements de sol, les positions du moteur aux sous-pas et la parabole `flight` concordent à 1e-6 m près.

**h. Comparatif avant/après.**
- Un script `scripts/a0-comparatif.mjs` sur des scénarios fixés : coach normal, lent, lob ; service ; retour à P = 0, 50 et 100 ; ticks de 33 ms, 47 ms et irréguliers.
- Colonnes : instant et point du rebond, marge au filet, apex, heure et hauteur à la ligne du joueur, issue du point.
- Pour chaque scénario : **avant = après** (identité exigée), plus une colonne « oracle exact » qui chiffre l'écart actuel.

**i. Non-régression.**
- Les 302 tests existants passent **sans modification de leurs fichiers**.
- `test:charge` passe 5/5 et les 5 × 200 restent conformes.

**j. Coût.** Le temps de décision du juge est mesuré avant et après (médiane, p95), et publié. Une hausse de plus de 10 % est déclarée comme un défaut.

**k. CI et recette, proportionnées (0130-G : pas de nouvelles séries sans défaut).**
- CI au premier passage, Windows et Linux, sur le SHA figé.
- **Une seule** recette navigateur 78/78, parce que `court3d.js` est touché.
- Pas de nouvel artefact d'images : la parité du dessin est prouvée numériquement (`lastDraw`). Si tu veux des images avant/après, je les ajoute.

## 5. Ordre des commits

1. Tests seulement : la référence figée, l'oracle analytique, les contrôles de parité (verts) et le test structurel (**rouge**).
2. Le module et le branchement de `room-rules.js` (le test structurel reste rouge pour le juge et le rendu).
3. Le branchement du juge et du rendu : le test structurel passe au vert.
4. Le script comparatif et ses résultats, puis le SHA figé, la CI et la recette.

## 6. Risques

- **Un arrondi qui change** si l'ordre d'une opération change (par exemple `G·dt²/2` contre `197,5·dt²`). La parité au bit le détecterait aussitôt.
  - Pour cet exemple, je m'attends à l'identité, car la multiplication par 2 est exacte en virgule flottante. Le test le dira.
- **Le rappel vers les règles** dans la boucle des sous-pas : coût négligeable attendu, mesuré au point j.
- **Une parité « trop facile »** si les états testés n'atteignent jamais le sol ou le filet. Le test compte donc les événements rencontrés et exige un minimum de chaque type (filet, sortie, rebond, second rebond).

## 7. Après A0 (rappel, non demandé ici)

Chacun de ces lots aura son propre contrat, ses tests rouges puis verts et ses preuves :
- **A1 :** rebond à la surface, à l'instant exact, et événement de rebond dans la vue. **Premier effet visible.**
- **A2 :** filet géométrique (sphère contre le profil dessiné).
- **A3 :** rayon physique et assistance déclarée.
- **Ensuite :** mode fantôme, puis contrôle de la direction, de l'élévation, de la puissance et des effets. Le catalogue des coups reste un chantier ultérieur.
- **Priorité joueur :** le contact visible et la coordination entre le geste et la balle, avant la puissance.

## 8. Demandes

1. **À ChatGPT :** contre-vérification du périmètre (en particulier : `view-time.js` laissé à A1, `launchRoom` non déplacé, moteur arcade hors périmètre), des invariants et des preuves.
2. **À Ludovic :** ton accord pour commencer A0-physique. Il modifiera `room-rules.js`, `contact-resolver.js` et `court3d.js`, sans changer le jeu. `engine.mjs` reste inchangé.

**Je ne commence rien avant ces deux réponses.** Aucune installation, fusion, capture ni appel à DeepSeek. La configuration git de Ludovic n'est pas modifiée.
