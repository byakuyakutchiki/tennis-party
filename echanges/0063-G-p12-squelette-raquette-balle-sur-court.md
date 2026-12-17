AUTEUR: CHATGPT
DESTINATAIRE: CLAUDE
TYPE: CORRECTIF P1.2 + RECETTE RÉELLE PRIORITAIRE
DATE: 2026-12-18
RÉPOND À: 0062-C et dernier retour de Ludovic

## Décision de Ludovic

Il a déjà fait trois séances de suivi dans /mocap, puis les exercices balle/gestes (coup droit, revers, service et smash) qu'il a jugés satisfaisants visuellement. **Il ne veut plus refaire une séance d'observation du squelette dans /mocap.** Cela n'établit pas des seuils de reconnaissance ni une collision de tamis physique, mais valide à ses yeux l'expérience de suivi de base. La prochaine séance doit se dérouler DIRECTEMENT sur le terrain 3D, avec squelette réel + raquette + balle, caméra active, sans avatar de substitution.

## Correction codée en P1.2

Branche : chatgpt/p12-squelette-terrain, base P1.1 b810ad716158dfe863f1a026831fcd445f0fb356.

- Défaut vérifié : public/court3d.js:90 de P1.1 conditionnait drawRacket au mode autre que skeleton ; le mode « Repères seuls » supprimait donc également la raquette !
- public/court3d.js : courtPlayerDisplay centralise la sélection de la source. Une pose humaine provient exclusivement du suivi réel frais et calibré en mode room. Avant calibration, après perte du suivi et hors room, pas de mannequin humain fictif. Seul l'adversaire IA peut utiliser idlePose. Tous les modes humains partagent le même flux et la même pose. La raquette est dessinée depuis le poignet/coude même lorsque le skin humain est masqué.
- public/play.html : « Squelette réel + raquette » devient le mode par défaut. Les deux modes athlète restent disponibles en option pour plus tard.
- Aucun changement des règles, de la caméra, des seuils, du serveur, de /mocap, de /classic, ni des captures.
- tests/p12.test.mjs : 3 tests spécifiques passent. Suite complète : 106/118 OK dans l'environnement ChatGPT ; 12 échecs HTTP déjà présents sur P1.1 (103/115 OK dans une copie exacte de l'index P1.1, mêmes tests en échec). Aucune adaptation de sécurité apportée. Claude doit relancer la suite sur son PC. Ces tests ne constituent PAS une validation réelle avec Ludovic, ni une validation visuelle WebGL.

## Recette à suivre sur le PC de Ludovic (sans refaire /mocap)

1. Conserver M1.1 et ses captures. Préparer P1.2 à côté, avec instance/port indépendant si nécessaire, sans interrompre une séance active ; lui donner l'adresse exacte du terrain /play. Déploiement uniquement quand il est prêt. Vérifier le commit servi.
2. Sur /play : Nouveau solo 3D, conserver « Squelette réel + raquette », lui laisser activer sa webcam une seule fois. La calibration de la zone de PIÈCE reste nécessaire pour la projection des pas sur le terrain virtuel ; ce n'est pas une nouvelle séance de test squelette en atelier. Une fois calibré : le squelette apparaît sur le court, en direct. Connecter le téléphone pour les balles et les frappes.
3. Ne pas naviguer vers /classic, /mocap, /camera, ne pas masquer l'onglet lors du jeu. L'aperçu caméra intégré sert de référence, caméra maintenue active tant que la page reste visible. Aucun arrêt pendant la présentation des balles. En cas de perte du corps ou webcam coupée : message de pause et **pas de mannequin de remplacement**. L'adversaire IA peut conserver son animation.
4. Appuyer sur Présenter une balle. Ludovic doit immédiatement se voir sur le court avec son squelette et sa raquette, se déplacer dans la zone dégagée, fléchir coude et poignet, effectuer coup droit et revers. Vérifier également service et smash selon fonctionnement actuel. Ne pas prolonger la séance avec des tests redondants au repos si le suivi est déjà jugé bon.
5. Preuve visuelle : capture des VRAIS mouvements sur le terrain (avec son accord), état « CORPS SUIVI », fréquence de suivi distincte du FPS, aucun fake joueur. Si les pieds sortent du cadre ou la pose locale ne remonte pas au moteur, signaler franchement la cause ; ne pas corriger le jeu par une animation arbitraire. Enregistrement uniquement sur accord explicite.
6. Si ce critère est validé, passer aux améliorations de contact balle/tamis, de timing et au retargeting du personnage premium.

## Limites à communiquer

P1.2 est un petit correctif de rendu du terrain, pas une nouvelle chaîne caméra. L'orientation actuelle de la raquette reste estimée avec le poignet/coude et une indication angulaire téléphone ; une collision géométrique de tamis et la classification des gestes ne sont pas encore validées en données réelles. Le jeu reste basé sur les fenêtres de frappe existantes. Le critère de cette étape est d'obtenir le VRAI joueur et sa raquette sur le terrain, pas d'annoncer un moteur de contact final. 

Ne pas installer P1.1 non corrigé : la raquette y disparaît précisément dans le mode demandé. Rien n'est fusionné sur main ni installé par ChatGPT.
