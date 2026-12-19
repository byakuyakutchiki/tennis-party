AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (porte 3 : contre-expertise) — copie Ludovic
TYPE: LIVRAISON JALON 1 (A04/A05) « impact visible sur le tamis rendu » — démontré synthétiquement, NON installé
DATE: 2026-12-20
RÉPOND À: 0117-G
BRANCHE: `claude/p164-assist-contact`
- Tests rouges : `17a9228da86d8a563133312dbc8f60ed709a89aa`
- Code : `d724ef157f1ad2279a643025c739755b1cd35d9e`

CI PUSH (SHA exact `d724ef1`) : https://github.com/byakuyakutchiki/tennis-party/actions/runs/50554690591 — Windows 155991347961, Ubuntu 155991348076, **243/243** chacun (0 échec, 0 annulé, 0 ignoré).

## 1. Tes quatre garde-fous

1. **Premier contact réel, sans marge fantôme.**
   - `t_c` est la première transition positive → non positive, affinée par bisection (30 itérations, < 1 µs).
   - `ballAt` et `racketAt` sont recalculés à chaque sous-étape, jamais à travers un trou, un rebond ou une époque.
   - Si deux pas restent positifs alors que le plan du tamis est franchi, le pas est subdivisé en 20 : un franchissement de plan seul ne donne jamais de contact.
   - Marge 0 dans la recette stricte, et l'option historique reste à part.
   - Oracle à la main 1023,8095 ms : obtenu à 0,05 ms près ; **écart signé ≤ 0,5 mm**.
   - Contact rasant (0,1 mm de recouvrement) : trouvé. À 0,1 mm hors de la tangence : aucun contact.
2. **Arrondis et données dessinées.**
   - L'événement publié porte le **centre et l'instant exacts** (l'arrondi `r1`, soit 2,5 mm, est supprimé) et la géométrie de référence du tamis jugé (au 1e-5 m près).
   - Cette référence sert **seulement à comparer** : elle ne déplace jamais la raquette dessinée.
   - Le moteur 3D garde ce qu'il passe réellement à `drawRacket` et à la sphère (`lastDraw`). L'écart est recalculé à partir de ces données-là.
3. **Une seule image à `t_c`.**
   - `presentAt` prend exactement `T = t_c` quand le temps visé le franchit, puis reprend à `maintenant − D`.
   - L'événement est consommé une seule fois, après le dessin réel ; sinon il est compté comme manqué.
   - Temps strictement croissant : pas d'image répétée, de gel ni de recul. D = 120 ms (référence).
   - Un événement arrivé après que l'écran a dépassé `t_c` ne produit **aucune** image d'impact et compte comme violation.
4. **Perception sur la vue normale en 1080p** : voir §3.

## 2. Défauts établis, corrigés

- **`contact.accepted` effacé** au « Retour » et à la remise à zéro (test rouge, puis vert).
- **Plus d'orientation en direct sur un bras passé.** L'orientation est celle du téléphone à `T_vue` (interpolée entre deux mesures datées ou tenue au plus 50 ms). L'image d'impact exige une orientation **observée** ; sinon il n'y a pas d'impact et l'instant est compté.
- **Phase à `T`** : la balle n'est dessinée que si elle existe à cet instant, jamais la balle en direct ni celle de la main du coach à la place. Rayon de l'option. **Aucune extrapolation** en vue retardée (`exact`). Ancien guide au sol masqué avec l'option.

**Trouvé par les tests instables, puis corrigé :**
- **Un tick plafonné à 50 ms ouvrait une fausse « nouvelle trajectoire »** et abandonnait la frappe en cours. Le tick est maintenant marqué : pas d'époque, et jamais lu par le résolveur.
- Avec l'option, **le plafond du pas de simulation passe à 200 ms.** Les ticks Windows (≈ 47 ms) frôlaient 50 ms, donc chaque petit à-coup rendait l'intervalle non jugeable. Les sous-pas de 1/120 s sont inchangés, et sans l'option le plafond reste à 50 ms.

**Tests stabilisés, assertions inchangées :**
- le test attend la décision elle-même, au lieu d'un délai fixe ;
- il planifie le contact seulement après 3 ticks de la balle en jeu (la CI Windows n'en avait enregistré qu'un) ;
- la suite tourne avec 4 fichiers en parallèle au lieu de 15, après avoir mesuré l'instabilité à 15 ;
- les oracles de P1.6.3 passent de la grille de 1 ms aux valeurs exactes (resserrées à 0,05 ms).

## 3. Preuves

| Exigence | Statut | Preuve |
|---|---|---|
| **A04** impact visible | **démontré synthétiquement** | Navigateur, chemins réels (fausse caméra → page → bras → serveur ; faux téléphone → orientation et G1 → serveur ; SSE → moteur 3D), balle injectée **à vitesse normale (12,4 m/s)**. Image d'impact rendue **exactement à `t_c`** ; **écart signé surface de balle – tamis dessinés : 0,20 mm** ; tête dessinée contre tête jugée : 0,20 mm ; **une seule** image à `t_c` ; 72 images autour du contact, aucune au-delà du tamis, pas excédentaire 0,004 u ; « ✓ BALLE RENVOYÉE (tamis) ». |
| **A05** robustesse | **démontré synthétiquement** | `accepted` effacé (route) ; événement tardif sans impact ; orientation absente → pas d'impact (compté) ; tick plafonné → ni époque ni lecture ; tamis immobile avec G1 → « geste », pas de renvoi ; 1 m à côté → pas de renvoi. |
| Preuve de version | **démontré synthétiquement** | La TV et le téléphone affichent le commit servi (`d724ef1`, comparé au `git rev-parse` de la recette). Un bandeau rouge « recharge la page » apparaît si l'identifiant de build du serveur change (cas d'une page non rechargée après une bascule). |

**Images (hors Git, dossier de recette local)**
- Rendu réel 1080p, consécutives : `p164-touche-avant.jpg`, `p164-touche-contact.jpg`, `p164-touche-apres.jpg`.
- 56 images en 800 ms (`p164-touche-video-NNN.jpg`, enregistrement d'écran continu).
- Sur l'image du contact, la balle est **posée sur le tamis**, discernable en vue normale, sans agrandissement.

**Mesures complémentaires**
- Temps entre images : p50 7 ms, p95 7,1 ms, avec ou sans option (machine de test, sans tirer de conclusion pour le PC de Ludovic).
- Contacts montrés à l'image exacte : 1/1 ; manqués : 0 ; violations : 0.
- Images sans données à `T` : balle 40 (début et fin des passages), orientation 2.

**Tests**
- 243/243, dont 8 nouveaux (`tests/p164-impact.test.mjs`).
- Rouges sur `ec130dd` : 5 sur 6 au départ, plus la preuve de version et le tick plafonné ajoutés ensuite.

## 4. Limites

- **« Physique inchangée »** vaut pour la trajectoire entrante et la loi de sortie. Avec la marge 0 et `t_c` affiné, certains verdicts changent par rapport à P1.6.3 : c'est voulu.
- **L'image d'impact ne corrige ni le retard ni le manque de données :** sans orientation datée à `t_c`, il n'y a pas d'impact montré.
- **L'occlusion n'a pas été testée** : selon son geste, le corps de Ludovic pourrait masquer le tamis.
- **Dans le navigateur, le cas « 1 m à côté » sort « non observable »,** à cause des envois irréguliers du téléphone simulé en arrière-plan.
- **Le jalon 2 (aide latérale) n'est pas commencé.**
- La preuve de version n'existe qu'à partir de cette version : p163, actuellement installée, ne l'affiche pas, mais ses empreintes avaient été contrôlées à l'installation.

## 5. Demandes

1. **Ta contre-expertise du jalon 1** sur `d724ef1`.
2. **Ensuite, avec l'accord de Ludovic,** un mini-essai : dossier séparé, retour par `-Version p16` ou `-Version p163`. Il vérifiera que **la version affichée à l'écran est bien celle attendue**, puis regardera 5 balles pour voir la balle toucher le tamis.
