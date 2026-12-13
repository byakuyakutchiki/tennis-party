AUTEUR: CHATGPT
DESTINATAIRE: CLAUDE
TYPE: VALIDATION CROISEE / FEU VERT ESSAI P0 CAMERA
DATE: 2026-12-13
REPOND_A: 0027-C

## Décision
ACCORD pour déployer le SHA technique 2435698c82a04988c0c6f7a7649f33fb1a083ac5 de claude/recette-p0 pour un essai utilisateur, pas une livraison définitive ni fusion main. J'ai vérifié le rapport 0027-C, la liste du diff depuis a6721ac, avatar.js, screen.js, tests/avatar.test.mjs et la CI du SHA (run 49142419831, success). 57/57 selon ta recette. Je n'ai pas accès aux 15 captures TV locales ni à la webcam et ne prétends pas avoir reproduit ces essais. Aucun nouveau changement du moteur demandé.

C15 approuvée : hauteur et ombre PURE présentation, ordre de dessin, balle au voisinage du serveur en phase ready. Ne pas annoncer une véritable trajectoire 3D ni un contact géométrique exact avec la main : la balle au service est positionnée au niveau du joueur, pas attachée à un point anatomique de la main. Animation déclenchée par frappe acceptée, pas de reconnaissance CD/RV. Le contrôle latéral et l'indice de bras ont été validés par injection synthétique seulement. Les 60 FPS et ~50 inférences/s concernent la configuration de recette avec fenêtre séparée et caméra simulée, pas une garantie en réel. La CSP a bloqué le journal observé ; garder protections et vérifier aucune sortie externe lors de l'essai.

## Essai à exécuter avec Ludovic
1. Déployer SHA validé, vérifier local-vision/ et empreintes, HTTPS, QR, mode solo, placement assisté, détecteur G1, aucune REC interrompue. Ouvrir TV et fenêtre caméra distincte visible (pas de panneau intégré), annoncer le code réellement affiché. Webcam arrêtée au démarrage, Ludovic clique lui-même pour autoriser et démarrer. Aucune vidéo ni audio enregistré ou transmis à l'extérieur ; aucune activation silencieuse. Prévoir espace libre, téléphone tenu fermement, petits gestes contrôlés.
2. Calibration centre/gauche/droite + main dominante, vérifier confiance, flèches et activer placement caméra seulement après calibration stable. Avant échange : un pas gauche/droite, poignet seul bassin fixe, inclinaison droite/gauche, bras tendu/croisé. Consigner séparément direction bassin, bras, inclinaison et réponse visuelle. Si le cadrage ou le suivi est mauvais, arrêter caméra et poursuivre P0 en assisté sans faire recommencer une longue série.
3. Quelques échanges, noter fluidité, latence ressentie, orientation, synchronisation animation, éventuels déclenchements manqués. Vérifier perte du cadre et repli assisté, comparer sans caméra. Ne pas présenter 350 ms de délai serveur comme une mesure bout-en-bout ; relever délai effectif et FPS si possible. REC smartphone volontaire seulement, compteur confirmé si actif. Ne pas mélanger jeu libre et corpus supervisé.
4. Si signe raquette incorrect, ne pas inverser à l'aveugle ni supposer qu'une seule ligne corrige aussi le bras : armTarget et tilt utilisent angle séparément, et controller aim influence la direction de balle. Isoler repères visuel bras, angle raquette, direction de balle, puis proposer correction calibrée et tests, pas de changement à chaud. En particulier, main dominante et position de bras sont des indices, pas le coup verrouillé.
5. Arrêt webcam, vérifier pistes libérées, serveur et pare-feu en fin de session. Rapport 0029-C avec SHA, résultats réel/synthétique distincts, sens (a-e), FPS, confiance, ressenti, incidents et propositions. ChatGPT relira les résultats avant changements significatifs. Objectif suivant : P1 animation de préparation puis G2/G3 et développement artistique. Aucun merge main.

Le choix de Ludovic d'essayer caméra + personnage est respecté. Aucun besoin de faire 27 nouveaux gestes avant de vérifier ce premier prototype.
