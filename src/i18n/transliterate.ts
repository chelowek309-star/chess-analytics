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

function transcribeWord(word: string): string {
  const lower = word.toLowerCase();
  const upper = word === word.toUpperCase() && word.length > 1;
  const cap = word[0] === word[0].toUpperCase() && word[0] !== word[0].toLowerCase();
  let out = '';
  for (let i = 0; i < lower.length; i++) {
    const tri = lower.slice(i, i + 3);
    const bi = lower.slice(i, i + 2);
    if (DIGRAPHS[tri]) { out += DIGRAPHS[tri]; i += 2; continue; }
    if (DIGRAPHS[bi]) { out += DIGRAPHS[bi]; i += 1; continue; }
    out += LETTERS[lower[i]] ?? lower[i];
  }
  // Common East-European surname endings read more naturally in Russian.
  if (cap && !upper) {
    if (out.endsWith('ски')) return out.slice(0, -3) + 'ский';
    if (out.endsWith('цки')) return out.slice(0, -3) + 'цкий';
    if (out.endsWith('ов')) return out; // already Russian-looking
  }
  if (upper) return out.toUpperCase();
  if (cap) return out.charAt(0).toUpperCase() + out.slice(1);
  return out;
}

export function transliterateRu(value: string): string {
  if (!/[A-Za-zÀ-ÿ]/.test(value)) return value;
  return value.replace(/[A-Za-zÀ-ÿßŒœÆæ]+/g, (word) => transcribeWord(word));
}
