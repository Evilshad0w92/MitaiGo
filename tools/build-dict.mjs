// Genera assets/dict/jmdict.db a partir de JMdict (jmdict-simplified, CC BY-SA 4.0 / licencia EDRDG).
// Uso: node tools/build-dict.mjs   (lee los JSON descargados en tools/.cache)
// Incluye las ~22 000 entradas comunes con glosas en inglés y, si existen, en español.
import { readdirSync, readFileSync, rmSync, mkdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cache = join(root, 'tools', '.cache');
const out = join(root, 'assets', 'dict', 'jmdict.db');

function load(prefix) {
  const file = readdirSync(cache).find((f) => f.startsWith(prefix) && f.endsWith('.json'));
  if (!file) throw new Error(`Falta ${prefix}*.json en tools/.cache`);
  return JSON.parse(readFileSync(join(cache, file), 'utf8'));
}

/** Hasta 3 acepciones, hasta 3 glosas cada una: "comer; consumir | vivir de". */
function glosses(word, lang) {
  const senses = [];
  for (const s of word.sense) {
    const g = s.gloss.filter((x) => x.lang === lang).map((x) => x.text);
    if (g.length) senses.push(g.slice(0, 3).join('; '));
    if (senses.length === 3) break;
  }
  return senses.length ? senses.join(' | ') : null;
}

const eng = load('jmdict-eng-common');
const spa = load('jmdict-spa');
const spaById = new Map(spa.words.map((w) => [w.id, w]));

mkdirSync(dirname(out), { recursive: true });
rmSync(out, { force: true });
const db = new DatabaseSync(out);
db.exec(`
  PRAGMA journal_mode = DELETE;
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE entries (
    id INTEGER PRIMARY KEY,
    kanji TEXT,
    kana TEXT NOT NULL,
    common INTEGER NOT NULL,
    en TEXT,
    es TEXT
  );
  CREATE TABLE forms (form TEXT NOT NULL, entry_id INTEGER NOT NULL, rank INTEGER NOT NULL);
`);

const insEntry = db.prepare('INSERT INTO entries (id, kanji, kana, common, en, es) VALUES (?, ?, ?, ?, ?, ?)');
const insForm = db.prepare('INSERT INTO forms (form, entry_id, rank) VALUES (?, ?, ?)');
let n = 0;
db.exec('BEGIN');
for (const w of eng.words) {
  const kanji = w.kanji.find((k) => k.common) ?? w.kanji[0];
  const kana = w.kana.find((k) => k.common) ?? w.kana[0];
  if (!kana) continue;
  const common = [...w.kanji, ...w.kana].some((x) => x.common) ? 1 : 0;
  const es = spaById.has(w.id) ? glosses(spaById.get(w.id), 'spa') : null;
  insEntry.run(Number(w.id), kanji?.text ?? null, kana.text, common, glosses(w, 'eng'), es);
  const seen = new Set();
  for (const [i, f] of [...w.kanji, ...w.kana].entries()) {
    if (seen.has(f.text) || f.tags?.includes('sK')) continue;
    seen.add(f.text);
    insForm.run(f.text, Number(w.id), i);
  }
  n++;
}
db.exec('COMMIT');
db.exec('CREATE INDEX idx_forms_form ON forms(form)');
db.prepare('INSERT INTO meta VALUES (?, ?)').run('source', `jmdict-simplified ${eng.version}`);
db.prepare('INSERT INTO meta VALUES (?, ?)').run('dict_date', eng.dictDate);
db.exec('VACUUM');
db.close();
console.log(`${n} entradas → ${out} (${(statSync(out).size / 1e6).toFixed(1)} MB)`);
