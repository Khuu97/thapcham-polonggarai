# Cắt tháp thành bộ phận sạch (khối kín, mặt cắt phẳng) + khoét lòng tháp; xuất GLB từng bộ phận
import sys, json, numpy as np, trimesh, manifold3d as mf
SRC, OUT = sys.argv[1], sys.argv[2]
m = trimesh.load(SRC, force='mesh')
cx = (m.bounds[0][0] + m.bounds[1][0]) / 2
m.apply_translation([-cx, 0, 0])
CZ, BASE = -0.127, -0.77
CUTS = [-0.762, -0.055, 0.265, 0.555, 0.74]
SLABS = ['de', 'than', 'mai1', 'mai2', 'mai3', 'dinh']
M = mf.Manifold(mf.Mesh(vert_properties=np.asarray(m.vertices, np.float32), tri_verts=np.asarray(m.faces, np.uint32)))
def box(x0, x1, y0, y1, z0, z1):
    return mf.Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0])
# lòng tháp + lối vào từ cửa Đông
M = M - box(-0.21, 0.21, BASE, CUTS[1] + 0.001, CZ - 0.26, CZ + 0.26) - box(-0.05, 0.05, BASE, -0.615, CZ + 0.2, 0.9)
# bộ phận lấy theo hộp (cửa chính, 3 cửa giả, 4 tháp góc)
# Mỗi cửa = phần thân cửa nhô ra (thấp) + phần vòm/trán cửa phía trên (chỉ lấy phần nhô ra trước gờ mái)
FEAT = {
  'cuachinh':   box(-0.21, 0.21, BASE, -0.26, CZ + 0.36, 0.95) + box(-0.21, 0.21, -0.26, -0.15, CZ + 0.415, 0.95),
  'cuagia_tay': box(-0.15, 0.15, BASE, -0.26, -0.95, CZ - 0.36) + box(-0.15, 0.15, -0.26, -0.18, -0.95, CZ - 0.415),
  'cuagia_bac': box(0.365, 0.70, BASE, -0.33, CZ - 0.11, CZ + 0.11),
  'cuagia_nam': box(-0.70, -0.365, BASE, -0.33, CZ - 0.11, CZ + 0.11),
}
for i, (sx, sz) in enumerate([(1, 1), (-1, 1), (1, -1), (-1, -1)]):
    x0, x1 = sorted([sx * 0.27, sx * 0.60]); z0, z1 = sorted([CZ + sz * 0.27, CZ + sz * 0.60])
    FEAT[f'thapgoc_{i + 1}'] = box(x0, x1, -0.33, 0.20, z0, z1)
parts = {}
for n, b in FEAT.items():
    parts[n] = list((M ^ b).decompose()); M = M - b
rest = M
for c, n in zip(CUTS, SLABS):
    above, below = rest.split_by_plane((0, 1, 0), c)
    if n != 'de': parts.setdefault(prev, []).extend(below.decompose())
    else: parts['de'] = list(below.decompose())
    prev = SLABS[SLABS.index(n) + 1] if n != 'dinh' else None
    rest = above
# sửa: gán lát đúng tên
parts2 = {k: v for k, v in parts.items() if k in FEAT}
rest = M; slab_list = []
for c in CUTS:
    above, below = rest.split_by_plane((0, 1, 0), c); slab_list.append(below); rest = above
slab_list.append(rest)
for n, s in zip(SLABS, slab_list): parts2[n] = list(s.decompose())
parts = parts2
# gom mảnh vụn: mảnh nhỏ chạm mặt cắt dưới -> về lát dưới, chạm mặt cắt trên -> về lát trên; mảnh nhỏ trong hộp bộ phận -> về thân
for it in range(4):
    moved = False
    for n in list(parts):
        if not parts[n]: continue
        vols = [p.volume() for p in parts[n]]; big = max(vols); keep = []
        for p, v in zip(parts[n], vols):
            if v >= big * 0.04: keep.append(p); continue
            bb = p.bounding_box()
            if n in SLABS:
                i = SLABS.index(n); lo = CUTS[i - 1] if i > 0 else None; hi = CUTS[i] if i < len(CUTS) else None
                if lo is not None and abs(bb[1] - lo) < 1e-3: parts[SLABS[i - 1]].append(p); moved = True; continue
                if hi is not None and abs(bb[4] - hi) < 1e-3: parts[SLABS[i + 1]].append(p); moved = True; continue
                keep.append(p)
            else:
                parts['than' if bb[1] < CUTS[1] else 'mai1'].append(p); moved = True
        parts[n] = keep
    if not moved: break
meta = {}
for n, lst in parts.items():
    big = max(q.volume() for q in lst)
    lst = [q for q in lst if q.volume() >= max(2e-4, big * 0.002)]   # bỏ mảnh li ti
    pm = lst[0]
    for p in lst[1:]: pm = pm + p
    mm = pm.to_mesh(); V = np.asarray(mm.vert_properties)[:, :3]; F = np.asarray(mm.tri_verts)
    t = trimesh.Trimesh(V, F, process=True)
    fc, fn = t.triangles_center, t.face_normals
    # mặt cắt: mặt phẳng nằm trên mặt phẳng cắt ngang hoặc mặt hộp -> tô sẫm
    flat = np.zeros(len(F), bool)
    for c in CUTS: flat |= (np.abs(fc[:, 1] - c) < 1e-4) & (np.abs(fn[:, 1]) > 0.99)
    col = np.tile([217, 139, 98, 255], (len(F), 1)).astype(np.uint8); col[flat] = [150, 88, 62, 255]
    t.visual.face_colors = col
    t.export(f'{OUT}/{n}.glb')
    c = t.bounds.mean(0)
    meta[n] = dict(center=c.round(4).tolist(), bounds=t.bounds.round(4).tolist(), faces=len(t.faces), pieces=len(lst))
    print(n, meta[n])
json.dump(meta, open(f'{OUT}/meta.json', 'w'), indent=1)
