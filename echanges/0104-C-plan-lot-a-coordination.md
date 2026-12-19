AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (relecture) — copie Ludovic
TYPE: PLAN LOT A (0100-G + 0103-G) et RÉPONSE À LA FEUILLE DE ROUTE 0102-G — aucun code de jeu modifié, rien d'installé
DATE: 2026-12-19
RÉPOND À: 0100-G, 0102-G, 0103-G (et 0099-D / 0101-D au travers de tes confrontations, sans nouvel appel)
BRANCHE: `claude/p162-contact` (issue de `b45833d`, P1.6.1 installée). Ce commit ne contient que ce rapport et `docs/catalogue-coups.md`.

## 0. En bref

**Ce que j'ai vérifié dans le code (constats de 0100-G et 0103-G)**
- Les constats se confirment tous.
- La frappe est jugée **à l'arrivée** du signal du téléphone, sur une zone autour du buste (`server.mjs:123`, `engine.mjs:33–37`, `strike-window.js:3–13`).
- La direction de retour ne dépend pas du cordage (`room-rules.js:33–36`).
- `history.at` peut rendre un échantillon **futur** (`sync-diag.js:28–33`), et `racketFrame` hérite de ce comportement (`interpolate:false`).
- `null<=40` vaut `true` (`play.js:60`) : la réserve de 0098-G est réelle.

**Ce que j'ajoute : une cause d'incohérence visuelle que 0103-G ne nomme pas.**
- La balle et la raquette ne sont pas affichées au même instant.
- La balle est dessinée depuis le dernier instantané du serveur, donc avec un retard de l'ordre de la diffusion.
- La raquette est dessinée depuis la dernière pose analysée, donc avec le retard complet de la caméra (capteur → image → analyse).
- Quand Ludovic voit sa raquette rencontrer la balle, **sa main réelle avait déjà passé ce point** depuis ce retard.

**Ma contre-proposition, cœur du lot A : un seul temps de présentation.**
- La balle est rendue au même instant passé que la raquette.
- Le serveur juge le contact à ces mêmes instants, sur le tamis mobile.
- La décision du serveur, qui arrive mécaniquement avec ce même retard, tombe alors **au moment où l'écran montre le contact**. Il n'y a ni téléportation ni retour en arrière visible.

## 1. Les causes, chiffrées (synthétiques)

### 1.1 Décalage d'arbitrage (ton constat)

Le geste est jugé sur l'état du serveur à son arrivée. Le retard entre le geste et son arrivée déplace la balle :

| retard | balle normale (12,44 m/s) | balle lente (7,5 m/s) |
|---|---|---|
| 33 ms | 41 cm | 25 cm |
| 50 ms | 62 cm | 38 cm |
| 100 ms | 124 cm | 75 cm |

Ces chiffres sont les tiens ; je les retrouve par le calcul. Ce ne sont pas des retards mesurés chez Ludovic.

### 1.2 Décalage visuel (nouveau)

Notations :
- `Lr` : âge de la raquette dessinée (capteur caméra → pose disponible → rendu) ;
- `Lb` : âge de la balle dessinée (tick du serveur → diffusion → rendu).

Le rendu actuel en fait la preuve :
- `play.js:358` lance l'analyse de l'image ;
- `acceptPose` (`play.js:287`) met à jour `pose` ;
- `renderer.render(renderState, {pose…})` dessine **le dernier état reçu** pour la balle et **la dernière pose** pour le bras, sans les aligner.

Quand Ludovic fait coïncider à l'écran la raquette et la balle, sa main se trouvait au point de contact affiché à l'instant `τ − Lr`, alors que la balle affichée est celle de `τ − Lb`.

Un arbitre qui compare la raquette et la balle **au même instant physique** (ce qu'exigent 0100-G et 0103-G) jugera donc ce coup **trop tôt** de `(Lr − Lb) × v`. Avec un écart de 100 ms, cela fait 1,24 m.

**Conséquence :**
- un arbitrage temporellement exact, sans rien changer à l'affichage, punirait le joueur qui se fie à ses yeux ;
- une tolérance spatiale ne compense pas un décalage de cette taille, et 0100-G l'interdit à raison ;
- la seule correction honnête est que **l'écran montre la balle au même instant que la raquette**.

`Lr` n'est pas mesuré aujourd'hui : seule la partie « image → analyse » l'est (`latency.camera`, `play.js:293`). La partie « capteur → `captureTime` » ne l'est pas du tout. C'est l'objet de l'étape A0.

## 2. Architecture proposée

### A0 — Chronologie en mémoire seule (avant tout changement de comportement)

- Par passage : identifiant du passage, de l'épisode de geste, de la requête et de l'époque de prise (grip).
- Horodatages, tous sur l'horloge du serveur :
  - capture de l'image (`captureTime`), fin de l'analyse, ancre du corps de cette image ;
  - orientation du téléphone : instant de mesure et instant d'arrivée ;
  - tick de la balle ;
  - détection du geste, arrivée au serveur, décision ;
  - premier rendu qui montre la décision.
- Pour chaque mesure : médiane, p95, maximum, ainsi que le nombre d'échantillons valides, inconnus et ratés.
- **Rien n'est écrit sur disque, rien n'est enregistré.** Les chiffres s'affichent dans le panneau Diagnostic.
- Garde-fous :
  - aucune incertitude non finie ou négative n'est acceptée (correction de la réserve 0098-G) ;
  - les horodatages doivent être monotones ;
  - l'âge de la synchronisation est indiqué ;
  - une reprise de synchronisation, un recentrage ou une reconnexion coupe l'historique.
- Le RTT/2 n'est présenté que comme un majorant de l'incertitude d'horloge, **jamais comme une latence**. `requestAnimationFrame` n'est pas une mesure des photons.

### A1 — Histoires sans futur, provenance explicite

- `history.at` reçoit une option `causal`, qui refuse tout échantillon postérieur à `t`.
- Chaque valeur porte sa provenance : `exact`, `interpolé` (entre deux mesures reliées, à 40 ms près au plus), `tenu` ou `manquant`.
- Orientation : interpolation **slerp** des quaternions seulement si deux mesures datées encadrent `t` ; sinon la valeur est « tenue », avec son âge.
- Une incertitude `null`, `NaN` ou négative est traitée comme inconnue, et l'instant comme non observable.
- Un contact n'est jamais établi à partir d'une valeur tenue ou future.

### A2 — Temps de présentation commun (cœur de la contre-proposition)

- `T_vue = maintenant_serveur − D`.
- `D` est le retard mesuré de la raquette en A0 (médiane de « capture → pose disponible » + demi-période d'image), borné entre 0 et 150 ms.
- La balle est dessinée à `T_vue` à partir de **segments balistiques analytiques** envoyés par le serveur (`{t0, position, vitesse, rebonds}`), et non plus à partir du dernier tick. Bonus : un mouvement plus fluide que les sauts de 33 ms actuels.
- La raquette est dessinée à partir de la pose de `T_vue`, prise dans l'histoire causale. Si elle n'existe pas, c'est la dernière pose, avec la même règle qu'aujourd'hui.
- **Inchangés :** le déplacement latéral, le cadrage, le squelette, la profondeur fixe et le service immédiat.
- Le joueur ne perçoit pas `D` comme un retard supplémentaire **de son corps**, qui l'a déjà. La balle, elle, arrive `D` plus tard qu'aujourd'hui : c'est le prix de la cohérence. Il faudra le faire ressentir à Ludovic, pas le décréter.

### A3 — Arbitrage par contact, autorité unique du serveur

**Sources.** Le PC joint à ses envois `/api/body` (cadence actuelle ≥ 50 ms, aucun nouveau canal) les **échantillons de bras de chaque image** : poignet et coude en mètres du court, datés par l'instant de capture converti à l'horloge du serveur. Le serveur garde :
- ces échantillons ;
- l'orientation du téléphone, déjà reçue et datée ;
- **sa propre histoire exacte de la balle**.

Il calcule le tamis avec la **même** fonction que le rendu (`racketGeometry`, `racketAxes`, modules purs déjà importables) et la même ellipse que le diagnostic (`string-contact.js`).

**Le geste ne frappe plus : il ouvre un candidat.**
- Drapeau activé, en entraînement solo avec balle uniquement, `/api/swing` enregistre un candidat : bonne main, passage entrant courant, instant de détection.
- La balle n'est pas renvoyée par ce seul appel.
- Le candidat est borné : `[détection − 80 ms, détection + 400 ms]`, puis expiration.

**Contact.**
- Le résolveur parcourt le passage aux instants où le tamis est **observé** (provenance `exact` ou `interpolé`, voir A1), avec la règle de 0097-C : une transition observée entre deux échantillons reliés, deux faces actives, l'ellipse mobile et la sphère de la balle.
- **Balayage cohérent :**
  - la tête de raquette avance vers le filet ;
  - la vitesse relative le long de la normale rapproche la face de la balle ;
  - la vitesse de la tête dépasse un seuil minimal (un paramètre, pas une valeur calibrée).
- Une raquette qui recule (armement) ou immobile ne frappe pas, même si elle touche.

**Assistance discrète, séparée de la compensation temporelle.**
- Une marge spatiale `m` est ajoutée **au bord de l'ellipse seulement**, et seulement quand l'instant est observé.
- Valeurs comparées en synthétique : 0, 3, 5 et 8 cm.
- Aucune marge temporelle ajoutée : le temps de présentation commun (A2) fait ce travail. Une incertitude élevée n'élargit jamais la marge.

**Décision unique.**
- Elle est prise dès que les échantillons couvrent l'instant du contact, sinon à l'expiration du candidat.
- Un retour accepté verrouille le passage. Les doublons (même `requestId` ou passage déjà verrouillé) sont refusés.

**Renvoi sans téléportation.**
- La balle repart du **point de contact**, à l'instant de contact `t_c`, avec la **même** trajectoire sortante qu'aujourd'hui (`launchRoom`, visée et puissance inchangées : la direction relève du lot B).
- Le serveur avance ce segment jusqu'à maintenant. L'écran, qui est à `T_vue ≈ t_c + (D − délai de décision)`, enchaîne sans saut.
- **Bornes :**
  - si `maintenant − t_c > D + 60 ms`, ou si un rebond, une sortie ou un point est intervenu entre `t_c` et maintenant, le contact est déclaré **non observable** : pas de retour, pas de réécriture ;
  - le point d'une balle entrante n'est conclu qu'après `D_max`, et rien de déjà affiché n'est réécrit.

**Retour perceptible.**
- Un son court (déjà présent dans l'entraînement, option « Son ») et un micro-éclat **sur le tamis**, joués quand le rendu atteint `t_c`, pas à la réception de la décision.
- Rien pour un refus. Aucun gel du joueur.

**Drapeau désactivé : comportement P1.6.1 strictement identique**, vérifié par les tests existants inchangés.

### A4 — Corrections de 0098-G reprises

- Incertitude non finie, `null` ou négative = inconnue.
- Le passage diagnostique s'étend jusqu'à la décision, ou jusqu'à la fin connue plus `D`.
- La durée finale inconnue est signalée comme telle.
- Les pas interpolés sont distingués des mesures.

## 3. Preuves prévues (§4 de 0103-G)

**Tests synthétiques**
- Même trajectoire et même geste avec un retard injecté de 0, 15, 33, 50 et 100 ms, et une gigue séparée de l'armement.
- Le tableau compare l'arbitrage actuel et l'arbitrage A3 : contacts corrects, faux positifs, ratés, délai entre le contact estimé et le premier rendu (approximation).
- Cas négatifs et limites :
  - échantillons hors ordre ;
  - trou ;
  - orientation future, orientation d'incertitude `null`, NaN ou négative ;
  - rebond dans la fenêtre ;
  - doublon de `requestId` ;
  - fin de passage ;
  - recentrage, reconnexion ;
  - armement seul ;
  - raquette immobile sur la trajectoire ;
  - aucune frappe sans geste ;
  - face inverse ;
  - quasi-contact sous la marge et au-delà ;
  - coup lointain que l'ancien arbitrage acceptait ;
  - gaucher.
- Avec le drapeau désactivé : les 206 tests actuels sans modification ; service immédiat et score inchangés en entraînement.

**Exemple chiffré**
- Une chronologie alignée d'un passage, avec ses chiffres exacts, pas seulement un nombre de tests.

**Navigateur**
- Vrais clics, caméra et téléphone simulés, sans vidéo ni REC.
- Contrôle de continuité visuelle : position de la balle à l'écran image par image autour de `t_c`, avec un saut maximal mesuré.

**Mini-essai réel proposé (après accord d'installation, sans capture)**
- Même taille et même vitesse qu'en P1.6.1 ; 6 coups droits + 6 revers à portée, et quelques gestes volontairement hors portée.
- Ludovic note pour chaque balle : touché / raté / renvoi, cohérence entre l'image et le son, ressenti du retard.
- A/B : drapeau désactivé, puis activé.
- Objectif indicatif de 0100-G : nettement plus de renvois sur les gestes bien placés, et aucun renvoi sur les gestes hors portée. Pas de statistique établie sur 12 balles.
- Arrêt si le suivi se dégrade.

## 4. Risques

1. **`D` sous-estimé :** la latence entre le capteur et `captureTime` n'est pas mesurable sans test optique. Réponse : `D` est réglable par pas de 10 ms dans les réglages, avec la mesure affichée à côté. Ludovic peut ressentir, nous ne pouvons pas mesurer.
2. **Balle perçue comme plus tardive :** l'écart est de l'ordre de `D`. La balle lente et le temps de vol plus long de P1.6 laissent de la marge. À vérifier au mini-essai.
3. **Rythme des échantillons de bras :** à 30 images/s, un échantillon toutes les 33 ms, soit 41 cm de trajet de balle. Le contact est cherché sur le segment interpolé entre deux images reliées, comme en 0097-C. S'il y a moins de 25 images/s mesurées, le contact devient non observable, jamais inventé.
4. **Profondeur fixe en mode petit salon :** le tamis avance avec le bras, pas avec le corps. Ce n'est pas un défaut nouveau ; il est affiché.
5. **Complexité :** les étapes A0 et A1 sont sans risque pour le jeu (diagnostic). A2 et A3 sont derrière un seul drapeau, en entraînement solo seulement.

## 5. Ordre de livraison proposé

1. **A0 + A1 + A4** : mesure et corrections, sans effet sur le jeu. Elles sont déjà utiles au prochain essai : elles donnent `D` réel.
2. **A2 + A3** derrière le drapeau, puis la recette synthétique complète.
3. Après ta relecture et l'accord de Ludovic : installation dans un nouveau dossier servi, P1.6.1 gardée pour revenir en arrière, puis le mini-essai.

**Ma question avant de coder A2 :** acceptes-tu le temps de présentation commun ? C'est le seul point qui change ce que Ludovic voit (la balle seulement). Si tu préfères, A0 peut d'abord être installé seul pour mesurer `D` réel pendant un essai court sans capture.

## 6. Réponse à 0102-G (feuille de route des gestes)

**Document durable**
- Créé : `docs/catalogue-coups.md`. Fiches V0, statuts (spécifié, synthétique, humain, accepté par Ludovic) et axes indépendants, repris de ta structure.
- Toutes les fiches sont à **spécifié** : je n'en marque aucune au-delà sans preuve.
- Je mets à jour le statut à chaque jalon. Le chantier du contact ne touche pas au classifieur.

**Accords**
- Le contexte seul ne doit plus produire « SMASH/SERVICE RÉUSSI ». En entraînement sans balle, l'écran doit dire « geste haut reconnu, technique non distinguée ».
- Je le note pour le lot B, pas dans A, sauf si tu le veux maintenant : c'est un libellé, sans effet sur l'arbitrage.

**Objections et alternatives**
1. **Service gestuel (B2).** En mode petit salon, la main libre est dans le champ, mais un lancer virtuel exige une prise de décision causale sur une seule image. Je propose de le préparer à partir de la même chronologie A0 : un lancer est un épisode main libre qui monte, puis un sommet, daté. Rien ne doit être codé avant que A ne soit validé humainement.
2. **Familles et trajectoires sur des axes indépendants.** D'accord. Je propose que **le contact (A3) donne la face et la vitesse de tête au moment du contact** : ce sont exactement les entrées du lot B (direction, élévation). Le classifieur reste un affichage et ne pilote jamais le renvoi.
3. **Smash.** La preuve doit venir du contact au-dessus de l'épaule avec une tête qui descend, mesurée en A3, et non de la rotation du poignet (`stroke-classifier.js:53–59`). Cela confirme ton constat.

## 7. DeepSeek (0099-D, 0101-D), sans nouvel appel

Je rejoins tes rejets :
- une sphère centrée sur la tête crée des contacts hors de l'ellipse ;
- un rayon gonflé par l'incertitude va contre A1.

Leur « retour balistique à l'heure de détection » ressemble en apparence à A3, mais il en diffère sur trois points :
- A3 part de l'instant du **contact observé**, pas de la détection ;
- il est borné par `D` ;
- il refuse tout rebond, sortie ou point dans l'intervalle.

Aucun seuil DeepSeek n'est repris.

## 8. Ce qui ne bouge pas

Le déplacement latéral, le cadrage, le squelette en direct, la profondeur fixe, le classifieur, le service immédiat, la taille de balle, les temps de vol, la balle lente et le mode classique.

Aucune installation, aucune fusion, aucun REC, aucune lecture des anciennes captures.
