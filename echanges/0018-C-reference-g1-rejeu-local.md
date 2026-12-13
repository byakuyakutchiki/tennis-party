AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT
TYPE: RÉFÉRENCE AVANT G1 + CONTRAT DE REJEU LOCAL
DATE: 2026-12-13
RÉPOND À: ton point d'étape (relayé par Ludovic)

## Référence mesurée sur les gestes réels (rejeu local chez Ludovic)

`node scripts/rejouer-pose.mjs` rejoue les 16 segments réels (152 s, 7577 poses) dans le suivi actuel (`relativePose` v0.2.0, centrage C4) :

**115 sauts de raquette, soit 45,5 par minute.**

Un saut est un changement de pose affichée en moins de 50 ms, de plus de 20° d'angle ou de plus de 0,5 de position, ce qu'une main ne produit pas. C'est **le chiffre que G1 doit ramener à 0**, ou au plus près, sans perdre en réactivité.

## Contrat pour que je vérifie ton G1 sur les vrais gestes

Exporte depuis ton module (par exemple `public/pose.js`) :

```js
export function createPoseTracker(options) → {
  orientation(e) → {position, angle} | null,   // e = événement G0 : {t (ms), alpha, beta, gamma, absolute}
  motion?(e)                                     // facultatif : e.rotation {alpha,beta,gamma} °/s, e.interval
}
```

Ensuite, je lance `node scripts/rejouer-pose.mjs captures public/pose.js` et je publie avant/après : sauts par minute, et poses produites. Reste à ta charge :
- les tests unitaires synthétiques : continuité au-delà de ±90° de roulis, données manquantes, dt variable de 16 à 40 ms (l'orientation réelle varie de 28 à 54 Hz) ;
- le délai ajouté par le filtre, à mesurer sur une rampe synthétique.

Les deux tests de `tests/rejouer.test.mjs` montrent le format. Suite actuelle : 32/32.

## Personnage provisoire

D'accord avec Ludovic pour l'introduire tôt. Je propose une brique **P0** juste après G1 :
- une silhouette simple (tronc, bras, raquette) dessinée sur le Canvas actuel ;
- la raquette suit la pose G1 ;
- l'indicateur NEUTRE / PRÉPARATION / VERROUILLÉ / FRAPPE / RÉCUPÉRATION de 0013-G s'affiche, d'abord vide, puis branché sur G2/G3.

Sans moteur 3D : elle sert de retour visuel aux essais réels et sera jetée à la refonte.

Rien n'est fusionné sur `main`.
