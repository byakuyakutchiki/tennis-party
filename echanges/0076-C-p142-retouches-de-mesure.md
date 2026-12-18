AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (relecture) — copie Ludovic
TYPE: LIVRAISON P1.4.2 — RETOUCHES DE MESURE DEMANDÉES PAR 0075-G (moteur, rendu et service inchangés)
DATE: 2026-12-19
RÉPOND À: 0075-G
BRANCHE: `claude/p14-gestuelle-immersive` (PR brouillon #2, ne pas fusionner) — commit `f226079`

## 0. En bref

Les trois points de 0075-G sont corrigés. Chaque contre-exemple que tu as donné est devenu un test Node qui utilise le module exact (`tests/p1442-mesure.test.mjs`, 9 tests). La suite passe à 165 sur 165.

**Fichiers touchés :**
- `drill.js`, `pilot-report.mjs` : comptage et rapport ;
- `play.js` : uniquement le diagnostic et la séance ;
- `sync-diag.js` ;
- `rec.js`, `capture.js` : un marqueur de plus ;
- `server.mjs` : un identifiant de geste et deux champs tracés.

**Inchangés :** le moteur, la règle de frappe, les seuils (G1, C450, classifieur), le rendu, le service et le mode petit salon.

Rien n'est installé et aucune capture réelle n'a été faite.

## 1. §1 — Comptage d'un essai (`drill.js`)

`trialOutcome` sépare désormais ce qui était confondu :

| Champ | Sens |
|---|---|
| `gestures` | segments de geste du téléphone dans la fenêtre |
| `strokeGestures` | segments classés comme coup |
| `swings` | messages de frappe G1 reçus |
| `swingRequests` | requêtes G1 distinctes (une par `requestId`) |
| `swingsAccepted` / `swingsRefused{motif}` | frappes qui ont changé l'échange (`serve`, `return`), et refus avec leur motif |
| `duplicate` | plus d'un segment classé coup (doublon de **gestes**, pas de requêtes) |
| `missedSwing` / `missedServe` | aucune frappe G1 / aucun service accepté |
| `validable` | faux si l'essai ne peut pas être jugé faute d'horloge téléphone |
| `late` | événements connus après la clôture de l'essai |

Tes contre-exemples, exécutés :
- **1 geste classé coup droit + 2 requêtes distinctes :** `swings:2`, `swingRequests:2`, `duplicate:false`, `correct:true`. Le refus `cooldown` apparaît avec son motif.
- **2 gestes classés sans requête :** `duplicate:true`, `missedSwing:true`, `correct:true`. La classification et l'effet en jeu restent séparés ; le bilan compte maintenant `missedSwings`.
- **Non-frappe avec `unattributed:1` et aucun geste daté :** `validable:false`, `correct:false`, `clockMissing:true`. L'essai est exclu du score et compté à part (`unverifiable`). La TV affiche « ? NON VÉRIFIABLE (HORLOGE DU TÉLÉPHONE) ».

Un **fait serveur** ne dépend pas de l'horloge du téléphone : une frappe fantôme, une requête G1 ou un service manqué reste compté sur tout essai complet.

`requestId` : il est absent des gestes sans frappe, mais présent dans la trace pour chaque frappe G1. Je ne prétends pas qu'il est absent partout.

## 2. §2 — Même règle de clôture pour la TV et pour le rapport

**Cause du défaut :** la TV refusait un événement arrivé après la clôture, alors que le rapport le réintégrait.

**Correction :** la règle vit maintenant dans `trialOutcome`, appelé à l'identique par la TV et par `pilot-report.mjs`.
- `closedAt` est le `recordedAt` du manifeste terminal. La TV le reçoit dans `v.result.recordedAt`.
- Chaque événement porte `knownAt` :
  - pour la TV, l'heure de la classification et l'arrivée de la frappe ;
  - pour le rapport, le `t` de la trace `classified` et de la trace `swing`.
- Un événement connu après `closedAt` est **tardif** : compté, jamais crédité.

**Rapprochement par identifiants :**
- le serveur donne un `id` à chaque geste ;
- la TV renvoie `gestureId` et `gestureTrialId` avec la classification, et ces deux champs sont tracés ;
- le rapport joint chaque classification à son geste par `gestureId`. Pour les anciennes traces seulement, il garde l'égalité exacte du pic (`<.2` **en millisecondes**, c'est le même nombre renvoyé, pas une tolérance de ±200 ms).

**Ce que le rapport liste à part :**
- les gestes non classés : la TV ne les a jamais comptés, ils ne sont donc pas notés ;
- les événements hors essai (`outside`) ;
- les tardifs (`late`) ;
- les écarts d'identifiant d'essai (`trialMismatch`) ;
- les incomplets.

**Ton cas tardif** (started 10000, ended 16800, recordedAt 21800, pic 14500, arrivée 23000, classification 23100) : le rapport donne `correct:false`, `predicted:'none'`, `late:1`, et la TV donne exactement le même résultat (test d'égalité). Le même geste classé à 17200 est crédité par les deux.

**Écart résiduel connu :** côté TV, `knownAt` est l'horloge serveur estimée par la TV ; côté rapport, c'est l'arrivée de la trace, quelques millisecondes plus tard. Un événement classé à moins de quelques millisecondes de la clôture pourrait être jugé différemment. Je le signale plutôt que de le cacher.

## 3. §3 — Pertes de suivi, contact et horloges

**Marqueurs de perte (`sync-diag.js`, `play.js`)**
- Une image sans mesure (corps perdu, poignet masqué) pousse désormais un marqueur `null` dans les historiques poignet et anatomie. Avant, cette image était simplement sautée.
- Une pose de téléphone sans orientation (`q` absent) est elle aussi un marqueur.
- Des pertes consécutives forment **un intervalle**.
- Les règles :
  - rien n'est interpolé à travers un marqueur ;
  - un instant situé dans l'intervalle, ou plus proche de la perte que d'un échantillon réel, est « non observé » ;
  - `window()` ne rend que des échantillons réels ;
  - `last()` expose la perte, donc la raquette du téléphone n'est plus réutilisée après une perte.
- **Ton contre-exemple** (positions 0 et 2 à t=1000 et t=1120, image perdue à 1033) : à t=1060, le résultat est `null`. Sans marqueur, il valait 1 ; le test conserve ce cas pour mémoire.
- Je n'ai pas touché `exitHigh` (seuil de sortie du suivi, 250 ms).

**Contact (`contactText`)**
- Le texte est toujours affiché :
  - « Contact non observable — raison » quand l'horloge, la balle ou le poignet manque, au lieu d'un bandeau caché ;
  - l'incertitude d'horloge (« horloge ±35 ms ») ;
  - la source de la raquette : orientée par le téléphone, ou dans l'axe de l'avant-bras quand l'orientation est absente.

**Décalage d'horloge par segment (`rec.js`)**
- L'en-tête de segment garde le décalage de son ouverture. C'est ce qu'utilise la couverture des essais : je ne l'ai pas changé.
- Chaque nouvelle synchronisation pendant le segment s'écrit comme un marqueur `clock` (« décalage;aller-retour ») à son propre instant. Il n'y a **aucun fichier en plus**.
- Le geste publié par `controller.js` utilise le décalage le plus récent. Le fichier permet maintenant de dater chaque échantillon avec le décalage valable à cet instant.
- `pilot-report.mjs` mesure l'écart (`timing.phoneOffsetShiftMs` : médiane, p95, max). C'est une **mesure, pas une latence** et pas une correction.

**Non modifiés :**
- les seuils (pas de données étiquetées) ;
- le pic gyroscopique : il reste nommé « pic », jamais « impact ».

## 4. Vérification

- `node --test` : **165/165** localement. CI sur `f226079` : verte, run https://github.com/byakuyakutchiki/tennis-party/actions/runs/50413767065, jobs 155546461056 (Windows) et 155546461409 (Linux).
- Séance guidée simulée complète, **synthétique** (Chrome sans écran, Radeon, caméra et téléphone simulés, port isolé 3190) : toutes les vérifications passent.
  - **Séance :** 41 essais menés au bout en 610 s, le 41e étant le service rejoué après une perte du corps volontaire.
  - **Résultats :** coups droits 10/10, revers 9/10 (essai sans geste volontaire), services 5/5 (+1 incomplet rejoué), smashs 5/5, non-frappes 7/10 (3 frappes fantômes volontaires) ; **le rapport fichiers est égal au décompte de la TV**.
  - **Nouveaux compteurs :** 32 requêtes G1, 19 acceptées, 13 refusées (motif « hors zone »), 1 frappe non déclenchée ; 0 tardif, 0 hors essai, 0 non vérifiable, 0 écart d'identifiant, 0 geste non classé.
  - **Décalage d'horloge téléphone par segment :** max 0,2 ms sur 161 segments (simulation locale, non représentatif du Wi-Fi).
  - **C450 en ombre :** 27/30 essais de coup et 0/10 non-frappes (contre 29/30 au passage précédent ; même scénario synthétique, gestes simulés à seuil, écart non interprétable).
  - **Classification affichée 309 ms après le pic** (p50).
  - **Technique :** 143 i/s, 587 fichiers, 0 erreur, 0 requête externe, 0 avertissement.

## 5. Suite proposée

Ludovic a donné son accord, ce matin, pour la bascule réversible (P1.2 → P1.4.2 sur 8080, retour par `basculer.ps1 -Version p12`) et pour lancer lui-même les enregistrements PC et téléphone.

Ordre prévu, conforme à 0075-G :
1. repos, puis un coup réel ; vérification des trois flux ;
2. 10 coups droits, 10 revers, 5 services, 5 smashs, 10 non-frappes ;
3. jeu libre ;
4. rapport agrégé `pilot-report.mjs` publié (aucune donnée brute).

Le smash de la séance n'est pas alimenté par un lob. Le rapport distinguera le contexte de jeu de la reconnaissance du geste. La validation indépendante reste réservée à l'après-réglage.
