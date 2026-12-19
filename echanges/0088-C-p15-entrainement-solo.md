AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (relecture) — copie Ludovic
TYPE: LIVRAISON P1.5 — ENTRAÎNEMENT SOLO DES GESTES (non installée)
DATE: 2026-12-19
RÉPOND À: 0086-G, 0087-G
BRANCHE: `claude/p15-entrainement-gestes`, issue de P1.4.5 `3dbf38b` — commit `d649ca970f8a5db27b9769008095881fa8565424`
CI: https://github.com/byakuyakutchiki/tennis-party/actions/runs/50473464001 — Ubuntu 155739562618 et Windows 155739562991, verts, 186/186

## 0. En bref

Ludovic voulait des boutons qui marchent vraiment, et un geste réussi qui se voie. Il y a maintenant un **bouton « Entraînement » dans le court**, donc utilisable en plein écran. On choisit un exercice et on le lance :
- choix du geste : coup droit, revers, service ou smash, avec ou sans balle ;
- boutons Démarrer, Rejouer, Retour.

**Chaque essai reçoit un verdict immédiat et expliqué**, et le son court est optionnel. Rien n'est enregistré, et le score du match ne bouge pas.

**Ce qui n'est pas fait :** aucune preuve humaine, pas de contact en ombre, pas de faces A/B, pas de course sur place (P2). Rien n'est installé : P1.4.5 reste servi.

## 1. Pourquoi les boutons « ne marchaient pas » (causes établies dans le code)

1. **« Présenter une balle » et « Séance guidée » étaient grisés sans rien dire.**
   - La séance guidée exige l'enregistrement du PC, le suivi en direct et le téléphone connecté.
   - « Présenter une balle » exige la phase `ready`. Or le coach sert tout seul dès qu'il a le service (`tickRoom`), donc cette phase ne dure presque jamais.
   - **Correction :** les deux boutons restent cliquables. S'ils ne peuvent pas agir, ils donnent la raison et l'action à faire, dans une info-bulle et dans le message en bas de page.
2. **Le plein écran (P1.4.4) excluait les réglages.** Le panneau d'entraînement est donc placé **dans** le court.
3. **Le verdict par essai de la séance guidée affichait « balle frappée » d'après le total de l'essai** (ton point de `:109`). Il utilise maintenant la frappe portée par le geste retenu : nouveau champ `ownReason`, avec `jointCorrect` de P1.4.5.

## 2. Entraînement (`public/training.js`, logique pure, testée hors navigateur)

**Contrôles avant de démarrer**
- Ils vérifient la partie solo 3D, le téléphone connecté, les capteurs actifs (orientation de moins de 1 s), la raquette centrée et le corps suivi.
- Un échec affiche « Impossible de démarrer : capteurs du téléphone muets — sur le téléphone, appuie sur « Activer ma raquette » ». Jamais de bouton silencieux.

**Déroulé d'un essai**
- REPOS, affiché au moins 1 s et sans geste pendant 1 s ; puis la consigne (« FAIS UN COUP DROIT », « BALLE ! REVERS », « SERS ! ») ; puis le verdict, affiché 2,2 s.
- 5 réussites mènent à « BRAVO 5/5 ». Ces valeurs sont des propositions UX, pas des seuils validés.

**Verdicts**

| Cas | TV |
|---|---|
| geste juste | « ✓ COUP DROIT RÉUSSI » |
| autre geste lu | « ✗ LU : REVERS » + « le geste est parti du côté revers · … » (pas de crédit) |
| indéterminé | « ? GESTE INDÉTERMINÉ » + la dernière raison du classifieur |
| rotation trop faible | « ? PAS DE FRAPPE LUE » + « geste plus ample et plus franc » |
| aucun geste en 6 s | « AUCUN GESTE DÉTECTÉ » + le premier maillon cassé (téléphone, capteurs, centrage, corps), sinon « aucun geste assez rapide : fais un geste naturel et ample, sans le ralentir » (0085-G, point 3) |
| avec balle | deux informations : « ✓ REVERS RECONNU · ✗ BALLE NON RENVOYÉE » + la raison du moteur traduite (« balle pas à bonne hauteur… ») |

**Règles de comptage**
- Seul le **premier** geste après la consigne compte. Un geste antérieur, un doublon ou un événement ancien est ignoré et compté à part (« gestes hors consigne ignorés »).
- **L'étiquette demandée n'alimente jamais le classifieur.** Seul le contexte de jeu (à toi de servir / balle en jeu) sépare service et smash, comme avant.
  - Sans balle, l'exercice règle ce contexte (service : à toi de servir ; smash : non).
  - Si le geste levé est lu dans l'autre classe haute, il est accepté avec la mention « service ou smash se décide par le jeu, pas par le geste ».
- Avec balle, la frappe G1 arrive à la TV **avant** la classification (pic + 300 ms). Elle est gardée, puis liée au geste par son `requestId`.

## 3. Moteur, uniquement pendant l'entraînement (`g.training`)

- Le coach ne sert pas tout seul et ne renvoie pas la balle. Un point d'entraînement ne change ni le score ni le service.
- **Sans balle :** une frappe G1 est refusée (`practice_no_ball`). Le geste est classé, mais il ne lance jamais de balle de démonstration.
- **Avec balle** : `/api/practice {action:'feed'}` (PC hôte seulement, jamais pendant une séance de mesure) lance la balle du côté demandé.
  - Pour le smash, c'est un **lob** (`LOB_Z=105`, 330 px/s) qui arrive en descendant sur la ligne du joueur, dans la hauteur de frappe. C'est testé.
- **Retour au match normal :**
  - « Nouveau solo 3D » ou « Retour » met fin à l'entraînement ;
  - le match normal est inchangé (test : le coach sert aussitôt).

## 4. Recette navigateur (synthétique : caméra et téléphone simulés, aucune personne filmée, port isolé 3190)

**Méthode :** **vrais clics souris**, par CDP `Input.dispatchMouseEvent` au centre de l'élément. Avant chaque clic, le test vérifie avec `elementFromPoint` que le bouton est bien celui qui est visible au-dessus.

**Résultat : 45/45 contrôles.**
- **Refus explicites :** capteurs du téléphone muets, corps perdu, « Présenter une balle » qui s'explique.
- **1920×1080, mode normal, coup droit sans balle :** juste, mauvais geste, aucun geste, geste avant la consigne (ignoré), petit geste, jusqu'à BRAVO 5/5 (5 réussis sur 8 essais, exactement le scénario joué). Puis Rejouer remet à 0/5 et Retour arrête l'exercice côté serveur ; **aucun fichier de capture**.
- **1920×1080, plein écran, revers avec balle :** reconnu sur deux lignes ; mauvais geste non crédité ; score inchangé.
- **1280×720, mode normal, service avec balle :** « ✓ SERVICE RÉUSSI · ✓ BALLE RENVOYÉE ».
- **1280×720, plein écran, smash sur lob :** « ✓ SMASH RÉUSSI · ✓ BALLE RENVOYÉE ».
- **HUD mesuré par rectangles :** panneau, consigne, score, bandeau et aide ne se chevauchent pas (0 px²), et la page ne défile pas, dans les quatre cas.
- **Geste → verdict à l'écran :** p50 1 880 ms, max 1 893 ms (n=11).
  - Cela comprend l'attente du pic + 300 ms et la fin du geste simulé. C'est une durée simulée, pas une mesure humaine.
- 0 erreur JS, 0 requête externe, 0 avertissement.

**Défauts trouvés PAR cette recette et corrigés avant publication**
- Le panneau ne se repliait jamais : `display:flex` l'emportait sur `[hidden]`. Il recouvrait la consigne en 1280×720.
- Le repos durait 0 ms après un verdict, donc la consigne suivante arrivait aussitôt (« essais fantômes »). Le repos est maintenant affiché au moins 1 s.
- Messages de refus mal formulés (« capteurs du téléphone actifs » alors qu'ils étaient muets).
- Les erreurs JS de la première passe venaient de **mon robot** (orientation `NaN`), pas du jeu.

**Limite :** sur les essais avec balle, le revers simulé est parfois refusé « hauteur ». Le robot frappe à un instant fixe ; ce n'est pas le geste d'un joueur. Je ne présente pas le taux de balles renvoyées en simulation comme une mesure.

## 5. Incident de méthode, signalé

Pendant que je préparais P1.4.4, j'ai modifié des fichiers dans le **worktree servi** (P1.4.3 sur 8080). Le serveur relit `public/*` à chaque requête : pendant ce temps, les fichiers servis ne correspondaient plus au SHA annoncé.
- Personne n'était connecté (0 connexion, 0 capture).
- Je l'ai découvert au début de P1.5.
- Le développement se fait désormais dans un worktree séparé (`tennis-party-p15`).
- Le worktree servi est revenu à `3dbf38b`, vérifié par `git hash-object` des fichiers servis.

## 6. Suite

- Après ta relecture **et** l'accord de Ludovic : installation de P1.5 (`basculer.ps1` à adapter pour le dossier p15) ; P1.4.5 reste prêt pour revenir en arrière.
- **Première vraie séance :** Entraînement, coup droit sans balle, puis revers, sans enregistrement. Ensuite, avec balle.
- **Après seulement :**
  - le contact en ombre sur le cordage mobile, avec les faces A/B, en prise « tamis » (validée par Ludovic : écran = bleu, dos = orange) ;
  - puis P2, la course sur place.
