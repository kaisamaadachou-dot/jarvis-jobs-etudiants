// Génère les icônes PNG de l'appli (app/icons) sans dépendance : node tools/icones.mjs
import { deflateSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = buf => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};

const FOND = [11, 18, 32], CYAN = [56, 214, 255], BLANC = [230, 250, 255];

// Couleur d'un point (coordonnées 0..1) : fond plein + « réacteur » centré, dans la zone sûre des icônes masquables.
function couleur(x, y) {
  const d = Math.hypot(x - 0.5, y - 0.5);
  if (d < 0.085) return BLANC;
  if (d > 0.15 && d < 0.185) return CYAN;
  if (d > 0.23 && d < 0.3) {
    const a = (Math.atan2(y - 0.5, x - 0.5) + Math.PI) / (2 * Math.PI);
    return (a * 6) % 1 < 0.78 ? CYAN : FOND;
  }
  return FOND;
}

function png(taille) {
  const S = 4, lignes = [];
  for (let y = 0; y < taille; y++) {
    const row = Buffer.alloc(1 + taille * 3);
    for (let x = 0; x < taille; x++) {
      const acc = [0, 0, 0];
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
        const c = couleur((x + (sx + 0.5) / S) / taille, (y + (sy + 0.5) / S) / taille);
        acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2];
      }
      for (let i = 0; i < 3; i++) row[1 + x * 3 + i] = Math.round(acc[i] / (S * S));
    }
    lignes.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(taille, 0); ihdr.writeUInt32BE(taille, 4);
  ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.concat(lignes))), chunk('IEND', Buffer.alloc(0))
  ]);
}

const dir = new URL('../app/icons/', import.meta.url);
await mkdir(dir, { recursive: true });
for (const t of [180, 192, 512]) await writeFile(new URL(`icon-${t}.png`, dir), png(t));
console.log('Icônes écrites dans app/icons');
