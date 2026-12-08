/*
 * 3D-Ansicht der Werkstatt (Three.js). Alles liegt in Modelleinheiten der Vorlage: x nach rechts (Osten),
 * y nach oben, die Figur schaut nach −z. Die gebauten Blöcke werden passend skaliert darübergelegt.
 *
 * Zwei Darstellungen: „Blöcke“ zeigt, was gebaut wird, und die gewählte Form durchscheinend darüber.
 * „Formen“ zeigt die glatten Grundformen in ihren Farben, wie in einem Modellierprogramm.
 */

import {
  AmbientLight, BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DirectionalLight, DoubleSide,
  EdgesGeometry, GridHelper, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D,
  OrthographicCamera, Quaternion, Raycaster, Scene, SphereGeometry, Vector2, Vector3, WebGLRenderer, type Material,
} from 'three';
import type { NumPart, NumSpot, V3 } from '../core/editor/doc';
import type { Handle } from '../core/editor/handles';
import type { BuildResult } from '../core/types';
import { parseColor, type Theme } from './canvas';
import { shellMesh, statueMesh } from './mesh';
import { geometry, rgb01, voxelMaterial, type BrushCursor } from './scene3d';

export interface PartView { n: NumPart | null; mirror: boolean; color: string; active: boolean }
export interface SpotView { kind: 'eye' | 'nose'; i: number; s: NumSpot }

export interface Camera { yaw: number; pitch: number; zoom: number; target: V3; top: boolean }

export interface EditorInput {
  R: BuildResult | null;
  /** Blockgröße in Modelleinheiten */
  step: number;
  parts: PartView[];
  spots: SpotView[];
  /** Ebene, auf die Augen und Nase gemalt werden (vorderste Stelle der Figur) */
  spotZ: number;
  sel: { kind: 'part' | 'eye' | 'nose'; i: number } | null;
  handles: Handle[];
  hoverHandle: string | null;
  shapes: boolean;
  cam: Camera;
  /** Größe der Figur für den Maßstab der Ansicht */
  radius: number;
  /** Block-Pinsel: Vorschau, wo ein Block entsteht, übermalt wird oder verschwindet */
  cursor?: BrushCursor | null;
  /** Quader, Kugel oder Linie in Arbeit: alle betroffenen Stellen (Rasterkoordinaten) */
  shape?: { cells: readonly V3[]; kind: BrushCursor['kind']; hex: string } | null;
  /** nur bis zu dieser Ebene zeigen; null: alle */
  layer?: number | null;
  /** von schwebenden Leisten verdeckte Ränder in Pixeln: die Figur steht in der Mitte der freien Fläche */
  pad?: { l: number; r: number; t: number; b: number };
}

export type Pick =
  | { type: 'handle'; id: string }
  | { type: 'part'; i: number; mirrored: boolean; point: V3 }
  | { type: 'spot'; kind: 'eye' | 'nose'; i: number; mirrored: boolean; point: V3 };

export interface EditorScene {
  draw(input: EditorInput, th: Theme, w: number, h: number): void;
  pick(px: number, py: number): Pick | null;
  /** Punkt auf der Ebene durch p, die zur Kamera zeigt; px/py in CSS-Pixeln */
  onViewPlane(px: number, py: number, p: V3): V3;
  /** Strahl unter einem Bildpunkt in Rasterkoordinaten der zuletzt gezeigten Blöcke (Block x reicht von x bis x+1) */
  gridRay(px: number, py: number): { o: V3; d: V3 };
  /** Pixel je Modelleinheit */
  readonly scale: number;
  dispose(): void;
}

const ERASE = '#e5484d';

/* ---------- Formen als Dreiecksnetze ---------- */

const SPHERE = new SphereGeometry(1, 40, 24);

function deform(f: (v: Vector3) => void): BufferGeometry {
  const g = SPHERE.clone(), p = g.getAttribute('position') as BufferAttribute, v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    f(v);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  // Die Kopie erbt sonst die Hüllkugel der Einheitskugel: Klicks und das Ausblenden außerhalb des Bildes gingen daneben
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

function cylinderBetween(a: V3, b: V3, r: number): Mesh {
  const A = new Vector3(...a), B = new Vector3(...b), L = A.distanceTo(B);
  const g = new CylinderGeometry(r, r, Math.max(L, 1e-4), 24, 1, true);
  const m = new Mesh(g);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  if (L > 1e-6) m.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), B.clone().sub(A).normalize()));
  return m;
}

/** Netz(e) einer Form, ohne Material */
function shapeMeshes(n: NumPart): Mesh[] {
  switch (n.shape) {
    case 'ellipsoid':
      return [new Mesh(deform(v => v.set(n.c[0] + v.x * n.r[0], Math.max(0, n.c[1] + v.y * n.r[1] / (v.y < 0 ? n.k : 1)), n.c[2] + v.z * n.r[2])))];
    case 'superellipsoid':
      return [new Mesh(deform(v => {
        const s = (Math.abs(v.x) ** n.p + Math.abs(v.y) ** n.p + Math.abs(v.z) ** n.p) ** (1 / n.p);
        v.set(n.c[0] + v.x / s * n.r[0], n.c[1] + v.y / s * n.r[1], n.c[2] + v.z / s * n.r[2]);
      }))];
    case 'tube': {
      const out: Mesh[] = n.pts.map(p => { const m = new Mesh(SPHERE); m.position.set(...p); m.scale.setScalar(n.r); return m; });
      for (let i = 0; i + 1 < n.pts.length; i++) out.push(cylinderBetween(n.pts[i], n.pts[i + 1], n.r));
      return out;
    }
    case 'pyramid': {
      const { b, h, hw, hd, tilt, pad } = n, y1 = b[1] + h, w0 = hw + pad;
      const P = [
        [b[0] - w0, b[1], b[2] - hd], [b[0] + w0, b[1], b[2] - hd], [b[0] + w0, b[1], b[2] + hd], [b[0] - w0, b[1], b[2] + hd],
        [b[0] + tilt - pad, y1, b[2] - hd], [b[0] + tilt + pad, y1, b[2] - hd], [b[0] + tilt + pad, y1, b[2] + hd], [b[0] + tilt - pad, y1, b[2] + hd],
      ];
      const I = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(I.flatMap(i => P[i])), 3));
      g.computeVertexNormals();
      return [new Mesh(g)];
    }
  }
}

function disposeTree(o: Object3D) {
  o.traverse(c => {
    if (c instanceof Mesh) {
      if (c.geometry !== SPHERE) c.geometry.dispose();
      (Array.isArray(c.material) ? c.material : [c.material]).forEach((m: Material) => m.dispose());
    }
  });
}

/* ---------- Szene ---------- */

/** CSS-Farbe aus dem Farbschema (auch rgba) als Three.js-Farbe */
function css(v: string, fallback: string) {
  const c = parseColor(v || fallback);
  return new Color(c[0] / 255, c[1] / 255, c[2] / 255);
}

export function createEditorScene(canvas: HTMLCanvasElement): EditorScene | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch {
    return null;
  }
  renderer.setClearColor(0x000000, 0);
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());

  const scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, 1, 4000);
  scene.add(new AmbientLight(0xffffff, 1.4));
  const sun = new DirectionalLight(0xffffff, 1.9);
  sun.position.set(-3, 6, -4);
  scene.add(sun);

  const voxMat = voxelMaterial(), voxels = new Mesh(new BufferGeometry(), voxMat);
  const voxGroup = new Group();
  // Pinsel-Vorschau im Raster: durchscheinender Block mit Kanten
  const box = new BoxGeometry(1, 1, 1), ghostMat = new MeshBasicMaterial({ transparent: true, depthWrite: false }), lineMat = new LineBasicMaterial();
  const ghost = new Mesh(box, ghostMat), lines = new LineSegments(new EdgesGeometry(box), lineMat);
  ghost.renderOrder = lines.renderOrder = 4;
  voxGroup.add(voxels, ghost, lines);
  // Vorschau einer Pinselform: Außenhaut aller Stellen, leicht vor den vorhandenen Flächen
  const shapeMat = new MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: DoubleSide });
  const shapeMesh = new Mesh(new BufferGeometry(), shapeMat);
  shapeMesh.renderOrder = 5;
  voxGroup.add(shapeMesh);
  let lastShape: readonly V3[] | null = null;
  const shapes = new Group(), spots = new Group(), handles = new Group();
  let grid = new GridHelper(40, 40);
  scene.add(grid, voxGroup, shapes, spots, handles);

  let lastR: BuildResult | null = null, lastLayer = -2, lastShapes = '', lastSpots = '', lastHandles = '', lastGrid = '';
  let pxPerUnit = 1, cw = 1, ch = 1;

  function setCamera(c: Camera, radius: number, w: number, h: number, pad = { l: 0, r: 0, t: 0, b: 0 }) {
    const fw = Math.max(120, w - pad.l - pad.r), fh = Math.max(120, h - pad.t - pad.b);
    // Mitte der freien Fläche gegenüber der Bildmitte
    const sx = (pad.r - pad.l) / 2, sy = (pad.t - pad.b) / 2;
    pxPerUnit = Math.min(fw, fh) * 0.42 / Math.max(2, radius) * c.zoom;
    camera.left = (-w / 2 + sx) / pxPerUnit;
    camera.right = (w / 2 + sx) / pxPerUnit;
    camera.top = (h / 2 + sy) / pxPerUnit;
    camera.bottom = (-h / 2 + sy) / pxPerUnit;
    camera.updateProjectionMatrix();
    const t = new Vector3(...c.target), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    if (c.top) {
      camera.position.copy(t).add(new Vector3(0, 1000, 0));
      camera.up.set(0, 0, -1);
    } else {
      camera.position.copy(t).addScaledVector(new Vector3(-Math.sin(c.yaw) * cp, sp, -Math.cos(c.yaw) * cp), 1000);
      camera.up.set(0, 1, 0);
    }
    camera.lookAt(t);
    camera.updateMatrixWorld();
  }

  function buildShapes(inp: EditorInput, accent: string) {
    disposeTree(shapes);
    shapes.clear();
    inp.parts.forEach((p, i) => {
      if (!p.n || !p.active) return;
      const selected = inp.sel?.kind === 'part' && inp.sel.i === i;
      // Blöcke: nur die gewählte Form, durchscheinend und immer sichtbar. Formen: alle, deckend.
      const visible = inp.shapes || selected;
      const mat = inp.shapes
        ? new MeshLambertMaterial({ color: new Color(p.color), emissive: selected ? css(accent, '#e67e22') : new Color(0, 0, 0), emissiveIntensity: selected ? 0.45 : 0, side: DoubleSide })
        : new MeshBasicMaterial({ color: css(accent, '#e67e22'), transparent: true, opacity: 0.22, depthTest: false, depthWrite: false, side: DoubleSide });
      const make = (mirrored: boolean) => {
        const g = new Group();
        for (const m of shapeMeshes(p.n!)) { m.material = mat; m.userData = { part: i, mirrored }; g.add(m); }
        if (mirrored) g.scale.set(-1, 1, 1);
        g.visible = visible;
        g.renderOrder = selected && !inp.shapes ? 5 : 0;
        g.traverse(o => { o.renderOrder = g.renderOrder; });
        shapes.add(g);
      };
      make(false);
      if (p.mirror) make(true);
    });
  }

  function buildSpots(inp: EditorInput, accent: string) {
    disposeTree(spots);
    spots.clear();
    for (const sp of inp.spots) {
      const selected = inp.sel?.kind === sp.kind && inp.sel.i === sp.i;
      const visible = inp.shapes || selected;
      const mat = new MeshBasicMaterial({ color: selected ? css(accent, '#e67e22') : new Color(sp.kind === 'eye' ? '#111111' : '#7a4a4a'), side: DoubleSide, depthTest: !selected, transparent: true, opacity: inp.shapes ? 1 : 0.8 });
      for (const mirrored of sp.s.mirror ? [false, true] : [false]) {
        const m = new Mesh(new CircleGeometry(1, 24), mat);
        m.position.set((mirrored ? -1 : 1) * sp.s.x, sp.s.y, inp.spotZ - 0.02);
        m.scale.set(Math.max(0.01, sp.s.rx), Math.max(0.01, sp.s.ry), 1);
        m.rotation.y = Math.PI;
        m.userData = { spot: sp.kind, i: sp.i, mirrored, pickable: visible };
        m.visible = visible;
        m.renderOrder = 6;
        spots.add(m);
      }
    }
  }

  function buildHandles(inp: EditorInput, accent: string) {
    disposeTree(handles);
    handles.clear();
    const view = new Vector3();
    camera.getWorldDirection(view);
    for (const hd of inp.handles) {
      // Anfasser, deren Achse fast zur Kamera zeigt, lägen auf der Mitte: weglassen
      if (hd.axis && Math.abs(view.dot(new Vector3(...hd.axis))) > 0.92) continue;
      // weißes Quadrat mit dunklem Rand: auf hellen Blöcken wie auf der farbigen Form gut zu sehen
      const hot = inp.hoverHandle === hd.id, size = (hot ? 13 : 10) / pxPerUnit;
      const m = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: hot ? css(accent, '#e67e22') : new Color(1, 1, 1), depthTest: false, depthWrite: false }));
      const rim = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial({ color: new Color(0.08, 0.08, 0.08), depthTest: false, depthWrite: false }));
      m.position.set(...hd.pos);
      m.scale.setScalar(size);
      m.quaternion.copy(camera.quaternion);
      m.userData = { handle: hd.id };
      m.renderOrder = 11;
      rim.scale.setScalar(1 + 4 / (size * pxPerUnit));
      rim.renderOrder = 10;
      m.add(rim);
      handles.add(m);
    }
  }

  const raycaster = new Raycaster();
  function ray(px: number, py: number) {
    raycaster.setFromCamera(new Vector2(px / cw * 2 - 1, -(py / ch) * 2 + 1), camera);
    return raycaster;
  }

  return {
    get scale() { return pxPerUnit; },

    draw(inp, th, w, h) {
      cw = w; ch = h;
      setCamera(inp.cam, inp.radius, w, h, inp.pad);
      const accent = th.accent || '#e67e22';

      // Blöcke in Modelleinheiten: Gitterblock g → Modell (g − Ursprung − ½) · Blockgröße (x), (g − Ursprung) · Blockgröße (y, z)
      voxGroup.visible = !inp.shapes && !!inp.R;
      const layer = inp.layer ?? -1;
      if (inp.R && (inp.R !== lastR || layer !== lastLayer)) {
        voxels.geometry.dispose();
        voxels.geometry = geometry(layer >= 0 ? statueMesh(inp.R, layer, true) : statueMesh(inp.R));
        lastR = inp.R;
        lastLayer = layer;
      }
      const sh = inp.shape;
      shapeMesh.visible = !!sh?.cells.length;
      if (sh && sh.cells !== lastShape) {
        shapeMesh.geometry.dispose();
        const g = new BufferGeometry();
        g.setAttribute('position', new BufferAttribute(shellMesh(sh.cells), 3));
        shapeMesh.geometry = g;
        lastShape = sh.cells;
      }
      if (sh) {
        shapeMat.color = new Color(sh.kind === 'erase' ? ERASE : sh.hex);
        shapeMat.opacity = sh.kind === 'erase' ? 0.45 : 0.6;
      }
      const cur = sh ? null : inp.cursor;
      ghost.visible = lines.visible = !!cur;
      if (cur) {
        const grow = cur.kind === 'add' ? 1 : 1.06;
        ghost.position.set(cur.cell[0] + 0.5, cur.cell[1] + 0.5, cur.cell[2] + 0.5);
        ghost.scale.setScalar(grow);
        ghostMat.color = new Color(cur.kind === 'erase' ? ERASE : cur.hex);
        ghostMat.opacity = cur.kind === 'erase' ? 0.4 : 0.6;
        lines.position.copy(ghost.position);
        lines.scale.setScalar(grow + 0.01);
        lineMat.color = css(cur.kind === 'erase' ? ERASE : accent, '#e67e22');
      }
      if (inp.R) {
        const [ox, oy, oz] = inp.R.origin, s = inp.step;
        voxGroup.scale.setScalar(s);
        voxGroup.position.set(-(ox + 0.5) * s, -oy * s, -oz * s);
      }
      const edge = parseColor(th.edge), fade = Math.min(1, Math.max(0, (pxPerUnit * inp.step - 3) / 3));
      voxMat.uniforms.uEdge.value = rgb01(edge);
      voxMat.uniforms.uEdgeA.value = edge[3] * fade;
      voxMat.uniforms.uAccent.value = rgb01(parseColor(accent));

      const gk = `${th.grid}|${th.gridStrong}|${Math.ceil(inp.radius)}`;
      if (gk !== lastGrid) {
        scene.remove(grid);
        grid.geometry.dispose();
        (grid.material as Material).dispose();
        const size = Math.max(16, Math.ceil(inp.radius * 3 / 2) * 2);
        grid = new GridHelper(size, size, css(th.gridStrong, '#888888'), css(th.grid, '#444444'));
        const gm = grid.material as LineBasicMaterial;
        gm.transparent = true;
        gm.opacity = 0.7;
        grid.position.y = -0.001;
        scene.add(grid);
        lastGrid = gk;
      }

      const sk = JSON.stringify([inp.parts, inp.sel, inp.shapes, accent]);
      if (sk !== lastShapes) { buildShapes(inp, accent); lastShapes = sk; }
      const pk = JSON.stringify([inp.spots, inp.spotZ, inp.sel, inp.shapes, accent]);
      if (pk !== lastSpots) { buildSpots(inp, accent); lastSpots = pk; }
      const hk = JSON.stringify([inp.handles, inp.hoverHandle, inp.cam, pxPerUnit, accent]);
      if (hk !== lastHandles) { buildHandles(inp, accent); lastHandles = hk; }

      renderer.setPixelRatio(window.devicePixelRatio || 1);
      renderer.setSize(w, h, false);
      renderer.render(scene, camera);
    },

    pick(px, py) {
      // Anfasser nach Abstand auf dem Bildschirm: so trifft man sie auch knapp daneben
      let best: string | null = null, bd = 11 * 11;
      for (const o of handles.children) {
        const v = o.position.clone().project(camera), x = (v.x + 1) / 2 * cw, y = (1 - v.y) / 2 * ch, d = (x - px) ** 2 + (y - py) ** 2;
        if (d < bd) { bd = d; best = o.userData.handle; }
      }
      if (best) return { type: 'handle', id: best };
      const r = ray(px, py);
      const hits = [
        ...r.intersectObjects(spots.children.filter(o => o.userData.pickable), false),
        ...r.intersectObjects(shapes.children, true),
      ].sort((a, b) => a.distance - b.distance);
      const hit = hits[0];
      if (!hit) return null;
      const p = hit.point, point: V3 = [p.x, p.y, p.z], u = hit.object.userData;
      if (u.spot) return { type: 'spot', kind: u.spot, i: u.i, mirrored: u.mirrored, point };
      return { type: 'part', i: u.part, mirrored: u.mirrored, point };
    },

    gridRay(px, py) {
      const r = ray(px, py).ray, s = voxGroup.scale.x || 1, q = voxGroup.position;
      return { o: [(r.origin.x - q.x) / s, (r.origin.y - q.y) / s, (r.origin.z - q.z) / s], d: [r.direction.x, r.direction.y, r.direction.z] };
    },

    onViewPlane(px, py, p) {
      const r = ray(px, py), n = new Vector3();
      camera.getWorldDirection(n);
      const o = r.ray.origin, d = r.ray.direction, P = new Vector3(...p);
      const t = P.sub(o).dot(n) / d.dot(n);
      const q = o.clone().addScaledVector(d, t);
      return [q.x, q.y, q.z];
    },

    dispose() {
      disposeTree(shapes);
      disposeTree(spots);
      disposeTree(handles);
      voxels.geometry.dispose();
      voxMat.dispose();
      box.dispose();
      lines.geometry.dispose();
      ghostMat.dispose();
      shapeMat.dispose();
      shapeMesh.geometry.dispose();
      lineMat.dispose();
      grid.geometry.dispose();
      (grid.material as Material).dispose();
      renderer.dispose();
    },
  };
}
