# Cắt tháp thành bộ phận sạch (có mặt cắt kín) + khoét lòng tháp, xuất GLB từng bộ phận
import sys, json, numpy as np, trimesh, manifold3d as mf
SRC, OUT = sys.argv[1], sys.argv[2]
m = trimesh.load(SRC, force='mesh')
cx = (m.bounds[0][0] + m.bounds[1][0]) / 2
m.apply_translation([-cx, 0, 0])
CZ, BASE = -0.127, -0.77
CUTS = [BASE, -0.055, 0.265, 0.555, 0.74]
NAMES = ['de', 'than', 'mai1', 'mai2', 'mai3', 'dinh']
M = mf.Manifold(mf.Mesh(vert_properties=np.asarray(m.vertices, np.float32), tri_verts=np.asarray(m.faces, np.uint32)))
print('genus', M.genus(), 'vol', M.volume())
def box(x0, x1, y0, y1, z0, z1):
    return mf.Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0])
# lòng tháp (khoang rỗng) + lối vào từ cửa Đông
room = box(-0.21, 0.21, BASE, CUTS[1] + 0.001, CZ - 0.26, CZ + 0.26)
door = box(-0.05, 0.05, BASE, -0.615, CZ + 0.2, 0.9)
M = M - room - door
# cắt lát theo các mặt phẳng ngang
slabs = []
rest = M
for c in CUTS:
    above, below = rest.split_by_plane((0, 1, 0), c)
    slabs.append(below); rest = above
slabs.append(rest)
# slabs[0] là phần dưới BASE (đế dưới), slabs[1] BASE..c1 (thân) ...; đế = slabs[0]
parts = {n: [] for n in NAMES}
for i, s in enumerate(slabs):
    parts[NAMES[i]].extend(s.decompose())
# gom mảnh vụn: mảnh nhỏ chạm mặt cắt dưới -> về phần dưới, chạm mặt cắt trên -> về phần trên
changed = True; it = 0
while changed and it < 4:
    changed = False; it += 1
    for i, n in enumerate(NAMES):
        if not parts[n]: continue
        vols = [p.volume() for p in parts[n]]; big = max(vols)
        keep = []
        for p, v in zip(parts[n], vols):
            if v >= big * 0.04: keep.append(p); continue
            bb = p.bounding_box()  # (xmin,ymin,zmin,xmax,ymax,zmax)
            lo = CUTS[i - 1] if i > 0 else None; hi = CUTS[i] if i < len(CUTS) else None
            if lo is not None and abs(bb[1] - lo) < 1e-3: parts[NAMES[i - 1]].append(p); changed = True
            elif hi is not None and abs(bb[4] - hi) < 1e-3: parts[NAMES[i + 1]].append(p); changed = True
            else: keep.append(p)
        parts[n] = keep
info = {}
for n in NAMES:
    pm = parts[n][0]
    for p in parts[n][1:]: pm = pm + p
    mm = pm.to_mesh()
    V = np.asarray(mm.vert_properties)[:, :3]; F = np.asarray(mm.tri_verts)
    t = trimesh.Trimesh(V, F, process=True)
    # đánh dấu mặt cắt (mặt nằm ngang trên mặt phẳng cắt) bằng màu tối hơn
    fc = t.triangles_center; fn = t.face_normals
    cut = np.zeros(len(F), bool)
    for c in CUTS: cut |= (np.abs(fc[:, 1] - c) < 1e-4) & (np.abs(fn[:, 1]) > 0.99)
    inner = (np.abs(fc[:, 0]) <= 0.2105) & (np.abs(fc[:, 2] - CZ) <= 0.2605) & (fc[:, 1] < CUTS[1] + 0.002) & (fc[:, 1] > BASE - 0.001)
    col = np.tile([217, 139, 98, 255], (len(F), 1)).astype(np.uint8)
    col[cut] = [150, 88, 62, 255]
    t.visual.face_colors = col
    t.export(f'{OUT}/{n}.glb')
    info[n] = dict(pieces=len(parts[n]), faces=len(t.faces), bounds=t.bounds.round(3).tolist(), watertight=bool(t.is_watertight))
    print(n, info[n])
json.dump({'cx': float(cx), 'CZ': CZ, 'CUTS': CUTS}, open(f'{OUT}/meta.json', 'w'))
