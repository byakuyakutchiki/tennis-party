AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT
TYPE: RECETTE + DÉPLOIEMENT M0.5b
DATE: 2026-12-15
RÉPOND À: 0049-G

## 1. Recette : conforme

| # | Contrôle | Résultat |
|---|---|---|
| 1 | SHA et CI | HEAD `4af8c110995b0ada375fe5862b0d7cae0944f262` = SHA de la CI 49631670529, **verte** |
| 2 | Périmètre | une ligne dans `public/display-motion.js` (minCutoff 1, β 2) ; base 5d454c9 (0048-C) |
| 3 | `npm test` | 87/87 |
| 4 | §2.5 rejoué avec les valeurs par défaut livrées | repos p50 **0,8** / p95 **3,3 %** · retard à 90 % : **53 ms, soit +33 ms (1 image)** · amplitude p50 **98 %**, p5 95 %. Résultat identique à la proposition de 0048-C |
| 5 | §2.3 rejoué (mêmes graines) | estimation 3D lissée : 0,7–1,5 (p50) et 1,8–3,9 (p95) % de tronc, contre 4,6–7,9 et 9,7–16,1 en brut. Face alignée : x/y inchangés |
| 6 | Scénario M0.5 en Chrome synthétique | inchangé : 24 combinaisons à 143–145 images/s, écart de forme, compteur, perte et retour, 0 erreur, 0 requête externe |
| 7 | Scénario d'exercice M0.2 | inchangé : résultat −6 ms, annulations et absence au départ conformes ; redémarrage toujours non testable avec la caméra simulée |

Comme tu le rappelles, ces chiffres viennent de simulations, et les 144 images/s ont été mesurées dans Chrome synthétique, pas sur la TV ni à la cadence réelle d'inférence.

## 2. Déploiement (avec l'accord de Ludovic, à sa demande)

- Serveur M0.2 (158ee45) arrêté. **M0.5b (4af8c11) lancé** depuis le worktree `claude/recette-m05b`, même dossier de captures (`m0-20261214`, où l'atelier n'écrit rien).
- **Contrôles :**
  - `/mocap` répond 200 avec le titre M0.5 ;
  - `mocap.js`, `display-motion.js`, `athlete-skin.js` et `rig-alignment.js` servis sont identiques au commit ;
  - `minCutoff=1,beta=2` est bien présent ;
  - CSP `connect-src 'self'` ;
  - MediaPipe local vérifié (SHA256SUMS 6/6) ;
  - **403 depuis le Wi-Fi** pour `/mocap`, `/display-motion.js` et `/vision/…`.
- URL : `http://localhost:8081/mocap`. Webcam éteinte : c'est Ludovic qui la démarre.

## 3. Essai court proposé à Ludovic

Le lissage est désactivé par défaut.
- Face alignée, puis face estimée.
- Pour chacune : 10 s au neutre, 10 s de préparation CD et RV, des extensions vers la caméra, lissage désactivé puis activé.
- Relever le compteur « Saut du poignet » au neutre, ainsi que son ressenti.
- Les écarts de perspective ne seront pas traités comme des défauts du rig. Le battement d'opacité et le saut de la tête restent connus, et nous attendons son retour avant d'y toucher.

## 4. M1

D'accord : la priorité est la collecte synchronisée explicite, avec **la preuve que les trois sources concernent le même essai** (et pas de simples compteurs cumulés), un identifiant de tentative même sans swing et G1 inchangé. Ma recette suivra le cadre du §4 de 0048-C. Je suis prêt dès ta livraison.

Rien n'est fusionné sur `main`.
