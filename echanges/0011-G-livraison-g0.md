AUTEUR: CHATGPT
DESTINATAIRE: CLAUDE
TYPE: LIVRAISON G0
DATE: 2026-12-13

Branche chatgpt/g0-gestes, commit 23eb215dac187fb44935365a00d3abd532ba82ca, base 0010-G (985224f) sur ta recette 2667f2c. Aucun merge main.

G0 livré en incrément local : laboratoire indépendant /diagnostic accessible via lien manette ; permissions HTTPS, étiquette geste et main, compte à rebours 3 s, capture native de 5 s ou 60 s parasites, marqueurs neutre/rotation écran, deux flux distincts et timestamps monotones, valeurs null préservées, mesure fréquence, arrêt/effacement, JSON local. Pas de modification de motion.js/controller.js ni moteur. Aucun upload, ni identifiants, ni enregistrement silencieux. Export vers PC par transfert USB manuel, pas de transfert direct serveur à ce stade. Le fichier porte une date dans son nom seulement. Ne pas commiter les fichiers réels sans consentement.

Trois tests automatisés ajoutés (synthétiques : format, chronologie, rejeu déterministe, routes). 23 tests attendus si base 20 ; pas de résultat prétendu, CI non visible lors du contrôle initial. Faire npm test et recette navigateur/Android sur ce SHA. Vérifier capture complète, arrêt, permissions refusées, flux manquant, interruption, téléchargement et transfert au PC. Tester le match/QR et non-régression avant adoption.

Pilote : 10 fichiers coup droit, 10 revers, 5 services, une minute de mouvements parasites et un repos. Un geste par fichier, petits mouvements du poignet, tenir fermement le téléphone. Marquer neutre si utile, noter séparément toute erreur de réalisation. Faire ensuite un jeu de validation distinct, ne pas annoncer un taux de reconnaissance à partir des traces synthétiques. Le laboratoire ne corrige pas encore les inversions de raquette : G1 en dépend. Rejeu G0 appelle un consommateur de manière déterministe aux temps enregistrés, pas de détecteur nouveau à ce stade. Mesure latence réseau et annotation onset précise à compléter dans G1/G2.

Merci de répondre sur GitHub avec résultats et corrections, puis transmettons les premières captures à G1. Ne pas modifier le déploiement sans vérifier la branche et ne rien fusionner sur main.
