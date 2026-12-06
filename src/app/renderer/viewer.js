import * as THREE from 'three';
import { OrbitControls } from '../node_modules/three/examples/jsm/controls/OrbitControls.js';
import { STLLoader } from '../node_modules/three/examples/jsm/loaders/STLLoader.js';

const container = document.getElementById('view');
const info = document.getElementById('info');
const empty = document.getElementById('empty');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(devicePixelRatio);
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1e1f24);
const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 10000);
camera.position.set(2, 2, 3);

scene.add(new THREE.HemisphereLight(0xffffff, 0x444455, 1.0));
const key = new THREE.DirectionalLight(0xffffff, 2.0);
camera.add(key); key.position.set(1, 1, 1);   // headlight-ish: follows the camera
scene.add(camera);

const grid = new THREE.GridHelper(10, 20, 0x555a66, 0x333741);
scene.add(grid);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.screenSpacePanning = true;   // pan moves the model in the view plane
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };

let mesh = null;      // STL mesh
let current = null;   // whatever is shown (mesh or gcode group)
let gcode = null;     // gcode state, when a gcode file is shown
let home = null;

function resize() {
  const w = container.clientWidth, h = container.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

function frame(object) {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z) / 2 || 1;
  const dist = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.1;
  const dir = new THREE.Vector3(1, 0.8, 1.2).normalize();
  camera.position.copy(center).addScaledVector(dir, dist);
  camera.near = dist / 1000; camera.far = dist * 100;
  camera.updateProjectionMatrix();
  controls.target.copy(center);
  controls.minDistance = radius * 0.05;
  controls.maxDistance = dist * 20;
  controls.update();
  home = { pos: camera.position.clone(), target: center.clone() };
  // place grid under the model
  grid.position.y = box.min.y;
  grid.scale.setScalar(Math.max(1, radius * 2 / 5));
}

const wireBtn = document.getElementById('wire');
wireBtn.style.display = 'none';   // only shown for STL

function clearCurrent() {
  if (typeof stopPlay === 'function') stopPlay();
  if (current) {
    scene.remove(current);
    current.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }
  current = mesh = gcode = null;
  layerBox.style.display = 'none';
  wireBtn.style.display = 'none';
}

function showSTL(buffer, name) {
  const geometry = new STLLoader().parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
  geometry.computeVertexNormals();
  geometry.center();
  clearCurrent();
  const material = new THREE.MeshStandardMaterial({
    color: 0x8fb4ff, metalness: 0.1, roughness: 0.55, side: THREE.DoubleSide,
    wireframe: document.getElementById('wire').dataset.on === '1',
  });
  mesh = new THREE.Mesh(geometry, material);
  // STL is Z-up; rotate so it sits Y-up
  mesh.rotation.x = -Math.PI / 2;
  current = mesh;
  wireBtn.style.display = '';
  scene.add(mesh);
  mesh.updateMatrixWorld(true);
  frame(mesh);
  const tris = (geometry.attributes.position.count / 3) | 0;
  info.textContent = `${name} — ${tris.toLocaleString()} triangles`;
  empty.style.display = 'none';
}

// ---------- G-code ----------
function parseGcode(text) {
  let x = 0, y = 0, z = 0, e = 0, absXYZ = true, absE = true;
  let layerZ = null;
  const ext = [], trv = [];                 // flat xyz pairs (2 vertices per segment)
  const layers = [];                        // { z, e0, e1, t0, t1 } vertex offsets
  let cur = null;
  const lines = text.split('\n');
  for (let li = 0; li < lines.length; li++) {
    let line = lines[li];
    const sc = line.indexOf(';');
    if (sc >= 0) line = line.slice(0, sc);
    line = line.trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    const cmd = parts[0].toUpperCase();
    if (cmd === 'G90') { absXYZ = true; absE = true; continue; }
    if (cmd === 'G91') { absXYZ = false; absE = false; continue; }
    if (cmd === 'M82') { absE = true; continue; }
    if (cmd === 'M83') { absE = false; continue; }
    const isMove = cmd === 'G0' || cmd === 'G1' || cmd === 'G00' || cmd === 'G01' || cmd === 'G2' || cmd === 'G3' || cmd === 'G02' || cmd === 'G03';
    const isSet = cmd === 'G92';
    if (!isMove && !isSet) continue;
    let nx = x, ny = y, nz = z, ne = e, hasE = false;
    for (let i = 1; i < parts.length; i++) {
      const w = parts[i]; if (w.length < 2) continue;
      const v = parseFloat(w.slice(1)); if (Number.isNaN(v)) continue;
      switch (w[0].toUpperCase()) {
        case 'X': nx = isSet ? v : (absXYZ ? v : x + v); break;
        case 'Y': ny = isSet ? v : (absXYZ ? v : y + v); break;
        case 'Z': nz = isSet ? v : (absXYZ ? v : z + v); break;
        case 'E': hasE = true; ne = isSet ? v : (absE ? v : e + v); break;
      }
    }
    if (isSet) { x = nx; y = ny; z = nz; e = ne; continue; }
    const moved = nx !== x || ny !== y || nz !== z;
    const extruding = hasE && ne > e && (nx !== x || ny !== y);
    if (moved) {
      if (extruding && (layerZ === null || Math.abs(nz - layerZ) > 1e-4)) {
        // new layer starts at the first extrusion at a new Z
        layerZ = nz;
        cur = { z: nz, e0: ext.length / 3, t0: trv.length / 3 };
        if (layers.length) { const p = layers[layers.length - 1]; p.e1 = cur.e0; p.t1 = cur.t0; }
        layers.push(cur);
      }
      if (cur) (extruding ? ext : trv).push(x, y, z, nx, ny, nz);
    }
    x = nx; y = ny; z = nz; e = ne;
  }
  if (!layers.length) throw new Error('No extrusion moves found');
  const last = layers[layers.length - 1];
  last.e1 = ext.length / 3; last.t1 = trv.length / 3;
  return { ext, trv, layers };
}

const layerBox = document.getElementById('layers');
const slider = document.getElementById('layerSlider');
const layerLabel = document.getElementById('layerLabel');
const singleChk = document.getElementById('single');
const travelChk = document.getElementById('travel');

function showGcode(bytes, name) {
  const { ext, trv, layers } = parseGcode(new TextDecoder().decode(bytes));
  clearCurrent();

  // centre on bed XY, sit on Z=0
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity;
  for (let i = 0; i < ext.length; i += 3) {
    minX = Math.min(minX, ext[i]); maxX = Math.max(maxX, ext[i]);
    minY = Math.min(minY, ext[i + 1]); maxY = Math.max(maxY, ext[i + 1]);
    minZ = Math.min(minZ, ext[i + 2]);
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const shift = (a) => { for (let i = 0; i < a.length; i += 3) { a[i] -= cx; a[i + 1] -= cy; a[i + 2] -= minZ; } };
  shift(ext); shift(trv);

  // colour extrusion by layer (blue -> orange)
  const col = new Float32Array(ext.length);
  const c = new THREE.Color();
  layers.forEach((L, li) => {
    c.setHSL(0.6 - 0.55 * (li / Math.max(1, layers.length - 1)), 0.85, 0.55);
    for (let v = L.e0; v < L.e1; v++) { col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b; }
  });

  const eg = new THREE.BufferGeometry();
  eg.setAttribute('position', new THREE.Float32BufferAttribute(ext, 3));
  eg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(trv, 3));

  const group = new THREE.Group();
  const extLines = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ vertexColors: true }));
  const trvLines = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: 0x66707f, transparent: true, opacity: 0.5 }));
  extLines.frustumCulled = trvLines.frustumCulled = false;
  group.add(extLines, trvLines);
  group.rotation.x = -Math.PI / 2;     // G-code is Z-up
  current = group;
  scene.add(group);
  group.updateMatrixWorld(true);
  frame(group);

  gcode = { layers, extLines, trvLines, name };
  slider.min = 1; slider.max = layers.length; slider.value = layers.length;
  layerBox.style.display = 'flex';
  updateLayers();
  empty.style.display = 'none';
}

function updateLayers() {
  if (!gcode) return;
  const { layers, extLines, trvLines } = gcode;
  const n = +slider.value - 1;
  const first = singleChk.checked ? n : 0;
  const L0 = layers[first], L1 = layers[n];
  extLines.geometry.setDrawRange(L0.e0, L1.e1 - L0.e0);
  trvLines.geometry.setDrawRange(L0.t0, L1.t1 - L0.t0);
  trvLines.visible = travelChk.checked;
  layerLabel.textContent = `Layer ${n + 1} / ${layers.length}  (Z ${L1.z.toFixed(2)})`;
  info.textContent = `${gcode.name} — ${layers.length} layers`;
}
slider.oninput = () => { stopPlay(); updateLayers(); };

// ---- playback: animate from layer 1 to the last layer ----
const playBtn = document.getElementById('play');
let playTimer = null;
function stopPlay() {
  if (playTimer) { clearInterval(playTimer); playTimer = null; }
  playBtn.innerHTML = '&#9654;';
  playBtn.title = 'Play from first layer';
}
function startPlay() {
  if (!gcode) return;
  const total = gcode.layers.length;
  const step = Math.max(30, Math.min(250, 12000 / total));   // ~12 s overall
  slider.value = 1;
  updateLayers();
  playBtn.innerHTML = '&#10074;&#10074;';
  playBtn.title = 'Pause';
  playTimer = setInterval(() => {
    if (+slider.value >= total) { stopPlay(); return; }
    slider.value = +slider.value + 1;
    updateLayers();
  }, step);
}
playBtn.onclick = () => (playTimer ? stopPlay() : startPlay());

singleChk.onchange = travelChk.onchange = updateLayers;
addEventListener('keydown', (e) => {
  if (!gcode || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  stopPlay();
  slider.value = +slider.value + (e.key === 'ArrowUp' ? 1 : -1);
  updateLayers();
  e.preventDefault();
});

function resetView() {
  if (!home) return;
  camera.position.copy(home.pos);
  controls.target.copy(home.target);
  controls.update();
}

window.api.onModel(({ name, ext, data }) => {
  try {
    if (ext === 'stl') showSTL(data, name);
    else if (ext === 'gcode' || ext === 'gco' || ext === 'nc') showGcode(data, name);
    else info.textContent = `Unsupported format: .${ext}`;
  } catch (e) {
    info.textContent = `Failed to load ${name}: ${e.message}`;
  }
});
window.api.onReset(resetView);

document.getElementById('open').onclick = () => window.api.openDialog();
document.getElementById('reset').onclick = resetView;
document.getElementById('wire').onclick = (e) => {
  const on = e.target.dataset.on !== '1';
  e.target.dataset.on = on ? '1' : '0';
  if (mesh) mesh.material.wireframe = on;
};

// drag & drop
addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('drag'); });
addEventListener('dragleave', () => document.body.classList.remove('drag'));
addEventListener('drop', (e) => {
  e.preventDefault();
  document.body.classList.remove('drag');
  const f = e.dataTransfer.files[0];
  if (f) window.api.openPath(window.api.pathForFile(f));
});

(function loop() {
  requestAnimationFrame(loop);
  controls.update();
  renderer.render(scene, camera);
})();
