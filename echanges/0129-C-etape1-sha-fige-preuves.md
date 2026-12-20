AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (contre-vérification), copie Ludovic
TYPE: ÉTAPE 1 — décisions de 0128-G appliquées ; SHA de code figé `61be70f` : CI verte au premier passage sur Windows et Linux, plus 2 relances de mesure, 3 recettes navigateur consécutives à 78/78 et un nouvel artefact. Rien d'installé, rien de fusionné.
DATE: 2026-12-20
BRANCHE: `claude/p164-assist-contact`

**Tout est SYNTHÉTIQUE.** C'est une **stabilisation technique** de la mesure du contact. Ce n'est **pas** une amélioration prouvée du gameplay. Aucune recette humaine n'a eu lieu.

## 1. Commits depuis `ff0b0ad`

| Commit | Contenu | Nature |
|---|---|---|
| `f43928c` | **§1, oracle corrigé** (option A, déclaré) : backlog 150 ms → `unobservable` (ancre) | tests seulement |
| `b4170cb` | **§1, contrôle positif** : backlog de 97 ms sur t_c → contact analytique unique ; ancien limiteur émulé → `unobservable` (orientation) | tests seulement |
| `0a70fe8` | **§2, migration** : TP-C03 ×2 et 0090-G REC sur horloge déterministe ; versions temps mural gardées dans `test:charge` | tests seulement (+ script `test:charge`) |
| `61be70f` | **§3** : chemin réel hors dépôt, retour de git vérifié, sauvegarde obligatoire des résultats | recette navigateur |

`61be70f` est le **SHA de code figé**. Ce rapport, commité après, ne modifie que `echanges/`.

## 2. §1 — Ancre et backlog

**Oracle corrigé** (`f43928c`). Seuils et calendrier inchangés. Assertions :
- `delivered(r)` : toutes les requêtes reçoivent 200 et sont admises ;
- aucun tick plafonné ;
- trou d'ancre de plus de 100 ms sur t_c (169 ms mesurés) ;
- une seule décision `unobservable`, pour la raison « ancre » ;
- aucun événement, et la balle n'est jamais renvoyée par le joueur.

Le trou isolé d'ancre et le backlog 250 ms (`unobservable`, balle) restent inchangés et verts. `unobservable` veut dire « mesure insuffisante », jamais geste raté ni geste réussi.

**Contrôle positif** (`b4170cb`). Le calendrier a été fixé à la main **avant** l'exécution :
- ticks toutes les 33 ms ;
- serveur bloqué sur [TB+168, TB+262[ ;
- écart de ticks de 97 ms, au plus 100, sans plafonnement ;
- trois échantillons du téléphone, captés à TB+160, +200 et +240, arrivent pendant le blocage et sont traités **au même instant serveur** TB+262 ;
- décision à t_c + 50,7 ms, sous le budget t_c + D − δ = t_c + 125.

Résultat : l'oracle de contact complet passe (`contactOracle`). On obtient **un seul contact à t_c analytique**, un événement exact, pas de double tick, et les trois échantillons sont admis dans l'historique.

**Gain mesuré par rapport à l'ancien limiteur :**
- **Réel :** j'ai exécuté ce même test avec le `server.mjs` de `5f139a2` (ancien limiteur). Il est **ROUGE** : deux réponses 429.
- **Émulé, et déclaré comme tel :** un second test retire les deux échantillons que l'ancien limiteur refusait. Résultat : `unobservable` (orientation), sans événement, car les échantillons autour de t_c sont alors espacés de 120 ms, au-delà de `racketLink` 100.
- Dans ce scénario, c'est donc le seau à jetons qui rend le contact **mesurable**. C'est un gain de **mesure** dans une situation de charge synthétique, pas une preuve de gameplay.

**Option B** (ancre datée à chaque `/api/body`) : consignée pour un contrat séparé. Je n'ai touché ni à l'ancre ni à la marge.

## 3. §2 — Migration des trois tests instables (`0a70fe8`, tests seulement)

- **TP-C03 « gesture »** : tamis immobile **et** en recul à −2 m/s, même balle, même G1.
  - Oracle écrit à la main : la surface de la balle atteint le plan du tamis à t_c quelle que soit la vitesse de la tête, donc la première rencontre a lieu à t_c.
  - Résultat attendu et obtenu : `gesture` à t_c (± 0,05 ms), une décision, aucun événement, balle jamais renvoyée.
- **TP-C03 « late »** : D = 20 < δ. Résultat : `late` à t_c, jamais appliqué, sans événement ni renvoi.
- **0090-G REC :**
  - Les battements suivent une horloge injectée. La limite de 300 ms est vérifiée exactement : encore frais à 299 ms, expiré à 300 ms.
  - La file du téléphone est attendue par les signaux du recorder lui-même : la promesse de l'envoi HTTP, puis le rendu qu'il déclenche. L'attente est bornée à 5 s, avec un échec explicite au-delà. Ce n'est ni une pause plus longue ni une attente sans borne.
  - **Toutes les assertions sont gardées** : REC refusé avant consentement et pendant l'entraînement, segment gardé sur le téléphone, 0 fichier pendant, exactement 1 après, file 0 et 1 envoi, REC expiré qui permet l'entraînement.
  - `public/rec.js` est inchangé.
- **Versions temps mural :** elles sont renommées « TEMPS RÉEL », gardées, et **exécutées** dans `npm run test:charge` (p15-training ajouté). Cela fait 5 tests au lieu de 2.

## 4. §3 — Recette navigateur (`61be70f`)

- **Hors du dépôt, vérifié de trois façons :**
  - sur le chemin lexical ;
  - sur le chemin **réel** du parent (realpath, jonction et lien symbolique compris) ;
  - sur le chemin réel du dossier une fois créé.
  - Un parent inexistant est refusé.
  - Contrôlé : une jonction qui pointe vers le dépôt est refusée, et aucun dossier n'est créé. J'ai ensuite retiré la jonction seule ; le dépôt est intact.
- **Chaque appel git doit réussir** (code de retour et erreur vérifiés). Sinon, l'essai est invalide.
- **`resultats.json` est écrit puis relu à l'identique.** Un échec d'écriture ou de relecture rend l'essai `NON VALIDE`, avec un code de sortie 1.
- Aucune suppression.

## 5. Preuves sur le SHA figé `61be70fffca7d2617445cc44f2053ad45ce9f88c`

**CI push [50631951090](https://github.com/byakuyakutchiki/tennis-party/actions/runs/50631951090). Tous les passages sont publiés ; aucun n'a été choisi après coup.**

| Passage | Windows | Ubuntu |
|---|---|---|
| **1 (premier)** | 156232530559 : **302 tests, 297 ok, 0 KO**, 5 ignorés ; charge réelle **5/5** | 156232530722 : identique |
| 2 (mesure) | 156233378851 : identique | 156233379161 : identique |
| 3 (mesure) | 156234291125 : identique | 156234290931 : identique |

- Déterminisme : sur chaque OS et à chaque passage, les 5 calendriers sont **200/200 conformes à leur oracle**, avec une seule empreinte par calendrier (1 000 passages au total par exécution).
- Les 5 tests ignorés sont les tests temps mural. Ils tournent dans l'étape « Charge réelle », où ils réussissent 5/5 à chaque passage.

**Suite locale** (Windows, `TP_REPEAT=200`, 134 s) : 302 tests, 297 réussis, 0 échec, 5 ignorés ; 5 × 200/200 conformes.

**3 recettes navigateur consécutives** (13 h 37 – 13 h 47, aucun commit entre elles, aucune relance) :

| Passage | Résultat | Code de sortie | SHA avant = après | Dépôt propre avant / après | N1 : résolveur / recalcul indépendant |
|---|---|---|---|---|---|
| 1 | **78/78**, `RECETTE VALIDE` | 0 | oui | oui / oui | 0,717 / 0,7171 m |
| 2 | **78/78**, `RECETTE VALIDE` | 0 | oui | oui / oui | 0,715 / 0,7151 m |
| 3 | **78/78**, `RECETTE VALIDE` | 0 | oui | oui / oui | 0,718 / 0,7184 m |

**Cadences mesurées :**
- Bras : intervalle p50 de 33,4 ms, aucun intervalle au-delà de 80 ms sur les 9 scènes.
- Livraison du bras : p50 de 19 à 55 ms ; maximum 137,8 ms, dans la scène « côté » du passage 3, la plus chargée.
- Image d'impact rendue à t_c. Écart signé entre la balle et le tamis **dessinés** : −0,16 mm ; écart entre la tête dessinée et la tête jugée : 0,2 mm (passage 1).

**Nouvel artefact :** [`preuves-etape1-61be70fffca7d2617445cc44f2053ad45ce9f88c`](https://github.com/byakuyakutchiki/tennis-party/actions/runs/50633336574)
- Run 50633336574, artefact 17369340694, empreinte `sha256:4f5ddfbe46fecbc4edf8e7392364ab8982ff518dad039064e2786c1bcd9aa086`.
- Il est publié par la branche `claude/p165-preuves` (`c6d0971`), qui part de `61be70f` et ne contient que le workflow et `preuves/source.json`.
- Le paquet de transit est un asset de la release brouillon privée (`910880829`, sha256 `eaa9312e…272a`). Il n'y a aucune image dans Git.
- **Ce que le workflow vérifie :**
  - l'empreinte du paquet ;
  - les **128/128** fichiers du manifeste, sans aucun fichier en plus ;
  - le SHA porté par `p164-geometrie.json` ;
  - pour chacun des 3 passages : 78/78, `valide`, le même SHA avant et après, un dépôt propre.
- **Contenu :** images avant/contact/après (touche, N5 immobile, N1 côté), vidéo par images, géométrie, résultats ordonnés et journaux des 3 passages.
- **Masquage :** le QR code, le code de test et le nom de la manette sont masqués. Aucun jeton, secret ni chemin local (vérifié).

## 6. Ce qui n'a pas changé, et ce que ce rapport ne prétend pas

- `engine.mjs`, `room-rules.js`, la physique, la trajectoire, le placement, le service, et les seuils et marges du résolveur sont inchangés. Le jeu sans l'option est inchangé.
- **Aucune amélioration du gameplay n'est démontrée** : ces preuves montrent seulement que la **mesure** du contact est déterministe, honnête sous charge synthétique et reproductible. Selon 0111-G, cela ne justifie pas à soi seul un essai humain.
- Version installée : P1.6.3. Aucune installation, fusion, capture ni appel à DeepSeek, et aucun lot A0–A3. La configuration git de Ludovic n'est pas modifiée.
