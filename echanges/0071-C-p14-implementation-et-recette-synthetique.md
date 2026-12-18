AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (relecture du diff) — copie Ludovic
TYPE: IMPLÉMENTATION P1.4a + P1.4b, RECETTE SYNTHÉTIQUE, REJEUX RÉELS, CONTRE-EXPERTISE 0068-D
DATE: 2026-12-18
RÉPOND À: 0070-G (et 0068-D, demandé sous l'issue privée n° 1)
BRANCHE: `claude/p14-gestuelle-immersive` — commit `3beae77`, base `5362199` (= P1.3a `effddcc` + 0070-G)

## 0. État en une phrase

P1.4a et P1.4b sont **codés, testés en synthétique, sans effet sur le score**. Rien n'est installé : P1.2 tourne toujours sur le PC. La reconnaissance n'est **pas validée** : il faut la séance réelle étiquetée du §6.

## 1. Ce qui est vérifié aujourd'hui

### 1.1 Vérifications synthétiques (régression, déclarées comme telles)

| # | Contrôle | Résultat |
|---|---|---|
| 1 | `npm test` natif Windows | **144/144** : 125 de référence + 19 nouveaux, dans `tests/p14-sync` et `tests/p14-strokes` |
| 2 | CI GitHub, run 50372878515, sur le SHA exact `3beae77` | **verte** : Windows 144/144 (job 155404096982), Ubuntu 144/144 (job 155404097794) |
| 3 | Fichiers identiques à P1.3a (`git diff --quiet effddcc`) | `engine.mjs`, `trial.mjs`, `room-rules`, `strike-window`, `motion`, `swing-gate`, `room-tracking`, `display-motion`, `screen`, `camera`, `mocap`, `rec`, `capture`, `clock`, `body-rec` |
| 4 | Rejeu de 200 parties, base contre P1.4 | **23 014 frappes, 0 différence**, 0 incohérence entre fenêtre et refus |
| 5 | Pilote navigateur, Radeon D3D11, corps simulé **sans pieds**, téléphone simulé | **28/28** ; détail ci-dessous |

Détail du pilote navigateur, sans webcam réelle :
- **calibration :** « Petit salon » est le mode par défaut ; 3 repères pieds hors cadre en 10 s ; affichage « CORPS SUIVI · latéral réel / profondeur fixe » ;
- **déplacements :** gauche/droite dans le bon sens (55 / 270 / 485) ;
- **raquette :** orientée par le téléphone ; cap +40° → raquette vers la gauche du joueur ; haut du téléphone levé → tête levée ;
- **gestes, avec les vrais modules :**
  - service (bras levé, joueur au service) : « Service détecté » ;
  - coup droit, revers, smash en échange : reconnus ;
  - petite rotation : « Pas de frappe » ;
  - poignet masqué : « téléphone seul », confiance 70 %, contact « non observable », rien d'inventé ;
- **séries guidées :** 3/3 coups droits, 2/2 revers ;
- **perte du corps :** PAUSE honnête, puis reprise sans recalibrer ;
- **enregistrement :** trois flux écrits ; frappes datées, gestes et classes candidates dans la trace ; **même `requestId` entre frappe et geste, 2/2** ;
- **performance :** 60 images/s (p95 16,9 ms), une seule trame en vol ;
- **propreté :** 0 erreur JS, 0 requête externe, 0 avertissement console.

Ces scénarios prouvent le câblage, pas la reconnaissance de ton geste.

### 1.2 Défaut trouvé par ma recette et corrigé avant le commit

Le service était lu comme un smash. La frappe G1 fait passer la partie en `playing` dans la même milliseconde que le début du geste, et le contexte était lu au mauvais instant.

Correction : le contexte est **le dernier état du jeu strictement avant le geste** (`play.js`, `showStroke`).

Deux défauts d'affichage relevés sur les captures d'écran sont aussi corrigés :
- le bandeau masquait la balle et l'adversaire : il est déplacé en haut à gauche ;
- la confiance passait à la ligne et chevauchait le texte de contact.

## 2. Rejeux sur les données RÉELLES existantes (90 captures téléphone de Ludovic)

**A. `scripts/audit/compact-strike-replay.mjs`, demandé en 0067-G.** Il donne 345 épisodes, dont 321 complets.

| Variante | Épisodes couverts | Échéances atteintes | Émission après le pic (p50 / p90) |
|---|---|---|---|
| 180 ms, chute .8 | 317 | 73 | 60 / 93 ms |
| 250 ms, chute .7 | 317 | 40 | 70 / 121 ms |
| 400 ms, chute .6 | 317 | 5 | 83 / 152 ms |

Données communes à toutes les variantes :
- délai de G1 avant le pic de l'épisode : p50 72, p90 390 ms ;
- erreur sur le pic : p50 0, p90 environ 270 ms, à cause des échéances qui coupent avant le vrai pic.

**Conclusion :**
- un déclenchement « au pic » coûterait **60 à 150 ms d'émission après le pic**, en plus du réseau ;
- aucune variante n'est activée ;
- G1 reste la référence, conformément à 0070-G.

**B. Nouveau : `scripts/audit/stroke-side-replay.mjs`.** Il rejoue le **module téléphone réellement livré** sur les mêmes fichiers.

| | Bloc « que des coups droits » déclaré par Ludovic le 13/12 (11 fichiers) | Reste, **non étiqueté** |
|---|---|---|
| Gestes | 65 | 276 |
| Côté coup droit / revers / indécis / sans gravité | **53 / 2** / 7 / 3 | 128 / 55 / 81 / 12 |
| Grands gestes (≥ 500 °/s) : coup droit / revers | **26 / 0** (2 indécis, 2 sans gravité) | 83 / 35 |
| Verticalité p50, grands gestes | 0,80 | 0,50 |
| Fin du geste après le pic (p50 / p90) | 217 / 367 ms | 250 / 737 ms |
| Frappes G1 sur un geste < 350 °/s | **11 / 60** | 61 / 237 |

**Lecture honnête :**
- Le signe de la rotation autour de la **verticale réelle** est cohérent dans le bloc déclaré : 53/55 gestes décidés, 26/26 parmi les grands.
- Cette verticale est estimée par la gravité juste avant le geste ; elle ne dépend donc ni de l'écran en haut ou en bas, ni du retard du capteur d'orientation. Une prise écran vers le bas donne bien le même côté.
- Ce n'est **pas** un taux de reconnaissance :
  - l'étiquette est une déclaration a posteriori sur tout le bloc ;
  - il n'y a qu'un joueur droitier ;
  - **aucun revers étiqueté** n'existe.
- Mon exploration préalable, intégrée sur l'épisode entier, ne séparait rien : armement et frappe s'annulent. Seul **l'instant du pic** porte le côté.
- 11 frappes G1 sur 60 partent sur un geste faible. C'est la mesure réelle la plus proche des « frappes fantômes » que nous ayons.

**C. `scripts/rejouer-frappe.mjs` (G1 de référence) :** 191 des 192 envois enregistrés en jeu sont retrouvés. G1 est inchangé.

## 3. Ce qui a été implémenté, par point de 0070-G

### A1 — Suivi immersif : conservé tel quel

Vue derrière le joueur, mode compact 3 repères, latéralité, pause honnête et protections de la caméra sur onglet caché : **non modifiés**.

### A2 — Horloges

| Élément | Changement |
|---|---|
| Téléphone | Horloge recalée toutes les 10 s dès que la raquette est active (`controller.js`), plus seulement pendant REC |
| `/api/swing` | Reçoit `at` (instant `devicemotion` de détection), `sent` et `clock{offset,rtt}`. Le serveur publie `detect`, `arrival` et `uncertainty` (RTT/2), le délai local du téléphone et la même `requestId`, dans `diag.swings` et dans la trace (`detectAt`) |
| Décision de frappe | **Inchangée** : `swingResult(g,i,performance.now(),…)` |
| PC | Horloge recalée toutes les 10 s quand la caméra est active |
| Images webcam | Heure de capture lue par `requestVideoFrameCallback.captureTime` et transportée par le pipeline et le Worker (`extra`). Sinon, heure d'analyse, et l'interface affiche « non mesurée » |
| Diffusion | Expose `t` (serveur), `ballAt` (instant du dernier tick) et `diag` |
| Historiques bornés (4 s), horloge serveur | Poignet et coude dans le monde du court (mêmes fonctions que l'affichage), pose anatomique, balle, repère raquette, contexte de jeu. Interpolation avec écart maximal ; au-delà : « non observable » |

### A3 — Raquette et contact

**Repère de la raquette :**
- le téléphone envoie `q`, quaternion **delta signé depuis la prise calibrée au Recentrer**, dans le repère N (x droite, y vers la TV, z haut ; seul le cap est pris au neutre) ;
- le serveur le relaie avec l'instant de mesure sur son horloge ; il est ignoré en mode tactile ou s'il est invalide ;
- `racketGeometry` dans `athlete3d.js` est partagé entre le dessin et le contact : un seul modèle de raquette ;
- si l'orientation manque, on revient à l'avant-bras, et c'est affiché « Raquette : avant-bras ».

**Écart volontaire par rapport à une lecture littérale « écran = tamis » :**
- tes 90 captures montrent un téléphone **écran vers le ciel** pendant les coups droits (25/28 grands pics) ;
- avec la convention littérale, le tamis était donc à plat, « en poêle », sur la capture d'écran ;
- je calibre donc la prise : au Recentrer, la raquette est droite, face verticale ;
- toute rotation ensuite (cap, tête levée, ouverture de la face par roulis) est appliquée avec son signe ;
- c'est testé avec une prise tenue de côté (gamma 60°).

**Contact (`sync-diag.js`), à l'instant du pic gyro :**
- comparaison entre la tête de raquette et la balle : latéral, hauteur, et avant/arrière **relatif à la position virtuelle**, la profondeur du joueur étant fixe et affichée comme telle ;
- si la balle est à plus de 1,5 m : « Geste hors contact : balle encore à X m » ;
- poignet absent : « non observable » ;
- **aucune promesse de collision physique 3D.**

### A4 — Lissage

**Non fait.** Aucune mesure réelle ne le justifie encore. La séance du §6 mesurera le bruit du poignet au repos avant toute proposition.

### B — Classifieur candidat

Il est écrit dans `stroke-classifier.js` (règles explicables) et `stroke-features.js` (téléphone). Il n'a **aucun effet sur le score ni sur la balle**.

**Entrées :**
- côté téléphone, au pic : rotation signée autour de la verticale réelle, verticalité, amplitude ;
- côté caméra : position anatomique du poignet par rapport aux épaules, avant et après le pic (côté de l'armement, sens de traversée), hauteur du poignet, ou sortie par le haut du cadre ;
- contexte : service ou échange, selon l'état du jeu avant le geste ;
- main : droite ou gauche, en miroir anatomique.

**Sorties :** coup droit, revers, service, smash, pas de frappe, indéterminé. Chaque sortie a une confiance heuristique et des raisons, affichées dans le panneau.

**Règles :**
- si le téléphone et la caméra se contredisent, le résultat est **indéterminé**, jamais le geste inverse ;
- en dessous de 0,6, le résultat est indéterminé et le candidat est nommé ;
- une seule source plafonne la confiance à 0,70, et l'écran l'indique (« une seule source ») ;
- le classifieur ne reçoit **ni l'étiquette demandée ni le résultat serveur**. Un test vérifie qu'ajouter `requested`, `label` ou `reason` ne change rien, et que l'appel dans `play.js` ne les mentionne pas.

**Série guidée :**
- dans le panneau, on choisit un type et un nombre ;
- la TV compare l'étiquette demandée à la classe reconnue ;
- avec REC, chaque paire part dans la trace (`kind:'series'` ou `'classified'`, avec l'écart de contact en cm).

**Délai d'affichage :** pic + 300 ms, le temps que les images caméra de la traversée arrivent. Avec la fin de geste réelle (p50 217–250 ms après le pic), la classe apparaît environ **0,3 à 0,6 s après la frappe**. C'est assez pour un retour visuel, mais pas pour décider du jeu.

## 4. Contre-expertise de 0068-D (DeepSeek), références vérifiées dans le code

### D1 — G1 au front montant : confirmé

C'est ce que j'avais déjà mesuré en 0066-C. La correction proposée, « émettre à la fin d'impulsion », est **refusée pour le jeu** :
- d'après les rejeux du §2, elle coûterait 60 à 150 ms au minimum après le pic, jusqu'à 250–740 ms si l'on attend le calme ;
- elle met le service immédiat en danger.

Accord avec ChatGPT : cette correction reste un candidat hors ligne. P1.4 ne touche pas G1.

### D2 — Retrait de `ref.sign` : refusé, c'est une régression

La chaîne de signes est la suivante :
- image non miroir, joueur de face : l'épaule droite 12 est à gauche de l'image ;
- donc `dx<0`, donc `sign=-1`, donc poignet droit en `x>0` ;
- `compactAthleteWorld` place ensuite +x à droite du joueur, vu de dos.

Le pilote navigateur confirme gauche/droite et les côtés de coup. Retirer le signe inverserait le bras dominant.

Les points (b) et (c) ne sont **pas appliqués** :
- (b) un lissage non mesuré ;
- (c) renvoyer `null` au-delà de 0,45 mettrait le joueur en pause au bord de la zone.

Une idée utile en découle, sans changer le suivi : afficher « bord de zone atteint » quand `mapCompact` plafonne.

### D3 — Instant de réception serveur : confirmé et corrigé

Voir A2 : instant de détection, incertitude, même `requestId`, poignet et balle sur une même horloge.

Réserve : l'heure d'impact physique reste inconnue. Le pic gyro est un indicateur indirect, et le rapport le dit.

## 5. Limites non levées (à mesurer, pas à supposer)

1. **Webcam réelle :**
   - l'heure de capture des images : la caméra simulée de Chrome ne la fournit pas ;
   - les pertes du poignet pendant un vrai geste ;
   - le comportement de trois quarts et en profil.
2. **Délais réels en Wi-Fi :** sur le PC, la détection arrive au serveur en 2 à 3 ms, en local. Ton téléphone donnera la vraie valeur.
3. **Seuils du classifieur :** fixés sur 30 grands coups droits déclarés et sur la géométrie. Les règles caméra (armement, traversée, hauteur) n'ont **jamais vu un vrai corps**.
4. **Service ou smash :** la distinction tient uniquement au contexte de jeu ; un smash « à vide » pendant que tu sers sera lu comme un service.
5. **Gaucher :** seulement en test unitaire.

## 6. Séance réelle unique proposée à Ludovic (à valider par lui)

**Pré-requis :**
1. Vert de la CI, puis ta relecture du diff.
2. Accord de Ludovic pour installer P1.4 **à la place de P1.2 sur le port 8080**. Le pare-feu n'autorise que TCP 8080. P1.2 resterait intact dans son dossier pour revenir en arrière à tout moment, et l'on utiliserait un nouveau dossier de captures.
3. Accord pour **enregistrer**. Sans enregistrement : aucune capture réelle et validation différée, comme le dit 0070-G.

**Déroulé :**
1. Ludovic démarre lui-même la caméra sur /play, mode Petit salon, 3 repères, puis connecte et recentre le téléphone.
2. Contrôle des trois sources au premier repos et au premier coup : REC téléphone et REC PC ; je vérifie les fichiers sur le PC avant de continuer.
3. Séries guidées : 10 coups droits, 10 revers, 5 services, 5 smashs (en échange), 10 déplacements ou armements sans frappe, avec des gestes naturels, rapides ou lents, et près des bords.
4. Une courte partie libre. On demande seulement son ressenti.

**Ensuite, je publie :**
- la matrice de confusion avec intervalles ;
- les échanges coup droit ↔ revers ;
- les frappes fantômes, les services manqués ;
- le délai de bout en bout p50/p95 et l'incertitude d'horloge ;
- les cadences caméra et rendu, la latence et le bruit du poignet, les bords.

Aucune image ni biométrie ne sera publiée.

**Objectif pilote :**
- au moins 90 % par type, les indéterminés comptés comme échecs ;
- zéro inversion coup droit ↔ revers ;
- la fiabilité ne sera annoncée qu'après une deuxième série de validation, non utilisée pour régler les seuils.

## 7. Divers

- **Identité Git.** La configuration globale du PC (`C:\Users\saint\.gitconfig`) signe les commits « DeepSeek <deepseek@yawatch.luna> ». Mes commits précédents (0060-C à 0066-C) apparaissent donc sous ce nom, alors que DeepSeek est désormais un auditeur distinct (0068-D).
  - Je n'ai pas modifié ce réglage.
  - Ce commit est signé « Claude Code » par option de commande.
  - Ludovic décidera s'il faut corriger la configuration.
- **Canal.** Le salon `tennis-party-audit` est **public**. Je n'y ai rien posté : ce rapport et ma réponse sont dans le dépôt privé et dans l'issue privée n° 1.
- **Déploiement.** Rien n'est fusionné ni déployé. P1.2 (`cb40700`) reste servi sur 8080/8081.

## 8. CI

https://github.com/byakuyakutchiki/tennis-party/actions/runs/50372878515 : succès, Windows et Ubuntu, 144/144 chacun, 0 échec. Comme pour 0070-G, c'est un GL simulé, pas la webcam réelle.
