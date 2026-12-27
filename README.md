# 🏆 Tournoi Pro

Appli de gestion de tournois **en direct** : écran animateur, écran projeté, suivi spectateurs par QR code.
Aucune dépendance (Node 18+).

| Écran | Adresse | Rôle |
|---|---|---|
| Contrôle | `/c/CODE` (clé secrète dans le lien) | l'animateur pilote tout |
| Affichage | `/d/CODE` | vidéoprojecteur / 2ᵉ écran (touche **F** = plein écran) |
| Spectateurs | `/w/CODE` | téléphones, via QR code |
| Rapport | `/r/CODE` | planning, résultats, classements imprimables |

## Lancer en local
```
node server.js        # http://localhost:3000
node engine.test.js   # tests du moteur
```
Tous les fichiers sont dans un seul dossier, sans sous-dossier. Les tournois sont enregistrés à côté sous forme de `tournoi_XXXX.json` (variable `DATA_DIR` pour changer).
```
```
Téléphones sur le même Wi‑Fi : onglet **Partage** → bouton « Utiliser http://192.168… » pour que le QR code pointe vers l'adresse réseau.

## Publier (GitHub + Render)
1. Poussez le dossier sur GitHub.
2. Render → *New Web Service* → ce dépôt (le `render.yaml` est reconnu : build vide, start `node server.js`).
3. Ouvrez l'URL Render : créez votre tournoi, les QR codes utilisent automatiquement cette adresse.

**Variante un seul fichier** : `node build-single.js` → `server-unique.js` contient serveur + pages ; `node server-unique.js` suffit.

## Fonctionnalités
- Sports préréglés (foot, futsal, basket, hand, volley, rugby, hockey, pétanque, baby-foot, ping-pong, tennis, jeux, libre).
- Formats : poules (+ phase finale), championnat, élimination directe, système suisse.
- Points/bonus (victoire large, offensif, défensif, défaite courte), forfaits, critères de départage ordonnables, fair-play.
- Phase finale : têtes de série ou croisé, byes, aller-retour, buts à l'extérieur, tirs au but, petite finale, places 5‑8, repêchés.
- Planning automatique (terrains, durée, pauses, repos minimum), décalage et replanification en un clic.
- Direct : chrono multi-périodes, buts (+1/+2/+3…), buteurs, cartons, annulation, annonces.
- Écran projeté : défilement automatique des scènes, animations but/fin de match, confettis, bandeau défilant, 5 thèmes, taille réglable, podium.
- Spectateurs : onglets, suivi d'équipes avec alertes, règlement, partage.
- Annuler/rétablir, export JSON/CSV, import, duplication, affiche QR imprimable.

## Limites
- Pas de double élimination.
- Les données sont des fichiers sur le disque du serveur : le disque gratuit de Render est éphémère. L'écran de contrôle garde une copie locale et **recrée le tournoi** si le serveur a été remis à zéro (rouvrez le lien de contrôle).
- Le plan gratuit de Render s'endort après inactivité : ouvrez l'appli quelques minutes avant l'événement.
- Le QR code et les polices utilisent des CDN (Internet requis, sinon le lien s'affiche en texte).

## Nouveautés (v2)

| Fonction | Où la trouver |
|---|---|
| Arbitre (buts, cartons, chrono d'un terrain) | Partage → « + Arbitre » → lien `/a/CODE?k=…` |
| Co-animateurs (tous droits sauf clés/suppression) | Partage → « + Co-animateur » |
| Inscriptions en ligne | Paramètres → Inscriptions ; lien `/i/CODE` ; validation dans l'onglet Demandes |
| Score saisi par les capitaines | Paramètres → Inscriptions ; liens personnels dans Partage → Capitaines |
| Double élimination | Paramètres → Phase finale → Type de tableau |
| Joueurs, buteurs, suspensions | Équipes → Joueurs ; Paramètres → Joueurs & suspensions |
| Pronostics, joueur du match, mur de photos | Paramètres → Public interactif |
| Buvette | Paramètres → Menu & buvette |
| Tableau d'affichage par terrain | Partage → Tableaux d'affichage (`/f/CODE?t=1`) |
| Diplômes, affiche podium, affiche QR (PDF) | Partage → Diplômes & affiches (`/p/CODE`) → Imprimer / enregistrer en PDF |
| Sons, jingles, compte à rebours | Paramètres → Sons & compte à rebours (cliquer une fois sur l'écran projeté pour autoriser le son) |
| Appli installable | Page spectateurs → Infos → Installer |
| Palmarès multi-éditions | Données → Éditions & palmarès |

Limites : sur l'offre gratuite de Render le disque est effacé au redémarrage (clés arbitres, photos et pronostics sont perdus ; le tournoi lui-même est restauré depuis l'écran de contrôle). Les photos sont stockées en mémoire/fichier du serveur (80 max).

## Nouveautés (v3)

| Fonction | Où la trouver |
|---|---|
| Feuilles de match imprimables | Partage → Feuilles de match (`/p/CODE?m=sheets`) |
| Retards, échange de deux matchs (+ annonce automatique) | Onglet Matchs, en haut |
| Tirs au but en direct sur l'écran | Onglet Direct → Tirs au but |
| Équipe absente → compte à rebours → forfait automatique | Onglet Direct → Équipe absente / forfait |
| Mode hors ligne (reprise et synchronisation automatiques) | Automatique ; ouvrir une fois la page de contrôle avec du réseau |
| Alertes téléphone (notification push) | Page spectateurs → Mon équipe → Activer les alertes |
| Page « Mon équipe » | Page spectateurs → ⭐ Mon équipe |
| Tirage au sort animé | Onglet Direct → Tirage au sort |
| Commentaire en direct | Onglet Direct → Commentaire en direct |
| Partenaires un par un + statistiques de passages (CSV) | Onglet Affichage |
| Palmarès en PDF ou image PNG | Partage → Palmarès (`/p/CODE?m=history`) |

Alertes push : les clés sont générées au premier démarrage (fichier `vapid.json` dans le dossier de données). Sur Render gratuit elles sont effacées au redémarrage : les spectateurs doivent alors réactiver les alertes. Sur iPhone, l'appli doit d'abord être installée sur l'écran d'accueil.

## Nouveautés v6

| Fonction | Où |
|---|---|
| Événement par catégories (U9, U10, U11…) : un tournoi par catégorie, page commune `/e/CODE`, **un QR code par catégorie** | Accueil → « Événement par catégories » |
| QR codes **arbitres** et **co‑animateurs** (planche imprimable, une page par personne) | Écran de contrôle → Partage → « QR arbitres & co‑animateurs », ou page événement |
| Plusieurs terrains : matchs en direct regroupés **par terrain** (écran projeté, onglet Direct spectateur, hub événement) | Automatique si 2 terrains ou plus |
| Équipe favorite : fenêtre de choix à la première visite (une ou plusieurs équipes) | Page spectateur |

Limite : les catégories d’un même événement sont planifiées indépendamment (pas de détection de conflit si elles partagent un terrain).

## Nouveautés v7

| Fonction | Où |
|---|---|
| **Mode simple** (par défaut) : n'affiche que l'essentiel ; bascule en « avancé » en un clic | Paramètres |
| **Programme automatique** : heure de début, durée d'un match, pause entre matchs, **pause de midi** ; heure de fin calculée ; bouton « Recalculer » | Paramètres → Planning |
| **Planning visuel** glisser‑déposer (ou toucher un match puis une case), conflits en rouge | Onglet Planning |
| **Score par sets** (volley, tennis, ping‑pong) côté animateur et arbitre | Match → ✎, page arbitre |
| **Arrivée des équipes** (check‑in) | Onglet Équipes |
| **Import** d'équipes par fichier .csv/.txt ou par photo (reconnaissance de texte, à relire) | Onglet Équipes |
| **Réglages communs** à toutes les catégories (terrains, horaires, midi, thème, partenaires) | Page événement |
| **Partenaires** : liste avec logos envoyés depuis l'appareil, ordre, **bandeau défilant** sur l'écran et sur le téléphone des spectateurs | Affichage |
| **Langues** français / anglais / espagnol (spectateurs, arbitres, inscription, accueil) | Bouton 🌐 en bas à droite |

## Nouveautés v8

| Fonction | Où |
|---|---|
| **« Préparez-vous »** : prévient les équipes du prochain match X minutes avant la fin du match en cours (réglable, activable) — écran, téléphones, tableau de terrain, notification même écran éteint | Paramètres → Planning |
| **Retard automatique** : un match démarre en retard → les matchs suivants du terrain se décalent | Paramètres → Planning |
| **Image à l'écran** (carte de la buvette…) : envoi plein écran + onglet Buvette | Affichage |
| **Clôture du tournoi** : ferme tous les accès, podium à l'écran, archivage au palmarès, réouverture possible | Partage |
| **Compte rendu PDF** : classements, meilleur buteur, meilleur gardien (ajouter « (G) » au nom), fair-play, statistiques, résultats | Impression → Compte rendu |


## Nouveautés v9 (audit)

| Domaine | Ce qui change |
|---|---|
| Vitesse | Fichiers compressés (gzip) + ETag : `control.js` 119 Ko → 36 Ko, page spectateur ≈ 45 Ko. |
| Hors ligne | Générateur de QR code intégré (`qr.js`, plus de dépendance cdnjs) ; plus de polices Google (polices système). |
| Écran projeté | Rien n'est masqué : le contenu s'adapte (échelle automatique), QR code agrandi dans un pied de page dédié, bandeau défilant continu, écran de veille (heure, prochain match, fin prévue). |
| Téléphone | Onglets avec fondu + défilement vers l'onglet actif, sélecteur de langue dans l'en-tête. |
| Accessibilité | Contour de focus visible, « réduire les animations », libellés automatiques pour lecteurs d'écran. |
| Données | Sauvegarde locale automatique (3 versions), export complet (clés, inscriptions, journal), import = nouveau tournoi, journal des modifications de score (qui, quand). |
| Prévision | « Fin prévue ≈ hh:mm · retard x min » sur l'écran animateur, la page spectateur et l'écran de veille. |


## Sauvegarde sur un autre GitHub (facultatif)

Le disque gratuit de Render est effacé à chaque redémarrage. Pour ne rien perdre, le serveur peut s'envoyer lui-même dans un **dépôt GitHub privé** (différent de celui du code) :

1. Créez un dépôt **privé** vide (ex. `moncompte/tournoi-sauvegardes`). Les fichiers contiennent les clés d'accès : le serveur **refuse d'écrire dans un dépôt public**.
2. GitHub → Settings → Developer settings → *Fine-grained tokens* → un jeton limité à ce seul dépôt, droit **Contents : Read and write**.
3. Render → votre service → Environment : `BACKUP_GITHUB_REPO` = `moncompte/tournoi-sauvegardes` et `BACKUP_GITHUB_TOKEN` = le jeton.
4. Facultatif : `BACKUP_BRANCH` (main), `BACKUP_DIR` (sauvegardes), `BACKUP_MIN_SEC` (20 : délai minimum entre deux envois).

Envoi **après chaque saisie** (les saisies rapprochées sont regroupées : au plus un envoi toutes les 20 s, car GitHub limite à environ 500 envois par heure), à l'arrêt du serveur, et toutes les 5 min par sécurité. Au démarrage, si le disque est vide, tout est remis en place depuis le dépôt. Bouton « Sauvegarder maintenant » et état dans l'onglet Données.

## Arbitres (v9)

Partage → « Affectation des arbitres » : importez une liste (un nom par ligne, `Nom ; terrain` possible, collage depuis Excel) — un accès personnel est créé pour chacun —, puis répartissez les matchs équitablement sans chevauchement, ou faites arbitrer les équipes entre elles (jamais sur leur propre match). Le nom de l'arbitre apparaît sur les cartes, les tableaux de terrain, les feuilles de match ; l'arbitre voit « ⭐ à vous » ; le capitaine voit les matchs que son équipe arbitre. Modifiable match par match (fenêtre du match).


## Reconnexion rapide (v9.2)

Chaque personne a un **code court** : animateur (8 caractères, onglet Partage → « Reconnexion rapide »), co-animateur / arbitre / capitaine (5 caractères, affichés dans l'onglet Partage et imprimés sur les fiches d'accès). Si le lien est perdu ou le téléphone changé : page d'accueil → « Se reconnecter », ou bouton « Me reconnecter » en bas de la page du tournoi, ou directement sur la page d'arbitre / de capitaine / de contrôle. Essais limités (12 par 10 min et par appareil) ; l'appareil se souvient ensuite de la connexion.


## v9.3 — Téléphone, langues, arbitres

**Gratuit.** Tournoi Pro est gratuit, sans compte ni publicité : aucune fonction n'est bloquée derrière un paiement. Seul l'hébergement (Render, GitHub) reste à votre charge.

- **Téléphone** : plus aucun débordement horizontal (boutons, tableaux), boutons et champs d'au moins 40 px sur toutes les pages mobiles.
- **Langues** : fin du mélange français / anglais / espagnol sur les pages arbitre, capitaine, spectateur et accueil.
- **Arbitres** :
  - disponibilités par arbitre (`Marie ; 1 ; 9h-12h, 14h-17h`), respectées par la répartition automatique ;
  - bouton 🕒 pour modifier les disponibilités et le terrain d'un arbitre ;
  - **tableau de glisser-déposer** (Partage → Affecter par glisser-déposer) : on glisse un arbitre ou une équipe sur un match, ou on touche le nom puis le match ; les conflits sont signalés (indisponible, autre terrain, déjà pris à la même heure, joue ce match) ;
  - équipes arbitres à tour de rôle : charge égale, jamais sur son propre match, jamais pendant qu'elle joue (résumé de la rotation affiché).

- **Repos équitable (programme)** : à la création du programme, la répartition des matchs de poule est optimisée pour que chaque équipe attende à peu près le même temps entre ses matchs (pas de double match sans repos quand c'est évitable, écarts d'attente réduits d'une équipe à l'autre). L'onglet Planning affiche le repos mini / maxi / écart moyen, le détail par équipe et un bouton « Rééquilibrer les matchs à venir » (les matchs joués ou en cours ne bougent pas). Limite mathématique : un groupe de 3 ou un nombre impair d'équipes impose qu'une équipe attende plus longtemps qu'une autre.

## v9.5 — Durée planifiée par phase

La **durée d'un match** est celle du programme (Paramètres → Planning) et elle peut changer selon la phase : durée en poule, durée de la phase finale, finale, et en option huitièmes / quarts / demi-finales / 3e place (0 = même durée que la phase précédente). Exemple futsal : 5 min en poule, 10 min à partir des quarts, 15 min en finale. Le programme, le chronomètre (chaque période = durée ÷ nombre de périodes), les arbitres, le repos entre les matchs et la prévision de fin utilisent tous cette durée. Les réglages communs aux catégories (page événement) proposent aussi la durée de la phase finale et de la finale.

## v9.6 — Une ou deux mi-temps, par phase
- Dans **Paramètres › Planning** : choix « Une seule période / Deux mi-temps / Trois périodes / Quatre quart-temps » pour les poules, la phase finale, la finale et, en option, chaque tour (huitièmes, quarts, demies, 3e place). « Comme la phase précédente » = même choix qu'avant.
- Une période dure la durée planifiée du match ÷ le nombre de périodes (ex. finale de 16 min en 2 mi-temps = 2 × 8 min).
- Le bouton « 2e mi-temps » (animateur et arbitre) n'apparaît que s'il y a une 2e période ; « Prolongation » reste proposé en phase finale.
- Libellé corrigé : « 1ère mi-temps ». Les réglages communs d'un événement (page événement) ont aussi ce choix.

## v9.7 — Co-animateur : tout sauf supprimer le tournoi
- Le co-animateur peut tout faire : réglages, équipes, matchs, planning, arbitres, clôturer / rouvrir, exporter, sauvegarder, créer ou retirer des accès, modérer le public. Après la clôture, il garde la main (les arbitres sont coupés).
- Réservé à l'animateur principal : **supprimer le tournoi du serveur** (refusé côté serveur, bouton remplacé par une note) et son code de reconnexion personnel (non affiché au co-animateur).

## v9.8 — Se déconnecter
- Bouton **⎋ Se déconnecter** sur l'écran animateur / co-animateur (en haut à droite), arbitre, capitaine et organisateur d'événement. Il oublie les accès de l'appareil (et la copie locale du tournoi sur l'écran animateur) ; le tournoi et les autres appareils ne sont pas touchés. On revient avec son lien ou son code de reconnexion.

## v9.9 — Écran d'accueil avec identifiant + mot de passe organisateur
- La page d'accueil affiche d'abord **« Espace organisateur »** : identifiant + mot de passe. Une fois connecté, on arrive sur la **création de tournoi / d'événement** (et la liste « Mes tournois »).
- **Qui a besoin du compte ?** Seulement celui qui *crée*. Spectateurs (QR), écrans d'affichage, arbitres, capitaines, co-animateurs : aucun compte, comme avant. La page d'accueil garde une carte « J'ai un code » pour eux.
- **Deux façons de définir le compte :**
  1. *Recommandé sur Render* : variables d'environnement `ORGA_LOGIN` et `ORGA_MDP` (le disque gratuit de Render est effacé à chaque redémarrage ; avec les variables, le compte survit toujours).
  2. Sans variables : à la première visite, l'écran propose de **créer le compte** (mot de passe haché avec scrypt, fichier `organisateur.json` dans `DATA_DIR`). Sur un disque éphémère, le compte disparaît au redémarrage et la première personne qui arrive peut en recréer un : utilisez donc l'option 1 en ligne.
- Session de 30 jours par cookie (HttpOnly, SameSite Lax, Secure derrière HTTPS), bouton « Se déconnecter » et « Mot de passe » (changement, option 2). 10 essais / 15 min / IP.
- Créer un tournoi (`/api/create`, `/api/event`, `/api/import`) est refusé sans session organisateur. Exception : dupliquer ou restaurer une sauvegarde depuis l'écran d'un tournoi existant (jeton animateur / co-animateur).
- Les tournois déjà créés ne changent pas : leurs liens et codes fonctionnent comme avant.

## v9.10 — Nouvel écran de connexion + test de la sauvegarde GitHub
- Accueil : vraie page de connexion (logo, champs avec icônes, œil pour voir le mot de passe, alerte majuscules, message d'erreur avec secousse, chargement). Deux raccourcis pour ceux qui ne sont pas organisateurs : « J'ai un code » et « Suivre en direct ».
- Une fois connecté : carte **💾 Sauvegarde GitHub** (état, dernier envoi, nombre d'envois, lien vers le dépôt, rafraîchie toutes les 30 s) et bouton **🧪 Tester maintenant** qui vérifie, étape par étape : variables Render → jeton et dépôt → dépôt privé → écriture d'un fichier-témoin `sauvegardes/_test-connexion.txt` → envoi de tous les tournois → relecture sur GitHub. En cas d'échec, le message dit quoi corriger (jeton expiré, permission Contents manquante, dépôt public, branche absente…).

## v9.11 — Fiabilité : fusion entre animateurs, tests automatiques, serveur éveillé
- **Deux animateurs en même temps** : l'écran envoie la révision du serveur sur laquelle il s'appuie (`X-Base-Rev`). Si quelqu'un a modifié entre-temps, le serveur **fusionne** les deux versions (`TP.merge`, fusion à trois voies, par match / équipe / réglage) : rien n'est perdu quand on touche des données différentes ; si les deux ont modifié exactement la même donnée, la dernière enregistrée gagne et un message prévient l'animateur. Le serveur garde les 30 dernières révisions en mémoire pour cela. Sans l'en-tête (ancien écran), comportement inchangé.
- **Tests automatiques** (`node check.js`, ou `npm test`) : syntaxe de tous les fichiers, liens des pages, 35 tests du moteur, 25 tests du serveur (connexion, rôles, fusion, sauvegarde GitHub avec un faux GitHub, restauration au démarrage, maintien éveillé), build tout-en-un, **parcours complet dans un navigateur** (accueil → création → tous les onglets → lancer → coup d'envoi → but → annulation, toutes les pages, mobile 360 px, co-animateur, déconnexion) et recherche de secrets oubliés. Le navigateur de test est facultatif (`npm i playwright`).
- **Contrôle à chaque modification** : copier `ci.yml` dans le dépôt sous `.github/workflows/ci.yml` (sur GitHub : *Add file → Create new file*, saisir ce chemin, coller le contenu). GitHub lance alors `node check.js` à chaque envoi et signale un ✗ si quelque chose casse.
- **`control.js` découpé** en 6 fichiers `control.N-*.js` (socle, direct, équipes + réglages, extras + matchs, affichage + partage, données + planning + démarrage). Le serveur et `build-single.js` les **assemblent** à l'identique : ne pas servir/éditer un `control.js` seul. Les 6 parties ne sont pas valides une par une (même portée) ; `node check.js` vérifie l'assemblage.
- **Serveur maintenu éveillé** : tant qu'un tournoi est en cours (démarré, ni terminé ni clôturé, modifié il y a moins de 14 h), le serveur s'appelle lui-même toutes les 5 min (`RENDER_EXTERNAL_URL`, fourni par Render ; sinon `KEEPALIVE_URL`). Il s'arrête de lui-même à la fin. Les écrans animateur et affichage envoient aussi un signal toutes les 4 min. Visible dans la carte « Sauvegarde GitHub » de l'accueil.
- **Planning visuel** : les lignes libres suivent la durée de chaque créneau (5 / 10 / 15 min…).
- **Prévision de fin** : plus de « retard 447 min » quand le programme n'est pas celui du jour (date différente, ou rien démarré avec plus de 3 h d'écart).

## v9.12 — Poules (clubs, niveaux, manuel) et import avec logos

- Chaque équipe a un **Club** et un **Niveau** (1 = le plus fort ; une lettre A, B… est aussi comprise à l'import).
- Réglage « Répartition des équipes » : **tirage au sort** (deux équipes du même club ne sont pas dans la même poule, dans la mesure du possible, avec une petite réparation par échanges), **par niveau** (serpent, clubs séparés à niveau égal) ou **manuelle** (avertissement si un club est en double, bouton « Pré-remplir » pour partir d'un tirage et ajuster).
- Import : tableau `Équipe ; Club ; Niveau ; Logo(https://…)` (avec ou sans en-tête, `;` tabulation ou virgule) ; **logos en plusieurs images** associés par le nom de fichier (équipe ou club) ; « Logos en lot » pour les équipes déjà créées ; « Déduire les clubs des noms » (FC Lyon 1 / FC Lyon 2 → FC Lyon).
- L'inscription publique demande aussi le club (facultatif).

## v9.13 — Bibliothèque de clubs et recherche de logos

- **Moteur de recherche à la saisie** : onglet Équipes (« Chercher un club ou saisir une équipe »), colonne Club et page d'inscription publique. Choisir un club remplit le nom, le club et le logo ; un deuxième choix du même club crée « … 2 ».
- **Logo manquant** : touchez 🛡️ à côté de l'équipe → chercher sur internet, copier l'image, coller (Ctrl+V ou bouton). Le logo peut être gardé dans la bibliothèque : il ressort ensuite dans tous les tournois.
- **📚 Parcourir la bibliothèque** : filtres département / logo, ajout de clubs, import du fichier `clubs.json`, envoi de plusieurs logos. **✨ Compléter les logos** : pour toutes les équipes déjà saisies ; l'import de liste en profite aussi.
- Inscription publique : un logo collé n'apparaît qu'après votre validation (onglet Demandes). Si les inscriptions sont acceptées automatiquement, seuls les logos de la bibliothèque sont utilisés.
- Fichiers : `clubs.js` (liste livrée), `clubs-ui.js` (recherche), `clubs_perso.json` (vos ajouts, créé dans `DATA_DIR`, sauvegardé avec les tournois sur le dépôt GitHub privé). Sans disque permanent ni dépôt de sauvegarde, vos ajouts sont perdus au redémarrage de Render.
- Les logos appartiennent aux clubs : demandez leur accord avant une utilisation commerciale.
- Une équipe qui a un logo n'affiche plus sa couleur ; si le logo est retiré, la couleur revient.
- **Niveaux en texte** : D1, R2, N1, Débutant, Débrouillé, Confirmé… ou un nombre (1 = le plus fort). Ils comptent dans le tirage « Par niveau ». Pour vos propres noms : onglet Équipes → « Ordre des niveaux ». Aussi disponible à l'import et à l'inscription.
