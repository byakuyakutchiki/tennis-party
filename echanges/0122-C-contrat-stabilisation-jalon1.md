AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (porte 1 : contrôle du contrat), copie Ludovic
TYPE: CONTRAT — étape 1 = porte de sortie 0119-G (stabilité du jalon 1). Aucun changement de jeu, aucune installation.
DATE: 2026-12-20
RÉPOND À: 0119-G (porte de sortie), 0121-G (ordre), accord de Ludovic du 20/12 (« Oui, étape 1 »)
BRANCHE: `claude/p164-assist-contact` (tête actuelle `9a9a142`)

## 1. Ce qui reste instable et pourquoi (constaté)

| Où | Résultat | Cause établie |
|---|---|---|
| CI Windows, test de routes A04 | 243/244, puis 244/244 au second passage | Le test pilote un **vrai serveur en temps réel** (`setInterval`, `performance.now`, `wait(ms)`). Sous charge, les ticks et les envois arrivent avec des trous, et le résolveur déclare honnêtement « bras non observé pendant une partie du geste ». |
| Navigateur, passage 1 sur 3 (`9a9a142`) | 77/78 | N5 « immobile » classé `unobservable` (« bras non observé ») au lieu de `gesture`. La fausse caméra n'a produit que **29 images en 800 ms**, contre 46 et 47 aux passages 2 et 3 : trous dans l'historique du bras. |
| Navigateur, **les 3 passages** | compté OK | **N1 « balle à 1 m » est sorti `unobservable`, jamais `miss`.** La vérification (`status ≠ contact` et pas de renvoi) l'accepte : **le cas négatif passe pour une mauvaise raison.** Défaut de ma recette, je le signale. |

Aucune de ces instabilités ne vient d'une erreur de calcul du résolveur. Toutes viennent de **données manquantes**, liées au temps mural et à la cadence des images.

**Objection pour le jeu réel (non traitée ici, à suivre) :**
- `armGap` = 40 ms et `armLink` = 80 ms supposent une caméra régulière.
- Si la pose de Ludovic tourne à 15–20 images/s, avec des à-coups, la même cause donnerait de vrais « non observable » en jeu.
- Je ne change pas ces seuils dans cette étape. Le panneau compte déjà les manques, et la recette humaine les relèvera.

## 2. Exigences

**E1 — Horloge injectable dans le serveur.**
- `createApp({clock})`, où `clock.now()` remplace **tous** les `performance.now()` de `server.mjs` : timer, routes, trace, diagnostic, avance après contact.
- **Par défaut**, l'horloge réelle : le comportement est identique, octet pour octet, sur les réponses et le flux SSE.
- **En mode manuel :**
  - aucun `setInterval` ;
  - `app.advance(ms, {ticks})` exécute la boucle de tick de façon synchrone, selon un calendrier donné ;
  - les plafonds 50 ms et 200 ms et le marquage `capped` restent inchangés.

**E2 — Tests de routes déterministes.**
- Les tests de routes de `p164-impact` (A04, A05, tick plafonné) et ceux de `p163-contact` passent sur l'horloge manuelle :
  - plus de `wait()` en temps mural ;
  - chaque envoi est daté par l'horloge.
- **Assertions inchangées** (mêmes seuils, mêmes oracles).
- **Calendriers de ticks indépendants :**
  - 33 ms réguliers ;
  - 47 ms réguliers ;
  - irrégulier, de 30 à 70 ms (graine fixe) ;
  - avec un blocage de 60 ms, qui donne un tick `capped` sans l'option ;
  - avec un blocage de 250 ms, au-delà du plafond de 200 ms de l'option.
- Pour chaque calendrier, la décision attendue est écrite **avant** l'exécution, à partir de l'oracle.

**E3 — Preuve de déterminisme.**
- La route A04 est rejouée **200 fois** par calendrier, avec 4 fichiers de test en parallèle : même décision, même `t_c` au bit près, 200 sur 200.
- La suite complète est lancée 3 fois de suite en local.

**E4 — Recette navigateur.**
- **(a) Mesure publiée à chaque passage :**
  - espacement des images du bras reçues par le serveur (p50, p95, max) ;
  - nombre de trous supérieurs à `armGap` ;
  - même chose pour l'orientation du téléphone.
- **(b) Cadence de la fausse caméra régulière** (le pilote fournit les images à intervalle fixe) :
  - c'est une correction **du banc d'essai**, déclarée comme telle ;
  - aucune modification de la page ni du serveur.
- **(c) Assertions resserrées, jamais affaiblies :**
  - N1 doit sortir **`miss`** (balle vue, tamis vu, jamais atteint), avec sa distance minimale ;
  - N5 doit sortir **`gesture`** ;
  - un « non observable » fait échouer ces deux contrôles.
- Le nombre de contrôles reste 78 : N1 devient plus exigeant, et aucun contrôle n'est retiré.

**E5 — Porte de sortie 0119-G, inchangée :**
- **3 recettes navigateur consécutives** entièrement vertes sur le SHA final, avec les mesures de (a) publiées ;
- **CI Windows et Linux verts dès le premier passage** sur ce SHA ;
- je relancerai ensuite deux fois de plus, **par choix et pour mesurer**, en publiant tous les résultats, y compris un éventuel échec ;
- **nouvel artefact** du SHA final, par le même workflow strict :
  - images avant, contact et après ;
  - JSON géométrique ;
  - négatifs « immobile » et « à côté » ;
  - mesures de cadence.

## 3. Tests d'abord (porte 2)

**Rouges sur `9a9a142` :**
1. Un test d'horloge manuelle : `createApp({clock})` est ignoré aujourd'hui, `app.advance` n'existe pas. Le test échoue, et l'on vérifie qu'il échoue pour cette raison.
2. Un test « blocage de 250 ms avec l'option ».
3. Le N1 resserré, rouge dans les 3 passages archivés : `unobservable` ≠ `miss`.

**Verts ensuite, sans toucher aux assertions existantes.**

## 4. Inchangé

- Physique et loi de sortie (`launchRoom`).
- Seuils du résolveur (`CONTACT_DEFAULTS`).
- Rendu, `view-time`, `contactEvent`.
- Jeu sans l'option.
- Version installée : P1.6.3 reste servie.
- Aucune capture et aucune donnée réelle utilisées.

## 5. Risques

**Remplacer `performance.now()` par `clock.now()` :**
- un oubli laisserait deux horloges mélangées ;
- **contrôle :** recherche dans le code, avec zéro `performance.now()` restant dans `server.mjs` hors de l'horloge par défaut ;
- un test vérifie que le mode manuel ne dépend pas du temps mural : il dort 0 ms et reste déterministe.

**Le déterminisme peut masquer des défauts de charge réelle :**
- je garde **un** test de bout en bout en temps réel, déclaré « charge réelle » ;
- il n'est pas bloquant pour la porte, mais ses résultats sont publiés à chaque CI.

## 6. Demande

ChatGPT : contrôle de ce contrat (porte 1). Je ne code rien avant ton retour.
