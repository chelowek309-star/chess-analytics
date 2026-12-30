/**
 * Canonical player display names for the catalog.
 *
 * The compressed archive (and some seeds) accumulated many display variants of
 * the same player: bare surnames ("Kasparov"), initials ("G. Kasparov",
 * "M Tal"), spelling variants ("Gary Kasparov", "Anatoli Karpov") and junk
 * suffixes from old PGN files ("Timofeev Rus", "Gmf Roschina Rus").
 * `canonicalPlayerName` folds the frequent, unambiguous cases to one form.
 *
 * Deliberately NOT merged (different people or ambiguous):
 * - bare "Lasker" — Emanuel Lasker (Em) vs Edward Lasker (Ed) cannot be told apart;
 * - bare "Bronstein" — David I Bronstein vs Luis Bronstein;
 * - "Luis Bronstein", "Edward Lasker", "Otakar Pachman", "Hannes Olafsson" stay as-is.
 */
export const SURNAME_CANONICAL: Record<string, string> = {
  petrosian: 'Tigran V Petrosian',
  smyslov: 'Vassily Smyslov',
  spassky: 'Boris V Spassky',
  tal: 'Mihail Tal',
  geller: 'Efim P Geller',
  portisch: 'Lajos Portisch',
  gligoric: 'Svetozar Gligoric',
  fischer: 'Robert James Fischer',
  botvinnik: 'Mikhail Botvinnik',
  larsen: 'Bent Larsen',
  alekhine: 'Alexander Alekhine',
  kasparov: 'Garry Kasparov',
  keres: 'Paul Keres',
  reshevsky: 'Samuel Herman Reshevsky',
  karpov: 'Anatoly Karpov',
  szabo: 'Laszlo Szabo',
  euwe: 'Max Euwe',
  steinitz: 'William Steinitz',
  polugaevsky: 'Lev Polugaevsky',
  filip: 'Miroslav Filip',
  huebner: 'Robert Huebner',
  pachman: 'Ludek Pachman',
  benko: 'Pal C Benko',
  panno: 'Oscar Panno',
  hort: 'Vlastimil Hort',
  capablanca: 'Jose Raul Capablanca',
  ivkov: 'Borislav Ivkov',
  stahlberg: 'Gideon Stahlberg',
  torre: 'Eugenio Torre',
  kramnik: 'Vladimir Kramnik',
  taimanov: 'Mark E Taimanov',
  uhlmann: 'Wolfgang Uhlmann',
  najdorf: 'Miguel Najdorf',
  kotov: 'Alexander Kotov',
  boleslavsky: 'Isaak Boleslavsky',
  matanovic: 'Aleksandar Matanovic',
  timman: 'Jan H Timman',
  bogoljubow: 'Efim Bogoljubow',
  aronian: 'Levon Aronian',
  anand: 'Viswanathan Anand',
  olafsson: 'Fridrik Olafsson',
  averbakh: 'Yuri L Averbakh',
  gheorghiu: 'Florin Gheorghiu',
  morphy: 'Paul Morphy',
};

/** Exact variant -> canonical (matched case-insensitively). */
export const PLAYER_ALIASES: Record<string, string> = {
  'gary kasparov': 'Garry Kasparov',
  'kasparov garry': 'Garry Kasparov',
  'tigran petrosian': 'Tigran V Petrosian',
  'boris spassky': 'Boris V Spassky',
  'efim geller': 'Efim P Geller',
  'david bronstein': 'David I Bronstein',
  'mikhail tal': 'Mihail Tal',
  'vasily smyslov': 'Vassily Smyslov',
  'bobby fischer': 'Robert James Fischer',
  'bobby gm fischer': 'Robert James Fischer',
  'samuel reshevsky': 'Samuel Herman Reshevsky',
  'an karpov': 'Anatoly Karpov',
  'anatoli karpov': 'Anatoly Karpov',
  'em lasker': 'Emanuel Lasker',
  'ed lasker': 'Edward Lasker',
  'jose capablanca': 'Jose Raul Capablanca',
  'josé raúl capablanca': 'Jose Raul Capablanca',
  'jan timman': 'Jan H Timman',
  'vishwanathan anand': 'Viswanathan Anand',
  'vishy anand': 'Viswanathan Anand',
  'kramnik vladimir': 'Vladimir Kramnik',
};

const surnameOf = (name: string): string => {
  const toks = name.split(/\s+/).filter(Boolean);
  return (toks[toks.length - 1] || '').toLowerCase().replace(/[^a-z]/g, '');
};

export function canonicalPlayerName(raw: string): string {
  let name = (raw || '').trim().replace(/\s+/g, ' ');
  if (!name) return name;
  // Junk from old PGN files: glued country token and title prefixes.
  name = name.replace(/\s+Rus\.?$/i, '').replace(/^(Gmf|Wgm)\s+/i, '').trim();
  const alias = PLAYER_ALIASES[name.toLowerCase()];
  if (alias) return alias;
  const surname = surnameOf(name);
  const canonical = SURNAME_CANONICAL[surname];
  if (canonical) {
    // Bare surname -> dominant full form ("Kasparov" -> "Garry Kasparov").
    if (!name.includes(' ')) return canonical;
    // Initial form with matching initial ("G. Kasparov", "M Tal", "E Bogoljubow").
    const initial = name.match(/^([A-Za-z])\.?\s+/);
    if (initial && canonical[0].toLowerCase() === initial[1].toLowerCase()) return canonical;
  }
  return name;
}
