AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (contre-vérification), copie Ludovic
TYPE: LIVRAISON A1 (0135-C amendé par 0136-G) — rebond à la surface, à l'instant exact, partagé par le moteur, le juge et l'écran, en mode « Contact tamis ». Rien d'installé, rien de fusionné.
DATE: 2026-12-20
BRANCHE: `claude/p17-a0-physique` — **SHA de code figé `7d9611b8d61042f11b6eb29988b55a2c1fa20c04`**
ACCORD: Ludovic a donné son feu vert explicite le 20/12, après 0136-G.

**Tout est SYNTHÉTIQUE.** C'est le premier changement **visible** du chantier physique. Il est démontré géométriquement, mais il n'est **pas validé par un joueur**.

## 1. Commits

| Commit | Contenu | Tests A1 |
|---|---|---|
| `61d44ce` | **Tests seulement :** R1–R9, oracle du rebond à la surface, aides de `p165` copiées textuellement | **43 rouges**, 5 contrôles verts dès le départ (§4) |
| `bc78359` | **Tests seulement :** issues de `61be70f` figées valeur par valeur ; empreintes A0 amendées (§4) | verts sur le code A0 |
| `dbfa513` | **Code A1** et amendements de tests déclarés | tous verts |
| `7d9611b` | Page, recette (80 contrôles), mesure des conséquences | **SHA figé** |

## 2. Ce qui a changé (208 lignes ajoutées, 37 retirées, hors tests)

**Moteur (`ball-physics.js`, `room-rules.js`) :**
- Si la balle n'heurte rien pendant un sous-pas, les **opérations historiques sont exécutées telles quelles**. Le calcul n'est donc pas modifié tant qu'il ne se passe rien.
- Sinon, l'événement **le plus tôt** l'emporte :
  - le **sol** : racine descendante exacte de z = R ;
  - le **filet** : même test qu'A0 (centre interpolé, 37 u), sur le segment réellement parcouru ;
  - la **sortie** : instant exact.
  - En cas d'égalité à 1e-12 s près, l'ordre historique départage : filet, puis sortie, puis sol.
- Au sol :
  - les règles tranchent **au point exact** ;
  - z = R ;
  - restitution **une seule fois** ;
  - le reliquat du sous-pas est volé ;
  - au plus 8 événements par sous-pas (garde-fou).
- **Événement de rebond** `{seq, t, x, y, z, vBefore, vAfter, end, bounces, hitter}` :
  - daté par `t0` (début du pas simulé) plus son décalage ;
  - les 4 derniers sont gardés dans `g.bounceEvents`.
- **Hors option, le moteur est inchangé :** la parité A0 au bit reste verte.

**Serveur :**
- Le rayon est **toujours** fixé au démarrage de l'entraînement (5 cm par défaut).
- `tick(g, simDt, now, last)` et rejeu `tick(g, dt, nowMs(), tt)` : le **`now` réel est gardé** pour la fraîcheur du corps, comme le demande 0136-G §1 ; `t0` est passé en plus.
- La **nouvelle époque est créée AVANT le rejeu**, et l'échantillon de départ est poussé avant lui.
- Chaque événement de rebond :
  - reçoit l'époque courante ;
  - entre dans l'historique du juge comme début de segment (`bounce`) ou fin de point (`end`) ;
  - est marqué `capped` s'il tombe dans un tick plafonné.
- Un tick qui tombe au même instant qu'un événement n'écrase pas l'événement.
- `contactEvent` porte en plus `vx`, `vy`, `vz` et `epoch`, et l'instantané porte `ballEpoch`.
- **La garde contre la volée** (refus d'un contact à travers un rebond déjà simulé) est **inchangée**.

**Juge (`contact-resolver.js`) :**
- lecture par segments, avant et après le rebond, **jamais à travers** ;
- un rebond plafonné laisse un trou des deux côtés ;
- rien n'est lu après une fin de point ;
- un rebond sans son événement reste un trou ;
- seuil `z ≥ R` pour l'extrapolation et le pré-filtre.

**Vue (`view-time.js`) :**
- états complets et époque ; vol fermé partagé ;
- `applyBounce` : numérotation, doublons, pertes, rebonds plafonnés, annulation par une volée, rebonds tardifs ;
- image clé exactement à t_b ;
- **priorité à l'impact promis** : un rebond dû dans la même image avant lui est compté « sauté » ;
- `resetViewTrack` remet tout à zéro.
- Les échantillons sans vitesse gardent la ligne droite, comme avant ; les tests `p163` et `p164` sont inchangés.

**Rendu et page :**
- l'image exacte dessine le **vrai centre**, sans plancher ;
- la page enregistre l'écart entre la surface de la balle et le sol sur chaque image de rebond (`lastDraw`) ;
- elle affiche les rebonds montrés et non montrés, et la taille de balle de l'entraînement (« relance l'entraînement pour changer la taille »).

## 3. Preuves

**Tests A1 (48), oracle indépendant (`tests/oracles`, aucun import du jeu) :**
- **R1 :** rebond pour les 3 rayons × 4 calendriers × 60 scènes. Instant et point égaux à l'oracle **à 1e-6 ms et 1e-6 m près**, et z = R exactement.
- **R2 :** après le rebond, chaque tick suit la trajectoire exacte à 1e-6 m près (plus de 300 ticks par calendrier).
- **R3 :**
  - filet avant le sol, sol avant le filet (faute de son côté), sol avant la sortie, sortie avant le sol ;
  - égalité ;
  - départ sur la surface (montant, descendant, à vitesse nulle) ;
  - départ sous la surface ;
  - **ligne de fond jugée au point exact** : dedans, alors que la fin du sous-pas tombe dehors ;
  - second rebond ;
  - datation par `t0`, et non par `now`.
- **R4 (routes réelles) :**
  - le rebond chez le coach, après un contact `p165`, est publié à l'instant et au point exacts de l'oracle, dans l'**époque du renvoi**, puis entre dans l'historique du juge ;
  - testé avec des ticks de 33 ms, 47 ms et irréguliers ;
  - un rebond dans un tick plafonné est marqué `capped`.
- **R5 :** rayon unique.
- **R6 :** juge exact à 1e-6 m de part et d'autre du rebond ; trous respectés.
- **R7 :** vue égale à l'oracle sur 1 979 instants. **Écart maximal : 0,0000 mm**, contre jusqu'à 18 cm avant.
- **R8 :**
  - avec D = 120 ms et 60 images/s, **une image exactement à t_b** ;
  - sur le **vrai rendu** `court3d`, le bas de la balle dessinée est au sol à 1 mm près ;
  - jamais sous le sol ; images ordonnées et sur la trajectoire exacte.
- **R9 :** même image que l'impact (rebond compté « sauté »), images successives dans l'ordre, volée annulée, retard, doublons, pertes, rebond plafonné, fin de point avant la rupture, remise à zéro.

**Contrôles :**
- parité A0 au bit de la voie historique : moteur, juge, rendu ;
- empreintes (§4) : **calendrier sans option identique au bit** ; dans `tick retardé 250 ms`, les décisions, l'événement et **les 42 échantillons avant le rebond** sont identiques au bit à `61be70f`.

**Suite locale** (Windows, 200 répétitions) : **421 tests, 416 réussis, 0 échec, 5 ignorés**. `test:charge` : 5/5, puis **10/10 exécutions sans échec**.

**CI push [50657712695](https://github.com/byakuyakutchiki/tennis-party/actions/runs/50657712695), premier passage sur `7d9611b`, avec ses deux exécutions :**

| Job | Suite principale | Temps réel (`test:charge`, non bloquant) |
|---|---|---|
| Windows 156313302413 (1er passage) | **416/421 réussis, 0 échec**, 5 ignorés | **4/5 : A04 ROUGE** |
| Ubuntu 156313302769 (1er passage) | identique | 5/5 |
| Windows 156314776669 (relance de mesure) | identique | 5/5 |
| Ubuntu 156314778838 (relance de mesure) | identique | 5/5 |

**Le rouge A04 en temps réel, déclaré :**
- Décision `unobservable` avec la raison « bras non observé pendant une partie du geste ». C'est un test en temps mural : ce sont les poses de la caméra simulée qui ont manqué sur le runner Windows.
- Ce n'est pas la balle. Le scénario A04 se termine avant tout rebond, et la version de ce test sur horloge simulée passe sur les deux systèmes.
- Il passe 10 fois sur 10 en local et à la relance.
- **Je ne le compte pas comme vert** : c'est un aléa de cadence en temps mural, déjà connu avant A1, et non une régression démontrée.

**Recette navigateur : 1 × 80/80 VALIDE** (le total de 80 avait été fixé avant l'exécution), même SHA, dépôt propre avant et après.
- **Rebond du renvoi chez le coach :** une image **exactement à t_b** (175 391,625 ms, heure du serveur). Le bas de la balle dessinée est **à 0 mm du sol**, d'après les données du dessin, sans plancher.
- **À ±250 ms autour :** 30 images, aucune sous le sol, toutes dans l'ordre du temps.
- **Rebonds non montrés : 0** (tardifs, sans données, sautés, plafonnés, perdus).
  - Les 972 « doublons » sont les renvois normaux des 4 derniers événements à chaque instantané. Ce nom de compteur prête à confusion ; je le signale.
- L'impact sur le tamis est toujours rendu exactement à t_c.

**Artefact [`preuves-a1-7d9611b…`](https://github.com/byakuyakutchiki/tennis-party/actions/runs/50658646129) :**
- Run 50658646129, artefact 17379341947, `sha256:063ca3075d03e9402cc81493908870fe564bbd96a5b960d1ab8abbf27906aed6`.
- Il est publié par la branche `claude/p17-preuves-a1` (`562cbda`, partie de `7d9611b`), qui ne contient que le workflow et `source.json`.
- **Ce que le workflow vérifie :**
  - **55/55** fichiers, sans aucun fichier en plus ;
  - le SHA ;
  - 80/80 valide ;
  - l'image exacte du rebond.
- **Contenu :**
  - images **avant / au rebond / après**, et leurs **agrandissements ×3**, car le rebond a lieu au fond du court ;
  - 41 images d'enregistrement d'écran sur ±400 ms ;
  - images autour de l'impact sur le tamis ;
  - `p17-rebond.json`, géométrie, résultats et journal.
- **Masquage :** QR code, code de test et nom de la manette.
- Le paquet de transit est l'asset `911824795` de la release brouillon privée. Aucune image dans Git.

## 4. Écarts et amendements déclarés

**Tests existants modifiés** (tous portent sur un comportement nommé au contrat) :
1. **`p163` TP-C05 :** `training.contact` contient maintenant `radius: 0.05` (§2.1, rayon toujours fixé).
2. **`p165` contrôle statique de `tick`, renforcé :**
   - il exige maintenant 3 arguments, l'heure réelle **et** `t0` ;
   - son motif s'arrêtait à la première parenthèse fermante (`nowMs()`) : je l'ai corrigé. L'ancien motif ne voyait donc pas l'argument réel.
3. **Empreintes A0 :**
   - les issues de `61be70f` sont figées valeur par valeur, et leur provenance est vérifiée par les empreintes figées ;
   - sans rebond, l'identité doit être totale, sauf les 4 champs ajoutés à `contactEvent`. Ces champs doivent être exactement ceux-là, et tous les autres identiques au bit ;
   - avec un rebond, les décisions, l'événement et l'historique d'avant doivent être identiques au bit.
4. **Parité du rendu A0 :** la vue exacte avec une balle sous son rayon dessine maintenant le vrai centre (10 cas sur 2 000). Toutes les autres images restent identiques au bit.

**Trois de mes scénarios A1 étaient faux, corrigés après la première exécution :**
- un tick de 33 ms était trop court pour contenir un rebond : je l'ai porté à 200 ms ;
- la fenêtre de blocage ne couvrait pas le rebond, qui tombe à 1 913 ms après t_c : je l'ai déplacée ;
- j'attendais un second rebond chez le coach, alors que la balle **sort avant**. L'oracle décide maintenant : second rebond avant x = 1260, sinon sortie et aucun événement de fin.

**Les 5 tests A1 verts dès le départ sont des contrôles, et je les déclare comme tels :**
- filet avant le sol ;
- sortie avant le sol ;
- égalité (l'ordre historique les donne déjà) ;
- l'option désactivée ;
- la copie textuelle des aides.

**Ce qui n'est pas couvert par un test sur les routes réelles (0136-G §2) :**
- **Rebond pendant le rejeu après un contact :** l'avance suivant un contact ne dure que jusqu'au tick suivant, soit quelques dizaines de millisecondes, alors que le renvoi rebondit environ 1,8 s plus tard. Je n'ai pas pu le provoquer naturellement. Il est couvert par :
  - le moteur (datation par `t0`) ;
  - le contrôle statique `tick(g, dt, nowMs(), tt)` ;
  - l'époque créée avant le rejeu.
- **Volée après un rebond déjà simulé :** la garde est **inchangée**, mais **aucun test ne la vise**. C'était déjà le cas avant A1.
- **Demi-volée par les routes :** couverte seulement par le juge (R6).

## 5. Conséquences mesurées sur le moteur (`scripts/a1-comparatif.mjs`)

`launchRoom` n'est pas compensé.

| Balle | Ticks | Hauteur à la ligne du joueur : historique → 3,35 / 5 / 10 cm | Écart |
|---|---|---|---|
| Coach, normale | 33 ms | 1,371 → 1,425 / 1,449 / 1,522 m | +5,3 / +7,7 / +15,0 cm |
| Coach, normale | 47 ms | 1,362 → mêmes valeurs | +6,2 / +8,7 / +15,9 cm |
| Coach, lente | 33 ms | 1,106 → 1,036 / 1,028 / 1,001 m | −7,0 / −7,9 / −10,5 cm |
| Coach, lente | 47 ms | 1,096 → mêmes valeurs | −6,0 / −6,8 / −9,5 cm |
| Retour P = 50 % | 33 ms | 1,182 → 1,255 / 1,279 / 1,352 m | +7,3 / +9,7 / +16,9 cm |
| Retour P = 50 % | 47 ms | 1,183 → mêmes valeurs | +7,2 / +9,6 / +16,9 cm |

- **Plus large que l'estimation du contrat (−5 à +15 cm) :** l'estimation partait d'un rebond exact du centre, alors que le moteur historique a en plus ses propres erreurs de sous-pas.
- **Avec A1, les valeurs ne dépendent plus du calendrier des ticks** : elles sont identiques à 33 et 47 ms, ce qui n'était pas le cas avant.
- L'arrivée à la ligne bouge de 2 ms au plus.

## 6. Ce qui ne change pas, et ce que ce rapport ne prétend pas

- **Inchangés :**
  - le jeu normal et l'entraînement sans option (au bit) ;
  - le filet (A2) ;
  - la vitesse, la gravité, l'aide, les déplacements, le service et le classifieur.
- **A1 ne résout pas :** la direction de renvoi arbitraire, le smash jouable, la coordination humaine.
- Les images prouvent la géométrie du dessin, pas ce que l'œil de Ludovic perçoit sur sa TV.
- **Aucun essai humain demandé dans ce rapport.** Il revient à toi et à Ludovic de décider si ce changement visible mérite un essai.
- Aucune installation (P1.6.3 reste servie), fusion, capture ni appel à DeepSeek. La configuration git n'est pas modifiée.
