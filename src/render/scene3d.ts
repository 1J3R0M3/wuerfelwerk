/*
 * 3D-Vorschau mit Three.js (WebGL). Schafft auch große Bauwerke flüssig, weil nur sichtbare Flächen
 * auf die Grafikkarte gehen und Drehen keine Neuberechnung braucht.
 * Gezeichnet wird nur bei Änderungen, nicht in einer Dauerschleife.
 */

import {
  BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, EdgesGeometry, LineBasicMaterial, LineSegments, Mesh,
  MeshBasicMaterial, OrthographicCamera, Scene, ShaderMaterial, Vector3, WebGLRenderer, DataTexture, NearestFilter, RGBAFormat,
} from 'three';
import { PATTERN_COUNT, patternAtlas, TEX } from '../core/textures';
import type { V3 } from '../core/brush';
import type { BuildResult } from '../core/types';
import { parseColor, type Theme } from './canvas';
import { blockScale, type IsoOptions } from './iso';
import { groundMesh, statueMesh, WORLD_PAD, type MeshData } from './mesh';

const VERT = /* glsl */ `
attribute vec3 aCol;
attribute vec2 aUv;
attribute float aHl;
attribute vec3 aTex;
varying vec3 vCol;
varying vec2 vUv;
varying float vHl;
varying vec3 vTex;
void main() {
  vCol = aCol;
  vUv = aUv;
  vHl = aHl;
  vTex = aTex;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// Kantenlinien etwa 1 Pixel breit, egal wie groß ein Block auf dem Bildschirm ist.
// Die Blockfarbe wird mit dem Pixelmuster des Blocks (textures.ts) aufgehellt oder abgedunkelt.
const FRAG = /* glsl */ `
uniform vec3 uEdge;
uniform float uEdgeA;
uniform vec3 uAccent;
uniform sampler2D uTex;
uniform float uTexN;
varying vec3 vCol;
varying vec2 vUv;
varying float vHl;
varying vec3 vTex;
void main() {
  vec2 f = fract(vUv);
  vec2 px = min(f, 1.0 - f) / max(fwidth(vUv), vec2(1e-5));
  float m = min(px.x, px.y);
  // Muster: u nach rechts, v nach oben; kleine Ränder, damit kein Nachbarmuster durchscheint
  vec2 t = clamp(fract(vTex.xy), 0.001, 0.999);
  float L = texture2D(uTex, vec2((vTex.z + t.x) / uTexN, 1.0 - t.y)).r * 2.0;
  vec3 base = min(vCol * L, vec3(1.0));
  vec3 c = mix(base, uEdge, (1.0 - smoothstep(0.0, 1.0, m)) * uEdgeA);
  if (vHl > 0.5) c = mix(c, uAccent, 1.0 - smoothstep(0.6, 1.6, m));
  gl_FragColor = vec4(c, 1.0);
}`;

export const rgb01 = (c: [number, number, number, number]) => new Vector3(c[0] / 255, c[1] / 255, c[2] / 255);

/** Alle Pixelmuster in einer Textur, einmal für die ganze Seite */
let atlas: DataTexture | null = null;
function patternTexture() {
  if (atlas) return atlas;
  const lum = patternAtlas(), rgba = new Uint8Array(lum.length * 4);
  for (let i = 0; i < lum.length; i++) rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = lum[i], rgba[i * 4 + 3] = 255;
  atlas = new DataTexture(rgba, TEX * PATTERN_COUNT, TEX, RGBAFormat);
  atlas.magFilter = NearestFilter;
  atlas.minFilter = NearestFilter;
  atlas.flipY = false;
  atlas.needsUpdate = true;
  return atlas;
}

export function voxelMaterial() {
  return new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uEdge: { value: new Vector3() }, uEdgeA: { value: 0 }, uAccent: { value: new Vector3() },
      uTex: { value: patternTexture() }, uTexN: { value: PATTERN_COUNT },
    },
  });
}

export function geometry(m: MeshData) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.pos, 3));
  g.setAttribute('aCol', new BufferAttribute(m.col, 3, true));
  g.setAttribute('aUv', new BufferAttribute(m.uv, 2));
  g.setAttribute('aHl', new BufferAttribute(m.hl, 1));
  g.setAttribute('aTex', new BufferAttribute(m.tex, 3));
  g.setIndex(new BufferAttribute(m.index, 1));
  return g;
}

/** Vorschau des Pinsels: welcher Block wo entsteht, übermalt oder verschwindet */
export interface BrushCursor { cell: V3; kind: 'add' | 'paint' | 'erase'; hex: string }

export interface DrawExtra {
  /**
   * Bildausschnitt nach diesem Raster richten statt nach R. Beim Pinsel ist das das gebaute Raster:
   * dann springt die Ansicht nicht, wenn Blöcke dazukommen oder wegfallen.
   */
  frame?: BuildResult;
  cursor?: BrushCursor | null;
}

export interface Scene3D {
  draw(R: BuildResult, o: IsoOptions, th: Theme, w: number, h: number, extra?: DrawExtra): void;
  /** Strahl unter einem Bildpunkt in Rasterkoordinaten (nach dem letzten draw) */
  ray(px: number, py: number): { o: V3; d: V3 };
  dispose(): void;
}

const ERASE = '#e5484d';

/** null, wenn der Browser kein WebGL kann; dann bleibt die Canvas-Ansicht */
export function createScene3D(canvas: HTMLCanvasElement): Scene3D | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch {
    return null;
  }
  renderer.setClearColor(0x000000, 0);
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());

  const scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, 1, 4000);
  const statueMat = voxelMaterial(), groundMat = voxelMaterial();
  const statue = new Mesh(new BufferGeometry(), statueMat), ground = new Mesh(new BufferGeometry(), groundMat);
  const shadowMat = new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.16, depthWrite: false });
  const shadow = new Mesh(new CircleGeometry(1, 48).rotateX(-Math.PI / 2), shadowMat);
  shadow.renderOrder = 1;
  // Pinsel: halb durchsichtiger Block und Kanten
  const box = new BoxGeometry(1, 1, 1), ghostMat = new MeshBasicMaterial({ transparent: true, depthWrite: false });
  const lineMat = new LineBasicMaterial({ transparent: true });
  const ghost = new Mesh(box, ghostMat), lines = new LineSegments(new EdgesGeometry(box), lineMat);
  ghost.renderOrder = lines.renderOrder = 2;
  ghost.visible = lines.visible = false;
  scene.add(ground, shadow, statue, ghost, lines);
  let size = { w: 1, h: 1 };

  // zuletzt gebaut: nur neu rechnen, was sich geändert hat
  // lastCut: Schnittebene, Infinity = ohne Schnitt (−1 ist ein echter Schnitt: noch nichts gebaut)
  let lastR: BuildResult | null = null, lastCut = NaN, lastGround = '';

  return {
    draw(R, o, th, w, h, extra = {}) {
      const cut = o.cutLayer !== null, maxY = cut ? o.cutLayer! : R.H - 1;
      if (R !== lastR || (cut ? maxY : Infinity) !== lastCut) {
        statue.geometry.dispose();
        statue.geometry = geometry(statueMesh(R, maxY, cut));
        lastR = R;
        lastCut = cut ? maxY : Infinity;
      }
      ground.visible = o.world;
      const gk = o.world ? `${R.W}x${R.D}` : '';
      if (o.world && gk !== lastGround) {
        ground.geometry.dispose();
        ground.geometry = geometry(groundMesh(R.W, R.D));
      }
      if (o.world) lastGround = gk;

      // Kamera wie die Canvas-Ansicht: gleiche Größe je Block, Mitte des Bauwerks leicht unter der Bildmitte
      const { yaw, pitch, zoom } = o.view, cp = Math.cos(pitch), sp = Math.sin(pitch), F = extra.frame ?? R;
      const s = blockScale(w, h, F.W, F.H, F.D, zoom);
      camera.left = -w / 2 / s;
      camera.right = w / 2 / s;
      camera.top = (h / 2 + 6) / s;
      camera.bottom = -(h / 2 - 6) / s;
      camera.updateProjectionMatrix();
      const target = new Vector3(F.W / 2 + R.origin[0] - F.origin[0], F.H / 2 + R.origin[1] - F.origin[1], F.D / 2 + R.origin[2] - F.origin[2]);
      camera.position.copy(target).addScaledVector(new Vector3(-Math.sin(yaw) * cp, sp, -Math.cos(yaw) * cp), 1000);
      camera.up.set(0, 1, 0);
      camera.lookAt(target);

      // Farben aus dem Farbschema der Seite; Kanten blenden aus, wenn Blöcke sehr klein werden
      const edge = parseColor(th.edge), fade = Math.min(1, Math.max(0, (s - 3) / 3));
      statueMat.uniforms.uEdge.value = rgb01(edge);
      statueMat.uniforms.uEdgeA.value = edge[3] * fade;
      statueMat.uniforms.uAccent.value = rgb01(parseColor(th.accent));
      groundMat.uniforms.uEdgeA.value = 0.1 * Math.min(1, Math.max(0, (s - 4) / 3));

      const sh = parseColor(th.shadow);
      shadowMat.color = new Color(`rgb(${sh[0]},${sh[1]},${sh[2]})`);
      shadowMat.opacity = o.world ? 0.16 : sh[3];
      // Schatten etwas größer als die Grundfläche, aber nie über den Rand der Welt hinaus
      const rim = (n: number) => n / 2 + Math.min(n / 8 + 1, WORLD_PAD - 1);
      shadow.scale.set(rim(R.W), 1, rim(R.D));
      shadow.position.set(R.W / 2, 0.02, R.D / 2);

      const cur = extra.cursor;
      ghost.visible = lines.visible = !!cur;
      if (cur) {
        const grow = cur.kind === 'add' ? 1 : 1.06, c = new Color(cur.kind === 'erase' ? ERASE : cur.hex);
        ghost.position.set(cur.cell[0] + 0.5, cur.cell[1] + 0.5, cur.cell[2] + 0.5);
        ghost.scale.setScalar(grow);
        ghostMat.color = c;
        ghostMat.opacity = cur.kind === 'erase' ? 0.4 : 0.6;
        lines.position.copy(ghost.position);
        lines.scale.setScalar(grow + 0.01);
        const a = parseColor(cur.kind === 'erase' ? ERASE : th.accent);
        lineMat.color = new Color(`rgb(${a[0]},${a[1]},${a[2]})`);
        lineMat.opacity = 1;
      }

      size = { w, h };
      renderer.setPixelRatio(window.devicePixelRatio || 1);
      renderer.setSize(w, h, false);
      renderer.render(scene, camera);
    },
    ray(px, py) {
      const p = new Vector3((px / size.w) * 2 - 1, 1 - (py / size.h) * 2, -1).unproject(camera);
      const d = camera.getWorldDirection(new Vector3());
      return { o: [p.x, p.y, p.z], d: [d.x, d.y, d.z] };
    },
    dispose() {
      box.dispose();
      lines.geometry.dispose();
      ghostMat.dispose();
      lineMat.dispose();
      statue.geometry.dispose();
      ground.geometry.dispose();
      shadow.geometry.dispose();
      statueMat.dispose();
      groundMat.dispose();
      shadowMat.dispose();
      renderer.dispose();
    },
  };
}
