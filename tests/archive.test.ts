/*
 * 3D-Modelle in Archiven: ZIP lesen (ungepackt und Deflate), 3MF mit Bauteilen, Verschiebungen, Farben,
 * Bambu-Filamenten und Bemalung, ZIP mit mehreren STL. Dazu Gruppen beim Umrechnen und beim Bauen.
 */
import { describe, expect, it } from 'vitest';
import { colorName, paintState, parse3MF, parseModelFile, parseZipModels } from '../src/core/mesh/archive';
import { meshGroupBlock, voxelizeMesh } from '../src/core/mesh';
import { readZip, isZip } from '../src/core/zip';
import { buildStatue } from '../src/core/voxelize';
import { buildInput, defaultSettings } from '../src/core/settings';
import type { MeshDef } from '../src/core/types';

const enc = new TextEncoder();

async function deflate(b: Uint8Array) {
  const out = new Response(new Blob([b as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new CompressionStream('deflate-raw')));
  return new Uint8Array(await out.arrayBuffer());
}

/** Kleines ZIP von Hand: Einträge ungepackt oder mit Deflate */
async function zip(files: Record<string, string | Uint8Array>, packed = true): Promise<Uint8Array> {
  const parts: Uint8Array[] = [], central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = typeof content === 'string' ? enc.encode(content) : content;
    const data = packed ? await deflate(raw) : raw, nb = enc.encode(name);
    const local = new Uint8Array(30 + nb.length), lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(8, packed ? 8 : 0, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, raw.length, true);
    lv.setUint16(26, nb.length, true);
    local.set(nb, 30);
    const c = new Uint8Array(46 + nb.length), cv = new DataView(c.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, packed ? 8 : 0, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, nb.length, true);
    cv.setUint32(42, offset, true);
    c.set(nb, 46);
    parts.push(local, data);
    central.push(c);
    offset += local.length + data.length;
  }
  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, central.length, true);
  ev.setUint16(10, central.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  const all = [...parts, ...central, end], out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}

/** Würfel von 0 bis s als 3MF-Netz */
function cubeMesh(s: number, extra = '') {
  const v = [[0, 0, 0], [s, 0, 0], [s, s, 0], [0, s, 0], [0, 0, s], [s, 0, s], [s, s, s], [0, s, s]];
  const t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return `<mesh><vertices>${v.map(p => `<vertex x="${p[0]}" y="${p[1]}" z="${p[2]}"/>`).join('')}</vertices>`
    + `<triangles>${t.map(q => `<triangle v1="${q[0]}" v2="${q[1]}" v3="${q[2]}"${extra}/>`).join('')}</triangles></mesh>`;
}

const RELS = '<Relationships><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';

function binarySTL(s: number, dx = 0) {
  const v = [[0, 0, 0], [s, 0, 0], [s, s, 0], [0, s, 0], [0, 0, s], [s, 0, s], [s, s, s], [0, s, s]].map(p => [p[0] + dx, p[1], p[2]]);
  const t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  const b = new Uint8Array(84 + 50 * t.length), dv = new DataView(b.buffer);
  dv.setUint32(80, t.length, true);
  t.forEach((q, i) => q.forEach((k, c) => v[k].forEach((x, a) => dv.setFloat32(84 + i * 50 + 12 + (c * 3 + a) * 4, x, true))));
  return b;
}

describe('ZIP', () => {
  it('liest ungepackte und gepackte Einträge', async () => {
    for (const packed of [false, true]) {
      const z = await zip({ 'a.txt': 'Hallo', 'ordner/b.txt': 'Welt'.repeat(50) }, packed);
      expect(isZip(z)).toBe(true);
      const e = readZip(z);
      expect(e.map(x => x.name)).toEqual(['a.txt', 'ordner/b.txt']);
      expect(new TextDecoder().decode(await e[1].read())).toBe('Welt'.repeat(50));
    }
  });
  it('meldet kaputte Archive verständlich', () => {
    expect(() => readZip(enc.encode('PK\x03\x04 nichts'))).toThrow(/beschädigt/);
  });
});

describe('Bemalung', () => {
  it('liest ganze Dreiecke', () => {
    expect(paintState('4')).toBe(1);
    expect(paintState('8')).toBe(2);
    expect(paintState('0C')).toBe(3);
    expect(paintState('1C')).toBe(4);
    expect(paintState('')).toBe(0);
    expect(paintState('zz')).toBe(0);
  });
});

describe('3MF', () => {
  it('setzt Bauteile mit Verschiebung zusammen', async () => {
    const model = `<?xml version="1.0"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
      <resources><object id="1" type="model">${cubeMesh(10)}</object>
      <object id="2" type="model" name="Turm"><components><component objectid="1"/><component objectid="1" transform="1 0 0 0 1 0 0 0 1 0 0 10"/></components></object></resources>
      <build><item objectid="2" transform="1 0 0 0 1 0 0 0 1 5 5 0"/></build></model>`;
    const m = await parse3MF(await zip({ '_rels/.rels': RELS, '3D/3dmodel.model': model }));
    expect(m.format).toBe('3mf');
    expect(m.triCount).toBe(24);
    let zMax = -Infinity, xMin = Infinity;
    for (let i = 0; i < m.positions.length; i += 3) { zMax = Math.max(zMax, m.positions[i + 2]); xMin = Math.min(xMin, m.positions[i]); }
    expect(zMax).toBe(20);
    expect(xMin).toBe(5);
    expect(m.groups).toHaveLength(1);
  });

  it('liest Farben aus basematerials und macht Gruppen daraus', async () => {
    const model = `<model><resources>
      <basematerials id="5"><base name="Rot" displaycolor="#C81E1EFF"/><base name="Weiß" displaycolor="#FFFFFF"/></basematerials>
      <object id="1" type="model" pid="5" pindex="1">${cubeMesh(10).replace('v3="1"/>', 'v3="1" pid="5" p1="0"/>')}</object>
      </resources><build><item objectid="1"/></build></model>`;
    const m = await parse3MF(await zip({ '3D/3dmodel.model': model }));
    expect(m.groups.map(g => g.name).sort()).toEqual(['Rot', 'Weiß']);
    expect(m.tri).toBeDefined();
    const red = m.groups.findIndex(g => g.name === 'Rot');
    expect([...m.tri!].filter(g => g === red)).toHaveLength(1);
  });

  it('nimmt Bambu-Filamente je Teil, lässt Modifier weg und liest Bemalung', async () => {
    const root = `<model><resources><object id="3" type="model"><components>
      <component p:path="/3D/Objects/object_1.model" objectid="1"/>
      <component p:path="/3D/Objects/object_1.model" objectid="2" transform="1 0 0 0 1 0 0 0 1 20 0 0"/>
      <component p:path="/3D/Objects/object_1.model" objectid="4"/></components></object></resources>
      <build><item objectid="3"/></build></model>`;
    const sub = `<model><resources><object id="1" type="model">${cubeMesh(10)}</object>
      <object id="2" type="model">${cubeMesh(10, ' paint_color="8"')}</object>
      <object id="4" type="model">${cubeMesh(30)}</object></resources></model>`;
    const config = `<config><object id="3"><metadata key="name" value="Figur"/><metadata key="extruder" value="1"/>
      <part id="1" subtype="normal_part"><metadata key="extruder" value="1"/></part>
      <part id="2" subtype="normal_part"><metadata key="extruder" value="1"/></part>
      <part id="4" subtype="modifier_part"></part></object></config>`;
    const project = JSON.stringify({ filament_colour: ['#FFFFFF', '#1E3CC8'] });
    const m = await parse3MF(await zip({
      '_rels/.rels': RELS, '3D/3dmodel.model': root, '3D/Objects/object_1.model': sub,
      'Metadata/model_settings.config': config, 'Metadata/project_settings.config': project,
    }));
    expect(m.triCount).toBe(24);
    expect(m.warnings.join()).toMatch(/Hilfskörper/);
    expect(m.groups.map(g => g.name).sort()).toEqual(['Blau', 'Weiß']);
  });

  it('meldet fehlende Teile', async () => {
    const root = `<model><resources><object id="3" type="model"><components><component p:path="/3D/Objects/fehlt.model" objectid="1"/></components></object></resources><build><item objectid="3"/></build></model>`;
    await expect(parse3MF(await zip({ '3D/3dmodel.model': root }))).rejects.toThrow(/fehlt/);
  });
});

describe('ZIP mit Modellen', () => {
  it('macht aus jeder STL ein Teil', async () => {
    const z = await zip({ 'kopf.stl': binarySTL(10), 'körper.stl': binarySTL(10, 10), '__MACOSX/._kopf.stl': 'x' });
    const m = await parseZipModels(z);
    expect(m.format).toBe('zip');
    expect(m.triCount).toBe(24);
    expect(m.groups.map(g => g.name)).toEqual(['kopf', 'körper']);
  });
  it('erkennt Archive am Inhalt', async () => {
    const z = await zip({ 'a.stl': binarySTL(10) });
    expect((await parseModelFile(z, 'download'))?.triCount).toBe(12);
    await expect(parseModelFile(await zip({ 'liesmich.txt': 'nur Text' }), 'paket.zip')).rejects.toThrow(/kein 3D-Modell/);
  });
});

describe('Gruppen beim Bauen', () => {
  it('färbt Blöcke nach der nächsten Oberfläche und nimmt ähnliche Blöcke', async () => {
    const z = await zip({ 'unten.stl': binarySTL(10), 'oben.stl': binarySTL(10).map((v, i) => v) });
    const m = await parseZipModels(z);
    // zweiten Würfel nach oben schieben
    for (let t = 12; t < 24; t++) for (let c = 0; c < 3; c++) m.positions[t * 9 + c * 3 + 2] += 10;
    const v = voxelizeMesh(m.positions, { up: 'z', height: 8, width: 1, length: 1, thin: false, tri: m.tri });
    expect(v.group).toBeDefined();
    const bottom = v.group![0], top = v.group![(7 * v.D) * v.W];
    expect(bottom).not.toBe(top);

    expect(meshGroupBlock({ name: 'Rot', rgb: [200, 30, 30] }, 'wool')).toBe('red_wool');
    expect(meshGroupBlock({ name: 'Teil' }, 'wool')).toBe('smooth_stone');
    expect(colorName([20, 60, 200])).toBe('Blau');

    const def: MeshDef = { ...m, kind: 'mesh', id: 'modell-test', name: 'Test', fileName: 'test.zip', bytes: new Uint8Array() };
    const st = { ...buildInput(defaultSettings(def)), meshH: 8, pedestal: false };
    const R = buildStatue(def, st);
    expect(R.roles.map(r => r[0]).sort()).toEqual(['oben', 'unten']);
    const swapped = buildStatue(def, { ...st, swaps: { oben: 'gold_block' } });
    expect(swapped.counts.gold_block).toBeGreaterThan(0);
  });
});
