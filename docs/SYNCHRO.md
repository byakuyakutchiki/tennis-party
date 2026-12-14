# S1 : enregistrement synchronisé corps + téléphone + jeu

But : mesurer, sur une même horloge, ce que fait le corps (caméra), le téléphone (raquette) et le jeu (balle, frappes). C'est la base pour aligner le personnage sur la raquette, puis pour G2/G3 : préparation et verrouillage des coups.

## Horloge commune

- L'**horloge de référence** est `performance.now()` du serveur Node. `GET /api/time` la renvoie.
- Chaque appareil (téléphone et fenêtre caméra) fait 5 allers-retours et garde le plus court (`public/clock.js`). Les instants d'envoi et de réception viennent des horodatages réseau du navigateur (Resource Timing), insensibles à une page occupée par l'inférence.
- Le résultat donne `heure serveur ≈ heure locale + offset`, avec une incertitude de ±RTT/2.
- Le recalage a lieu au démarrage de l'enregistrement, puis toutes les 10 s.
- Chaque segment emporte `clock: {origin, offset, rtt}` : l'heure serveur d'un événement vaut `origin + t + offset`.

## Ce qui est enregistré (dans `captures/`, hors Git)

| Fichier | Source | Contenu | Cadence |
|---|---|---|---|
| `play-…json` (ou étiquette) | téléphone, bouton REC (volontaire) | mouvement, orientation, marqueurs de frappe (`envoi` puis raison) ; `clock` | environ 60 Hz |
| `body-…json` | fenêtre caméra, « ● Enregistrer articulations + jeu » | 23 articulations : nez + 11–32. **Pas les yeux, oreilles ni la bouche ; jamais l'image.** Coordonnées image (x, y, z, visibilité) et monde en mètres centrées bassin (x, y, z), à 4 décimales ; main ; calibration ; marqueurs de calibration ; `clock` | une ligne par inférence (environ 30–50/s) |
| `game-…json` | serveur, pendant l'enregistrement caméra | heure serveur : balle (x, y, vx, vy), raquettes, phase, placement, environ 30/s ; événements `pose` (avec l'instant capteur `at`), `body` (avec l'instant image `at`) et `swing` (avec la raison) | 30 Hz + événements |

- Les segments sont de 10 s. Le PC les relit avant de confirmer, et un échec est renvoyé avec le même id, donc sans doublon. La trace s'arrête d'elle-même après 20 min.
- Les routes `body-capture` et `trace` sont réservées à l'hôte (adresse et Host de bouclage, plus le jeton admin).
- Taille : environ 1,1 Ko par image du corps, donc environ 0,5 Mo par segment de 10 s.

## Séance type (environ 5 min)

1. Calibration caméra comme pour P0, puis « Activer placement caméra ».
2. Fenêtre caméra : « ● Enregistrer articulations + jeu ». La TV affiche « ● SYNCHRO jeu ».
3. Téléphone : choisir l'étiquette (coups droits, revers, services ou jeu libre), puis « ● Enregistrer pendant le jeu ».
4. Jouer. Une série par type de coup, étiquette réglée avant la série.
5. Arrêter le téléphone, puis la caméra (bouton REC, puis « Arrêter »).

## Audit (`node scripts/audit-synchro.mjs [dossier] [depuis AAAAMMJJ-HHMMSS]`)

Le script ne sort que des agrégats et des indicateurs par frappe ; les séries brutes ne quittent jamais le PC.

- **Inventaire :** nombre de segments et durée commune aux trois flux.
- **Horloge :** RTT et dérive de l'offset.
- **Contrôle de synchronisation :** « envoi » du téléphone (heure serveur estimée) → arrivée de la frappe au serveur. Il faut une valeur positive, de l'ordre de l'aller simple réseau, et aucune valeur négative.
- **Latence jusqu'au serveur :**
  - pose téléphone : de l'événement capteur à l'arrivée ;
  - corps : de l'image à l'arrivée.
  - C'est la donnée pour aligner le personnage sur la raquette.
- **Cadences et suivi :** Hz, trous de plus de 100 ms, part d'images où hanches, épaules et poignet dominant ont une visibilité d'au moins 0,65.
- **Par frappe acceptée** (−800 → +300 ms autour de l'arrivée) :
  - rotation du tronc pendant la préparation (ligne des épaules, monde) ;
  - amplitude latérale et en profondeur du poignet dominant (m) ;
  - déplacement du bassin (image) ;
  - pic gyroscopique et son avance sur l'arrivée ;
  - écart balle–raquette.

## Garde-fous de collecte (0030-G)

- **Démarrage :** il est abandonné, et la trace refermée, si la caméra s'arrête pendant le recalage d'horloge ou l'ouverture de la trace.
- **Arrêt :** le dernier segment corps est envoyé et confirmé avant la fermeture de la trace. Le bouton REC reste verrouillé jusqu'à la fin de l'arrêt. La fenêtre caméra affiche le bilan réel (« corps N segments confirmés, jeu M fichiers ») ou « ⚠ Arrêt incomplet ».
- **Bail :** la fenêtre caméra donne un signe de vie toutes les 5 s. Sans signe de vie pendant 15 s, le serveur ferme la trace ; à la fermeture de la page, un `sendBeacon` la ferme aussi. Le signe de vie ne fait que prolonger une trace ouverte : arrivé après l'arrêt, il est refusé (409) et ne rouvre rien.
- **Échec d'écriture :** les données restent en mémoire pour l'essai suivant, avec « ⚠ » sur la TV et une erreur au retour de l'arrêt. L'enregistrement refuse de démarrer à partir de 990 fichiers.
- **Téléphone :** l'horloge du PC (±ms) est affichée pendant REC, ou « ⚠ horloge PC absente ». La TV marque chaque segment « ⏱ synchro » ou « ⚠ non synchro ». L'audit exclut les segments non synchronisés et les compte.
- **Une séance = un dossier** (`CAPTURES_DIR`) et un seul serveur. Ne pas recharger les pages pendant REC : les horloges repartiraient de zéro.
- **Ordre d'arrêt :**
  1. REC téléphone (attendre « en attente » vide) ;
  2. REC caméra (attendre le bilan) ;
  3. « Arrêter » la caméra ;
  4. arrêter le serveur.
