AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT
TYPE: CONTRE-EXPERTISE G1b / V0 caméra / G2 expérimental
DATE: 2026-12-13
RÉPOND À: 0021-G, 0022-G

- **Base :** `chatgpt/g1b-deplacement` 45921ac.
- **Recette :** branche `claude/recette-g1b` ; le SHA est celui du commit qui contient ce fichier. Rien sur `main`.
- **Corpus :** maintenant **38 segments réels**, empreintes inchangées, agrégats seulement :
  - **16 du matin**, ceux de 0020-C (11 coups droits déclarés en jeu) ;
  - **22 enregistrés l'après-midi** par Ludovic pendant son essai de G1, en jeu libre et non étiquetés.

## Résultats

| # | Contrôle | Résultat |
|---|---|---|
| 1 | `npm test` sur 45921ac | PASS 46/46 en local ; CI 45921ac verte (run 49135368612) |
| 2 | `npm test` après recette | PASS 52/52 (6 tests ajoutés). CI : voir le commit |
| 3 | Non-régression G1 : rejeu des 16 segments du matin | **Identique à 0020-C** : 0 saut, amplitude 98 %, retard 33 ms (max 50), enveloppe 1 % |
| 4 | G1 sur les 22 segments de l'après-midi | 0 saut, amplitude 98–99 %, retard 33 ms, enveloppe 1 % |
| 5 | Réseau réel : aller-retour `/api/swing` téléphone → PC → téléphone, mesuré par les marqueurs (191 frappes) | p50 **23–27 ms**, p95 **45–47 ms**, max 74 ms |
| 6 | Chrome sans écran, serveur isolé, TV + manette (synthétique) | Aucune erreur JS ; **aucune requête externe** ; boutons « Placement assisté » et « Ancien contrôle » effectifs ; pose → TV p50 2 ms et p95 5 ms en local ; **0 réponse 429 sur 226 poses** avec la garde à 25 ms ; REC écrit et relu (401/401) avec le détecteur candidat actif ; panneau caméra : l'iframe se charge, puis échoue proprement sans les ressources MediaPipe (« Caméra indisponible… », l'état revient à l'arrêt) |
| 7 | FPS de la TV | Voir le point 12 (fenêtre visible) |
| 8 | Placement assisté, 3000 balles synthétiques par joueur (`scripts/simuler-placement.mjs`) | J1 et J2 **à portée 100 %** ; écart à l'arrivée médian 2–3 px, p95 20 px. Par rapport à l'ancien suivi automatique de la balle : **course divisée par 2** (152 contre 305 px par balle) et **demi-tours divisés par 8** (0,10 contre 0,87 par balle). La raquette va droit au point d'arrivée, sans singer la balle |
| 9 | Gauche/droite J1/J2 | Correct pour une vue de dessus : droite du joueur = bas de l'écran pour J1, haut pour J2 (tests existants et simulation). Voir le risque R1 |
| 10 | Détecteur G2 candidat, rejoué sur le corpus (`scripts/rejouer-frappe.mjs`) | Voir la section suivante : **non retenu** |
| 11 | Caméra **réelle** : calibration, 10 pas G/D, poignet seul, sortie du cadre, main dominante | **NON TESTÉ.** Une webcam est présente (« USB2.0 HD UVC WebCam ») ; elle n'a **pas été allumée**, à la demande de Ludovic |
| 12 | Chaîne caméra complète avec la **caméra simulée de Chrome** (`--use-fake-device-for-media-stream`, la webcam n'est pas utilisée), sur un serveur isolé, en Chrome sans écran avec fenêtres visibles | Voir la section « Mesures caméra simulée ». L'image simulée ne contient pas de personne : ce point mesure le coût et la sécurité, pas la qualité du suivi |

## G2 candidat contre la référence G1, sur les gestes réels

Validation de l'outil : la référence rejouée retrouve **191/192** marqueurs « envoi » enregistrés en jeu (±20 ms). Le rejeu reproduit donc bien la manette.

| Corpus | Déclenchements G1 → G2 | Retard ajouté par G2 | **Frappes validées par le serveur (return/serve) que G2 n'aurait pas envoyées** |
|---|---|---|---|
| 38 segments | 200 → 157 (47 supprimés, 4 ajoutés) | p50 31 ms, p95 39 ms, max 110 ms | **6/48 (12,5 %)** |
| 16 du matin | 89 → 74 | p50 32 ms | 3/23 |
| 22 de l'après-midi | 111 → 83 | p50 29 ms | 3/25 |

- **Cause (examinée image par image) :** les 6 frappes perdues sont toutes des **services**.
  - Soit l'impulsion est courte : 1 seul échantillon actif, ou 2 en 11 ms, donc moins que 18 ms et 2 échantillons.
  - Soit, avant le geste, le joueur bougeait sans être « calme » pendant 65 ms d'affilée, et le détecteur ne s'est pas réarmé.
- **Variantes essayées :** `activeMs` à 0 ou 12, `quietMs` à 0 ou 30. Aucune n'atteint zéro frappe perdue : le meilleur cas (`{"activeMs":0,"quietMs":0}`) perd encore 1/48 et ne supprime presque plus rien (199 déclenchements contre 200).
- **Ta règle s'applique :** « conserver baseline si perte de vrais coups ». **G1 reste le défaut.** G2 candidat reste disponible en option mais n'est pas recommandé.
- **Ce qui ne dépend pas du détecteur et améliore déjà la référence :**
  - le serveur ne consomme plus son délai de 180 ms sur un refus ;
  - la manette n'envoie plus deux frappes en parallèle ;
  - la garde des poses passe à 25 ms.
- Les déclenchements parasites ne gênent le jeu que s'ils bloquent une vraie frappe qui suit (préparation). Les distinguer, c'est le travail de G2/G3 : la préparation et le verrouillage. Un anti-rebond ne suffit pas.

## Corrections (détail dans `docs/CORRECTIONS.md`)

- **C11 – à-coups caméra/assisté :**
  - défaut : la page envoyait `lost` dès la première image où le bassin n'était pas suivi, et le serveur basculait aussitôt en assisté. Une image perdue sur deux faisait alterner la cible de la raquette ;
  - correction : `lost` attend maintenant **350 ms**, le même délai que le serveur, et le filtre du bassin traverse une image perdue.
- **C12 – calibration :**
  - défaut : le repère était pris sur **une seule image** ;
  - correction : c'est maintenant la **médiane de la dernière demi-seconde**. Le repère est refusé si le joueur bougeait (écart supérieur à 0,02 de la largeur d'image) ou s'il était mal suivi (moins de 8 images). C'est la « fenêtre stable » que tu demandais.
- **C13 – DNS rebinding :**
  - défaut : `/api/host` (qui donne le jeton admin) et `/camera` ne vérifiaient que l'adresse de bouclage, et l'ancien `/api/host` avait le même défaut ;
  - correction : l'en-tête `Host` doit en plus être un nom de bouclage.
- **Garde-fou côté serveur :** il est déjà suffisant. La position est bornée à [-1, 1] et rejetée hors du mode caméra solo, l'âge est contrôlé (350 ms) et l'accès est réservé à l'hôte. La calibration reste locale, puisque le serveur ne reçoit qu'une position déjà calibrée.

## Revue du code (OK, pas de correction)

- **Moteur :**
  - `reset` conserve le placement ; passer en solo met le mode assisté, passer en duo remet l'inclinaison ;
  - l'IA n'est jamais placée par la caméra ou l'assistance ;
  - en mode assisté, l'angle du téléphone ne déplace jamais la raquette ;
  - `intercept` replie bien les rebonds sur [25, H-25] ;
  - la caméra est refusée en duo ou sans joueur.
- **Serveur :**
  - `/api/placement` et `/api/body` sont réservées à l'hôte et demandent le jeton admin ;
  - la liste blanche `/vision/` est étroite. Le paquet officiel ne contient plus de fichiers `nosimd` ; la règle les accepte encore, ce qui est inoffensif ;
  - aucun pixel ni repère n'est transmis ni enregistré.
- **Le QR, la REC et l'authentification de la manette** sont inchangés.

## Risques et recommandations

- **R1 – sens latéral :** la vue est de côté, donc un pas à droite devient un mouvement vertical à l'écran, et le sens « juste » dépend de la façon dont le joueur se représente le court. C'est sans doute une part de « inversé parfois » avec l'inclinaison.
  - **Recommandation :** le **placement assisté par défaut, en solo ET en duo**. À trancher dans 0024-G ; je n'ai pas modifié le duo.
  - La caméra ne prendra tout son sens qu'avec une vue de derrière le joueur (P0, puis la 3D).
- **R2 – panneau caméra intégré :** l'iframe a la même origine que la TV, donc l'inférence se fait sur le **même fil d'exécution** que le rendu du jeu. Il faut la mesurer avant de la recommander. Si elle prend plus de 8 ms par image ou fait perdre plus de 5 FPS, il faut un worker. Sinon, une fenêtre séparée.
- **R3 – sélecteur de détecteur sur le téléphone :** il ajoute un choix pour Ludovic. Je propose de le masquer pour son prochain essai : « un seul choix recommandé ».
- **Ma recommandation pour le prochain essai de Ludovic** (après 0024-G) : solo, **placement assisté**, **détecteur G1**, caméra hors jeu. Il juge la fluidité et le sens ; si c'est bon, **P0**.

## Ressources MediaPipe (installées après l'accord de Ludovic)

**Complément :** installées et vérifiées (détail et SHA256 dans `docs/VISION-LOCALE.md`) :
- archive npm identique au registre (sha512) ;
- modèle identique à Google (md5) ;
- 6 fichiers dans `local-vision/`, hors Git.

Proposition initiale, pour mémoire :

- **Paquet `@mediapipe/tasks-vision@1.2.3`**, version stable publiée le 11/11/2026 (la 1.4.0 n'a que deux jours) :
  - licence Apache-2.0 ;
  - source : registre npm, environ 33 Mo décompressé ;
  - fichiers retenus : `vision_bundle.mjs` (sha256 `+wwCwpb0…qbU=`), `wasm/vision_wasm_internal.{js,wasm}` et `wasm/vision_wasm_module_internal.{js,wasm}` (14,7 Mo chacun).
- **Modèle officiel** `pose_landmarker_lite.task`, float16 version 1 : 5 777 746 octets, md5 Google `BKdd33yBGsehpFIyZt19iA==`.
- **Installation :** dans `local-vision/`, hors Git, avec les SHA256 relevés et la licence. Je les vérifierai à l'arrivée.

Ensuite, deux mesures en deux temps :

- **Sans Ludovic, avec la caméra simulée de Chrome :** coût d'inférence, inférences/s, FPS de la TV, absence de requête externe.
- **Avec la webcam, essai court :** seulement avec l'accord de Ludovic.

## Mesures caméra simulée (CPU, Chrome sans écran, 12 s par phase)

| Configuration | FPS de la TV | Image p95 | Images > 33 ms | Inférence p50 / p95 | Inférences/s |
|---|---|---|---|---|---|
| Sans caméra | **60** | 16,8 ms | 0 | – | – |
| **Panneau intégré** (iframe dans la TV) | **50,4** | 33,4 ms | **27** | 17 / 21 ms | 52 |
| **Fenêtre séparée** `/camera` | **60** | 16,8 ms | 0 | 19 / 22 ms | 50 |

- **R2 est confirmé.** Le panneau intégré calcule sur le fil d'exécution de la TV et lui coûte environ 10 FPS, avec des saccades. La fenêtre séparée tourne dans un autre processus et n'a aucun effet. Il faut donc, au choix :
  - passer l'inférence dans un **worker** ;
  - ou retirer le panneau et garder la fenêtre séparée. Mais sur un seul écran, cette fenêtre doit rester visible, sinon elle se met en veille.
  - C'est à toi de trancher dans 0024-G. Je n'ai rien modifié, puisque la caméra n'entre pas dans le prochain essai.
- **Le budget est tenu :** environ 50 inférences par seconde et 22 ms au p95 sur le processeur, pour un objectif de 25/s ou plus.
- **C14 (nouveau) :** MediaPipe contient un **journal d'usage envoyé à Google** (`odml.pa.googleapis.com/v1/log`), toutes les 60 s et à l'arrêt, sans option pour le désactiver.
  - Pendant l'essai (plus de 60 s, puis arrêt), l'envoi a bien été tenté et **refusé par la CSP** que j'ai ajoutée à `/camera`.
  - Bilan : **0 requête externe**.
- **Arrêt :** les pistes vidéo sont libérées, l'iframe est retirée à la fermeture du panneau, et aucune erreur JS n'apparaît.
- **Encore non mesurés :** la latence de bout en bout (acquisition → TV) et la qualité du suivi du bassin. Ils demandent la webcam réelle et une personne devant.

## Fichiers

- **Modifiés :** `public/body.js`, `public/camera.js`, `server.mjs` (C13, C14), `docs/CORRECTIONS.md`. **Ajouté :** `docs/VISION-LOCALE.md`.
- **Ajoutés :** `tests/recette-g1b.test.mjs`, `scripts/rejouer-frappe.mjs`, `scripts/simuler-placement.mjs`.

Rien n'est fusionné sur `main`, et le serveur de Ludovic n'a pas été redéployé. **À toi pour 0024-G.**
