import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { classer, fabriquerRapport } from './tri.mjs';

const args = process.argv.slice(2);
const demo = args.length === 1 && args[0] === '--demo';
const importer = args[0] === '--import' && args.length === 2;
const read = async file => JSON.parse(await readFile(file,'utf8'));

try {
  if (!demo && !importer) throw Error('Usage : node src/cli.mjs --demo | --import <fichier.json>');
  const profil = await read(new URL('../profil.json',import.meta.url));
  const offres = await read(demo ? new URL('../exemples/offres-demo.json',import.meta.url) : resolve(args[1]));
  const resultats = classer(offres,profil);
  const dir = resolve('.sortie');
  const hpath = join(dir,'historique.json');
  let historique = [];
  if (!demo) {
    try { historique = await read(hpath); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (!Array.isArray(historique) || historique.some(v => typeof v !== 'string')) throw Error('Historique invalide.');
  }
  const rapport = fabriquerRapport(resultats,historique,profil.limite);
  const sortie = {mode:demo?'Démo fictive':'Aperçu local',envoi:rapport.envoi,offres:rapport.offres};
  const json = JSON.stringify(sortie,null,2);
  if (!demo) {
    await mkdir(dir,{recursive:true});
    await writeFile(join(dir,'rapport.json'),json+'\n','utf8');
    const tmp = join(dir,'historique.tmp');
    await writeFile(tmp,JSON.stringify(rapport.historique)+'\n','utf8');
    await rename(tmp,hpath);
  }
  console.log(json);
} catch (e) { console.error(e.message); process.exitCode = 1; }
