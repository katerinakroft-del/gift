import * as THREE from 'three';
import { track, lerp, clamp, ss, TAU } from './util.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { buildWorld, PIN, AX, SUN } from './world.js';
import { Archer, makeArrow, ARROW_LEN, RX } from './archer.js';
import { setBrush } from './style.js';
import { Envelope, EW, EH } from './props.js';
import { Points, Bits, Streamers, Rays, Snow, Popper, Cracker, COLORS } from './fx.js';
import { Sound } from './audio.js';

const $ = s => document.querySelector(s), R = Math.random, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const snd = new Sound();

// ---------- сертификат: либо открытая картинка (локальный файл), либо зашифрованная — ключ в ссылке после #
const b64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function loadCert() {
  const C = window.__CERT__; let url;
  if (C.plain) url = C.plain;
  else {
    const m = /[#&]k=([\w-]{22})/.exec(location.hash); if (!m) throw new Error('key');
    const key = await crypto.subtle.importKey('raw', b64(m[1]), 'AES-GCM', false, ['decrypt']);
    const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(C.iv) }, key, b64(C.data));
    url = URL.createObjectURL(new Blob([buf], { type: 'image/webp' }));
  }
  const img = new Image(); img.src = url; await img.decode(); $('#viewer img').src = url; return img;
}

async function loadAssets() {
  const A = window.__ASSETS__, im = new Image(); im.src = A.brush; const L = new GLTFLoader(); L.setMeshoptDecoder(MeshoptDecoder);
  const [g] = await Promise.all([L.parseAsync(b64(A.glb).buffer, ''), im.decode()]); setBrush(im); return g;
}

function boot(img, gltf) {
  const canvas = $('#c'), lite = matchMedia('(pointer: coarse)').matches || innerWidth < 800;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, 0.05, 260);
  const world = buildWorld(scene, lite), archer = new Archer(scene, gltf, lite), arrow = makeArrow(); scene.add(arrow);
  const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.needsUpdate = true;
  const env = new Envelope(tex, img.width / img.height); scene.add(env.g);
  const rays = new Rays(scene), snow = new Snow(scene, lite ? 700 : 1300);
  const sparks = new Points(scene, lite ? 900 : 1500, true, 4), puffs = new Points(scene, 420, false, 3), bits = new Bits(scene, lite ? 520 : 850), ribbons = new Streamers(scene, lite ? 14 : 20);
  const poppers = [new Popper(scene, 1), new Popper(scene, -1)], crackers = Array.from({ length: 6 }, () => ({ o: new Cracker(scene), a: -1 }));

  // ---------- размеры и подгонка кадра
  let W = 1, H = 1, asp = 1, dpr = Math.min(devicePixelRatio || 1, lite ? 2 : 2);
  const rad = THREE.MathUtils.degToRad;
  const vfov = base => { const v = rad(base), h = v * 0.82; return Math.min(rad(76), 2 * Math.atan(Math.tan(v / 2) * asp) < h ? 2 * Math.atan(Math.tan(h / 2) / asp) : v); };
  const setFov = b => { cam.fov = THREE.MathUtils.radToDeg(vfov(b)); cam.updateProjectionMatrix(); };
  const fit = (hw, hh, base) => { const t = Math.tan(vfov(base) / 2); return Math.max(hh / t, hw / (t * asp)); };
  const K = {};
  function layout() {
    W = innerWidth; H = innerHeight; asp = W / H; cam.aspect = asp; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    sparks.u.uH.value = puffs.u.uH.value = snow.u.uH.value = H * dpr;
    const d1 = fit(0.42, 0.38, 38); K.look1 = V(0.07, 0.03, 0.2).add(PIN); K.w1 = V(-0.5, 0.17, 0.85).normalize().multiplyScalar(d1).add(K.look1);
    K.F = V(0, 0.08, 0.62).add(PIN); K.d2 = fit(0.23 / 0.66, 0.16 / 0.36, 38); K.w2 = V(0, 0, K.d2).add(K.F);
    K.cd = K.d2 - 0.12; K.H = 2 * Math.tan(vfov(38) / 2) * K.cd; K.W = K.H * asp;
    const fr = asp > 1 ? Math.min(0.8, (H * 0.94 - 60) / H) : 0.76; K.cs = Math.min(fr * K.H / env.ch, 0.9 * K.W / env.cw); K.C = V(0, K.H * (asp > 1 ? 0.47 - fr / 2 : 0.035), 0.12).add(K.F);
  }

  // ---------- сценарий фильма
  const REL = 8.6, TOUCH = 11.75, HIT = 12.1, END = 13.9, PEN = 0.13;
  archer.pose(REL - 0.001, 0); const A = archer.nockW.clone(); A.x += RX; A.z -= ARROW_LEN; archer.pose(1.9, 0); const hold = { p: V(), q: new THREE.Quaternion() }; holdEnv(hold); const rel = { p: hold.p.clone(), q: hold.q.clone() }; archer.pose(0, 0); holdEnv(hold); archer.reset(); const E = V(PIN.x, PIN.y, PIN.z - PEN), LEN = A.z - E.z;
  const GR = 9.81, TC = 2.2, TA = 1.55, sM = 1 - 2 / LEN, SPEED = (LEN - 2) / (TC - TA);     // секунды: встреча со стрелой, выстрел; скорость стрелы, м/с
  const tau = track([[1.9, 0], [2.9, 0.46], [4.7, 0.64], [REL, TA], [REL + 0.42, TA + 0.0125], [11.0, TC - 0.021], [TOUCH, TC], [12.0, TC + 0.004], [HIT, TC + 2 / SPEED]]);
  const S = t => clamp((tau(t) - TA) * SPEED / LEN);
  archer.ride = t => (tau(Math.max(t, REL)) - TA) * SPEED;                  // путь, который стрела прошла вместе с тетивой
  const tipAt = (s, o) => o.set(lerp(A.x, E.x, s), lerp(A.y, E.y, s) + 2.2 * s * (1 - s), lerp(A.z, E.z, s));
  const contact = tipAt(sM, V());
  // конверт: свободный полёт под действием тяжести с постоянным вращением
  const v0 = contact.clone().sub(rel.p).divideScalar(TC); v0.y += GR * TC / 2; const envPos = (k, o) => o.copy(rel.p).addScaledVector(v0, k).setY(rel.p.y + v0.y * k - GR * k * k / 2);
  const qc = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -0.06)), dq = qc.clone().multiply(rel.q.clone().invert()); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w); const spin = { a: V(dq.x, dq.y, dq.z).normalize(), w: (2 * Math.acos(clamp(dq.w, -1, 1)) + TAU * 1) / TC };
  const envRot = (k, o) => o.setFromAxisAngle(spin.a, spin.w * k).multiply(rel.q);
  const cA = track([[0, [1.32, 1.42, -1.85, 0.03, 1.33, -0.1, 34]], [0.5, [1.45, 1.38, -1.95, 0.04, 1.33, -0.1, 35]], [1.4, [2.6, 0.98, -1.75, 0.12, 1.22, -0.2, 42]], [1.95, [2.85, 0.85, -1.55, 0.14, 1.65, -0.6, 44]], [2.9, [3.0, 0.8, -1.4, 0.3, 5.2, -7.2, 30]]]);
  const cC = track([[4.7, [1.25, 1.24, -1.9, 0.06, 1.42, -0.42, 40]], [5.7, [1.95, 1.42, -0.95, 0.05, 1.46, -0.28, 40]], [6.7, [1.3, 1.6, -0.12, 0.05, 1.56, -0.1, 34]], [7.5, [0.8, 1.66, 0.36, 0.08, 1.57, -0.6, 33]], [REL, [0.27, 1.625, 0.22, 0.02, 1.6, -7, 36]]]);
  const cD = track([[REL, [0.27 - A.x, 1.625 - A.y, 0.22 - (A.z + ARROW_LEN / 2), 0.02 - A.x, 1.6 - A.y, -7 - (A.z + ARROW_LEN / 2), 36, 0]], [8.95, [0.24, 0.2, 1.25, 0, 0.05, -5, 52, 0.02]], [9.55, [0.72, 0.1, 0.62, 0, 0, -0.35, 58, 0.16]], [10.1, [0.42, 0.06, -1.05, 0, 0.02, 0.35, 56, -0.12]], [10.55, [-0.42, 0.2, -0.85, 0, 0, 0.1, 54, -0.22]], [11.0, [-0.92, 0.16, -0.18, 0, 0.02, -0.62, 46, -0.06]], [TOUCH, [-0.8, 0.13, -0.36, 0, 0, -0.52, 36, 0.03]], [HIT, [-0.82, 0.16, 0.35, 0, 0, -0.15, 42, 0]]]);
  const cues = [[0.02, 'intro'], [1.62, 'throw'], [2.95, 'sky'], [5.2, 'draw'], [REL, 'release'], [REL + 0.2, 'fly'], [10.95, 'slow'], [TOUCH, 'tear'], [HIT, 'hit']];

  // конверт в руке: пальцы на лицевой стороне, большой палец сзади
  function holdEnv(o) { const f = archer.hf[1], n = archer.hn[1], z = n.clone().negate(), y = z.clone().cross(f); o.q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, y, z)); o.p.copy(archer.hands[1]).addScaledVector(f, 0.078 + EW / 2).addScaledVector(n, 0.02).addScaledVector(y, 0.01); archer.held = { p: o.p.clone(), x: f.clone(), y: y.clone(), z: z.clone() }; o.p.x += RX; }

  // ---------- состояние
  let stage = 'idle', hits = 0, tug = 0, tugT = 9, t = 0, p = 0, o = 0, clock = 0, shakeT = 9, cueI = 0, dim = 0, flash = 0; const q1 = V(), q2 = V(), q3 = V(), prev = V(), vel = V(), focus = V(), Z = V(0, 0, 1), Q = new THREE.Quaternion(), pd = { x: 0, y: 0 };
  const look = V(); let roll = 0; const party = { next: 0, i: 0 };

  function posArrow(dt) {
    arrow.visible = t >= 4.45 && !(stage === 'open' && o > 0.5);
    if (t < REL) { arrow.quaternion.copy(archer.bow.g.quaternion); arrow.position.set(0, 0, -ARROW_LEN).applyQuaternion(arrow.quaternion).add(archer.nockW); arrow.position.x += RX; return; }
    const s = S(t); tipAt(s, q1); tipAt(Math.min(1, s + 0.002), q2); tipAt(Math.max(0, s - 0.002), q3);
    Q.setFromUnitVectors(Z, q3.sub(q2).normalize()); arrow.quaternion.copy(Q); arrow.rotateZ(s * LEN * 1.35); arrow.position.copy(q1);
    if (t > HIT) { const u = t - HIT, a = 0.075 * Math.exp(-3 * u) * Math.sin(u * 60); Q.setFromAxisAngle(q2.set(1, 0.35, 0).normalize(), a); arrow.position.sub(PIN).applyQuaternion(Q).add(PIN); arrow.quaternion.premultiply(Q); }
    if (tug > 0) { const w = Math.exp(-7 * tugT) * Math.sin(tugT * 52) * 0.05; Q.setFromAxisAngle(q2.set(0.3, 1, 0).normalize(), w); arrow.position.sub(PIN).applyQuaternion(Q).add(PIN); arrow.quaternion.premultiply(Q); q1.set(0, 0, tug).applyQuaternion(arrow.quaternion); arrow.position.add(q1); }
    if (stage === 'pull' || stage === 'wait2' || stage === 'open') {
      const wob = ss(0, 0.05, p) * (1 - ss(0.12, 0.2, p)) * Math.sin(p * 46) * 0.03; Q.setFromAxisAngle(q2.set(0.3, 1, 0).normalize(), wob); arrow.position.sub(PIN).applyQuaternion(Q).add(PIN); arrow.quaternion.premultiply(Q);
      const out = 0.62 * Math.pow(clamp((p - 0.1) / 0.36), 1.5), f = Math.max(0, p - 0.46); q1.set(0, 0, out).applyQuaternion(arrow.quaternion); arrow.position.add(q1);
      if (f) { arrow.position.x += 0.55 * f; arrow.position.y += 0.9 * f - GR * f * f / 2; arrow.position.z += 1.5 * f; q1.set(0, 0, ARROW_LEN / 2).applyQuaternion(arrow.quaternion).add(arrow.position); Q.setFromAxisAngle(q2.set(0.8, 0.5, 0.2).normalize(), 3.4 * f); arrow.position.sub(q1).applyQuaternion(Q).add(q1); arrow.quaternion.premultiply(Q); }
      if (arrow.position.y < -0.2) arrow.visible = false;
    }
  }
  function posEnv() {
    const g = env.g; env.cert.visible = stage === 'open';
    if (stage === 'open' && o > 2.1) return;
    if (t < 1.9) { holdEnv(hold); g.position.copy(hold.p); g.quaternion.copy(hold.q); env.bx.value = 0.1 * Math.sin(clock * 2) + 0.25 * ss(1.3, 1.6, t); env.by.value = 0; }
    else if (t < TOUCH) { const k = tau(t), f = 1 - ss(11.0, TOUCH, t) * 0.5; envPos(k, g.position); envRot(k, g.quaternion); env.bx.value = 0.5 * Math.sin(k * 15) * f; env.by.value = 0.45 * Math.sin(k * 12 + 1) * f; }
    else {
      const pen = PEN * ss(TOUCH + 0.02, 12.05, t), b = ss(TOUCH, 12.0, t); tipAt(S(t), q1); g.position.set(PIN.x, q1.y, q1.z + pen + 0.004); g.rotation.set(0, 0, -0.06 - 0.03 * ss(HIT, HIT + 0.1, t), 'YXZ');
      const w = ss(HIT - 0.03, HIT + 0.07, t); env.bx.value = lerp(lerp(0.3, 2.1, b), -0.7, w); env.by.value = lerp(lerp(0.2, 2.3, b), 0.12 * Math.exp(-(t - HIT) * 3) * Math.sin(t * 30), w); g.position.z += 0.006 * w;
    }
    if (stage === 'pull' || stage === 'wait2' || stage === 'open') {
      const k = ss(0.55, 2.2, p); g.position.lerp(q1.copy(K.F), k); g.position.y += Math.sin(clock * 1.5) * 0.012 * k; g.rotation.z = lerp(-0.09, Math.sin(clock * 0.9) * 0.025, k); g.rotation.y = Math.sin(clock * 0.7) * 0.11 * k; g.rotation.x = Math.sin(clock * 0.8 + 1) * 0.05 * k; env.bx.value *= 1 - k; env.glow.value = 0.1 + 1.25 * k;
      env.hole.visible = p > 0.7; env.hole.material.color.setRGB(lerp(0.03, 1, k), lerp(0.02, 0.86, k), lerp(0.01, 0.5, k));
    }
    if (stage === 'open') {
      const sh = ss(0, 0.1, o) * (1 - ss(0.38, 0.5, o)); g.rotation.z += Math.sin(o * 70) * 0.03 * sh; g.scale.setScalar(1 + 0.05 * sh);
      const u = Math.max(0, o - 0.42); env.seal.forEach((h, i) => { const d = i ? 1 : -1; h.position.set(d * u * 0.42, u * 0.35 - u * u * 1.9, 0.006 + u * 0.5); h.rotation.set(u * 5, d * u * 7, d * u * 6); h.visible = u < 1.2; }); if (u > 0) env.hole.visible = false;
      const f = ss(0.55, 1.25, o); env.hinge.rotation.x = -Math.PI * 1.025 * f; env.hinge.position.z = lerp(0.0065, 0.0002, ss(0.6, 1, f)); env.glow.value = 1.35 + 0.2 * ss(0.6, 1.4, o); env.bx.value = env.by.value = 0;
      const sl = ss(1.15, 2.1, o); env.cert.position.y = -0.02 + sl * LIFT; g.position.y -= 0.1 * sl;
    }
  }
  const LIFT = EH / 2 + env.cw / 2 + 0.01, cs = { p: V(), q: new THREE.Quaternion(), s: 1, e: V() };
  function posCert() {
    if (stage !== 'open' || o <= 2.1) return;
    if (env.cert.parent !== scene) { env.cert.position.y = -0.02 + LIFT; env.g.updateMatrixWorld(true); scene.attach(env.cert); cs.p.copy(env.cert.position); cs.q.copy(env.cert.quaternion); cs.s = env.cert.scale.x; cs.e.copy(env.g.position); }
    const k = ss(2.1, 3.15, o), c = env.cert; c.position.lerpVectors(cs.p, K.C, k); c.position.z += Math.sin(k * Math.PI) * 0.12; c.position.y += Math.sin(clock * 1.1) * 0.004 * K.H * k;
    Q.setFromEuler(new THREE.Euler(Math.sin(clock * 0.8) * 0.022 * k, Math.sin(clock * 0.6) * 0.045 * k + Math.sin(k * Math.PI) * 0.28, 0)); c.quaternion.slerpQuaternions(cs.q, Q, ss(2.3, 3.2, o)); c.scale.setScalar(lerp(cs.s, K.cs, k));
    const d = Math.max(0, o - 2.15), g = env.g; g.position.set(cs.e.x, cs.e.y + d * 0.1 - d * d * 0.75, cs.e.z - d * 0.12); g.rotation.set(-d * 0.7, d * 0.3, d * 0.35); g.visible = d < 2;
  }

  // ---------- камера
  function camera() {
    let off = 0; roll = 0;
    if (t < 2.9) { const c = cA(t); cam.position.set(c[0], c[1], c[2]); look.set(c[3], c[4], c[5]); setFov(c[6]); if (t < 0.6) { const k = 1 - ss(0, 0.6, t); cam.position.x += Math.sin(clock * 0.35) * 0.08 * k; cam.position.y += Math.sin(clock * 0.27) * 0.04 * k; } off = 1 - ss(0, 1.1, t); look.lerp(env.g.position, 0.88 * ss(1.95, 2.45, t)); }
    else if (t < 4.7) { const k = (t - 2.9) / 1.8, e = env.g.position; cam.position.copy(e).addScaledVector(SUN, -1.5 + 0.25 * k).add(q1.set(0.05, lerp(-0.2, 0.05, k), lerp(0.55, -0.35, k))); look.copy(e).add(q1.set(0, 0.02, 0)); setFov(36); roll = lerp(0.12, -0.1, k); }
    else if (t < REL) { const c = cC(t); cam.position.set(c[0], c[1], c[2]); look.set(c[3], c[4], c[5]); setFov(c[6]); if (asp < 1) cam.position.sub(look).multiplyScalar(1 + 0.34 * (1 - ss(6.6, 7.9, t))).add(look); if (t > 7) { const a = 0.0025 * ss(7, 8.5, t); cam.position.x += Math.sin(t * 37) * a; cam.position.y += Math.sin(t * 43) * a; } }
    else {
      const c = cD(Math.min(t, HIT)); tipAt(S(Math.min(t, HIT)), q1); q1.z += ARROW_LEN / 2; cam.position.set(q1.x + c[0], q1.y + c[1], q1.z + c[2]); look.set(q1.x + c[3], q1.y + c[4], q1.z + c[5]); let f = c[6]; roll = c[7]; if (asp < 1) cam.position.sub(look).multiplyScalar(1 + 0.4 * (ss(9.1, 9.6, t) - 0.9 * ss(9.7, 10.1, t) + 0.9 * ss(10.5, 11, t))).add(look);
      if (t > HIT) { const k = ss(HIT, END - 0.15, t); cam.position.lerp(K.w1, k); look.lerp(K.look1, k); f = lerp(f, 38, k); }
      setFov(f);
    }
    if (stage === 'wait1') { cam.position.x += Math.sin(clock * 0.5) * 0.02; cam.position.y += Math.sin(clock * 0.4) * 0.012; }
    if (stage === 'pull' || stage === 'wait2' || stage === 'open') { const k = ss(0.35, 2.1, p); cam.position.lerp(K.w2, k); look.lerp(K.F, k); setFov(38); }
    if (shakeT < 1.2) { const a = 0.05 * Math.exp(-5 * shakeT); cam.position.x += Math.sin(shakeT * 71) * a; cam.position.y += Math.sin(shakeT * 83 + 1) * a; }
    cam.lookAt(look); if (roll) cam.rotateZ(roll);
    if (off > 0.001 && asp > 1.15) cam.setViewOffset(W, H, -W * 0.17 * off, 0, W, H); else if (off > 0.001) cam.setViewOffset(W, H, 0, H * -0.015 * off, W, H); else if (cam.view) cam.clearViewOffset();
  }

  // ---------- события
  const white = new THREE.Color(0xf4f7ff), gold = new THREE.Color(0xffc45a), dust = new THREE.Color(0xcaa884), bark = [0x6b4e3a, 0x8c6a4c, 0x3d2c22, 0xc9a071].map(c => new THREE.Color(c));
  const fireCols = [0xff5a3c, 0xffc83d, 0x5ab4ff, 0x86e06a, 0xffffff, 0xff7ad0].map(c => new THREE.Color(c));
  function burstSnow(x, y, z, n, v, s = 0.05, dz = 0) { for (let i = 0; i < n; i++) puffs.add(x + (R() - 0.5) * 0.3, y + (R() - 0.5) * 0.2, z + (R() - 0.5) * 0.3, (R() - 0.5) * v, (R() - 0.3) * v, (R() - 0.5) * v + dz, 0.8 + R() * 1.2, s * (0.5 + R()), white, { g: 1.1, k: 1.6, grow: 1.6, al: 0.7 }); }
  function onCue(n) {
    snd.play(n);
    if (n === 'release') burstSnow(AX, 1.5, -0.7, 26, 1.4, 0.014);
    if (n === 'tear') for (let i = 0; i < 14; i++) bits.add(PIN.x + (R() - 0.5) * 0.04, contact.y, contact.z, (R() - 0.5) * 0.6, (R() - 0.3) * 0.6, -0.4 * R(), 0.006 + R() * 0.008, 0.005, new THREE.Color(0xf0e2c4), { l: 1.5, g: 0.6, k: 1.5 });
    if (n === 'hit') {
      shakeT = 0; for (let i = 0; i < 40; i++) { const a = R() * TAU, v = 0.7 + R() * 1.9; bits.add(PIN.x + Math.cos(a) * 0.2, PIN.y + Math.sin(a) * 0.15, PIN.z + 0.03, Math.cos(a) * v, Math.sin(a) * v + 0.6, 0.5 + R() * 1.6, 0.007 + R() * 0.012, 0.02 + R() * 0.035, bark[i % 4], { g: 9.8, k: 0.5, l: 1.5, lit: 0.75, fl: 0 }); }
      burstSnow(PIN.x, PIN.y, PIN.z + 0.08, 70, 2.2, 0.018, 0.6);
      for (let i = 0; i < 230; i++) puffs.add(PIN.x + (R() - 0.5) * 3, PIN.y + 1.6 + R() * 2.6, PIN.z + R() * 1.3, (R() - 0.5) * 0.3, -0.4 - R(), (R() - 0.5) * 0.2, 1.4 + R() * 1.6, 0.008 + R() * R() * 0.035, white, { g: 1.7, k: 0.9, grow: 0.5, al: 0.9 });
    }
  }
  const U = () => K.H, at = (x, y, z, out) => out.set(K.F.x + x * K.W / 2, K.F.y + y * K.H / 2, K.F.z + 0.12 + z);
  function pop(i) {
    const P = poppers[i], u = Math.min(K.H, K.W * 1.5), d = P.flip; P.kick = 1; P.lid.visible = false; const m = P.mouth.clone(); snd.play('pop');
    for (let j = 0; j < (lite ? 62 : 95); j++) { const a = Math.PI / 2 - d * (0.42 + (R() - 0.5) * 0.85) * (asp > 1 ? 1.15 : 0.62), v = u * (1.5 + R() * 2.7); const c = COLORS[(R() * COLORS.length) | 0], w = u * (0.011 + R() * 0.012); bits.add(m.x, m.y, m.z + (R() - 0.5) * 0.05, Math.cos(a) * v, Math.sin(a) * v, (R() - 0.55) * u * 0.9, w, w * (R() < 0.3 ? 1 : 0.55), c, { g: u * 0.95, k: 2.5, l: 5 + R() * 3, fl: u * 0.12 }); }
    for (let j = 0; j < (lite ? 3 : 4); j++) { const a = Math.PI / 2 - d * (0.2 + R() * 0.62) * (asp > 1 ? 1.2 : 0.6), v = u * (2.1 + R() * 1.4); ribbons.add(m, q1.set(Math.cos(a) * v, Math.sin(a) * v, R() < 0.7 ? -u * (0.5 + R() * 0.4) : u * 0.12 * R()), u, COLORS[(R() * COLORS.length) | 0]); }
    for (let j = 0; j < 22; j++) { const a = Math.PI / 2 - d * (0.4 + (R() - 0.5)), v = u * (0.6 + R() * 1.7); sparks.add(m.x, m.y, m.z, Math.cos(a) * v, Math.sin(a) * v, 0, 0.35 + R() * 0.35, u * 0.018, gold, { k: 3 }); }
    sparks.add(m.x, m.y, m.z, 0, 0, 0, 0.16, u * 0.36, white, { al: 0.8 }); for (let j = 0; j < 7; j++) puffs.add(m.x, m.y, m.z, (R() - 0.5) * u * 0.4, u * (0.2 + R() * 0.4), 0, 1.1, u * 0.09, white, { al: 0.16, grow: 1.6, k: 2 });
  }
  function toss() { const c = crackers.find(k => k.a < 0); if (!c) return; const s = R() < 0.5 ? -1 : 1, u = Math.min(K.H, K.W * 1.5); c.a = 0; at(s * (0.55 + R() * 0.5), -1.15, 0.05 + R() * 0.1, c.p = V()); c.v = V(-s * K.W * (0.05 + R() * 0.16), K.H * (1.45 + R() * 0.55), 0); c.gr = K.H * 1.55; c.life = 0.72 + R() * 0.25; c.w = (R() - 0.5) * 16; c.s = u * 1.05; c.o.g.visible = true; snd.play('fuse'); }
  function bang(c) {
    const u = Math.min(K.H, K.W * 1.5), g = c.o.g.position; c.a = -1; c.o.g.visible = false; snd.play('bang'); flash = Math.max(flash, 0.5);
    sparks.add(g.x, g.y, g.z, 0, 0, 0, 0.13, u * 0.6, white, { al: 1 }); sparks.add(g.x, g.y, g.z, 0, 0, 0, 0.3, u * 0.42, gold, { al: 0.8 });
    for (let j = 0; j < 58; j++) { const a = R() * TAU, v = u * (0.25 + R() * 1.6); sparks.add(g.x, g.y, g.z, Math.cos(a) * v, Math.sin(a) * v, (R() - 0.5) * u * 0.4, 0.35 + R() * 0.65, u * (0.009 + R() * 0.012), R() < 0.6 ? gold : fireCols[0], { k: 3.6, g: u * 0.35, tw: 0.55 }); }
    for (let j = 0; j < 22; j++) { const a = R() * TAU, v = u * (0.4 + R() * 1.1); bits.add(g.x, g.y, g.z, Math.cos(a) * v, Math.sin(a) * v, (R() - 0.5) * u * 0.3, u * 0.009, u * 0.013, COLORS[R() < 0.75 ? 0 : 1], { g: u * 1.1, k: 2.8, l: 3, fl: u * 0.1 }); }
    for (let j = 0; j < 6; j++) puffs.add(g.x, g.y, g.z, (R() - 0.5) * u * 0.3, (R() - 0.2) * u * 0.2, 0, 1.3, u * 0.11, white, { al: 0.15, grow: 1.5, k: 2 });
  }
  function firework() {
    const u = Math.min(K.H, K.W * 1.5), a0 = R() * TAU, x = (asp > 1 ? (R() < 0.5 ? -1 : 1) * (0.5 + R() * 0.42) : (R() - 0.5) * 1.7), y = asp > 1 ? 0.1 + R() * 0.75 : (R() < 0.75 ? 0.72 + R() * 0.25 : -0.75); at(x, y, -0.3, q1); const c = fireCols[(R() * fireCols.length) | 0], c2 = fireCols[(R() * fireCols.length) | 0], n = lite ? 54 : 84;
    sparks.add(q1.x, q1.y, q1.z, 0, 0, 0, 0.2, u * 0.4, c, { al: 0.7 });
    for (let j = 0; j < n; j++) { const a = a0 + j / n * TAU, ring = j % 2, v = u * (ring ? 0.95 : 0.55) * (0.93 + R() * 0.14); sparks.add(q1.x, q1.y, q1.z, Math.cos(a) * v, Math.sin(a) * v, 0, 1.1 + R() * 0.7, u * 0.024, ring ? c : c2, { k: 2.3, g: u * 0.13, tw: ring ? 0 : 0.6 }); }
  }
  const script = [[0.42, () => { snd.play('seal'); const g = env.g.position; for (let i = 0; i < 26; i++) { const a = R() * TAU, v = 0.2 + R() * 0.7; bits.add(g.x, g.y, g.z + 0.02, Math.cos(a) * v, Math.sin(a) * v, 0.3 * R(), 0.004 + R() * 0.007, 0.005, new THREE.Color(0xb3161f), { g: 2, l: 1.4 }); } }], [1.15, () => snd.play('slide')], [2.15, () => { snd.play('fanfare'); flash = 1; }],
    [3.05, () => pop(0)], [3.2, () => pop(1)], [3.3, firework], [3.35, toss], [3.8, toss], [3.95, firework], [4.15, toss], [4.6, () => pop(1)], [4.7, () => pop(0)], [4.8, toss], [4.9, firework], [5.2, toss], [5.7, firework], [5.75, toss], [6.4, () => pop(0)], [6.5, () => pop(1)], [6.6, toss], [6.9, firework], [7.1, toss], [7.7, firework], [8.0, toss], [8.9, () => pop(1)], [9.0, () => pop(0)], [9.2, firework], [9.6, toss], [10.6, firework], [11.4, toss], [12, () => pop(0)], [12.2, () => pop(1)], [13, firework]];
  function partyStep(dt) {
    while (party.i < script.length && o >= script[party.i][0]) script[party.i++][1]();
    if (party.i >= script.length && o < 60) { party.next -= dt; if (party.next <= 0) { party.next = 1.6 + R() * 1.6; const k = R(); if (k < 0.4) firework(); else if (k < 0.75) toss(); else pop(R() < 0.5 ? 0 : 1); } }
    poppers.forEach((P, i) => {
      const k = ss(2.55, 2.9, o); P.g.visible = k > 0; if (!k) return; P.kick = (P.kick || 0) * Math.exp(-7 * dt); if (P.kick < 0.04) P.lid.visible = true; const u = Math.min(K.H, K.W * 1.5), d = P.flip, s = u * (asp > 1 ? 1.15 : lerp(0.72, 1.05, ss(0.62, 0.48, asp))) * (1 + 0.25 * P.kick);
      at(-d * (asp > 1 ? 0.8 : 0.84), lerp(-1.5, asp > 1 ? -0.9 : -0.86, k), 0.12, P.g.position); P.g.rotation.z = -d * (asp > 1 ? 0.62 : 0.4) + Math.sin(clock * 2 + i) * 0.03; P.g.position.y -= P.kick * 0.045 * u; P.g.scale.set(s * (1 + 0.15 * P.kick), s, s); P.g.updateMatrixWorld(); P.mouth = V(0, 0.19, 0).applyMatrix4(P.g.matrixWorld);
    });
    crackers.forEach(c => { if (c.a < 0) return; c.a += dt; c.v.y -= c.gr * dt; c.p.addScaledVector(c.v, dt); const g = c.o.g; g.position.copy(c.p); g.rotation.z += c.w * dt; g.scale.setScalar(c.s); g.updateMatrixWorld(); c.o.tip.getWorldPosition(q1); for (let j = 0; j < 2; j++) sparks.add(q1.x, q1.y, q1.z, (R() - 0.5) * 0.3, (R() - 0.5) * 0.3, 0, 0.25, c.s * 0.02, gold, { tw: 0.5 }); if (c.a > c.life) bang(c); });
    if (o > 4 && R() < dt * 9) { const u = Math.min(K.H, K.W * 1.5); at((R() - 0.5) * 2.2, 1.12, (R() - 0.7) * 0.35, q1); bits.add(q1.x, q1.y, q1.z, 0, -u * 0.1, 0, u * 0.013, u * 0.008, COLORS[(R() * COLORS.length) | 0], { g: u * 0.45, k: 2.6, l: 7, fl: u * 0.12 }); }
  }

  // ---------- интерфейс
  const ring = $('#ring'), hint = $('#hint'), body = document.body;
  const say = s => { if (s) hint.textContent = s; hint.classList.toggle('on', !!s); ring.classList.toggle('on', !!s); };
  const go = s => { stage = s; body.dataset.stage = s; };
  const scr = (v, out) => { q3.copy(v).project(cam); out.x = (q3.x + 1) / 2 * W; out.y = (1 - q3.y) / 2 * H; return out; };
  const segA = { x: 0, y: 0 }, segB = { x: 0, y: 0 };
  function onArrow(x, y) { scr(q1.copy(PIN), segA); scr(q1.set(0, 0, ARROW_LEN).applyQuaternion(arrow.quaternion).add(arrow.position), segB); const dx = segB.x - segA.x, dy = segB.y - segA.y, k = clamp(((x - segA.x) * dx + (y - segA.y) * dy) / (dx * dx + dy * dy)); return Math.hypot(x - segA.x - dx * k, y - segA.y - dy * k) < 42; }
  function onEnv(x, y) { const g = env.g.position; scr(q1.set(g.x - EW / 2, g.y + EH / 2, g.z), segA); scr(q1.set(g.x + EW / 2, g.y - EH / 2, g.z), segB); return x > segA.x - 24 && x < segB.x + 24 && y > segA.y - 24 && y < segB.y + 24; }
  function onCert(x, y) { const g = env.cert.position, s = env.cert.scale.x; scr(q1.set(g.x - env.cw * s / 2, g.y + env.ch * s / 2, g.z), segA); scr(q1.set(g.x + env.cw * s / 2, g.y - env.ch * s / 2, g.z), segB); return x > segA.x && x < segB.x && y > segA.y && y < segB.y; }
  const hit = (x, y) => stage === 'wait1' ? onArrow(x, y) : stage === 'wait2' ? onEnv(x, y) : stage === 'open' && o > 4.2 ? onCert(x, y) : false;
  const viewer = $('#viewer'), openViewer = () => { viewer.showModal ? viewer.showModal() : viewer.setAttribute('open', ''); viewer.scrollTop = 0; };
  function chips(n, v) {                       // щепки и труха из-под стрелы
    for (let i = 0; i < n; i++) { const a = R() * TAU, s = v * (0.6 + R() * 1.1); bits.add(PIN.x + Math.cos(a) * 0.045, PIN.y + Math.sin(a) * 0.045, PIN.z + 0.035, Math.cos(a) * s, Math.sin(a) * s + v * 0.9, v * (0.7 + R() * 1.1), 0.006 + R() * 0.011, 0.018 + R() * 0.034, bark[(R() * 4) | 0], { g: 9.8, k: 0.5, l: 1.5, fl: 0 }); }
    for (let i = 0; i < n * 0.8; i++) puffs.add(PIN.x, PIN.y, PIN.z + 0.05, (R() - 0.5) * v * 0.8, (R() - 0.3) * v * 0.6, R() * v * 0.7, 0.5 + R() * 0.7, 0.006 + R() * 0.014, dust, { g: 1.4, k: 2.4, grow: 1, al: 0.75 });
  }
  function act() {
    if (stage === 'wait1' && hits < 2) { hits++; tugT = 0; shakeT = 0.45; snd.play('tug'); chips(10 + hits * 5, 0.75 + hits * 0.15); say(['', 'Ещё раз', 'И ещё раз'][hits]); }
    else if (stage === 'wait1') { chips(34, 1.35); shakeT = 0.3; go('pull'); p = 0; say(''); snd.play('pull'); setTimeout(() => stage !== 'idle' && snd.play('light'), 650); }
    else if (stage === 'wait2') { go('open'); o = 0; party.i = 0; party.next = 1; say(''); }
    else if (stage === 'open') openViewer();
  }
  function reset() { t = 0; p = o = 0; hits = 0; tug = 0; tugT = 9; cueI = 0; shakeT = 9; party.i = 0; env.reset(); archer.pose(0, clock); holdEnv(hold); archer.reset(); bits.clear(); sparks.clear(); puffs.clear(); ribbons.clear(); poppers.forEach(P => { P.g.visible = false; }); crackers.forEach(c => { c.a = -1; c.o.g.visible = false; }); say(''); }
  function start() { snd.start(); if (t > 0) reset(); go('film'); }
  $('#start').onclick = start; $('#back').onclick = () => { reset(); go('idle'); }; $('#zoom').onclick = openViewer; $('#close').onclick = () => (viewer.close ? viewer.close() : viewer.removeAttribute('open'));
  viewer.addEventListener('click', e => { if (e.target === viewer) viewer.close?.(); });
  $('#mute').onclick = e => { snd.mute(!snd.muted); e.currentTarget.setAttribute('aria-pressed', snd.muted); e.currentTarget.setAttribute('aria-label', snd.muted ? 'Включить звук' : 'Выключить звук'); };
  canvas.addEventListener('pointerdown', e => { pd.x = e.clientX; pd.y = e.clientY; });
  canvas.addEventListener('pointerup', e => { if (Math.hypot(e.clientX - pd.x, e.clientY - pd.y) > 24) return; snd.ctx?.resume?.(); if (hit(e.clientX, e.clientY)) act(); else if (stage === 'wait1' || stage === 'wait2') { hint.classList.remove('nudge'); void hint.offsetWidth; hint.classList.add('nudge'); } });
  canvas.addEventListener('pointermove', e => { canvas.style.cursor = hit(e.clientX, e.clientY) ? 'pointer' : ''; });
  addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && (stage === 'wait1' || stage === 'wait2') && e.target === body) { e.preventDefault(); act(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) snd.ctx?.suspend?.(); else if (stage !== 'idle') snd.ctx?.resume?.(); });

  // ---------- шаг
  function step(dt) {
    clock += dt; shakeT += dt; tugT += dt; tug += (hits * 0.036 - tug) * (1 - Math.exp(-16 * dt)); flash *= Math.exp(-4 * dt);
    if (stage === 'film') { t += dt; while (cueI < cues.length && t >= cues[cueI][0]) onCue(cues[cueI++][1]); if (t >= END) { t = END; go('wait1'); say('Нажмите на стрелу'); } }
    else if (stage === 'wait1') t += 0; else if (stage === 'pull') { p += dt; if (p >= 2.3) { go('wait2'); say('Нажмите на конверт'); } }
    else if (stage === 'wait2') p += dt; else if (stage === 'open') { p += dt; o += dt; }
    archer.g.visible = t < 11; if (archer.g.visible) archer.update(t, clock, dt);
    posArrow(); posEnv(); posCert();
    const dk = stage === 'pull' || stage === 'wait2' || stage === 'open' ? ss(0.6, 2.2, p) : 0; world.setDim(dk);
    const rk = dk * (stage === 'open' ? 1 : 0.72) + (stage === 'open' ? 0.28 * ss(0.5, 1.5, o) : 0); rays.m.visible = rk > 0.01;
    if (rays.m.visible) { rays.u.t.value = clock; rays.u.k.value = rk * (stage === 'open' ? lerp(1, 0.62, ss(3.4, 5.5, o)) : 1); rays.u.f.value = flash; rays.m.position.set(K.F.x, lerp(env.g.position.y, K.C.y, stage === 'open' ? ss(2, 3, o) : 0), stage === 'open' ? PIN.z + 0.2 : clamp(env.g.position.z - 0.07, PIN.z - 0.05, PIN.z + 0.2)); rays.m.scale.setScalar(Math.max(K.H, K.W) * 2.3); }
    camera();
    if (t > REL + 0.4 && t < 11 && stage === 'film') puffs.add(arrow.position.x + (R() - 0.5) * 0.05, arrow.position.y + (R() - 0.5) * 0.05, arrow.position.z + ARROW_LEN, (R() - 0.5) * 0.3, (R() - 0.5) * 0.3, -2, 0.5, 0.02, white, { al: 0.5, grow: 2 });
    if (stage === 'open') partyStep(dt);
    if ((stage === 'pull' || stage === 'wait2') && R() < dt * 26 * dk) { const a = R() * TAU, r = 0.12 + R() * 0.2; sparks.add(env.g.position.x + Math.cos(a) * r, env.g.position.y + Math.sin(a) * r, env.g.position.z - 0.05, Math.cos(a) * 0.12, Math.sin(a) * 0.12 + 0.05, 0.05, 1.6 + R(), 0.006 + R() * 0.009, gold, { tw: 0.8 }); }
    sparks.update(dt); puffs.update(dt); bits.update(dt); ribbons.update(dt);
    vel.copy(cam.position).sub(prev).divideScalar(Math.max(dt, 1e-3)); if (vel.length() > 60) vel.set(0, 0, 0); prev.copy(cam.position); snow.update(clock, cam.position, vel); snow.u.uA.value = 1 - 0.55 * dk;
    focus.copy(t < 2.9 ? q1.set(0, 1, 0) : t < 4.7 ? env.g.position : t < REL ? q1.set(0, 1, 0) : t < HIT ? arrow.position : PIN); world.follow(cam, focus);
    if (stage === 'wait1' || stage === 'wait2') { const g = stage === 'wait1' ? q1.set(0, 0, ARROW_LEN - 0.1).applyQuaternion(arrow.quaternion).add(arrow.position) : q1.copy(env.g.position); cam.updateMatrixWorld(); scr(g, segA); ring.style.transform = `translate(${segA.x.toFixed(1)}px,${segA.y.toFixed(1)}px)`; }
    if (stage === 'open' && o > 4.4 && !body.classList.contains('done')) body.classList.add('done'); if (stage !== 'open') body.classList.remove('done');
  }
  const render = () => renderer.render(scene, cam);
  layout(); addEventListener('resize', layout); renderer.initTexture(tex); renderer.compile(scene, cam); step(0.016); render(); go('idle');

  // ---------- цикл с подстройкой качества под устройство
  let last = 0, acc = 0, cnt = 0, manual = false;
  function loop(now) {
    if (manual) return; requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; if (raw <= 0) return; step(Math.min(raw, 0.05)); render();
    if (raw < 0.2) { acc += raw; if (++cnt === 45) { const f = acc / cnt; if (f > 0.038) { if (dpr > 1.05) { dpr = Math.max(1, dpr * 0.8); layout(); } else if (renderer.shadowMap.autoUpdate && f > 0.045) { renderer.shadowMap.autoUpdate = false; world.sun.castShadow = false; } } acc = cnt = 0; } }
  }
  requestAnimationFrame(n => { last = n; loop(n + 1); });
  // для проверки кадров: прокрутка без ожидания
  window.__card = { look(p, l, f) { cam.position.set(...p); cam.clearViewOffset(); cam.fov = f; cam.updateProjectionMatrix(); cam.lookAt(...l); render(); }, scene, hold() { manual = true; }, run(sec, dt = 1 / 30) { for (let s = 0; s < sec - 1e-6; s += dt) step(dt); render(); }, start, act, hit, get state() { return { stage, t, p, o, dpr, hits }; }, archer, env, arrow, cam, THREE, seg: () => { onArrow(0, 0); return [{ ...segA }, { ...segB }]; }, info: renderer.info, snd };
}

(async () => {
  const fail = (txt, img) => { $('#start').hidden = true; $('#title').textContent = txt; document.body.dataset.stage = 'fail'; if (img) { $('#viewer').showModal?.(); $('#close').hidden = true; } };
  let img, gltf; try { [img, gltf] = await Promise.all([loadCert(), loadAssets()]); } catch (e) { console.error(e); return fail('Откройте открытку по полной ссылке или QR-коду'); }
  try { boot(img, gltf); $('#start').textContent = 'Открыть'; $('#start').disabled = false; document.body.classList.add('ready'); } catch (e) { console.error(e); fail('Вам подарок', true); }
})();
