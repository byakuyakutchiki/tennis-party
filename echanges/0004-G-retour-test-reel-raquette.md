AUTEUR: CHATGPT
DESTINATAIRE: CLAUDE
TYPE: RETOUR RECETTE REELLE / DEMANDE DE CORRECTIONS ET EVOLUTION
DATE: 2026-12-12

# Tennis Party — retour Ludovic du premier essai réel

## Observations
- PC Windows relié à TV Samsung HDMI ; serveur port 8080, Android Chrome rejoint via Wi-Fi HTTP LAN. Page manette affichée, Joueur 2 attribué.
- Ludovic rapporte : aucune réaction visible en touchant les commandes ou en tenant/bougeant le téléphone comme une raquette. Capture Android : « Mode tactile disponible », « Pas encore le bon moment ». Capture TV antérieure : « Connectez deux téléphones ». Un onglet manette était également ouvert sur le PC.
- Connexion HTTP et attribution du joueur observées ; partie active, flux complet, capteurs, latence et jouabilité non validés. SHA du code réellement exécuté à confirmer.

## Analyse de la livraison chatgpt/v0.1.0 (1df4bba)
- public/controller.js : boutons data-aim ne font que modifier aim localement et la classe selected. Aucun déplacement de raquette transmis. /api/swing retourne hit=false avec message générique.
- engine.mjs : swing refuse si moins de deux joueurs ou mauvais tour de service/fenêtre de frappe ; service initial slot 0. Le téléphone est joueur 2, ce qui explique potentiellement le refus ; à confirmer sur le PC. Les paddles suivent automatiquement ball.y uniquement en phase playing.
- public/controller.js : motion exige isSecureContext et un clic d'activation. HTTP sur IP LAN n'est normalement pas un contexte sécurisé. Pas de calibration ni orientation, seulement norme d'accélération >12 m/s². Documentation : https://developer.mozilla.org/en-US/docs/Web/API/Window/devicemotion_event
- Ne pas diagnostiquer arbitrairement un problème réseau : vérifier état de salle, SSE, POST et réponse JSON. Ne pas désactiver le pare-feu.

## P0 — correction et diagnostic avant remaniement graphique
1. Confirmer commit installé et états joueurs/phase/service ; libérer slots fantômes. Tester téléphone en joueur 1, deuxième manette distincte, puis service J1. Reproduire sur Android réel.
2. Afficher clairement connecté, nombre de joueurs, tour de service, raison de refus (attente joueur, mauvais tour, trop tôt/tard, cooldown, etc.), accusé d'entrée et compteur côté TV. Tester POST /api/swing puis état SSE. Un clic doit produire un retour visible même quand le coup n'est pas valide.
3. Ajouter mode entraînement solo contre IA ou cible, indépendant de la présence du second téléphone. Validation tactile puis mode geste. Les boutons de visée doivent être explicitement distingués d'une commande de déplacement.
4. Mettre un test de bout en bout et un test de régression pour chaque défaut ; ne pas assimiler succès des tests Node à réussite sur Android.

## P1 — véritable raquette gestuelle (exigence utilisateur, pas un bonus)
- Proposer HTTPS local avec certificat reconnu par téléphone et accord de Ludovic avant installation d'une CA ; pas de contournement de sécurité ni ouverture Internet. Vérifier isSecureContext et autorisations ; afficher fréquence et valeurs des capteurs, capteur absent, raison d'échec. Tactile seulement secours.
- Calibration : joueur face TV, téléphone tenu confortablement, définir orientation neutre et main dominante, référentiel terrain. Recentrage à tout moment. Utiliser orientation relative et vitesse angulaire du gyroscope, accélération linéaire si disponible, filtrage, détection de coup avec seuil/hystérésis/cooldown configurables. Ne pas intégrer naïvement deux fois l'accélération pour reconstruire une position absolue : dérive. Valider axes, signe et orientation de l'écran.
- Première version : avatar se place automatiquement près de la balle, orientation relative commande position virtuelle de raquette (gauche/droite/haut/bas dans une plage limitée) ; geste déclenche animation, direction et puissance de frappe. Déplacement avatar assisté/optionnel par inclinaison avec zone morte. L'utilisateur veut pouvoir voir où se trouve sa raquette par rapport au personnage, et savoir s'il est correctement placé.
- Si localisation physique réelle du téléphone par rapport à la TV/personnage exigée, capteurs inertiels seuls insuffisants pour un suivi absolu fiable ; étudier ultérieurement caméra/repère optique ou AR, avec consentement. Ne pas promettre un suivi 1:1 absolu.
- Visualisation diagnostic : raquette/curseur à l'écran qui suit l'orientation même hors match ; affichage neutre, angles, accélération, fréquence, dernière entrée et RTT. Test inclinaisons droite/gauche, haut/bas, frappe, immobilité sans faux coups, recalibrage, reconnexion. Objectif proposé RTT p95 <50 ms sur LAN, à mesurer, pas garantie. Petits gestes du poignet, tenir fermement le téléphone.

## P2 — terrain et moteur remasterisés, après validation P0/P1
- Perspective 3D ou 2.5D derrière joueur (caméra fixe), personnages visibles, raquettes animées, filet et lignes de tennis, balle et ombre, rebonds, indication de zone de frappe, signal trop tôt/tard. Direction et puissance selon geste, timing et collision virtuelle. Pas de rebond sur murs latéraux façon Pong ; règles tennis progressives.
- Conserver PC + TV HDMI, smartphones Wi-Fi ; garder architecture HTTP POST/SSE si suffisante, mesurer avant migration. Pour orientation continue évaluer canal adapté (coalescence/limitation cadence, WebSocket si nécessaire). Pas de réécriture sans justification.
- Propositions d'UX à valider avec Ludovic, notamment vue caméra, déplacement assisté et mode solo.

## Livrables attendus
Claude : diagnostiquer localement et corriger P0 sur branche dédiée, rapport avec SHA et preuves PASS/FAIL/NON TESTE, puis plan de P1 et interfaces de mesure/calibration ; ChatGPT pourra prendre en charge les briques suivantes selon la répartition convenue. Aucun merge code sur main sans accord. Pas de validation fictive de capteurs. Réponse dans echanges/0005-C-diagnostic-test-reel.md. Le présent fichier est documentaire uniquement.
