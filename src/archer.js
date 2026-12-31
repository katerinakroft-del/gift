import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { track, lerp, clamp, ss, rng, TAU } from './util.js';
import { AX, groundY } from './world.js';
import { toon, facet, paint, furRing } from './style.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), QU = () => new THREE.Quaternion(), UP = V(0, 1, 0), X = V(1, 0, 0), Z = V(0, 0, 1);
export const NOCK_Y = 0.078, ARROW_LEN = 0.78, RX = AX - 0.1;
const mesh = (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent?.add(m); return m; };
const tmp = V(), tmp2 = V();
function between(m, a, b) { tmp.copy(b).sub(a); const l = tmp.length() || 1e-5; m.position.copy(a); m.quaternion.setFromUnitVectors(UP, tmp.divideScalar(l)); m.scale.set(1, l, 1); }
const basis = (a, b) => { const x = a.clone().normalize(), y = b.clone().addScaledVector(x, -b.dot(x)).normalize(), z = x.clone().cross(y); return QU().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };
const turn = (a0, b0, a1, b1) => basis(a1, b1).multiply(basis(a0, b0).invert());   // поворот, переводящий пару направлений в другую

// ---------- рекурсивный лук. В покое тетива — прямая между загибами и ложится на концы плеч; при натяжении сходит с них
class Bow {
  constructor() {
    this.g = new THREE.Group(); this.N = 19; this.R = 6; const tri = (this.N - 1) * this.R * 2 * 3, OX = this.ox = 0.024;
    const wood = toon({ color: 0xc99650, side: THREE.DoubleSide }, { size: 0.3, k: 0.28 }), dyn = (n, m) => { const g = new THREE.BufferGeometry(); for (const a of ['position', 'normal']) g.setAttribute(a, new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const o = mesh(g, m, this.g); o.frustumCulled = false; return o; };
    this.limbs = [dyn(tri, wood), dyn(tri, wood)]; this.S = 9; this.str = [0, 1].map(() => dyn(this.S * 4 * 2 * 3, toon({ color: 0x2e2622 }, { size: 0.1, k: 0 })));
    // рукоять: шейка под ладонь, утолщения, полка для стрелы; рукоять сбоку от плоскости стрелы
    const sec = [[-0.135, 0.004, 0.011, 0.007, 0], [-0.112, -0.006, 0.0155, 0.017, 0], [-0.078, -0.016, 0.0165, 0.021, 0], [-0.045, -0.007, 0.0135, 0.0175, 0], [0, 0, 0.0145, 0.0165, 0], [0.032, -0.005, 0.0135, 0.0175, 0.001], [0.043, -0.012, 0.0105, 0.021, 0.022], [0.098, -0.014, 0.0105, 0.02, 0.022], [0.118, -0.006, 0.013, 0.0165, 0.004], [0.142, 0.004, 0.011, 0.007, 0]];
    const T = [], q = (i, j) => { const [y, z, w, d, ex] = sec[i], a = (j + 0.5) / 8 * TAU; return V(OX + ex + Math.cos(a) * w, y, z + Math.sin(a) * d); }; for (let i = 0; i < sec.length - 1; i++) for (let j = 0; j < 8; j++) { const a = q(i, j), b = q(i, j + 1), c = q(i + 1, j), d = q(i + 1, j + 1); T.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T.flatMap(v => v.toArray()), 3)); g.computeVertexNormals(); const W = [0x5a3320, 0x6e4128, 0x4a2a1b].map(c => new THREE.Color(c)), red = new THREE.Color(0x9c2f26); paint(g, (c, p, n, k) => c.copy(Math.abs(p.y) < 0.03 && n.z > 0.2 ? red : W[k % 3])); mesh(g, toon({ vertexColors: true }, { size: 0.12, k: 0.3 }), this.g);
    const gold = toon({ color: 0xd2a852 }); for (const y of [-0.12, 0.12]) { const b = mesh(facet(new THREE.CylinderGeometry(0.0065, 0.0065, 0.01, 6)), gold, this.g); b.rotation.x = Math.PI / 2; b.position.set(OX, y, 0.018); }
    this.pts = Array.from({ length: this.N }, () => ({ x: 0, y: 0, z: 0, a: 0, h: 0 })); this.nock = V(); this.curve(0.27); this.brace = Math.max(...this.pts.map(p => p.z + p.h)); this.nockTo(this.brace); this.L = this.path(this.brace); this.set(0);
  }
  curve(k) {                                   // k — изгиб плеч; концы загнуты от стрелка
    let y = 0.112, z = -0.002; const n = this.N - 1, ds = 0.58 / n, rec = lerp(1.22, 0.95, clamp((k - 0.2) / 1.2));
    for (let i = 0; i <= n; i++) { const s = i / n, a = 0.31 + k * (0.3 + s) - rec * ss(0.6, 1, s), o = this.pts[i]; o.x = this.ox * (1 - ss(0.03, 0.42, s)); o.y = y; o.z = z; o.a = a; o.h = lerp(0.0095, 0.0042, s) + 0.0042; y += Math.cos(a) * ds; z += Math.sin(a) * ds; }
    this.ty = this.pts[n].y; this.tz = this.pts[n].z;
  }
  nockTo(z) { this.nock.set(0, NOCK_Y, z); }
  touch(zn, yn) { let b = -1e9, k = this.N - 1; for (let i = (this.N / 2) | 0; i < this.N; i++) { const p = this.pts[i], q = (p.z + p.h - zn) / (p.y - yn); if (q > b) { b = q; k = i; } } return k; }     // точка схода тетивы с плеча
  path(zn) { const k = this.touch(zn, NOCK_Y), p = this.pts; let L = Math.hypot(p[k].y - NOCK_Y, p[k].z + p[k].h - zn); for (let i = k; i < this.N - 1; i++) L += Math.hypot(p[i + 1].y - p[i].y, p[i + 1].z + p[i + 1].h - p[i].z - p[i].h); return L; }
  set(draw) {
    const zn = this.brace + draw; this.nockTo(zn); let lo = -0.1, hi = 2.6; for (let i = 0; i < 18; i++) { const k = (lo + hi) / 2; this.curve(k); if (this.path(zn) > this.L) lo = k; else hi = k; }
    const q = (i, j, s, out) => { const k = i / (this.N - 1), w = lerp(0.0185, 0.0075, k), th = lerp(0.0095, 0.0042, k), o = this.pts[i], f = (j + 0.5) / this.R * TAU, u = Math.cos(f) * w, v = Math.sin(f) * th; return out.set(o.x + u, (o.y - Math.sin(o.a) * v) * s, o.z + Math.cos(o.a) * v); }, a = V(), b = V(), c = V(), d = V(), n = V();
    const put = (m, t, u, v, w) => { const p = m.geometry.attributes.position, nn = m.geometry.attributes.normal; n.copy(v).sub(u).cross(tmp.copy(w).sub(u)).normalize(); for (const e of [u, v, w]) { p.setXYZ(t, e.x, e.y, e.z); nn.setXYZ(t++, n.x, n.y, n.z); } return t; }, done = m => { m.geometry.attributes.position.needsUpdate = m.geometry.attributes.normal.needsUpdate = true; };
    this.limbs.forEach((m, h) => { const s = h ? -1 : 1; let t = 0; for (let i = 0; i < this.N - 1; i++) for (let j = 0; j < this.R; j++) { q(i, j, s, a); q(i, j + 1, s, b); q(i + 1, j, s, c); q(i + 1, j + 1, s, d); if (h) { t = put(m, t, a, b, c); t = put(m, t, b, d, c); } else { t = put(m, t, a, c, b); t = put(m, t, b, c, d); } } done(m); });
    this.line = this.str.map((m, h) => { const s = h ? -1 : 1, k = this.touch(zn, NOCK_Y * s), P = [this.nock.clone()]; for (let i = 0; i < this.S; i++) { const p = this.pts[Math.min(this.N - 1, k + Math.round(i * (this.N - 1 - k) / (this.S - 1)))]; P.push(V(p.x, p.y * s, p.z + p.h)); }
      let t = 0; const R = 0.0021, o = (p, j, v) => v.set(p.x + [R, 0, -R, 0][j % 4], p.y, p.z + [0, R, 0, -R][j % 4]); for (let i = 0; i < this.S; i++) for (let j = 0; j < 4; j++) { o(P[i], j, a); o(P[i], j + 1, b); o(P[i + 1], j, c); o(P[i + 1], j + 1, d); t = put(m, t, a, c, b); t = put(m, t, b, c, d); } done(m); return P; });
  }
}

export function makeArrow() {                  // остриё в начале координат, древко уходит в +Z
  const g = new THREE.Group(), L = ARROW_LEN, T = (c, o) => toon({ color: c, ...o }, { size: 0.12, k: 0.22 });
  const cyl = (r0, r1, h, n, z, m) => { const c = mesh(facet(new THREE.CylinderGeometry(r0, r1, h, n)), m, g); c.rotation.x = Math.PI / 2; c.position.z = z; return c; };
  cyl(0.0058, 0.0058, L - 0.05, 6, 0.05 + (L - 0.05) / 2, T(0xdcb377)); const steel = T(0xb9c6d6, { emissive: 0x3c4658 });
  const tip = mesh(facet(new THREE.ConeGeometry(0.0125, 0.07, 4)), steel, g); tip.rotation.x = -Math.PI / 2; tip.position.z = 0.035; tip.scale.x = 1.25; cyl(0.0082, 0.0068, 0.032, 6, 0.08, steel); cyl(0.0078, 0.007, 0.024, 6, L - 0.01, T(0xc23a34));
  const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.03, 0.026); sh.lineTo(0.07, 0.03); sh.lineTo(0.125, 0.026); sh.lineTo(0.118, 0); sh.closePath(); const fg = new THREE.ShapeGeometry(sh); fg.rotateY(-Math.PI / 2);
  [0xc23a34, 0xc23a34, 0xe6b63e].forEach((c, i) => { const f = mesh(fg, T(c, { side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.18 }), g); f.position.z = L - 0.155; f.rotation.z = i * TAU / 3 + Math.PI; f.translateY(0.004); });
  for (const [z, c] of [[L - 0.175, 0x2f5f94], [L - 0.19, 0xefe8d6]]) cyl(0.0064, 0.0064, 0.011, 6, z, T(c));
  return g;
}

// ---------- движения. Положения — в метрах, 0 по Z — точка, где стоит лучница, цель в −Z
const GY = 1.452, T0 = 5.55, T1 = 7.25, REL = 8.6;      // высота рукояти, начало и конец натяжения, выстрел
const T = {
  pel: track([[0, [0, 0.965, 0]], [1.25, [0.02, 0.915, 0.05]], [1.9, [0, 0.975, -0.05]], [2.8, [0, 0.962, 0]], [4.4, [0, 0.955, 0]]]),
  yawP: track([[0, 0.1], [1.25, 0.05], [2, 0.08], [2.9, 0], [4.4, -1.3]]), yawC: track([[0, 0.14], [1.25, -0.28], [1.95, 0.22], [2.9, 0], [4.4, -0.55], [5.6, -0.6], [6.4, -1.0], [7.2, -1.3], [8.6, -1.32], [8.85, -1.22], [9.5, -1.22]]),
  lean: track([[0, 0.02], [1.25, -0.07], [1.9, 0.12], [2.6, 0.05], [4.4, 0]]), headY: track([[0, -0.32], [0.7, -0.22], [1.6, 0], [4.4, -0.03]]), headP: track([[0, 0.05], [0.6, 0.12], [1.35, 0], [2.2, -0.42], [2.9, -0.3], [4.4, 0.0], [8.6, 0.03]]), headR: track([[0, 0.05], [1, 0], [5.4, 0.04], [7.2, 0.17], [8.6, 0.17], [9.1, 0.08]]),
  lf: track([[0, [-0.115, 0, -0.04]], [2.9, [-0.115, 0, -0.04]], [4.3, [0.02, 0, -0.2]]]), rf: track([[0, [0.115, 0, 0.09]], [2.9, [0.115, 0, 0.09]], [4.3, [0, 0, 0.2]]]), fyL: track([[0, 0.2], [2.9, 0.2], [4.3, -1.15]]), fyR: track([[0, -0.18], [2.9, -0.18], [4.3, -1.6]]),
};
// ключи кисти: время, положение запястья, направление пальцев, куда смотрит ладонь
const handKeys = k => k.map(([t, p, f, n]) => ({ t, p: V(...p), f: V(...f).normalize(), n: V(...n), q: basis(V(...f), V(...n)) }));
const RH = handKeys([[0, [0.262, 1.17, -0.235], [-1, 0.07, -0.06], [0, 0, 1]], [0.5, [0.268, 1.18, -0.24], [-1, 0.08, -0.08], [0, 0, 1]], [0.85, [0.335, 1.07, -0.235], [-0.5, -0.3, -0.82], [-0.85, 0, 0.52]], [1.1, [0.37, 0.985, -0.06], [-0.02, -0.86, -0.5], [-1, 0, 0]], [1.32, [0.385, 1.0, 0.18], [0.03, -0.9, 0.43], [-1, 0, 0]], [1.62, [0.33, 1.02, -0.2], [0, -0.55, -0.83], [-1, 0, 0]], [1.9, [0.2, 1.78, -0.23], [0, 0.82, -0.57], [-1, 0, 0]], [2.2, [0.17, 1.72, -0.3], [-0.1, 0.6, -0.8], [-1, 0, 0]], [2.9, [0.29, 1.02, -0.12], [0, -0.93, -0.37], [-1, 0, 0]], [4.4, [0.29, 1.02, -0.12], [0, -0.93, -0.37], [-1, 0, 0]]]);
const LH = handKeys([[0, [-0.31, 0.99, -0.07], [-0.12, -0.98, 0.1], [0.8, 0, 0.6]], [1.25, [-0.38, 1.03, -0.17], [-0.24, -0.95, 0.02], [0.86, 0, 0.5]], [1.9, [-0.4, 1.02, -0.09], [-0.24, -0.97, 0.06], [0.9, 0, 0.43]], [2.9, [-0.31, 0.99, -0.07], [-0.12, -0.98, 0.1], [0.8, 0, 0.6]]]);
const hp = V(), hq = QU();
function handAt(K, t) { let i = 0; while (i < K.length - 2 && t > K[i + 1].t) i++; const a = K[i], b = K[i + 1], k = clamp((t - a.t) / (b.t - a.t)), e = k * k * (3 - 2 * k), v = i => i > 0 && i < K.length - 1 ? tmp.copy(K[i + 1].p).sub(K[i - 1].p).divideScalar(K[i + 1].t - K[i - 1].t).clone() : V();
  const h = b.t - a.t, m0 = v(i), m1 = v(i + 1), k2 = k * k, k3 = k2 * k; hp.copy(a.p).multiplyScalar(2 * k3 - 3 * k2 + 1).addScaledVector(m0, (k3 - 2 * k2 + k) * h).addScaledVector(b.p, -2 * k3 + 3 * k2).addScaledVector(m1, (k3 - k2) * h); hq.slerpQuaternions(a.q, b.q, e); }

const FING = ['index', 'middle', 'ring', 'pinky'];
export class Archer {
  constructor(scene, gltf, lite) {
    this.lite = lite; this.faceGlow = { value: 0.55 }; this.hairGlow = { value: 0.16 };
    const g = this.g = new THREE.Group(); g.position.x = RX; scene.add(g); gltf.scene.updateMatrixWorld(true);
    this.rig(gltf, g); this.sew(g);
    this.bow = new Bow(); g.add(this.bow.g); this.nockW = V(); this.hands = [V(), V()]; this.hq = [QU(), QU()]; this.time = -1; this.pose(0, 0); this.reset();
  }
  // ---------- один общий скелет, детали сшиты по материалам
  rig(gltf, g) {
    const bones = {}, order = []; gltf.scene.traverse(o => { if (o.isBone) { bones[o.name] = o; order.push(o.name); } }); this.b = bones; this.order = order; this.W = {}; this.P0 = {}; this.par = {};
    for (const n of order) { this.W[n] = bones[n].getWorldQuaternion(QU()); this.P0[n] = bones[n].getWorldPosition(V()); this.par[n] = bones[n].parent.isBone ? bones[n].parent.name : null; }
    const list = order.map(n => bones[n]), idx = Object.fromEntries(order.map((n, i) => [n, i])), by = {}; this.idx = idx; const parts = [];
    gltf.scene.traverse(o => { if (o.isSkinnedMesh) parts.push(o); }); if (parts.length !== 13) console.error('модель загружена не полностью', parts.length);
    const top = order[0]; g.add(bones[top]); this.parts = {};
    const MID = this.MID = []; for (const q of ['l', 'r']) MID.push({ n: 'shoulder_' + q, a: ['spine_03', 'clavicle_' + q], b: 'upperarm_' + q }, { n: 'elbow_' + q, a: ['upperarm_' + q], b: 'lowerarm_' + q }, { n: 'hip_' + q, a: ['pelvis'], b: 'thigh_' + q }, { n: 'knee_' + q, a: ['thigh_' + q], b: 'calf_' + q });
    for (const m of MID) { m.bone = new THREE.Bone(); m.bone.position.copy(this.P0[m.b]); m.bone.updateMatrixWorld(true); m.i = list.length; list.push(m.bone); }
    const skel = new THREE.Skeleton(list); for (const m of MID) g.add(m.bone);
    const split = (I, Wt, i) => { const w = {}; for (let k = 0; k < 4; k++) if (Wt[i * 4 + k] > 0) w[I[i * 4 + k]] = (w[I[i * 4 + k]] || 0) + Wt[i * 4 + k]; for (const m of MID) { const b = w[idx[m.b]] || 0, A = m.a.map(n => w[idx[n]] || 0), a = A.reduce((p, q) => p + q, 0), q = Math.min(a, b); if (q < 0.02) continue; w[idx[m.b]] = b - q; m.a.forEach((n, k) => { if (A[k]) w[idx[n]] = A[k] * (1 - q / a); }); w[m.i] = 2 * q; } const e = Object.entries(w).filter(v => v[1] > 0.001).sort((p, q) => q[1] - p[1]).slice(0, 4), t = e.reduce((p, q) => p + q[1], 0); for (let k = 0; k < 4; k++) { I[i * 4 + k] = e[k] ? +e[k][0] : 0; Wt[i * 4 + k] = e[k] ? e[k][1] / t : 0; } };
    for (const o of parts) {
      const s = o.geometry, n = s.attributes.position.count, f = new THREE.BufferGeometry(), v = V(), B = new THREE.Matrix4().copy(o.skeleton.bones[0].matrixWorld).multiply(o.skeleton.boneInverses[0]).multiply(o.bindMatrix), NM = new THREE.Matrix3().getNormalMatrix(B), name = o.name;
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), I = new Uint16Array(n * 4), Wt = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(s.attributes.position, i).applyMatrix4(B).toArray(P, i * 3); v.fromBufferAttribute(s.attributes.normal, i).applyMatrix3(NM).normalize().toArray(N, i * 3); if (s.attributes.uv) { U[i * 2] = s.attributes.uv.getX(i); U[i * 2 + 1] = s.attributes.uv.getY(i); } let w = 0; for (let k = 0; k < 4; k++) { I[i * 4 + k] = idx[o.skeleton.bones[s.attributes.skinIndex.getComponent(i, k)].name]; w += Wt[i * 4 + k] = s.attributes.skinWeight.getComponent(i, k); } for (let k = 0; k < 4; k++) Wt[i * 4 + k] /= w || 1; split(I, Wt, i); }
      if (/brow/i.test(name)) for (let i = 0; i < n; i++) P[i * 3 + 1] += 0.0085 * (1 - Math.min(1, Math.abs(P[i * 3]) / 0.055));           // спокойный взгляд вместо сердитого
      f.setAttribute('position', new THREE.BufferAttribute(P, 3)); f.setAttribute('normal', new THREE.BufferAttribute(N, 3)); f.setAttribute('uv', new THREE.BufferAttribute(U, 2)); f.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); f.setAttribute('skinWeight', new THREE.BufferAttribute(Wt, 4)); f.setIndex(s.index.clone());
      if (/Bracer/.test(name)) for (let i = 0; i < n; i++) { const x = P[i * 3], ax = Math.abs(x), k = clamp((ax - 0.385) / 0.215), q = lerp(0.84, 1, k); if (ax < 0.6) P[i * 3] = Math.sign(x) * lerp(0.452, 0.6, k); P[i * 3 + 1] = 1.4 + (P[i * 3 + 1] - 1.4) * q; const cz = lerp(-0.094, -0.06, k); P[i * 3 + 2] = cz + (P[i * 3 + 2] - cz) * q; if (ax < 0.59) { for (let j = 0; j < 4; j++) { I[i * 4 + j] = idx['lowerarm_' + (x > 0 ? 'l' : 'r')]; Wt[i * 4 + j] = j ? 0 : 1; } } }   // наруч начинается ниже локтя
      if (/Hood/.test(name)) for (let i = 0; i < n; i++) { const y = P[i * 3 + 1], z = P[i * 3 + 2]; P[i * 3] *= lerp(1, 0.8, ss(1.67, 1.5, y)); P[i * 3 + 2] = z - 0.034 * ss(-0.11, 0.07, z); }          // край капюшона отведён от лица и рук
      if (/Human_Body/.test(name)) for (let i = 0; i < n; i++) if (P[i * 3 + 1] > 1.53 && P[i * 3 + 2] < 0.02) { const x = P[i * 3], lim = lerp(0.05, 0.062, ss(1.58, 1.66, P[i * 3 + 1])); if (Math.abs(x) > lim) P[i * 3] = Math.sign(x) * (lim + (Math.abs(x) - lim) * 0.1); }   // уши спрятаны под волосами
      if (/Hair/.test(name)) for (let i = 0; i < n; i++) { const k = 1 - 0.1 * ss(0.02, -0.03, P[i * 3 + 2]) * ss(1.72, 1.62, P[i * 3 + 1]); P[i * 3] *= k; }   // волосы не протыкают капюшон
      if (/Hood/.test(name)) this.hoodSrc = f; const mt = /lash/i.test(name) ? 'lash' : o.material.name, soft = mt === 'face' ? 0.72 : mt === 'eyes' ? 1 : /Hood|Arms$/.test(name) ? 0.3 : 0, q = facet(f, soft); (by[mt] ??= []).push(q); this.parts[name] = f; (this.src ??= {})[mt] = o.material.map;
    }
    by.ranger.push(...this.fur());
    this.skins = {}; for (const [mt, l] of Object.entries(by)) {
      const geo = mergeGeometries(l), m = new THREE.SkinnedMesh(geo, mt === 'fur' ? null : toon({ map: this.src[mt] || null, color: mt === 'brow' ? 0xb48d62 : mt === 'lash' ? 0x5b4231 : mt === 'face' ? new THREE.Color(1.5, 1.45, 1.4) : 0xffffff, side: /hair|ranger/.test(mt) ? THREE.DoubleSide : THREE.FrontSide, vertexColors: false }, { size: 0.25, k: mt === 'face' || mt === 'eyes' ? 0.05 : 0.2, stage: /face|eyes|brow/.test(mt) ? this.faceGlow : mt === 'hair' ? this.hairGlow : null }));
      if (/ranger|hair|face/.test(mt)) this.squeeze(geo, mt); m.castShadow = mt !== 'eyes'; m.receiveShadow = !/face|eyes|brow|lash/.test(mt); m.frustumCulled = false; g.add(m); m.bind(skel, new THREE.Matrix4()); this.skins[mt] = m; if (geo.morphAttributes.position) { m.morphTargetInfluences = [0]; }
    }
    // исходные направления суставов
    this.len = { ua: this.P0.upperarm_l.distanceTo(this.P0.lowerarm_l), fa: this.P0.lowerarm_l.distanceTo(this.P0.hand_l), th: this.P0.thigh_l.distanceTo(this.P0.calf_l), sh: this.P0.calf_l.distanceTo(this.P0.foot_l) };
    this.D = {}; this.P = {}; for (const n of order) { this.D[n] = QU(); this.P[n] = this.P0[n].clone(); } this.curl = {};
  }
  // при натяжении рука и тетива прижимают край капюшона и волосы к щеке
  press(x, y, z, hair, face) {                 // насколько сдвинуть точку капюшона или причёски со стороны тетивы
    const lim = face ? lerp(0.03, 0.2, ss(-0.012, 0.016, z)) : hair ? lerp(0.022, 0.07, ss(-0.03, 0.022, z)) : lerp(0.041, 0.07, ss(1.58, 1.68, y)); if (x >= -lim || y < 1.4) return 0;
    return (-lim - (-lim - x) * 0.1 - x) * (hair || face ? 1 : lerp(0.5, 1, ss(-0.2, -0.12, z)));
  }
  squeeze(geo, mt) {
    const p = geo.attributes.position, m = new Float32Array(p.count * 3), hair = mt === 'hair', face = mt === 'face';
    for (let i = 0; i < p.count; i++) { const hd = hair || face || [0, 1, 2, 3].some(k => geo.attributes.skinWeight.getComponent(i, k) > 0.3 && ['Head', 'neck_01'].includes(this.order[geo.attributes.skinIndex.getComponent(i, k)] || '')); if (hd) m[i * 3] = this.press(p.getX(i), p.getY(i), p.getZ(i), hair, face); }
    geo.morphAttributes.position = [new THREE.BufferAttribute(m, 3)]; geo.morphTargetsRelative = true;
  }
  tube(pts, R, r, skinOf, closed, uv) {        // меховой валик, привязанный к костям
    const rnd = rng(3), n = pts.length, ring = [], sk = [], a = V(), b = V(), t = V();
    for (let i = 0; i < n; i++) { const p0 = pts[closed ? (i + n - 1) % n : Math.max(0, i - 1)], p1 = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]; t.copy(p1).sub(p0).normalize(); a.set(0, 0, 1).cross(t); if (a.lengthSq() < 0.05) a.set(1, 0, 0).cross(t); a.normalize(); b.copy(t).cross(a); const e = closed ? 1 : 0.35 + 0.65 * Math.min(1, Math.min(i, n - 1 - i) / 2);
      ring.push(Array.from({ length: R }, (_, j) => { const [u, v] = furRing(R, r * e, i, j, rnd()); return pts[i].clone().addScaledVector(a, u).addScaledVector(b, v); })); sk.push(skinOf(i)); }
    const P = [], I = [], W = [], U = [], put = (i, j) => { P.push(...ring[i][j].toArray()); I.push(...sk[i][0]); W.push(...sk[i][1]); U.push(...uv); };
    for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = 0; j < R; j++) { const k = (i + 1) % n, l = (j + 1) % R; put(i, j); put(k, j); put(i, l); put(i, l); put(k, j); put(k, l); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); g.computeVertexNormals(); return g;
  }
  tufts(pts, r, per, len, skinOf, uv, lean) {
    const rnd = rng(31), n = pts.length, P = [], I = [], W = [], U = [], t = V(), a = V(), b = V(), d = V(), c = V(), e = V(), v = [V(), V(), V()], tip = V();
    for (let i = 0; i < n; i++) { t.copy(pts[(i + 1) % n]).sub(pts[(i + n - 1) % n]).normalize(); a.set(0, 0, 1).cross(t); if (a.lengthSq() < 0.05) a.set(1, 0, 0).cross(t); a.normalize(); b.copy(t).cross(a); const sk = skinOf(i);
      for (let j = 0; j < per; j++) { const w = (j + rnd() * 0.7 + (i % 2) * 0.5) / per * TAU; d.copy(a).multiplyScalar(Math.cos(w)).addScaledVector(b, Math.sin(w)); c.copy(pts[i]).addScaledVector(t, (rnd() - 0.5) * 0.016).addScaledVector(d, r * 0.45); const h = len * lerp(0.7, 1.3, rnd()), q = len * 0.55; e.copy(t).cross(d); tip.copy(c).addScaledVector(d, h).addScaledVector(t, h * lerp(0.5, 1.1, rnd())).add(tmp.copy(lean).multiplyScalar(h * 0.7));
        for (let k = 0; k < 3; k++) { const g = k / 3 * TAU + rnd(); v[k].copy(c).addScaledVector(t, Math.cos(g) * q).addScaledVector(e, Math.sin(g) * q); }
        for (let k = 0; k < 3; k++) for (const p of [v[k], v[(k + 1) % 3], tip]) { P.push(p.x, p.y, p.z); I.push(...sk[0]); W.push(...sk[1]); U.push(uv[0] + (rnd() - 0.5) * 0.012, uv[1] + (rnd() - 0.5) * 0.03); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); g.computeVertexNormals(); return g;
  }
  fur() {
    const h = this.hoodSrc, p = h.attributes.position, out = [], pick = [], N = 44, UVF = [0.63, 0.655];     // точка развёртки со светлым льном
    for (let i = 0; i < N; i++) { const a = i / N * TAU; let best = -1, bz = -9; for (let j = 0; j < p.count; j++) { const x = p.getX(j), y = p.getY(j) - 1.585, d = Math.abs(((Math.atan2(y, x) - a + 3 * Math.PI) % TAU) - Math.PI); if (d < 0.16 && p.getZ(j) - d * 0.12 > bz) { bz = p.getZ(j) - d * 0.12; best = j; } } pick.push(best); }
    let pts = pick.map(j => V().fromBufferAttribute(p, j)); for (let k = 0; k < 2; k++) pts = pts.map((q, i) => q.clone().multiplyScalar(2).add(pts[(i + 1) % N]).add(pts[(i + N - 1) % N]).multiplyScalar(0.25));
    this.rim = pts; const wt = j => [[0, 1, 2, 3].map(k => h.attributes.skinIndex.getComponent(j, k)), [0, 1, 2, 3].map(k => h.attributes.skinWeight.getComponent(j, k))]; out.push(this.tube(pts, 6, 0.0125, i => wt(pick[i]), true, UVF), this.tufts(pts, 0.0105, 7, 0.0125, i => wt(pick[i]), UVF, V(0, 0, 0.2)));
    const sp = this.idx.spine_03, col = Array.from({ length: 34 }, (_, i) => { const a = i / 34 * TAU, c = Math.cos(a), s = Math.sin(a); return V(s * 0.112, 1.446 - 0.016 * Math.max(0, c) + 0.012 * Math.max(0, -c), -0.066 + c * 0.1); }); const sk = () => [[sp, 0, 0, 0], [1, 0, 0, 0]]; out.push(this.tube(col, 7, 0.024, sk, true, UVF), this.tufts(col, 0.028, 11, 0.018, sk, UVF, V(0, -0.45, 0))); return out;
  }
  // ---------- плащ, волосы, колчан
  sew(g) {
    const NX = this.NX = this.lite ? 15 : 19, NY = this.NY = this.lite ? 14 : 17, n = NX * NY; this.cp = new Float32Array(n * 3); this.co = new Float32Array(n * 3); this.c0 = new Float32Array(n * 3); this.con = [];
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const k = j / (NY - 1), a = lerp(-1, 1, i / (NX - 1)) * lerp(1.62, 1.5, k), rx = lerp(0.1, 0.5, Math.pow(k, 0.8)), rz = lerp(0.082, 0.38, Math.pow(k, 0.8)); this.c0.set([Math.sin(a) * rx, 1.476 - 1.216 * k - 0.03 * Math.cos(a * 2) * k, -0.065 - Math.cos(a) * rz], (j * NX + i) * 3); }
    const add = (a, b, s) => { const p = this.c0; this.con.push([a * 3, b * 3, Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]), s]); }, at = (i, j) => j * NX + i;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { if (j) add(at(i, j - 1), at(i, j), 1); if (i) add(at(i - 1, j), at(i, j), 0.9); if (i && j) { add(at(i - 1, j - 1), at(i, j), 0.35); add(at(i, j - 1), at(i - 1, j), 0.35); } if (j > 1) add(at(i, j - 2), at(i, j), 0.12); if (i > 1) add(at(i - 2, j), at(i, j), 0.1); }
    const dyn = (tri, mat) => { const q = new THREE.BufferGeometry(); for (const a of ['position', 'normal']) q.setAttribute(a, new THREE.BufferAttribute(new Float32Array(tri * 9), 3)); const m = mesh(q, mat, g); m.frustumCulled = false; return m; };
    this.cape = dyn((NX - 1) * (NY - 1) * 2, toon({ color: 0x4d7f5c, side: THREE.DoubleSide }, { size: 0.5, k: 0 }));
    this.edge = []; for (let j = 1; j < NY; j++) this.edge.push(at(0, j)); for (let i = 1; i < NX; i++) this.edge.push(at(i, NY - 1)); for (let j = NY - 2; j > 0; j--) this.edge.push(at(NX - 1, j)); this.trim = dyn((this.edge.length - 1) * 12, toon({ color: 0xe9e1cf, side: THREE.DoubleSide }, { size: 0.3, k: 0 }));
    // пряди: корни под капюшоном, дальше цепочка узлов
    const r = rng(21); this.locks = []; this.LS = 15;
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const u = i / 6; this.locks.push({ aim: V(lerp(-0.006, -0.085, (i + (s > 0 ? 0 : 7)) / 13), 1.452, 0.022 - 0.018 * ((i * 7) % 3) / 2), root: V(s * lerp(0.058, 0.072, u), lerp(1.635, 1.605, u), lerp(0.022, -0.04, u)), len: lerp(0.62, 0.72, r()) - 0.05 * u, w: lerp(0.0165, 0.025, r()), ph: r() * TAU, s, u, p: new Float32Array(this.LS * 3), o: new Float32Array(this.LS * 3), tone: r() }); }
    for (const l of this.locks) { const x = l.s * lerp(0.074, 0.084, (Math.abs(l.root.x) - 0.058) * 71); let b = null; for (const p of this.rim) if (p.y < 1.56 && (!b || Math.abs(p.x - x) + (p.y - 1.4) * 0.15 < Math.abs(b.x - x) + (b.y - 1.4) * 0.15)) b = p; const o = V(l.s * lerp(0.05, 0.108, l.u), b.y + 0.012, b.z + 0.024 + 0.022 * ((l.ph * 1.7) % 1) - 0.012 * l.u), L = l.len / (this.LS - 1), way = [l.root, V(x, lerp(l.root.y, o.y, 0.5), Math.max(l.root.z, lerp(l.root.z, o.z, 0.75))), o]; l.pin = []; let rest = 0, k = 0, at = way[0].clone(); l.pin.push(at.clone()); while (k < 2 && l.pin.length < 6) { const d = way[k + 1].clone().sub(at), q = d.length(), need = L - rest; if (q > need) { at.addScaledVector(d, need / q); l.pin.push(at.clone()); rest = 0; } else { rest += q; at.copy(way[++k]); } } }
    this.hair = dyn(this.locks.length * (this.LS - 1) * 8, toon({ vertexColors: true, side: THREE.DoubleSide }, { size: 0.3, k: 0 })); const hc = new Float32Array(this.locks.length * (this.LS - 1) * 24 * 3), c0 = new THREE.Color(0x9a7449), c1 = new THREE.Color(0xd3ad77), c = new THREE.Color(); let q = 0;
    for (const l of this.locks) for (let i = 0; i < this.LS - 1; i++) for (let j = 0; j < 4; j++) { c.copy(c0).lerp(c1, clamp(l.tone * 0.5 + i / this.LS * 0.45 + (j % 2) * 0.18)); for (let v = 0; v < 6; v++) { c.toArray(hc, q); q += 3; } } this.hair.geometry.setAttribute('color', new THREE.BufferAttribute(hc, 3));
    const quiver = this.quiver = new THREE.Group(); g.add(quiver); const hide = toon({ color: 0x6d452c }, { size: 0.25, k: 0.3 }), gold = toon({ color: 0xc79a45 }, { size: 0.1, k: 0.2 });
    mesh(facet(new THREE.CylinderGeometry(0.047, 0.036, 0.44, 8)), hide, quiver); for (const y of [0.19, -0.02, -0.18]) mesh(facet(new THREE.CylinderGeometry(lerp(0.041, 0.05, (y + 0.22) / 0.44), lerp(0.04, 0.049, (y + 0.22) / 0.44), 0.022, 8)), gold, quiver).position.y = y;
    for (let i = 0; i < 5; i++) { const a = makeArrow(); a.rotation.x = -Math.PI / 2; a.scale.z = 0.72; a.position.set(Math.cos(i * 1.3) * 0.021, -0.2 + (i % 3) * 0.012, Math.sin(i * 1.3) * 0.021); quiver.add(a); }
  }
  // ---------- поза
  fk(n) { const q = this.par[n]; this.P[n].copy(tmp.copy(this.P0[n]).sub(this.P0[q]).applyQuaternion(this.D[q]).add(this.P[q])); }
  limb(a, b, c, target, pole, l1, l2, ref) {
    const r1 = this.P0[b].clone().sub(this.P0[a]), r2 = this.P0[c].clone().sub(this.P0[b]);
    const S = this.P[a], d = target.clone().sub(S); let L = d.length(); d.divideScalar(L || 1); L = clamp(L, Math.abs(l1 - l2) + 0.015, l1 + l2 - 0.0015); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), per = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    const E = S.clone().addScaledVector(d, x).addScaledVector(per, h), W = S.clone().addScaledVector(d, L), bend = ref > 0 ? per.clone().negate() : per; this.D[a].copy(turn(r1, Z, E.clone().sub(S), bend)); this.D[b].copy(turn(r2, Z, W.clone().sub(E), bend)); this.P[b].copy(E); this.P[c].copy(W); return W;
  }
  pose(t, clock) {
    this.t = t;
    const D = this.D, P = this.P, br = Math.sin(clock * 1.6), Y = (y, p = 0, r = 0) => QU().setFromEuler(new THREE.Euler(p, Math.PI + y, r, 'YXZ')), pl = T.pel(t); P.root?.set(0, 0, 0); D.root?.identity();
    const pn = 'pelvis'; P[pn].set(pl[0], pl[1], pl[2]).add(tmp.set(0, 0, 0.043).applyQuaternion(Y(T.yawP(t)))).add(tmp.set(0, br * 0.002, 0)); D[pn].copy(Y(T.yawP(t), T.lean(t) * 0.4));
    const chest = Y(T.yawC(t), T.lean(t) - br * 0.008); ['spine_01', 'spine_02', 'spine_03'].forEach((n, i) => { this.fk(n); D[n].slerpQuaternions(D[pn], chest, (i + 1) / 3); }); this.fk('neck_01');
    const hd = Y(T.headY(t) + Math.sin(clock * 0.5) * 0.03 * (t < 0.1 ? 1 : 0), T.headP(t), T.headR(t)); D.neck_01.slerpQuaternions(chest, hd, 0.5); this.fk('Head'); D.Head.copy(hd); const aim = ss(3.0, 4.4, t), up = ss(4.0, 5.4, t), pull = ss(T0, T1, t), high = ss(1.45, 1.85, t) * (1 - ss(2.1, 2.7, t)); P.neck_01.add(tmp.set(0, 0, 0.018 * aim).applyQuaternion(chest)); P.Head.add(tmp);
    for (const s of ['l', 'r']) { this.fk('clavicle_' + s); const L = s === 'l', fwd = L ? 0.22 * aim : aim * lerp(0.36, -0.12, pull) + 0.12 * high, el = L ? 0.06 * aim : 0.1 * aim + 0.3 * high; D['clavicle_' + s].copy(chest).multiply(QU().setFromEuler(new THREE.Euler(0, L ? -fwd : fwd, L ? el : -el))); this.fk('upperarm_' + s); this.fk('thigh_' + s); }
    // ноги
    ['l', 'r'].forEach((s, k) => { const f = (k ? T.rf : T.lf)(t), fy = (k ? T.fyR : T.fyL)(t), q = Y(fy), a = V(f[0], 0.058 + Math.max(0, groundY(f[0] + RX, f[2])), f[2]).add(tmp.set(0, 0, -0.03).applyQuaternion(q)); this.limb('thigh_' + s, 'calf_' + s, 'foot_' + s, a, V(0, 0, 1).applyQuaternion(q), this.len.th, this.len.sh, -1); D['foot_' + s].copy(q); });
    // руки: до выстрела кисти идут по ключам, на прицеле привязаны к рукояти и тетиве
    const AR = AX - RX, kick = t > REL ? Math.exp(-(t - REL) * 5) * Math.sin((t - REL) * 15) : 0, bq = QU().setFromEuler(new THREE.Euler(lerp(-0.42, 0, up) - kick * 0.16, lerp(0.15, 0, up), lerp(-0.05, 0.1, up))), aimL = basis(V(0, 0, -1).applyQuaternion(bq), V(1, 0, 0).applyQuaternion(bq));
    handAt(LH, t); hq.slerp(aimL, aim); const fL = X.clone().applyQuaternion(hq), nL = UP.clone().applyQuaternion(hq), th = nL.clone().cross(fL), S = P.upperarm_l, reach = (this.len.ua + this.len.fa) * lerp(0.955, 0.9985, up);
    // запястье в плоскости выстрела; по дальности — ровно на длину выпрямленной руки
    const gw = V(AR + lerp(0.1, 0, up), lerp(1.2, GY, up), 0).addScaledVector(fL, -0.083).addScaledVector(nL, -0.021).addScaledVector(th, -0.012); gw.z = S.z - Math.sqrt(Math.max(0.02, reach * reach - (gw.x - S.x) ** 2 - (gw.y - S.y) ** 2));
    const WL = this.limb('upperarm_l', 'lowerarm_l', 'hand_l', hp.clone().lerp(gw, aim), V(lerp(-0.95, -0.35, aim), lerp(-0.2, -0.9, aim), lerp(0.65, 0.1, aim)).normalize(), this.len.ua, this.len.fa, 1); this.wrist('l', turn(X, V(0, -1, 0), fL, nL));
    const roll = Math.PI * (1 - aim), bow = this.bow; bow.g.position.copy(WL).addScaledVector(fL, 0.083).addScaledVector(nL, 0.045).addScaledVector(th, 0.012); bow.g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(nL, th, fL.clone().negate())).multiply(QU().setFromAxisAngle(UP, roll)); bow.g.translateX(-0.024);
    // тетива: от покоя до угла рта, после выстрела — затухающая дрожь
    const full = Math.max(0.05, P.Head.z - 0.052 - bow.g.position.z - bow.brace), u = t - REL; if (u < 0) { this.full = full; this.tw = undefined; } bow.set(u < 0 ? full * pull + 0.003 * Math.sin(t * 31) * ss(T1, 8.4, t) : this.ride && this.ride(t) < this.full ? this.full - this.ride(t) : (this.tw ??= u, Math.sin((u - this.tw) * 60) * 0.022 * Math.exp(-(u - this.tw) * 5))); bow.g.updateMatrix(); this.nockW.copy(bow.nock).applyMatrix4(bow.g.matrix);
    handAt(RH, t); const wantR = hp.clone(), onS = ss(3.4, 4.4, t), off = ss(REL, REL + 0.24, t); if (onS > 0) hq.slerp(basis(V(-0.1, lerp(-0.2, -0.03, up), -1), V(-1, 0, 0.1)), onS);
    const fR = X.clone().applyQuaternion(hq), nR = UP.clone().applyQuaternion(hq); if (onS > 0) { const s = this.nockW.clone(); if (u >= 0 && this.nockR) s.copy(this.nockR); else this.nockR = s.clone(); wantR.lerp(s.addScaledVector(fR, -0.098).addScaledVector(nR, -0.039).addScaledVector(nR.clone().cross(fR), 0.04), onS); if (off) wantR.add(tmp.set(0.03 * off, -0.015 * off, 0.13 * off)); }
    const pr = V(0.98, -0.3, 0.6).lerp(V(0.8, 0.8, 0.2), onS).lerp(V(0.34, 0.3, 0.92), onS * pull).lerp(V(0.7, -0.05, 0.75), off * 0.6);
    const WR = this.limb('upperarm_r', 'lowerarm_r', 'hand_r', wantR, pr.normalize(), this.len.ua, this.len.fa, 1); this.wrist('r', turn(V(-1, 0, 0), V(0, -1, 0), fR, nR)); this.hands[0].copy(WL); this.hands[1].copy(WR); this.hf = [fL, fR]; this.hn = [nL, nR];
    // пальцы
    const hook = onS * (1 - ss(8.6, 8.66, t)), hold = 1 - ss(1.88, 1.98, t); FING.forEach((f, i) => { this.bend(f, 'l', 1.05, 1.45, 0.75); const p = i === 3; this.bend(f, 'r', lerp(lerp(0.35, 0.1, hold), p ? 0.9 : 0.22, hook), lerp(lerp(0.45, 0.12, hold), p ? 1.3 : 1.35, hook), lerp(lerp(0.3, 0.1, hold), p ? 0.8 : 0.7, hook)); }); this.thumb('l', 0.55, 0.75); this.thumb('r', lerp(lerp(0.15, 0.5, hold), 0.3, hook), lerp(lerp(0.2, 0.1, hold), 0.6, hook));
    this.write(); this.mids(); const mi = ss(T0 + 0.3, T1 - 0.2, t) * (1 - ss(8.75, 9.1, t)); for (const m of Object.values(this.skins)) if (m.morphTargetInfluences) m.morphTargetInfluences[0] = mi; this.sq = mi;
    const qv = this.quiver; qv.position.copy(this.local(-0.03, 1.235, -0.272)); qv.quaternion.copy(D.spine_03).multiply(QU().setFromEuler(new THREE.Euler(0.03, 0, 0.42)));
  }
  local(x, y, z, b = 'spine_03') { return V(x, y, z).sub(this.P0[b]).applyQuaternion(this.D[b]).add(this.P[b]); }
  wrist(s, q) { const f = this.D['lowerarm_' + s], rel = q.clone().multiply(f.clone().invert()), ax = this.P['hand_' + s].clone().sub(this.P['lowerarm_' + s]).normalize(), pr = ax.dot(V(rel.x, rel.y, rel.z)), tw = new THREE.Quaternion(ax.x * pr, ax.y * pr, ax.z * pr, rel.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w); f.premultiply(QU().slerp(tw, 0.55)); this.D['hand_' + s].copy(q); }
  bend(f, s, a, b, c) { const ax = V(0, 0, s === 'l' ? -1 : 1);[a, b, c].forEach((v, i) => { this.curl[`${f}_0${i + 1}_${s}`] = QU().setFromAxisAngle(ax, v); }); }
  thumb(s, a, b) { const k = s === 'l' ? 1 : -1; this.curl['thumb_01_' + s] = QU().setFromEuler(new THREE.Euler(a * 0.35, k * a * 0.9, k * a * 0.15)); this.curl['thumb_02_' + s] = QU().setFromAxisAngle(V(0.35, k, 0).normalize(), b * 0.6); this.curl['thumb_03_' + s] = QU().setFromAxisAngle(V(0.35, k, 0).normalize(), b * 0.5); }
  write() {
    const own = /^(root|pelvis|spine|neck|Head|clavicle|upperarm|lowerarm|hand|thigh|calf|foot)/, a = QU(), b = QU();
    for (const n of this.order) { const q = this.par[n], o = this.b[n]; if (!q) { continue; } if (!own.test(n)) this.D[n].copy(this.D[q]).multiply(this.curl[n] || a.identity()); a.copy(this.D[q]).multiply(this.W[q]).invert(); o.quaternion.copy(a.multiply(b.copy(this.D[n]).multiply(this.W[n]))); if (n === 'pelvis') { o.position.copy(this.P[n]).sub(this.P[q]).applyQuaternion(b.copy(this.D[q]).multiply(this.W[q]).invert()); } }
  }
  mids() { for (const m of this.MID) { m.bone.position.copy(this.P[m.b]); m.bone.quaternion.slerpQuaternions(this.D[m.a[0]], this.D[m.b], 0.5); } }
  // ---------- ткань и волосы: узлы с тяготением, ветром и выталкиванием из тела
  body() {
    const L = (x, y, z, b) => this.local(x, y, z, b), P = this.P, c = []; for (const s of [-1, 1]) c.push([L(s * 0.06, 0.93, -0.035, 'pelvis'), L(s * 0.055, 1.12, -0.04, 'spine_01'), 0.142], [L(s * 0.055, 1.12, -0.03, 'spine_01'), L(s * 0.06, 1.33, -0.035), 0.118]);
    c.push([L(-0.13, 1.385, -0.075), L(0.13, 1.385, -0.075), 0.078]); for (const s of ['l', 'r']) c.push([P['upperarm_' + s], P['lowerarm_' + s], 0.056], [P['lowerarm_' + s], P['hand_' + s], 0.067], [P['hand_' + s], P['hand_' + s].clone().addScaledVector(this.hf[s === 'l' ? 0 : 1], 0.1), 0.05], [P['thigh_' + s], P['calf_' + s], 0.106], [P['calf_' + s], P['foot_' + s], 0.1]);
    for (const s of ['l', 'r']) { c.push([P['clavicle_' + s], P['upperarm_' + s], 0.08]); const x = s === 'l' ? 0.105 : -0.105, k = 'calf_' + s; c.push([L(x, 0.6, -0.085, k), L(x, 0.16, -0.115, k), 0.1], [L(x * 0.97, 0.57, -0.02, k), L(x * 0.97, 0.45, -0.01, k), 0.1], [L(x, 0.04, -0.09, 'foot_' + s), L(x, 0.035, 0.09, 'foot_' + s), 0.062]); }
    c.push([L(-0.075, 0.985, -0.095, 'pelvis'), L(0.075, 0.985, -0.095, 'pelvis'), 0.13], [L(-0.06, 1.28, 0.03), L(0.06, 1.28, 0.03), 0.1], [L(-0.05, 1.14, 0.02, 'spine_01'), L(0.05, 1.14, 0.02, 'spine_01'), 0.1], [L(0, 1.43, -0.085), L(0, 1.5, -0.085), 0.066]); if (this.bow && this.t < 2.9) { const g = this.bow.g, w = v => v.applyQuaternion(g.quaternion).add(g.position), p = this.bow.pts, m = p[(this.bow.N / 2) | 0], e = p[this.bow.N - 1]; for (const s of [1, -1]) c.push([w(V(0.02, 0.1 * s, 0)), w(V(m.x, m.y * s, m.z)), 0.02], [w(V(m.x, m.y * s, m.z)), w(V(e.x, e.y * s, e.z)), 0.02]); const y = p[this.bow.touch(this.bow.brace, NOCK_Y)].y; c.push([w(V(0, y, this.bow.brace)), w(V(0, -y, this.bow.brace)), 0.012]); } return c.map(([a, b, r]) => ({ a, d: b.clone().sub(a), l: b.distanceToSquared(a) || 1e-6, r }));
  }
  push(p, i, C, pad, w = 1, old = null) { for (const c of C) { const x = p[i] - c.a.x, y = p[i + 1] - c.a.y, z = p[i + 2] - c.a.z, k = clamp((x * c.d.x + y * c.d.y + z * c.d.z) / c.l), u = x - c.d.x * k, v = y - c.d.y * k, q = z - c.d.z * k, e = u * u + v * v + q * q, R = c.r + pad; if (e < R * R) { const d = Math.sqrt(e) || 1e-5, f = (R - d) / d * w; p[i] += u * f; p[i + 1] += v * f; p[i + 2] += q * f; if (old) for (let m = 0; m < 3; m++) old[i + m] += (p[i + m] - old[i + m]) * 0.12; } } if (p[i + 1] < 0.045) p[i + 1] = 0.045; }
  near(p, i, C, pad, out) { out.length = 0; for (const c of C) { const x = p[i] - c.a.x, y = p[i + 1] - c.a.y, z = p[i + 2] - c.a.z, k = clamp((x * c.d.x + y * c.d.y + z * c.d.z) / c.l), u = x - c.d.x * k, v = y - c.d.y * k, q = z - c.d.z * k, R = c.r + pad + 0.09; if (u * u + v * v + q * q < R * R) out.push(c); } return out; }     // ближайшие тела, чтобы не перебирать все
  pins() { for (let i = 0; i < this.NX; i++) for (const j of [0]) { const k = (j * this.NX + i) * 3; this.local(this.c0[k], this.c0[k + 1], this.c0[k + 2]).toArray(this.cp, k); } }
  comb() { const A = this.tucked = this.t >= 2.9; for (const l of this.locks) { for (let i = 0; i < this.LS; i++) { const y = i * l.len / (this.LS - 1); (A ? this.local(l.aim.x, l.aim.y - y * 0.8, l.aim.z + 0.05 + 0.03 * Math.min(1, i / 4)) : this.local(l.root.x * (1 + i * 0.012), l.root.y - y, l.root.z + 0.012 * i, 'Head')).toArray(l.p, i * 3); } l.o.set(l.p); } }
  reset() { const n = this.NX * this.NY; for (let i = 0; i < n; i++) this.local(this.c0[i * 3], this.c0[i * 3 + 1], this.c0[i * 3 + 2]).toArray(this.cp, i * 3); this.co.set(this.cp); this.comb(); for (let i = 0; i < 60; i++) this.sim(1 / 60, i / 60); this.draw(); }
  sim(h, clock) {
    const C = this.body(), p = this.cp, o = this.co, NX = this.NX, n = NX * this.NY, gu = 0.62 + 0.38 * Math.sin(clock * 0.9) * Math.sin(clock * 0.37 + 1), h2 = h * h, damp = Math.pow(0.18, h);
    // инерция и тяжесть
    for (let k = NX * 3; k < n * 3; k++) { const v = (p[k] - o[k]) * damp; o[k] = p[k]; p[k] += v + (k % 3 === 1 ? -9.81 * h2 : 0); }
    // ветер давит на каждую клетку ткани вдоль её нормали, с учётом собственной скорости ткани
    const NY = this.NY, ih = 1 / h; for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
      const a = (j * NX + i) * 3, b = a + 3, c = a + NX * 3, d = c + 3, ax = p[d] - p[a], ay = p[d + 1] - p[a + 1], az = p[d + 2] - p[a + 2], bx = p[c] - p[b], by = p[c + 1] - p[b + 1], bz = p[c + 2] - p[b + 2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      const ph = i * 0.45 - j * 0.38, wx = 0.7 * Math.sin(clock * 1.7 + ph) - (p[d] - o[d]) * ih * 0.8, wz = 2.1 * gu + 1.1 * Math.sin(clock * 2.6 + ph * 1.3) - (p[d + 2] - o[d + 2]) * ih * 0.8, wy = -(p[d + 1] - o[d + 1]) * ih * 0.8, f = (wx * x + wy * y + wz * z) * 1.5 * h2; for (const q of [a, b, c, d]) if (q >= NX * 3) { p[q] += x * f; p[q + 1] += y * f; p[q + 2] += z * f; } }
    this.pins(); const qa = this.local(-0.12, 1.43, -0.208), qb = this.local(0.06, 1.03, -0.212), back = tmp2.set(0, 0, -1).applyQuaternion(this.D.spine_03).clone(), qd = qb.clone().sub(qa), ql = qd.lengthSq();
    this.nc ??= Array.from({ length: n }, () => []); for (let i = NX; i < n; i++) this.near(p, i * 3, C, 0.022, this.nc[i]);
    for (let it = 0, IT = this.lite ? 6 : 9; it < IT; it++) {
      for (const [a, b, L, s] of this.con) { const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-6; if (s < 0.2 && d > L) continue; const wa = a >= NX * 3 ? 1 : 0, wb = b >= NX * 3 ? 1 : 0; if (!wa && !wb) continue; const f = (d - L) / d * s / (wa + wb); if (wa) { p[a] += x * f; p[a + 1] += y * f; p[a + 2] += z * f; } if (wb) { p[b] -= x * f; p[b + 1] -= y * f; p[b + 2] -= z * f; } }
      if (it % 2 === 0) for (let i = NX; i < n; i++) { this.push(p, i * 3, this.nc[i], 0.022, 1, o); if (i < NX * 8) { const k = i * 3, x = p[k] - qa.x, y = p[k + 1] - qa.y, z = p[k + 2] - qa.z, u = clamp((x * qd.x + y * qd.y + z * qd.z) / ql), e = tmp.set(x - qd.x * u, y - qd.y * u, z - qd.z * u), out = e.dot(back); if (out > 0) { const lat = e.addScaledVector(back, -out).length(); if (lat < 0.075) { p[k] -= back.x * out; p[k + 1] -= back.y * out; p[k + 2] -= back.z * out; } } } }
    }
    const H = this.held, hc = (a, b, rr) => ({ a, d: b.clone().sub(a), l: b.distanceToSquared(a) || 1e-6, r: rr }), CH = C.concat(hc(this.local(0, 1.575, -0.02, 'Head'), this.local(0, 1.64, -0.03, 'Head'), 0.078), hc(this.local(0, 1.45, -0.06), this.local(0, 1.55, -0.05, 'Head'), 0.06), hc(this.local(-0.07, 1.446, 0.02), this.local(0.07, 1.446, 0.02), 0.036));
    const nk = this.P.neck_01, fw = V(0, 0, 1).applyQuaternion(this.D.spine_03), rt = V(1, 0, 0).applyQuaternion(this.D.spine_03);          // пряди остаются спереди, под плащ не уходят
    for (let n = 1; n < this.locks.length; n++) { const a = this.locks[n - 1], b = this.locks[n]; if (a.s !== b.s && !this.tucked) continue; const p = a.p, q = b.p; for (let i = 5; i < this.LS; i++) { const k = i * 3, x = q[k] - p[k], z = q[k + 2] - p[k + 2], d = Math.hypot(x, z) || 1e-4, m = 0.02; if (d < m) { const e = (m - d) / d * 0.25; p[k] -= x * e; p[k + 2] -= z * e; q[k] += x * e; q[k + 2] += z * e; } } }
    for (const l of this.locks) {
      const q = l.p, w = l.o, L = l.len / (this.LS - 1) * (this.tucked ? 0.8 : 1), x = l.root.x; if (this.tucked) { this.local(l.aim.x, l.aim.y, l.aim.z).toArray(q, 0); this.local(l.aim.x, l.aim.y - L * 0.6, l.aim.z + L * 0.8).toArray(q, 3); } else l.pin.forEach((p, i) => { const a = this.local(p.x, p.y, p.z, 'Head'), f = i / (l.pin.length - 1); if (f > 0.4) a.lerp(this.local(p.x, p.y, p.z), (f - 0.4) / 0.6 * 0.4); a.toArray(q, i * 3); }); const F = this.tucked ? 2 : l.pin.length;
      for (let i = F; i < this.LS; i++) { const k = i * 3, wx = 0.35 * Math.sin(clock * 2.3 + l.ph + i * 0.3), wz = 0.9 * gu + 0.7 * Math.sin(clock * 2.9 + l.ph - i * 0.35); for (let c = 0; c < 3; c++) { const v = (q[k + c] - w[k + c]) * damp * 0.985; w[k + c] = q[k + c]; q[k + c] += v + (c === 0 ? wx : c === 1 ? -7.5 : wz) * h2; } }
      l.nc ??= Array.from({ length: this.LS }, () => []); for (let i = F; i < this.LS; i++) this.near(q, i * 3, CH, 0.025, l.nc[i]);
      for (let it = 0, IT = this.lite ? 5 : 7; it < IT; it++) { for (let i = F; i < this.LS; i++) { const a = (i - 1) * 3, b = i * 3, dx = q[b] - q[a], dy = q[b + 1] - q[a + 1], dz = q[b + 2] - q[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, f = (d - L) / d * (i === F ? 1 : 0.5); q[b] -= dx * f; q[b + 1] -= dy * f; q[b + 2] -= dz * f; if (i > F) { q[a] += dx * f; q[a + 1] += dy * f; q[a + 2] += dz * f; } } for (let i = F; i < this.LS; i++) { this.push(q, i * 3, l.nc[i], 0.02 + 0.004 * (l.ph % 1.5), 1, w); const k = i * 3, dz = (q[k] - nk.x) * fw.x + (q[k + 1] - nk.y) * fw.y + (q[k + 2] - nk.z) * fw.z; if (H && this.t < 1.9) { const x = q[k] - H.p.x, y = q[k + 1] - H.p.y, z = q[k + 2] - H.p.z, a = x * H.x.x + y * H.x.y + z * H.x.z, b = x * H.y.x + y * H.y.y + z * H.y.z, c = x * H.z.x + y * H.z.y + z * H.z.z; if (Math.abs(a) < 0.25 && Math.abs(b) < 0.2 && c > -0.026 && c < 0.12) { const e = -0.026 - c; q[k] += H.z.x * e; q[k + 1] += H.z.y * e; q[k + 2] += H.z.z * e; } } if (dz < -0.03) { const e = -0.03 - dz; q[k] += fw.x * e; q[k + 1] += fw.y * e; q[k + 2] += fw.z * e; } if (this.tucked) { const dx = (q[k] - nk.x) * rt.x + (q[k + 1] - nk.y) * rt.y + (q[k + 2] - nk.z) * rt.z, e = dx < -0.105 ? -0.105 - dx : dx > 0.0 ? -dx : 0; if (e) { q[k] += rt.x * e; q[k + 1] += rt.y * e; q[k + 2] += rt.z * e; } const top = l.p[1] - (i - 1) * L * 0.55; if (q[k + 1] > top) q[k + 1] = top; } } }
    }
  }
  tri(m) { const p = m.geometry.attributes.position, n = m.geometry.attributes.normal, a = p.array, b = n.array; let t = 0; return { put(ax, ay, az, bx, by, bz, cx, cy, cz) { const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; a[t] = ax; a[t + 1] = ay; a[t + 2] = az; a[t + 3] = bx; a[t + 4] = by; a[t + 5] = bz; a[t + 6] = cx; a[t + 7] = cy; a[t + 8] = cz; for (let i = 0; i < 9; i += 3) { b[t + i] = nx; b[t + i + 1] = ny; b[t + i + 2] = nz; } t += 9; }, end() { p.needsUpdate = n.needsUpdate = true; } }; }
  draw() {
    const p = this.cp, NX = this.NX, c = this.tri(this.cape), f = (i, j, k) => c.put(p[i], p[i + 1], p[i + 2], p[j], p[j + 1], p[j + 2], p[k], p[k + 1], p[k + 2]);
    for (let j = 0; j < this.NY - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = (j * NX + i) * 3, b = a + 3, d = a + NX * 3, e = d + 3; if ((i + j) & 1) { f(a, b, d); f(b, e, d); } else { f(a, b, e); f(a, e, d); } } c.end();
    const E = this.edge, t = this.tri(this.trim), R = 6, ring = [], v = i => tmp.set(p[E[i] * 3], p[E[i] * 3 + 1], p[E[i] * 3 + 2]), A = V(), B = V(), D = V(); if (!this.er) { const r = rng(8); this.er = E.map(() => Array.from({ length: R }, () => r())); }
    for (let i = 0; i < E.length; i++) { D.copy(v(Math.min(E.length - 1, i + 1))).sub(tmp2.copy(v(Math.max(0, i - 1)))).normalize(); A.set(0.3, 0.2, 1).cross(D).normalize(); B.copy(D).cross(A); const q = v(i).clone(), s = 0.019 * (0.45 + 0.55 * Math.min(1, Math.min(i, E.length - 1 - i) / 3)); ring.push(Array.from({ length: R }, (_, j) => { const [x, y] = furRing(R, s, i, j, this.er[i][j]); return q.clone().addScaledVector(A, x).addScaledVector(B, y); })); }
    for (let i = 0; i < E.length - 1; i++) for (let j = 0; j < R; j++) { const a = ring[i][j], b = ring[i + 1][j], d = ring[i][(j + 1) % R], e = ring[i + 1][(j + 1) % R]; t.put(a.x, a.y, a.z, d.x, d.y, d.z, b.x, b.y, b.z); t.put(d.x, d.y, d.z, e.x, e.y, e.z, b.x, b.y, b.z); } t.end();
    const h = this.tri(this.hair), fw = V(0, 0, 1).applyQuaternion(this.D.Head), sd = V(1, 0, 0).applyQuaternion(this.D.spine_03);
    for (const l of this.locks) { let prev = null; for (let i = 0; i < this.LS; i++) { const k = i / (this.LS - 1), b = i * 3, w = l.w * (0.12 + 0.88 * ss(0.02, 0.2, k)) * (0.55 + 0.9 * Math.sin(Math.PI * Math.min(1, k * 1.02 + 0.12)) * 0.62) * (1 - ss(0.72, 1, k) * 0.94), wave = Math.sin(k * 11 + l.ph) * 0.017 * ss(0.25, 0.6, k), x = l.p[b] + sd.x * wave, y = l.p[b + 1], z = l.p[b + 2] + sd.z * wave; A.copy(sd).lerp(fw, 0.25 * l.s).normalize(); B.copy(A).cross(UP).normalize(); const r = [[1, 0], [0, 0.55], [-1, 0], [0, -0.55]].map(([u, v]) => [x + A.x * u * w + B.x * v * w, y + A.y * u * w, z + A.z * u * w + B.z * v * w]); if (prev) for (let j = 0; j < 4; j++) { const a = prev[j], b = r[j], c = prev[(j + 1) % 4], d = r[(j + 1) % 4]; h.put(...a, ...c, ...b); h.put(...c, ...d, ...b); } prev = r; } } h.end();
  }
  update(t, clock, dt = 1 / 60) { this.pose(t, clock); if ((t >= 2.9) !== this.tucked) { this.comb(); for (let i = 0; i < 40; i++) this.sim(1 / 60, clock); } let r = Math.min(dt, 0.05); this.acc = (this.acc || 0) + r; let g = 0; while (this.acc >= 1 / 90 && g++ < 5) { this.sim(1 / 60, clock); this.acc -= 1 / 60; } this.draw(); }
}
