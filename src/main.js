import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PARTS } from './info.js';

// ---------- Thông số ----------
const TOWER_H = 20.5;               // m (nguồn: Cổng du lịch số Khánh Hòa)
const S = TOWER_H / 1.9;            // tỉ lệ mô hình -> mét
// Ranh giới bộ phận theo mô hình gốc (đơn vị mô hình, cao -0.95 .. 0.95), đo từ mặt cắt ngang:
// mốc cắt đặt tại chỗ thân/tầng mái thu nhỏ lại; CORE = nửa bề rộng lõi của tầng phía trên.
const CZ = -0.127;                       // trục tháp (đỉnh nằm tại z = -0.127)
const BASE_Y = -0.77;
const CUTS = [-0.06, 0.265, 0.56, 0.74];  // thân|mái1, mái1|mái2, mái2|mái3, mái3|chóp
const CORES = [0.32, 0.245, 0.16, 0.09];
const CLAIM_H = 0.22;                     // tháp nhỏ ở góc thuộc tầng dưới, cao tối đa
const IDS = ['de', 'tuong_dong', 'tuong_tay', 'tuong_bac', 'tuong_nam', 'mai1', 'mai2', 'mai3', 'dinh'];
const GAP = 6;
const WALL_SPLIT = 0.24;                   // mặt trước/sau lấy trọn bề ngang, hai bên lấy phần giữa   // khoảng tách đều (m)
const EXPLODE = {  // dịch chuyển (m) khi tháo rời hoàn toàn: 4 mặt tường dạt đều ra, các tầng mái nâng cách đều
  de: [0, 0, 0], tuong_dong: [0, 0, 1.2 * GAP], tuong_tay: [0, 0, -1.2 * GAP], tuong_bac: [1.2 * GAP, 0, 0], tuong_nam: [-1.2 * GAP, 0, 0],
  mai1: [0, GAP, 0], mai2: [0, 2 * GAP, 0], mai3: [0, 3 * GAP, 0], dinh: [0, 4 * GAP, 0]
};
const POP = {     // bộ phận được chọn nhô thêm ra (m)
  de: [0, -0.8, 0], tuong_dong: [0, 0, 2], tuong_tay: [0, 0, -2], tuong_bac: [2, 0, 0], tuong_nam: [-2, 0, 0],
  mai1: [0, 2, 0], mai2: [0, 2, 0], mai3: [0, 2, 0], dinh: [0, 2, 0], bo: [0, 0.7, 0], mam: [0, 0.7, 0], linhvat: [0, 0.7, 0]
};
const LEVEL = { de: 0, tuong_dong: 1, tuong_tay: 1, tuong_bac: 1, tuong_nam: 1, mai1: 2, mai2: 3, mai3: 4, dinh: 5 };
// Bộ phận được chọn nhô ra; với đế/tầng mái thì các phần phía trên cũng nâng theo để tạo khe hở trên và dưới.
function popVec(id) {
  if (!selected || LEVEL[selected] === undefined) return [0, 0, 0];
  const ls = LEVEL[selected], l = LEVEL[id];
  if (ls === 1) return id === selected ? POP[id] : [0, 0, 0];
  if (id === selected) return ls === 0 ? [0, 0, 0] : [0, 2, 0];
  if (l > ls && !(ls === 0 && false)) return [0, ls === 0 ? 2.5 : 4, 0];
  return [0, 0, 0];
}
function ownerOf(x, y, z) {               // trả về chỉ số trong IDS
  const dx = Math.abs(x), dzs = z - CZ, dz = Math.abs(dzs), mx = Math.max(dx, dz), mn = Math.min(dx, dz);
  if (y < BASE_Y) return 0;
  let t = y < CUTS[0] ? 1 : y < CUTS[1] ? 2 : y < CUTS[2] ? 3 : y < CUTS[3] ? 4 : 5;
  if (t >= 2) { const k = t - 2; if (y < CUTS[k] + CLAIM_H && mx > CORES[k] && mn > CORES[k] * 0.55) t -= 1; }
  if (t === 1) return dz > WALL_SPLIT ? (dzs > 0 ? 1 : 2) : (x > 0 ? 3 : 4);
  return t + 3;
}
const GLSL_OWNER = `
varying vec3 vMP;
uniform float uPart;
float ownerOf(vec3 p){
  float dx=abs(p.x), dzs=p.z-(${CZ.toFixed(4)}), dz=abs(dzs), mx=max(dx,dz), mn=min(dx,dz);
  if(p.y < ${BASE_Y.toFixed(4)}) return 0.0;
  vec4 C=vec4(${CUTS.map(v => v.toFixed(4)).join(',')}); vec4 R=vec4(${CORES.map(v => v.toFixed(4)).join(',')});
  float t = p.y<C.x?1.0: p.y<C.y?2.0: p.y<C.z?3.0: p.y<C.w?4.0:5.0;
  float c = t<2.5?C.x: t<3.5?C.y: t<4.5?C.z:C.w;
  float r = t<2.5?R.x: t<3.5?R.y: t<4.5?R.z:R.w;
  if(t>1.5 && p.y < c+${CLAIM_H.toFixed(3)} && mx>r && mn>r*0.55) t-=1.0;
  if(t<1.5) return dz>${WALL_SPLIT.toFixed(3)} ? (dzs>0.0?1.0:2.0) : (p.x>0.0?3.0:4.0);
  return t+3.0;
}
`;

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
  const v = Object.values(prog); const p = v.length ? v.reduce((a, b) => a + b, 0) / 6 : 0;
  document.getElementById('loadbar').style.width = Math.round(p * 100) + '%';
}

Promise.all(['thap', 'nen', 'cay', 'bo', 'mam', 'linhvat'].map(load)).then(([gThap, gNen, gCay, gBo, gMam, gLinh]) => {
  buildHill(gNen);
  buildTower(gThap);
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

// ---------- Tháp: cắt khối liền thành bộ phận (cắt chính xác bằng shader) ----------
const towerRoot = new THREE.Group();
let towerCx = 0;
function partMaterial(idx) {
  const m = new THREE.MeshStandardMaterial({ color: 0xd98b62, map: brickTex, roughness: 0.92, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPart = { value: idx };
    sh.vertexShader = 'varying vec3 vMP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMP = position;');
    sh.fragmentShader = GLSL_OWNER + sh.fragmentShader
      .replace('void main() {', 'void main() {\n if(abs(ownerOf(vMP)-uPart)>0.5) discard;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n if(!gl_FrontFacing) diffuseColor.rgb *= vec3(0.62,0.5,0.45);');
  };
  m.customProgramCacheKey = () => 'towerPart';
  const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  dm.onBeforeCompile = (sh) => {
    sh.uniforms.uPart = { value: idx };
    sh.vertexShader = 'varying vec3 vMP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMP = position;');
    sh.fragmentShader = GLSL_OWNER + sh.fragmentShader.replace('void main() {', 'void main() {\n if(abs(ownerOf(vMP)-uPart)>0.5) discard;');
  };
  dm.customProgramCacheKey = () => 'towerPartDepth';
  return [m, dm];
}
function buildTower(g) {
  g.computeBoundingBox();
  towerCx = (g.boundingBox.min.x + g.boundingBox.max.x) / 2;
  g.translate(-towerCx, 0, 0);               // trục tháp ở x = 0
  const pos = g.attributes.position, nrm = g.attributes.normal;
  // UV hộp theo pháp tuyến để dán vân gạch
  const uv = new Float32Array(pos.count * 2), k = S / 0.9;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i)), az = Math.abs(nrm.getZ(i));
    let u, v;
    if (ay > ax && ay > az) { u = x; v = z; } else if (ax > az) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u * k; uv[i * 2 + 1] = v * k;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // chủ sở hữu của từng đỉnh
  const own = new Uint8Array(pos.count);
  for (let i = 0; i < pos.count; i++) own[i] = ownerOf(pos.getX(i), pos.getY(i), pos.getZ(i));
  const idx = g.index.array;
  const buckets = IDS.map(() => []);
  const boxes = IDS.map(() => new THREE.Box3());
  const v = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3, cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    const set = new Set([own[a], own[b], own[c], ownerOf(cx, cy, cz)]);
    for (const o of set) buckets[o].push(a, b, c);
    const oc = ownerOf(cx, cy, cz); v.set(cx, cy, cz); boxes[oc].expandByPoint(v);
  }
  towerRoot.scale.setScalar(S);
  towerRoot.position.set(0, platformTop + 0.95 * S, 0);
  scene.add(towerRoot);
  IDS.forEach((id, i) => {
    const pg = new THREE.BufferGeometry();
    for (const n of ['position', 'normal', 'uv']) pg.setAttribute(n, g.attributes[n]);
    pg.setIndex(buckets[i]);
    pg.computeBoundingSphere();
    const [mat, dmat] = partMaterial(i);
    const m = new THREE.Mesh(pg, mat);
    m.customDepthMaterial = dmat;
    m.castShadow = m.receiveShadow = true;
    m.userData.part = id; m.userData.partIdx = i;
    const grp = new THREE.Group(); grp.add(m);
    towerRoot.add(grp);
    partGroups[id] = grp; clickables.push(m);
    const box = boxes[i], ctr = box.getCenter(new THREE.Vector3());
    if (id.startsWith('tuong')) {
      const d = new THREE.Vector3(...EXPLODE[id]).normalize();
      ctr.set(d.x * 0.5, -0.42, CZ + d.z * 0.5);
    }
    if (id === 'de') ctr.set(0, BASE_Y - 0.02, CZ + 0.62);
    if (id.startsWith('mai')) ctr.set(0, box.min.y + (box.max.y - box.min.y) * 0.45, CZ + (box.max.z - CZ) * 0.9);
    if (id === 'dinh') ctr.set(0, box.max.y + 0.03, CZ);
    labelAnchors.push({ id, obj: grp, local: ctr });
  });
}

// ---------- Bên trong tháp ----------
const interior = new THREE.Group();
const interiorItems = {};
function buildInterior(gBo, gMam, gLinh) {
  const floorY = platformTop + (BASE_Y + 0.95) * S;
  interior.position.set(0, floorY, CZ * S);   // tâm lòng tháp
  scene.add(interior);
  // nền lòng tháp (chỉ lộ khi tháo rời)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.2, 6.4), matFloor);
  floor.position.y = -0.1; floor.receiveShadow = true; floor.userData.part = 'long';
  interior.add(floor); clickables.push(floor);
  labelAnchors.push({ id: 'long', obj: interior, local: new THREE.Vector3(0, 0.3, -2.4) });

  const place = (g, mat, id, size, x, z, rotY) => {
    g.computeBoundingBox();
    const b = g.boundingBox, len = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
    const s = size / len;
    const m = new THREE.Mesh(g, mat);
    m.scale.setScalar(s);
    m.rotation.y = rotY;
    m.position.set(x, -b.min.y * s, z);
    m.castShadow = m.receiveShadow = true;
    m.userData.part = id;
    m.userData.base = m.position.clone();
    interior.add(m); clickables.push(m); interiorItems[id] = m;
    labelAnchors.push({ id, obj: interior, local: new THREE.Vector3(x, (b.max.y - b.min.y) * s + 0.45, z) });
    return m;
  };
  // Bố trí theo sơ đồ mặt bằng: cửa phía Đông (+z); bò Nandin bên trái lối vào (phía Nam, -x)
  place(gBo, matStone, 'bo', 1.8, -1.35, 1.5, 0);              // đầu bò hướng ra cửa Đông
  place(gMam, matTray, 'mam', 1.3, 0, -0.6, 0);
  place(gLinh, matStoneDark, 'linhvat', 1.5, 1.35, 1.5, 0);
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
  const p = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x2f6fb3, roughness: 0.6 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xe0b48f, roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.95, 4, 10), mat); body.position.y = 0.68;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), skin); head.position.y = 1.52;
  p.add(body, head);
  const px = 4.2, pz = 10.5;
  p.position.set(px, groundY(px, pz), pz);
  [body, head].forEach(m => { m.castShadow = true; m.userData.part = 'nguoi'; clickables.push(m); });
  scene.add(p);
  labelAnchors.push({ id: 'nguoi', obj: p, local: new THREE.Vector3(0, 2.2, 0) });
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
    const sp = (INSIDE.includes(a.id) && !interior.visible) || a.id === selected ? null : anchorScreen(a);
    if (!sp) { el.style.display = 'none'; continue; }
    const lw = el.offsetWidth || 120, lh = 30;
    const r = { l: sp[0] - lw / 2, r: sp[0] + lw / 2, t: sp[1] - lh - 6, b: sp[1] };
    if (placed.some(q => r.l < q.r + 4 && r.r > q.l - 4 && r.t < q.b + 2 && r.b > q.t - 2)) { el.style.display = 'none'; continue; }
    placed.push(r);
    el.style.display = '';
    el.style.transform = `translate(-50%,-100%) translate(${sp[0]}px,${sp[1]}px)`;
  }
}

// ---------- Bấm chọn: bộ phận nhô ra + bảng tên & thông tin sơ lược gắn vào bộ phận ----------
const callout = document.getElementById('callout');
let selected = null, popT = 0;
const popOffset = {};
function select(id) {
  if (!PARTS[id]) return;
  if (selected && selected !== id) popOffset[selected] = 0;
  selected = id; popT = 0;
  const p = PARTS[id];
  callout.querySelector('h3').textContent = p.ten;
  callout.querySelector('.tt').textContent = p.tomtat;
  callout.querySelector('.more').textContent = p.noidung;
  callout.classList.remove('open');
  callout.classList.add('show');
}
function deselect() { selected = null; callout.classList.remove('show'); }
callout.querySelector('.x').onclick = (e) => { e.stopPropagation(); deselect(); };
callout.querySelector('.toggle').onclick = (e) => { e.stopPropagation(); callout.classList.toggle('open'); };
function placeCallout() {
  if (!selected) return;
  const a = labelAnchors.find(q => q.id === selected);
  const sp = a && anchorScreen(a);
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
  const hits = ray.intersectObjects(clickables.filter(o => o.visible && (!INSIDE.includes(o.userData.part) || interior.visible)), false);
  for (const h of hits) {
    const o = h.object;
    if (o.userData.partIdx !== undefined) {   // phần tháp: chỉ nhận đúng phần đang hiển thị tại điểm bấm
      lp.copy(h.point); o.worldToLocal(lp);
      if (ownerOf(lp.x, lp.y, lp.z) !== o.userData.partIdx) continue;
    }
    if (o.userData.part === selected) deselect(); else select(o.userData.part);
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
  if (explodeTarget) { const narrow = innerWidth / innerHeight < 0.9; flyTo(new THREE.Vector3(34, platformTop + 22, 56).multiplyScalar(narrow ? 1.5 : 1), new THREE.Vector3(0, platformTop + 15, 0)); }
  else resetView(false);
};
function syncBtn() { btnExplode.textContent = explodeTarget > 0.5 ? 'Lắp lại' : 'Tháo rời'; }
document.getElementById('btnLabels').onclick = (e) => {
  labelsOn = !labelsOn; labelLayer.style.display = labelsOn ? '' : 'none';
  e.currentTarget.classList.toggle('on', labelsOn);
};
document.getElementById('btnInside').onclick = () => {
  explodeTarget = 1; slider.value = 100; syncBtn();
  flyTo(new THREE.Vector3(14, platformTop + 30, 30), new THREE.Vector3(0, platformTop + 4, CZ * S));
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
  for (const [id, d] of Object.entries(EXPLODE)) {
    const pp = popVec(id);
    partGroups[id].position.set((d[0] * e + pp[0] * pe) / S, (d[1] * e + pp[1] * pe) / S, (d[2] * e + pp[2] * pe) / S);
  }
  interior.visible = explodeT > 0.08;
  for (const [id, m] of Object.entries(interiorItems)) {
    const k = id === selected ? pe : 0;
    m.position.copy(m.userData.base); if (POP[id]) m.position.y += POP[id][1] * k;
  }
  if (fly) {
    const t = Math.min(1, (performance.now() - fly.start) / fly.dur), k = ease(t);
    camera.position.lerpVectors(fly.p0, fly.p1, k); controls.target.lerpVectors(fly.t0, fly.t1, k);
    if (t >= 1) fly = null;
  }
  controls.update();
  makeLabels(); updateLabels(); placeCallout();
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
