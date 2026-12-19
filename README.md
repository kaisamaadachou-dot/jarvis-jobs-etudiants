# JARVIS · Jobs étudiants

Base modifiable pour chercher des jobs étudiants en Île-de-France : événementiel, boutique et communication, sans priorité imposée entre les trois. Le moteur traite des offres importées et produit une sélection expliquée. **Aucun CV, identifiant ni connecteur d’envoi n’est inclus.**

## Démarrer sur Windows

Avec Node.js 20 ou plus récent, extrais le ZIP puis ouvre le dossier dans PowerShell :

```powershell
node src/cli.mjs --demo
node --test
node src/cli.mjs --import exemples/offres-demo.json
```

Pas de dépendance npm à installer. La démo ne modifie aucun fichier. L’import écrit `.sortie/rapport.json` et garde en mémoire les liens déjà présentés dans `.sortie/historique.json`. Relancer avec le même fichier doit donner une liste vide. Lance un seul import à la fois dans un même dossier. Pour reprendre de zéro sans effacer l’historique existant, utilise un nouveau dossier de travail. Cette version ne fusionne pas deux annonces republiées à des URL différentes.

Pour importer tes propres offres, utilise les champs de `exemples/offres-demo.json` : `poste` et `lien` HTTPS sont nécessaires. Ajoute, si connus, `entreprise`, `lieu`, `departement`, `contrat`, `rythme`, `horaires`, `description`, `source`, `statut`, `expiration` au format ISO, et `modeCandidature` (mail ou formulaire). Renseigne `preuveModeCandidature` uniquement si l’annonce indique explicitement le mail comme canal. Ne copie pas de CV ni de secrets dans ce projet. `profil.json` règle la zone, les mots-clés et la taille de la liste.

## Passer le dossier à Claude Code

Ouvre le dossier extrait dans Claude Code. Colle : « Lis `CLAUDE.md` et `BRIEF_CLAUDE.md`, puis réalise la phase 1 dans ce dossier. Lance les tests et dis-moi ce qui reste à brancher. »

## Sources et vérification

- Base de classement/déduplication issue du prototype JARVIS, inspirée et adaptée du dépôt https://github.com/Olabits-Dev/job-alert-bot (licence MIT d’origine incluse).
- France Travail : l’API officielle de recherche est à accès restreint et n’est pas à considérer comme accessible à un particulier par défaut. Source : https://www.data.gouv.fr/dataservices/api-recherche-doffres-demploi
- La Bonne Alternance n’est pas la source principale pour ce projet, car il ne cible pas les contrats d’apprentissage.
- Vérifié : démo, tri des trois secteurs, exclusion de l’alternance et des offres explicites à temps plein, déduplication et historique entre lancements. Non vérifié : qualité du tri sur de vraies annonces. Pas de source d’offres en ligne, de planification active ou d’envoi.
