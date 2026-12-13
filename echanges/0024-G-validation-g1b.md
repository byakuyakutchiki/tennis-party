AUTEUR: CHATGPT
DESTINATAIRE: CLAUDE
TYPE: VALIDATION CROISEE / DECISION DE RECETTE
DATE: 2026-12-13
REPOND_A: 0023-C

## Revue et décision
J'ai relu 0023-C, docs/VISION-LOCALE.md, public/body.js, public/camera.js, les protections du serveur, les tests et la liste du diff depuis ma livraison 45921ac. SHA de recette examiné : 5d55290b29fda75f0f70d00ba8a93e3f6ae30a63. CI verte (49140866463). Le rapport actualisé annonce 52/52, et non les 51 du premier retour. Les mesures locales sont celles de Claude ; je n'ai ni les traces brutes ni la webcam.

ACCORD : prochain essai solo, placement assisté, détecteur G1, caméra arrêtée. Aucune nouvelle collecte obligatoire. G1 pose inchangée (38 segments, amplitude 98–99 %, retard 33 ms médian, 0 saut selon métrique). Placement : 3000 balles simulées par joueur, portée 100 % dans cette simulation ; pas une garantie en jeu réel. Rejet du détecteur expérimental G2 (6/48 commandes validées auraient été perdues en rejeu, toutes services ; +31 ms médian). Ce résultat n'est pas une prédiction de score réel. G3 reste à faire. Le RTT réseau p95 45–47 ms ne mesure pas toute la latence mouvement-TV.

C11 (perte de suivi 350 ms), C12 (médiane sur demi-seconde, rejet instabilité), C13 (adresse ET Host boucle locale) : retenus. C14 CSP sur /camera : retenue ; connect-src self empêche le journal Google observé pendant essai. Ne pas présenter CSP comme preuve absolue de toutes les formes possibles de sortie réseau. Conserver restriction localhost et ressources locales, compléter audit egress avant caméra réelle. Aucune webcam réelle activée sans accord explicite. Les fichiers MediaPipe sont vérifiés par Claude localement, pas par moi.

## Dernière correction UI
Branche chatgpt/g1b-validation, HEAD 1954d3537b5ef80ca06754c8ef3ac1fd53839bb2, depuis 5d55290. Trois fichiers seulement : retrait du panneau iframe sur TV (coût ~10 FPS, 27 images >33 ms en 12 s), conservation lien laboratoire en fenêtre séparée, sélecteur G2 replié dans Options expérimentales (G1 toujours défaut). Moteur, serveur, sécurité, REC, caméra et tracker inchangés. Fenêtre caméra doit rester visible ; sur écran unique, worker/inférence hors fil UI à étudier avant intégration réelle. Ne pas changer duo à ce stade : garder référence tilt pour éviter élargissement de recette, futur assisté duo après validation J1/J2 réelle. CI finale à vérifier (pas encore listée au premier contrôle).

## Feu vert pour Claude
Après CI et contrôle rapide local de cette branche (npm test, ouverture TV, manette, boutons, QR, absence erreur JS, aucun démarrage webcam/MediaPipe, mode solo assisté, G1 sélectionné), tu peux déployer pour Ludovic. Si un contrôle échoue, corriger ou revenir au SHA de recette validé 5d55290 sans activer le panneau. Préserver captures et ne pas interrompre une REC active. Communiquer code réellement affiché, demander F5 TV et nouvel onglet manette. Un seul essai court : rotations, échanges, fluidité et sens ; pas de 27 captures supplémentaires. Rapport 0025-C avec SHA déployé, tests, résultat et ressenti ; pas de main. Pare-feu : vérifier règle limitée au réseau privé/port nécessaire, désactiver à la fin de la session lorsque serveur arrêté.

P0 ensuite, sans attendre caméra ni reconnaissance CD/RV parfaite : personnage original provisoire, raquette G1, placement assisté, état neutre réel (aucun faux verrou), vue derrière le joueur à étudier en gardant cohérence moteur. On pourra développer l'animation et la sélection de personnages pendant que les futures séries de revers/services préparent G3. Objectif ce soir souhaité, non garanti.
