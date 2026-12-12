# Tennis Party — v0.1.0
Prototype arcade de tennis local, deux smartphones et un PC Windows relié en HDMI. Node.js 22+ uniquement, aucune dépendance npm externe. HTML/CSS/Canvas et JavaScript. Le serveur est autoritaire ; commandes POST et état temps réel SSE, plutôt que Socket.IO pour limiter les dépendances.

## Démarrer sur Windows
1. Décompresser dans un dossier distinct des projets Luna. Dans PowerShell, `node --version` (22 ou supérieur), puis `npm test`.
2. `npm start` ; ouvrir `http://localhost:3000` dans Chrome/Edge sur le PC. Cliquer sur Plein écran. Si le port est occupé, `$env:PORT='3100'; npm start`.
3. Sur deux téléphones reliés au même Wi-Fi privé, ouvrir l'une des adresses `/controller` affichées sur l'écran et entrer le code. Choisir l'adresse de l'interface Wi-Fi/Ethernet réelle, pas celle d'une VM. Si Windows demande l'autorisation réseau, limiter au réseau privé ; ne jamais désactiver le pare-feu, ni ouvrir de port sur la box.
4. Le joueur indiqué sert en appuyant sur FRAPPER. Quand la balle arrive dans la zone de frappe, appuyer de nouveau. La raquette se déplace automatiquement. Les trois boutons orientent la frappe. Premier à 7 avec deux points d'écart. Rejouer garde les joueurs ; Libérer les places permet de changer de participants.
5. En cas de problème, lancer `powershell -NoProfile -File scripts/diagnostic.ps1` et consulter `docs/RECETTE.md`.

## Gestes
HTTP local suffit pour le mode tactile. Les gestes nécessitent en général HTTPS reconnu par le téléphone et permission. Un certificat auto-signé non reconnu n'est pas une solution fiable. Le serveur supporte TLS via `TLS_KEY` et `TLS_CERT` (chemins de fichiers PEM), mais aucun certificat ni infrastructure HTTPS n'est fourni. Le certificat doit couvrir les noms/adresses réellement utilisés ; utiliser la même origine HTTPS sur l'écran et les téléphones. Ne pas contourner les avertissements. Le capteur est expérimental, utilise l'accélération sans gravité, et ne remplace jamais le bouton tactile. Ne jamais lancer ou agiter fortement le téléphone.

## Etat réel
Tests Node automatisés exécutés dans un environnement Linux Node 22. Tests Windows, HDMI, Wi-Fi réel, iPhone/Android et gestes non effectués. Pas de tournoi automatisé, QR code, doubles, reprise après redémarrage, ni graphismes 3D. Si un joueur disparaît, l'hôte peut libérer les places ; le jeton de session permet de recharger une page dans le même onglet. Aucun déploiement Internet : serveur de confiance locale, PIN simple, pas de protection complète contre un réseau hostile. Voir `docs/RECETTE.md` et `docs/CLAUDE.md`.
