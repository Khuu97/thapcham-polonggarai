import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PARTS } from './info.js';

// ---------- Thông số ----------
const TOWER_H = 20.5;               // m (nguồn: Cổng du lịch số Khánh Hòa)
const S = TOWER_H / 1.9;            // tỉ lệ mô hình -> mét
// Tháp đã được cắt sẵn thành 6 khối kín (công cụ tools/split_tower.py): mặt cắt phẳng, có khoét lòng tháp.
const CZ = -0.127;                         // trục tháp (đơn vị mô hình)
const BASE_Y = -0.77;                      // mặt trên của đế = sàn lòng tháp
const IDS = ['de', 'than', 'mai1', 'mai2', 'mai3', 'dinh'];
const GAP = 4.5;                           // khe hở đều giữa các khối khi tháo rời (m)
const LEVEL = { de: 0, than: 1, mai1: 2, mai2: 3, mai3: 4, dinh: 5 };
const ITEM_POP = { bo: 0.7, mam: 0.7, linhvat: 0.7 };
// Bộ phận được chọn nhô ra: nó nâng lên, các khối phía trên nâng thêm để hở cả trên lẫn dưới.
function popVec(id) {
  if (!selected || LEVEL[selected] === undefined) return 0;
  const ls = LEVEL[selected], l = LEVEL[id];
  if (ls === 0) return l > 0 ? 2.5 : 0;
  if (id === selected) return 2;
  return l > ls ? 4 : 0;
}
// Điểm thông tin trên bề mặt tháp: [id, khối chứa, vị trí (đơn vị mô hình), hướng mặt]
const HOTSPOTS = [
  ['cuachinh', 'than', [0, -0.70, 0.505], [0, 0, 1]],
  ['shiva', 'than', [0, -0.47, 0.50], [0, 0, 1]],
  ['hoavan', 'than', [0.27, -0.13, CZ + 0.425], [0, 0, 1]],
  ['cuagia', 'than', [0, -0.64, -0.635], [0, 0, -1]],
  ['cuagia', 'than', [0.51, -0.64, CZ], [1, 0, 0]],
  ['cuagia', 'than', [-0.51, -0.64, CZ], [-1, 0, 0]],
  ['tusi', 'than', [0.505, -0.45, CZ - 0.2], [1, 0, 0]],
  ['thapgoc', 'mai1', [0.37, 0.0, CZ + 0.37], [0.7, 0, 0.7]],
];

const isMobile = matchMedia('(pointer:coarse)').matches || innerWidth < 760;
let lowQuality = isMobile;

// ---------- Renderer / scene ----------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.background = skyTexture();
scene.fog = new THREE.Fog(0xcfe0ee, 120, 320);

const camera = new THREE.PerspectiveCamera(40, 1, 0.3, 800);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 6;
controls.maxDistance = 160;

scene.add(new THREE.HemisphereLight(0xdfeeff, 0x8a6a48, 1.25));
const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
sun.position.set(30, 45, 40);  // nắng từ phía Đông – Nam
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 160 });
sun.shadow.bias = -0.0005;
scene.add(sun);

// ---------- Vật liệu ----------
const brickTex = brickTexture();
const matStone = new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 0.85 });
const matStoneDark = new THREE.MeshStandardMaterial({ color: 0x7d776e, roughness: 0.9 });
const matTray = new THREE.MeshStandardMaterial({ color: 0xc49a45, roughness: 0.45, metalness: 0.45 });
const matHill = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
const matLeaf = new THREE.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 0.9, side: THREE.DoubleSide });
const matTrunk = new THREE.MeshStandardMaterial({ color: 0x6b4a33, roughness: 1 });
const matFloor = new THREE.MeshStandardMaterial({ color: 0x8c6a55, roughness: 1 });
const matBrick = new THREE.MeshStandardMaterial({ vertexColors: true, map: brickTex, roughness: 0.92 });

// ---------- Nhóm & trạng thái ----------
const clickables = [];
const partGroups = {};          // id -> Object3D (bộ phận tháp có thể dịch chuyển)
const labelAnchors = [];        // {id, obj, offset}
let explodeT = 0, explodeTarget = 0;
let platformTop = 0;

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const parseBuf = (buf) => new Promise((res, rej) => loader.parse(buf, '', g => res(firstGeom(g.scene)), rej));
const load = (n) => new Promise((res, rej) => loader.load(`models/${n}.glb`, g => res(firstGeom(g.scene)), xhr => progress(n, xhr), () => {
  // dự phòng: bản mô hình đóng gói JSON (base64) cho nơi không phục vụ được .glb
  fetch(`models/${n}.json`).then(r => r.json()).then(j => {
    const bin = atob(j.glb), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    prog[n] = 1; progress(n, {});
    return parseBuf(u.buffer);
  }).then(res, rej);
}));
const prog = {};
function progress(n, xhr) {
  if (xhr.total) prog[n] = xhr.loaded / xhr.total;
  const v = Object.values(prog); const p = v.length ? v.reduce((a, b) => a + b, 0) / 11 : 0;
  document.getElementById('loadbar').style.width = Math.round(p * 100) + '%';
}

Promise.all([...IDS.map(n => 'parts/' + n), 'nen', 'cay', 'bo', 'mam', 'linhvat'].map(load)).then((gs) => {
  const [gNen, gCay, gBo, gMam, gLinh] = gs.slice(IDS.length);
  buildHill(gNen);
  buildTower(gs.slice(0, IDS.length));
  buildInterior(gBo, gMam, gLinh);
  buildTrees(gCay);
  buildExtras();
  applyQuality();
  resetView(true);
  document.getElementById('loading').classList.add('hide');
  animate();
}).catch(e => { document.getElementById('loadtxt').textContent = 'Không tải được mô hình: ' + e.message; });

function firstGeom(root) {
  let g; root.traverse(o => { if (o.isMesh && !g) {
    g = o.geometry;
    // giải nén thuộc tính bị lượng tử hóa (meshopt) sang Float32 trước khi biến đổi
    for (const name of Object.keys(g.attributes)) {
      const a = g.attributes[name];
      if (a.array instanceof Float32Array && !a.normalized) continue;
      const f = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
      g.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize));
    }
    o.updateWorldMatrix(true, false); g.applyMatrix4(o.matrixWorld);
  } });
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

// ---------- Đồi ----------
let hill;
function buildHill(g) {
  const HS = 26;
  g.scale(HS, HS * 1.15, HS);   // nâng cao đồi cho rõ
  g.computeVertexNormals();
  g.computeBoundingBox();
  const lift = -g.boundingBox.min.y;
  g.translate(0, lift, 0);
  // tô màu: mặt bằng đỉnh đồi lát gạch nhạt, sườn đồi đất khô cỏ cháy
  const pos = g.attributes.position, nrm = g.attributes.normal, col = new Float32Array(pos.count * 3);
  const top = g.boundingBox.max.y, c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const flat = nrm.getY(i) > 0.92 && pos.getY(i) > top - 1.2;
    if (flat) c.set(0xd9c3a5).offsetHSL(0, 0, Math.sin(i) * 0.015);
    else c.set(0x9a7a50).offsetHSL((Math.random() - 0.5) * 0.03, 0, (Math.random() - 0.5) * 0.08);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  hill = new THREE.Mesh(g, matHill);
  hill.receiveShadow = true;
  hill.userData.part = 'nen';
  scene.add(hill); clickables.push(hill);
  // mặt đất xung quanh
  const ground = new THREE.Mesh(new THREE.CircleGeometry(400, 64), new THREE.MeshStandardMaterial({ color: 0xcbb98a, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = 0.02; ground.receiveShadow = true;
  scene.add(ground);
  // độ cao mặt nền đỉnh đồi tại tâm
  const rc = new THREE.Raycaster(new THREE.Vector3(0, 100, 0), new THREE.Vector3(0, -1, 0));
  hill.updateMatrixWorld();
  const hit = rc.intersectObject(hill)[0];
  platformTop = hit ? hit.point.y : g.boundingBox.max.y + lift;
  window.__dbg = { platformTop, hit: !!hit, bb: g.boundingBox, lift };
}
function groundY(x, z) {
  const rc = new THREE.Raycaster(new THREE.Vector3(x, 100, z), new THREE.Vector3(0, -1, 0));
  const h = rc.intersectObject(hill)[0];
  return h ? h.point.y : 0;
}

// ---------- Tháp: 6 khối xếp chồng ----------
const towerRoot = new THREE.Group();
function boxUV(g) {          // UV hộp theo pháp tuyến để dán vân gạch
  const pos = g.attributes.position, nrm = g.attributes.normal, uv = new Float32Array(pos.count * 2), k = S / 0.9;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i)), az = Math.abs(nrm.getZ(i));
    let u, v;
    if (ay > ax && ay > az) { u = x; v = z; } else if (ax > az) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u * k; uv[i * 2 + 1] = v * k;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
function buildTower(geoms) {
  towerRoot.scale.setScalar(S);
  towerRoot.position.set(0, platformTop + 0.95 * S, 0);
  scene.add(towerRoot);
  geoms.forEach((g, i) => {
    const id = IDS[i];
    boxUV(g);
    const col = g.attributes.color;          // màu đỉnh xuất ra ở sRGB -> đổi sang tuyến tính
    if (col) for (let k = 0; k < col.array.length; k++) { const c = col.array[k]; col.array[k] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
    const m = new THREE.Mesh(g, matBrick);
    m.castShadow = m.receiveShadow = true;
    m.userData.part = id;
    const grp = new THREE.Group(); grp.add(m);
    towerRoot.add(grp);
    partGroups[id] = grp; clickables.push(m);
    g.computeBoundingBox();
    const b = g.boundingBox;
    const ctr = new THREE.Vector3(0, (b.min.y + b.max.y) / 2, b.max.z - 0.02);
    if (id === 'de') ctr.set(0, b.max.y - 0.02, b.max.z - 0.05);
    if (id === 'than') ctr.set(-0.3, -0.35, CZ + 0.5);
    if (id === 'dinh') ctr.set(0, b.max.y + 0.02, CZ);
    labelAnchors.push({ id, obj: grp, local: ctr });
  });
  for (const [id, part, p, n] of HOTSPOTS) {
    hotspots.push({ id, obj: partGroups[part], local: new THREE.Vector3(...p), normal: new THREE.Vector3(...n) });
  }
}

// ---------- Bên trong tháp ----------
const interior = new THREE.Group();
const interiorItems = {};
let interiorBaseY = 0;
const hotspots = [];
function buildInterior(gBo, gMam, gLinh) {
  const floorY = platformTop + (BASE_Y + 0.95) * S;
  interior.position.set(0, floorY, CZ * S);   // tâm lòng tháp
  interiorBaseY = floorY;
  scene.add(interior);
  // nền lòng tháp (chỉ lộ khi tháo rời)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.06, 5.4), matFloor);
  floor.position.y = 0.03; floor.receiveShadow = true; floor.userData.part = 'long';
  interior.add(floor); clickables.push(floor);
  labelAnchors.push({ id: 'long', obj: interior, local: new THREE.Vector3(0, 0.3, 2.3) });

  const place = (g, mat, id, size, x, z, rotY) => {
    g.computeBoundingBox();
    const b = g.boundingBox, len = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
    const s = size / len;
    const m = new THREE.Mesh(g, mat);
    m.scale.setScalar(s);
    m.rotation.y = rotY;
    m.position.set(x, 0.06 - b.min.y * s, z);
    m.castShadow = m.receiveShadow = true;
    m.userData.part = id;
    m.userData.base = m.position.clone();
    interior.add(m); clickables.push(m); interiorItems[id] = m;
    labelAnchors.push({ id, obj: interior, local: new THREE.Vector3(x, (b.max.y - b.min.y) * s + 0.45, z) });
    return m;
  };
  // Bố trí theo sơ đồ mặt bằng: cửa phía Đông (+z); bò Nandin bên trái lối vào (phía Nam, -x)
  place(gBo, matStone, 'bo', 1.6, -1.15, 1.2, 0);              // đầu bò hướng ra cửa Đông
  place(gMam, matTray, 'mam', 1.1, 0, -1.3, 0);
  place(gLinh, matStoneDark, 'linhvat', 1.3, 1.15, 1.2, 0);
}

// ---------- Cây ----------
function buildTrees(g) {
  g.computeBoundingBox();
  const b = g.boundingBox;
  const spots = [[-22, 8, 1.0], [19, -15, 1.1], [-17, -17, 0.9], [23, 5, 0.8], [8, 23, 0.75], [-6, -23, 0.85], [-14, 20, 0.7]];
  for (const [x, z, sc] of spots) {
    const t = new THREE.Group();
    const crown = new THREE.Mesh(g, matLeaf);
    const s = 5.2 * sc;
    crown.scale.setScalar(s);
    crown.position.y = 3.2 * sc - b.min.y * s;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25 * sc, 0.4 * sc, 4 * sc, 7), matTrunk);
    trunk.position.y = 2 * sc;
    t.add(crown, trunk);
    t.position.set(x, groundY(x, z) - 0.2, z);
    t.rotation.y = x * 1.7;
    crown.castShadow = trunk.castShadow = true;
    crown.userData.part = trunk.userData.part = 'cay';
    clickables.push(crown, trunk);
    scene.add(t);
  }
}

// ---------- Người so tỉ lệ, la bàn ----------
function buildExtras() {
  labelAnchors.push({ id: 'nen', obj: scene, local: new THREE.Vector3(-19, 3, 14) });

}

// ---------- Nhãn tên (bật/tắt bằng nút "Nhãn") ----------
const labelLayer = document.getElementById('labels');
let labelsOn = false;
labelLayer.style.display = 'none';
const labelEls = {};
const INSIDE = ['bo', 'mam', 'linhvat', 'long'];
function makeLabels() {
  for (const a of labelAnchors) {
    if (labelEls[a.id]) continue;
    const el = document.createElement('button');
    el.className = 'lbl'; el.textContent = PARTS[a.id].ten;
    el.onclick = (e) => { e.stopPropagation(); select(a.id); };
    labelLayer.appendChild(el); labelEls[a.id] = el;
  }
}
const tmpV = new THREE.Vector3();
function anchorScreen(a) {
  tmpV.copy(a.local); a.obj.localToWorld(tmpV); tmpV.project(camera);
  if (tmpV.z > 1) return null;
  return [(tmpV.x * 0.5 + 0.5) * canvas.clientWidth, (-tmpV.y * 0.5 + 0.5) * canvas.clientHeight];
}
function updateLabels() {
  if (!labelsOn) return;
  const placed = [];
  const order = labelAnchors.map(a => { tmpV.copy(a.local); a.obj.localToWorld(tmpV); return { a, d: tmpV.distanceTo(camera.position) }; }).sort((x, y) => x.d - y.d);
  for (const { a } of order) {
    const el = labelEls[a.id];
    const sp = a.id === selected ? null : anchorScreen(a);
    if (!sp) { el.style.display = 'none'; continue; }
    const lw = el.offsetWidth || 120, lh = 30;
    const r = { l: sp[0] - lw / 2, r: sp[0] + lw / 2, t: sp[1] - lh - 6, b: sp[1] };
    if (placed.some(q => r.l < q.r + 4 && r.r > q.l - 4 && r.t < q.b + 2 && r.b > q.t - 2)) { el.style.display = 'none'; continue; }
    placed.push(r);
    el.style.display = '';
    el.style.transform = `translate(-50%,-100%) translate(${sp[0]}px,${sp[1]}px)`;
  }
}

// ---------- Điểm thông tin (cửa chính, cửa giả, phù điêu...) ----------
const pinEls = [];
const nW = new THREE.Vector3(), camDir = new THREE.Vector3();
function makePins() {
  if (pinEls.length || !hotspots.length) return;
  for (const h of hotspots) {
    const el = document.createElement('button');
    el.className = 'pin'; el.title = PARTS[h.id].ten;
    el.innerHTML = '<span></span><b>' + PARTS[h.id].ten + '</b>';
    el.onclick = (e) => { e.stopPropagation(); if (selected === h.id && selAnchor === h) deselect(); else select(h.id, h); };
    labelLayer.parentNode.appendChild(el); pinEls.push(el);
  }
}
function updatePins() {
  hotspots.forEach((h, i) => {
    const el = pinEls[i];
    tmpV.copy(h.local); h.obj.localToWorld(tmpV);
    nW.copy(h.normal).transformDirection(h.obj.matrixWorld);
    camDir.copy(camera.position).sub(tmpV).normalize();
    const sp = nW.dot(camDir) > 0.15 ? anchorScreen(h) : null;
    if (!sp) { el.style.display = 'none'; return; }
    el.style.display = '';
    el.classList.toggle('named', labelsOn);
    el.classList.toggle('active', selAnchor === h);
    el.style.transform = `translate(${sp[0]}px,${sp[1]}px)`;
  });
}

// ---------- Bấm chọn: bộ phận nhô ra + bảng tên & thông tin sơ lược gắn vào bộ phận ----------
const callout = document.getElementById('callout');
let selected = null, popT = 0;
const popOffset = {};
let selAnchor = null;
function select(id, anchor) {
  if (!PARTS[id]) return;
  selAnchor = anchor || labelAnchors.find(q => q.id === id);
  if (selected && selected !== id) popOffset[selected] = 0;
  selected = id; popT = 0;
  const p = PARTS[id];
  callout.querySelector('h3').textContent = p.ten;
  callout.querySelector('.tt').textContent = p.tomtat;
  callout.querySelector('.more').textContent = p.noidung;
  callout.classList.remove('open');
  callout.classList.add('show');
}
function deselect() { selected = null; selAnchor = null; callout.classList.remove('show'); }
callout.querySelector('.x').onclick = (e) => { e.stopPropagation(); deselect(); };
callout.querySelector('.toggle').onclick = (e) => { e.stopPropagation(); callout.classList.toggle('open'); };
function placeCallout() {
  if (!selected) return;
  const sp = selAnchor && anchorScreen(selAnchor);
  if (!sp) { callout.style.visibility = 'hidden'; return; }
  callout.style.visibility = '';
  const w = callout.offsetWidth, h = callout.offsetHeight, W = innerWidth, H = innerHeight;
  let L = Math.min(Math.max(10, sp[0] - w / 2), W - w - 10);
  let T = sp[1] - h - 16, below = false;
  if (T < 70) { T = sp[1] + 16; below = true; }
  T = Math.min(T, H - h - 100);
  callout.style.left = L + 'px'; callout.style.top = T + 'px';
  callout.classList.toggle('below', below);
  callout.style.setProperty('--ax', Math.min(Math.max(18, sp[0] - L), w - 18) + 'px');
}

const ray = new THREE.Raycaster();
const lp = new THREE.Vector3();
let down = null;
canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const r = canvas.getBoundingClientRect();
  ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: -(e.clientY - r.top) / r.height * 2 + 1 }, camera);
  const hits = ray.intersectObjects(clickables, false);
  for (const h of hits) {
    const o = h.object;
    if (o.userData.part === selected) deselect(); else { const a = labelAnchors.find(q => q.id === o.userData.part); select(o.userData.part, a && { obj: a.obj, local: o.worldToLocal(h.point.clone()).applyMatrix4(o.matrix) }); }
    return;
  }
  deselect();
});

// ---------- Điều khiển ----------
const slider = document.getElementById('explode');
const btnExplode = document.getElementById('btnExplode');
slider.oninput = () => { explodeTarget = slider.value / 100; syncBtn(); };
btnExplode.onclick = () => {
  explodeTarget = explodeTarget > 0.5 ? 0 : 1; slider.value = explodeTarget * 100; syncBtn();
  if (explodeTarget) { const narrow = innerWidth / innerHeight < 0.9; flyTo(new THREE.Vector3(38, platformTop + 26, 62).multiplyScalar(narrow ? 1.5 : 1), new THREE.Vector3(0, platformTop + 19, 0)); }
  else resetView(false);
};
function syncBtn() { btnExplode.textContent = explodeTarget > 0.5 ? 'Lắp lại' : 'Tháo rời'; }
document.getElementById('btnLabels').onclick = (e) => {
  labelsOn = !labelsOn; labelLayer.style.display = labelsOn ? '' : 'none';
  e.currentTarget.classList.toggle('on', labelsOn);
};
document.getElementById('btnInside').onclick = () => {
  explodeTarget = 1; slider.value = 100; syncBtn();
  flyTo(new THREE.Vector3(10, platformTop + 11, 17), new THREE.Vector3(0, platformTop + 2.5, CZ * S));
};
document.getElementById('btnHome').onclick = () => resetView(false);
document.getElementById('btnFull').onclick = () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.();
};
document.getElementById('btnQuality').onclick = (e) => { lowQuality = !lowQuality; applyQuality(); };
document.getElementById('btnInfo').onclick = () => document.getElementById('intro').classList.add('show');
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('.overlay').classList.remove('show'));
addEventListener('keydown', e => { if (e.key === 'Escape') { deselect(); document.getElementById('intro').classList.remove('show'); } });

function applyQuality() {
  renderer.setPixelRatio(lowQuality ? Math.min(devicePixelRatio, 1) : Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = !lowQuality;
  sun.castShadow = !lowQuality;
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  document.getElementById('btnQuality').textContent = lowQuality ? 'Chất lượng: Nhẹ' : 'Chất lượng: Cao';
  resize();
}

let fly = null;
function flyTo(pos, target, dur = 1100) {
  fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: target, start: performance.now(), dur };
}
function resetView(instant) {
  const narrow = innerWidth / innerHeight < 0.9;
  const pos = new THREE.Vector3(26, platformTop + 15, 44).multiplyScalar(narrow ? 1.45 : 1);
  const tgt = new THREE.Vector3(0, platformTop + 8.5, 0);
  if (instant) { camera.position.copy(pos); controls.target.copy(tgt); if (location.hash==="#far") camera.position.set(90,60,120); }
  else flyTo(pos, tgt);
}

// ---------- Vòng lặp ----------
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
function animate() {
  requestAnimationFrame(animate);
  explodeT += (explodeTarget - explodeT) * 0.08;
  if (Math.abs(explodeTarget - explodeT) < 0.001) explodeT = explodeTarget;
  const e = ease(Math.min(1, Math.max(0, explodeT)));
  popT = Math.min(1, popT + 0.07);
  const pe = ease(popT);
  for (const id of IDS) partGroups[id].position.set(0, (LEVEL[id] * GAP * e + popVec(id) * pe) / S, 0);
  interior.position.y = interiorBaseY;
  for (const [id, m] of Object.entries(interiorItems)) {
    m.position.copy(m.userData.base); if (id === selected) m.position.y += ITEM_POP[id] * pe;
  }
  if (fly) {
    const t = Math.min(1, (performance.now() - fly.start) / fly.dur), k = ease(t);
    camera.position.lerpVectors(fly.p0, fly.p1, k); controls.target.lerpVectors(fly.t0, fly.t1, k);
    if (t >= 1) fly = null;
  }
  controls.update();
  makeLabels(); updateLabels(); makePins(); updatePins(); placeCallout();
  renderer.render(scene, camera);
}

// ---------- Tiện ích vẽ ----------
function brickTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#6e3a25'; g.fillRect(0, 0, 512, 512);
  const rows = 12, rh = 512 / rows, bw = 512 / 3;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * bw / 2;
    for (let i = -1; i < 4; i++) {
      const l = 70 + rnd() * 14, s = 48 + rnd() * 12, h = 15 + rnd() * 8;
      g.fillStyle = `hsl(${h},${s}%,${l}%)`;
      g.fillRect(i * bw + off + 1.5, r * rh + 1.5, bw - 3, rh - 3);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function shadeBack(m) { // mặt trong (mặt cắt) tối hơn để dễ phân biệt
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n if(!gl_FrontFacing) diffuseColor.rgb *= 0.45;');
  };
  return m;
}
function skyTexture() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#5f9fd8'); gr.addColorStop(0.6, '#b9d6ee'); gr.addColorStop(1, '#eaf1f6');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function textSprite(text, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  g.font = 'bold 64px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 10; g.strokeStyle = '#fff'; g.strokeText(text, 128, 50); g.fillStyle = color; g.fillText(text, 128, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false }));
  s.scale.set(4.2, 1.6, 1); s.renderOrder = 5;
  return s;
}
