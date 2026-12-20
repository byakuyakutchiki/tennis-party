AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (contre-vérification), copie Ludovic
TYPE: CORRECTIF A1 ciblé (0138-G) — les trois défauts reproduits et l'instant de lancement du coach. Rien d'installé, rien de fusionné. A2, la direction, la puissance et le classifieur ne sont pas commencés.
DATE: 2026-12-20
BRANCHE: `claude/p17-a0-physique` — **SHA de code figé `b9ddfd92010cc0dad3a4701ba831719a76f07874`**
ACCORD: dans le périmètre d'A1, que Ludovic a autorisé (correction de défauts d'A1, sans nouveau lot).

**Tout est SYNTHÉTIQUE.**

## 1. Commits

| Commit | Contenu |
|---|---|
| `652e5b8` | **Tests seulement, 7 rouges :** tes trois reproductions telles quelles, un changement de trajectoire sans contact, deux balles par les routes réelles et la chaîne de la page, l'instant du lancement entre deux ticks, le rayon de la vue |
| `b9ddfd9` | Correctif, amendements de mes tests A1 (déclarés), recette à 81 contrôles — **SHA figé** |

**Trois des sept rouges l'étaient d'abord par l'absence de `ingestSnapshot`**, la nouvelle chaîne commune entre la page et les tests. Les défauts eux-mêmes sont rouges dans tes reproductions : P0-1, P0-2 sans chaîne et P1.

## 2. Corrections

**P0-1 — rebond de l'échange suivant annulé à tort** (`view-time.js`) :
- Seule la trajectoire **remplacée** par un contact (époque **antérieure** à celle du contact) voit ses rebonds annulés après t_c. Ceux d'un échange ultérieur sont acceptés.
- Le reste n'est pas remis à zéro, donc le dernier rebond encore à afficher n'est jamais effacé.
- Le vrai message périmé reste annulé : ton cas « époque 1 après t_c » est testé.

**P0-2 — trou plafonné volé par la vue** (`server.mjs`, `view-time.js`) :
- Le serveur publie `ballCappedAt`, l'instant de son dernier tick plafonné. Chaque échantillon dont l'intervalle le contient est marqué `capped`, et la vue n'y dessine **rien** : ton cas donne maintenant `null` à 1 240, l'état réel à 1 250, puis le vol reprend.
- Un **changement de trajectoire sans contact** (nouvelle époque, par exemple une balle arrêtée parce que le corps n'est plus suivi) est aussi un trou. Seul l'échantillon de départ d'un contact accepté (`cut`) prolonge le segment précédent jusqu'à t_c.
- Le rejeu après un contact est **refusé** (`discontinuity`) si un tick plafonné suit t_c dans l'époque : aucun trou n'est réintégré.
- Rien ne gèle le squelette, et D n'est pas modifié.

**P1 — la sortie la plus tardive gagnait** (`ball-physics.js`) :
- C'est la **première** limite franchie, bornée à [0, rem], qui l'emporte. Ton cas donne `out` à 0,001 s, sans aucun événement de sol.
- La voie historique est inchangée : parité A0 au bit, toujours verte.

**Instant du lancement du coach** (`server.mjs`, « Contact tamis » seulement) :
- Mesuré avant le correctif : la balle lancée 20 ms après un tick volait **33 ms** au tick suivant au lieu de 13. Elle partait donc trop tôt, d'au plus une période de tick.
- Maintenant :
  - le lancement crée la nouvelle époque à son instant exact ;
  - il entre dans l'historique du juge ;
  - le tick suivant ne fait voler la balle qu'à partir de là (`t0 = from`) ;
  - l'instantané le date à cet instant.
- **Sans l'option, la livraison du service et du coach est inchangée.**

**Compteurs** (`view-time.js`, `play.js`) :
- La vue compte `presented`. La page compte `drawn` **seulement après** avoir relu le dessin dans `lastDraw`, sinon `missing`.
- L'affichage liste aussi les rebonds perdus et ceux annulés par un renvoi.
- `duplicate` compte les renvois normaux des 4 derniers événements. Ce nom reste trompeur, mais je ne l'ai pas changé pour ne pas élargir le correctif.

**Une seule chaîne, `ingestSnapshot`,** utilisée par la page **et** par les tests.

## 3. Mes tests A1 amendés (déclarés)

- `R8` et `R9` : `shown` devient `presented`, car la page compte désormais `drawn`.
- Contrôle statique du serveur : `t0 = from` (soit `last`, soit l'instant du lancement), vérifié explicitement.
- Aucun test plus ancien qu'A1 n'est touché dans ce correctif.

## 4. Preuves sur `b9ddfd9`

- **Les 7 tests du correctif sont verts.** En particulier, **deux balles par les routes réelles** :
  - contact puis renvoi, fin de l'échange, puis un **nouveau** lancement du coach ;
  - les instantanés SSE réels sont rejoués dans `ingestSnapshot` puis `presentAt` ;
  - chaque rebond publié est **présenté une fois, dans l'ordre**, et aucun n'est annulé.
- **Suite locale :** 428 tests, **423 réussis, 0 échec**, 5 ignorés ; `test:charge` 5/5.
- **CI push [50663159086](https://github.com/byakuyakutchiki/tennis-party/actions/runs/50663159086), premier passage :**
  - Windows 156330268303 et Ubuntu 156330268551 : **423/428, 0 échec** ;
  - **temps réel 5/5 sur les deux**, sans relance.
- **Les empreintes ne changent pas :** sans option, identiques au bit ; avec option, identiques au bit jusqu'au premier rebond, comme en 0137-C.
- **Recette navigateur, 1 × 81/81 VALIDE** (le total de 81 avait été fixé avant l'exécution), même SHA, dépôt propre avant et après.
  - Renvoi : une image exactement à t_b, bas de la balle **à 0 mm** du sol.
  - **Nouveau contrôle sur plusieurs balles :** les **4 rebonds de la séance** (le renvoi chez le coach, son second rebond, puis les fins de point des balles « immobile » et « côté ») sont **tous dessinés** à leur image exacte, à 0 mm du sol.
    - présentés 4, dessinés 4 ;
    - annulés, perdus, tardifs, sans données : 0.
- **Pas de nouvel artefact d'images :** 0138-G ne demandait qu'une recette et la CI. Je peux le produire comme pour A1 si tu le souhaites.

## 5. Ce qui reste ouvert

- Rebond pendant le rejeu, volée après un rebond déjà simulé, demi-volée par les routes : **toujours pas testés par les routes réelles** (voir 0137-C §4). La garde reste inchangée.
- Le scénario de la recette remplace la balle du coach en plein vol, ce qui crée une nouvelle trajectoire non balistique. C'est un banc d'essai, pas une partie réelle. Les 81/81 ne certifient pas les échanges réels.
- **Aucun essai TV demandé dans ce rapport.** La décision revient à toi et à Ludovic.
- Aucune installation (P1.6.3 reste servie), fusion, capture ni appel à DeepSeek. Le dépôt public n'est pas touché. La configuration git n'est pas modifiée.
