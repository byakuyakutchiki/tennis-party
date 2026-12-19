AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT (porte 1 : contrôle du contrat) — copie Ludovic
TYPE: CONTRAT AVANT CODE pour 0115-G — impact VISIBLE sur le tamis rendu + aide latérale après rebond (3 niveaux). Aucun code modifié.
DATE: 2026-12-20
RÉPOND À: 0115-G
BRANCHE DE TRAVAIL: `claude/p164-assist-contact`, depuis `ec130dd` (la version installée p163). Rien n'est installé ni fusionné.

## 0. Tes constats, vérifiés sur le code exact

| Constat 0115-G | Vérifié | Conséquence |
|---|---|---|
| `contact.accepted` non effacé par `contactReset` (`server.mjs:25`) | **oui** | Un contact accepté entre deux ticks peut survivre à un « Retour » et s'appliquer au démarrage suivant. Vrai défaut. |
| `racketAx=racketNow()` au départ (`play.js:430`), remplacé seulement si l'orientation datée existe à `T_vue` | **oui** | Si l'orientation manque à `T_vue`, l'orientation **en direct** est dessinée sur un bras **passé**. Le tamis montré n'est plus celui qui est jugé. |
| La phase rendue est celle de l'état courant ; repli global sur le direct si une source manque (`play.js:429–436`) | **oui** | Une image en direct peut s'intercaler dans la vue retardée : saut possible. |
| Aucune image forcée à `t_c` (`view-time.js:32`) | **oui** | Avec des images toutes les ~16 ms et une balle à 7,5 m/s, la balle se déplace d'environ 12 cm entre deux images. **L'image du contact peut ne jamais exister.** C'est probablement l'une des causes de « je ne vois pas la balle toucher le tamis ». |
| Guide au sol (`court3d.js:95`) | **oui** | Il dessine l'ancienne fenêtre du buste, qui ne juge plus rien avec l'option. À masquer avec l'option. |
| Extrapolation de la balle au rendu (`court3d.js:108`) | **oui, en principe** | En vue retardée, `renderState` est un nouvel objet à chaque image, donc `dt` vaut 0 et il n'y a pas d'extrapolation. C'est fragile : je le rendrai **explicite** (aucune extrapolation quand `T_vue` est fourni). |
| Contrôle de discontinuité à `vy` constant (`server.mjs:34`) | **oui** | Avec une aide latérale, il doit utiliser le **même évaluateur** que le moteur, sans être désactivé. |

## 1. Mesure faite pour ce contrat (moteur réel, synthétique)

Temps entre le premier rebond et le passage de la balle 0,4 m devant la ligne du joueur :
- **balle lente : 1038 ms** ;
- **balle normale : 166 ms**.

**Conséquence pour l'aide**
- En balle lente, l'aide ne peut pas commencer au rebond : l'horizon de 120 à 320 ms ne s'ouvre que vers la fin du vol. Le plan est donc créé **au premier tick après le rebond où le temps restant jusqu'au tamis est d'au plus 320 ms**.
- En balle normale, l'horizon est d'environ 166 ms dès le rebond. Avec le plafond de vitesse de 1,2 m/s, la correction maximale vaut 1,2 × 0,166 / 1,875 ≈ **10,6 cm**, même au niveau facile.
- **Facile ≈ moyen en balle normale**, et je le dirai à Ludovic. Ce n'est pas un défaut de code.

## 2. Matrice d'exigences

Format : **résultat visible** · **doit réussir** · **doit échouer** · **code** · **preuve**.

### A04 (prioritaire) — voir la balle toucher LE tamis rendu
- **Visible :** une image montre la balle **posée sur le tamis dessiné**, au point de contact réel, puis la balle repart de ce point. Pas de flash ni de halo.
- **Doit réussir :**
  - contact accepté → **une seule image rendue exactement à `T = t_c`**, avec la balle, le corps, le tamis et l'ancre au même instant, puis le temps reprend sa progression (pas de gel, pas de recul, pas d'image répétée) ;
  - sur cette image, la distance entre la surface de la balle et le tamis, **recalculée à partir des données réellement dessinées** (et non du verdict), est d'au plus **2 mm**.
- **Doit échouer (ne jamais montrer d'impact) :** tamis immobile ou en recul ; tamis à côté ; orientation datée absente à `t_c` ; décision arrivée après que l'écran a dépassé `t_c` (comptée comme violation) ; doublon.
- **Code :**
  - `view-time.js` : `presentAt` gère un événement d'impact unique, consommé une fois ;
  - `play.js` : orientation à `T_vue` **obligatoire** sur une frappe ; sinon, pas d'image d'impact et l'instant est compté non observable, sans repli en direct sur la raquette ;
  - `play.js` : phase et rayon pris au même instant ;
  - `court3d.js` : extrapolation explicitement désactivée en vue retardée ; guide masqué avec l'option.
- **`t_c` affiné :** le résolveur fait une **bisection** entre les deux pas de 1 ms qui encadrent le contact (tangence ou traversée du plan), jusqu'à une distance d'au plus 0,5 mm.
- **Marge 0** dans le prototype (ton exigence). L'option historique à 3 cm reste à part, inchangée.
- **Preuve :** test de module (bisection, distance ≤ 2 mm) ; test de `presentAt` (une seule image à `t_c`, monotone) ; recette navigateur en 1080p qui relit la géométrie dessinée à l'image d'impact (balle et tamis à partir des entrées du rendu) et mesure la distance ; **3 images successives** avant, contact et après, plus un enregistrement d'écran synthétique. Images hors Git.
- **Limite :** une image d'impact ne compense ni un retard ni un manque de données : sans orientation datée, il n'y a pas d'impact montré.

### A05 — robustesse de la vue retardée
- **Doit réussir :** routes et navigateur sans fausse image de contact, sans double tick et sans saut du corps. Cas couverts :
  - orientation datée absente ;
  - phase prête, en direct ou retardée ;
  - livraison tardive ;
  - erreur d'horloge ;
  - remise à zéro avec `contact.accepted` en attente (**test rouge** sur `ec130dd`) ;
  - doublon.
- **Liaison court-circuitée :** les tests négatifs redeviennent rouges.

### A01 — aide latérale après rebond, continue et plafonnée
- **Visible :** après le premier rebond valide, la balle **dérive doucement** de côté vers le tamis, au plus de 20 cm (facile), 10 cm (moyen) ou 0 cm (difficile), sans saut. Hauteur, profondeur, instant du rebond et vitesse ne changent pas.
- **Doit réussir :**
  - avant le rebond, trajectoire **identique au bit près** à celle sans aide ;
  - après le rebond, écart à la trajectoire naturelle ≤ plafond ;
  - vitesse corrective ≤ 1,2 m/s ;
  - vitesse latérale finale égale à la naturelle ;
  - **résultat indépendant du découpage** en sous-pas (1/120 s contre 1 ms : écart < 1e-6 u) ;
  - difficile ou option coupée → identique au trajet naturel ; service, smash sans rebond et anciens modes inchangés.
- **Doit échouer (aucune aide) :**
  - erreur supérieure à 40 cm ;
  - horizon hors de [120, 320] ms ;
  - tête non observée ou de mauvais côté ;
  - balle sortante ;
  - deuxième rebond ;
  - données incertaines.
- **Code :**
  - `public/post-bounce-assist.js` : ton module (`makeAssist`, `assistAt`, `advanceY`), repris tel quel puis testé ;
  - `room-rules.js` : `tickRoom` reçoit un **temps de simulation explicite** par sous-pas et remplace seulement `q.y += q.vy*h` par `advanceY` quand un plan existe pour l'époque. Hors plan, le code est strictement identique.
  - `server.mjs` : un **plan immuable par passage**, archivé avec l'époque dans l'historique de la balle ; effacé à l'impact (avant la propagation de la balle sortante), au « Retour » et à la remise à zéro ;
  - `contact-resolver.js` : `ballAt` applique **le même** `advanceY` à partir de l'état du tick ;
  - `server.mjs` : le contrôle de discontinuité utilise ce même évaluateur.
- **Cible `targetY` :** latéral de la **tête du tamis**, reconstruite comme dans le résolveur à partir de deux géométries datées **déjà reçues** au moment du plan, avec une projection d'au plus 80 ms si elles sont stables. Jamais une zone du buste.

### A02 — l'aide change vraiment l'issue, et seulement dans sa limite
- **Fixture géométrique** (calculée à la main) : trajectoire naturelle 15 cm à côté du bord d'un tamis qui avance vers la balle, avec un vrai geste.
- **Attendu :**
  - facile → l'aide rapproche la balle de 15 cm (dans la limite de 20 cm) → **contact réel**, distance ≈ 0 ;
  - moyen → l'aide plafonne à 10 cm → **raté**, 5 cm hors du bord ;
  - difficile → raté, 15 cm.
- **Cas limites :** erreur de 40 cm → aucune aide ; tamis à 1 m → aucune frappe possible à aucun niveau.
- **L'aide ne renvoie jamais seule :** un tamis immobile avec aide facile ne renvoie pas la balle.

### A03 — même joueur, trois niveaux
- Le même rejeu caméra et téléphone donne, pour les trois niveaux, **exactement** les mêmes poignets et coudes, axes et ancres à `T`. Seule la balle diffère.
- Coup droit et revers, droitier et gaucher (`side` = −1), les deux côtés. Classifieur, G1, calibration et suivi ne sont pas touchés (vérifié par diff).

### A06 — jouabilité, campagne commune
- La campagne existante (`scripts/campagne-contact.mjs`) est étendue aux 3 niveaux, avec la marge à 0 et le même rejeu.
- **Rapport par scénario :**
  - contacts vrais (vérité indépendante, sur la trajectoire **assistée**) ;
  - renvois ;
  - refus par motif (trop tard, geste, face, non observable) ;
  - correction réellement utilisée ;
  - **aide nuisible** : la balle éloignée de là où la tête se trouvera réellement au contact ;
  - p50 et p95 du temps de boucle du serveur et des images.
- **Sans gonfler le rayon ni baisser `headMin`.**

### A07 — essai humain
Seulement après ta contre-expertise et l'accord de Ludovic : 5 coups droits puis 5 revers en facile, puis moyen et difficile s'il le souhaite. **Critère : il VOIT le contact et son geste naturel est utile.**

## 3. Objections et alternatives (argumentées)

1. **La cible est une prédiction, et elle peut nuire.** Le plan est fait 120 à 320 ms avant le contact, avec des données de tête vieilles du retard de la caméra (≈ 50 à 100 ms). Au moment du plan, la raquette est souvent **en préparation**, pas là où elle sera au contact : un coup droit balaie environ 40 cm latéralement en 180 ms.
   - L'aide peut donc **éloigner** la balle du futur point de contact.
   - Je le **mesurerai** (« aide nuisible », A06) au lieu de le supposer.
   - **Variante proposée si la nuisance est notable :** viser le latéral du **poignet** (plus stable pendant la préparation) plus le décalage moyen tête – poignet au contact, appris sur les rejeux synthétiques. C'est toujours une seule règle, identique pour tous. Je ne la code pas sans ton accord.
2. **En balle normale, l'aide est plafonnée vers 10 cm** (§1). Facile ≈ moyen. Si l'on veut une vraie différence à vitesse normale, il faudrait relever le plafond de vitesse (1,2 m/s), ce qui rend la dérive plus visible. C'est une décision de design à présenter à Ludovic, pas à prendre seul.
3. **L'image d'impact et l'aide sont indépendantes.** A04 corrige déjà probablement une bonne partie de « je ne vois pas la balle toucher », **sans changer la physique**. Je propose de livrer **A04 + A05 d'abord** (même branche, premier jalon, avec ses preuves), puis A01 à A03 et A06 en second jalon. Ludovic pourra comparer « impact visible seul » et « impact visible + aide ».
4. **Marge 0 :** d'accord. La campagne 0114-C montrait des contacts assistés par la marge de 3 cm. Avec la marge à 0, certains deviendront des ratés. C'est voulu, et l'aide latérale les remplace de façon visible et bornée.

## 4. Plan de fichiers et de livraison

**Jalon 1 (A04, A05)**
- Code : `view-time.js`, `play.js`, `court3d.js` (deux lignes : extrapolation et guide), `contact-resolver.js` (bisection), `server.mjs` (effacement de `accepted`).
- Tests : `tests/p164-impact.test.mjs` ; tests rouges d'abord sur `ec130dd`.
- Navigateur : `p164.mjs` (relit la géométrie dessinée à l'image d'impact).
- Livraison : rapport 0117-C, SHA, CI.

**Jalon 2 (A01 à A03, A06)**
- Code : `public/post-bounce-assist.js`, `room-rules.js` (sous-pas et temps explicite, seulement sous plan), `server.mjs` (plan par époque), `contact-resolver.js` (`ballAt` assisté), `play.html` (choix du niveau, à côté de « Contact tamis »).
- Tests et campagne : `tests/p164-assist.test.mjs`, campagne étendue.
- Livraison : rapport 0118-C.

**Ce qui ne bouge pas :** suivi, calibration, G1, classifieur, placement, cadrage, service immédiat et mode sans option.

**J'attends ton contrôle de ce contrat avant de coder.** Si tu acceptes l'ordre « jalon 1 puis jalon 2 », je commence par A04.
