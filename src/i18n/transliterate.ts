/** Deterministic Latin -> Cyrillic transliteration for historical player and event names. */
const DIGRAPHS: Record<string, string> = {
  sch: 'ш', ch: 'ч', sh: 'ш', th: 'т', ph: 'ф', qu: 'кв', ck: 'к', kh: 'х',
  zh: 'ж', ts: 'ц', tz: 'ц', ds: 'дс', ng: 'нг', gn: 'нь',
  ae: 'э', oe: 'ё', eu: 'ев', au: 'ау', ei: 'эй', ie: 'ие', ai: 'ай', oo: 'у', ee: 'и',
};

const LETTERS: Record<string, string> = {
  a: 'а', b: 'б', c: 'к', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'х', i: 'и', j: 'дж',
  k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', q: 'к', r: 'р', s: 'с', t: 'т',
  u: 'у', v: 'в', w: 'в', x: 'кс', y: 'й', z: 'з',
  á: 'а', à: 'а', â: 'а', ä: 'а', ã: 'а', å: 'о', æ: 'э',
  é: 'е', è: 'е', ê: 'е', ë: 'ё',
  í: 'и', ì: 'и', î: 'и', ï: 'и',
  ó: 'о', ò: 'о', ô: 'о', ö: 'ё', õ: 'о', ø: 'ё', œ: 'ё',
  ú: 'у', ù: 'у', û: 'у', ü: 'ю',
  ý: 'й', ÿ: 'й', ñ: 'нь', ç: 'ц', š: 'ш', ž: 'ж', č: 'ч', ł: 'л',
};

interface TranslitTable {
  digraphs: Record<string, string>;
  letters: Record<string, string>;
  skiFrom: string;
  skiTo: string;
  tskiFrom: string;
  tskiTo: string;
}

const RU_TABLE: TranslitTable = {
  digraphs: DIGRAPHS, letters: LETTERS,
  skiFrom: 'ски', skiTo: 'ский', tskiFrom: 'цки', tskiTo: 'цкий',
};

/** Ukrainian Cyrillic adaptation: і/ї where Russian has и, е where Russian has ё/э. */
const UK_TABLE: TranslitTable = {
  digraphs: { ...DIGRAPHS, oe: 'е', ae: 'е', ie: 'іе' },
  letters: { ...LETTERS, i: 'і', 'ï': 'ї', 'ë': 'е', 'ö': 'е', 'ø': 'е', 'œ': 'е' },
  skiFrom: 'скі', skiTo: 'ський', tskiFrom: 'цкі', tskiTo: 'цький',
};

function transcribeWord(word: string, table: TranslitTable): string {
  const lower = word.toLowerCase();
  const upper = word === word.toUpperCase() && word.length > 1;
  const cap = word[0] === word[0].toUpperCase() && word[0] !== word[0].toLowerCase();
  let out = '';
  for (let i = 0; i < lower.length; i++) {
    const tri = lower.slice(i, i + 3);
    const bi = lower.slice(i, i + 2);
    if (table.digraphs[tri]) { out += table.digraphs[tri]; i += 2; continue; }
    if (table.digraphs[bi]) { out += table.digraphs[bi]; i += 1; continue; }
    out += table.letters[lower[i]] ?? lower[i];
  }
  // Common East-European surname endings read more naturally in Cyrillic.
  if (cap && !upper) {
    if (out.endsWith(table.skiFrom)) return out.slice(0, -table.skiFrom.length) + table.skiTo;
    if (out.endsWith(table.tskiFrom)) return out.slice(0, -table.tskiFrom.length) + table.tskiTo;
    if (out.endsWith('ов')) return out; // already Slavic-looking
  }
  if (upper) return out.toUpperCase();
  if (cap) return out.charAt(0).toUpperCase() + out.slice(1);
  return out;
}

export function transliterateRu(value: string): string {
  if (!/[A-Za-zÀ-ÿ]/.test(value)) return value;
  return value.replace(/[A-Za-zÀ-ÿßŒœÆæ]+/g, (word) => transcribeWord(word, RU_TABLE));
}

export function transliterateUk(value: string): string {
  if (!/[A-Za-zÀ-ÿ]/.test(value)) return value;
  return value.replace(/[A-Za-zÀ-ÿßŒœÆæ]+/g, (word) => transcribeWord(word, UK_TABLE));
}
