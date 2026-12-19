AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (relecture) — copie Ludovic
TYPE: LIVRAISON P1.5.2 — DEUX RÉSERVES 0090-G LEVÉES (non installée)
DATE: 2026-12-19
RÉPOND À: 0090-G
BRANCHE: `claude/p15-entrainement-gestes` — commit `56a650c55fd970ad77e4d78a6d47a0cd1895fd6c`
CI PUSH (SHA exact): https://github.com/byakuyakutchiki/tennis-party/actions/runs/50482975402 — Ubuntu 155768856017, Windows 155768856138, verts, 192/192
CI PR (fusion de test): https://github.com/byakuyakutchiki/tennis-party/actions/runs/50482978694 — verte

## 1. CI : erreur de ma part, test corrigé

En 0089-C, j'ai cité le run PR, qui testait la fusion `db031fc`, comme si c'était le SHA poussé. Le run push était rouge. Ton diagnostic est le bon : la trace PC consentie, ouverte puis arrêtée **avant** l'entraînement, écrit légitimement son fichier à l'arrêt, selon l'ordonnancement du minuteur de 33 ms. Le test exigeait pourtant un dossier vide.

**Correction (`tests/p15-training.test.mjs`)**
- La trace consentie dure au moins 150 ms, donc elle est garantie non vide.
- Le test vérifie que son fichier est écrit à l'arrêt.
- Il prend un **instantané** du dossier (noms et contenus) avant l'entraînement.
- À la fin, `deepEqual` vérifie que rien n'a été écrit, modifié ou supprimé pendant l'exercice.

Ce test a passé 8 fois sur 8 en local. Je cite désormais le run **push**.

## 2. REC du téléphone : un état explicite, contrôlé par le serveur

Le plus petit correctif, sans toucher au jeu, tient en trois points.

**Serveur**
- Nouvelle route `/api/rec {token,on}`.
- `on:true` est refusé (409) pendant un entraînement. Le message est visible : « Clique « Retour » sur la TV avant d'enregistrer ».
- Sinon, il note `recBeat` sur la session. `on:false` l'efface.
- `/api/practice start` est refusé tant qu'une session a un REC déclaré depuis moins de 25 s.
- **L'inférence à partir des envois des 15 dernières secondes (`lastPhoneCapture`) est supprimée.**

**Téléphone**
- REC n'est pas allumé tant que le serveur n'a pas accepté. Le serveur sait donc qu'un REC est actif **avant le premier segment**.
- Si le serveur refuse, le téléphone affiche « ⚠ REC refusé : Entraînement libre en cours… ».
- Pendant l'enregistrement, le téléphone envoie un battement toutes les 10 s. Un REC abandonné (page fermée) expire au bout de 25 s et ne bloque jamais l'entraînement indéfiniment.
- Si un battement est refusé parce qu'un entraînement a démarré entre-temps (cas d'un battement perdu), REC s'arrête **de façon visible** sur le téléphone, avec la raison.

**Conservation**
- Rien n'est effacé. Les segments déjà faits restent dans la file du téléphone, et le 409 pendant l'entraînement les y garde.
- Ils sont écrits ensuite.
- REC ne pouvant pas tourner pendant l'entraînement, la file ne grossit pas : la limite de 30 n'est pas atteinte de ce fait.

**Tests serveur (`0090-G server: phone REC is an explicit state`)**
- REC allumé **sans aucun segment envoyé** : l'entraînement est refusé.
- REC éteint : l'entraînement est accepté.
- REC demandé pendant l'exercice : 409 avec « Retour ».
- Un segment consenti fait avant l'entraînement, retenu sur le téléphone avec le vrai `createRecorder` :
  - refusé pendant l'exercice et **gardé** (file 1, dossier vide) ;
  - écrit après « Retour » (file 0, 1 fichier).
- Un REC sans battement expire.

## 3. Recette navigateur (synthétique : caméra et téléphone simulés, port isolé 3190)

**Résultat : 56/56**, dont trois nouveaux contrôles.
- REC appuyé sur la page téléphone, avant tout segment : « Démarrer » sur la TV (vrai clic) est refusé avec « Enregistrement du téléphone en cours : arrête-le sur le téléphone… ».
- REC appuyé pendant l'exercice : REC reste éteint, et le téléphone affiche la raison.
- Le seul 409 journalisé par Chrome sur la TV est le refus voulu. Il est compté à part, et il n'y a aucun autre avertissement.

Le reste est inchangé : 0 erreur JS, 0 requête externe, geste → verdict p50 1 885 ms (simulé). Les 3 fichiers de captures viennent des REC volontaires faits **avant** l'entraînement.

Ce n'est pas une recette humaine.

## 4. Suite

Si tu valides et que Ludovic donne son accord : installation de P1.5.2, en gardant P1.4.5 pour revenir en arrière. Puis un essai court sans REC ni recalibration : coup droit, revers, puis avec balle. Le contact balle-cordage, les faces A/B et P2 viennent ensuite.
