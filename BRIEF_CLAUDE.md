# Mission : JARVIS · Jobs étudiants

## But et périmètre
Mon objectif est qu’un bot m’aide à dénicher des jobs étudiants en Île-de-France, en événementiel, en boutique ou en communication. Les trois familles ont la même importance. Inclure les CDD compatibles, l’intérim, les missions ponctuelles, le temps partiel et le week-end. Ne pas exiger le mot « étudiant ». Ne pas supposer mes disponibilités exactes, mon expérience ou une distance maximale non donnée. Rendre ces critères configurables et marquer les inconnues.

Exemples de recherche : accueil événementiel, staff de salon, vendeur, conseiller de vente, employé polyvalent, assistant communication, réseaux sociaux. Une annonce vague reste « à vérifier », pas automatiquement compatible.

## Phase 1 : livrer un aperçu utilisable, sans envoi
1. Ouvre le code, joue la démo et exécute les tests. Complète le projet, pas seulement la documentation.
2. Choisis au moins une source accessible sans privilège non autorisé : import d’offres ou d’alertes via un export fourni par l’utilisateur, ou une API/flux autorisé dont l’accès a été vérifié. Sépare les connecteurs du tri. N’utilise pas d’identifiants d’un tiers, ne contourne pas de connexion ou de CAPTCHA. Si l’accès en direct est bloqué, livre un import utilisable et testé, et explique ce qui manque.
3. Améliore le suivi : lien canonique, identifiant de source s’il existe, date de découverte, statut, et raison de sélection. Conserve l’historique même après un redémarrage. Ne marque jamais une offre « candidature envoyée » après un classement ou un aperçu.
4. Sortie attendue : poste, entreprise, lieu, contrat, horaires, lien, source et motif du choix. Si l’employeur indique un canal de candidature, le signaler avec sa provenance. Ne jamais inventer un contact ni une adresse.
5. Prépare une exécution planifiée en fuseau Europe/Paris pour plusieurs passages dans la journée, sur un hébergement avec stockage durable et sans exécutions concurrentes. Laisse la planification désactivée. Le mode aperçu reste la seule exécution activée.
6. Ajoute des tests hors ligne : offres sans mot « étudiant », doublons, horaires inconnus, offres expirées et hors zone, persistance, erreur de source, zéro envoi. Documente l’installation Windows, les paramètres et les limites.

## Phase suivante, uniquement sur demande
Valider d’abord les résultats de l’aperçu sur des annonces réelles. Préparer des candidatures exactes, sans inventer d’expérience ni de réponses. Toute activation d’envoi ou de partage du CV doit être autorisée séparément ; ne retenir que les canaux explicitement indiqués par l’employeur, avec contrôle du destinataire, limite basse, journal, déduplication et arrêt manuel. Les formulaires qui demandent des réponses personnelles restent manuels. Les identifiants restent dans le gestionnaire de secrets, et le CV dans un emplacement privé accessible uniquement au processus autorisé.
