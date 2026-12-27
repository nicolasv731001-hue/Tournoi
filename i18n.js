/* Tournoi Pro — traduction de l'interface (FR / EN / ES). Les textes absents du dictionnaire restent en français. */
(function () {
  'use strict';
  const L = { fr: 'Français', en: 'English', es: 'Español' };
  const D = {
    en: {
      'ℹ️ Infos': 'ℹ️ Info', 'Accueil': 'Home', 'Direct': 'Live', 'Classements': 'Standings', 'Planning': 'Schedule', 'Tableau': 'Bracket', 'Buteurs': 'Scorers', 'Pronos': 'Predictions', 'Joueur du match': 'Player of the match', 'Photos': 'Photos', 'Buvette': 'Food & drinks', 'Stats': 'Stats', 'Infos': 'Info', 'Mon équipe': 'My team', 'Équipes': 'Teams', 'Palmarès': 'Hall of fame',
      'En direct': 'Live', 'À suivre': 'Coming up', 'Prochain match': 'Next match', 'Derniers résultats': 'Latest results', 'Mes équipes': 'My teams', 'En direct de la salle': 'Live from the venue', 'Meilleurs marqueurs': 'Top scorers', 'Ses matchs': 'Its matches', 'Statistiques': 'Statistics', 'Suivre mon équipe': 'Follow my team', 'Rien pour le moment.': 'Nothing for now.',
      'En cours': 'In progress', 'À venir': 'Upcoming', 'Terminé': 'Finished', 'Forfait': 'Forfeit', 'Terrain': 'Field', 'À déterminer': 'To be determined', 'Grande finale': 'Grand final', 'Finale': 'Final', 'Petite finale': 'Third-place match', 'Demi-finale': 'Semi-final', 'Demi-finales': 'Semi-finals', 'Quart de finale': 'Quarter-final', 'Quarts de finale': 'Quarter-finals', 'Phase de poules': 'Group stage', 'Phase finale': 'Knockout stage', 'Préparation': 'Setup', 'Système suisse': 'Swiss system', 'Tableau principal': 'Main bracket', 'Tableau des perdants': 'Losers bracket', 'Départage': 'Tiebreak',
      'Poule': 'Group', 'Pts': 'Pts', 'J': 'P', 'V': 'W', 'N': 'D', 'D': 'L', 'Diff': 'GD', 'Équipe': 'Team', 'Nom': 'Name',
      'Ne plus suivre': 'Unfollow', 'Ne plus rien suivre': 'Unfollow all', 'Valider': 'Confirm', 'Plus tard': 'Later', 'Quelle est votre équipe ?': 'Which team is yours?', 'Choisissez une ou plusieurs équipes : vous serez prévenu de leurs buts et de leurs matchs.': 'Pick one or more teams: you will be notified of their goals and matches.',
      'Alertes activées 🔔': 'Alerts on 🔔', 'Lien copié': 'Link copied', 'Envoi…': 'Sending…', 'Erreur': 'Error', 'Vote enregistré ⭐': 'Vote saved ⭐',
      'Suivez le tournoi en direct sur votre téléphone': 'Follow the tournament live on your phone', 'Scannez pour suivre les résultats en direct': 'Scan to follow live results',
      'Je suis spectateur': 'I am a spectator', 'Suivre en direct': 'Follow live', 'Créer le tournoi →': 'Create the tournament →', 'Créer l’événement →': 'Create the event →', 'Mes tournois': 'My tournaments', 'Nom du tournoi': 'Tournament name', 'Sport': 'Sport', 'Format': 'Format',
      'Événement par catégories (U9, U10, U11…)': 'Multi-category event (U9, U10, U11…)', 'Un tournoi par catégorie, une page commune et un QR code pour chaque catégorie.': 'One tournament per category, one shared page and a QR code for each category.',
      'Catégories': 'Categories', 'Suivre': 'Follow', '📝 Inscrire une équipe': '📝 Register a team', 'À suivre ': 'Coming up',
      'Arbitre': 'Referee', 'Co‑animateur': 'Co-organizer', 'Aucun match à arbitrer pour le moment.': 'No match to referee at the moment.', '▶ Coup d’envoi': '▶ Kick-off', '⏹ Fin du match': '⏹ End of match', '⏸ Pause': '⏸ Pause', '▶ Reprise': '▶ Resume', '⏭ Période': '⏭ Next period', 'Score par sets': 'Score by sets', '✔ Enregistrer les sets': '✔ Save sets',
      'Inscription': 'Registration', 'Inscriptions': 'Registration', 'Nom de l’équipe': 'Team name', 'Envoyer': 'Send', 'Pronostics': 'Predictions', 'Photos du tournoi': 'Tournament photos',
      'Rien à afficher pour l’instant': 'Nothing to show yet', 'Nos partenaires': 'Our partners', 'Bienvenue': 'Welcome', 'Mode simple': 'Simple mode',
      'Personnel — ne pas diffuser': 'Staff only — do not share', 'Rechercher une équipe…': 'Search for a team…', 'Code du tournoi (ex : k7m2qa)': 'Tournament code (e.g. k7m2qa)', 'Choisissez un pseudo': 'Choose a nickname', 'Retour': 'Back', 'Chargement…': 'Loading…', 'Connexion…': 'Connecting…', 'Événement introuvable.': 'Event not found.', 'Tournoi introuvable': 'Tournament not found',
      'Mon événement': 'My event', 'Matchs': 'Matches', 'Match': 'Match', 'Journée': 'Round', 'Tour': 'Round', 'Buts': 'Goals', 'Cartons': 'Cards', 'Fair-play': 'Fair play', 'Aucun conflit': 'No conflicts', 'Réglages communs': 'Shared settings',
      /* bibliothèque de clubs */
      "Niveau (facultatif)": "Level (optional)",
      "🔎 Chercher mon club ou saisir un nom": "🔎 Search my club or type a name",
      "Logo (facultatif)": "Logo (optional)",
      "Pas encore de logo": "No logo yet",
      "🔎 Chercher le logo sur internet": "🔎 Search the logo online",
      "📋 Coller le logo": "📋 Paste the logo",
      "🖼 Fichier": "🖼 File",
      "Sur l’image trouvée : « Copier l’image », puis revenez ici et collez (Ctrl+V ou le bouton).": "On the image: “Copy image”, then come back here and paste (Ctrl+V or the button).",
      /* v9.3 */
      "Club (facultatif)": "Club (optional)",
      "Club": "Club",
      "Niveau": "Level",
      "Importer une liste d’équipes (coller, fichier, photo, logos)": "Import a team list (paste, file, photo, logos)",
      "🖼 Logos (plusieurs images)": "🖼 Logos (several images)",
      "🏷 Déduire les clubs des noms": "🏷 Guess clubs from names",
      "🖼 Logos en lot": "🖼 Bulk logos",
      "Effacer les niveaux": "Clear levels",
      "🎲 Tirer les niveaux au sort": "🎲 Draw levels randomly",
      "Tirage au sort (clubs séparés)": "Random draw (clubs kept apart)",
      "Par niveau (serpent)": "By level (snake)",
      "Ne pas mettre deux équipes du même club dans la même poule": "Never put two teams of the same club in the same group",
      "✋ Poules à la main": "✋ Manual groups",
      "Pré-remplir": "Pre-fill",
      "Pré-remplir au hasard (clubs séparés)": "Pre-fill randomly (clubs apart)",
      "Pré-remplir par niveau (serpent)": "Pre-fill by level (snake)",
      "✓ Aucun club en double dans une poule.": "✓ No club appears twice in a group.",
      "Votre identifiant": "Your username",
      "Votre mot de passe": "Your password",
      "Au moins 8 caractères": "At least 8 characters",
      "Retapez le mot de passe": "Retype the password",
      "⇪ Verrouillage majuscules activé": "⇪ Caps Lock is on",
      "Vous n’êtes pas l’organisateur ?": "Not the organizer?",
      "🔑 J’ai un code": "🔑 I have a code",
      "arbitre, capitaine, co-animateur": "referee, captain, co-organizer",
      "📱 Suivre en direct": "📱 Follow live",
      "résultats et classements": "results and standings",
      "🎛️ Écran animateur": "🎛️ Organizer screen",
      "📺 Affichage projeté": "📺 Projected display",
      "📱 Spectateurs par QR code": "📱 Spectators by QR code",
      "Créer votre compte organisateur": "Create your organizer account",
      "Première utilisation : choisissez un identifiant et un mot de passe (8 caractères minimum).": "First use: choose a username and a password (8 characters minimum).",
      "💾 Sauvegarde GitHub": "💾 GitHub backup",
      "🧪 Tester maintenant": "🧪 Test now",
      "Ouvrir le dépôt ↗": "Open the repository ↗",
      "Connexion…": "Signing in…",
      "Création…": "Creating…",
      "Poules + phase finale": "Groups + knockout",
      "🔐 Espace organisateur": "🔐 Organizer area",
      "🔐 Créer votre compte organisateur": "🔐 Create your organizer account",
      "Connectez-vous pour créer et piloter vos tournois.": "Sign in to create and run your tournaments.",
      "Première utilisation : choisissez un identifiant et un mot de passe (8 caractères minimum). Vous en aurez besoin pour créer des tournois.": "First use: choose a username and a password (8 characters minimum). You will need them to create tournaments.",
      "Identifiant": "Username",
      "Mot de passe": "Password",
      "Confirmer le mot de passe": "Confirm password",
      "Se connecter →": "Sign in →",
      "Créer mon compte →": "Create my account →",
      "🔑 Mot de passe": "🔑 Password",
      "🔑 J’ai un code (arbitre, capitaine, co-animateur…)": "🔑 I have a code (referee, captain, co-organizer…)",
      "⎋ Se déconnecter": "⎋ Log out",
      "Se déconnecter de cet appareil": "Log out of this device",
      "Se déconnecter de cet appareil ? Vous pourrez revenir avec votre lien ou votre code de reconnexion.": "Log out of this device? You can come back with your link or reconnection code.",
      "⏭ 2e mi-temps": "⏭ 2nd half",
      "⏭ Prolongation": "⏭ Extra time",
      "⏭ Période suivante": "⏭ Next period",
      "1ère mi-temps": "1st half",
      "2e mi-temps": "2nd half",
      "Prolongation": "Extra time",
      "Choisissez une ou plusieurs équipes : vous serez prévenu de leurs buts, de leurs matchs et quand c’est bientôt à elles de jouer — même écran éteint (acceptez les notifications).": "Pick one or more teams: you will be alerted about their goals, their matches and when they are about to play — even with the screen off (allow notifications).",
      "🔑 Organisateur, arbitre ou capitaine ? Me reconnecter": "🔑 Organizer, referee or captain? Sign back in",
      "Organisateur, arbitre ou capitaine ? Me reconnecter": "Organizer, referee or captain? Sign back in",
      "Quelle est votre équipe ?": "Which team is yours?",
      "Autres matchs": "Other matches",
      "− but A": "− goal A",
      "− but B": "− goal B",
      "⏹ End of match": "⏹ End of match",
      "Pas de liste de joueurs : vous pouvez saisir un nom (facultatif).": "No player list: you can type a name (optional).",
      "Nom du joueur (facultatif)": "Player name (optional)",
      "La saisie des scores par les capitaines est désactivée pour ce tournoi.": "Score entry by captains is turned off for this tournament.",
      "Mes matchs": "My matches",
      "Envoyer le score final": "Send final score",
      "Les inscriptions sont fermées.": "Registration is closed.",
      "Écran animateur": "Organizer screen",
      "Écran d’affichage": "Display screen",
      "Poules, élimination directe, championnat, système suisse : pilotez votre tournoi depuis un écran, projetez les résultats sur un autre et laissez le public suivre en direct depuis son téléphone.": "Groups, knockout, league, Swiss system: run your tournament from one screen, project the results on another and let the audience follow live from their phones.",
      "Scores, chrono, buteurs, planning, annonces, paramètres. Fonctionne aussi sur tablette ou téléphone d’arbitre.": "Scores, timer, scorers, schedule, announcements, settings. Also works on a referee's tablet or phone.",
      "À projeter : matchs en direct, classements, prochains matchs, tableau final, animations de but. Piloté par l’animateur.": "To project: live matches, standings, next matches, final bracket, goal animations. Controlled by the organizer.",
      "Un QR code à scanner : résultats, classement, planning et alertes sur « mon équipe », en direct.": "A QR code to scan: results, standings, schedule and alerts for “my team”, live.",
      "🔑 Se reconnecter à un tournoi": "🔑 Sign back in to a tournament",
      "Se reconnecter à un tournoi": "Sign back in to a tournament",
      "Vous avez perdu votre lien ou changé de téléphone ? Organisateur, co-animateur, arbitre ou capitaine : saisissez votre code personnel.": "Lost your link or changed phone? Organizer, co-organizer, referee or captain: enter your personal code.",
      "Créer un tournoi": "Create a tournament",
      "Poules de tous contre tous, puis phase finale à élimination directe.": "Round-robin groups, then a knockout final phase.",
      "Une seule poule : tout le monde rencontre tout le monde (aller simple ou aller-retour).": "A single group: everyone plays everyone (single or double round-robin).",
      "Élimination directe": "Knockout",
      "Tableau à élimination directe, avec exemptions automatiques si le nombre d’équipes n’est pas une puissance de 2.": "Knockout bracket, with automatic byes when the number of teams is not a power of 2.",
      "Un nombre fixe de rondes, appariements selon le classement, sans rejouer les mêmes adversaires.": "A fixed number of rounds, pairings based on the standings, with no repeat opponents.",
      "Pré-remplir avec 8 équipes de démonstration (pour essayer)": "Pre-fill with 8 demo teams (to try it out)",
      "Tous les paramètres (points, départages, planning, affichage…) se règlent ensuite dans l’écran animateur.": "All settings (points, tie-breaks, schedule, display…) are then set in the organizer screen.",
      "Tournoi Pro · gratuit, sans publicité · aucun compte pour le public · vos données sont enregistrées sur le serveur de l’organisateur": "Tournoi Pro · free, no ads · no account for the public · your data is stored on the organizer's server",
      "Code du tournoi (6 caractères, dans le lien)": "Tournament code (6 characters, in the link)",
      "Code du tournoi": "Tournament code",
      "Votre code personnel": "Your personal code",
      "Nom de l’événement (ex : Tournoi du FC Exemple)": "Event name (e.g. Example FC Tournament)",
      "Catégories séparées par des virgules": "Categories separated by commas",
    },
    es: {
      'ℹ️ Infos': 'ℹ️ Info', 'Accueil': 'Inicio', 'Direct': 'En vivo', 'Classements': 'Clasificación', 'Planning': 'Calendario', 'Tableau': 'Cuadro', 'Buteurs': 'Goleadores', 'Pronos': 'Pronósticos', 'Joueur du match': 'Jugador del partido', 'Photos': 'Fotos', 'Buvette': 'Bar', 'Stats': 'Estadísticas', 'Infos': 'Información', 'Mon équipe': 'Mi equipo', 'Équipes': 'Equipos', 'Palmarès': 'Palmarés',
      'En direct': 'En vivo', 'À suivre': 'Próximamente', 'Prochain match': 'Próximo partido', 'Derniers résultats': 'Últimos resultados', 'Mes équipes': 'Mis equipos', 'En direct de la salle': 'En directo desde el recinto', 'Meilleurs marqueurs': 'Máximos goleadores', 'Ses matchs': 'Sus partidos', 'Statistiques': 'Estadísticas', 'Suivre mon équipe': 'Seguir a mi equipo', 'Rien pour le moment.': 'Nada por ahora.',
      'En cours': 'En curso', 'À venir': 'Próximos', 'Terminé': 'Terminado', 'Forfait': 'Incomparecencia', 'Terrain': 'Campo', 'À déterminer': 'Por determinar', 'Grande finale': 'Gran final', 'Finale': 'Final', 'Petite finale': 'Tercer puesto', 'Demi-finale': 'Semifinal', 'Demi-finales': 'Semifinales', 'Quart de finale': 'Cuartos de final', 'Quarts de finale': 'Cuartos de final', 'Phase de poules': 'Fase de grupos', 'Phase finale': 'Fase final', 'Préparation': 'Preparación', 'Système suisse': 'Sistema suizo', 'Tableau principal': 'Cuadro principal', 'Tableau des perdants': 'Cuadro de perdedores', 'Départage': 'Desempate',
      'Poule': 'Grupo', 'Pts': 'Pts', 'J': 'PJ', 'V': 'G', 'N': 'E', 'D': 'P', 'Diff': 'Dif', 'Équipe': 'Equipo', 'Nom': 'Nombre',
      'Ne plus suivre': 'Dejar de seguir', 'Ne plus rien suivre': 'Dejar de seguir todo', 'Valider': 'Confirmar', 'Plus tard': 'Más tarde', 'Quelle est votre équipe ?': '¿Cuál es tu equipo?', 'Choisissez une ou plusieurs équipes : vous serez prévenu de leurs buts et de leurs matchs.': 'Elige uno o varios equipos: te avisaremos de sus goles y partidos.',
      'Alertes activées 🔔': 'Alertas activadas 🔔', 'Lien copié': 'Enlace copiado', 'Envoi…': 'Enviando…', 'Erreur': 'Error', 'Vote enregistré ⭐': 'Voto registrado ⭐',
      'Suivez le tournoi en direct sur votre téléphone': 'Sigue el torneo en directo en tu móvil', 'Scannez pour suivre les résultats en direct': 'Escanea para seguir los resultados en directo',
      'Je suis spectateur': 'Soy espectador', 'Suivre en direct': 'Seguir en directo', 'Créer le tournoi →': 'Crear el torneo →', 'Créer l’événement →': 'Crear el evento →', 'Mes tournois': 'Mis torneos', 'Nom du tournoi': 'Nombre del torneo', 'Sport': 'Deporte', 'Format': 'Formato',
      'Événement par catégories (U9, U10, U11…)': 'Evento por categorías (U9, U10, U11…)', 'Un tournoi par catégorie, une page commune et un QR code pour chaque catégorie.': 'Un torneo por categoría, una página común y un código QR para cada categoría.',
      'Catégories': 'Categorías', 'Suivre': 'Seguir', '📝 Inscrire une équipe': '📝 Inscribir un equipo',
      'Arbitre': 'Árbitro', 'Co‑animateur': 'Coorganizador', 'Aucun match à arbitrer pour le moment.': 'Ningún partido que arbitrar por ahora.', '▶ Coup d’envoi': '▶ Saque inicial', '⏹ Fin du match': '⏹ Fin del partido', '⏸ Pause': '⏸ Pausa', '▶ Reprise': '▶ Reanudar', '⏭ Période': '⏭ Siguiente periodo', 'Score par sets': 'Resultado por sets', '✔ Enregistrer les sets': '✔ Guardar los sets',
      'Inscription': 'Inscripción', 'Inscriptions': 'Inscripciones', 'Nom de l’équipe': 'Nombre del equipo', 'Envoyer': 'Enviar', 'Pronostics': 'Pronósticos', 'Photos du tournoi': 'Fotos del torneo',
      'Rien à afficher pour l’instant': 'Nada que mostrar por ahora', 'Nos partenaires': 'Nuestros patrocinadores', 'Bienvenue': 'Bienvenidos', 'Mode simple': 'Modo simple',
      'Personnel — ne pas diffuser': 'Solo personal — no difundir', 'Rechercher une équipe…': 'Buscar un equipo…', 'Code du tournoi (ex : k7m2qa)': 'Código del torneo (ej.: k7m2qa)', 'Choisissez un pseudo': 'Elige un apodo', 'Retour': 'Volver', 'Chargement…': 'Cargando…', 'Connexion…': 'Conectando…', 'Événement introuvable.': 'Evento no encontrado.', 'Tournoi introuvable': 'Torneo no encontrado',
      'Mon événement': 'Mi evento', 'Matchs': 'Partidos', 'Match': 'Partido', 'Journée': 'Jornada', 'Tour': 'Ronda', 'Buts': 'Goles', 'Cartons': 'Tarjetas', 'Fair-play': 'Juego limpio', 'Aucun conflit': 'Sin conflictos', 'Réglages communs': 'Ajustes comunes',
      /* bibliothèque de clubs */
      "Niveau (facultatif)": "Nivel (opcional)",
      "🔎 Chercher mon club ou saisir un nom": "🔎 Buscar mi club o escribir un nombre",
      "Logo (facultatif)": "Logo (opcional)",
      "Pas encore de logo": "Todavía sin logo",
      "🔎 Chercher le logo sur internet": "🔎 Buscar el logo en internet",
      "📋 Coller le logo": "📋 Pegar el logo",
      "🖼 Fichier": "🖼 Archivo",
      "Sur l’image trouvée : « Copier l’image », puis revenez ici et collez (Ctrl+V ou le bouton).": "En la imagen: «Copiar imagen», luego vuelva aquí y pegue (Ctrl+V o el botón).",
      /* v9.3 */
      "Club (facultatif)": "Club (opcional)",
      "Club": "Club",
      "Niveau": "Nivel",
      "Importer une liste d’équipes (coller, fichier, photo, logos)": "Importar lista de equipos (pegar, archivo, foto, logos)",
      "🖼 Logos (plusieurs images)": "🖼 Logos (varias imágenes)",
      "🏷 Déduire les clubs des noms": "🏷 Deducir clubes por el nombre",
      "🖼 Logos en lot": "🖼 Logos en lote",
      "Effacer les niveaux": "Borrar niveles",
      "🎲 Tirer les niveaux au sort": "🎲 Sortear niveles",
      "Tirage au sort (clubs séparés)": "Sorteo (clubes separados)",
      "Par niveau (serpent)": "Por nivel (serpentina)",
      "Ne pas mettre deux équipes du même club dans la même poule": "No poner dos equipos del mismo club en el mismo grupo",
      "✋ Poules à la main": "✋ Grupos manuales",
      "Pré-remplir": "Rellenar",
      "Pré-remplir au hasard (clubs séparés)": "Rellenar al azar (clubes separados)",
      "✓ Aucun club en double dans une poule.": "✓ Ningún club repetido en un grupo.",
      "Pré-remplir par niveau (serpent)": "Rellenar por nivel (serpentina)",
      "Votre identifiant": "Su usuario",
      "Votre mot de passe": "Su contraseña",
      "Au moins 8 caractères": "Al menos 8 caracteres",
      "Retapez le mot de passe": "Repita la contraseña",
      "⇪ Verrouillage majuscules activé": "⇪ Bloq Mayús activado",
      "Vous n’êtes pas l’organisateur ?": "¿No es el organizador?",
      "🔑 J’ai un code": "🔑 Tengo un código",
      "arbitre, capitaine, co-animateur": "árbitro, capitán, co-organizador",
      "📱 Suivre en direct": "📱 Seguir en directo",
      "résultats et classements": "resultados y clasificaciones",
      "🎛️ Écran animateur": "🎛️ Pantalla del organizador",
      "📺 Affichage projeté": "📺 Pantalla proyectada",
      "📱 Spectateurs par QR code": "📱 Espectadores por código QR",
      "Créer votre compte organisateur": "Cree su cuenta de organizador",
      "Première utilisation : choisissez un identifiant et un mot de passe (8 caractères minimum).": "Primer uso: elija un usuario y una contraseña (mínimo 8 caracteres).",
      "💾 Sauvegarde GitHub": "💾 Copia de seguridad en GitHub",
      "🧪 Tester maintenant": "🧪 Probar ahora",
      "Ouvrir le dépôt ↗": "Abrir el repositorio ↗",
      "Connexion…": "Conectando…",
      "Création…": "Creando…",
      "Poules + phase finale": "Grupos + fase final",
      "🔐 Espace organisateur": "🔐 Área del organizador",
      "🔐 Créer votre compte organisateur": "🔐 Cree su cuenta de organizador",
      "Connectez-vous pour créer et piloter vos tournois.": "Inicie sesión para crear y dirigir sus torneos.",
      "Première utilisation : choisissez un identifiant et un mot de passe (8 caractères minimum). Vous en aurez besoin pour créer des tournois.": "Primer uso: elija un usuario y una contraseña (mínimo 8 caracteres). Los necesitará para crear torneos.",
      "Identifiant": "Usuario",
      "Mot de passe": "Contraseña",
      "Confirmer le mot de passe": "Confirmar contraseña",
      "Se connecter →": "Iniciar sesión →",
      "Créer mon compte →": "Crear mi cuenta →",
      "🔑 Mot de passe": "🔑 Contraseña",
      "🔑 J’ai un code (arbitre, capitaine, co-animateur…)": "🔑 Tengo un código (árbitro, capitán, co-organizador…)",
      "⎋ Se déconnecter": "⎋ Cerrar sesión",
      "Se déconnecter de cet appareil": "Cerrar sesión en este dispositivo",
      "Se déconnecter de cet appareil ? Vous pourrez revenir avec votre lien ou votre code de reconnexion.": "¿Cerrar sesión en este dispositivo? Podrá volver con su enlace o su código de reconexión.",
      "⏭ 2e mi-temps": "⏭ 2.ª parte",
      "⏭ Prolongation": "⏭ Prórroga",
      "⏭ Période suivante": "⏭ Siguiente periodo",
      "1ère mi-temps": "1.ª parte",
      "2e mi-temps": "2.ª parte",
      "Prolongation": "Prórroga",
      "Choisissez une ou plusieurs équipes : vous serez prévenu de leurs buts, de leurs matchs et quand c’est bientôt à elles de jouer — même écran éteint (acceptez les notifications).": "Elige uno o más equipos: se te avisará de sus goles, de sus partidos y de cuándo les toca jugar — incluso con la pantalla apagada (acepta las notificaciones).",
      "🔑 Organisateur, arbitre ou capitaine ? Me reconnecter": "🔑 ¿Organizador, árbitro o capitán? Volver a conectarme",
      "Organisateur, arbitre ou capitaine ? Me reconnecter": "¿Organizador, árbitro o capitán? Volver a conectarme",
      "Autres matchs": "Otros partidos",
      "− but A": "− gol A",
      "− but B": "− gol B",
      "Pas de liste de joueurs : vous pouvez saisir un nom (facultatif).": "Sin lista de jugadores: puedes escribir un nombre (opcional).",
      "Nom du joueur (facultatif)": "Nombre del jugador (opcional)",
      "La saisie des scores par les capitaines est désactivée pour ce tournoi.": "La introducción de resultados por los capitanes está desactivada en este torneo.",
      "Mes matchs": "Mis partidos",
      "Envoyer le score final": "Enviar el resultado final",
      "Les inscriptions sont fermées.": "Las inscripciones están cerradas.",
      "Écran animateur": "Pantalla del organizador",
      "Écran d’affichage": "Pantalla de proyección",
      "Poules, élimination directe, championnat, système suisse : pilotez votre tournoi depuis un écran, projetez les résultats sur un autre et laissez le public suivre en direct depuis son téléphone.": "Grupos, eliminatoria, liga, sistema suizo: dirige tu torneo desde una pantalla, proyecta los resultados en otra y deja que el público siga en directo desde su móvil.",
      "Scores, chrono, buteurs, planning, annonces, paramètres. Fonctionne aussi sur tablette ou téléphone d’arbitre.": "Resultados, cronómetro, goleadores, calendario, anuncios, ajustes. También funciona en la tableta o el móvil del árbitro.",
      "À projeter : matchs en direct, classements, prochains matchs, tableau final, animations de but. Piloté par l’animateur.": "Para proyectar: partidos en vivo, clasificaciones, próximos partidos, cuadro final, animaciones de gol. Controlada por el organizador.",
      "Un QR code à scanner : résultats, classement, planning et alertes sur « mon équipe », en direct.": "Un código QR para escanear: resultados, clasificación, calendario y alertas de «mi equipo», en directo.",
      "🔑 Se reconnecter à un tournoi": "🔑 Volver a conectarme a un torneo",
      "Se reconnecter à un tournoi": "Volver a conectarme a un torneo",
      "Vous avez perdu votre lien ou changé de téléphone ? Organisateur, co-animateur, arbitre ou capitaine : saisissez votre code personnel.": "¿Perdiste el enlace o cambiaste de móvil? Organizador, coorganizador, árbitro o capitán: introduce tu código personal.",
      "Créer un tournoi": "Crear un torneo",
      "Poules de tous contre tous, puis phase finale à élimination directe.": "Grupos todos contra todos y después fase final por eliminatoria.",
      "Une seule poule : tout le monde rencontre tout le monde (aller simple ou aller-retour).": "Un solo grupo: todos juegan contra todos (solo ida o ida y vuelta).",
      "Élimination directe": "Eliminatoria",
      "Tableau à élimination directe, avec exemptions automatiques si le nombre d’équipes n’est pas une puissance de 2.": "Cuadro de eliminatoria, con pases automáticos si el número de equipos no es potencia de 2.",
      "Un nombre fixe de rondes, appariements selon le classement, sans rejouer les mêmes adversaires.": "Un número fijo de rondas, emparejamientos según la clasificación, sin repetir rivales.",
      "Pré-remplir avec 8 équipes de démonstration (pour essayer)": "Rellenar con 8 equipos de demostración (para probar)",
      "Tous les paramètres (points, départages, planning, affichage…) se règlent ensuite dans l’écran animateur.": "Todos los ajustes (puntos, desempates, calendario, pantalla…) se configuran después en la pantalla del organizador.",
      "Tournoi Pro · gratuit, sans publicité · aucun compte pour le public · vos données sont enregistrées sur le serveur de l’organisateur": "Tournoi Pro · gratis, sin publicidad · sin cuenta para el público · tus datos se guardan en el servidor del organizador",
      "Code du tournoi (6 caractères, dans le lien)": "Código del torneo (6 caracteres, en el enlace)",
      "Code du tournoi": "Código del torneo",
      "Votre code personnel": "Tu código personal",
      "Nom de l’événement (ex : Tournoi du FC Exemple)": "Nombre del evento (p. ej. Torneo del FC Ejemplo)",
      "Catégories séparées par des virgules": "Categorías separadas por comas",
    }
  };
  let lang = 'fr';
  try { lang = new URLSearchParams(location.search).get('lang') || localStorage.getItem('tp_lang') || (navigator.language || 'fr').slice(0, 2); } catch (e) { /* */ }
  if (!D[lang]) lang = 'fr';
  const strip = (s) => s.replace(/^[\s\u00a0]*([\p{Extended_Pictographic}\u200d\ufe0f☆★●✔✅⭐🔴]+[\s\u00a0]*)?/u, (m, e) => (e ? e : ''));
  function tr(s) {
    if (lang === 'fr') return s;
    const d = D[lang], t = s.trim(); if (!t) return s;
    if (d[t]) return s.replace(t, d[t]);
    const m = /^(\P{L}*?)([\p{L}][^]*?)(\P{L}*)$/u.exec(t);          // emoji ou ponctuation autour
    if (m && d[m[2]]) return s.replace(t, m[1] + d[m[2]] + m[3]);
    const m2 = /^(\P{L}*?)([\p{L}][^]*)$/u.exec(t);
    if (m2 && d[m2[2]]) return s.replace(t, m2[1] + d[m2[2]]);
    let p;
    if ((p = /^(\d+) équipes?(?:\(s\))? inscrite\(s\)$/.exec(t))) return s.replace(t, lang === 'en' ? p[1] + ' team(s) registered' : p[1] + ' equipo(s) inscrito(s)');
    if ((p = /^(\d+) catégorie\(s\)$/.exec(t))) return s.replace(t, lang === 'en' ? p[1] + ' category(ies)' : p[1] + ' categoría(s)');
    if ((p = /^(\d+) équipe\(s\)$/.exec(t))) return s.replace(t, lang === 'en' ? p[1] + ' team(s)' : p[1] + ' equipo(s)');
    if ((p = /^Poule ([A-Z])(.*)$/.exec(t))) return s.replace(t, (lang === 'en' ? 'Group ' : 'Grupo ') + p[1] + p[2]);
    if (t.indexOf(' · ') > 0) { const parts = t.split(' · ').map((x) => tr(x)); const j = parts.join(' · '); if (j !== t) return s.replace(t, j); }
    if ((p = /^Terrain (\d+)$/.exec(t))) return s.replace(t, (lang === 'en' ? 'Field ' : 'Campo ') + p[1]);
    if ((p = /^J(\d+)$/.exec(t))) return s.replace(t, (lang === 'en' ? 'R' : 'J') + p[1]);
    if ((p = /^(\P{L}*)But (.+)$/u.exec(t))) return s.replace(t, p[1] + (lang === 'en' ? 'Goal ' : 'Gol ') + p[2]);
    if ((p = /^(\P{L}*)Carton (—\s)?(.+)$/u.exec(t))) return s.replace(t, p[1] + (lang === 'en' ? 'Card ' : 'Tarjeta ') + (p[2] || '') + p[3]);
    if ((p = /^Fin prévue ≈ (\S+) · retard (\d+) min$/.exec(t))) return s.replace(t, lang === 'en' ? 'Expected end ≈ ' + p[1] + ' · ' + p[2] + ' min behind' : 'Fin prevista ≈ ' + p[1] + ' · retraso de ' + p[2] + ' min');
    if ((p = /^(\P{L}*)Retard de (\d+) min : les prochains matchs sont décalés$/u.exec(t))) return s.replace(t, p[1] + (lang === 'en' ? 'Running ' + p[2] + ' min late: upcoming matches are pushed back' : 'Retraso de ' + p[2] + ' min: los próximos partidos se aplazan'));
    if ((p = /^Suivre (.+)$/.exec(t)) && !d[t]) return s.replace(t, (lang === 'en' ? 'Follow ' : 'Seguir ') + p[1]);
    return s;
  }
  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  const DONE = new WeakMap();
  function walk(root) {
    if (lang === 'fr' || !root) return;
    if (root.nodeType === 3) { if (DONE.get(root) === root.nodeValue) return; const v = tr(root.nodeValue); if (v !== root.nodeValue) root.nodeValue = v; DONE.set(root, v); return; }
    if (root.nodeType !== 1 || /^(SCRIPT|STYLE|TEXTAREA|CODE)$/.test(root.tagName) || (root.closest && root.closest('[data-notr]'))) return;
    ATTRS.forEach((a) => { if (root.hasAttribute && root.hasAttribute(a)) { const o = root.getAttribute(a), k = '_t' + a; if (root[k] === o) return; const v = tr(o); if (v !== o) root.setAttribute(a, v); root[k] = v; } });
    root.childNodes.forEach(walk);
  }
  function start() {
    document.documentElement.lang = lang;
    walk(document.body);
    new MutationObserver((ml) => ml.forEach((m) => { if (m.type === 'characterData') walk(m.target); else m.addedNodes.forEach(walk); })).observe(document.body, { childList: true, subtree: true, characterData: true });
    const sel = document.createElement('select');
    sel.id = 'langsel'; sel.setAttribute('data-notr', '1'); sel.setAttribute('aria-label', 'Language');
    sel.style.cssText = 'width:auto;max-width:9em;display:block;margin:1rem 1rem 1.2rem auto;opacity:.85;border-radius:8px;padding:.3rem .4rem;font-size:.85rem;background:#111827;color:#fff;border:1px solid #334155';
    sel.innerHTML = Object.keys(L).map((k) => `<option value="${k}" ${k === lang ? 'selected' : ''}>🌐 ${L[k]}</option>`).join('');
    sel.onchange = () => { try { localStorage.setItem('tp_lang', sel.value); } catch (e) { /* */ } const u = new URL(location.href); u.searchParams.delete('lang'); location.href = u.toString(); };
    const hd = document.querySelector('#hd');
    if (hd) { sel.style.cssText = 'width:auto;max-width:8.5em;flex:none;opacity:.9;border-radius:8px;padding:.2rem .3rem;font-size:.8rem;background:#111827;color:#fff;border:1px solid #334155'; sel.addEventListener('focus', () => {}); hd.appendChild(sel); window.addEventListener('load', () => { const h = document.querySelector('#hd'); if (h && !h.contains(sel)) h.appendChild(sel); }); }
    else document.body.appendChild(sel);
  }
  window.I18N = { lang, tr };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
