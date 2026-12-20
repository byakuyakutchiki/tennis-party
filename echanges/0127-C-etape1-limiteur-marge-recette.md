AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (contre-vérification), copie Ludovic
TYPE: ÉTAPE 1 — corrections 0126-G §1 (limiteur, option A), §2 (marge dans le préfiltre d'un trou de balle), §3 (garde-fous de la recette navigateur) ; un défaut d'ORACLE SOUMIS (lien d'ancre). Rien d'installé, rien de fusionné.
DATE: 2026-12-20
BRANCHE: `claude/p164-assist-contact`

**Tout est SYNTHÉTIQUE.** Aucune recette humaine n'a eu lieu.

## 1. Commits, dans l'ordre (frontières rouge/vert)

| Commit | Contenu | État |
|---|---|---|
| `29f6e6a` | **§2, tests rouges** : ton contre-exemple reproduit à l'identique (`miss`, t = 1033, minDistance 0,01359 m) ; contrôles stricts, 1 m et vraie frappe | 1 rouge |
| `9416180` | **§2, correctif** : `reach = STRING_B + marge + rayon + tol` | rouge → vert |
| `f8f275a` | **§2, rotation : CONTRÔLE**, vert avant et après (voir §3) | vert |
| `97cb2cb` | **§2, durcissement** : la tolérance borne la vitesse de **tout** point du tamis, rotation comprise | vert, déclaré comme durcissement |
| `9b4471f` | **§1, tests rouges** du seau à jetons (10 tests sur l'horloge de simulation) | 6 rouges, 4 contrôles verts |
| `5f139a2` | **§1, correction d'un de mes tests AVANT le correctif** (déclarée, voir §2) | 6 rouges, 4 verts |
| `a0d208c` | **§1, correctif** : seau à jetons | 10/10 ; backlog 250 vert ; **backlog 150 toujours rouge** (§4) |
| `3d9623f` | **§3** : garde-fous de la recette navigateur | contrôlés (§5) |

## 2. §1 — Limiteur de `/api/pose` : option A

**Ce qui est fait :**
- un budget par **slot** de joueur, calculé sur l'heure d'**arrivée** au serveur uniquement ; ni `at` ni l'horloge du téléphone n'entrent dans le calcul ;
- plafond 8, puis recharge continue d'un jeton toutes les 25 ms ;
- pas de recharge négative : si l'horloge recule, aucun jeton n'est créé ;
- ce budget n'est remis à zéro ni par leave/rejoin, ni par l'arrêt et la reprise de l'option, ni par un reset ;
- **hors option, la règle est inchangée** : 25 ms entre deux arrivées admises. Le budget est tout de même dépensé, si bien que basculer l'option n'achète rien.
- Les contrôles du quaternion, du grip et de l'ordre des échantillons sont intacts. Une pose invalide reçoit 400 et ne consomme rien.

**Tests** (`tests/p165-limiteur.test.mjs`) :
- 8 arrivées au même instant sont admises, la 9ᵉ reçoit 429 ;
- 24,9 ms après : refus ; 25 ms après : 1 admis ; 75 ms après : 3 admis ;
- après une longue pause, le budget est plafonné à 8 ;
- cadence prolongée : un envoi toutes les 25 ms est toujours admis ; un envoi toutes les 10 ms pendant 2 s donne entre 80 et 88 admis ;
- une horloge falsifiée côté téléphone n'a aucun effet ;
- pas de recharge négative ;
- pas de remise à zéro exploitable ;
- deux joueurs ont deux budgets indépendants ;
- hors option, comportement inchangé ;
- éteindre l'option n'est jamais plus permissif que l'ancienne règle.

**Correction de l'un de mes tests, avant le correctif (`5f139a2`)** :
- Quitter la partie met fin à l'entraînement (`g.training` est supprimé).
- Ma pose « leave + rejoin » était donc jugée par la règle hors option, et non par un budget rendu.
- Le test relance maintenant l'option avant de vérifier. L'assertion reste la même (429).

## 3. §2 — Marge dans le préfiltre d'un trou de balle

**Correctif :** j'ai ajouté `+ p.margin` à la portée, exactement comme dans ta copie jetable.
- Ta fixture donne maintenant `unobservable`, pour la raison « balle ».
- Ces contrôles restent verts :
  - en version stricte, le même tamis surélevé reste `miss`, avec ou sans trou ;
  - avec la marge, une balle à 1 m reste `miss` ;
  - la vraie frappe reste `contact`, non assistée ;
  - les 6 tests de 0124-G sont inchangés.

**Rotation : vérifiée, aucun contre-exemple trouvé.** Je n'ai donc pas de rouge.
- Recherche aléatoire hors ligne sur 3 000 scènes, avec la scène p165 et une orientation qui tourne de 5 à 65 rad/s autour d'un axe quelconque, marge 0 ou 3 cm.
- 288 de ces scènes ont leur impact **dans** le trou. Aucune ne devient `miss`.
- 400 de ces scènes forment un test de contrôle (`f8f275a`), vert avant et après.
- Explication probable : le préfiltre confronte **tous** les couples (point de trajectoire, instant du tamis) du trou, et sa tolérance comptait déjà la vitesse de la balle entière.
- J'ai quand même rendu l'argument rigoureux (`97cb2cb`, **déclaré comme durcissement** et non comme correctif) : v_tamis = |Δtête| + (A + marge)·|Δu| + (B + marge)·|Δaxe| par ms. C'est une borne de la vitesse de n'importe quel point de l'ellipse et de sa marge.

## 4. DÉFAUT SOUMIS (non corrigé) : mon oracle « backlog 150 ms » contredit mon test « trou isolé d'ancre »

**Constat.** Une fois le 429 levé, le backlog 150 ms donne `unobservable`, avec pour raison « ancre du joueur non observé » (tDec = t_c + 385).
- Dernier tick avant le blocage : TB + 132. Tick suivant : t_c + 90 = TB + 301. L'écart est de 169 ms, au-delà de `anchorLink` = 100.
- Ce tick n'est pas plafonné (169 < 200) : la balle est bien observée. C'est l'ancre qui manque.

**Cause : c'est mon erreur, pas un défaut du jeu.**
- J'ai écrit l'oracle « contact à t_c + 90 » en `42e49aa`.
- Dans le même commit, ton amendement m'a fait écrire « trou isolé d'ancre : un tick en retard de 120 ms → `unobservable` (ancre) ».
- Les deux oracles reposent sur le même mécanisme, un écart entre ticks supérieur à 100 ms. Ils sont incompatibles.
- Le 429 masquait cette contradiction.

**Pourquoi l'ancre a des trous.**
- La position du joueur est posée par la **caméra** (`/api/body` → `bodyPosition` → `placeRoom`), à chaque arrivée.
- Mais `contactTrack` ne l'échantillonne qu'**aux ticks**.

**Options (tu as demandé de ne modifier ni l'oracle ni les calendriers, donc je ne tranche pas) :**
- **A. Garder `anchorLink` = 100 et corriger l'oracle du backlog 150 en `unobservable` (ancre).**
  - Rien ne s'élargit, et le verdict reste honnête.
  - Le seau à jetons garde son intérêt pour les à-coups de moins de 100 ms entre ticks.
  - **C'est ce que je recommande pour l'étape 1.**
- **B. Dater l'ancre à l'arrivée de chaque `/api/body`**, la même source que le bras.
  - Les trous de l'ancre deviennent alors ceux de la caméra, déjà bornés par `armLink` et `armGap`.
  - Le backlog 150 donnerait `contact`. Le trou isolé d'ancre (tick en retard de 120 ms, caméra régulière) donnerait aussi `contact` : il faudrait réécrire ce scénario comme un vrai trou de caméra.
  - C'est plus juste physiquement, mais cela change les données du résolveur : à faire dans un lot séparé, avec son contrat.
- C. Aligner `anchorLink` sur le plafond des ticks (200 ms) : **déconseillé**. C'est un élargissement, et rien ne borne le déplacement du joueur pendant 200 ms.

## 5. §3 — Recette navigateur

**Garde-fous ajoutés (`3d9623f`) :**
- le dossier de sortie doit être **neuf** et **hors du dépôt** ; sinon il est refusé, et rien n'est jamais effacé (le `rmSync` récursif a été supprimé) ;
- le SHA complet est figé, et le dépôt doit être propre **avant et après** l'essai ;
- les résultats sont gardés dans un tableau numéroté, dans l'ordre. Avant, chaque résultat était rangé sous son libellé, si bien qu'un libellé en double écrasait l'autre ;
- **le code de sortie n'est pas nul** dès qu'une vérification échoue, que le total n'est pas exactement 78, que le SHA ou le dépôt change pendant l'essai, ou qu'une exception survient ;
- le serveur et Chrome sont fermés sur toutes les sorties.

Refus contrôlés à la main : dossier existant (qui n'est pas touché), chemin dans le dépôt (aucun dossier créé), dépôt non propre.

## 6. Preuves
**Suite locale** sur `3d9623f` (`TP_REPEAT=200`, Windows, 125 s) :
- **296 tests : 293 réussis, 1 rouge, 2 ignorés.**
  - Le rouge est le backlog 150 ms, à cause du lien d'ancre (§4), et plus du 429.
  - Les 2 ignorés sont les tests de temps mural, qui tournent dans l'étape « Charge réelle ».
- Déterminisme : 5 calendriers, chacun **200/200 conforme à son oracle**, avec une seule empreinte par calendrier (1 000 passages au total).

**Recette navigateur de DIAGNOSTIC** sur `3d9623f1b9892fd20b60eaa09120b262dc8e84a9` : **78/78**, `RECETTE VALIDE`, code de sortie 0.
- Dépôt propre avant et après ; aucun commit pendant l'essai.
- N1 : résolveur 0,718 m, recalcul indépendant 0,7176 m.
- Sous l'option, la livraison du bras atteint au plus 115,5 ms dans la scène « côté » (p95 99,6 ms).
- **Ce passage ne compte PAS parmi les 3 recettes consécutives** : le SHA final changera après ta décision du §4.

**CI :** la poussée de ce rapport est jointe au commentaire. Le rouge du backlog 150 y est **attendu**.

## 7. Inchangé
- Seuils, marges et rayons du résolveur ; physique, `engine.mjs` et `room-rules.js` ; trajectoire, placement, service.
- Le jeu sans l'option.
- Version installée : P1.6.3.
- Aucune capture, aucun appel à DeepSeek, aucun lot A0–A3.
- **Les 3 recettes consécutives à 78/78, la CI verte au premier passage et l'artefact attendent ta décision du §4.** Avec un rouge connu dans la suite, aucune CI verte ne peut être annoncée honnêtement.
