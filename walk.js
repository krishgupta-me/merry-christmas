// Six months of us. The light was path-traced in Blender Cycles (sun, sky, coves, every fairy light, 8 diffuse bounces)
// and arrives as HDR lightmaps, a volume of irradiance probes and HDR reflection panoramas. This file puts it back together and wears the camera.
import * as THREE from 'three';
import {buildOutside} from './outside.js';
import {makeKeepsakes} from './keepsakes.js';
import {bindOpeningSound, openingFailed, openingReady, openingSound, startOpeningSound, toggleOpeningSound} from './opening.js?v=6';

// ---- Your words: change anything between the quotes ----
const NAME = 'Anu';
const ON_THE_PLANE = 'Six months of us';
// pictures: put new files in tex/ and list them here. The first is the one inside the third gift; the rest go on the seats.
const PHOTOS = ['tex/anu.jpg', 'tex/anu4.jpg', 'tex/anu3.jpg', 'tex/anu2.jpg', 'tex/anu8.jpg', 'tex/anu1.jpg', 'tex/anu7.jpg', 'tex/anu5.jpg'];
// the letter by the fire. An empty line starts a new paragraph.
const LETTER = `Anu,

I wanted to give you somewhere to walk into this Christmas, so here is a village, a plane and six small boxes.

Six months went by so quickly. I would do every one of those days again.

There is a seat by the window with your name on it. Come and sit next to me.`;
const SIGNED = 'Krish';
const VINYL_AUDIO = new URL('./audio/our-songs.mp3', import.meta.url).href;
// what the windows look out on, from the front of the cabin to the back
const PLACES_TO_GO = [['paris', 'Paris, one day soon.'], ['venice', 'Venice, just the two of us.'], ['rome', 'Rome, for the food and the long walks.'], ['amsterdam', 'Amsterdam, on two bicycles.'], ['santorini', 'Santorini, for the sunsets.'], ['alps', 'The Alps, one warm blanket between us.']];
// six gifts hidden in the cabin. She can find them in any order; the months always come in order.
const GIFTS = [
  {month: 'July', line: 'One month', keepsake: 'ticket', note: 'Keep this one. It is good for any seat, as long as it is next to mine.'},
  {month: 'August', line: 'Two months', keepsake: 'globe', note: 'One small plane, two seats taken, and nowhere else to be.'},
  {month: 'September', line: 'Three months', keepsake: 'photo', note: 'This is my favourite view from any window.'},
  {month: 'October', line: 'Four months', keepsake: 'locket', note: 'You already have my heart. This is just something to keep it in.'},
  {month: 'November', line: 'Five months', keepsake: 'star', note: 'I made one wish on it. It already came true.'},
  {month: 'December', line: 'Six months', keepsake: 'six', note: 'Half a year of you. I would do every single day again.'}];
const FINALE = ['Happy six months, Anu', '25 June to 25 December', 'With all my love, Krish']; // the last screen; it stays until she chooses


const $ = id => document.getElementById(id), {sin, cos, PI, min, max, abs, exp, hypot} = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const coarse = matchMedia('(pointer:coarse)').matches, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const canvas = $('c'); $('fin1').textContent = FINALE[0]; $('fin2').textContent = FINALE[1]; $('fin3').textContent = FINALE[2];
const renderer = new THREE.WebGLRenderer({canvas, antialias: false, powerPreference: 'high-performance'});
renderer.autoClear = false; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const gl = renderer.getContext(), aniso = renderer.capabilities.getMaxAnisotropy();
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(80, 1, .03, 60); camera.layers.enable(1);

// ---- Loading with real progress ----
let got = 0, need = 1, cabGot = 0, cabNeed = 1, cabin1 = false;
const bar = () => { $('bar').firstChild.style.transform = `scaleX(${min(1, got / need)})`; };
const bytes = async (f, size) => { const r = await fetch(f); if (!r.ok) throw Error(f + ' ' + r.status); const rd = r.body.getReader(), a = []; let n = 0; for (;;) { const {done, value} = await rd.read(); if (done) break; a.push(value); n += value.length; got += value.length; if (cabin1) cabGot += value.length; bar(); } return new Blob(a); };
const bitmap = async b => createImageBitmap(b, {colorSpaceConversion: 'none', premultiplyAlpha: 'none'});
const raw = async b => { const i = await bitmap(b), c = new OffscreenCanvas(i.width, i.height), x = c.getContext('2d', {willReadFrequently: true}); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height); };
const half = THREE.DataUtils.toHalfFloat;
// 8-bit log encoding -> half float
const unlog = (im, lo, hi, y0 = 0, h = im.height) => { const L = new Uint16Array(256); for (let i = 0; i < 256; i++) L[i] = i ? half(exp(mix(lo, hi, i / 255))) : 0; const w = im.width, o = new Uint16Array(w * h * 4), d = im.data, one = half(1); for (let y = 0; y < h; y++) for (let x = 0, s = (y0 + h - 1 - y) * w * 4, t = y * w * 4; x < w; x++, s += 4, t += 4) { o[t] = L[d[s]]; o[t + 1] = L[d[s + 1]]; o[t + 2] = L[d[s + 2]]; o[t + 3] = one; } return o; };
const b64 = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };

// files are fetched once and shared by both places
const files = {}, fetchAll = l => Promise.all(l.map(async f => files[f] ||= await bytes(f)));
let recipe = null; const layout = async () => recipe ||= await (await fetch('layout.json')).json();
const pics = {}, picture = async (f, srgb) => { if (pics[f]) return pics[f]; const t = pics[f] = new THREE.Texture(await createImageBitmap(files['tex/' + f], {imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none'})); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = min(aniso, coarse ? 4 : 12); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; };
const picturesFor = async mats => { for (const m of mats) { if (m.map) await picture(m.map, true); if (m.glowmap) await picture(m.glowmap, true); if (m.normal) await picture(m.normal, false); if (m.rmap) await picture(m.rmap, false); } };
// what lets light through: colour of the light that comes out the other side, and how much
const SSS = {wax: [1, .52, .20, .9], drape: [.9, .05, .03, .55], curtain: [.75, .50, .32, .5], shade: [1, .7, .4, .8], card: [1, .82, .58, .5], paper: [.8, .5, .35, .10], needle: [.30, .62, .10, .45], berry: [1, .05, .03, .5], velvet: [.7, .02, .03, .25], ribbon: [.8, .3, .1, .2], cloth: [1, .8, .6, .25], knit: [1, .8, .6, .3], stocking: [.8, .03, .03, .12], leather: [1, .55, .35, .10], quilt: [1, .6, .4, .10], chair: [.2, .5, .25, .15]};
const slideshow = m => { const prev = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { prev.call(m, s, r); s.uniforms.show = {value: world.show}; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRow;varying vec2 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRow=row;vU=uv;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vRow;varying vec2 vU;uniform sampler2D show;uniform float uT;
vec3 snap(float k,vec2 u){k=mod(floor(k+.5),8.);vec2 c=vec2(mod(k,4.),1.-floor(k/4.));vec2 q=(c+clamp(u,.006,.994))/vec2(4.,2.);return texture2D(show,q).rgb;}`).replace('#include <emissivemap_fragment>', `{float vRow=floor(vRow+.5);vec2 q=vU;float sd=step(.5,q.x);vec2 u=vec2(fract(q.x*2.),q.y);float t=uT/9.+vRow*.37+sd*.5,k=floor(t),f=smoothstep(.86,1.,fract(t));float b=floor(mod(vRow*3.+7.,8.))+sd*4.;vec2 z=(u-.5)*(.985-.03*fract(t))+.5;vec3 c=mix(snap(k+b,z),snap(k+1.+b,u),f);float gap=smoothstep(.010,.014,min(u.x,1.-u.x));totalEmissiveRadiance=c*gap*emissive;}`); }; const key = m.customProgramCacheKey; m.customProgramCacheKey = () => key.call(m) + 'show'; return m; };
const surface = name => { // a plain material from its recipe; each place adds its own light
  const q = recipe.mats[name], rep = q.rep || 1, use = f => { if (rep === 1) return pics[f]; const k = f + rep; if (!pics[k]) { pics[k] = pics[f].clone(); pics[k].repeat.set(rep, rep); pics[k].needsUpdate = true; } return pics[k]; };
  const m = new THREE.MeshStandardMaterial({color: new THREE.Color(...q.color.map((v, i) => name === 'wood' ? v * [.40, .45, .50][i] : /^needle/.test(name) ? v * .7 : v)), roughness: max(.08, q.rough), metalness: q.metal, side: THREE.DoubleSide});
  if (q.rmap) { const k = q.rmap + q.rrep; if (!pics[k]) { pics[k] = pics[q.rmap].clone(); pics[k].repeat.set(q.rrep, q.rrep); pics[k].needsUpdate = true; } m.roughnessMap = pics[k]; m.roughness = q.rmul; m.userData.rmul = q.rmul / max(.08, q.rough); }
  m.userData.fz = /^(chair|velvet|stocking)/.test(name); m.userData.hem = name === 'curtain'; m.userData.sss = SSS[Object.keys(SSS).find(k => name.startsWith(k))]; if (q.map) m.map = use(q.map); if (q.normal) { m.normalMap = use(q.normal); m.normalScale.setScalar(q.nscale ?? 1); }
  if (q.glowmap) { m.emissive.set(1, 1, 1); m.emissiveIntensity = q.glow; m.emissiveMap = pics[q.glowmap]; } else if (q.emit) m.emissive.setRGB(...q.emit); return m; };
const unpack = g => g.map(q => { const b = new THREE.BufferGeometry(), A = (n, a, s, norm) => b.setAttribute(n, new THREE.BufferAttribute(a, s, norm)); const P = new Uint16Array(b64(q.p)), v = new Float32Array(P.length); for (let i = 0; i < P.length; i++) v[i] = q.o[i % 3] + P[i] / 65535 * q.s[i % 3]; A('position', v, 3); A('normal', new Int16Array(b64(q.n)), 3, true); const uq = new Uint16Array(b64(q.u)), u = new Float32Array(uq.length); for (let i = 0; i < u.length; i++) u[i] = q.uo[i % 2] + uq[i] / 65535 * q.us[i % 2]; A('uv', u, 2); if (q.v) A('vi', new Float32Array(new Uint16Array(b64(q.v))), 1); if (q.l) A('l', new Uint16Array(b64(q.l)), 2, true); if (q.a) A('ao', new Uint8Array(b64(q.a)), 1, true); b.setIndex(new THREE.BufferAttribute(new Uint32Array(b64(q.i)), 1)); b.computeBoundingSphere(); return {b, mat: q.m, e: q.e}; });
const props = {}, unpackProps = async () => { if (!props.tree) for (const [k, g] of Object.entries(JSON.parse(await files['props.json'].text()))) props[k] = unpack(g); };
// mean light in the air at each probe, for the haze pass
const airOf = (im, range, [x, y, z]) => { const L = new Float32Array(256); for (let i = 1; i < 256; i++) L[i] = exp(mix(...range, i / 255)); const n = x * y * z, o = new Uint16Array(n * 4), w = im.width, h = im.height; for (let i = 0; i < n; i++) { let a = 0, b = 0, c = 0; for (let f = 0; f < 6; f++) { const k = i + f * n, s = ((h - 1 - (k / w | 0)) * w + k % w) * 4; a += L[im.data[s]]; b += L[im.data[s + 1]]; c += L[im.data[s + 2]]; } o[i * 4] = half(a / 6); o[i * 4 + 1] = half(b / 6); o[i * 4 + 2] = half(c / 6); o[i * 4 + 3] = half(1); } const t = new THREE.Data3DTexture(o, x, y, z); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };

const T = {value: 0}, bakedLight = () => ({probe: {value: null}, pLo: {value: new THREE.Vector3}, pSz: {value: new THREE.Vector3}, pN: {value: new THREE.Vector3}, lmA: {value: null}, lmB: {value: null}, nv: {value: 1}, flick: {value: 0}, dyn: {value: 0}, wicks: {value: Array.from({length: 8}, () => new THREE.Vector3(0, -9, 0))}}), CAB = bakedLight(), HOME = bakedLight(), U = CAB;
const GLSL_PROBE = `
uniform highp sampler3D probe;uniform vec3 pLo,pSz,pN;varying vec3 vWP;
vec3 face(vec3 g,float k){return texture(probe,vec3((g.xy+.5)/pN.xy,(g.z+.5+k*pN.z)/(pN.z*6.))).rgb;}
vec3 cube(vec3 p,vec3 n){vec3 g=clamp((p-pLo)/pSz,0.,1.)*(pN-1.),q=n*n;return q.x*face(g,n.x>0.?0.:1.)+q.y*face(g,n.y>0.?2.:3.)+q.z*face(g,n.z>0.?4.:5.);}`;
// kind: 'a' lightmap (cabin shell, sun included), 'b' light per seat vertex, 'p' probes with baked self-shadowing. b and p take the sun live, with shadows.
const light = (m, kind, linen, U = CAB) => {
  const ss = m.userData.sss, wax = ss && ss[3] === .9, shd = ss && ss[3] === .8 && U === HOME, fz = m.userData.fz, hem = m.userData.hem; m.customProgramCacheKey = () => kind + (linen ? 'c' : '') + (ss ? wax ? 'w' : 's' : '') + (shd ? 'L' : '') + (fz ? 'z' : '') + (hem ? 'h' : ''); m.onBeforeCompile = s => { if (ss) s.uniforms.sss = {value: new THREE.Vector4(...ss)}; Object.assign(s.uniforms, {dyn: U.dyn, wicks: U.wicks});
    Object.assign(s.uniforms, {probe: U.probe, pLo: U.pLo, pSz: U.pSz, pN: U.pN, lm: kind === 'a' ? U.lmA : U.lmB, uT: T, nv: U.nv, flick: U.flick});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;varying vec2 vL;varying float vA;${{p: 'attribute float ao;', a: 'attribute vec2 l;', b: 'attribute float vi,row;varying vec3 vG;uniform highp sampler2D lm;uniform float nv;'}[kind]}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n#ifdef USE_INSTANCING\nvWP=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;\n#else\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;\n#endif\nvA=1.;vL=vec2(0.);${kind === 'p' ? 'vA=ao;' : kind === 'b' ? 'int id=int(row*nv+vi+.5);vG=texelFetch(lm,ivec2(id%2048,id/2048),0).rgb;' : 'vL=l;'}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vL;varying float vA;uniform sampler2D lm;uniform float flick,dyn;' + (ss ? 'uniform vec4 sss;' : '') + (wax ? 'uniform vec3 wicks[8];' : '') + (kind === 'b' ? 'varying vec3 vG;' : '') + GLSL_PROBE)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>' + (kind === 'a' ? '\nvec3 fN=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));if(dot(fN,vViewPosition)<0.)fN=-fN;if(dot(normal,fN)<.45){normal=fN;nonPerturbedNormal=fN;}' : ''))
      .replace('#include <lights_fragment_maps>', `
      vec3 wn=inverseTransformDirection(normal,viewMatrix),wg=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
      ${kind === 'p' ? 'vec3 gi=cube(vWP+wg*.03,wn)*vA;' : `vec3 gi=${kind === 'b' ? (linen ? 'cube(vWP+wg*.05,wg)*.8' : 'mix(vG,cube(vWP+wg*.05,wg)*.80,.46)') : 'vL.x<.0004?cube(vWP+wg*.05,wg)*.75:max(texture2D(lm,vL).rgb,cube(vWP+wg*.05,wg)*(vWP.y>1.5&&wg.y<-.2?.88:.42))'};gi*=clamp((cube(vWP+wg*.06,wn)+.004)/(cube(vWP+wg*.06,wg)+.004),.3,2.4);`}
      ${kind === 'b' ? '{float a=max(gi.r,max(gi.g,gi.b)),i=min(gi.r,min(gi.g,gi.b)),q=(a-i)/(a+1e-4);gi=mix(gi,vec3(dot(gi,vec3(.3,.6,.1)))*vec3(1.12,.99,.82),smoothstep(.40,.78,q)*.72);}' : ''}
      gi*=1.+flick*exp(-.55*distance(vWP,vec3(0.,.5,-2.1)));
      ${ss ? 'vec3 thru=cube(vWP-wg*.05,-wn);gi=mix(gi,max(gi,.5*(gi+thru)),sss.w*.5)+thru*sss.rgb*sss.w*.35;' : ''}${wax ? 'for(int i=0;i<8;i++){vec3 d=vWP-wicks[i];float r=length(d*vec3(1.,.55,1.));gi+=vec3(5.5,2.1,.55)*exp(-r*26.);}' : ''}${hem ? 'gi=mix(min(gi,cube(vec3(vWP.x,.35,-9.9),vec3(0.,0.,1.))*.5),gi,smoothstep(.08,.30,vWP.y));' : ''}
      #include <lights_fragment_maps>
      float lg=dot(gi,vec3(.3,.6,.1)),le=dot(iblIrradiance,vec3(.3,.6,.1))/PI;
      ${shd ? '{float pa=atan(vWP.z-1.18,vWP.x-2.34);totalEmissiveRadiance*=vec3(1.,.84,.60)*(.58+.42*pow(abs(sin(pa*30.)),.7))*(.93+.07*sin(vWP.y*1900.));}totalEmissiveRadiance*=mix(.16,1.15,exp(-pow((vWP.y-1.145)/.060,2.)))*(.45+.55*pow(abs(dot(normal,normalize(vViewPosition))),1.5));' : ''}${fz ? 'gi+=gi*2.2*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);' : ''}
      radiance*=clamp(lg/(le+.02),${kind === 'p' ? '.42' : '.05'},1.6);iblIrradiance=vec3(0.);irradiance=gi*PI;`).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + (kind === 'a' ? 'if(vL.x>=.0004)reflectedLight.directDiffuse*=dyn;' : '') + (hem ? 'reflectedLight.indirectSpecular*=.2;' : '') + (ss ? `\n#if NUM_DIR_LIGHTS>0\n{float bk=max(0.,-dot(normal,directionalLights[0].direction));reflectedLight.directDiffuse+=directLight.color*bk*sss.rgb*sss.w*diffuseColor.rgb*RECIPROCAL_PI*.8${hem ? '*smoothstep(.08,.35,vWP.y)' : ''};}\n#endif` : ''));
  }; return m;
};

// ---- The hangar takes the same light treatment: a probe volume, plus a light map for everything you walk on ----
const O = {probe: {value: null}, pLo: {value: new THREE.Vector3}, pSz: {value: new THREE.Vector3}, pN: {value: new THREE.Vector3}, gm: {value: null}, sn: {value: null}, gr: {value: new THREE.Vector4}, lamps: {value: Array.from({length: 17}, () => new THREE.Vector3(0, -99, 0))}};
const seen = new WeakSet(), giOut = (m, ground) => {
  if (seen.has(m) || !m.isMeshStandardMaterial) return m; seen.add(m); const prev = m.onBeforeCompile, ao = m.userData.ao, cold = m.userData.snow, key = (cold ? 'C' : '') + (ground ? 'G' + ground : ao ? 'A' : 'o') + prev.toString(); m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (s, rr) => { prev.call(m, s, rr); Object.assign(s.uniforms, {probe: O.probe, pLo: O.pLo, pSz: O.pSz, pN: O.pN, gm: O.gm, sn: O.sn, gr: O.gr, lamps: O.lamps});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;${ao ? 'attribute float ao;varying float vA;' : ''}`).replace('#include <project_vertex>', (ao ? '#include <project_vertex>\nvA=ao;' : '#include <project_vertex>') + '\n#ifdef USE_INSTANCING\nvWP=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;\n#else\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D gm,sn;uniform vec4 gr;uniform vec3 lamps[17];' + (ao ? 'varying float vA;' : '') + GLSL_PROBE).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (ground ? `
{float sm=smoothstep(.34,.56,min(diffuseColor.r,diffuseColor.b));if(sm>0.){vec2 p=vWP.xz;vec3 a=texture2D(sn,p*.19).xyz*2.-1.,b=texture2D(sn,mat2(.8,.6,-.6,.8)*p*.071+.37).xyz*2.-1.,c=texture2D(sn,mat2(.28,-.96,.96,.28)*p*.53+.11).xyz*2.-1.;vec2 k=(a.xy*.75+b.xy*.9+c.xy*.45)*sm*mix(1.,.35,smoothstep(14.,70.,distance(vWP,cameraPosition)));normal=normalize(normal+(viewMatrix*vec4(k.x,0.,-k.y,0.)).xyz);}}` : '')).replace('#include <lights_fragment_maps>', `
      vec3 wn=inverseTransformDirection(normal,viewMatrix),wg=inverseTransformDirection(nonPerturbedNormal,viewMatrix);vec3 gi=cube(vWP+wg*.5,wn)${ao ? '*vA' : ''};
      float far=smoothstep(0.,14.,max(max(abs(vWP.x-pLo.x-pSz.x*.5)-pSz.x*.5,abs(vWP.z-pLo.z-pSz.z*.5)-pSz.z*.5),0.));gi=mix(gi,vec3(.016,.030,.072)*(.6+.4*wn.y),far);
      ${ground ? 'float cd=0.;vec2 g=(vWP.xz-gr.xy)/gr.zw;float e=smoothstep(0.,.05,min(min(g.x,1.-g.x),min(g.y,1.-g.y)));if(e>0.){vec4 Q=texture2D(gm,g);vec3 q=Q.rgb*clamp((cube(vWP+wg*.5,wn)+.01)/(cube(vWP+wg*.5,wg)+.01),.4,2.);gi=mix(gi,q,e*' + (ground === 2 ? '0.' : '1.') + ');cd=Q.a*e;}float lu=dot(gi,vec3(.3,.6,.1));gi=mix(vec3(lu)*vec3(.72,.95,1.42),gi,.32)*.54+cd*vec3(2.6,1.12,.30);' : cold ? 'float lu=dot(gi,vec3(.3,.6,.1));gi=mix(vec3(lu)*vec3(.80,.96,1.30),gi,.40);' : ''}
      #include <lights_fragment_maps>
      float lg=dot(gi,vec3(.3,.6,.1)),le=dot(iblIrradiance,vec3(.3,.6,.1))/PI;radiance*=clamp(lg/(le+.02),.25,1.5);iblIrradiance=vec3(0.);irradiance=gi*PI;
      ${ground || ao ? `if(far<1.){vec3 lc=vec3(0.);for(int i=0;i<17;i++){vec3 l=lamps[i]-vWP;float d2=dot(l,l);if(d2<90.){float d=sqrt(d2),c=max(0.,dot(normalize(mix(wg,wn,.35)),l)/d);${ao ? 'c=c*.7+.22;' : 'c*=mix(1.,smoothstep(.10,.55,length(l.xz)),.75);'}lc+=c/(d2+.35)*smoothstep(90.,30.,d2);}}irradiance+=lc*vec3(1.,.50,.19)*9.5;}` : ''}
      ${ground ? 'float sd=distance(vWP,cameraPosition);if(min(diffuseColor.r,diffuseColor.b)>.5&&sd<16.){vec2 sc=floor(vWP.xz*85.);float sh=fract(sin(dot(sc,vec2(127.1,311.7)))*43758.5453);vec3 sv=normalize(cameraPosition-vWP);vec2 sf=fract(vWP.xz*85.)-.5;float sg=step(.992,sh)*smoothstep(.45,.12,length(sf))*pow(max(0.,sin(sh*9173.+dot(sv,vec3(31.,17.,43.)))),30.);reflectedLight.directSpecular+=gi*sg*9.*smoothstep(16.,4.,sd);}' : ''}`); };
  return m; };
let out = null, groundPics = null, outAir = null;
async function loadOut() {
  const L = await (await fetch('out.json')).json(); await layout(); need = Object.values(L.files).reduce((a, b) => a + b, 0); got = 0; await fetchAll(Object.keys(L.files)); const f = files;
  const [pr, gm, en] = await Promise.all([raw(f['out_probes.png']), raw(f['out_ground.webp']), raw(f['out_env.webp'])]);
  const htex = (d, w, h) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  { const [x, y, z] = L.G, t = new THREE.Data3DTexture(unlog(pr, ...L.range), x, y, z * 6); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; O.probe.value = t; O.pLo.value.fromArray(L.lo); O.pSz.value.fromArray(L.size); O.pN.value.set(x, y, z); outAir = airOf(pr, L.range, L.G); }
  groundPics = {col: await bitmap(f['out_tarmac.webp']), wet: await bitmap(f['out_wet.webp']), snow: await bitmap(f['tex/snow_n.webp'])};
  O.gm.value = htex(unlog(gm, ...L.range), gm.width, gm.height); O.gr.value.fromArray(L.rect);
  const e = htex(unlog(en, ...L.range), en.width, en.height); e.mapping = THREE.EquirectangularReflectionMapping; const env = new THREE.PMREMGenerator(renderer).fromEquirectangular(e).texture;
  await makeOut(); out.scene.environment = env; O.sn.value = out.snowN;
  // each candle warms the snow around it
  { const t = O.gm.value, d = t.image.data, w = t.image.width, h = t.image.height, [x0, z0, sx, sz] = L.rect, fh = THREE.DataUtils.fromHalfFloat; for (let i = 3; i < d.length; i += 4) d[i] = 0; for (const c of out.candles) { const cx = (c.x - x0) / sx * w, cz = (c.z - z0) / sz * h, n = 26; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const X = cx + i | 0, Y = cz + j | 0; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const dx = (X + .5 - cx) * sx / w, dz = (Y + .5 - cz) * sz / h, r2 = dx * dx + dz * dz, k = .20 * .16 / Math.pow(r2 + .045, 1.25) * max(0, 1 - r2 / 5.8), q = (Y * w + X) * 4; d[q + 3] = half(fh(d[q + 3]) + k); } } t.needsUpdate = true; }
}
const makeOut = async () => {
  await layout(); if (!files['props.json']) await fetchAll(['props.json', ...recipe.propTex.map(f => 'tex/' + f)]);
  await unpackProps(); await picturesFor([...new Set(Object.values(props).flat().map(q => q.mat))].map(n => recipe.mats[n]));
  const pm = {}; out = buildOutside({lite: coarse || innerWidth < 600, still, T, gi: giOut, ON_THE_PLANE, ground: groundPics, props, propMat: n => { if (!pm[n]) { pm[n] = surface(n); pm[n].userData.ao = 1; if (n === 'bulb') pm[n].emissive.multiplyScalar(.45); } return pm[n]; }});
  if (out.portal) { const t = await new THREE.TextureLoader().loadAsync('tex/inside.jpg').catch(() => null); if (t) { t.colorSpace = THREE.NoColorSpace; out.portal.uniforms.t.value = t; } }
  out.lamps.forEach((v, i) => O.lamps.value[i]?.copy(v)); out.scene.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) giOut(m, o.userData.ground); });
};

const world = {gifts: [], ready: false, air: null};
async function load() {
  const L = await layout(); cabin1 = true; cabGot = 0; cabNeed = Object.entries(L.files).reduce((a, [k, b]) => a + (files[k] ? 0 : b), 1); if (!out) { need = Object.values(L.files).reduce((a, b) => a + b, 0); got = 0; }
  await fetchAll(Object.keys(L.files)); const file = files, [la, lb, pr, en, geoText] = await Promise.all([raw(file['light_shell.webp']), raw(file['seats.png']), raw(file['probes.png']), raw(file['env.webp']), file['geo.json'].text()]);
  const htex = (d, w, h) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  U.lmA.value = htex(unlog(la, ...L.range), la.width, la.height); U.lmB.value = htex(unlog(lb, ...L.range), lb.width, lb.height); U.lmB.value.minFilter = U.lmB.value.magFilter = THREE.NearestFilter; U.nv.value = L.nv;
  { const [x, y, z] = L.G, d = unlog(pr, ...L.range), t = new THREE.Data3DTexture(d, x, y, z * 6); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.probe.value = t; world.air = airOf(pr, L.range, L.G); U.pLo.value.fromArray(L.lo); U.pSz.value.fromArray(L.size); U.pN.value.set(x, y, z); }
  const pm = new THREE.PMREMGenerator(renderer), eh = en.height / 6, envs = []; for (let i = 0; i < 6; i++) { const t = htex(unlog(en, ...L.range, i * eh, eh), en.width, eh); t.mapping = THREE.EquirectangularReflectionMapping; envs.push(pm.fromEquirectangular(t).texture); if (i === 3) world.pano = t; else t.dispose(); }
  world.day = {lmA: U.lmA.value, lmB: U.lmB.value, probe: U.probe.value, air: world.air, envs, pano: world.pano};
  await picturesFor(Object.values(L.mats)); await unpackProps();
  world.show = await new THREE.TextureLoader().loadAsync('tex/show.jpg'); world.show.colorSpace = THREE.SRGBColorSpace; world.show.anisotropy = 8; world.show.generateMipmaps = false; world.show.minFilter = THREE.LinearFilter;
  const prints = [], extra = PHOTOS.length > 1 ? PHOTOS.slice(1) : L.photos.map(f => 'tex/' + f); for (const f of [PHOTOS[0], ...extra]) { const t = await new THREE.TextureLoader().loadAsync(f); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; prints.push(t); }
  const cache = {}, make = (name, kind, e, over) => {
    const key = name + kind + e + (over ?? ''); if (cache[key]) return cache[key];
    if (name === 'view') { const q = L.mats.view; return cache[key] = new THREE.MeshBasicMaterial({map: pics[q.glowmap], color: new THREE.Color(q.glow * .30, q.glow * .27, q.glow * .25), side: THREE.DoubleSide}); }
    const m = surface(name); m.envMap = envs[e]; if (name === 'photo_front' && over !== undefined) { m.map = prints[1 + over % (prints.length - 1)]; m.color.set(1, 1, 1); }
    if (kind === 'b' && /leather|quilt|plastic|cream|cloth/.test(name)) { m.roughness = min(1, max(m.roughness, .6 * (m.userData.rmul || 1))); m.envMapIntensity = .44; }
    light(m, kind, name === 'cloth'); if (name === 'screen') { m.emissiveMap = null; m.emissive.setRGB(1.25, 1.22, 1.18); m.emissiveIntensity = 1; slideshow(m); } (world.mats ||= []).push([m, e]); return cache[key] = m;
  };
  const envOf = (x, z) => (x > 0 ? 1 : 0) + (z > -2.2 ? 0 : z > -5.6 ? 2 : 4);
  const parts = {...props}; for (const [k, g] of Object.entries(JSON.parse(geoText))) parts[k] = unpack(g);
  for (const q of parts.shell) { if (q.mat === 'curtain') { const I = q.b.index.array, z = q.b.attributes.position, k = []; for (let i = 0; i < I.length; i += 3) if (!(z.getZ(I[i]) > -9.2 && z.getZ(I[i]) < -8.9)) k.push(I[i], I[i + 1], I[i + 2]); q.b.setIndex(k); } if (q.mat === 'curtain') q.b.setAttribute('ao', new THREE.Float32BufferAttribute(new Float32Array(q.b.attributes.position.count).fill(.8), 1)); const o = new THREE.Mesh(q.b, make(q.mat, q.mat === 'curtain' ? 'p' : 'a', q.e)); o.castShadow = o.receiveShadow = true; scene.add(o); }
  await panes(L);
  // instances, grouped by reflection zone so each group can be culled
  const groups = {}, C = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1), Ci = C.clone().invert(); let seat = 0, photo = 0;
  for (const [n, m] of L.put) { if (n === 'card') continue; const M = new THREE.Matrix4().set(...m.flat()).premultiply(C).multiply(Ci), x = M.elements[12], z = M.elements[14], e = envOf(x, z), solo = n === 'photo' ? photo++ : undefined, k = n + '|' + e + '|' + (solo ?? ''); (groups[k] ||= {n, e, solo, list: []}).list.push([M, n === 'seat' ? seat++ : 0]); }
  for (const {n, e, solo, list} of Object.values(groups)) for (const q of parts[n]) {
    const kind = n === 'seat' ? 'b' : 'p', b = q.b.clone(); if (n === 'seat') { b.setAttribute('row', new THREE.InstancedBufferAttribute(new Float32Array(list.map(s => s[1])), 1)); }
    const o = new THREE.InstancedMesh(b, make(q.mat, kind, e, solo), list.length); list.forEach((s, i) => o.setMatrixAt(i, s[0])); o.computeBoundingSphere(); o.castShadow = o.receiveShadow = true; scene.add(o);
  }
  // the sun, live, with one very large shadow map drawn once
  { const sun = new THREE.DirectionalLight(new THREE.Color(1, .74, .48), 62), d = new THREE.Vector3(-1, -.44, .62).normalize(); sun.target.position.set(0, 1.1, -3.9); sun.position.copy(sun.target.position).addScaledVector(d, -12); sun.castShadow = true; sun.shadow.mapSize.setScalar(coarse ? 2048 : 4096); Object.assign(sun.shadow.camera, {left: -7, right: 7, top: 3.2, bottom: -3.2, near: 1, far: 24}); sun.shadow.bias = -.0004; sun.shadow.normalBias = .012; sun.shadow.radius = 3; scene.add(sun, sun.target); world.sun = sun; }
  // moulded window surrounds and slim rails, laid over the joints in the wall panels
  { const WX = [[.60, 3.215], [.66, 3.228], [.72, 3.238], [.84, 3.254], [.96, 3.261], [1.02, 3.262], [1.08, 3.260], [1.14, 3.256], [1.20, 3.250], [1.26, 3.242], [1.38, 3.215], [1.44, 3.194], [1.50, 3.169], [1.56, 3.138]], wall = y => { for (let i = 1; i < WX.length; i++) if (y <= WX[i][0]) return mix(WX[i - 1][1], WX[i][1], (y - WX[i - 1][0]) / (WX[i][0] - WX[i - 1][0])); return 3.13; };
    const {surf, mergeGeometries} = out.kit, prof = [[.119, .160, .052], [.122, .163, .020], [.130, .171, -.003], [.142, .184, -.0105], [.156, .200, -.0105], [.168, .212, -.005], [.176, .220, .001], [.188, .244, .004]], rings = [], rails = []; for (const s of [1, -1]) { for (const w of L.winy) rings.push(surf(60, 12, (u, v) => { const a = u * 2 * PI, c = cos(a), q = sin(a), r = (abs(c) ** 2.9 + abs(q) ** 2.9) ** (-1 / 2.9), k = v * (prof.length - 1), i = min(prof.length - 2, k | 0), f = k - i, p = prof[i].map((g, n) => mix(g, prof[i + 1][n], f)), y = 1.145 + q * r * p[1]; return [s * (wall(y) + p[2]), y, -w + c * r * p[0]]; }, undefined, false)); for (const [y, h] of [[1.512, .017], [.712, .013]]) rails.push(surf(2, 10, (u, v) => { const a = (v - .5) * PI, yy = y + sin(a) * h; return [s * (wall(yy) + .002 - cos(a) * .010), yy, mix(-8.9, 1.2, u)]; }, undefined, false)); }
    for (const [l, m] of [[rings, new THREE.MeshStandardMaterial({color: 0xe9e5dd, roughness: .5, side: THREE.DoubleSide})], [rails, new THREE.MeshStandardMaterial({color: 0xd8c7a6, roughness: .32, metalness: .55, side: THREE.DoubleSide})]]) for (const s of [0, 1]) { const g = mergeGeometries(l.filter((_, i) => (i < l.length / 2) === !s)); g.setAttribute('ao', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(.92), 1)); const n = m.clone(); n.envMap = envs[s ? 2 : 3]; (world.mats ||= []).push([n, s ? 2 : 3]); n.envMapIntensity = .7; const o = new THREE.Mesh(g, light(n, 'p')); o.castShadow = false; o.receiveShadow = true; scene.add(o); } }
  // two tied-back curtains at the way in: real folds, gathered by a gold cord
  { const {surf, mergeGeometries} = out.kit, cl = [], tie = []; for (const s of [1, -1]) { const cx = s > 0 ? 1.235 : -1.765, pinch = y => { const d = (y - 1.02) / .55; return 1 - .52 * exp(-d * d * 2.2); }; cl.push(surf(150, 44, (u, v) => { const y = mix(2.04, .02, v), k = pinch(y), a = u * 2 * PI, fold = sin(u * 2 * PI * 9 + .6 * sin(y * 3)) * .012 * (.7 + .5 * k); return [cx + cos(a) * (.105 + fold) * k + .012 * (1 - k) * -s, y, -9.02 + sin(a) * (.050 + fold) * (.55 + .45 * k)]; }, (u, v) => [u * 3, v * 5], true)); tie.push(surf(40, 10, (u, v) => { const a = u * 2 * PI, b = v * 2 * PI; return [cx - .006 * s + cos(a) * (.060 + .008 * cos(b)), 1.02 + .013 * sin(b) - .02 * cos(a) * s, -9.02 + sin(a) * (.040 + .008 * cos(b))]; })); }
    for (const [l, m] of [[cl, new THREE.MeshStandardMaterial({color: 0x9a7d62, roughness: .95, side: THREE.DoubleSide, normalMap: pics['fabric_n.png'], normalScale: new THREE.Vector2(.35, .35)})], [tie, new THREE.MeshStandardMaterial({color: 0xd9a441, metalness: .9, roughness: .35, side: THREE.DoubleSide})]]) { const g = mergeGeometries(l), P = g.attributes.position, A = new Float32Array(P.count); for (let i = 0; i < P.count; i++) { const cx = P.getX(i) > 0 ? 1.235 : -1.765; A[i] = clamp(.42 + 5.5 * (hypot((P.getX(i) - cx) * .5, P.getZ(i) + 9.02) - .035) + .25, .35, 1); } g.setAttribute('ao', new THREE.Float32BufferAttribute(A, 1)); m.envMap = envs[4]; m.envMapIntensity = .5; world.mats.push([m, 4]); const o = new THREE.Mesh(g, light(m, 'p')); o.castShadow = o.receiveShadow = true; scene.add(o); } }
  // six small boxes, hidden; what is inside is built by keepsakes.js
  { const ones = o => o.traverse(q => { if (q.isMesh && !q.geometry.attributes.ao) q.geometry.setAttribute('ao', new THREE.Float32BufferAttribute(new Float32Array(q.geometry.attributes.position.count).fill(1), 1)); });
    const lit = new WeakSet(), ready = (o, e) => { ones(o); o.traverse(q => { if (q.isMesh) { q.castShadow = q.receiveShadow = true; if (q.material.isMeshStandardMaterial && !lit.has(q.material)) { lit.add(q.material); q.material.envMap = envs[e]; world.mats.push([q.material, e]); light(q.material, 'p'); } } }); return o; };
    const K = makeKeepsakes(THREE, out.kit, {NAME, photo: prints[0], paperNormal: pics['paper_n.png'], satinNormal: pics['satin_n.png'], pano: () => world.paneU?.pano.value || world.pano}); world.K = K;
    const spots = [[-.74, 0, -8.20, .5, 'Look on the floor by the tree, at the very front.'], [-2.70, .527, -5.56, .3, 'Someone saved a window seat, on the shaded side near the front.'], [.30, .527, -3.55, -.25, 'Try the middle seats, halfway down.'], [2.30, 0, .62, .6, 'Walk all the way to the back and look behind the last row.'], [-1.80, 0, -9.82, -.4, 'Go through the front doorway on the other aisle.'], [2.70, .527, -2.56, .35, 'It is sitting in the sun, by a window, toward the back.']];
    world.gifts = spots.map(([x, y, z, a, hint]) => { const b = K.box(); ready(b.group, envOf(x, z)); b.group.position.set(x, y, z); b.group.rotation.y = a; scene.add(b.group); return {...b, home: b.group.position.clone(), a, hint, p: new THREE.Vector3(x, y + .1, z), found: false}; });
    world.keep = GIFTS.map(g => { const k = K[g.keepsake](g); ready(k.group, 5); k.group.visible = false; scene.add(k.group); return k; });
    world.key = new THREE.PointLight(0xffe2bd, 0, 3, 2); scene.add(world.key); scene.traverse(o => { if (o.isLight) o.layers.enableAll(); });
    const hg = K.heartLow; ones(new THREE.Mesh(hg)); const red = light(new THREE.MeshStandardMaterial({color: 0xa80f22, metalness: .3, roughness: .24, envMap: envs[3]}), 'p'), gold = light(new THREE.MeshStandardMaterial({color: 0xe2ac4a, metalness: 1, roughness: .2, envMap: envs[3]}), 'p');
    const n = 220, o = new THREE.InstancedMesh(hg, red, n), o2 = new THREE.InstancedMesh(hg, gold, n), G = new THREE.Object3D(), q = Array.from({length: n * 2}, () => [Math.random() * 5.6 - 2.8, -Math.random() * 9 + .6, Math.random() * 9, .16 + Math.random() * .16, Math.random() * 6.3, .010 + Math.random() * .013]); for (const x of [o, o2]) { x.frustumCulled = false; x.visible = false; scene.add(x); }
    world.hideRain = () => { o.visible = o2.visible = false; }; world.rain = a => [o, o2].forEach((x, j) => { x.visible = true; for (let i = 0; i < n; i++) { const [px, pz, d, v, w, s] = q[i + j * n], b = a - d, y = b < 0 ? 9 : 2.2 - (b * v) % 2.25; G.position.set(px + sin(b * .9 + w) * .12, y, pz + cos(b * .7 + w) * .1); G.rotation.set(b * .8 + w, b * 1.1, w); G.scale.setScalar(b < 0 ? 0 : s * clamp((G.position.distanceTo(camera.position) - .55) * 3)); G.updateMatrix(); x.setMatrixAt(i, G.matrix); } x.instanceMatrix.needsUpdate = true; }); }
  for (const x of [-1.6, 1.6]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .16), new THREE.MeshBasicMaterial({color: new THREE.Color(.10, .066, .048), side: THREE.DoubleSide})); m.position.set(x, .06, -10.39); scene.add(m); } // no daylight under the front curtains
  // sunbeams with drifting dust
  { const d = new THREE.Vector3(-1, -.44, .62).normalize(), P = [], A = [], I = []; for (const y of L.winy) { const n = 20, b = P.length / 3; for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, c = cos(a), s = sin(a), r = (abs(c) ** 3 + abs(s) ** 3) ** (-1 / 3); const q = new THREE.Vector3(3.25, 1.135 + s * r * .165, -y + c * r * .11).addScaledVector(d, k * 2.6); P.push(q.x, q.y, q.z); A.push(k); } for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(b + i, b + j, b + n + j, b + i, b + n + j, b + n + i); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('k', new THREE.Float32BufferAttribute(A, 1)); g.setIndex(I); g.computeVertexNormals();
    scene.add(world.beams = new THREE.Mesh(g, new THREE.ShaderMaterial({transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'attribute float k;varying float a;varying vec3 n,v;void main(){a=k;vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float a;varying vec3 n,v;void main(){float f=abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(vec3(1.,.78,.54)*.15*f*f*f*pow(max(0.,1.-a),2.2)*smoothstep(0.,.12,a),1.);}'})));
    const N = 900, p = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const t = Math.random() * 1.5, y = L.winy[Math.random() * L.winy.length | 0], q = new THREE.Vector3(3.2, 1.135 + (Math.random() - .5) * .3, -y + (Math.random() - .5) * .2).addScaledVector(d, t); q.toArray(p, i * 3); }
    const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(p, 3)); const o = new THREE.Points(h, new THREE.ShaderMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: {uT: T, px: {value: 1}}, vertexShader: 'uniform float uT,px;varying float a;void main(){vec3 p=position+vec3(sin(uT*.13+position.z*30.),sin(uT*.17+position.x*40.),cos(uT*.11+position.y*50.))*.035;vec4 v=modelViewMatrix*vec4(p,1.);a=.5+.5*sin(uT*.9+position.x*200.);gl_PointSize=clamp(px*.0011/-v.z,1.,5.);gl_Position=projectionMatrix*v;}', fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(3.,2.3,1.5)*a*smoothstep(.5,.1,d)*.5,1.);}'})); scene.add(o); world.dust = o; }
}

// ---- The windows: by day each looks out on somewhere to go, by night on the real flight outside ----
const PANE_V = 'attribute vec3 mid;varying vec3 w,n;varying vec2 q;flat varying vec3 c;void main(){w=(modelMatrix*vec4(position,1.)).xyz;n=normal;c=mid;q=uv;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}';
const PANE_GLASS = 'uniform sampler2D pano;uniform float gl;vec3 glass(){vec3 V=normalize(w-cameraPosition),r=reflect(V,n);float f=.035+.55*pow(1.-abs(dot(V,n)),5.);vec2 u=vec2(atan(r.z,r.x)*.15915494+.5,asin(clamp(r.y,-1.,1.))*.31830989+.5);return min(texture2D(pano,u).rgb,vec3(6.))*f*gl;}';
async function panes(L) {
  const G = {}, order = s => { const a = []; [3, 3, 4, 4, 3, 3].forEach((n, i) => { for (let k = 0; k < n; k++) a.push(s > 0 ? i : 5 - i); }); return a; }, ys = [...L.winy].sort((a, b) => b - a);
  world.panes = []; for (const s of [1, -1]) { const o = order(s); ys.forEach((y, i) => { const X = s * 3.352, z = -y, a = .155, b = .215, P = [[X, 1.135 - b, z - a], [X, 1.135 - b, z + a], [X, 1.135 + b, z + a], [X, 1.135 + b, z - a]]; if (s > 0) P.reverse(); (G[o[i]] ||= []).push({P, s, z}); world.panes.push({k: o[i], p: new THREE.Vector3(s * 3.25, 1.14, z), s}); }); }
  const pano = {value: world.pano}, gl = {value: 1}, vis = []; world.paneU = {pano, gl};
  const geo = l => { const p = [], n = [], m = [], u = [], ix = []; for (const {P, s, z} of l) { const b = p.length / 3; for (const v of P) { p.push(...v); n.push(-s, 0, 0); m.push(s * 3.352, 1.135, z); u.push(0, 0); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('mid', new THREE.Float32BufferAttribute(m, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g; };
  await Promise.all(Object.keys(G).map(async k => { const t = new THREE.Texture(await createImageBitmap(files[`tex/go_${PLACES_TO_GO[k][0]}.webp`], {imageOrientation: 'flipY', colorSpaceConversion: 'none'})); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
    // each window aims partly at its own view, so the landmark stays findable from the aisle as well as the seat
    const m = new THREE.ShaderMaterial({side: THREE.DoubleSide, uniforms: {t: {value: t}, pano, gl, k: {value: 6.5}}, vertexShader: PANE_V, fragmentShader: `varying vec3 w,n;varying vec2 q;flat varying vec3 c;uniform sampler2D t;uniform float k;${PANE_GLASS}
      vec2 ang(vec3 d){float s=sign(c.x);return vec2(atan(d.z*s,abs(d.x)),atan(d.y,length(d.xz)));}
      void main(){vec2 a=ang(w-cameraPosition),m=ang(c-cameraPosition);vec2 g=(a-m)*1.75+vec2(m.x*.95,-.040+(m.y+.12)*.42);vec2 u=vec2(.5+g.x/1.95477,(g.y+.41888)/.66323);gl_FragColor=vec4(texture2D(t,clamp(1.-abs(1.-mod(u,2.)),.002,.998)).rgb*k+glass(),1.);}`}); (world.goT ||= [])[k] = t; const o = new THREE.Mesh(geo(G[k]), m); o.frustumCulled = false; scene.add(o); vis.push(o); }));
  const sky = new THREE.Mesh(geo(Object.values(G).flat()), new THREE.ShaderMaterial({side: THREE.DoubleSide, uniforms: {t: {value: skyT.texture}, pano, gl, res: {value: new THREE.Vector2}, k: {value: 1}}, vertexShader: PANE_V, fragmentShader: `varying vec3 w,n;varying vec2 q;flat varying vec3 c;uniform sampler2D t;uniform vec2 res;uniform float k;${PANE_GLASS}void main(){vec3 s=texture2D(t,gl_FragCoord.xy/res).rgb;if(!(s.r+s.g+s.b>=0.))s=vec3(0.);gl_FragColor=vec4(min(s,vec3(40.))*k+glass(),1.);}`})); sky.frustumCulled = false; sky.visible = false; scene.add(sky); world.sky = sky; world.dayPanes = vis;
  // seated by day: every window looks out on one place, which drifts past until cloud covers it and the next one appears
  const trip = new THREE.Mesh(sky.geometry, new THREE.ShaderMaterial({side: THREE.DoubleSide, uniforms: {t: {value: world.goT[0]}, pano, gl, k: {value: 5.2}, pan: {value: 0}, fog: {value: 1}, uT: T}, vertexShader: PANE_V, fragmentShader: `varying vec3 w,n;varying vec2 q;flat varying vec3 c;uniform sampler2D t;uniform float k,pan,fog,uT;${PANE_GLASS}
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1)),f.x),f.y);}float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.07+3.1;a*=.5;}return s;}
    void main(){vec3 d=w-cameraPosition;float s=sign(c.x);vec2 a=vec2(atan(d.z*s,abs(d.x)),atan(d.y,length(d.xz)));vec2 g=vec2(a.x*.62+pan,a.y*.62-.055),u=vec2(.5+g.x/1.95477,(g.y+.41888)/.66323);vec3 b=texture2D(t,clamp(1.-abs(1.-mod(u,2.)),.002,.998)).rgb;
      vec2 e=vec2(a.x*1.5+pan*5.-uT*.16*s,a.y*2.4);float f=fb(e*1.3+vec2(0.,uT*.03)),wisp=smoothstep(.62,.86,fb(e*vec2(.7,1.6)+9.))*.22*smoothstep(.45,-.2,a.y);float cl=clamp(max(wisp,smoothstep(1.02-fog*1.12,1.30-fog*1.12,f+.18)),0.,1.);
      vec3 lit=mix(vec3(.62,.50,.50),vec3(1.05,.86,.72),smoothstep(.25,.75,f+a.y*.35));gl_FragColor=vec4(mix(b,lit*.62,cl)*k+glass(),1.);}`})); trip.frustumCulled = false; trip.visible = false; scene.add(trip); world.trip = trip;
}
// evening in the cabin: the same room, lit a second time without the sun
let nightReady; const loadNight = () => nightReady ||= (async () => {
  const get = async f => { const r = await fetch(f); if (!r.ok) throw Error(f); return r.blob(); }; const L = recipe, [la, lb, pr, en] = await Promise.all((await Promise.all(['night_shell.webp', 'night_seats.png', 'night_probes.png', 'night_env.webp'].map(get))).map(raw));
  const htex = (d, w, h) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  const N = {}, [x, y, z] = L.G; N.lmA = htex(unlog(la, ...L.range), la.width, la.height); N.lmB = htex(unlog(lb, ...L.range), lb.width, lb.height); N.lmB.minFilter = N.lmB.magFilter = THREE.NearestFilter; { const t = new THREE.Data3DTexture(unlog(pr, ...L.range), x, y, z * 6); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; N.probe = t; } N.air = airOf(pr, L.range, L.G);
  const pm = new THREE.PMREMGenerator(renderer), eh = en.height / 6; N.envs = []; for (let i = 0; i < 6; i++) { const t = htex(unlog(en, ...L.range, i * eh, eh), en.width, eh); t.mapping = THREE.EquirectangularReflectionMapping; N.envs.push(pm.fromEquirectangular(t).texture); if (i === 3) N.pano = t; else t.dispose(); } world.night = N; })().catch(e => { nightReady = null; throw e; });
const moonDir = new THREE.Vector3, moonTurn = force => { const q = vA.set(-62, 62, 70).normalize().applyMatrix3(mt3.setFromMatrix4(mt4.copy(out.fly.S.M).multiply(SEAT).invert())); q.y = max(q.y, .30); q.normalize(); if (!force && (q.dot(moonDir) > .99996 || tier > 0 || coarse || still)) return; moonDir.copy(q); world.sun.position.copy(world.sun.target.position).addScaledVector(q, 12); renderer.shadowMap.needsUpdate = true; }, mt3 = new THREE.Matrix3, mt4 = new THREE.Matrix4;
const setHour = night => { const N = night ? world.night : world.day; U.lmA.value = N.lmA; U.lmB.value = N.lmB; U.probe.value = N.probe; world.air = N.air; for (const [m, e] of world.mats) m.envMap = N.envs[e]; world.paneU.pano.value = N.pano; world.paneU.gl.value = night ? .9 : 1; world.sun.visible = true; world.sun0 ||= {c: world.sun.color.clone(), i: world.sun.intensity, p: world.sun.position.clone()}; { const c = world.sun.shadow.camera; if (night) { world.sun.color.setRGB(.42, .66, 1); world.sun.intensity = 2.6; Object.assign(c, {top: 6.5, bottom: -6.5}); moonDir.set(0, 0, 0); moonTurn(true); } else { world.sun.color.copy(world.sun0.c); world.sun.intensity = world.sun0.i; world.sun.position.copy(world.sun0.p); Object.assign(c, {top: 3.2, bottom: -3.2}); } c.updateProjectionMatrix(); U.dyn.value = night ? 1 : 0; } world.beams.visible = world.dust.visible = !night; world.isNight = night; for (const o of world.dayPanes) o.visible = !night; world.sky.visible = night; Object.assign(PLACES.cabin, night ? {key: .17, top: 7, tint: [1.0, 1, 1.0], den: .006} : {key: .31, top: 4.5, tint: [.98, 1, 1.04], den: .012}); if (place === PLACES.cabin) { mEye.uniforms.key.value = place.key; mEye.uniforms.top.value = place.top; mLens.uniforms.tint.value.fromArray(place.tint); } renderer.shadowMap.needsUpdate = true; };

// ---- The room behind the open door ----
const homeScene = new THREE.Scene(), home = {ready: false};
const loadRoom = async () => {
  const get = async f => { const r = await fetch(f); if (!r.ok) throw Error(f); return r; }; const L = await (await get('room.json')).json(); await layout(); if (!files['props.json']) await fetchAll(['props.json', ...recipe.propTex.map(f => 'tex/' + f)]); await unpackProps(); for (const [k, g] of Object.entries(L.extra)) props[k] ||= unpack(g);
  const need1 = new Set(); for (const q of [...Object.values(L.mats), ...[...new Set(L.put.map(p => p[0]))].flatMap(n => props[n].map(q => recipe.mats[q.mat]))]) for (const k of ['map', 'normal', 'glowmap', 'rmap']) if (q[k]) need1.add('tex/' + q[k]); await Promise.all([...need1].map(async f => files[f] ||= await (await get(f)).blob()));
  const [geo, lm, pr, en] = await Promise.all([get('room_geo.json').then(r => r.json()), ...['room_light.webp', 'room_probes.png', 'room_env.webp'].map(f => get(f).then(r => r.blob()).then(raw))]);
  const htex = (d, w, h) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }, [x, y, z] = L.G;
  HOME.lmA.value = htex(unlog(lm, ...L.range), lm.width, lm.height); { const t = new THREE.Data3DTexture(unlog(pr, ...L.range), x, y, z * 6); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; HOME.probe.value = t; HOME.pLo.value.fromArray(L.lo); HOME.pSz.value.fromArray(L.size); HOME.pN.value.set(x, y, z); home.air = airOf(pr, L.range, L.G); }
  const et = htex(unlog(en, ...L.range), en.width, en.height); et.mapping = THREE.EquirectangularReflectionMapping; const env = new THREE.PMREMGenerator(renderer).fromEquirectangular(et).texture; et.dispose();
  Object.assign(recipe.mats, Object.fromEntries(Object.entries(L.mats).filter(([k]) => !recipe.mats[k]).concat(L.own.map(k => [k, L.mats[k]])))); await picturesFor([...new Set([...geo.map(q => q.m), ...L.put.flatMap(p => props[p[0]].map(q => q.mat))])].map(n => recipe.mats[n]));
  const cache = {}, make = (n, kind) => cache[n + kind] ||= (() => { const m = surface(n); m.envMap = env; if (/velvet|chair|stocking|drape|knit|rug|plaster|soot|stonew/.test(n)) { m.roughness = min(1, max(m.roughness, .72 * (m.userData.rmul || 1))); m.envMapIntensity = .45; } if (n === 'soot') m.envMapIntensity = 0; if (n === 'plaster') m.normalScale.multiplyScalar(.30); if (n === 'shade') m.emissive.multiplyScalar(.36); if (n === 'rug') m.normalScale.setScalar(.42); if (n === 'floor') m.normalScale.setScalar(.45); if (n === 'floor' || n === 'oak' || n === 'beam') m.envMapIntensity = .7; return light(m, kind, false, HOME); })();
  for (const q of unpack(geo)) { const o = new THREE.Mesh(q.b, make(q.mat, 'a')); o.name = q.mat; homeScene.add(o); }
  const C = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1), Ci = C.clone().invert(); for (const [n, m] of L.put) { const M = new THREE.Matrix4().set(...m.flat()).premultiply(C).multiply(Ci); for (const q of props[n]) { const o = new THREE.Mesh(q.b, make(q.mat, 'p')); o.applyMatrix4(M); homeScene.add(o); } }
  // fire: soft sheets of flame turning to face her; candle flames are the same thing, small
  const fire = (w, h, k) => new THREE.ShaderMaterial({transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: {uT: T, sz: {value: new THREE.Vector2(w, h)}, k: {value: k}}, vertexShader: 'uniform vec2 sz;varying vec2 u;varying float s;void main(){u=uv;vec4 o=modelMatrix*vec4(0.,0.,0.,1.);s=o.x*3.7+o.z*5.1;vec3 d=cameraPosition-o.xyz;d.y=0.;d=normalize(d);vec3 r=vec3(d.z,0.,-d.x);gl_Position=projectionMatrix*viewMatrix*vec4(o.xyz+r*position.x*sz.x+vec3(0.,1.,0.)*position.y*sz.y+d*.02,1.);}',
    fragmentShader: `uniform float uT,k;varying vec2 u;varying float s;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1)),f.x),f.y);}
    void main(){float t=uT*1.5+s;vec2 p=vec2(u.x-.5,u.y);float a=n(vec2(p.x*5.+s,p.y*3.2-t*2.3))*.6+n(vec2(p.x*11.-s,p.y*6.5-t*4.1))*.3+n(vec2(p.x*23.,p.y*13.-t*6.))*.1;p.x+=(a-.5)*.55*p.y*(k>8.?1.:.25);float w=(.36-.33*p.y)*smoothstep(-.02,.16,p.y);float d=w-abs(p.x);float b=smoothstep(0.,.17,d+(a-.62)*.34*smoothstep(.1,.9,p.y)*(k>8.?1.:.2))*smoothstep(1.,.55,p.y+(1.-a)*.35);vec3 c=mix(vec3(1.,.20,.025),mix(vec3(1.,.50,.12),vec3(1.,.80,.42),smoothstep(.45,1.,b)),smoothstep(.10,.6,b));gl_FragColor=vec4(c*b*b*k,1.);}`});
  const pl = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), big = [[-.13, .20, .36, .40, 9], [.10, .22, .34, .44, 9], [-.01, .15, .42, .50, 10], [.02, .27, .52, .34, 8.2]]; for (const [px, py, w, h, k] of big) { const o = new THREE.Mesh(pl, fire(w, h, k)); o.position.set(px, .19, -(2.4 - .46 + py)); o.frustumCulled = false; o.layers.set(1); homeScene.add(o); } const cf = fire(.034, .062, 7); for (const [a, b, c] of L.fl) { const o = new THREE.Mesh(pl, cf); o.position.set(a, c - .012, -b); o.frustumCulled = false; o.layers.set(1); homeScene.add(o); }
  L.fl.slice(0, 8).forEach(([a, b, c], i) => HOME.wicks.value[i].set(a, c - .01, -b)); HOME.dyn.value = 1;
  { const l = new THREE.SpotLight(0xff8a3a, 15, 7.5, 1.30, .55, 1.7); l.position.set(0, .46, -2.02); l.target.position.set(0, .30, 1.2); l.castShadow = true; l.shadow.mapSize.setScalar(coarse ? 512 : 1024); Object.assign(l.shadow.camera, {near: .30, far: 6}); l.shadow.bias = -.0012; l.shadow.normalBias = .012;  const bulb = new THREE.PointLight(0xffa860, .85, 2.4, 1.8); bulb.position.set(2.30, 1.16, 1.18); homeScene.add(bulb); { const s2 = new THREE.PointLight(0xffa860, .5, 1.6, 1.8); s2.position.set(2.22, 1.36, 1.18); homeScene.add(s2); } homeScene.traverse(o => { if (o.isMesh && o.layers.mask === 1) { o.receiveShadow = true; o.castShadow = !/plaster|floor|rug|soot|night/.test(o.name); } }); }
  if (!coarse) { const {Reflector} = out.kit, nm = pics['wood_n.webp'], r = new Reflector(new THREE.PlaneGeometry(5.2, 4.6), {textureWidth: 1024, textureHeight: 640, clipBias: .001, multisample: 4, shader: {name: 'Boards', uniforms: {color: {value: null}, tDiffuse: {value: null}, textureMatrix: {value: null}, nm: {value: nm}, rm: {value: pics['r_wood.webp']}}, vertexShader: 'uniform mat4 textureMatrix;varying vec4 q;varying vec3 w;void main(){q=textureMatrix*vec4(position,1.);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D tDiffuse,nm,rm;varying vec4 q;varying vec3 w;void main(){vec2 u=w.xz*vec2(1.1,-1.1);vec2 n=texture2D(nm,u).xy*2.-1.;float rg=texture2D(rm,u).g;vec3 V=cameraPosition-w;float d=length(V);V/=d;vec2 p=q.xy/q.w+n*.018;vec3 c=vec3(0.);float W=0.,j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;for(int i=-4;i<5;i++){float t=float(i)+j,k=exp(-t*t*.12);c+=min(textureLod(tDiffuse,p+vec2(0.,t*.013)*(.5+rg),2.2+rg*1.6).rgb,vec3(3.))*k;W+=k;}float f=.05+.62*pow(1.-max(V.y,0.),4.);float seam=smoothstep(0.,.05,abs(fract((-w.z+2.2)/.172)-.5)*-1.+.5);gl_FragColor=vec4(c/W,f*(1.25-rg)*seam);}'}});
    { const t = r.getRenderTarget().texture; t.type = THREE.HalfFloatType; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; } r.camera.layers.enable(1); r.material.transparent = true; r.material.depthWrite = false; r.rotation.x = -PI / 2; r.position.set(0, .004, -.1); homeScene.add(r); home.boards = r; }
  // sparks up the chimney
  { const n = 26, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const o = new THREE.Points(g, new THREE.ShaderMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: {uT: T, px: {value: 800}}, vertexShader: 'uniform float uT,px;varying float a;void main(){float t=fract(uT*(.25+.3*position.z)+position.y);vec3 p=vec3((position.x-.5)*.36+sin(t*9.+position.z*20.)*.05*t,.24+t*.62,-2.14+position.z*.12);a=(1.-t)*step(.35,fract(position.x*7.+floor(uT*.4+position.y)*.37));vec4 v=viewMatrix*vec4(p,1.);gl_PointSize=clamp(px*.0042/-v.z,1.,5.);gl_Position=projectionMatrix*v;}', fragmentShader: 'varying float a;void main(){gl_FragColor=vec4(vec3(9.,3.,.6)*a*smoothstep(.5,.1,length(gl_PointCoord-.5)),1.);}'})); o.frustumCulled = false; homeScene.add(o); }
  const ones = g => g.setAttribute('ao', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
  // the record, and the letter with its envelope
  { const [a, b, c] = L.disc, t = (() => { const e = document.createElement('canvas'); e.width = e.height = 512; const x = e.getContext('2d'); x.fillStyle = '#0c0b0d'; x.fillRect(0, 0, 512, 512); for (let r = 92; r < 250; r += 2) { x.strokeStyle = `rgba(255,255,255,${.03 + .05 * ((r * 7) % 5) / 5})`; x.beginPath(); x.arc(256, 256, r, 0, 7); x.stroke(); } x.fillStyle = '#a5162a'; x.beginPath(); x.arc(256, 256, 86, 0, 7); x.fill(); x.fillStyle = '#f0d9a8'; x.textAlign = 'center'; x.font = '600 44px Cormorant, serif'; x.fillText('Our song', 256, 218); x.font = '500 30px Cormorant, serif'; x.fillText(`${NAME} and ${SIGNED}`, 256, 318); x.fillStyle = '#0c0b0d'; x.beginPath(); x.arc(256, 256, 7, 0, 7); x.fill(); const q = new THREE.CanvasTexture(e); q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 8; return q; })(); const g = new THREE.CylinderGeometry(.142, .142, .004, 64); ones(g); const m = light(new THREE.MeshStandardMaterial({color: 0x0c0b0d, roughness: .3, envMap: env}), 'p', false, HOME), top = light(new THREE.MeshStandardMaterial({map: t, roughness: .32, envMap: env}), 'p', false, HOME); home.disc = new THREE.Mesh(g, [m, top, m]); home.disc.position.set(a, c + .004, -b); homeScene.add(home.disc); home.discP = new THREE.Vector3(a, c + .16, -b); }
  { const W2 = 1100, H2 = 1540, e = document.createElement('canvas'); e.width = W2; e.height = H2; const x = e.getContext('2d'); { const g = x.createLinearGradient(0, 0, W2, H2); g.addColorStop(0, '#f6ecd8'); g.addColorStop(.5, '#f1e5cd'); g.addColorStop(1, '#ead9ba'); x.fillStyle = g; x.fillRect(0, 0, W2, H2); for (let i = 0; i < 9000; i++) { x.fillStyle = i % 2 ? 'rgba(120,80,30,.045)' : 'rgba(255,255,255,.10)'; x.fillRect(Math.random() * W2, Math.random() * H2, 1 + Math.random() * 7, 1); } for (const f of [1 / 3, 2 / 3]) { const g2 = x.createLinearGradient(0, H2 * f - 14, 0, H2 * f + 14); g2.addColorStop(0, 'rgba(120,85,40,0)'); g2.addColorStop(.48, 'rgba(120,85,40,.20)'); g2.addColorStop(.52, 'rgba(255,255,255,.35)'); g2.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g2; x.fillRect(0, H2 * f - 14, W2, 28); } }
    let fs = 78, L2; const face = '"Homemade Apple", "Segoe Script", cursive', lay = () => { x.font = `400 ${fs}px ${face}`; const o = []; for (const para of LETTER.split('\n')) { if (!para.trim()) { o.push(''); continue; } let l = ''; for (const wd of para.split(' ')) { const t = l ? l + ' ' + wd : wd; if (x.measureText(t).width > W2 - 220 && l) { o.push(l); l = wd; } else l = t; } o.push(l); } return o; }; const tall = o => o.reduce((a, l) => a + (l ? 1.72 : .78) * fs, 0); do { fs -= 2; L2 = lay(); } while (tall(L2) > H2 - 470 && fs > 30); x.fillStyle = x.strokeStyle = '#17122b'; x.lineWidth = fs * .040; x.textBaseline = 'alphabetic'; let y = 190; L2.forEach((l, i) => { if (!l) { y += fs * .78; return; } x.save(); x.translate(110 + (h => h * 6)(Math.sin(i * 12.9)), y); x.rotate(-.006 + .004 * Math.sin(i * 7)); x.fillText(l, 0, 0); x.strokeText(l, 0, 0); x.restore(); y += fs * 1.72; }); y += fs * .5; x.fillText('All my love,', 110, y); x.strokeText('All my love,', 110, y); x.font = `400 ${fs * 1.5 | 0}px ${face}`; x.fillText(SIGNED, 330, min(H2 - 90, y + fs * 2.3));
    const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; const W3 = .30, H3 = .42, g = new THREE.PlaneGeometry(W3, H3, 24, 60), base = g.attributes.position.array.slice(); ones(g); const m = light(new THREE.MeshStandardMaterial({map: t, roughness: .92, side: THREE.DoubleSide, envMap: env, envMapIntensity: .3, normalMap: pics['paper_n.png'], normalScale: new THREE.Vector2(.18, .18)}), 'p', false, HOME); const sheet = new THREE.Mesh(g, m), grp = new THREE.Group(); grp.add(sheet); homeScene.add(grp);
    // f = 0 folded in three, 1 open
    const fold = f => { const P = g.attributes.position, a = (1 - f) * 2.95, th = H3 / 3; for (let i = 0; i < P.count; i++) { const x0 = base[i * 3], y0 = base[i * 3 + 1]; let y = y0, z = -.35 * x0 * x0 * f; const up = y0 - th / 2, dn = -th / 2 - y0; if (up > 0) { y = th / 2 + cos(a) * up; z += sin(a) * up + (1 - f) * .002; } else if (dn > 0) { y = -th / 2 - cos(a * .97) * dn; z += sin(a * .97) * dn + (1 - f) * .004; } P.setXYZ(i, x0, y, z); } P.needsUpdate = true; g.computeVertexNormals(); }; fold(0);
    const env3 = new THREE.Group(), pm = light(new THREE.MeshStandardMaterial({color: 0xe9dcc0, roughness: .85, envMap: env, envMapIntensity: .3, side: THREE.DoubleSide, normalMap: pics['paper_n.png'], normalScale: new THREE.Vector2(.3, .3)}), 'p', false, HOME), wax = light(new THREE.MeshStandardMaterial({color: 0x9a1022, roughness: .28, envMap: env}), 'p', false, HOME), {RoundedBoxGeometry, heart, mergeGeometries} = out.kit; const b0 = new RoundedBoxGeometry(.235, .165, .006, 2, .002); ones(b0); const fl = new THREE.Shape(); fl.moveTo(-.116, .081); fl.lineTo(.116, .081); fl.lineTo(.006, -.012); fl.quadraticCurveTo(0, -.017, -.006, -.012); const f0 = new THREE.ExtrudeGeometry(fl, {depth: .0012, bevelEnabled: true, bevelSize: .0008, bevelThickness: .0006, bevelSegments: 2}).translate(0, 0, .0032); ones(f0); const w0 = new THREE.CylinderGeometry(.019, .020, .004, 28).rotateX(PI / 2).translate(0, -.012, .0066), h0 = new THREE.ExtrudeGeometry(heart(.0095), {depth: .002, bevelEnabled: true, bevelSize: .001, bevelThickness: .001, bevelSegments: 2}).translate(0, -.0125, .0085); ones(w0); ones(h0); const im = new THREE.MeshStandardMaterial(); void im; for (const [gg, mm] of [[b0, pm], [f0, pm], [w0, wax], [h0, wax]]) env3.add(new THREE.Mesh(gg, mm));
    env3.position.set(.005, .53 + .083, -.655); env3.rotation.set(-.20, .10, 0); homeScene.add(env3); grp.visible = false; home.letter = {grp, sheet, fold, env3, W: W3, H: H3, p: new THREE.Vector3(0, .64, -.62), t: -1, out: -1}; $('ltext').textContent = LETTER + '\n\nAll my love,\n' + SIGNED; }
  home.key = new THREE.PointLight(0xffe0ba, 0, 3, 2); homeScene.add(home.key); homeScene.traverse(o => { if (o.isLight) o.layers.enableAll(); });
  home.ready = true;
};

let tier = 0;
// ---- The camera's own optics: HDR buffer, glow, exposure meter, wide lens, sensor ----
const HF = {type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false}, RT = (w, h, o) => new THREE.WebGLRenderTarget(w, h, {...HF, ...o});
const main = RT(4, 4, {samples: 4, depthBuffer: true}), held = RT(4, 4, {samples: 4, depthBuffer: true}), airT = RT(4, 4), comp = RT(4, 4), soft = RT(4, 4), skyT = RT(4, 4, {samples: 2, depthBuffer: true}); main.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
const meter = RT(64, 64, {generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter}), eye = [RT(1, 1), RT(1, 1)], glow = [];
for (let i = 0; i < 6; i++) glow.push(RT(4, 4)); const glowUp = glow.slice(0, 5).map(() => RT(4, 4));
const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))), qs = new THREE.Scene(), qc = new THREE.Camera(); tri.frustumCulled = false; qs.add(tri);
const pass = (u, f) => new THREE.ShaderMaterial({uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, {value: v}])), depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;' + f});
const run = (m, t) => { tri.material = m; renderer.setRenderTarget(t); renderer.render(qs, qc); };
const mMeter = pass({t: null}, 'uniform sampler2D t;void main(){vec3 c=min(texture2D(t,v).rgb,vec3(40.));if(!(c.r+c.g+c.b>=0.&&c.r+c.g+c.b<1e5))c=vec3(.2);float w=exp(-dot(v-.5,v-.5)*5.);gl_FragColor=vec4(log(dot(c,vec3(.27,.65,.08))+.004)*w,w,0.,1.);}');
const mEye = pass({t: meter.texture, o: null, k: 1, key: .3, top: 4.5, d: main.depthTexture, nf: new THREE.Vector2}, 'uniform sampler2D t,o,d;uniform vec2 nf;uniform float k,key,top;float lz(vec2 u){return 2.*nf.x*nf.y/(nf.y+nf.x-(2.*texture2D(d,u).r-1.)*(nf.y-nf.x));}void main(){float z=1e9;for(int i=0;i<9;i++){float a=float(i)*2.4,r=.012*sqrt(float(i));z=min(z,lz(vec2(.5,.47)+vec2(cos(a),sin(a))*r));}z=log(clamp(z,.3,400.));float zp=texture2D(o,vec2(.5)).g;if(!(zp>-3.&&zp<9.)||zp==0.)zp=z;vec4 s=textureLod(t,vec2(.5),6.);float L=exp(s.r/s.g),e=clamp(key/pow(L,.86),.10,top),p=texture2D(o,vec2(.5)).r;if(!(p>=0.&&p<1e3))p=0.;if(!(e>0.&&e<1e3))e=p>0.?p:1.;float r=e<p?k*2.2:k;gl_FragColor=vec4(p<=0.?e:mix(p,e,clamp(1.-exp(-r),0.,1.)),mix(zp,z,clamp(1.-exp(-k*2.2),0.,1.)),0.,1.);}');
const mDown = pass({t: null, px: new THREE.Vector2, first: 0}, 'uniform sampler2D t;uniform vec2 px;uniform float first;vec3 g(vec2 o){vec3 c=texture2D(t,v+o*px).rgb;if(first>.5){if(!(c.r+c.g+c.b>=0.))c=vec3(0.);c=min(c,vec3(60.));}return c;}void main(){vec3 c=g(vec2(0.))*4.+g(vec2(1,1))+g(vec2(-1,1))+g(vec2(1,-1))+g(vec2(-1,-1));gl_FragColor=vec4(c/8.,1.);}');
const mUp = pass({t: null, b: null, px: new THREE.Vector2}, 'uniform sampler2D t,b;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)c+=texture2D(t,v+vec2(i,j)*px).rgb*float((2-abs(i))*(2-abs(j)));gl_FragColor=vec4(texture2D(b,v).rgb+c/16.*.95,1.);}');
const GL_VIEW = 'uniform sampler2D d;uniform vec2 nf,tn;float lz(vec2 u){return 2.*nf.x*nf.y/(nf.y+nf.x-(2.*texture2D(d,u).r-1.)*(nf.y-nf.x));}vec3 vp(vec2 u){float z=lz(u);return vec3((u*2.-1.)*tn*z,-z);}float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}';
// half resolution: light scattered by the air on the way to the eye (rgb), and contact shadow (a)
const mAir = pass({d: main.depthTexture, nf: new THREE.Vector2, tn: new THREE.Vector2, air: null, aLo: new THREE.Vector3, aSz: new THREE.Vector3, aN: new THREE.Vector3, cam: new THREE.Matrix4, R: .3, den: .01, fall: 5, reach: 60, lim: 0, uT: 0, rs2: new THREE.Vector2(1, 1)}, `
uniform highp sampler3D air;uniform vec3 aLo,aSz,aN;uniform mat4 cam;uniform float R,den,fall,reach,uT,lim;${GL_VIEW}
uniform vec2 rs2;vec3 vs(vec2 u){return vp((floor(u*rs2)+.5)/rs2);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=i.x+i.y*57.+i.z*113.;vec4 h=fract(sin(vec4(a,a+1.,a+57.,a+58.))*43758.5),g=fract(sin(vec4(a,a+1.,a+57.,a+58.)+113.)*43758.5);h=mix(h,g,f.z);return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);}
void main(){vec2 e1=1.5/rs2;vec3 p=vs(v),pr=vs(v+vec2(e1.x,0.)),pl=vs(v-vec2(e1.x,0.)),pu=vs(v+vec2(0.,e1.y)),pd=vs(v-vec2(0.,e1.y));vec3 ax=abs(pr.z-p.z)<abs(pl.z-p.z)?pr-p:p-pl,ay=abs(pu.z-p.z)<abs(pd.z-p.z)?pu-p:p-pd;vec3 n=normalize(cross(ax,ay));float z=-p.z,Re=min(R,z*.13),j=hh(gl_FragCoord.xy),o=0.;
 float rs=min(Re/z/tn.y*.5,.10);if(rs>.0015&&z<reach){for(int i=0;i<16;i++){float a=(float(i)+j)/16.,t=(float(i)*2.4+j*6.283);vec3 q=vs(v+vec2(cos(t)*tn.y/tn.x,sin(t))*rs*a)-p;float l=dot(q,q);o+=max(0.,dot(q,n)-.0055*z-.003-Re*.02)/(l+Re*Re*.02+1e-5)*smoothstep(Re*Re*1.6,Re*Re*.2,l);}o=clamp(1.-o*Re*.155,.12,1.);}else o=1.;
 vec3 w=(cam*vec4(0,0,0,1)).xyz,r=mat3(cam)*(p/z);float L=min(z,reach),tau=0.,k=length(r);vec3 s=vec3(0.);const int N=16;float a0=0.;
 for(int i=0;i<N;i++){float u=(float(i)+1.)/float(N),a1=L*u*u,m=mix(a0,a1,j),ds=(a1-a0)*k;a0=a1;vec3 q=w+r*m;float e=den*exp(-max(q.y,0.)/fall)*(.35+1.3*n3(q*vec3(.22,.5,.22)+vec3(uT*.05,0.,uT*.03)));vec3 g=(q-aLo)/aSz;tau+=e*ds;vec3 lt=texture(air,(clamp(g,0.,1.)*(aN-1.)+.5)/aN).rgb;s+=lt/(1.+max(0.,max(lt.r,lt.b)-.8)*lim)*e*ds*exp(-tau);}
 if(!(s.r+s.g+s.b>=0.))s=vec3(0.);gl_FragColor=vec4(s,o);}`);
const mComp = pass({t: null, a: airT.texture, d: main.depthTexture, nf: new THREE.Vector2, tn: new THREE.Vector2, px: new THREE.Vector2, h: held.texture, b: soft.texture, foc: 0, asp: 1, dim: 1, ao: 1, e: null, lens: 0}, `uniform sampler2D t,a,h,b,e;uniform float lens;float coc(float z,float f){return clamp(lens*abs(1./f-1./z),0.,.0065);}uniform vec2 px;uniform float foc,asp,dim,ao;${GL_VIEW}
void main(){float z=lz(v),W=0.;vec4 s=vec4(0.);for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){vec2 u=v+vec2(i,j)*px;float w=exp(-abs(lz(u)-z)/(.02+z*.03))+1e-4;s+=texture2D(a,u)*w;W+=w;}s/=W;
 vec3 c=texture2D(t,v).rgb;if(!(c.r+c.g+c.b>=0.))c=vec3(0.);if(foc<=.001&&lens>0.){float zf=exp(texture2D(e,vec2(.5)).g),R=coc(z,zf),M=R;for(int i=0;i<4;i++){vec2 u=v+(vec2(i&1,i>>1)*2.-1.)*vec2(.0045/asp,.0045);float q=lz(u);if(q<z)M=max(M,coc(q,zf));}if(M>.0009){float n=1.,j=hh(gl_FragCoord.xy)*6.283;c=min(c,vec3(30.));for(int i=0;i<22;i++){float r=sqrt((float(i)+.5)/22.)*M,q=float(i)*2.39996+j;vec2 u=v+vec2(cos(q)/asp,sin(q))*r;float zs=lz(u),cs=coc(zs,zf);float w=zs>z-.02*z?min(1.,smoothstep(r*.5,r,min(R,max(cs,R*.3)))+.0):smoothstep(r*.6,r,cs);vec3 s2=min(texture2D(t,u).rgb,vec3(30.));if(!(s2.r+s2.g+s2.b>=0.))continue;w*=1.+min(dot(s2,vec3(.33)),5.)*.25;c+=s2*w;n+=w;}c/=n;}}if(foc>.001){c=vec3(0.);float n=0.,j=hh(gl_FragCoord.xy)*.55;for(int i=0;i<56;i++){float r=sqrt((float(i)+.5)/56.),q=float(i)*2.39996+j;vec2 u=v+vec2(cos(q)/asp,sin(q))*r*foc*.026;vec3 e=min(mix(texture2D(t,u).rgb,texture2D(b,u).rgb,smoothstep(.05,.45,foc)),vec3(mix(30.,5.,foc)));float w=1.+min(dot(e,vec3(.33)),6.)*.5;c+=e*w;n+=w;}c/=n;c*=mix(1.,dim,foc);}
 float l=dot(c,vec3(.3,.6,.1));{float A=mix(1.,s.a,ao);vec3 al=clamp(c/(l+.02)*.45,0.,.85);vec3 ma=max(vec3(A),((A*(2.0404*al-.3324)-(4.7951*al-.6417))*A+(2.7552*al+.6903))*A);c*=mix(ma,vec3(1.),max(foc,smoothstep(1.,5.,l)));}c+=s.rgb*mix(1.,dim,foc);
 if(foc>.001){vec4 q=texture2D(h,v);c=c*(1.-clamp(q.a,0.,1.))+q.rgb;}gl_FragColor=vec4(c,1.);}`);
const mLens = pass({t: null, g: null, e: null, asp: 1, uT: 0, grain: 1, vel: new THREE.Vector2, res: new THREE.Vector2, k: .15, tint: new THREE.Vector3(1, 1, 1), con: 1.2}, `
uniform sampler2D t,g,e;uniform float asp,uT,k,grain;uniform vec2 vel,res;uniform vec3 tint;uniform float con;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 bend(vec2 d,float s){float a=max(asp,1.),R=.25*(1.+1./(a*a));vec2 q=d*(asp>1.?vec2(1.,1./asp):vec2(asp,1.));float r=dot(q,q);return .5+d*(1.+k*s*r)/(1.+k*R);}
vec3 agx(vec3 c){c=mat3(.842479062,.0423282422,.0423756950,.0784335999,.878468636,.0784336,.0792237451,.0791661274,.879142973)*c;c=clamp((log2(max(c,1e-7))+12.47393)/16.5,0.,1.);vec3 x=c*c,y=x*x;c=15.5*y*x-40.14*y*c+31.96*y-6.868*x*c+.4298*x+.1191*c-.00232;
 float l=dot(c,vec3(.2126,.7152,.0722));c=pow(max(c,0.),vec3(con));l=dot(c,vec3(.2126,.7152,.0722));c=l+1.06*(c-l);c=mat3(1.19687900,-.0528968517,-.0529716355,-.0980208811,1.15190313,-.0980434501,-.0990297440,-.0989611768,1.15107367)*c;return clamp(c,0.,1.);}
void main(){vec2 d=v-.5; 
 float ex=texture2D(e,vec2(.5)).r;vec3 c=vec3(0.);
 int N=dot(vel,vel)<1e-6?1:7;for(int i=0;i<N;i++){float s=N==1?0.:(float(i)+h(gl_FragCoord.xy+uT)-.5)/6.-.5;vec2 m=vel*s*.34;
  c.r+=texture2D(t,bend(d+m,1.006)).r;c.g+=texture2D(t,bend(d+m,1.)).g;c.b+=texture2D(t,bend(d+m,.994)).b;}
 c/=float(N);vec2 u=bend(d,1.);vec2 px=1./res;vec3 b=(texture2D(t,u+vec2(px.x,0)).rgb+texture2D(t,u-vec2(px.x,0)).rgb+texture2D(t,u+vec2(0,px.y)).rgb+texture2D(t,u-vec2(0,px.y)).rgb)*.25;
 if(dot(vel,vel)<1e-5)c=max(c+clamp(c-b,-c*.35,c*.35)*.55,0.);
 c=mix(c,texture2D(g,u).rgb*.17,.12);
 vec2 q=d*(asp>1.?vec2(1.,.72):vec2(.8,.9));float r2=dot(q,q);c*=mix(1.,.45,smoothstep(.12,.55,r2));
 c=agx(c*ex*tint);c=pow(c,vec3(1.));
 float l=dot(c,vec3(.3,.6,.1));vec2 n=floor(gl_FragCoord.xy/1.35);vec3 z=vec3(h(n+uT*61.),h(n+uT*61.+17.),h(n+uT*61.+41.))-.5;z=mix(vec3(z.x),z,.45);c+=z*mix(.026,.010,smoothstep(0.,.7,l))*clamp(ex*.8,.6,1.5)*grain;
 gl_FragColor=vec4(c,1.);}`);
const fit = () => min(devicePixelRatio || 1, coarse ? 1.3 : 1.6, Math.sqrt(3.6e6 / (innerWidth * innerHeight))); let dpr = fit(), W = 4, H = 4, flip = 0;
const size = () => { W = innerWidth; H = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); const w = max(8, W * dpr * 1.06 | 0), h = max(8, H * dpr * 1.06 | 0); main.setSize(w, h); if (held.width > 4) held.setSize(w, h); comp.setSize(w, h); soft.setSize(w >> 2, h >> 2); { const q = coarse ? .7 : tier > 1 ? .55 : .8; skyT.setSize(w * q | 0, h * q | 0); if (world.sky) world.sky.material.uniforms.res.value.set(w, h); } airT.setSize(w >> 1, h >> 1); mAir.uniforms.rs2.value.set(w, h); mComp.uniforms.px.value.set(2 / w, 2 / h); mComp.uniforms.asp.value = W / H; let a = w, b = h; glow.forEach((g, i) => { a = max(2, a >> 1); b = max(2, b >> 1); g.setSize(a, b); glowUp[i]?.setSize(a, b); }); camera.aspect = W / H; camera.fov = W > H ? 68 : 82; camera.near = place && place.far > 100 ? .12 : .03; camera.far = place ? place.far : 60; camera.updateProjectionMatrix(); mLens.uniforms.asp.value = W / H; mLens.uniforms.res.value.set(w, h); if (world.dust) world.dust.material.uniforms.px.value = h; if (out) { out.flakes.material.uniforms.px.value = h * 1.1; out.works.material.uniforms.px.value = h; out.halo.material.uniforms.px.value = h; } };
addEventListener('resize', size);
const airCam = new THREE.PerspectiveCamera(); airCam.matrixAutoUpdate = false; airCam.layers.enable(1); const SEAT = new THREE.Matrix4().makeRotationY(PI).setPosition(0, 7.05, 31);
const draw = dt => {
  if (place.name === 'cabin' && world.isNight && out.fly.S.on && world.sky) { airCam.fov = camera.fov; airCam.aspect = camera.aspect; airCam.near = .8; airCam.far = 1500; airCam.updateProjectionMatrix(); airCam.matrix.copy(out.fly.S.M).multiply(SEAT).multiply(camera.matrixWorld); airCam.matrixWorld.copy(airCam.matrix); airCam.matrixWorldInverse.copy(airCam.matrix).invert(); const nu = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false; if (out.fly.S.fresh) { renderer.shadowMap.needsUpdate = true; out.fly.S.fresh = false; } renderer.setRenderTarget(skyT); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(out.scene, airCam); renderer.shadowMap.needsUpdate = nu; }
  renderer.setRenderTarget(main); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(place.scene, camera);
  if (focus > .001) { if (held.width !== main.width) held.setSize(main.width, main.height); renderer.setRenderTarget(held); renderer.setClearColor(0x000000, 0); renderer.clear(); camera.layers.set(2); renderer.render(place.scene, camera); camera.layers.set(0); camera.layers.enable(1); }
  { const u = mAir.uniforms, c = mComp.uniforms, th = Math.tan(camera.fov * PI / 360), V = place.name === 'cabin' ? U : place.name === 'home' ? HOME : O, indoor = place.name !== 'out'; u.lim.value = place.name === 'home' ? 1 : 0; for (const q of [u, c]) { q.nf.value.set(camera.near, camera.far); q.tn.value.set(th * camera.aspect, th); } u.air.value = place.name === 'cabin' ? world.air : indoor ? home.air : outAir; u.aLo.value.copy(V.pLo.value); u.aSz.value.copy(V.pSz.value); u.aN.value.copy(V.pN.value); u.cam.value.copy(camera.matrixWorld); Object.assign(u.R, {value: indoor ? .28 : .8}); u.den.value = place.den; u.fall.value = place.fall; u.reach.value = place.reach; u.uT.value = still ? 0 : T.value; run(mAir, airT); if (focus > .001) { mDown.uniforms.t.value = main.texture; mDown.uniforms.px.value.set(1.4 / main.width, 1.4 / main.height); mDown.uniforms.first.value = 1; run(mDown, soft); } c.t.value = main.texture; c.foc.value = focus; c.dim.value = .34; c.ao.value = indoor ? .72 : .9; c.e.value = eye[flip].texture; c.lens.value = still || coarse || tier > 0 ? 0 : place.name === 'out' ? .012 : seat ? .0008 : place.name === 'home' ? .0022 : .0015; mEye.uniforms.nf.value.set(camera.near, camera.far); run(mComp, comp); }
  mMeter.uniforms.t.value = main.texture; run(mMeter, meter);
  mEye.uniforms.o.value = eye[flip].texture; mEye.uniforms.k.value = dt * 1.5; flip ^= 1; run(mEye, eye[flip]);
  let s = comp; glow.forEach((g, i) => { mDown.uniforms.t.value = s.texture; mDown.uniforms.px.value.set(1 / s.width, 1 / s.height); mDown.uniforms.first.value = i ? 0 : 1; run(mDown, g); s = g; });
  for (let i = 4; i >= 0; i--) { mUp.uniforms.t.value = s.texture; mUp.uniforms.b.value = glow[i].texture; mUp.uniforms.px.value.set(1 / s.width, 1 / s.height); run(mUp, glowUp[i]); s = glowUp[i]; }
  Object.assign(mLens.uniforms.t, {value: comp.texture}); mLens.uniforms.g.value = s.texture; mLens.uniforms.e.value = eye[flip].texture; mLens.uniforms.uT.value = still ? .5 : T.value % 60; run(mLens, null);
};

// ---- Walking ----
const S = {x: 1.5, y: 0, z: -7.75, yaw: 0, pitch: -.10, vx: 0, vz: 0, step: 0, amp: 0, cy: 0, cp: -.10, wy: 0, wp: 0, on: false};  // yaw 0 looks down the aisle toward the tail (+z)
const ZONES = [[1.33, 1.67, -9.95, .88], [-1.67, -1.33, -9.95, .88], [-2.35, 2.35, -7.98, -7.42], [-1.7, 1.7, .2, .88]]; // [x0,x1,z0,z1] where a body fits
const inCabin = (x, z) => ZONES.some(a => x >= a[0] && x <= a[1] && z >= a[2] && z <= a[3]);
const keys = {}, joy = {x: 0, y: 0}; let tour = false, tourT = 0;
const PLACES = {cabin: {name: 'cabin', scene, inside: inCabin, floorY: () => 0, speed: 1.25, run: 2.1, far: 60, key: .31, top: 4.5, den: .012, fall: 9, reach: 14, con: 1.17, tint: [.98, 1, 1.04]}};
const HZ = [[-2.0, 1.62, .45, 1.72], [-.42, .42, -.12, .5]]; PLACES.home = {name: 'home', scene: homeScene, inside: (x, z) => HZ.some(a => x >= a[0] && x <= a[1] && z >= a[2] && z <= a[3]), floorY: () => 0, speed: 1.1, run: 1.8, far: 40, key: .20, top: 5, den: .012, fall: 9, reach: 8, con: 1.18, tint: [.93, 1, 1.13]};
let place = null; const inside = (x, z) => place.inside(x, z);
const take = () => { if (tour) { tour = false; } };
let letting = false; const freeMouse = () => { if (document.pointerLockElement) { letting = true; document.exitPointerLock(); } };
const ending = () => $('fin').classList.contains('on'), endOff = () => { $('fin').classList.remove('on'); $('fin').inert = true; document.body.classList.remove('hold'); canvas.focus({preventScroll: true}); }, paused = () => !$('menu').hidden || ending(), reading = () => !!home.letter && home.letter.t >= 0, holding = () => !!held1 || reading();
addEventListener('keydown', e => { if (!S.on) return; const k = e.key.toLowerCase(); if (ending()) { if (k === 'escape') endOff(); return; } if (paused()) { if (k === 'escape') menu(false); return; } if (holding()) { if (k === 'e' || k === 'enter' || k === 'escape' || k === ' ') { e.preventDefault(); reading() ? foldLetter() : keepIt(); } return; } if (k === 'escape' || k === 'm') return menu(true); if (/^(w|a|s|d|arrow.*|shift| )$/.test(k)) { if (seat && (ride.said > 3 || !flying()) && !/shift| /.test(k)) stand(); keys[k] = 1; take(); e.preventDefault(); } if (k === 'e' && !e.repeat) { if (seat && !flying()) stand(); else if (near) near.act(); } });
addEventListener('keyup', e => delete keys[e.key.toLowerCase()]); addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
const look = (dx, dy) => { if (reading()) { const l = home.letter; l.ry = clamp((l.ry || 0) + dx * .8, -.35, .35); l.rx = clamp((l.rx || 0) + dy * .6, -.25, .25); return; } if (holding()) { held1.ry += dx * 2.2; held1.rx = clamp(held1.rx + dy * 1.6, -.9, .9); held1.spin = 0; held1.turned = (held1.turned || 0) + abs(dx) + abs(dy); if (held1.turned > .5 && !turned) { turned = true; $('turn').classList.add('done'); } return; } S.yaw -= dx; S.pitch = clamp(S.pitch - dy, -1.15, .85); if (seat) { if (boarding) return; seat.free = 1; seat.idle = 0; S.yaw = clamp(S.yaw, PI / 2 - 1.15, PI / 2 + 1.35); S.pitch = clamp(S.pitch, -.55, .45); } take(); };
const ptr = new Map();
canvas.addEventListener('pointerdown', e => { if (!S.on || paused()) return; if (near && document.pointerLockElement === canvas) return near.act(); try { canvas.setPointerCapture(e.pointerId); } catch {} const mv = !holding() && e.pointerType !== 'mouse' && e.clientX < innerWidth * .42; ptr.set(e.pointerId, {x: e.clientX, y: e.clientY, mv}); if (mv) { const q = $('stick'); q.style.left = e.clientX - 52 + 'px'; q.style.top = e.clientY - 52 + 'px'; q.hidden = false; } if (e.pointerType === 'mouse' && !document.pointerLockElement && !holding()) { try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch {} } });
canvas.addEventListener('pointermove', e => { if (document.pointerLockElement === canvas) return look(e.movementX * .0021, e.movementY * .0021); const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; if (p.mv) { take(); joy.x = clamp(dx / 52, -1, 1); joy.y = clamp(dy / 52, -1, 1); $('stick').firstChild.style.transform = `translate(${joy.x * 33}px,${joy.y * 33}px)`; } else { look(dx * .0048, dy * .0048); p.x = e.clientX; p.y = e.clientY; } });
const lift = e => { if (ptr.get(e.pointerId)?.mv) { joy.x = joy.y = 0; $('stick').firstChild.style.transform = ''; $('stick').hidden = true; } ptr.delete(e.pointerId); }; canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
let near = null, turned = false;
let sayT = 0; const say = (t, s = 6) => { const e = $('say'); e.textContent = t; e.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(hush, s * 1000); }, hush = () => $('say').classList.remove('on');
const letGo = () => { for (const k in keys) delete keys[k]; joy.x = joy.y = 0; };
let locked = false; document.addEventListener('pointerlockchange', () => { const now = document.pointerLockElement === canvas, mine = letting; if (!now) letting = false; if (locked && !now && !mine && S.on && !holding() && !paused() && !boarding && !document.hidden) menu(true); locked = now; });
const menu = on => { if (boarding || !S.on || on && ending()) return; $('menu').hidden = !on; letGo(); if (on) { freeMouse(); const n = world.gifts.filter(g => g.found).length, fl = flying(); $('found').textContent = place.name === 'cabin' ? (n === 6 ? 'You found all six gifts.' : `${n} of 6 gifts found`) : n === 6 ? 'You found all six gifts.' : 'Six gifts are hidden inside the plane.'; $('hint').hidden = place.name !== 'cabin' || fl; $('hint').textContent = n < 6 ? 'Give me a hint' : 'Take off'; $('sit').hidden = place.name !== 'cabin' || world.isNight && !fl; $('sit').textContent = seat ? 'Stand up' : 'Sit by the window'; $('place').textContent = place.name === 'out' ? 'Go straight inside the plane' : flying() ? 'Land' : 'Go back outside'; $('resume').focus(); } else canvas.focus({preventScroll: true}); };
const hintKey = () => { const n = world.gifts.filter(g => g.found).length; if (n < 6) { if (seat) stand(); return hint(); } if (!flying()) takeOff(); };
// ---- The seat by the window, and the flight ----
let seat = null; const flying = () => !!(out && out.fly.S.on), SEAT_Z = -4.65, sit = () => { seat = {free: 0, t: 0}; if (!flying()) { trip.k = trip.done ? trip.k : 0; trip.t = 0; trip.said = 0; world.trip.material.uniforms.fog.value = 1; if (!still) swell(); } panesNow(); Object.assign(S, {x: 3.02, z: SEAT_Z, yaw: 2.0, cy: 2.0, pitch: -.05, cp: -.05, vx: 0, vz: 0, wy: 0, wp: 0}); letGo(); }, stand = () => { seat = null; panesNow(); Object.assign(S, {x: 1.5, z: SEAT_Z, vx: 0, vz: 0}); };
// six places, one after another, for as long as she sits
const trip = {k: 0, t: 0, said: 0, done: 0}, LONG = 15, panesNow = () => { const day = !world.isNight, on = !!seat && day; if (world.trip) world.trip.visible = on; for (const o of world.dayPanes || []) o.visible = day && !on; $('up').classList.toggle('on', on); $('up').inert = !on; };
const travel = dt => { const u = world.trip.material.uniforms; trip.t += dt; const t = trip.t; u.t.value = world.goT[trip.k]; u.pan.value = still ? 0 : .30 * (1 - 2 * t / LONG); const f = Math.min(clamp(t / 2.6), clamp((LONG - t) / 2.2)); u.fog.value = 1 - f * f * (3 - 2 * f);
  if (t > 2.2 && trip.said < 1) { trip.said = 1; say(PLACES_TO_GO[trip.k][1], 6.5); }
  if (t >= LONG) { trip.t = 0; trip.said = 0; trip.k = (trip.k + 1) % 6; if (!trip.k) { trip.done = 0; const n = world.gifts.filter(g => !g.found).length; if (n) { say(n === 6 ? 'Six gifts are still hidden in here.' : n === 1 ? 'One gift is still hidden in here.' : `${n} gifts are still hidden in here.`, 5); trip.said = 0; trip.t = -3.5; } } else trip.done = 1; } };
const dark = async on => { const f = $('fade'); if (on) { f.classList.add('on', 'night'); await new Promise(r => setTimeout(r, still ? 50 : 950)); } else { f.classList.remove('on'); setTimeout(() => { if (!f.classList.contains('on')) f.classList.remove('night'); }, 950); } };
const takeOff = async () => {
  if (boarding || flying() || !world.ready) return; boarding = true; mark(null); hush(); letGo(); await dark(true);
  const slowT = setTimeout(() => say('Dimming the cabin lights…', 60), 900); try { await loadNight(); } catch { clearTimeout(slowT); hush(); await dark(false); boarding = false; finale(); return; } clearTimeout(slowT); hush();
  setHour(true); rain = -1; world.hideRain(); out.quietSky(); lit = -1; out.fly.start(still); out.fly.S.fresh = true; Object.assign(ride, {said: 0, up: 0}); sit(); size(); await new Promise(r => setTimeout(r, 350)); await dark(false); boarding = false; say('Take your seat. We are leaving.', 5); if (ac) bell([783.99, 659.25]);
};
const finale = () => { freeMouse(); document.body.classList.toggle('fly', flying()); $('stay').textContent = flying() ? 'Keep flying' : 'Stay in the cabin'; $('fin').classList.add('on'); $('fin').inert = false; document.body.classList.add('hold'); letGo(); swell(); };
const ride = {said: 0, up: 0}, fly1 = dt => { const F = out.fly.S; out.fly.step(dt); out.update(dt); if ((ride.f = (ride.f || 0) + 1) % 6 === 0) moonTurn(false); if (engine) engine(F); if (F.s > 118 && ride.said < 1) { ride.said = 1; swell(); } if (F.up > .55) ride.up += dt; if (F.s > 478 && ride.said < 2) { ride.said = 2; if (seat) say('Look down. That is our village.', 6); } if (F.s > 790 && ride.said < 3) { ride.said = 3; if (seat) say('And now look up.', 5); } if (F.s > 455 + out.fly.lap && ride.said < 4 && !paused() && !boarding) { ride.said = 4; hush(); finale(); }
  if (lit >= 0 && !still) { const k = lit / .75 | 0; lit += dt; if ((lit / .75 | 0) !== k && k % 26 < 22) boom(.45); } };
// ---- The vinyl plays both songs as one continuous recording ----
const vinyl = new Audio();
vinyl.preload = 'none';
vinyl.src = VINYL_AUDIO;
let vinylPlaying = false;
const vinylLabel = () => vinylPlaying ? 'Pause our songs' : vinyl.currentTime > 0 && !vinyl.ended ? 'Resume our songs' : 'Play our songs';
const syncVinyl = () => {
  vinylPlaying = !vinyl.paused && !vinyl.ended && !vinyl.error;
  for (const id of ['song', 'song2']) $(id).textContent = vinylLabel();
  updateMusicLevel();
};
for (const event of ['playing', 'pause', 'ended', 'error']) vinyl.addEventListener(event, syncVinyl);
const playSong = () => {
  if (!vinyl.paused) {
    vinyl.pause();
    return;
  }
  if (vinyl.error) vinyl.load();
  if (vinyl.ended) vinyl.currentTime = 0;
  vinyl.play().catch(error => {
    syncVinyl();
    if (error.name === 'AbortError') return;
    const message = 'Tap to try our songs again';
    $('song').textContent = $('song2').textContent = message;
    if (!ending()) say('The record couldn’t start. Try it again.', 6);
  });
};
// ---- The letter ----
const readLetter = () => { const l = home.letter; if (!l || l.t >= 0) return; l.t = 0; l.out = -1; l.rx = l.ry = 0; letGo(); S.vx = S.vz = 0; hush(); mark(null); l.grp.visible = true; layer(l.grp, 2); document.body.classList.add('hold'); wasLocked = document.pointerLockElement === canvas; if (wasLocked) freeMouse(); bell([523.25, 783.99]); };
const foldLetter = () => { const l = home.letter; if (!reading() || l.out >= 0 || l.t < 1.6) return; l.out = 0; $('away').classList.remove('on'); $('away').inert = true; canvas.focus({preventScroll: true}); if (wasLocked) try { canvas.requestPointerLock()?.catch?.(() => {}); } catch {} };
const holdLetter = dt => { const l = home.letter; l.t += dt; const wide = W > H, th = Math.tan(camera.fov * PI / 360), D = .44, vis = 2 * th * D, sc = min((wide ? .83 : .78) * vis / l.H, .92 * vis * camera.aspect / l.W), up = ease((l.t - .1) / 1.1), op = ease((l.t - .75) / 1.0), fade = l.out >= 0 ? 1 - ease(l.out / .9) : 1, u = up * fade; focus = min(ease(l.t / 1.0), l.out >= 0 ? 1 - ease((l.out - .2) / .7) : 1);
  vA.set(0, (wide ? .040 : .055) * vis, -D).applyMatrix4(camera.matrixWorld); vB.copy(l.env3.position); vB.y += .04; vB.z += .02; l.grp.position.lerpVectors(vB, vA, u); l.grp.position.y += sin(u * PI) * .05; qA.setFromEuler(eul.set((l.rx || 0) - .02, l.ry || 0, 0)); qB.copy(camera.quaternion).multiply(qA); l.grp.quaternion.slerpQuaternions(qA.setFromEuler(eul.set(-.2, .1, 0)), qB, u); l.grp.scale.setScalar(mix(.62, sc, u)); l.fold(op * (l.out >= 0 ? 1 - ease(l.out / .55) : 1)); home.key.intensity = .36 * u; home.key.position.set(-.16, .24, -D + .34).applyMatrix4(camera.matrixWorld);
  if (l.t > 1.7 && l.out < 0 && !l.btn) { l.btn = 1; $('away').inert = false; $('away').classList.add('on'); }
  if (l.out >= 0 && (l.out += dt) > .95) { l.t = -1; l.out = -1; l.btn = 0; l.grp.visible = false; layer(l.grp, 0); home.key.intensity = 0; focus = 0; document.body.classList.remove('hold'); if (!l.read) { l.read = 1; if (world.gifts.some(g => !g.found) || !world.gifts.length) say('The plane is waiting for you, up the red stairs.', 7); } } };
let roomReady = null; const visit = async () => { if (boarding) return; boarding = true; mark(null); hush(); letGo(); await dark(true); if (!home.ready) { say('Coming in from the snow…', 60); try { await (roomReady ||= loadRoom()); } catch (e) { console.error(e); roomReady = null; } hush(); if (!home.ready) { await dark(false); boarding = false; say('The door is stuck. Check your connection and try again.', 6); return; } } enter('home', {x: 0, z: 1.62, yaw: PI, pitch: -.06}); await dark(false); boarding = false; if (!home.seen) { home.seen = 1; if (!reading()) say('There is a letter by the fire.', 6); } };
const hint = () => { const g = world.gifts.filter(g => !g.found).sort((a, b) => hypot(a.p.x - S.x, a.p.z - S.z) - hypot(b.p.x - S.x, b.p.z - S.z))[0]; if (g) say(g.hint, 9); };
let rain = -1, idle = 0;
// a found gift: it floats up to her, the lid lifts, and what is inside can be turned in the hand
let held1 = null, focus = 0; const layer = (o, n) => o.traverse(q => q.layers.set(n)), ease = x => { x = clamp(x); return x * x * (3 - 2 * x); }, back = x => { x = clamp(x) - 1; return 1 + 2.2 * x * x * x + 1.2 * x * x; };
const openGift = g => { if (held1 || g.found) return; const n = world.gifts.filter(q => q.found).length; g.found = true; held1 = {g, k: world.keep[n], n, t: 0, rx: 0, ry: 0, spin: 1, from: g.group.position.clone(), fq: g.group.quaternion.clone(), out: -1}; letGo(); S.vx = S.vz = 0; hush(); layer(g.group, 2); layer(held1.k.group, 2); g.glint.visible = false; bell([659.25, 987.77]); $('month').textContent = GIFTS[n].month; $('line').textContent = GIFTS[n].line; $('words').textContent = GIFTS[n].note; document.body.classList.add('hold'); wasLocked = document.pointerLockElement === canvas; if (wasLocked) freeMouse(); };
let wasLocked = false;
const keepIt = () => { if (!held1 || held1.out >= 0 || held1.t < 3.1) return; held1.out = 0; $('card').classList.remove('on'); $('card').inert = true; canvas.focus({preventScroll: true}); if (wasLocked) try { canvas.requestPointerLock()?.catch?.(() => {}); } catch {} };
const vA = new THREE.Vector3, vB = new THREE.Vector3, qA = new THREE.Quaternion, qB = new THREE.Quaternion, eul = new THREE.Euler;
const holdGift = dt => {
  const h = held1; if (!h) { if (reading()) return holdLetter(dt); focus = max(0, focus - dt * 2.5); return; } h.t += dt; const wide = W > H, D = .40, th = Math.tan(camera.fov * PI / 360), cx = wide ? .30 * th * camera.aspect * D : 0, cy = wide ? .012 : .30 * th * D, at = (x, y, z, v) => v.set(x, y, -z).applyMatrix4(camera.matrixWorld), {g, k, t} = h, fade = h.out >= 0 ? 1 - ease(h.out / .6) : 1;
  focus = min(ease(t / .9), fade); world.dust.visible = false; const up = ease(t / 1.15), sink = ease((t - 2.1) / 1.0), lid = ease((t - 1.35) / .75);
  at(cx, cy - .055 - sink * .62, D + .02, vA); g.group.position.lerpVectors(h.from, vA, up); g.group.position.y += sin(up * PI) * .06; qA.setFromEuler(eul.set(.42 * up, .55, 0)); qB.copy(camera.quaternion).multiply(qA); g.group.quaternion.slerpQuaternions(h.fq, qB, up);
  g.lid.position.set(lid * .10, g.H + lid * .16, -lid * .05); g.lid.position.y += sink * 1.1; g.lid.rotation.set(-lid * .5, 0, -lid * .7); const f = ease((t - 1.3) / .5) * (1 - sink); g.inner.color.setRGB(14 * f, 7.5 * f, 2.6 * f);
  const kk = clamp((t - 1.75) / 1.25), size = k.size * (wide ? 1.28 : .92); k.group.visible = kk > 0 && fade > 0; at(cx, cy + .012 - (1 - ease(kk)) * .075 - (1 - fade) * .16, D - (1 - fade) * .16, k.group.position); if (h.spin) h.ry = sin((t - 2.6) * .55) * .5 * ease((t - 2.6) / 2) + (1 - ease(kk)) * -2.6; k.group.quaternion.copy(camera.quaternion).multiply(qA.setFromEuler(eul.set(h.rx + .06, h.ry, 0))); k.group.scale.setScalar(max(.001, size * back(kk) * fade)); k.tick(t);
  world.key.intensity = 1.0 * focus; at(cx - .28, cy + .30, D - .22, world.key.position);
  if (t > 1.35 && !h.rang) { h.rang = 1; chime(); } if (t > 2.7 && !h.shown) { h.shown = 1; $('card').inert = false; $('card').classList.add('on'); }
  if (h.out >= 0 && (h.out += dt) > .62) { const n = h.n; k.group.visible = false; layer(g.group, 0); g.group.position.copy(h.from); g.group.quaternion.copy(h.fq); g.lid.position.set(.055, g.H - .012, .05); g.lid.rotation.set(.16, .5, -.42); g.inner.color.setRGB(0, 0, 0); world.key.intensity = 0; held1 = null; document.body.classList.remove('hold'); idle = 0; world.dust.visible = true; renderer.shadowMap.needsUpdate = true;
    if (n === 5) { rain = 0; chime(); swell(); setTimeout(() => say('That is all six. One more thing: your seat by the window.', 6), 900); setTimeout(() => { S.wait = 1; }, 6500); } else say(n === 0 ? 'Five more are hidden in here.' : n === 4 ? 'Only one left.' : `${['', '', 'Two', 'Three', 'Four'][5 - n]} left to find.`, 5); }
};
// a mark that sits on the thing within reach
const mark = p => { const m = $('mark'); if (!p) { m.classList.remove('on'); m.inert = true; return; } vA.copy(p).project(camera); let x = vA.x / 2, y = vA.y / 2; const a = max(W / H, 1), R = .25 * (1 + 1 / (a * a)), k = mLens.uniforms.k.value, X = x, Y = y; for (let i = 0; i < 4; i++) { const qx = W > H ? x : x * W / H, qy = W > H ? y * H / W : y, f = (1 + k * R) / (1 + k * (qx * qx + qy * qy)); x = X * f; y = Y * f; } m.style.transform = `translate(${clamp((x + .5) * W, 60, W - 60)}px,${clamp((.5 - y) * H, 70, H - 90)}px)`; m.classList.add('on'); m.inert = false; };
// boarding: the camera walks itself up the stairs and through the door, then on into the aisle
let steer = null; const walkTo = (pts, speed) => new Promise(done => steer = {pts, speed, done});
let boarding = false;
const board = async () => {
  if (boarding) return; boarding = true; mark(null); hush(); 
  if (S.y < 5) { $('fade').className = 'on'; await new Promise(f => setTimeout(f, still ? 50 : 850)); out.finish(); Object.assign(S, {x: -20.4, z: 36.2, yaw: PI / 2, cy: PI / 2, pitch: .16, cp: .16, vx: 0, vz: 0, wy: 0, wp: 0}); renderer.shadowMap.needsUpdate = true; $('fade').className = ''; await walkTo([[-16.6, 35], [-6, 35]], 2.7); }
  const w = walkTo([[-4.6, 35], [-3.55, 35]], 1.3); setTimeout(() => $('fade').className = 'on', still ? 0 : 500); await w; await new Promise(f => setTimeout(f, 500));
  if (!world.ready) { const tell = () => say(`Opening the cabin door… ${min(99, 100 * cabGot / cabNeed | 0)}%`, 90), iv = setInterval(tell, 400); tell(); try { await (cabinReady || startCabin()); } catch { try { await startCabin(); } catch { /* still no connection */ } } clearInterval(iv); hush(); }
  if (!world.ready) { Object.assign(S, {x: -8.5, z: 35, yaw: -PI / 2, cy: -PI / 2, vx: 0, vz: 0}); $('fade').className = ''; say('The cabin could not load. Check your connection, then try the door again.', 10); await new Promise(f => setTimeout(f, 600)); boarding = false; return; }
  enter('cabin', {x: 1.5, z: -8.55, yaw: 0, pitch: -.04}); S.was = 1; $('fade').className = ''; await walkTo([[1.5, -7.6]], .8); boarding = false; loadNight().catch(() => {}); if (world.gifts.some(g => !g.found)) say(S.met ? 'Welcome back. Look for blue boxes with a gold ribbon.' : `Merry Christmas, ${NAME}. Six gifts are hidden in this cabin. Look for blue boxes with a gold ribbon.`, 11); else say('Welcome back. Open the menu to take off again.', 8); S.met = 1;
};
const goTo = async name => { if (name === 'cabin') return board(); if (boarding) return; boarding = true; S.wait = 0; mark(null); letGo(); const from = place.name, night = from === 'home' || flying(), f = $('fade'); if (night) await dark(true); else { f.className = 'on'; await new Promise(r => setTimeout(r, still ? 50 : 900)); }
  if (seat && !flying()) stand(); if (flying()) { out.fly.land(); setHour(false); seat = null; panesNow(); document.body.classList.remove('fly'); if (engine) engine(null); }
  if (from === 'home') { const d = out.door, n = out.doorN; enter('out', {x: d.x + n.x * 2.9, z: d.z + n.z * 2.9, yaw: Math.atan2(n.x, n.z), pitch: 0}); } else { enter(name); if (world.gifts.length && world.gifts.every(g => g.found)) { out.celebrate(); lit = 0; } }
  if (night) await dark(false); else f.className = ''; boarding = false; }; let lit = -1;
const enter = (name, spot) => { if (reading()) { home.letter.out = .96; $('away').classList.remove('on'); $('away').inert = true; holdLetter(.01); } if (held1) { held1.out = Math.max(held1.out, .6); $('card').classList.remove('on'); $('card').inert = true; holdGift(.1); focus = 0; } place = PLACES[name]; const p = spot || (name === 'cabin' ? {x: 1.5, z: -7.75, yaw: 0, pitch: -.1} : S.was ? {x: -6.1, z: 35, yaw: -1.22, pitch: world.gifts.length && world.gifts.every(g => g.found) ? .24 : -.1} : out.spawn); if (name === 'cabin') S.was = 1; Object.assign(S, {x: p.x, z: p.z, yaw: p.yaw, pitch: p.pitch, cy: p.yaw, cp: p.pitch, vx: 0, vz: 0, wy: 0, wp: 0}); S.y = place.floorY(S.x, S.z); mEye.uniforms.key.value = place.key; mEye.uniforms.top.value = place.top; document.body.classList.toggle('in', name !== 'out'); mLens.uniforms.tint.value.fromArray(place.tint); mLens.uniforms.con.value = place.con; idle = 0; mark(null); renderer.shadowMap.needsUpdate = true; size(); };
$('stay').onclick = () => { endOff(); if (seat) say(coarse ? 'Use the left thumb to stand up and walk about.' : 'Walk to stand up. The windows are all yours.', 6); }; $('show').onclick = async () => { endOff(); if (flying()) { if (!seat) sit(); seat.free = 0; out.celebrate(); lit = 0; say('Look outside.', 4); return; } await goTo('out'); say('Look up.', 5); };
$('mark').onclick = () => { near?.act(); canvas.focus({preventScroll: true}); }; $('keep').onclick = keepIt; $('open').onclick = () => menu(true); $('resume').onclick = () => menu(false); $('sit').onclick = () => { menu(false); if (steer || boarding) return; seat ? stand() : sit(); canvas.focus({preventScroll: true}); }; $('up').onclick = () => { stand(); canvas.focus({preventScroll: true}); }; $('hint').onclick = () => { menu(false); hintKey(); }; $('song').onclick = () => { menu(false); playSong(); }; $('song2').onclick = playSong; $('away').onclick = foldLetter;
$('place').onclick = () => { menu(false); if (steer || boarding || $('fade').classList.contains('on')) return; place.name === 'out' ? board() : goTo('out'); }; $('sound').onclick = toggleOpeningSound;
const wob = (t, s) => sin(t * .83 + s) * .5 + sin(t * 1.71 + s * 2.3) * .3 + sin(t * 3.13 + s * 4.1) * .2;
// the opening shot walks by itself until someone takes over
const PATH = [[1.5, -7.75, 0, -.10, 0], [1.5, -5.6, .10, -.12, 3.2], [1.5, -4.1, -.62, -.20, 5.6], [1.5, -2.6, .18, -.05, 8], [1.5, -.6, .05, -.12, 11], [1.35, .5, -1.3, -.08, 13.5], [-1.4, .52, -2.4, -.1, 17], [-1.5, -.4, -3.14, -.14, 19], [-1.5, -3.4, -3.5, -.16, 23], [-1.5, -6.2, -3.0, -.04, 27], [-1.45, -7.6, -4.1, -.1, 29.5], [0, -7.7, -4.6, -.05, 32], [1.45, -7.75, -6.0, -.1, 35]];
const auto = dt => { tourT = (tourT + dt) % 35; let i = 0; while (i < PATH.length - 2 && PATH[i + 1][4] < tourT) i++; const a = PATH[i], b = PATH[i + 1], p = PATH[max(0, i - 1)], n = PATH[min(PATH.length - 1, i + 2)], u = (tourT - a[4]) / (b[4] - a[4]), H = k => { const m0 = (b[k] - p[k]) / max(1, b[4] - p[4]) * (b[4] - a[4]), m1 = (n[k] - a[k]) / max(1, n[4] - a[4]) * (b[4] - a[4]), q = u * u, c = q * u; return (2 * c - 3 * q + 1) * a[k] + (c - 2 * q + u) * m0 + (3 * q - 2 * c) * b[k] + (c - q) * m1; }; const x = H(0), z = H(1); S.vx = (x - S.x) / max(dt, .001); S.vz = (z - S.z) / max(dt, .001); if (hypot(S.vx, S.vz) > 3) S.vx = S.vz = 0; S.x = x; S.z = z; S.yaw = H(2); S.pitch = H(3); if (tourT < dt * 1.5) { S.cy = S.yaw; } };
let tick = 0; const gaze = {k: -1, t: 0, seen: {}}, HOMEDOOR = new THREE.Vector3(0, 1.15, 2.15), vD = new THREE.Vector3;
const move = dt => {
  T.value += dt; const t = T.value;
  const startX = S.x, startZ = S.z, startPlace = place;
  if (flying() && place.name === 'cabin' && $('menu').hidden) fly1(dt);
  if (seat) { S.vx = S.vz = 0; seat.t += dt; if (seat.free && (seat.idle += dt) > 4 && (ride.said < 4 || lit >= 0)) seat.free = 0; if (!flying()) travel(dt); if (hypot(joy.x, joy.y) > .5 && (ride.said > 3 || !flying())) stand(); else if (!seat.free && !flying()) { const k = 1 - exp(-dt * 1.3); S.yaw += (PI / 2 - S.yaw) * k; S.pitch += (-.03 - S.pitch) * k; } else if (!seat.free) { const k = 1 - exp(-dt * .9), F = out.fly.S; S.yaw += ((seat.t > 1.2 ? (W > H ? 1.56 : 1.76) : 2.2) - S.yaw) * k; S.pitch += ((lit >= 0 ? .03 : F.s < 440 ? 0 : F.s < 760 ? -.13 : F.s < 330 + out.fly.lap ? .10 : -.10) - S.pitch) * k * .7; } } else if (tour && !still && S.auto !== false) { if (place.name === 'cabin') auto(dt); } else if (!paused() && !holding()) {
    if (steer) { const [x, z] = steer.pts[0], d = hypot(x - S.x, z - S.z), y = Math.atan2(x - S.x, z - S.z), e = Math.atan2(sin(y - S.yaw), cos(y - S.yaw)); S.yaw += e * (1 - exp(-dt * 2.6)); S.pitch += (-.02 + (S.y > .3 && S.y < 6.9 ? .14 : 0) - S.pitch) * (1 - exp(-dt * 2)); const v = steer.speed; S.vx += (sin(y) * v - S.vx) * (1 - exp(-dt * 5)); S.vz += (cos(y) * v - S.vz) * (1 - exp(-dt * 5)); S.x += S.vx * dt; S.z += S.vz * dt; if (d < .35) { steer.pts.shift(); if (!steer.pts.length) { const q = steer; steer = null; q.done(); } } }
    else {
    let f = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0) - joy.y, r = (keys.d ? 1 : 0) - (keys.a ? 1 : 0) + joy.x; S.yaw += ((keys.arrowleft ? 1 : 0) - (keys.arrowright ? 1 : 0)) * dt * 1.7;
    const l = max(1, hypot(f, r)), sp = keys.shift ? place.run : place.speed, sy = sin(S.yaw), cy = cos(S.yaw), gx = (f * sy - r * cy) / l * sp, gz = (f * cy + r * sy) / l * sp, a = 1 - exp(-dt * 7); S.vx += (gx - S.vx) * a; S.vz += (gz - S.vz) * a;
    const nx = S.x + S.vx * dt, nz = S.z + S.vz * dt; if (inside(nx, nz)) { S.x = nx; S.z = nz; } else if (inside(S.x, nz)) { S.z = nz; S.vx *= .5; } else if (inside(nx, S.z)) { S.x = nx; S.vz *= .5; } else S.vx = S.vz = 0;
    }
  }
  const distance = hypot(S.x - startX, S.z - startZ);
  const v = place === startPlace && !seat && distance <= (place.run + .5) * dt ? distance / dt : 0;
  const previousStep = Math.floor(S.step);
  S.step += min(v, 1.25 + (v - 1.25) * .42, 2.7) * dt * 1.42;
  S.y += (place.floorY(S.x, S.z) - S.y) * (1 - exp(-dt * 12));
  S.amp += ((still ? 0 : clamp(v / 1.25, 0, 1.3)) - S.amp) * (1 - exp(-dt * 6));
  if (S.on && !paused() && !holding() && v > .25 && previousStep !== Math.floor(S.step)) foot(v);
  // the body turns first; a camera clipped to the chest trails, overshoots, settles
  const spring = (c, w, g) => { const k = 320, d = 31; S[w] += ((g - S[c]) * k - S[w] * d) * dt; S[c] += S[w] * dt; }; const o = S.cy, op = S.cp; for (let i = 0; i < 3; i++) { const q = dt; dt = q / 3; spring('cy', 'wy', S.yaw); spring('cp', 'wp', S.pitch); dt = q; }
  const ph = S.step * PI, A = S.amp, q = still ? 0 : 1, fall = abs(sin(ph)); // one step = half a cycle
  const y = S.y + (seat ? 1.185 : place.name === 'out' ? 1.52 : 1.36) + (fall - .6) * .026 * A + wob(t * .9, 1) * .004 * q, side = sin(ph) * .020 * A, sy = sin(S.cy), cy = cos(S.cy);
  camera.position.set(S.x - cy * side, y, S.z + sy * side);
  camera.rotation.set(S.cp + cos(ph * 2) * .005 * A + wob(t, 3) * .003 * q, S.cy + PI + sin(ph) * .007 * A + wob(t * .8, 5) * .004 * q, -sin(ph + .5) * .007 * A + wob(t * .7, 9) * .005 * q - S.wy * .012, 'YXZ'); if (seat && !still) { const F = out.fly.S, r = !flying() ? .06 : F.s < 122 ? min(1, F.v / 12) : .10; camera.position.y += r * .0022 * sin(T.value * 61) * sin(T.value * 7.3); camera.position.z += r * .0012 * sin(T.value * 47); } camera.updateMatrixWorld();
  const vy = (S.cy - o) / max(dt, .001), vp = (S.cp - op) / max(dt, .001) + sin(ph * 2) * .10 * A; if (!still) mLens.uniforms.vel.value.set(clamp(vy * .0105, -.05, .05), clamp(-vp * .012, -.03, .03)); // 1/60 s shutter
  holdGift(dt);
  // what is within reach
  near = null; const free = S.on && !steer && !boarding && !paused() && !holding();
  if (place.name === 'cabin') {
    let bd = 1.75; if (!seat) for (const g of world.gifts) if (!g.found) { const dx = g.p.x - S.x, dz = g.p.z - S.z, d = hypot(dx, dz), front = (dx * sy + dz * cy) / d; g.glint.scale.setScalar(max(.001, (still ? .035 : .02 + .035 * max(0, sin(t * 1.9 + g.p.z * 2)) ** 6) * clamp(6.5 - d))); if (d < bd && front > .45) { bd = d; near = {p: g.p, act: () => openGift(g)}; } }
    if (!seat && !near && (!world.isNight || flying())) { const dx = 2.7 - S.x, dz = SEAT_Z - S.z, d = hypot(dx, dz); if (d < 2.1 && (dx * sy + dz * cy) / d > .62) near = {p: vD.set(2.62, 1.02, SEAT_Z), act: sit, label: 'Sit by the window'}; }
    if (free && !seat && !near && !world.isNight && !world.toldSeat && (world.inT = (world.inT || 0) + dt) > 11 && !$('say').classList.contains('on')) { world.toldSeat = 1; say('There is a window seat for you on the right. Six places will pass by.', 7); }
    if (free && !world.isNight && !near && !seat) { let best = .978, k = -1; camera.getWorldDirection(vA); for (const q of world.panes) { if (q.p.distanceTo(camera.position) > 2.6) continue; vB.copy(q.p).sub(camera.position).normalize(); const f = vA.dot(vB); if (f > best) { best = f; k = q.k; } } if (k >= 0 && k === gaze.k) { gaze.t += dt; if (gaze.t > .7 && !$('say').classList.contains('on') && !(T.value - (gaze.seen[k] ?? -99) < 45)) { gaze.seen[k] = T.value; say(PLACES_TO_GO[k][1], 4.5); } } else { gaze.k = k; gaze.t = 0; } }
    if (S.wait && free) { S.wait = 0; takeOff(); }
    if (free && !seat && world.gifts.some(g => !g.found) && (idle += dt) > 55) { idle = 0; hint(); }
    if (rain >= 0) { rain += dt; world.rain(rain); }
  } else if (place.name === 'home') {
    HOME.flick.value = still ? 0 : .16 * (sin(t * 7.3) * .4 + sin(t * 13.7 + 1) * .35 + sin(t * 23.1 + 2) * .25) * (.6 + .4 * sin(t * 1.3)); if (vinylPlaying && !still) home.disc.rotation.y -= dt * 3.4; if (home.fire && !still) { const f = 1 + HOME.flick.value * 1.6; home.fire.intensity = 15 * f; if (home.boards) home.boards.visible = tier < 2; if (tier < 1 && !coarse && (home.n = (home.n || 0) + 1) % 3 === 0) { home.fire.position.set(.035 * sin(t * 9.1) + .02 * sin(t * 17.3), .46 + .04 * sin(t * 12.7), -2.02); renderer.shadowMap.needsUpdate = true; } } if (S.on && !paused() && Math.random() < dt * 5) crackle();
    let bd = 9; for (const [p, r, label, act] of [[home.letter.p, 1.75, 'Read', readLetter], [home.discP, 1.7, vinylLabel(), playSong], [HOMEDOOR, 1.5, 'Go back out', () => goTo('out')]]) { const dx = p.x - S.x, dz = p.z - S.z, d = hypot(dx, dz), front = (dx * sy + dz * cy) / d; if (d < r && front > .72 && d < bd) { bd = d; near = {p, act, label}; } }
  } else if (S.on && !boarding) {
    { const p = out.door, dx = p.x - S.x, dz = p.z - S.z, d = hypot(dx, dz); if (d < 4.4 && (dx * sy + dz * cy) / d > .55) near = {p: vD.set(p.x, p.y + 1.15, p.z), act: visit, label: 'Go in'}; if (free && d < 34 && !home.told && S.z < 58) { home.told = 1; say('Someone left a door open. Follow the candles.', 6); } if (d < 60 && !roomReady && T.value > (home.retry || 0)) roomReady = loadRoom().catch(e => { console.error(e); roomReady = null; home.retry = T.value + 15; }); }
    if (S.z < 60 && /^Follow the red/.test($('say').textContent)) hush(); if (S.was) idle = 0; else if (free && (idle += dt) > 32) { idle = 0; say(S.z > 60 ? 'Follow the red carpet to the plane.' : 'The red carpet leads up the stairs and into the plane.', 7); } if (steer || S.y > .5) idle = 0;
    if (lit >= 0 && !still) { const k = lit / .75 | 0; lit += dt; if ((lit / .75 | 0) !== k && k % 26 < 22) boom(); }
    if (!out.asked && S.z < 69) { out.asked = 1; out.unwrap(); swell(); }
    if (S.y > 6.9 && S.x > -5.4) { if (out.ready()) board(); else if (!out.asked) { out.asked = 1; out.unwrap(); } }
  }
  if (place.name === 'out') out.lod(S.x, S.z);
  if (out && place.name === 'out' && out.update(dt) && ++tick % 3 === 0) renderer.shadowMap.needsUpdate = true;
  if (near) { const s = near.label || 'Open'; if (s !== mark.s) { mark.s = s; $('mark').querySelector('em').firstChild.textContent = s + ' '; $('mark').setAttribute('aria-label', s === 'Open' ? 'Open the gift' : s); } }
  mark(free && near && !$('fade').classList.contains('on') ? near.p : null);
};
// ---- Synthesised air, steps, and a small music box in a large room ----
let ac, master, hall, hall2, nb, air, quiet = false;
const noiseBuf = () => { const b = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .97 + (Math.random() * 2 - 1) * .03; d[i] = l * 6; } return b; };
const tone = (h, t, len, vol, type = 'sine', att = .008, wet = .6, to = master) => { const o = ac.createOscillator(), g = ac.createGain(), w = ac.createGain(); o.type = type; o.frequency.value = h; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(.0002, t + len); w.gain.value = wet; o.connect(g); g.connect(to); g.connect(w); w.connect(to === master ? hall : hall2); o.start(t); o.stop(t + len + .1); };
const box1 = (h, t, v = .05, to = master) => { tone(h, t, 2.6, v, 'sine', .004, .6, to); tone(h * 2.76, t, .7, v * .22, 'sine', .003, .6, to); tone(h * 5.4, t, .22, v * .10, 'sine', .002, .6, to); };
const bell = l => { if (ac) l.forEach((h, i) => box1(h, ac.currentTime + i * .13, .07)); }, chime = () => bell([523.25, 659.25, 783.99, 1046.5, 1318.5]);
const swell = () => { if (ac) [130.81, 196, 261.63, 329.63, 392, 493.88].forEach((h, i) => tone(h, ac.currentTime + i * .12, 9, .045, 'triangle', 2.2, 1)); };
// An original little tune in two halves, written for this walk: [beat, semitones above middle C, beats]
const TUNE = [[0, 16, 1], [1, 19, 1], [2, 24, 1.5], [3.5, 23, .5], [4, 21, 1], [5, 19, 2], [8, 17, 1], [9, 21, 1], [10, 26, 1.5], [11.5, 24, .5], [12, 23, 1], [13, 19, 2], [16, 16, 1], [17, 19, 1], [18, 24, 1], [19, 28, 1], [20, 26, 1.5], [21.5, 24, .5], [22, 21, 2], [24, 17, .5], [24.5, 19, .5], [25, 21, 1], [26, 23, 1], [27, 26, 1], [28, 24, 3],
  [32, 21, 1], [33, 24, 1], [34, 28, 2], [36, 26, .5], [36.5, 24, .5], [37, 23, 1], [38, 19, 2], [40, 17, 1], [41, 21, 1], [42, 24, 2], [44, 23, .5], [44.5, 21, .5], [45, 19, 3], [48, 16, 1], [49, 19, 1], [50, 24, 1], [51, 28, 1], [52, 29, 1.5], [53.5, 28, .5], [54, 26, 2], [56, 24, .5], [56.5, 23, .5], [57, 21, 1], [58, 19, 1], [59, 23, 1], [60, 24, 4]];
const BASS = [[0, 7, 12, 16], [-3, 4, 9, 12], [2, 9, 14, 17], [-5, 2, 11, 14], [0, 7, 12, 16], [2, 9, 14, 17], [-7, 0, 9, 12], [0, 7, 12, 16], [-3, 4, 12, 16], [4, 7, 11, 14], [-7, 0, 9, 12], [-5, 2, 11, 14], [0, 7, 12, 16], [-7, 0, 9, 14], [-5, 2, 7, 11], [0, 7, 12, 19]];
const hz = n => 261.63 * 2 ** (n / 12), BEAT = .80, LOOP = 72; let beat0 = 0, next1 = 0, evs = null, band;
const scoreAllowed = () => S.on || openingSound.score;
const musicLevel = () => {
  if (!scoreAllowed()) return 0;
  if (document.body.classList.contains('tv')) return .13;
  if (!S.on) return .34;
  return place?.name === 'home' ? .85 : 1;
};
const updateMusicLevel = () => {
  if (!band) return;
  const level = musicLevel();
  band.gain.setTargetAtTime(vinylPlaying ? 0 : level, ac.currentTime, .35);
  hall2.gain.setTargetAtTime(vinylPlaying || !scoreAllowed() ? 0 : 1, ac.currentTime, .35);
};
const music = () => {
  if (!ac || document.hidden) return;
  const now = ac.currentTime;
  updateMusicLevel();
  if (!scoreAllowed()) return;
  if (!evs) { evs = []; for (const [b, n, l] of TUNE) evs.push([b, n, 0, l]); BASS.forEach((c, i) => c.forEach((n, k) => evs.push([i * 4 + k, n - 12, 1, 1]))); evs.sort((a, b) => a[0] - b[0]); beat0 = now + .45; next1 = 0; }
  while (next1 < evs.length) { const [b, n, low, l] = evs[next1], t = beat0 + b * BEAT; if (t > now + 1.6) return; if (t > now) { const j = Math.random() * .014; low ? box1(hz(n), t + j, .016 + Math.random() * .005, band) : box1(hz(n + 12), t + j, .036 + .006 * l + Math.random() * .008, band); if (low && !(b % 8)) tone(hz(n - 12), t, 7, .012, 'triangle', 1.4, .8, band); } next1++; } if (now > beat0 + (LOOP - 2) * BEAT) { beat0 = max(beat0 + LOOP * BEAT, now + .5); next1 = 0; } };
let engine = null; const crackle = () => { if (!ac) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + Math.random() * .1; s.buffer = nb; s.playbackRate.value = 3 + Math.random() * 3; f.type = 'highpass'; f.frequency.value = 900 + Math.random() * 2200; g.gain.setValueAtTime(.05 + Math.random() ** 3 * .30, t); g.gain.exponentialRampToValueAtTime(.0004, t + .012 + Math.random() * .05); s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 2, .1); };
const sound = context => { try { ac = context; master = ac.createGain(); master.gain.value = quiet ? 0 : 1; const cp = ac.createDynamicsCompressor(); master.connect(cp).connect(ac.destination); nb = noiseBuf(); band = ac.createGain(); band.gain.value = musicLevel(); band.connect(master); hall2 = ac.createGain(); hall = ac.createConvolver(); { const b = ac.createBuffer(2, ac.sampleRate * 3.2, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2; } hall.buffer = b; const g = ac.createGain(); g.gain.value = .55; hall.connect(g).connect(master); hall2.connect(hall); }
  { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), s2 = ac.createBufferSource(), f2 = ac.createBiquadFilter(), g2 = ac.createGain(); s.buffer = s2.buffer = nb; s.loop = s2.loop = true; f.type = 'lowpass'; f.frequency.value = 90; f2.type = 'bandpass'; f2.frequency.value = 300; f2.Q.value = .6; g.gain.value = g2.gain.value = 0; s.connect(f).connect(g).connect(master); s2.connect(f2).connect(g2).connect(master); s.start(); s2.start(0, 1.3); engine = F => { const t = ac.currentTime, run = F ? min(1, F.t / 5) : 0, sp = F ? min(1, F.v / 26) : 0, up = F ? F.up : 0; g.gain.setTargetAtTime(F ? (.25 * run + .95 * sp) * (1 - .62 * up) : 0, t, .3); g2.gain.setTargetAtTime(F ? (.05 * run + .30 * sp) * (1 - .55 * up) : 0, t, .3); f.frequency.setTargetAtTime(80 + 120 * sp, t, .4); f2.frequency.setTargetAtTime(240 + 420 * sp, t, .5); }; }
  const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; air = ac.createGain(); air.gain.value = 0; air.gain.setTargetAtTime(S.on ? .07 : .037, ac.currentTime, .72); s.connect(f).connect(air).connect(master); s.start(); music(); setInterval(music, 500); wake(); } catch (error) { console.error(error); ac = null; } };
const boom = (vol = 1) => { if (!ac) return; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + .25 + Math.random() * .4; s.buffer = nb; f.type = 'lowpass'; f.frequency.setValueAtTime(420, t); f.frequency.exponentialRampToValueAtTime(70, t + .7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.20 * vol, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + .9); s.connect(f).connect(g); g.connect(master); g.connect(hall); s.start(t, Math.random() * 2, 1); };
const wake = () => { if (ac && !document.hidden && ac.state !== 'running') ac.resume().catch(() => {}); }; addEventListener('pointerdown', wake); addEventListener('keydown', wake); document.addEventListener('visibilitychange', () => { if (!ac) return; document.hidden ? ac.suspend().catch(() => {}) : wake(); });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); freeMouse(); $('lost').hidden = false; }); $('reload').onclick = () => location.reload();
const arrival = () => {
  if (!ac) return;
  const source = ac.createBufferSource(), filter = ac.createBiquadFilter(), envelope = ac.createGain();
  const t = ac.currentTime;
  source.buffer = nb;
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(680, t);
  filter.frequency.exponentialRampToValueAtTime(220, t + .5);
  envelope.gain.setValueAtTime(.0001, t);
  envelope.gain.exponentialRampToValueAtTime(.18, t + .09);
  envelope.gain.exponentialRampToValueAtTime(.0001, t + .65);
  source.connect(filter).connect(envelope).connect(master);
  source.start(t, .5, .65);
};
const STEP_SURFACE = {
  out: {body: 135, texture: 1250, thump: .38, scuff: .24, tail: .17},
  cabin: {body: 115, texture: 680, thump: .30, scuff: .12, tail: .14},
  home: {body: 175, texture: 1050, thump: .35, scuff: .13, tail: .16}
};
const foot = speed => {
  if (!ac || ac.state !== 'running' || quiet || document.hidden) return;
  const surface = STEP_SURFACE[place.name], t = ac.currentTime;
  const strength = (.72 + .28 * clamp(speed / place.speed, 0, 1.4)) * (.87 + Math.random() * .26);
  const pitch = .88 + Math.random() * .24;
  const hit = (frequency, gain, attack, tail, rate) => {
    const source = ac.createBufferSource(), filter = ac.createBiquadFilter(), envelope = ac.createGain();
    source.buffer = nb;
    source.playbackRate.value = rate;
    filter.type = 'bandpass';
    filter.frequency.value = frequency * pitch;
    filter.Q.value = .7;
    envelope.gain.setValueAtTime(.0001, t);
    envelope.gain.exponentialRampToValueAtTime(gain * strength, t + attack);
    envelope.gain.exponentialRampToValueAtTime(.0001, t + tail);
    source.connect(filter).connect(envelope).connect(master);
    source.start(t, Math.random() * 2);
    source.stop(t + tail);
  };
  hit(surface.body, surface.thump, .008, surface.tail, 1.15);
  hit(surface.texture, surface.scuff, .012, surface.tail * .78, 3);
};

bindOpeningSound(({enabled, context}) => {
  quiet = !enabled;
  if (context && !ac) sound(context);
  else music();
  if (ac) master.gain.setTargetAtTime(quiet ? 0 : 1, ac.currentTime, .12);
  vinyl.muted = quiet;
  $('sound').textContent = quiet ? 'Turn sound on' : 'Turn sound off';
});
$('sound').hidden = !(window.AudioContext || window.webkitAudioContext);

$('go').onclick = () => {
  S.on = true;
  $('gate').classList.add('off');
  $('gate').inert = true;
  $('open').hidden = false;
  canvas.focus({preventScroll: true});
  startOpeningSound();
  if (air && ac) air.gain.setTargetAtTime(.07, ac.currentTime, .7);
  arrival();
  tour = false;
  if (!coarse) try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch {}
  if (place.name === 'cabin') {
    S.yaw %= 2 * PI;
    S.cy = S.yaw;
    S.wy = 0;
    if (!inside(S.x, S.z)) { S.x = 1.5; S.z = -7.75; }
  }
  setTimeout(() => {
    const invitation = place.name === 'cabin' ? 'Look for the six gifts with gold ribbons.' : 'Follow the lanterns along the red carpet.';
    const controls = coarse ? 'Left thumb to walk, right thumb to look.' : 'W A S D to walk, mouse to look.';
    say(invitation + ' ' + controls, 11);
  }, still ? 500 : 1600);
};
let last = 0, slow = 16, n = 0;
let was = null, good = 0, ups = 0; const frame = now => { requestAnimationFrame(frame); const dt = min(.05, (now - last) / 1000 || .016); if (place !== was) { was = place; n = -90; slow = 16; good = 0; }
  if (last && !document.hidden && now - last < 400 && ++n > 0) { slow = slow * .95 + (now - last) * .05; good = slow < 17.6 ? good + 1 : 0;
    if (n > 60 && slow > 26) { if (tier < 2) { tier++; out?.tier(tier); if (tier === 2) { main.samples = 2; main.dispose(); } size(); } else if (dpr > .75) { dpr = max(.75, dpr * .84); size(); } n = 0; slow = 16; good = 0; }
    else if (good > 900 && ups < 1 && (tier > 0 || dpr < fit() - .02)) { ups++; good = 0; n = -30; if (dpr < fit() - .02) dpr = fit(); else { tier--; out?.tier(tier); if (tier === 1) { main.samples = 4; main.dispose(); } } size(); } }
  last = now; move(dt); draw(dt); };
let cabinReady;
const startCabin = () => { scene.clear(); return cabinReady = load().then(() => { world.ready = true; }); };
try {
  await Promise.all(['300 30px Cormorant', '600 30px Cormorant', 'italic 500 30px Cormorant', '500 30px "Instrument Sans"', '400 60px "Homemade Apple"'].map(f => document.fonts.load(f))).catch(() => {}); const first = location.hash === '#cabin';
  if (window.__bake) await makeOut(); else await loadOut(); PLACES.out = outPlace(); if (first) await startCabin();
  enter(first ? 'cabin' : 'out'); move(.016); draw(9);
  window.__ready = true; openingReady();
  if (window.__test) window.__w = {S, move, draw, size, camera, renderer, scene, world, U, O, mLens, mEye, PLACES, enter, openGift, keepIt, menu, hint, held: () => held1, focus: () => focus, out: () => out, startCabin, setTour: v => { tour = v; }, rain: v => { rain = v; }, board, steering: () => steer, cur: () => place.name, home, visit, readLetter, foldLetter, takeOff, sit, stand, seat: () => seat, setHour, loadNight, loadRoom: () => roomReady ||= loadRoom(), ride, finale, goTo, airCam, HOME}; else { requestAnimationFrame(frame); if (!first) startCabin().catch(e => console.error(e)); }
} catch (e) { console.error(e); window.__failed = 1; openingFailed('The walk could not load. Check your connection and reload to try again.'); }
function outPlace() { return {name: 'out', scene: out.scene, inside: out.inside, floorY: out.floorY, speed: 3.1, run: 6.2, far: 1500, key: .125, top: 3.0, den: .0075, fall: 4, reach: 90, con: 1.36, tint: [.95, 1.01, 1.02]}; }
