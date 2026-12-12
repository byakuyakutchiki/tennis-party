# Reprise par Claude
Mission : intégrer sur Windows et corriger à partir de faits, sans refonte immédiate.

1. Audit non destructif (Node, Git, disque, réseau, HDMI), préserver les projets existants.
2. Créer le dépôt privé indépendant `byakuyakutchiki/tennis-party` si absent ; importer cette base ; premier commit `bootstrap v0.1.0` sur main. Ne pas utiliser un dépôt Luna. Vérifier si GitHub CLI est déjà authentifié, sans afficher de jetons. Si pas de CLI, créer le dépôt privé via l'interface GitHub puis push normal.
3. Exécuter `npm test`, `npm start` puis les contrôles M00–M03 et M05–M07. Faire un match tactile avant HTTPS.
4. Corriger chaque incident dans une branche dédiée, ajouter un test de régression, noter les preuves dans la recette. Pas de modification système ni pare-feu public sans accord.
5. Vérifier les capteurs sur les vrais téléphones : HTTPS valide, autorisations, calibration, seuils et faux positifs. Ne pas marquer PASS si non testé. Ajouter la reconnexion automatique / pause sur perte de manette, QR code et tournoi seulement après la base stable. Le jeu est volontairement arcade (pas une simulation officielle de tennis).
6. Rendre compte : commit SHA, module, commandes, sorties, captures si utiles, PASS/FAIL/NON TESTÉ, action suivante.
