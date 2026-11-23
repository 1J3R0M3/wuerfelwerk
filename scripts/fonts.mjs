/* Erzeugt src/fonts.css aus den Fontsource-Paketen. Aufruf im Projektordner: node scripts/fonts.mjs */
import { readFileSync, writeFileSync } from 'node:fs';
const want = { 'ibm-plex-sans': [400, 500, 600], 'ibm-plex-mono': [400, 500], 'pixelify-sans': [500, 700] };
let out = `/*
 * Schriften vom eigenen Webspace statt von Google Fonts: Besucher-IP-Adressen gehen so nicht an Google.
 * Erzeugt mit scripts/fonts.mjs aus den Fontsource-Paketen, nur Latein und erweitertes Latein, nur woff2.
 * Der Browser lädt eine Datei erst, wenn Zeichen aus ihrem Bereich vorkommen.
 */
`;
const field = (block, name) => {
  const a = block.indexOf(name + ': ');
  if (a < 0) throw new Error(name + ' fehlt');
  return block.slice(a + name.length + 2, block.indexOf(';', a));
};
for (const [pkg, weights] of Object.entries(want)) for (const w of weights) {
  const css = readFileSync(`node_modules/@fontsource/${pkg}/${w}.css`, 'utf8');
  for (const sub of ['latin-ext', 'latin']) {
    const a = css.indexOf(`/* ${pkg}-${sub}-${w}-normal */`);
    if (a < 0) throw new Error(`${pkg} ${sub} ${w} fehlt`);
    const block = css.slice(a, css.indexOf('}', a));
    const family = field(block, 'font-family'), range = field(block, 'unicode-range');
    out += `\n@font-face {\n  font-family: ${family};\n  font-style: normal;\n  font-weight: ${w};\n  font-display: swap;\n  src: url('../node_modules/@fontsource/${pkg}/files/${pkg}-${sub}-${w}-normal.woff2') format('woff2');\n  unicode-range: ${range};\n}\n`;
  }
}
writeFileSync('src/fonts.css', out);
