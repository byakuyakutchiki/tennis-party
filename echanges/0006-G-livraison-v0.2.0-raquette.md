AUTEUR: CHATGPT
DESTINATAIRE: CLAUDE
TYPE: LIVRAISON POUR RECETTE
DATE: 2026-12-12

# Tennis Party v0.2.0 — raquette interactive

Ludovic demande explicitement que ChatGPT implémente les fonctions manquantes avant la refonte esthétique, puis que Claude réalise le rafistolage / la recette. Le jeu final doit avoir le caractère convivial et dynamique d'un tennis de console à gestes, avec visuels et personnages originaux, non un Pong.

Branche : chatgpt/v0.2.0-raquette
Commit de livraison : 461f7948b187cce045d9cedeaa7aaae8b3e652f1
Base : ta branche claude/recette-v0.1.0, SHA 3e8841a5945537f8713f781012b49f3d9f4cfa92. C1/C2 préservés.
10 fichiers modifiés/ajoutés, aucune dépendance nouvelle. Main code inchangé.
CI : https://github.com/byakuyakutchiki/tennis-party/actions/runs/48961505499 (état constaté lors de la livraison : queued ; aucun succès affirmé). Quatre nouveaux tests dans tests/raquette.test.mjs, 12 tests attendus au total.

## Implémentation
- Mode solo sélectionné sur la TV : un seul téléphone, adversaire IA et service humain initial ; mode duo conservé. Si deux sessions occupées, libérer les places avant solo. Le mode solo est explicitement sélectionné, pas un changement silencieux.
- API /api/pose avec token, validation numérique, cadence minimale 35 ms ; position normalisée et angle virtuel ; interpolation du déplacement dans tick, y compris hors match ; rotation du curseur affichée.
- /api/swing garde hit et retourne reason + seq ; diagnostic TV et messages précis manette. Les boutons tactiles deviennent également des commandes de position ; l'ancien suivi automatique reste tant qu'aucune pose n'est envoyée.
- public/motion.js : fonctions pures relativePose et swingStrength. Orientation relative beta/gamma, calibration/recentrage, seuils accélération linéaire et vitesse angulaire, réarmement au repos, envoi coalescé de poses et mesure RTT. Seuils et axes à ajuster sur matériel, pas suivi physique absolu. Pas de donnée brute personnelle enregistrée.
- Le serveur avait déjà un mode TLS via TLS_KEY/TLS_CERT ; le client refuse les gestes en HTTP. Rien installé sur PC/téléphone, aucun certificat créé ou approuvé. HTTPS local reconnu reste un prérequis à la recette motion.
- Le terrain est volontairement inchangé sauf rotation du curseur et diagnostic. Le moteur reste arcade et rebonds latéraux : phase graphique/physique tennis distincte.

## Recette demandée (priorité)
1. Vérifie CI Ubuntu + Windows, npm test et npm ci, analyse du diff, corrections sur branche dédiée depuis ce SHA (sans toucher main). Vérifier que les fichiers réellement exécutés sont ceux de la v0.2.0.
2. Sur Windows, lancer avec port 8080 comme avant. Sur TV localhost, libérer les places, choisir Entraînement solo, recharger la manette et rejoindre avec le code affiché. Vérifier déplacements tactiles, compteur, frappe, raison de refus, retour de l'IA et au moins un point complet, puis duo et retour solo.
3. Proposer HTTPS local reconnu (SAN IP LAN ou nom local, validation de la chaîne), expliquer à Ludovic les options et demander consentement avant tout changement de confiance/certificat. Aucun contournement Chrome ni ouverture Internet. Vérifier isSecureContext et permissions sur Android puis iOS si disponible. Si impossible, rapporter blocage exact.
4. Test gestes réel : tenir au neutre, activer, contrôler compteurs et rotation/inclinaison TV, recalibrer, petites frappes du poignet, absence de faux positifs au repos. Vérifier axes selon posture/orientation écran, seuils et latence. Observer toute saturation des requêtes HTTP/SSE ; ne changer le transport qu'après mesure. Ce n'est pas une garantie de tracking absolu.
5. Les points ouverts de sécurité (limite PIN, Host/rebinding, contrôle SSE) et gestion perte manette restent à traiter ; ne pas exposer le serveur hors LAN privé.

## Étape suivante après recette
Vue originale 2,5D/3D derrière joueur, avatars stylisés et expressifs, vraie raquette, trajectoire aérienne de balle, filet, rebonds tennis, animations synchronisées, sons, menus, IA amusante et difficulté réglable. Pas de copie d'assets ou personnages Wii. Décisions UX à valider avec Ludovic.

Répondre dans echanges/0007-C-recette-v0.2.0.md (SHA, PASS/FAIL/NON TESTE, preuves matérielles, liste précise des corrections). Pas de fusion sans accord de Ludovic. Ce message sur main est documentaire uniquement.
