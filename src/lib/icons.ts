/*
 * Kleine Pixel-Symbole im Stil von Minecraft-Inventarbildern, von Hand gezeichnet.
 * Jede Zeile ist eine Pixelreihe, jedes Zeichen ein Pixel; „.“ bleibt durchsichtig.
 */

export interface PixelArt { palette: Record<string, string>; rows: string[] }

export const ICONS = {
  /** 3D-Modell: Grasblock */
  grass: {
    palette: { L: '#8CC45C', G: '#6DA544', g: '#4E8A2F', D: '#8B5E3C', d: '#6B452A', s: '#A87A52' },
    rows: [
      'LGGLGGGLGGLG',
      'GGgGGLGGgGGG',
      'GgGGgGGgGGgG',
      'gDgGDgGDgGgD',
      'DDDgDDdDDgDD',
      'DsDDDDDDsDDD',
      'DDDdDDsDDDdD',
      'DdDDDDDDDdDD',
      'DDDsDDdDDDDs',
      'sDDDDdDDsDDD',
      'DDdDDDDsDDdD',
      'DDDDsDDDDDDD',
    ],
  },
  /** Ebenenplan: Karte mit Raster, ein Feld ist markiert */
  map: {
    palette: { b: '#7A5C2E', P: '#EADBA9', q: '#BFA86F', k: '#5E6E76', a: '#E07B39' },
    rows: [
      'bbbbbbbbbbbbb',
      'bPPqPPqPPqPPb',
      'bPPqPPqPPqPPb',
      'bqqqqqqqqqqqb',
      'bPPqkkqaaqPPb',
      'bPPqkkqaaqPPb',
      'bqqqqqqqqqqqb',
      'bkkqkkqkkqkkb',
      'bkkqkkqkkqkkb',
      'bqqqqqqqqqqqb',
      'bPPqkkqPPqkkb',
      'bPPqkkqPPqkkb',
      'bbbbbbbbbbbbb',
    ],
  },
  /** Materialliste: Truhe */
  chest: {
    palette: { o: '#2B1D0E', h: '#C68A47', W: '#A0692E', w: '#7C4F1F', l: '#E2E2E2', L: '#8F8F8F' },
    rows: [
      'oooooooooooo',
      'ohhhhhhhhhWo',
      'oWWWWWWWWWwo',
      'oWWWWWWWWWwo',
      'owwwwllwwwwo',
      'ooooolLooooo',
      'ohWWWLLWWWWo',
      'oWWWWWWWWWwo',
      'oWWWWWWWWWwo',
      'oWWWWWWWWWwo',
      'owwwwwwwwwwo',
      'oooooooooooo',
    ],
  },
  /** Befehle: Befehlsblock mit Eingabezeile */
  command: {
    palette: { f: '#9C6430', F: '#D08C4A', S: '#2B2723', t: '#EDE6D2', c: '#B8B8B8' },
    rows: [
      'ffffffffffff',
      'fFFFFFFFFFFf',
      'fFSSSSSSSSFf',
      'fFSSSSSSSSFf',
      'fFStSSSSSSFf',
      'fFSStSSSSSFf',
      'fFStSttSSSFf',
      'fFSSSSSSSSFf',
      'fFSSSSSSSSFf',
      'fFFFFFFFFFFf',
      'fFcFFFFFFcFf',
      'ffffffffffff',
    ],
  },
  /** Als Datei: Buch */
  book: {
    palette: { o: '#2A160B', C: '#8B4A26', c: '#6A3519', g: '#E0B13A', P: '#EDE3C8', p: '#C9BC98' },
    rows: [
      '..oooooooooo',
      '.oCCCCCCCCCo',
      'ocCCCCCCCCCo',
      'ocCCgggggCCo',
      'ocCCCCCCCCCo',
      'ocCCgggCCCCo',
      'ocCCCCCCCCCo',
      'ocCCCCCCCCCo',
      'ocoooooooooo',
      'ocPPPPPPPPPo',
      'ocpppppppppo',
      '.oooooooooo.',
    ],
  },
  /** Kopf: Katze (rot getigert) */
  cat: {
    palette: { O: '#E8892B', o: '#B5611A', P: '#E89AA6', W: '#F3EDE4', E: '#7BC043', k: '#1B1B1B' },
    rows: [
      'OO........OO',
      'OPO......OPO',
      'OPOOOOOOOOPO',
      'OOOoOOOOoOOO',
      'OOOOoOOoOOOO',
      'OEkOOOOOOkEO',
      'OEkOOOOOOkEO',
      'OOOOOPPOOOOO',
      'oOOOWWWWOOOo',
      'OOOWWWWWWOOO',
      '.OOOWWWWOOO.',
      '..OOOOOOOO..',
    ],
  },
  /** Kopf: Kuh (schwarzbunt) */
  cow: {
    palette: { H: '#D9D2C0', W: '#F2F2F0', K: '#1E1E1E', k: '#111111', P: '#E7A0AE', p: '#9C5562' },
    rows: [
      '.H........H.',
      '.HH......HH.',
      '..WWWKKWWW..',
      'KKWWKKKKWWKK',
      'KKWkWWWWkWKK',
      '..WWWWWKKW..',
      '..WWWWKKKW..',
      '..PPPPPPPP..',
      '..PpPPPPpP..',
      '..PPPPPPPP..',
      '...PPPPPP...',
      '............',
    ],
  },
  /** Kopf für geladene Vorlagen und Bauwerke: Steinziegel */
  bricks: {
    palette: { S: '#A8A8A8', s: '#8E8E8E', d: '#5E5E5E' },
    rows: [
      'SSSSSSdSSSSS',
      'SsssssdSssss',
      'SsssssdSssss',
      'dddddddddddd',
      'SSSdSSSSSSdS',
      'SssdSsssssdS',
      'SssdSsssssdS',
      'dddddddddddd',
      'SSSSSSdSSSSS',
      'SsssssdSssss',
      'SsssssdSssss',
      'dddddddddddd',
    ],
  },
} satisfies Record<string, PixelArt>;

export type IconName = keyof typeof ICONS;

/** Pixel zu waagerechten Streifen zusammenfassen: weniger Rechtecke, keine feinen Spalten beim Skalieren */
export function pixelRuns(art: PixelArt): { x: number; y: number; w: number; fill: string }[] {
  const out: { x: number; y: number; w: number; fill: string }[] = [];
  art.rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let w = 1;
      while (row[x + w] === ch) w++;
      if (ch !== '.') out.push({ x, y, w, fill: art.palette[ch as keyof typeof art.palette] });
      x += w;
    }
  });
  return out;
}

/** Hell- und Dunkelstufen eines Blocks für die kleinen Würfel: oben heller, rechts dunkler */
export function shade(hex: string, f: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const ch = (v: number) => Math.round(f >= 1 ? v + (255 - v) * (f - 1) : v * f);
  const r = ch((n >> 16) & 255), g = ch((n >> 8) & 255), b = ch(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
