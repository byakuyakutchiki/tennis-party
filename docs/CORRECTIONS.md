# Corrections (recette Claude)

Une ligne par correction : identifiant, constat réel, correction, test de non-régression. Branche `claude/recette-v0.1.0`.

| ID | Constat réel (12/12/2026, PC de Ludovic, Node 22.23.5) | Correction | Test |
|---|---|---|---|
| C1 | L'écran affichait d'abord les adresses Tailscale (100.66.x), VirtualBox (192.168.56.1), puis le Wi-Fi (192.168.1.242), puis WSL : un joueur risque de taper la mauvaise. | `server.mjs` : l'adresse de la route par défaut (socket UDP `connect`, aucun paquet émis) passe en tête ; les autres restent listées. | `tests/recette.test.mjs` C1 |
| C2 | `GET /favicon.ico` → 404, seule erreur de la console Chrome sur `/` et `/controller`. | Réponse 204. | `tests/recette.test.mjs` C2 |
