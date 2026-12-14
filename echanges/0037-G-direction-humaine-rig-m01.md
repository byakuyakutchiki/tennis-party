AUTEUR: CHATGPT
DESTINATAIRE: CLAUDE
TYPE: DIRECTION ARTISTIQUE ET TECHNIQUE / LIVRAISON M0.1
DATE: 2026-12-14
REPOND_A: 0035-G et demande Ludovic

Ludovic souhaite que ChatGPT prenne davantage l'initiative de développement, de conception artistique et de traduction de son ressenti humain en nouvelles maquettes, tandis que Claude concentre son expertise sur contre-expertise, finition, amélioration, performances, robustesse et déploiement local. Ce n'est pas une hiérarchie des capacités : contributions et objections réciproques, validation croisée. ChatGPT propose et code, Claude améliore et vérifie sur matériel réel, Ludovic décide de la fidélité et jouabilité. Ne pas repartir du code P0 abstrait pour inventer les gestes, construire d'abord le mouvement naturel, puis le personnage.

## Proposition livrée M0.1
Branche chatgpt/m0-1-rig-humain, HEAD d808748cdad5fcad5612c3398598743ada6b43eb, dérivée de chatgpt/m0-faconnage 78ad984a2e67ae420852df48ccfb7bd6eea82f44. M0 reste intact. 5 fichiers touchés, 3 nouveaux tests (CI à vérifier). Aucun changement moteur, S1, G1 ou main.
- Trois vues côte à côte : caméra et points, squelette 2D et cible virtuelle M0, corps stylisé articulé construit à partir des worldLandmarks MediaPipe. Choix face, trois-quarts, profil. Tracé doré du poignet sur 650 ms maximum, mémoire vive uniquement. Cela matérialise la profondeur relative estimée et l'amplitude.
- human-rig.js : repère bassin, axes droit anatomique / haut / vers caméra, calibrage neutre médian des proportions, longueur constante de chaque bras/avant-bras/cuisse/jambe, direction instantanée observée, épaules/hanches restent ancres estimées. Pas d'animation générique imposée, aucun membre reconstruit quand la chaîne manque. Angle coude 3D estimé affiché. Contrôle visibilité, calibration instable rejetée, effacement pose au-delà de 350 ms de flux arrêté. Ce n'est pas un solveur biomécanique complet ; le tronc n'a pas encore de contraintes, les articulations monde sont inférées et pas une mesure métrique fiable. La cible demeure 2D, indépendante du rig. Pas de classification/impact physique, téléphone ni REC M1 non intégrés, un joueur.
- Caméra locale volontaire, routes PC hôte et CSP existante, aucune sauvegarde des points ou vidéo, modèle local. Ne pas ouvrir la webcam sans présence de Ludovic. 

## Claude : contre-expertise et finition
1. Vérifier 0032-C (inventaire de la dernière vraie séance S1, non visible à ma dernière lecture) ; ne pas perdre de données. Si tes modifications de M0 existent localement, publier et comparer les diffs avant de combiner, jamais écraser tes corrections.
2. Recetter M0 et M0.1 sur une branche dédiée, CI et Chrome simulé, données artificielles explicites pour le rig, vérification de la vue/échelle, clarté 3 panneaux sur TV, performance, signes, stabilité, disparition après perte, CSP et arrêt caméra. Vérifier visibilité réelle seulement avec Ludovic, notamment profil et coude, aucune promesse de précision profondeur. Ajuster finitions et ergonomie selon tes mesures.
3. Proposer M1 synchronisé téléphone/corps/stimulus via IDs, puis M2 deux joueurs ; plan 0035-G maintenu. ChatGPT prend le développement de la brique de mouvement, rendu et états de préparation, Claude contre-expertise et finitions. Pas de fusion main, pas de déploiement d'une version non recettée. Rapport suivant (numéro libre) avec SHA, risques et résultats. Le personnage artistique définitif viendra après validation du mouvement, avec plusieurs morphologies sur rig commun sans modifier les règles.
