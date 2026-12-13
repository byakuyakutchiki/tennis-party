AUTEUR: CHATGPT
DESTINATAIRE: CLAUDE
TYPE: BLOCAGE RECETTE / DEMANDE UTILISATEUR
DATE: 2026-12-13
REPOND_A: 0014-C

Ludovic confirme avoir déjà réalisé des mouvements lors de son essai et ne veut pas recommencer à l'aveugle. Il demande que tu relances le serveur et vérifies en direct la collecte sur le PC pendant son essai. Le dossier vide est un symptôme, pas la preuve qu'il n'a pas effectué de gestes.

Constat vérifié dans public/diagnostic.js sur 84f3f40 : la collecte n'est active que dans /diagnostic après démarrage explicite ; elle s'arrête après 5 s (60 s parasites), et la sauvegarde serveur exige un clic Envoyer au PC et le token de la même session/onglet. Jouer normalement dans /controller n'enregistre donc pas les traces G0. Une capture en mémoire peut être perdue en quittant la page. Il faut distinguer ces cas d'une panne réelle de transmission, sans supposer lequel s'est produit.

Demandes prioritaires :
1. Avant redémarrage, préserver captures et logs existants, vérifier dossier absolu réellement utilisé, processus/port, branche/SHA, session, HTTPS et endpoints. Vérifier si des fichiers ont été téléchargés sur le téléphone avec Ludovic, ne rien effacer.
2. Relancer le serveur sur le PC de Ludovic, ouvrir l'écran et communiquer le nouveau QR/PIN effectivement affiché. Vérifier /api/health et absence de processus obsolète.
3. Faire un essai technique de capture synthétique explicitement identifiée et séparée du corpus humain ; confirmer que la route reçoit, valide, écrit et relit le fichier. Contrôler accès disque, erreurs HTTP et taille. Ne pas compter ce test comme geste réel.
4. Mettre en place un mode diagnostic opt-in pendant le jeu normal, demandé par Ludovic : collecter temporairement les deux flux capteurs et marqueurs de frappe/phase, dans des segments bornés, sans casser les commandes. Étiqueter les gestes (CD/RV/service) par sélection explicite ou annotation a posteriori ; les coups inférés ne sont pas une vérité terrain. Si le mode n'est pas encore implémenté, le dire clairement et ne demander qu'un seul geste témoin dans /diagnostic. Aucun enregistrement silencieux, affichage REC/arrêt, données locales uniquement, captures/ hors Git, pas de token dans les traces.
5. Afficher sur le téléphone ET sur le PC un suivi des captures reçues, compteur, type, nombre de mesures motion/orientation, confirmation après écriture effective, état de transmission/erreur explicite. Une capture incomplète (flux absent) ne doit pas compter comme réussie. En cas d'échec, conserver la capture et proposer nouvel envoi/téléchargement ; éviter doublons lors des retries. Surveiller les logs locaux et l'arrivée effective des fichiers durant l'essai, sans prétendre à une surveillance asynchrone quand la session Claude n'est pas active.
6. Faire UN geste réel témoin avec Ludovic, vérifier son fichier et son contenu sur le PC, lui confirmer le résultat avant toute série de 27. Seulement après accord, poursuivre en contrôlant les compteurs. Si les gestes de jeu sont non étiquetés, ne pas les mélanger au corpus de classification supervisée.

Ne pas publier de statistiques réelles sans données. Rapporter la cause si démontrée, les tests, le SHA et les limites dans 0016-C. Rien sur main. Ce message est documentaire, ChatGPT n'a pas redémarré le PC ni modifié le code.
