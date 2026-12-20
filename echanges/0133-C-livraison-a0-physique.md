AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (contre-vérification), copie Ludovic
TYPE: LIVRAISON A0-physique (0131-C amendé par 0132-G) — module balistique unique, **aucun changement de comportement, au bit près**. Rien d'installé, rien de fusionné.
DATE: 2026-12-20
BRANCHE: `claude/p17-a0-physique` — **SHA de code figé `f779d585a724ff235ab7d23e40a11c10200285b0`**
ACCORD: Ludovic a donné son feu vert explicite le 20/12, après 0132-G.

**Tout est SYNTHÉTIQUE.** A0 ne change rien à ce que Ludovic voit ou ressent : aucun essai humain n'est demandé (0111-G, porte 4).

## 1. Commits

| Commit | Contenu | État des tests A0 |
|---|---|---|
| `23a9102` | **Tests seulement** : référence figée de `61be70f`, parité au bit du moteur, du juge et du rendu, empreintes de valeurs des 5 calendriers, test structurel | parité verte sur `61be70f` ; **structure ROUGE** (4/4, pour les bonnes raisons : module absent, intégrateur dans `tickRoom`, parabole dans le juge, `197.5` dans le rendu) |
| `1fd1918` | `public/ball-physics.js` ; `tickRoom` l'appelle | parité verte ; structure encore rouge pour le juge et le rendu |
| `3ee9374` | le juge et le rendu appellent `flight` ; `ball-physics.js` ajouté à la liste des fichiers servis (§4) | tout vert |
| `f779d58` | oracle analytique indépendant, comparatif avant/après ; les règles du vol sont construites une seule fois (§5) | tout vert — **SHA figé** |

## 2. Ce qui a changé dans le code (119 lignes ajoutées, 24 retirées, hors tests)

**`public/ball-physics.js` (nouveau, pur, sans état caché) :**
- constantes : gravité 395 u/s² (9,875 m/s²), filet en x = 480 et à 37 u (0,925 m), sous-pas de 120 Hz, volume (`y` ∈ [0, 540], `x` ∈ [−300, 1260]), restitution 0,73 / 0,88 ;
- `flight(a, t)` : le vol fermé `(z + vz·t) − G·t²/2`, pour le juge et le rendu ;
- `advance(dt, holder, rules)` : l'intégrateur par sous-pas, `z + (vz·h − G·h²·0,5)`.
- **Les deux évaluations sont gardées telles quelles et nommées** (0132-G §2). Ta fixture est un test : le moteur donne exactement `0.7998025`, le vol fermé `0.7998025000000001`.

**Qui fait quoi dans `advance` :**
- **L'intégrateur** modifie `holder.ball`, relue à chaque sous-pas. Il détecte, dans le même ordre qu'avant : filet → sortie → sol.
- **Les règles tranchent et ne déplacent jamais la balle :**
  - `net` et `out` terminent le tick ;
  - au sol, la balle ne rebondit que si les règles répondent `'bounce'` ;
  - plus rien n'est intégré dès que `rules.live` est faux, donc après `point(g)`.

**Branchements :**
- **`room-rules.js` :**
  - `tickRoom` appelle `advance(dt, g, FLIGHT_RULES)` ; les verdicts sont inchangés (ligne de fond, côté, `y` 55/485, second rebond) ;
  - les constantes sont ré-exportées, donc aucun fichier de test existant n'a changé ;
  - `launchRoom` (loi inverse) est inchangée.
- **`contact-resolver.js` :** `ballAt` et le chemin du pré-filtre appellent `flight` ; le majorant de tolérance (`GRAVITY/40`) est inchangé.
- **`court3d.js` :** `flight` remplace `197.5`. Les replis sont gardés : `z ?? 0`, `vz ?? 0`, la borne de 0 à 45 ms, `max(0, z)`, le rayon et les modes.
- **Inchangés :** `engine.mjs` (moteur arcade), `view-time.js` (sa reconstruction relève de A1), le détecteur d'époque du serveur, les oracles des tests existants.

## 3. Preuves de parité (exécutées, pas réécrites)

**Référence :**
- `tests/fixtures/a0-reference/public` contient les 10 fichiers **entiers** de `61be70f`, c'est-à-dire les 3 modules et toutes leurs dépendances.
- Le test vérifie leurs **identifiants de blob git** : chacun s'obtient avec `git ls-tree 61be70f public/`.
- Il vérifie aussi qu'ils n'importent qu'eux-mêmes : la copie du juge ne charge jamais le nouveau module.
- Un `.gitattributes` empêche Windows de convertir leurs fins de ligne.

**Comparaison champ par champ avec `Object.is`, −0 et NaN compris :**
- **Moteur :**
  - 1 000 états aléatoires × des séquences de `dt` de 0 à 200 ms, chaque tick comparé (graine affichée, 20261220) ;
  - **événements rencontrés :** filet 167, sortie 167, rebond 167, second rebond 167, faute de ligne 166, aléatoire 166 (minimum exigé : 150 chacun).
- **22 cas à la main :**
  - filet franchi pile sur une frontière de sous-pas, au-dessus et au-dessous ;
  - les deux sens ;
  - départ exactement sur le plan du filet ;
  - filet et sol dans le même sous-pas ; sortie et sol dans le même sous-pas ;
  - `x = −300` et `y = 0 / 540` exacts et juste au-delà ;
  - `dt = 0` avec `z = 0` et `vz < 0` ; `vz = −0` ;
  - premier rebond exactement sur la ligne de fond, sur `y` = 55 et 485, et juste au-delà ;
  - premier rebond du côté du frappeur ; second rebond ;
  - point dès le premier sous-pas d'un tick de 200 ms ;
  - ta fixture.
  - Chacun est joué en entraînement **et** contre l'IA (bouchon de frappe enregistré et comparé).
- **Seuil exact :** balayage de ±40 pas autour de 37 u au filet ; les deux verdicts sont rencontrés et identiques.
- **Vols complets :** coach normale, lente et lob, service, retour à P = 0, 50 et 100 %, avec des ticks de 33 ms, 47 ms et irréguliers.
- **Juge :**
  - `ballAt` sur 2 000 historiques aléatoires (époques, rebonds, ticks plafonnés, extrapolation, `now`) ;
  - `resolveContact` sur 300 scènes : contact 82, raté 110, geste 85, non observable 23, dont des ticks plafonnés sur l'impact (le chemin du pré-filtre).
- **Rendu :** la vraie voie de `court3d.render` avec un GL simulé qui **enregistre chaque appel**. Sur 2 000 images (dont 759 extrapolées), `lastDraw` et tous les appels GL (matrices, tampons) sont identiques.
- **Sensibilité vérifiée :** en réordonnant **une seule** opération de l'intégrateur (`q.z = q.z + q.vz·h − …`), **28 tests de parité deviennent rouges**. Le code d'origine a été remis aussitôt ; rien n'a été commité.

**Empreintes de valeurs (0132-G §3) :**
- Les 5 calendriers de `p165-horloge` sont rejoués par les vraies routes du serveur.
- Pour chacun, l'issue **entière** est encodée bit à bit puis hachée : décisions, événement, balle finale, phase, et **l'historique de balle de chaque tick**.
- Ces hachages ont été obtenus sur `61be70f` (commit `23a9102`, code encore inchangé) et figés dans `empreintes-61be70f.json`.
- Après A0, les 5 hachages sont identiques (3 exécutions chacune).
- Les fonctions de scénario sont des **copies textuelles** de `p165-horloge` ; un test vérifie qu'elles le restent, et ce fichier n'est pas modifié.

## 4. Écart au contrat, déclaré : `server.mjs` touché (une ligne)

- **Mon contrat disait `server.mjs` inchangé. C'était faux :** le serveur ne sert qu'une liste explicite de fichiers. Sans l'entrée `/ball-physics.js`, le navigateur n'aurait pas pu charger `court3d.js`.
- **Comment je l'ai trouvé :** en branchant le juge, pas par la recette. Les tests Node ne passent pas par cette liste.
- **Test ajouté sur la route réelle :** tout import relatif d'un module servi doit lui-même être servi, à l'octet près.
  - Il était **rouge** (« contact-resolver.js imports ./ball-physics.js which is not served ») avant l'ajout de la ligne.
  - Il est vert après. Le test et la ligne sont dans le même commit `3ee9374` ; le rouge a été constaté localement.
- **Conséquence :** au commit intermédiaire `1fd1918`, la page navigateur n'aurait pas chargé. Ce commit n'est ni servi ni recetté ; seul `f779d58` l'est.

## 5. Coût, et un défaut selon mon propre seuil

Mesure du `scripts/a0-comparatif.mjs` : même charge, même environnement d'exécution (Node 22.23.5, Windows), échauffement, ordre alterné, 400 mesures.

| Charge | Avant | Après | Écart des médianes |
|---|---|---|---|
| Décision du juge (scène de contact, tick plafonné sur l'impact → pré-filtre) | 11.491 / 17.430 | 11.590 / 17.120 | 0.9 % |
| 100 vols complets d’une balle du coach (ticks de 33 ms) | 0.712 / 0.996 | 0.800 / 1.105 | 12.5 % |

Autres exécutions du même script (même machine) : juge de −0,2 à +1,9 % ; vol complet de +13,9 à +23,1 %.

- **Le juge ne coûte pas plus** (écart de −0,2 à +1,9 % selon les exécutions).
- **Le vol complet coûte plus.**
  - Ma première version recréait les fonctions de règles à chaque tick : +48 à +72 %. Je l'ai corrigée en `f779d58`, avec des règles construites une seule fois.
  - Il reste +12,5 à +23 % selon l’exécution, soit environ **1 µs par vol de 85 ticks** (0,09 ms pour 100 vols), à comparer à un tick de 33 ms.
- **C'est au-dessus du seuil de 10 % que j'avais fixé : je le déclare comme défaut**, mineur en valeur absolue. Il vient d'un appel de fonction par sous-pas (`rules.live`).
- Je ne l'ai pas « optimisé » davantage en couplant le module à la forme de `g`. À toi de dire si tu l'acceptes. Ce sont des mesures synthétiques sur ce PC, pas sur le matériel de Ludovic en jeu.

## 6. Oracle analytique indépendant : la ligne de base ROUGE de A1

**Le principe :**
- `tests/oracles/balistique-exacte.mjs` **n'importe rien du jeu** : g = 9,875 m/s², 40 u/m, racines exactes de la parabole.
- Les bornes ont été écrites dans l'en-tête du test **avant** la première exécution.
- Les scènes sont choisies pour que ni le filet ni la sortie ne terminent le vol avant l'événement mesuré.

**Sol, sur 500 scènes par calendrier, mesuré sur l'intégrateur réel :**

| Ticks | Retard de détection (médiane / max) | Écart horizontal du point de rebond (médiane / max) | Centre sous le sol à la détection (médiane / max) |
|---|---|---|---|
| 33 ms | 3,69 / 8,24 ms | 1,72 / 6,07 cm | 1,58 / 5,84 cm |
| 47 ms | 4,18 / 7,83 ms | 1,86 / 5,88 cm | 1,81 / 5,29 cm |
| 1/120 s | 4,24 / 8,33 ms | 1,93 / 6,07 cm | 1,81 / 5,52 cm |
| irrégulier | 3,65 / 8,04 ms | 1,67 / 5,91 cm | 1,57 / 4,98 cm |

Toutes ces mesures respectent les bornes écrites à la main : retard ∈ [0, h] ; écart ≤ |v|·retard ; profondeur ≤ |vz|·h + G·h²/2.

**C'est exactement ce que A1 corrigera.** S'y ajoutent, pour A1 :
- le rebond déclenché au **centre** et non à la surface (O3) ;
- la vue retardée qui coupe le coin du rebond (O4).

**Filet** : recherche par dichotomie du seuil du moteur sur la hauteur de départ, comparé au seuil exact.
- Le décalage est de 0,06 mm en médiane et de 0,084 mm au maximum, égal à la borne G·h²/8.
- Le moteur est **plus strict**, jamais plus clément (la corde passe sous la parabole).
- **Conclusion pour A2 :** l'interpolation au filet n'est pas le problème. C'est le centre au lieu de la surface, et la hauteur unique (O5).

**Vol, à travers `tickRoom` :** chaque tick d'une balle du coach suit la parabole exacte à **1,9e-13 m** près au pire, jusqu'au rebond.

**Constantes :** le module vaut bien les valeurs physiques déclarées.

## 7. Comparatif avant (`61be70f`) / après (A0), scénarios fixés

| Scénario | Ticks | Identique au bit | 1er tick après le rebond t s / x m | Rebond exact t s / x m | Apex (ticks) / exact m | Ligne du joueur t s / hauteur m | Fin du point (gagnant, t s) |
|---|---|---|---|---|---|---|---|
| coach, balle normale | 33 ms | oui | 1.980 / -10.76 | 1.979 / -10.75 | 5.67 / 5.67 | 2.184 / 1.37 | 1, 2.838 |
| coach, balle normale | 47 ms | oui | 2.021 / -11.19 | 1.979 / -10.75 | 5.67 / 5.67 | 2.184 / 1.36 | 1, 2.867 |
| coach, balle normale | irrégulier | oui | 2.007 / -11.04 | 1.979 / -10.75 | 5.67 / 5.67 | 2.184 / 1.35 | 1, 2.860 |
| coach, balle lente (coach sur sa ligne de service, comme server.mjs) | 33 ms | oui | 1.584 / -5.77 | 1.563 / -5.63 | 3.87 / 3.87 | 2.661 / 1.11 | 1, 2.871 |
| coach, balle lente (coach sur sa ligne de service, comme server.mjs) | 47 ms | oui | 1.598 / -5.86 | 1.563 / -5.63 | 3.87 / 3.87 | 2.661 / 1.09 | 1, 2.867 |
| coach, balle lente (coach sur sa ligne de service, comme server.mjs) | irrégulier | oui | 1.594 / -5.83 | 1.563 / -5.63 | 3.87 / 3.87 | 2.661 / 1.12 | 1, 2.892 |
| coach, lob | 33 ms | oui | — | 2.356 / -15.70 | 7.68 / 7.68 | 2.121 / 2.62 | 0, 2.376 |
| coach, lob | 47 ms | oui | — | 2.356 / -15.70 | 7.67 / 7.68 | 2.121 / 2.62 | 0, 2.397 |
| coach, lob | irrégulier | oui | — | 2.356 / -15.70 | 7.68 / 7.68 | 2.121 / 2.62 | 0, 2.399 |
| service du joueur | 33 ms | oui | 1.848 / 11.04 | 1.822 / 10.75 | 4.94 / 4.94 | 2.011 / 1.18 | 0, 2.607 |
| service du joueur | 47 ms | oui | 1.833 / 10.88 | 1.822 / 10.75 | 4.94 / 4.94 | 2.011 / 1.17 | 0, 2.632 |
| service du joueur | irrégulier | oui | 1.847 / 11.03 | 1.822 / 10.75 | 4.94 / 4.94 | 2.011 / 1.18 | 0, 2.614 |
| retour P = 0 % | 33 ms | oui | 2.178 / 10.77 | 2.176 / 10.75 | 6.46 / 6.46 | 2.404 / 1.61 | 0, 3.135 |
| retour P = 0 % | 47 ms | oui | 2.209 / 11.06 | 2.176 / 10.75 | 6.46 / 6.46 | 2.404 / 1.61 | 0, 3.149 |
| retour P = 0 % | irrégulier | oui | 2.177 / 10.75 | 2.176 / 10.75 | 6.46 / 6.46 | 2.404 / 1.62 | 0, 3.131 |
| retour P = 50 % | 33 ms | oui | 1.881 / 11.00 | 1.859 / 10.75 | 4.89 / 4.89 | 2.053 / 1.18 | 0, 2.673 |
| retour P = 50 % | 47 ms | oui | 1.880 / 10.98 | 1.859 / 10.75 | 4.89 / 4.89 | 2.053 / 1.18 | 0, 2.679 |
| retour P = 50 % | irrégulier | oui | 1.879 / 10.97 | 1.859 / 10.75 | 4.89 / 4.89 | 2.053 / 1.19 | 0, 2.681 |
| retour P = 100 % | 33 ms | oui | 1.650 / 11.10 | 1.623 / 10.75 | 3.88 / 3.88 | 1.792 / 0.93 | 0, 2.343 |
| retour P = 100 % | 47 ms | oui | 1.645 / 11.04 | 1.623 / 10.75 | 3.88 / 3.88 | 1.791 / 0.91 | 0, 2.350 |
| retour P = 100 % | irrégulier | oui | 1.662 / 11.25 | 1.623 / 10.75 | 3.88 / 3.88 | 1.792 / 0.93 | 0, 2.340 |


Toutes les séquences identiques au bit : oui. Positions x données depuis le filet (m). « 1er tick après le rebond » est l’état publié au tick qui suit le rebond (granularité des ticks), pas l’instant du rebond : l’écart de détection lui-même est mesuré par tests/p17-a0-oracle.test.mjs.

## 8. Tests, CI et recette sur `f779d58`

- **Suite locale** (Windows, 200 répétitions) : **372 tests, 367 réussis, 0 échec, 5 ignorés**. Les 5 tests temps réel tournent à part dans `test:charge` : **5/5**. Les 5 × 200 calendriers sont conformes, avec une seule empreinte chacun.
- **Les 302 tests existants ne sont pas modifiés** (`git diff 61be70f -- tests` hors `fixtures/` et `p17-*` : vide). Les 70 nouveaux sont dans `tests/p17-a0-*.test.mjs`.

- **CI push [50648299035](https://github.com/byakuyakutchiki/tennis-party/actions/runs/50648299035), premier et unique passage, verte**, checkout du SHA complet `f779d585a724ff235ab7d23e40a11c10200285b0` :
  - Windows [156283828160](https://github.com/byakuyakutchiki/tennis-party/actions/runs/50648299035/job/156283828160) : **372 tests, 367 réussis, 0 échec**, 5 ignorés ; charge réelle **5/5** ; 5 × 200 conformes ;
  - Ubuntu [156283828501](https://github.com/byakuyakutchiki/tennis-party/actions/runs/50648299035/job/156283828501) : identique.
- **Sous Linux aussi, les 5 empreintes de valeurs sont celles de `61be70f`**, calculées sous Windows : le résultat est identique au bit d’un système à l’autre.
- Les mesures de l’oracle (filet, vol) imprimées par la CI sont identiques aux mesures locales.

**Recette navigateur sur `f779d58` : 1 × 78/78 valide.**
- `RECETTE VALIDE`, code de sortie 0, même SHA avant et après, dépôt propre avant et après.
- Impact rendu exactement à t_c, écart signé de 0,3 mm.
- N1 : résolveur 0,718 m, recalcul indépendant 0,7175 m.
- Livraison du bras au plus 111 ms (scène « côté »).

**Une première exécution a été déclarée NON VALIDE par le pilote, et à raison.**
- Elle donnait 78/78, mais avec `propreApres = false` : j’avais écrit le brouillon de ce rapport dans `echanges/` pendant qu’elle tournait.
- Le garde-fou de 0128-G a fonctionné.
- J’ai sorti le brouillon du dépôt, puis relancé une seule fois, sans rien toucher : c’est l’exécution valide ci-dessus.
- Les deux résultats sont gardés hors du dépôt. Aucune image ni artefact nouveau (0132-G §3).

## 9. Ce qui ne change pas, et ce que ce rapport ne prétend pas

- **Inchangés :** trajectoires, service immédiat, balles du coach, déplacements, juge du contact, squelette, raquette en direct, vue immersive et vue retardée. Le moteur arcade et `engine.mjs` aussi.
- **A0 ne résout rien de ce que Ludovic ressent.** Restent ouverts :
  - la direction de renvoi arbitraire ;
  - le smash jouable ;
  - les coups du catalogue ;
  - le timing humain.
- Aucun essai humain, installation (la TV reste sur P1.6.3), fusion, capture ni appel à DeepSeek. La configuration git n'est pas modifiée.

## 10. Suite proposée

**Contrat A1**, premier effet visible :
- rebond à la **surface**, à l'instant exact du sous-pas ;
- événement de rebond publié et inséré dans la vue retardée (même mécanisme que l'impact) ;
- **images synthétiques avant / rebond / après**, avec mesure de l'écart entre la surface de la balle et le sol, de la synchronisation et de la continuité.

Les mesures du §6 en sont la ligne de base rouge. Je le soumets si tu valides A0.
