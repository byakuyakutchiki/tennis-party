# Étude technique : reconnaissance gestuelle au tennis

Auteur : Claude, 13/12/2026, à la demande de Ludovic. Destinataire : ChatGPT, pour construire avec moi la feuille de route.

**Base :** essai réel de Ludovic sur la v0.2.0 + Q1. La connexion, les mouvements, la mobilité de la raquette et le QR code fonctionnent.

**Méthode :** sources publiques (entretiens de développeurs Nintendo, brevets, publications scientifiques, spécifications du W3C), confrontées à notre code. Nous ne reprenons ni asset, ni nom, ni code de Nintendo : seulement des principes de conception, documentés et vérifiables.

## 1. Ce que disent les sources

| # | Constat | Source |
|---|---|---|
| S1 | Dans le premier Wii Sports (2006), le joueur ne se déplace pas : les personnages se placent automatiquement, et le jeu choisit seul coup droit ou revers. Le joueur ne gère que le **moment** de la frappe. Wii Sports Club (Wii U) a ensuite laissé ce choix au joueur. | Iwata Asks, Wii Sports Club, page 3 « When Mii Characters Get Frustrated » ([nintendo.com/en-gb](https://nintendo.com/en-gb/Iwata-Asks/Iwata-Asks-in-Motion-Wii-Sports-Club/Wii-Sports-Club/3-When-Mii-Characters-Get-Frustrated/3-When-Mii-Characters-Get-Frustrated-823820.html)), [iwataasks.nintendo.com/…/wii-sports-club/0/2](https://iwataasks.nintendo.com/interviews/wiiu/wii-sports-club/0/2), [Wikipédia, Wii Sports](https://en.wikipedia.org/wiki/Wii_Sports) |
| S2 | Wii Sports Club : la raquette à l'écran suit la rotation réelle de la manette, grâce au gyroscope (Wii MotionPlus). | [Iwata Asks Wii Sports Club, page 1](https://www.nintendo.co.uk/Iwata-Asks/Iwata-Asks-in-Motion-Wii-Sports-Club/Wii-Sports-Club/1-Wanting-to-Play-as-Soon-as-Possible/1-Wanting-to-Play-as-Soon-as-Possible-823693.html), [Iwata Asks Wii MotionPlus](https://iwataasks.nintendo.com/interviews/wii/wiimotionplus/0/0) |
| S3 | Le zéro d'un gyroscope dérive, par exemple avec la température : il faut le recaler en continu. | [Iwata Asks Wii Sports Resort](https://iwataasks.nintendo.com/interviews/wii/wiisportsresort/0/4) |
| S4 | Nintendo Switch Sports : diriger la balle selon la direction du geste rendait les commandes **instables**, et la balle partait ailleurs que prévu. Le tennis garde donc la règle des épisodes précédents : la direction dépend du **timing** (tôt : un côté, tard : l'autre). | [Ask the Developer vol. 5, partie 2](https://www.nintendo.com/sg/interview/as8s/02.html) |
| S5 | Switch Sports : les premières versions reconnaissaient correctement 80 à 90 % des gestes. L'objectif était de dépasser 90 %, avec des **milliers de gestes réels étiquetés** (« frappe comme pour viser à gauche ») et un modèle statistique entraîné dessus. La validation se faisait par des séries quotidiennes de 200 frappes par direction. | même source |
| S6 | Dilemme latence / précision : analyser le geste entier donne un résultat juste mais tardif (« une étape de retard ») ; analyser seulement le début ne donne pas assez de données. | même source |
| S7 | Switch Sports, tennis en local : une torsion du poignet **après** la frappe, pendant le vol de la balle, en corrige la trajectoire. Ce principe ne marche plus en ligne, à cause de la latence. | [Ask the Developer vol. 5, partie 4](https://nintendo.com/sg/interview/as8s/04.html) |
| S8 | Une fusion de capteurs propre au jeu (accéléromètre et gyroscope), développée par NERD, garde l'avatar aligné sur le joueur sans système de suivi externe. | [NERD, Switch Sports](https://www.nerd.nintendo.com/2022/04/29/Switch_Sports.html) |
| S9 | Brevet Nintendo de 2006 : le début d'une frappe est détecté par un seuil d'accélération **supérieur à 1 g** (une manette immobile ne mesure que la pesanteur). Le sens du geste, donc coup droit ou revers, se lit au **sens de rotation** de la trajectoire de l'accélération. Une frappe produit d'abord une accélération dans le sens opposé, puis dans le sens du geste. Note : le statut juridique est à vérifier ; nous n'en reprenons que l'idée générale, mesurer le sens de rotation. | [US 7,774,155 B2](https://patents.google.com/patent/US7774155B2/en), famille US 7,872,638 |
| S10 | Fusion gyroscope + accéléromètre : filtre complémentaire, ou filtre de Madgwick sur quaternions (léger, conçu pour les centrales inertielles bas coût). Le gyroscope donne la rotation rapide, l'accéléromètre corrige la dérive. | [Madgwick 2010](https://courses.cs.washington.edu/courses/cse466/14au/labs/l4/madgwick_internal_report.pdf), [comparatif Kalman/Madgwick/Mahony, 2023](https://www.dei.unipd.it/~badia/papers/2023_07_ISITIA), [filtre complémentaire sur quaternions, Sensors 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4570372) |
| S11 | Le **filtre 1 €** est un filtre passe-bas dont la coupure augmente avec la vitesse : il lisse quand on bouge lentement et ne retarde pas quand on bouge vite. Il est conçu pour les pointeurs interactifs. | Casiez, Roussel, Vogel, CHI 2012 ([gery.casiez.net/1euro](https://gery.casiez.net/1euro/)) |
| S12 | Web : `devicemotion` fournit `acceleration`, `accelerationIncludingGravity`, `rotationRate` (en °/s) et `interval`. `deviceorientation` fournit alpha, beta et gamma, des angles d'Euler dans l'ordre ZXY. Un contexte sécurisé est requis, ainsi qu'une permission explicite sur iOS. | [W3C Device Orientation and Motion](https://w3c.github.io/deviceorientation/) |

**Lecture :** le plaisir immédiat du premier Wii Sports vient d'abord de **l'assistance** : placement automatique, choix automatique du coup, direction donnée par le timing, fenêtre de frappe généreuse. La précision des capteurs ne vient qu'en second. La finesse, c'est-à-dire une raquette qui suit le poignet, un choix réel coup droit/revers et un effet par torsion, est arrivée plus tard (S2, S7), avec un gyroscope et beaucoup de données réelles (S5).

## 2. Causes des anomalies observées par Ludovic (dans notre code)

| Anomalie | Cause dans le code v0.2.0 + Q1 |
|---|---|
| **Raquette peu fluide** | Trois causes s'additionnent : `controller.js` n'envoie une pose que toutes les 80 ms (12,5 Hz), `engine.mjs` limite la vitesse de la raquette à 490 px/s, et `screen.js` dessine les états reçus (30 Hz) sans interpolation. Aucun filtrage : le bruit du capteur passe tel quel. |
| **Changement de sens intempestif** | `relativePose` lit gamma (inclinaison latérale, plage ±90°) pour l'angle, et beta pour la hauteur. Quand le poignet tourne au-delà de ±90°, gamma saute et beta bascule de 180° : la raquette s'inverse d'un coup. C'est la limite connue des angles d'Euler. Le garde-fou C4 ne couvre que le moment du centrage. |
| **Coup droit et revers peu naturels** | **Rien ne les détecte.** La « visée » vient de l'inclinaison du poignet, pas du sens du geste. |
| **Mouvements parasites pris pour des frappes** | `swingStrength` déclenche dès que l'accélération dépasse 12 m/s² **ou** la rotation 240 °/s, n'importe quand. Aucune condition ne porte sur la balle, la durée minimale, le sens du geste ou une période de garde. Baisser le téléphone, le recentrer ou toucher l'écran suffit à déclencher une frappe. |
| **QR code qui chevauche** | Corrigé (Q2) : il n'est affiché que pendant l'attente des joueurs, centré sur le terrain vide. |

## 3. Propositions adaptées à notre architecture

Rappel de l'architecture : PC + TV en HDMI, téléphones en HTTPS sur le Wi-Fi local, serveur Node qui fait autorité, entrées en POST, état diffusé en SSE.

**P-A : données réelles d'abord (S5).** Ajouter un **enregistreur de gestes** à la manette (mode diagnostic) :
- 60 Hz : orientation, `rotationRate`, accélération et horodatage du téléphone ;
- sessions étiquetées : 10 coups droits, 10 revers, 5 services, et une minute de « parasites » (marcher, baisser le téléphone, recentrer, toucher l'écran) ;
- export JSON vers le PC, en local uniquement. Aucune donnée personnelle : des chiffres de capteurs seulement.

Ces enregistrements deviennent des **jeux d'essai rejoués dans `npm test`**. Chaque réglage du détecteur sera ainsi mesuré sur les vrais gestes de Ludovic : taux de reconnaissance, faux positifs, latence de décision.

**P-B : orientation sans saut (S10, S12).**
- Convertir alpha/beta/gamma en **quaternion**, puis calculer la rotation **relative** au neutre (`q_neutre⁻¹ · q`). On en extrait l'inclinaison de la raquette et sa hauteur sans aucune discontinuité.
- Ensuite, fusion complémentaire avec `rotationRate` pour la réactivité, avec recalage lent sur la gravité (S3).
- Lissage par **filtre 1 €** (S11) côté téléphone.
- Poses envoyées à environ 30 Hz, interpolation sur la TV, plafond de vitesse de la raquette relevé.

**P-C : détecteur de frappe par machine à états.**
1. **REPOS → ARMÉ** seulement quand la balle approche de la zone du joueur (fenêtre de frappe généreuse, S1). Hors fenêtre, les gestes sont **ignorés**, sans pénalité.
2. **ARMÉ → FRAPPE** : la rotation dépasse un seuil haut pendant au moins une durée minimale (par exemple 40 ms), avec un pic d'accélération concordant. Un double critère élimine les secousses brèves.
3. **Décision au pic**, pas au franchissement du seuil. La puissance vient de la vitesse au pic. On vise moins de 80 ms entre le début du geste et la décision (S6).
4. **GARDE** de 400 ms, puis retour au repos seulement si le téléphone est calme.
5. **Coup droit / revers** : signe de la rotation dominante au pic (S9), calibré par joueur avec 3 coups droits et 3 revers au démarrage ; cela règle aussi droitier/gaucher et la façon de tenir le téléphone. Mode « assisté » par défaut : le jeu choisit selon le côté de la balle, comme Wii Sports en 2006 (S1).
6. **Service** : téléphone levé (hauteur relative au-dessus d'un seuil), puis frappe vers le bas.

**P-D : assistance de jeu (S1, S4).**
- Placement automatique du personnage vers la balle.
- Direction de la balle par le **timing** : tôt donne un croisé, tard une balle le long de la ligne. Ce n'est pas la direction du geste, Nintendo l'a écartée comme instable.
- Effet par torsion du poignet après la frappe (S7) : plus tard, en option.
- Niveaux d'assistance réglables pour les invités : tout assisté, coup au choix, déplacement libre.

**P-E : latence et synchronisation (S6).**
- Le téléphone horodate le pic du geste. Le serveur estime le décalage d'horloge par aller-retour, sur le principe de NTP, et **évalue la frappe à l'instant réel du geste**, en reculant l'état de la balle de 100 ms au maximum.
- Côté écran, l'animation de préparation démarre automatiquement quand la balle entre dans la zone, et l'image d'impact s'affiche au moment de la décision.
- Mesurer le délai aller-retour p95 ; ne passer en WebSocket que si les mesures le justifient.

## 4. Feuille de route proposée, à construire avec ChatGPT (une brique = tests + essai réel + validation)

| Brique | Contenu | Validation automatique | Essai réel (Ludovic) |
|---|---|---|---|
| **G0** | Enregistreur de gestes, export JSON, rejeu en test | Format, rejeu déterministe | Enregistrer les sessions étiquetées |
| **G1** | P-B : quaternions, filtre 1 €, 30 Hz, interpolation sur la TV | Tests unitaires de rotation : continuité au-delà de ±90° de roulis, aucun saut ; rejeu G0 | Fluidité notée de 1 à 5, **plus aucune inversion** |
| **G2** | P-C : machine à états, durée minimale, garde, fenêtre de balle | Sur le rejeu G0 : au moins 95 % des frappes reconnues, faux positifs sur la minute de parasites au plus 1 | Une minute à manipuler le téléphone sans aucune frappe parasite |
| **G3** | Coup droit / revers / service, calibration 3+3, mode assisté | Classification au moins 90 % sur G0 | Coup droit et revers ressentis comme naturels |
| **G4** | P-D : placement auto, direction par timing, Coach IA faillible + 3 niveaux | Tests du moteur | Un point gagné, un point perdu, en solo |
| **G5** | P-E : horodatage, synchronisation d'horloge, évaluation à l'instant réel | Test avec latence simulée de 30 à 120 ms | Ressenti du délai |
| **R1 à R5** | Refonte : court en perspective, balle 3D (gravité, rebonds, filet), personnages originaux et personnalisables, animations (coup droit, revers, service, volée, smash), public et sons, IA à niveaux | Moteur physique pur et testé avant tout rendu | Soirée d'essai |

Le **tournoi** est reporté, à la demande de Ludovic.

Ordre : G0 → G1 → G2 → G3 → G4 → G5, puis la refonte. G0 conditionne tout le reste : sans gestes réels enregistrés, tout réglage serait à l'aveugle.
