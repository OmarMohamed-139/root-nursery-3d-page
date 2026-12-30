// PBR texture sets generated in code: albedo + normal + roughness, all tileable.
import * as THREE from 'three';

const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(u, v, px, py, s) {
  const x = u * px, y = v * py, xi = Math.floor(x), yi = Math.floor(y);
  let a = x - xi, b = y - yi; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
  const w = (n, m) => ((n % m) + m) % m, X = w(xi, px), Y = w(yi, py), X1 = w(xi + 1, px), Y1 = w(yi + 1, py);
  return (hash(X, Y, s) * (1 - a) + hash(X1, Y, s) * a) * (1 - b) + (hash(X, Y1, s) * (1 - a) + hash(X1, Y1, s) * a) * b;
}
function fbm(u, v, px, py, s, oct = 4) { let r = 0, amp = .5, t = 0; for (let i = 0; i < oct; i++) { r += amp * noise(u, v, px << i, py << i, s + i); t += amp; amp *= .5; } return r / t; }
const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

function set(N, bump, metres, fn) {
  const H = new Float32Array(N * N), A = new Uint8Array(N * N * 4), R = new Uint8Array(N * N * 4), M = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, [h, r, g, b, ro] = fn(x / N, y / N);
    H[i] = h; A.set([r * 255, g * 255, b * 255, 255].map(c => Math.min(255, Math.max(0, c))), i * 4);
    const q = Math.min(255, Math.max(0, ro * 255)); R.set([255, q, 0, 255], i * 4);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const p = (a, b) => H[((b + N) % N) * N + (a + N) % N];
    const dx = (p(x - 1, y) - p(x + 1, y)) * bump, dy = (p(x, y - 1) - p(x, y + 1)) * bump, l = 1 / Math.hypot(dx, dy, 1);
    M.set([(dx * l * .5 + .5) * 255, (dy * l * .5 + .5) * 255, (l * .5 + .5) * 255, 255], (y * N + x) * 4);
  }
  const tex = (d, srgb) => { const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(1 / metres, 1 / metres); t.needsUpdate = true; return t; };
  return { map: tex(A, true), normalMap: tex(M), roughnessMap: tex(R) };
}

export const textures = {
  // large stone pavers with worn joints
  paving: () => set(512, 5, 3.2, (u, v) => {
    const n = 4, y = v * n, row = Math.floor(y), x = u * n + (row % 2) * .5, col = Math.floor(x) % n, fx = x % 1, fy = y % 1;
    const e = Math.min(fx, 1 - fx, fy, 1 - fy), j = sm(.008, .03, e), t = hash(col, row, 9), g = fbm(u, v, 8, 8, 3, 5), f = fbm(u, v, 64, 64, 5, 2);
    const c = (.56 + t * .13 + (g - .5) * .22 + (f - .5) * .1) * (.45 + .55 * j);
    return [j * (.8 + t * .15) + g * .12 + f * .06, c * 1.02, c * .97, c * .9, .62 + f * .22 + (1 - j) * .15];
  }),
  plaster: () => set(512, 2.2, 2.4, (u, v) => { const g = fbm(u, v, 6, 6, 21, 5), f = fbm(u, v, 80, 80, 22, 2), c = .87 + (g - .5) * .09 + (f - .5) * .05; return [f * .5 + g * .3, c, c * .985, c * .955, .78 + f * .18]; }),
  // hand-laid limestone rubble, used for walls and cladding
  rose: () => set(512, 7, 2.6, (u, v) => {
    const n = 7, x = u * n, y = v * n * 1.5, cx = Math.floor(x), cy = Math.floor(y); let a = 9, b = 9, id = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = ((cx + i) % n + n) % n, m = 10, q = ((cy + j) % m + m) % m, yy = v * m, dx = cx + i + .15 + .7 * hash(p, q, 81) - x, dy = (Math.floor(yy) + j + .15 + .7 * hash(p, ((Math.floor(yy) + j) % m + m) % m, 82) - yy), d = Math.hypot(dx, dy); if (d < a) { b = a; a = d; id = hash(p, ((Math.floor(yy) + j) % m + m) % m, 83); } else if (d < b) b = d; }
    const e = sm(.02, .16, b - a), f = fbm(u, v, 24, 24, 84, 4), c = (.68 + id * .2 + (f - .5) * .3) * (.55 + .45 * e); return [e * .8 + f * .3, .98 * c, .87 * c, .72 * c, .85];
  }),
  wood: () => set(512, 2.5, 1.6, (u, v) => {
    const p = 6, k = Math.floor(u * p), fu = (u * p) % 1, e = sm(0, .035, Math.min(fu, 1 - fu)), w = noise(u, v, 24, 3, 41 + k), gr = fbm(u + w * .012, v, 96, 4, 42, 3), t = hash(k, 0, 7);
    const c = (.62 + t * .2 + (gr - .5) * .55) * (.4 + .6 * e); return [e * .8 + gr * .25, .86 * c, .56 * c, .31 * c, .42 + gr * .3];
  }),
  bark: () => set(256, 6, 1.1, (u, v) => { const w = fbm(u, v, 4, 4, 51, 3), r = Math.abs(Math.sin((u * 7 + w * 1.6) * Math.PI * 2)), f = fbm(u, v, 24, 8, 52, 3), h = r * .6 + f * .5, c = .3 + h * .42; return [h, c * .72, c * .52, c * .37, .95 - h * .15]; }),
  turf: () => set(512, 5, 1.6, (u, v) => { const f = fbm(u, v, 96, 96, 61, 2), g = fbm(u, v, 6, 6, 62, 3), c = .45 + f * .6 + (g - .5) * .3; return [f, .17 * c, .36 * c, .1 * c, .95]; }),
  cloth: () => set(256, 3, .5, (u, v) => { const a = Math.sin(u * 48 * Math.PI * 2), b = Math.sin(v * 48 * Math.PI * 2), g = fbm(u, v, 4, 4, 71, 4), c = .9 + (a * b) * .05 + (g - .5) * .12; return [(a * b) * .3 + .5, .82 * c, .64 * c, .4 * c, .85]; }),
};
