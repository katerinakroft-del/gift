// Персонаж из наборов Quaternius «Modular Character Outfits — Fantasy» и «Universal Base Characters» (CC0 1.0)
// node assets/char.mjs <папка с исходниками>  →  assets/archer.glb
import { NodeIO, Document } from '@gltf-transform/core'; import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { mergeDocuments, weld, simplifyPrimitive, prune, dedup, meshopt, unpartition } from '@gltf-transform/functions'; import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'; import sharp from 'sharp'; import { readFileSync } from 'node:fs';
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
const src = process.argv[2], io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src + '/Female_Ranger.gltf'), fem = await io.read(src + '/Female.glb');
const map = mergeDocuments(doc, fem), root = doc.getRoot(), skins = root.listSkins(), A = skins[0], fs = skins.filter(s => s.listJoints().every(j => !A.listJoints().includes(j)));
const a = A.getInverseBindMatrices().getArray(); let dmax = 0; for (const s of fs) s.getInverseBindMatrices().getArray().forEach((v, i) => { dmax = Math.max(dmax, Math.abs(v - a[i])); }); console.log('скелеты различаются не более чем на', dmax.toFixed(4));
// доля треугольников после упрощения; 0 — деталь не нужна
const keep = { Acc_Pauldrons: 0, Ranger_Arms_Bracer: 0.34, Ranger_Arms: 0.6, Ranger_Body_Belts: 0.45, Ranger_Body: 0.5, Feet_Boots: 0.3, Feet_Kneepads: 0.35, Head_Hood: 0.42, Ranger_Legs: 0.55, Eyelashes: 1, F_Eyes: 0.5, Human_Body: 0.8, Eyebrows: 0.4, Hair_Long: 0.6 };
const scene = root.listScenes()[0], tex = async (f, w, name, crop) => { let i = sharp(readFileSync(`${src}/${f}`)); if (crop) i = i.extract(crop); return doc.createTexture(name).setMimeType('image/webp').setImage(await i.resize(w).webp({ quality: 82 }).toBuffer()); };
doc.createExtension(EXTTextureWebP).setRequired(true);
const M = {}, mk = (n, t) => { M[n] = doc.createMaterial(n).setRoughnessFactor(1).setMetallicFactor(0); if (t) M[n].setBaseColorTexture(t); return M[n]; };
let box = [1, 1, 0, 0]; const rep = [];
for (const node of root.listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue; const key = Object.keys(keep).find(k => node.getName().includes(k)); if (!key || !keep[key]) { node.dispose(); continue; }
  node.setSkin(A); A.listJoints()[0].getParentNode?.(); scene.addChild(node); node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
  for (const p of mesh.listPrimitives()) {
    p.listTargets().forEach(t => p.removeTarget(t)); for (const s of p.listSemantics()) if (/COLOR|TANGENT|TEXCOORD_[1-9]|_1$/.test(s)) p.setAttribute(s, null);
    const n0 = p.getIndices().getCount() / 3;
    if (key === 'Human_Body') {                // от тела нужна только голова с шеей
      const P = p.getAttribute('POSITION'), uv = p.getAttribute('TEXCOORD_0'), I = p.getIndices().getArray(), o = [], v = [], t = [];
      for (let i = 0; i < I.length; i += 3) if ([0, 1, 2].every(k => P.getElement(I[i + k], v)[1] > 1.435 && Math.abs(v[0]) < 0.12)) { o.push(I[i], I[i + 1], I[i + 2]); for (let k = 0; k < 3; k++) { uv.getElement(I[i + k], t); box = [Math.min(box[0], t[0]), Math.min(box[1], t[1]), Math.max(box[2], t[0]), Math.max(box[3], t[1])]; } }
      p.getIndices().setArray(new Uint32Array(o));
    }
    mesh.setName(key); p.setMaterial(null); p.setName(key);
  }
  rep.push([key, node, mesh]);
}
// во втором наборе своя сцена; если её оставить, загрузчик делит детали между сценами как придётся и волосы иногда пропадают
root.listScenes().slice(1).forEach(s => s.dispose()); root.setDefaultScene(scene);
await doc.transform(prune(), weld());
for (const [key, , mesh] of rep) for (const p of mesh.listPrimitives()) { const n0 = p.getIndices().getCount() / 3; if (keep[key] < 1) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: keep[key], error: 0.02, lockBorder: false }); console.log(key, n0, '→', p.getIndices().getCount() / 3); }
const q = 2048, cr = { left: Math.max(0, Math.floor(box[0] * q) - 4), top: Math.max(0, Math.floor(box[1] * q) - 4) }; cr.width = Math.min(q, Math.ceil(box[2] * q) + 4) - cr.left; cr.height = Math.min(q, Math.ceil(box[3] * q) + 4) - cr.top; console.log('развёртка головы', cr);
mk('ranger', await tex('ranger.png', 1024, 'ranger')); mk('hair', await tex('hair.png', 256, 'hair')); mk('eyes', await tex('f_T_Eye_Brown.png', 256, 'eyes')); mk('brow'); mk('face', await tex('face.png', Math.min(1024, cr.width), 'face', cr));
for (const [key, , mesh] of rep) for (const p of mesh.listPrimitives()) {
  p.setMaterial(M[key === 'Human_Body' ? 'face' : key === 'F_Eyes' ? 'eyes' : key === 'Hair_Long' ? 'hair' : /Eyebrows|Eyelashes/.test(key) ? 'brow' : 'ranger']);
  if (key === 'Human_Body') { const uv = p.getAttribute('TEXCOORD_0').clone(), t = []; p.setAttribute('TEXCOORD_0', uv); for (let i = 0; i < uv.getCount(); i++) { uv.getElement(i, t); uv.setElement(i, [(t[0] * q - cr.left) / cr.width, (t[1] * q - cr.top) / cr.height]); } }
}
await doc.transform(prune(), dedup(), unpartition(), meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write('assets/archer.glb', doc);
console.log('archer.glb', readFileSync('assets/archer.glb').length >> 10, 'КБ');
