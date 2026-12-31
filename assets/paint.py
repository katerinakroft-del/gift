# Живописные текстуры из набора Quaternius (CC0): python paint.py <папка с исходниками> <куда>
import sys, numpy as np
from PIL import Image
from scipy.ndimage import uniform_filter, shift
src, out = sys.argv[1], sys.argv[2]
def kuwahara(a, r):
    a = a.astype(np.float32); g = a.mean(2); best = None
    m = np.stack([uniform_filter(a[..., c], r + 1, mode='nearest') for c in range(3)], 2)
    v = uniform_filter(g * g, r + 1, mode='nearest') - uniform_filter(g, r + 1, mode='nearest') ** 2
    h = r / 2
    for dy in (-h, h):
        for dx in (-h, h):
            vs = np.roll(v, (int(dy), int(dx)), (0, 1)); ms = np.roll(m, (int(dy), int(dx)), (0, 1))
            if best is None: best, o = vs.copy(), ms.copy()
            else: k = vs < best; best[k] = vs[k]; o[k] = ms[k]
    return o
def mix(img, mask, rgb, k):                       # перекраска с сохранением светотени
    l = img.mean(2, keepdims=True) / 255; t = np.array(rgb, np.float32)[None, None] * (0.45 + 0.9 * l / max(1e-3, float(l[mask].mean())) * 0.6)
    m = mask[..., None] * k; return img * (1 - m) + np.clip(t, 0, 255) * m
S = 1024
A = np.asarray(Image.open(f'{src}/T_Ranger_BaseColor.png').convert('RGB').resize((S, S), Image.LANCZOS)).astype(np.float32)
import json
from PIL import ImageDraw
G = json.load(open(f'{src}/Female_Ranger.gltf')); B = open(f'{src}/Female_Ranger.bin', 'rb').read()
def acc(i):
    a = G['accessors'][i]; v = G['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; t = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1'}[a['componentType']]
    return np.frombuffer(B, t, a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
def uvmask(*names):                              # участок развёртки, занятый деталями
    im = Image.new('L', (S, S)); dr = ImageDraw.Draw(im)
    for n in G['nodes']:
        if n.get('name') in names:
            for p in G['meshes'][n['mesh']]['primitives']:
                uv = acc(p['attributes']['TEXCOORD_0']) * S
                for t in acc(p['indices']).reshape(-1, 3): q = [tuple(uv[k]) for k in t]; dr.polygon(q, fill=255); dr.line(q + q[:1], fill=255, width=6)
    return np.asarray(im) > 0
r, g, b = A[..., 0], A[..., 1], A[..., 2]
green = g > r * 1.12
sleeve = uvmask('Female_Ranger_Arms') & green; pants = uvmask('Female_Ranger_Legs')
A = mix(A, sleeve, (206, 198, 182), 1.0)                       # рукава — небелёный лён
A = mix(A, pants, (74, 56, 47), 1.0)                           # штаны — коричневые
dark = sleeve | pants
gr = (g > r * 1.2) & ~dark; A = mix(A, gr, (66, 104, 74), 0.75)  # зелёный приглушить под зимний свет
Image.fromarray(np.clip(kuwahara(A, 8), 0, 255).astype(np.uint8)).save(f'{out}/ranger.png')
print('рукава', sleeve.mean().round(3), 'штаны', pants.mean().round(3))
# волосы — русые
H = np.asarray(Image.open(f'{src}/f_T_Hair_2_BaseColor.png').resize((512, 512), Image.LANCZOS)).astype(np.float32).mean(2); H = (H - np.percentile(H, 2)) / (np.percentile(H, 98) - np.percentile(H, 2)); H = np.clip(H, 0, 1)[..., None]
Image.fromarray(np.clip(kuwahara(np.array([118, 86, 56], np.float32) * (1 - H) + np.array([222, 184, 130], np.float32) * H, 6), 0, 255).astype(np.uint8)).save(f'{out}/hair.png')
Image.fromarray(np.clip(kuwahara(np.asarray(Image.open(f'{src}/f_T_Human_Female_BaseColor.png').convert('RGB')), 6), 0, 255).astype(np.uint8)).save(f'{out}/face.png')
# бесшовная фактура мазков для всей сцены
rnd = np.random.default_rng(4); n = rnd.random((256, 256)); acc_ = np.zeros((256, 256))
for sx, sy, w in ((2.2, 9, 1.0), (1.2, 4, .6), (5, 16, .9)): q = uniform_filter(uniform_filter(rnd.random((256, 256)), (int(sx * 2), int(sy * 2)), mode='wrap'), (int(sx), int(sy)), mode='wrap'); acc_ += w * (q - q.mean()) / q.std()
acc_ = (acc_ - acc_.min()) / np.ptp(acc_); Image.fromarray((acc_ * 255).astype(np.uint8)).save(f'{out}/brush.png')
