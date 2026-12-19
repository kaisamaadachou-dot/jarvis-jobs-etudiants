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

export function classer(offres, profil, now = Date.now()) {
  if (!Array.isArray(offres)) throw Error('Le fichier doit contenir un tableau JSON.');
  if (!Array.isArray(profil.departements) || !Number.isInteger(profil.limite) || profil.limite < 1)
    throw Error('Profil invalide : départements ou limite.');
  const resultats = [];
  for (const o of offres) {
    if (!o || !validText(o.poste)) continue;
    const link = lireLien(o.lien);
    if (!link || ['fermee','pourvue','expiree','closed','filled','cancelled'].includes(norm(o.statut))) continue;
    if (Number.isFinite(Date.parse(o.expiration)) && Date.parse(o.expiration) <= now) continue;
    const poste = norm(o.poste), desc = norm(o.description);
    const contrat = norm(o.contrat), rythme = norm(o.rythme);
    const texte = [poste, contrat, rythme].join(' ');
    if (['alternance','apprentissage','contrat de professionnalisation','stage','temps plein','35 h','35h','39 h','39h']
      .some(term => includes(texte, term))) continue;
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
    resultats.push({
      ...link, poste:o.poste, entreprise:validText(o.entreprise),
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
  // Déduplication par lien, adaptée de job-alert-bot (licence MIT).
  const seen = new Set();
  return resultats.filter(o => !seen.has(o.id) && Boolean(seen.add(o.id)));
}

export function fabriquerRapport(resultats, historique, limite) {
  const existants = new Set(historique);
  const offres = resultats.filter(o => !existants.has(o.id)).slice(0,limite);
  return { envoi:false, offres, historique:[...existants,...offres.map(o => o.id)] };
}
