// FICHIER GÉNÉRÉ par « node tools/apps-script.mjs » : ne pas le modifier à la main.
// À coller dans Google Apps Script (Extensions › Apps Script), avec Config.gs.

const PROFIL = {
  "zone": "Île-de-France",
  "departements": [
    "75",
    "77",
    "78",
    "91",
    "92",
    "93",
    "94",
    "95"
  ],
  "categories": {
    "Événementiel": [
      "événementiel",
      "hôte d’accueil",
      "hôtesse d’accueil",
      "accueil événementiel",
      "animation commerciale",
      "salon professionnel",
      "staff événementiel"
    ],
    "Boutique": [
      "vendeur",
      "vendeuse",
      "vente",
      "conseiller de vente",
      "conseillère de vente",
      "boutique",
      "employé polyvalent",
      "employée polyvalente",
      "mise en rayon"
    ],
    "Communication": [
      "communication",
      "réseaux sociaux",
      "community manager",
      "création de contenu",
      "social media",
      "marketing digital"
    ]
  },
  "limite": 25,
  "employeursExclus": [
    "Institut F2I",
    "ED'UP Business School",
    "IFAE",
    "IFAG",
    "Prisma Academy",
    "APOLLON Management du sport",
    "INIM",
    "INTED Group",
    "LiveMentor",
    "OPCO"
  ]
};

// ---------- Moteur de tri (copie de src/tri.mjs) ----------
const norm = v => String(v ?? '').normalize('NFD').replace(/\p{Diacritic}/gu,'')
  .toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const includes = (phrase, word) => (' ' + phrase + ' ').includes(' ' + word + ' ');
const validText = v => typeof v === 'string' && v.trim() ? v.trim() : null;
const postal = (v, lieu) => {
  const cleaned = validText(v) || (validText(lieu)?.match(/\b\d{5}\b/)?.[0] ?? '');
  return /^(\d{2}|\d{5})$/.test(cleaned) ? cleaned.slice(0,2) : null;
};

function lireLien(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const canonical = new URL(url);
    canonical.hash = '';
    for (const p of [...canonical.searchParams.keys()]) {
      if (/^(utm_|gclid$|fbclid$)/i.test(p)) canonical.searchParams.delete(p);
    }
    canonical.searchParams.sort();
    return { lien: url.href, id: canonical.href };
  } catch { return null; }
}

function classer(offres, profil, now = Date.now()) {
  if (!Array.isArray(offres)) throw Error('Le fichier doit contenir un tableau JSON.');
  if (!Array.isArray(profil.departements) || !Number.isInteger(profil.limite) || profil.limite < 1)
    throw Error('Profil invalide : départements ou limite.');
  if (profil.employeursExclus !== undefined && !Array.isArray(profil.employeursExclus))
    throw Error('Profil invalide : employeursExclus doit être une liste.');
  const exclus = (profil.employeursExclus ?? []).map(norm).filter(Boolean);
  const resultats = [];
  for (const o of offres) {
    if (!o || !validText(o.poste)) continue;
    const link = lireLien(o.lien);
    if (!link || ['fermee','pourvue','expiree','closed','filled','cancelled'].includes(norm(o.statut))) continue;
    if (Number.isFinite(Date.parse(o.expiration)) && Date.parse(o.expiration) <= now) continue;
    const poste = norm(o.poste), desc = norm(o.description);
    const contrat = norm(o.contrat), rythme = norm(o.rythme);
    const texte = [poste, contrat, rythme].join(' ');
    if (['alternance','alternant','alternante','apprentissage','apprenti','apprentie','contrat de professionnalisation',
      'bts','titre professionnel','stage','stagiaire','temps plein','35 h','35h','39 h','39h']
      .some(term => includes(texte, term))) continue;
    // Employeurs écartés (écoles qui publient des formations en alternance comme des offres, par exemple).
    const employeur = norm([o.entreprise, o.lieu].filter(validText).join(' '));
    if (exclus.some(e => includes(employeur, e))) continue;
    const dep = postal(o.departement, o.lieu);
    if (dep && !profil.departements.includes(dep)) continue;
    const metiers = Object.entries(profil.categories).map(([categorie, mots]) => {
      const match = [...new Set(mots.map(norm))].filter(Boolean).map(m => ({
        mot:m, score:includes(poste,m) ? 3 : includes(desc,m) ? 1 : 0
      })).filter(m => m.score);
      return {categorie, match, poids:Math.max(0,...match.map(m => m.score))};
    }).filter(x => x.poids).sort((a,b) => b.poids-a.poids);
    if (!metiers.length) continue;
    const cible = [poste, contrat, rythme, desc].join(' ');
    const flexible = ['etudiant','etudiante','temps partiel','ponctuelle','interim','week end','extra','vacation']
      .some(term => includes(cible,term));
    const aConfirmer = [];
    if (!dep) aConfirmer.push('Lieu en Île-de-France non confirmé');
    if (!flexible || !validText(o.horaires)) aConfirmer.push('Horaires à confirmer');
    const parMail = o.modeCandidature === 'mail' && validText(o.preuveModeCandidature);
    const entreprise = norm(o.entreprise);
    resultats.push({
      ...link,
      // Même annonce reçue avec des liens de suivi différents : même poste chez le même employeur.
      cle:entreprise ? `annonce:${poste}|${entreprise}` : null,
      poste:o.poste, entreprise:validText(o.entreprise),
      lieu:validText(o.lieu), departement:dep, contrat:validText(o.contrat),
      horaires:validText(o.horaires), source:validText(o.source),
      categories:metiers.map(x => x.categorie),
      raisons:[...new Set(metiers.flatMap(x => x.match.map(m => m.mot)))],
      score:metiers[0].poids + (flexible ? 2 : 0) + (dep ? 1 : 0),
      canal:parMail ? 'Mail explicitement indiqué' : o.modeCandidature === 'formulaire' ? 'Formulaire' : 'À vérifier',
      aConfirmer
    });
  }
  resultats.sort((a,b) => b.score-a.score || a.poste.localeCompare(b.poste,'fr'));
  // Déduplication par lien (adaptée de job-alert-bot, licence MIT), puis par poste et employeur.
  const seen = new Set();
  return resultats.filter(o => {
    if (seen.has(o.id) || (o.cle && seen.has(o.cle))) return false;
    seen.add(o.id);
    if (o.cle) seen.add(o.cle);
    return true;
  });
}

function fabriquerRapport(resultats, historique, limite) {
  const existants = new Set(historique);
  const offres = resultats.filter(o => !existants.has(o.id) && !(o.cle && existants.has(o.cle))).slice(0,limite);
  return { envoi:false, offres, historique:[...existants,...offres.flatMap(o => o.cle ? [o.id,o.cle] : [o.id])] };
}

// ===================================================================
// JARVIS dans Google Sheets (Apps Script)
// - « Chercher » lit tes alertes emploi Gmail, trie et remplit l'onglet Offres.
// - « Envoyer les candidatures cochées » n'envoie QUE les lignes que tu as
//   cochées, avec une adresse que TU as indiquée, après confirmation,
//   dans la limite du jour. Rien n'est jamais envoyé automatiquement.
// Les réglages perso (nom, CV, texte du mail) sont dans Config.gs.
// ===================================================================

// Apps Script n'a pas la classe URL dont le moteur de tri se sert pour nettoyer les liens :
// version minimale (protocole, identifiants, ancre, paramètres), utilisée seulement si URL manque.
var URL = typeof URL !== 'undefined' ? URL : class {
  constructor(valeur) {
    const m = /^([a-z][a-z0-9+.-]*:)\/\/(?:([^:@/?#]*)(?::([^@/?#]*))?@)?([^/?#]+)([^?#]*)(\?[^#]*)?(#.*)?$/i
      .exec(String(valeur && valeur.href ? valeur.href : valeur).trim());
    if (!m) throw new TypeError('URL invalide');
    this.protocol = m[1].toLowerCase();
    this.username = m[2] || '';
    this.password = m[3] || '';
    this.host = m[4].toLowerCase();
    this.pathname = m[5] || '/';
    this.hash = m[7] || '';
    let params = (m[6] || '').slice(1).split('&').filter(Boolean)
      .map(p => { const i = p.indexOf('='); return i < 0 ? [p, null] : [p.slice(0, i), p.slice(i + 1)]; });
    this.searchParams = {
      keys: () => params.map(p => p[0]),
      delete: k => { params = params.filter(p => p[0] !== k); },
      sort: () => { params = params.map((p, i) => [p, i]).sort((a, b) => (a[0][0] > b[0][0]) - (a[0][0] < b[0][0]) || a[1] - b[1]).map(x => x[0]); },
      toString: () => params.map(([k, v]) => v === null ? k : `${k}=${v}`).join('&')
    };
  }
  get href() {
    const auth = this.username ? this.username + (this.password ? ':' + this.password : '') + '@' : '';
    const q = this.searchParams.toString();
    return `${this.protocol}//${auth}${this.host}${this.pathname}${q ? '?' + q : ''}${this.hash}`;
  }
};

const JARVIS_SOURCES = [
  ['indeed.com', 'Indeed'], ['indeed.fr', 'Indeed'], ['hellowork.com', 'HelloWork'],
  ['francetravail.fr', 'France Travail'], ['pole-emploi.fr', 'France Travail'],
  ['linkedin.com', 'LinkedIn'], ['welcometothejungle.com', 'Welcome to the Jungle'],
  ['studentjob.fr', 'StudentJob'], ['jobteaser.com', 'Jobteaser'], ['jobaviz.fr', 'Jobaviz']
];
const JARVIS_LABEL = 'JARVIS-traite';
const JARVIS_HEURES = [8, 13, 19];
const JARVIS_COLS = ['Découverte', 'Source', 'Poste', 'Entreprise', 'Lieu', 'Secteur', 'Pourquoi',
  'À vérifier', 'Lien', 'Email recruteur', 'Envoyer', 'Statut', 'ID'];

const TEXTE_IGNORE = /^(voir|postuler|candidater|se d[ée]sabonner|d[ée]sabonnement|modifier|g[ée]rer|param|confidentialit|aide|conditions|mentions|plus d.offres|toutes les offres|t[ée]l[ée]charger|ouvrir|cliquez|en savoir|unsubscribe|view|see|apply|manage|privacy|help|terms)/i;
const LIEN_IGNORE = /unsubscribe|desabonn|désabonn|preferences|settings|parametres|privacy|confidentialite|\/help|\/aide|apps\.apple|play\.google|facebook\.com|twitter\.com|\/\/x\.com|instagram\.com|youtube\.com|tiktok\.com|mailto:/i;
const LIEU_SUR = /\b\d{5}\b|\(\d{2}\)|\s[-–]\s\d{2}$|^[iî]le-de-france$/i;
const LIEU_PROBABLE =/\b\d{5}\b|\(\d{2}\)|paris|[iî]le-de-france|hauts-de-seine|seine|val-d|essonne|yvelines|cedex|france|distance|t[ée]l[ée]travail/i;

// ---------- Lecture des alertes (fonctions pures, testées hors ligne) ----------

function decoderEntites_(s) {
  return String(s)
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');
}

function htmlEnLignes_(html) {
  return decoderEntites_(String(html)
    .replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|tr|td|th|li|h[1-6]|table)>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

function sourceDe_(expediteur) {
  const f = String(expediteur).toLowerCase();
  const s = JARVIS_SOURCES.find(([domaine]) => f.includes(domaine));
  return s ? s[1] : 'Alerte e-mail';
}

function departementDe_(lieu) {
  const t = String(lieu || '');
  let m = t.match(/\b(\d{5})\b/);
  if (m) return m[1].slice(0, 2);
  m = t.match(/\((\d{2})\)/) || t.match(/\s[-–]\s(\d{2})$/);
  if (m) return m[1];
  return /\bparis\b/i.test(t) ? '75' : null;
}

// Trouve les offres dans le HTML d'une alerte : chaque lien dont le texte ressemble
// à un intitulé de poste, avec les lignes qui suivent (entreprise, lieu).
// Les liens parasites (logo, désabonnement…) sont ensuite écartés par le tri,
// car ils ne contiennent aucun mot-clé de métier.
function extraireOffres(html, source) {
  const offres = [], vus = new Set();
  const re = /<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const lien = decoderEntites_(m[1]).trim();
    const titre = htmlEnLignes_(m[2]).join(' ').trim();
    if (!/^https:\/\//i.test(lien) || LIEN_IGNORE.test(lien)) continue;
    if (titre.length < 4 || titre.length > 120 || !/[a-zà-ÿ]{3}/i.test(titre)
      || TEXTE_IGNORE.test(titre) || /^https?:|@/.test(titre)) continue;
    const suite = htmlEnLignes_(html.slice(re.lastIndex, re.lastIndex + 1500))
      .filter(l => l !== titre && l.length <= 120 && !TEXTE_IGNORE.test(l)).slice(0, 4);
    // Un lieu avec code postal ou département (« Paris 11e - 75 », « Nanterre (92) ») passe avant
    // une simple mention de ville, qui peut être le nom de l'employeur (« IFAG Paris »).
    const lieu = suite.find(l => LIEU_SUR.test(l)) || suite.find(l => LIEU_PROBABLE.test(l)) || null;
    const entreprise = suite.find(l => l !== lieu) || null;
    const cle = titre.toLowerCase() + '|' + entreprise;
    if (vus.has(lien) || vus.has(cle)) continue;
    vus.add(lien); vus.add(cle);
    offres.push({ poste: titre, entreprise, lieu, departement: departementDe_(lieu),
      description: suite.join(' '), lien, source });
  }
  return offres;
}

// ---------- Mail de candidature (pur, testé hors ligne) ----------

function emailValide_(email) {
  return /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i.test(String(email).trim());
}

function secteurPrincipal_(secteurs) {
  return String(secteurs || '').split(',')[0].trim();
}

function composerMail(o, c) {
  const secteur = secteurPrincipal_(o.secteur);
  const valeurs = {
    poste: o.poste || 'ce poste',
    entreprise: o.entreprise || '',
    source: o.source || 'votre site',
    phrase_secteur: c.mail.phrases[secteur] || c.mail.phrases.defaut || ''
  };
  const remplir = t => t.replace(/\{(\w+)\}/g, (_, k) => valeurs[k] ?? '');
  const intro = o.entreprise ? c.mail.intro : c.mail.introSansEntreprise;
  return {
    objet: remplir(c.mail.objet),
    corps: remplir(c.mail.corps.replace('{intro}', intro)).replace(/\n{3,}/g, '\n\n')
  };
}

function nomCV_(secteurs, c) {
  return c.cv[secteurPrincipal_(secteurs)] || c.cv.defaut;
}

// ---------- Google Sheets ----------

function conf_() {
  if (typeof CONFIG === 'undefined') throw Error('Ajoute le fichier Config.gs (tes réglages perso).');
  return CONFIG;
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('JARVIS')
    .addItem('🔎 Chercher maintenant', 'chercher')
    .addItem('🚀 Envoyer les candidatures cochées', 'envoyerCochees')
    .addItem('👁 Aperçu du mail (ligne sélectionnée)', 'apercuMail')
    .addSeparator()
    .addItem('⏰ Activer la recherche auto (8 h, 13 h, 19 h)', 'activerAuto')
    .addItem('⏸ Tout arrêter (recherche auto et envois)', 'toutArreter')
    .addItem('▶ Reprendre les envois', 'reprendre')
    .addToUi();
}

function info_(msg) {
  try { SpreadsheetApp.getActiveSpreadsheet().toast(msg, 'JARVIS', 8); } catch (e) { /* déclencheur sans écran */ }
  console.log(msg);
}

function onglet_(nom, entetes) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(nom);
  if (!sh) {
    sh = ss.insertSheet(nom);
    sh.getRange(1, 1, 1, entetes.length).setValues([entetes]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function offres_() {
  const sh = onglet_('Offres', JARVIS_COLS);
  if (sh.getLastRow() === 1 && !sh.getRange(1, 13).isBlank()) sh.hideColumns(13);
  return sh;
}

function journal_(action, detail) {
  onglet_('Journal', ['Date', 'Action', 'Détail']).appendRow([new Date(), action, detail]);
}

function col_(nom) { return JARVIS_COLS.indexOf(nom); }

function lireLignes_(sh) {
  const n = sh.getLastRow() - 1;
  return n < 1 ? [] : sh.getRange(2, 1, n, JARVIS_COLS.length).getValues();
}

function chercher() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return info_('Une recherche est déjà en cours.');
  try {
    const label = GmailApp.getUserLabelByName(JARVIS_LABEL) || GmailApp.createLabel(JARVIS_LABEL);
    const domaines = [...new Set(JARVIS_SOURCES.map(s => s[0]))];
    const threads = GmailApp.search(`from:(${domaines.join(' OR ')}) newer_than:7d -label:${JARVIS_LABEL}`, 0, 100);
    const brutes = [];
    for (const t of threads)
      for (const msg of t.getMessages()) brutes.push(...extraireOffres(msg.getBody(), sourceDe_(msg.getFrom())));
    const sh = offres_();
    // Déjà dans le tableau : même lien, ou même poste chez le même employeur.
    const deja = lireLignes_(sh).flatMap(r => [r[col_('ID')],
      norm(r[col_('Entreprise')]) ? `annonce:${norm(r[col_('Poste')])}|${norm(r[col_('Entreprise')])}` : '']).filter(String);
    const rapport = fabriquerRapport(classer(brutes, PROFIL), deja, 500);
    const maintenant = new Date();
    const lignes = rapport.offres.map(o => [maintenant, o.source || '', o.poste, o.entreprise || '', o.lieu || '',
      o.categories.join(', '), o.raisons.join(', '), o.aConfirmer.join(' · '), o.lien, '', false, 'Nouvelle', o.id]);
    if (lignes.length) {
      const debut = sh.getLastRow() + 1;
      sh.getRange(debut, 1, lignes.length, JARVIS_COLS.length).setValues(lignes);
      sh.getRange(debut, col_('Envoyer') + 1, lignes.length, 1).insertCheckboxes();
    }
    threads.forEach(t => t.addLabel(label));
    const bilan = `${threads.length} alerte(s) lue(s), ${lignes.length} nouvelle(s) offre(s).`;
    journal_('Recherche', bilan);
    info_(bilan);
  } finally {
    lock.releaseLock();
  }
}

function envoisDuJour_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Journal');
  if (!sh || sh.getLastRow() < 2) return 0;
  const jour = d => Utilities.formatDate(new Date(d), 'Europe/Paris', 'yyyy-MM-dd');
  const auj = jour(new Date());
  return sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues()
    .filter(([d, action]) => action === 'Envoi' && jour(d) === auj).length;
}

function fichierCV_(nom, c) {
  const dossiers = DriveApp.getFoldersByName(c.dossierCV);
  if (!dossiers.hasNext()) throw Error(`Dossier Drive « ${c.dossierCV} » introuvable.`);
  const fichiers = dossiers.next().getFilesByName(nom);
  if (!fichiers.hasNext()) throw Error(`CV « ${nom} » introuvable dans « ${c.dossierCV} ».`);
  return fichiers.next();
}

function objetLigne_(r) {
  return { poste: r[col_('Poste')], entreprise: r[col_('Entreprise')], source: r[col_('Source')], secteur: r[col_('Secteur')] };
}

function envoyerCochees() {
  const ui = SpreadsheetApp.getUi(), c = conf_();
  if (PropertiesService.getScriptProperties().getProperty('ARRET'))
    return ui.alert('Les envois sont arrêtés. Menu JARVIS › Reprendre les envois pour les réactiver.');
  const sh = offres_();
  const choisies = [], ignorees = [], vues = new Set();
  lireLignes_(sh).forEach((r, i) => {
    if (r[col_('Envoyer')] !== true) return;
    const email = String(r[col_('Email recruteur')]).trim(), poste = r[col_('Poste')];
    const cle = email.toLowerCase() + '|' + poste;
    if (/^Envoyée/.test(r[col_('Statut')])) ignorees.push(`${poste} : déjà envoyée`);
    else if (!emailValide_(email)) ignorees.push(`${poste} : pas d'adresse e-mail valide`);
    else if (vues.has(cle)) ignorees.push(`${poste} : en double`);
    else { vues.add(cle); choisies.push({ ligne: i + 2, r, email }); }
  });
  const detailIgnorees = ignorees.length ? '\n\nIgnorées :\n' + ignorees.join('\n') : '';
  if (!choisies.length)
    return ui.alert('Rien à envoyer.\n\nCoche « Envoyer » sur une offre et colle l’adresse e-mail donnée dans l’annonce.' + detailIgnorees);
  const reste = c.limiteParJour - envoisDuJour_();
  if (reste <= 0) return ui.alert(`Limite du jour atteinte (${c.limiteParJour} envois). Réessaie demain.`);
  const lot = choisies.slice(0, reste);
  const liste = lot.map(x => `• ${x.r[col_('Poste')]} — ${x.r[col_('Entreprise')] || 'entreprise ?'} → ${x.email} (${nomCV_(x.r[col_('Secteur')], c)})`).join('\n');
  const attente = choisies.length > lot.length ? `\n\n${choisies.length - lot.length} autre(s) attendront demain (limite ${c.limiteParJour}/jour).` : '';
  if (ui.alert('Envoyer ces candidatures ?', liste + attente + detailIgnorees, ui.ButtonSet.YES_NO) !== ui.Button.YES) return;

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return ui.alert('Un envoi est déjà en cours.');
  let ok = 0;
  try {
    for (const x of lot) {
      const statut = sh.getRange(x.ligne, col_('Statut') + 1);
      try {
        const mail = composerMail(objetLigne_(x.r), c);
        const cv = fichierCV_(nomCV_(x.r[col_('Secteur')], c), c);
        GmailApp.sendEmail(x.email, mail.objet, mail.corps, { attachments: [cv.getBlob()], name: c.nom });
        statut.setValue('Envoyée le ' + Utilities.formatDate(new Date(), 'Europe/Paris', 'dd/MM/yyyy HH:mm'));
        sh.getRange(x.ligne, col_('Envoyer') + 1).setValue(false);
        journal_('Envoi', `${x.r[col_('Poste')]} → ${x.email}`);
        ok++;
      } catch (e) {
        statut.setValue('Erreur : ' + e.message);
        journal_('Erreur', `${x.r[col_('Poste')]} : ${e.message}`);
      }
    }
  } finally {
    lock.releaseLock();
  }
  ui.alert(`${ok} candidature(s) envoyée(s) sur ${lot.length}.`);
}

function apercuMail() {
  const ui = SpreadsheetApp.getUi(), c = conf_();
  const sh = SpreadsheetApp.getActiveSheet();
  const ligne = sh.getActiveRange().getRow();
  if (sh.getName() !== 'Offres' || ligne < 2) return ui.alert('Sélectionne une ligne de l’onglet Offres.');
  const r = sh.getRange(ligne, 1, 1, JARVIS_COLS.length).getValues()[0];
  const mail = composerMail(objetLigne_(r), c);
  ui.alert('Aperçu du mail', `À : ${r[col_('Email recruteur')] || '(adresse à coller)'}\nObjet : ${mail.objet}\nPièce jointe : ${nomCV_(r[col_('Secteur')], c)}\n\n${mail.corps}`, ui.ButtonSet.OK);
}

function supprimerDeclencheurs_() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'chercher').forEach(t => ScriptApp.deleteTrigger(t));
}

function activerAuto() {
  supprimerDeclencheurs_();
  for (const h of JARVIS_HEURES)
    ScriptApp.newTrigger('chercher').timeBased().atHour(h).everyDays(1).inTimezone('Europe/Paris').create();
  journal_('Réglage', 'Recherche auto activée (8 h, 13 h, 19 h, heure de Paris)');
  info_('Recherche auto activée : 8 h, 13 h et 19 h. Les envois restent manuels.');
}

function toutArreter() {
  supprimerDeclencheurs_();
  PropertiesService.getScriptProperties().setProperty('ARRET', '1');
  journal_('Réglage', 'Tout arrêté');
  info_('Recherche auto et envois arrêtés.');
}

function reprendre() {
  PropertiesService.getScriptProperties().deleteProperty('ARRET');
  journal_('Réglage', 'Envois réactivés');
  info_('Envois réactivés. La recherche auto reste à réactiver si tu la veux.');
}
