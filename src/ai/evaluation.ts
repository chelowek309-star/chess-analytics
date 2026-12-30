import { Chess, type Square } from 'chess.js';
import { extractFeatures, type GamePhase, type PositionFeatures } from './features';
import { PIECE_CP } from './see';
import type { Language, LocalizedText } from '../types';

export interface PositionFactor {
  key: string;
  side: 'w' | 'b';
  cp: number; // signed contribution to White's score
  label: LocalizedText;
  detail: LocalizedText;
  squares: string[];
}

export interface PositionalAssessment {
  phase: GamePhase;
  scoreCp: number;
  factors: PositionFactor[];
  focusSquares: string[];
  summaries: Record<Language, string>;
}

type Color = 'w' | 'b';
const FILES = 'abcdefgh';
const flip = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const sign = (c: Color) => (c === 'w' ? 1 : -1);
const rankOf = (sq: Square) => Number(sq[1]);
const fileOf = (sq: Square) => FILES.indexOf(sq[0]);
const sqAt = (file: number, rank: number): Square => `${FILES[file]}${rank}` as Square;
const isLight = (sq: Square) => (fileOf(sq) + rankOf(sq)) % 2 === 0;

interface SideData {
  pawns: Square[];
  knights: Square[];
  bishops: Square[];
  rooks: Square[];
  queens: Square[];
  king: Square;
}

function collect(chess: Chess, color: Color): SideData {
  const d: SideData = { pawns: [], knights: [], bishops: [], rooks: [], queens: [], king: 'e1' };
  for (let r = 1; r <= 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = sqAt(f, r);
      const p = chess.get(sq);
      if (!p || p.color !== color) continue;
      if (p.type === 'p') d.pawns.push(sq);
      else if (p.type === 'n') d.knights.push(sq);
      else if (p.type === 'b') d.bishops.push(sq);
      else if (p.type === 'r') d.rooks.push(sq);
      else if (p.type === 'q') d.queens.push(sq);
      else if (p.type === 'k') d.king = sq;
    }
  }
  return d;
}

function pushFactor(
  out: PositionFactor[],
  side: Color,
  key: string,
  cp: number,
  label: LocalizedText,
  detail: LocalizedText,
  squares: string[],
) {
  if (cp === 0) return;
  out.push({
    key, side, cp: cp * sign(side), label, detail, squares: [...new Set(squares)].slice(0, 4),
  });
}

function pawnStructure(chess: Chess, me: SideData, them: SideData, color: Color, phase: GamePhase, out: PositionFactor[]) {
  const byFile: number[][] = Array.from({ length: 8 }, () => []);
  for (const sq of me.pawns) byFile[fileOf(sq)].push(rankOf(sq));
  for (const f of byFile) f.sort((a, b) => a - b);

  // Pawn islands
  let islands = 0;
  for (let f = 0; f < 8; f++) {
    if (byFile[f].length === 0 || (f > 0 && byFile[f - 1].length === 0)) islands++;
  }
  if (islands >= 3) {
    pushFactor(out, flip(color), 'pawnIslands', (islands - 2) * 10, // Pass-2 audit: weak separation, down-weighted
      {
        ru: 'Пешечные острова', en: 'Pawn islands', uk: 'Пішачні острови', de: 'Bauerninseln',
        es: 'Islas de peones', fr: 'Îlots de pions',
      },
      {
        ru: `У ${color === 'w' ? 'белых' : 'чёрных'} ${islands} пешечные группы — слабости труднее защищать.`,
        en: `${color === 'w' ? 'White' : 'Black'} have ${islands} pawn islands — weaknesses are harder to defend.`,
        uk: `У ${color === 'w' ? 'білих' : 'чорних'} ${islands} пішачкових групи — слабкості важче захищати.`,
        de: `${color === 'w' ? 'Weiß' : 'Schwarz'} hat ${islands} Bauerninseln — Schwächen sind schwerer zu verteidigen.`,
        es: `Las ${color === 'w' ? 'blancas' : 'negras'} tienen ${islands} islas de peones: las debilidades son más difíciles de defender.`,
        fr: `Les ${color === 'w' ? 'blancs' : 'noirs'} ont ${islands} îlots de pions — les faiblesses sont plus difficiles à défendre.`,
      },
      me.pawns.slice(0, 3));
  }

  // Backward pawns: no friendly pawn on adjacent files ahead, and square in front attacked by enemy pawn
  const backward: Square[] = [];
  for (const sq of me.pawns) {
    const f = fileOf(sq), r = rankOf(sq);
    const dir = color === 'w' ? 1 : -1;
    const ahead = byFile[f].some((x) => (x - r) * dir > 0);
    if (ahead) continue;
    const neighbourAhead = (f > 0 && byFile[f - 1].some((x) => (x - r) * dir > 0))
      || (f < 7 && byFile[f + 1].some((x) => (x - r) * dir > 0));
    const front = sqAt(f, r + dir);
    if (!neighbourAhead && front && chess.isAttacked(front, flip(color))) backward.push(sq);
  }
  if (backward.length) {
    pushFactor(out, flip(color), 'backwardPawns', backward.length * 8, // Pass-2 audit: ~0 marginal signal at 22cp
      {
        ru: 'Отсталые пешки', en: 'Backward pawns', uk: 'Відсталі пішки', de: 'Rückständige Bauern',
        es: 'Peones atrasados', fr: 'Pions arriérés',
      },
      {
        ru: `Отсталая пешка на ${backward[0]} не может продвинуться без потери.`,
        en: `The backward pawn on ${backward[0]} cannot advance safely.`,
        uk: `Відсталий пішак на ${backward[0]} не може просунутися без втрати.`,
        de: `Der rückständige Bauer auf ${backward[0]} kann nicht ohne Verlust vorrücken.`,
        es: `El peón atrasado en ${backward[0]} no puede avanzar sin perder.`,
        fr: `Le pion arriéré en ${backward[0]} ne peut pas avancer sans perte.`,
      },
      backward);
  }

  // Passed pawns with rank-dependent bonus
  const enemyFiles = new Set(them.pawns.map(fileOf));
  const passed = me.pawns.filter((sq) => {
    const f = fileOf(sq), r = rankOf(sq);
    const dir = color === 'w' ? 1 : -1;
    for (let df = -1; df <= 1; df++) {
      const nf = f + df;
      if (nf < 0 || nf > 7) continue;
      if (them.pawns.some((e) => fileOf(e) === nf && (rankOf(e) - r) * dir > 0)) return false;
    }
    return enemyFiles.size >= 0;
  });
  if (passed.length) {
    let bonus = 0;
    let topSq = passed[0];
    let topRank = 0;
    for (const sq of passed) {
      const advanced = color === 'w' ? rankOf(sq) : 9 - rankOf(sq);
      const protectedPawn = chess.isAttacked(sq, color);
      bonus += 14 + advanced * advanced * 6 + (protectedPawn ? 22 : 0);
      if (advanced > topRank) { topRank = advanced; topSq = sq; }
    }
    pushFactor(out, color, 'passedPawns', bonus,
      {
        ru: 'Проходные пешки', en: 'Passed pawns', uk: 'Прохідні пішки', de: 'Freibauern',
        es: 'Peones pasados', fr: 'Pions passés',
      },
      {
        ru: `Проходная на ${topSq} (${topRank}-й ряд) — реальный кандидат на превращение.`,
        en: `A passed pawn on ${topSq} (rank ${topRank}) is a genuine promotion candidate.`,
        uk: `Прохідний на ${topSq} (${topRank}-й розряд) — реальний кандидат на перетворення.`,
        de: `Ein Freibauer auf ${topSq} (Reihe ${topRank}) ist ein echter Umwandlungskandidat.`,
        es: `Un peón pasado en ${topSq} (fila ${topRank}) es un candidato real a la coronación.`,
        fr: `Un pion passé en ${topSq} (rangée ${topRank}) est un véritable candidat à la promotion.`,
      },
      passed);
  }

  // Pawn majority on kingside / queenside
  const myWing = me.pawns.filter((sq) => fileOf(sq) >= 4).length;
  const theirWing = them.pawns.filter((sq) => fileOf(sq) >= 4).length;
  if (phase === 'endgame' && Math.abs(myWing - theirWing) >= 2) {
    const side = myWing > theirWing ? color : flip(color);
    pushFactor(out, side, 'pawnMajority', Math.abs(myWing - theirWing) * 28,
      {
        ru: 'Пешечное большинство', en: 'Pawn majority', uk: 'Пішкова більшість', de: 'Bauernmehrheit',
        es: 'Mayoría de peones', fr: 'Majorité de pions',
      },
      {
        ru: `Большинство на королевском фланге (+${Math.abs(myWing - theirWing)} пешки) создаёт проходную в эндшпиле.`,
        en: `A +${Math.abs(myWing - theirWing)} pawn majority on the kingside creates a passed pawn in the endgame.`,
        uk: `Більшість на королівському фланзі (+${Math.abs(myWing - theirWing)} пішки) створює прохідного в ендшпілі.`,
        de: `Die Bauernmehrheit am Königsflügel (+${Math.abs(myWing - theirWing)}) schafft im Endspiel einen Freibauern.`,
        es: `La mayoría de peones en el flanco de rey (+${Math.abs(myWing - theirWing)}) crea un peón pasado en el final.`,
        fr: `La majorité de pions à l’aile roi (+${Math.abs(myWing - theirWing)}) crée un pion passé en finale.`,
      },
      side === color ? me.pawns.filter((sq) => fileOf(sq) >= 4) : them.pawns.filter((sq) => fileOf(sq) >= 4));
  }
}

function kingSafety(chess: Chess, me: SideData, them: SideData, color: Color, phase: GamePhase, out: PositionFactor[]) {
  if (phase === 'endgame') {
    const dist = Math.abs(fileOf(me.king) - 3.5) + Math.abs(rankOf(me.king) - 4.5);
    const theirDist = Math.abs(fileOf(them.king) - 3.5) + Math.abs(rankOf(them.king) - 4.5);
    if (Math.abs(dist - theirDist) >= 1) {
      const better = dist < theirDist ? color : flip(color);
      pushFactor(out, better, 'kingActivity', Math.abs(dist - theirDist) * 32,
        {
          ru: 'Активность короля', en: 'King activity', uk: 'Активність короля', de: 'Königaktivität',
          es: 'Actividad del rey', fr: 'Activité du roi',
        },
        {
          ru: `Король ${better === 'w' ? 'белых' : 'чёрных'} ближе к центру (${better === 'w' ? me.king : them.king}) — в эндшпиле это фигура.`,
          en: `The ${better === 'w' ? 'White' : 'Black'} king is closer to the centre (${better === 'w' ? me.king : them.king}) — a key endgame asset.`,
          uk: `Король ${better === 'w' ? 'білих' : 'чорних'} ближче до центру (${better === 'w' ? me.king : them.king}) — в ендшпілі це фігура.`,
          de: `Der ${better === 'w' ? 'weiße' : 'schwarze'} König steht näher am Zentrum (${better === 'w' ? me.king : them.king}) — im Endspiel ist er eine Figur.`,
          es: `El rey ${better === 'w' ? 'blanco' : 'negro'} está más cerca del centro (${better === 'w' ? me.king : them.king}): en el final es una pieza.`,
          fr: `Le roi ${better === 'w' ? 'blanc' : 'noir'} est plus proche du centre (${better === 'w' ? me.king : them.king}) — en finale, c’est une pièce.`,
        },
        [better === 'w' ? me.king : them.king]);
    }
    return;
  }
  const kf = fileOf(me.king), kr = rankOf(me.king);
  const dir = color === 'w' ? 1 : -1;
  let shield = 0;
  let openNear = 0;
  for (let df = -1; df <= 1; df++) {
    const f = kf + df;
    if (f < 0 || f > 7) { openNear++; continue; }
    const front = me.pawns.find((sq) => fileOf(sq) === f && (rankOf(sq) - kr) * dir > 0);
    if (!front) openNear++;
    else if ((rankOf(front) - kr) * dir <= 2) shield++;
  }
  if (openNear >= 2) {
    pushFactor(out, flip(color), 'kingShelter', openNear * 16,
      {
        ru: 'Ослабленный щит короля', en: 'Weakened king shelter', uk: 'Послаблений щит короля', de: 'Geschwächter Königsschutz',
        es: 'Protección del rey debilitada', fr: 'Bouclier du roi affaibli',
      },
      {
        ru: `У короля на ${me.king} открыто ${openNear} линии рядом — мишень для атаки.`,
        en: `The king on ${me.king} has ${openNear} exposed adjacent files — an attacking target.`,
        uk: `У короля на ${me.king} відкрито ${openNear} лінії поруч — ціль для атаки.`,
        de: `Der König auf ${me.king} hat ${openNear} offene Linien daneben — ein Angriffsziel.`,
        es: `El rey en ${me.king} tiene ${openNear} líneas abiertas junto a él: un objetivo de ataque.`,
        fr: `Le roi en ${me.king} a ${openNear} lignes ouvertes à côté de lui — une cible d’attaque.`,
      },
      [me.king]);
  } else if (shield >= 2) {
    pushFactor(out, color, 'kingShelter', shield * 6,
      {
        ru: 'Надёжный щит короля', en: 'Solid king shelter', uk: 'Надійний щит короля', de: 'Solider Königsschutz',
        es: 'Protección sólida del rey', fr: 'Bouclier du roi solide',
      },
      {
        ru: `Пешечный щит вокруг ${me.king} ограничено ${shield} пешками.`,
        en: `The pawn shield around ${me.king} holds ${shield} pawns.`,
        uk: `Пішачковий щит навколо ${me.king} тримає ${shield} пішки.`,
        de: `Der Bauernschild um ${me.king} hält ${shield} Bauern.`,
        es: `La barrera de peones alrededor de ${me.king} se mantiene con ${shield} peones.`,
        fr: `Le bouclier de pions autour de ${me.king} tient avec ${shield} pions.`,
      },
      [me.king]);
  }

  // Attack units: enemy heavy/minor pieces aimed at king zone
  let attackers = 0;
  const zone: Square[] = [];
  for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) {
    const f = kf + df, r = kr + dr;
    if (f >= 0 && f < 8 && r >= 1 && r <= 8) zone.push(sqAt(f, r));
  }
  for (const sq of zone) {
    if (chess.isAttacked(sq, flip(color))) attackers++;
  }
  if (attackers >= 3) {
    pushFactor(out, flip(color), 'kingAttack', (attackers - 2) * 16,
      {
        ru: 'Давление на короля', en: 'King pressure', uk: 'Тиск на короля', de: 'Druck auf den König',
        es: 'Presión sobre el rey', fr: 'Pression sur le roi',
      },
      {
        ru: `${attackers} полей в зоне короля ${me.king} под боем — атака назревает.`,
        en: `${attackers} squares around the king on ${me.king} are attacked — an attack is building.`,
        uk: `${attackers} полів у зоні короля ${me.king} під боєм — атака назріває.`,
        de: `${attackers} Felder rund um den König auf ${me.king} sind angegriffen — ein Angriff baut sich auf.`,
        es: `${attackers} casillas alrededor del rey en ${me.king} están bajo ataque: el ataque se está gestando.`,
        fr: `${attackers} cases autour du roi en ${me.king} sont attaquées — une attaque se prépare.`,
      },
      zone.filter((sq) => chess.isAttacked(sq, flip(color))));
  }
}

function pieceActivity(chess: Chess, me: SideData, them: SideData, color: Color, out: PositionFactor[], feat: PositionFeatures) {
  if (me.bishops.length >= 2) {
    pushFactor(out, color, 'bishopPair', 22, // Pass-2 audit: weak marginal separation
      {
        ru: 'Пара слонов', en: 'Bishop pair', uk: 'Пара слонів', de: 'Läuferpaar',
        es: 'Pareja de alfiles', fr: 'Paire de fous',
      },
      {
        ru: 'Два слона контролируют оба цвета и усиливают давление на открытой доске.',
        en: 'Two bishops cover both colours and gain value on an open board.',
        uk: 'Два слони контролюють обидва кольори та посилюють тиск на відкритій дошці.',
        de: 'Zwei Läufer decken beide Farben ab und gewinnen auf offenem Brett an Wert.',
        es: 'Dos alfiles cubren ambos colores y ganan valor en un tablero abierto.',
        fr: 'Deux fous couvrent les deux couleurs et gagnent de la valeur sur un échiquier ouvert.',
      },
      me.bishops);
  }
  // Bad bishop: many friendly centre pawns on the bishop's colour
  for (const bsq of me.bishops) {
    const sameColor = me.pawns.filter((p) => isLight(p) === isLight(bsq) && fileOf(p) >= 2 && fileOf(p) <= 5).length;
    if (sameColor >= 3) {
      pushFactor(out, flip(color), 'badBishop', (sameColor - 2) * 6, // Pass-2 audit: negative separation, minimised
        {
          ru: 'Плохой слон', en: 'Bad bishop', uk: 'Поганий слон', de: 'Schlechter Läufer',
          es: 'Alfil malo', fr: 'Fou faible',
        },
        {
          ru: `Слон на ${bsq} упирается в собственные пешки того же цвета.`,
          en: `The bishop on ${bsq} is restricted by friendly pawns on the same colour.`,
          uk: `Слон на ${bsq} впирається у власні пішки того самого кольору.`,
          de: `Der Läufer auf ${bsq} wird durch eigene Bauern gleicher Farbe eingeschränkt.`,
          es: `El alfil en ${bsq} está limitado por peones propios del mismo color.`,
          fr: `Le fou en ${bsq} est gêné par ses propres pions de la même couleur.`,
        },
        [bsq]);
      break;
    }
  }
  // Knight outpost: defended by pawn, no enemy pawn can attack it
  for (const nsq of me.knights) {
    const r = rankOf(nsq), f = fileOf(nsq);
    const advanced = color === 'w' ? r : 9 - r;
    if (advanced < 4 || !chess.isAttacked(nsq, color)) continue;
    const dir = color === 'w' ? 1 : -1;
    const canBeChased = [-1, 1].some((df) => them.pawns.some((p) =>
      fileOf(p) === f + df && (rankOf(p) - r) * dir > 0));
    if (!canBeChased) {
      pushFactor(out, color, 'outpost', 36,
        {
          ru: 'Конь на аванпосте', en: 'Knight outpost', uk: 'Кінь на аванпості', de: 'Springer auf Vorposten',
          es: 'Caballo en avanzada', fr: 'Cavalier en avant-poste',
        },
        {
          ru: `Конь на ${nsq} защищён пешкой и не может быть прогнан вражечной пешкой.`,
          en: `The knight on ${nsq} is pawn-protected and cannot be driven away by a pawn.`,
          uk: `Кінь на ${nsq} захищений пішаком і не може бути прогнаним ворожим пішаком.`,
          de: `Der Springer auf ${nsq} ist durch einen Bauern geschützt und kann nicht von einem Bauern vertrieben werden.`,
          es: `El caballo en ${nsq} está protegido por un peón y no puede ser expulsado por un peón enemigo.`,
          fr: `Le cavalier en ${nsq} est protégé par un pion et ne peut pas être chassé par un pion ennemi.`,
        },
        [nsq]);
      break;
    }
  }
  // Rooks on open / semi-open files and 7th rank
  for (const rsq of me.rooks) {
    const f = fileOf(rsq);
    const ownPawn = me.pawns.some((p) => fileOf(p) === f);
    const enemyPawn = them.pawns.some((p) => fileOf(p) === f);
    if (!ownPawn && !enemyPawn) {
      pushFactor(out, color, 'openFileRook', 18,
        {
          ru: 'Ладья на открытой линии', en: 'Rook on an open file', uk: 'Тура на відкритій лінії', de: 'Turm auf offener Linie',
          es: 'Torre en columna abierta', fr: 'Tour sur colonne ouverte',
        },
        {
          ru: `Ладья на ${rsq} стоит на полностью открытой линии.`,
          en: `The rook on ${rsq} occupies a fully open file.`,
          uk: `Тура на ${rsq} стоїть на повністю відкритій лінії.`,
          de: `Der Turm auf ${rsq} steht auf einer völlig offenen Linie.`,
          es: `La torre en ${rsq} ocupa una columna completamente abierta.`,
          fr: `La tour en ${rsq} occupe une colonne entièrement ouverte.`,
        },
        [rsq]);
      break;
    }
  }
  if (me.rooks.some((sq) => rankOf(sq) === (color === 'w' ? 7 : 2))) {
    const r7 = me.rooks.find((sq) => rankOf(sq) === (color === 'w' ? 7 : 2))!;
    pushFactor(out, color, 'seventhRank', 40,
      {
        ru: 'Ладья на 7-м ряду', en: 'Rook on the seventh rank', uk: 'Тура на 7-му розряді', de: 'Turm auf der 7. Reihe',
        es: 'Torre en la séptima fila', fr: 'Tour en septième rangée',
      },
      {
        ru: `Ладья на ${r7} атакует пешки и отрезает короля соперника.`,
        en: `The rook on ${r7} hits enemy pawns and confines the opposing king.`,
        uk: `Тура на ${r7} атакує пішки та відрізає короля суперника.`,
        de: `Der Turm auf ${r7} greift Bauern an und schränkt den gegnerischen König ein.`,
        es: `La torre en ${r7} ataca peones y confina al rey rival.`,
        fr: `La tour en ${r7} attaque les pions et confine le roi adverse.`,
      },
      [r7]);
  }
  // Mobility differential (features are already computed once by assessPosition)
  const mine = color === 'w' ? feat.white.mobility : feat.black.mobility;
  const theirs = color === 'w' ? feat.black.mobility : feat.white.mobility;
  if (Math.abs(mine - theirs) >= 6) {
    const better = mine > theirs ? color : flip(color);
    pushFactor(out, better, 'mobility', Math.min(Math.abs(mine - theirs) * 3, 60),
      {
        ru: 'Подвижность фигур', en: 'Piece mobility', uk: 'Рухливість фігур', de: 'Figurenmobilität',
        es: 'Movilidad de las piezas', fr: 'Mobilité des pièces',
      },
      {
        ru: `Разница в подвижности: ${Math.abs(mine - theirs)} ходов в пользу ${better === 'w' ? 'белых' : 'чёрных'}.`,
        en: `Mobility edge of ${Math.abs(mine - theirs)} legal moves for ${better === 'w' ? 'White' : 'Black'}.`,
        uk: `Різниця в рухливості: ${Math.abs(mine - theirs)} ходів на користь ${better === 'w' ? 'білих' : 'чорних'}.`,
        de: `Mobilitätsvorteil von ${Math.abs(mine - theirs)} legalen Zügen für ${better === 'w' ? 'Weiß' : 'Schwarz'}.`,
        es: `Ventaja de movilidad de ${Math.abs(mine - theirs)} jugadas legales para ${better === 'w' ? 'las blancas' : 'las negras'}.`,
        fr: `Avantage de mobilité de ${Math.abs(mine - theirs)} coups légaux pour ${better === 'w' ? 'les blancs' : 'les noirs'}.`,
      },
      []);
  }
}

/** Explainable factor model of a position, independent of Stockfish's centipawn output. */
export function assessPosition(fen: string, ply?: number): PositionalAssessment {
  const chess = new Chess(fen);
  const parts = fen.split(' ');
  const approxPly = ply ?? ((Number(parts[5] ?? 1) - 1) * 2 + (parts[1] === 'b' ? 1 : 0));
  const feat = extractFeatures(fen, approxPly);
  const factors: PositionFactor[] = [];
  const white = collect(chess, 'w');
  const black = collect(chess, 'b');
  for (const color of ['w', 'b'] as Color[]) {
    const me = color === 'w' ? white : black;
    const them = color === 'w' ? black : white;
    pawnStructure(chess, me, them, color, feat.phase, factors);
    kingSafety(chess, me, them, color, feat.phase, factors);
    pieceActivity(chess, me, them, color, factors, feat);
  }
  // Merge repeated factors of the same key/side (keep strongest)
  const merged = new Map<string, PositionFactor>();
  for (const f of factors) {
    const k = `${f.side}|${f.key}`;
    const prev = merged.get(k);
    if (!prev || Math.abs(f.cp) > Math.abs(prev.cp)) merged.set(k, f);
  }
  const rankedAll = [...merged.values()].sort((a, b) => Math.abs(b.cp) - Math.abs(a.cp));
  const ranked = rankedAll.slice(0, 6);
  // Pass-2: the score sums all merged factors (display still shows top 6).
  const scoreCp = Math.max(-900, Math.min(900, rankedAll.reduce((sum, f) => sum + f.cp, 0)));
  const top = ranked[0];
  const leaderName: Record<Language, string> = {
    ru: scoreCp >= 0 ? 'белые' : 'чёрные',
    en: scoreCp >= 0 ? 'White' : 'Black',
    uk: scoreCp >= 0 ? 'білі' : 'чорні',
    de: scoreCp >= 0 ? 'Weiß' : 'Schwarz',
    es: scoreCp >= 0 ? 'las blancas' : 'las negras',
    fr: scoreCp >= 0 ? 'les blancs' : 'les noirs',
  };
  const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
  const summaries: Record<Language, string> = {
    ru: top
      ? `Ключевой фактор: ${lowerFirst(top.label.ru)} (${leaderName.ru}).`
      : 'Позиция без выраженных структурных перевесов.',
    en: top
      ? `Key factor: ${lowerFirst(top.label.en)} (${leaderName.en}).`
      : 'No pronounced structural imbalance.',
    uk: top
      ? `Ключовий фактор: ${lowerFirst(top.label.uk)} (${leaderName.uk}).`
      : 'Позиція без виражених структурних переваг.',
    de: top
      ? `Schlüsselfaktor: ${top.label.de} (${leaderName.de}).`
      : 'Kein ausgeprägtes strukturelles Ungleichgewicht.',
    es: top
      ? `Factor clave: ${lowerFirst(top.label.es)} (${leaderName.es}).`
      : 'Sin desequilibrio estructural pronunciado.',
    fr: top
      ? `Facteur clé : ${lowerFirst(top.label.fr)} (${leaderName.fr}).`
      : 'Aucun déséquilibre structurel prononcé.',
  };
  return {
    phase: feat.phase,
    scoreCp,
    factors: ranked,
    focusSquares: ranked.flatMap((f) => f.squares).slice(0, 5),
    summaries,
  };
}

export function factorScoreLabel(cp: number): string {
  const signChar = cp > 0 ? '+' : '−';
  return `${signChar}${(Math.abs(cp) / 100).toFixed(1)}`;
}

export const MATERIAL_CP = PIECE_CP;
