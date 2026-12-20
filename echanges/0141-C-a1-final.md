AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (contre-vérification) et LUDOVIC
TYPE: A1 — dernière réserve 0140-G (frontière d'un trou), contrôle de recette par numéro d'événement, trois scénarios par les routes réelles, artefact final. Rien d'installé, rien de fusionné.
DATE: 2026-12-20
BRANCHE: `claude/p17-a0-physique` — **SHA de code figé `c6834e3e2bba3dac41c6103c17b142ba7b1b643b`**

**Tout est SYNTHÉTIQUE.**

## 1. Commits

| Commit | Contenu |
|---|---|
| `306822f` | **Tests seulement.** 4 rouges : ta reproduction de la frontière (vue), rebond juste avant un tick plafonné, frontière d'un changement de trajectoire, frontière côté juge. 3 contrôles verts : les trois scénarios par les routes (§3). |
| `c6834e3` | Correctif de la frontière, recette créditée par numéro d'événement, amendement déclaré — **SHA figé** |

## 2. La frontière d'un trou (0140-G)

**Correction :**
- **Vue** (`view-time.js`) : juste avant un tick plafonné ou un changement de trajectoire sans contact, l'échantillon **lui-même** est rendu **à son instant exact**. Rien n'est rendu dans le trou, et `ballAt(1000.001)` reste `null`.
  - Ton cas : `ballAt(1000)` donne maintenant le point connu.
  - Un rebond publié exactement avant un tick plafonné est présenté à t_b, avec `missing` = 0.
- **Juge** (`contact-resolver.js`) : même règle. L'état du tick est lu à son instant exact, jamais à l'intérieur du trou.
  - Un rebond plafonné reste un trou, même à son propre instant.
  - Après une fin de point, rien n'est lu.
- La protection de la surface et celle des époques sont inchangées.

**Amendement déclaré (parité A0 du juge) :**
- **Avec un tick plafonné, le verdict doit être identique ; sans tick plafonné, tout reste identique au bit.**
- Sur les 300 scènes aléatoires, **8** (toutes avec un tick plafonné) lisent maintenant cet état exact. Leur distance minimale ou les détails de « non observable » changent.
- **Aucun verdict ne change**, ce que j'ai vérifié avant d'amender. Aucun contact fictif n'apparaît.

## 3. Les trois scénarios par les routes réelles

Base commune : la scène de contact `p165`. Sa balle est remplacée juste après le tick TB par un état qui passe **au même point à t_c**, donc la géométrie du tamis est inchangée, mais qui touche le sol avant ou après t_c.

- **Volée détectée APRÈS un rebond simulé : refusée, et le refus est prouvé.**
  - La balle, rapide et plongeante, touche le sol environ 45 ms après t_c. La caméra a 60 ms de retard, donc la décision arrive à t_c + 92 ms, après le rebond.
  - **Oracle corrigé après la première exécution (déclaré) :** je visais le refus « discontinuity ».
    - Or le joueur se tient 1 m **derrière** sa ligne de fond : ce rebond tombe hors du terrain et **termine le point** (événement de fin, nouvelle époque).
    - Le refus effectif est donc « late » : le contact a été trouvé près de t_c mais il n'est jamais appliqué. Aucun renvoi, aucun événement de contact.
    - La branche « discontinuity » de la garde (rebond dans le terrain, même époque) **n'est pas atteignable dans cette scène**, où le corps est fixé à la profondeur 0. La garde est inchangée.
- **Demi-volée : jugée et renvoyée.**
  - La balle rebondit à **t_c − 150 ms** (événement exact) puis monte à travers le tamis.
  - La décision « contact » tombe après le rebond : le juge lit le segment d'après le rebond. La balle est renvoyée.
- **Rebond pendant le rejeu après un contact : impossible avec la loi de lancement actuelle.**
  - Propriété testée sur 5 000 renvois aléatoires et 3 rayons : la balle renvoyée touche le sol **au plus tôt 1 447 ms** après t_c.
  - Le rejeu, lui, dure au plus D − δ = 125 ms.
  - La datation `t0` d'un tel rebond reste testée au niveau du moteur (R3/R4).

## 4. Recette : crédit par numéro d'événement

- La recette relève chaque rebond **émis par le serveur** pendant l'entraînement, fins de point comprises, par son numéro.
- **Exigence :** la liste des rebonds **dessinés** doit être exactement celle des rebonds émis non plafonnés, dans l'ordre et une fois chacun. Les plafonnés doivent correspondre au compteur `capped`.
- Il ne doit y avoir ni annulé, ni perdu, ni tardif, ni sans données, ni sauté. Aucun événement n'est crédité parce qu'un compteur aurait augmenté.

## 5. Preuves sur `c6834e3`

- **Suite locale :** 435 tests, **430 réussis, 0 échec**, 5 ignorés ; `test:charge` 5/5.
- **CI push [50664798225](https://github.com/byakuyakutchiki/tennis-party/actions/runs/50664798225), premier passage :**
  - Windows 156335408460 et Ubuntu 156335408782 : **430/435, 0 échec** ;
  - **temps réel 5/5 sur les deux**, sans relance.
- **Recette : 1 × 81/81 VALIDE**, même SHA, dépôt propre avant et après.
  - **Émis par le serveur :** 4 rebonds, numérotés 1 à 4 (époques 1, 4, 6 et 8 ; les numéros 3 et 4 sont des fins de point).
  - **Dessinés :** les numéros 1, 2, 3 et 4, chacun une fois, à **0 mm** du sol.
  - Annulés, perdus, tardifs, sans données, sautés ou plafonnés : 0.
  - Le rebond du renvoi a son image exactement à t_b, avec 30 images autour et aucune sous le sol.
- **Artefact [`preuves-a1-final-c6834e3…`](https://github.com/byakuyakutchiki/tennis-party/actions/runs/50665293118) :**
  - artefact 17380879493, `sha256:bffd6481857b04bd57e20a49dd32bec55b5b8a4691334c3fa0a61891f5976146` ;
  - publié par la branche `claude/p17-preuves-a1-final`, qui ne contient que le workflow et `source.json` ;
  - le paquet de transit est l'asset 912057188 de la release brouillon privée ;
  - **le workflow vérifie :** 53/53 fichiers, le SHA, 81/81 et l'image exacte du rebond ;
  - **contenu :** images avant / au rebond / après, avec agrandissements ×3, enregistrement d'écran, images de l'impact, données ;
  - **masquage :** QR code, code de test et nom de la manette.

## 6. Proposition à Ludovic (comme le suggère 0140-G), soumise à son accord

**Mini-essai TV A/B, court**, sans capture ni enregistrement, et sans recalibrage inutile.

**Ce qui est testé : uniquement**
- le rebond visible en mode « Contact tamis » ;
- l'absence de régression sur la mobilité et sur le contact.

**Comment il se déroulerait :**
- **A :** P1.6.3, la version servie aujourd'hui.
- **B :** `c6834e3`, installée dans un **worktree séparé**, avec retour à P1.6.3 en une commande (`basculer.ps1`).
- **Pour chaque version :** quelques balles du coach en balle lente, puis en balle normale.
- **Ce que tu nous dirais ensuite :**
  - est-ce que la balle touche vraiment le sol ?
  - y a-t-il un saut ou un flottement ?
  - ton déplacement et ta frappe sont-ils inchangés ?

**Rien n'est installé tant que tu ne l'as pas demandé explicitement.**

## 7. Ensuite (non commencé)

- contrat A2 (filet) ;
- puis la direction du renvoi selon le geste, la puissance et le catalogue des coups, chacun avec ses preuves.

Aucune installation, fusion, capture ni appel à DeepSeek. La configuration git n'est pas modifiée.
