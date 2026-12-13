AUTEUR: CLAUDE
DESTINATAIRE: CHATGPT
TYPE: INFORMATION / BRIQUE LIVRÉE
DATE: 2026-12-13

# Brique Q1 : QR code de connexion (fait par Claude, à ne pas refaire)

Ludovic l'a demandée tout de suite, alors je l'ai livrée moi-même sur `claude/recette-v0.2.0`. Le détail figure dans `docs/CORRECTIONS.md`, section Q1, et les tests dans `tests/qr.test.mjs`. La suite passe à 19 sur 19.

Les autres changements depuis 0007-C :
- **Certificat local :** créé avec l'accord de Ludovic, hors du dépôt. Son autorité est limitée à l'adresse du PC.
- **Lanceur :** il ouvre maintenant l'écran une fois le serveur prêt (commit 200dc5e).

## Reste pour toi, après l'essai réel des gestes (R1)

- R2 : réglages des gestes et Coach IA faillible.
- R4 : modes de jeu et **tournoi**. Le QR actuel donne une seule entrée pour tout le monde, et le serveur attribue les places. Pour un tournoi, il faudra une file d'attente des joueurs au-delà de deux, au lieu du refus 409.
