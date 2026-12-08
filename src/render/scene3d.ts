/*
 * 3D-Vorschau mit Three.js (WebGL). Schafft auch große Bauwerke flüssig, weil nur sichtbare Flächen
 * auf die Grafikkarte gehen und Drehen keine Neuberechnung braucht.
 * Gezeichnet wird nur bei Änderungen, nicht in einer Dauerschleife.
 */

import {
  BufferAttribute, BufferGeometry, CircleGeometry, Color, Mesh, MeshBasicMaterial, OrthographicCamera, Scene,
  ShaderMaterial, Vector3, WebGLRenderer,
} from 'three';
import type { BuildResult } from '../core/types';
import { parseColor, type Theme } from './canvas';
import type { IsoOptions } from './iso';
import { groundMesh, statueMesh, WORLD_PAD, type MeshData } from './mesh';

const VERT = /* glsl */ `
attribute vec3 aCol;
attribute vec2 aUv;
attribute float aHl;
varying vec3 vCol;
varying vec2 vUv;
varying float vHl;
void main() {
  vCol = aCol;
  vUv = aUv;
  vHl = aHl;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// Kantenlinien etwa 1 Pixel breit, egal wie groß ein Block auf dem Bildschirm ist
const FRAG = /* glsl */ `
uniform vec3 uEdge;
uniform float uEdgeA;
uniform vec3 uAccent;
varying vec3 vCol;
varying vec2 vUv;
varying float vHl;
void main() {
  vec2 f = fract(vUv);
  vec2 px = min(f, 1.0 - f) / max(fwidth(vUv), vec2(1e-5));
  float m = min(px.x, px.y);
  vec3 c = mix(vCol, uEdge, (1.0 - smoothstep(0.0, 1.0, m)) * uEdgeA);
  if (vHl > 0.5) c = mix(c, uAccent, 1.0 - smoothstep(0.6, 1.6, m));
  gl_FragColor = vec4(c, 1.0);
}`;

export const rgb01 = (c: [number, number, number, number]) => new Vector3(c[0] / 255, c[1] / 255, c[2] / 255);

export function voxelMaterial() {
  return new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uEdge: { value: new Vector3() }, uEdgeA: { value: 0 }, uAccent: { value: new Vector3() } },
  });
}

export function geometry(m: MeshData) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.pos, 3));
  g.setAttribute('aCol', new BufferAttribute(m.col, 3, true));
  g.setAttribute('aUv', new BufferAttribute(m.uv, 2));
  g.setAttribute('aHl', new BufferAttribute(m.hl, 1));
  g.setIndex(new BufferAttribute(m.index, 1));
  return g;
}

export interface Scene3D {
  draw(R: BuildResult, o: IsoOptions, th: Theme, w: number, h: number): void;
  dispose(): void;
}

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
  scene.add(ground, shadow, statue);

  // zuletzt gebaut: nur neu rechnen, was sich geändert hat
  let lastR: BuildResult | null = null, lastCut = -2, lastGround = '';

  return {
    draw(R, o, th, w, h) {
      const cut = o.cutLayer !== null, maxY = cut ? o.cutLayer! : R.H - 1;
      if (R !== lastR || (cut ? maxY : -1) !== lastCut) {
        statue.geometry.dispose();
        statue.geometry = geometry(statueMesh(R, maxY, cut));
        lastR = R;
        lastCut = cut ? maxY : -1;
      }
      ground.visible = o.world;
      const gk = o.world ? `${R.W}x${R.D}` : '';
      if (o.world && gk !== lastGround) {
        ground.geometry.dispose();
        ground.geometry = geometry(groundMesh(R.W, R.D));
      }
      if (o.world) lastGround = gk;

      // Kamera wie die Canvas-Ansicht: gleiche Größe je Block, Mitte des Bauwerks leicht unter der Bildmitte
      const { yaw, pitch, zoom } = o.view, cp = Math.cos(pitch), sp = Math.sin(pitch);
      const s = Math.min(w, h) * 0.47 / (0.5 * Math.hypot(R.W, R.H, R.D)) * zoom;
      camera.left = -w / 2 / s;
      camera.right = w / 2 / s;
      camera.top = (h / 2 + 6) / s;
      camera.bottom = -(h / 2 - 6) / s;
      camera.updateProjectionMatrix();
      const target = new Vector3(R.W / 2, R.H / 2, R.D / 2);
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

      renderer.setPixelRatio(window.devicePixelRatio || 1);
      renderer.setSize(w, h, false);
      renderer.render(scene, camera);
    },
    dispose() {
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
