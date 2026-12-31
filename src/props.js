import * as THREE from 'three';
import { rng, noise2, lerp, clamp, ss, TAU } from './util.js';
import { toon, facet, paint } from './style.js';

export const EW = 0.46, EH = 0.32;            // конверт, м

function canvas(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const papers = {};
function paper(cx, W, H, base = [240, 226, 196]) {          // фактура бумаги считается один раз на цвет
  const key = base.join(), w = 420, h = 300; if (papers[key]) return void cx.drawImage(papers[key], 0, 0, W, H);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = (noise2(x * 0.02, y * 0.02) - 0.5) * 12 + (noise2(x * 0.35, y * 0.08) - 0.5) * 9 + (noise2(x * 0.9, y * 0.9) - 0.5) * 7, i = (y * w + x) * 4;
    d[i] = base[0] + n; d[i + 1] = base[1] + n; d[i + 2] = base[2] + n * 1.1; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); papers[key] = cv; cx.drawImage(cv, 0, 0, W, H);
}
const TW = 1024, TH = Math.round(TW * EH / EW);
const target = (g, x, y, r, a = 1) => { [['#f4f1e8', 1], ['#1c1c22', 0.82], ['#2c8fd0', 0.64], ['#d8262c', 0.45], ['#f4c52f', 0.25]].forEach(([c, k]) => { g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.arc(x, y, r * k, 0, TAU); g.fill(); }); g.globalAlpha = 1; };

export class Envelope {
  constructor(certTexture, certAspect) {
    this.bx = { value: 0 }; this.by = { value: 0 }; this.glow = { value: 0 };
    const g = this.g = new THREE.Group();
    const mat = (map, oy, side, extra) => {
      const m = toon({ map, side, alphaTest: 0.5, ...extra }, { size: 0.35, k: 0.12, stage: this.glow }), base = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.customProgramCacheKey = () => key + 'env' + oy;
      m.onBeforeCompile = s => {
        base(s); s.uniforms.uBx = this.bx; s.uniforms.uBy = this.by;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBx,uBy;')
          .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n objectNormal=normalize(objectNormal+vec3(-2.*uBx*position.x,-2.*uBy*(position.y+${oy.toFixed(3)}),0.)*sign(objectNormal.z));`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed.z+=uBx*position.x*position.x+uBy*(position.y+${oy.toFixed(3)})*(position.y+${oy.toFixed(3)});`);
      };
      return m;
    };
    const grid = (w, h) => new THREE.PlaneGeometry(w, h, 24, 16);
    const add = (geo, m, z, parent = g) => { const o = new THREE.Mesh(geo, m); o.position.z = z; o.castShadow = true; o.receiveShadow = true; parent.add(o); return o; };
    // адресная сторона
    const addr = canvas(TW, TH, (c, w, h) => {
      paper(c, w, h); c.strokeStyle = '#b8923f'; c.lineWidth = 5; c.strokeRect(26, 26, w - 52, h - 52); c.lineWidth = 1.5; c.strokeRect(38, 38, w - 76, h - 76);
      c.fillStyle = '#f7f2e4'; c.fillRect(w - 232, 62, 170, 196); c.strokeStyle = '#cbb98d'; c.setLineDash([7, 6]); c.lineWidth = 5; c.strokeRect(w - 232, 62, 170, 196); c.setLineDash([]);
      target(c, w - 147, 160, 68);
      c.strokeStyle = 'rgba(40,40,70,.55)'; c.lineWidth = 4; for (let i = 0; i < 5; i++) { c.beginPath(); for (let x = 0; x < 250; x += 6) c.lineTo(w - 470 + x, 110 + i * 24 + Math.sin(x * 0.07) * 7); c.stroke(); }
      c.strokeStyle = 'rgba(90,70,40,.45)'; c.lineWidth = 3; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(w * 0.42, h * 0.62 + i * 62); c.lineTo(w - 110 - i * 90, h * 0.62 + i * 62); c.stroke(); }
    });
    add(grid(EW, EH), mat(addr, 0, THREE.BackSide), 0).geometry.scale(1, 1, 1); addr.wrapS = THREE.RepeatWrapping; addr.repeat.x = -1;
    // подкладка — видна, когда клапан открыт
    const liner = canvas(TW, TH, (c, w, h) => {
      c.fillStyle = '#a81f27'; c.fillRect(0, 0, w, h);
      for (let y = 0; y < 9; y++) for (let x = 0; x < 13; x++) target(c, x * 86 + (y % 2) * 43, y * 86, 27, 0.9);
      const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, 'rgba(40,0,0,0)'); s.addColorStop(1, 'rgba(30,0,0,.65)'); c.fillStyle = s; c.fillRect(0, 0, w, h);
    });
    add(grid(EW - 0.004, EH - 0.004), mat(liner, 0, THREE.FrontSide), 0.0008);
    // карман: левый, правый и нижний клапаны
    const pocket = canvas(TW, TH, (c, w, h) => {
      paper(c, w, h);
      const tri = (pts, sh) => { c.save(); c.shadowColor = 'rgba(110,72,28,.2)'; c.shadowBlur = 14; c.fillStyle = sh; c.beginPath(); pts.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); c.fill(); c.restore(); };
      c.globalCompositeOperation = 'multiply';
      tri([[-20, -20], [w * 0.52, h * 0.52], [-20, h + 20]], '#fbf4e2'); tri([[w + 20, -20], [w * 0.48, h * 0.52], [w + 20, h + 20]], '#f7eed8'); tri([[-20, h + 14], [w / 2, h * 0.4], [w + 20, h + 14]], '#fffaf0');
      c.globalCompositeOperation = 'source-over'; c.strokeStyle = 'rgba(184,146,63,.9)'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(0, h + 0); c.lineTo(w / 2, h * 0.418); c.lineTo(w, h); c.stroke();
      c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.moveTo(-4, -8); c.lineTo(w * 0.47, h * 0.485); c.quadraticCurveTo(w / 2, h * 0.52, w * 0.53, h * 0.485); c.lineTo(w + 4, -8); c.closePath(); c.fill();
    });
    this.pocket = add(grid(EW, EH), mat(pocket, 0, THREE.DoubleSide), 0.005);
    // верхний клапан на шарнире
    const FH = EH * 0.56; this.hinge = new THREE.Group(); this.hinge.position.set(0, EH / 2, 0.0065); g.add(this.hinge);
    const cut = (c, w, h) => { c.fillStyle = '#000'; c.globalCompositeOperation = 'destination-in'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w * 0.545, h * 0.955); c.quadraticCurveTo(w / 2, h * 1.03, w * 0.455, h * 0.955); c.closePath(); c.fill(); c.globalCompositeOperation = 'source-over'; };
    const fh = Math.round(TW * FH / EW);
    const outer = canvas(TW, fh, (c, w, h) => {
      paper(c, w, h, [245, 232, 204]); const s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, 'rgba(120,80,30,.22)'); s.addColorStop(0.15, 'rgba(120,80,30,0)'); s.addColorStop(1, 'rgba(255,250,235,.25)'); c.fillStyle = s; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#b8923f'; c.lineWidth = 6; c.beginPath(); c.moveTo(34, 0); c.lineTo(w * 0.46, h * 0.9); c.quadraticCurveTo(w / 2, h * 0.985, w * 0.54, h * 0.9); c.lineTo(w - 34, 0); c.stroke(); cut(c, w, h);
    });
    const inner = canvas(TW, fh, (c, w, h) => {
      c.fillStyle = '#b3232b'; c.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = 0; x < 13; x++) target(c, x * 86 + (y % 2) * 43, y * 86, 27, 0.9);
      c.strokeStyle = '#efe0bd'; c.lineWidth = 34; c.beginPath(); c.moveTo(0, 0); c.lineTo(w * 0.455, h * 0.955); c.quadraticCurveTo(w / 2, h * 1.03, w * 0.545, h * 0.955); c.lineTo(w, 0); c.stroke(); cut(c, w, h);
    });
    const fg = grid(EW, FH); fg.translate(0, -FH / 2, 0);
    add(fg, mat(outer, EH / 2, THREE.FrontSide), 0, this.hinge); add(fg, mat(inner, EH / 2, THREE.BackSide), -0.0002, this.hinge);
    // сургучная печать: гранёный оттиск мишени со стрелой, две половины по линии разлома
    this.wax = toon({ vertexColors: true }, { size: 0.09, k: 0.16, stage: this.glow }); const r = rng(12), RR = 44, prof = [[0, 0.0095], [0.005, 0.0095], [0.0068, 0.0062], [0.0115, 0.0062], [0.0132, 0.0100], [0.0165, 0.0100], [0.0182, 0.0062], [0.0228, 0.0062], [0.0248, 0.0112], [0.0292, 0.0122], [0.0345, 0.0088], [0.039, 0.0]];
    const edge = Array.from({ length: RR }, (_, i) => 1 + 0.085 * Math.sin(i * 1.7) * r() + 0.06 * (r() - 0.5)), P = (i, j) => { const k = ss(0.024, 0.039, prof[j][0]), a = i / RR * TAU, q = prof[j][0] * lerp(1, edge[i % RR], k); return new THREE.Vector3(Math.cos(a) * q, Math.sin(a) * q, prof[j][1] * (1 + 0.1 * k * (edge[(i + 5) % RR] - 1) * 10 * 0.4)); };
    const red = [0xb3202a, 0xa31a24, 0xc12a31].map(c => new THREE.Color(c)), L = new THREE.Vector3(-0.45, 0.62, 0.64).normalize();
    this.seal = [0, 1].map(s => {
      const h = new THREE.Group(), T = [], i0 = s ? RR * 3 / 4 : RR / 4, jag = q => (q === 0 ? 0 : 0); for (let n = 0; n < RR / 2; n++) for (let j = 0; j < prof.length - 1; j++) { const i = i0 + n, a = P(i, j), b = P(i + 1, j), c = P(i, j + 1), d = P(i + 1, j + 1); if (j) T.push(a, c, b); T.push(b, c, d); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T.flatMap(v => v.toArray()), 3)); g.computeVertexNormals();
      // светотень рельефа запечена в цвет граней и не пропадает при любом свете
      paint(g, (c, p, nn) => { const l = nn.dot(L), q = Math.hypot(p.x, p.y); c.copy(red[(r() * 3) | 0]).multiplyScalar((l > 0.86 ? 1.32 : l > 0.7 ? 1.0 : l > 0.45 ? 0.72 : 0.46) * (q > 0.006 && q < 0.0125 || q > 0.0175 && q < 0.0235 ? 0.78 : 1)); });
      add(g, this.wax, 0, h); h.position.z = 0.006; h.userData.x = jag(0); return h;
    }); this.seal.forEach(h => g.add(h));
    // свет сквозь отверстие от стрелы
    this.hole = new THREE.Mesh(new THREE.CircleGeometry(0.0075, 20), new THREE.MeshBasicMaterial({ color: 0x140a06, toneMapped: false })); this.hole.position.z = 0.0162; this.hole.visible = false; g.add(this.hole);
    // сертификат внутри, в натуральную величину А4
    this.cw = 0.205; this.ch = this.cw / certAspect;
    this.cert = new THREE.Mesh(new THREE.PlaneGeometry(this.cw, this.ch), new THREE.MeshBasicMaterial({ map: certTexture, toneMapped: false, fog: false }));
    const back = new THREE.Mesh(this.cert.geometry, new THREE.MeshBasicMaterial({ color: 0xf3efe6, side: THREE.BackSide, toneMapped: false, fog: false })); this.cert.add(back);
    g.add(this.cert);
    this.reset();
  }
  reset() {
    this.hinge.rotation.x = 0; this.hinge.position.z = 0.0065; this.bx.value = this.by.value = this.glow.value = 0.1; this.hole.visible = false;
    this.seal.forEach(s => { s.position.set(0, 0, 0.006); s.rotation.set(0, 0, 0); s.visible = true; });
    this.g.add(this.cert); this.cert.position.set(0, -0.02, 0.0028); this.cert.rotation.set(0, 0, Math.PI / 2); this.cert.scale.setScalar(1); this.cert.visible = false;
    this.g.scale.setScalar(1); this.g.visible = true;
  }
}
