// The hangar at night: a wrapped plane, a village, a viaduct and its train, and a lantern-lit walk to the stairs.
// Everything is modelled in code. Units are metres, the nose points to +z. walk.js supplies the camera and the light patch.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {makeVillage} from './village.js';

export function buildOutside({lite, still, T, gi, ON_THE_PLANE, ground, props, propMat}) {
const V3 = THREE.Vector3, {sin, cos, PI, min, max, abs, pow, sqrt, floor, hypot} = Math, TAU = PI * 2;
let seed = 7;
const R = (a = 1, b) => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; const r = ((t ^ t >>> 14) >>> 0) / 4294967296; return b === undefined ? r * a : a + r * (b - a); };
const pick = a => a[floor(R(a.length))];
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const h2 = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
const noise = (x, y) => { const i = floor(x), j = floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return mix(mix(h2(i, j), h2(i + 1, j), u), mix(h2(i, j + 1), h2(i + 1, j + 1), u), v); };
const fbm = (x, y, o = 4) => { let s = 0, a = .5; for (; o--; a /= 2, x = x * 2.03 + 7, y = y * 2.03 + 3) s += a * noise(x, y); return s; };

let STAIR = {x0: -16.4, x1: -6.4, x2: -3.3, z: 35, h: 7.05, w: 1.05};
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0a1a3a, .0021);
const tear = {value: 60}, aur = {value: 0};

// ---- Geometry helpers ----
const part = (g, col, p = [0, 0, 0], r = [0, 0, 0], s = 1) => {
  g = g.index ? g.toNonIndexed() : g.clone();
  g.applyMatrix4(new THREE.Matrix4().compose(new V3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), Array.isArray(s) ? new V3(...s) : new V3(s, s, s)));
  for (const k of Object.keys(g.attributes)) if (!/position|normal/.test(k)) g.deleteAttribute(k);
  const c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n), ball = (r, n = 16) => new THREE.SphereGeometry(r, n, max(6, n * .6 | 0));
const mesh = (g, m, cast = true, recv = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = recv; scene.add(o); return o; };
const std = o => new THREE.MeshStandardMaterial(o);
const painted = std({vertexColors: true, roughness: .72});
const glow = (hex, k) => new THREE.MeshBasicMaterial({color: new THREE.Color(hex).multiplyScalar(k)});
const M4 = (p, q, s = 1) => new THREE.Matrix4().compose(p, q || new THREE.Quaternion(), s instanceof V3 ? s : new V3(s, s, s));
const quat = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
const crowd = (g, m, list, cast = false, recv = true) => { // list: [matrix, colour?]
  const o = new THREE.InstancedMesh(g, m, list.length);
  list.forEach(([a, c], i) => { o.setMatrixAt(i, a); if (c) o.setColorAt(i, c); });
  o.castShadow = cast; o.receiveShadow = recv; o.frustumCulled = false; scene.add(o); return o;
};
// a grid surface from f(u,v) -> [x,y,z]; triangles are turned to face outward
const surf = (nu, nv, f, uvf = (u, v) => [u, v], outward = true) => {
  const p = [], uv = [], ix = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { p.push(...f(i / nu, j / nv)); uv.push(...uvf(i / nu, j / nv)); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1; ix.push(a, b, c, b, d, c); }
  if (outward) { let vol = 0, A = new V3, B = new V3, C = new V3; for (let k = 0; k < ix.length; k += 3) { A.fromArray(p, ix[k] * 3); B.fromArray(p, ix[k + 1] * 3); C.fromArray(p, ix[k + 2] * 3); vol += A.dot(B.cross(C)); } if (vol < 0) for (let k = 0; k < ix.length; k += 3) [ix[k], ix[k + 1]] = [ix[k + 1], ix[k]]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
};
const tex = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
const pixels = (n, f, srgb) => tex(n, n, x => { const d = x.createImageData(n, n); for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) { const c = f(i / n, j / n); d.data[k] = c[0]; d.data[k + 1] = c[1]; d.data[k + 2] = c[2]; d.data[k + 3] = 255; } x.putImageData(d, 0, 0); }, srgb);
const tn = (u, v, n) => { const x = u * n, y = v * n, i = floor(x), j = floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), h = (p, q) => h2((p % n + n) % n + n * 7, (q % n + n) % n); return mix(mix(h(i, j), h(i + 1, j), a), mix(h(i, j + 1), h(i + 1, j + 1), a), b); };
const relief = (f, k, rx, ry) => { const n = 256, t = pixels(n, (u, v) => { const e = 1 / n, x = (f(u + e, v) - f(u - e, v)) * k, y = (f(u, v + e) - f(u, v - e)) * k, l = hypot(x, y, 1); return [127 - 127 * x / l, 127 + 127 * y / l, 127 + 127 / l]; }, false); t.repeat.set(rx, ry); return t; };
const heart = s => { const h = new THREE.Shape(); h.moveTo(0, -s); h.bezierCurveTo(-s * .5, -s * .5, -s * 1.15, -s * .1, -s, s * .45); h.bezierCurveTo(-s * .85, s * .95, -s * .2, s * .95, 0, s * .45); h.bezierCurveTo(s * .2, s * .95, s * .85, s * .95, s, s * .45); h.bezierCurveTo(s * 1.15, -s * .1, s * .5, -s * .5, 0, -s); return h; };

// ---- The moon is the one live light; every bulb, window and lamp is in the baked light ----
const moon = new THREE.DirectionalLight(0x9dbbff, 2.7); moon.position.set(-62, 84, 92); moon.target.position.set(0, 6, 22); scene.add(moon, moon.target);
moon.castShadow = true; moon.shadow.mapSize.setScalar(lite ? 2048 : 4096); moon.shadow.bias = -.0007; moon.shadow.normalBias = .28;
Object.assign(moon.shadow.camera, {left: -72, right: 72, top: 66, bottom: -62, near: 20, far: 280});

// ---- Collected small things, drawn as crowds at the end ----
const bulbs = [], tufts = [], fine = [], baubles = [], strings = [];
const warm = [0xffb14a, 0xffc36b, 0xffa030].map(c => new THREE.Color(c));
const bulb = (x, y, z, s = .16, c = pick(warm), k = 5) => bulbs.push([M4(new V3(x, y, z), null, s), c.clone().multiplyScalar(k)]);
const REDS = [0xb80d24, 0xd01a30, 0x8f0a1c], GOLDS = [0xe0a83e, 0xf1c76a];
const bauble = (x, y, z, s, c = pick(R() < .6 ? REDS : GOLDS)) => baubles.push([M4(new V3(x, y, z), null, s), new THREE.Color(c)]);
const up = new V3(0, 1, 0);
const tuft = (x, y, z, dir, s, snow = .15) => (s < .5 ? fine : tufts).push([M4(new V3(x, y, z), new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()).multiply(quat(0, R(TAU), 0)), s), R() < snow ? new THREE.Color(1.9, 2.1, 2.6) : new THREE.Color().setHSL(R(.3, .37), R(.45, .65), R(.42, .62))]);
const garland = (f, len, r, o = {}) => { // f(t)->V3
  const n = len / r * (r < .3 ? (lite ? 2 : 3.6) : lite ? 4 : 7) | 0;
  for (let i = 0; i < n; i++) { const p = f(R()), a = R(TAU), d = new V3(cos(a), sin(a), R(-.6, .6)); if (o.flat) d.set(cos(a), R(-.4, .5), sin(a)); tuft(p.x + d.x * r * .35, p.y + d.y * r * .35, p.z + d.z * r * .35, d, r * R(.8, 1.25), o.snow ?? .2); }
  for (let i = 0, m = len / (o.gap || 1.1) | 0; i < m; i++) { const t = i / m, p = f(t), a = t * m * .9; bulb(p.x + cos(a) * r * .9, p.y + sin(a) * r * .9, p.z + r * R(.5, 1), o.bulb || r * .12); }
  if (o.balls) for (let i = 0, m = len / o.balls | 0; i < m; i++) { const p = f((i + .5) / m); bauble(p.x, p.y - r * .5, p.z + r * .9, r * R(.35, .6)); }
};

const VIL = makeVillage({V3, surf, tex, h2, tn, fbm, noise, smooth, mix, clamp, heart, lite, bake: !!window.__bake, snow: ground && ground.snow});

// ---- Paper: glitter, creases and a torn edge that travels from nose to tail ----
const crease = (() => { // crumpled-foil normals: each facet leans its own way
  const n = 256, K = 13, pts = []; for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) pts.push([(i + R()) / K, (j + R()) / K, R(-1, 1), R(-1, 1)]);
  const near = (u, v) => { let b = 9, s = null, b2 = 9; const ci = floor(u * K), cj = floor(v * K); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const q = pts[((ci + i + K) % K) * K + (cj + j + K) % K]; let dx = abs(q[0] - u), dy = abs(q[1] - v); dx = min(dx, 1 - dx); dy = min(dy, 1 - dy); const d = dx * dx + dy * dy; if (d < b) { b2 = b; b = d; s = q; } else if (d < b2) b2 = d; } return s; };
  return pixels(n, (u, v) => { const a = near(u, v), b = near((u * 2 + .3) % 1, (v * 2 + .6) % 1), x = a[2] * .7 + b[2] * .4, y = a[3] * .7 + b[3] * .4, l = hypot(x, y, 2.4); return [127 + 127 * x / l, 127 + 127 * y / l, 127 + 127 * 2.4 / l]; }, false);
})();
const GL_NOISE = `
float hs(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
float torn(vec3 p){return p.z-uTear+(vn(p*vec3(.42,.42,.16))-.5)*15.+(vn(p*1.5)-.5)*2.2;}`;
const paper = (m, glitter) => {
  m.side = THREE.DoubleSide;
  m.onBeforeCompile = s => {
    s.uniforms.uTear = tear; s.uniforms.uT = T;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTear;varying vec3 vP;' + GL_NOISE)
      .replace('#include <begin_vertex>', `vec3 transformed=position;vP=position;float td=torn(position);float lf=smoothstep(-7.,0.,td);transformed+=objectNormal*(.1+lf*lf*2.1*(.35+vn(position*.6)));transformed.y-=lf*lf*.5;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTear,uT;varying vec3 vP;' + GL_NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float td=torn(vP)+(vn(vP*7.)-.5)*.35;if(td>0.)discard;
      float rim=smoothstep(-.34,-.2,td);if(!gl_FrontFacing||rim>.5)diffuseColor.rgb=vec3(.86,.80,.77);`)
      .replace('#include <emissivemap_fragment>', glitter ? `#include <emissivemap_fragment>
      if(gl_FrontFacing&&rim<.5){vec3 V=normalize(vViewPosition);float g=0.;
      for(int k=0;k<2;k++){vec3 q=vP*(k==0?2.6:5.5);vec3 c=floor(q);float h=hs(c+3.1);float d=length(fract(q)-.5-.25*(vec3(hs(c+1.),hs(c+2.),hs(c+5.))-.5));
      float tw=.5+.5*sin(h*90.+dot(V,vec3(31.,47.,23.))*(1.+h)+uT*(.5+h));g+=step(.80,h)*smoothstep(.16,.04,d)*pow(tw,7.);}
      totalEmissiveRadiance+=vec3(1.,.62,.40)*g*1.1;}` : '#include <emissivemap_fragment>');
  };
  return m;
};
const wrapMat = paper(std({color: 0xb5071f, roughness: .36, metalness: .28, normalMap: crease, normalScale: new THREE.Vector2(.52, .52), envMapIntensity: 1.15}), true);
const goldMat = std({color: 0xe2a63c, metalness: 1, roughness: .3, side: THREE.DoubleSide, normalMap: crease, normalScale: new THREE.Vector2(.12, .12), envMapIntensity: 1.5});
const goldTear = paper(std({color: 0xe2a63c, metalness: 1, roughness: .3, envMapIntensity: 1.5}), false);

// ---- The plane: a double-deck jet ----
const skinX = z => { const q = sec((44 - z) / 72); return sqrt(max(0, 1 - ((8.1 - q.cy) / q.ry) ** 2)) * q.rx; };
const NOSE = 44, LEN = 72, CY = 8.9;
const sec = s => { s = max(1e-6, s); const a = min(1, s / .19), b = clamp((s - .58) / .42), k = pow(1 - pow(1 - a, 2.1), .58) * (1 - pow(b, 1.7) * .94); return {z: NOSE - s * LEN, rx: 3.65 * k, ry: 4.35 * k, cy: CY - pow(1 - a, 2) * 1.5 + pow(b, 1.7) * 3.1}; };
const skin = (s, th, out = 0) => { const q = sec(s); return [sin(th) * (q.rx + out), q.cy + cos(th) * (q.ry + out), q.z]; };
const su = u => u < .3 ? .19 * pow(u / .3, 1.8) : .19 + (u - .3) / .7 * .81; // more rings at the nose
// the wrapping: gathered pleats at nose and tail, overlapping sheets, a long seam, ribbon pinching the paper in
const BANDS = [21, -5];
const wrapSkin = (s, th) => { const z = NOSE - s * LEN, a = th / TAU, tri = x => 1 - abs((x - floor(x)) * 2 - 1), saw = x => x - floor(x), nose = smooth(.115, .012, s), tail = smooth(.80, .985, s), pin = min(...BANDS.map(b => abs(z - b))), puff = smooth(.6, 5.5, pin), sheet = saw((z + 3) / 8.7 + .02 * sin(th * 3)), ridge = (x, y, f) => pow(1 - abs(noise(x * f + 40, y * f + 9) * 2 - 1), 3);
  const u = a * 26, k = s * LEN; let o = .10 + .10 * puff + .085 * smooth(.90, 1, sheet) * puff + (.02 + .10 * puff) * ridge(u, k, .33) + .055 * puff * ridge(u + 9, k, .9); o += nose * (.05 + .20 * pow(tri(a * 27 + .10 * sin(k)), 1.4) * smooth(0, .03, s)) + tail * .22 * pow(tri(a * 15), 1.6) * smooth(1, .97, s); for (const b of BANDS) { const d = abs(z - b); o += .16 * smooth(4.2, 1.2, d) * smooth(.7, 1.3, d) * pow(tri(a * 34 + noise(a * 30, b) * .6), 2); } const e = abs(((a - .30) % 1 + 1.5) % 1 - .5); o += .07 * smooth(.012, .006, e) + .05 * smooth(.02, 0, e); return skin(s, th, o); };
const fuse = (uvf) => surf(200, 72, (u, v) => skin(su(u), PI + v * TAU), uvf);
const foil = x => 5 * (.2969 * sqrt(x) - .126 * x - .3516 * x * x + .2843 * x ** 3 - .1036 * x ** 4);
// blade: stations [x,y,z,chord,thickness]; fin=true makes thickness run along x
const blade = (st, fin) => surf(44, 40, (u, v) => { const k = u * (st.length - 1), i = min(st.length - 2, floor(k)), f = k - i, [x, y, z, c, t] = st[i].map((a, n) => mix(a, st[i + 1][n], f)); const ph = v * TAU, xc = (1 + cos(ph)) / 2, th = foil(xc) * t * c * (ph < PI ? 1 : -1); return fin ? [x + th, y, z - xc * c] : [x, y + th, z - xc * c]; }, (u, v) => [u * 4, v * 2.4]);
const wing = s => blade([[s * 2, 6.4, 18, 19, .13], [s * 14, 7.5, 8, 11.5, .11], [s * 26, 9, -.5, 7.4, .1], [s * 38, 10.8, -9, 4, .09], [s * 39.4, 11.1, -10.5, 2.4, .02]]);
const stab = s => blade([[s * .4, 11.6, -14, 9.5, .1], [s * 15, 13, -23.5, 3.8, .09], [s * 15.6, 13, -24.2, 2.6, .02]]);
const fin = blade([[0, 11.6, -8, 16, .1], [0, 14, -12, 12.5, .1], [0, 26, -21.5, 6, .09], [0, 26.7, -22.4, 4.4, .02]], true);
const ENG = [[-14, 4.6, 15.5], [14, 4.6, 15.5], [-25.5, 6.1, 6.5], [25.5, 6.1, 6.5]];
const lathe = (pts, n = 40) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n).rotateX(PI / 2);
const plane = new THREE.Group(); scene.add(plane);
const addP = (g, m, recv = true) => { const o = new THREE.Mesh(g, m); o.castShadow = m !== wrapMat && m !== goldTear; o.receiveShadow = recv; plane.add(o); return o; };
let leaf = [], livery = {}; const flyers = []; const wins = [];
{
  const W = lite ? 2048 : 4096, H = W / 4; // canvas x runs nose to tail in u, y runs round the body
  const paint = x => {
    const U = s => (s < .19 ? .3 * pow(s / .19, 1 / 1.8) : .3 + (s - .19) / .81 * .7) * W, zU = z => U((NOSE - z) / LEN), A = th => ((th + PI) % TAU) / TAU * H; // th from the top, + is the right side
    x.fillStyle = '#f7f4ef'; x.fillRect(0, 0, W, H);
    x.fillStyle = '#b30d25'; x.beginPath(); for (const e of [0, 1]) { x.moveTo(zU(-2), e * H); for (let i = 0; i <= 40; i++) { const z = -2 - i * .66; x.lineTo(zU(z), e ? H - H * .42 * smooth(-2, -20, z) : H * .42 * smooth(-2, -20, z)); } x.lineTo(W, e * H); } x.fill();
    x.save(); x.globalAlpha = .5; x.strokeStyle = '#8f8b88'; x.lineWidth = W / 3600; for (let z = 40; z > -26; z -= 3.3) { x.beginPath(); x.moveTo(zU(z), 0); x.lineTo(zU(z), H); x.stroke(); } for (const t of [.55, 1.36, 2.02, 2.45, -.55, -1.36, -2.02, -2.45]) { x.beginPath(); x.moveTo(zU(37), A(t)); x.lineTo(zU(-24), A(t)); x.stroke(); } x.fillStyle = '#8d8987'; for (let z = 40; z > -26; z -= 3.3) for (let i = 0; i < 90; i++) for (const e of [-.11, .11]) { x.globalAlpha = .28; x.fillRect(zU(z + e), i / 90 * H, W / 4096, W / 4096); }
    for (let i = 0; i < 420; i++) { x.globalAlpha = .035; x.fillStyle = '#5a5552'; x.fillRect(h2(i, 1) * W, A(PI - .9 + 1.8 * h2(i, 2)), W * .01 * (1 + 3 * h2(i, 3)), H * .004); } x.restore();
    x.fillStyle = '#b9b7b8'; for (const y of [0, H * .93]) x.fillRect(zU(38), y, zU(4) - zU(38), H * .07);
    for (const sgn of [1, -1]) {
      for (const [th, a, b] of [[1.02, 33, -10], [1.72, 37, -14]]) for (let z = a; z > b; z -= .78) { if (!livery.wins) wins.push([sgn * th, z]); x.fillStyle = '#d9d6d2'; x.beginPath(); x.ellipse(zU(z), A(sgn * th), W * .0021, H * .0105, 0, 0, TAU); x.fill(); continue; x.fillStyle = h2(z * 10 | 0, 3) > .22 ? '#ffca7c' : '#27313f'; const u = zU(z), y = A(sgn * th); x.beginPath(); x.ellipse(u, y, W * .0011, H * .0062, 0, 0, TAU); x.fill(); }
      x.strokeStyle = '#a9a6a3'; x.lineWidth = W / 2600; for (const [th, z] of [[1.72, 35], [1.72, 20], [1.72, 1], [1.02, 27], [1.02, 8]]) x.strokeRect(zU(z + .6), A(sgn * th) - H * .022, zU(z - .6) - zU(z + .6), H * .044);
      x.fillStyle = '#c9c6c2'; for (const [t0, t1, z0, z1] of [[.05, .42, 40.3, 38.6], [.47, .82, 40.2, 38.2], [.87, 1.12, 39.8, 37.6]]) { x.beginPath(); x.moveTo(zU(z0), A(sgn * t0)); x.lineTo(zU(z0 - .15), A(sgn * t1)); x.lineTo(zU(z1), A(sgn * t1)); x.lineTo(zU(z1 + .1), A(sgn * t0)); x.fill(); }
      x.save(); x.translate(zU(17), A(sgn * 1.34)); if (sgn < 0) x.rotate(PI); x.scale(.72, 1); x.fillStyle = '#b30d25'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `600 ${H * .17}px Cormorant, serif`; x.fillText(ON_THE_PLANE, 0, 0); x.restore();
    }
  };
  livery = tex(W, H, paint); livery.wins = 1; livery.repaint = () => { paint(livery.image.getContext('2d')); livery.needsUpdate = true; };
  const body = new THREE.MeshPhysicalMaterial({map: livery, roughness: .32, clearcoat: .8, clearcoatRoughness: .12});
  // the doorway is a real opening
  body.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvD=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vD;').replace('#include <color_fragment>', '#include <color_fragment>\nif(vD.x<0.&&abs(vD.z-35.)<.56&&vD.y>7.07&&vD.y<9.12)discard;'); };
  addP(fuse((u, v) => [u, 1 - v]), body);
  { // cabin windows: a pressed ring round a lit pane
    const at = (th, z, o) => { const s = (NOSE - z) / LEN, p = new V3(...skin(s, th, o)), a = new V3(...skin(s, th + .01, o)), b = new V3(...skin(s + .001, th, o)), X = b.sub(p).normalize(), Y = a.sub(p).normalize(), Z = new V3().crossVectors(X, Y); if (Z.x * p.x < 0) { X.negate(); Z.negate(); } return new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(p); }, ok = wins.filter(([th, z]) => !(th < 0 && abs(z - 35) < 1.6) && z > -13);
    crowd(new THREE.TorusGeometry(.17, .028, 6, lite ? 12 : 20).scale(.82, 1.18, .8), std({color: 0xd7d9dc, metalness: .5, roughness: .32}), ok.map(([t, z]) => [at(t, z, .012)]), false).layers.set(1);
    crowd(new THREE.CircleGeometry(.165, lite ? 14 : 26).scale(.82, 1.18, 1), new THREE.MeshBasicMaterial(), ok.map(([t, z]) => [at(t, z, .010), h2(z * 10 | 0, t > 0 ? 3 : 8) > .24 ? new THREE.Color(3.4, 1.9, .82).multiplyScalar(.7 + .5 * h2(z * 7 | 0, 6)) : new THREE.Color(.03, .04, .06)]), false, false);
    // flight-deck glazing, one curved pane at a time, in dark frames
    const G = std({color: 0x0a1018, metalness: .3, roughness: .04, envMapIntensity: 2.6, side: THREE.DoubleSide}), F = std({color: 0x2a2d33, roughness: .45, metalness: .5, side: THREE.DoubleSide}); for (const sg of [1, -1]) for (const [t0, t1, z0, z1] of [[.04, .42, 40.5, 38.7], [.46, .82, 40.3, 38.2], [.86, 1.14, 39.8, 37.5]]) { const P = (u, v, o) => { const th = mix(t0, t1, u), z = mix(z0 - .15 * u, z1 + .1 * (1 - u), v); return skin((NOSE - z) / LEN, sg * th, o); }; addP(surf(14, 14, (u, v) => P(u, v, .03), undefined, false), G, false); const ring = []; for (let i = 0; i <= 64; i++) { const q = i / 16, k = floor(q) % 4, f = q - floor(q), e = .035, [a, b] = [[f, 0], [1, f], [1 - f, 1], [0, 1 - f]][k]; ring.push(new V3(...P(mix(-e, 1 + e, a), mix(-e, 1 + e, b), .035))); } addP(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring), 120, .055, 6), F); } }
  const white = new THREE.MeshPhysicalMaterial({color: 0xe9e8e8, roughness: .35, clearcoat: .6}), red = new THREE.MeshPhysicalMaterial({color: 0xa80c22, roughness: .3, clearcoat: .8});
  for (const s of [1, -1]) { flyers.push(addP(wing(s), white), addP(stab(s), white)); }
  flyers.push(addP(fin, red));
  const hg = new THREE.ExtrudeGeometry(heart(2.1), {depth: 1.04, bevelEnabled: false, curveSegments: 20}).rotateY(PI / 2).translate(-.52, 19.6, -21.2); addP(hg, goldMat);
  const metal = std({color: 0x9aa0a8, metalness: .9, roughness: .3}), dark = std({color: 0x11151c, roughness: .6, metalness: .5});
  for (const [x, y, z] of ENG) {
    flyers.push(addP(lathe([[.9, -7.2], [1.55, -6.2], [2.05, -3.5], [2.2, -1.4], [2.12, -.2], [1.9, .05], [1.75, -.3], [1.7, -1.6]]).translate(x, y, z), red));
    addP(lathe([[0, -7.9], [.5, -7.4], [.9, -6.4]], 24).translate(x, y, z), metal);
    const blades = []; for (let i = 0; i < 22; i++) blades.push(part(box(.32, 1.6, .05), 0x3a424e, [0, 0, 0], [0, .7, 0]).translate(0, .95, 0).rotateZ(i / 22 * TAU));
    addP(mergeGeometries(blades).translate(x, y, z - 1.2), std({vertexColors: true, metalness: .8, roughness: .35}));
    addP(new THREE.CircleGeometry(1.75, 32).translate(x, y, z - 1.6), dark); addP(lathe([[.5, -1.2], [.34, -.7], [0, -.35]], 20).translate(x, y, z), metal);
    flyers.push(addP(box(.5, 2.4, 6).translate(x, y + 2.3, z - 5), white)); addP(new THREE.BoxGeometry(.6, 2.4, 6.1, 2, 6, 14).translate(x, y + 2.3, z - 5), wrapMat);
  }
  for (const [m, g] of VIL.gear()) addP(g, m);
  // the paper, a little proud of the skin
  addP(surf(lite ? 190 : 300, lite ? 120 : 220, (u, v) => wrapSkin(su(u), PI + v * TAU), (u, v) => [u * 9, v * 3.2]), wrapMat);
  for (const s of [1, -1]) { addP(wing(s), wrapMat); addP(stab(s), wrapMat); }
  addP(fin.clone(), wrapMat);
  { const E = [[.02, -8], [1.1, -7.4], [1.8, -6], [2.25, -3.5], [2.4, -1.4], [2.25, -.1], [1.7, .45], [.8, .7], [.05, .75]], tri = x => 1 - abs((x - floor(x)) * 2 - 1), ridge = (x, y, f) => pow(1 - abs(noise(x * f + 40, y * f + 9) * 2 - 1), 3);
    ENG.forEach(([x, y, z], k) => addP(surf(lite ? 60 : 130, lite ? 90 : 190, (u, v) => { const q = u * (E.length - 1), i = min(E.length - 2, floor(q)), f = q - i, r0 = mix(E[i][0], E[i + 1][0], f), l = mix(E[i][1], E[i + 1][1], f), a = v * TAU, w = v * 17, front = smooth(-1.1, .35, l), back = smooth(-4.6, -7.4, l), body = smooth(.2, 1.4, r0), pin = smooth(.25, 1.2, abs(l + 2.1));
      let o = body * (.06 + .16 * ridge(w + k * 7, l * 1.4, .55) * pin + .07 * ridge(w * 1.3 + k * 3, l * 1.6 + 5, 1.3)); o += front * body * .20 * pow(tri(v * 19 + .12 * sin(l * 2)), 1.5) + back * body * .26 * pow(tri(v * 13 + .1 * sin(l)), 1.5) + body * .10 * smooth(1.6, .3, abs(l + 2.1)) * pow(tri(v * 21 + noise(w, 3) * .5), 2); const e = abs(((v - .30) % 1 + 1.5) % 1 - .5); o += body * .06 * smooth(.02, .008, e); const r = r0 + o; return [x + cos(a) * r, y + sin(a) * r, z + l]; }, (u, v) => [u * 3.2, v * 4]), wrapMat)); }
  const band = (z0, w, m, out) => addP(surf(10, 72, (u, v) => { const s = (NOSE - z0 + (u - .5) * w) / LEN; return skin(s, PI + v * TAU, out); }), m);
  band(-5, 2.6, goldMat, .34); band(21, 2, goldTear, .30);
}
// bows: puffed ribbon loops round a knot
const bow = (S, seg = 40) => {
  const loop = (len, hi, w, tilt, yaw, side) => surf(seg, 6, (u, v) => { const t = u * TAU, r = pow(sin(t / 2), .8), x = (1 - cos(t)) / 2 * len, y = sin(t) * hi * r + x * tilt, z = (v - .5) * w * (.35 + .65 * r) * (1 + .12 * cos((v - .5) * PI)); return [side * (x * cos(yaw) - z * sin(yaw) * .6), y, z * cos(yaw) + x * sin(yaw)]; }, (u, v) => [u * 3, v], false);
  const tail = (side, len, dz) => surf(seg, 4, (u, v) => [side * (u * len + (v - .5) * u * .15), -u * u * .42 * len + sin(u * 7) * .05 * len * u, dz * u + (v - .5) * .42 * (.5 + .5 * u) - (u > .92 ? abs(v - .5) * .1 : 0)], undefined, false);
  const k = ball(.2, 20); k.scale(1, .85, 1.25);
  const g = mergeGeometries([loop(1, .4, .52, .3, .25, 1), loop(1, .4, .52, .3, .25, -1), loop(.92, .34, .48, .22, -.45, 1), loop(.92, .34, .48, .22, -.45, -1), loop(.62, .3, .42, .85, .1, 1), loop(.62, .3, .42, .85, .1, -1), tail(1, 1.15, .35), tail(-1, 1.15, .35), k]);
  return g.scale(S, S, S);
};
{ const b = addP(bow(8.4, 64), goldMat); b.position.set(0, 13.9, -5); for (let i = 0; i < 5; i++) bauble(cos(i * 1.257) * 1.5, 15.7 + (i % 2) * .7, -3.6 + sin(i * 1.257) * 1.2, .75, REDS[i % 3]); }
const navs = []; for (const [x, y, z, c] of [[39.3, 11.15, -9.6, 0xff2a18], [-39.3, 11.15, -9.6, 0x2aff62], [39.2, 11.2, -12.3, 0xffffff], [-39.2, 11.2, -12.3, 0xffffff]]) { const o = new THREE.Mesh(ball(.16, 12), new THREE.MeshBasicMaterial({color: new THREE.Color(c).multiplyScalar(7)})); o.position.set(x, y, z); o.visible = false; plane.add(o); navs.push(o); }
const engBows = ENG.map(([x, y, z]) => { const b = addP(bow(2.5, 28), goldMat); b.userData = {x, y: y + .5, z: z + 1.05}; return b; });

// ---- Hangar ----
const HW = 55, ZF = 24, ZB = -50;
const arch = (a, w, side, top) => { const c = cos(a), s = sin(a); return [Math.sign(c) * pow(abs(c), .72) * w, side + pow(max(0, s), .86) * (top - side)]; }; // a: 0 right .. PI left
const inA = a => arch(a, HW, 13, 35), outA = a => arch(a, HW + 8, 14, 45);
{
  const s = new THREE.Shape(); s.moveTo(HW + 8, 0); for (let i = 0; i <= 80; i++) s.lineTo(...outA(i / 80 * PI)); s.lineTo(-HW - 8, 0); s.lineTo(-HW, 0); for (let i = 80; i >= 0; i--) s.lineTo(...inA(i / 80 * PI)); s.lineTo(HW, 0);
  const clad = tex(256, 64, (x, w, h) => { x.fillStyle = '#e9dfd0'; x.fillRect(0, 0, w, h); for (let i = 0; i < 16; i++) { const g = x.createLinearGradient(i * 16, 0, i * 16 + 16, 0); g.addColorStop(0, '#0004'); g.addColorStop(.25, '#fff3'); g.addColorStop(.7, '#0000'); g.addColorStop(1, '#0003'); x.fillStyle = g; x.fillRect(i * 16, 0, 16, h); } }); clad.repeat.set(.06, .06);
  mesh(new THREE.ExtrudeGeometry(s, {depth: 3, bevelEnabled: true, bevelSize: .25, bevelThickness: .25, bevelSegments: 2}).translate(0, 0, ZF), std({map: clad, roughness: .7}));
  const inner = tex(64, 64, (x, w, h) => { x.fillStyle = '#4a4350'; x.fillRect(0, 0, w, h); x.fillStyle = '#322e3c'; x.fillRect(0, 0, 6, h); x.fillStyle = '#5d5360'; x.fillRect(8, 0, 4, h); }); inner.repeat.set(40, 1);
  const shell = (f, w) => surf(80, 24, (u, v) => { const k = u * 1.2 - .1, z = mix(ZF, ZB, v); return k < 0 ? [w, mix(0, f(0)[1], 1 + k * 10), z] : k > 1 ? [-w, mix(f(PI)[1], 0, (k - 1) * 10), z] : [...f(k * PI), z]; }, undefined, false);
  mesh(shell(inA, HW), (() => { const o = {roughness: .82, side: THREE.DoubleSide, color: 0x9a7a62, normalScale: new THREE.Vector2(1.3, 1.3)}; for (const k of ['map', 'normalMap']) { o[k] = VIL.T.plank[k].clone(); o[k].repeat.set(58, 26); o[k].needsUpdate = true; } return std(o); })(), true); 
  mesh(shell(outA, HW + 8), std({color: 0xdfe8f5, roughness: .9, side: THREE.DoubleSide}));
  // steel ribs with lights along them
  const ribs = []; for (let z = ZF - 9; z >= ZB; z -= 13) { const c = new THREE.CatmullRomCurve3(Array.from({length: 40}, (_, i) => { const p = inA(i / 39 * PI); return new V3(p[0] * .985, p[1] - .5, z); })); { const q = new THREE.Shape(), P = c.getSpacedPoints(70); P.forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](p.x, p.y)); for (let i = 70; i >= 0; i--) q.lineTo(P[i].x * .972, P[i].y - .95 * min(1, P[i].y / 8)); ribs.push(part(new THREE.ExtrudeGeometry(q, {depth: .5, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 1}).translate(0, 0, z - .3), 0x6b4a33)); } if (z === ZF - 9) for (let i = 1; i < 18; i++) { const p = inA(i / 18 * PI); ribs.push(part(box(.26, .34, 74), 0x5a3e2b, [p[0] * .992, p[1] - .2, (ZF + ZB) / 2], [0, 0, Math.atan2(-p[0] / HW, p[1] / 35)])); } for (let i = 0; i < 110; i++) { const p = inA(i / 109 * PI); bulb(p[0] * .965, p[1] - 1.1, z + .3, .15); } }
  mesh(mergeGeometries(ribs), painted, false);
  // snow along the roof edge
  const sn = surf(120, 10, (u, v) => { const a = mix(.32, PI - .32, u), p = outA(a), e = smooth(0, .06, u) * smooth(1, .94, u), th = (1.3 + noise(u * 30, 2) * 1.2) * e, ph = v * PI; return [p[0], p[1] - .1 + sin(ph) * th, ZF + 1.4 + cos(ph) * (2.6 + noise(u * 40, 5) * .6)]; }, undefined, false);
  mesh(sn, std({color: 0xf2f6ff, roughness: .85, side: THREE.DoubleSide}));
  // garlands on the gate, baubles, hanging ornaments
  garland(t => { const p = inA(t * PI); return new V3(p[0] * 1.01, p[1] + .7, ZF + 3.6); }, 150, 1.75, {gap: .5, bulb: .17, balls: 4.4, snow: .24});
  garland(t => { const p = outA(mix(.2, PI - .2, t)); return new V3(p[0] * .975, p[1] - 1.6, ZF + 3.5); }, 130, .8, {gap: .55, bulb: .15});
  for (const s of [1, -1]) garland(t => new V3(s * (HW + .6), t * 13, ZF + 3.6), 13, 1.5, {gap: .5, bulb: .17, balls: 3});
  for (let i = 0; i < 13; i++) { const a = mix(.35, PI - .35, i / 12), p = inA(a), q = outA(a); if (abs(i - 6) < 1) continue; bauble(mix(p[0], q[0], .5), mix(p[1], q[1], .52) + R(-.6, .6), ZF + 4.1, i % 2 ? 1.5 : 1.05, i % 2 ? pick(REDS) : pick(GOLDS)); }
  // heart in lights over the gate
  const hs = heart(3.1); mesh(new THREE.ExtrudeGeometry(hs, {depth: .7, bevelEnabled: true, bevelSize: .2, bevelThickness: .2, curveSegments: 24}).translate(0, 40.4, ZF + 3.4), std({color: 0xb80d24, roughness: .3, metalness: .3})); hs.getSpacedPoints(46).forEach(p => bulb(p.x * 1.02, p.y * 1.02 + 40.4, ZF + 4.5, .24, warm[1], 7));
  // stars, snowflakes and hearts on threads
  const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? .42 : 1, a = i / 10 * TAU + PI / 2; star[i ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r); }
  const ex = {depth: .18, bevelEnabled: true, bevelSize: .06, bevelThickness: .12, bevelSegments: 1}, flake = [];
  for (let i = 0; i < 6; i++) { const a = i * PI / 3; flake.push(part(box(.12, 1, .14), 0xffffff, [0, .5, 0]).rotateZ(a)); for (const [y, l] of [[.55, .34], [.8, .22]]) for (const s of [1, -1]) flake.push(part(box(.09, l, .12), 0xffffff, [s * l * .32, y + l * .3, 0], [0, 0, -s * .8]).rotateZ(a)); }
  const lists = [[], [], []]; for (let i = 0; i < 46; i++) { const a = R(.35, PI - .35), z = i < 24 ? ZF + 1.5 : R(ZB, ZF - 4), p = inA(a), y = p[1] - R(2.4, i < 24 ? 6.5 : 9); if (abs(p[0]) < 7 && z < 0) continue; const k = i % 3; lists[k].push([M4(new V3(p[0] * .97, y, z), quat(0, R(-.5, .5), 0), R(.7, 1.3))]); strings.push(p[0] * .97, y, z, p[0] * .97, p[1], z); }
  crowd(new THREE.ExtrudeGeometry(star, ex), goldMat, lists[0], false); crowd(mergeGeometries(flake), std({color: 0xf4d999, metalness: .8, roughness: .3}), lists[1], false); crowd(new THREE.ExtrudeGeometry(heart(.8), ex), std({color: 0xc0112a, metalness: .4, roughness: .25}), lists[2], false);
  // swags of lights across the hall
  for (let z = ZF - 5; z > ZB; z -= 13) for (let k = 0; k < 4; k++) { const a = inA(PI * (.14 + k * .18)), b = inA(PI * (.32 + k * .18)); for (let i = 0; i < 30; i++) { const t = i / 30; bulb(mix(a[0], b[0], t), mix(a[1], b[1], t) - sin(t * PI) * 2.6 - 1, z, .13); } }
}

// ---- Ground, hills, mountains, sky ----
const hill = (x, z) => { const b = smooth(-56, -150, z); return b * (30 + 10 * fbm(x * .02 + 9, z * .02) + abs(x) * .06) + b * fbm(x * .07, z * .07) * 5; };
let mirror = null, groundTex, groundWet; const rim = [], edge = [];
const snowMat = std({color: 0xe9f0ff, roughness: .88});
{
  // the tarmac is painted once at high resolution (window.__bake) and shipped as two pictures
  const N = ground ? ground.wet.width : 4096, GW = 300, GD = 220, cover = (x, z) => { const n = fbm(x * .035 + 3, z * .05 + 8, 5) + .22 * fbm(x * .3, z * .3, 3); const near = smooth(44, 22, z) * .34, side = smooth(52, 100, abs(x)) * .35; return smooth(.6, .7, n + near + side + .015); };
  const wet = new Uint8Array(N * N);
  const col = ground ? tex(ground.col.width, ground.col.height, x => x.drawImage(ground.col, 0, 0)) : pixels(N, (u, v) => { const x = (u - .5) * GW, z = -50 + v * GD, c = cover(x, z), g = 40 + 22 * h2(floor((x + 200) / 7.5), floor((z + 200) / 7.5)) + fbm(x * .8, z * .8, 3) * 26 + h2(u * N | 0, v * N | 0) * 10 - 22 * smooth(.62, .7, fbm(x * .05 + 40, z * .07, 3) + .1); let r = [g * .95, g, g * 1.12];
    const joint = (abs(((x + 203.75) % 7.5) - 3.75) < .07 || abs(((z + 203.75) % 7.5) - 3.75) < .07) ? .42 : 1; r = r.map(q => q * joint);
    if (z > 26) { const d = abs(x); if (d < .45) r = [196, 146, 40]; else if (d < .8) r = [14, 14, 16]; else if (abs(d - 17) < .3) r = [150, 24, 34]; else if (abs(d - 17) < .75) r = [150, 150, 152]; if (abs(z - 74) < .3 && d > 17 || abs(z - 75.4) < .3 && d > 17 && (x + 200) % 4 < 2.4) r = [150, 150, 152]; }
    wet[(v * N | 0) * N + (u * N | 0)] = 255 * (1 - c) * smooth(.44, .66, fbm(x * .05 + 40, z * .07, 3) + .1);
    return r.map((q, i) => mix(q, [214, 224, 243][i], c)); }, true);
  const wm = ground ? tex(N, N, x => x.drawImage(ground.wet, 0, 0), false) : tex(N, N, x => { const d = x.createImageData(N, N); wet.forEach((q, i) => { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = q; d.data[i * 4 + 3] = 255; }); x.putImageData(d, 0, 0); }, false);
  groundWet = wm.image; const rough = tex(N, N, x => { x.fillStyle = '#e0e0e0'; x.fillRect(0, 0, N, N); x.globalCompositeOperation = 'difference'; x.globalAlpha = .55; x.drawImage(wm.image, 0, 0); }, false);
  const g = new THREE.PlaneGeometry(GW, GD).rotateX(-PI / 2).translate(0, 0, -50 + GD / 2);
  groundTex = col.image; mesh(g, std({map: col, roughnessMap: rough, roughness: 1, normalMap: relief((u, v) => tn(u, v, 64) + .8 * tn(u, v, 128), .8, 110, 80), normalScale: new THREE.Vector2(.16, .16)}), false).userData.ground = 1;
  if (!lite) {
    const r = new Reflector(g.clone().rotateX(PI / 2), {textureWidth: 1024, textureHeight: 640, clipBias: .02, multisample: 4, shader: {name: 'Wet', uniforms: {color: {value: null}, tDiffuse: {value: null}, textureMatrix: {value: null}, wet: {value: null}},
      vertexShader: 'uniform mat4 textureMatrix;varying vec4 q;varying vec2 vU;varying vec3 w;void main(){vU=uv;q=textureMatrix*vec4(position,1.);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform sampler2D tDiffuse,wet;varying vec4 q;varying vec2 vU;varying vec3 w;void main(){vec2 p=q.xy/q.w;float D=distance(cameraPosition,w),j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;vec2 n=vec2(sin(w.x*7.3+sin(w.z*5.1)*2.),sin(w.z*6.7+sin(w.x*4.3)*2.))*.004+vec2(sin(w.x*23.+w.z*9.),sin(w.z*27.-w.x*11.))*.0022;vec3 c=vec3(0.);float W=0.;for(int i=-6;i<7;i++){float t=float(i)+j,k=exp(-t*t*.05);c+=min(textureLod(tDiffuse,p+n+vec2(0.,t*.0085),1.6).rgb,vec3(3.))*k;W+=k;}c/=W;vec3 V=normalize(cameraPosition-w);float f=.03+.55*pow(1.-V.y,4.5);gl_FragColor=vec4(c,texture2D(wet,vU).r*f);}'}});
    { const t = r.getRenderTarget().texture; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; } r.material.uniforms.wet.value = wm; r.material.transparent = true; r.material.depthWrite = false; r.rotation.x = -PI / 2; r.position.y = .03; scene.add(r); mirror = r;
  }
  // beyond the airfield: fields of snow, low hills and a line of firs all the way round
  { const o = mesh(surf(120, 14, (u, v) => { const a = u * TAU, d = mix(1, 5.2, v * v), sq = 1 / max(abs(cos(a)), abs(sin(a))), x = cos(a) * sq * 149 * d, z = 60 + sin(a) * sq * 109 * d, back = smooth(-40, -80, z); return [x, -.12 + (1 - back) * smooth(.12, 1, v) * (6 + 34 * fbm(cos(a) * 2.2 + 7, sin(a) * 2.2 + 7, 4)) * smooth(.1, .8, v) - back * 6, z]; }, undefined, false), std({color: 0xd6e0f3, roughness: .95, side: THREE.DoubleSide}), false, true); o.userData.ground = 1;
    for (let i = 0; i < 150; i++) { const a = R(-.35, PI + .35), d = R(1.12, 1.9), sq = 1 / max(abs(cos(a)), abs(sin(a))), x = cos(a) * sq * 149 * d, z = 60 + sin(a) * sq * 109 * d; if (z > -30) rim.push([x, z, R(9, 17), .2 + pow(d - 1, 1.6) * 6]); }
    // runway edge lights
    for (const s of [1, -1]) for (let z = 44; z < 168; z += 11) { edge.push([s * 62, z]); if (z > 50) edge.push([s * 112, z]); } }
  // snow carpet in the hall, soft at the front edge
  mesh(surf(90, 80, (u, v) => { const x = (u - .5) * 2 * (HW - .2), z = mix(ZF + 7 + 6 * fbm(u * 7, 3), -58, v), e = smooth(0, .06, v); return [x, -.15 + e * (.22 + fbm(x * .16, z * .16) * .7 + pow(abs(x) / HW, 4) * 1.8), z]; }, undefined, false).translate(0, 0, 0), std({color: 0xdbe4f5, roughness: .9, side: THREE.DoubleSide}), false).userData.ground = 1;
  mesh(surf(130, 80, (u, v) => { const x = (u - .5) * 460, z = mix(-54, -240, v); return [x, hill(x, z) - .05, z]; }, undefined, false), std({color: 0xdfe9ff, roughness: .9, side: THREE.DoubleSide, normalMap: (() => { const t = VIL.snowN.clone(); t.repeat.set(46, 20); t.needsUpdate = true; return t; })(), normalScale: new THREE.Vector2(.9, .9)}), false);
  // mountains
  for (const [z, H, off, c] of [[-300, 105, 3, 0x8ea9dc], [-420, 175, 31, 0x6a87c4]]) {
    const m = surf(170, 40, (u, v) => { const x = (u - .5) * 1300, k = 1 - abs(v * 2 - 1); let n = 0, a = 1, f = .0062; for (let o = 0; o < 5; o++, a *= .5, f *= 2.1) n += a * (1 - abs(noise(x * f + off, v * 200 * f + off) * 2 - 1)); return [x, pow(k, .9) * H * (.18 + n * .46) * (.75 + .25 * smooth(0, 250, abs(x))) - 4, z + (.5 - v) * 170]; }, undefined, false).toNonIndexed(); m.computeVertexNormals();
    const n = m.attributes.normal, a = new Float32Array(n.count * 3), snow = new THREE.Color(c), rock = new THREE.Color(0x24365c); for (let i = 0; i < n.count; i++) snow.clone().lerp(rock, smooth(.74, .5, abs(n.getY(i)))).toArray(a, i * 3);
    m.setAttribute('color', new THREE.BufferAttribute(a, 3)); mesh(m, std({vertexColors: true, roughness: 1, side: THREE.DoubleSide, flatShading: true}), false, false);
  }
  const sky = mesh(ball(1100, 32), new THREE.ShaderMaterial({side: THREE.BackSide, depthWrite: false, uniforms: {uT: T, aur}, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;uniform float uT,aur;float h(vec3 q){q=fract(q*.3183099+.1);q*=17.;return fract(q.x*q.y*q.z*(q.x+q.y+q.z));}
    float n2(vec2 q){vec2 w=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(vec3(w,7.)),h(vec3(w+vec2(1,0),7.)),f.x),mix(h(vec3(w+vec2(0,1),7.)),h(vec3(w+vec2(1),7.)),f.x),f.y);}
    vec3 lights(vec3 d,vec2 fc){vec3 s=vec3(0.);float j=fract(sin(dot(fc,vec2(12.9898,78.233)))*43758.5453);for(int k=0;k<${lite ? 16 : 28};k++){float u=(float(k)+j)/${lite ? '16.' : '28.'},H=.55+u*1.25;vec2 q=d.xz*(H/(d.y+.05));float t=uT*.035;vec2 w=vec2(n2(q*.42+t),n2(q*.42+vec2(5.2,1.3)-t*.8))*3.4;float a=q.x*.55+w.x+q.y*.18,b=q.x*.30-q.y*.42+w.y+2.;
      float c1=exp(-pow(abs(sin(a*1.15+t*2.))*5.2,2.)),c2=exp(-pow(abs(sin(b*1.05-t))*6.5,2.))*.7;float ray=.55+.9*n2(vec2(a*9.+t*5.,b*2.));float bright=smoothstep(.30,.75,n2(q*.30+vec2(t*.7,9.)));float c=(c1+c2)*ray*(.25+bright);float f=smoothstep(0.,.07,u)*exp(-u*2.7);s+=c*f*mix(vec3(.05,1.,.42),mix(vec3(.16,.42,1.),vec3(.95,.12,.62),smoothstep(.45,.95,u)),smoothstep(.12,.70,u));}return s*exp(-length(d.xz)/(d.y+.05)*.10);}
    void main(){vec3 d=normalize(p);float y=max(d.y,0.);vec3 c=mix(vec3(.020,.046,.125),vec3(.0025,.007,.026),smoothstep(0.,.55,y));vec3 g=d*170.;vec3 i=floor(g);float r=h(i);float s=smoothstep(.985,1.,r)*smoothstep(.42,.05,length(fract(g)-.5));{vec2 q=d.xz/(d.y+.22)*1.4;float n=0.,a=.5;for(int k=0;k<4;k++){vec2 w=floor(q),f=fract(q);f=f*f*(3.-2.*f);n+=a*mix(mix(h(vec3(w,1.)),h(vec3(w+vec2(1,0),1.)),f.x),mix(h(vec3(w+vec2(0,1),1.)),h(vec3(w+vec2(1),1.)),f.x),f.y);q=q*2.1+vec2(uT*.004+3.,1.7);a*=.5;}float cl=smoothstep(.46,.80,n)*smoothstep(.0,.25,y);c=mix(c,vec3(.050,.066,.115),cl*.62);s*=1.-cl;}
    c+=vec3(.8,.9,1.)*s*(1.4+sin(uT*1.5+r*900.)*.6)*smoothstep(.02,.25,y);if(aur>.001)c+=lights(vec3(d.x,y,d.z),gl_FragCoord.xy)*aur*smoothstep(.015,.14,y);gl_FragColor=vec4(c,1.);}`}), false, false); sky.frustumCulled = false;
}
// ---- Modelled props, shared with the cabin ----
const propCrowd = (name, list, skip = [], far = false) => { for (const q of props[name]) if (!skip.includes(q.mat)) { const o = crowd(q.b, propMat(q.mat), list.map(m => [m]), true); if (far) o.layers.set(1); } };
// fewer needles for anything a few steps away; the full model takes over up close
const thin = (b, keep, sd = 77) => { const g = b.clone(), I = b.index.array, o = []; for (let i = 0; i < I.length; i += 3) if (h2(i, sd) < keep) o.push(I[i], I[i + 1], I[i + 2]); g.setIndex(o); return g; }, slim = {};
const thinTree = () => slim.tree ||= props.tree.map(q => ({mat: q.mat, b: /^needle_[ab]/.test(q.mat) ? thin(q.b, .30) : /^bauble/.test(q.mat) ? thin(q.b, 1) : q.b}));
const lods = [], homes = [], NIL = new THREE.Matrix4().makeScale(0, 0, 0); const lodTrees = list => { const mk = (parts, skip) => parts.filter(q => !skip.includes(q.mat)).map(q => { const o = crowd(q.b, propMat(q.mat), list.map(m => [m]), true); o.frustumCulled = false; return o; }); const a = mk(props.tree, []), b = mk(thinTree(), ['socket', 'bark']); a.forEach(o => { o.layers.set(1); o.castShadow = false; }); lods.push({list, a, b}); };
let lx = 1e9, lz = 0; const lod = (x, z) => { if (hypot(x - lx, z - lz) < 1.5) return; lx = x; lz = z; for (const h of homes) { const c = hypot(h.x - x, h.z - z) < 25; if (h.c === c) continue; h.c = c; h.g.visible = c; for (const [o, i] of h.q.low) { o.setMatrixAt(i, c ? NIL : h.q.m); o.instanceMatrix.needsUpdate = true; } } for (const {list, a, b} of lods) { let n = 0, m = 0; for (const M of list) { const e = M.elements, close = hypot(e[12] - x, e[14] - z) < 13, L = close ? a : b, k = close ? n++ : m++; for (const o of L) o.setMatrixAt(k, M); } for (const o of a) { o.count = n; o.instanceMatrix.needsUpdate = true; } for (const o of b) { o.count = m; o.instanceMatrix.needsUpdate = true; } } };

// ---- Trees ----
const pines = [], blobs = [];
const pine = (x, z, h, y = hill(x, z)) => (z > -52 && block(x, z, h * .22), 1) && pines.push([M4(new V3(x, y - (z < -56 ? .07 * h : .2), z), quat(0, R(TAU), 0), new V3(h * R(.8, 1), h, h * .9))]);
const solid = [], block = (x, z, r) => solid.push([x, z, r]);
let halo, st0 = 0, st1 = 0; const farOnly = [], PX = {value: 800}, bigLamps = [];
const bigTrees = [], Lm = [];
const bigTree = (x, z, h, y0 = 0) => {
  seed = (x * 97 + z * 31) | 0; block(x, z, h * .3);
  const r = h * .33; bigTrees.push(M4(new V3(x, y0 - h * .165, z), quat(0, R(TAU), 0), h / 1.36));
  for (let i = 0, m = h * 17; i < m; i++) { const t = 1 - sqrt(1 - R(0, .985)), a = R(TAU), q = r * (1 - t) * R(.58, .84) + .1; bulb(x + cos(a) * q, y0 + h * (.07 + t * .88), z + sin(a) * q, h * R(.0042, .0082), pick(warm), R(3, 6)); }
  mesh(surf(40, 10, (u, v) => { const a = u * TAU, q = v * h * .30 * (.85 + .3 * noise(u * 9 + x, 3)); return [x + cos(a) * q, y0 - .15 + h * .055 * (1 - smooth(0, 1, v)) + .12 * noise(cos(a) * 3 + v * 5, sin(a) * 3), z + sin(a) * q]; }, undefined, false), std({color: 0xdbe4f5, roughness: .9, side: THREE.DoubleSide})).userData.ground = 2;
  const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const k = (i % 2 ? .42 : 1) * h * .06, a = i / 10 * TAU + PI / 2; st[i ? 'lineTo' : 'moveTo'](cos(a) * k, sin(a) * k); } for (const q of [0, PI / 2]) mesh(new THREE.ExtrudeGeometry(st, {depth: .16, bevelEnabled: true, bevelSize: .04, bevelThickness: .05, bevelSegments: 2}).translate(0, 0, -.08).rotateY(q).translate(x, y0 + h * 1.0, z), glow(0xffc65c, 2.6), false);
};
bigTree(-46, 36, 21); bigTree(47, 37, 18); bigTree(-34, -40, 15, .3); bigTree(35, -42, 17, .3); bigTree(27, -88, 22, hill(27, -88) - 1.6);
for (const q of props.tree) if (!['pot', 'socket', 'bark'].includes(q.mat)) crowd(/^needle_[ab]/.test(q.mat) && lite ? thin(q.b, .5) : q.b, propMat(q.mat), bigTrees.map(m => [m]), true).layers.set(q.mat === 'needle_core' ? 0 : 1);

// ---- Village ----
const homeM = new THREE.Matrix4(); // where the open door stands
{
  seed = 4242; for (const [x, z, h, y] of rim) pine(x, z, h, y); for (const [x, z] of edge) { bulb(x, .34, z, .13, new THREE.Color(.55, .75, 1), 7); blobs.push([M4(new V3(x, .12, z), null, new V3(.13, .26, .13))]); }
  const snowY = (x, z) => z > -54 ? .07 + fbm(x * .16, z * .16) * .7 + pow(abs(x) / HW, 4) * 1.8 : hill(x, z);
  const reds = {wall: 0xf3dfc0, wood: 0xa9683a, shut: 0x8f1f28, door: 0x7a1420}, greens = {wall: 0xe7e3d6, wood: 0x8a5a38, shut: 0x24503c, door: 0x1f4636}, ochre = {wall: 0xe2ad6e, wood: 0x6f4a30, shut: 0x2f4a63, door: 0x27425c}, rose = {wall: 0xd98f78, wood: 0x94603a, shut: 0x3d3027, door: 0x5b2a1a};
  const near = [], far = [], made = {}, small = {}, put = (list, k, c, x, z, s, ry, y) => { solid.push([x, z, (k === 'church' ? 7 : 5) * s]); list.push({k: k + '|' + c, m: M4(new V3(x, y, z), quat(0, ry, 0), s)}); }, P = [reds, greens, ochre, rose, {...reds, open: 1, door: 0x1f4636, shut: 0x24503c}];
  for (const s of [1, -1]) for (const [k, c, x, z, q, a] of s > 0 ? [['chalet', 0, 46, 9, .95, 1.3], ['church', 0, 45, -6, .88, 1.35], ['cottage', 1, 47, -20, 1.0, 1.4], ['town', 2, 45, -30, 1, 1.1], ['cottage', 2, 25, -50, .95, .3], ['chalet', 1, 45, -45, .9, .9]] : [['cottage', 4, 44, 9, 1.08, 1.2], ['chalet', 1, 45.5, -4, .95, 1.25], ['town', 3, 47.5, -17, 1.05, 1.4], ['chalet', 0, 45, -30, .92, 1.1], ['town', 0, 25, -50, .95, .3], ['cottage', 1, 46, -44, 1.05, .9]]) { const X = s * x, ry = -s * a; put(near, k, c, X, z, q, ry, snowY(X + sin(ry) * 4, z + cos(ry) * 4) - .02); }
  { const q = near.find(q => q.k === 'cottage|4'); homeM.copy(q.m).multiply(new THREE.Matrix4().makeTranslation(1.35, 0, 3.3 + .15)); }
  const taken = []; for (let i = 0; i < 900 && taken.length < 92; i++) { const x = R(-112, 112), z = R(-72, -158); if (hypot(x - 27, z + 88) < 11 || taken.some(q => hypot(q[0] - x, q[1] - z) < 9.6)) continue; taken.push([x, z]); put(far, R() < .05 ? 'church' : pick(['cottage', 'chalet', 'town', 'town']), floor(R(4)), x, z, R(.95, 1.3), R(-.5, .5) - x * .004, min(hill(x, z + 4.5), hill(x - 3, z + 4), hill(x + 3, z + 4)) - .15); }
  const chimneys = [], farParts = [], v = new V3, w = new V3, TINT = [0xffffff, 0xf4ead8, 0xe9d9c4, 0xfff4e6].map(q => new THREE.Color(q)), wreaths = [];
  const doHouse = (H, ms, hi) => { for (const M of ms) { const sc = M.elements[5]; for (const [p, r] of H.bulbs) { v.copy(p).applyMatrix4(M); bulb(v.x, v.y, v.z, r * sc * (hi ? 1 : 1.25), pick(warm), hi ? 3.4 : 4); } if (near.some(q => q.m === M)) { for (const q of H.wreaths) wreaths.push(M.clone().multiply(q)); for (const [a, b, r] of H.greens) { const A = a.clone().applyMatrix4(M), B = b.clone().applyMatrix4(M); garland(t => A.clone().lerp(B, t), A.distanceTo(B), r * sc, {snow: .3, gap: .26, bulb: .03}); } } for (const p of H.smoke) if (near.some(q => q.m === M) || R() < .35) chimneys.push(p.clone().applyMatrix4(M)); } };
  for (const q of near) { const [kind, c] = q.k.split('|'), key = q.k, A = lite ? null : (made[key] ||= VIL.house(kind, P[c], true)), B = small[key] ||= VIL.house(kind, P[c], false), g = [A, null].map((H, i) => { const o = new THREE.Group(); if (H) for (const [m, geo, b] of H.parts) { const e = new THREE.Mesh(geo, m); e.receiveShadow = true; e.castShadow = !i && !lite ? false : !/glass|ice|clock|drift/.test(b); if (/drift/.test(b) && !window.__bake) e.userData.ground = 1; if (i === 0 && !/glass|snow|plaster/.test(b)) e.layers.set(1); o.add(e); } o.applyMatrix4(q.m); scene.add(o); return o; }); if (lite || window.__bake) g[0].visible = false; else homes.push({x: q.m.elements[12], z: q.m.elements[14], g: g[0], q}); doHouse(A || B, [q.m], !lite); }
  for (const key of Object.keys(small)) { const l = near.filter(q => q.k === key); for (const [m, geo, b] of small[key].parts) { const o = crowd(geo, m, l.map(q => [q.m]), !/glass|ice|clock|drift/.test(b)); if (/drift/.test(b) && !window.__bake) o.userData.ground = 1; l.forEach((q, i) => (q.low ||= []).push([o, i])); } }
  for (const [list, hi] of [[far, false]]) { const by = {}; for (const q of list) (by[q.k] ||= []).push(q.m); for (const [k, ms] of Object.entries(by)) { const [kind, c] = k.split('|'), H = VIL.house(kind, P[c], hi);
    for (const [m, g, b] of H.parts) { const o = crowd(g, m, ms.map((q, i) => [q, b === 'plaster' ? TINT[i % 4] : undefined]), false); if (!/glass/.test(b)) o.layers.set(lite ? 0 : 1); if (/ice/.test(b)) o.visible = false; farParts.push(o); }
    doHouse(H, ms, false); } }
  propCrowd('wreath', wreaths);
  // chimney smoke
  { const p = [], a = []; for (const c of chimneys) for (let i = 0; i < 12; i++) { p.push(c.x, c.y, c.z); a.push(i / 12, R(TAU)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('a', new THREE.Float32BufferAttribute(a, 2)); const o = new THREE.Points(g, new THREE.ShaderMaterial({transparent: true, depthWrite: false, uniforms: {px: PX, uT: T}, vertexShader: 'attribute vec2 a;uniform float px,uT;varying float k;void main(){float t=fract(a.x+uT*.045);vec3 p=position+vec3(t*t*3.4+sin(t*7.+a.y)*.25*t,t*5.5,t*.8+cos(t*6.+a.y)*.25*t);vec4 v=modelViewMatrix*vec4(p,1.);k=smoothstep(0.,.08,t)*pow(1.-t,1.6)*exp(v.z*.006);gl_PointSize=min(px*(.35+t*2.6)/-v.z,500.);gl_Position=projectionMatrix*v;}', fragmentShader: 'varying float k;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(.20,.21,.27),k*.30*pow(max(0.,1.-d),1.5));}'})); o.frustumCulled = false; o.layers.set(1); scene.add(o); }
  for (let i = 0; i < 700 && pines.length < 230 + rim.length; i++) { const x = R(-190, 190), z = R(-66, -210); if (taken.some(q => hypot(q[0] - x, q[1] - z) < 6.5) || abs(x) < 112 && z > -150 && R() < .55) continue; pine(x, z, R(7, 15)); }
  for (const s of [1, -1]) for (const [x, z, h] of [[51, 15, 9], [40, -22, 7], [50, -36, 11], [18, -50, 8], [40, 14, 5], [70, 30, 14], [78, 22, 11], [74, 40, 9], [86, 34, 15], [96, 26, 13], [92, 46, 8]]) pine(s * x + R(-1, 1), z, h, .1);
  // lamp posts
  // the same iron lanterns as the walkway, half as tall again
  for (const s of [1, -1]) for (const [x, z] of [[36, 22], [41, 2], [40, -12], [38, -34], [12, -52]]) { bigLamps.push([M4(new V3(s * x, z < 29 ? snowY(s * x, z) - .1 : 0, z), quat(0, R(TAU), 0), 1.55)]); block(s * x, z, .5); }
}

// ---- Viaduct and train ----
const RAIL = 15, VZ = -62;
const train = new THREE.Group();
{
  const s = new THREE.Shape(); s.moveTo(-125, -3); s.lineTo(125, -3); s.lineTo(125, RAIL - .4); s.lineTo(-125, RAIL - .4);
  for (let x = -119; x < 120; x += 14) { const h = new THREE.Path(); h.moveTo(x - 5, -2.9); h.lineTo(x - 5, 6.4); h.absarc(x, 6.4, 5, PI, 0, true); h.lineTo(x + 5, -2.9); s.holes.push(h); }
  const ST = {}; for (const k of ['map', 'normalMap']) { ST[k] = VIL.T.ashlar[k].clone(); ST[k].repeat.set(.24, .24); ST[k].needsUpdate = true; }
  { const vs = [], cor = [], tint = () => new THREE.Color().setHSL(.08, .05, R(.36, .62)); for (let x = -119; x < 120; x += 14) { for (let i = 0; i < 17; i++) { const a = (i + .5) / 17 * PI; vs.push([M4(new V3(x + cos(a) * 5.42, 6.4 + sin(a) * 5.42, VZ + 2.52), quat(0, 0, a), new V3(1.05, .94, .5)), tint()]); } vs.push([M4(new V3(x, 12.1, VZ + 2.62), null, new V3(.95, 1.5, .6)), tint()]); for (const q of [-5.2, 5.2]) cor.push([M4(new V3(x + q, 6.3, VZ + 2.55), null, new V3(1.5, .5, .65)), tint()]); cor.push([M4(new V3(x + 7, -.6, VZ + 2.6), null, new V3(5, 2.2, .7)), tint()]); } for (let x = -124; x < 125; x += 1.4) cor.push([M4(new V3(x, RAIL - .9, VZ + 2.72), null, new V3(.5, .7, .8)), tint()]);
    const g = new RoundedBoxGeometry(1, 1, 1, 1, .07), m = std({map: VIL.T.plaster.map, normalMap: VIL.T.plaster.normalMap, normalScale: new THREE.Vector2(1.4, 1.4), roughness: .95}); crowd(g, m, vs); crowd(g, m, cor); }
  mesh(new THREE.ExtrudeGeometry(s, {depth: 5, bevelEnabled: false, curveSegments: 16}).translate(0, 0, VZ - 2.5), std({...ST, normalScale: new THREE.Vector2(1.2, 1.2), roughness: .95}), false);
  mesh(mergeGeometries([part(box(250, .5, 6), 0xeef3ff, [0, RAIL - .3, VZ]), part(box(250, .9, .5), 0xe6edff, [0, RAIL + .2, VZ + 2.9]), part(box(250, .16, .14), 0x6b7280, [0, RAIL + .1, VZ + .75]), part(box(250, .16, .14), 0x6b7280, [0, RAIL + .1, VZ - .75])]), painted, false);
  for (let x = -112; x < 112; x += 14) garland(t => new V3(x + (t - .5) * 14, RAIL - .6 - sin(t * PI) * 2.4, VZ + 3), 15, .5, {gap: .62, bulb: .16, snow: .2});
  for (const [m, g] of VIL.engine()) train.add(new THREE.Mesh(g, m)); { const A = VIL.carriage(0x7d0e1b), B = VIL.carriage(0x1f3f2c); for (let c = 0; c < 4; c++) for (const [m, g] of c % 2 ? B : A) { const o = new THREE.Mesh(g, m); o.position.x = -14.6 - c * 10; train.add(o); } } train.scale.setScalar(1.15); train.position.set(0, RAIL + .15, VZ); scene.add(train);
}
const puff = tex(64, 64, x => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(235,240,255,.55)'); g.addColorStop(1, 'rgba(235,240,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
const smoke = Array.from({length: 16}, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({map: puff, transparent: true, depthWrite: false})); scene.add(s); return s; });

// how high the snow lies at a point, measured on the snow itself
const gRay = new THREE.Raycaster(); gRay.layers.enableAll(); let gList = null; const lie = (x, z) => { if (!gList) { scene.updateMatrixWorld(true); gList = []; scene.traverse(q => { if (q.isMesh && q.userData.ground) gList.push(q); }); } gRay.set(new V3(x, 4, z), new V3(0, -1, 0)); let y = 0; for (const h of gRay.intersectObjects(gList, false)) if (h.point.y > y && h.point.y < 2.2) y = h.point.y; return y; };

// ---- Gifts ----
{
  seed = 99;
  const base = [[.30, .26, .24], [.24, .22, .32], [.34, .27, .17], [.25, .25, .25], [.21, .20, .24]], L = [[], [], [], [], []];
  const gift = (x, y, z, w, h, d, ry = R(-.5, .5)) => { if (y < .1) { block(x, z, max(w, d) * .62 + .3); y = max(0, lie(x, z) - .08); } const k = floor(R(5)), b = base[k]; L[k].push(M4(new V3(x, y, z), quat(0, ry, 0), new V3(w / b[0], h / b[2] * .92, d / b[1]))); };
  const pile = (x, z, s, n) => { gift(x, 0, z, 4.0 * s, 3.0 * s, 3.8 * s); gift(x + .2, 2.76 * s + max(0, lie(x, z) - .08), z, 2.6 * s, 1.9 * s, 2.5 * s); for (let i = 0; i < n; i++) { const a = i / n * TAU + R(.4), r = R(3.4, 4.7) * s, w = R(1.3, 2.4) * s; gift(x + cos(a) * r, 0, z + sin(a) * r, w, w * R(.6, 1.05), w * R(.8, 1.1)); } };
  pile(-46, 25, .8, 6); pile(34, 40, 1, 8); pile(27, 62, .55, 6); pile(-40, 47, .7, 6); pile(41, 23, .8, 5); pile(-29, -30, .8, 6); pile(30, -31, .8, 6); pile(56, 50, .9, 6); pile(-44, 70, .55, 5);
  // dollies loaded with parcels
  const cart = []; for (let i = 0; i < 4; i++) { const x = -13 - i * 5, z = 25 + i * .8; const y = max(lie(x - 1.25, z), lie(x + 1.25, z), lie(x, z)) - .10; block(x, z, 2.7); cart.push([M4(new V3(x, y, z))]); for (const a of [-.95, .75]) gift(x + a, y + .975, z + R(-.2, .2), R(1.1, 1.5), R(1, 1.7), 1.6, R(-.15, .15)); }
  for (const [m, g] of VIL.cart()) crowd(g, m, cart, true);
  L.forEach((l, i) => propCrowd('gift' + i, l));
}

// ---- People, lift, tug ----
const g0 = scene.children.length;
const put = (g, x, y, z, ry = 0, s = 1.12) => { const m = mesh(g, painted); m.position.set(x, y, z); m.rotation.y = ry; m.scale.setScalar(s); return m; };
{
  const X = 10.5, Z = 38.5, H = 11.2; for (const [m, g] of VIL.lift(H)) mesh(g, m).position.set(X, 0, Z);
  { const at = [[-26.6, 67.5, -.5, 1.0], [-27.4, 30.6, .75, .92], [37.5, 3.5, -1.2, 1.05], [-37, -9, 1.3, 1.0]], M = at.map(([x, z, a, q]) => { block(x, z, .75 * q); return [M4(new V3(x, floorY(x, z) - .05, z), quat(0, a, 0), q)]; }); for (const [m, g] of VIL.snowman()) crowd(g, m, M, true); } block(X, Z, 3.2); block(0, 38, 2.6); block(0, 41.5, 2.6); for (const [x, z] of [[-6, 4], [6, 4], [-2.4, 0], [2.4, 0]]) block(x, z, 2.2);
  for (const [m, g] of VIL.tug()) mesh(g, m).position.set(0, 0, 39.6);
  bulb(-1.14, 1.25, 43.52, .13, new THREE.Color(0xfff2d8), 7); bulb(1.14, 1.25, 43.52, .13, new THREE.Color(0xfff2d8), 7);
}

const g1 = scene.children.length;
// ---- The red carpet, the stairs, the open door ----
seed = 1225;
STAIR = {x0: -16.4, x1: -6.4, x2: -3.3, z: 35, h: 7.05, w: 1.05};
const path = new THREE.CatmullRomCurve3([[-34, 92], [-31.5, 78], [-28.5, 64], [-26, 52], [-24, 42.5], [-21, 36.4], [-16.2, 35]].map(([x, z]) => new V3(x, 0, z)), false, 'centripetal');
const side = (t, d) => { const p = path.getPointAt(clamp(t)), q = path.getTangentAt(clamp(t)); return new V3(p.x - q.z * d, 0, p.z + q.x * d); };
{
  // woven runner: deep burgundy pile, a gold key-line and a dark edge
  const plush = tex(512, 512, (x, w, h) => { const d = x.createImageData(w, h); for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) { const v = j / h, e = min(v, 1 - v), n = .80 + .26 * h2(i, j) + .10 * sin(i * TAU / 8) * sin(j * TAU / 8), g = e > .055 && e < .072 || e > .088 && e < .094; const c = g ? [176, 128, 58] : e < .045 ? [58, 8, 16] : [112, 11, 24]; d.data[k] = c[0] * n; d.data[k + 1] = c[1] * n; d.data[k + 2] = c[2] * n; d.data[k + 3] = 255; } x.putImageData(d, 0, 0); });
  const pileN = relief((u, v) => .6 * tn(u, v, 128) + .4 * tn(u, v, 64), .7, 1, 1), W2 = 1.38;
  const c = mesh(surf(220, 14, (u, v) => { const p = side(u, (v - .5) * 2 * W2), e = min(v, 1 - v); return [p.x, .10 + .008 * fbm(u * 90, v * 5) - (e < .02 ? .08 : 0), p.z]; }, (u, v) => [u * 23, v], false), std({map: plush, normalMap: pileN, normalScale: new THREE.Vector2(.8, .8), roughness: .98, side: THREE.DoubleSide}), false); c.userData.ground = 1;
  // ploughed snow either side
  for (const d of [-1, 1]) mesh(surf(260, 14, (u, v) => { const w = 1.42 + v * (1.9 + .8 * fbm(u * 14, d + 5)), p = side(u * .985, d * w), h = sin(min(1, v * 1.25) * PI) * (.20 + .24 * fbm(u * 34, d * 3 + 9)) + .05 * fbm(u * 160, v * 9); return [p.x, .012 + max(0, h) * smooth(0, .03, u) * smooth(1, .95, u), p.z]; }, (u, v) => [u * 30, v * 1.4], false), std({color: 0xdbe4f5, roughness: .86, side: THREE.DoubleSide}), false).userData.ground = 1;
  { const p = path.getPointAt(0), q = path.getTangentAt(0); mesh(surf(44, 12, (u, v) => { const a = u * TAU, d = v * 4.6 * (.85 + .3 * noise(cos(a) * 2 + 5, sin(a) * 2 + 5)); return [p.x - q.x * .6 + cos(a) * d, -.05 + .62 * (1 - smooth(0, 1, v)) + .10 * noise(cos(a) * v * 5 + 9, sin(a) * v * 5), p.z - q.z * .6 + sin(a) * d]; }, undefined, false), std({color: 0xdbe4f5, roughness: .86, side: THREE.DoubleSide}), false).userData.ground = 1; }
  // iron lanterns, with small potted trees between them
  const iron = 0x14161b, K = [], panes = [], snowC = 0xeaf0ff; K.push(part(cyl(.17, .21, .16, 12), iron, [0, .08, 0]), part(cyl(.10, .14, .2, 12), iron, [0, .25, 0]), part(cyl(.032, .045, 1.55, 12), iron, [0, 1.1, 0]), part(ball(.06, 14), iron, [0, 1.12, 0]), part(cyl(.17, .05, .10, 6), iron, [0, 1.92, 0]), part(cyl(.19, .19, .03, 6), iron, [0, 1.985, 0]), part(cyl(.23, .23, .03, 6), iron, [0, 2.47, 0]), part(new THREE.ConeGeometry(.24, .2, 6), iron, [0, 2.585, 0]), part(new THREE.ConeGeometry(.215, .13, 6), snowC, [0, 2.645, 0]), part(ball(.032, 10), iron, [0, 2.73, 0]));
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, q = .17 + .02; K.push(part(box(.018, .47, .018), iron, [sin(a) * .185, 2.23, cos(a) * .185], [0, a, 0])); const b = a + PI / 6; panes.push(part(new THREE.PlaneGeometry(.165, .44), 0xffffff, [sin(b) * .155, 2.23, cos(b) * .155], [0, b, 0])); }
  const Tm = [], n8 = 8; for (let i = 0; i < n8; i++) for (const d of [-1, 1]) { const t = mix(.045, .90, i / (n8 - 1)), p = side(t, d * 1.92); Lm.push([M4(new V3(p.x, .05, p.z), quat(0, R(TAU), 0), 1.06)]); block(p.x, p.z, .42); if (i < n8 - 1 && (i % 2 === 0 || !lite)) { const q = side(t + .061, d * 2.35); Tm.push(M4(new V3(q.x, .04, q.z), quat(0, R(TAU), 0), R(1.12, 1.4))); block(q.x, q.z, .55); } }
  const lampAll = [...Lm, ...bigLamps]; crowd(mergeGeometries(K), std({vertexColors: true, roughness: .42, metalness: .55}), lampAll, true); crowd(mergeGeometries(panes), new THREE.MeshBasicMaterial({color: new THREE.Color(21, 11.6, 5.0), side: THREE.DoubleSide, map: tex(64, 128, x => { const g = x.createRadialGradient(32, 78, 2, 32, 74, 78); g.addColorStop(0, '#ffffff'); g.addColorStop(.16, '#f3d3a8'); g.addColorStop(.5, '#a87449'); g.addColorStop(1, '#5e3a20'); x.fillStyle = g; x.fillRect(0, 0, 64, 128); })}), lampAll, false, false); lodTrees(Tm);
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lampAll.flatMap(([m]) => [m.elements[12], m.elements[13] + 2.2 * m.elements[5], m.elements[14]]), 3)); const o = new THREE.Points(g, new THREE.ShaderMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: {px: PX}, vertexShader: 'uniform float px;varying float a;void main(){vec4 v=modelViewMatrix*vec4(position,1.);v.xyz*=1.-.3/max(1.,-v.z);a=smoothstep(.6,3.,-v.z)*exp(v.z*.012);gl_PointSize=min(px*1.5/-v.z,900.);gl_Position=projectionMatrix*v;}', fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5)*2.;float h=max(0.,1.-d);gl_FragColor=vec4(vec3(1.,.50,.18)*a*(h*h*h*.55+h*h*h*h*h*h*.8),1.);}'})); o.frustumCulled = false; o.layers.set(1); scene.add(o); halo = o; }
  st0 = scene.children.length;
  st0 = scene.children.length;
  const rail = [], S = STAIR, a = [], W = 0xe9ebee, n = 32, dx = (S.x1 - S.x0) / n, dy = S.h / n, ang = Math.atan2(S.h, S.x1 - S.x0), len = hypot(S.h, S.x1 - S.x0), mx = (S.x0 + S.x1) / 2, my = S.h / 2;
  for (let i = 0; i < n; i++) a.push(part(box(dx + .03, .06, 2.1), 0xb9bdc4, [S.x0 + dx * (i + .5), dy * (i + 1) - .03, S.z]), part(box(.03, dy, 2.1), 0x8d929b, [S.x0 + dx * i + .015, dy * (i + .5), S.z]), part(box(dx + .035, .03, 1.35), 0x6d0b18, [S.x0 + dx * (i + .5), dy * (i + 1) + .012, S.z]), part(box(.02, dy, 1.35), 0x5a0913, [S.x0 + dx * i - .012, dy * (i + .5) + .01, S.z]));
  a.push(part(box(S.x2 - S.x1, .14, 2.5), 0xb9bdc4, [(S.x1 + S.x2) / 2, S.h - .07, S.z]), part(box(S.x2 - S.x1, .03, 1.6), 0x6d0b18, [(S.x1 + S.x2) / 2, S.h + .012, S.z]));
  for (const q of [-1.12, 1.12]) {
    a.push(part(box(len + .3, .5, .07), W, [mx, my - .12, S.z + q], [0, 0, ang]), part(box(len + .1, .07, .07), 0xc7ccd3, [mx, my + 1.02, S.z + q], [0, 0, ang]), part(box(S.x2 - S.x1, .07, .07), 0xc7ccd3, [(S.x1 + S.x2) / 2, S.h + 1.05, S.z + q]), part(box(S.x2 - S.x1, .8, .05), W, [(S.x1 + S.x2) / 2, S.h + .45, S.z + q]));
    for (let i = 0; i <= 8; i++) a.push(part(box(.05, 1.1, .05), 0xc7ccd3, [mix(S.x0, S.x1, i / 8), S.h * i / 8 + .5, S.z + q]));
    for (let i = 0; i < 12; i++) rail.push(M4(new V3(mix(S.x0, S.x1, i / 12), S.h * i / 12 + 1.04, S.z + q), quat(0, 0, ang).multiply(quat(i * 1.9, 0, 0)), new V3(len / 12, .95, .95)));
    for (let i = 0; i < 3; i++) rail.push(M4(new V3(S.x1 + i * .98, S.h + 1.06, S.z + q), quat(i * 2.1, 0, 0), .98));
  }
  for (const x of [-7, -4.6]) for (const q of [-1, 1]) a.push(part(box(.16, S.h - .1, .16), W, [x, S.h / 2, S.z + q]), part(box(.09, 7.1, .09), 0xc7ccd3, [-5.8, S.h / 2, S.z + q], [0, 0, x > -5 ? .33 : -.33]));
  for (const [m, g] of VIL.stairTruck()) { const o = mesh(g, m); o.position.set(-10, 0, S.z); o.rotation.y = PI / 2; }
  { const g = mergeGeometries(a); g.setAttribute('ao', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1)); mesh(g, VIL.own(std({vertexColors: true, roughness: .5}))).receiveShadow = false; } propCrowd('garland', rail); st1 = scene.children.length;
  // the doorway: a view of the cabin set just outside the skin, so the paper hides it until it is torn
  const q = sec((NOSE - S.z) / LEN), th = y => TAU - Math.acos(clamp((y - q.cy) / q.ry, -1, 1)), door = (z0, z1, y0, y1, out, m, nu = 8) => addP(surf(nu, 14, (u, v) => { const z = mix(z0, z1, u), c = sec((NOSE - z) / LEN); return skin((NOSE - z) / LEN, th(mix(y0, y1, v)), out); }, (u, v) => [1 - u, v], false), m, false);
  const dt = new THREE.TextureLoader().load('tex/door.jpg'); dt.colorSpace = THREE.SRGBColorSpace; const X0 = -skinX(S.z), F = S.h + .03, lit = (k, m) => { const q = new THREE.MeshBasicMaterial({color: new THREE.Color(1.5 * k, 1.16 * k, .82 * k), side: THREE.DoubleSide, map: m || null}); q.userData.noBake = 1; return q; };
  // a small lobby behind the door: panelled far wall, a lamp, and the aisle opening toward the tail
  const wallT = tex(512, 512, (x, w, h) => { const g = x.createRadialGradient(256, 130, 10, 256, 190, 430); g.addColorStop(0, '#fff3dc'); g.addColorStop(.4, '#dcc3a0'); g.addColorStop(1, '#7c6348'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = '#3a2213'; x.globalAlpha = .95; x.fillRect(0, 330, w, 182); x.globalAlpha = .25; for (let i = 0; i < 90; i++) { x.fillStyle = i % 2 ? '#1c0f07' : '#7a5436'; x.fillRect(0, 332 + i * 2, w, 1); } x.globalAlpha = 1; x.fillStyle = '#d8aa5a'; x.fillRect(0, 324, w, 7); x.strokeStyle = '#0003'; x.lineWidth = 5; for (const a of [40, 200, 360]) x.strokeRect(a, 40, 120, 260); }), floorT = tex(256, 256, (x, w, h) => { x.fillStyle = '#5d4030'; x.fillRect(0, 0, w, h); for (let i = 0; i < 6000; i++) { x.fillStyle = i % 2 ? '#0002' : '#fff1'; x.fillRect(h2(i, 1) * w, h2(i, 2) * h, 2, 2); } const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#0000'); g.addColorStop(1, '#0008'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const quad = (p, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return addP(g, m, false); }, D = 2.6, a0 = X0 + .85, a1 = X0 + D, zl = S.z - .95, zr = S.z + .95, T1 = F + 2.25;
  { const e = a0 - .28, top = S.h + 2.06, rv = (f, m) => addP(surf(1, 14, f, (u, v) => [u * .5, v], false), m, false), edge1 = (z, y) => skin((NOSE - z) / LEN, th(y), .0); for (const q of [-.56, .56]) rv((u, v) => { const y = mix(F - .03, top, v), p = edge1(S.z + q, y); return [mix(p[0], a0 + .02, u), y, S.z + q]; }, lit(.62)); rv((u, v) => { const z = S.z + mix(-.56, .56, v), p = edge1(z, F); return [mix(p[0], a0 + .02, u), F, z]; }, lit(.55, floorT)); rv((u, v) => { const z = S.z + mix(-.56, .56, v), p = edge1(z, top); return [mix(p[0], a0 + .02, u), top, z]; }, lit(.9));
    for (const [z0, z1, y0, y1] of [[zl, S.z - .56, F, T1], [S.z + .56, zr, F, T1], [S.z - .56, S.z + .56, top, T1]]) quad([[a0, y0, z0], [a0, y0, z1], [a0, y1, z1], [a0, y1, z0]], lit(.5)); }
  quad([[a1, F, zr], [a1, F, zl], [a1, T1, zl], [a1, T1, zr]], lit(1.0, wallT)); quad([[a0 - .3, F, zl], [a1, F, zl], [a1, F, zr], [a0 - .3, F, zr]], lit(.75, floorT)); quad([[a0 - .3, T1, zr], [a1, T1, zr], [a1, T1, zl], [a0 - .3, T1, zl]], lit(1.5)); quad([[a0 - .3, F, zr], [a1, F, zr], [a1, T1, zr], [a0 - .3, T1, zr]], lit(.7, wallT)); quad([[a1, F, zl], [a0 - .3, F, zl], [a0 - .3, T1, zl], [a1, T1, zl]], lit(.7, wallT));
  { const m = lit(1, dt); m.color.setRGB(2.1, 2.0, 1.9); quad([[a1 - .22, F, zl + .02], [a1 - 1.3, F, zl + .02], [a1 - 1.3, F + 2.05, zl + .02], [a1 - .22, F + 2.05, zl + .02]], m); const st = lit(9); quad([[a0 + .5, T1 - .01, zr - .5], [a1 - .4, T1 - .01, zr - .5], [a1 - .4, T1 - .01, zl + .5], [a0 + .5, T1 - .01, zl + .5]], st); }
  { const g = props.wreath, M = M4(new V3(a1 - .07, F + 1.5, S.z), quat(0, -PI / 2, 0), 1.5); for (const q of g) { const o = new THREE.Mesh(q.b, propMat(q.mat)); o.applyMatrix4(M); scene.add(o); } }
  // the door itself, swung forward along the fuselage, with its window, lever and rubber seal
  { const kids = plane.children.length; const P = (u, v, o) => { const z = mix(S.z + .82, S.z + 1.94, u); return skin((NOSE - z) / LEN, th(mix(S.h + .03, S.h + 2.08, v)), o); }, dw = std({color: 0xeceae6, roughness: .34, metalness: .1, side: THREE.DoubleSide}), dk = std({color: 0x24272d, roughness: .7}), rr = q => Math.min(1, q); addP(surf(12, 18, (u, v) => P(u, v, .34)), dw); addP(surf(12, 18, (u, v) => P(u, v, .20)), dk); const E = []; for (let i = 0; i <= 80; i++) { const q = i / 20, k = floor(q) % 4, f = q - floor(q), [a, b] = [[f, 0], [1, f], [1 - f, 1], [0, 1 - f]][k]; E.push(new V3(...P(a, b, .27))); } addP(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(E), 160, .085, 8), dw); addP(surf(36, 5, (u, v) => { const a = u * TAU, r = v; return P(.5 + cos(a) * .13 * r, .70 + sin(a) * .09 * r, .355); }), std({color: 0x0a1018, roughness: .06, metalness: .3, envMapIntensity: 2.5, side: THREE.DoubleSide})); const h0 = new V3(...P(.2, .46, .42)), h1 = new V3(...P(.5, .46, .42)); addP(new THREE.TubeGeometry(new THREE.LineCurve3(h0, h1), 2, .028, 10), std({color: 0xc9ccd2, metalness: .9, roughness: .25})); for (const v of [.25, .75]) addP(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(...P(-.28, v, -.1)), new V3(...P(-.12, v, .3)), new V3(...P(.1, v, .26))]), 16, .045, 8), std({color: 0x9ba1a9, metalness: .8, roughness: .35})); leaf = plane.children.slice(kids); }
  addP(box(.5, .05, 1.3).translate(X0 - .18, S.h + .01, S.z), std({color: 0xb9bdc4, metalness: .85, roughness: .35}));
  const fm = std({color: 0xc9ccd2, metalness: .8, roughness: .3, side: THREE.DoubleSide}); for (const [a0, a1, b0, b1] of [[-.68, -.56, 0, 2.18], [.56, .68, 0, 2.18], [-.68, .68, 2.06, 2.18]]) door(S.z + a0, S.z + a1, S.h + b0, S.h + b1, .075, fm, 4);
}

// ---- Fireworks behind the roof, once all six are open ----
const works = (() => {
  const B = 22, N = lite ? 90 : 170, P = [], D = [], C = [], K = [[4, 1.1, .5], [4.2, 2.4, .7], [3, .5, 1.2], [1.4, 2.2, 4]];
  for (let b = 0; b < B; b++) { const c = [R(-150, -88), R(36, 80), R(12, 118)], k = pick(K), t0 = b * .75 + (b % 4 === 2 ? -.5 : R(.4)), hrt = b % 3 === 1, tw = (v) => hrt ? [v[2], v[1], v[0]] : v; for (let i = 0; i < N; i++) { let d; if (hrt) { const t = i / N * TAU; d = [16 * sin(t) ** 3 * .062, (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t)) * .062, R(-.05, .05)]; } else { d = new V3(R(-1, 1), R(-1, 1), R(-1, 1)).normalize().multiplyScalar(R(.75, 1)).toArray(); } P.push(...c); D.push(...tw(d), t0); C.push(...k); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('d', new THREE.Float32BufferAttribute(D, 4)); g.setAttribute('c', new THREE.Float32BufferAttribute(C, 3));
  const o = new THREE.Points(g, new THREE.ShaderMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: {a: {value: -1}, px: {value: 1}}, vertexShader: 'attribute vec4 d;attribute vec3 c;uniform float a,px;varying vec4 k;void main(){float t=mod(a-d.w,17.6);float on=step(0.,a-d.w)*step(t,3.2);float e=(1.-exp(-t*1.9))*(30.+12.*fract(d.w*3.7));vec3 p=position+d.xyz*e;p.y-=t*t*1.3;vec4 v=modelViewMatrix*vec4(p,1.);k=vec4(c*(2.6+7.*exp(-t*4.)),on*pow(max(0.,1.-t/3.2),1.4)*(.65+.35*sin(t*40.+d.x*90.)));gl_PointSize=clamp(px*1.25/-v.z,2.,16.);gl_Position=projectionMatrix*v;}', fragmentShader: 'varying vec4 k;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(k.rgb,k.a*smoothstep(.5,.0,r));}'})); o.frustumCulled = false; o.visible = false; scene.add(o); return o;
})();

// ---- Candle jars from the carpet to the open door ----
let candles = []; gList = null;
const door = new V3(0, 0, 0).applyMatrix4(homeM), doorN = new V3(0, 0, 1).transformDirection(homeM);
{ const c = new THREE.CatmullRomCurve3([new V3(-28.4, 0, 47), new V3(-31, 0, 38), new V3(-33.5, 0, 27), new V3(-36.2, 0, 17), door.clone().addScaledVector(doorN, 2.7)], false, 'centripetal'), jars = [], tops = [], n = 13; for (let i = 0; i <= n; i++) for (const d of [-.8, .8]) { const t = i / n, p = c.getPointAt(t), q = c.getTangentAt(t), x = p.x - q.z * d, z = p.z + q.x * d, y = max(lie(x, z), lie(x + .1, z), lie(x, z + .1), lie(x - .1, z), .005); jars.push([M4(new V3(x, y - .012, z), quat(0, R(TAU), 0), 1.2)]); tops.push([M4(new V3(x, y - .012, z), quat(0, R(TAU), 0), 1.2)]); bulb(x, y + .19, z, .030, new THREE.Color(0xffb04a), 9); }
  const im = 'vec4 q=modelViewMatrix*instanceMatrix*vec4(position,1.);', glass = new THREE.ShaderMaterial({transparent: true, depthWrite: false, vertexShader: 'varying vec3 n,e;varying float y;void main(){'+im+'n=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal);e=-q.xyz;y=position.y/.2;gl_Position=projectionMatrix*q;}', fragmentShader: 'varying vec3 n,e;varying float y;void main(){float f=1.-abs(dot(normalize(n),normalize(e))),r=pow(f,2.5);vec3 c=vec3(1.,.42,.11)*(.55+1.5*exp(-pow((y-.62)*2.6,2.)))+vec3(1.5,1.2,.9)*r*(.4+.6*y)+vec3(2.2,1.6,1.)*smoothstep(.93,1.,y)*.5;gl_FragColor=vec4(c,.16+.62*r+.25*smoothstep(.93,1.,y));}'});
  const wax = new THREE.ShaderMaterial({vertexShader: 'varying float y,s;void main(){'+im+'y=(position.y-.03)/.11;s=.55+.45*abs(normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal).z);gl_Position=projectionMatrix*q;}', fragmentShader: 'varying float y,s;void main(){gl_FragColor=vec4(mix(vec3(1.1,.30,.06),vec3(7.,3.6,1.3),smoothstep(.1,1.05,y))*s,1.);}'});
  crowd(cyl(.05, .05, .11, 18).translate(0, .085, 0), wax, tops, true, false); crowd(lathe([[.0, 0], [.075, 0], [.085, .02], [.085, .20], [.078, .215], [.072, .20], [.072, .03], [0, .03]], 28).rotateX(-PI / 2), glass, jars, false, false); candles = jars.map(([m]) => new V3(m.elements[12], 0, m.elements[14])); }

// ---- Draw the collected crowds ----
{
  const a = []; const TN = lite ? 6 : 9; for (let i = 0; i < TN; i++) { const t = i ? .75 : 0, q = i / (TN - 1) * TAU, c = part(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([.075, 0, 0, -.04, 0, .06, 0, 1, 0, -.04, 0, .06, -.04, 0, -.06, 0, 1, 0, -.04, 0, -.06, .075, 0, 0, 0, 1, 0], 3)).setAttribute('normal', new THREE.Float32BufferAttribute([.5, .2, .8, .5, .2, .8, .5, .2, .8, -1, .2, 0, -1, .2, 0, -1, .2, 0, .5, .2, -.8, .5, .2, -.8, .5, .2, -.8], 3)), 0xffffff).rotateX(t).rotateY(q), k = c.attributes.color, p = c.attributes.position; for (let j = 0; j < k.count; j++) { const v = mix(.12, .62, clamp(p.getY(j) * 1.3)); k.setXYZ(j, v * .55, v, v * .6); } a.push(c); }
  const needles = mergeGeometries(a), nm = std({color: 0xc4c4b4, vertexColors: true, roughness: .85, side: THREE.DoubleSide}); crowd(needles, nm, tufts, false); crowd(needles, nm, fine, false).layers.set(1);
  crowd(ball(1, lite ? 14 : 22), std({metalness: .75, roughness: .16, envMapIntensity: 1.7}), baubles, false);
  const m = new THREE.MeshBasicMaterial(); m.onBeforeCompile = s => { s.uniforms.uT = T; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <color_vertex>', '#include <color_vertex>\nvColor*=.72+.4*sin(uT*2.2+instanceMatrix[3].x*3.7+instanceMatrix[3].y*5.1);'); };
  if (window.__bake) crowd(new THREE.IcosahedronGeometry(1, 0), m, bulbs, false, false); else {
    const f = m.onBeforeCompile; m.alphaToCoverage = true; m.onBeforeCompile = s => { f(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vB;').replace('#include <project_vertex>', 'vec4 mvPosition=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);float bs=max(length(instanceMatrix[0].xyz),-mvPosition.z*.0011);mvPosition.xy+=position.xy*bs*1.06;mvPosition.z+=bs*.5;vB=position.xy;gl_Position=projectionMatrix*mvPosition;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vB;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat bd=length(vB);diffuseColor.a=clamp((1.-bd)/max(fwidth(bd),1e-4)+.5,0.,1.);if(diffuseColor.a<.1)discard;diffuseColor.rgb*=mix(1.55,.55,smoothstep(.0,1.,bd));'); };
    crowd(new THREE.PlaneGeometry(2, 2), m, bulbs, false, false); }
  { const isNear = ([m]) => m.elements[14] > -60 && m.elements[14] < 60 && abs(m.elements[12]) < 100, near = pines.filter(isNear), rest = pines.filter(q => !isNear(q)); crowd(cyl(1, 1.3, 1, 10), std({color: 0x24272e, roughness: .6}), blobs, false).layers.set(1); { const o = crowd(VIL.fir(false), VIL.firMat, rest, false); o.layers.set(lite ? 0 : 1); farOnly.push(o); } crowd(VIL.fir(!lite), VIL.firMat, near, true); crowd(VIL.core, VIL.own(std({vertexColors: true, roughness: .95})), pines, true).layers.set(lite ? 0 : 1); }
  const l = new THREE.BufferGeometry(); l.setAttribute('position', new THREE.Float32BufferAttribute(strings, 3)); scene.add(new THREE.LineSegments(l, new THREE.LineBasicMaterial({color: 0xcaa765, transparent: true, opacity: .5})));
}
// falling snow, wrapped round the camera
const flakes = (() => { const n = lite ? 1800 : 3600, p = new Float32Array(n * 3).map(() => R()), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({transparent: true, depthWrite: false, uniforms: {uT: T, px: {value: 1}}, vertexShader: `uniform float uT,px;varying float a;void main(){vec3 B=vec3(170.,70.,170.);vec3 q=position*B;q.y-=uT*(2.2+position.x*1.8);q.x+=uT*1.1+sin(uT*.7+position.z*40.)*1.2;vec3 o=cameraPosition-B*.5;q=o+mod(q-o,B);
    float ins=step(abs(q.x),${HW}.)*step(q.z,${ZF}.)*step(${ZB}.,q.z)*step(q.y,36.);vec4 v=viewMatrix*vec4(q,1.);a=(1.-ins)*smoothstep(4.,16.,-v.z)*smoothstep(95.,50.,-v.z)*step(0.,q.y);gl_PointSize=px*(.10+position.z*.12)/-v.z;gl_Position=projectionMatrix*v;}`,
    fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(.92,.95,1.),a*.85*smoothstep(.5,.15,d));}'}); const o = new THREE.Points(g, m); o.frustumCulled = false; scene.add(o); return o; })();

// ---- Unwrapping: everything is a function of one clock, so it can run backwards ----
seed = 77;
const SPEED = 12, Z0 = 53, END = 14;
const scraps = (() => {
  const cr = (x, y) => { let s = 0; for (const [f, w, a] of [[1.3, .15, .4], [2.3, .10, 1.9], [4.1, .055, 3.1], [7.3, .022, 5.2]]) { const p = x * cos(a) - y * sin(a), q = x * sin(a) + y * cos(a); s += w * abs(((p * f + noise(q * f * .7, f) * .9) % 1 + 1) % 1 - .5) * 2; } return s; };
  const bent = surf(lite ? 26 : 52, lite ? 8 : 18, (u, v) => { const a = u * TAU, rag = .60 + .26 * noise(cos(a) * 2.1 + 5, sin(a) * 2.1 + 5) + .09 * noise(cos(a) * 7 + 3, sin(a) * 7 + 8) + .05 * noise(cos(a) * 19 + 3, sin(a) * 19 + 8), r = v * rag, x = cos(a) * r * 1.25, y = sin(a) * r * .8, k = .75, q = x + y * .35, roll = smooth(.72, 1, v) * (.5 + noise(cos(a) * 1.7 + 9, sin(a) * 1.7 + 2)), z = (1 - cos(q * k)) / k + cr(x, y) * smooth(0, .3, v) + roll * roll * .07; return [(sin(q * k) / k - y * .2) * (1 - .05 * roll), y * (1 - .05 * roll), z * .82 - .05]; }, undefined, false);
  const hg = new THREE.ShapeGeometry(heart(.36), 8), mk = (g, m, n, sMin, sMax) => { const list = []; for (let i = 0; i < n; i++) { let p, nrm; if (R() < .62) { const s = R(.02, .92), th = R(-2.3, 2.3); p = new V3(...skin(s, th, .4)); nrm = new V3(sin(th), cos(th) * .8 + .35, .25); } else { const s = R() < .5 ? 1 : -1, x = R(4, 36); p = new V3(s * x, 7.8 + x * .09, mix(12, -11, x / 36) - R(0, 4)); nrm = new V3(s * .3, 1, .4); } list.push({p, t: (Z0 - p.z) / SPEED + R(-.1, .5), v: nrm.multiplyScalar(R(5, 13)), f: R(2.4, 4.2), r: [R(TAU), R(TAU), R(TAU)], w: [R(-3, 3), R(-3, 3)], s: R(sMin, sMax), h: .03}); { const q = list[i], a = 5, d = (1 - Math.exp(-1.3 * a)) / 1.3; for (let k = 0; k < 3; k++) q.h = floorY(q.p.x + q.v.x * d, q.p.z + q.v.z * d) + .035; } }
    const o = crowd(g, m, list.map(() => [M4(new V3, null, .0001)]), !lite); o.userData.list = list; return o; };
  { const p = bent.attributes.position, u = bent.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * .55 + .5, p.getY(i) * .55 + .5); bent.computeVertexNormals(); }
  const cell = (k, s) => { const c = Array.from({length: k * k}, (_, i) => [(i % k + rnd(i, s)) / k, ((i / k | 0) + rnd(i, s + 1)) / k, (rnd(i, s + 2) - .5) * 2, (rnd(i, s + 3) - .5) * 2]); return (x, y) => { let a = 9, b = 9, A = c[0], B = c[0]; const X = x * k | 0, Y = y * k | 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = c[(Y + j + k) % k * k + (X + i + k) % k]; let dx = abs(q[0] - x), dy = abs(q[1] - y); dx = min(dx, 1 - dx); dy = min(dy, 1 - dy); const d = hypot(dx, dy); if (d < a) { b = a; B = A; a = d; A = q; } else if (d < b) { b = d; B = q; } } const t = .5 * (1 - smooth(0, .22 / k, b - a)); return [mix(A[2], B[2], t), mix(A[3], B[3], t)]; }; }, rnd = (i, s) => { const v = sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
  const c1 = cell(9, 1), c2 = cell(23, 7), creased = pixels(lite ? 256 : 512, (u, v) => { const a = c1(u, v), b = c2(u, v), x = a[0] * .42 + b[0] * .26, y = a[1] * .42 + b[1] * .26, l = hypot(x, y, 1); return [127 + 127 * x / l, 127 + 127 * y / l, 127 + 127 / l]; }, false);
  const red = std({color: 0xb5071f, roughness: .34, metalness: .15, normalMap: creased, normalScale: new THREE.Vector2(.85, .85), side: THREE.DoubleSide}); red.onBeforeCompile = s => s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif(!gl_FrontFacing)diffuseColor.rgb=vec3(.86,.8,.77);');
  return [mk(bent, red, lite ? 170 : 330, .7, 2.0), mk(hg, std({color: 0xf0bb52, metalness: .45, roughness: .38, side: THREE.DoubleSide}), lite ? 90 : 180, .6, 1.2)];
})();
let clock = 0, dir = 0;
let _x; const _m = new THREE.Matrix4, _q = new THREE.Quaternion, _e = new THREE.Euler, _p = new V3, _s = new V3;
const pose = () => { for (const o of leaf) o.visible = Z0 + 6 - clock * SPEED < 27;
  tear.value = Z0 + 6 - clock * SPEED; for (const o of plane.children) if (o.material === wrapMat || o.material === goldTear) o.visible = clock < END;
  for (const o of scraps) { o.visible = clock > 0; if (!o.visible) continue; o.userData.list.forEach((q, i) => { const a = clock - q.t; if (a <= 0) { o.setMatrixAt(i, _m.makeScale(0, 0, 0)); return; } const d = (1 - Math.exp(-1.3 * a)) / 1.3, yf = q.p.y + q.v.y * d - q.f * max(0, a - .2) * smooth(0, 1.2, a), land = (q.p.y + 6 - q.h) / q.f, on = yf <= q.h, b = on ? min(a, land) : a; _p.set(q.p.x + q.v.x * d + sin(b * 2.1 + q.r[0]) * .9, max(q.h, yf), q.p.z + q.v.z * d + cos(b * 1.7 + q.r[1]) * .7); const flat = clamp(1 - (yf - q.h) / 1.2); _e.set(mix(q.r[0] + q.w[0] * b, -PI / 2, flat), (q.r[1] + q.w[1] * b) * (1 - flat), q.r[2]); _s.setScalar(q.s * min(1, a * 5)); o.setMatrixAt(i, _m.compose(_p, _q.setFromEuler(_e), _s)); }); o.instanceMatrix.needsUpdate = true; }
  engBows.forEach((b, i) => { const u = b.userData, a = max(0, clock - (Z0 + 4 - u.z) / SPEED), y = max(1.7, u.y - 4.9 * a * a); b.position.set(u.x, y, u.z + min(a, 1) * 2.4); b.rotation.set(-min(a * 1.6, 1.25) + .35, 0, min(a, 1) * (i % 2 ? .5 : -.5)); });
};
pose();

// ---- Take-off: down the runway between the lights, up, and round over the village for as long as she likes ----
const fly = (() => {
  const E = a => [-196 * cos(a), 84 + 6 * sin(a * 2), 28 - 232 * sin(a)], pts = [[0, 0, -40], [0, 0, 5], [0, 0, 60], [0, 0, 112], [0, 6, 158], [-6, 22, 205], [-34, 41, 252], [-92, 60, 280], [-138, 74, 262]]; const LAPS = 3, NL = 28; for (let i = -4; i <= NL * LAPS; i++) if (i > -4) pts.push(E(i / NL * TAU));
  const c = new THREE.CatmullRomCurve3(pts.map(p => new V3(...p)), false, 'centripetal'); c.arcLengthDivisions = 2600; const LEN_ = c.getLength(), one = new THREE.CatmullRomCurve3(Array.from({length: 200}, (_, i) => new V3(...E(i / 200 * TAU))), true).getLength(), s0 = c.getPointAt ? (() => { let lo = 0, hi = .05; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; c.getPointAt(m).z < 5 ? lo = m : hi = m; } return lo * LEN_; })() : 0;
  const S = {t: -1, s: 0, v: 0, roll: 0, on: false, up: 0, M: new THREE.Matrix4(), p: new V3()}, a = new V3, b = new V3, d = new V3, e = new THREE.Euler, q = new THREE.Quaternion, O = new THREE.Matrix4().makeTranslation(0, 0, -5), keep = [];
  const hide = o => { if (o.visible) { keep.push(o); o.visible = false; } };
  const start = air => { S.on = true; S.t = 0; S.s = air ? 420 : 0; S.v = air ? 32 : 0; S.roll = 0; S.up = air ? 1 : 0; finish(); for (const o of plane.children) if (!flyers.includes(o)) hide(o); for (const o of [...scene.children.slice(g0, g1).filter(o => !o.isInstancedMesh), ...scene.children.slice(st0, st1), ...scraps, ...engBows]) hide(o); if (mirror) hide(mirror); for (const o of flyers) o.castShadow = false; for (const o of navs) o.visible = true; flakes.visible = false; };
  const land = () => { if (!S.on) return; S.on = false; for (const o of keep.splice(0)) o.visible = true; for (const o of flyers) o.castShadow = true; for (const o of navs) o.visible = false; plane.matrixAutoUpdate = true; plane.position.set(0, 0, 0); plane.quaternion.identity(); plane.updateMatrixWorld(true); aur.value = 0; flakes.visible = true; pose(); };
  const step = dt => { if (!S.on) return; S.t += dt; const go = smooth(3.2, 6, S.t); S.v += (S.s < 118 ? 3.6 * go : ((S.s > 700 ? 40 : 32) - S.v) * .5) * dt; S.s += S.v * dt; if (S.s + s0 > LEN_ - 60) S.s -= one; const u = (S.s + s0) / LEN_; c.getPointAt(u, S.p); c.getTangentAt(u, a); c.getTangentAt(min(1, u + 14 / LEN_), b);
    const yaw = Math.atan2(a.x, a.z), y2 = Math.atan2(b.x, b.z), turn = Math.atan2(sin(y2 - yaw), cos(y2 - yaw)) / 14; S.up = smooth(118, 330, S.s); const want = S.up * (clamp(turn * -20, -.05, .17) + (still ? 0 : .055 * sin(S.t * .16) + .012 * sin(S.t * .9))); S.roll += (want - S.roll) * (1 - Math.exp(-dt * .9));
    const pitch = Math.asin(clamp(a.y, -1, 1)) + smooth(96, 130, S.s) * smooth(420, 200, S.s) * .05; const rough = still ? 0 : (S.s < 122 ? min(1, S.v / 14) * .014 : .004); q.setFromEuler(e.set(-pitch + rough * sin(S.t * 23) * .12, yaw, S.roll + rough * sin(S.t * 31) * .10, 'YXZ')); S.M.compose(S.p.clone().add(new V3(0, rough * sin(S.t * 47), 0)), q, new V3(1, 1, 1)).multiply(O); plane.matrixAutoUpdate = false; plane.matrix.copy(S.M); plane.matrixWorldNeedsUpdate = true; navs[2].visible = navs[3].visible = S.t % 1.3 < .07;
    aur.value += ((S.s > 150 ? .34 : .10) - aur.value) * (1 - Math.exp(-dt * .35)); };
  return {S, start, land, step, lap: one};
})();

// ---- What the walk needs from this place ----
function floorY(x, z) { return abs(z - STAIR.z) < 1.05 && x > STAIR.x0 && x < STAIR.x2 ? clamp((x - STAIR.x0) / (STAIR.x1 - STAIR.x0)) * STAIR.h : z < ZF + 7 && abs(x) < HW ? mix(.02, .10 + fbm(x * .16, z * .16) * .7 + pow(abs(x) / HW, 4) * 1.8, smooth(ZF + 7, ZF + 1, z)) : .02; }
const inStair = (x, z) => x > STAIR.x0 - .5 && x < STAIR.x2 - .15 && abs(z - STAIR.z) < STAIR.w - .3;
const inside = (x, z) => { if (inStair(x, z)) return true; if (abs(x) > 50 || z < -45 || z > 95 || (abs(z - STAIR.z) < 1.55 && x > STAIR.x0 - .35 && x < -3)) return false; for (const [a, b, q] of solid) if ((x - a) ** 2 + (z - b) ** 2 < q * q) return false; return true; };
let show = -1;
// the room behind the open door: a picture laid at the depth of its far wall, so it shifts as she walks past
const portal = (() => { if (window.__bake) { const o = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 2.15).translate(0, 1.075, .02), new THREE.MeshBasicMaterial({color: new THREE.Color(2.8, 1.35, .48)})); o.applyMatrix4(homeM); scene.add(o); return null; } const m = new THREE.ShaderMaterial({uniforms: {t: {value: null}, eye: {value: new V3()}, k: {value: 1.5}}, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D t;uniform vec3 eye;uniform float k;varying vec3 p;void main(){vec3 d=p-eye;vec3 h=p+d*(3.4/max(.2,-d.z));vec2 u=.5+vec2(h.x,h.y-1.36)/(3.4*2.*1.0);vec3 c=texture2D(t,clamp(u,.002,.998)).rgb;gl_FragColor=vec4(pow(c,vec3(2.2))*k,1.);}'}); const o = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 2.15).translate(0, 1.075, 0), m); o.applyMatrix4(homeM); o.frustumCulled = false; scene.add(o); const inv = homeM.clone().invert(); o.onBeforeRender = (r, s, cam) => m.uniforms.eye.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(inv); return m; })();
const update = dt => {
  const t = T.value, x = -128 + (t * 7 + 150) % 330; train.position.x = x;
  smoke.forEach((s, i) => { const a = (t * .55 + i / 16) % 1; s.position.set(x + 3.6 - a * 15, RAIL + 5.6 + a * 6, VZ - a * 2); s.scale.setScalar(1 + a * 6); s.material.opacity = (1 - a) * min(1, a * 8) * .8; s.visible = !still && abs(x) < 125; });
  let moved = false;
  if (dir > 0) { clock = min(END, clock + dt); pose(); moved = true; if (clock === END) dir = 0; }
  if (show >= 0) { show += still ? dt * .3 : dt; works.visible = true; works.material.uniforms.a.value = show; if (fly.S.on) { _p.set(-1, 0, .30).transformDirection(fly.S.M).setY(0).normalize(); works.rotation.y = Math.atan2(_p.z, -_p.x); _s.set(-119, 58, 65).applyAxisAngle(up, works.rotation.y); works.position.copy(fly.S.p).addScaledVector(_p, 215).sub(_s); works.position.y = fly.S.p.y - 58 + 14; } else { works.position.set(0, 0, 0); works.rotation.y = 0; } }
  return moved; // shadows need redrawing
};
const unwrap = () => { if (clock === 0) dir = 1; }, finish = () => { clock = END; dir = 0; pose(); }, celebrate = () => { show = 0; }, quietSky = () => { show = -1; works.visible = false; }, tier = n => { if (mirror) mirror.visible = n < 1; for (const o of farOnly) o.visible = n < 2; flakes.geometry.setDrawRange(0, (lite ? 1800 : 3600) >> min(n, 2)); };
if (still) { const u = update; }
return {snowN: VIL.snowN, candles, THREE, fly, aur, portal, door, doorN, quietSky, halo, lamps: [...Lm.map(([m]) => new V3(m.elements[12], m.elements[13] + 2.32, m.elements[14])), new V3(-4.0, STAIR.h + 1.7, STAIR.z)], path, scene, moon, update, unwrap, celebrate, tier, finish, groundWet, inside, floorY, flakes, works, STAIR, groundTex, livery, skipBake: [...scraps, train, works, flakes], lod, spawn: (() => { const p = path.getPointAt(.075), q = path.getPointAt(.26); return {x: p.x, z: p.z, yaw: Math.atan2(q.x - p.x, q.z - p.z) + .06, pitch: .03}; })(), kit: {Reflector, V3, part, box, cyl, ball, lathe, heart, bow, fuse, wing, stab, fin, surf, tex, h2, smooth, mix, clamp, RoundedBoxGeometry, mergeGeometries}, ready: () => clock >= 6};
}
