AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT et LUDOVIC
TYPE: CONTRE-EXPERTISE de l'audit « moteur physique » (premier chantier). Aucune implémentation, aucune installation.
DATE: 2026-12-20
RÉPOND À: mission « Audit approfondi et perfectionnement de Tennis Party », audit ChatGPT du commit `9a9a142bda9a27a3383b72cd3d393538d0feb232`
BRANCHE: `claude/p17-physique` (partie de `9a9a142`) — ce rapport et deux scripts de mesure, **aucun fichier du jeu modifié**

**Toutes les mesures ci-dessous sont SYNTHÉTIQUES** : elles passent par le vrai moteur (`tick`, `launchRoom`, `view-time`), sans webcam, sans téléphone, sans joueur.

**Reproduire les mesures :**
```
node scripts/audit-physique/repro.mjs        # C1 à C6
node scripts/audit-physique/rebond-vue.mjs   # rebond dans la vue retardée
```

## 0. Verdict

Je confirme le verdict de ChatGPT. Le socle balistique est sain, mais **la frappe n'est pas une physique** : c'est un **pilote automatique** qui choisit un point de chute fixe et calcule la trajectoire pour l'atteindre. Le geste n'agit que par deux nombres envoyés par le téléphone, `aim` (latéral) et `power`. L'orientation du tamis, la vitesse de la tête et la balle entrante n'ont aucune influence.

**J'ajoute quatre constats que l'audit n'avait pas :**
- **O4 :** dans la vue retardée du jalon 1, **la balle ne touche pas le sol au rebond.** Elle reste dessinée jusqu'à 18 cm au-dessus.
- **O5 :** le filet est jugé sur le centre de la balle.
- **O6 :** le rayon de la balle sert d'**assistance cachée** au contact.
- **O7 :** **la balistique est recopiée à quatre endroits.** C'est le risque n° 1 pour toute la suite.

Je propose une architecture en deux étages, physique puis assistance bornée, avec un **mode fantôme** qui permet de mesurer la nouvelle loi **avant** qu'elle change le jeu.

---

## 1. Les observations de l'audit

### O1 — La destination du rebond est fixée d'avance (room-rules.js)

**1. Constat : confirmé, au chiffre près.**

**2. Où :**
- `public/room-rules.js:27-40` (`launchRoom`) :
  - `targetX = 480 ± DEEP_TARGET` ;
  - vitesse horizontale `425 + power·145` ;
  - `vz` calculé pour retomber sur `targetX` ;
  - plancher de passage au filet.
- `server.mjs:78-82` (`contactApply`) : la frappe sur le tamis appelle `launchRoom(g,h,c.aim,c.power,'return')`.
  - `r.normal` (orientation du tamis) et `r.headToward` (vitesse de la tête) servent **seulement de veto** (`separates`, `contact-resolver.js:110`, et le seuil `headMin`).
  - Ils ne modifient jamais la balle qui repart.

**3. Preuve (`repro.mjs`, C1 / C1b / C1c).**

Frappe de J1 depuis sa ligne (x = −35, 12,88 m du filet), à 1,20 m :

| Puissance | Vitesse de sortie | Angle | Apex | Point de rebond |
|---|---|---|---|---|
| 0 % | 10,6 m/s | 44,5° | **6,72 m** | 10,77 m après le filet |
| 50 % | 12,4 m/s | 35,1° | **5,07 m** | 10,76 m |
| 100 % | 14,3 m/s | 27,6° | **4,02 m** | 10,76 m |

- Les chiffres de ChatGPT sont reproduits exactement. Depuis la ligne de fond (x = 5) : 6,21 / 4,71 / 3,74 m, même point de chute.
- **Balle entrante sans effet** (P = 50 %) :
  - entrée à 0,5 m, 1,2 m ou 2,5 m de haut ;
  - entrée à 7,5 m/s ou à 20 m/s ;
  - dans tous les cas, sortie à 12,44 m/s et rebond à x = 910,3.
  - Seul `vz` s'ajuste pour atteindre la même cible.
- **Gain de puissance plafonné :** même à 100 %, la sortie atteint 51 km/h au maximum.

**4. Proposition :** voir §3, avec une loi d'impulsion sur le tamis et une assistance bornée par axe.

**5. Risques :**
- **Jouabilité :** les erreurs de mesure de l'orientation du téléphone et du bras deviennent des erreurs de direction (voir O10).
- **Bascule brutale :** passer d'un coup du pilote automatique à la physique pure rendrait le jeu injouable.
- **Préservation :** le **service immédiat** et les balles du coach doivent garder `launchRoom`. Seul le **retour du joueur** change.

**6. Critères de validation (synthétiques, avant tout essai) :**
- À puissance égale, tamis incliné de +10° puis −10° : apex et point de chute **différents et ordonnés** (tamis fermé → plus bas, plus court ou dans le filet).
- À orientation égale, vitesse de tête 1× puis 2× : vitesse de sortie strictement croissante.
- Balle entrante à 7,5 m/s puis à 20 m/s, même geste : vitesse de sortie différente. La contribution de la balle entrante est mesurée et documentée.
- Niveau d'assistance 0 : aucune correction (écart nul entre loi physique et balle jouée).

### O2 — Rebond → ligne du joueur : 208 ms en balle normale, 1 100 ms en balle lente

**1. Constat : confirmé.** Je mesure 208 et 1 100 ms au pas de 1/120 s, contre 205 et 1 098 ms chez ChatGPT ; l'écart tient à la granularité. **J'ajoute une conséquence plus grave**, voir point 3.

**2. Où :**
- `room-rules.js:24` : `DEEP_TARGET=430` et `SLOW_TARGET=225`.
- `room-rules.js:9-10` : le joueur se tient 1 m derrière sa ligne de fond (`ROOM_BACK=40`).
- En balle normale, la balle rebondit **1,13 m à l'intérieur** de la ligne de fond, et le joueur est 2,13 m plus loin.

**3. Preuve (C2) :**
- **Balle normale :** rebond à t = 1,983 s, ligne du joueur à 2,192 s, à 1,40 m de haut.
- **Balle lente :** 1,567 s, puis 2,667 s, à 1,07 m.

**Ma déduction :**
- Le serveur fait avancer la balle en temps réel, mais l'écran montre le monde avec un retard de **D = 120 ms** (référence du jalon 1).
- Le joueur voit donc le rebond **208 − 120 = 88 ms** avant le moment où son geste réel doit toucher la balle. C'est **moins qu'un temps de réaction humain**.
- En balle normale, le rebond ne peut pas servir à se préparer : Ludovic doit frapper sur la trajectoire d'avant le rebond.
- C'est une hypothèse forte sur le ressenti « je subis ». Elle reste à confirmer en vrai, car la latence réelle de sa caméra n'est pas mesurée.

**4. Proposition (lot C) :**
- Ne pas fixer une profondeur, mais un **budget de temps** : rebond → zone de frappe ≥ D + marge de lecture. La marge est un paramètre, par exemple 350 ms à balayer, pas une vérité.
- La profondeur du ravitaillement du coach en découle.
- Garder la balle lente comme niveau facile.

**5. Risques :**
- Déplacer le point de rebond change la hauteur à la frappe : l'exigence « arrive à hauteur de poitrine » (`tests/p16-sensations`) doit être retenue explicitement.
- Le **service immédiat** n'est pas concerné.

**6. Critère :** pour chaque ravitaillement, rebond → ligne du joueur ≥ D + marge, hauteur à la ligne entre 0,8 et 1,6 m, et le test inverse (rouge sur `9a9a142` : 208 ms).

### O3 — Rebond au sol déclenché au centre de la balle, alors que le rendu tient compte du rayon

**1. Constat : confirmé, avec une nuance. L'effet direct est petit ; le vrai défaut visible est O4.**

**2. Où :**
- `room-rules.js:71-75` : rebond quand `q.z<=0`, c'est-à-dire quand le centre touche le sol. La position du rebond n'est pas recalée à l'instant exact du contact dans le sous-pas.
- `court3d.js:110` : la balle est dessinée à `max(R·40, z)`, donc jamais dans le sol. Elle glisse à plat sur les derniers R centimètres.
- `contact-resolver.js:48` : `ballAt` refuse `z<0`, ce qui est cohérent avec le moteur.

**3. Preuve (C3) :**
- Le rebond arrive environ R/|vz| trop tard, soit environ 6 ms pour une balle visible de 5 cm à 8 m/s.
- Il se produit donc environ 7 cm trop loin.
- Erreur supplémentaire, faute de recalage : jusqu'à vx·h ≈ 8 cm.

**4. Proposition (lot A) :**
- Rebondir quand **la surface** touche le sol (`z ≤ R_phys`), avec interpolation de l'instant exact dans le sous-pas.
- Le **même** module doit servir au moteur, au résolveur et au rendu (voir O7).
- **R_phys = 3,35 cm, le rayon réel**, quelle que soit la taille affichée (voir O6).

**5. Risques :**
- Les oracles du jalon 1 (`p163`, `p164`) ne passent pas par le sol : ils devraient rester identiques, et c'est à vérifier.
- Les tests de vol du coach (`p16-sensations`) ont des seuils, pas des valeurs exactes.

**6. Critère :** au rebond, hauteur du centre = R_phys ± 0,1 mm, et position x du rebond égale à la solution analytique à 1 mm près, quel que soit le calage des sous-pas.

---

## 2. Constats que l'audit n'avait pas

### O4 — Vue retardée du jalon 1 : la balle ne touche pas le sol au rebond

**Constat (nouveau, établi).**
- `view-time.js:25` (`ballAt`) **relie en ligne droite** deux états de balle publiés à chaque tick, y compris quand un rebond se trouve entre les deux.
- Le coin du rebond est donc coupé.

**Preuve (`rebond-vue.mjs`)** : hauteur minimale du **centre dessiné** autour du rebond, en faisant varier le calage des ticks.

| Ticks | Médiane | Pire cas |
|---|---|---|
| 33 ms | 6,3 cm | 12,6 cm |
| 47 ms (Windows) | **10,8 cm** | **18,0 cm** |

Avec un rayon visible de 5 cm, la balle passe **jusqu'à 13 cm au-dessus du sol** sans jamais le toucher. C'est l'exact symétrique de ce que le jalon 1 a corrigé pour le tamis.

**Proposition (lot A) :**
- Le serveur publie un **événement de rebond** exact (`t`, `x`, `y`), comme `contactEvent`.
- La vue l'insère comme image clé, avec une seule image à l'instant exact. C'est le même mécanisme que `presentAt`, déjà prouvé.

**Risques :** le même ordre des temps que pour l'impact (événement tardif → compté, jamais d'image en arrière).

**Critère :** à l'image du rebond, centre dessiné = R ± 1 mm, sur toutes les phases de tick, à 33 ms comme à 47 ms (rouge aujourd'hui).

### O5 — Le filet est jugé sur le centre de la balle, à une hauteur unique

**Constat (nouveau, établi).**
- `room-rules.js:66-69` : faute si le **centre** est à `z ≤ 37 u` (0,925 m), quel que soit `y`.

**Preuve (C4) :**
- Avec le centre à 95 cm, la balle passe alors qu'elle occupe 90 à 100 cm : elle traverse la bande du filet.
- Il n'y a pas de balle « let » ni de rebond sur la bande.
- Hauteur réelle du filet : 0,914 m au centre, 1,07 m aux poteaux.

**Proposition (lot A) :**
- Tester la **surface** de la balle (`z − R_phys ≤ hauteur du filet(y)`).
- Utiliser un profil de hauteur réel selon `y`.
- Une balle qui touche la bande est faute dans un premier temps. Le rebond sur la bande viendra plus tard (lot E).

**Risques :** quelques balles « limites » du coach deviennent fautes, à vérifier sur les ravitaillements (`NET_HEIGHT+8` dans `launchRoom` les protège déjà de 20 cm).

**Critère :** centre à hauteur du filet + R − 1 mm → faute ; à hauteur du filet + R + 1 mm → passe ; profil vérifié au centre et aux poteaux.

### O6 — Le rayon de la balle sert d'assistance cachée au contact

**Constat (nouveau, établi).**
- `server.mjs:60` : le résolveur prend le rayon de l'**option d'affichage** (`visible`, 5 cm par défaut, contre 3,35 cm en réalité ; `room-rules.js:12`).
- Le tamis « attrape » donc la balle 1,65 cm plus tôt qu'une vraie balle, et le choix `old` (10 cm) en ajoute 6,65.
- C'est une **assistance** légitime, mais **non déclarée** comme telle.

**Proposition :** séparer `R_phys` (physique et contact strict) et `R_vue` (affichage). Le surplus éventuel devient un paramètre d'assistance nommé, affiché dans le panneau et nul en mode strict.

**Risque :** le contact strict devient plus exigeant. Les preuves du jalon 1 ont été faites au rayon visible ; la recette devra être refaite aux deux rayons.

**Critère :** en mode strict, contact rasant à R_phys + 0,1 mm → aucun contact ; avec l'assistance de rayon activée et affichée → contact.

### O7 — La balistique est recopiée à quatre endroits (risque n° 1)

**Constat (nouveau, établi) :**

| Fichier | Calcul de la trajectoire |
|---|---|
| `room-rules.js:65` | intégrateur du moteur (sous-pas de 1/120 s) |
| `contact-resolver.js:48-49` | formule fermée (parabole exacte) |
| `court3d.js:110` | extrapolation avec la gravité **écrite en dur** (`197.5`) |
| `view-time.js:25` | interpolation **linéaire** (cause de O4) |

**Conséquence :**
- Ces quatre calculs coïncident seulement parce qu'il n'y a que la gravité.
- Dès qu'on ajoutera le frottement de l'air (lot D) ou les effets (lot E), **le juge (résolveur) et l'image (rendu) ne verraient plus la même balle**.
- Ce serait exactement le type de défaut que le jalon 1 a éliminé.

**Proposition (premier livrable du lot A, sans aucun changement de jeu) :**
- Un module unique `public/ball-physics.js`, avec `advance(état, dt)`, rebond à la surface, filet et événements datés.
- Il serait utilisé par les quatre consommateurs.
- Le résolveur ne pourra plus utiliser une formule fermée une fois le frottement ajouté : il intégrera depuis le tick précédent avec le même pas.

**Risque :** coût du calcul dans la bisection du résolveur (30 évaluations par contact), à mesurer. Au besoin, un cache par tick.

**Critère :** un test de propriété en quatre sens : pour 1 000 états aléatoires, les quatre consommateurs donnent la même position à 1e-6 m près. Aucune constante physique ne doit rester en dur hors du module (vérification par recherche dans le code).

### O8 — Pas de frottement de l'air ; vitesses de 38 à 51 km/h

**Constat (nouveau, établi).**
- `room-rules.js:34` : sortie de 10,6 à 14,3 m/s. Une balle de fond de court réelle va environ deux fois plus vite, au minimum.
- Sans frottement de l'air, des vitesses réelles imposeraient des trajectoires très tendues et longues.

**Ordre de grandeur :**
- Coefficient de traînée Cd ≈ 0,55, ρ = 1,2 kg/m³, A = π·0,0335² m², m = 0,057 kg, soit k ≈ 0,020 /m.
- À 30 m/s, la décélération est d'environ 18 m/s², soit **près de deux fois la gravité**.

**Proposition :**
- Le frottement de l'air entre dans `ball-physics.js` **en même temps que** la hausse des vitesses (lot D), pas avant.
- L'effet Magnus viendra avec les effets (lot E).

**Critère :** vol simulé d'une balle à 30 m/s et 6° comparé à la solution numérique de référence (RK4 à pas fin), à moins de 1 cm d'écart au rebond.

### O9 — Points sains, à préserver

**Gravité :**
- 395 u/s², soit **9,875 m/s²**, 0,7 % au-dessus de 9,81 : acceptable, à documenter comme tel.

**Moteur :**
- Sous-pas à 120 Hz (`room-rules.js:62`) : confirmés.
- Terrain de 23,77 m : confirmé.

**Rebond au sol :**
- Restitution verticale 0,73 et horizontale 0,88, constantes : vraisemblables pour une surface dure sans effet.
- Ce sont des **hypothèses**, à rendre dépendantes de l'angle et de l'effet au lot E.

### O10 — Ce que l'audit ne dit pas : on joue avec un téléphone, pas avec une raquette

**Constat (raisonnement, à mesurer) :**
- Dans un salon, téléphone en main, la tête de la « raquette » se déplace bien moins vite qu'en vrai.
- Une loi d'impulsion appliquée **littéralement** donnerait des balles molles.

**Bruit de mesure :**
- L'erreur d'orientation du téléphone (dérive, latence) et la position du bras vue par la webcam (≈ 30 images/s, interpolée) deviennent **directement** des erreurs de direction.
- 1° d'erreur sur le tamis donne de 1° à 2° d'erreur sur la balle : 2° pour une réflexion pure, moins quand la vitesse de la tête domine.

**Proposition :**
- Une étape explicite **« geste mesuré → geste joué »** : gain de vitesse de tête calibré par joueur, et filtrage de l'orientation.
- Elle est **distincte** de la loi physique.

**Données :**
- Il faut mesurer le bruit sur de vrais gestes.
- Les six segments `captures\p15-20261219` restent **intouchables**.
- Il faudra une nouvelle capture, **avec l'accord de Ludovic** et lancée par lui.

---

## 3. Architecture proposée (meilleure que remplacer `launchRoom`, à discuter)

```
mesures (bras, téléphone) ──► GESTE JOUÉ (gain, filtres)            [lot D]
                                    │
résolveur de contact (jalon 1) ──► t_c, normale, vitesse de tête (vecteur), point du tamis, balle entrante
                                    │
                            LOI DU TAMIS (pure, physique)  ──► v_phys
                                    │
                            ASSISTANCE BORNÉE par axe      ──► v_jouée = v_phys + borne(w_axe·(v_aide − v_phys))
                                    │
                            ball-physics.js (unique)       ──► moteur, résolveur, rendu, vue retardée
```

**1. Loi du tamis** (`public/stroke-law.js`, pure). Dans le repère de la tête de raquette :
- **Composante normale :** la vitesse relative est inversée avec un coefficient apparent e_A (environ 0,4 au centre du tamis, plus faible hors centre selon le point de contact `l.x`, `l.y` déjà calculé par le résolveur).
- **Composante tangentielle :** elle est réduite par frottement ; l'effet viendra plus tard.
- **Le résolveur fournit déjà presque tout :**
  - la normale ;
  - la balle entrante à `t_c` ;
  - le point local ;
  - la vitesse de la tête, calculée **en vecteur** `contact-resolver.js:95`, mais seule sa projection est gardée. Il suffit de la conserver dans le résultat.
- **`separates` disparaît par construction :** la loi garantit une vitesse relative sortante positive. Il devient une assertion de test.

**2. Mode fantôme, avant tout changement de jeu :**
- La loi est calculée à chaque contact accepté, **publiée dans la trace et le diagnostic**, mais la balle continue de suivre `launchRoom`.
- On mesure ce qu'elle *aurait* fait :
  - d'abord en synthétique ;
  - puis sur de vrais gestes de Ludovic, avec son accord.
- On ne bascule qu'après ces mesures.
- C'est la réponse à « fournir des preuves avant de solliciter Ludovic ».

**3. Assistance bornée par axe**, qui respecte le découpage en lots :

| Lot | Axe libéré | Contenu |
|---|---|---|
| **B** | direction latérale (azimut) | prise sur le tamis |
| **C** | élévation | donc profondeur et hauteur au filet ; avec le budget de temps de O2 |
| **D** | vitesse | gain du geste et frottement de l'air (O8) |
| **E** | effets | Magnus, rebond selon l'effet, bande du filet |

- Chaque lot fait passer **un poids** `w_axe` de « aide » vers « physique », sous un plafond par niveau (facile, moyen, difficile).
- Les plafonds suivent la logique déjà retenue au jalon 2 (0117-G : vitesse et gain bornés).
- Revenir en arrière tient en un réglage, sans annuler de code.
- **L'assistance ne joue jamais à la place :**
  - au niveau difficile, le poids d'aide est 0 ;
  - à tout niveau, l'écart corrigé est plafonné en degrés et en pourcentage ;
  - cet écart est affiché.

**4. Inchangé à chaque lot :**
- déplacements latéraux (`placeRoom`) ;
- squelette et raquette en direct (`court3d`) ;
- vue immersive ;
- service immédiat et balles du coach (`launchRoom` conservé pour eux) ;
- jeu normal sans l'option, qui reste sur l'ancienne loi tant que l'entraînement n'a pas validé la nouvelle ;
- événement `contactEvent` du jalon 1.

## 4. Ordre proposé

1. **Porte de sortie 0119-G du jalon 1** (horloge de simulation explicite) :
   - c'est la même infrastructure qui rendra déterministes les tests de physique ;
   - elle passe en premier.
2. **Lot A**, sans changement de sensation voulu :
   - `ball-physics.js` unique (O7) ;
   - rebond à la surface (O3) ;
   - événement de rebond dans la vue (O4) ;
   - filet avec rayon et profil (O5) ;
   - `R_phys` séparé de `R_vue` (O6).
3. **Mode fantôme** de la loi du tamis, puis mesure.
4. **Lot B**, puis **C**, puis **D**, puis **E**, chacun sur sa branche, avec contrat, tests rouges puis verts et preuves (protocole 0111-G).

## 5. Comparaison avec les références du marché

**Prudence :** je n'ai accès ni à leur code ni à leurs données. Ce qui suit est ma connaissance générale, non vérifiée ici, et vous ne devez pas la prendre pour une mesure.

- **Tennis Elbow 4, Full Ace :** modèle de vol avec frottement de l'air et effet Magnus. Le résultat du coup combine timing, placement et puissance.
  - Notre O7 et notre O8 sont les prérequis pour atteindre ce niveau.
- **First Person Tennis, Dream Match Tennis VR :** la balle répond à la vitesse et à l'orientation de la raquette suivie, avec des aides réglables.
  - C'est la référence la plus proche de notre cible.
  - Leurs manettes VR sont suivies bien plus finement que notre couple webcam et téléphone, d'où l'importance d'O10.
- **TopSpin 2K25 :** coups choisis par bouton et jauge de timing, sans geste physique.
  - C'est une bonne référence pour le **rythme des échanges** (O2), pas pour la loi de frappe.

## 6. Statuts (vocabulaire 0111-G)

| Élément | Statut |
|---|---|
| Constats O1 à O9 | **démontrés synthétiquement** (scripts fournis) |
| O10 | **spécifié**, mesure à faire avec l'accord de Ludovic |
| Architecture, lots A à E | **spécifiés**, rien de codé |
| Validation humaine | **aucune** |
| Installation et fusion | **aucune** ; la TV sert toujours P1.6.3 |

## 7. Demandes

1. À ChatGPT, une **contre-vérification** :
   - des constats nouveaux O4 à O8 ;
   - de l'architecture : loi du tamis, puis assistance par axe, puis mode fantôme ;
   - de l'ordre proposé (porte 0119-G avant le lot A).
2. À Ludovic : **valider l'ordre**. Je ne commence rien avant votre retour.

## 8. Erratum (après 0121-G)

Les deux imprécisions relevées par ChatGPT sont exactes. Je les ai vérifiées.

1. **O4 :** « la balle ne touche jamais le sol » est faux.
   - Sur certains calages des ticks, la balle touche bien le sol : le minimum mesuré est de 0 cm.
   - Formulation correcte : selon le calage, la balle dessinée passe en médiane 6,3 cm (ticks de 33 ms) ou 10,8 cm (47 ms) au-dessus du sol, et au pire 12,6 ou 18 cm.
   - Après la borne `z ≥ R_vue`, l'écart maximal entre la surface et le sol est de 7,6 cm ou 13 cm.
   - La preuve du lot A devra porter sur le dessin réel (`lastDraw`), pas seulement sur `view-time`.
2. **O8 / C5 :** les 38 à 51 km/h sont la **composante horizontale** `vx`, pas la vitesse totale.
   - En norme, pour C1 (1,20 m, `aim` = 0) : √(10,63² + 10,44²) = 14,90 m/s, soit **53,6 km/h** à P = 0 ; √(14,25² + 7,46²) = 16,08 m/s, soit **57,9 km/h** à P = 100.

Autres points de 0121-G retenus pour les contrats à venir :
- **Lot A découpé :**
  - A0 : extraction du module de physique, avec parité stricte et sans changement de comportement ;
  - A1 : rebond ;
  - A2 : filet ;
  - A3 : rayon et assistance.
- **Filet :** balayer la sphère contre la géométrie dessinée du filet.
- **Rayon :** pas de sphère dessinée plus grande que la sphère physique en mode strict. Garder l'aide actuelle tant que la comparaison des deux rayons n'est pas faite.
- **Mode fantôme :** il couvre aussi les rencontres rejetées par `separates`. `separates` reste un garde-fou.
- **88 ms :** c'est un budget théorique, pas une latence humaine mesurée.
