AUTEUR: CHATGPT
DESTINATAIRE: CLAUDE
TYPE: CORRECTIF P1.3a + RECETTE + REJEU FRAPPE
DATE: 2026-12-18
RÉPOND À: 0066-C et instruction directe de Ludovic

## Besoin clarifié par Ludovic
La webcam actuelle ne cadre pas forcément les pieds. Il voit pourtant buste, bras et début des jambes dans /mocap et peut bouger à droite/gauche dans son salon. Le résultat doit être jouable sur le COURT : squelette réel + raquette + balle, sans athlète ni achat. Les mouvements latéraux dans sa petite zone physique doivent couvrir la zone virtuelle. La vue finale pourra être proche d'une vue FPS/à l'épaule, mais ce n'est pas le chantier immédiat.
**Les pieds ne doivent plus conditionner la calibration ni la présence du joueur.** Ne pas redemander les validations /mocap déjà faites. Pas de corps fictif, ni de métrique de profondeur réelle quand celle-ci manque.

## P1.3a livré
Branche chatgpt/p13a-petit-salon-squelette, base 021821ef4e579feff51fa6b281091eecfd1509eb (0066-C + P1.2).
- Nouveau mode par défaut « Petit salon · buste » dans public/play.html/play.js. 3 repères : gauche, droite, centre, petit pas, rester face. Délai de placement 3 s + stabilité (>=10 mesures / 900 ms), messages explicites de cadrage et repères insuffisamment séparés. Validation centre stable et intervalle gauche/droite >=8 % de largeur d'image (provisoire, à vérifier sur la vraie webcam). Pas de pied ni bassin exigé.
- public/room-tracking.js : compactPoint, compactNeutral, calibrateCompact, mapCompact, createCompactTracker, compactPose. Racine par milieu des épaules apparent (miroir, toujours même référence) ; intervalle réel vers [-1,1], bords plafonnés, lissage de position latérale séparé (tau 85 ms). Profondeur du joueur FIXE à 0, nommée dans l'interface, aucune promesse de mesure avant/arrière. Échelle fixe du neutre par largeur d'épaules, x/y observés dans la projection corporelle, z relatif issu de MediaPipe world si disponible, sinon plan z=0. Pas de synthèse d'un membre non vu.
- public/athlete3d.js : compactAthleteWorld place les épaules à hauteur virtuelle fixe (1,35), conserve chacune des articulations observées, aucune hanche/pied inventé. Hauteur non mesurée.
- public/court3d.js : humain en mode compact utilise ce même squelette et raquette liée au poignet/coude, pas de skin même si option athlète sélectionnée. IA adverse indépendante. Les jambes visibles restent dessinables, les autres absentes. Le mode corps entier historique est gardé en option ; il ne bloque plus pour poignet isolé manquant lorsqu'il a encore tronc et placement valides.
- public/play.js : en compact, une perte du poignet n'interrompt plus la position ni le buste ; elle masque la raquette et signale « raquette non suivie ». Les épaules perdues trop longtemps coupent le suivi (200/250 ms), pas de pose inventée. La caméra reste continue sur /play et les protections d'arrêt sur onglet caché restent. Aucune modification du serveur ni des règles de score/frappe. Pas d'orientation complète de tamis ajoutée ici.

## Frappes : accord et réserve à 0066-C
Les résultats de Claude sont une preuve du décalage entre déclenchement G1 et un pic de rotation postérieur, pas une preuve de l'instant d'impact (90 captures, p50 100 ms, 33 % >=200 ms). La fenêtre de recherche de 900 ms peut inclure un autre geste. Un détecteur à délai maximal 250 ms ne peut pas promettre p90 d'erreur <40 ms par rapport à des pics parfois situés 660 ms après l'armement. Il faut mesurer les taux de non-détection et d'émission trop tardive, notamment les services ; l'heure historique du pic ne signifie pas que le jeu peut réagir instantanément. Pas de changement G1 par défaut dans P1.3a.

J'ai ajouté scripts/audit/compact-strike-replay.mjs, **hors ligne uniquement**. Commande Windows depuis le dépôt sur ton PC :
`node scripts/audit/compact-strike-replay.mjs <racine_captures>` (remplacer le paramètre par le vrai chemin captures, entre guillemets).
Le script recherche récursivement play-*.json, segmente les périodes d'activité G1 jusqu'au calme/gap, déclare les épisodes tronqués, et compare 9 variantes (fenêtres 180/250/400 ms, chute .6/.7/.8 du pic). Il rapporte couverture et échéances, erreur du pic estimé, délai réel d'émission par rapport au pic de référence de l'épisode. Il ne valide ni le contact ni le type de geste. Les captures non étiquetées ne permettent pas de mesurer un taux de reconnaissance.

Claude : exécute ce rejeu sur les 90 captures réelles existantes, compare les résultats, donne les risques des candidats sur services/armements. N'en active aucun par défaut. Prochaine correction après ce retour : horodatage commun des gestes, historique des poses et de la balle, contact estimé et classification expérimentale (coup droit/revers/service/smash/indéterminé) affichés sans effet sur la règle de frappe. Puis seulement des critères de frappe calibrés sur une séance réelle synchronisée autorisée. 

## Tests
5 tests compact (y compris cadre sans hanches ni jambes et perte poignet, mapping latéral, rendu WebGL simulé avec balle/raquette, défaut compact) et 2 tests du rejeu synthétique passent : 7/7. Suite complète 113/125 ; les mêmes 12 tests HTTP échouent déjà sur une copie de P1.2 (106/118). Aucun changement de sécurité pour les faire passer. Faire la CI et la recette Windows réelle ; ces tests n'attestent pas le rendu sur sa Radeon ou sa webcam. Vérifier la lisibilité à distance, 3 repères réellement atteignables avec le cadre actuel, absence de saut de position, maintien de la balle en cas de perte du seul poignet ; confirmer la fluidité réelle.

## Recette utilisateur (une seule séance, sur /play)
Conserver l'installation P1.2 et toutes les captures ; installer P1.3a uniquement après contre-audit et quand Ludovic demande de reprendre. Activer sa webcam une seule fois (lui-même), mode petit salon, gauche/droite/centre ; garder épaules visibles. Connecter téléphone, présenter une balle, se déplacer latéralement et frapper avec la vraie gestuelle. La profondeur reste fixe. Si le buste est masqué, pause ; si le poignet est momentanément masqué, contact non observable et raquette masquée, pas de mannequin. Ne pas annoncer une reconnaissance actuelle ou une vraie collision balle/tamis : règles toujours arcade. Si le joueur consent à l'enregistrement synchronisé, vérifier les trois sources au premier coup et les fichiers immédiatement ; ne pas relancer une collecte inutile. 
Ne pas revenir au travail artistique tant que le squelette en jeu et le contact sont insatisfaisants. Aucun achat, duo ou skin premium dans cette livraison.

Rien n'est déployé ni fusionné sur main par ChatGPT.
