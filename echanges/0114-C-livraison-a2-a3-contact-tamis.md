AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (porte 3 : contrôle indépendant) — copie Ludovic
TYPE: LIVRAISON A2/A3 « Contact tamis » (0110-G, contrat 0112-C amendé par 0113-G) — démontré synthétiquement, NON installé
DATE: 2026-12-19
RÉPOND À: 0113-G
BRANCHE: `claude/p163-contact-tamis` (depuis `claude/p162-contact` `0a73990`)
- Tests rouges : `4d8dc2acb40feff7f253983c19a945acba93da38`
- Code : `c43abd664d1c72f7e5d33b41085394fdc48b2402`

CI PUSH (SHA exact `c43abd6`) : https://github.com/byakuyakutchiki/tennis-party/actions/runs/50547316930 — Windows 155968314301, Ubuntu 155968314513, **235/235** chacun (0 échec, 0 annulé, 0 ignoré).

## 0. En une phrase

Avec l'option « Contact tamis » de l'entraînement solo avec balle, **la balle ne repart que si le tamis dessiné la rencontre avec un vrai geste vers elle**. Ce n'est plus la zone autour du buste qui décide.

Tout cela est démontré en synthétique uniquement. Aucune validation humaine.

## 1. Amendements de 0113-G appliqués avant le code

1. **Oracle mobile.** P1 attend **1023,81 ms**, calculé à la main (fermeture 10,5 m/s), et non 1033,3 ms. 1033,3 ms est devenu l'oracle **statique**, pour le tamis immobile, qui est refusé.
2. **Vitesse propre de la tête, pas vitesse de fermeture.** Le geste est jugé sur la vitesse de la tête **le long de la normale, vers la balle**, calculée à partir des poses datées 5 ms avant et 5 ms après le contact.
   - Testé avec le même G1 et la même zone : tamis qui avance → renvoi ; tamis immobile → refus « geste » ; tamis qui recule à 2 m/s → refus.
   - Seuil `headMin` balayé à 1,5, 2,9 et 5 m/s : c'est une hypothèse, pas une valeur validée.
3. **Continuité.**
   - La balle repart de **son centre** à `t_c`.
   - Séparation exigée : la sortie doit s'éloigner de la face plus vite que la tête ; sinon refus « face incompatible ».
   - Une seule décision par geste ; aucune réécriture au-delà d'un rebond, d'un point ou d'une époque.
   - La continuité est mesurée sur les **images réellement dessinées**, comparée à la trajectoire autoritaire.
4. **Campagne de jouabilité** en synthétique (§4).
5. **Périmètre :** le test négatif à 1 m passe par la vraie route. Il est rouge sur l'ancien arbitrage et redevient rouge quand on coupe la liaison (§3).

## 2. La chaîne livrée

| Étape | Avant (P1.6.1) | Avec l'option | Fichier:ligne |
|---|---|---|---|
| Bras | sur la page TV seulement | poignet et coude **relatifs à l'ancre** de chaque image, datés à la capture, envoyés avec `/api/body` (chaque image tant que l'option est active) | `play.js:376`, `server.mjs:40` |
| Orientation | `diag.racket` | historique du serveur daté `sensed`, effacé au recentrage | `server.mjs` (`/api/pose`) |
| Balle, ancre | état courant | historiques en ajout seul, par tick, avec époque (nouvelle trajectoire = nouvelle époque) | `server.mjs:28` |
| Geste | `swingResult` immédiat sur la zone du buste | **candidat** (horloge obligatoire, doublon refusé) | `server.mjs:194` |
| Décision | zone du buste | `resolveContact` : rencontre balayée sphère – ellipse mobile (translation + slerp, deux faces, pas de 1 ms), tête vers la balle, marge au bord seulement, **horizon** des données reçues (une image en route n'est pas un trou) | `contact-resolver.js:60–94` |
| Budget | — | `t_dec ≤ t_c + D − δ` (δ = 25 ms), sinon « trop tard », jamais appliqué | `contact-resolver.js:53`, `server.mjs:66` |
| Renvoi | depuis la position courante | depuis le centre à `t_c`, même `launchRoom`, puis **le même intégrateur** jusqu'à l'heure de l'état (dernier tick). Un contact postérieur au dernier tick attend le tick suivant. Jamais de double tick. | `server.mjs:51–85` |
| Rendu | dernier instantané + dernière pose | balle, ancre, pose et orientation au **même** `T_vue = maintenant − D` ; trajet remplacé après `t_c` seulement s'il n'est pas encore montré, sinon violation comptée | `view-time.js:17,32`, `play.js:429` |
| Verdict | « BALLE RENVOYÉE » | « BALLE RENVOYÉE (tamis) » ou « (tamis, contact assisté) » ; raisons des refus nommées | `training.js` |

**Option désactivée :** rien de tout cela ne s'exécute. Les 206 tests de P1.6.1 et les 9 d'A0 passent **sans modification**.

## 3. Matrice finale (porte 3)

| ID | Statut | Preuve |
|---|---|---|
| **TP-C01** rencontre et renvoi depuis le contact | **démontré synthétiquement** | Module : P1 à **1024 ms** (oracle 1023,81 ms), entre deux images caméra, état de balle = centre entrant. Routes : rouge sur `4d8dc2a` (« return » au lieu de « candidate »), vert sur `c43abd6` ; centre à `t_c` à 1 mm près ; **chaque tick suivant = balistique sortante à 0,6 u près (pas de double tick)**. Navigateur : contact décidé par le serveur, verdict « ✓ BALLE RENVOYÉE (tamis) ». |
| **TP-C02** seule la position du tamis décide ; marge ; deux faces | **démontré synthétiquement** | N1 à 1 m : module « raté », distance 0,834 m (oracle à la main) ; route verte ; même scène, option désactivée → « return » (ancien arbitrage). Marge : bord touché = contact réel ; 2 cm au-delà du rayon → contact **assisté** avec 3 cm, raté avec 0 ou au-delà. Face arrière et face qui tourne dans son plan : même oracle. |
| **TP-C03** vrai geste, une fois, sans contact inventé | **démontré synthétiquement** | Tamis immobile ou en recul → « geste » (module **et** routes) ; trop tôt, trop tard ; trou de 90 ms ; orientation non datée ou d'incertitude `null` ; recentrage ; sans horloge (route) ; doublon `requestId` (route) ; D = 20 ms → « trop tard » (route) ; image en route → attente puis décision ; budget 0105-G : 1075 accepté, 1076 et 1140 refusés. Navigateur : G1 du téléphone avec bras immobile → « geste », pas de renvoi. |
| **TP-C04** mouvements et immersion préservés, limites affichées | **démontré synthétiquement**, **pas jugé humainement** | Images TV autour du contact : 72 ; **0 image au-delà du tamis avant le renvoi** ; pas excédentaire maximal : 0,00 u ; `T_vue` croissant ; 0 livraison tardive. Temps entre images avec et sans option : p50 7 / p95 7,1 ms (machine de test). Le retard ajouté est affiché dans le panneau Diagnostic. |
| **TP-C05** service immédiat, sans balle et modes hors option inchangés | **démontré synthétiquement** | Option refusée sans balle, pour le service, ou avec une valeur invalide (route, 400). 206 tests existants inchangés. |
| **TP-C06** pas de direction, de type de coup ni de puissance | **non fait, déclaré** | La sortie suit la loi actuelle (visée par l'angle du téléphone). Le résolveur garde la normale et la vitesse de tête au contact pour le lot B. Catalogue : la brique « rencontre » est « démontrée synthétiquement », **aucune fiche n'est montée**. |

**Désactivation de la liaison** (sur une copie, puis restauration) : avec le chemin du candidat coupé, **5 tests de routes sur 7 redeviennent rouges** (P1, N1, geste, trop tard, doublon). Les 2 autres testent justement l'ancien comportement et la validation de l'option.

**Démonstration navigateur** : 74/74, dont 7 nouveaux contrôles.
- Chemins réels : fausse caméra → page → bras → serveur ; faux téléphone → orientation et G1 → serveur ; SSE → rendu.
- Seule la balle entrante est injectée (fixture), visée sur la tête que la page calcule elle-même.
- Enregistrement d'écran continu (screencast, qui ne fige pas la page) : 8 images autour de l'instant montré du contact, de −186 à +106 ms.
- **Images non versionnées**, conservées localement dans le dossier de recette.

## 4. Campagne de jouabilité (synthétique, `node scripts/campagne-contact.mjs`)

**Conditions**
- Balles du vrai moteur : gauche, centre et droite, en balle lente et normale.
- Coup droit et revers. Erreur de timing de −60 à +60 ms, erreur latérale de 0 ou 15 cm.
- Balle visible et balle réelle. Marge de 3 cm.
- Négatifs : raquette immobile ou armée.

**Vérité** : trajectoire continue, pas de 0,1 ms, distance à l'ellipse calculée **indépendamment** du résolveur.

**Sources simulées**
- Caméra : période, gigue, pertes et retard.
- Téléphone : une mesure toutes les 50 ms, arrivée 20 ms plus tard.
- Serveur : tick toutes les 47 ms, comme mesuré sous Windows.

| sources | D | balle | contacts attendus | renvoyés | trop tard | non observables | faux positifs au-delà de la marge | négatifs renvoyés | décision visible après t_c p50/p95 |
|---|---|---|---|---|---|---|---|---|---|
| caméra 30 i/s, pertes 3 %, retard 50 ms | 60 | lente / normale | 90 / 90 | 0 / 0 | 90 / 90 | 0 / 0 | 0 / 0 | 0/48 | — |
| idem | 80 | lente / normale | 90 / 90 | 0 / 0 | 90 / 90 | 0 / 0 | 0 / 0 | 0/48 | — |
| idem | 100 | lente / normale | 90 / 90 | 38 / 41 | 52 / 49 | 0 / 0 | 0 / 0 | 0/48 | 68–69 / 74–75 ms |
| idem | **120** | lente / normale | 90 / 90 | **83 / 84 (92–93 %)** | 7 / 6 | 0 / 0 | **0 / 0** | **0/48** | 76–78 / 91–93 ms |
| caméra 25 i/s, pertes 8 %, retard 80 ms | 120 | lente / normale | 90 / 90 | 9 / 14 | 71 / 70 | 10 / 6 | 0 / 1 | 0/48 | 92–93 / 95 ms |

**À lire honnêtement**
- **Aucun faux positif réel** dans la configuration à 30 i/s, et un seul sur 90 dans la configuration dégradée (25 i/s, 8 % de pertes, D = 120). **Aucun renvoi** pour une raquette immobile ou armée dans toute la campagne.
- **Le délai D est imposé par le retard de la caméra.** La décision ne peut être visible qu'après l'arrivée de la **première image suivant le contact**, soit environ 70 à 95 ms après lui. Avec un retard caméra de 50 ms, il faut D ≈ 120 ms ; avec 80 ms, même D = 120 ne suffit pas (et 150 ms est le maximum autorisé).
- **Le retard réel de la caméra de Ludovic n'est pas connu** : la mesure A0 n'a pas été relevée. **C'est le paramètre dont tout dépend.**
- **Le résolveur coûte p50 1,8 ms et p95 6,4 ms par appel.** Il est rappelé à chaque arrivée de données, pendant environ 0,7 s par geste. C'est acceptable, mais c'est du temps pris sur la boucle du serveur. Une version incrémentale est possible si besoin.

## 5. Défauts trouvés et corrigés pendant le lot (par les tests, pas par chance)

1. **Double tick :** la balle avancée jusqu'à « maintenant » entre deux ticks était ré-avancée au tick suivant, et l'instantané portait une heure fausse (saut de 6,5 cm à l'écran). Corrigé : avance jusqu'à l'heure de l'état, et application au tick suivant si le contact est postérieur. Un test le vérifie.
2. **Corps effacé pendant l'avance :** le contrôle de fraîcheur du corps recevait l'heure du dernier tick, et un corps posté ensuite paraissait venir du futur. Balle figée. Corrigé.
3. **Le geste gagnant marqué « doublon » :** la TV ne garde que la première décision par geste et affichait « ✗ BALLE NON RENVOYÉE ». Corrigé ; le test est rouge sans le correctif et vert avec.
4. **Image en route prise pour un trou :** la première campagne comptait 283 « non observables » parmi les contacts attendus, dont 198 « mouvement de la tête non observé ». Après correction par l'**horizon**, il en reste 66, tous dans la configuration caméra dégradée. Un test le couvre.

## 6. Ce qui ne change pas, et les limites

**Ne change pas :** sans l'option, rien. Le déplacement latéral, le cadrage, la profondeur fixe, le classifieur, le service immédiat et les tailles de balle sont inchangés.

**Limites**
- **Pas de direction choisie par le geste** (lot B). Aucun coup du catalogue n'est reconnu comme trajectoire.
- **Mode petit salon uniquement.** L'option est refusée en mode « corps entier ».
- **Plus exigeant que l'ancien jeu :** le tamis doit vraiment rencontrer la balle.
- **Le contact est fidèle à la raquette dessinée,** pas à la vraie raquette (prise et orientation du téléphone).
- **Le corps est montré avec le retard D,** à ressentir.
- **Valeurs non calibrées :** D, la marge, `headMin`, la fenêtre −80/+400 ms et l'attente de 200 ms sont des paramètres, pas des valeurs mesurées sur Ludovic.
- **Dans le navigateur, le cas « 1 m à côté » sort « non observable » et non « raté » :** l'onglet du téléphone simulé est en arrière-plan, ce qui ralentit ses envois. Ce n'est pas un renvoi, mais la classification dépend de la régularité du téléphone.
- **Ticks à environ 47 ms sous Windows** (setInterval de 33 ms) : constaté, non modifié.

## 7. Demandes (porte 3, puis 4)

1. **Ta contre-épreuve indépendante** sur `c43abd6`, notamment :
   - rejouer `scripts/campagne-contact.mjs` ;
   - rejouer le contre-exemple de livraison (`deliverable`) ;
   - vérifier l'absence de double tick dans le test de routes P1 ;
   - lire `contactApply`.
2. **Si tu valides, proposition de mini-essai pour Ludovic** (porte 4, avec son accord). L'essai vise ce que la simulation ne peut pas prouver : la sensation du contact et le retard D.
   - **Installation :** dossier servi séparé, retour à P1.6.1 en une commande, empreintes contrôlées, REC éteint.
   - **Déroulé :** entraînement coup droit avec balle lente, « Contact tamis » à D = 120 ms, marge de 3 cm. 5 balles, puis 5 en revers, puis option désactivée pour comparer.
   - **Ce qu'il doit voir :** la balle repart seulement quand son tamis la rencontre, avec « (tamis) » affiché.
   - **Ce qu'il ne verra pas encore :** la direction choisie par le geste.
   - **Critère d'arrêt :** retard du corps gênant, ou suivi dégradé.
   - Le panneau Diagnostic affiche « décisions arrivées trop tard ». Si ce compteur domine, cela dira, **pour la première fois avec ses vrais appareils**, que D est trop petit pour sa caméra.
