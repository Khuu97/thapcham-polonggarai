import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PARTS, LIST } from './info.js';

// ================= Thông số =================
const TOWER_H = 20.5;                 // m (Cổng du lịch số Khánh Hòa)
const S = TOWER_H / 1.9;              // đơn vị mô hình -> mét
const CZ = -0.127;                    // trục tháp trong mô hình
const BASE_Y = -0.77;                 // mặt trên của đế = sàn lòng tháp
const HILL_H = 7;                     // độ cao mặt bằng đỉnh đồi (m)
const G = 4.5;                        // khe hở đều khi tháo rời (m)
const SPREAD = G;                     // cửa và tháp góc dạt ra đúng bằng khe hở giữa các tầng

// Các khối tháp (đã cắt sẵn bằng tools/split_tower.py): id, thông tin, tầng, hướng dạt ra
const PIECES = [
  { id: 'de', info: 'de', level: 0, out: [0, 0] },
  { id: 'than', info: 'than', level: 1, out: [0, 0] },
  { id: 'cuachinh', info: 'cuachinh', level: 1, out: [0, 1] },
  { id: 'cuagia_tay', info: 'cuagia', level: 1, out: [0, -1] },
  { id: 'cuagia_bac', info: 'cuagia', level: 1, out: [1, 0] },
  { id: 'cuagia_nam', info: 'cuagia', level: 1, out: [-1, 0] },
  { id: 'thapgoc_1', info: 'thapgoc', level: 1, out: [1, 1] },
  { id: 'thapgoc_2', info: 'thapgoc', level: 1, out: [-1, 1] },
  { id: 'thapgoc_3', info: 'thapgoc', level: 1, out: [1, -1] },
  { id: 'thapgoc_4', info: 'thapgoc', level: 1, out: [-1, -1] },
  { id: 'mai1', info: 'mai1', level: 2, out: [0, 0] },
  { id: 'mai2', info: 'mai2', level: 3, out: [0, 0] },
  { id: 'mai3', info: 'mai3', level: 4, out: [0, 0] },
  { id: 'dinh', info: 'dinh', level: 5, out: [0, 0] },
];
// Điểm thông tin cho chi tiết chạm khắc (không tách rời được): [info, khối chứa, vị trí mô hình, hướng mặt]
const PINS = [
  ['shiva', 'cuachinh', [0, -0.43, 0.49], [0, 0, 1]],
  ['tusi', 'than', [0.365, -0.40, CZ - 0.2], [1, 0, 0]],
  ['hoavan', 'than', [0.22, -0.14, CZ + 0.41], [0, 0, 1]],
];

const isMobile = matchMedia('(pointer:coarse)').matches || innerWidth < 760;
let lowQuality = isMobile;

// ================= Cảnh =================
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Điện thoại có thể làm mất ngữ cảnh đồ họa khi chuyển ứng dụng (mất vân gạch, mặt nền đen) -> tải lại trang
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); }, false);
canvas.addEventListener('webglcontextrestored', () => location.reload(), false);
const scene = new THREE.Scene();
scene.background = skyTexture();
scene.fog = new THREE.Fog(0xc9d8e4, 170, 560);

const camera = new THREE.PerspectiveCamera(38, 1, 0.3, 1200);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 5;
controls.maxDistance = 200;

scene.add(new THREE.HemisphereLight(0xe8f1ff, 0x9a7c58, 1.15));
const sun = new THREE.DirectionalLight(0xfff0da, 2.6);
sun.position.set(40, 60, 55);
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 55, bottom: -35, near: 5, far: 220 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

// ================= Vật liệu =================
const brickTex = brickTexture();
const matBrick = new THREE.MeshStandardMaterial({ vertexColors: true, map: brickTex, roughness: 0.92 });
const matGlow = new THREE.MeshStandardMaterial({ vertexColors: true, map: brickTex, roughness: 0.8, emissive: 0xffa040, emissiveIntensity: 0.6 });
const matGhost = new THREE.MeshStandardMaterial({ vertexColors: true, map: brickTex, roughness: 0.9, transparent: true, opacity: 0.22, depthWrite: false });
const matStone = new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 0.85 });
const matStoneDark = new THREE.MeshStandardMaterial({ color: 0x7d776e, roughness: 0.9 });
const matTray = new THREE.MeshStandardMaterial({ color: 0xc49a45, roughness: 0.45, metalness: 0.45 });
const matFloor = new THREE.MeshStandardMaterial({ color: 0x7d5c48, roughness: 1 });
const matLeaf = new THREE.MeshStandardMaterial({ color: 0x5b7f3c, roughness: 0.9, side: THREE.DoubleSide });
const matLeafDark = new THREE.MeshStandardMaterial({ color: 0x4a6a33, roughness: 0.95, side: THREE.DoubleSide });
const matTrunk = new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: 1 });

// ================= Trạng thái =================
const clickables = [];
const pieceObj = {};           // id -> { grp, mesh, def }
const anchors = {};            // info id -> [{obj, local}]
const pins = [];
const interiorItems = {};
const interior = new THREE.Group();
const towerRoot = new THREE.Group();
let explodeT = 0, explodeTarget = 0, popT = 0, ghost = false, labelsOn = false;
let selected = null, selAnchor = null, selPieces = new Set();
let platformTop = HILL_H + 0.6;

// ================= Tải mô hình =================
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const prog = {};
const NAMES = [...PIECES.map(p => 'parts/' + p.id), 'cay', 'bo', 'mam', 'linhvat'];
function progress(n, xhr) {
  if (xhr.total) prog[n] = xhr.loaded / xhr.total;
  const v = Object.values(prog); const p = v.reduce((a, b) => a + b, 0) / NAMES.length;
  document.getElementById('loadbar').style.width = Math.round(p * 100) + '%';
}
const parseBuf = (buf) => new Promise((res, rej) => loader.parse(buf, '', g => res(firstGeom(g.scene)), rej));
const load = (n) => new Promise((res, rej) => loader.load(`models/${n}.glb`, g => { prog[n] = 1; res(firstGeom(g.scene)); }, xhr => progress(n, xhr), () => {
  fetch(`models/${n}.json`).then(r => r.json()).then(j => {   // dự phòng: mô hình đóng gói JSON
    const bin = atob(j.glb), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    prog[n] = 1; progress(n, {});
    return parseBuf(u.buffer);
  }).then(res, rej);
}));

Promise.all(NAMES.map(load)).then((gs) => {
  const [gCay, gBo, gMam, gLinh] = gs.slice(PIECES.length);
  buildTerrain(gCay);
  buildTower(gs.slice(0, PIECES.length));
  buildInterior(gBo, gMam, gLinh);
  buildPins();
  buildList();
  applyQuality();
  resetView(true);
  document.getElementById('loading').classList.add('hide');
  animate();
}).catch(e => { document.getElementById('loadtxt').textContent = 'Không tải được mô hình: ' + e.message; });

function firstGeom(root) {
  let g; root.traverse(o => {
    if (o.isMesh && !g) {
      g = o.geometry;
      for (const name of Object.keys(g.attributes)) {   // giải nén thuộc tính lượng tử hóa
        const a = g.attributes[name];
        if (a.array instanceof Float32Array && !a.normalized) continue;
        const f = new Float32Array(a.count * a.itemSize);
        for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
        g.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize));
      }
      o.updateWorldMatrix(true, false); g.applyMatrix4(o.matrixWorld);
    }
  });
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

// ================= Địa hình: đồi Trầu, mặt bằng lát gạch, bậc đá, núi xa =================
function noise2(x, z) {
  return Math.sin(x * 0.13 + Math.sin(z * 0.07) * 2) * 0.5 + Math.sin(z * 0.11 + x * 0.05) * 0.35 + Math.sin((x + z) * 0.31) * 0.15;
}
const PLAT = { w: 30, d: 28, cz: CZ * S };   // mặt bằng đỉnh đồi (m)
function hillHeight(x, z) {
  const dx = Math.max(0, Math.abs(x) - PLAT.w / 2), dz = Math.max(0, Math.abs(z - PLAT.cz) - PLAT.d / 2);
  const d = Math.hypot(dx, dz) + noise2(x, z) * 2.2;
  const t = Math.min(1, Math.max(0, d / 46));
  const s = 1 - t * t * (3 - 2 * t);                        // smoothstep giảm dần
  return HILL_H * s + (d > 0 ? noise2(x * 1.7, z * 1.7) * 0.35 * Math.min(1, d / 6) : 0) - 0.05;
}
function buildTerrain(gCay) {
  // mặt đất
  const N = 220, SIZE = 700;
  const g = new THREE.PlaneGeometry(SIZE, SIZE, N, N); g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  const mtnCol = new THREE.Color(0x7f8f6e);
  const dry = new THREE.Color(0xc2ad74), grass = new THREE.Color(0x9b9a5a), dark = new THREE.Color(0x857a4e), far = new THREE.Color(0xcbbd90);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), r = Math.hypot(x, z);
    const a = Math.atan2(z, x), ridge = 1 - Math.abs(Math.sin(a * 5 + Math.sin(a * 3) * 1.5));
    const mtn = Math.min(1, Math.max(0, (r - 190) / 110)) * (14 + 26 * ridge + 10 * Math.sin(a * 11 + r * 0.02));
    pos.setY(i, hillHeight(x, z) + (r > 120 ? noise2(x * 0.3, z * 0.3) * 1.2 : 0) + Math.max(0, mtn));
    const n = noise2(x * 0.9, z * 0.9) * 0.5 + 0.5, m = noise2(x * 2.3 + 7, z * 2.3) * 0.5 + 0.5;
    c.copy(dry).lerp(grass, n * 0.75).lerp(dark, m * m * 0.5).lerp(far, Math.min(1, Math.max(0, (r - 90) / 140)));
    if (r > 190) c.lerp(mtnCol, Math.min(1, (r - 190) / 60));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const ground = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  ground.receiveShadow = true; ground.userData.part = 'nen';
  scene.add(ground); clickables.push(ground);

  // mặt bằng lát gạch + tường kè quanh
  const pavers = paverTexture();
  pavers.repeat.set(PLAT.w / 4, PLAT.d / 4);
  const wallTex = brickTexture(); wallTex.repeat.set(PLAT.w / 2.4, 1);
  const wallTex2 = brickTexture(); wallTex2.repeat.set(PLAT.d / 2.4, 1);
  const top = new THREE.MeshStandardMaterial({ map: pavers, roughness: 0.95 });
  const sideW = new THREE.MeshStandardMaterial({ map: wallTex, color: 0xd08a63, roughness: 0.95 });
  const sideD = new THREE.MeshStandardMaterial({ map: wallTex2, color: 0xd08a63, roughness: 0.95 });
  const plat = new THREE.Mesh(new THREE.BoxGeometry(PLAT.w, 2.2, PLAT.d), [sideD, sideD, top, top, sideW, sideW]);
  plat.position.set(0, platformTop - 1.1, PLAT.cz);
  plat.receiveShadow = true; plat.castShadow = true; plat.userData.part = 'nen';
  scene.add(plat); clickables.push(plat);
  // gờ đỉnh tường kè
  const capM = new THREE.MeshStandardMaterial({ color: 0xa86446, roughness: 0.9 });
  for (const [w, d, x, z] of [[PLAT.w + 0.6, 0.6, 0, PLAT.d / 2], [PLAT.w + 0.6, 0.6, 0, -PLAT.d / 2], [0.6, PLAT.d, PLAT.w / 2, 0], [0.6, PLAT.d, -PLAT.w / 2, 0]]) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, d), capM);
    cap.position.set(x, platformTop + 0.17, PLAT.cz + z); cap.castShadow = true; scene.add(cap);
  }
  // bậc đá dẫn lên từ phía Đông
  const stepM = new THREE.MeshStandardMaterial({ color: 0xcfc6b4, roughness: 0.9 });
  let z = PLAT.cz + PLAT.d / 2 + 0.3;
  for (let i = 0; i < 60; i++) {
    const y = Math.max(hillHeight(0, z), 0) + 0.12;
    if (y < 0.3 && i > 4) break;
    const st = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.3, 0.75), stepM);
    st.position.set(Math.sin(i * 0.25) * 0.6, Math.min(y, platformTop - 0.1), z);
    st.receiveShadow = true; scene.add(st);
    z += 0.85;
  }
  // cây trên sườn đồi và bụi cây
  gCay.computeBoundingBox();
  const b = gCay.boundingBox;
  const tree = (x, z, sc, bush) => {
    const t = new THREE.Group();
    const crown = new THREE.Mesh(gCay, bush ? matLeafDark : matLeaf);
    const s = (bush ? 2.2 : 5) * sc;
    crown.scale.set(s, s * (bush ? 0.7 : 1), s);
    crown.position.y = (bush ? 0.1 : 3.0 * sc) - b.min.y * crown.scale.y;
    t.add(crown);
    if (!bush) { const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * sc, 0.38 * sc, 3.6 * sc, 7), matTrunk); tr.position.y = 1.8 * sc; tr.castShadow = true; t.add(tr); }
    t.position.set(x, hillHeight(x, z) - 0.15, z); t.rotation.y = x * 1.3 + z;
    crown.castShadow = !bush; crown.userData.part = 'cay'; clickables.push(crown);
    scene.add(t);
  };
  [[-27, 6, 1], [24, -16, 1.1], [-22, -22, 0.9], [30, 8, 0.85], [-12, 28, 0.8], [14, -30, 0.95], [-36, -6, 1.05], [38, -4, 0.9]].forEach(([x, z, s]) => tree(x, z, s, false));
  for (let i = 0; i < 26; i++) {
    const a = i * 2.39996, r = 24 + (i * 7.3) % 26;
    const x = Math.cos(a) * r, z = PLAT.cz + Math.sin(a) * r;
    if (Math.abs(x) < 3 && z > PLAT.cz) continue;   // chừa lối bậc đá
    tree(x, z, 0.7 + (i % 4) * 0.15, true);
  }
  labelAnchor('nen', scene, new THREE.Vector3(-PLAT.w / 2 + 2, platformTop + 1, PLAT.cz + PLAT.d / 2 - 2));
}

// ================= Tháp =================
function boxUV(g) {
  const pos = g.attributes.position, nrm = g.attributes.normal, uv = new Float32Array(pos.count * 2), k = S / 0.9;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i)), az = Math.abs(nrm.getZ(i));
    let u, v;
    if (ay > ax && ay > az) { u = x; v = z; } else if (ax > az) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u * k; uv[i * 2 + 1] = v * k;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const col = g.attributes.color;            // màu đỉnh xuất ở sRGB -> tuyến tính
  if (col) for (let i = 0; i < col.array.length; i++) { const c = col.array[i]; col.array[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
}
function labelAnchor(info, obj, local) { (anchors[info] ||= []).push({ obj, local }); }
function buildTower(geoms) {
  towerRoot.scale.setScalar(S);
  towerRoot.position.set(0, platformTop + 0.95 * S, 0);
  scene.add(towerRoot);
  geoms.forEach((g, i) => {
    const def = PIECES[i];
    boxUV(g);
    const mesh = new THREE.Mesh(g, matBrick);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.part = def.info; mesh.userData.piece = def.id;
    const grp = new THREE.Group(); grp.add(mesh); towerRoot.add(grp);
    pieceObj[def.id] = { grp, mesh, def };
    clickables.push(mesh);
    g.computeBoundingBox();
    const bb = g.boundingBox, c = bb.getCenter(new THREE.Vector3());
    // điểm gắn nhãn: mặt ngoài của khối
    if (def.id === 'de') c.set(0, bb.max.y, bb.max.z - 0.04);
    else if (def.id === 'than') c.set(-0.3, -0.25, CZ + 0.36);
    else if (def.level >= 2) c.set(0, (bb.min.y + bb.max.y) / 2, bb.max.z);
    else c.set(c.x + def.out[0] * 0.05, bb.max.y, c.z + def.out[1] * 0.05);
    if (!(def.info === 'cuagia' && def.id !== 'cuagia_bac') && !(def.info === 'thapgoc' && def.id !== 'thapgoc_1')) labelAnchor(def.info, grp, c);
    def.center = c;
  });
}

// ================= Bên trong lòng tháp =================
function buildInterior(gBo, gMam, gLinh) {
  interior.position.set(0, platformTop + (BASE_Y + 0.95) * S, CZ * S);
  scene.add(interior);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.06, 5.4), matFloor);
  floor.position.y = 0.03; floor.receiveShadow = true; floor.userData.part = 'long';
  interior.add(floor); clickables.push(floor);
  labelAnchor('long', interior, new THREE.Vector3(0, 0.2, 2.4));
  const place = (g, mat, id, size, x, z) => {
    g.computeBoundingBox();
    const b = g.boundingBox, s = size / Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
    const m = new THREE.Mesh(g, mat);
    m.scale.setScalar(s); m.position.set(x, 0.06 - b.min.y * s, z);
    m.castShadow = m.receiveShadow = true; m.userData.part = id; m.userData.base = m.position.clone();
    interior.add(m); clickables.push(m); interiorItems[id] = m;
    labelAnchor(id, interior, new THREE.Vector3(x, (b.max.y - b.min.y) * s + 0.3, z));
  };
  // theo sơ đồ mặt bằng: cửa phía Đông (+z), bò Nandin bên trái lối vào
  place(gBo, matStone, 'bo', 1.6, -1.15, 1.2);
  place(gMam, matTray, 'mam', 1.1, 0, -1.3);
  place(gLinh, matStoneDark, 'linhvat', 1.3, 1.15, 1.2);
}

// ================= Dịch chuyển: tháo rời + nhô ra khi chọn =================
const STACK = ['de', 'than', 'mai1', 'mai2', 'mai3', 'dinh'];
function pieceOffset(def, e, pe) {
  // tháo rời: khối nâng theo tầng (khe hở đều G); cửa và tháp góc dạt ra ngoài đúng G, ngang tầm thân tháp
  const out = def.out;
  let x = out[0] * SPREAD * e, z = out[1] * SPREAD * e, y = def.level * G * e;
  // khối được bấm thì nhô lên; các khối nằm trên nó nâng theo để không chồng lên nhau
  if (selPieces.size && pe > 0) {
    if (selPieces.has(def.id)) {
      y += 2.2 * pe;
      if (out[0] || out[1]) { x += out[0] * 1.2 * pe; z += out[1] * 1.2 * pe; }
    } else {
      const stackSel = [...selPieces].map(id => STACK.indexOf(id)).filter(i => i >= 0);
      if (stackSel.length && def.level > Math.min(...stackSel)) y += 4.4 * pe;
      else if (stackSel.length && Math.min(...stackSel) === 0 && def.level >= 1) y += 2.2 * pe;
    }
  }
  return [x, y, z];
}

// ================= Nhãn, chấm thông tin, bảng thông tin =================
const layer = document.getElementById('labels');
const tmpV = new THREE.Vector3(), nW = new THREE.Vector3(), camDir = new THREE.Vector3();
function project(obj, local) {
  tmpV.copy(local); obj.localToWorld(tmpV); tmpV.project(camera);
  if (tmpV.z > 1 || Math.abs(tmpV.x) > 1.2 || Math.abs(tmpV.y) > 1.2) return null;
  return [(tmpV.x * 0.5 + 0.5) * canvas.clientWidth, (-tmpV.y * 0.5 + 0.5) * canvas.clientHeight];
}
const labelEls = [];
function buildLabels() {
  for (const [info, list] of Object.entries(anchors)) for (const a of list) {
    if (info === 'nen' || info === 'cay') continue;
    const el = document.createElement('button');
    el.className = 'lbl'; el.textContent = PARTS[info].ten;
    el.onclick = (ev) => { ev.stopPropagation(); select(info, a); };
    layer.appendChild(el); labelEls.push({ el, a, info });
  }
}
function updateLabels() {
  const placed = [];
  for (const L of labelEls) {
    const sp = labelsOn && L.info !== selected ? project(L.a.obj, L.a.local) : null;
    if (!sp) { L.el.style.display = 'none'; continue; }
    const w = L.el.offsetWidth || 120, r = { l: sp[0] - w / 2, r: sp[0] + w / 2, t: sp[1] - 34, b: sp[1] };
    if (placed.some(q => r.l < q.r + 4 && r.r > q.l - 4 && r.t < q.b + 2 && r.b > q.t - 2)) { L.el.style.display = 'none'; continue; }
    placed.push(r); L.el.style.display = '';
    L.el.style.transform = `translate(-50%,-100%) translate(${sp[0]}px,${sp[1]}px)`;
  }
}
function buildPins() {
  for (const [info, part, p, n] of PINS) {
    const pin = { info, obj: pieceObj[part].grp, local: new THREE.Vector3(...p), normal: new THREE.Vector3(...n) };
    const el = document.createElement('button');
    el.className = 'pin'; el.setAttribute('aria-label', PARTS[info].ten);
    el.innerHTML = `<span></span><b>${PARTS[info].ten}</b>`;
    el.onclick = (ev) => { ev.stopPropagation(); select(info, pin); };
    pin.el = el; pins.push(pin);   // không hiện chấm trên tháp; chỉ dùng làm điểm gắn thẻ khi chọn từ danh sách
    labelAnchor(info, pin.obj, pin.local);
  }
}
function updatePins() {
  return;
  for (const p of pins) {
    tmpV.copy(p.local); p.obj.localToWorld(tmpV);
    nW.copy(p.normal).transformDirection(p.obj.matrixWorld);
    camDir.copy(camera.position).sub(tmpV).normalize();
    const sp = (ghost || nW.dot(camDir) > 0.1) ? project(p.obj, p.local) : null;
    if (!sp) { p.el.style.display = 'none'; continue; }
    p.el.style.display = '';
    p.el.classList.toggle('named', labelsOn);
    p.el.classList.toggle('active', selected === p.info);
    p.el.style.transform = `translate(${sp[0]}px,${sp[1]}px)`;
  }
}

const callout = document.getElementById('callout');
function select(info, anchor, piece) {
  if (!PARTS[info]) return;
  selected = info; popT = 0;
  selPieces = new Set(piece ? [piece] : PIECES.filter(p => p.info === info).map(p => p.id));
  selAnchor = anchor || (anchors[info] || [])[0] || null;
  const p = PARTS[info];
  callout.querySelector('h3').textContent = p.ten;
  callout.querySelector('.tt').textContent = p.tomtat;
  callout.querySelector('.more').textContent = p.noidung;
  callout.classList.remove('open'); callout.classList.add('show');
  document.querySelectorAll('.plist li').forEach(li => li.classList.toggle('on', li.dataset.id === info));
  refreshMaterials();
}
function deselect() {
  selected = null; selAnchor = null; selPieces = new Set(); callout.classList.remove('show');
  document.querySelectorAll('.plist li').forEach(li => li.classList.remove('on'));
  refreshMaterials();
}
callout.querySelector('.x').onclick = (e) => { e.stopPropagation(); deselect(); };
callout.querySelector('.toggle').onclick = (e) => { e.stopPropagation(); callout.classList.toggle('open'); };
function placeCallout() {
  if (!selected) return;
  if (innerWidth < 600) {   // điện thoại: thẻ nhỏ nằm sát thanh công cụ, không che tháp
    callout.style.visibility = ''; callout.classList.add('docked');
    callout.style.left = '10px'; callout.style.top = 'auto';
    callout.style.bottom = (document.querySelector('.dock').offsetHeight + 16) + 'px';
    return;
  }
  callout.classList.remove('docked'); callout.style.bottom = '';
  const sp = selAnchor && project(selAnchor.obj, selAnchor.local);
  if (!sp) { callout.style.visibility = 'hidden'; return; }
  callout.style.visibility = '';
  const w = callout.offsetWidth, h = callout.offsetHeight, W = innerWidth, H = innerHeight;
  const minL = innerWidth > 900 && !document.body.classList.contains('nolist') ? 316 : 10;
  // đặt thẻ bên cạnh điểm bấm để không che bộ phận đang nhô lên
  let L = sp[0] + 40, side = 'right';
  if (L + w > W - 10) { L = sp[0] - 40 - w; side = 'left'; }
  if (L < minL) { L = Math.min(Math.max(minL, sp[0] - w / 2), W - w - 10); side = 'top'; }
  let T = side === 'top' ? sp[1] - h - 60 : sp[1] - h / 2;
  T = Math.max(74, Math.min(T, H - h - 104));
  callout.style.left = L + 'px'; callout.style.top = T + 'px';
  callout.dataset.side = side;
  callout.classList.remove('below');
  callout.style.setProperty('--ay', Math.min(Math.max(16, sp[1] - T), h - 16) + 'px');
  callout.style.setProperty('--ax', Math.min(Math.max(20, sp[0] - L), w - 20) + 'px');
}

// Danh sách bộ phận (bảng cấu tạo)
function buildList() {
  const ul = document.getElementById('plist'), ul2 = document.getElementById('plist2');
  for (const [target, ids] of [[ul, LIST.thap], [ul2, LIST.trong]]) {
    target.innerHTML = ids.map(id => `<li data-id="${id}"><span class="n"></span><span class="t"><b>${PARTS[id].ten}</b><small>${PARTS[id].tomtat}</small></span></li>`).join('');
  }
  document.querySelectorAll('.plist li').forEach(li => li.onclick = () => {
    const id = li.dataset.id;
    if (selected === id) { deselect(); return; }
    if (['long', 'bo', 'mam', 'linhvat'].includes(id) && explodeTarget < 1) setExplode(1);
    select(id); focusOn(id);
    if (innerWidth < 760) document.body.classList.remove('sheet-open');
  });
}
function focusOn(info) {
  const a = (anchors[info] || [])[0]; if (!a) return;
  const p = a.local.clone(); a.obj.localToWorld(p);
  if (['long', 'bo', 'mam', 'linhvat'].includes(info)) p.set(0, interior.position.y + (explodeTarget ? G * 0.3 : 0), interior.position.z);
  const dir = camera.position.clone().sub(controls.target).normalize();
  const dist = ['nen'].includes(info) ? 70 : ['long', 'bo', 'mam', 'linhvat'].includes(info) ? 16 : 34;
  flyTo(p.clone().add(dir.multiplyScalar(dist)), p);
}

// Chọn bằng cách bấm trên mô hình
const ray = new THREE.Raycaster();
let down = null;
canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const r = canvas.getBoundingClientRect();
  ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: -(e.clientY - r.top) / r.height * 2 + 1 }, camera);
  let hits = ray.intersectObjects(clickables, false);
  if (ghost) {   // chế độ trong suốt: ưu tiên đồ vật bên trong
    const inside = hits.find(h => interiorItems[h.object.userData.part] || h.object.userData.part === 'long');
    if (inside) hits = [inside];
  }
  const h = hits[0];
  if (!h) { deselect(); return; }
  const info = h.object.userData.part, piece = h.object.userData.piece;
  if (info === selected && (!piece || selPieces.has(piece)) && selPieces.size <= 1) { deselect(); return; }
  const parent = h.object.parent;
  const local = parent.worldToLocal(h.point.clone());
  select(info, { obj: parent, local }, piece);
});

// ================= Trong suốt =================
const glowCache = new Map();
function glowOf(m) { if (!glowCache.has(m)) { const g = m.clone(); g.emissive = new THREE.Color(0xffa040); g.emissiveIntensity = 0.6; glowCache.set(m, g); } return glowCache.get(m); }
function refreshMaterials() {
  for (const [id, m] of Object.entries(interiorItems)) { m.userData.mat ||= m.material; m.material = id === selected ? glowOf(m.userData.mat) : m.userData.mat; }
  for (const { mesh, def } of Object.values(pieceObj)) {
    const sel = selPieces.has(def.id), keep = !ghost || sel;
    mesh.material = sel ? matGlow : keep ? matBrick : matGhost;
    mesh.castShadow = keep;
    mesh.renderOrder = keep ? 0 : 2;
  }
}

// ================= Điều khiển =================
const slider = document.getElementById('explode');
function setExplode(v) {
  explodeTarget = v; slider.value = v * 100;
  document.getElementById('segA').classList.toggle('on', v < 0.5);
  document.getElementById('segB').classList.toggle('on', v >= 0.5);
  slider.style.setProperty('--v', v * 100 + '%');
}
slider.oninput = () => setExplode(slider.value / 100);
document.getElementById('segA').onclick = () => { setExplode(0); resetView(false); };
document.getElementById('segB').onclick = () => {
  setExplode(1);
  const narrow = innerWidth / innerHeight < 0.9;
  flyTo(new THREE.Vector3(44, platformTop + 28, 64).multiplyScalar(narrow ? 1.45 : 1), new THREE.Vector3(0, platformTop + 17, 0));
};
const tgl = (id, fn) => { const b = document.getElementById(id); b.onclick = () => { b.classList.toggle('on', fn()); }; };
tgl('btnGhost', () => { ghost = !ghost; refreshMaterials(); return ghost; });
tgl('btnLabels', () => { labelsOn = !labelsOn; return labelsOn; });
document.getElementById('btnInside').onclick = () => {
  setExplode(1);
  flyTo(new THREE.Vector3(7, interior.position.y + 3.2, interior.position.z + 15), new THREE.Vector3(0, interior.position.y + 0.7, interior.position.z));
};
document.getElementById('btnHome').onclick = () => resetView(false);
document.getElementById('btnFull').onclick = () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.(); };
document.getElementById('btnQuality').onclick = () => { lowQuality = !lowQuality; applyQuality(); };
document.getElementById('btnInfo').onclick = () => document.getElementById('intro').classList.add('show');
document.getElementById('btnList').onclick = () => document.body.classList.toggle('sheet-open');
document.getElementById('btnCollapse').onclick = () => document.body.classList.toggle('nolist');
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('.overlay').classList.remove('show'));
addEventListener('keydown', e => { if (e.key === 'Escape') { deselect(); document.getElementById('intro').classList.remove('show'); } });

function applyQuality() {
  renderer.setPixelRatio(lowQuality ? Math.min(devicePixelRatio, 1) : Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = !lowQuality; sun.castShadow = !lowQuality;
  scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => m.needsUpdate = true); });
  document.getElementById('btnQuality').querySelector('span').textContent = lowQuality ? 'Nhẹ' : 'Cao';
  resize();
}
let fly = null;
function flyTo(pos, target, dur = 1100) { fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: target, start: performance.now(), dur }; }
function resetView(instant) {
  const narrow = innerWidth / innerHeight < 0.9;
  const pos = new THREE.Vector3(30, platformTop + 14, 46).multiplyScalar(narrow ? 1.5 : 1);
  const tgt = new THREE.Vector3(0, platformTop + 9, -1);
  if (instant) { camera.position.copy(pos); controls.target.copy(tgt); } else flyTo(pos, tgt);
}

// ================= Vòng lặp =================
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
let labelsBuilt = false;
function animate() {
  requestAnimationFrame(animate);
  explodeT += (explodeTarget - explodeT) * 0.08;
  if (Math.abs(explodeTarget - explodeT) < 0.001) explodeT = explodeTarget;
  popT = Math.min(1, popT + 0.07);
  const e = ease(Math.min(1, Math.max(0, explodeT))), pe = selected ? ease(popT) : 0;
  for (const { grp, def } of Object.values(pieceObj)) {
    const [x, y, z] = pieceOffset(def, e, pe);
    grp.position.set(x / S, y / S, z / S);
  }
  for (const [id, m] of Object.entries(interiorItems)) { m.position.copy(m.userData.base); if (id === selected) m.position.y += 0.7 * pe; }
  if (fly) {
    const t = Math.min(1, (performance.now() - fly.start) / fly.dur), k = ease(t);
    camera.position.lerpVectors(fly.p0, fly.p1, k); controls.target.lerpVectors(fly.t0, fly.t1, k);
    if (t >= 1) fly = null;
  }
  matGlow.emissiveIntensity = 0.5 + 0.25 * Math.sin(performance.now() / 260);
  for (const g of glowCache.values()) g.emissiveIntensity = matGlow.emissiveIntensity;
  controls.update();
  if (!labelsBuilt) { buildLabels(); labelsBuilt = true; }
  updateLabels(); updatePins(); placeCallout();
  renderer.render(scene, camera);
}

// ================= Kết cấu vẽ bằng canvas =================
function brickTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#6e3a25'; g.fillRect(0, 0, 512, 512);
  const rows = 12, rh = 512 / rows, bw = 512 / 3;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * bw / 2;
    for (let i = -1; i < 4; i++) {
      g.fillStyle = `hsl(${15 + rnd() * 8},${48 + rnd() * 12}%,${70 + rnd() * 14}%)`;
      g.fillRect(i * bw + off + 1.5, r * rh + 1.5, bw - 3, rh - 3);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function paverTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#9b8a76'; g.fillRect(0, 0, 512, 512);
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    g.fillStyle = `hsl(${32 + rnd() * 8},${16 + rnd() * 8}%,${70 + rnd() * 9}%)`;
    g.fillRect(x * 128 + 3, y * 128 + 3, 122, 122);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function skyTexture() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#4f8fcf'); gr.addColorStop(0.55, '#a9cbe8'); gr.addColorStop(1, '#e6eef3');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
