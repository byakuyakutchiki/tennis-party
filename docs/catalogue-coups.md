# Catalogue des coups — V0 (référence durable, 0102-G)

Ce document ne décrit **pas** ce que le jeu sait faire aujourd'hui. Il fixe ce que chaque coup devra prouver, et à quel stade il en est. Un statut ne monte que sur une preuve citée (SHA, test, essai daté).

**Statuts** (vocabulaire du protocole 0111-G)
- **non fait** ;
- **spécifié** : fiche écrite, rien d'implémenté ;
- **codé non vérifié** ;
- **démontré synthétiquement** : tests automatiques et recette navigateur verts, sans humain ;
- **validé en vrai** : essayé par Ludovic, avec son retour noté ;
- **accepté par Ludovic** : il le valide comme sensation de tennis.

**Brique commune du lot A — rencontre du tamis (coup droit et revers, les deux faces)** : **démontré synthétiquement** (code `c43abd6`, CI 235/235, navigateur 74/74, rapport 0114-C). Option « Contact tamis » de l'entraînement seulement. Elle ne fait monter aucune fiche ci-dessous : la direction, la hauteur, le type de coup et la puissance ne sont pas encore codés (lots B, B2, C).

**Axes indépendants** : une volée peut être un coup droit ou un revers, et un lob aussi. Un coup n'est pas une classe exclusive.

| Axe | Valeurs |
|---|---|
| Famille technique | coup droit · revers (deux mains plus tard) · au-dessus de la tête · prise basse |
| Contexte du point | service · retour · échange |
| Contact | avant rebond (volée) · juste après (demi-volée) · après rebond |
| Trajectoire | tendue · haute · plongeante · courte |
| Effet (lot C) | plat · lift · coupé |
| Puissance (lot C) | douce · normale · forte |

**Règles communes**
- Les données insuffisantes donnent « non observable » ou « inconnu », jamais une réussite.
- Le classifieur ne pilote jamais le renvoi ; il n'est qu'un affichage.
- Pas de taux inventé.
- Les fiches valent pour les gauchers comme pour les droitiers.

## État actuel du code (P1.6.1, `f0905446`), pour mémoire

- **Renvoi** : il est jugé par une zone autour du buste (`engine.mjs:33–37`, `strike-window.js:3–13`), sans le cordage.
- **Sortie** : une visée arcade vers un rebond profond (`room-rules.js:33–36`), sans lien avec le tamis.
- **Étiquette « smash » / « service »** : elle dépend du contexte et de la rotation du poignet ; la main libre n'est pas lue (`stroke-classifier.js:53–59`, constat 0102-G).

## Fiches

### CD — Coup droit / forehand — statut : spécifié
- **Geste** : préparation, puis balayage de la main raquette vers l'avant, côté main dominante, avec rotation du tronc.
- **Contact** : le tamis rencontre la balle (lot A) avec une face cohérente.
- **Signaux** : poignet et coude (caméra), orientation et vitesse angulaire (téléphone).
- **Ambigus** : armement seul, geste sans balle, perte de suivi.
- **Positif** : balle à portée et vrai balayage → contact.
- **Négatif** : armement seul, raquette immobile sur la trajectoire, geste hors portée.

### RV — Revers / backhand — statut : spécifié
- **Geste** : comme le coup droit, côté opposé, face d'approche inversée (les deux faces sont actives).
- **Tests** : comme le coup droit, en miroir ; gaucher et droitier.

### VO — Volée CD/RV / volley — statut : spécifié
- **Contact** : avant le rebond, geste souvent court.
- La proximité du filet n'est **pas** exigée.

### DV — Demi-volée / half-volley — statut : spécifié
- **Contact** : juste après le rebond.

### SM — Smash / overhead smash — statut : spécifié
- **Conditions** : balle haute, tamis atteint au-dessus de la tête (ou à une hauteur adaptée), tête qui descend au contact, sortie réellement plongeante (lot B).
- **Négatifs** : geste sans balle ; poignet haut immobile ou rotation seule ; faux smash en échange sur une balle basse.
- Le saut et les pieds visibles ne sont pas exigés.

### SV — Service classique / overhead serve (lot B2) — statut : spécifié
- **Déroulé** : état prêt, puis lancer **virtuel** amorcé par la main libre (jamais le téléphone, jamais une balle réelle). La balle virtuelle part de cette main.
- **Frappe** : préparation, puis frappe de la main raquette **avant que la balle touche le sol** (ITF §16).
- Droitier : lancer gauche et frappe droite ; miroir pour un gaucher.
- **Le service immédiat actuel est conservé** (mode rapide, accessibilité).
- **Tests** : main libre seule ; pas de lancer ; lancer sans frappe ; frappe trop tôt ou trop tard ; double lancer ; annulation ou perte de suivi ; service rapide inchangé.

### SC — Service en cuillère / underarm serve (lot B2) — statut : spécifié
- **Geste** : lâcher virtuel bas, frappe souple par-dessous, avant le sol, bras **sous** l'épaule.
- On le distingue d'une remise basse en échange par le contexte et l'historique de la balle.
- Main libre hors champ : geste non vérifiable, sans fausse réussite.

### LO — Lob — statut : spécifié
- **Intention haute** : face ouverte et balayage ascendant. C'est un coup droit ou un revers. Trajectoire mesurée (lot B).

### TE — Frappe tendue, à plat / flat drive — statut : spécifié
- **Geste** : traversée horizontale, sortie basse, direction pilotable (lot B).

### SL / LI — Coupé, lifté / slice, topspin — statut : spécifié (lot C)
- **Coupé** : balayage descendant, face ouverte. **Lifté** : brossage ascendant.
- **Aucun effet n'est annoncé tant qu'il n'est pas simulé.**

### AM — Amorti / drop shot — statut : spécifié (lot C, avec la puissance)
- Balle courte, contrôle de la face et de la vitesse.

## Jalons

| Jalon | Contenu | Fiches concernées |
|---|---|---|
| A (0100-G, 0103-G) | contact tamis cohérent, temps de présentation commun, assistance discrète | CD, RV (VO et DV par la géométrie seule) |
| B (0100-G) | direction et élévation à vitesse fixe, à partir de la face et de la vitesse de tête au contact | TE, LO, SM |
| B2 (0102-G, à décider) | service gestuel et cuillère, lancer virtuel | SV, SC |
| C | puissance, effets | SL, LI, AM |

Références terminologiques (repères, pas mandat) :
- glossaire ITF/World Tennis : https://www.world.tennis/en/about-us/organisation/tennis-glossary/ ;
- règles ITF §16 : https://www.itftennis.com/media/7221/2024-rules-of-tennis-english.pdf#page=11.
