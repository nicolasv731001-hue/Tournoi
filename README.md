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
