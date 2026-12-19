// Interface de JARVIS. Le tri vient du même moteur que la CLI (src/tri.mjs).
// Tout reste sur l'appareil (localStorage) : rien n'est envoyé nulle part.
import { classer, fabriquerRapport } from '../src/tri.mjs';

const CLES = { profil: 'jarvis.profil', historique: 'jarvis.historique', offres: 'jarvis.offres' };
const lire = (cle, defaut) => {
  try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch { return defaut; }
};
const ecrire = (cle, valeur) => localStorage.setItem(cle, JSON.stringify(valeur));

const STATUTS = {
  nouvelle: 'Nouvelle',
  interessante: 'Intéressante',
  postulee: 'J’ai postulé',
  ecartee: 'Écartée'
};

const etat = {
  vue: 'nouvelle',
  filtre: null,
  demo: null,
  profilDefaut: null,
  profil: null,
  offres: lire(CLES.offres, {})
};

const $ = sel => document.querySelector(sel);
const contenu = $('#contenu');

// Crée un élément sans jamais interpréter de HTML : le texte des annonces reste du texte.
function h(tag, props = {}, ...enfants) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const e of enfants.flat()) if (e != null && e !== false) el.append(e instanceof Node ? e : String(e));
  return el;
}

function toast(message) {
  const t = $('#toast');
  t.textContent = message;
  t.classList.add('visible');
  clearTimeout(toast.minuteur);
  toast.minuteur = setTimeout(() => t.classList.remove('visible'), 4000);
}

const sauverOffres = () => ecrire(CLES.offres, etat.offres);
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const dateCourte = iso => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

// ---------- Import ----------

function extraireOffres(json) {
  if (Array.isArray(json)) return json;
  if (json && Array.isArray(json.offres)) return json.offres;
  throw Error('Le JSON doit être un tableau d’offres (ou un objet avec un champ « offres »).');
}

function importer(liste) {
  const resultats = classer(liste, etat.profil);
  const historique = lire(CLES.historique, []);
  const dejaVues = new Set(historique);
  const inedites = resultats.filter(o => !dejaVues.has(o.id)).length;
  const rapport = fabriquerRapport(resultats, historique, etat.profil.limite);
  const maintenant = new Date().toISOString();
  for (const o of rapport.offres) etat.offres[o.id] = { ...o, decouverte: maintenant, statut: 'nouvelle' };
  sauverOffres();
  ecrire(CLES.historique, rapport.historique);
  const reportees = inedites - rapport.offres.length;
  const n = rapport.offres.length;
  let msg = `${n} nouvelle${n > 1 ? 's' : ''} offre${n > 1 ? 's' : ''} sur ${liste.length} importée${liste.length > 1 ? 's' : ''}.`;
  if (reportees > 0) msg += ` ${reportees} reportée${reportees > 1 ? 's' : ''} (limite ${etat.profil.limite}) : réimporte le fichier plus tard.`;
  return msg;
}

async function validerImport(e) {
  e.preventDefault();
  const erreur = $('#import-erreur');
  erreur.hidden = true;
  try {
    const sources = [];
    for (const f of $('#in-fichier').files) sources.push(JSON.parse(await f.text()));
    const texte = $('#in-texte').value.trim();
    if (texte) sources.push(JSON.parse(texte));
    if (!sources.length) throw Error('Choisis un fichier ou colle du JSON.');
    const liste = sources.flatMap(extraireOffres);
    etat.demo = null;
    const msg = importer(liste);
    $('#dlg-import').close();
    $('#in-fichier').value = '';
    $('#in-texte').value = '';
    changerVue('nouvelle');
    toast(msg);
  } catch (err) {
    erreur.textContent = err instanceof SyntaxError ? 'JSON illisible : vérifie le fichier ou le texte collé.' : err.message;
    erreur.hidden = false;
  }
}

async function lancerDemo() {
  const offres = await (await fetch('../exemples/offres-demo.json')).json();
  etat.demo = classer(offres, etat.profil).map(o => ({ ...o, statut: 'nouvelle', decouverte: new Date().toISOString() }));
  changerVue('nouvelle');
}

// ---------- Affichage des offres ----------

function compter() {
  const n = { nouvelle: 0, suivi: 0, ecartee: 0 };
  for (const o of Object.values(etat.offres)) {
    if (o.statut === 'nouvelle') n.nouvelle++;
    else if (o.statut === 'ecartee') n.ecartee++;
    else n.suivi++;
  }
  for (const [k, v] of Object.entries(n)) {
    const el = document.querySelector(`[data-compte="${k}"]`);
    el.textContent = v || '';
  }
}

function changerStatut(id, statut) {
  const o = etat.offres[id];
  if (!o) return;
  const avant = o.statut;
  o.statut = statut;
  o.majStatut = new Date().toISOString();
  sauverOffres();
  rendre();
  toast(`« ${o.poste} » : ${STATUTS[statut]}.`);
  if (avant !== statut) annulable(id, avant);
}

function annulable(id, avant) {
  const t = $('#toast');
  const btn = h('button', { class: 'lien-toast', onclick: () => {
    etat.offres[id].statut = avant; sauverOffres(); rendre(); t.classList.remove('visible');
  } }, 'Annuler');
  t.append(' ', btn);
}

// Le moteur renvoie les mots-clés normalisés (sans accents) : on réaffiche ceux du profil.
const normaliser = v => String(v).normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function joliMot(mot) {
  for (const mots of Object.values(etat.profil.categories))
    for (const m of mots) if (normaliser(m) === mot) return m;
  return mot;
}

function carte(o, demo) {
  const action = (statut, libelle, classe) => h('button', {
    class: `btn petit ${classe || ''}`,
    disabled: demo,
    'aria-pressed': String(o.statut === statut),
    onclick: () => changerStatut(o.id, o.statut === statut && statut !== 'nouvelle' ? 'nouvelle' : statut)
  }, libelle);

  const infos = [o.contrat, o.horaires].filter(Boolean);
  return h('article', { class: `carte statut-${o.statut}` },
    h('div', { class: 'carte-tete' },
      h('div', {},
        h('h3', {}, o.poste),
        h('p', { class: 'sous' }, [o.entreprise || 'Entreprise non précisée', o.lieu].filter(Boolean).join(' · '))
      ),
      h('span', { class: 'score', title: 'Score de pertinence' }, o.score)
    ),
    h('div', { class: 'puces' },
      o.categories.map(c => h('span', { class: `puce cat cat-${c.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()}` }, c)),
      infos.map(i => h('span', { class: 'puce' }, i))
    ),
    h('p', { class: 'pourquoi' }, h('strong', {}, 'Pourquoi : '), o.raisons.map(joliMot).join(', ')),
    o.aConfirmer.length ? h('p', { class: 'avertir' }, '⚠ ', o.aConfirmer.join(' · ')) : null,
    h('p', { class: 'meta' },
      `Candidature : ${o.canal}`,
      o.source ? ` · Source : ${o.source}` : '',
      ` · Vue le ${dateCourte(o.decouverte)}`
    ),
    h('div', { class: 'carte-actions' },
      h('a', { class: 'btn petit principal', href: o.lien, target: '_blank', rel: 'noopener noreferrer' }, 'Voir l’annonce ↗'),
      action('interessante', '★ Intéressante'),
      action('postulee', '✓ J’ai postulé'),
      o.statut === 'ecartee'
        ? action('nouvelle', '↺ Remettre')
        : action('ecartee', '✕ Écarter', 'danger')
    )
  );
}

function vueOffres() {
  const demo = Boolean(etat.demo) && etat.vue === 'nouvelle';
  let liste = demo ? etat.demo : Object.values(etat.offres).filter(o =>
    etat.vue === 'suivi' ? ['interessante', 'postulee'].includes(o.statut) : o.statut === etat.vue);
  const categories = [...new Set(liste.flatMap(o => o.categories))].sort();
  if (etat.filtre && !categories.includes(etat.filtre)) etat.filtre = null;
  if (etat.filtre) liste = liste.filter(o => o.categories.includes(etat.filtre));
  liste.sort((a, b) => (etat.vue === 'suivi' ? (a.statut === 'interessante') - (b.statut === 'interessante') : 0)
    || b.score - a.score || b.decouverte.localeCompare(a.decouverte));

  const blocs = [];
  if (demo) blocs.push(h('div', { class: 'bandeau' },
    h('span', {}, h('strong', {}, 'Démo fictive'), ' — ces offres sont inventées et rien n’est enregistré.'),
    h('button', { class: 'btn petit', onclick: () => { etat.demo = null; rendre(); } }, 'Quitter la démo')));

  if (categories.length > 1) blocs.push(h('div', { class: 'filtres', role: 'group', 'aria-label': 'Filtrer par secteur' },
    h('button', { class: 'filtre', 'aria-pressed': String(!etat.filtre), onclick: () => { etat.filtre = null; rendre(); } }, 'Tous'),
    categories.map(c => h('button', { class: 'filtre', 'aria-pressed': String(etat.filtre === c),
      onclick: () => { etat.filtre = c; rendre(); } }, c))));

  if (!liste.length) blocs.push(vide());
  else blocs.push(h('div', { class: 'grille' }, liste.map(o => carte(o, demo))));
  return blocs;
}

function vide() {
  if (etat.vue === 'nouvelle') return h('section', { class: 'vide' },
    h('h2', {}, 'Aucune nouvelle offre à voir'),
    h('p', {}, 'Importe un fichier d’offres (JSON) : JARVIS garde l’événementiel, la boutique et la communication en Île-de-France, écarte l’alternance et le temps plein, et t’explique chaque choix.'),
    h('div', { class: 'boutons' },
      h('button', { class: 'btn principal', onclick: ouvrirImport }, 'Importer des offres'),
      h('button', { class: 'btn', onclick: lancerDemo }, 'Voir la démo')));
  if (etat.vue === 'suivi') return h('section', { class: 'vide' },
    h('h2', {}, 'Rien en suivi'),
    h('p', {}, 'Marque une offre « Intéressante » ou « J’ai postulé » pour la retrouver ici.'));
  return h('section', { class: 'vide' }, h('h2', {}, 'Aucune offre écartée'));
}

// ---------- Réglages ----------

function vueReglages() {
  const p = etat.profil;
  const cats = Object.entries(p.categories).map(([c, mots]) => `${c} : ${mots.join(', ')}`).join('\n');
  const err = h('p', { class: 'erreur', role: 'alert', hidden: true });
  const inLimite = h('input', { type: 'number', min: '1', max: '200', value: String(p.limite), id: 'r-limite' });
  const inDeps = h('input', { type: 'text', value: p.departements.join(', '), id: 'r-deps', inputmode: 'numeric' });
  const inCats = h('textarea', { rows: '6', id: 'r-cats' });
  inCats.value = cats;

  const enregistrer = e => {
    e.preventDefault();
    try {
      const limite = Number(inLimite.value);
      if (!Number.isInteger(limite) || limite < 1 || limite > 200) throw Error('La limite doit être un nombre entre 1 et 200.');
      const departements = inDeps.value.split(/[\s,;]+/).filter(Boolean);
      if (!departements.length || departements.some(d => !/^\d{2}$/.test(d))) throw Error('Départements : des numéros à 2 chiffres, séparés par des virgules.');
      const categories = {};
      for (const ligne of inCats.value.split('\n').map(l => l.trim()).filter(Boolean)) {
        const i = ligne.indexOf(':');
        if (i < 1) throw Error(`Ligne « ${ligne} » : écris « Secteur : mot, mot ».`);
        const mots = ligne.slice(i + 1).split(',').map(m => m.trim()).filter(Boolean);
        if (!mots.length) throw Error(`Le secteur « ${ligne.slice(0, i).trim()} » n’a aucun mot-clé.`);
        categories[ligne.slice(0, i).trim()] = mots;
      }
      if (!Object.keys(categories).length) throw Error('Il faut au moins un secteur.');
      etat.profil = { ...p, limite, departements, categories };
      ecrire(CLES.profil, etat.profil);
      toast('Réglages enregistrés. Ils s’appliquent aux prochains imports.');
      rendre();
    } catch (x) { err.textContent = x.message; err.hidden = false; }
  };

  const vues = lire(CLES.historique, []).length;
  return h('div', { class: 'reglages' },
    h('form', { class: 'panneau', onsubmit: enregistrer },
      h('h2', {}, 'Critères de tri'),
      h('label', { class: 'champ' }, 'Zone (codes départements)', inDeps),
      h('label', { class: 'champ' }, 'Secteurs et mots-clés — une ligne par secteur', inCats),
      h('label', { class: 'champ court' }, 'Nouvelles offres max. par import', inLimite),
      err,
      h('div', { class: 'boutons' },
        h('button', { class: 'btn principal', type: 'submit' }, 'Enregistrer'),
        h('button', { class: 'btn', type: 'button', onclick: () => {
          localStorage.removeItem(CLES.profil); etat.profil = structuredClone(etat.profilDefaut);
          toast('Réglages d’origine rétablis.'); rendre();
        } }, 'Rétablir les réglages d’origine'))),
    h('section', { class: 'panneau' },
      h('h2', {}, 'Mes données'),
      h('p', { class: 'aide' }, `Tout est gardé sur cet appareil uniquement : ${pluriel(Object.keys(etat.offres).length, 'offre')} suivie${Object.keys(etat.offres).length > 1 ? 's' : ''}, ${pluriel(vues, 'lien')} déjà vu${vues > 1 ? 's' : ''}. Pour passer du PC au téléphone, exporte une sauvegarde puis importe-la sur l’autre appareil.`),
      h('div', { class: 'boutons' },
        h('button', { class: 'btn', onclick: exporter }, 'Exporter une sauvegarde'),
        h('label', { class: 'btn' }, 'Restaurer une sauvegarde',
          h('input', { type: 'file', accept: '.json,application/json', class: 'cache', onchange: restaurer })),
        h('button', { class: 'btn danger', onclick: toutEffacer }, 'Tout effacer'))),
    h('p', { class: 'aide centre' }, 'JARVIS n’envoie aucune candidature et ne contacte personne. Code : ',
      h('a', { href: 'https://github.com/kaisamaadachou-dot/jarvis-jobs-etudiants', target: '_blank', rel: 'noopener' }, 'GitHub'), '.')
  );
}

function exporter() {
  const data = { app: 'jarvis-jobs-etudiants', version: 1, exporte: new Date().toISOString(),
    profil: lire(CLES.profil, null), historique: lire(CLES.historique, []), offres: etat.offres };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  h('a', { href: url, download: `jarvis-sauvegarde-${new Date().toISOString().slice(0, 10)}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function restaurer(e) {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.app !== 'jarvis-jobs-etudiants' || typeof d.offres !== 'object' || !Array.isArray(d.historique))
      throw Error();
    if (!confirm('Remplacer les données de cet appareil par cette sauvegarde ?')) return;
    if (d.profil) ecrire(CLES.profil, d.profil); else localStorage.removeItem(CLES.profil);
    ecrire(CLES.historique, d.historique);
    etat.offres = d.offres; sauverOffres();
    etat.profil = d.profil || structuredClone(etat.profilDefaut);
    toast('Sauvegarde restaurée.'); rendre();
  } catch { toast('Ce fichier n’est pas une sauvegarde JARVIS valide.'); }
}

function toutEffacer() {
  if (!confirm('Effacer toutes les offres, l’historique et les réglages de cet appareil ? C’est définitif (exporte une sauvegarde avant si besoin).')) return;
  Object.values(CLES).forEach(k => localStorage.removeItem(k));
  etat.offres = {}; etat.profil = structuredClone(etat.profilDefaut);
  toast('Données effacées.'); rendre();
}

// ---------- Navigation ----------

function rendre() {
  compter();
  contenu.replaceChildren(...(etat.vue === 'reglages' ? [vueReglages()] : vueOffres()));
}

function changerVue(vue) {
  etat.vue = vue;
  etat.filtre = null;
  document.querySelectorAll('.onglets button').forEach(b => {
    if (b.dataset.vue === vue) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  rendre();
  window.scrollTo({ top: 0 });
}

function ouvrirImport() {
  $('#import-erreur').hidden = true;
  $('#dlg-import').showModal();
}

async function demarrer() {
  etat.profilDefaut = await (await fetch('../profil.json')).json();
  etat.profil = lire(CLES.profil, null) || structuredClone(etat.profilDefaut);

  document.querySelectorAll('.onglets button').forEach(b => b.addEventListener('click', () => changerVue(b.dataset.vue)));
  $('#btn-importer').addEventListener('click', ouvrirImport);
  $('#btn-valider-import').addEventListener('click', validerImport);

  let invite = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); invite = e; $('#btn-installer').hidden = false; });
  $('#btn-installer').addEventListener('click', async () => {
    if (!invite) return;
    invite.prompt(); await invite.userChoice; invite = null; $('#btn-installer').hidden = true;
  });
  addEventListener('appinstalled', () => { $('#btn-installer').hidden = true; });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  rendre();
}

demarrer().catch(e => {
  contenu.replaceChildren(h('p', { class: 'erreur' }, 'Impossible de démarrer : ', e.message));
});
