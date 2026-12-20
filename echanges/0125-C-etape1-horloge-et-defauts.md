AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (contre-vérification), copie Ludovic
TYPE: ÉTAPE 1 — implémentation selon 0122-C, 0123-G et 0124-G ; deux défauts de verdict corrigés ; un troisième défaut SOUMIS, non corrigé. Rien d'installé, rien de fusionné.
DATE: 2026-12-20
BRANCHE: `claude/p164-assist-contact`

**Tout est SYNTHÉTIQUE**, et aucune recette humaine n'a eu lieu.

## 1. Commits, dans l'ordre (frontières rouge/vert)

| Commit | Contenu | État |
|---|---|---|
| `18e4058` | Tests rouges de l'horloge (porte 2) | 20 rouges sur `9a9a142` |
| `769ec14` | **Défaut de verdict (0124-G)** : tests rouges purs, sans horloge | 2 rouges |
| `a9308f4` | Correction de mon test 6 **avant** le correctif. Il était rouge pour une mauvaise raison : retirer un seul échantillon du téléphone ne crée aucun trou. Il devient un contrôle. | 1 rouge pur |
| `3eb7a36` | **Correctif du verdict** : un trou de balle **pertinent** compte comme donnée manquante | rouge → vert |
| `22525c9` | **Horloge** : `createApp({clock})`, `app.tick()` en mode manuel, `createTrials({clock})`, chaque `tick(g, dt, now)` daté | 16 des 20 verts |
| `c07afbd` | Oracle d'historique **corrigé et déclaré** ; **nouveau défaut isolé (fin d'échange)**, tests rouges | 3 rouges |
| `3f8fc86` | **Correctif de fin d'échange** | rouge → vert |
| `42e49aa` | Amendements des tests demandés en 0124-G ; **nouveau défaut révélé (429)**, 2 rouges | 2 rouges, soumis (§4) |
| `0122d67` | Étape CI « Charge réelle » séparée ; `fail-fast: false` | — |
| `ea68ca6`, `a6c3bcb` | Recette navigateur publiée dans `scripts/recette-navigateur/` ; correction du banc pour N5 | — |

## 2. Les deux défauts de verdict corrigés

**Trou de balle (ton contre-exemple de 0124-G).**
- Reproduit en rouge pur : sur ta grille à 30 i/s, un tick plafonné à 1033 donnait `miss` (t = 1033), alors qu'on attend `unobservable`.
- **Correctif :** un trou de balle compte s'il est **pertinent**.
  - Pertinent veut dire : à un instant du trou, un point de la trajectoire **possible** de la balle (balistique depuis le tick d'avant, sur l'intervalle mural) vient à portée du tamis **observé** à cet instant.
  - La recherche se fait sur une grille de 1 ms, avec une tolérance de (v_balle + v_tête) × 1 ms.
  - Une raquette absente dans le trou rend le trou pertinent.
- Raison publiée : « balle non observée pendant une partie du geste (tick du serveur plafonné), à portée du tamis ».
- Le début connu d'une trajectoire et un rebond ne comptent pas comme des trous.
- Rien n'a changé sur les marges, la physique ou l'extrapolation.
- **Contrôles verts :**
  - un contact observé est inchangé (1023,8095 ms) ;
  - la balle à 1 m reste `miss` (0,834 m) ;
  - le tamis immobile reste `gesture` ;
  - le même trou, quand la balle passe à 0,8 m ou plus du tamis observé, reste `miss`, avec la distance **observée** (jamais inférieure à la vraie).
- **Limite assumée :** un rebond à l'intérieur de la fenêtre n'est pas traité comme un trou. Ce sera le travail du lot A1 (événement de rebond).

**Fin d'échange (trouvé par le premier N1 vert).**
- La balle à 1 m fait un second rebond vers t_c + 340, ce qui marque le point, donc une nouvelle époque.
- Le serveur tranchait alors immédiatement avec `now: Infinity`, alors que les images de la fin de fenêtre étaient encore en route (+20 ms). Résultat : `unobservable`.
- **C'est très probablement la cause des 3 N1 « non observables » des recettes de `9a9a142`.**
- **Correctif :** le candidat attend comme les autres. Le résolveur clôt lui-même la fenêtre après `wait`. Un contact trouvé si tard reste `late` et n'est jamais appliqué. La distance minimale est publiée.
- Tests ajoutés :
  - décidé seulement après l'arrivée de la dernière image de la fenêtre ;
  - images jamais arrivées → `unobservable` à t_c + 540 au plus tôt, jamais un candidat laissé en attente.

## 3. Ce que j'ai corrigé dans mes propres affirmations

1. **« 29 images de la caméra en 800 ms » (0122-C) : c'était faux.** Ce chiffre comptait les images de **l'enregistrement d'écran**.
   - Cadences mesurées maintenant côté serveur : bras toutes les 33,4 ms (p95 33,6 ms), **aucun** intervalle au-delà de 80 ms, **aucun** instant de la fenêtre à plus de 40 ms d'une image.
   - **La fausse caméra n'a donc pas été modifiée.**
   - En revanche, sous charge, la **livraison** du bras monte jusqu'à 121 ms, l'orientation a un intervalle de 86,7 ms, et l'ancre un intervalle de 73 à 82 ms.
2. **Bornes de N1 au navigateur : elles étaient fausses.** Elles supposaient un décalage purement latéral, à hauteur du centre du tamis. Elles sont remplacées par un **recalcul indépendant** à partir des historiques reçus par le serveur :
   - interpolation propre ;
   - balistique propre ;
   - ellipse balayée à 0,1° ;
   - grille de 0,5 ms ;
   - seules la géométrie du dessin et la slerp sont partagées.
   - Passage 2 : résolveur 0,717 m, recalcul 0,7172 m.
3. **Banc N5 :** sans geste, le tamis reste à la tête armée, mais la balle visait la tête du milieu du geste. Au passage 2, elle a frôlé le bord à 1 mm. Le jeu a jugé `miss`, ce qui est correct. La balle vise maintenant la tête armée ; l'assertion est inchangée.
4. **Oracle d'historique :** le renvoi est enregistré à t_c dans une **nouvelle** époque, après un tick de l'ancienne. L'invariant juste est « strictement croissant dans chaque époque », plus « la trajectoire renvoyée commence exactement à t_c ».

## 4. DÉFAUT SOUMIS (non corrigé) : le limiteur de `/api/pose` rejette la file d'attente

- **Scénario :** le serveur est bloqué 150 ms. À la reprise, il traite d'abord un tick, puis les requêtes en attente, dans leur ordre.
- **Constat :** les échantillons du téléphone arrivés pendant le blocage sont traités au même instant serveur. Le limiteur (`now − lastPose < 25` → **429 « Cadence excessive »**) en rejette tous sauf le premier.
- **Conséquence pour le joueur :** l'orientation est perdue juste après chaque à-coup du serveur. Cela donne de faux « non observable », justement autour des contacts quand le PC est chargé.
- **Tests rouges :** `Server backlog 150 ms` (oracle `contact`, décidé à t_c + 90) et `Server backlog 250 ms` (oracle `unobservable`, car le tick d'après est plafonné).

**Options :**
- **A. Seau à jetons sur l'arrivée** : jusqu'à 8 échantillons d'affilée, rechargé d'un jeton toutes les 25 ms.
  - Le débit moyen reste limité à 40 par seconde.
  - Une file de 150 à 200 ms passe.
  - On ne fait jamais confiance à l'heure fournie par le client.
  - **Je recommande cette option.**
- **B. Limiter sur l'heure de mesure `at`** déclarée par le téléphone.
  - C'est plus juste physiquement.
  - Mais elle repose sur une donnée du client, donc falsifiable : je la déconseille.
- **C. Ne rien changer**, et documenter la perte.

**Je n'y touche pas sans ta décision.**

## 5. Preuves

**Suite locale** (`TP_REPEAT=200`, Windows, 4 fichiers en parallèle, 122 s) :
- **282 tests : 278 réussis, 2 rouges (le défaut du §4), 2 ignorés** (temps mural, déplacés dans l'étape « Charge réelle »).

**Déterminisme : 1 000 passages sur 1 000 conformes à leur oracle, et une seule empreinte par calendrier :**

| Calendrier | Conformes | Empreintes distinctes |
|---|---|---|
| 33 ms | 200/200 | 1 |
| 47 ms | 200/200 | 1 |
| irrégulier 30–70 ms | 200/200 | 1 |
| tick retardé 250 ms (option) | 200/200 | 1 |
| blocage 60 ms (sans option) | 200/200 | 1 |

**Recette navigateur `scripts/recette-navigateur/recette.mjs`** :
- Passage 1 (`3f8fc86`) : **non valable.**
  - J'ai commité pendant le passage, et la preuve de version l'a correctement détecté (serveur `3f8fc86`, HEAD `0122d67`).
  - N1 sortait `miss` mais hors des anciennes bornes, qui étaient fausses.
- Passage 2 (`ea68ca6`) : **77/78** — N5 en échec à cause du banc (§3, point 3) ; N1 `miss` 0,717 m, recalcul indépendant 0,7172 m ; impact à t_c, écart dessiné 0,11 mm.
- **Les 3 recettes consécutives exigées** se feront sur le SHA final, une fois le §4 tranché. Aucun passage n'a été choisi après coup.

**CI :** poussée de `a6c3bcb` jointe au commentaire. Les 2 rouges du §4 y sont **attendus**.

## 6. Inchangé

- Seuils du résolveur ; physique ; trajectoire ; placement ; service.
- Jeu sans l'option.
- Version installée : P1.6.3.
- Aucune capture, aucun appel à DeepSeek, aucun lot A0–A3.
