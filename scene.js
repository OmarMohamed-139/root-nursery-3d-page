// Root nursery: world building, the scroll-driven construction, times of day, camera and controls.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { Font } from 'three/addons/loaders/FontLoader.js';
import letters from './letters.js';
import { textures } from './textures.js';
import { Pipeline, NS, NP } from './post.js';
import { loadPlants, growTree } from './trees.js';

const plants = await loadPlants();

const $ = i => document.getElementById(i), V = (x, y, z) => new THREE.Vector3(x, y, z), C = c => new THREE.Color(c);
const still = location.hash === '#still', calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const small = Math.min(innerWidth, innerHeight) < 600;
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, rr = (a, b) => a + (b - a) * rnd();
const BRAND = ['#d3a04a', '#7f9170', '#b8614a', '#c98650', '#7f98a3', '#d9b294']; // the logo's hues, softened to stone, olive and terracotta

const renderer = new THREE.WebGLRenderer({ canvas: $('cv'), powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, .1, 700);
cam.layers.enable(1); // layer 1 = things the mirror camera skips (grass)
scene.fog = new THREE.FogExp2('#fff', .006);
const time = { value: 0 };

/* ---------- construction timeline ----------
   uB runs 0..1 while the building goes up and 1..2 while the place comes alive.
   Every part carries its own start time, end time and way of arriving: 0 rises, 1 pops, 2 is lowered from above. */
const uB = { value: 0 }; let W0 = -9, W1 = -9, MODE = 1, END = 99;
const when = (a, b, mode = 1, end = 99) => { W0 = a; W1 = b; MODE = mode; END = end; };
let s2 = 11; const rnd2 = () => { s2 = (s2 * 48271) % 2147483647; return s2 / 2147483647; };
const start = y => W0 + (W1 - W0) * (.35 * rnd2() + .65 * Math.min(1, Math.max(0, y / 10)));
const BDEF = `uniform float uB;
  #ifdef USE_INSTANCING
  attribute vec3 aI;
  #else
  attribute vec4 aP;attribute vec2 aM;
  #endif
  float bk(float s,float e,float d){float k=clamp((uB-s)/d,0.,1.);k=1.-pow(1.-k,3.);return k*(1.-smoothstep(e,e+.07,uB));}
`, BRUN = `
  #ifdef USE_INSTANCING
  {float k=bk(aI.x,aI.z,aI.y<.5?.24:.14);if(k<.001)transformed*=0.;else if(aI.y<.5)transformed.y*=k;else if(aI.y<1.5)transformed*=k+sin(k*3.1416)*.1;else{transformed*=min(1.,k*4.);transformed.y+=6.*(1.-k)/max(length(instanceMatrix[1].xyz),.01);}}
  #else
  {float k=bk(aP.w,aM.y,aM.x<.5?.24:.14);if(k<.001)transformed=aP.xyz;else if(aM.x<.5)transformed.y=mix(aP.y,transformed.y,k);else if(aM.x<1.5)transformed=mix(aP.xyz,transformed,k+sin(k*3.1416)*.1);else{transformed=mix(aP.xyz,transformed,min(1.,k*4.));transformed.y+=6.*(1.-k);}}
  #endif
`;
const uniq = m => { m.customProgramCacheKey = () => 'root' + m.id; return m; };
function buildable(m) {
  if (m.userData.b || m.isShaderMaterial) return; m.userData.b = 1; const prev = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { prev.call(m, s, r); s.uniforms.uB = uB; s.vertexShader = BDEF + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + BRUN); }; uniq(m);
}
const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); buildable(depthMat);
const solos = []; const solo = (o, t, mode = 1) => { solos.push({ o, t, mode, s: o.scale.clone() }); return o; };

/* ---------- materials ---------- */
const textured = [], texCache = {};
function pbr(name, o = {}) {
  const m = new THREE.MeshStandardMaterial({ ...(name ? texCache[name] ||= textures[name]() : {}), roughness: 1, ...o });
  if (name) textured.push({ m, map: m.map, normalMap: m.normalMap, roughnessMap: m.roughnessMap, col: m.color.clone(), avg: C({ paving: '#bdb4a6', plaster: '#ece8df', rose: '#cdb898', wood: '#a8713f', bark: '#6b4c37', turf: '#4c6e34', cloth: '#cfa86f' }[name]) });
  return m;
}
const plain = (color, roughness = .5, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });
const M = {
  plaster: pbr('plaster', { side: THREE.DoubleSide }), rose: pbr('rose'), wood: pbr('wood'), bark: new THREE.MeshStandardMaterial({ map: plants.bark, normalMap: plants.barkN, roughnessMap: plants.barkR, normalScale: new THREE.Vector2(1.4, 1.4), color: '#e6d6c4' }), trunk: plain('#5b4a3a', .95), cloth: pbr('cloth', { side: THREE.DoubleSide, emissive: '#8a5a20', emissiveIntensity: .1 }), turf: pbr('turf', { color: '#e8d9b0' }),
  paving: pbr('paving', { color: '#fff0d8' }), dark: plain('#4a382b', .45, .35), gold: plain('#8f5a36', .6), blue: plain('#7f98a3', .4), slide: plain('#c0714f', .3, 0, { side: THREE.DoubleSide }),
  rust: plain('#8a4f33', .7, .4), yellow: plain('#d3a04a', .4), green: plain('#7f9170', .4), white: plain('#f6f4ee', .35), steel: plain('#aeb6c0', .3, 1), soil: plain('#3a2a1e', 1),
  conc: pbr('plaster', { color: '#b3aea4' }), bamboo: plain('#a8703f', .75), crane: plain('#d3a04a', .5), sand: plain('#dcc190', 1), umb: plain('#b8614a', .7, 0, { side: THREE.DoubleSide }), flag: plain('#fbfaf6', .8, 0, { side: THREE.DoubleSide }),
  rubble: pbr('rose', { side: THREE.DoubleSide }), coping: plain('#e9dcc4', .85, 0, { side: THREE.DoubleSide }),
  inside: plain('#f3e2c6', .8, 0, { emissive: '#ffb45e', emissiveIntensity: .2, side: THREE.DoubleSide }),
};

/* ---------- geometry helpers ---------- */
function metreUV(g) { // box projection, 1 uv unit = 1 metre
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); const x = p.getX(i), y = p.getY(i), z = p.getZ(i); uv.set(ay > ax && ay > az ? [x, z] : ax > az ? [z, y] : [x, y], i * 2); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
const bins = new Map();
function add(m, g, keepUV) { g = keepUV ? (g.index ? g.toNonIndexed() : g) : metreUV(g); for (const k in g.attributes) if (!/^(position|normal|uv)$/.test(k)) g.deleteAttribute(k); 
  g.computeBoundingBox(); const b = g.boundingBox, n = g.attributes.position.count, P = new Float32Array(n * 4), K = new Float32Array(n * 2), t = start(b.min.y);
  for (let i = 0; i < n; i++) { P.set([(b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2, t], i * 4); K.set([MODE, END], i * 2); }
  g.setAttribute('aP', new THREE.BufferAttribute(P, 4)); g.setAttribute('aM', new THREE.BufferAttribute(K, 2)); buildable(m); (bins.get(m) || bins.set(m, []).get(m)).push(g); }
const box = (m, w, h, d, x, y, z, ry = 0) => add(m, new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y + h / 2, z));
const cyl = (m, a, b, r0, r1 = r0, n = 10) => { const l = a.distanceTo(b), g = new THREE.CylinderGeometry(r1, r0, l, n, 1, m === M.bark).translate(0, l / 2, 0), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(r0 * 6)) * 1.1, uv.getY(i) * l); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize())).translate(a.x, a.y, a.z); add(m, g, true); };
function surf(fn, nu, nv) { // parametric sheet
  const P = [], T = [], I = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); P.push(p.x, p.y, p.z); T.push(p.x, p.z); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const instanced = [], O = new THREE.Object3D();
const at = (x, y, z, s = 1, rx = 0, ry = 0, rz = 0) => { O.position.set(x, y, z); O.rotation.set(rx, ry, rz); Array.isArray(s) ? O.scale.set(...s) : O.scale.setScalar(s); O.updateMatrix(); return O.matrix.clone(); };
const between = (a, b, r) => { O.position.copy(a).lerp(b, .5); O.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); O.scale.set(r, a.distanceTo(b), r); O.updateMatrix(); return O.matrix.clone(); };
function many(geo, m, list, o = {}) {
  geo = geo.clone(); const I = new Float32Array(list.length * 3); list.forEach((x, i) => I.set([o.t ? o.t(i) : start(x.elements[13]), MODE, END], i * 3)); geo.setAttribute('aI', new THREE.InstancedBufferAttribute(I, 3)); buildable(m);
  const k = new THREE.InstancedMesh(geo, m, list.length); k.customDepthMaterial = depthMat; list.forEach((x, i) => k.setMatrixAt(i, x));
  if (o.colors) { const c = C(); list.forEach((_, i) => k.setColorAt(i, c.set(o.colors(i)))); }
  k.castShadow = o.cast !== false; k.receiveShadow = o.receive !== false; if (o.layer) k.layers.set(o.layer);
  k.userData.full = list.length; instanced.push(k); (o.parent || scene).add(k); return k;
}
function sway(m, amp, root) { // wind in the vertex shader
  m.onBeforeCompile = s => { s.uniforms.uT = time; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vec3 ip=instanceMatrix[3].xyz;float wv=sin(uT*1.6+ip.x*.55+ip.z*.4)+.5*sin(uT*3.7+ip.x*1.9+ip.y);transformed.x+=wv*${amp.toFixed(3)}*${root ? 'position.y*position.y*30.' : '(.4+position.y)'};`); }; return uniq(m);
}

// photo leaves: cut-out, soft edges through MSAA, a little light let through from behind
const leafMats = [];
function foliage(map, color, wind, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map, color, roughness: .62, side: THREE.DoubleSide, alphaTest: .38, alphaToCoverage: true, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .1, vertexColors: true, ...o }); leafMats.push(m);
  m.onBeforeCompile = s => { s.uniforms.uT = time; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    {vec3 wp=(modelMatrix*vec4(position,1.)).xyz;
    #ifdef USE_INSTANCING
    wp=(instanceMatrix*vec4(position,1.)).xyz;
    #endif
    float f=${wind.toFixed(3)}*smoothstep(0.,1.,position.y);transformed.x+=f*(sin(uT*1.3+wp.x*.6+wp.y*.4)+.5*sin(uT*4.1+wp.z*3.+wp.x*2.));transformed.z+=f*.6*sin(uT*1.7+wp.z*.7+wp.y);}`);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,dot(diffuseColor.rgb,vec3(.3,.6,.1))*vec3(1.16,1.1,.82)*1.35,.62); // olive, not lawn green').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance*=vColor*diffuseColor.rgb*3.;'); };
  return uniq(m);
}
const leafDepth = map => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .4 });

/* ---------- mirrored camera for planar reflections (plane y=WY, the sea) ---------- */
const WY = -8.6, seaClip = [new THREE.Plane(V(0, 1, 0), -WY + .02)];
const mirror = { rt: new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam: new THREE.PerspectiveCamera(), tm: { value: new THREE.Matrix4() }, on: { value: 1 }, wet: { value: 1 } };
const refTex = { value: mirror.rt.texture }, hideInMirror = [];
function drawMirror() {
  const k = mirror.cam, d = cam.getWorldDirection(V()), t = cam.position.clone().add(d);
  k.position.set(cam.position.x, 2 * WY - cam.position.y, cam.position.z); k.up.set(0, 1, 0); k.lookAt(t.x, 2 * WY - t.y, t.z); k.up.set(0, 1, 0);
  k.projectionMatrix.copy(cam.projectionMatrix); k.projectionMatrixInverse.copy(cam.projectionMatrixInverse); k.far = cam.far; k.near = cam.near; k.updateMatrixWorld();
  mirror.tm.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(k.projectionMatrix).multiply(k.matrixWorldInverse);
  hideInMirror.forEach(o => o.visible = false); renderer.clippingPlanes = seaClip; renderer.setRenderTarget(mirror.rt); renderer.clear(); renderer.render(scene, k); renderer.clippingPlanes = []; hideInMirror.forEach(o => o.visible = true);
}
function reflective(m, water) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uRT: refTex, uTM: mirror.tm, uOn: mirror.on, uWet: mirror.wet, uT: time });
    s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = `varying vec3 vW;uniform sampler2D uRT;uniform mat4 uTM;uniform float uOn,uWet,uT;
      float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      ` + s.fragmentShader
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        ${water ? 'float pud=1.;' : `float pud=smoothstep(.4,.55,n2(vW.xz*.23+3.)*.65+n2(vW.xz*.7)*.25+n2(vW.xz*2.6)*.1)*uWet;
        roughnessFactor=mix(roughnessFactor*mix(1.,.72,uWet),.07,pud);diffuseColor.rgb*=mix(1.,.62,max(pud,uWet*.45));`}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${water ? `vec2 q=vW.xz;float t=uT;vec2 rp=vec2(cos(q.x*2.1+t*1.1+q.y)+cos(q.x*4.7-t*1.7+q.y*2.3)*.6,cos(q.y*2.6-t*1.2+q.x*.8)+cos(q.y*5.3+t*1.5)*.6)*.014;normal=normalize((viewMatrix*vec4(rp.x,1.,rp.y,0.)).xyz);`
          : 'normal=normalize(mix(normal,nonPerturbedNormal,pud*.96));'}`)
      .replace('#include <opaque_fragment>', `
        vec4 pc=uTM*vec4(vW,1.);vec2 ruv=pc.xy/pc.w+(normal-nonPerturbedNormal).xy*${water ? '.55' : '.12'};
        vec3 rf=textureLod(uRT,ruv,${water ? '.4' : 'mix(4.2,.3,pud)'}).rgb;float cs=saturate(dot(normal,normalize(vViewPosition)));
        float fr=.03+.97*pow(1.-cs,${water ? '3.6' : '4.2'});outgoingLight=mix(outgoingLight,min(rf,vec3(8.)),uOn*fr*${water ? '1.' : 'mix(.4*uWet,1.,pud)'});
        #include <opaque_fragment>`);
  }; return uniq(m);
}

/* ---------- sky ---------- */
const skyU = { top: { value: C() }, mid: { value: C() }, hor: { value: C() }, sd: { value: V(0, 1, 0) }, sc: { value: C() }, cc: { value: C() }, disc: { value: 1 }, stars: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform vec3 top,mid,hor,sd,sc,cc;uniform float disc,stars;
    float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
    float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
    void main(){vec3 r=normalize(d);float y=max(r.y,0.),s=max(dot(r,sd),0.);vec3 c=mix(hor,mid,smoothstep(0.,.22,y));c=mix(c,top,smoothstep(.12,.75,y));
      c+=sc*(pow(s,8.)*.10+pow(s,90.)*.35);
      vec3 q=vec3(r.x/(y+.22),0.,r.z/(y+.22))*1.5;q.x*=.55;float f=n(q)*.5+n(q*2.1+4.)*.27+n(q*4.3)*.15+n(q*9.)*.08;float cl=smoothstep(.5,.78,f)*smoothstep(.02,.2,y);
      c=mix(c,cc+sc*pow(s,4.)*.3,cl*.75);c+=sc*smoothstep(.9994,.9998,s)*disc*14.*(1.-cl);
      vec3 g=r*170.,i=floor(g);float k=h(i);c+=stars*(1.-cl)*step(.9965,k)*smoothstep(.45,.05,length(fract(g)-.5))*smoothstep(.03,.3,y)*(.4+2.2*fract(k*917.));
      gl_FragColor=vec4(c,1.);}` }));
sky.frustumCulled = false; scene.add(sky);
const pm = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(); const sky2 = sky.clone(); envScene.add(sky2);
const envGround = new THREE.Mesh(new THREE.CircleGeometry(300, 24).rotateX(-Math.PI / 2).translate(0, -4, 0), new THREE.MeshBasicMaterial({ color: '#777' })); envScene.add(envGround);

const tree = new THREE.Group(); scene.add(tree); // grows from a sapling

/* ---------- lights ---------- */
const sun = new THREE.DirectionalLight('#fff', 3); sun.castShadow = true; sun.shadow.mapSize.set(small ? 2048 : 4096, small ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 34, bottom: -30, near: 1, far: 150 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; sun.shadow.radius = 2.2; scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight('#fff', '#998', .3); scene.add(hemi);
const lamp = (c, x, y, z, d) => { const l = new THREE.PointLight(c, 0, d, 1.7); l.position.set(x, y, z); scene.add(l); return l; };
const lamps = [lamp('#ffc27a', 0, 5, -10.5, 26), lamp('#ffb765', -9, 5.2, 4.2, 18), lamp('#ffd29a', 12, 3.3, 3, 17), lamp('#ffbe78', 1.5, 4.2, 9, 17), lamp('#ffc27a', 0, 2.6, -5.4, 16)];
const LG = [40, 30, 34, 26, 16];

/* ---------- ground ---------- */
const PC = V(-9.6, 0, 3.8), PR = 2.3, IA = 22.6, IB = 17.6, IZ = -6;
const wob = a => 1 + .035 * Math.sin(a * 3 + 1) + .03 * Math.sin(a * 7 + 2) + .018 * Math.sin(a * 13);
const rim = a => wob(a) / Math.pow(Math.pow(Math.abs(Math.cos(a)) / IA, 3.3) + Math.pow(Math.abs(Math.sin(a)) / IB, 3.3), 1 / 3.3);
const inside = (x, z, k = 1) => Math.hypot(x, z - IZ) < rim(Math.atan2(z - IZ, x)) * k;
{ const s = new THREE.Shape(Array.from({ length: 160 }, (_, i) => { const a = i / 160 * Math.PI * 2, R = rim(a) * .985; return new THREE.Vector2(Math.cos(a) * R, -(Math.sin(a) * R + IZ)); })); const p = new THREE.Mesh(metreUV(new THREE.ShapeGeometry(s, 8).rotateX(-Math.PI / 2)), M.paving); p.receiveShadow = true; scene.add(p); }
// low rubble wall round the terrace, with a flat coping
{ const prof = [[.955, -.05], [.955, .5], [.95, .52], [.95, .62], [1.0, .62], [1.0, .52], [.995, .5], [1.02, -2.2]], pt = (a, i) => { const R = rim(a) * prof[i][0]; return V(Math.cos(a) * R, prof[i][1], Math.sin(a) * R + IZ); }; for (let i = 0; i < prof.length - 1; i++) { const g = surf((u, v) => pt(u * Math.PI * 2, i).lerp(pt(u * Math.PI * 2, i + 1), v), 200, 1), uv = g.attributes.uv, ps = g.attributes.position; for (let k = 0; k < uv.count; k++) uv.setXY(k, (k % 201) / 200 * 148, ps.getY(k) + i * .3); const ds = i > 1 && i < 5 ? M.coping : M.rubble; add(ds, g, true); } }
// the cliff: a rough skirt covered in scanned boulders
const cliff = (a, v) => { const n = Math.sin(a * 9 + v * 5) * .5 + Math.sin(a * 17 - v * 3) * .3 + Math.sin(a * 31 + v * 9) * .2, R = rim(a) * (1 + .33 * Math.pow(v, .9)) + n * (.5 + v * 1.4) + 2.2 * v * Math.sin(a * 4 + 2); return V(Math.cos(a) * R, -.7 - v * 10.4, Math.sin(a) * R * .97 + IZ); };
{ const rockM = new THREE.MeshStandardMaterial({ map: plants.rockT, normalMap: plants.rockN, normalScale: new THREE.Vector2(1.1, 1.1), roughness: .95, color: new THREE.Color(1.72, 1.68, 1.68), side: THREE.DoubleSide }), g = surf((u, v) => cliff(u * Math.PI * 2, v), 260, 24), uv = g.attributes.uv, ps = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (i % 261) / 260 * 26, ps.getY(i) * .16); const m = new THREE.Mesh(g, rockM.clone()); m.material.color.set('#c9bcae'); m.receiveShadow = true; scene.add(m);
  const l = [[], [], []], cl = [[], [], []], n = small ? 380 : 640; for (let i = 0; i < n; i++) { const a = rnd() * Math.PI * 2, v = .02 + .86 * Math.pow(rnd(), .85), p = cliff(a, v), k = i % 3, s = (rnd() < .3 ? rr(3.4, 5.2) : rr(1.6, 3.2)) * (.75 + v * .45); p.y -= s * .1; l[k].push(at(p.x - Math.cos(a) * s * .18, p.y, p.z - Math.sin(a) * s * .18, [s * rr(.8, 1.15), s * rr(.85, 1.25), s * rr(.8, 1.15)], rr(-.7, .7), rr(0, 6.3), rr(-.7, .7))); const t = Math.max(0, Math.min(1, (p.y - WY) / 2.2)), w = .74 + .26 * t; cl[k].push('#' + C(['#f6ecdc', '#ece0cd', '#ddd2c2', '#f2e5cf', '#cfc4b5'][i % 5]).multiplyScalar(w * rr(.85, 1.1)).getHexString()); }
  for (const [x, z, s] of [[-35, 5, 3], [-33, 8, 2], [36, 1, 2.6], [33.6, 7, 3.6]]) { l[0].push(at(x, WY + s * .05, z, [s, s * .9, s], .2, x, .1)); cl[0].push('#b9ad9c'); }
  when(-9, -9); l.forEach((q, i) => many(plants.boulders[i], rockM, q, { colors: k => cl[i][k] })); }
// the sea
const seaU = { uRT: refTex, uTM: mirror.tm, uOn: mirror.on, uT: time, paper: { value: 1 }, base: { value: C('#9fb1b6') }, bg: { value: C() }, res: { value: new THREE.Vector2(1, 1) }, cam: { value: V() } };
const sea = new THREE.Mesh(new THREE.CircleGeometry(620, 90).rotateX(-Math.PI / 2).translate(0, WY, 0), new THREE.ShaderMaterial({ uniforms: seaU, fog: false,
  vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
  fragmentShader: `varying vec3 w;uniform sampler2D uRT;uniform mat4 uTM;uniform float uOn,uT,paper;uniform vec3 base,bg,cam;uniform vec2 res;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec4 q=uTM*vec4(w,1.);vec2 uv=q.xy/q.w;vec3 d=cam-w;float L=length(d);d/=L;
      vec2 a=normalize(cam.xz-vec2(0.,-5.)),b=vec2(-a.y,a.x),s=vec2(dot(w.xz,b),dot(w.xz,a)); // ripples lie across the view, as brush strokes do
      float r1=n(vec2(s.x*.22,s.y*.55+uT*.35)),r2=n(vec2(s.x*.7+4.,s.y*1.5-uT*.5)),r3=n(vec2(s.x*.09,s.y*.2+uT*.12)),rip=r1*.5+r2*.3+r3*.2-.5;
      vec2 o=vec2(rip*.012,rip*.03);vec4 f=textureLod(uRT,uv+o,1.2),far=textureLod(uRT,uv+o*1.5,4.);
      float fr=.06+.94*pow(1.-max(d.y,0.),4.);vec3 R=mix(bg,f.rgb,mix(1.,f.a,paper));vec3 c=mix(base,R,uOn*mix(fr,.8,paper));
      c*=1.-paper*(smoothstep(.02,.3,rip)*.2+.05);
      vec2 e=(w.xz-vec2(0.,-5.))/vec2(30.5,25.);float k=length(e),near=1.-smoothstep(1.,1.75,k+(r3-.5)*.8);
      float side=exp(-pow(max(abs(s.x)-30.,0.)/46.,2.)),sea=smoothstep(-8.,-60.,s.y)*side*.62*(.55+.9*r1);
      float m=max(max(far.a*uOn*(.72+.5*rip),near*.75),sea);m*=smoothstep(.0,.2,gl_FragCoord.y/res.y);
      gl_FragColor=vec4(min(c,vec3(8.)),mix(1.,clamp(m,0.,1.),paper));}` })); scene.add(sea); hideInMirror.push(sea);
add(M.rubble, new THREE.TorusGeometry(PR + .1, .2, 8, 48).rotateX(Math.PI / 2).scale(1, 1.5, 1).translate(PC.x, .1, PC.z)); add(M.soil, new THREE.SphereGeometry(PR, 28, 10, 0, 7, 0, Math.PI / 2).scale(1, .22, 1).translate(PC.x, -.02, PC.z));

/* ---------- building ---------- */
const FZ = -8, bay = 2.4, wins = [], frames = [], panels = [], finsM = [];
const wing = (x0, dir, H, floors) => {
  const w = bay * 5, cx = x0 + dir * w / 2;
  // concrete frame first: footings, columns floor by floor, slabs lowered on top. The walls later close around it.
  when(.1, .16); for (let i = 0; i <= 5; i++) for (const z of [-.7, -5.6]) box(M.conc, .9, .3, .9, x0 + dir * (i * bay * .96 + .24), 0, FZ + z);
  for (let f = 0; f < floors; f++) { const y = f * 3.2, a = .16 + f * .11; when(a, a + .05, 0); for (let i = 0; i <= 5; i++) for (const z of [-.7, -5.6]) { when(a, a + .05, 0); const x = x0 + dir * (i * bay * .96 + .24); box(M.conc, .34, 3, .34, x, y, FZ + z); when(a + .1, a + .11, 0); if (f < floors - 1) for (const q of [-.1, .1]) cyl(M.rust, V(x + q, y + 2.9, FZ + z + q), V(x + q, y + 3.75, FZ + z + q), .018, .018, 5); }
    when(a + .06, a + .08, 2); for (let i = 0; i < 5; i++) box(M.conc, bay * .94, .2, 6.2, x0 + dir * (i * bay * .96 + 1.4), y + 3, FZ - 3.2); }
  when(.5, .56, 0); box(M.plaster, w, H, 12, cx, 0, FZ - 6); when(.72, .78, 2); box(M.plaster, w + .5, .35, 13, cx, H, FZ - 5.6); box(M.gold, w + .56, .09, 13.06, cx, H + .13, FZ - 5.6); box(M.plaster, w + .2, .7, 12.2, cx, H + .35, FZ - 6);
  for (let i = 0; i <= 5; i++) finsM.push(at(x0 + dir * i * bay, 0, FZ, [1, H, 1]));
  for (let f = 0; f < floors; f++) for (let i = 0; i < 5; i++) { const x = x0 + dir * (i + .5) * bay, y = .85 + f * 3.2; wins.push(at(x, y + 1.05, FZ + .06)); frames.push(at(x, y + 1.05, FZ + .1)); panels.push(at(x, y + 2.68, FZ + .05)); }
};
wing(5.6, 1, 9.9, 3); wing(-5.6, -1, 6.7, 2);
when(.42, .5, 0);
{ const s = new THREE.Shape([[0, 0], [.42, 0], [1.25, 1], [0, 1]].map(p => new THREE.Vector2(...p))); // slanted white fins
  many(metreUV(new THREE.ExtrudeGeometry(s, { depth: .3, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(.15, 0, 0)), M.plaster, finsM); }
when(.66, .78, 1); many(metreUV(new THREE.BoxGeometry(2.1, 1.02, .1)), M.rose, panels);
when(.7, .84, 1);
const bars = [[1.96, .09, 0, 1.03], [1.96, .09, 0, -1.03], [.09, 2.1, -.94, 0], [.09, 2.1, .94, 0], [.06, 2.1, .1, 0]].map(([w, h, x, y]) => new THREE.BoxGeometry(w, h, .14).translate(x, y, .03));
many(mergeGeometries(bars), M.dark, frames);
// windows: each instance traces a small furnished room behind the glass
const winU = { lit: { value: 1 }, amb: { value: .3 }, skyc: skyU.mid };
const winMat = new THREE.ShaderMaterial({ uniforms: { ...winU, uB }, vertexShader: `${BDEF}attribute float aS;varying vec3 vP,vD;varying float vS;void main(){vS=aS;vP=position;vec3 transformed=position;${BRUN}vec4 w=modelMatrix*instanceMatrix*vec4(transformed,1.);vD=w.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `varying vec3 vP,vD;varying float vS;uniform float lit,amb;uniform vec3 skyc;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4758.5453);}
    void main(){vec3 d=normalize(vD),p=vec3(vP.xy,0.);vec3 b=vec3(d.x>0.?1.15:-1.15,d.y>0.?1.5:-1.45,-3.6);vec3 t=(b-p)/d;float m=min(min(t.x,t.y),t.z);vec3 q=p+d*m,c;
      float on=step(.22,vS);vec3 wall=mix(vec3(.95,.86,.7),mix(vec3(.93,.88,.76),vec3(.96,.8,.62),step(.6,vS)),step(.35,fract(vS*7.)));
      if(m==t.z){c=wall;vec2 g=vec2(q.x*2.4+vS*9.,q.y*2.4),i=floor(g),f=fract(g)-.5;float k=h(i+vS),z=h(i.yx+vS*3.);if(z>.45&&q.y>-.35&&q.y<.8&&abs(f.x)<.2+.18*z&&abs(f.y)<.38){c=k<.3?vec3(.8,.58,.3):k<.55?vec3(.5,.56,.42):k<.8?vec3(.7,.36,.27):vec3(.5,.6,.64);}if(q.y<-.75)c=vec3(.6,.38,.2);}
      else if(m==t.y){if(d.y>0.){c=vec3(.9);float l=smoothstep(.42,.36,length(q.xz-vec2(0.,-1.7)));c+=l*7.*on*lit;}else c=vec3(.55,.4,.27)*(.8+.2*step(.5,fract(q.z*2.)));}
      else{c=wall*.8;if(q.y<-.6)c=vec3(.75,.5,.28)*(.6+.4*step(.12,fract(q.z*1.6)));}
      float fall=1./(1.+.13*dot(q-vec3(0.,1.2,-1.7),q-vec3(0.,1.2,-1.7)));c*=on*lit*vec3(1.,.6,.22)*1.5*fall+amb*.4;
      float bh=mix(1.1,.5,fract(vS*3.7));if(vP.y>bh){float s=step(.45,fract(vP.y*4.2));vec3 bl=vec3(.5,.43,.35)*(amb*.8+on*lit*.25);c=mix(bl,c*.45+vec3(1.,.8,.55)*on*lit*.22,s);}
      float fr=.05+.9*pow(1.-abs(d.z),4.);c=mix(c,skyc*1.1,fr*.7);gl_FragColor=vec4(c,1.);}` });
{ const g = new THREE.PlaneGeometry(1.9, 2.06); g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(wins.map(() => rr(.02, 1))), 1)); many(g, winMat, wins, { cast: false, receive: false }); }

when(.2, .24, 0);
// entrance: two leaning piers, glass wall, lobby behind it
for (const s of [-1, 1]) { const sh = new THREE.Shape([[5.7 * s, 0], [4.7 * s, 0], [3.7 * s, 10.4], [5.7 * s, 10.4]].map(p => new THREE.Vector2(...p))); add(M.plaster, new THREE.ExtrudeGeometry(sh, { depth: 4, bevelEnabled: false }).translate(0, 0, FZ - 1.6)); }
when(.56, .6, 2); box(M.plaster, 11.8, 1.1, 4.4, 0, 9.6, FZ + .45); box(M.gold, 11.9, .1, 4.5, 0, 9.55, FZ + .45); box(M.plaster, 11.4, .4, 9, 0, 9.6, FZ - 5);
const GZ = FZ + .4; when(.34, .42, 0);
box(M.inside, 9.6, 9.6, .2, 0, 0, FZ - 8); box(M.inside, .2, 9.6, 8, -4.8, 0, FZ - 4); box(M.inside, .2, 9.6, 8, 4.8, 0, FZ - 4); box(M.inside, 9.6, .1, 8.2, 0, 9.4, FZ - 4);
when(.46, .6, 1); box(M.wood, 9.4, .06, 8.2, 0, .01, FZ - 3.8); box(M.wood, 9.4, .3, 3, 0, 3.9, FZ - 6.4); box(M.wood, 3, 1.05, .7, -2, .05, FZ - 4.6); box(M.white, 3.2, .08, .9, -2, 1.1, FZ - 4.6);
many(metreUV(new THREE.BoxGeometry(1.5, .16, .5)), M.wood, Array.from({ length: 17 }, (_, i) => at(3.6 - 0 * i, .12 + i * .235, FZ - 1.3 - i * .24)));
many(new THREE.BoxGeometry(.035, 1, .035), M.gold, Array.from({ length: 46 }, (_, i) => at(-4.6 + i * .16, 4.7, FZ - 4.95))); box(M.gold, 7.4, .06, .08, -1, 5.18, FZ - 4.95);
when(.64, .76, 1); { const v = []; for (let i = 0; i <= 6; i++) v.push(at(-4.5 + i * 1.5, 4.8, GZ, [.09, 9.6, .16])); for (const y of [.06, 2.7, 5, 7.3, 9.5]) v.push(at(0, y, GZ, [9.4, .1, .14])); v.push(at(0, 1.35, GZ, [.12, 2.7, .2])); many(new THREE.BoxGeometry(1, 1, 1), M.dark, v);
  many(new THREE.CylinderGeometry(.022, .022, 1.1, 8), M.gold, [at(-.18, 1.2, GZ + .16), at(.18, 1.2, GZ + .16)]); }
const glass = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 9.5).translate(0, 4.75, GZ), plain('#9fc3cf', .04, .2, { transparent: true, opacity: .13, depthWrite: false, envMapIntensity: 2 })); scene.add(glass); solo(glass, .78, 0); when(.74, .78, 2);
box(M.plaster, 6.4, .28, 2.6, 0, 2.95, GZ + 1.2); box(M.gold, 6.46, .07, 2.66, 0, 3.05, GZ + 1.2);
when(.84, .96, 1);
// lobby pendants and wall discs in the logo colours
const glowMat = plain('#fff', .4, 0, { emissive: '#fff', emissiveIntensity: 1 });
glowMat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance*=diffuseColor.rgb;'); };
const pend = [], wires = []; for (let i = 0; i < 30; i++) { const x = rr(-4, 4), z = FZ - rr(1.2, 4.4), y = rr(4.4, 8.2); pend.push(at(x, y, z, rr(.11, .24))); wires.push(between(V(x, y, z), V(x, 9.4, z), .008)); }
const ball = new THREE.SphereGeometry(1, 20, 14), rod = new THREE.CylinderGeometry(1, 1, 1, 6);
many(ball, glowMat, pend, { cast: false, colors: i => ['#ffd08a', '#ffc878', '#ffbf45', '#ffe0b0', '#ffb070'][i % 5] }); many(rod, M.dark, wires, { cast: false });
many(new THREE.CylinderGeometry(1, 1, .08, 40).rotateX(Math.PI / 2), plain('#fff', .6), Array.from({ length: 13 }, (_, i) => at(rr(-4, 2.4), rr(5.4, 8.6), FZ - 7.8 + i * .012, rr(.25, .8))), { cast: false, colors: i => BRAND[i % 6] });
// lobby furniture: shelves of books, sofas, a rug
for (let i = 0; i < 4; i++) box(M.wood, .42, .06, 3.2, -4.45, .5 + i * .52, FZ - 3.4); box(M.wood, .42, 2.2, .06, -4.45, .02, FZ - 1.8); box(M.wood, .42, 2.2, .06, -4.45, .02, FZ - 5);
{ const b = []; for (let i = 0; i < 4; i++) for (let z = 0; z < 26; z++) { const h = rr(.26, .4); b.push(at(-4.42, .56 + i * .52 + h / 2, FZ - 1.92 - z * .118, [.26, h, rr(.06, .1)])); } many(new THREE.BoxGeometry(1, 1, 1), plain('#fff', .6), b, { cast: false, colors: i => BRAND[(i * 7) % 6] }); }
many(new RoundedBoxGeometry(1, 1, 1, 3, .14), plain('#fff', .8), [at(1.4, .28, FZ - 2.2, [1.5, .5, .75]), at(1.4, .6, FZ - 2.52, [1.5, .6, .2]), at(-.5, .22, FZ - 1.6, [.5, .4, .5]), at(.2, .22, FZ - 1.2, [.5, .4, .5])], { colors: i => ['#7f9170', '#7f9170', '#d3a04a', '#d9b294'][i] });
add(M.gold, new THREE.CylinderGeometry(1.5, 1.5, .03, 40).translate(.4, .09, FZ - 1.9));
when(.94, 1.08, 2);
// roof terrace on the low wing: timber pergola
{ const p = []; for (let i = 0; i < 22; i++) p.push(at(-16.8 + i * .5, 9.5, FZ - 3.2, 1)); many(metreUV(new THREE.BoxGeometry(.1, .2, 5)), M.wood, p); for (const x of [-16.6, -11.6, -6.6]) for (const z of [-1, -5.4]) box(M.wood, .16, 2.4, .16, x, 7.05, FZ + z); box(M.wood, 10.8, .18, .14, -11.6, 9.28, FZ - 1); box(M.wood, 10.8, .18, .14, -11.6, 9.28, FZ - 5.4); }

/* ---------- rooftop, flag and site equipment ---------- */
{ const p = [], f = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) { p.push(at(7 + i * 1.8, 11.35, FZ - 2.6 - j * 2.4, 1, -Math.PI / 2 + .45)); f.push(at(7 + i * 1.8, 11.33, FZ - 2.62 - j * 2.4, 1, -Math.PI / 2 + .45)); } many(new THREE.BoxGeometry(1.6, 1.9, .05), plain('#5d6a70', .2, .4), p); many(new THREE.BoxGeometry(1.68, 1.98, .04), M.steel, f);
  many(new RoundedBoxGeometry(1.3, .9, .9, 2, .05), M.white, [at(8, 11.4, FZ - 8.4), at(10, 11.4, FZ - 8.4), at(12, 11.4, FZ - 8.4), at(-14, 8.2, FZ - 8)]); many(new THREE.CylinderGeometry(.33, .33, .05, 24), M.dark, [at(8, 11.87, FZ - 8.4), at(10, 11.87, FZ - 8.4), at(12, 11.87, FZ - 8.4), at(-14, 8.67, FZ - 8)]); }
when(.98, 1.04, 0); cyl(M.steel, V(6.2, 0, -3), V(6.2, 7.4, -3), .05, .03, 10);
when(1.12, 1.14, 1); add(M.flag, surf((u, v) => V(6.24 + u * 1.9, 6 + v * 1.25 - u * .12, -3 + Math.sin(u * 7) * .13 * u), 24, 4));
{ // a cage of timber poles all round the building, lashed at every lift; it grows with the walls and comes down when they are done
  const pole = new THREE.CylinderGeometry(1, 1, 1, 7), up = [], lift = [], deck = [], X0 = -18.9, X1 = 18.9, Z0 = -21.2, Z1 = -4.6, H = x => x < -5.4 ? 8.6 : 12.4; const put = (x, z, i) => { const h = H(x) + rr(.4, 4.2); up.push(between(V(x + rr(-.08, .08), -.1, z), V(x + rr(-.1, .1), h, z), rr(.055, .08))); };
  const nx = 23, nz = 10; for (let i = 0; i <= nx; i++) for (const z of [Z1, Z1 + 1.25]) put(X0 + (X1 - X0) * i / nx, z); for (let i = 0; i <= nx; i += 2) put(X0 + (X1 - X0) * i / nx, Z0); for (let i = 1; i < nz; i++) for (const x of [X0, X1]) put(x, Z0 + (Z1 - Z0) * i / nz);
  for (let y = 1.7; y < 12.6; y += 1.8) { const xa = y < 8.4 ? X0 : -5.4, xm = (xa + X1) / 2; for (const z of [Z1 - .07, Z1 + 1.32, Z0]) for (const [a, b] of [[xa - .7, xm + .5], [xm - .5, X1 + .7]]) lift.push(between(V(a, y + rr(-.05, .05), z), V(b, y + rr(-.05, .05), z), .055)); for (const x of [xa, X1]) lift.push(between(V(x, y + .1, Z0 - .5), V(x, y + .1, Z1 + 1.8), .055)); for (let i = 0; i <= nx; i++) { const x = X0 + (X1 - X0) * i / nx; if (x < xa - .1) continue; lift.push(between(V(x, y + .1, Z1 - .5), V(x, y + .1, Z1 + 1.7), .04)); if (i < nx) deck.push(at(x + .82, y + .17, Z1 + .62)); if (i % 6 === 2 && i < nx) lift.push(between(V(x, y, Z1 + 1.35), V(x + 1.64, y + 1.8, Z1 + 1.35), .04)); } }
  when(.36, .56, 0, .9); const T = m => { const y = m.elements[13]; return .36 + .2 * Math.min(1, y / 13) + .04 * rnd2(); }; many(pole, M.bamboo, up, { t: i => .3 + .2 * rnd2() }); when(.36, .56, 1, .9); many(pole, M.bamboo, lift, { t: i => T(lift[i]) }); many(metreUV(new THREE.BoxGeometry(1.6, .05, .9)), M.wood, deck, { t: i => T(deck[i]) + .03 });
  const br = []; for (const [x, z] of [[9, 2.6], [11, 3.4], [2.6, -2.6]]) for (let y = 0; y < 5; y++) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) br.push(at(x + i * .29, .22 + y * .15, z + j * .36, 1, 0, rr(-.05, .05))); when(-.3, -.2, 1, .7); many(new THREE.BoxGeometry(.27, .14, .33), plain('#fff', .9), br, { colors: i => ['#d9c4a2', '#cbb592', '#e4d3b5'][i % 3] });
}

/* ---------- the sign: R O O T S, where T is a trunk holding a pencil ---------- */
when(.88, .98, 2); const signMats = []; const lum = (c, k = 1) => { const m = plain(c, .35, 0, { emissive: c }); m.userData.k = k; signMats.push(m); return m; };
{ const font = new Font(letters), y0 = 10.72, z0 = FZ + 2.1, S = 2.05; let x = -4.35; const L = { R: lum('#dda23c'), O: lum('#6f9377'), P: lum('#c05a45'), S: lum('#dda23c') };
  for (const [ch, m] of [['R', L.R], ['O', L.O], ['O', L.P], ['T'], ['S', L.S]]) {
    if (ch === 'T') { x += .85; const c = x; const tr = lum('#b5713a', .55); cyl(tr, V(c, y0, z0 + .2), V(c, y0 + .55, z0 + .2), .42, .2, 14); cyl(tr, V(c, y0 + .55, z0 + .2), V(c, y0 + 1.75, z0 + .2), .2, .17, 14);
      const y = y0 + 1.86, a = [V(c - .85, y - .1, z0 + .2), V(c - .62, y - .07, z0 + .2), V(c + .6, y + .1, z0 + .2), V(c + 1.0, y + .16, z0 + .2)]; cyl(lum('#d99a88', .5), a[0], a[1], .16, .16, 6); cyl(L.R, a[1], a[2], .16, .16, 6); cyl(M.wood, a[2], a[3], .16, .03, 6); x += .95; continue; }
    const g = new TextGeometry(ch, { font, size: S, depth: .34, curveSegments: 10, bevelEnabled: true, bevelThickness: .04, bevelSize: .03, bevelSegments: 2 }); g.computeBoundingBox(); const b = g.boundingBox; g.translate(x - b.min.x, y0 - b.min.y, z0); add(m, g); x += b.max.x - b.min.x + .16;
  } }

/* ---------- the tree ---------- */
// a broad courtyard oak: bare trunk to head height, then a full round crown
const HERO = o => { const b = o.branch, l = o.leaves; o.seed = 4117; b.levels = 3; Object.assign(b.children, { 0: 11, 1: 6, 2: 4 }); Object.assign(b.angle, { 1: 58, 2: 52, 3: 46 }); Object.assign(b.start, { 1: .4, 2: .22, 3: .1 }); Object.assign(b.length, { 0: 36, 1: 27, 2: 13, 3: 6 }); Object.assign(b.radius, { 0: 2.3, 1: .72, 2: .62, 3: .6 }); Object.assign(b.gnarliness, { 0: .04, 1: .12, 2: .16, 3: .06 }); Object.assign(b.sections, { 0: 12, 1: 8, 2: 5, 3: 3 }); Object.assign(b.segments, { 0: 14, 1: 7, 2: 4, 3: 3 }); b.force.strength = .012; Object.assign(l, { count: 11, start: .05, size: 3.5, sizeVariance: .5, angle: 50 }); };
when(-9, -9);
let leaves, leafFull; const tips = [];
{ const g = growTree('oak_large', 8.6, { rnd, edit: HERO }); g.trunk.translate(PC.x, .1, PC.z); g.leaves.translate(PC.x, .1, PC.z);
  const p = g.leaves.attributes.position; for (let i = 0; i < p.count; i += 8) if (p.getY(i) > 3.4 && p.getY(i) < 7) tips.push(V().fromBufferAttribute(p, i));
  const bm = M.bark.clone(); bm.map = plants.bark.clone(); bm.normalMap = plants.barkN.clone(); bm.roughnessMap = plants.barkR.clone(); for (const t of [bm.map, bm.normalMap, bm.roughnessMap]) { t.repeat.set(1, .22); t.needsUpdate = true; }
  const trunk = new THREE.Mesh(g.trunk, bm); trunk.castShadow = trunk.receiveShadow = true; tree.add(trunk);
  leaves = new THREE.Mesh(g.leaves, foliage(plants.leaf.oak, '#bcc49a', .035, { roughness: .8, alphaTest: .26 })); leaves.castShadow = leaves.receiveShadow = true; leaves.customDepthMaterial = leafDepth(plants.leaf.oak); leaves.frustumCulled = false; tree.add(leaves); leafFull = g.leaves.index.count; }
for (let i = 0; i < 11; i++) { let t = i / 11 * Math.PI * 2 + rr(-.2, .2), a = V(PC.x + Math.cos(t) * .2, 1.0, PC.z + Math.sin(t) * .2), r = .2; for (let k = 1; k < 9; k++) { t += rr(-.13, .13); const R = .3 + k * .42, b = V(PC.x + Math.cos(t) * R, Math.max(-.1, .85 * Math.exp(-k * .42) + .16 - k * .025), PC.z + Math.sin(t) * R); cyl(M.bark, a, b, r, r *= .87, 8); a = b; } }
const card = (map, w) => { const g = new THREE.PlaneGeometry(w, 1, 1, 2).translate(0, .5, 0), h = g.clone().rotateY(Math.PI / 2), m = mergeGeometries([g, h]); const n = m.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, .25); m.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n.count * 3).fill(1), 3)); return m; };
const lant = [], lw = []; { const s = tips.filter(p => p.y < 6.6); for (let i = 0; i < 34; i++) { const p = s[Math.floor(rnd() * s.length)], y = p.y - rr(.5, 1.5); lant.push(at(p.x, y, p.z, rr(.08, .14))); lw.push(between(V(p.x, y, p.z), p, .006)); } }
when(1.5, 1.75); many(ball, glowMat, lant, { parent: tree, cast: false, colors: i => ['#ffc56b', '#ffc56b', '#ff9e3d', '#ffdf9a'][i % 4] }); many(rod, M.dark, lw, { parent: tree, cast: false });

/* ---------- roots inlaid in the paving, running to the door, playground and gate ---------- */
const rootU = { k: { value: 1 }, len: { value: 60 } };
{ const geos = []; const grow = (x, z, a, len, w, goal, d0, lvl) => {
    const P = [], D = [], I = []; const N = Math.floor(len / .28); let n = 0;
    for (let i = 0; i <= N; i++) {
      if (goal) { let e = Math.atan2(goal[1] - z, goal[0] - x) - a; e = Math.atan2(Math.sin(e), Math.cos(e)); a += e * .1; if (Math.hypot(goal[0] - x, goal[1] - z) < .5) break; }
      a += rr(-.3, .3); x += Math.cos(a) * .28; z += Math.sin(a) * .28; if (z < FZ + .6 || Math.hypot(x - PC.x, z - PC.z) < PR + .5 && i > 2 || (x > 6.4 && z < 9.6) || !inside(x, z, .93)) break;
      const q = w * (1 - i / N * .8), nx = -Math.sin(a) * q, nz = Math.cos(a) * q; P.push(x + nx, .012, z + nz, x - nx, .012, z - nz); D.push(d0 + i * .28, d0 + i * .28); if (n) I.push(n * 2 - 2, n * 2 - 1, n * 2, n * 2 - 1, n * 2 + 1, n * 2); n++;
      if (lvl && rnd() < .13) grow(x, z, a + (rnd() < .5 ? -1 : 1) * rr(.5, 1), rr(1.4, 4.2), q * .62, null, d0 + i * .28, lvl - 1);
    }
    if (n < 2) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(D, 1)); g.setIndex(I); geos.push(g); };
  for (const [a, ...goal] of [[-.75, 0, -7.6], [-.95, -1.2, -7.4], [-.15, 6.2, -1], [.1, 6.2, 4], [.42, 3.5, 12], [.8, -1, 17], [1.2, -8, 17], [1.9, -15, 15], [2.7, -20, 8], [-1.7, -13, -7]]) grow(PC.x + Math.cos(a) * (PR + .6), PC.z + Math.sin(a) * (PR + .6), a, 26, .085, goal, 0, 2);
  const m = plain('#d9a441', .3, .9, { emissive: '#ffa436', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = s => { s.uniforms.uT = time; s.uniforms.uK = rootU.k; s.uniforms.uR = rootU.len; s.vertexShader = 'attribute float aD;varying float vDst;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDst=aD;'); s.fragmentShader = 'varying float vDst;uniform float uT,uK,uR;\n' + s.fragmentShader.replace('void main() {', 'void main() {\nif(vDst>uR)discard;').replace('#include <emissivemap_fragment>', 'float pl=fract(vDst*.09-uT*.16);totalEmissiveRadiance*=uK*(.55+3.2*pow(pl,9.)+4.*smoothstep(uR-1.6,uR,vDst)*step(uR,40.));'); }; uniq(m);
  const r = new THREE.Mesh(mergeGeometries(geos), m); r.receiveShadow = true; scene.add(r); }

/* ---------- playground ---------- */
when(1.02, 1.06, 1);
const TX = 12.7, TZ = 1.4; box(M.turf, 12.4, .06, 15.6, TX, 0, TZ); box(M.white, 12.7, .05, 15.9, TX, 0, TZ);
when(1.3, 1.36, 2);
{ // shade sail like the real one
  const c = [V(6.8, 5.7, -3.6), V(18.4, 4.2, -3.6), V(6.8, 4.1, 7.6), V(18.4, 5.9, 7.6)];
  add(M.cloth, surf((u, v) => { const p = c[0].clone().lerp(c[1], u).lerp(c[2].clone().lerp(c[3], u), v); p.y -= Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * .25; const m = V(12.6, p.y, 2), k = .2 * (Math.sin(u * Math.PI) * Math.pow(2 * v - 1, 6) + Math.sin(v * Math.PI) * Math.pow(2 * u - 1, 6)); return p.lerp(m, k); }, 28, 28), false);
  for (const p of c) cyl(M.dark, V(p.x + Math.sign(p.x - 12.6) * .35, 0, p.z + Math.sign(p.z - 2) * .35), p.clone().setY(p.y + .15), .09, .06, 12); }
when(1.12, 1.24, 2);
{ // slide
  const X = 9, Z = -1.6; const path = t => { const s = Math.min(1, t / .82); return [Z + t * 4.6, 2.15 * (1 - (s * s * (3 - 2 * s))) + .2]; };
  add(M.slide, surf((u, v) => { const [z, y] = path(v), e = Math.abs(u * 2 - 1); return V(X + (u - .5) * .95, y + Math.pow(e, 6) * .3, z); }, 18, 30));
  box(M.yellow, 1.1, .08, 1, X, 2.27, Z - .5); for (const x of [-.5, .5]) for (const z of [-.95, -.05]) cyl(M.green, V(X + x, 0, Z + z), V(X + x, 3.2, Z + z), .045);
  many(new THREE.BoxGeometry(1, .06, .16), M.yellow, Array.from({ length: 7 }, (_, i) => at(X, .3 + i * .29, Z - 1.75 + i * .12))); for (const x of [-.5, .5]) cyl(M.green, V(X + x, 0, Z - 1.85), V(X + x, 2.35, Z - .97), .04);
  add(M.yellow, new THREE.ConeGeometry(1, .7, 4).rotateY(Math.PI / 4).translate(X, 3.5, Z - .5)); }
when(1.18, 1.3, 1);
{ // swings
  const x0 = 12.2, x1 = 17.2, z = -3.2; for (const x of [x0, x1]) for (const s of [-1, 1]) cyl(M.blue, V(x, 0, z + s * .95), V(x, 2.7, z), .06); cyl(M.blue, V(x0 - .15, 2.7, z), V(x1 + .15, 2.7, z), .065);
  const ch = [], st = []; [13, 14.7, 16.4].forEach((x, i) => { const w = [.35, -.2, .1][i]; for (const s of [-.24, .24]) ch.push(between(V(x + s, .62 + Math.abs(w) * .1, z + w), V(x + s, 2.7, z), .013)); st.push(at(x, .6 + Math.abs(w) * .1, z + w, 1, w * .5)); }); many(rod, M.steel, ch); many(new RoundedBoxGeometry(.58, .06, .26, 2, .03), plain('#fff', .4), st, { colors: i => ['#b8614a', '#d3a04a', '#7f9170'][i] }); }
when(1.24, 1.4, 2);
{ // flower tables with stools
  const s = new THREE.Shape(); for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2, r = .8 + .1 * Math.cos(a * 6); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  const top = new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 3 }).rotateX(-Math.PI / 2), T = [[11.9, 5.6, '#e6cf9a'], [15.6, 4.2, '#b3bf9c'], [15.2, 7.4, '#e3bfa8']];
  many(top, plain('#fff', .35), T.map(t => at(t[0], .58, t[1])), { colors: i => T[i][2] }); const lg = [], so = []; T.forEach(t => { for (let i = 0; i < 4; i++) lg.push(at(t[0] + Math.cos(i * 1.571 + .8) * .55, .3, t[1] + Math.sin(i * 1.571 + .8) * .55, [.045, .6, .045])); for (let i = 0; i < 6; i++) so.push(at(t[0] + Math.cos(i * 1.047) * 1.25, .2, t[1] + Math.sin(i * 1.047) * 1.25)); });
  many(rod, M.yellow, lg); many(new THREE.CylinderGeometry(.19, .16, .34, 18), plain('#fff', .4), so, { colors: i => BRAND[i % 6] }); }
{ // climbing dome, sandbox with umbrella, spring duck
  const g = new THREE.IcosahedronGeometry(1.25, 1), p = g.attributes.position, e = new Map(), pts = new Map(), k = v => v.toArray().map(n => n.toFixed(2)).join(); for (let i = 0; i < p.count; i += 3) { const t = [0, 1, 2].map(j => V().fromBufferAttribute(p, i + j)); for (let j = 0; j < 3; j++) { const a = t[j], b = t[(j + 1) % 3]; if (a.y < -.05 || b.y < -.05) continue; const c = V(17, .05, .3); e.set([k(a), k(b)].sort().join('|'), [a.clone().add(c), b.clone().add(c)]); pts.set(k(a), a.clone().add(c)); } }
  many(rod, plain('#fff', .35), [...e.values()].map(q => between(q[0], q[1], .032)), { colors: i => BRAND[i % 6] }); many(ball, M.steel, [...pts.values()].map(q => at(q.x, q.y, q.z, .06)));
  add(M.wood, new THREE.CylinderGeometry(1.15, 1.15, .28, 6).translate(9.1, .18, 6.4)); add(M.sand, new THREE.CylinderGeometry(1, 1, .3, 6).translate(9.1, .18, 6.4)); add(M.sand, new THREE.ConeGeometry(.32, .3, 14).translate(8.8, .46, 6.6)); cyl(M.white, V(9.9, 0, 5.9), V(9.9, 2.3, 5.9), .035); const um = new THREE.ConeGeometry(1.25, .5, 10, 1, true); add(M.umb, um.translate(9.9, 2.3, 5.9));
  for (const [x, z, c] of [[7.5, 1.9, M.yellow], [7.5, 3.7, M.green]]) { for (let i = 0; i < 9; i++) add(M.steel, new THREE.TorusGeometry(.1, .018, 6, 14).rotateX(Math.PI / 2).translate(x, .1 + i * .04, z)); add(c, new THREE.SphereGeometry(.34, 18, 12).scale(1, .75, 1.35).translate(x, .7, z)); add(c, new THREE.SphereGeometry(.19, 14, 10).translate(x, 1.1, z + .32)); add(M.crane, new THREE.ConeGeometry(.08, .2, 10).rotateX(Math.PI / 2).translate(x, 1.08, z + .57)); } }
// letter blocks spelling the nursery's Arabic root word
{ const T = [['ج', '#cf9a45'], ['ذ', '#75886a'], ['و', '#b05a44'], ['ر', '#74909c']]; T.forEach(([c, k], i) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'); g.fillStyle = k; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#fff8ea'; g.lineWidth = 10; g.strokeRect(20, 20, 216, 216); g.fillStyle = '#fff8ea'; g.font = '800 150px Cairo,Tahoma,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const q = g.measureText(c); g.fillText(c, 128, 128 + (q.actualBoundingBoxAscent - q.actualBoundingBoxDescent) / 2);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const b = new THREE.Mesh(new RoundedBoxGeometry(.92, .92, .92, 4, .07), plain('#fff', .38, 0, { map: t })); b.position.set(5.5 - i * 1.06, .46, 6.6 + [0, .18, -.08, .12][i]); b.rotation.y = [-.12, .08, -.05, .16][i]; b.castShadow = b.receiveShadow = true; scene.add(b); solo(b, 1.42 + i * .05, 2); }); }
when(1.55, 1.7);
// seven weekday balloons, as on the classroom wall
{ const k = V(6.1, .5, -5.2), b = [], s = [], c = ['#8f9f7c', '#b8614a', '#a99a86', '#7f98a3', '#d3a04a', '#c98650', '#d9b294']; for (let i = 0; i < 7; i++) { const a = i / 6 * Math.PI * 2, r = i ? .55 : 0, p = V(k.x + Math.cos(a) * r, 3.2 + (i ? rr(-.35, .3) : .55), k.z + .5 + Math.sin(a) * r); b.push(at(p.x, p.y, p.z, [.32, .39, .32])); s.push(between(k, p.clone().setY(p.y - .38), .006)); } many(ball, new THREE.MeshPhysicalMaterial({ roughness: .25, clearcoat: 1, clearcoatRoughness: .1 }), b, { colors: i => c[i] }); many(rod, M.white, s); }
when(1.1, 1.2, 2);
// benches and school bags
for (const [x, z, r] of [[-2.7, 6.4, 1.25], [-14.8, 9.4, -.9]]) { for (let i = -1; i <= 1; i++) { const g = new THREE.BoxGeometry(2.3, .07, .17).translate(0, .46, i * .2).rotateY(r).translate(x, 0, z); add(M.wood, g); } for (const s of [-.8, .8]) add(M.dark, new THREE.BoxGeometry(.08, .43, .5).translate(s, .215, 0).rotateY(r).translate(x, 0, z)); }
when(1.6, 1.7); { const q = [[-2.4, 5.6], [-2.6, 6.2], [-2.86, 6.9]].map(([x, z], i) => at(x, .73, z, 1, 0, 1.25 + i * .1)), col = ['#b8614a', '#7f98a3', '#7f9170'], R = (w, h, d, x, y, z, r) => new RoundedBoxGeometry(w, h, d, 3, r).translate(x, y, z), t = i => 1.62 + i * .03;
  many(mergeGeometries([R(.34, .44, .19, 0, 0, 0, .085)]), plain('#fff', .75), q, { colors: i => col[i], t }); many(mergeGeometries([R(.26, .19, .09, 0, -.09, .11, .035), R(.05, .2, .13, -.19, -.1, 0, .02), R(.05, .2, .13, .19, -.1, 0, .02)]), plain('#fff', .8), q, { colors: i => ['#d9a58f', '#b3c4ca', '#d3a04a'][i], t });
  many(mergeGeometries([R(.27, .014, .02, 0, .085, .1, .006), R(.22, .012, .02, 0, -.03, .155, .005), new THREE.TorusGeometry(.05, .011, 6, 16, Math.PI).toNonIndexed().translate(0, .215, 0), R(.05, .36, .02, -.1, 0, -.105, .008), R(.05, .36, .02, .1, 0, -.105, .008)].map(g => g.index ? g.toNonIndexed() : g)), M.dark, q, { t }); }

/* ---------- lamp posts, hopscotch, bus ---------- */
when(1.3, 1.45, 0); { const q = [[-16.4, 5.6], [-15.6, -2.6], [4.9, 10.8], [-4.6, -3.4]]; many(new THREE.CylinderGeometry(.035, .06, 3.4, 10).translate(0, 1.7, 0), M.dark, q.map(p => at(p[0], 0, p[1]))); when(1.5, 1.6); many(ball, glowMat, q.map(p => at(p[0], 3.5, p[1], .17)), { cast: false, colors: () => '#ffd296' }); }
{ const cv = document.createElement('canvas'); cv.width = 256; cv.height = 1024; const g = cv.getContext('2d'); g.font = '800 84px Cairo,Tahoma,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; [[64], [64], [0, 128], [64], [0, 128], [64]].reduce((n, row, i) => row.reduce((m, x) => { g.fillStyle = BRAND[m % 6]; g.fillRect(x + 6, 1024 - (i + 1) * 150, 116, 138); g.fillStyle = '#fff8ea'; g.fillText(m + 1, x + 64, 1024 - (i + 1) * 150 + 72); return m + 1; }, n), 0);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const h = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 6.2).rotateX(-Math.PI / 2), plain('#fff', .8, 0, { map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); h.position.set(1.3, .014, 1.2); h.receiveShadow = true; scene.add(h); solo(h, 1.35); }
when(1.55, 1.8);

/* ---------- string lights ---------- */
{ const b = [], w = []; for (const [p, q, n] of [[V(-4.6, 7.2, -5.6), V(-9, 6.2, 3.6), 16], [V(4.6, 7.4, -5.6), V(6.45, 5.7, -3.9), 8], [V(4.6, 7.4, -5.6), V(6.45, 4.2, 7.9), 22], [V(-9, 6.4, 3.6), V(6.45, 4.2, 7.9), 24]]) { let l; for (let i = 0; i <= n; i++) { const t = i / n, a = p.clone().lerp(q, t); a.y -= Math.sin(t * Math.PI) * p.distanceTo(q) * .09; if (l) w.push(between(l, a, .012)); l = a; if (i && i < n) b.push(at(a.x, a.y - .09, a.z, .065)); } } many(ball, glowMat, b, { cast: false, colors: () => '#ffc878' }); many(rod, M.dark, w, { cast: false }); }

/* ---------- pencil fence ---------- */
when(1.05, 1.5, 1);
{ const ft = i => 1.05 + .5 * i / 220, p = []; for (let z = -4; z < 9; z += .34) p.push([19.3, z, 1.1]); for (let x = 7; x < 19.6; x += .34) p.push([x, 9.7, .62]); const col = i => BRAND[(i * 5 + (i >> 2)) % 6];
  const body = metreUV(new THREE.CylinderGeometry(.11, .11, 1, 6)); many(body, plain('#fff', .42), p.map(q => at(q[0], q[2] / 2, q[1], [1, q[2], 1])), { colors: col, t: ft }); many(new THREE.CylinderGeometry(.035, .11, .2, 6), plain('#e3b780', .6), p.map(q => at(q[0], q[2] + .1, q[1])), { t: ft }); many(new THREE.ConeGeometry(.035, .08, 6), plain('#fff', .5), p.map(q => at(q[0], q[2] + .24, q[1])), { colors: col, t: ft }); }

/* ---------- planting ---------- */
when(1, 1.06, 1);
for (const [x, w] of [[-11.6, 11], [11.9, 10.4]]) { box(M.wood, w, .5, .8, x, 0, FZ + 1.9); }
when(1.06, 1.3); { const l = [], f = []; for (let i = 0; i < (small ? 700 : 1300); i++) { const L = i % 2, x = L ? rr(-16.9, -6.3) : rr(6.9, 16.9); l.push(at(x, .45 + rr(0, .3), FZ + 1.9 + rr(-.35, .35), rr(.3, .55), rr(-.5, .5), rr(0, 6), rr(-.5, .5))); if (i % 14 === 0) f.push(at(x, .48, FZ + 1.9 + rr(-.3, .35), rr(.45, .62), 0, rr(0, 6))); }
  for (let i = 0; i < 700; i++) { const a = rr(0, 6.3), r = rr(.5, 1.75), y = .47 * Math.sqrt(1 - (r / 1.95) ** 2); l.push(at(PC.x + Math.cos(a) * r, y, PC.z + Math.sin(a) * r, rr(.2, .36), rr(-.6, .6), rr(0, 6), rr(-.6, .6))); if (i % 16 === 0) f.push(at(PC.x + Math.cos(a) * r, y - .03, PC.z + Math.sin(a) * r, rr(.34, .5), 0, rr(0, 6))); }
  const spray = many(card(plants.leaf.ash, .7), foliage(plants.leaf.ash, '#c2c39a', .03, { alphaTest: .22 }), l, {}); spray.customDepthMaterial = leafDepth(plants.leaf.ash); buildable(spray.customDepthMaterial);
  plants.flowers.forEach((parts, k) => { const at1 = f.filter((_, i) => i % 2 === k); for (const q of parts) many(q.g, q.m, at1, { t: i => 1.12 + .2 * i / at1.length }); }); }
{ const n = small ? 16000 : 52000, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.011, 0, 0, .011, 0, 0, -.007, .07, .012, .007, .07, .012, 0, .13, .04], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(5).fill([0, 1, .15]).flat(), 3)); g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  const l = []; for (let i = 0; i < n; i++) l.push(at(TX + rr(-6.15, 6.15), .055, TZ + rr(-7.75, 7.75), rr(.6, 1.15), rr(-.2, .2), rr(0, 6.3), rr(-.25, .25))); const c = ['#9aa06c', '#a9a877', '#878f5e', '#b9b286'];
  many(g, sway(plain('#fff', .75, 0, { side: THREE.DoubleSide }), .02, true), l, { cast: false, layer: 1, colors: i => c[i % 4] }); }
{ // olive trees and grey-green scrub on the rock
  const o = growTree('ash_small', 4.4, { rnd, detail: { sectionStride: 2, segmentFactor: .7 }, edit: q => { q.seed = 913; q.branch.gnarliness[0] = .16; q.branch.gnarliness[1] = .3; q.leaves.size *= 1.9; q.leaves.count = Math.round(q.leaves.count * 1.5); } }), q = []; let i = 0;
  for (const [x, z, s] of [[-20.4, -1, 1.15], [-20.2, -12, 1], [20.7, -10, 1.1], [20.6, 1.4, 1.05], [19.6, -17.5, .9], [20.9, -4.4, .8]]) q.push(at(x, -.05, z, s, 0, i++ * 1.7));
  for (const [a, v, s] of [[1.35, .3, .85], [1.95, .22, .7], [.62, .3, .8], [2.55, .3, .9], [.2, .25, .7], [2.95, .35, .65]]) { const p = cliff(a, v); q.push(at(p.x, p.y + .4, p.z, s, 0, a * 5)); }
  const t = k => 1.02 + .5 * k / q.length; when(1.02, 1.5, 1); many(o.trunk, new THREE.MeshStandardMaterial({ map: plants.bark, roughness: 1, color: '#d9cdbd' }), q, { t }); const lv = many(o.leaves, foliage(plants.leaf.oak, '#b9bd94', .03, { alphaTest: .22 }), q, { t }); lv.customDepthMaterial = leafDepth(plants.leaf.oak); buildable(lv.customDepthMaterial);
  const b = []; for (let k = 0; k < (small ? 420 : 900); k++) { const a = Math.floor(rnd() * 46) / 46 * Math.PI * 2 + rr(-.05, .05), p = cliff(a, rr(.02, .42)); b.push(at(p.x + rr(-.3, .3), p.y + rr(.2, .9), p.z + rr(-.3, .3), rr(.7, 1.35), rr(-.8, .8), rr(0, 6), rr(-.8, .8))); } when(-9, -9); const sc = many(card(plants.leaf.ash, .8), foliage(plants.leaf.oak, '#a3a684', .02, { alphaTest: .22 }), b, { cast: false, t: k => k % 3 ? 1 + .4 * k / b.length : -9 }); }

for (const [m, g] of bins) { const o = new THREE.Mesh(mergeGeometries(g), m); o.castShadow = o.receiveShadow = true; o.customDepthMaterial = depthMat; (m === M.bark ? tree : scene).add(o); }

/* ---------- pipeline and times of day ---------- */
const pipe = new Pipeline(renderer, sun), G = pipe.grade.uniforms, VL = pipe.vol.uniforms;
[[-6.3, .3, -4.4, .12, 1, -.18], [6.3, .3, -4.4, -.12, 1, -.18], [-7, .4, 7.2, -.33, 1, -.55], [12.6, 5, 2, 0, -1, 0]].forEach((s, i) => { VL.sp.value[i].set(s[0], s[1], s[2]); VL.sdir.value[i].set(s[3], s[4], s[5]).normalize(); });
[[0, 3.4, -6.6], [-9, 5.3, 3.6], [0, 11.7, -6.4], [12.6, 4.3, 2.6], [-9, .7, 3.6]].forEach((p, i) => VL.pp.value[i].set(...p));
const ups = [0, 1, 2].map(i => { const l = new THREE.SpotLight('#ffcf96', 0, 22, .42, .7, 1.4); l.position.copy(VL.sp.value[i]); l.target.position.copy(l.position).addScaledVector(VL.sdir.value[i], 8); scene.add(l, l.target); return l; });

const TIMES = {
  dusk: { sun: [.62, .36, .62], sc: '#ffd3ab', si: 3.5, top: '#d9d6d0', mid: '#f1dfc6', hor: '#ffe3bd', cloud: '#fff0dc', skyK: 1, env: .8, hemi: .4, fog: '#eadbc6', fogD: 0, lit: 3.1, amb: .3, glow: 5, sign: 1.5, roots: 2.2, night: .5, stars: 0, dens: 0, vs: 0, wet: 0, ground: '#cdb596', sea: '#a5afad', skyS: .6, ambK: 0, clothE: .3, leafE: .1,
    g: { expo: 1.06, slope: [1.02, 1, .97], offset: [.004, .002, -.004], power: [1, 1.01, 1.03], shadow: '#080402', high: '#0c0600', sat: .98, con: .2, vig: 0 }, bloom: .3 },
  dawn: { sun: [.42, .7, .6], sc: '#fff3e2', si: 3.3, top: '#d5d8da', mid: '#ece6dc', hor: '#f3eadc', cloud: '#ffffff', skyK: 1, env: .72, hemi: .35, fog: '#eadbc6', fogD: 0, lit: .02, amb: .6, glow: .8, sign: .4, roots: 1.6, night: 0, stars: 0, dens: 0, vs: 0, wet: 0, ground: '#c4b6a2', sea: '#a3b0b3', skyS: .3, ambK: 0, clothE: .16, leafE: .1,
    g: { expo: 1.02, slope: [1.02, 1, .97], offset: [.006, .004, 0], power: [1, 1, 1], shadow: '#060403', high: '#060400', sat: .9, con: .2, vig: 0 }, bloom: .02 },
  morning: { name: 'الصبح', sun: [.52, .6, .62], sc: '#ffeeda', si: 3.5, top: '#2c6cb4', mid: '#7fb2dc', hor: '#dbe7ea', cloud: '#ffffff', skyK: 1, env: .75, hemi: .25, fog: '#cbdbe2', fogD: .0042, lit: .35, amb: .95, glow: 1.3, sign: .55, roots: .35, night: 0, stars: 0, dens: .009, vs: 1.5, wet: .42, ground: '#a39c8a', sea: '#1f5f78', skyS: 1.6, ambK: .02, clothE: .16, leafE: .12,
    g: { expo: 1.12, slope: [1.04, 1.01, .97], offset: [0, .002, .008], power: [1.02, 1, .98], shadow: '#02070d', high: '#0a0600', sat: 1.12, con: .22, vig: .22 }, bloom: .3 },
  sunset: { name: 'الغروب', sun: [-.82, .40, .04], sc: '#ffb673', si: 5.4, top: '#2a5596', mid: '#8f9fbd', hor: '#ffc98c', cloud: '#f2a88e', skyK: .9, env: .85, hemi: .2, fog: '#d9ae94', fogD: .003, lit: 1.15, amb: .42, glow: 4, sign: 1.1, roots: 1.5, night: .3, stars: .05, dens: .013, vs: 3, wet: .95, ground: '#85694f', sea: '#33586b', skyS: 1.6, ambK: .02, clothE: .16, leafE: .12,
    g: { expo: .95, slope: [1.04, 1, .96], offset: [-.012, -.004, .012], power: [1.05, 1.02, .98], shadow: '#030d18', high: '#0f0700', sat: 1.12, con: .32, vig: .34 }, bloom: .36 },
  night: { name: 'بالليل', sun: [-.5, .62, .42], sc: '#93b2ff', si: .75, top: '#071129', mid: '#122650', hor: '#2c4474', cloud: '#1b2c50', skyK: 1, env: .9, hemi: .22, fog: '#1b2c52', fogD: .0014, lit: 1.6, amb: .06, glow: 5.5, sign: 1.35, roots: 3, night: 1, stars: 1, dens: .007, vs: 1.2, wet: 1, ground: '#1b2438', sea: '#0a1730', skyS: .25, ambK: .05, clothE: .1, leafE: .02,
    g: { expo: 1.05, slope: [1.03, 1, 1.03], offset: [-.016, -.012, .002], power: [1.05, 1.02, .96], shadow: '#02081a', high: '#0d0600', sat: 1.14, con: .28, vig: .36 }, bloom: .42 },
};
let now, envRT, dirty = true;
const ca = C(), cb = C(), blend = (a, b, t) => typeof a === 'number' ? a + (b - a) * t : typeof a === 'string' && a[0] === '#' ? '#' + ca.set(a).lerp(cb.set(b), t).getHexString() : Array.isArray(a) ? a.map((x, i) => blend(x, b[i], t)) : typeof a === 'object' ? Object.fromEntries(Object.keys(a).map(k => [k, blend(a[k], b[k], t)])) : a;
function setTime(k) { now = k; apply(TIMES[k], true); document.querySelectorAll('#times button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); }
let expo = 1;
function apply(p, env) {
  expo = p.g.expo; const d = V(...p.sun).normalize();
  sun.position.copy(d).multiplyScalar(60); sun.color.set(p.sc); sun.intensity = p.si; renderer.shadowMap.needsUpdate = dirty = true;
  for (const c of ['top', 'mid', 'hor']) skyU[c].value.set(p[c]).multiplyScalar(p.skyK); skyU.cc.value.set(p.cloud).multiplyScalar(p.skyK); skyU.sd.value.copy(d); skyU.sc.value.set(p.sc).multiplyScalar(p.skyS); skyU.stars.value = p.stars;
  envGround.material.color.set(p.ground); if (env) { skyU.disc.value = 0; envRT?.dispose(); envRT = pm.fromScene(envScene, 0, .1, 500); skyU.disc.value = 1; scene.environment = envRT.texture; } scene.environmentIntensity = p.env;
  hemi.color.set(p.mid); hemi.groundColor.set(p.ground); hemi.intensity = p.hemi; scene.fog.color.set(p.fog); scene.fog.density = p.fogD;
  winU.lit.value = p.lit; winU.amb.value = p.amb; glowMat.emissiveIntensity = p.glow; signMats.forEach(m => m.emissiveIntensity = p.sign * m.userData.k); rootU.k.value = p.roots; M.inside.emissiveIntensity = .08 + p.night * .1; M.cloth.emissiveIntensity = p.clothE; leafMats.forEach(m => m.emissiveIntensity = p.leafE);
  lamps.forEach((l, i) => l.intensity = LG[i] * p.night); ups.forEach((l, i) => l.intensity = [130, 130, 150][i] * p.night);
  mirror.wet.value = p.wet; seaU.base.value.set(p.sea); seaU.bg.value.set(p.fog); VL.dens.value = p.dens; VL.sd.value.copy(d); VL.sc.value.set(p.sc).multiplyScalar(p.vs); VL.amb.value.set(p.fog).multiplyScalar(p.ambK);
  VL.scol.value.forEach((c, i) => c.set(4.2, 2.8, 1.4).multiplyScalar(p.night * [1, 1, .9, .8][i])); [[2.2, 1.5, .8], [1.9, 1.15, .45], [1.3, 1, .5], [1.6, 1.1, .6], [1.6, .8, .2]].forEach((c, i) => VL.pcol.value[i].set(...c).multiplyScalar(p.night * .55));
  for (const u of ['slope', 'offset', 'power']) G[u].value.set(...p.g[u]); for (const u of ['expo', 'sat', 'con', 'vig']) G[u].value = p.g[u]; G.shadow.value.set(p.g.shadow); G.high.value.set(p.g.high); pipe.bloom.strength = p.bloom;
}

/* ---------- camera ---------- */
const VIEWS = { front: ['الواجهة', [2.6, 1.75, 21.5], [-.7, 4.1, -4]], tree: ['الشجرة', [-.6, 2.5, 13.2], [-8.3, 3.1, 1.8]], play: ['الملعب', [9.4, 2.5, 15], [12.4, 1.7, 0]], door: ['المدخل', [-1.4, 1.5, 6.4], [.1, 4.2, -9]], top: ['الجزيرة', [30, 13, 58], [0, 1, -5]] };
const ctl = new OrbitControls(cam, renderer.domElement); Object.assign(ctl, { enableDamping: true, dampingFactor: .06, enablePan: false, minDistance: 4, maxDistance: 120, rotateSpeed: .55, zoomSpeed: .7 });
let tween, touched = false, view = 'front'; ctl.addEventListener('start', () => { touched = true; tween = null; });
const spot = k => { const [, p, t] = VIEWS[k], a = V(...t), f = k === 'top' ? Math.max(1, 1.2 / cam.aspect) : Math.min(1.7, Math.max(1, 1.45 / cam.aspect)); return [V(...p).sub(a).multiplyScalar(f).add(a).setY(Math.max(1.2, p[1])), a]; };
function go(k, jump) { view = k; const [p, t] = spot(k); touched = false; if (jump || calm) { cam.position.copy(p); ctl.target.copy(t); tween = null; } else tween = { a: cam.position.clone(), b: p, c: ctl.target.clone(), d: t, s: performance.now() }; document.querySelectorAll('#views button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); }


/* ---------- construction pose ---------- */
const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
let lastB = -1, envT = -1;
function pose(b) { // everything that depends on the timeline but is not in a shader
  if (b === lastB) return; lastB = uB.value = b; renderer.shadowMap.needsUpdate = true;
  const g = .17 + .83 * sm(.98, 1.7, b); tree.scale.setScalar(g); tree.position.set(PC.x * (1 - g), .25 * (1 - g), PC.z * (1 - g)); leaves.geometry.setDrawRange(0, Math.floor(leafFull / 12 * (.6 + .4 * sm(1, 1.75, b))) * 12);
  rootU.len.value = b > .75 ? 60 : 1.2 + 34 * Math.pow(Math.max(0, b) / .5, 1.3);
  for (const q of solos) { const t = Math.min(1, Math.max(0, (b - q.t) / .14)), k = 1 - (1 - t) ** 3; q.o.visible = k > .001; q.y ??= q.o.position.y; q.o.scale.copy(q.s).multiplyScalar(q.mode === 2 ? Math.min(1, k * 4) : 1); if (q.mode === 1) q.o.scale.multiplyScalar(k); if (q.mode === 0) q.o.scale.y *= k; if (q.mode === 2) q.o.position.y = q.y + 5 * (1 - k); }
}

/* ---------- scroll shot ----------
   Same rhythm as the Cliff House film: the frame closes up in the first 42% of the scroll, then the island crosses the page while it comes alive. */
const HF = 24, B0 = .4;
function shot(p) {
  const b = p < .42 ? B0 + (1 - B0) * p / .42 : 1 + (p - .42) / .5; pose(Math.min(2, b));
  const t = sm(.42, .94, p), a = cam.aspect, wide = a > 1.05, az = (30 - 46 * sm(0, 1, p * .35 + t * .65)) * Math.PI / 180, el = (3.4 + 1.6 * t) * Math.PI / 180, D = (wide ? 122 : 64) / (2 * Math.tan(HF * Math.PI / 360) * a) * (1.05 - .1 * t);
  const aim = V(0, -2.4, -5), eye = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(D).add(aim); cam.fov = HF; cam.near = 4; cam.far = 1400; cam.updateProjectionMatrix();
  const W = innerWidth, H = innerHeight; cam.setViewOffset(W, H, wide ? W * .225 * (1 - 2 * t) : 0, wide ? 0 : H * .14, W, H); cam.position.copy(eye); cam.lookAt(aim);
  G.sketch.value = 1 - sm(.02, .3, p); const q = Math.round(sm(.24, .5, p) * 60) / 60, e = Math.round(q * 6); if (q !== lastQ) { lastQ = q; apply(blend(TIMES.dawn, TIMES.dusk, q), e !== envT); envT = e; }
}
const paperB = C('#efe0ca'); function onPaper(v) { G.paper.value = seaU.paper.value = +v; sky.visible = !v; if (!v) { G.sketch.value = 0; cam.near = .15; cam.far = 900; } renderer.setClearColor(v ? paperB : 0, v ? 0 : 1); }
let lastQ = -1;

/* ---------- interface of the free tour ---------- */
$('views').innerHTML = Object.entries(VIEWS).map(([k, v]) => `<button data-k="${k}">${v[0]}</button>`).join(''); $('times').innerHTML = ['morning', 'sunset', 'night'].map(k => `<button data-k="${k}">${TIMES[k].name}</button>`).join('');
$('views').onclick = e => e.target.dataset.k && go(e.target.dataset.k);
let fade = 1, next; $('times').onclick = e => { const k = e.target.dataset.k; if (k && k !== now) calm ? setTime(k) : next = k; };
$('fxb').onclick = () => { const h = $('fx').hidden = !$('fx').hidden; $('fxb').setAttribute('aria-expanded', !h); };
const total = instanced.reduce((s, m) => s + m.userData.full, 0), nf = n => n.toLocaleString('en');
$('inst').textContent = `${nf(total)} نسخة من ${instanced.length} قطعة: نجيل وورق وسور وشبابيك`;
const FX = {
  inst: v => { instanced.forEach(m => m.count = v ? m.userData.full : 1); renderer.shadowMap.needsUpdate = true; },
  pbr: v => textured.forEach(t => { Object.assign(t.m, v ? { map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap } : { map: null, normalMap: null, roughnessMap: null }); t.m.color.copy(v ? t.col : t.avg); t.m.needsUpdate = true; }),
  refl: v => mirror.on.value = +v, bloom: v => pipe.on.bloom = v, vol: v => pipe.on.vol = v, grade: v => G.on.value = +v,
};
for (const k in FX) $('f-' + k).onchange = e => FX[k](e.target.checked);

/* ---------- loop, with resolution that adapts to the device ---------- */
let pr = still ? 1 : Math.min(devicePixelRatio, small ? 1.25 : 1.5), free = false, P = 0, goal = 0;
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); const W = Math.max(8, Math.floor(w * pr)), H = Math.max(8, Math.floor(h * pr)); pipe.size(W, H); mirror.rt.setSize(W >> 1, H >> 1); seaU.res.value.set(W, H); cam.aspect = w / h; cam.fov = cam.aspect < .8 ? 52 : 40; cam.updateProjectionMatrix(); if (free && !touched && !tween) go(view, true); }
addEventListener('resize', resize);
let last = performance.now(), acc = 0, n = 0, warm = 0, tris = 0;
function frame(ts) {
  const dt = Math.min(.1, (ts - last) / 1000), raw = ts - last; last = ts; if (!calm) time.value += dt;
  if (free) {
    if (next) { fade -= dt * 4; if (fade <= 0) { setTime(next); next = null; fade = 0; } } else fade = Math.min(1, fade + dt * 2.2);
    if (tween) { const t = Math.min(1, (ts - tween.s) / 2200), e = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; cam.position.lerpVectors(tween.a, tween.b, e); ctl.target.lerpVectors(tween.c, tween.d, e); if (t === 1) tween = null; }
    ctl.autoRotate = !touched && !tween && !calm && !still; ctl.autoRotateSpeed = .32 * Math.cos(time.value * .11); ctl.maxPolarAngle = Math.PI / 2 + (ctl.target.y > 2.5 ? .16 : 0); ctl.update(); if (cam.position.y < .7) { cam.position.y = .7; cam.lookAt(ctl.target); }
  } else {
    if (api.paused) return; fade = 1; const step = (goal - P) * (1 - Math.exp(-dt * 7)), cap = .34 * dt; P += Math.min(cap, Math.max(-cap, step)); if (Math.abs(goal - P) < .0002) P = goal; shot(P); api.onpose?.(P);
  }
  G.expo.value = expo * fade; draw();
  if (!still && raw < 400 && ++warm > 30) { acc += raw; if (++n === 45) { const a = acc / n; acc = n = 0; if (a > 27 && pr > .6) { pr = Math.max(.6, pr * .82); if (pr < .9) { pipe.vol.defines.STEPS = 16; pipe.vol.needsUpdate = true; } resize(); } if (!$('fx').hidden) $('stat').textContent = `${Math.round(1000 / a)} إطار في الثانية، ${nf(tris)} مثلث في الإطار`; } }
}
function draw() { cam.updateMatrixWorld(); seaU.cam.value.copy(cam.position); G.wy.value = WY; renderer.info.autoReset = false; renderer.info.reset(); if (mirror.on.value) drawMirror(); pipe.render(scene, cam, time.value); tris = renderer.info.render.triangles; }
export const api = {
  onpose: null, paused: false, scroll: p => goal = p, jump: p => { goal = P = p; shot(p); G.expo.value = expo; draw(); },
  enter() { free = true; onPaper(false); cam.fov = cam.aspect < .8 ? 52 : 40; cam.updateProjectionMatrix(); ctl.enabled = true; $('cv').style.touchAction = 'none'; cam.clearViewOffset(); pose(2); setTime('sunset'); go('front', true); },
  leave() { free = false; onPaper(true); ctl.enabled = false; next = null; $('cv').style.touchAction = 'pan-y'; for (const k in FX) if (!$('f-' + k).checked) { $('f-' + k).checked = true; FX[k](true); } lastQ = envT = lastB = -1; },
};
ctl.enabled = false; $('cv').style.touchAction = 'pan-y'; onPaper(true); resize(); shot(0); G.expo.value = expo;
window.root3d = { look: (p, t, f = 40) => { cam.fov = +f || 40; cam.updateProjectionMatrix(); cam.position.set(...p); ctl.target.set(...t); cam.lookAt(ctl.target); G.expo.value = expo; draw(); }, api, setTime, go: k => { go(k, true); ctl.update(); cam.lookAt(ctl.target); G.expo.value = expo; draw(); }, FX };
draw(); if (!still) renderer.setAnimationLoop(frame);
document.addEventListener('visibilitychange', () => { last = performance.now(); acc = n = 0; });
