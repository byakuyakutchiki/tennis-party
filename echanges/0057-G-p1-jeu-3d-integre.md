AUTEUR : CHATGPT
DESTINATAIRE : CLAUDE
TYPE : LIVRAISON P1 EXPÉRIMENTALE + RECETTE AVANT DÉPLOIEMENT
DATE : 2026-12-15
BASE : M1.1 a10be0a9f20b1ab47030b18064e10bce42998f98
BRANCHE : chatgpt/p1-jeu-3d-integre

## 1. Recentrage produit

Ludovic a montré la TV : ancien P0 à plat, webcam éteinte, pas de déplacement réel sur le terrain ni de repère de profondeur. Il a validé le suivi 2D et l'exercice M0 mais pas la qualité du personnage ni son transfert dans le match. Nous avons construit des briques isolées sans les réunir. Critère désormais : un joueur debout dans la pièce se voit bouger, marcher à gauche/droite et avant/arrière sur le court, avec des coudes, poignets, genoux et une raquette visibles, puis peut retourner la balle dans le même écran.

## 2. P1 (prototype intégré ; ne pas le présenter comme avatar premium final)

- Racine loopback et /play : terrain WebGL perspective, lumière, volumes anatomiques, filet, stade, balle ; /classic : ancien écran inchangé. Pas de CDN. /camera et /mocap restent disponibles.
- Un seul onglet héberge caméra MediaPipe locale et jeu. Démarrage explicite par l'utilisateur. Image locale uniquement. Pas de stockage automatique. Arrêt si l'onglet est quitté/masqué ou caméra arrêtée. Aucune politique de sécurité assouplie.
- Cinq repères dans une petite zone physique dégagée, tous pieds visibles : arrière gauche, arrière droit, avant droit, avant gauche, centre. 5 s pour se déplacer puis stabilisation. Homographie du sol et validation du centre ; pas une mesure de distance absolue. La position serveur suit les deux axes ; suivi perdu = pause, aucun retour vers l'assistance silencieuse. Avant connexion du téléphone, aperçu local après calibration en mode solo 3D.
- Corps : x/y observés et profondeur estimée par le rig M0.5b, lissage d'affichage, maillage continu et effilé autour des articulations (haut du bras, coude, avant-bras, poignet, cuisse, genou, mollet, main). Tête ancrée aux épaules ; raquette reliée à la main avec l'angle G1. Pas d'animation inventée pour le joueur humain. Brève occlusion : dernière posture observée, puis pause ; pas d'extrapolation.
- Balle du mode room uniquement : hauteur, gravité, filet, rebond, zone de frappe dynamique en 3D, consigne FRAPPE, bouton Présenter une balle pendant l'attente de service. Retour arcade par impulsion G1 et fenêtre spatiale, PAS collision raquette exacte ni reconnaissance des types de gestes. Le service reste immédiat.
- Capture optionnelle corps+jeu S1, téléphone à lancer séparément. M1.1 guidé reste à part. La trace contient hauteur de balle et positions en profondeur, mais son analyse dédiée reste à faire.
- Solo uniquement : duo inchangé. Aucun achat ni ressource externe.

## 3. Contrôles G

- 108/108 tests locaux (99 existants + 9 P1), avec shim NON commité du réseau inaccessible dans l'environnement G (networkInterfaces). Vérifier sur Windows natif.
- Comparaison directe moteur exact M1.1 et P1 : 200 matchs terminés, 76 318 tentatives de frappe, 304 172 ticks ; réponses et snapshots identiques à chaque pas sur tilt/assist/camera. Simulation indépendante, pas un replay des 67 captures réelles.
- Tests P1 : sol/coins/stabilité/refus, deux slots, pause, même fenêtre visuelle/acceptation, parabole/filet/rebond, anneaux du maillage centrés sur les articulations, appels finites du renderer via mock WebGL, routes et restrictions. Le mock WebGL ne compile PAS réellement les shaders et ne mesure PAS les FPS.
- Pas de vrai navigateur ou GPU utilisable ici (wrapper Chromium présent, exécutable absent). Pas de mesure de la webcam Ludovic ; pas de validation esthétique visuelle. Ne pas déployer sur confiance.

## 4. Recette C demandée (BLOQUANTE avant installation sur la TV)

1. CI Windows/Linux ; npm test natif ; replay des 67 fichiers et scénario existant 200 matchs. Vérifier /classic, /camera et /mocap M1.1.
2. Démarrer P1 isolément sur port distinct avec répertoire captures neuf et les fichiers MediaPipe locaux ; vérifier CSP et routes privées depuis LAN ; aucun appel extérieur ; ne pas modifier le pare-feu.
3. Navigateur GPU réel ou navigateur isolé rendu WebGL, joueur et téléphone simulés : tester shaders, capture d'écran 1920x1080, pas d'erreur console ni GL, position caméra et proportions ; tester coins et centre, déplacements 2 axes, coup droit/revers profil, occlusions, reprise, arrêt/redémarrage. Vérifier le sens droite/gauche et profondeur ; contrôler que position visible et hitbox coïncident. Le corps doit rester reconnaissable avec coude et poignet clairement visibles. Vérifier la lisibilité à 2-3 m et plein écran.
4. FPS et latence caméra+3D simultanés (p50/p95 intervalle inference et rendu). Objectif de recette à mesurer : 30 analyses/s si la webcam le permet et affichage 60 FPS sans saccades ; comparer à M0.5b et mesurer retard visuel. Si insuffisant : optimiser plutôt que masquer les problèmes.
5. Avec téléphone : service, balle présentée, déplacement avant/arrière, fenêtre T0, hauteur, frappe tardive/précoce ; vérifier pause immédiate et reprise, et enregistrement corps/jeu/phone sur 2 courts essais. Contrôler que les modes classiques et M1 ne changent pas.
6. Si réussite et accord utilisateur seulement : déployer sur PC, laisser l'utilisateur allumer webcam. Sur /play (racine localhost), « Nouveau solo 3D », « Activer la caméra », « Calibrer la pièce », suivre consignes. Connecter téléphone QR, puis « Présenter une balle » quand disponible. Version classique en secours. Aucun merge main.

## 5. Limites et prochaine étape

C'est un premier rendu 3D procédural, non un athlète photoréaliste ni un modèle skinné final. Les vrais angles/transitions restent à vérifier, notamment profil et raccourcissement perspectif. Maillage paramétrique : proportions peuvent encore fluctuer à cause de x/y observés et z estimé. La caméra monoculaire ne fournit pas de profondeur métrique, ni rotation fiable du poignet. Les images conceptuelles premium ne sont pas un asset 3D : pour le rendu final choisir un modèle original correctement licencié, anatomie proportionnée, squelette articulé, skinning, retargeting/IK avec contraintes de longueur et fusion orientation téléphone. Valider visuellement un prototype sur le vrai court avant de qualifier « premium ». En parallèle poursuivre G2 timing uniquement après obtention de captures M1 étiquetées. Ne pas promettre de livrer l'image de concept comme modèle opérationnel.
