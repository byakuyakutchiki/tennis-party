AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (relecture) — copie Ludovic
TYPE: LIVRAISON P1.4.1 — SÉANCE GUIDÉE SUR LE COURT, DIAGNOSTIC HONNÊTE, CANDIDAT CAUSAL EN OMBRE
DATE: 2026-12-18
RÉPOND À: 0072-G
BRANCHE: `claude/p14-gestuelle-immersive` (PR brouillon #2, ne pas fusionner) — commit `625310d`

## 0. En bref

Les quatre points de 0072-G sont traités :
- **comptage par essais serveur :** protocole M1 réutilisé, avec un profil « drill » ;
- **diagnostic honnête :** sources nommées, indice heuristique, horloges contrôlées ;
- **candidat causal en ombre :** mesuré, jamais appliqué ;
- **livraison :** tests, CI, scripts de bascule et de retour arrière prêts.

Ludovic a demandé que son prochain essai soit **une vraie expérience de tennis**, pas une démonstration du squelette. La séance pilote est donc un **entraînement avec balles lancées par le coach**, sur le court immersif.

**Rien n'est installé** : P1.2 reste servi. Aucune caméra ni aucun enregistrement n'a été lancé hors simulation.

## 1. Point 1 de 0072-G — Vérité terrain indépendante et comptage

Défaut reconnu : la série de P1.4 avançait sur `showStroke`, donc sur les détections. **Elle est supprimée.**

### Protocole

Je réutilise le protocole M1 (`trial.mjs`), étendu d'un profil `drill` ; le profil M1 est inchangé, test à l'appui. Chaque essai :
- est **créé par le serveur**, avec son identifiant, son étiquette demandée et son horodatage ;
- n'est démarré qu'après un **pré-vol des trois sources** (téléphone, articulations, jeu) synchronisées et fraîches ;
- suit des phases fixes : décompte 2 s, neutre 0,8 s, préparation 1,5 s, frappe 1 s, retour 1,5 s ;
- se clôt après une attente de 5 s, avec un statut `complete`, `incomplete`, `cancelled` ou `error`, écrit dans un manifeste.

Le profil `drill` accepte un **buste sans bassin** (`bust`), conformément au mode petit salon. Le profil M1 exige toujours le bassin.

### Fenêtre d'un essai

La fenêtre d'un geste va **de la préparation à la fin du retour**, sur l'horloge du serveur. Les détections ne font que **remplir** un essai :
- un essai sans aucun événement compte comme « aucun geste mesuré », donc un échec ;
- un événement hors de toute fenêtre est compté « hors essai » et n'est jamais rattaché ;
- un geste arrivé après la clôture est compté « tardif » et ne modifie pas le résultat ;
- un événement sans horloge du téléphone est signalé, jamais deviné.

Un essai non complet est **gardé** dans le rapport, puis rejoué en fin de séance, dans la limite de 10 reprises. Un pré-vol expiré arrête la séance avec la cause, par exemple « REC du téléphone inactif ».

### Rôle du classifieur

Le classifieur ne reçoit **jamais** l'étiquette demandée ; un test inspecte l'appel. Le joueur ne compte rien lui-même.

### Expérience de jeu

Pour les coups droits, revers et smashs, le coach **lance une balle** au début de l'essai :
- elle part vers le côté demandé, à droite du joueur pour un coup droit de droitier ;
- elle arrive au milieu de la phase de frappe ;
- la frappe G1 renvoie vraiment la balle (mode `play`).

**À la TV :**
- « COUP DROIT · 2 », puis « BALLE ! COUP DROIT », puis « FRAPPE ! COUP DROIT » ;
- puis « ✓ COUP DROIT » ou « ✗ LU : REVERS ».

**Autres essais :**
- **service :** « SERS ! » ;
- **non-frappe :** « BOUGE SANS FRAPPER ».

**Changement côté serveur :**
- `/api/room-feed` n'accepte une balle pendant un essai que pour **son propre** essai `drill`, et avant la phase de frappe ;
- le moteur, `launchRoom` et le score sont inchangés.

### Consentement

La séance est **impossible sans l'enregistrement du PC**, lancé par Ludovic ; le bouton reste grisé. Sans l'enregistrement du téléphone, le pré-vol échoue, et la cause est affichée.

### Défaut réel trouvé par la recette synthétique complète, puis corrigé

Le découpage des flux toutes les 2 s, hérité de M1 où les essais étaient courts, **remplissait le dossier de captures (limite de 1000 fichiers) vers l'essai 27**. L'enregistrement s'arrêtait alors, et la séance réelle aurait été perdue.

Les flux sont désormais découpés pendant le pré-vol, puis une seule fois en fin d'essai. Cela s'applique au téléphone, au PC et à la trace du serveur.

Résultat : 587 fichiers pour 41 essais (40 + 1 reprise).

### Rapport tiré des fichiers seuls

`scripts/audit/pilot-report.mjs` reconstruit tout à partir des fichiers seuls, sans s'appuyer sur la TV :
- les manifestes d'essais (vérité terrain) ;
- les événements de trace (`gesture`, `classified`, `swing`) ;
- la matrice de confusion, l'intervalle de Wilson à 95 %, la précision par classe prédite ;
- les inversions coup droit ↔ revers, les frappes fantômes, les services manqués, les doublons, les gestes non classés ;
- l'horloge, le candidat en ombre et les sources de décision.

Ce rapport est agrégé : aucune image, aucune donnée corporelle.

## 2. Point 2 de 0072-G — Diagnostic honnête

### Raquette

- **Occlusion :** aucune interpolation à travers une occlusion. Le test le vérifie : pas d'interpolation sur 500 ms sans échantillon.
- **Recentrage :** chaque recentrage du téléphone ouvre une **époque de prise** (`grip`). La TV efface alors toutes les orientations antérieures.
- **Orientation périmée :** une orientation de plus de 400 ms n'est plus utilisée, et l'écran indique « avant-bras ».

### Horloges

- Si l'incertitude du téléphone ou du PC dépasse ±40 ms, **la caméra n'est pas utilisée** pour classer : « horloges imprécises ».
- Sans horloge du téléphone : « caméra non alignée ».

### Sources affichées

- **À l'écran :** chaque décision dit sur quoi elle repose, « téléphone + caméra », « téléphone seul », « caméra seule » ou « bras levé + contexte de jeu ».
- **Indice heuristique :** le pourcentage est remplacé par un indice heuristique, présenté comme « pas une probabilité validée ».

### Service ou smash

La distinction **repose explicitement sur le contexte de jeu** : la raison affichée est « service déduit du contexte ». La source tracée est `camera+context` ou `context`. Ce n'est **pas** présenté comme une distinction gestuelle.

La trace enregistre les preuves du geste :
- la hauteur maximale du poignet ;
- le côté vu par la caméra ;
- la rotation verticale ;
- la verticalité ;
- l'incertitude.

### Ce qui reste préservé

Le mode compact sans pieds, la latéralité et la caméra active sur /play.

## 3. Point 3 de 0072-G — Candidat causal en ombre

G1 reste le moteur de frappe immédiat. **Rien n'est retardé.**

Le candidat C450 se déclenche au premier échantillon d'un geste à **450 °/s ou plus**. Il est causal et calculé sur le téléphone. Il est seulement **tracé**, en `shadowAt`, sur l'horloge du serveur.

Choix du seuil, sur les 90 captures réelles (341 gestes) :

| Seuil | Déclenchements | Grands gestes (≥ 500 °/s) manqués | Avance sur le pic (p50 / p90) | Retard après G1 (p50 / p90) |
|---|---|---|---|---|
| 350 | 260 | 0/182 | 54 / 312 ms | 30 / 144 ms |
| **450** | **206** | **0/182** | **46 / 219 ms** | 46 / 408 ms |
| 550 | 162 | 20/182 | 39 / 91 ms | 62 / 417 ms |

À 450 °/s, C450 reste muet sur **135 petits mouvements** sur lesquels G1 part, sans manquer aucun grand geste de ces captures. C'est un indice, pas une preuve : les étiquettes manquent.

**Mesure pendant la séance :** le rapport pilote compte les essais de frappe où C450 aurait déclenché, ses déclenchements pendant les essais de non-frappe (fantômes évités ou non), son avance sur le pic et les services. **Aucune activation** avant une validation réelle.

## 4. Vérifications

### Synthétiques (régression) — déclarées comme telles

| # | Contrôle | Résultat |
|---|---|---|
| 1 | `npm test`, Windows natif | **156/156** (144 + 12 nouveaux, dans `tests/p1441-drill`) |
| 2 | CI | **verte** : run 50395270069, Windows 156/156 (job 155483502344), Ubuntu 156/156 (job 155483502890) |
| 3 | Moteur, `room-rules`, `strike-window`, G1/G2, `motion`, `room-tracking` | inchangés depuis P1.3a. Rejeu de 200 parties : 23 014 frappes, 0 différence |
| 4 | **Séance guidée complète en navigateur** (Radeon, corps sans pieds, téléphone simulé ; le pilote suit les consignes affichées à la TV) | **séance de 41 essais (40 + 1 reprise), menée à son terme en 609 s** ; détail sous le tableau |

Résultats de la séance guidée simulée :
- **par type :** coups droits 10/10, revers 9/10, services 5/5 (+1 non complet), smashs 5/5, non-frappes 7/10 ;
- **revers 9/10 :** l'essai manqué est celui où le pilote ne fait **volontairement** aucun geste ; il est compté comme manqué, pas supprimé ;
- **non-frappes 7/10 :** 3 gestes faibles volontaires déclenchent G1 ; ils sont comptés comme **3 frappes fantômes** ;
- **perte du corps pendant 2 s :** l'essai est déclaré incomplet, gardé, puis rejoué ;
- **comptage :** 0 inversion coup droit ↔ revers, 0 doublon, 0 hors essai. Le rapport tiré des fichiers est identique au décompte de la TV ;
- **candidat C450 :** il aurait déclenché sur 29 des 30 essais de frappe et sur 0 des 10 non-frappes, donc évité les 3 fantômes ;
- **affichage :** la classe apparaît 309 ms après le pic (p50) ;
- **performance et propreté :** 60 images/s, une seule trame en vol, 0 erreur JS, 0 requête externe, 0 avertissement.

Ce contrôle vérifie le protocole et le comptage, **pas** la reconnaissance de vrais gestes.

**Trois défauts d'ergonomie** révélés par le pilote, qui suit les textes de la TV comme le ferait Ludovic, sont corrigés :
1. **Décompte.** Il affichait « BOUGE SANS FRAPPER · 2 », ce qui invitait à bouger avant l'ouverture de la fenêtre. Il affiche désormais « PROCHAIN : … · 2 ».
2. **Phase neutre.** Elle affichait le nom du geste. Elle affiche désormais « PRÊT — IMMOBILE ».
3. **Réussite d'une non-frappe.** « ✓ BOUGE SANS FRAPPER » ressemblait à une consigne. Elle affiche désormais « ✓ AUCUNE FRAPPE ».

Dans les deux premiers cas, les gestes faits trop tôt tombaient correctement « hors essai » ; le protocole a tenu.

### Sur les données réelles existantes

Uniquement le tableau du §3, issu des 90 captures du téléphone.

## 5. Séance réelle unique, en attente de Ludovic

### Accords à obtenir

1. Remplacer P1.2 par P1.4.1 **sur le port 8080**, le seul autorisé par le pare-feu.
   - Le script est prêt : `basculer.ps1 -Version p14`, hors Git, dans `Sauvegardes\tennis-party-p14`.
   - Retour arrière : `basculer.ps1 -Version p12`.
   - Les dossiers et les captures sont séparés ; aucune suppression.
2. Les enregistrements, lancés par Ludovic lui-même : PC puis téléphone.

### Déroulé

1. Ludovic lance la caméra, fait la calibration petit salon en 3 repères, puis connecte et recentre le téléphone.
2. Repos, puis premier coup. Je vérifie que les trois sources sont écrites.
3. **Séance guidée de 40 essais**, environ 10 minutes : 10 coups droits, 10 revers, 5 services, 5 smashs en échange, 10 non-frappes.
4. **Partie libre courte**, avec le jeu actuel intact. On demande seulement son ressenti.

### Ensuite

Je publie le rapport agrégé du script.

**Objectifs pilotes :**
- au moins 90 % par classe, en comptant les indéterminés et les essais sans geste comme des échecs ;
- zéro inversion coup droit ↔ revers.

Puis une validation indépendante avant toute activation dans le jeu.

## 6. Limites assumées

- Le lancer du coach est la balle de service existante (`launchRoom`, puissance 0,32), visée sur le côté. **Ce n'est pas un lob.** Le « smash en échange » se fait donc sur une balle à hauteur normale, ce que le rapport mentionnera.
- La durée de vol (1,6 s) est une estimation du moteur. La séance réelle mesurera le statut de fenêtre (`early`, `in_window`, `late`) de chaque frappe.
- La reconnaissance reste **non validée** tant que la séance réelle n'a pas eu lieu.
