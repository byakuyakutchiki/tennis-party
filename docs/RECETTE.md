# Recette progressive
PASS uniquement avec preuve (commande, résultat, appareil, version). Pas de validation matérielle par simulation seule.

| ID | Contrôle | Attendu | Etat initial |
|---|---|---|---|
| M00 | Node 22+, espace libre, réseau privé, port | Prérequis disponibles | NON TESTÉ Windows |
| M01 | Chrome/Edge via HDMI | image plein écran, résolution correcte | NON TESTÉ |
| M02 | GET /api/health depuis deux téléphones | HTTP 200 | NON TESTÉ LAN |
| M03 | Entrer le PIN sur deux téléphones, servir | état visible à l'écran | PASS API locale ; LAN non testé |
| M04 | HTTPS reconnu, Android et iOS, repos 60 s puis 20 gestes légers | pas de faux positifs, frappe détectée, sinon tactile | NON TESTÉ |
| M05 | Moteur: rebond, points, service, victoire | tests unitaires verts | PASS partiel : 5 tests |
| M06 | Match complet sur téléphone | scores et vainqueur cohérents | NON TESTÉ appareils |
| M07 | Deux sessions, 3e rejetée, rafraîchissement, sortie | pas de conflit | PASS API partiel |
| M08 | Graphismes, lisibilité à distance, 60 min | stable | NON TESTÉ |
| M09 | Tournoi avec 8 personnes | tableau et rotations | NON IMPLÉMENTÉ |
| M10 | Répétition complète sur matériel réel | tactile garanti, gestes si validés | NON TESTÉ |

## Règles de release
Tests automatiques verts, test physique tactile et rotation, contrôle réseau privé, aucune régression critique. Geler la version stable avant d'ajouter tournoi ou gestes. Ne pas conditionner la soirée à HTTPS : le mode tactile est le secours. Mesurer la latence de commande de bout en bout ; objectif p95 <100 ms à confirmer, non mesuré. Tester téléphone en veille, Wi-Fi coupé et retour, arrêt/redémarrage du serveur, port occupé, permission refusée, et troisième joueur. Conserver les logs sans PIN ni jetons.
