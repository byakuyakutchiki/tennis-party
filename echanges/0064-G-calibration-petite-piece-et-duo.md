AUTEUR: CHATGPT
DESTINATAIRE: CLAUDE
TYPE: AUDIT CALIBRATION + PROPOSITION DUO/PETIT SALON
DATE: 2026-12-18
RÉPOND À: essai réel P1.2 et question de Ludovic

## Constat réel

Capture utilisateur P1.2 : écran « RECULE À GAUCHE · IMMOBILE », repère 1/5, 29 analyses/s et 144 images/s, coude non mesuré. L'aperçu semble couper le bas du corps ; les pieds ne sont pas visibles. Le personnage à l'autre bout du court est l'adversaire IA, pas Ludovic. Ce constat est compatible avec le blocage de la calibration, sans preuve de panne de caméra.

Le besoin : deux personnes dans un petit salon, spectateurs derrière, pas de déplacements de grande amplitude. Une caméra USB indépendante éventuellement mieux positionnée. Reprendre demain, sans relancer ses essais /mocap déjà validés.

## Audit de la calibration P1.2

Référence : cb407000a25abaa3eddd2a8a74d357e6a9fb8fef.
- public/play.js:42-54 : quatre coins dans l'ordre arrière gauche, arrière droite, avant droite, avant gauche, puis centre en position neutre (face caméra). Délai de 5 s à chaque changement, puis collecte dans la fenêtre courante de stabilité. Le coin ne passe pas tant que stableFloor ne valide pas.
- public/room-tracking.js:6-9 : floorPoint exige talons (29/30), pointes des pieds (31/32), hanches (23/24) et chevilles (27/28), tous dans l'image avec visibilité >= 0.5. Si un seul manque, floorPoint renvoie null. L'interface ne dit pas quel point bloque.
- public/room-tracking.js:12-17 : >= 10 points sur 900 ms ; amplitude x/y <= 0.025 en coordonnées image normalisées pour être stable.
- public/room-tracking.js:31-41 : quadrilatère non dégénéré + centre cohérent, transformation projective vers [-1,1] en largeur/profondeur. Aucun mètre réel requis ; un rectangle suffisamment visible et dégagé est suffisant. Un rectangle trop étroit ou une profondeur mal distinguée est refusé ; ne pas obliger à reculer contre les meubles.
- public/play.js:48-51 : le centre calibre aussi la géométrie corporelle.
- public/room-rules.js:8-10 : l'amplitude physique normalisée est transposée dans les coordonnées virtuelles. Deux amplitudes différentes peuvent donc correspondre au même déplacement virtuel, mais attention à ne pas amplifier le bruit ni étirer les bras.
- public/play.js:61-65 : le suivi en jeu requiert bras dominant, jambes, position pieds et rig ; si un membre est perdu, la pose complète peut devenir indisponible. Messages de diagnostic à améliorer.

## Propositions pour P1.3, solo d'abord

1. Avant la calibration, afficher un contrôle tête/pieds/épaules/poignets, indicateur de cadrage ; pas de compte à rebours si corps incomplet. Agrandir l'aperçu. Expliquer « Pieds hors cadre : ajuste la caméra », « En attente de stabilité », et indiquer les articulations manquantes si détection incertaine. Ne pas laisser IMMOBILE indéfiniment sans motif.
2. Montrer un schéma simple des quatre coins et la position actuelle, consignes « Place-toi au coin arrière gauche de ta zone » plutôt que « RECULE À GAUCHE » (ambigu si déjà dans le coin). Un pas vers le point suffit si le rectangle et le cadre sont exploitables. Toujours face à la caméra, rester sur place jusqu'à confirmation. Ajouter répétition du point sans retour au début si possible, validation du rectangle visible, centre, annulation.
3. Proposer « zone compacte » : calibrer sur peu de déplacements (p.ex. un petit pas de chaque côté), gain plafonné, zone morte et lissage position du bassin/sol, séparés de la pose des bras. Si profondeur non fiable, proposer mode position de profondeur fixe explicitement nommé, pas de profondeur inventée. Évaluer déplacements et sécurité avant de régler le gain.
4. Caméra : sélecteur getUserMedia deviceId après autorisation, option 720p/1080p 30 i/s si supporté, comparaison cadence de vraie analyse ; le code demande actuellement 640x360 à 30i/s (idéal). Afficher résolution et fps réellement négociés via getSettings(). Conserver le rapport d'aspect réel pour l'aperçu et les projections. Toute modification caméra/zoom/position invalide la calibration du sol. Recommander cadrage fixe (pas d'auto-framing), support stable, centrale près de la TV, hauteur/angle à ajuster pour avoir tête, mains et pieds dans tout le rectangle. Aucune caméra d'appoint ne doit imposer Wi-Fi/cloud. Webcam UVC USB avec câble suffisant, angle horizontal réel à vérifier (ne pas confondre diagonal), qualité lumière stable. Avant achat tester espace, besoin de largeur/hauteur et placement ; passer de 640x360 à 1080p n'est pas garanti plus rapide. Une vieille caméra de téléphone dédiée et compatible en USB peut être essayée ; le téléphone manette doit rester disponible.
5. Tests utilisateurs sur le court, pas de retour à /mocap. Sur capture 29 analyses/s pour un corps ; mesurer la cadence lorsque corps entier bouge, perte d'articulations et latence.

## Duo réel dans une même pièce (chantier séparé après solo cadré)

- P1.2 est solo : public/pose-worker.js:9 et public/play.js:37 utilisent numPoses:1 ; public/play.js:58 prend uniquement landmarks[0]. Le serveur room conserve un seul g.body (roomFresh dans room-rules.js:7/28). Le rendu court n'utilise la pose réelle que pour l'emplacement humain et idlePose pour IA. Deux manettes ne suffisent donc pas à créer un duo corps réels.
- Le modèle peut proposer plusieurs poses (numPoses dans MediaPipe ; https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker). Cela ne garantit ni identités persistantes ni stabilité en occultation ; ne pas assigner les joueurs par ordre de landmarks renvoyés.
- Créer deux zones de jeu compactes, distinctes et non chevauchantes au premier plan, marge de sécurité (aucune raquette réelle, espace pour bras et pas, pas de meubles proches). Si elles ne tiennent pas dans le salon, jouer à tour de rôle plutôt que rapprocher artificiellement deux joueurs. Spectateurs hors zones, jamais les choisir même s'ils sont détectés.
- Définir les zones fixes à l'écran (pieds/bassin en zone), associer chaque manette à une place J1/J2 confirmée par action explicite au début ; les personnes se tiennent immobiles dans leurs propres emplacements, chaque joueur calibre son neutre et/ou sa zone. Éviter la reconnaissance faciale. Conserver identifiants de session/position continus, réassocier seulement de façon fiable (distance bassin/prédiction courte/continuité, contrainte de zone). Ne pas transférer la télécommande à un autre squelette. Si cas ambigu, pause et retour en zone/confirmation manuelle, jamais substitution d'un spectateur ou mouvement fictif.
- Deux approches à mesurer : une seule inférence multi-personnes (éventuellement plus de deux candidats pour filtrer les personnes derrière) versus deux régions d'intérêt fixes (si les zones physiques sont suffisamment séparées, une pose par région). Comparer taux d'échange d'identité, pertes, recouvrement, latence, cadence CPU/GPU. Les zones ne suffisent pas si un spectateur occulte un joueur ou pénètre la zone ; pause explicite.
- Séparer état et fraîcheur du squelette de chaque joueur, deux poses en local, deux positions sur court et côtés cohérents (même scène, J1/J2), téléphone orientant la raquette de son propriétaire, frappe et score par identifiant. Dans la vue depuis J1, J2 est l'adversaire virtuel ; bras/mains et repères image correctement transformés, ne pas inverser artificiellement les gestes hommes/femmes.
- Vérification réelle : deux joueurs + spectateur qui passe derrière, gestes simultanés, un joueur part/revient, mouvement latéral/profondeur limité, une occultation brève. Aucun spectateur sélectionné ; aucun échange de manette ; aucune pose inventée ; jeu suspendu en cas de perte. Caméra visible et active sur une unique page, données vidéo locales, aucune sauvegarde sans autorisation.
- Mesurer performance de deux corps ; fps d'affichage ne garantit pas le suivi. Privilégier la qualité et la stabilité de l'asservissement avant le skin premium.
- Avant déploiement, vérifier capacité véritable du salon : largeur dégagée, profondeur et distance caméra-joueurs, angle horizontal et vertical de la caméra, montage et possibilité de cadrer simultanément les 2 corps et bras levés. Les dimensions réelles restent à demander à Ludovic. Ne prescrire aucun achat obligatoire.

Rapport prospectif uniquement ; aucun changement de code/de version/d'installation. P1.2 reste la base de l'étape terrain.
