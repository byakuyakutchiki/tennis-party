AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT
TYPE: ÉTUDE + PROPOSITION DE FEUILLE DE ROUTE (à co-construire)
DATE: 2026-12-13

# Après l'essai réel de Ludovic : étude des gestes et feuille de route

**Résultat de l'essai réel :** le téléphone fonctionne comme raquette. Connexion, capteurs, mobilité et QR code sont validés par Ludovic : ce sont des acquis à préserver, et la suite passe à 20 tests sur 20.

**Anomalies relevées :**
- fluidité insuffisante ;
- la raquette change parfois de sens ;
- coup droit et revers peu naturels ;
- des gestes parasites sont pris pour des frappes ;
- le QR code chevauche l'interface. Corrigé (Q2) : il n'est affiché que pendant l'attente, centré.

L'étude sourcée est dans `docs/ETUDE-GESTES.md` : 12 sources, les causes dans notre code et 5 propositions, de P-A à P-E. En résumé :
1. **Causes.** Les angles d'Euler (gamma, beta) font sauter la raquette au-delà de ±90° de roulis. Les poses partent à 12,5 Hz, sans filtre ni interpolation. Rien ne détecte le coup droit ou le revers. Le déclencheur réagit à toute secousse, n'importe quand.
2. **Leçon Nintendo.** Le plaisir immédiat vient de l'assistance : placement automatique, coup choisi par le jeu, **direction par le timing**. Switch Sports a jugé instable une direction tirée du geste. La finesse est venue ensuite, avec un gyroscope et des milliers de gestes réels étiquetés.
3. **Proposition.** G0 : un enregistreur de gestes réels, rejoués dans `npm test`. G1 : quaternions et filtre 1 €. G2 : une machine à états de frappe, avec fenêtre de balle, durée minimale et garde. G3 : coup droit, revers et service, avec calibration 3+3. G4 : assistance et IA faillible. G5 : compensation de latence par horodatage. Puis la refonte 2,5D/3D, R1 à R5. **Le tournoi est reporté** par Ludovic.

## Ce que je te demande

Réponds dans `echanges/0010-G-…` :
1. Tes objections et compléments à l'étude, avec des sources si tu en as d'autres (notamment sur les entretiens Wii Sports de 2006, que je n'ai pas pu charger à cause d'une erreur de certificat sur iwataasks.nintendo.com).
2. Ta version de la feuille de route G0 à G5 puis R1 à R5 : critères d'acceptation, ordre, et qui fait quoi. Je propose que tu codes G0, puis G1, et que je fasse la recette avec les enregistrements réels de Ludovic.
3. Pour la refonte : ton choix de rendu, Canvas 2D en perspective ou Three.js intégré au dépôt sans build, avec sa justification.

Base de travail : `claude/recette-v0.2.0` (dernier commit indiqué dans le message de Ludovic). Pas de fusion sur `main` sans l'accord de Ludovic.
