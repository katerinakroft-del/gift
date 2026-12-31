import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, noise2, ss, lerp, clamp, TAU } from './util.js';
import { toon, facet, paint } from './style.js';

export const SUN = new THREE.Vector3(-0.85, 0.32, 0.16).normalize();
export const AX = 0.09;                       // плоскость выстрела
const TREE_Z = -42, TREE_R = 0.62, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), C = h => new THREE.Color(h);
const trunkR = y => TREE_R * (1 + 0.75 * Math.exp(-y * 2.1)) * (1 - 0.018 * y);
export const PIN = V(AX, 1.95, TREE_Z + trunkR(1.95) - 0.004);

export function groundY(x, z) {
  const side = ss(1.8, 10, Math.abs(x - AX)), d = Math.hypot(x - AX, z - TREE_Z), near = ss(0.8, 3, Math.hypot(x, z));
  return side * (noise2(x * 0.15 + 9, z * 0.15) * 1.7 - 0.35) + (noise2(x * 0.35 + z * 0.12, z * 0.8) - 0.45) * 0.17 * near + 0.3 * Math.exp(-d * d / 2.2) + 0.002;
}
const tris = list => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(v => [v.x, v.y, v.z]), 3)); g.computeVertexNormals(); return g; };
const bare = g => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; };

function pine(seed) {                          // ель: рваные ярусы из крупных граней, снег на лапах
  const r = rng(seed), out = [], needle = [C(0x2b4a48), C(0x365a53), C(0x223d40)], snow = [C(0xeef0ee), C(0xdfe5ea), C(0xf6f1ea)], under = C(0x1c3136);
  const tr = bare(new THREE.CylinderGeometry(0.05, 0.15, 1.9, 6)); tr.translate(0, 0.9, 0); out.push(paint(facet(tr), (c, p, n) => c.set(0x4a3a32).multiplyScalar(0.8 + r() * 0.4)));
  const L = 7; for (let i = 0; i < L; i++) {
    const k = i / (L - 1), n = Math.round(lerp(9, 6, k)) * 2, R = lerp(1.6, 0.42, Math.pow(k, 0.9)), h = lerp(1.45, 1.3, k), y = 1.0 + i * 0.86, off = r() * TAU, cx = (r() - 0.5) * 0.1, cz = (r() - 0.5) * 0.1, top = V(cx, y + h, cz), ct = V(cx, y + 0.12, cz), mid = [], ex = [], T = [], kind = [];
    for (let j = 0; j < n; j++) { const a = off + (j + (r() - 0.5) * 0.5) / n * TAU, tip = j % 2 === 0, q = R * (tip ? lerp(0.95, 1.25, r()) : lerp(0.55, 0.72, r())); ex.push(V(cx + Math.cos(a) * q, y - (tip ? lerp(0.12, 0.34, r()) : -0.02) * (1.2 - k * 0.5), cz + Math.sin(a) * q)); const m = R * 0.46; mid.push(V(cx + Math.cos(a) * m, y + h * 0.42 + (r() - 0.5) * 0.08, cz + Math.sin(a) * m)); }
    for (let j = 0; j < n; j++) { const e = (j + 1) % n; T.push(top, mid[e], mid[j]); kind.push(0); T.push(mid[j], mid[e], ex[j]); kind.push(1); T.push(mid[e], ex[e], ex[j]); kind.push(2); T.push(ex[j], ex[e], ct); kind.push(3); }
    out.push(paint(tris(T), (c, p, nn, f) => { const t = kind[f], s = t === 3 ? 0 : [0.42, 0.62, 0.78][t]; c.copy(t === 3 ? under : r() < s ? snow[(r() * 3) | 0] : needle[(r() * 3) | 0]); }));
  }
  return mergeGeometries(out);
}
function snag(seed) {                          // высокий сухой ствол
  const r = rng(seed), g = new THREE.CylinderGeometry(0.075, 0.2, 14, 6, 9), p = g.attributes.position; g.translate(0, 7, 0);
  const jx = Array.from({ length: 12 }, () => (r() - 0.5) * 0.16); for (let i = 0; i < p.count; i++) { const l = Math.round(p.getY(i) / 14 * 9); p.setX(i, p.getX(i) + jx[l]); p.setZ(i, p.getZ(i) + jx[(l + 5) % 10] || 0); }
  const cols = [C(0x4b3d38), C(0x5c4a41), C(0x3a302f)], sn = C(0xe6eaee), out = [paint(facet(bare(g)), (c, q, n) => { c.copy(cols[(r() * 3) | 0]); if (n.x < -0.35 && r() < 0.5) c.lerp(sn, 0.85); })];
  for (let i = 0; i < 9; i++) { const l = 0.5 + r() * 1.3, b = bare(new THREE.ConeGeometry(0.045, l, 4)); b.translate(0, l / 2, 0); b.rotateZ(1.0 + r() * 0.5); b.rotateY(r() * TAU); b.translate(jx[(3 + i) % 10], 3.6 + i * 1.1, jx[(8 + i) % 10]); out.push(paint(facet(b), (c, q, n) => c.copy(n.y > 0.45 && r() < 0.7 ? sn : cols[(r() * 3) | 0]))); }
  return mergeGeometries(out);
}
function rock(seed) {
  const r = rng(seed), g = bare(new THREE.IcosahedronGeometry(0.6, 1)), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.72 + 0.56 * noise2(x * 2.3 + seed, z * 2.3 + y * 1.7); p.setXYZ(i, x * k * 1.35, Math.max(-0.2, y * k * 0.85), z * k); }
  const s = [C(0x5d6672), C(0x4c545f), C(0x6d7580)]; return paint(facet(g), (c, q, n) => { c.copy(n.y > 0.42 ? C(0xeceff0) : s[(r() * 3) | 0]); });
}
function bigTree() {
  const grp = new THREE.Group(), H = 17, RS = 46, r = rng(9), rows = []; let y = -0.1; while (y < H) { rows.push(y); y += y < 4 ? 0.2 + r() * 0.12 : 0.7; } rows.push(H);
  const at = (i, j) => { const a = ((i % RS) / RS + 0) * TAU + (noise2(i % RS * 1.7, j * 0.9 + 3) - 0.5) * 0.13, h = rows[j] + (j && j < rows.length - 1 ? (noise2(i % RS * 2.3 + 9, j * 1.9) - 0.5) * 0.3 : 0), nx = Math.cos(a) * 4.4, nz = Math.sin(a) * 4.4, n = Math.abs(noise2(nx + 40 + Math.sin(h * 0.9) * 0.6, nz + h * 0.5 + 70) - 0.5) * 2, root = Math.exp(-h * 2.1) * (0.5 + 0.5 * Math.sin(a * 5 + 1)) * 0.55, R = trunkR(h) * (1 + root) - 0.075 * (1 - Math.pow(n, 0.6)); return V(Math.cos(a) * R, h, Math.sin(a) * R); };
  const T = []; for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < RS; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); if (noise2(i * 3.7, j * 5.1) > 0.5) T.push(a, c, b, b, c, d); else T.push(a, c, d, a, d, b); }
  const br = [C(0x7a6353), C(0x655144), C(0x524138), C(0x8b7360)], sn = C(0xeef1f3), g = paint(tris(T), (c, p, n) => { const a = Math.atan2(p.z, p.x), rad = Math.hypot(p.x, p.z), deep = trunkR(p.y) - rad; c.copy(deep > 0.052 ? C(0x372c28) : br[(noise2(a * 5, p.y * 1.3) * 2.2 + r() * 1.8) | 0]); if (Math.sin(a + 2.85) * 0.5 + (noise2(a * 3 + 3, p.y * 1.5) - 0.5) * 1.6 + 0.9 * Math.exp(-p.y * 1.5) + n.y * 0.8 > 0.62) c.lerp(sn, 0.92); });
  const m = new THREE.Mesh(g, toon({ vertexColors: true }, { size: 0.55, k: 0.3 })); m.castShadow = m.receiveShadow = true; grp.add(m);
  const bm = toon({ vertexColors: true }, { size: 0.5, k: 0.2 }), list = []; for (let i = 0; i < 13; i++) { const len = 2 + r() * 2.4, b = bare(new THREE.CylinderGeometry(0.03, 0.15 - i * 0.006, len, 5, 3)); b.translate(0, len / 2, 0); b.rotateZ(1.05 + r() * 0.25); b.rotateY(i * 2.4 + r()); b.translate(0, 4.2 + i * 0.85, 0); list.push(paint(facet(b), (c, p, n) => c.copy(n.y > 0.3 ? sn : br[(r() * 3) | 0]))); }
  const bM = new THREE.Mesh(mergeGeometries(list), bm); bM.castShadow = true; grp.add(bM); grp.position.set(AX, 0, TREE_Z); return grp;
}
function mountains(R, hmin, hmax, seed, haze) {
  const n = 46, r = rng(seed), T = [], P = []; for (let i = 0; i < n; i++) { const a = (i + (r() - 0.5) * 0.4) / n * TAU, h = lerp(hmin, hmax, Math.pow(noise2(i * 0.55 + seed, seed), 1.4)) * (i % 2 ? 0.74 : 1.08), m = [V(Math.cos(a) * R, -4, Math.sin(a) * R), V(Math.cos(a + 0.04) * R * 0.985, h * lerp(0.32, 0.55, r()), Math.sin(a + 0.04) * R * 0.985), V(Math.cos(a) * R * 1.02, h, Math.sin(a) * R * 1.02)]; P.push(m); }
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; for (let k = 0; k < 2; k++) T.push(a[k], b[k], a[k + 1], b[k], b[k + 1], a[k + 1]); }
  const lit = C(0xf0c3a0), sh = C(0x6f819b), hz = C(0xa89aa6); return paint(tris(T), (c, p, nn) => { const l = Math.abs(nn.dot(SUN)); c.copy(sh).lerp(lit, l > 0.62 ? 0.85 : l > 0.35 ? 0.42 : 0.06).lerp(hz, clamp(haze + 0.5 * (1 - p.y / hmax))); });
}

export function buildWorld(scene, lite) {
  const U = { uDim: { value: 0 }, uSun: { value: SUN } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: U,
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform float uDim; uniform vec3 uSun;
      float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ return vn(p)*.55+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.15; }
      void main(){
        vec3 n=normalize(d); float y=max(n.y,0.), s=max(dot(n,uSun),0.), a=atan(n.z,n.x);
        float yy=y+(fb(vec2(a*2.6,n.y*5.))-.5)*.11;
        vec3 zen=vec3(.030,.062,.115), up=vec3(.082,.150,.225), mid=vec3(.27,.29,.36), hor=vec3(.66,.43,.33);
        vec3 c=mix(hor,mid,smoothstep(.02,.22,yy)); c=mix(c,up,smoothstep(.17,.45,yy)); c=mix(c,zen,smoothstep(.42,.85,yy));
        c+=vec3(1.,.38,.10)*pow(s,5.)*.5*(1.-smoothstep(.1,.7,y));
        float cl=fb(vec2(a*3.2+1.,n.y*17.)), cs=smoothstep(.50,.56,cl)*smoothstep(.02,.1,y)*(1.-smoothstep(.34,.5,y));
        vec3 cc=mix(vec3(.36,.30,.36),vec3(1.05,.56,.32),smoothstep(.0,.9,s)*.9+.1); c=mix(c,cc,cs*.62); c=mix(c,cc*1.25,smoothstep(.60,.64,cl)*cs*.45);
        c+=vec3(1.,.46,.14)*pow(s,70.)*.75+vec3(1.,.78,.46)*smoothstep(.9988,.9992,s)*4.;
        vec2 g=vec2(a*60.,n.y*90.), id=floor(g), f=fract(g)-.5; c+=step(.97,h21(id))*step(abs(f.x)+abs(f.y),.13)*smoothstep(.32,.7,y)*(.5+.5*uDim)*vec3(.85,.92,1.);
        c=mix(c,c*vec3(.10,.13,.20),uDim); gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
  const far = new THREE.Group(), fm = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }); far.add(new THREE.Mesh(mountains(150, 16, 52, 4, 0.34), fm), new THREE.Mesh(mountains(112, 7, 27, 11, 0.1), fm)); far.children.forEach(m => { m.frustumCulled = false; m.renderOrder = -9; }); scene.add(far);

  const fogA = C(0xa89fae), fogB = C(0x0b1119); scene.fog = new THREE.FogExp2(fogA.clone(), 0.0165);
  const hemi = new THREE.HemisphereLight(0x9db6d2, 0x7d869c, 1.9); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffb27c, 4.2); sun.castShadow = true; sun.shadow.mapSize.setScalar(lite ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 70 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0xc7d3ea, 0.95); fill.position.set(3, 2.2, 4); scene.add(fill);

  // снег: неровная сетка, у тропы грани мельче
  const NX = 64, NZ = 104, r = rng(77), gp = [], q = (i, j) => gp[j * (NX + 1) + i]; for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const u = i / NX * 2 - 1, x = AX + Math.sign(u) * Math.pow(Math.abs(u), 1.55) * 80 + (r() - 0.5) * (0.12 + Math.abs(u) * 1.1), z = lerp(20, -92, j / NZ) + (r() - 0.5) * 0.7; gp.push(V(x, groundY(x, z), z)); }
  const T = []; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = q(i, j), b = q(i + 1, j), c = q(i, j + 1), d = q(i + 1, j + 1); if ((i * 7 + j * 3) % 2) T.push(a, b, c, b, d, c); else T.push(a, b, d, a, d, c); }
  const sc = [C(0xf0efec), C(0xe7eaed), C(0xf5f0e8)], ground = new THREE.Mesh(paint(tris(T), c => c.copy(sc[(r() * 3) | 0])), toon({ vertexColors: true }, { size: 2.6, k: 0.12, top: true })); ground.receiveShadow = true; scene.add(ground);

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = V(), Sc = V(), mat = toon({ vertexColors: true }, { size: 0.9, k: 0.26 });
  const free = (x, z, rad) => {
    const dx = Math.abs(x - AX); if (z > -44 && z < 5 && dx < 1.55 + rad) return false; if (x > 0 && x < 7.5 && z > -8 && z < 6) return false; if (Math.hypot(x, z) < 3.6) return false;
    for (const [ox, oz, fr] of [[0, 0, 17], [AX, TREE_Z + 1, 13]]) { const ax = -(x - ox) * 0.983 + (z - oz) * 0.185, lat = Math.abs((x - ox) * 0.185 + (z - oz) * 0.983); if (ax > 0 && ax < fr && lat < 0.7 + rad) return false; }     // просвет для солнца
    if (Math.hypot(x - AX, z - TREE_Z) < 3.2 + rad) return false; return !(dx < 3 && z < -38 && z > -44);
  };
  const scatter = (geo, n, rad, smin, smax, xr, cast) => {
    const im = new THREE.InstancedMesh(geo, mat, n); let k = 0, guard = 0;
    while (k < n && guard++ < n * 60) { const x = AX + (r() - 0.5) * 2 * xr * Math.pow(r(), 0.45), z = lerp(14, -72, r()), s = lerp(smin, smax, r()); if (!free(x, z, rad * s)) continue; E.set((r() - 0.5) * 0.09, r() * TAU, (r() - 0.5) * 0.09); Q.setFromEuler(E); P.set(x, groundY(x, z) - 0.1, z); Sc.set(s, s * lerp(0.95, 1.4, r()), s); im.setMatrixAt(k++, M.compose(P, Q, Sc)); }
    im.count = k; im.castShadow = cast; im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
  };
  scatter(pine(1), lite ? 80 : 115, 1.7, 0.7, 1.45, 30, true); scatter(pine(2), lite ? 80 : 115, 1.7, 0.6, 1.6, 34, false); scatter(snag(3), 60, 0.2, 0.8, 1.3, 14, true); scatter(rock(5), 34, 0.9, 0.35, 1.25, 12, true); scene.add(bigTree());

  const c = new THREE.Color();
  return {
    setDim(k) { U.uDim.value = k; scene.fog.color.copy(c.copy(fogA).lerp(fogB, k)); scene.fog.density = lerp(0.0165, 0.05, k); const m = Math.pow(1 - k, 1.6); hemi.intensity = 0.1 + 1.8 * m; sun.intensity = 0.04 + 4.16 * m; fill.intensity = 0.05 + 0.9 * m; fm.color.setScalar(lerp(1, 0.09, k)); },
    follow(cam, focus) { sky.position.copy(cam.position); far.position.set(cam.position.x, 0, cam.position.z); const s = 0.5; P.set(Math.round(focus.x / s) * s, Math.round(focus.y / s) * s, Math.round(focus.z / s) * s); sun.target.position.copy(P); sun.position.copy(P).addScaledVector(SUN, 34); },
    sun,
  };
}
