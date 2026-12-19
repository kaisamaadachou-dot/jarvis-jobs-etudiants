// Config.gs : tes réglages perso. Copie ce fichier dans Apps Script sous le nom Config.gs
// et remplace les valeurs. Ne le publie pas : il contient ton nom et tes coordonnées.
const CONFIG = {
  nom: 'Prénom Nom',
  limiteParJour: 10,            // envois maximum par jour
  dossierCV: 'JARVIS CV',       // dossier Google Drive qui contient les PDF
  cv: {                          // un CV par secteur (noms exacts des fichiers dans le dossier)
    'Événementiel': 'CV_Evenementiel.pdf',
    'Boutique': 'CV_Boutique.pdf',
    'Communication': 'CV_Communication.pdf',
    defaut: 'CV.pdf'
  },
  mail: {
    objet: 'Candidature – {poste} – Prénom Nom',
    intro: 'Je vous propose ma candidature pour le poste de {poste} chez {entreprise}, vu sur {source}.',
    introSansEntreprise: 'Je vous propose ma candidature pour le poste de {poste} que vous avez publié sur {source}.',
    corps: `Bonjour,

{intro}

Présente-toi en une ou deux phrases. {phrase_secteur}

Vous trouverez mon CV en pièce jointe. Je reste disponible pour un échange ou un entretien.

Bien cordialement,

Prénom Nom
Téléphone
Adresse e-mail`,
    phrases: {
      'Événementiel': 'Phrase pour l’événementiel.',
      'Boutique': 'Phrase pour la vente en boutique.',
      'Communication': 'Phrase pour la communication.',
      defaut: ''
    }
  }
};
