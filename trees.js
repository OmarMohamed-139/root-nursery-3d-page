// Realistic planting: EZ-Tree branch skeletons dressed with photo bark and photo leaf sprays. See credits.txt.
import * as THREE from 'three';
import { Tree } from './eztree.js';

const here = n => globalThis.ROOT_ASSETS?.[n] ?? new URL(n, import.meta.url).href; // ROOT_ASSETS: files packed into offline.js
const tex = async (n, srgb) => { const t = await new THREE.TextureLoader().loadAsync(here(n)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

export async function loadPlants() {
  const [bark, barkN, barkR, pinebark, ash, oak, pine, kinds] = await Promise.all([tex('bark.jpg', 1), tex('bark-n.jpg'), tex('bark-r.jpg'), tex('pinebark.jpg', 1), tex('ash.webp', 1), tex('oak.webp', 1), tex('pine.webp', 1),
    fetch(here('flowers.json')).then(r => r.json())]), petals = {};
  for (const t of [bark, barkN, barkR, pinebark]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const flowers = [];
  for (const parts of kinds) { const list = []; for (const q of parts) { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', q.p, 3], ['normal', q.n, 3], ['uv', q.t, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(q.i); const map = q.im ? await (petals[q.im] ||= tex(q.im, 1)) : null; if (map) map.flipY = false; list.push({ g, m: new THREE.MeshStandardMaterial({ map, color: new THREE.Color(...q.c), roughness: .7, side: THREE.DoubleSide, alphaTest: .4 }) }); } flowers.push(list); }
  const [rocks, rockT, rockN] = await Promise.all([fetch(here('rocks.json')).then(r => r.json()), tex('rock.jpg', 1), tex('rock-n.jpg')]); for (const t of [rockT, rockN]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.needsUpdate = true; }
  const boulders = rocks.map(q => { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', q.p, 3], ['normal', q.n, 3], ['uv', q.t, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(q.i); return g; });
  return { boulders, rockT, rockN, bark, barkN, barkR, pinebark, leaf: { ash, oak, pine }, flowers };
}
const shuffle = (g, size, rnd) => { const a = g.index.array, n = a.length / size, t = new a.constructor(size); for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); t.set(a.subarray(i * size, i * size + size)); a.copyWithin(i * size, j * size, j * size + size); a.set(t, j * size); } };

// height in metres; returns trunk and leaf geometry standing on y=0
export function growTree(preset, height, { detail = {}, edit, rnd = Math.random, round = .75 } = {}) {
  const t = new Tree(); t.loadPreset(preset); if (edit) edit(t.options); t.skeleton = null; const { branches, leaves } = t.createGeometry(detail);
  branches.computeBoundingBox(); leaves.computeBoundingBox(); const b = leaves.boundingBox.clone().union(branches.boundingBox), s = height / b.max.y;
  branches.scale(s, s, s); leaves.scale(s, s, s); leaves.computeBoundingBox();
  // canopy normals point outwards, so the crown is lit as one soft volume and not as loose cards
  const lb = leaves.boundingBox, c = lb.getCenter(new THREE.Vector3()); c.y = lb.min.y + (lb.max.y - lb.min.y) * .35; const p = leaves.attributes.position, n = leaves.attributes.normal, v = new THREE.Vector3(), m = new THREE.Vector3(), r = lb.getSize(new THREE.Vector3()).multiplyScalar(.5), shade = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).sub(c); const d = Math.min(1, Math.hypot(v.x / r.x, v.y / (r.y * 1.3), v.z / r.z)); m.fromBufferAttribute(n, i); if (m.dot(v) < 0) m.negate(); v.normalize().multiplyScalar(round).addScaledVector(m, 1 - round).normalize(); n.setXYZ(i, v.x, v.y, v.z); const k = .5 + .5 * d * d; shade.set([k, k, k], i * 3); }
  leaves.setAttribute('color', new THREE.BufferAttribute(shade, 3)); // darker towards the inside of the crown
  for (const g of [branches, leaves]) for (const k in g.attributes) if (!/^(position|normal|uv|color)$/.test(k)) g.deleteAttribute(k);
  if (leaves.index) shuffle(leaves, detail.billboard === 'single' ? 6 : 12, rnd);
  t.branchesMesh.geometry.dispose(); t.leavesMesh.geometry.dispose(); return { trunk: branches, leaves };
}
